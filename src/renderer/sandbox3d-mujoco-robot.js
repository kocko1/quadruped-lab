// Full four-leg robot on MuJoCo.
//
// A free-floating body with four 3-DOF legs (hip roll, hip pitch, knee). The robot is
// written out as an MJCF model and stepped by MuJoCo, whose soft contacts and implicit
// joint damping handle small, light legs far better than a game engine does.
//
// Every joint is driven by a hobby-servo model: the servo's controller turns position
// error into PWM duty, and the geared DC motor turns duty into torque,
//   torque = stall * (duty - speed / freeSpeed)
// The back-EMF part (-stall/freeSpeed * speed) is the joint's damping, so MuJoCo
// integrates it implicitly; the rest goes in as the actuator's torque. The gearbox's
// reflected rotor inertia is the joint's armature. With the power cut, only gear
// friction is left, which MuJoCo models as joint friction loss.
//
// The electronics are separate mass blocks at their real slots on the decks, so the
// centre of mass and the inertia come out of the actual layout. The servos are fed by
// a UBEC with a current limit: when the twelve servos ask for more than it can give,
// the servo voltage sags, and with it their torque and speed.
//
// A small gait controller plays the part of the firmware: trot or creep foot
// trajectories, 3-DOF leg IK, IMU leveling, gyro heading hold and centre-of-mass
// trim. New servo targets go out at the PWM driver's frame rate (50 Hz on a PCA9685).
//
// Frames: X forward, Y up, Z right (right-handed); gravity is set along -Y.
// Units inside are SI. No DOM code, so it runs the same in the app and in Node.

import loadMujoco from '@mujoco/mujoco';
import { SERVO_SPECS, UBEC_RATINGS, DEFAULT_UBEC_A, clamp, wrapAngle, rotateVec, solveLegIk } from './servo-model.js';

export { SERVO_SPECS, UBEC_RATINGS, DEFAULT_UBEC_A };

export const PHYSICS_DT = 0.001;       // 1 kHz
const MAX_STEPS_PER_CALL = 60;
const CONTROL_DT = 0.005;              // gait controller runs at 200 Hz, like a firmware loop
const LEVEL_RATE = 4;                  // 1/s: how fast the leveling integrator chases the tilt
const LEVEL_FILTER_HZ = 8;             // IMU low-pass before leveling, like a firmware complementary filter
const HEADING_GAIN = 2.5;              // 1/s: yaw-rate correction per radian of heading error
const LEVEL_MAX_M = 0.025;             // max leg-length correction
const MIN_LEG_FRACTION = 0.5;          // shortest commanded hip-to-foot distance, as a fraction of L1+L2
const FULL_DUTY_ERR_RAD = 0.05;        // ~3 deg past the lash zone gives full duty
const HOLD_DAMPING = 0.002;            // N*m*s/rad of gear friction inside the lash zone
const UNPOWERED_DAMPING = 0.01;        // N*m*s/rad viscous back-drive friction of an unpowered servo
const BACKDRIVE_FRACTION = 0.12;       // static back-drive torque of an unpowered servo, as a fraction of stall
const GEAR_FRICTION_FRACTION = 0.01;   // running gear friction of a powered servo, as a fraction of stall
const WORLD_HALF_Z = 10;               // m: the test floor is 20 m wide
const SLAB = 0.25;                     // m: half-thickness of terrain slabs
const DIVERGED_SPEED = 8;              // m/s: a 20 cm robot never moves this fast, the solver blew up
const FALLEN_UP_Y = 0.64;              // body up-vector Y below this (tilt past 50 deg) counts as fallen
const UBEC_R_OHM = 0.03;               // UBEC output droop below its current limit
const UBEC_TAU_S = 0.004;              // how fast the UBEC output follows the load
// Gyro-rate damping on the leveling (s): leg-length correction per rad/s of body roll or pitch
// rate. A little damps the rocking about the diagonal in trot; much more makes it chatter.
// Exported so tests can sweep it.
export const TUNE = { rateDampS: 0.02 };

function smooth(u) {
  const c = clamp(u, 0, 1);
  return c * c * (3 - 2 * c);
}

// Collision bits: robot geoms only touch the terrain, never each other.
const ROBOT_COLLIDE = 'contype="2" conaffinity="1"';
const TERRAIN_COLLIDE = 'contype="1" conaffinity="2"';

export const LEGS = [
  { id: 'FL', sx: 1, sz: -1 },
  { id: 'FR', sx: 1, sz: 1 },
  { id: 'RL', sx: -1, sz: -1 },
  { id: 'RR', sx: -1, sz: 1 }
];

export const GAITS = {
  trot: { label: 'Trot', duty: 0.7, freqHz: 2.2, offsets: [0, 0.5, 0.5, 0], liftMm: 24 },
  // Creep: left legs swing back to back (RL then FL), a pause while the body shifts, then the right legs.
  creep: { label: 'Creep', duty: 0.8, freqHz: 0.8, offsets: [0.6, 0.1, 0.8, 0.3], liftMm: 30, earlyLift: true, swayMm: 18, startPhase: 0.9 }
};

export const TERRAINS = {
  flat: { label: 'Flat' },
  step: { label: 'Step 20 mm' },
  trench: { label: 'Trench gap' },
  ramp: { label: 'Ramp 10°' }
};

function ubecMassG(amps) {
  const r = UBEC_RATINGS.filter(u => u.amps <= amps).pop() || UBEC_RATINGS[0];
  return r.massG;
}

// The parts on the chassis, as placed in the 3D Studio (its default layout without the LiDAR
// turret). Positions are the part's centre in mm in the body frame; sizes are full box edges.
export const DEFAULT_PAYLOAD = [
  { id: 'battery', label: '2x 18650 pack', massG: 115, x: 0, y: -28.5, z: 0, w: 74, h: 20, d: 42 },
  { id: 'switch', label: 'Main switch', massG: 8, x: 0, y: 24, z: 23.8, w: 18, h: 12, d: 13 },
  { id: 'ubec', label: '20 A UBEC', massG: 48, x: 66, y: -9, z: 0, w: 44, h: 10, d: 26 },
  { id: 'mini360', label: 'Mini360 buck', massG: 4, x: 0, y: -11, z: -23.8, w: 18, h: 6, d: 12 },
  { id: 'esp32', label: 'ESP32', massG: 10, x: 0, y: 22, z: -23.8, w: 52, h: 8, d: 28 },
  { id: 'pca9685', label: 'PCA9685', massG: 12, x: -66, y: -9, z: 0, w: 62, h: 10, d: 26 },
  { id: 'mpu6050', label: 'MPU6050', massG: 4, x: -66, y: 21, z: 0, w: 22, h: 6, d: 16 },
  { id: 'cap', label: '1000 uF cap', massG: 5, x: -60, y: -27.5, z: 0, w: 14, h: 18, d: 14 },
  { id: 'esp32cam', label: 'ESP32-CAM', massG: 35, x: 60, y: -23.5, z: 0, w: 27, h: 10, d: 20 },
  { id: 'hcsr04', label: 'HC-SR04', massG: 12, x: 66, y: 25, z: 0, w: 12, h: 14, d: 32 },
  { id: 'gyro_stabilizer', label: 'Gyro stabilizer', massG: 95, x: 0, y: -5, z: 0, w: 34, h: 18, d: 34 }
];

let mujocoReady = null;
let mj = null;

/**
 * Loads the MuJoCo WASM module once. In the app, pass { locateFile } so the loader
 * finds mujoco.wasm next to the bundle; in Node it finds it on its own.
 */
export function initMujoco(loaderOpts) {
  if (!mujocoReady) {
    mujocoReady = loadMujoco(loaderOpts || {}).then((m) => {
      mj = m;
      return m;
    }).catch((err) => {
      mujocoReady = null;
      throw err;
    });
  }
  return mujocoReady;
}

function enumValue(e) {
  return typeof e === 'object' && e !== null && 'value' in e ? e.value : e;
}

const f = (v) => (Math.abs(v) < 1e-9 ? '0' : Number(v.toFixed(6)).toString());
const v3 = (x, y, z) => `${f(x)} ${f(y)} ${f(z)}`;

function quatToEuler(q) {
  // pitch: nose up is positive. roll: right side down is positive. yaw: turning left is positive.
  const fw = rotateVec(q, { x: 1, y: 0, z: 0 });
  const r = rotateVec(q, { x: 0, y: 0, z: 1 });
  return {
    pitch: Math.asin(clamp(fw.y, -1, 1)),
    roll: Math.asin(clamp(-r.y, -1, 1)),
    yaw: Math.atan2(-fw.z, fw.x)
  };
}

function conjRotate(q, v) {
  return rotateVec({ w: q.w, x: -q.x, y: -q.y, z: -q.z }, v);
}

/**
 * opts: { servoId, lengthMm, widthMm, deckMm, hipOffsetMm, l1Mm, l2Mm, kneeDir,
 *         frameMassG, legMassG, payload, imuPartId, supplyV, ubecMaxA, pwmHz,
 *         footFriction, terrain }
 * payload: [{ id, label, massG, x, y, z, w, h, d }] in mm, body frame.
 * Call `await initMujoco()` once before this.
 */
export function createRobot(opts = {}) {
  if (!mj) throw new Error('MuJoCo is not loaded yet: await initMujoco() first');
  const spec = SERVO_SPECS[opts.servoId] || SERVO_SPECS.mg996r;
  // Optional stronger servos on the rear legs only: they push the body forward and up steps
  const rearSpec = SERVO_SPECS[opts.rearServoId] || spec;
  const legSpec = (def) => (def.sx < 0 ? rearSpec : spec);
  const L = (Number(opts.lengthMm) || 150) / 1000;
  const W = (Number(opts.widthMm) || 82) / 1000;
  const H = ((Number(opts.deckMm) || 32) + 8) / 1000;
  const hipOff = (Number(opts.hipOffsetMm) || 22) / 1000;
  const l1 = (Number(opts.l1Mm) || 55) / 1000;
  const l2 = (Number(opts.l2Mm) || 60) / 1000;
  const kneeDir = opts.kneeDir === 'insect' ? 'insect' : 'dog';
  const frameMassKg = Math.max(0.03, (Number(opts.frameMassG) || 115) / 1000);
  const legMassKg = Math.max(0.01, (Number(opts.legMassG) || 161) / 4000);
  const ubecMaxA = Math.max(1, Number(opts.ubecMaxA) || DEFAULT_UBEC_A);
  const payload = (Array.isArray(opts.payload) ? opts.payload : DEFAULT_PAYLOAD)
    .filter(p => p && Number(p.massG) > 0)
    .map(p => (p.id === 'ubec' && opts.ubecMaxA ? { ...p, massG: ubecMassG(ubecMaxA), label: `${ubecMaxA} A UBEC` } : p))
    .map(p => ({
      id: String(p.id), label: p.label || String(p.id), massKg: Number(p.massG) / 1000,
      x: (Number(p.x) || 0) / 1000, y: (Number(p.y) || 0) / 1000, z: (Number(p.z) || 0) / 1000,
      w: Math.max(4, Number(p.w) || 20) / 1000, h: Math.max(4, Number(p.h) || 10) / 1000, d: Math.max(4, Number(p.d) || 20) / 1000
    }));
  const friction = Number(opts.footFriction) || 0.9;
  const pwmHz = clamp(Number(opts.pwmHz) || 50, 20, 400);
  const footR = 0.006;
  const linkR = 0.006;
  const xSpan = L * 0.42;
  const zSpan = W / 2 + hipOff;
  const standH = Math.min(l1 + l2 - 0.008, (l1 + l2) * 0.76);
  let setV = clamp(Number(opts.supplyV) || 6.0, 3, 9);
  let supplyV = setV;

  // ---- Mass model: frame + parts + servos + legs ----
  const imuPart = payload.find(p => p.id === (opts.imuPartId || 'mpu6050')) || null;
  const thighMass = legMassKg * 0.5;
  const shinMass = legMassKg * 0.4;
  const footMass = legMassKg * 0.1;

  // ---- Terrain ----
  const terrain = TERRAINS[opts.terrain] ? opts.terrain : 'flat';
  const featureX = 0.22;
  const terrainBoxes = [];
  function groundBox(cx, cy, cz, hx, hy, hz, rotZ = 0) {
    terrainBoxes.push({ cx, cy, cz, hx, hy, hz, rotZ });
  }
  if (terrain === 'trench') {
    const gap = 0.048;
    const depth = 0.022;
    groundBox(0, -depth - SLAB, 0, 20, SLAB, WORLD_HALF_Z);
    groundBox(featureX / 2 - 10, -depth / 2, 0, 10 + featureX / 2, depth / 2, WORLD_HALF_Z);
    groundBox(featureX + gap + 10, -depth / 2, 0, 10, depth / 2, WORLD_HALF_Z);
  } else {
    groundBox(0, -SLAB, 0, 20, SLAB, WORLD_HALF_Z);
    if (terrain === 'step') {
      groundBox(featureX + 10, 0.02 - SLAB, 0, 10, SLAB, WORLD_HALF_Z);
    } else if (terrain === 'ramp') {
      const ang = (10 * Math.PI) / 180;
      const len = 0.5;
      groundBox(featureX + (len / 2) * Math.cos(ang) + SLAB * Math.sin(ang), (len / 2) * Math.sin(ang) - SLAB * Math.cos(ang), 0, len / 2, SLAB, WORLD_HALF_Z, ang);
      const topY = len * Math.sin(ang);
      groundBox(featureX + len * Math.cos(ang) + 10, topY - SLAB, 0, 10, SLAB, WORLD_HALF_Z);
    }
  }

  // ---- MJCF ----
  const hipY0 = standH + footR;    // start already standing, feet on the ground
  const arm = spec.armatureKgM2;
  const b0 = spec.stallNm / spec.freeRadS;
  const terrainXml = terrainBoxes.map(t =>
    `<geom type="box" size="${v3(t.hx, t.hy, t.hz)}" pos="${v3(t.cx, t.cy, t.cz)}"` +
    (t.rotZ ? ` euler="0 0 ${f(t.rotZ)}"` : '') + ` friction="${f(friction)} 0.005 0.0001" ${TERRAIN_COLLIDE} rgba="0.4 0.4 0.4 1"/>`
  ).join('\n    ');
  const payloadXml = payload.map((p, i) =>
    `<geom name="part${i}" type="box" size="${v3(p.w / 2, p.h / 2, p.d / 2)}" pos="${v3(p.x, p.y, p.z)}" mass="${f(p.massKg)}" ${ROBOT_COLLIDE}/>`
  ).join('\n      ');
  const imuPos = imuPart ? v3(imuPart.x, imuPart.y, imuPart.z) : '0 0 0';
  const legXml = LEGS.map((def) => {
    const hx = def.sx * xSpan;
    const hz = def.sz * zSpan;
    const ls = legSpec(def);
    const la = `armature="${f(ls.armatureKgM2)}"`;
    return `
      <geom type="box" size="0.01 0.01 0.01" pos="${v3(hx, 0, def.sz * (W / 2 - 0.01))}" mass="${f(ls.massKg)}" ${ROBOT_COLLIDE}/>
      <body name="${def.id}_bracket" pos="${v3(hx, 0, hz)}">
        <joint name="${def.id}_roll" type="hinge" axis="1 0 0" range="-0.6 0.6" ${la}/>
        <geom type="box" size="0.012 0.012 0.012" mass="${f(0.01 + ls.massKg)}" ${ROBOT_COLLIDE}/>
        <body name="${def.id}_thigh">
          <joint name="${def.id}_hip" type="hinge" axis="0 0 1" range="-1.9 1.9" ${la}/>
          <geom type="capsule" fromto="0 0 0 0 ${f(-l1)} 0" size="${f(linkR)}" mass="${f(thighMass)}" ${ROBOT_COLLIDE}/>
          <geom type="box" size="0.01 0.01 0.01" pos="0 -0.012 0" mass="${f(ls.massKg)}" ${ROBOT_COLLIDE}/>
          <body name="${def.id}_shin" pos="${v3(0, -l1, 0)}">
            <joint name="${def.id}_knee" type="hinge" axis="0 0 1" range="-2.6 2.6" ${la}/>
            <geom type="capsule" fromto="0 0 0 0 ${f(-l2 + footR)} 0" size="${f(linkR * 0.8)}" mass="${f(shinMass)}" ${ROBOT_COLLIDE}/>
            <geom name="${def.id}_foot" type="sphere" size="${f(footR)}" pos="${v3(0, -l2, 0)}" mass="${f(footMass)}" friction="${f(friction)} 0.005 0.0001" ${ROBOT_COLLIDE}/>
            <site name="${def.id}_touch" type="sphere" size="${f(footR * 1.6)}" pos="${v3(0, -l2, 0)}"/>
          </body>
        </body>
      </body>`;
  }).join('');
  const jointNames = LEGS.flatMap(d => [`${d.id}_roll`, `${d.id}_hip`, `${d.id}_knee`]);
  const xml = `<mujoco model="quadruped">
  <compiler angle="radian" inertiafromgeom="true"/>
  <option timestep="${PHYSICS_DT}" gravity="0 -9.81 0" integrator="implicitfast" cone="elliptic" impratio="4"/>
  <default>
    <joint damping="${f(b0)}" armature="${f(arm)}" limited="true"/>
    <geom solref="0.004 1" solimp="0.9 0.97 0.001" condim="3" density="0"/>
    <motor ctrllimited="false"/>
  </default>
  <worldbody>
    ${terrainXml}
    <body name="torso" pos="${v3(0, hipY0, 0)}">
      <freejoint name="root"/>
      <geom name="frame" type="box" size="${v3(L / 2, H / 2, W / 2)}" mass="${f(frameMassKg)}" ${ROBOT_COLLIDE}/>
      ${payloadXml}
      <site name="imu" pos="${imuPos}" size="0.004"/>${legXml}
    </body>
  </worldbody>
  <actuator>
    ${jointNames.map(n => `<motor name="${n}_m" joint="${n}" gear="1"/>`).join('\n    ')}
  </actuator>
  <sensor>
    ${LEGS.map(d => `<touch name="${d.id}_touch" site="${d.id}_touch"/>`).join('\n    ')}
    <framequat name="imu_quat" objtype="site" objname="imu"/>
    <gyro name="imu_gyro" site="imu"/>
  </sensor>
</mujoco>`;

  const model = mj.MjModel.from_xml_string(xml);
  const data = new mj.MjData(model);
  const OBJ_BODY = enumValue(mj.mjtObj.mjOBJ_BODY);
  const OBJ_JOINT = enumValue(mj.mjtObj.mjOBJ_JOINT);
  const bodyId = (n) => mj.mj_name2id(model, OBJ_BODY, n);
  const torsoId = bodyId('torso');
  const jntQposAdr = model.jnt_qposadr;
  const jntDofAdr = model.jnt_dofadr;

  // ---- Servos ----
  const servos = jointNames.map((name, i) => {
    const jid = mj.mj_name2id(model, OBJ_JOINT, name);
    return {
      name: name.replace('_', ' '),
      spec: legSpec(LEGS[Math.floor(i / 3)]),
      qadr: jntQposAdr[jid],
      dadr: jntDofAdr[jid],
      act: i,
      cmd: 0,       // what the controller wants
      latched: 0,   // what the PWM driver is currently sending
      angle: 0,
      speed: 0,
      torque: 0,
      current: 0,
      duty: 0
    };
  });

  const legs = LEGS.map((def, i) => ({
    def,
    hip: { x: def.sx * xSpan, z: def.sz * zSpan },
    servos: servos.slice(i * 3, i * 3 + 3),
    bodies: [bodyId(`${def.id}_bracket`), bodyId(`${def.id}_thigh`), bodyId(`${def.id}_shin`)],
    site: mj.mj_name2id(model, enumValue(mj.mjtObj.mjOBJ_SITE), `${def.id}_touch`),
    target: { x: 0, y: -standH, z: 0 },
    contact: false,
    ikReachable: true
  }));

  // Centre-of-mass trim: put the middle of the support pattern under the real centre of mass
  // instead of under the frame's centre (the firmware's static offset, tuned per layout).
  mj.mj_forward(model, data);
  const totalMassKg = model.body_subtreemass[torsoId];
  const comBody = (() => {
    const c = data.subtree_com;
    const x = data.xpos;
    const q = data.xquat;
    const rel = { x: c[3 * torsoId] - x[3 * torsoId], y: c[3 * torsoId + 1] - x[3 * torsoId + 1], z: c[3 * torsoId + 2] - x[3 * torsoId + 2] };
    return conjRotate({ w: q[4 * torsoId], x: q[4 * torsoId + 1], y: q[4 * torsoId + 2], z: q[4 * torsoId + 3] }, rel);
  })();
  const comTrim = { x: clamp(comBody.x, -0.02, 0.02), z: clamp(comBody.z, -0.015, 0.015) };

  // ---- Controller state ----
  const ctrl = {
    gait: 'trot',
    speed: 0,
    turn: 0,
    walking: false,
    phase: 0,
    level: true,
    comTrim: opts.comTrim !== false,
    bodyHeight: standH,
    ctrlAccum: 0,
    pwmAccum: 0,
    imuPitch: 0,
    imuRoll: 0,
    levelPitch: 0,
    levelRoll: 0,
    ratePitch: 0,
    rateRoll: 0,
    headingTarget: 0,
    shove: null,
    runawayTime: 0,
    blend: 0,
    fallTimer: 0,
    servosOff: false,
    diverged: false,
    swayX: 0,
    swayZ: 0
  };
  let simTime = 0;
  let accum = 0;
  let maxLoadSeen = 0;
  let totalCurrentA = 0;
  let peakCurrentA = 0;
  let sagTime = 0;
  let imuQuat = { w: 1, x: 0, y: 0, z: 0 };
  let imuRate = { roll: 0, pitch: 0 };

  function readImu() {
    // framequat sensor at the IMU site: data order is the four touch sensors, then w x y z
    const s = data.sensordata;
    imuQuat = { w: s[4], x: s[5], y: s[6], z: s[7] };
    imuRate = { roll: s[8], pitch: s[10] };
    return imuQuat;
  }

  function setFootTargetsFromGait() {
    const g = GAITS[ctrl.gait] || GAITS.trot;
    const e = quatToEuler(readImu());
    const a = 1 - Math.exp(-2 * Math.PI * LEVEL_FILTER_HZ * CONTROL_DT);
    ctrl.imuPitch += (e.pitch - ctrl.imuPitch) * a;
    ctrl.imuRoll += (e.roll - ctrl.imuRoll) * a;
    if (ctrl.level) {
      ctrl.levelPitch = clamp(ctrl.levelPitch + LEVEL_RATE * ctrl.imuPitch * CONTROL_DT, -0.35, 0.35);
      ctrl.levelRoll = clamp(ctrl.levelRoll + LEVEL_RATE * ctrl.imuRoll * CONTROL_DT, -0.35, 0.35);
      ctrl.ratePitch += (imuRate.pitch - ctrl.ratePitch) * a;
      ctrl.rateRoll += (imuRate.roll - ctrl.rateRoll) * a;
    } else {
      ctrl.levelPitch = 0;
      ctrl.levelRoll = 0;
    }
    let turn = ctrl.turn;
    if (ctrl.walking) {
      ctrl.headingTarget += ctrl.turn * CONTROL_DT;
      turn += clamp(HEADING_GAIN * wrapAngle(ctrl.headingTarget - e.yaw), -0.8, 0.8);
    } else {
      ctrl.headingTarget = e.yaw;
    }
    const moving = ctrl.walking || ctrl.blend > 0;
    const tStance = g.duty / g.freqHz;
    const swayTarget = moving && g.swayMm ? ctrl.blend * (g.swayMm / 1000) * sideSway(ctrl.phase) : 0;
    ctrl.swayZ += (swayTarget - ctrl.swayZ) * 0.06;
    ctrl.swayX = 0;
    const liftM = () => g.liftMm / 1000;
    const trimX = ctrl.comTrim ? comTrim.x : 0;
    const trimZ = ctrl.comTrim ? comTrim.z : 0;
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      const p = (ctrl.phase + g.offsets[i]) % 1;
      const strideX = moving ? ctrl.blend * (ctrl.speed + turn * leg.hip.z) * tStance : 0;
      const strideZ = moving ? ctrl.blend * (-turn * leg.hip.x) * tStance : 0;
      let x = 0;
      let z = 0;
      let lift = 0;
      if (moving) {
        if (p < g.duty) {
          const s = p / g.duty;
          x = strideX * (0.5 - s);
          z = strideZ * (0.5 - s);
        } else {
          // Swing. Creep lifts early and sets down late, so the foot clears an edge before it
          // moves over it; trot keeps a plain arch, since a fast lift jerks the light body.
          const u = (p - g.duty) / (1 - g.duty);
          const eased = smooth(u);
          x = strideX * (-0.5 + eased);
          z = strideZ * (-0.5 + eased);
          const arch = Math.sin(Math.PI * u);
          const height = g.earlyLift ? Math.sqrt(arch) : arch;
          lift = ctrl.blend * (liftM()) * height;
        }
      }
      const lp = ctrl.levelPitch + (ctrl.level ? TUNE.rateDampS * ctrl.ratePitch : 0);
      const lr = ctrl.levelRoll + (ctrl.level ? TUNE.rateDampS * ctrl.rateRoll : 0);
      const level = clamp(leg.hip.x * Math.tan(lp) - leg.hip.z * Math.tan(lr), -LEVEL_MAX_M, LEVEL_MAX_M);
      leg.target = { x: x + trimX - ctrl.swayX, y: -ctrl.bodyHeight + lift + level, z: z + trimZ - ctrl.swayZ };
      applyLegIk(leg);
    }
  }

  function applyLegIk(leg) {
    const raw = leg.target;
    const r = Math.hypot(raw.x, raw.y, raw.z);
    const rMin = MIN_LEG_FRACTION * (l1 + l2);
    const rMax = l1 + l2 - 0.004;
    const k = r < rMin ? rMin / Math.max(r, 1e-6) : r > rMax ? rMax / r : 1;
    const t = { x: raw.x * k, y: raw.y * k, z: raw.z * k };
    const roll = Math.atan2(-t.z, -t.y);
    const ySag = -Math.hypot(t.y, t.z);
    const ik = solveLegIk(t.x, ySag, l1, l2, kneeDir);
    leg.ikReachable = ik.reachable;
    leg.servos[0].cmd = clamp(roll, -0.6, 0.6);
    leg.servos[1].cmd = ik.hip;
    leg.servos[2].cmd = ik.knee;
  }

  function controlStep() {
    const g = GAITS[ctrl.gait] || GAITS.trot;
    const goal = ctrl.walking ? 1 : 0;
    const rate = CONTROL_DT * g.freqHz;
    ctrl.blend = goal > ctrl.blend ? Math.min(goal, ctrl.blend + rate) : Math.max(goal, ctrl.blend - rate);
    if (ctrl.walking || ctrl.blend > 0) ctrl.phase = (ctrl.phase + CONTROL_DT * g.freqHz) % 1;
    setFootTargetsFromGait();
  }

  // Start in the standing pose so nothing has to unfold or drop.
  setFootTargetsFromGait();
  {
    const qpos = data.qpos;
    servos.forEach((s) => {
      s.latched = s.cmd;
      qpos[s.qadr] = s.cmd;
    });
    mj.mj_forward(model, data);
  }

  // ---- Servo + UBEC ----
  function updateServos(qpos, qvel, ctrlArr, damping, frictionloss) {
    let amps = 0;
    for (let i = 0; i < servos.length; i++) {
      const s = servos[i];
      const sp = s.spec;
      const vScale = clamp(supplyV / sp.ratedV, 0.3, 1.3);
      const stall = sp.stallNm * vScale;
      const b = stall / (sp.freeRadS * vScale);
      const zone = ((sp.deadbandDeg + sp.lashDeg * 0.5) * Math.PI) / 180;
      s.angle = qpos[s.qadr];
      s.speed = qvel[s.dadr];
      if (ctrl.servosOff) {
        const hold = BACKDRIVE_FRACTION * sp.stallNm;
        damping[s.dadr] = UNPOWERED_DAMPING;
        frictionloss[s.dadr] = hold;
        ctrlArr[s.act] = 0;
        s.duty = 0;
        s.torque = clamp(-s.speed * UNPOWERED_DAMPING, -hold, hold);
        s.current = 0;
        continue;
      }
      frictionloss[s.dadr] = GEAR_FRICTION_FRACTION * stall;
      const err = wrapAngle(s.latched - s.angle);
      let torque;
      if (Math.abs(err) <= zone) {
        // Inside deadband + lash: the gears float, only friction acts
        s.duty = 0;
        damping[s.dadr] = HOLD_DAMPING;
        ctrlArr[s.act] = 0;
        torque = -HOLD_DAMPING * s.speed;
      } else {
        const eEff = err - Math.sign(err) * zone;
        s.duty = clamp(eEff / FULL_DUTY_ERR_RAD, -1, 1);
        // Motor torque = stall*duty - b*speed, capped at stall. The -b*speed part is the joint
        // damping (implicit); the actuator adds the rest, plus a correction when capped.
        torque = clamp(stall * s.duty - b * s.speed, -stall, stall);
        damping[s.dadr] = b;
        ctrlArr[s.act] = torque + b * s.speed;
      }
      s.torque = torque;
      s.current = sp.idleA + sp.stallA * vScale * (Math.abs(torque) / Math.max(1e-6, stall));
      amps += s.current;
    }
    totalCurrentA = amps;
    // UBEC: a small droop below its current limit, then it folds back to hold the limit
    const vTarget = amps > ubecMaxA ? setV * (ubecMaxA / amps) : setV - UBEC_R_OHM * amps;
    supplyV += (vTarget - supplyV) * (1 - Math.exp(-PHYSICS_DT / UBEC_TAU_S));
    if (amps > ubecMaxA) sagTime += PHYSICS_DT;
  }

  function physicsStep() {
    const qpos = data.qpos;
    const qvel = data.qvel;
    const xfrc = data.xfrc_applied;
    for (let i = 0; i < 6; i++) xfrc[6 * torsoId + i] = 0;
    if (ctrl.shove && ctrl.shove.left > 0) {
      xfrc[6 * torsoId] = ctrl.shove.x;
      xfrc[6 * torsoId + 2] = ctrl.shove.z;
      ctrl.shove.left -= PHYSICS_DT;
    }
    ctrl.ctrlAccum += PHYSICS_DT;
    if (ctrl.ctrlAccum >= CONTROL_DT - 1e-9) {
      ctrl.ctrlAccum -= CONTROL_DT;
      controlStep();
    }
    // PWM frames: the driver sends a new pulse width per channel once per frame
    ctrl.pwmAccum += PHYSICS_DT;
    if (ctrl.pwmAccum >= 1 / pwmHz - 1e-9) {
      ctrl.pwmAccum -= 1 / pwmHz;
      for (let i = 0; i < servos.length; i++) servos[i].latched = servos[i].cmd;
    }
    // Fall detection, as the firmware does it: tilted past 50 degrees for 0.15 s cuts servo power
    const up = rotateVec(imuQuat, { x: 0, y: 1, z: 0 });
    ctrl.fallTimer = up.y < FALLEN_UP_Y ? ctrl.fallTimer + PHYSICS_DT : 0;
    if (ctrl.fallTimer > 0.15) ctrl.servosOff = true;
    updateServos(qpos, qvel, data.ctrl, model.dof_damping, model.dof_frictionloss);
    mj.mj_step(model, data);
    simTime += PHYSICS_DT;
    readImu();
    const sp = Math.hypot(qvel[0], qvel[1], qvel[2]);
    const runaway = !(sp < DIVERGED_SPEED);
    ctrl.runawayTime = runaway ? ctrl.runawayTime + PHYSICS_DT : 0;
    if (!Number.isFinite(sp) || ctrl.runawayTime > 0.03) ctrl.diverged = true;
  }

  function step(dt) {
    if (ctrl.diverged) return 0;
    accum += Math.max(0, dt);
    let n = 0;
    while (accum >= PHYSICS_DT && n < MAX_STEPS_PER_CALL) {
      physicsStep();
      accum -= PHYSICS_DT;
      n++;
    }
    if (n >= MAX_STEPS_PER_CALL) accum = 0;
    return n;
  }

  function pose(id) {
    const x = data.xpos;
    const q = data.xquat;
    return { x: x[3 * id], y: x[3 * id + 1], z: x[3 * id + 2], qw: q[4 * id], qx: q[4 * id + 1], qy: q[4 * id + 2], qz: q[4 * id + 3] };
  }

  function getState() {
    const q = imuQuat;
    const e = quatToEuler(q);
    const up = rotateVec(q, { x: 0, y: 1, z: 0 });
    const qpos = data.qpos;
    const qvel = data.qvel;
    const vBody = conjRotate(q, { x: qvel[0], y: qvel[1], z: qvel[2] });
    const r2d = 180 / Math.PI;
    const loadOf = (s) => (100 * Math.abs(s.torque)) / (s.spec.stallNm * clamp(supplyV / s.spec.ratedV, 0.3, 1.3));
    let maxLoad = 0;
    let hottest = '';
    servos.forEach(s => {
      const load = loadOf(s);
      if (load > maxLoad) {
        maxLoad = load;
        hottest = s.name;
      }
    });
    maxLoadSeen = Math.max(maxLoadSeen, maxLoad);
    peakCurrentA = Math.max(peakCurrentA, totalCurrentA);
    const sens = data.sensordata;
    legs.forEach((l, i) => { l.contact = sens[i] > 0.01; });
    return {
      t: simTime,
      supplyV,
      setV,
      ubecMaxA,
      sagTimeS: sagTime,
      held: false,
      walking: ctrl.walking,
      swayMm: { x: ctrl.swayX * 1000, z: ctrl.swayZ * 1000 },
      gait: ctrl.gait,
      posMm: { x: qpos[0] * 1000, y: qpos[1] * 1000, z: qpos[2] * 1000 },
      forwardSpeedMmS: vBody.x * 1000,
      rollDeg: e.roll * r2d,
      pitchDeg: e.pitch * r2d,
      yawDeg: e.yaw * r2d,
      fallen: up.y < FALLEN_UP_Y || ctrl.servosOff,
      servosOff: ctrl.servosOff,
      diverged: ctrl.diverged,
      contacts: legs.map(l => l.contact),
      feetMm: legs.map((l) => {
        const sx = data.site_xpos;
        return { x: sx[3 * l.site] * 1000, y: sx[3 * l.site + 1] * 1000, z: sx[3 * l.site + 2] * 1000 };
      }),
      ikReachable: legs.every(l => l.ikReachable),
      totalCurrentA,
      peakCurrentA,
      maxLoadPct: maxLoad,
      maxLoadSeenPct: maxLoadSeen,
      hottestJoint: hottest,
      joints: servos.map(s => ({
        name: s.name, cmdDeg: s.cmd * r2d, angleDeg: s.angle * r2d, torqueNm: s.torque, currentA: s.current,
        loadPct: loadOf(s)
      })),
      poses: {
        body: pose(torsoId),
        legs: legs.map(l => ({ bracket: pose(l.bodies[0]), thigh: pose(l.bodies[1]), shin: pose(l.bodies[2]) }))
      }
    };
  }

  let disposed = false;
  return {
    geometry: {
      L, W, H, l1, l2, footR, linkR, xSpan, zSpan, standH, hipY0, servo: spec, terrainBoxes, terrain, featureX,
      payload, frameMassKg, totalMassKg, comMm: { x: comBody.x * 1000, y: comBody.y * 1000, z: comBody.z * 1000 },
      imuMm: imuPart ? { x: imuPart.x * 1000, y: imuPart.y * 1000, z: imuPart.z * 1000 } : null,
      pwmHz, ubecMaxA, bodyMassKg: frameMassKg + payload.reduce((m, p) => m + p.massKg, 0)
    },
    setCommand({ speed, turn, walking, gait, level, comTrim: trim } = {}) {
      if (speed !== undefined) ctrl.speed = clamp(Number(speed) || 0, -0.25, 0.25);
      if (turn !== undefined) ctrl.turn = clamp(Number(turn) || 0, -1.5, 1.5);
      if (gait !== undefined && GAITS[gait]) ctrl.gait = gait;
      if (walking !== undefined) {
        if (walking && !ctrl.walking && ctrl.blend === 0) ctrl.phase = (GAITS[ctrl.gait] || GAITS.trot).startPhase || 0;
        ctrl.walking = Boolean(walking);
      }
      if (level !== undefined) ctrl.level = Boolean(level);
      if (trim !== undefined) ctrl.comTrim = Boolean(trim);
    },
    // Kept for the old test scripts: the MuJoCo robot starts standing, nothing to hold
    setBodyHold() {},
    setBodyHeight(h) { ctrl.bodyHeight = clamp(Number(h) || standH, 0.4 * (l1 + l2), l1 + l2 - 0.004); },
    setSupplyVoltage(v) { setV = clamp(Number(v) || 6, 3, 9); },
    shove(fx, fz, seconds) {
      ctrl.shove = { x: Number(fx) || 0, z: Number(fz) || 0, left: Math.max(0, Number(seconds) || 0) };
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

// +1 = body shifted right (left legs swinging, phase 0..0.4), -1 = shifted left (right legs, 0.5..0.9),
// with smooth crossings in the two four-foot pauses.
function sideSway(phase) {
  const ramp = (a, b, v0, v1) => {
    const u = clamp((phase - a) / (b - a), 0, 1);
    return v0 + (v1 - v0) * u * u * (3 - 2 * u);
  };
  if (phase < 0.4) return 1;
  if (phase < 0.5) return ramp(0.4, 0.5, 1, -1);
  if (phase < 0.9) return -1;
  return ramp(0.9, 1.0, -1, 1);
}

export const SHOVE_N = 4;
export const SHOVE_S = 0.25;

/**
 * Scripted tests. update(robot, t) is called every frame before stepping.
 * opts is read live, so a UI can change opts.speed (m/s) and opts.turn (rad/s) mid-run.
 */
export function createRobotScenario(name, robot, opts = {}) {
  const settle = 0.5;
  const speed = () => (Number.isFinite(Number(opts.speed)) ? Number(opts.speed) : 0.08);
  const turn = () => Number(opts.turn) || 0;
  if (name === 'stand') {
    return { label: 'Stand', update() { robot.setCommand({ walking: false }); } };
  }
  if (name === 'push') {
    let pushed = false;
    return {
      label: 'Side shove', update(r, t) {
        robot.setCommand({ walking: false });
        if (!pushed && t > 1.5) {
          pushed = true;
          robot.shove(0, SHOVE_N, SHOVE_S);
        }
      }
    };
  }
  const gait = name === 'creep' ? 'creep' : 'trot';
  return {
    label: GAITS[gait].label + ' forward', update(r, t) {
      robot.setCommand({ walking: t > settle, gait, speed: speed(), turn: turn() });
    }
  };
}

export const ROBOT_SCENARIOS = [
  { id: 'stand', label: 'Stand' },
  { id: 'trot', label: 'Trot' },
  { id: 'creep', label: 'Creep' },
  { id: 'push', label: 'Side shove' }
];
