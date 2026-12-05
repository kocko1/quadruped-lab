// RC car on MuJoCo.
//
// A chassis on four sprung wheels: each corner has a suspension slider, the front corners
// a steering knuckle, and every wheel spins on its own axle. The drive motor turns the
// driven wheels through an open differential (equal torque to each), the steering is a
// position servo, and the ESC, battery and the firmware's sensors are modelled too:
//
//   motor   torque = stall * (throttle - wheelSpeed / freeSpeed), scaled by battery voltage
//   ESC     current limit, proportional brake when the throttle is reversed, light drag brake
//   battery LiPo with internal resistance, so the voltage sags under load and drops as it drains
//   ToF     VL53L0X-style range sensors on the front bumper: 2 m range, ~30 Hz, a little noise
//
// The ESP32 firmware's control loop (car-autopilot.js) drives it: four ToF sensors and an MPU6050,
// driver assists against wheelies, rollovers and ramp launches, and the obstacle autopilot.
//
// Mass is placed part by part (tub and drivetrain, motor, ESC, servo, electronics, body shell,
// battery low in the tub, wheels), so the centre of mass and inertia match a real 1/10 car.
//
// Frames: X forward, Y up, Z right (right-handed); gravity along -Y. Units are SI.
// No DOM code, so it runs the same in the app and in Node.

import { clamp, rotateVec, SERVO_SPECS } from './servo-model.js';
import { initMujoco } from './sandbox3d-mujoco-robot.js';
import { createCarBrain } from './car-autopilot.js';

export { initMujoco };

export const PHYSICS_DT = 0.001;
const MAX_STEPS_PER_CALL = 60;
const CONTROL_DT = 0.02;             // firmware loop: 50 Hz
const TOF_DT = 0.033;                // VL53L0X default timing budget
const TOF_RANGE_M = 2.0;
const TOF_NOISE = 0.015;             // ~1.5 % range noise
const STEER_MAX = 0.45;              // rad at the wheels (~26 deg)
const MAX_SPEED_FOR_DIVERGE = 40;    // m/s: nothing here goes this fast unless the solver blew up

let mj = null;
export async function initCarPhysics(loaderOpts) {
  mj = await initMujoco(loaderOpts);
  return mj;
}

// Drive motors as seen at the wheels (after the gearbox), at ratedV.
export const MOTORS = {
  brushed130: { label: '130 brushed (toy)', ratedV: 7.4, stallNm: 0.45, freeRadS: 60, stallA: 6, noLoadA: 0.3, escMaxA: 10, massKg: 0.03 },
  brushed370: { label: '370 brushed, geared', ratedV: 7.4, stallNm: 1.6, freeRadS: 110, stallA: 20, noLoadA: 0.6, escMaxA: 20, massKg: 0.075 },
  brushless3650: { label: '3650 brushless 3900 kV', ratedV: 7.4, stallNm: 3.5, freeRadS: 260, stallA: 120, noLoadA: 1.2, escMaxA: 60, massKg: 0.19 }
};

export const BATTERIES = {
  lipo2s: { label: '2S LiPo 2200 mAh', cells: 2, capacityAh: 2.2, rOhm: 0.03, massKg: 0.13 },
  lipo3s: { label: '3S LiPo 2200 mAh', cells: 3, capacityAh: 2.2, rOhm: 0.045, massKg: 0.19 }
};

export const COURSES = {
  arena: { label: 'Obstacle arena' },
  slalom: { label: 'Slalom' },
  ramp: { label: 'Ramp and jump' },
  rough: { label: 'Rough ground' },
  corridor: { label: 'Tight corridor + dead end' },
  closet: { label: 'Small room, door behind' },
  clutter: { label: 'Clutter: low boxes and chair legs' }
};

// VL53L5CX multizone ToF on the bumper: an 8 x 8 grid of distances over 45° x 45°, up to 4 m, 15 Hz.
// Zone (row, col): row 0 is the bottom, col 0 the left; each zone is 5.625° wide.
export const FRONT_SENSORS = {
  vl53l5cx: { label: 'VL53L5CX 8×8 depth grid + 2 side VL53L0X' },
  vl53l0x: { label: '3 VL53L0X lines + high VL53L0X' }
};
export const L5 = { rows: 8, cols: 8, stepDeg: 5.625, rangeM: 4.0, dt: 1 / 15, noise: 0.02, tiltRad: -5 * Math.PI / 180 };   // mounted 5° nose-down
export function l5ZoneAngles(row, col) {
  return { az: (3.5 - col) * L5.stepDeg * Math.PI / 180, el: (row - 3.5) * L5.stepDeg * Math.PI / 180 };
}

// ToF sensors: three on the front bumper (yaw positive to the left) and one high above the centre.
// A wall reads the same on the centre and high sensors; a ramp reads farther on the high one.
export const TOF_SENSORS = [
  { id: 'left', label: 'Left', yaw: 0.52, z: -0.05, y: 0.01 },
  { id: 'center', label: 'Centre', yaw: 0, z: 0, y: 0.01 },
  { id: 'right', label: 'Right', yaw: -0.52, z: 0.05, y: 0.01 },
  { id: 'high', label: 'High', yaw: 0, z: 0, y: 0.065 }
];

const WHEELS = [
  { id: 'FL', front: true, sz: -1 },
  { id: 'FR', front: true, sz: 1 },
  { id: 'RL', front: false, sz: -1 },
  { id: 'RR', front: false, sz: 1 }
];

const f = (v) => (Math.abs(v) < 1e-9 ? '0' : Number(v.toFixed(6)).toString());
const v3 = (x, y, z) => `${f(x)} ${f(y)} ${f(z)}`;

function enumValue(e) {
  return typeof e === 'object' && e !== null && 'value' in e ? e.value : e;
}

// Cell voltage from state of charge: a simple LiPo discharge curve (4.2 V full, 3.3 V empty).
function cellVoltage(soc) {
  const s = clamp(soc, 0, 1);
  if (s > 0.9) return 4.05 + (s - 0.9) * 1.5;
  if (s > 0.2) return 3.7 + (s - 0.2) * 0.5;
  return 3.3 + s * 2.0;
}

// Deterministic pseudo-random numbers, so a course looks the same every run.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildCourse(course) {
  const boxes = [];      // { cx, cy, cz, hx, hy, hz, rotZ, rotY, kind }
  const cyls = [];       // { cx, cz, r, hy, kind }
  const wall = (cx, cz, hx, hz) => boxes.push({ cx, cy: 0.1, cz, hx, hy: 0.1, hz, rotZ: 0, rotY: 0, kind: 'wall' });
  if (course === 'arena') {
    const half = 3;
    wall(0, -half, half, 0.05);
    wall(0, half, half, 0.05);
    wall(-half, 0, 0.05, half);
    wall(half, 0, 0.05, half);
    const r = rng(7);
    for (let i = 0; i < 14; i++) {
      const cx = -2.4 + r() * 4.8;
      const cz = -2.4 + r() * 4.8;
      if (Math.hypot(cx, cz) < 0.8) continue;   // keep the start clear
      const hx = 0.08 + r() * 0.18;
      const hz = 0.08 + r() * 0.18;
      boxes.push({ cx, cy: 0.1, cz, hx, hy: 0.1, hz, rotZ: 0, rotY: r() * Math.PI, kind: 'block' });
    }
  } else if (course === 'slalom') {
    wall(4, -0.9, 5.5, 0.05);
    wall(4, 0.9, 5.5, 0.05);
    wall(-1.5, 0, 0.05, 0.9);
    wall(9.5, 0, 0.05, 0.9);
    for (let i = 0; i < 7; i++) cyls.push({ cx: 1.2 + i * 1.1, cz: i % 2 ? 0.3 : -0.3, r: 0.06, hy: 0.12, kind: 'cone' });
  } else if (course === 'ramp') {
    const ang = (14 * Math.PI) / 180;
    const len = 0.7;
    const thick = 0.02;
    // Table-top: up-ramp, a flat top, a ramp down. Fast enough, the car jumps the top.
    const x0 = 1.2;
    const run = len * Math.cos(ang);
    const top = len * Math.sin(ang);
    const table = 0.8;
    boxes.push({ cx: x0 + run / 2, cy: top / 2 - thick, cz: 0, hx: len / 2, hy: thick, hz: 0.4, rotZ: ang, rotY: 0, kind: 'ramp' });
    boxes.push({ cx: x0 + run + table / 2, cy: top / 2, cz: 0, hx: table / 2, hy: top / 2, hz: 0.4, rotZ: 0, rotY: 0, kind: 'table' });
    boxes.push({ cx: x0 + run + table + run / 2, cy: top / 2 - thick, cz: 0, hx: len / 2, hy: thick, hz: 0.4, rotZ: -ang, rotY: 0, kind: 'ramp' });
  } else if (course === 'corridor') {
    // An 0.8 m corridor (narrower than the car's ~1.1 m U-turn), a left bend, a 0.5 m doorway and a dead end
    wall(0.3, -0.4, 1.5, 0.03);
    wall(0.7, 0.4, 1.9, 0.03);
    wall(-1.2, 0, 0.03, 0.4);
    wall(2.6, -1.1, 0.03, 1.5);
    wall(1.8, -1.5, 0.03, 1.1);
    wall(2.2, -2.6, 0.4, 0.03);
    wall(1.86, -1.4, 0.06, 0.03);
    wall(2.54, -1.4, 0.06, 0.03);
  } else if (course === 'closet') {
    // A 1.4 x 1.1 m room with one 0.55 m door in the wall behind the car: narrower than its
    // U-turn, so getting out takes a multi-point turn
    wall(-0.5, -0.4125, 0.03, 0.1375);
    wall(-0.5, 0.4125, 0.03, 0.1375);
    wall(0.9, 0, 0.03, 0.55);
    wall(0.2, -0.55, 0.7, 0.03);
    wall(0.2, 0.55, 0.7, 0.03);
  } else if (course === 'clutter') {
    // A 4 x 4 m room with things a bumper line misses: 4 cm boxes (below the bumper sensors) and thin
    // chair legs (between their beams)
    const half = 2;
    wall(0, -half, half, 0.05);
    wall(0, half, half, 0.05);
    wall(-half, 0, 0.05, half);
    wall(half, 0, 0.05, half);
    const rr = rng(21);
    for (let i = 0; i < 12; i++) {
      const cx = -1.6 + rr() * 3.2;
      const cz = -1.6 + rr() * 3.2;
      if (Math.hypot(cx + 0.8, cz) < 0.6) continue;
      boxes.push({ cx, cy: 0.02, cz, hx: 0.08 + rr() * 0.1, hy: 0.02, hz: 0.08 + rr() * 0.1, rotZ: 0, rotY: rr() * Math.PI, kind: 'block' });
    }
    // two chairs: four 1.5 cm legs each, 40 cm apart
    [[0.6, 0.7], [-0.2, -0.9]].forEach(([x, z]) => {
      [[0, 0], [0.4, 0], [0, 0.4], [0.4, 0.4]].forEach(([dx, dz]) => cyls.push({ cx: x + dx, cz: z + dz, r: 0.015, hy: 0.22, kind: 'leg' }));
    });
  } else if (course === 'rough') {
    const r = rng(11);
    for (let i = 0; i < 90; i++) {
      const cx = 0.6 + r() * 8;
      const cz = -1.2 + r() * 2.4;
      const h = 0.006 + r() * 0.018;
      boxes.push({ cx, cy: h / 2, cz, hx: 0.04 + r() * 0.08, hy: h / 2, hz: 0.04 + r() * 0.08, rotZ: 0, rotY: r() * Math.PI, kind: 'bump' });
    }
  }
  return { boxes, cyls };
}

/**
 * opts: { motorId, batteryId, drive: '4wd'|'rwd', course, tireFriction }
 * Call `await initCarPhysics()` once before this.
 */
export function createCar(opts = {}) {
  if (!mj) throw new Error('MuJoCo is not loaded yet: await initCarPhysics() first');
  const motor = MOTORS[opts.motorId] || MOTORS.brushed370;
  const battery = BATTERIES[opts.batteryId] || BATTERIES.lipo2s;
  const drive = opts.drive === 'rwd' ? 'rwd' : '4wd';
  const course = COURSES[opts.course] ? opts.course : 'arena';
  const steerServo = SERVO_SPECS.ds3218;
  const tireMu = Number(opts.tireFriction) || 1.0;
  const frontSensor = FRONT_SENSORS[opts.frontSensor] ? opts.frontSensor : 'vl53l5cx';
  const useL5 = frontSensor === 'vl53l5cx';
  // With the 8x8 grid in front, the two single sensors stay on the bumper corners
  const sideYawL5 = Number(opts.sideYawL5) || 0.52;   // side sensors stay at 30°: they guard the car's flanks in K-turns
  const sensors = TOF_SENSORS.map(t => (useL5 && t.id === 'left' ? { ...t, yaw: sideYawL5 } : useL5 && t.id === 'right' ? { ...t, yaw: -sideYawL5 } : t));

  // 1/10-scale-ish short car
  const wheelbase = 0.26;
  const track = 0.2;
  const wheelR = 0.045;
  const wheelW = 0.032;
  const chassis = { hx: 0.17, hy: 0.02, hz: 0.075 };
  const rideY = wheelR + 0.012;          // chassis centre height at rest, roughly
  const suspTravel = 0.025;
  const wheelMass = 0.05;                // wheel + tyre
  const springK = 420;                   // N/m per corner: ~6 mm sag, ~5 Hz like a 1/10 car
  const springC = 10;                    // N*s/m per corner
  // Sprung parts: [name, mass kg, x, y, z, half sizes]; y is up from the chassis centre
  const parts = [
    ['tub', 0.5, 0, -0.008, 0, [chassisHalf(0), 0.01, 0.07]],            // tub, gearbox, diffs, shafts, arms
    ['motor', motor.massKg, -0.06, 0.0, 0.025, [0.02, 0.014, 0.014]],
    ['esc', 0.04, -0.01, 0.006, -0.045, [0.018, 0.008, 0.015]],
    ['servo', 0.06, 0.095, 0.006, 0, [0.01, 0.02, 0.02]],
    ['electronics', 0.07, 0.02, 0.035, 0, [0.04, 0.008, 0.03]],          // ESP32, buck, UBEC, IMU, ToF boards
    ['shell', 0.11, -0.01, 0.055, 0, [0.15, 0.025, 0.08]],
    ['battery', battery.massKg, 0.0, 0.004, -0.015, [0.069, 0.012, 0.024]]  // in the tub, not on top
  ];
  function chassisHalf() { return 0.17; }
  const motorArmature = 2.5e-4;          // rotor inertia reflected to one wheel

  const { boxes, cyls } = buildCourse(course);
  const startX = course === 'closet' ? 0.2 : course === 'arena' ? 0 : -0.8;
  const STATIC = 'contype="1" conaffinity="2"';
  const CAR = 'contype="2" conaffinity="1"';

  const courseXml = [
    `<geom name="floor" type="plane" size="30 30 0.1" zaxis="0 1 0" friction="${f(tireMu)} 0.01 0.001" ${STATIC} rgba="0.3 0.3 0.3 1"/>`,
    ...boxes.map(b => {
      // Rotations: rotZ tilts a ramp (nose up), rotY spins a block about the vertical
      const euler = `${f(0)} ${f(b.rotY || 0)} ${f(b.rotZ || 0)}`;
      return `<geom type="box" size="${v3(b.hx, b.hy, b.hz)}" pos="${v3(b.cx, b.cy, b.cz)}" euler="${euler}" friction="${f(tireMu)} 0.01 0.001" ${STATIC}/>`;
    }),
    ...cyls.map(c => `<geom type="cylinder" size="${f(c.r)} ${f(c.hy)}" pos="${v3(c.cx, c.hy, c.cz)}" zaxis="0 1 0" ${STATIC}/>`)
  ].join('\n    ');

  const wheelXml = WHEELS.map((w) => {
    const x = (w.front ? 1 : -1) * wheelbase / 2;
    const z = w.sz * track / 2;
    const wheelBody = `
          <body name="${w.id}_wheel">
            <joint name="${w.id}_spin" type="hinge" axis="0 0 -1" damping="0.0005" armature="${f(motorArmature)}" limited="false"/>
            <geom name="${w.id}_tire" type="cylinder" size="${f(wheelR)} ${f(wheelW / 2)}" mass="${f(wheelMass)}" friction="${f(tireMu)} 0.01 0.001" condim="4" ${CAR}/>
          </body>`;
    const inner = w.front
      ? `
        <body name="${w.id}_knuckle">
          <joint name="${w.id}_steer" type="hinge" axis="0 1 0" range="${f(-STEER_MAX)} ${f(STEER_MAX)}" damping="0.08" armature="0.0005"/>
          <geom type="sphere" size="0.006" mass="0.01" contype="0" conaffinity="0"/>${wheelBody}
        </body>`
      : wheelBody;
    return `
      <body name="${w.id}_corner" pos="${v3(x, wheelR - rideY, z)}">
        <joint name="${w.id}_susp" type="slide" axis="0 1 0" range="${f(-suspTravel)} ${f(suspTravel)}" stiffness="${f(springK)}" springref="${f(-0.006)}" damping="${f(springC)}" armature="0.01"/>
        <geom type="sphere" size="0.006" mass="0.02" contype="0" conaffinity="0"/>${inner}
      </body>`;
  }).join('');

  const tofXml = sensors.map(s =>
    `<site name="tof_${s.id}" pos="${v3(chassis.hx - (s.y > 0.03 ? 0.02 : 0), s.y, s.z)}" euler="0 ${f(s.yaw)} 0" size="0.006"/>`
  ).join('\n      ') + `\n      <site name="l5" pos="${v3(chassis.hx, 0.01, 0)}" euler="0 0 ${f(L5.tiltRad)}" size="0.006"/>`;

  const driven = drive === '4wd' ? WHEELS.map(w => w.id) : ['RL', 'RR'];
  const xml = `<mujoco model="rc_car">
  <compiler angle="radian" inertiafromgeom="true"/>
  <option timestep="${PHYSICS_DT}" gravity="0 -9.81 0" integrator="implicitfast" cone="elliptic"/>
  <default>
    <geom solref="0.005 1" solimp="0.9 0.97 0.001" density="0"/>
    <joint limited="true"/>
  </default>
  <worldbody>
    ${courseXml}
    <body name="car" pos="${v3(startX, rideY + 0.01, 0)}">
      <freejoint name="root"/>
      <geom name="chassis" type="box" size="${v3(chassis.hx, chassis.hy, chassis.hz)}" mass="0.0001" ${CAR}/>
      <geom name="roof" type="box" size="0.12 0.01 0.07" pos="0 0.07 0" mass="0.0001" ${CAR}/>
      ${parts.map(([n, m, x, y, z, hs]) => `<geom name="m_${n}" type="box" size="${v3(hs[0], hs[1], hs[2])}" pos="${v3(x, y, z)}" mass="${f(m)}" contype="0" conaffinity="0"/>`).join('\n      ')}
      <site name="imu" pos="0 0.02 0" size="0.004"/>
      ${tofXml}${wheelXml}
    </body>
  </worldbody>
  <actuator>
    ${driven.map(id => `<motor name="${id}_drive" joint="${id}_spin" gear="1"/>`).join('\n    ')}
    <position name="FL_servo" joint="FL_steer" kp="12" forcerange="${f(-steerServo.stallNm)} ${f(steerServo.stallNm)}" forcelimited="true"/>
    <position name="FR_servo" joint="FR_steer" kp="12" forcerange="${f(-steerServo.stallNm)} ${f(steerServo.stallNm)}" forcelimited="true"/>
  </actuator>
  <sensor>
    <framequat name="imu_quat" objtype="site" objname="imu"/>
    <gyro name="imu_gyro" site="imu"/>
    <velocimeter name="imu_vel" site="imu"/>
    <accelerometer name="imu_acc" site="imu"/>
  </sensor>
</mujoco>`;

  const model = mj.MjModel.from_xml_string(xml);
  const data = new mj.MjData(model);
  const OBJ_BODY = enumValue(mj.mjtObj.mjOBJ_BODY);
  const OBJ_JOINT = enumValue(mj.mjtObj.mjOBJ_JOINT);
  const OBJ_SITE = enumValue(mj.mjtObj.mjOBJ_SITE);
  const OBJ_ACT = enumValue(mj.mjtObj.mjOBJ_ACTUATOR);
  const bodyId = (n) => mj.mj_name2id(model, OBJ_BODY, n);
  const carId = bodyId('car');
  const jnt = (n) => {
    const id = mj.mj_name2id(model, OBJ_JOINT, n);
    return { q: model.jnt_qposadr[id], d: model.jnt_dofadr[id] };
  };
  const wheels = WHEELS.map(w => ({
    ...w,
    body: bodyId(`${w.id}_wheel`),
    spin: jnt(`${w.id}_spin`),
    susp: jnt(`${w.id}_susp`),
    steer: w.front ? jnt(`${w.id}_steer`) : null,
    act: driven.includes(w.id) ? mj.mj_name2id(model, OBJ_ACT, `${w.id}_drive`) : -1
  }));
  const steerActs = [mj.mj_name2id(model, OBJ_ACT, 'FL_servo'), mj.mj_name2id(model, OBJ_ACT, 'FR_servo')];
  const tofSites = TOF_SENSORS.map(s => mj.mj_name2id(model, OBJ_SITE, `tof_${s.id}`));
  const l5Site = mj.mj_name2id(model, OBJ_SITE, 'l5');
  const zones = new Float64Array(L5.rows * L5.cols).fill(L5.rangeM);
  const zoneDirLocal = [];
  for (let row = 0; row < L5.rows; row++) for (let col = 0; col < L5.cols; col++) {
    const { az, el } = l5ZoneAngles(row, col);
    zoneDirLocal.push([Math.cos(el) * Math.cos(az), Math.sin(el), -Math.cos(el) * Math.sin(az)]);   // x fwd, y up, z right
  }
  mj.mj_forward(model, data);
  const totalMassKg = model.body_subtreemass[carId];

  // ---- State ----
  const ctrl = {
    throttle: 0,        // -1..1, what the driver or autopilot asks for
    steer: 0,           // -1..1, positive = left
    autopilot: false,
    maxThrottle: 0.6,   // the firmware's speed limit
    steerCmd: 0,        // rad, the servo's current target (rate limited)
    escThrottle: 0,
    ctrlAccum: 0,
    tofAccum: 0,
    assist: true,       // driver assists in manual driving
    tofFresh: false,
    accSum: { x: 0, y: 0, z: 0, n: 0 },   // MPU6050 low-pass: average over the control period
    revArmedCtl: false, revPhase: 0, revPhaseT: 0,   // firmware side of the ESC double tap
    escRev: false, escBraked: false,                 // the ESC's own forward/brake/reverse state
    out: { mode: 'manual', flags: {}, vEst: 0, vFull: 0 }
  };
  // The control loop: the built-in one (car-autopilot.js), or the sketch's own C++ (opts.controller,
  // from cpp-sim.js). If the C++ fails mid-run, the built-in one takes over and the error is reported.
  const jsBrain = createCarBrain({ wheelbaseM: wheelbase, steerMaxRad: STEER_MAX, tofRangeM: TOF_RANGE_M, sideYaw: sensors[0].yaw, l5HeightM: rideY + 0.01 });
  let brain = opts.controller || jsBrain;
  let controllerError = null;
  const noise = rng(3);
  const tof = TOF_SENSORS.map(() => TOF_RANGE_M);
  let simTime = 0;
  let accum = 0;
  let soc = 1;
  let batteryV = battery.cells * cellVoltage(1);
  let currentA = 0;
  let peakA = 0;
  let mAhUsed = 0;
  let motorTorque = 0;
  let odometer = 0;
  let collisions = 0;
  let wasTouchingObstacle = false;
  let tiresDown = 4;
  const tireGeoms = new Set(WHEELS.map(w => mj.mj_name2id(model, enumValue(mj.mjtObj.mjOBJ_GEOM), `${w.id}_tire`)));
  let diverged = false;
  const pnt = new Float64Array(3);
  const vec = new Float64Array(3);
  const geomId = new Int32Array(1);

  function readTof() {
    const sx = data.site_xpos;
    const sm = data.site_xmat;
    for (let i = 0; i < tofSites.length; i++) {
      const s = tofSites[i];
      pnt[0] = sx[3 * s]; pnt[1] = sx[3 * s + 1]; pnt[2] = sx[3 * s + 2];
      vec[0] = sm[9 * s]; vec[1] = sm[9 * s + 3]; vec[2] = sm[9 * s + 6];
      let dist = -1;
      try {
        dist = mj.mj_ray(model, data, pnt, vec, null, true, carId, geomId, null);
      } catch (err) {
        dist = -1;
      }
      const real = dist >= 0 && dist < TOF_RANGE_M ? dist : TOF_RANGE_M;
      tof[i] = real >= TOF_RANGE_M ? TOF_RANGE_M : clamp(real * (1 + (noise() - 0.5) * 2 * TOF_NOISE), 0.02, TOF_RANGE_M);
    }
    ctrl.tofFresh = true;
  }

  // VL53L5CX: one ray per zone, from the bumper, in the car's frame turned into the world frame
  function readZones() {
    const sx = data.site_xpos;
    const m = data.site_xmat;
    const o = 9 * l5Site;
    pnt[0] = sx[3 * l5Site]; pnt[1] = sx[3 * l5Site + 1]; pnt[2] = sx[3 * l5Site + 2];
    for (let k = 0; k < zones.length; k++) {
      const [lx, ly, lz] = zoneDirLocal[k];
      vec[0] = m[o] * lx + m[o + 1] * ly + m[o + 2] * lz;
      vec[1] = m[o + 3] * lx + m[o + 4] * ly + m[o + 5] * lz;
      vec[2] = m[o + 6] * lx + m[o + 7] * ly + m[o + 8] * lz;
      let dist = -1;
      try {
        dist = mj.mj_ray(model, data, pnt, vec, null, true, carId, geomId, null);
      } catch (err) {
        dist = -1;
      }
      zones[k] = dist >= 0 && dist < L5.rangeM ? clamp(dist * (1 + (noise() - 0.5) * 2 * L5.noise), 0.02, L5.rangeM) : L5.rangeM;
    }
    ctrl.zonesFresh = true;
  }

  // IMU as the MPU6050 would see it: orientation (as its DMP gives it), gyro and accelerometer
  function readImu() {
    const sd = data.sensordata;
    const q = { w: sd[0], x: sd[1], y: sd[2], z: sd[3] };
    const fw = rotateVec(q, { x: 1, y: 0, z: 0 });
    const rz = rotateVec(q, { x: 0, y: 0, z: 1 });
    return {
      pitch: Math.asin(clamp(fw.y, -1, 1)),
      roll: Math.asin(clamp(-rz.y, -1, 1)),
      gyro: { x: sd[4], y: sd[5], z: sd[6] },
      accel: ctrl.accSum.n ? { x: ctrl.accSum.x / ctrl.accSum.n, y: ctrl.accSum.y / ctrl.accSum.n, z: ctrl.accSum.z / ctrl.accSum.n } : { x: sd[10], y: sd[11], z: sd[12] }
    };
  }

  // Firmware writeThrottle(): a reverse request does brake, neutral, then reverse, because a car
  // ESC in forward/brake/reverse mode only reverses after it has braked and seen neutral.
  function escCommand(t, reverse) {
    if (t > -0.05) {
      if (t > 0.05) ctrl.revArmedCtl = false;
      ctrl.revPhase = 0;
      return t;
    }
    if (!reverse || ctrl.revArmedCtl) return t;
    if (ctrl.revPhase === 0) { ctrl.revPhase = 1; ctrl.revPhaseT = 0; }
    ctrl.revPhaseT += CONTROL_DT;
    if (ctrl.revPhase === 1) {
      if (ctrl.revPhaseT > 0.25) { ctrl.revPhase = 2; ctrl.revPhaseT = 0; }
      return -0.6;
    }
    if (ctrl.revPhaseT > 0.15) ctrl.revArmedCtl = true;
    return 0;
  }

  function controlStep() {
    const inp = {
      tof: { dist: tof, fresh: ctrl.tofFresh, zones: useL5 ? zones : null, zonesFresh: ctrl.zonesFresh },
      imu: readImu(),
      autopilot: ctrl.autopilot,
      assist: ctrl.assist,
      throttle: ctrl.throttle,
      steer: ctrl.steer,
      brake: ctrl.brake,
      maxThrottle: ctrl.maxThrottle
    };
    let out;
    try {
      out = brain.step(inp, CONTROL_DT);
    } catch (err) {
      if (brain === jsBrain) throw err;
      controllerError = `${err && err.message ? err.message : err} (at ${simTime.toFixed(2)} s)`;
      brain = jsBrain;
      jsBrain.reset();
      out = brain.step(inp, CONTROL_DT);
    }
    ctrl.tofFresh = false;
    ctrl.zonesFresh = false;
    ctrl.accSum = { x: 0, y: 0, z: 0, n: 0 };
    ctrl.out = out;
    // Steering servo: DS3218 at ~0.14 s per 60 deg, with a 1:1 linkage to the knuckles
    const target = out.steer * STEER_MAX;
    const maxStep = (Math.PI / 3 / 0.14) * CONTROL_DT;
    ctrl.steerCmd += clamp(target - ctrl.steerCmd, -maxStep, maxStep);
    ctrl.escThrottle = escCommand(out.throttle, out.reverse);
  }

  function carSpeed() {
    const q = carQuat();
    const v = data.qvel;
    const local = rotateVec({ w: q.w, x: -q.x, y: -q.y, z: -q.z }, { x: v[0], y: v[1], z: v[2] });
    return local.x;
  }

  function carQuat() {
    const qp = data.qpos;
    return { w: qp[3], x: qp[4], y: qp[5], z: qp[6] };
  }

  function driveStep() {
    const qvel = data.qvel;
    const ctrlArr = data.ctrl;
    const vs = clamp(batteryV / motor.ratedV, 0.3, 1.8);
    const stall = motor.stallNm * vs;
    const free = motor.freeRadS * vs;
    const drivenWheels = wheels.filter(w => w.act >= 0);
    let wAvg = 0;
    drivenWheels.forEach(w => { wAvg += qvel[w.spin.d]; });
    wAvg /= drivenWheels.length;
    const thr = ctrl.escThrottle;
    let torque;
    let amps;
    // The ESC: forward drives; negative brakes, and only reverses after a brake and a neutral
    if (thr > 0.05) {
      ctrl.escRev = false;
      ctrl.escBraked = false;
    } else if (Math.abs(thr) <= 0.05) {
      if (ctrl.escBraked) ctrl.escRev = true;
    } else if (!ctrl.escRev) {
      ctrl.escBraked = true;
    }
    if (Math.abs(thr) <= 0.05) {
      // Neutral: light drag brake
      torque = -0.004 * wAvg;
      amps = 0;
    } else if (thr < 0 && !ctrl.escRev) {
      // Brake: the motor is shorted, torque against the spin, nothing when stopped
      torque = -clamp(wAvg / 2, -1, 1) * Math.abs(thr) * stall * 0.6;
      amps = 0;
    } else {
      torque = stall * (thr - wAvg / free);
      torque = clamp(torque, -stall, stall);
      amps = motor.noLoadA + motor.stallA * vs * Math.abs(torque) / Math.max(1e-6, stall);
      if (amps > motor.escMaxA) {
        torque *= motor.escMaxA / amps;
        amps = motor.escMaxA;
      }
    }
    motorTorque = torque;
    drivenWheels.forEach(w => { ctrlArr[w.act] = torque / drivenWheels.length; });
    ctrlArr[steerActs[0]] = ctrl.steerCmd;
    ctrlArr[steerActs[1]] = ctrl.steerCmd;

    // Battery: servo + electronics draw on top of the motor
    currentA = amps + 0.25 + Math.abs(ctrl.steerCmd - data.qpos[wheels[0].steer.q]) * 2;
    mAhUsed += (currentA * PHYSICS_DT * 1000) / 3600;
    soc = clamp(1 - mAhUsed / (battery.capacityAh * 1000), 0, 1);
    const target = battery.cells * cellVoltage(soc) - battery.rOhm * currentA;
    batteryV += (target - batteryV) * 0.05;
  }

  function physicsStep() {
    ctrl.ctrlAccum += PHYSICS_DT;
    if (ctrl.ctrlAccum >= CONTROL_DT - 1e-9) {
      ctrl.ctrlAccum -= CONTROL_DT;
      controlStep();
    }
    if (useL5) {
      ctrl.l5Accum = (ctrl.l5Accum || 0) + PHYSICS_DT;
      if (ctrl.l5Accum >= L5.dt - 1e-9) {
        ctrl.l5Accum -= L5.dt;
        readZones();
      }
    }
    ctrl.tofAccum += PHYSICS_DT;
    if (ctrl.tofAccum >= TOF_DT - 1e-9) {
      ctrl.tofAccum -= TOF_DT;
      readTof();
    }
    driveStep();
    mj.mj_step(model, data);
    const sd = data.sensordata;
    ctrl.accSum.x += sd[10]; ctrl.accSum.y += sd[11]; ctrl.accSum.z += sd[12]; ctrl.accSum.n++;
    simTime += PHYSICS_DT;
    const v = data.qvel;
    const sp = Math.hypot(v[0], v[1], v[2]);
    odometer += Math.hypot(v[0], v[2]) * PHYSICS_DT;
    if (!Number.isFinite(sp) || sp > MAX_SPEED_FOR_DIVERGE) diverged = true;
  }

  function countCollisions() {
    // A new chassis contact with a static obstacle counts as a hit
    let touching = false;
    const down = new Set();
    const n = data.ncon;
    for (let i = 0; i < n; i++) {
      const c = data.contact.get ? data.contact.get(i) : data.contact[i];
      if (!c) continue;
      const b1 = model.geom_bodyid[c.geom1];
      const b2 = model.geom_bodyid[c.geom2];
      const g1 = c.geom1;
      const g2 = c.geom2;
      if ((b1 === carId && b2 === 0 && g2 !== 0) || (b2 === carId && b1 === 0 && g1 !== 0)) touching = true;
      if (tireGeoms.has(g1)) down.add(g1);
      if (tireGeoms.has(g2)) down.add(g2);
    }
    if (touching && !wasTouchingObstacle) collisions++;
    wasTouchingObstacle = touching;
    tiresDown = down.size;
  }

  function step(dt) {
    if (diverged) return 0;
    accum += Math.max(0, dt);
    let n = 0;
    while (accum >= PHYSICS_DT && n < MAX_STEPS_PER_CALL) {
      physicsStep();
      accum -= PHYSICS_DT;
      n++;
    }
    if (n >= MAX_STEPS_PER_CALL) accum = 0;
    if (n > 0) countCollisions();
    return n;
  }

  function pose(id) {
    const x = data.xpos;
    const q = data.xquat;
    return { x: x[3 * id], y: x[3 * id + 1], z: x[3 * id + 2], qw: q[4 * id], qx: q[4 * id + 1], qy: q[4 * id + 2], qz: q[4 * id + 3] };
  }

  function getState() {
    const q = carQuat();
    const fw = rotateVec(q, { x: 1, y: 0, z: 0 });
    const up = rotateVec(q, { x: 0, y: 1, z: 0 });
    const r2d = 180 / Math.PI;
    const qpos = data.qpos;
    const speed = carSpeed();
    peakA = Math.max(peakA, currentA);
    const sx = data.site_xpos;
    const sm = data.site_xmat;
    return {
      t: simTime,
      speedMs: speed,
      speedKmh: speed * 3.6,
      pos: { x: qpos[0], y: qpos[1], z: qpos[2] },
      headingDeg: Math.atan2(-fw.z, fw.x) * r2d,
      pitchDeg: Math.asin(clamp(fw.y, -1, 1)) * r2d,
      rollDeg: Math.asin(clamp(-rotateVec(q, { x: 0, y: 0, z: 1 }).y, -1, 1)) * r2d,
      upsideDown: up.y < 0.2,
      airborne: tiresDown === 0,
      tiresDown,
      steerDeg: qpos[wheels[0].steer.q] * r2d,
      throttle: ctrl.escThrottle,
      motorTorqueNm: motorTorque,
      currentA,
      peakA,
      batteryV,
      batteryPct: soc * 100,
      mAhUsed,
      odometerM: odometer,
      collisions,
      autopilot: ctrl.autopilot,
      assist: ctrl.assist,
      backingOut: ctrl.autopilot && ctrl.out.mode === 'reverse',
      autopilotMode: ctrl.autopilot ? ctrl.out.mode : 'off',
      assists: ctrl.out.flags,
      vEstMs: ctrl.out.vEst,
      vFullMs: ctrl.out.vFull,
      brain: ctrl.out.debug,
      controller: brain === jsBrain ? 'builtin' : 'cpp',
      controllerError,
      diverged,
      frontSensor,
      zones: useL5 ? Array.from(zones) : null,
      zoneOrigin: useL5 ? { x: sx[3 * l5Site], y: sx[3 * l5Site + 1], z: sx[3 * l5Site + 2] } : null,
      zoneDirs: useL5 ? zoneDirLocal.map(([lx, ly, lz]) => {
        const o = 9 * l5Site;
        return { x: sm[o] * lx + sm[o + 1] * ly + sm[o + 2] * lz, y: sm[o + 3] * lx + sm[o + 4] * ly + sm[o + 5] * lz, z: sm[o + 6] * lx + sm[o + 7] * ly + sm[o + 8] * lz };
      }) : null,
      view: ctrl.out.view || null,
      tof: TOF_SENSORS.map((s, i) => {
        const site = tofSites[i];
        return {
          id: s.id, label: s.label, distM: tof[i], inRange: tof[i] < TOF_RANGE_M,
          from: { x: sx[3 * site], y: sx[3 * site + 1], z: sx[3 * site + 2] },
          dir: { x: sm[9 * site], y: sm[9 * site + 3], z: sm[9 * site + 6] }
        };
      }),
      suspensionMm: wheels.map(w => qpos[w.susp.q] * 1000),
      poses: {
        car: pose(carId),
        wheels: wheels.map(w => pose(w.body))
      }
    };
  }

  let disposed = false;
  return {
    geometry: {
      wheelbase, track, wheelR, wheelW, chassis, totalMassKg, course, boxes, cyls, drive,
      motor, battery, tofRangeM: TOF_RANGE_M, frontSensor, steerMaxDeg: STEER_MAX * 180 / Math.PI
    },
    setDrive({ throttle, steer, autopilot, maxThrottle, assist, brake } = {}) {
      if (brake !== undefined) ctrl.brake = Boolean(brake);
      if (assist !== undefined) ctrl.assist = Boolean(assist);
      if (throttle !== undefined) ctrl.throttle = clamp(Number(throttle) || 0, -1, 1);
      if (steer !== undefined) ctrl.steer = clamp(Number(steer) || 0, -1, 1);
      if (maxThrottle !== undefined) ctrl.maxThrottle = clamp(Number(maxThrottle) || 0.6, 0.1, 1);
      if (autopilot !== undefined) {
        const on = Boolean(autopilot);
        if (on !== ctrl.autopilot) {
          ctrl.autopilot = on;
          brain.reset();
          if (!on) { ctrl.throttle = 0; ctrl.steer = 0; }
        }
      }
    },
    // Swap the control loop mid-run (null: the built-in one)
    setController(c) {
      brain = c || jsBrain;
      controllerError = null;
      if (brain.reset) brain.reset();
    },
    controllerSerial() {
      return brain.serial ? brain.serial() : [];
    },
    step,
    getState,
    xml,
    dispose() {
      if (disposed) return;
      disposed = true;
      data.delete();
      model.delete();
    }
  };
}
