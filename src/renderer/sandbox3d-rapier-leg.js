// Single-leg physics prototype on Rapier.
//
// One 3-DOF leg (hip abduction, hip pitch, knee) built from real rigid bodies and
// motorized revolute joints, hanging from a sled that can only slide up and down.
// The sled carries the leg's share of the robot's weight, so the leg has to hold
// it up through foot contact with the ground, the way a real leg does.
//
// Each joint is driven by a hobby-servo model rather than an ideal motor. The
// servo's controller turns position error into PWM duty, and the geared DC motor
// turns duty into torque:  torque = stall * (duty - speed / noLoadSpeed).
// That one line gives the speed limit, the torque-speed curve and back-EMF damping.
// Stall torque and no-load speed scale with supply voltage. Deadband and gear lash
// are modeled together as a small zone around the target with no holding torque,
// and the gearbox's reflected rotor inertia is added to each driven link.
// The torque is applied directly to the two bodies of each joint, so the reported
// torque and current are exactly what the simulation used.
//
// Units inside the simulation are SI (m, kg, s, rad). The module has no DOM code,
// so it runs the same in the app and in headless tests.

import RAPIER from '@dimforge/rapier3d-compat';

// Approximate vendor figures. stallNm and freeRadS are at ratedV and scale
// linearly with supply voltage; current at stall scales the same way.
// armatureKgM2 (rotor inertia seen through the gearbox) is an estimate.
export const SERVO_SPECS = {
  mg90s: {
    label: 'MG90S', ratedV: 6.0, stallNm: 0.216, freeRadS: 13.1,
    stallA: 0.7, idleA: 0.01, deadbandDeg: 0.6, lashDeg: 1.5, massKg: 0.0134, armatureKgM2: 0.0002
  },
  mg996r: {
    label: 'MG996R', ratedV: 6.0, stallNm: 1.079, freeRadS: 7.48,
    stallA: 2.5, idleA: 0.01, deadbandDeg: 0.5, lashDeg: 1.0, massKg: 0.055, armatureKgM2: 0.001
  },
  ds3218: {
    label: 'DS3218', ratedV: 6.8, stallNm: 2.109, freeRadS: 7.48,
    stallA: 3.0, idleA: 0.01, deadbandDeg: 0.3, lashDeg: 0.7, massKg: 0.060, armatureKgM2: 0.0012
  }
};

export const PHYSICS_DT = 0.001;           // 1 kHz
const MAX_STEPS_PER_CALL = 60;
const FULL_DUTY_ERR_RAD = 0.05;     // ~3 deg past the lash zone gives full duty
const HOLD_DAMPING = 0.002;         // N*m*s/rad of gear friction inside the lash zone
const UNPOWERED_DAMPING = 0.01;   // N*m*s/rad viscous back-drive friction of an unpowered geared servo
const BACKDRIVE_FRACTION = 0.12;  // static back-drive torque of an unpowered servo, as a fraction of stall
const MOTOR_SIGN = 1;              // Rapier's joint-velocity sign relative to relativeAngle()
const SLED_X_SPRING = 60;           // N/m: how firmly the other legs hold the body fore/aft
const SLED_X_DAMPING = 6;           // N*s/m

// Collision groups: (membership << 16) | filter
export const GROUP_WORLD = (0x0001 << 16) | 0x0002;
export const GROUP_LEG = (0x0002 << 16) | 0x0001;

let rapierReady = null;
export function initRapier() {
  if (!rapierReady) rapierReady = RAPIER.init();
  return rapierReady;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// Rotate vector v by unit quaternion q.
export function rotateVec(q, v) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx)
  };
}

// Angle of child relative to parent about a unit axis given in the parent frame.
function relativeAngle(parent, child, axis) {
  const p = parent.rotation();
  const c = child.rotation();
  const w = p.w * c.w + p.x * c.x + p.y * c.y + p.z * c.z;
  const x = p.w * c.x - p.x * c.w - p.y * c.z + p.z * c.y;
  const y = p.w * c.y + p.x * c.z - p.y * c.w - p.z * c.x;
  const z = p.w * c.z - p.x * c.y + p.y * c.x - p.z * c.w;
  return wrapAngle(2 * Math.atan2(x * axis.x + y * axis.y + z * axis.z, w));
}

function relativeSpeed(parent, child, axis) {
  const wa = parent.angvel();
  const wb = child.angvel();
  const a = rotateVec(parent.rotation(), axis);
  return (wb.x - wa.x) * a.x + (wb.y - wa.y) * a.y + (wb.z - wa.z) * a.z;
}

/**
 * Two-link sagittal IK. Foot target (x forward, y up) relative to the hip pitch axis.
 * Angles are 0 with the leg hanging straight down; positive swings the link forward.
 * kneeDir 'dog' puts the knee behind the hip-foot line, 'insect' in front.
 */
export function solveLegIk(footX, footY, l1, l2, kneeDir = 'dog') {
  const reachMax = l1 + l2 - 1e-4;
  const reachMin = Math.abs(l1 - l2) + 1e-4;
  let d = Math.hypot(footX, footY);
  const reachable = d <= reachMax && d >= reachMin;
  d = clamp(d, reachMin, reachMax);
  const phi = Math.atan2(footX, -footY);
  const alpha = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const beta = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  const kneeBend = Math.PI - beta;
  return kneeDir === 'insect'
    ? { hip: phi + alpha, knee: -kneeBend, reachable }
    : { hip: phi - alpha, knee: kneeBend, reachable };
}

export class ServoJoint {
  constructor(name, joint, parent, child, axis, spec) {
    this.name = name;
    this.joint = joint;
    this.parent = parent;
    this.child = child;
    this.axis = axis;
    this.spec = spec;
    this.cmd = 0;
    this.angle = 0;
    this.speed = 0;
    this.torque = 0;
    this.availTorque = spec.stallNm;
    this.current = 0;
    this.duty = 0;
    // The geared DC motor runs inside the solver as a force-based velocity motor, so its
    // back-EMF damping is integrated implicitly and stays stable even on a light body.
    joint.configureMotorModel(RAPIER.MotorModel.ForceBased);
  }

  // Sets the motor for this physics step. A geared DC motor gives
  //   torque = stall * (duty - speed / freeSpeed) = (stall / freeSpeed) * (duty * freeSpeed - speed),
  // capped at the stall torque: a velocity motor aiming at duty * freeSpeed with that damping.
  update(volts) {
    const s = this.spec;
    const vScale = clamp(volts / s.ratedV, 0.3, 1.3);
    const stall = s.stallNm * vScale;
    const freeSpeed = s.freeRadS * vScale;
    const zone = ((s.deadbandDeg + s.lashDeg * 0.5) * Math.PI) / 180;

    this.angle = relativeAngle(this.parent, this.child, this.axis);
    this.speed = relativeSpeed(this.parent, this.child, this.axis);
    const err = wrapAngle(this.cmd - this.angle);

    let torque;
    if (Math.abs(err) <= zone) {
      // Inside deadband + lash: the gears float, only friction acts
      this.duty = 0;
      this.setMotor(0, HOLD_DAMPING, stall);
      torque = -HOLD_DAMPING * this.speed;
    } else {
      const eEff = err - Math.sign(err) * zone;
      this.duty = clamp(eEff / FULL_DUTY_ERR_RAD, -1, 1);
      this.setMotor(this.duty * freeSpeed, stall / freeSpeed, stall);
      torque = clamp(stall * (this.duty - this.speed / freeSpeed), -stall, stall);
    }

    this.torque = torque;
    this.availTorque = stall * Math.max(0, 1 - Math.abs(this.speed) / freeSpeed);
    this.current = s.idleA + s.stallA * vScale * (Math.abs(torque) / Math.max(1e-6, stall));
  }

  // Power cut (firmware detached the servo): only the gear train's back-drive friction remains.
  // Hobby servo gear trains are hard to back-drive: friction up to ~12% of stall.
  relax() {
    this.angle = relativeAngle(this.parent, this.child, this.axis);
    this.speed = relativeSpeed(this.parent, this.child, this.axis);
    this.duty = 0;
    const hold = BACKDRIVE_FRACTION * this.spec.stallNm;
    this.setMotor(0, hold / 0.05 + UNPOWERED_DAMPING, hold);
    this.torque = clamp(-this.speed * (hold / 0.05), -hold, hold);
    this.availTorque = 0;
    this.current = 0;
  }

  setMotor(targetVel, damping, maxTorque) {
    this.joint.configureMotorVelocity(MOTOR_SIGN * targetVel, damping);
    this.joint.setMotorMaxForce(maxTorque);
  }
}

/**
 * Builds the leg rig. Call `await initRapier()` once before this.
 * opts: { servoId, l1Mm, l2Mm, loadKg, kneeDir, supplyV, footFriction }
 */
export function createLegRig(opts = {}) {
  const spec = SERVO_SPECS[opts.servoId] || SERVO_SPECS.mg996r;
  const l1 = (Number(opts.l1Mm) || 55) / 1000;
  const l2 = (Number(opts.l2Mm) || 60) / 1000;
  const footR = 0.006;
  const linkR = 0.006;
  const kneeDir = opts.kneeDir === 'insect' ? 'insect' : 'dog';
  const loadKg = Math.max(0.02, Number(opts.loadKg) || 0.3);
  let supplyV = Number(opts.supplyV) || 6.0;

  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = PHYSICS_DT;
  world.numSolverIterations = 8;

  // Ground and an optional obstacle block (both static)
  const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const groundCol = world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.5, 0.02, 0.5).setTranslation(0, -0.02, 0)
      .setFriction(Number(opts.footFriction) || 0.9)
      .setCollisionGroups(GROUP_WORLD),
    groundBody
  );
  let blockCol = null;

  // Start with the leg hanging straight down, foot just above the ground
  const hipY0 = l1 + l2 + footR + 0.004;
  const hip = { x: 0, y: hipY0, z: 0 };

  // Sled: carries the load. It slides vertically, and forward/back on a soft
  // spring that stands in for the other legs holding the body in place. Locking
  // it horizontally would make the two pitch servos fight each other through
  // the foot, which a real body avoids by shifting slightly.
  const sled = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(hip.x, hip.y, hip.z)
      .enabledTranslations(true, true, false)
      .lockRotations()
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.02, 0.012, 0.02).setTranslation(0, 0.03, 0)
      .setMass(loadKg).setCollisionGroups(GROUP_LEG),
    sled
  );

  // Hip bracket: rotates about X (abduction), carries the hip-pitch servo
  // Reflected rotor inertia of the servo driving each link, about the joint axis
  const IDENT = { w: 1, x: 0, y: 0, z: 0 };
  const arm = spec.armatureKgM2;
  const linkDesc = (x, y, z, inertia) => RAPIER.RigidBodyDesc.dynamic()
    .setTranslation(x, y, z)
    .setAdditionalMassProperties(0, { x: 0, y: 0, z: 0 }, inertia, IDENT);

  const bracket = world.createRigidBody(linkDesc(hip.x, hip.y, hip.z, { x: arm, y: 0, z: 0 }));
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.012, 0.012, 0.012).setTranslation(0, 0, 0)
      .setMass(0.01 + spec.massKg).setCollisionGroups(GROUP_LEG),
    bracket
  );

  // Thigh: rotates about Z at the hip, carries the knee servo near the hip
  const thigh = world.createRigidBody(linkDesc(hip.x, hip.y, hip.z, { x: 0, y: 0, z: arm }));
  world.createCollider(
    RAPIER.ColliderDesc.capsule(l1 / 2 - linkR, linkR).setTranslation(0, -l1 / 2, 0)
      .setMass(0.025).setCollisionGroups(GROUP_LEG),
    thigh
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(0.01, 0.01, 0.01).setTranslation(0, -0.012, 0)
      .setMass(spec.massKg).setCollisionGroups(GROUP_LEG),
    thigh
  );

  // Shin with a rubber foot ball at the end
  const shin = world.createRigidBody(linkDesc(hip.x, hip.y - l1, hip.z, { x: 0, y: 0, z: arm }));
  world.createCollider(
    RAPIER.ColliderDesc.capsule(l2 / 2 - linkR, linkR * 0.8).setTranslation(0, -l2 / 2, 0)
      .setMass(0.02).setCollisionGroups(GROUP_LEG),
    shin
  );
  const footCol = world.createCollider(
    RAPIER.ColliderDesc.ball(footR).setTranslation(0, -l2, 0)
      .setMass(0.005).setFriction(Number(opts.footFriction) || 0.9)
      .setCollisionGroups(GROUP_LEG),
    shin
  );

  const X = { x: 1, y: 0, z: 0 };
  const Z = { x: 0, y: 0, z: 1 };
  const O = { x: 0, y: 0, z: 0 };
  const jAbd = world.createImpulseJoint(RAPIER.JointData.revolute(O, O, X), sled, bracket, true);
  const jHip = world.createImpulseJoint(RAPIER.JointData.revolute(O, O, Z), bracket, thigh, true);
  const jKnee = world.createImpulseJoint(RAPIER.JointData.revolute({ x: 0, y: -l1, z: 0 }, O, Z), thigh, shin, true);
  [jAbd, jHip, jKnee].forEach(j => j.setContactsEnabled(false));
  jAbd.setLimits(-0.6, 0.6);
  jHip.setLimits(-1.9, 1.9);
  jKnee.setLimits(-2.6, 2.6);

  const servos = [
    new ServoJoint('Hip roll', jAbd, sled, bracket, X, spec),
    new ServoJoint('Hip pitch', jHip, bracket, thigh, Z, spec),
    new ServoJoint('Knee', jKnee, thigh, shin, Z, spec)
  ];

  let simTime = 0;
  let accum = 0;
  let clampY = null;
  let lastFootTarget = { x: 0, y: -(l1 + l2) };
  let ikReachable = true;

  function setClamp(y) {
    clampY = y == null ? null : Number(y);
    if (clampY !== null) {
      const t = sled.translation();
      sled.setTranslation({ x: t.x, y: clampY, z: t.z }, true);
      sled.setLinvel({ x: 0, y: 0, z: 0 }, true);
    }
  }

  function setFootTarget(x, y, rollRad = 0) {
    lastFootTarget = { x, y };
    const ik = solveLegIk(x, y, l1, l2, kneeDir);
    ikReachable = ik.reachable;
    servos[0].cmd = rollRad;
    servos[1].cmd = ik.hip;
    servos[2].cmd = ik.knee;
  }

  function setBlock(block) {
    if (blockCol) {
      world.removeCollider(blockCol, false);
      blockCol = null;
    }
    if (block && block.hMm > 0) {
      const w = (block.wMm || 60) / 2000;
      const h = block.hMm / 2000;
      blockCol = world.createCollider(
        RAPIER.ColliderDesc.cuboid(w, h, 0.05).setTranslation(block.xMm / 1000 + w, h, 0)
          .setFriction(groundCol.friction()).setCollisionGroups(GROUP_WORLD),
        groundBody
      );
    }
  }

  function footContact() {
    let touching = false;
    world.contactPair(footCol, groundCol, (manifold) => {
      if (manifold.numContacts() > 0) touching = true;
    });
    if (!touching && blockCol) {
      world.contactPair(footCol, blockCol, (manifold) => {
        if (manifold.numContacts() > 0) touching = true;
      });
    }
    return touching;
  }

  const allBodies = [sled, bracket, thigh, shin];

  function physicsStep() {
    // User forces and torques persist in Rapier until reset, so rebuild them each step
    for (let i = 0; i < allBodies.length; i++) {
      allBodies[i].resetForces(false);
      allBodies[i].resetTorques(false);
    }
    const t = sled.translation();
    if (clampY !== null) {
      sled.setTranslation({ x: 0, y: clampY, z: t.z }, true);
      sled.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } else {
      // Soft horizontal hold from the other legs
      sled.addForce({ x: -SLED_X_SPRING * t.x - SLED_X_DAMPING * sled.linvel().x, y: 0, z: 0 }, true);
    }
    for (let i = 0; i < servos.length; i++) servos[i].update(supplyV);
    world.step();
    simTime += PHYSICS_DT;
  }

  // Advance by dt seconds of simulated time (fixed 1 kHz substeps).
  function step(dt) {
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

  function bodyPose(b) {
    const t = b.translation();
    const r = b.rotation();
    return { x: t.x, y: t.y, z: t.z, qx: r.x, qy: r.y, qz: r.z, qw: r.w };
  }

  function footWorld() {
    const t = shin.translation();
    const off = rotateVec(shin.rotation(), { x: 0, y: -l2, z: 0 });
    return { x: t.x + off.x, y: t.y + off.y, z: t.z + off.z };
  }

  function getState() {
    const d2r = 180 / Math.PI;
    const sledT = sled.translation();
    const joints = servos.map(s => ({
      name: s.name,
      cmdDeg: s.cmd * d2r,
      angleDeg: s.angle * d2r,
      errDeg: wrapAngle(s.cmd - s.angle) * d2r,
      speedDps: s.speed * d2r,
      torqueNm: s.torque,
      availNm: s.availTorque,
      loadPct: (100 * Math.abs(s.torque)) / Math.max(1e-6, s.spec.stallNm * clamp(supplyV / s.spec.ratedV, 0.3, 1.3)),
      currentA: s.current
    }));
    const foot = footWorld();
    return {
      t: simTime,
      supplyV,
      clamped: clampY !== null,
      hipHeightMm: sledT.y * 1000,
      sledSpeedMmS: sled.linvel().y * 1000,
      footMm: { x: foot.x * 1000, y: (foot.y - footR) * 1000 },
      footTargetMm: { x: lastFootTarget.x * 1000, y: lastFootTarget.y * 1000 },
      footContact: footContact(),
      ikReachable,
      joints,
      totalCurrentA: joints.reduce((a, j) => a + j.currentA, 0),
      poses: {
        sled: bodyPose(sled),
        bracket: bodyPose(bracket),
        thigh: bodyPose(thigh),
        shin: bodyPose(shin)
      }
    };
  }

  return {
    geometry: { l1, l2, footR, linkR, hipY0, kneeDir, loadKg, servo: spec },
    setFootTarget,
    setClamp,
    setBlock,
    setSupplyVoltage: (v) => { supplyV = clamp(Number(v) || 6, 3, 9); },
    applySledImpulse: (vyMs) => {
      const v = sled.linvel();
      sled.setLinvel({ x: v.x, y: v.y + vyMs, z: v.z }, true);
    },
    step,
    getState,
    dispose: () => world.free()
  };
}

/**
 * Scripted bench tests. Each returns { duration, update(rig, t) } where update is
 * called before stepping and sets targets, clamps, impulses or voltage.
 */
export function createScenario(name, rig, opts = {}) {
  const g = rig.geometry;
  const standH = Number(opts.standHMm) / 1000 || Math.min(g.l1 + g.l2 - 0.008, (g.l1 + g.l2) * 0.76);
  const footClear = g.footR;
  const standY = standH + footClear;           // hip height with the foot on the ground
  const settle = 0.6;
  const baseV = Number(opts.supplyV) || 6.0;

  // Lower the clamped sled from its start height to standing height, then let go.
  function settleThenRelease(t) {
    rig.setFootTarget(0, -standH);
    if (t < settle) {
      const u = Math.min(1, t / (settle * 0.8));
      const ease = u * u * (3 - 2 * u);
      rig.setClamp(g.hipY0 + (standY + 0.002 - g.hipY0) * ease);
    } else {
      rig.setClamp(null);
    }
  }

  if (name === 'stand') {
    return {
      duration: 3,
      label: 'Hold weight',
      update(r, t) {
        rig.setSupplyVoltage(baseV);
        settleThenRelease(t);
      }
    };
  }

  if (name === 'push') {
    let pushed = false;
    return {
      duration: 4,
      label: 'Sudden push',
      update(r, t) {
        rig.setSupplyVoltage(baseV);
        settleThenRelease(t);
        if (!pushed && t >= 1.5) {
          pushed = true;
          rig.applySledImpulse(-0.5); // body slams down at 0.5 m/s, like landing a hop
        }
      }
    };
  }

  if (name === 'sag') {
    return {
      duration: 6,
      label: 'Battery sag',
      update(r, t) {
        settleThenRelease(t);
        const u = clamp((t - 1) / 4, 0, 1);
        rig.setSupplyVoltage(baseV + (4.6 - baseV) * u);
      }
    };
  }

  // 'step': body held at standing height (as if the other legs carry it);
  // the foot lifts, steps forward onto a block, then returns.
  const blockMm = { xMm: 22, wMm: 70, hMm: Number(opts.blockHMm) || 20 };
  rig.setBlock(blockMm);
  const liftTop = (blockMm.hMm + 16) / 1000;
  const backX = -0.025;
  const frontX = 0.045;
  const period = 1.2;
  return {
    duration: 1 + period * 3,
    label: 'Step onto block',
    update(r, t) {
      rig.setSupplyVoltage(baseV);
      if (t < settle) {
        settleThenRelease(t);
        rig.setClamp(g.hipY0 + (standY + 0.002 - g.hipY0) * Math.min(1, t / (settle * 0.8)));
        return;
      }
      rig.setClamp(standY + 0.002);
      const p = ((t - settle) % period) / period;
      const ground = -standH;
      const onBlock = -standH + blockMm.hMm / 1000;
      let x;
      let y;
      // Smoothstep easing: real gaits start and end a swing gently
      const ease = (v) => v * v * (3 - 2 * v);
      if (p < 0.25) {          // swing up and forward onto the block
        const u = ease(p / 0.25);
        x = backX + (frontX - backX) * u;
        y = ground + (liftTop - 0) * Math.sin(u * Math.PI) + (onBlock - ground) * u;
      } else if (p < 0.5) {    // stand on the block
        x = frontX;
        y = onBlock;
      } else if (p < 0.75) {   // swing back down
        const u = ease((p - 0.5) / 0.25);
        x = frontX + (backX - frontX) * u;
        y = onBlock + liftTop * Math.sin(u * Math.PI) + (ground - onBlock) * u;
      } else {                 // stand on the ground
        x = backX;
        y = ground;
      }
      rig.setFootTarget(x, y);
    }
  };
}

export const SCENARIOS = [
  { id: 'stand', label: 'Hold weight' },
  { id: 'step', label: 'Step onto block' },
  { id: 'push', label: 'Sudden push' },
  { id: 'sag', label: 'Battery sag' }
];
