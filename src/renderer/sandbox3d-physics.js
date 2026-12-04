import * as CANNON from 'cannon-es';
import { Euler, Quaternion } from 'three';

const MM_TO_M = 0.001;
const M_TO_MM = 1000;

// Physics runs in fixed ~2 ms substeps regardless of the render frame rate.
const PHYSICS_HZ = 500;
const MAX_SUBSTEPS = 30;
const SOLVER_ITERATIONS = 16;
// Random disturbances (surface slip, actuator jitter) are held for this long,
// so their strength does not depend on how many substeps a frame has.
const DISTURBANCE_HOLD_S = 1 / 120;
// Delay between the IMU measuring and the MCU seeing the sample (I2C read + filter).
const IMU_LATENCY_S = 0.008;
// Correlation time of the slowly wandering IMU bias (Gauss-Markov process).
const IMU_BIAS_TAU_S = 20;
const DEFAULT_NOISE_SEED = 1337;

// Small seeded PRNG (mulberry32) so noisy runs can be replayed exactly.
function createRng(seed) {
  let a = seed >>> 0;
  let spare = null;
  function uniform() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Standard normal sample (Box-Muller).
  function gaussian() {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    while (u <= 1e-12) u = uniform();
    const v = uniform();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  }
  return { uniform, gaussian };
}

// One step of a first-order Gauss-Markov process with steady-state std `sd`.
function stepGaussMarkov(value, sd, tau, dt, rng) {
  const drive = sd * Math.sqrt(2 / tau);
  return value - (value / tau) * dt + drive * Math.sqrt(dt) * rng.gaussian();
}

/**
 * Creates an isolated cannon-es 3D rigid-body physics world for the Quadruped Lab 3D Studio.
 * Uses SI meters/kilograms/radians internally and exposes mm/radians helpers for Three.js sync.
 */
export function createQuadrupedPhysicsWorld() {
  const world = new CANNON.World({
    gravity: new CANNON.Vec3(0, -9.81, 0)
  });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.solver.iterations = SOLVER_ITERATIONS;
  world.allowSleep = false;

  const groundMat = new CANNON.Material('ground');
  const chassisMat = new CANNON.Material('chassis');
  const contactMat = new CANNON.ContactMaterial(groundMat, chassisMat, {
    friction: 0.72,
    restitution: 0.12
  });
  world.addContactMaterial(contactMat);
  world.defaultContactMaterial.friction = 0.72;
  world.defaultContactMaterial.restitution = 0.12;

  let chassisBody = null;
  let terrainBodies = [];
  let scrollableBoxes = [];
  let currentPeriodMm = 400;
  let chassisMeta = {
    totalMassKg: 0.612,
    comLocalM: { x: 0, y: 0, z: 0 },
    inertia: { x: 0.002, y: 0.003, z: 0.002 }
  };
  let mcuAccumS = 0;
  let lastMcuOut = { rollAcc: 0, pitchAcc: 0, gyroRollAcc: 0, gyroPitchAcc: 0 };
  let lastImuNoiseRad = 0;

  let noiseSeed = DEFAULT_NOISE_SEED;
  let rng = createRng(noiseSeed);
  let simTimeS = 0;
  let imuQueue = [];
  let imuBias = { roll: 0, pitch: 0, gx: 0, gz: 0 };
  let disturb = { holdS: Infinity, fz: 0, tx: 0, tz: 0 };

  function resetNoiseState() {
    simTimeS = 0;
    imuQueue = [];
    imuBias = { roll: 0, pitch: 0, gx: 0, gz: 0 };
    disturb = { holdS: Infinity, fz: 0, tx: 0, tz: 0 };
  }

  function setNoiseSeed(seed) {
    noiseSeed = Number.isFinite(Number(seed)) ? Number(seed) >>> 0 : DEFAULT_NOISE_SEED;
    rng = createRng(noiseSeed);
    resetNoiseState();
  }

  // Returns the newest IMU sample that is at least IMU_LATENCY_S old.
  function pushImuSample(sample) {
    imuQueue.push({ t: simTimeS, sample });
    const cutoff = simTimeS - IMU_LATENCY_S;
    while (imuQueue.length > 1 && imuQueue[1].t <= cutoff) imuQueue.shift();
    return imuQueue[0].sample;
  }

  // Resamples the held disturbance values once the hold time has passed.
  // Zero-mean Gaussian with the same standard deviation the old uniform noise had.
  function updateDisturbances(dt, latSlip, rollNoise, realEnv, m) {
    disturb.holdS += dt;
    if (disturb.holdS < DISTURBANCE_HOLD_S) return;
    disturb.holdS = 0;
    const UNIFORM_SD = 1 / Math.sqrt(12);
    disturb.fz = latSlip > 0 ? rng.gaussian() * UNIFORM_SD * latSlip * m * 1.4 : 0;
    const jitterSd = (realEnv ? 0.007 : 0) * UNIFORM_SD;
    const rollSd = rollNoise * 0.45 * UNIFORM_SD;
    const sd = Math.hypot(jitterSd, rollSd);
    disturb.tx = sd > 0 ? rng.gaussian() * sd : 0;
    disturb.tz = sd > 0 ? rng.gaussian() * sd : 0;
  }

  const _tQuat = new Quaternion();
  const _tEuler = new Euler(0, 0, 0, 'XYZ');

  function setCannonQuatFromXYZ(qOut, roll, yaw, pitch) {
    _tEuler.set(roll, yaw, pitch, 'XYZ');
    _tQuat.setFromEuler(_tEuler);
    qOut.set(_tQuat.x, _tQuat.y, _tQuat.z, _tQuat.w);
  }

  function getXYZFromCannonQuat(qIn) {
    _tQuat.set(qIn.x, qIn.y, qIn.z, qIn.w);
    _tEuler.setFromQuaternion(_tQuat, 'XYZ');
    return { roll: _tEuler.x, yaw: _tEuler.y, pitch: _tEuler.z };
  }

  function rebuildChassisBody(spec) {
    const lengthMm = Math.max(80, Number(spec.lengthMm) || 150);
    const widthMm = Math.max(40, Number(spec.widthMm) || 82);
    const deckSpacingMm = Math.max(16, Number(spec.deckSpacingMm) || 34);
    const totalMassKg = Math.max(0.15, (Number(spec.totalMassG) || 612) * 0.001);
    const comLocalMm = spec.comLocalMm || { x: 0, y: 0, z: 0 };
    const comLocalM = {
      x: (Number(comLocalMm.x) || 0) * MM_TO_M,
      y: (Number(comLocalMm.y) || 0) * MM_TO_M,
      z: (Number(comLocalMm.z) || 0) * MM_TO_M
    };
    const parts = Array.isArray(spec.parts) ? spec.parts : [];

    const prevPos = chassisBody ? chassisBody.position.clone() : new CANNON.Vec3(0, 0.09, 0);
    const prevVel = chassisBody ? chassisBody.velocity.clone() : new CANNON.Vec3(0, 0, 0);
    const prevQuat = chassisBody ? chassisBody.quaternion.clone() : new CANNON.Quaternion();
    const prevAngVel = chassisBody ? chassisBody.angularVelocity.clone() : new CANNON.Vec3(0, 0, 0);

    if (chassisBody) world.removeBody(chassisBody);

    chassisBody = new CANNON.Body({
      mass: totalMassKg,
      material: chassisMat,
      linearDamping: 0.16,
      angularDamping: 0.24,
      allowSleep: false
    });

    // Main dual-deck chassis hull collider
    const cL = lengthMm * MM_TO_M;
    const cH = (deckSpacingMm + 8) * MM_TO_M;
    const cW = widthMm * MM_TO_M;
    chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(cL * 0.5, cH * 0.5, cW * 0.5)));

    let partMassSum = 0;
    parts.forEach(p => {
      partMassSum += Math.max(0, (Number(p.massG) || 0) * 0.001);
      const pw = Math.max(0.012, (Number(p.wMm) || 24) * MM_TO_M);
      const ph = Math.max(0.008, (Number(p.hMm) || 12) * MM_TO_M);
      const pd = Math.max(0.012, (Number(p.dMm) || 20) * MM_TO_M);
      const px = (Number(p.xMm) || 0) * MM_TO_M;
      const py = (Number(p.yMm) || 0) * MM_TO_M;
      const pz = (Number(p.zMm) || 0) * MM_TO_M;
      chassisBody.addShape(
        new CANNON.Box(new CANNON.Vec3(pw * 0.5, ph * 0.5, pd * 0.5)),
        new CANNON.Vec3(px, py, pz)
      );
    });

    // Exact 3D principal inertia tensor using parallel-axis theorem from frame + placed parts
    const mBase = Math.max(0.06, totalMassKg - partMassSum);
    let ixx = (1 / 12) * mBase * (cH * cH + cW * cW) + mBase * (comLocalM.y * comLocalM.y + comLocalM.z * comLocalM.z);
    let iyy = (1 / 12) * mBase * (cL * cL + cW * cW) + mBase * (comLocalM.x * comLocalM.x + comLocalM.z * comLocalM.z);
    let izz = (1 / 12) * mBase * (cL * cL + cH * cH) + mBase * (comLocalM.x * comLocalM.x + comLocalM.y * comLocalM.y);

    parts.forEach(p => {
      const mp = Math.max(0.001, (Number(p.massG) || 0) * 0.001);
      const pw = Math.max(0.012, (Number(p.wMm) || 24) * MM_TO_M);
      const ph = Math.max(0.008, (Number(p.hMm) || 12) * MM_TO_M);
      const pd = Math.max(0.012, (Number(p.dMm) || 20) * MM_TO_M);
      const dx = (Number(p.xMm) || 0) * MM_TO_M - comLocalM.x;
      const dy = (Number(p.yMm) || 0) * MM_TO_M - comLocalM.y;
      const dz = (Number(p.zMm) || 0) * MM_TO_M - comLocalM.z;
      ixx += (1 / 12) * mp * (ph * ph + pd * pd) + mp * (dy * dy + dz * dz);
      iyy += (1 / 12) * mp * (pw * pw + pd * pd) + mp * (dx * dx + dz * dz);
      izz += (1 / 12) * mp * (pw * pw + ph * ph) + mp * (dx * dx + dy * dy);
    });

    ixx = Math.max(0.00025, ixx);
    iyy = Math.max(0.00025, iyy);
    izz = Math.max(0.00025, izz);
    chassisBody.inertia.set(ixx, iyy, izz);
    chassisBody.invInertia.set(1 / ixx, 1 / iyy, 1 / izz);
    chassisBody.updateInertiaWorld(true);

    chassisBody.position.copy(prevPos);
    chassisBody.velocity.copy(prevVel);
    chassisBody.quaternion.copy(prevQuat);
    chassisBody.angularVelocity.copy(prevAngVel);
    world.addBody(chassisBody);

    chassisMeta = {
      totalMassKg,
      comLocalM,
      inertia: {
        x: Number(ixx.toFixed(6)),
        y: Number(iyy.toFixed(6)),
        z: Number(izz.toFixed(6))
      }
    };
  }

  function setSurfaceMaterial(opts = {}) {
    const f = Math.max(0.05, Math.min(1.5, opts.friction == null ? 0.72 : Number(opts.friction)));
    const r = Math.max(0.0, Math.min(0.5, opts.restitution == null ? 0.12 : Number(opts.restitution)));
    // Contact stiffness (N/m) and relaxation (steps) model how soft the surface is:
    // hard floors push back almost instantly, mud and carpet let the body sink in.
    const k = Math.max(1e4, Math.min(1e8, opts.contactStiffness == null ? 1e7 : Number(opts.contactStiffness)));
    const relax = Math.max(1, Math.min(10, opts.contactRelaxation == null ? 3 : Number(opts.contactRelaxation)));
    [contactMat, world.defaultContactMaterial].forEach(cm => {
      cm.friction = f;
      cm.restitution = r;
      cm.contactEquationStiffness = k;
      cm.contactEquationRelaxation = relax;
    });
  }

  function rebuildTerrainColliders(spec) {
    terrainBodies.forEach(b => world.removeBody(b));
    terrainBodies = [];
    scrollableBoxes = [];

    const t = (spec && spec.terrain) || 'flat';
    currentPeriodMm = Number(spec && spec.periodMm) || 400;

    // Base infinite plane
    const planeBody = new CANNON.Body({ mass: 0, material: groundMat });
    planeBody.addShape(new CANNON.Plane());

    if (t === 'ramp') {
      const slopeRad = ((Number(spec.rampDeg) || 0) * Math.PI) / 180;
      const qBase = new CANNON.Quaternion();
      qBase.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
      const qTilt = new CANNON.Quaternion();
      qTilt.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), slopeRad);
      qTilt.mult(qBase, planeBody.quaternion);
    } else if (t === 'camber') {
      const camberRad = ((Number(spec.camberDeg) || 0) * Math.PI) / 180;
      planeBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2 - camberRad);
    } else {
      planeBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2);
      if (t === 'bumpy') {
        planeBody.position.set(0, -0.008, 0);
      }
    }
    world.addBody(planeBody);
    terrainBodies.push(planeBody);

    // Static box colliders for tiled obstacle/rock/step blocks
    const blocks = Array.isArray(spec && spec.blocks) ? spec.blocks : [];
    const reps = [-currentPeriodMm, 0, currentPeriodMm];
    reps.forEach(rep => {
      blocks.forEach(b => {
        const bw = Math.max(4, Number(b.w) || 20) * MM_TO_M;
        const bh = Math.max(4, Number(b.h) || 16) * MM_TO_M;
        const bd = Math.max(4, Number(b.d) || 20) * MM_TO_M;
        const boxBody = new CANNON.Body({ mass: 0, material: groundMat });
        boxBody.addShape(new CANNON.Box(new CANNON.Vec3(bw * 0.5, bh * 0.5, bd * 0.5)));
        const baseXMm = rep + (Number(b.x) || 0);
        const yM = bh * 0.5;
        const baseZMm = Number(b.z) || 0;
        const zM = baseZMm * MM_TO_M;
        boxBody.position.set(baseXMm * MM_TO_M, yM, zM);
        world.addBody(boxBody);
        terrainBodies.push(boxBody);
        scrollableBoxes.push({ body: boxBody, baseXMm, yM, baseZMm, zM });
      });
    });
  }

  function syncTerrainScroll(scrollXMm, scrollZMm = 0) {
    if (!scrollableBoxes.length || !currentPeriodMm) return;
    const wrapped = ((scrollXMm % currentPeriodMm) + currentPeriodMm) % currentPeriodMm;
    const zOffsetMm = Number(scrollZMm) || 0;
    for (let i = 0; i < scrollableBoxes.length; i++) {
      const sb = scrollableBoxes[i];
      sb.body.position.x = (sb.baseXMm - wrapped) * MM_TO_M;
      sb.body.position.z = (sb.baseZMm - zOffsetMm) * MM_TO_M;
    }
  }

  function resetPose(yMm, pitchRad = 0, rollRad = 0, zMm = 0, yawRad = 0) {
    mcuAccumS = 0;
    resetNoiseState();
    lastMcuOut = { rollAcc: 0, pitchAcc: 0, gyroRollAcc: 0, gyroPitchAcc: 0 };
    lastImuNoiseRad = 0;
    if (!chassisBody) return;
    chassisBody.position.set(0, (Number(yMm) || 88) * MM_TO_M, (Number(zMm) || 0) * MM_TO_M);
    chassisBody.velocity.set(0, 0, 0);
    chassisBody.angularVelocity.set(0, 0, 0);
    setCannonQuatFromXYZ(chassisBody.quaternion, rollRad, yawRad, pitchRad);
  }

  function countChassisContacts() {
    if (!chassisBody) return { count: 0, maxNormalY: 0 };
    let count = 0;
    let maxNormalY = 0;
    for (let i = 0; i < world.contacts.length; i++) {
      const c = world.contacts[i];
      if (c.bi === chassisBody || c.bj === chassisBody) {
        count++;
        const ny = c.bi === chassisBody ? -c.ni.y : c.ni.y;
        if (ny > maxNormalY) maxNormalY = ny;
      }
    }
    return { count, maxNormalY };
  }

  function stepPhysics(dt, ctrl) {
    if (!chassisBody) {
      return {
        yMm: 88, zMm: 0, vyMm: 0, vzMm: 0,
        rollRad: 0, pitchRad: 0, yawRad: 0,
        vRollRad: 0, vPitchRad: 0,
        bellyContact: false, contactCount: 0, footTouch: false
      };
    }

    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const m = chassisMeta.totalMassKg;
    const mode = ctrl.status || 'READY';
    const standYM = (Number(ctrl.standYMm) || 88) * MM_TO_M;
    const comDirX = chassisMeta.comLocalM.x >= 0 ? -1 : 1;

    // Keep chassis centered over scrolling world X=0 while preserving Z, Y, and full 3D rotation
    chassisBody.position.x = 0;
    chassisBody.velocity.x = 0;

    const substeps = Math.max(1, Math.min(MAX_SUBSTEPS, Math.ceil(safeDt * PHYSICS_HZ)));
    const subDt = safeDt / substeps;
    let footTouch = false;
    let lastGyroMag = 0;

    for (let s = 0; s < substeps; s++) {
      chassisBody.position.x = 0;
      chassisBody.velocity.x = 0;

      if (mode === 'DROPPING') {
        if (ctrl.servosArmed !== false && chassisBody.position.y <= standYM && chassisBody.velocity.y <= 0) {
          chassisBody.position.y = standYM;
          if (chassisBody.velocity.y < -0.14) {
            chassisBody.velocity.y = -chassisBody.velocity.y * 0.24;
            chassisBody.angularVelocity.z += (chassisMeta.comLocalM.x / 0.05) * 0.9;
          } else {
            chassisBody.velocity.y = 0;
            footTouch = true;
          }
        }
      } else if (mode === 'STALL') {
        const partialSupport = m * 9.81 * Math.min(0.55, Math.max(0.15, (Number(ctrl.torqueRatio) || 0.4) * 0.5));
        chassisBody.applyForce(new CANNON.Vec3(0, partialSupport, 0));
        chassisBody.applyTorque(new CANNON.Vec3(0, 0, comDirX * m * 0.03));
      } else if (mode === 'TIPPED') {
        const dir = (ctrl.tippedDir === 1 || ctrl.tippedDir === -1) ? ctrl.tippedDir : comDirX;
        const rDir = (ctrl.tippedRollDir === 1 || ctrl.tippedRollDir === -1) ? ctrl.tippedRollDir : 0;
        chassisBody.applyTorque(new CANNON.Vec3(rDir * Math.max(0.025, m * 0.055), 0, dir * Math.max(0.018, m * 0.045)));
        chassisBody.applyForce(new CANNON.Vec3(0, m * 9.81 * 0.12, 0));
      } else if (mode === 'RECOVERING') {
        const stage = ctrl.recoverStage || 'tuck';
        const targetYM = (Number(ctrl.targetYMm) || 88) * MM_TO_M;
        const rightingAuth = Math.max(0.4, Math.min(2.0, Number(ctrl.rightingAuth) || 1.0));
        const gyroGain = Math.max(0, Math.min(2.0, Number(ctrl.gyroStabilizerGain) || 0));
        const eulerNow = getXYZFromCannonQuat(chassisBody.quaternion);
        const izz = chassisMeta.inertia.z;
        const ixx = chassisMeta.inertia.x;
        const iyy = chassisMeta.inertia.y;
        if (stage === 'tuck') {
          chassisBody.angularVelocity.scale(0.92, chassisBody.angularVelocity);
        } else if (stage === 'roll_push') {
          const txRec = ixx * (75 * rightingAuth * (0 - eulerNow.roll) - 12 * chassisBody.angularVelocity.x)
            + (gyroGain > 0 ? ixx * (95 * gyroGain * (0 - eulerNow.roll) - 18 * gyroGain * chassisBody.angularVelocity.x) : 0);
          const tzRec = izz * (75 * rightingAuth * (0 - eulerNow.pitch) - 12 * chassisBody.angularVelocity.z)
            + (gyroGain > 0 ? izz * (95 * gyroGain * (0 - eulerNow.pitch) - 18 * gyroGain * chassisBody.angularVelocity.z) : 0);
          chassisBody.applyTorque(new CANNON.Vec3(txRec, -8 * iyy * chassisBody.angularVelocity.y, tzRec));
          chassisBody.applyForce(new CANNON.Vec3(0, m * 9.81 * 0.65, -10 * m * chassisBody.position.z - 5 * m * chassisBody.velocity.z));
        } else {
          const fyRec = Math.max(-m * 4, Math.min(m * 9.81 * 2.2, m * 9.81 + 110 * m * rightingAuth * (targetYM - chassisBody.position.y) - 18 * m * chassisBody.velocity.y));
          chassisBody.applyForce(new CANNON.Vec3(0, fyRec, -14 * m * chassisBody.position.z - 6 * m * chassisBody.velocity.z));
          const txStand = ixx * (95 * rightingAuth * (0 - eulerNow.roll) - 14 * chassisBody.angularVelocity.x);
          const tzStand = izz * (95 * rightingAuth * (0 - eulerNow.pitch) - 14 * chassisBody.angularVelocity.z);
          chassisBody.applyTorque(new CANNON.Vec3(txStand, -8 * iyy * chassisBody.angularVelocity.y, tzStand));
        }
      } else if (mode === 'WALKING') {
        const targetYM = (Number(ctrl.targetYMm) || 88) * MM_TO_M;
        const targetZM = (Number(ctrl.targetZMm) || 0) * MM_TO_M;
        const targetPitch = Number(ctrl.targetPitchRad) || 0;
        const targetRoll = Number(ctrl.targetRollRad) || 0;
        const targetYaw = Number(ctrl.targetYawRad) || 0;
        const torqueReserve = Math.max(0.25, Math.min(1.2, Number(ctrl.torqueReserve) || 0.8));
        const gyroGain = Math.max(0, Math.min(2.0, Number(ctrl.gyroStabilizerGain) || 0));
        const imuGain = Math.max(0.5, Math.min(1.6, Number(ctrl.imuGainMul) || 1.0));
        const yawGain = Math.max(0.8, Math.min(1.5, Number(ctrl.yawGainMul) || 1.0));

        const eulerNow = getXYZFromCannonQuat(chassisBody.quaternion);
        const servosArmed = ctrl.servosArmed !== false;
        const surfRollNoise = Math.max(0, Number(ctrl.surfaceRollNoise) || 0);
        const surfLatSlip = Math.max(0, Number(ctrl.surfaceLateralSlip) || 0);
        const surfaceActive = servosArmed && Boolean(ctrl.isStepping);
        updateDisturbances(
          subDt,
          surfaceActive ? surfLatSlip : 0,
          surfaceActive ? surfRollNoise : 0,
          ctrl.envMode === 'real',
          m
        );

        if (servosArmed) {
          const stiffY = 135 * m * torqueReserve;
          const dampY = 18 * m;
          const maxLegUpForce = m * 9.81 * Math.max(1.1, 2.6 * torqueReserve);
          let fy = m * 9.81 + stiffY * (targetYM - chassisBody.position.y) - dampY * chassisBody.velocity.y;
          fy = Math.max(-m * 6, Math.min(maxLegUpForce, fy));

          let fz = 0;
          if (ctrl.trackZ) {
            const stiffZ = 125 * m * torqueReserve;
            const dampZ = 16 * m;
            fz = stiffZ * (targetZM - chassisBody.position.z) - dampZ * chassisBody.velocity.z;
          } else {
            fz = -14 * m * chassisBody.position.z - 6 * m * chassisBody.velocity.z;
          }
          fz += disturb.fz;
          chassisBody.applyForce(new CANNON.Vec3(0, fy, fz));
        }

        const izz = chassisMeta.inertia.z;
        const ixx = chassisMeta.inertia.x;
        const iyy = chassisMeta.inertia.y;

        const envMode = ctrl.envMode === 'real' ? 'real' : 'lab';
        const loopHz = Math.max(20, Number(ctrl.mcuLoopHz) || 100);
        const loopPeriod = 1 / loopHz;

        let curRoll = eulerNow.roll;
        let curPitch = eulerNow.pitch;
        let curYaw = eulerNow.yaw;
        let curGx = chassisBody.angularVelocity.x;
        let curGy = chassisBody.angularVelocity.y;
        let curGz = chassisBody.angularVelocity.z;

        if (envMode === 'real') {
          // Gaussian white noise plus a slowly wandering bias. The BNO085 fuses
          // on-chip and is much quieter than a raw MPU6050.
          const angleNoiseSd = (ctrl.hasBno085 ? 0.004 : 0.014) / Math.sqrt(3);
          const rateNoiseSd = (ctrl.hasBno085 ? 0.025 : 0.08) / Math.sqrt(3);
          const angleBiasSd = (ctrl.hasBno085 ? 0.004 : 0.014) * 0.32;
          const rateBiasSd = (ctrl.hasBno085 ? 0.025 : 0.08) * 0.1;
          imuBias.roll = stepGaussMarkov(imuBias.roll, angleBiasSd, IMU_BIAS_TAU_S, subDt, rng);
          imuBias.pitch = stepGaussMarkov(imuBias.pitch, angleBiasSd, IMU_BIAS_TAU_S, subDt, rng);
          imuBias.gx = stepGaussMarkov(imuBias.gx, rateBiasSd, IMU_BIAS_TAU_S, subDt, rng);
          imuBias.gz = stepGaussMarkov(imuBias.gz, rateBiasSd, IMU_BIAS_TAU_S, subDt, rng);
          const nRoll = rng.gaussian() * angleNoiseSd + imuBias.roll;
          const nPitch = rng.gaussian() * angleNoiseSd + imuBias.pitch;
          curRoll += nRoll;
          curPitch += nPitch;
          curGx += rng.gaussian() * rateNoiseSd + imuBias.gx;
          curGz += rng.gaussian() * rateNoiseSd + imuBias.gz;
          lastImuNoiseRad = Math.hypot(nRoll, nPitch);
        } else {
          lastImuNoiseRad = 0;
        }

        const curSample = { roll: curRoll, pitch: curPitch, yaw: curYaw, gyroX: curGx, gyroY: curGy, gyroZ: curGz };
        const mcu = ctrl.mcuRuntime;
        if (mcu && mcu.ok && mcu.hasStabilizeStep && !ctrl.imuFault) {
          let sampleForMcu = curSample;
          let shouldRun = true;
          let effDt = subDt;
          if (envMode === 'real') {
            sampleForMcu = pushImuSample(curSample);
            mcuAccumS += subDt;
            if (mcuAccumS >= loopPeriod) {
              effDt = mcuAccumS;
              mcuAccumS = 0;
              shouldRun = true;
            } else {
              shouldRun = false;
            }
          } else {
            imuQueue = [];
            mcuAccumS = 0;
          }
          if (shouldRun) {
            try {
              lastMcuOut = mcu.step({
                dt: effDt,
                targetRoll,
                targetPitch,
                targetYaw,
                imuBiasRoll: Number(ctrl.imuBiasRollRad) || 0,
                imuBiasPitch: Number(ctrl.imuBiasPitchRad) || 0,
                imu: {
                  ...sampleForMcu,
                  roll: sampleForMcu.roll + (Number(ctrl.imuRawOffsetRoll) || 0),
                  pitch: sampleForMcu.pitch + (Number(ctrl.imuRawOffsetPitch) || 0)
                },
                hasGyroStabilizer: gyroGain > 0,
                hasBno085: Boolean(ctrl.hasBno085),
                hasFsrHub: Boolean(ctrl.hasFsrHub),
                hasElrsRx: Boolean(ctrl.hasElrsRx),
                hasIna219: Boolean(ctrl.hasIna219),
                hasAs5600: Boolean(ctrl.hasAs5600),
                hasDualUbec: Boolean(ctrl.hasDualUbec),
                dof: ctrl.dof === 8 ? 8 : 12,
                busCurrentA: Number(ctrl.busCurrentA) || 0,
                battVoltV: ctrl.battVoltV !== undefined ? Number(ctrl.battVoltV) : 8.4,
                servoTempC: ctrl.servoTempC !== undefined ? Number(ctrl.servoTempC) : 25.0,
                slopeSlipFrac: Number(ctrl.slopeSlipFrac) || 0,
                distanceCm: Number(ctrl.distanceCm) || 0,
                ubecSag: Boolean(ctrl.ubecSag)
              });
            } catch (_) {
              lastMcuOut = { rollAcc: 0, pitchAcc: 0, gyroRollAcc: 0, gyroPitchAcc: 0 };
            }
          }
        } else {
          lastMcuOut = { rollAcc: 0, pitchAcc: 0, gyroRollAcc: 0, gyroPitchAcc: 0 };
        }

        const cmdRollAcc = lastMcuOut.rollAcc * imuGain;
        const cmdPitchAcc = lastMcuOut.pitchAcc * imuGain;

        let tzCtrl = 0;
        let txCtrl = 0;
        let tyCtrl = 0;
        if (servosArmed) {
          if (ctrl.isBiped) {
            const cosP = Math.cos(eulerNow.pitch);
            const sinP = Math.sin(eulerNow.pitch);
            const comWorldX = chassisMeta.comLocalM.x * cosP - chassisMeta.comLocalM.y * sinP;
            const dxCom = comWorldX - (-0.004);
            const gravTorqueZ = -(m * 9.81 * dxCom);
            const maxServoTorqueZ = Math.max(0.02, izz * Math.max(10, Number(ctrl.maxCtrlAcc) || 35));
            const rawServoTorqueZ = izz * cmdPitchAcc;
            const clampedServoTorqueZ = Math.max(-maxServoTorqueZ, Math.min(maxServoTorqueZ, rawServoTorqueZ));
            tzCtrl = clampedServoTorqueZ + gravTorqueZ;
          } else {
            tzCtrl = izz * torqueReserve * cmdPitchAcc;
          }

          const legRollScale = ctrl.isTripod ? 0.18 : 1.0;
          txCtrl = ixx * torqueReserve * legRollScale * cmdRollAcc;
          tyCtrl = iyy * (80 * yawGain * (targetYaw - eulerNow.yaw) - 12 * chassisBody.angularVelocity.y);
        }

        if (gyroGain > 0 && lastMcuOut) {
          const maxGyroNm = 0.35 * gyroGain;
          const rawGyroX = ixx * gyroGain * lastMcuOut.gyroRollAcc;
          const rawGyroZ = izz * gyroGain * lastMcuOut.gyroPitchAcc;
          const gyroTx = Math.max(-maxGyroNm, Math.min(maxGyroNm, rawGyroX));
          const gyroTz = Math.max(-maxGyroNm, Math.min(maxGyroNm, rawGyroZ));
          txCtrl += gyroTx;
          tzCtrl += gyroTz;
          lastGyroMag = Math.hypot(gyroTx, gyroTz);
        } else {
          lastGyroMag = 0;
        }

        txCtrl += disturb.tx;
        tzCtrl += disturb.tz;

        if (txCtrl !== 0 || tyCtrl !== 0 || tzCtrl !== 0) {
          chassisBody.applyTorque(new CANNON.Vec3(txCtrl, tyCtrl, tzCtrl));
        }
      }

      world.step(subDt);
      simTimeS += subDt;
    }

    chassisBody.position.x = 0;
    chassisBody.velocity.x = 0;
    let bellyContact = false;
    if (ctrl.minBellyYMm !== undefined) {
      const minBellyM = Number(ctrl.minBellyYMm) * MM_TO_M;
      if (chassisBody.position.y < minBellyM) {
        chassisBody.position.y = minBellyM;
        if (chassisBody.velocity.y < 0) chassisBody.velocity.y = -chassisBody.velocity.y * 0.18;
        bellyContact = true;
      }
    }
    if (mode === 'DROPPING') {
      if (ctrl.servosArmed !== false && chassisBody.position.y <= standYM && chassisBody.velocity.y <= 0.02) {
        chassisBody.position.y = standYM;
        if (chassisBody.velocity.y < -0.14) {
          chassisBody.velocity.y = -chassisBody.velocity.y * 0.24;
        } else {
          chassisBody.velocity.y = 0;
          footTouch = true;
        }
      } else if (ctrl.servosArmed === false && bellyContact) {
        chassisBody.velocity.y = 0;
        footTouch = true;
      }
    }

    const outEuler = getXYZFromCannonQuat(chassisBody.quaternion);
    const contacts = countChassisContacts();

    return {
      yMm: chassisBody.position.y * M_TO_MM,
      zMm: chassisBody.position.z * M_TO_MM,
      vyMm: chassisBody.velocity.y * M_TO_MM,
      vzMm: chassisBody.velocity.z * M_TO_MM,
      rollRad: outEuler.roll,
      pitchRad: outEuler.pitch,
      yawRad: outEuler.yaw,
      vRollRad: chassisBody.angularVelocity.x,
      vPitchRad: chassisBody.angularVelocity.z,
      bellyContact: bellyContact || contacts.count > 0,
      contactCount: contacts.count,
      gyroTorqueNm: Number(lastGyroMag.toFixed(3)),
      mcuTelemetry: {
        ...lastMcuOut,
        imuNoiseRad: Number(lastImuNoiseRad.toFixed(4)),
        loopHz: Math.max(20, Number(ctrl.mcuLoopHz) || 100),
        envMode: ctrl.envMode === 'real' ? 'real' : 'lab'
      },
      footTouch
    };
  }

  function applyFootCollisionImpulse(footSideZ = 1) {
    if (!chassisBody) return;
    const izz = chassisMeta.inertia.z;
    const ixx = chassisMeta.inertia.x;
    chassisBody.angularVelocity.z -= 2.2 * Math.min(1.5, 0.0025 / Math.max(0.0005, izz));
    chassisBody.angularVelocity.x += footSideZ * 1.4 * Math.min(1.5, 0.002 / Math.max(0.0005, ixx));
    chassisBody.velocity.y -= 0.03;
  }

  function applyHeelStrikeImpulse() {
    if (!chassisBody) return;
    chassisBody.velocity.y -= 0.042;
  }

  function applyPushImpulse(pitchKick = 2.6, rollKick = 2.2, vzMm = 95) {
    if (!chassisBody) return;
    chassisBody.angularVelocity.z += pitchKick;
    chassisBody.angularVelocity.x += rollKick;
    chassisBody.velocity.z += vzMm * MM_TO_M;
    chassisBody.velocity.y -= 0.025;
  }

  function getBodyInfo() {
    if (!chassisBody) return null;
    const euler = getXYZFromCannonQuat(chassisBody.quaternion);
    const contacts = countChassisContacts();
    return {
      engine: 'cannon-es',
      massKg: Number(chassisMeta.totalMassKg.toFixed(4)),
      comLocalMm: {
        x: Number((chassisMeta.comLocalM.x * M_TO_MM).toFixed(2)),
        y: Number((chassisMeta.comLocalM.y * M_TO_MM).toFixed(2)),
        z: Number((chassisMeta.comLocalM.z * M_TO_MM).toFixed(2))
      },
      inertiaKgM2: { ...chassisMeta.inertia },
      posMm: {
        x: Number((chassisBody.position.x * M_TO_MM).toFixed(2)),
        y: Number((chassisBody.position.y * M_TO_MM).toFixed(2)),
        z: Number((chassisBody.position.z * M_TO_MM).toFixed(2))
      },
      eulerRad: {
        roll: Number(euler.roll.toFixed(4)),
        pitch: Number(euler.pitch.toFixed(4)),
        yaw: Number(euler.yaw.toFixed(4))
      },
      quaternion: [
        Number(chassisBody.quaternion.x.toFixed(4)),
        Number(chassisBody.quaternion.y.toFixed(4)),
        Number(chassisBody.quaternion.z.toFixed(4)),
        Number(chassisBody.quaternion.w.toFixed(4))
      ],
      velMm: {
        x: Number((chassisBody.velocity.x * M_TO_MM).toFixed(2)),
        y: Number((chassisBody.velocity.y * M_TO_MM).toFixed(2)),
        z: Number((chassisBody.velocity.z * M_TO_MM).toFixed(2))
      },
      angVelRad: {
        x: Number(chassisBody.angularVelocity.x.toFixed(3)),
        y: Number(chassisBody.angularVelocity.y.toFixed(3)),
        z: Number(chassisBody.angularVelocity.z.toFixed(3))
      },
      contactCount: contacts.count
    };
  }

  return {
    world,
    rebuildChassisBody,
    setSurfaceMaterial,
    rebuildTerrainColliders,
    syncTerrainScroll,
    resetPose,
    setNoiseSeed,
    stepPhysics,
    applyFootCollisionImpulse,
    applyHeelStrikeImpulse,
    applyPushImpulse,
    getBodyInfo
  };
}
