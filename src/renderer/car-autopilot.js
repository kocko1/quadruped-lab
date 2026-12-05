// The RC car's "brain": what the ESP32 firmware does 50 times a second. It only uses what the real
// car can sense: four VL53L0X time-of-flight sensors (left, centre and right on the bumper, plus a
// high one above the centre) and an MPU6050 IMU (orientation, gyro, accelerometer). It does not
// know its wheel speed, so it estimates speed from the IMU, the motor command and how fast the
// ToF distance closes in.
//
// Driver assists (on in manual driving too): a throttle ramp, anti-wheelie, a speed-dependent
// steering limit, a rollover guard, ramp and crest speed limits, and pitch control in the air
// (throttle lifts the nose, brake drops it). The autopilot adds braking by stopping distance,
// ramp-vs-wall detection, wall repulsion and the reverse / turn escape from before.
//
// The C++ firmware in car-firmware.js mirrors this file; keep the two in step.

const G = 9.81;
const D2R = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const BRAIN_DEFAULTS = {
  cruiseMs: 2.6,        // autopilot cruise speed at a 60 % throttle limit (m/s)
  rampMs: 1.6,          // speed limit on and just before a ramp
  downhillMs: 1.2,      // speed limit going down
  aBrake: 3.0,          // braking the planner counts on (m/s²): well under the tyres' grip
  stopM: 0.28,          // where it plans to have stopped, from the bumper
  blockCentreM: 0.22,
  blockSideM: 0.12,
  slowFromM: 1.0,
  wallRepelM: 0.45,     // side sensors push the nose away from walls closer than this
  rampDiffM: 0.12,      // high sensor reads this much farther than the centre one: a ramp, not a wall
  wallSameM: 0.08,      // both read within this: a wall
  vFull: 5.0,           // first guess of the speed at full throttle (m/s); learned while driving
  latMaxG: 0.6,         // steering limit: keep sideways acceleration under this
  wheelieDeg: 20,       // nose-up past this (and rising fast): cut the throttle
  rollGuardDeg: 20,     // roll past this: straighten the wheels and ease off
  throttleRisePerS: 1.6,
  reverseS: 1.6,        // longest reverse leg, including the ESC's brake-neutral-reverse double tap (~0.4 s)
  reverseMs: 0.7,       // reversing speed (m/s): it cannot see behind
  backLegM: 0.28,       // K-turn: how far each reverse leg goes
  fwdLegM: 0.45,        // K-turn: longest forward leg
  turnDoneDeg: 25,      // K-turn: done when facing within this of the open direction
  memoryS: 25,          // how long a free-space reading in the heading map stays trusted
  legTurnDeg: 28,       // K-turn: each leg turns the car this much (measured by the gyro)
  legSpeedMs: 0.6,      // K-turn: speed on each leg, held through the yaw rate at full lock
  turnS: 0.6,
  stuckS: 0.8,
  tofRangeM: 2.0,
  wheelbaseM: 0.26,
  steerMaxRad: 0.45,
  sideYaw: 0.52,        // side ToF sensors' angle from straight ahead (0.96 with the 8x8 grid in front)
  // VL53L5CX 8x8 grid in front (when fitted)
  l5StepDeg: 5.625,
  l5RangeM: 4.0,
  l5HeightM: 0.067,     // lens height above the floor
  l5TiltRad: -5 * Math.PI / 180,   // mounted tilted 5° down: the middle rows then sweep low things too
  l5MaxHeightM: 0.3,    // hits higher than this pass over the car
  lowSeenM: 2.5,        // how far low obstacles are reliably seen: the speed planning range
  halfWidthM: 0.17      // half the car's width plus a margin: what counts as "in the path"
};

export function createCarBrain(opts = {}) {
  const P = { ...BRAIN_DEFAULTS, ...opts };
  const s = {
    mode: 'cruise', apTimer: 0, apSide: 1, stuckTime: 0,
    vEst: 0, vFull: P.vFull, vc: 0, prevC: null, tofAge: 0,
    thrOut: 0, airT: 0, landT: 0, climbT: 0, crestT: 0, rampT: 0, lastPitch: 0, brakeT: 0, still: 0, prevTof: null, tofMotion: 1, staticT: 0,
    yaw: 0, t: 0, freeMap: new Array(24).fill(null), target: 0, dir: 1, legM: 0, legs: 0, lastEscapeT: -99, settleT: 0, planYaw: 0, planned: 0, bestErr: 9, noGain: 0,
    odo: 0, trail: [], view: null, gapAz: 0, legYaw: 0, legT: 0, legThrF: 0.3, legThrR: 0.3,
    flags: {}
  };

  function step(inp, dt) {
    const { tof, imu, autopilot, assist = true } = inp;
    const maxThr = clamp(inp.maxThrottle ?? 0.6, 0.1, 1);
    let [l, c, r, h] = tof.dist;
    const pitch = imu.pitch;            // rad, nose up +
    const roll = imu.roll;              // rad, right side down +
    const f = imu.accel;                // specific force in the car frame (m/s²), x fwd y up z right
    const fMag = Math.hypot(f.x, f.y, f.z);
    const flags = { roll, rampAhead: false, onRamp: false, downhill: false, airborne: false, crest: false, wheelie: false, rollGuard: false, braking: false, steerLimited: false, autoBrake: false };

    // ---- IMU: airborne, ramps, crest ----
    s.airT = fMag < 0.35 * G ? s.airT + dt : 0;
    flags.airborne = s.airT > 0.04;
    if (flags.airborne) s.landT = 0.25;
    else s.landT = Math.max(0, s.landT - dt);
    flags.onRamp = pitch > 6 * D2R;
    flags.downhill = pitch < -6 * D2R;
    s.climbT = pitch > 8 * D2R ? 0.5 : Math.max(0, s.climbT - dt);
    if (s.climbT > 0 && pitch < 4 * D2R && pitch < s.lastPitch) s.crestT = 0.7;   // nose dropping over the top
    s.crestT = Math.max(0, s.crestT - dt);
    flags.crest = s.crestT > 0;
    const pitchRate = (pitch - s.lastPitch) / Math.max(dt, 1e-3);
    s.lastPitch = pitch;

    // ---- VL53L5CX: per-column clearance, low obstacles, ramp check, clearance in the car's path ----
    if (tof.zones && tof.zonesFresh) {
      s.view = readView(tof.zones);
      // hold a seen ramp for a moment so the brakes do not stutter between frames
      s.rampHold = s.view.ramp ? 0.6 : Math.max(0, (s.rampHold || 0) - 1 / 15);
      if (!s.view.ramp && s.rampHold > 0) {
        s.view.ramp = true;
        s.view.h = s.view.c + 1;
      }
    }
    const view = tof.zones ? s.view : null;
    if (view) {
      c = Math.min(view.c, P.tofRangeM);      // the centre columns stand in for the old centre sensor
      h = Math.min(view.h, P.tofRangeM);      // the upper rows stand in for the old high sensor
    }

    // ---- ToF: ramp or wall, closing speed ----
    const range = P.tofRangeM * 0.95;
    const rampSig = view ? view.ramp : c < 1.5 && h > c + P.rampDiffM;
    s.rampT = rampSig ? Math.min(0.6, s.rampT + dt) : Math.max(0, s.rampT - dt);
    flags.rampAhead = s.rampT > 0.08;
    const surface = flags.rampAhead || flags.onRamp || flags.downhill;
    let wallC = Math.abs(h - c) < P.wallSameM || h < c ? c : surface ? P.tofRangeM : c;
    if (view && !surface) wallC = Math.min(wallC, view.pathC);
    if (tof.fresh) {
      if (c < range && s.prevC !== null && s.prevC < range) {
        const raw = (s.prevC - c) / Math.max(s.tofAge, 1e-3);
        s.vc = 0.6 * s.vc + 0.4 * clamp(raw, -6, 12);
      } else {
        s.vc *= 0.5;
      }
      s.prevC = c;
      s.tofAge = 0;
      // How much the scene moves between readings: near zero when the car is pinned in place
      if (s.prevTof) {
        let m = 0;
        for (let i = 0; i < 3; i++) if (tof.dist[i] < range && s.prevTof[i] < range) m += Math.abs(tof.dist[i] - s.prevTof[i]);
        s.tofMotion = 0.7 * s.tofMotion + 0.3 * m;
      }
      s.prevTof = tof.dist.slice(0, 3);
    }
    // Frozen scene: at least two sensors see something, none of it moves, and the gyro is quiet
    // With the 8x8 grid it also needs something ahead (up to 4 m) not getting closer: driving down a
    // corridor, the side walls alone never change distance.
    const cFar = view ? view.c : c;
    const farRange = view ? P.l5RangeM * 0.97 : range;
    const inView = (l < range) + (cFar < farRange) + (r < range);
    if (view && tof.zonesFresh) {
      if (s.prevViewC !== undefined && cFar < farRange && s.prevViewC < farRange) s.tofMotion = 0.7 * s.tofMotion + 0.3 * Math.abs(cFar - s.prevViewC);
      s.prevViewC = cFar;
    }
    const sceneStatic = inView >= 2 && (!view || cFar < farRange) && s.tofMotion < (view ? 0.02 : 0.012) && Math.abs(imu.gyro.y) < 0.1;
    s.staticT = sceneStatic ? s.staticT + dt : 0;
    if (s.staticT > 0.3) s.vEst *= 0.8;          // nothing moves: the car is standing still
    s.tofAge += dt;

    // ---- Heading from the gyro, and a 360° map of how much room there was at each heading ----
    s.t += dt;
    s.yaw = wrap(s.yaw + imu.gyro.y * dt);
    s.odo += Math.abs(s.vEst) * dt;
    if (view && tof.zonesFresh && !surface) view.cols.forEach(col => remember(s.yaw + col.az, Math.min(col.clear, P.tofRangeM)));
    if (tof.fresh && !surface) {
      [[l, P.sideYaw], [c, 0], [r, -P.sideYaw]].forEach(([d, off]) => {
        if (!(view && off === 0)) remember(s.yaw + off, d);
      });
    }
    // Breadcrumbs of forward driving: the way it came in is known to be free
    if (s.vEst > 0.15 && s.mode !== 'turn') {
      const last = s.trail[s.trail.length - 1];
      if (!last || s.odo - last.odo > 0.1) {
        s.trail.push({ yaw: s.yaw, odo: s.odo });
        if (s.trail.length > 30) s.trail.shift();
      }
    }

    // ---- Speed estimate: integrate the IMU, pull toward the ToF closing speed and the motor model ----
    if (!flags.airborne) s.vEst += (f.x - G * Math.sin(pitch)) * dt;
    const closingValid = c < range && Math.abs(s.flags.steerOut || 0) < 0.5 && !surface;
    // Closing speed is never more than the true speed: trust it fully upward, partly downward
    if (closingValid) s.vEst += (s.vc > s.vEst ? 0.3 : 0.1) * (s.vc - s.vEst);
    // Nothing moving: the gyro is quiet and the ToF distances stay put
    s.still = closingValid && Math.abs(s.vc) < 0.05 && Math.abs(imu.gyro.y) < 0.15 ? s.still + dt : 0;
    if (s.still > 0.3) s.vEst *= 0.8;
    if (s.thrOut > 0.05 && !flags.airborne) s.vEst += 0.02 * (s.thrOut * s.vFull - s.vEst);

    if (Math.abs(s.thrOut) < 0.03 && Math.abs(imu.gyro.y) < 0.1 && Math.abs(fMag - G) < 0.6) s.vEst *= 0.95;
    s.vEst = clamp(s.vEst, -4, 20);
    // Learn the full-throttle speed while driving straight at something at a steady throttle
    if (closingValid && Math.abs(s.flags.steerOut || 0) < 0.15 && s.thrOut > 0.3 && s.vc > 0.5 && c > 0.5 && Math.abs(f.x) < 1.5) {
      s.vFull = clamp(s.vFull + 0.05 * (s.vc / s.thrOut - s.vFull), 1, 16);
    }

    let thr;
    let steer;
    let reverse;     // true: reverse the car; false: a negative throttle only brakes
    if (autopilot) {
      ({ thr, steer } = autopilotStep(l, c, r, wallC, surface, flags, maxThr, dt, imu.gyro.y, view));
      reverse = s.mode === 'reverse';
    } else {
      s.mode = 'manual';
      thr = clamp(inp.throttle ?? 0, -1, 1) * maxThr;
      steer = clamp(inp.steer ?? 0, -1, 1);
      reverse = thr < 0;
      if (inp.brake) { thr = -0.8; reverse = false; }
      if (assist && (flags.onRamp || flags.rampAhead) && s.vEst > P.rampMs * 1.6) thr = Math.min(thr, 0.25);
      if (assist && flags.downhill) thr = Math.min(thr, 0.3);
      // Emergency braking: a real wall (not a ramp) closer than the car can stop from this speed
      if (assist && !inp.brake && thr > -0.05 && wallC < range && s.vEst > 0.6) {
        const need = (s.vEst * s.vEst) / (2 * Math.max(0.05, wallC - P.stopM * 0.6));
        if (need > P.aBrake * 1.3) {
          flags.autoBrake = true;
          thr = -1;
          reverse = false;
        }
      }
    }

    if (assist || autopilot) {
      // Speed-dependent steering limit: v²·tan(δ)/L stays under latMaxG
      const v = Math.max(0.3, Math.abs(s.vEst));
      const dMax = Math.atan((P.latMaxG * G * P.wheelbaseM) / (v * v));
      const sMax = clamp(dMax / P.steerMaxRad, 0.25, 1);
      if (Math.abs(steer) > sMax) {
        steer = clamp(steer, -sMax, sMax);
        flags.steerLimited = true;
      }
      // Rollover guard: tipping or sliding sideways hard
      if (Math.abs(roll) > P.rollGuardDeg * D2R || Math.abs(f.z) > 0.85 * G) {
        flags.rollGuard = true;
        steer *= 0.3;
        thr = Math.min(thr, 0.15);
      }
      // Anti-wheelie: nose coming up fast or too far, and it is not just a ramp
      if ((pitch > P.wheelieDeg * D2R) || (pitch > 8 * D2R && pitchRate > 1.0 && !flags.rampAhead)) {
        flags.wheelie = true;
        thr = Math.min(thr, 0);
      }
      if (flags.crest) thr = Math.min(thr, 0.15);
      // Tilted sideways: braking now would tip it over, so roll on gently instead
      if (Math.abs(roll) > 10 * D2R && thr < 0 && !reverse) thr = 0.1;
      // In the air: throttle lifts the nose, brake drops it, wheels straight for the landing
      if (flags.airborne) {
        thr = pitch < -6 * D2R ? 0.5 : pitch > 6 * D2R ? -0.6 : 0;
        steer = 0;
      } else if (s.landT > 0) {
        steer *= 0.3;
      }
      // Throttle ramp: no instant full power (wheelies, wheelspin)
      if (thr > s.thrOut && thr > 0 && !flags.airborne) thr = Math.min(thr, Math.max(0, s.thrOut) + P.throttleRisePerS * dt);
    }
    // A brake that has run a second is done: the car has stopped, or the estimate was off
    s.brakeT = thr < -0.02 && !reverse ? s.brakeT + dt : 0;
    if (s.brakeT > 1.0) { thr = 0; s.vEst *= 0.5; }
    flags.braking = thr < -0.02 && !reverse;
    s.thrOut = thr;
    s.flags = { ...flags, steerOut: steer };
    return { throttle: clamp(thr, -1, 1), steer: clamp(steer, -1, 1), reverse, mode: s.mode, flags, vEst: s.vEst, vFull: s.vFull, debug: { yaw: s.yaw, target: s.target, dir: s.dir, legs: s.legs, legM: s.legM, planned: s.planned }, view: s.view ? { cols: s.view.cols.map(col => ({ az: col.az, clear: col.clear, low: col.low, foot: col.foot })), pathC: s.view.pathC, ramp: s.view.ramp, gapAz: s.gapAz } : null };
  }

  function autopilotStep(l, c, r, wallC, surface, flags, maxThr, dt, gyroYaw, view) {
    if (s.mode === 'manual') s.mode = 'cruise';
    // K-turn: reverse with opposite lock, then forward with full lock, until the front is clear and
    // the car has turned most of the way to the open direction it chose. One turning side for the
    // whole manoeuvre, so it never undoes its own turn. At full lock the car turns on a fixed
    // radius, so the gyro's yaw rate gives its true speed: legs are measured and paced with it.
    if (s.mode === 'reverse' || s.mode === 'turn') {
      const err = wrap(s.target - s.yaw);
      const turned = Math.abs(wrap(s.yaw - s.planYaw));
      const frontClear = wallC > 0.5 && l > 0.18 && r > 0.18;
      const enough = Math.abs(err) < 45 * D2R || turned > 0.6 * s.planned;
      const radius = P.wheelbaseM / Math.tan(P.steerMaxRad);
      const yawRate = Math.abs(gyroYaw);
      const vLock = yawRate * radius;                        // true speed while at full lock
      const legTurned = Math.abs(wrap(s.yaw - s.legYaw));
      const wantRate = P.legSpeedMs / radius;
      s.apTimer -= dt;
      s.legT += dt;
      const startLeg = (mode) => {
        s.mode = mode; s.legYaw = s.yaw; s.legT = 0; s.stuckTime = 0;
        s.apTimer = mode === 'reverse' ? P.reverseS : 2.0;
      };
      if (s.mode === 'reverse') {
        if (s.legT > 0.5) s.vEst = 0.5 * s.vEst - 0.5 * vLock;
        s.stuckTime = s.legT > 0.6 && yawRate < 0.06 ? s.stuckTime + dt : 0;
        // Reversing is blind: tilting means the back is climbing something, so end the leg
        const climbing = Math.abs(s.lastPitch) > 5 * D2R || Math.abs(flags.roll || 0) > 8 * D2R;
        if (legTurned > P.legTurnDeg * D2R || s.apTimer <= 0 || s.stuckTime > 0.35 || climbing || (enough && frontClear)) {
          startLeg('turn');
          s.legs++;
          s.settleT = 0.3;                                   // let the servo swing to the other lock first
          // Heading not improving over several legs: this side is not working, go the other way
          if (Math.abs(err) < s.bestErr - 0.25) { s.bestErr = Math.abs(err); s.noGain = 0; } else s.noGain++;
          if (s.noGain >= 6) { s.dir = -s.dir; s.planYaw = s.yaw; s.planned = Math.PI; s.target = wrap(s.yaw + s.dir * Math.PI); s.bestErr = 9; s.noGain = 0; }
          return { thr: 0, steer: s.dir };
        }
        // Pace the reverse by the yaw rate (after the ESC's double tap, ~0.4 s)
        if (s.legT > 0.5) s.legThrR = clamp(s.legThrR + 0.6 * dt * (wantRate - yawRate), 0.08, 0.7);
        if (yawRate > wantRate * 1.6) s.legThrR = Math.max(0.08, s.legThrR * 0.9);   // far too fast: back off now
        return { thr: -s.legThrR, steer: -s.dir };
      }
      // Forward leg
      if (frontClear && enough) {
        s.mode = 'cruise';
        s.lastEscapeT = s.t;
        s.trail = [];
        return { thr: 0.3, steer: 0 };
      }
      if (Math.abs(err) < P.turnDoneDeg * D2R && !frontClear) s.target = wrap(s.target + s.dir * 30 * D2R);   // there but blocked: keep turning
      if (s.settleT > 0) {
        s.settleT -= dt;
        s.legYaw = s.yaw;
        s.legT = 0;
        return { thr: 0, steer: s.dir };
      }
      if (s.legT > 0.3) {
        s.vEst = 0.5 * s.vEst + 0.5 * vLock;
        // The motor's real speed per throttle, learned from the turn
        if (yawRate > 0.3 && s.legThrF > 0.1) s.vFull = clamp(s.vFull + 0.05 * (vLock / s.legThrF - s.vFull), 1, 16);
        s.legThrF = clamp(s.legThrF + 0.6 * dt * (wantRate - yawRate), 0.08, 0.7);
        if (yawRate > wantRate * 1.6) s.legThrF = Math.max(0.08, s.legThrF * 0.9);
      }
      const frontBlocked = wallC < 0.2 || (s.dir > 0 ? l : r) < 0.1;
      s.stuckTime = s.legT > 0.5 && yawRate < 0.06 ? s.stuckTime + dt : 0;
      if (frontBlocked || legTurned > P.legTurnDeg * D2R * 1.3 || s.apTimer <= 0 || s.stuckTime > 0.4) {
        startLeg('reverse');
        return { thr: -0.4, steer: -s.dir };
      }
      return { thr: s.legThrF, steer: s.dir };
    }
    // Cruise. Blocked (a wall, not a ramp) or stuck: back out toward the open side
    const blocked = (!surface && wallC < P.blockCentreM) || l < P.blockSideM || r < P.blockSideM;
    s.stuckTime = s.thrOut > 0.1 && (s.vEst < 0.08 || s.staticT > 0) && !flags.onRamp ? s.stuckTime + dt : 0;
    // Never start a K-turn on a ramp, over a crest or going down: full lock there rolls the car off the edge
    const tilted = flags.onRamp || flags.downhill || flags.crest || Math.abs(s.lastPitch) > 5 * D2R;
    if ((blocked || s.stuckTime > P.stuckS) && !tilted) {
      planEscape(l, r);
      // Start the legs at the throttle the learned motor speed says gives walking pace
      const legGuess = clamp(P.legSpeedMs / s.vFull, 0.1, 0.5);
      s.legThrF = Math.min(s.legThrF, legGuess * 1.5);
      s.legThrR = Math.min(s.legThrR, legGuess * 1.5);
      s.legYaw = s.yaw;
      s.legT = 0;
      s.planYaw = s.yaw;
      s.planned = Math.abs(wrap(s.target - s.yaw));
      s.bestErr = s.planned;
      s.noGain = 0;
      s.mode = 'reverse';
      s.apTimer = P.reverseS;
      s.stuckTime = 0;
      s.legM = 0;
      s.legs = 0;
      return { thr: -0.6, steer: -s.dir };
    }
    // Steering: toward open space, harder when something is close ahead, away from side walls
    let steer;
    if (flags.onRamp || flags.downhill) {
      // On the ramp: steer away from the side that is dropping, so it does not roll off the edge
      steer = clamp(3 * flags.roll, -0.4, 0.4);
    } else if (surface) {
      // A ramp ahead: turn toward the side that sees it closer, to meet it square, not at an angle
      steer = clamp(0.6 * ((r - l) / P.tofRangeM), -0.3, 0.3);
    } else if (view) {
      // Aim for the clearest gap at least three columns (about the car's width) wide
      const gap = bestGap(view);
      const lookM = clamp(gap.clear, 0.4, 1.5);
      const delta = Math.atan2(2 * P.wheelbaseM * Math.sin(gap.az), lookM);        // pure pursuit
      steer = delta / P.steerMaxRad + 0.6 * ((l - r) / P.tofRangeM);
      if (gap.clear < P.slowFromM && Math.abs(gap.az) < 0.05) steer += (l >= r ? 1 : -1) * clamp((P.slowFromM - gap.clear) / 0.8, 0, 1);
    } else {
      const open = (l - r) / P.tofRangeM;
      const urgency = clamp((P.slowFromM - wallC) / 0.8, 0, 1);
      steer = 1.6 * open + (urgency > 0 ? (l >= r ? 1 : -1) * urgency * 1.2 : 0);
    }
    if (!flags.onRamp && !flags.downhill && !surface) {
      if (l < P.wallRepelM) steer -= ((P.wallRepelM - l) / P.wallRepelM) * 0.9;
      if (r < P.wallRepelM) steer += ((P.wallRepelM - r) / P.wallRepelM) * 0.9;
    }
    steer = clamp(steer, -1, 1);
    // Speed: what it can stop from before the nearest wall ahead, capped by ramps and turning
    const sideAhead = Math.min(l, r) * Math.cos(P.sideYaw);
    const farM = view ? P.lowSeenM : P.tofRangeM;
    const ahead = view && !surface ? Math.min(view.pathC, farM) : wallC;
    const dAhead = Math.min(ahead, sideAhead < 0.6 ? sideAhead + 0.1 : farM);
    const vStopCap = Math.sqrt(2 * P.aBrake * Math.max(0, farM * 0.95 - P.stopM));
    let vT = Math.min(P.cruiseMs * (maxThr / 0.6), vStopCap);
    vT = Math.min(vT, Math.sqrt(2 * P.aBrake * Math.max(0, dAhead - P.stopM)) + 0.25);
    if (flags.rampAhead || flags.onRamp) vT = Math.min(vT, P.rampMs);
    if (flags.downhill) vT = Math.min(vT, P.downhillMs);
    if (flags.crest) vT = Math.min(vT, 1.0);
    if (l < 0.5 && r < 0.5) vT = Math.min(vT, 1.2);           // narrow: slow down between walls
    const turnMs = Math.sqrt((P.latMaxG * G * P.wheelbaseM) / Math.max(0.05, Math.tan(Math.abs(steer) * P.steerMaxRad)));
    vT = Math.max(0.5, Math.min(vT, turnMs));
    let thr = vT / s.vFull + 0.6 * (vT - s.vEst);
    if (s.vEst > vT + 0.25) thr = -clamp(0.35 + 0.5 * (s.vEst - vT), 0, 1);    // ESC brake
    return { thr: clamp(thr, -1, maxThr), steer };
  }

  // Where to go after a block: the most open direction remembered in the heading map, at least
  // 60° from where it points now. A block right after an escape keeps the same turning side.
  function planEscape(l, r) {
    let best = null;
    const consider = (ang, d) => {
      const diff = wrap(ang - s.yaw);
      if (Math.abs(diff) < 60 * D2R) return;
      const score = d - 0.15 * Math.abs(diff);            // prefer open, then a smaller turn
      if (!best || score > best.score) best = { score, ang, diff };
    };
    for (let k = 0; k < s.freeMap.length; k++) {
      const m = s.freeMap[k];
      if (!m || s.t - m.t > P.memoryS) continue;
      // The map only knows headings, not where a reading was taken: trust it less the farther the car has gone since
      const moved = s.odo - m.odo;
      if (moved > 2.5) continue;
      consider((k + 0.5) * (2 * Math.PI / s.freeMap.length) - Math.PI, m.d - 0.6 * moved);
    }
    // The way it came: free for as far as it just drove (up to 1.6 m), straight back along its recent heading
    if (s.trail.length >= 3) {
      const recent = s.trail.slice(-8);
      const sx = recent.reduce((a, p) => a + Math.cos(p.yaw), 0);
      const sz = recent.reduce((a, p) => a + Math.sin(p.yaw), 0);
      const back = wrap(Math.atan2(sz, sx) + Math.PI);
      const free = Math.min(1.6, s.odo - s.trail[0].odo);
      consider(back, free + 0.2);
    }
    const recent = s.t - s.lastEscapeT < 3;
    if (best && best.score > 0.6) {
      const roomSide = l >= r ? 1 : -1;
      s.dir = recent ? s.dir : Math.abs(best.diff) > 150 * D2R ? roomSide : Math.sign(best.diff) || 1;
      s.target = Math.sign(best.diff) === s.dir ? best.ang : wrap(s.yaw + s.dir * Math.abs(best.diff));
    } else {
      s.dir = recent ? s.dir : (l >= r ? 1 : -1);
      s.target = wrap(s.yaw + s.dir * 120 * D2R);          // nothing known: turn well round to the open side
    }
    s.apSide = s.dir;
  }
  function remember(a, d) {
    const k = binOf(a);
    const old = s.freeMap[k];
    // a new reading replaces an old one; within 2 s keep the larger value seen
    s.freeMap[k] = { d: old && s.t - old.t < 2 ? Math.max(old.d, d) : d, t: s.t, odo: s.odo };
  }

  // The 8x8 grid: every zone's hit is placed in 3D relative to the plane the car stands on (so a
  // ramp it is already on is not an obstacle).
  // Anything standing clear of the floor (with a margin that grows with distance, for pitch error)
  // and low enough to hit the car is an obstacle; the nearest one per column is that column's clearance.
  // A ramp shows as the centre columns' lowest hits climbing gently with distance; a wall's or a
  // box's stack straight up, whatever its height.
  function readView(z) {
    const step = P.l5StepDeg * D2R;
    const R = P.l5RangeM * 0.98;
    const cols = [];
    const central = [[], []];
    for (let j = 0; j < 8; j++) {
      const az = (3.5 - j) * step;
      let clear = P.l5RangeM;
      let low = false;
      for (let i = 0; i < 8; i++) {
        const d = z[i * 8 + j];
        if (d >= R) continue;
        const elw = (i - 3.5) * step + P.l5TiltRad;
        const height = P.l5HeightM + d * Math.sin(elw);
        const hd = d * Math.cos(elw);
        if (height < 0.03 + 0.02 * hd || height > P.l5MaxHeightM) continue;    // the floor, or high enough to pass under
        if (j === 3 || j === 4) central[j - 3].push({ hd, height });
        if (hd < clear) { clear = hd; low = height < 0.08; }
      }
      cols.push({ az, clear, low, mid: clear, foot: clear });
    }
    // Fit a slope through each centre column's hits: a ramp climbs gently all the way; a wall has
    // hits stacked at one distance
    let rampVotes = 0;
    let wallVotes = 0;
    let foot = P.l5RangeM;
    central.forEach(pts => {
      pts.sort((p, q) => p.hd - q.hd);
      if (pts.length) foot = Math.min(foot, pts[0].hd);
      if (pts.length < 2) return;
      for (let k = 1; k < pts.length; k++) {
        if (pts[k].hd - pts[k - 1].hd < 0.03 && Math.abs(pts[k].height - pts[k - 1].height) > 0.04) { wallVotes++; return; }
      }
      const n = pts.length;
      const mx = pts.reduce((a, p) => a + p.hd, 0) / n;
      const my = pts.reduce((a, p) => a + p.height, 0) / n;
      let sxy = 0;
      let sxx = 0;
      pts.forEach(p => { sxy += (p.hd - mx) * (p.height - my); sxx += (p.hd - mx) ** 2; });
      const slope = sxx > 1e-6 ? sxy / sxx : 99;
      const spread = pts[n - 1].hd - pts[0].hd;
      const top = Math.max(...pts.map(p => p.height));
      // a ramp keeps climbing: a low box's face and flat top can look gently sloped, but stop at a few cm
      if (spread > 0.06 && slope > 0.05 && slope < 0.75 && top > 0.07) rampVotes++;
    });
    const ramp = foot < 3.0 && rampVotes >= 1 && wallVotes === 0;
    const c = Math.min(cols[3].clear, cols[4].clear);
    let pathC = P.l5RangeM;
    cols.forEach(col => {
      if (ramp) col.clear = Math.max(col.clear, c + 1);    // the ramp surface is not an obstacle
      if (col.clear * Math.abs(Math.sin(col.az)) < P.halfWidthM) pathC = Math.min(pathC, col.clear * Math.cos(col.az));
    });
    // c and h stand in for the old centre and high sensors: h farther than c on a ramp, the same on a wall
    return { cols, c, h: ramp ? c + 1 : c, pathC, ramp };
  }

  // Clearest window of three neighbouring columns; favour straight ahead and the gap it was already heading for
  function bestGap(view) {
    let best = null;
    for (let w = 0; w <= 5; w++) {
      const clear = Math.min(view.cols[w].clear, view.cols[w + 1].clear, view.cols[w + 2].clear);
      const az = view.cols[w + 1].az;
      const score = Math.min(clear, 2.5) - 0.6 * Math.abs(az) - 0.3 * Math.abs(az - s.gapAz);
      if (!best || score > best.score) best = { score, clear, az };
    }
    s.gapAz = best.az;
    return best;
  }

  function binOf(a) {
    const n = s.freeMap.length;
    return Math.min(n - 1, Math.max(0, Math.floor(((wrap(a) + Math.PI) / (2 * Math.PI)) * n)));
  }

  return {
    step,
    reset() {
      Object.assign(s, { mode: 'cruise', apTimer: 0, stuckTime: 0, thrOut: 0, airT: 0, landT: 0, crestT: 0, climbT: 0, rampT: 0 });
    },
    get vEst() { return s.vEst; },
    get vFull() { return s.vFull; }
  };
}
