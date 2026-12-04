// Full four-leg robot on Rapier.
//
// A free-floating body with four 3-DOF legs (hip roll, hip pitch, knee), every
// joint driven by the same hobby-servo model as the single-leg bench. Nothing
// holds the body up except the feet on the ground, and nothing tips it over
// except physics. A small gait controller plays the part of the firmware:
// trot or creep foot trajectories, 3-DOF leg IK, and IMU-based body leveling.
//
// Frames: X forward, Y up, Z right (right-handed). Units inside are SI.

import RAPIER from '@dimforge/rapier3d-compat';
import {
  SERVO_SPECS,
  PHYSICS_DT,
  GROUP_WORLD,
  GROUP_LEG,
  ServoJoint,
  solveLegIk,
  rotateVec,
  clamp
} from './sandbox3d-rapier-leg.js';

export { initRapier, SERVO_SPECS } from './sandbox3d-rapier-leg.js';

const MAX_STEPS_PER_CALL = 60;
const CONTROL_DT = 0.005;              // gait controller runs at 200 Hz, like a firmware loop
const LEVEL_RATE = 4;                  // 1/s: how fast the leveling integrator chases the tilt
const LEVEL_FILTER_HZ = 8;             // IMU low-pass before leveling, like a firmware complementary filter
const HEADING_GAIN = 2.5;              // 1/s: yaw-rate correction per radian of heading error
const LEVEL_MAX_M = 0.025;           // max leg-length correction
// Every link gets at least this much inertia on every axis (a 60 g servo housing alone has ~1e-5).
// Without it a shin spins about its own long axis with ~3e-7 kg*m2 next to 1e-3 of motor inertia,
// and the joint solver blows up on hard impacts.
const LINK_INERTIA_FLOOR = 2e-5;
const MIN_LEG_FRACTION = 0.5;           // shortest commanded hip-to-foot distance, as a fraction of L1+L2
const WORLD_HALF_Z = 10;               // m: the test floor is 20 m wide
const SLAB = 0.25;                     // m: half-thickness of terrain slabs; thick, so nothing tunnels through
const DIVERGED_SPEED = 8;              // m/s: a 20 cm robot never moves this fast, the solver blew up
const FALLEN_UP_Y = 0.64;              // body up-vector Y below this (tilt past 50 deg) counts as fallen

export const LEGS = [
  { id: 'FL', sx: 1, sz: -1 },
  { id: 'FR', sx: 1, sz: 1 },
  { id: 'RL', sx: -1, sz: -1 },
  { id: 'RR', sx: -1, sz: 1 }
];

export const GAITS = {
  trot: { label: 'Trot', duty: 0.55, freqHz: 2.2, offsets: [0, 0.5, 0.5, 0], liftMm: 24 },
  // Creep: left legs swing back to back (RL then FL), a pause while the body shifts, then the right legs.
  creep: { label: 'Creep', duty: 0.8, freqHz: 0.8, offsets: [0.6, 0.1, 0.8, 0.3], liftMm: 30, earlyLift: true, swayMm: 18, startPhase: 0.9 }
};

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

export const TERRAINS = {
  flat: { label: 'Flat' },
  step: { label: 'Step 20 mm' },
  trench: { label: 'Trench gap' },
  ramp: { label: 'Ramp 10°' }
};

function quatToEuler(q) {
  // pitch: nose up is positive. roll: right side down is positive. yaw: turning left is positive.
  const f = rotateVec(q, { x: 1, y: 0, z: 0 });
  const r = rotateVec(q, { x: 0, y: 0, z: 1 });
  return {
    pitch: Math.asin(clamp(f.y, -1, 1)),
    roll: Math.asin(clamp(-r.y, -1, 1)),
    yaw: Math.atan2(-f.z, f.x)
  };
}

function conjRotate(q, v) {
  return rotateVec({ w: q.w, x: -q.x, y: -q.y, z: -q.z }, v);
}

/**
 * opts: { servoId, lengthMm, widthMm, deckMm, hipOffsetMm, l1Mm, l2Mm, kneeDir,
 *         bodyMassKg, supplyV, footFriction, terrain }
 */
export function createRobot(opts = {}) {
  const spec = SERVO_SPECS[opts.servoId] || SERVO_SPECS.mg996r;
  const L = (Number(opts.lengthMm) || 150) / 1000;
  const W = (Number(opts.widthMm) || 82) / 1000;
  const H = ((Number(opts.deckMm) || 32) + 8) / 1000;
  const hipOff = (Number(opts.hipOffsetMm) || 22) / 1000;
  const l1 = (Number(opts.l1Mm) || 55) / 1000;
  const l2 = (Number(opts.l2Mm) || 60) / 1000;
  const kneeDir = opts.kneeDir === 'insect' ? 'insect' : 'dog';
  const bodyMassKg = Math.max(0.1, Number(opts.bodyMassKg) || 0.45);
  const friction = Number(opts.footFriction) || 0.9;
  const footR = 0.006;
  const linkR = 0.006;
  const xSpan = L * 0.42;
  const zSpan = W / 2 + hipOff;
  const standH = Math.min(l1 + l2 - 0.008, (l1 + l2) * 0.76);
  let supplyV = Number(opts.supplyV) || 6.0;

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = PHYSICS_DT;
  world.numSolverIterations = 8;
  world.lengthUnit = 0.1;              // contact tolerances sized for a 10 cm robot, not a 1 m one

  // ---- Terrain (static) ----
  const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const groundCols = [];
  const terrainBoxes = [];
  function addGroundBox(cx, cy, cz, hx, hy, hz, rotZ = 0) {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz)
      .setFriction(friction).setCollisionGroups(GROUP_WORLD);
    if (rotZ) desc.setRotation({ w: Math.cos(rotZ / 2), x: 0, y: 0, z: Math.sin(rotZ / 2) });
    groundCols.push(world.createCollider(desc, groundBody));
    terrainBoxes.push({ cx, cy, cz, hx, hy, hz, rotZ });
  }
  const terrain = TERRAINS[opts.terrain] ? opts.terrain : 'flat';
  const featureX = 0.22;
  if (terrain === 'trench') {
    const gap = 0.048;
    const depth = 0.022;
    // One base slab whose top is the pit floor, and two rim blocks on it: no seams inside the pit
    addGroundBox(0, -depth - SLAB, 0, 20, SLAB, WORLD_HALF_Z);
    addGroundBox(featureX / 2 - 10, -depth / 2, 0, 10 + featureX / 2, depth / 2, WORLD_HALF_Z);
    addGroundBox(featureX + gap + 10, -depth / 2, 0, 10, depth / 2, WORLD_HALF_Z);
  } else {
    addGroundBox(0, -SLAB, 0, 20, SLAB, WORLD_HALF_Z);
    if (terrain === 'step') {
      addGroundBox(featureX + 10, 0.02 - SLAB, 0, 10, SLAB, WORLD_HALF_Z);
    } else if (terrain === 'ramp') {
      const ang = (10 * Math.PI) / 180;
      const len = 0.5;
      // Ramp plate rising from featureX, then a plateau
      addGroundBox(featureX + (len / 2) * Math.cos(ang) + SLAB * Math.sin(ang), (len / 2) * Math.sin(ang) - SLAB * Math.cos(ang), 0, len / 2, SLAB, WORLD_HALF_Z, ang);
      const topY = len * Math.sin(ang);
      addGroundBox(featureX + len * Math.cos(ang) + 10, topY - SLAB, 0, 10, SLAB, WORLD_HALF_Z);
    }
  }

  // ---- Body ----
  const hipY0 = l1 + l2 + footR + 0.004;
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(0, hipY0, 0).setCanSleep(false)
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(L / 2, H / 2, W / 2).setMass(bodyMassKg)
      .setFriction(0.6).setCollisionGroups(GROUP_LEG),
    body
  );
  // The four hip-roll servos are bolted to the frame at its corners: their mass belongs to the
  // body and gives it its real roll and pitch inertia.
  LEGS.forEach((def) => {
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.01, 0.01, 0.01)
        .setTranslation(def.sx * xSpan, 0, def.sz * (W / 2 - 0.01))
        .setMass(spec.massKg).setCollisionGroups(GROUP_LEG),
      body
    );
  });

  // ---- Legs ----
  const IDENT = { w: 1, x: 0, y: 0, z: 0 };
  const arm = spec.armatureKgM2;
  const X = { x: 1, y: 0, z: 0 };
  const Z = { x: 0, y: 0, z: 1 };
  const O = { x: 0, y: 0, z: 0 };
  const linkDesc = (x, y, z, inertia) => RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(x, y, z).setCanSleep(false)
    .setAdditionalMassProperties(0, O, inertia, IDENT);

  const legs = LEGS.map((def) => {
    const hx = def.sx * xSpan;
    const hz = def.sz * zSpan;
    const bracket = world.createRigidBody(linkDesc(hx, hipY0, hz, { x: arm + LINK_INERTIA_FLOOR, y: LINK_INERTIA_FLOOR, z: LINK_INERTIA_FLOOR }));
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.012, 0.012, 0.012)
      .setMass(0.01 + spec.massKg).setCollisionGroups(GROUP_LEG), bracket);
    const thigh = world.createRigidBody(linkDesc(hx, hipY0, hz, { x: LINK_INERTIA_FLOOR, y: LINK_INERTIA_FLOOR, z: arm + LINK_INERTIA_FLOOR }));
    world.createCollider(RAPIER.ColliderDesc.capsule(l1 / 2 - linkR, linkR).setTranslation(0, -l1 / 2, 0)
      .setMass(0.025).setCollisionGroups(GROUP_LEG), thigh);
    world.createCollider(RAPIER.ColliderDesc.cuboid(0.01, 0.01, 0.01).setTranslation(0, -0.012, 0)
      .setMass(spec.massKg).setCollisionGroups(GROUP_LEG), thigh);
    const shin = world.createRigidBody(linkDesc(hx, hipY0 - l1, hz, { x: LINK_INERTIA_FLOOR, y: LINK_INERTIA_FLOOR, z: arm + LINK_INERTIA_FLOOR }));
    world.createCollider(RAPIER.ColliderDesc.capsule(l2 / 2 - linkR, linkR * 0.8).setTranslation(0, -l2 / 2, 0)
      .setMass(0.02).setCollisionGroups(GROUP_LEG), shin);
    const footCol = world.createCollider(RAPIER.ColliderDesc.ball(footR).setTranslation(0, -l2, 0)
      .setMass(0.005).setFriction(friction).setCollisionGroups(GROUP_LEG), shin);

    const jRoll = world.createImpulseJoint(RAPIER.JointData.revolute({ x: hx, y: 0, z: hz }, O, X), body, bracket, true);
    const jHip = world.createImpulseJoint(RAPIER.JointData.revolute(O, O, Z), bracket, thigh, true);
    const jKnee = world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -l1, z: 0 }, O, Z), thigh, shin, true);
    [jRoll, jHip, jKnee].forEach(j => j.setContactsEnabled(false));
    jRoll.setLimits(-0.6, 0.6);
    jHip.setLimits(-1.9, 1.9);
    jKnee.setLimits(-2.6, 2.6);

    return {
      def,
      hip: { x: hx, z: hz },
      bracket,
      thigh,
      shin,
      footCol,
      servos: [
        new ServoJoint(`${def.id} roll`, jRoll, body, bracket, X, spec),
        new ServoJoint(`${def.id} hip`, jHip, bracket, thigh, Z, spec),
        new ServoJoint(`${def.id} knee`, jKnee, thigh, shin, Z, spec)
      ],
      target: { x: 0, y: -standH, z: 0 },
      contact: false,
      ikReachable: true
    };
  });
  const allServos = legs.flatMap(l => l.servos);
  const allBodies = [body, ...legs.flatMap(l => [l.bracket, l.thigh, l.shin])];

  // ---- Controller state ----
  const ctrl = {
    gait: 'trot',
    speed: 0,            // m/s forward command
    turn: 0,             // rad/s yaw command
    walking: false,
    phase: 0,
    level: true,
    bodyHeight: standH,
    clampY: hipY0,       // while not null the body is held (setup only)
    ctrlAccum: 0,
    imuPitch: 0,
    imuRoll: 0,
    levelPitch: 0,
    levelRoll: 0,
    headingTarget: 0,
    kinematic: false,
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

  function setFootTargetsFromGait() {
    const g = GAITS[ctrl.gait] || GAITS.trot;
    const q = body.rotation();
    const e = quatToEuler(q);
    const a = 1 - Math.exp(-2 * Math.PI * LEVEL_FILTER_HZ * CONTROL_DT);
    ctrl.imuPitch += (e.pitch - ctrl.imuPitch) * a;
    ctrl.imuRoll += (e.roll - ctrl.imuRoll) * a;
    if (ctrl.level) {
      // Integrate the tilt into a body correction, the way a slow leveling loop does on hardware
      ctrl.levelPitch = clamp(ctrl.levelPitch + LEVEL_RATE * ctrl.imuPitch * CONTROL_DT, -0.35, 0.35);
      ctrl.levelRoll = clamp(ctrl.levelRoll + LEVEL_RATE * ctrl.imuRoll * CONTROL_DT, -0.35, 0.35);
    } else {
      ctrl.levelPitch = 0;
      ctrl.levelRoll = 0;
    }
    // Gyro heading hold: steer back toward the commanded heading, as the firmware does with the IMU yaw
    let turn = ctrl.turn;
    if (ctrl.walking) {
      ctrl.headingTarget += ctrl.turn * CONTROL_DT;
      let err = ctrl.headingTarget - e.yaw;
      err = Math.atan2(Math.sin(err), Math.cos(err));
      turn += clamp(HEADING_GAIN * err, -0.8, 0.8);
    } else {
      ctrl.headingTarget = e.yaw;
    }
    const moving = ctrl.walking || ctrl.blend > 0;
    const tStance = g.duty / g.freqHz;
    const plan = [];
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      const p = (ctrl.phase + g.offsets[i]) % 1;
      // Stance sweep needed at this hip for the commanded forward speed and yaw rate
      const strideX = moving ? ctrl.blend * (ctrl.speed + turn * leg.hip.z) * tStance : 0;
      const strideZ = moving ? ctrl.blend * (-turn * leg.hip.x) * tStance : 0;
      let x = 0;
      let z = 0;
      let lift = 0;
      if (!moving) {
        x = 0;
      } else if (p < g.duty) {
        const s = p / g.duty;
        x = strideX * (0.5 - s);
        z = strideZ * (0.5 - s);
      } else {
        const u = (p - g.duty) / (1 - g.duty);
        const eased = u * u * (3 - 2 * u);
        x = strideX * (-0.5 + eased);
        z = strideZ * (-0.5 + eased);
        // Lift early, set down late: the foot clears an edge before it moves forward over it
        const arch = Math.sin(Math.PI * u);
        lift = ctrl.blend * (g.liftMm / 1000) * (g.earlyLift ? Math.sqrt(arch) : arch);
      }
      plan.push({ x, z, lift });
    }
    // Static gait: lean the body away from the side whose legs are about to swing, so the
    // centre of mass sits inside the triangle of the three feet that stay down.
    ctrl.swayX = 0;
    const swayTarget = moving && g.swayMm ? ctrl.blend * (g.swayMm / 1000) * sideSway(ctrl.phase) : 0;
    ctrl.swayZ += (swayTarget - ctrl.swayZ) * 0.06;
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      const { lift } = plan[i];
      const x = plan[i].x - ctrl.swayX;
      const z = plan[i].z - ctrl.swayZ;
      // IMU leveling through leg length: shorten the high side, extend the low side
      const level = clamp(leg.hip.x * Math.tan(ctrl.levelPitch) - leg.hip.z * Math.tan(ctrl.levelRoll), -LEVEL_MAX_M, LEVEL_MAX_M);
      leg.target = { x, y: -ctrl.bodyHeight + lift + level, z };
      applyLegIk(leg);
    }
  }

  function applyLegIk(leg) {
    // Keep every target inside the leg's safe workspace: never folded past ~120 deg of knee,
    // never locked straight. Firmware clamps the same way so a servo is never driven into its stop.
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
    // Ramp the stride in and out over about one gait cycle instead of jumping the feet
    const goal = ctrl.walking ? 1 : 0;
    const rate = CONTROL_DT * g.freqHz;
    ctrl.blend = goal > ctrl.blend ? Math.min(goal, ctrl.blend + rate) : Math.max(goal, ctrl.blend - rate);
    if (ctrl.walking || ctrl.blend > 0) ctrl.phase = (ctrl.phase + CONTROL_DT * g.freqHz) % 1;
    setFootTargetsFromGait();
  }

  // Setup only: the body hangs from a kinematic "crane" so the legs can unfold and take the
  // load gently. Teleporting a dynamic body every step would cancel the joint motors.
  function holdBody() {
    if (!ctrl.kinematic) {
      body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
      ctrl.kinematic = true;
    }
    body.setNextKinematicTranslation({ x: 0, y: ctrl.clampY, z: 0 });
    body.setNextKinematicRotation({ w: 1, x: 0, y: 0, z: 0 });
  }

  function releaseBody() {
    if (!ctrl.kinematic) return;
    body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    ctrl.kinematic = false;
  }

  function physicsStep() {
    for (let i = 0; i < allBodies.length; i++) {
      allBodies[i].resetForces(false);
      allBodies[i].resetTorques(false);
    }
    if (ctrl.shove && ctrl.shove.left > 0) {
      body.addForce({ x: ctrl.shove.x, y: 0, z: ctrl.shove.z }, true);
      ctrl.shove.left -= PHYSICS_DT;
    }
    ctrl.ctrlAccum += PHYSICS_DT;
    if (ctrl.ctrlAccum >= CONTROL_DT) {
      ctrl.ctrlAccum -= CONTROL_DT;
      controlStep();
    }
    if (ctrl.clampY !== null) holdBody();
    else releaseBody();
    // Fall detection, as the firmware does it: tilted past 50 degrees for 0.15 s cuts servo power
    const up = rotateVec(body.rotation(), { x: 0, y: 1, z: 0 });
    ctrl.fallTimer = up.y < FALLEN_UP_Y ? ctrl.fallTimer + PHYSICS_DT : 0;
    if (ctrl.fallTimer > 0.15) ctrl.servosOff = true;
    for (let i = 0; i < allServos.length; i++) {
      if (ctrl.servosOff) allServos[i].relax();
      else allServos[i].update(supplyV);
    }
    world.step();
    simTime += PHYSICS_DT;
    const v = body.linvel();
    const sp = Math.hypot(v.x, v.y, v.z);
    // A single fast step happens when a fallen body is pushed back out of the ground; only a
    // sustained runaway (or NaN) means the solver has really blown up.
    const runaway = !(sp < DIVERGED_SPEED) && !ctrl.kinematic;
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

  function footInContact(leg) {
    for (let i = 0; i < groundCols.length; i++) {
      let hit = false;
      world.contactPair(leg.footCol, groundCols[i], (m) => {
        if (m.numContacts() > 0) hit = true;
      });
      if (hit) return true;
    }
    return false;
  }

  function pose(b) {
    const t = b.translation();
    const r = b.rotation();
    return { x: t.x, y: t.y, z: t.z, qx: r.x, qy: r.y, qz: r.z, qw: r.w };
  }

  function getState() {
    const q = body.rotation();
    const e = quatToEuler(q);
    const up = rotateVec(q, { x: 0, y: 1, z: 0 });
    const t = body.translation();
    const v = body.linvel();
    const vBody = conjRotate(q, v);
    const r2d = 180 / Math.PI;
    let totalA = 0;
    let maxLoad = 0;
    let hottest = '';
    allServos.forEach(s => {
      totalA += s.current;
      const vScale = clamp(supplyV / s.spec.ratedV, 0.3, 1.3);
      const load = (100 * Math.abs(s.torque)) / (s.spec.stallNm * vScale);
      if (load > maxLoad) {
        maxLoad = load;
        hottest = s.name;
      }
    });
    if (ctrl.clampY === null) maxLoadSeen = Math.max(maxLoadSeen, maxLoad);
    legs.forEach(l => { l.contact = footInContact(l); });
    return {
      t: simTime,
      supplyV,
      held: ctrl.clampY !== null,
      walking: ctrl.walking,
      swayMm: { x: ctrl.swayX * 1000, z: ctrl.swayZ * 1000 },
      gait: ctrl.gait,
      posMm: { x: t.x * 1000, y: t.y * 1000, z: t.z * 1000 },
      forwardSpeedMmS: vBody.x * 1000,
      rollDeg: e.roll * r2d,
      pitchDeg: e.pitch * r2d,
      yawDeg: e.yaw * r2d,
      fallen: up.y < FALLEN_UP_Y || ctrl.servosOff,
      servosOff: ctrl.servosOff,
      diverged: ctrl.diverged,
      contacts: legs.map(l => l.contact),
      ikReachable: legs.every(l => l.ikReachable),
      totalCurrentA: totalA,
      maxLoadPct: maxLoad,
      maxLoadSeenPct: maxLoadSeen,
      hottestJoint: hottest,
      joints: allServos.map(s => ({
        name: s.name, cmdDeg: s.cmd * r2d, angleDeg: s.angle * r2d, torqueNm: s.torque, currentA: s.current,
        loadPct: (100 * Math.abs(s.torque)) / (s.spec.stallNm * clamp(supplyV / s.spec.ratedV, 0.3, 1.3))
      })),
      poses: {
        body: pose(body),
        legs: legs.map(l => ({ bracket: pose(l.bracket), thigh: pose(l.thigh), shin: pose(l.shin) }))
      }
    };
  }

  return {
    geometry: {
      L, W, H, l1, l2, footR, linkR, xSpan, zSpan, standH, hipY0, bodyMassKg, servo: spec, terrainBoxes, terrain, featureX,
      totalMassKg: allBodies.reduce((m, b) => m + b.mass(), 0)
    },
    setCommand({ speed, turn, walking, gait, level } = {}) {
      if (speed !== undefined) ctrl.speed = clamp(Number(speed) || 0, -0.25, 0.25);
      if (turn !== undefined) ctrl.turn = clamp(Number(turn) || 0, -1.5, 1.5);
      if (gait !== undefined && GAITS[gait]) ctrl.gait = gait;
      if (walking !== undefined) {
        if (walking && !ctrl.walking && ctrl.blend === 0) ctrl.phase = (GAITS[ctrl.gait] || GAITS.trot).startPhase || 0;
        ctrl.walking = Boolean(walking);
      }
      if (level !== undefined) ctrl.level = Boolean(level);
    },
    setBodyHold(y) { ctrl.clampY = y == null ? null : Number(y); },
    setBodyHeight(h) { ctrl.bodyHeight = clamp(Number(h) || standH, 0.4 * (l1 + l2), l1 + l2 - 0.004); },
    setSupplyVoltage(v) { supplyV = clamp(Number(v) || 6, 3, 9); },
    // A hand shove: a horizontal force (N) held on the body for a moment (s)
    shove(fx, fz, seconds) {
      ctrl.shove = { x: Number(fx) || 0, z: Number(fz) || 0, left: Math.max(0, Number(seconds) || 0) };
    },
    step,
    getState,
    dispose: () => world.free()
  };
}

/**
 * Scripted tests. update(robot, t) is called every frame before stepping.
 * opts is read live, so a UI can change opts.speed (m/s) and opts.turn (rad/s) mid-run.
 */
export function createRobotScenario(name, robot, opts = {}) {
  const g = robot.geometry;
  const standY = g.standH + g.footR;
  const settle = 0.8;
  const speed = () => (Number.isFinite(Number(opts.speed)) ? Number(opts.speed) : 0.08);
  const turn = () => Number(opts.turn) || 0;

  // Lower the robot from a crane onto its feet, then let go
  function setup(t) {
    if (t < settle) {
      const u = Math.min(1, t / (settle * 0.8));
      const ease = u * u * (3 - 2 * u);
      robot.setBodyHold(g.hipY0 + (standY + 0.002 - g.hipY0) * ease);
      return true;
    }
    robot.setBodyHold(null);
    return false;
  }

  if (name === 'stand') {
    return {
      label: 'Stand', update(r, t) {
        setup(t);
        robot.setCommand({ walking: false });
      }
    };
  }
  if (name === 'push') {
    let pushed = false;
    return {
      label: 'Side shove', update(r, t) {
        setup(t);
        robot.setCommand({ walking: false });
        if (!pushed && t > 2) {
          pushed = true;
          robot.shove(0, SHOVE_N, SHOVE_S);
        }
      }
    };
  }
  const gait = name === 'creep' ? 'creep' : 'trot';
  return {
    label: GAITS[gait].label + ' forward', update(r, t) {
      if (setup(t)) {
        robot.setCommand({ walking: false, gait });
        return;
      }
      robot.setCommand({ walking: t > settle + 0.5, gait, speed: speed(), turn: turn() });
    }
  };
}

export const SHOVE_N = 4;
export const SHOVE_S = 0.25;

export const ROBOT_SCENARIOS = [
  { id: 'stand', label: 'Stand' },
  { id: 'trot', label: 'Trot' },
  { id: 'creep', label: 'Creep' },
  { id: 'push', label: 'Side shove' }
];
