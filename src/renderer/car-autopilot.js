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
  reverseS: 1.1,
  reverseMs: 0.7,       // reversing speed (m/s): it cannot see behind        // includes the ESC's brake-neutral-reverse double tap (~0.4 s)
  turnS: 0.6,
  stuckS: 0.8,
  tofRangeM: 2.0,
  wheelbaseM: 0.26,
  steerMaxRad: 0.45
};

export function createCarBrain(opts = {}) {
  const P = { ...BRAIN_DEFAULTS, ...opts };
  const s = {
    mode: 'cruise', apTimer: 0, apSide: 1, stuckTime: 0,
    vEst: 0, vFull: P.vFull, vc: 0, prevC: null, tofAge: 0,
    thrOut: 0, airT: 0, landT: 0, climbT: 0, crestT: 0, rampT: 0, lastPitch: 0, brakeT: 0, still: 0, prevTof: null, tofMotion: 1, staticT: 0,
    flags: {}
  };

  function step(inp, dt) {
    const { tof, imu, autopilot, assist = true } = inp;
    const maxThr = clamp(inp.maxThrottle ?? 0.6, 0.1, 1);
    const [l, c, r, h] = tof.dist;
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

    // ---- ToF: ramp or wall, closing speed ----
    const range = P.tofRangeM * 0.95;
    const rampSig = c < 1.5 && h > c + P.rampDiffM;
    s.rampT = rampSig ? Math.min(0.6, s.rampT + dt) : Math.max(0, s.rampT - dt);
    flags.rampAhead = s.rampT > 0.08;
    const surface = flags.rampAhead || flags.onRamp || flags.downhill;
    const wallC = Math.abs(h - c) < P.wallSameM || h < c ? c : surface ? P.tofRangeM : c;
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
    const sceneStatic = l < range && c < range && r < range && s.tofMotion < 0.012 && Math.abs(imu.gyro.y) < 0.1;
    s.staticT = sceneStatic ? s.staticT + dt : 0;
    if (s.staticT > 0.3) s.vEst *= 0.8;          // nothing moves: the car is standing still
    s.tofAge += dt;

    // ---- Speed estimate: integrate the IMU, pull toward the ToF closing speed and the motor model ----
    if (!flags.airborne) s.vEst += (f.x - G * Math.sin(pitch)) * dt;
    const closingValid = c < range && Math.abs(s.flags.steerOut || 0) < 0.5 && !surface;
    // Closing speed is never more than the true speed: trust it fully upward, partly downward
    if (closingValid) s.vEst += (s.vc > s.vEst ? 0.3 : 0.1) * (s.vc - s.vEst);
    // Nothing moving: the gyro is quiet and the ToF distances stay put
    s.still = closingValid && Math.abs(s.vc) < 0.05 && Math.abs(imu.gyro.y) < 0.15 ? s.still + dt : 0;
    if (s.still > 0.3) s.vEst *= 0.8;
    if (s.thrOut > 0.05 && !flags.airborne) s.vEst += 0.02 * (s.thrOut * s.vFull - s.vEst);
    if (s.thrOut < -0.05 && s.mode === 'reverse') s.vEst += 0.03 * (s.thrOut * s.vFull * 0.7 - s.vEst);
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
      ({ thr, steer } = autopilotStep(l, c, r, wallC, surface, flags, maxThr, dt));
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
    return { throttle: clamp(thr, -1, 1), steer: clamp(steer, -1, 1), reverse, mode: s.mode, flags, vEst: s.vEst, vFull: s.vFull };
  }

  function autopilotStep(l, c, r, wallC, surface, flags, maxThr, dt) {
    if (s.mode === 'manual') s.mode = 'cruise';
    if (s.mode === 'reverse') {
      s.apTimer -= dt;
      s.stuckTime = Math.abs(s.vEst) < 0.05 && s.apTimer < P.reverseS - 0.3 ? s.stuckTime + dt : 0;
      // Reversing is blind: tilting means the back is climbing something, so stop and turn
      const climbing = Math.abs(s.lastPitch) > 5 * D2R || Math.abs(flags.roll || 0) > 8 * D2R;
      if (s.apTimer <= 0 || s.stuckTime > 0.35 || climbing) { s.mode = 'turn'; s.apTimer = P.turnS; s.stuckTime = 0; }
      // Walking pace backwards: feed-forward from the learned full-throttle speed, eased off if too fast
      const thrRev = s.vEst < -P.reverseMs * 1.3 ? -0.08 : -clamp(P.reverseMs / s.vFull + 0.5 * Math.max(0, P.reverseMs + s.vEst), 0.12, 0.6);
      return { thr: thrRev, steer: -s.apSide };
    }
    if (s.mode === 'turn') {
      s.apTimer -= dt;
      if (wallC < 0.1) { s.mode = 'reverse'; s.apTimer = P.reverseS; }
      else if (s.apTimer <= 0) s.mode = 'cruise';
      return { thr: 0.35 * Math.min(1, maxThr / 0.6), steer: s.apSide };
    }
    // Cruise. Blocked (a wall, not a ramp) or stuck: back out toward the open side
    const blocked = (!surface && wallC < P.blockCentreM) || l < P.blockSideM || r < P.blockSideM;
    s.stuckTime = s.thrOut > 0.1 && (s.vEst < 0.08 || s.staticT > 0) && !flags.onRamp ? s.stuckTime + dt : 0;
    if (blocked || s.stuckTime > P.stuckS) {
      s.mode = 'reverse';
      s.apTimer = P.reverseS;
      s.stuckTime = 0;
      s.apSide = l >= r ? 1 : -1;
      return { thr: -0.6, steer: 0 };
    }
    // Steering: toward open space, harder when something is close ahead, away from side walls
    let steer;
    if (flags.onRamp || flags.downhill) {
      // On the ramp: steer away from the side that is dropping, so it does not roll off the edge
      steer = clamp(3 * flags.roll, -0.4, 0.4);
    } else if (surface) {
      // A ramp ahead: turn toward the side that sees it closer, to meet it square, not at an angle
      steer = clamp(0.6 * ((r - l) / P.tofRangeM), -0.3, 0.3);
    } else {
      const open = (l - r) / P.tofRangeM;
      const urgency = clamp((P.slowFromM - wallC) / 0.8, 0, 1);
      steer = 1.6 * open + (urgency > 0 ? (l >= r ? 1 : -1) * urgency * 1.2 : 0);
      if (l < P.wallRepelM) steer -= ((P.wallRepelM - l) / P.wallRepelM) * 0.9;
      if (r < P.wallRepelM) steer += ((P.wallRepelM - r) / P.wallRepelM) * 0.9;
    }
    steer = clamp(steer, -1, 1);
    // Speed: what it can stop from before the nearest wall ahead, capped by ramps and turning
    const sideAhead = Math.min(l, r) * 0.87;                         // side sensors look 30° out
    const dAhead = Math.min(wallC, sideAhead < 0.6 ? sideAhead + 0.1 : P.tofRangeM);
    const vStopCap = Math.sqrt(2 * P.aBrake * Math.max(0, P.tofRangeM * 0.95 - P.stopM));
    let vT = Math.min(P.cruiseMs * (maxThr / 0.6), vStopCap);
    vT = Math.min(vT, Math.sqrt(2 * P.aBrake * Math.max(0, dAhead - P.stopM)) + 0.25);
    if (flags.rampAhead || flags.onRamp) vT = Math.min(vT, P.rampMs);
    if (flags.downhill) vT = Math.min(vT, P.downhillMs);
    if (flags.crest) vT = Math.min(vT, 1.0);
    const turnMs = Math.sqrt((P.latMaxG * G * P.wheelbaseM) / Math.max(0.05, Math.tan(Math.abs(steer) * P.steerMaxRad)));
    vT = Math.max(0.5, Math.min(vT, turnMs));
    let thr = vT / s.vFull + 0.6 * (vT - s.vEst);
    if (s.vEst > vT + 0.25) thr = -clamp(0.35 + 0.5 * (s.vEst - vT), 0, 1);    // ESC brake
    return { thr: clamp(thr, -1, maxThr), steer };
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
