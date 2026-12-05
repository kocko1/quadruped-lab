// The RC car's ESP32 Arduino sketch. The Setup workspace fills in the car's own trim, ESC range,
// throttle limit, Wi-Fi name, assists and autopilot numbers. The control loop is a line-by-line
// port of car-autopilot.js, the code the simulator runs, so a tune found in the simulator carries
// over. Keep the two in step.
export const CAR_CONFIG_DEFAULTS = {
  steerCenterUs: 1500,
  steerRangeUs: 400,
  steerReversed: false,
  escNeutralUs: 1500,
  escRangeUs: 500,
  escReversed: false,
  maxThrottlePct: 40,
  cells: 2,
  cellCutoffV: 3.3,
  failsafeMs: 400,
  apSsid: 'rc-car',
  apKey: 'change-this-key',
  assist: true,
  frontSensor: 'vl53l5cx',
  l5TiltDeg: 5,
  l5FlipCols: true,
  l5FlipRows: false,
  topSpeedKmh: 18,
  cruiseMs: 2.6,
  rampMs: 1.6,
  aBrake: 3.0,
  latMaxG: 0.6,
  blockCentreM: 0.22,
  blockSideM: 0.12,
  slowFromM: 1.0,
  reverseS: 1.6,
  turnS: 0.6,
  stuckS: 0.8
};

const num = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const fl = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(+v.toFixed(3)));
const cstr = (v, d) => String(v == null || v === '' ? d : v).replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '').slice(0, 31) || d;

export function normalizeCarConfig(cfg = {}) {
  const d = CAR_CONFIG_DEFAULTS;
  const key = cstr(cfg.apKey, d.apKey);
  return {
    steerCenterUs: Math.round(num(cfg.steerCenterUs, 1200, 1800, d.steerCenterUs)),
    steerRangeUs: Math.round(num(cfg.steerRangeUs, 100, 600, d.steerRangeUs)),
    steerReversed: Boolean(cfg.steerReversed),
    escNeutralUs: Math.round(num(cfg.escNeutralUs, 1400, 1600, d.escNeutralUs)),
    escRangeUs: Math.round(num(cfg.escRangeUs, 200, 600, d.escRangeUs)),
    escReversed: Boolean(cfg.escReversed),
    maxThrottlePct: Math.round(num(cfg.maxThrottlePct, 10, 100, d.maxThrottlePct)),
    cells: Math.round(num(cfg.cells, 1, 4, d.cells)),
    cellCutoffV: num(cfg.cellCutoffV, 3.0, 3.7, d.cellCutoffV),
    failsafeMs: Math.round(num(cfg.failsafeMs, 150, 2000, d.failsafeMs)),
    apSsid: cstr(cfg.apSsid, d.apSsid),
    apKey: key.length >= 8 ? key : d.apKey,
    assist: cfg.assist === undefined ? d.assist : Boolean(cfg.assist),
    frontSensor: cfg.frontSensor === 'vl53l0x' ? 'vl53l0x' : 'vl53l5cx',
    l5TiltDeg: num(cfg.l5TiltDeg, 0, 15, d.l5TiltDeg),
    l5FlipCols: cfg.l5FlipCols === undefined ? d.l5FlipCols : Boolean(cfg.l5FlipCols),
    l5FlipRows: cfg.l5FlipRows === undefined ? d.l5FlipRows : Boolean(cfg.l5FlipRows),
    topSpeedKmh: num(cfg.topSpeedKmh, 4, 60, d.topSpeedKmh),
    cruiseMs: num(cfg.cruiseMs, 0.5, 5, d.cruiseMs),
    rampMs: num(cfg.rampMs, 0.5, 4, d.rampMs),
    aBrake: num(cfg.aBrake, 1, 6, d.aBrake),
    latMaxG: num(cfg.latMaxG, 0.3, 1.0, d.latMaxG),
    blockCentreM: num(cfg.blockCentreM, 0.08, 0.6, d.blockCentreM),
    blockSideM: num(cfg.blockSideM, 0.05, 0.4, d.blockSideM),
    slowFromM: num(cfg.slowFromM, 0.3, 2.0, d.slowFromM),
    reverseS: num(cfg.reverseS, 0.5, 2.5, d.reverseS),
    turnS: num(cfg.turnS, 0.2, 2.0, d.turnS),
    stuckS: num(cfg.stuckS, 0.3, 3.0, d.stuckS)
  };
}


export function buildCarControlCode(input) {
  const c = normalizeCarConfig(input);
  return String.raw`// ===== CONTROL LOOP =====
// Everything from here to "END OF CONTROL LOOP" is the car's brain. The simulator runs this exact
// code (Simulator > MCU Code), so you can change it there, try it on the courses, and put it back here.
// It reads the sensor values above (dist, zones, imuPitch, yawRate, cmdThrottle...) and leaves its
// answer in outThrottle, outSteer and wantReverse. Keep it plain C: functions, numbers, bools and
// one-dimensional arrays, so the simulator can run it too.

// ---------- Control loop numbers (defaults are the simulator's) ----------
const float WHEELBASE_M   = 0.26;
const float STEER_MAX_RAD = 0.45;    // full lock at the wheels
const float TOP_SPEED_MS  = ${fl(c.topSpeedKmh / 3.6)};   // first guess at full throttle; learned while driving
const float CRUISE_MS     = ${fl(c.cruiseMs)};    // autopilot cruise at a 60 % limit
const float RAMP_MS       = ${fl(c.rampMs)};
const float DOWNHILL_MS   = 1.2;
const float A_BRAKE       = ${fl(c.aBrake)};    // m/s² the planner counts on
const float STOP_M        = 0.28;
const float LAT_MAX_G     = ${fl(c.latMaxG)};
const float BLOCK_CENTRE  = ${fl(c.blockCentreM)};
const float BLOCK_SIDE    = ${fl(c.blockSideM)};
const float SLOW_FROM     = ${fl(c.slowFromM)};
const float WALL_REPEL_M  = 0.45;
const float RAMP_DIFF_M   = 0.12;    // high sensor this much farther than the centre: a ramp
const float WALL_SAME_M   = 0.08;
const float WHEELIE_DEG   = 20;
const float ROLL_GUARD_DEG = 20;
const float THROTTLE_RISE = 1.6;     // per second
const float REVERSE_S     = ${fl(c.reverseS)};   // longest reverse leg, includes the ESC double tap
const float LEG_TURN_DEG  = 28;      // K-turn: each leg turns the car this much (gyro)
const float LEG_SPEED_MS  = 0.6;     // K-turn: pace, held through the yaw rate at full lock
const float TURN_DONE_DEG = 25;
const float MEMORY_S      = 25;      // heading map: how long a reading stays trusted
const float TURN_S        = ${fl(c.turnS)};
const float STUCK_S       = ${fl(c.stuckS)};
const float SIDE_YAW      = 0.52;    // the side VL53L0X look 30° out
const float L5_TILT_RAD   = -${fl(c.l5TiltDeg)} * 0.0174533f;   // 8x8 mounted tilted down: the middle rows sweep low things too
const float L5_STEP       = 5.625f * 0.0174533f;
const float L5_HEIGHT_M   = 0.067;   // lens height above the floor
const float L5_MAX_HEIGHT_M = 0.3;   // hits higher than this pass over the car
const float HALF_WIDTH_M  = 0.17;
const float LOW_SEEN_M    = 2.5;     // speed planning range with the grid

// ---------- What it decides ----------
float outThrottle = 0, outSteer = 0;   // -1..1, steer positive = left
bool wantReverse = false;              // ask writeThrottle() for the ESC's brake-neutral-reverse

const int MANUAL = 0;
const int CRUISE = 1;
const int REVERSE = 2;
const int TURN = 3;
int mode = MANUAL;
bool rampAhead = false, onRamp = false, downhill = false, airborne = false, crest = false;
bool wheelie = false, rollGuard = false, braking = false, steerLimited = false, autoBrake = false;
float apTimer = 0, apSide = 1, stuckTime = 0;
float vEst = 0, vFull = TOP_SPEED_MS, vc = 0, prevC = -1, tofAge = 0;
float thrOut = 0, steerOut = 0, airT = 0, landT = 0, climbT = 0, crestT = 0, rampT = 0, lastPitch = 0;
float brakeT = 0, still = 0, staticT = 0, tofMotion = 1;
float prevTof[3] = {-1, -1, -1};

// Heading (gyro), a 360° map of free space by heading, and breadcrumbs of the way in
const int MAP_BINS = 24;
float yawH = 0, tNow = 0, odo = 0;
float mapD[MAP_BINS], mapT[MAP_BINS], mapOdo[MAP_BINS];
bool mapOk[MAP_BINS];
const int TRAIL_N = 30;
float trailYaw[TRAIL_N], trailOdo[TRAIL_N];
int trailLen = 0;
float target = 0, dir = 1, planYaw = 0, planned = 0, bestErr = 9, legYaw = 0, legT = 0, settleT = 0, lastEscapeT = -99;
float legThrF = 0.3, legThrR = 0.3;
int legs = 0, noGain = 0;

float clampf(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }
float wrapA(float a) { return atan2f(sinf(a), cosf(a)); }
int binOf(float a) {
  int k = floorf((wrapA(a) + PI) / (2 * PI) * MAP_BINS);
  return k < 0 ? 0 : k >= MAP_BINS ? MAP_BINS - 1 : k;
}
void remember(float a, float d) {
  int k = binOf(a);
  mapD[k] = (mapOk[k] && tNow - mapT[k] < 2) ? fmaxf(mapD[k], d) : d;
  mapT[k] = tNow; mapOdo[k] = odo; mapOk[k] = true;
}

// The 8x8 grid: each zone's hit placed in 3D relative to the plane the car stands on. Anything clear
// of the floor and low enough to hit the car is an obstacle; the nearest per column is its clearance.
// A ramp: the centre columns' hits climb gently and keep climbing; a wall's stack straight up.
float colClear[8], colAz[8], colFoot[8];
bool colLow[8];
float viewC = 4, viewH = 4, pathC = 4, rampHold = 0, gapAz = 0, gapClear = 0, prevViewC = -1;
bool viewRamp = false, haveView = false;
float cHd[16], cH[16];   // hits of the two centre columns: [column * 8 + n]
int cN[2] = {0, 0};
void readView() {
  cN[0] = 0; cN[1] = 0;
  for (int j = 0; j < 8; j++) {
    colAz[j] = (3.5f - j) * L5_STEP;
    colClear[j] = L5_RANGE_M; colLow[j] = false;
    for (int i = 0; i < 8; i++) {
      float d = zones[i * 8 + j];
      if (d >= L5_RANGE_M * 0.98f) continue;
      float elw = (i - 3.5f) * L5_STEP + L5_TILT_RAD;
      float height = L5_HEIGHT_M + d * sinf(elw);
      float hd = d * cosf(elw);
      if (height < 0.03f + 0.02f * hd || height > L5_MAX_HEIGHT_M) continue;
      if (j == 3 || j == 4) { int q = j - 3; cHd[q * 8 + cN[q]] = hd; cH[q * 8 + cN[q]] = height; cN[q]++; }
      if (hd < colClear[j]) { colClear[j] = hd; colLow[j] = height < 0.08f; }
    }
    colFoot[j] = colClear[j];
  }
  int rampVotes = 0, wallVotes = 0;
  float foot = L5_RANGE_M;
  for (int q = 0; q < 2; q++) {
    int n = cN[q];
    int o = q * 8;
    for (int a = 1; a < n; a++) for (int k = a; k > 0 && cHd[o + k] < cHd[o + k - 1]; k--) {   // sort by distance
      float t = cHd[o + k]; cHd[o + k] = cHd[o + k - 1]; cHd[o + k - 1] = t;
      t = cH[o + k]; cH[o + k] = cH[o + k - 1]; cH[o + k - 1] = t;
    }
    if (n > 0) foot = fminf(foot, cHd[o]);
    if (n < 2) continue;
    bool wall = false;
    for (int k = 1; k < n; k++) if (cHd[o + k] - cHd[o + k - 1] < 0.03f && fabsf(cH[o + k] - cH[o + k - 1]) > 0.04f) wall = true;
    if (wall) { wallVotes++; continue; }
    float mx = 0, my = 0, top = 0;
    for (int k = 0; k < n; k++) { mx += cHd[o + k]; my += cH[o + k]; top = fmaxf(top, cH[o + k]); }
    mx /= n; my /= n;
    float sxy = 0, sxx = 0;
    for (int k = 0; k < n; k++) { sxy += (cHd[o + k] - mx) * (cH[o + k] - my); sxx += (cHd[o + k] - mx) * (cHd[o + k] - mx); }
    float slope = sxx > 1e-6f ? sxy / sxx : 99;
    float spread = cHd[o + n - 1] - cHd[o];
    if (spread > 0.06f && slope > 0.05f && slope < 0.75f && top > 0.07f) rampVotes++;
  }
  bool seenRamp = foot < 3.0f && rampVotes >= 1 && wallVotes == 0;
  viewC = fminf(colClear[3], colClear[4]);
  pathC = L5_RANGE_M;
  for (int j = 0; j < 8; j++) {
    if (seenRamp) colClear[j] = fmaxf(colClear[j], viewC + 1);   // the ramp surface is not an obstacle
    if (colClear[j] * fabsf(sinf(colAz[j])) < HALF_WIDTH_M) pathC = fminf(pathC, colClear[j] * cosf(colAz[j]));
  }
  rampHold = seenRamp ? 0.6f : fmaxf(0, rampHold - 1.0f / 15);
  viewRamp = seenRamp || rampHold > 0;                      // hold a seen ramp so the brakes do not stutter
  viewH = viewRamp ? viewC + 1 : viewC;
  haveView = true;
}
// Clearest window of three neighbouring columns (about the car's width); favour straight ahead.
// Returns its direction and leaves its clearance in gapClear.
float bestGap() {
  float bestScore = -99, bestAz = 0;
  gapClear = 0;
  for (int w = 0; w <= 5; w++) {
    float clear = fminf(colClear[w], fminf(colClear[w + 1], colClear[w + 2]));
    float az = colAz[w + 1];
    float score = fminf(clear, 2.5f) - 0.6f * fabsf(az) - 0.3f * fabsf(az - gapAz);
    if (score > bestScore) { bestScore = score; bestAz = az; gapClear = clear; }
  }
  gapAz = bestAz;
  return bestAz;
}

// Where to go after a block: the most open remembered direction at least 60° away, or the way it came in
bool escHave = false;
float escScore = 0, escAng = 0, escDiff = 0;
void considerEscape(float ang, float d) {
  float diff = wrapA(ang - yawH);
  if (fabsf(diff) < 60 * D2R) return;
  float score = d - 0.15f * fabsf(diff);
  if (!escHave || score > escScore) { escHave = true; escScore = score; escAng = ang; escDiff = diff; }
}
void planEscape(float l, float r) {
  escHave = false; escScore = 0; escAng = 0; escDiff = 0;
  for (int k = 0; k < MAP_BINS; k++) {
    if (!mapOk[k] || tNow - mapT[k] > MEMORY_S) continue;
    float moved = odo - mapOdo[k];
    if (moved > 2.5f) continue;                       // a heading-only map: trust it less the farther the car has gone
    considerEscape((k + 0.5f) * (2 * PI / MAP_BINS) - PI, mapD[k] - 0.6f * moved);
  }
  if (trailLen >= 3) {
    float sx = 0, sz = 0;
    int from = trailLen > 8 ? trailLen - 8 : 0;
    for (int i = from; i < trailLen; i++) { sx += cosf(trailYaw[i]); sz += sinf(trailYaw[i]); }
    considerEscape(wrapA(atan2f(sz, sx) + PI), fminf(1.6f, odo - trailOdo[0]) + 0.2f);
  }
  bool recent = tNow - lastEscapeT < 3;
  if (escHave && escScore > 0.6f) {
    float roomSide = l >= r ? 1 : -1;
    if (!recent) dir = fabsf(escDiff) > 150 * D2R ? roomSide : (escDiff >= 0 ? 1 : -1);
    target = ((escDiff >= 0 ? 1 : -1) == dir) ? escAng : wrapA(yawH + dir * fabsf(escDiff));
  } else {
    if (!recent) dir = l >= r ? 1 : -1;
    target = wrapA(yawH + dir * 120 * D2R);
  }
}

// The autopilot's answer for this step: leaves it in apThr and apSt
float apThr = 0, apSt = 0;
void autopilotStep(float l, float c, float r, float wallC, bool surface, float roll, float dt, bool view) {
  if (mode == MANUAL) mode = CRUISE;
  // K-turn: reverse with opposite lock, then forward with full lock, one turning side for the whole
  // manoeuvre, until the front is clear and it has turned most of the way. At full lock the car
  // turns on a fixed radius, so the gyro's yaw rate gives its true speed: legs are measured and paced with it.
  if (mode == REVERSE || mode == TURN) {
    float err = wrapA(target - yawH);
    float turnedSoFar = fabsf(wrapA(yawH - planYaw));
    bool frontClear = wallC > 0.5f && l > 0.18f && r > 0.18f;
    bool enough = fabsf(err) < 45 * D2R || turnedSoFar > 0.6f * planned;
    float radius = WHEELBASE_M / tanf(STEER_MAX_RAD);
    float yawRateAbs = fabsf(yawRate);
    float vLock = yawRateAbs * radius;
    float legTurned = fabsf(wrapA(yawH - legYaw));
    float wantRate = LEG_SPEED_MS / radius;
    apTimer -= dt;
    legT += dt;
    if (mode == REVERSE) {
      if (legT > 0.5f) vEst = 0.5f * vEst - 0.5f * vLock;
      stuckTime = (legT > 0.6f && yawRateAbs < 0.06f) ? stuckTime + dt : 0;
      bool climbing = fabsf(lastPitch) > 5 * D2R || fabsf(roll) > 8 * D2R;   // blind reverse: tilting means climbing something
      if (legTurned > LEG_TURN_DEG * D2R || apTimer <= 0 || stuckTime > 0.35f || climbing || (enough && frontClear)) {
        mode = TURN; legYaw = yawH; legT = 0; stuckTime = 0; apTimer = 2.0f; legs++;
        settleT = 0.3f;                                   // let the servo swing to the other lock first
        if (fabsf(err) < bestErr - 0.25f) { bestErr = fabsf(err); noGain = 0; } else noGain++;
        if (noGain >= 6) { dir = -dir; planYaw = yawH; planned = PI; target = wrapA(yawH + dir * PI); bestErr = 9; noGain = 0; }
        apThr = 0; apSt = dir;
        return;
      }
      if (legT > 0.5f) legThrR = clampf(legThrR + 0.6f * dt * (wantRate - yawRateAbs), 0.08f, 0.7f);
      if (yawRateAbs > wantRate * 1.6f) legThrR = fmaxf(0.08f, legThrR * 0.9f);
      apThr = -legThrR; apSt = -dir;
      return;
    }
    if (frontClear && enough) {
      mode = CRUISE; lastEscapeT = tNow; trailLen = 0;
      apThr = 0.3f; apSt = 0;
      return;
    }
    if (fabsf(err) < TURN_DONE_DEG * D2R && !frontClear) target = wrapA(target + dir * 30 * D2R);   // there but blocked: keep turning
    if (settleT > 0) {
      settleT -= dt; legYaw = yawH; legT = 0;
      apThr = 0; apSt = dir;
      return;
    }
    if (legT > 0.3f) {
      vEst = 0.5f * vEst + 0.5f * vLock;
      if (yawRateAbs > 0.3f && legThrF > 0.1f) vFull = clampf(vFull + 0.05f * (vLock / legThrF - vFull), 1, 16);
      legThrF = clampf(legThrF + 0.6f * dt * (wantRate - yawRateAbs), 0.08f, 0.7f);
      if (yawRateAbs > wantRate * 1.6f) legThrF = fmaxf(0.08f, legThrF * 0.9f);
    }
    bool frontBlocked = wallC < 0.2f || (dir > 0 ? l : r) < 0.1f;
    stuckTime = (legT > 0.5f && yawRateAbs < 0.06f) ? stuckTime + dt : 0;
    if (frontBlocked || legTurned > LEG_TURN_DEG * D2R * 1.3f || apTimer <= 0 || stuckTime > 0.4f) {
      mode = REVERSE; legYaw = yawH; legT = 0; stuckTime = 0; apTimer = REVERSE_S;
      apThr = -0.4f; apSt = -dir;
      return;
    }
    apThr = legThrF; apSt = dir;
    return;
  }
  bool blocked = (!surface && wallC < BLOCK_CENTRE) || l < BLOCK_SIDE || r < BLOCK_SIDE;
  stuckTime = (thrOut > 0.1f && (vEst < 0.08f || staticT > 0) && !onRamp) ? stuckTime + dt : 0;
  // Never start a K-turn on a ramp, over a crest or going down: full lock there rolls the car off the edge
  bool tilted = onRamp || downhill || crest || fabsf(lastPitch) > 5 * D2R;
  if ((blocked || stuckTime > STUCK_S) && !tilted) {
    planEscape(l, r);
    float legGuess = clampf(LEG_SPEED_MS / vFull, 0.1f, 0.5f);
    legThrF = fminf(legThrF, legGuess * 1.5f);
    legThrR = fminf(legThrR, legGuess * 1.5f);
    legYaw = yawH; legT = 0; planYaw = yawH;
    planned = fabsf(wrapA(target - yawH)); bestErr = planned; noGain = 0;
    mode = REVERSE; apTimer = REVERSE_S; stuckTime = 0; legs = 0;
    apThr = -0.6f; apSt = -dir;
    return;
  }
  float s = 0;
  if (onRamp || downhill) {
    s = clampf(3 * roll, -0.4f, 0.4f);                       // steer away from the side that drops
  } else if (surface) {
    s = clampf(0.6f * ((r - l) / TOF_RANGE_M), -0.3f, 0.3f);  // meet the ramp square
  } else if (view) {
    float az = bestGap();                                     // aim for the clearest car-wide gap
    float lookM = clampf(gapClear, 0.4f, 1.5f);
    s = atan2f(2 * WHEELBASE_M * sinf(az), lookM) / STEER_MAX_RAD + 0.6f * ((l - r) / TOF_RANGE_M);
    if (gapClear < SLOW_FROM && fabsf(az) < 0.05f) s += (l >= r ? 1 : -1) * clampf((SLOW_FROM - gapClear) / 0.8f, 0, 1);
  } else {
    float open = (l - r) / TOF_RANGE_M;
    float urgency = clampf((SLOW_FROM - wallC) / 0.8f, 0, 1);
    s = 1.6f * open + (urgency > 0 ? (l >= r ? 1 : -1) * urgency * 1.2f : 0);
  }
  if (!onRamp && !downhill && !surface) {
    if (l < WALL_REPEL_M) s -= ((WALL_REPEL_M - l) / WALL_REPEL_M) * 0.9f;
    if (r < WALL_REPEL_M) s += ((WALL_REPEL_M - r) / WALL_REPEL_M) * 0.9f;
  }
  apSt = clampf(s, -1, 1);
  float sideAhead = fminf(l, r) * cosf(SIDE_YAW);
  float farM = view ? LOW_SEEN_M : TOF_RANGE_M;
  float ahead = (view && !surface) ? fminf(pathC, farM) : wallC;
  float dAhead = fminf(ahead, sideAhead < 0.6f ? sideAhead + 0.1f : farM);
  float vStopCap = sqrtf(2 * A_BRAKE * fmaxf(0, farM * 0.95f - STOP_M));
  float vT = fminf(CRUISE_MS * (maxThrottle / 0.6f), vStopCap);
  vT = fminf(vT, sqrtf(2 * A_BRAKE * fmaxf(0, dAhead - STOP_M)) + 0.25f);
  if (rampAhead || onRamp) vT = fminf(vT, RAMP_MS);
  if (downhill) vT = fminf(vT, DOWNHILL_MS);
  if (crest) vT = fminf(vT, 1.0f);
  if (l < 0.5f && r < 0.5f) vT = fminf(vT, 1.2f);            // narrow: slow down between walls
  float turnMs = sqrtf((LAT_MAX_G * G * WHEELBASE_M) / fmaxf(0.05f, tanf(fabsf(apSt) * STEER_MAX_RAD)));
  vT = fmaxf(0.5f, fminf(vT, turnMs));
  float thr = vT / vFull + 0.6f * (vT - vEst);
  if (vEst > vT + 0.25f) thr = -clampf(0.35f + 0.5f * (vEst - vT), 0, 1);   // ESC brake
  apThr = clampf(thr, -1, maxThrottle);
}

// One control step (50 times a second): reads the sensors, decides, leaves outThrottle / outSteer / wantReverse
void controlStep(float dt) {
  float l = dist[0], c = dist[1], r = dist[2], h = dist[3];
  float pitch = imuPitch, roll = imuRoll;
  float fMag = sqrtf(fFwd * fFwd + fUp * fUp + fRight * fRight);
  rampAhead = false; onRamp = false; downhill = false; airborne = false; crest = false;
  wheelie = false; rollGuard = false; braking = false; steerLimited = false; autoBrake = false;
  bool useImu = imuOk;

  airT = (useImu && fMag < 0.35f * G) ? airT + dt : 0;
  airborne = airT > 0.04f;
  landT = airborne ? 0.25f : fmaxf(0, landT - dt);
  onRamp = useImu && pitch > 6 * D2R;
  downhill = useImu && pitch < -6 * D2R;
  climbT = pitch > 8 * D2R ? 0.5f : fmaxf(0, climbT - dt);
  if (climbT > 0 && pitch < 4 * D2R && pitch < lastPitch) crestT = 0.7f;
  crestT = fmaxf(0, crestT - dt);
  crest = crestT > 0;
  float pitchRate = (pitch - lastPitch) / fmaxf(dt, 1e-3f);
  lastPitch = pitch;

  bool viewFresh = false;
  if (USE_L5 && l5Ok && zonesFresh) { readView(); viewFresh = true; zonesFresh = false; }
  bool view = USE_L5 && haveView;
  if (view) { c = fminf(viewC, TOF_RANGE_M); h = fminf(viewH, TOF_RANGE_M); }

  float range = TOF_RANGE_M * 0.95f;
  bool rampSig = view ? viewRamp : (tofOk[3] && c < 1.5f && h > c + RAMP_DIFF_M);
  rampT = rampSig ? fminf(0.6f, rampT + dt) : fmaxf(0, rampT - dt);
  rampAhead = rampT > 0.08f;
  bool surface = rampAhead || onRamp || downhill;
  float wallC = (fabsf(h - c) < WALL_SAME_M || h < c) ? c : (surface ? TOF_RANGE_M : c);
  if (view && !surface) wallC = fminf(wallC, pathC);
  tNow += dt;
  yawH = wrapA(yawH + yawRate * dt);
  odo += fabsf(vEst) * dt;
  if (view && viewFresh && !surface) for (int j = 0; j < 8; j++) remember(yawH + colAz[j], fminf(colClear[j], TOF_RANGE_M));
  if (tofFresh && !surface) { remember(yawH + SIDE_YAW, l); if (!view) remember(yawH, c); remember(yawH - SIDE_YAW, r); }
  if (vEst > 0.15f && mode != TURN && (trailLen == 0 || odo - trailOdo[trailLen - 1] > 0.1f)) {
    if (trailLen == TRAIL_N) { for (int i = 1; i < TRAIL_N; i++) { trailYaw[i - 1] = trailYaw[i]; trailOdo[i - 1] = trailOdo[i]; } trailLen--; }
    trailYaw[trailLen] = yawH; trailOdo[trailLen] = odo; trailLen++;
  }
  if (tofFresh) {
    if (c < range && prevC >= 0 && prevC < range) vc = 0.6f * vc + 0.4f * clampf((prevC - c) / fmaxf(tofAge, 1e-3f), -6, 12);
    else vc *= 0.5f;
    prevC = c;
    tofAge = 0;
    if (prevTof[0] >= 0) {
      float m = 0;
      for (int i = 0; i < 3; i++) if (dist[i] < range && prevTof[i] < range) m += fabsf(dist[i] - prevTof[i]);
      tofMotion = 0.7f * tofMotion + 0.3f * m;
    }
    for (int i = 0; i < 3; i++) prevTof[i] = dist[i];
    tofFresh = false;
  }
  // With the grid, "nothing moving" also needs something ahead (up to 4 m) not getting closer:
  // driving down a corridor, the side walls alone never change distance
  float cFar = view ? viewC : c;
  float farRange = view ? L5_RANGE_M * 0.97f : range;
  if (view && viewFresh) {
    if (prevViewC >= 0 && cFar < farRange && prevViewC < farRange) tofMotion = 0.7f * tofMotion + 0.3f * fabsf(cFar - prevViewC);
    prevViewC = cFar;
  }
  int inView = 0;
  if (l < range) inView++;
  if (cFar < farRange) inView++;
  if (r < range) inView++;
  bool sceneStatic = inView >= 2 && (!view || cFar < farRange) && tofMotion < (view ? 0.02f : 0.012f) && fabsf(yawRate) < 0.1f;
  staticT = sceneStatic ? staticT + dt : 0;
  if (staticT > 0.3f) vEst *= 0.8f;
  tofAge += dt;

  // Speed estimate: IMU, ToF closing speed, motor model
  if (useImu && !airborne) vEst += (fFwd - G * sinf(pitch)) * dt;
  bool closingValid = c < range && fabsf(steerOut) < 0.5f && !surface;
  if (closingValid) vEst += (vc > vEst ? 0.3f : 0.1f) * (vc - vEst);
  still = (closingValid && fabsf(vc) < 0.05f && fabsf(yawRate) < 0.15f) ? still + dt : 0;
  if (still > 0.3f) vEst *= 0.8f;
  if (thrOut > 0.05f && !airborne) vEst += 0.02f * (thrOut * vFull - vEst);
  if (fabsf(thrOut) < 0.03f && fabsf(yawRate) < 0.1f && fabsf(fMag - G) < 0.6f) vEst *= 0.95f;
  vEst = clampf(vEst, -4, 20);
  if (closingValid && fabsf(steerOut) < 0.15f && thrOut > 0.3f && vc > 0.5f && c > 0.5f && fabsf(fFwd) < 1.5f)
    vFull = clampf(vFull + 0.05f * (vc / thrOut - vFull), 1, 16);

  float thr = 0, st = 0;
  bool reverse = false;
  if (autopilot) {
    autopilotStep(l, c, r, wallC, surface, roll, dt, view);
    thr = apThr; st = apSt;
    reverse = mode == REVERSE;
  } else {
    mode = MANUAL;
    thr = cmdThrottle * maxThrottle;
    st = cmdSteer;
    reverse = thr < 0;
    if (cmdBrake) { thr = -0.8f; reverse = false; }
    if (assist && (onRamp || rampAhead) && vEst > RAMP_MS * 1.6f) thr = fminf(thr, 0.25f);
    if (assist && downhill) thr = fminf(thr, 0.3f);
    if (assist && !cmdBrake && thr > -0.05f && wallC < range && vEst > 0.6f) {   // emergency braking
      float need = (vEst * vEst) / (2 * fmaxf(0.05f, wallC - STOP_M * 0.6f));
      if (need > A_BRAKE * 1.3f) { autoBrake = true; thr = -1; reverse = false; }
    }
  }

  if (assist || autopilot) {
    float v = fmaxf(0.3f, fabsf(vEst));
    float sMax = clampf(atanf((LAT_MAX_G * G * WHEELBASE_M) / (v * v)) / STEER_MAX_RAD, 0.25f, 1);
    if (fabsf(st) > sMax) { st = clampf(st, -sMax, sMax); steerLimited = true; }
    if (useImu && (fabsf(roll) > ROLL_GUARD_DEG * D2R || fabsf(fRight) > 0.85f * G)) {
      rollGuard = true; st *= 0.3f; thr = fminf(thr, 0.15f);
    }
    if (useImu && (pitch > WHEELIE_DEG * D2R || (pitch > 8 * D2R && pitchRate > 1.0f && !rampAhead))) {
      wheelie = true; thr = fminf(thr, 0);
    }
    if (crest) thr = fminf(thr, 0.15f);
    if (useImu && fabsf(roll) > 10 * D2R && thr < 0 && !reverse) thr = 0.1f;
    if (airborne) {                          // throttle lifts the nose, brake drops it
      thr = pitch < -6 * D2R ? 0.5f : pitch > 6 * D2R ? -0.6f : 0;
      st = 0;
    } else if (landT > 0) {
      st *= 0.3f;
    }
    if (thr > thrOut && thr > 0 && !airborne) thr = fminf(thr, fmaxf(0, thrOut) + THROTTLE_RISE * dt);
  }
  brakeT = (thr < -0.02f && !reverse) ? brakeT + dt : 0;
  if (brakeT > 1.0f) { thr = 0; vEst *= 0.5f; }
  braking = thr < -0.02f && !reverse;
  thrOut = thr;
  steerOut = st;
  wantReverse = reverse;
  outThrottle = clampf(thr, -1, 1);
  outSteer = clampf(st, -1, 1);
}
// ===== END OF CONTROL LOOP =====
`;
}

// The whole sketch. Pass controlCode to use your own CONTROL LOOP section (the simulator's Code panel).
export function buildCarFirmware(input, controlCode) {
  const c = normalizeCarConfig(input);
  const control = controlCode ? String(controlCode).trim() : buildCarControlCode(c).trim();
  return String.raw`// RC car firmware for an ESP32 DevKit (WROOM-32)
// ESC + steering servo, a VL53L5CX 8x8 depth sensor (or the older four VL53L0X line sensors),
// two side VL53L0X, an MPU6050 IMU, a Wi-Fi drive page,
// USB serial control, driver assists and the obstacle autopilot. The control loop is the same as
// the Quadruped Lab RC car simulator's, so tunes carry over.
//
// Libraries: ESP32Servo, Adafruit_VL53L0X, SparkFun VL53L5CX (Arduino Library Manager). Board: "ESP32 Dev Module".
// The MPU6050 is read directly over I2C, no library needed. Mount it flat with its X arrow
// pointing forward, and keep the car still and level for 2 s at power-on (gyro calibration).
//
// Tight spaces: the gyro keeps the heading and a 360° map of where there was room; when boxed in
// it picks the most open direction (or the way it came in) and does a K-turn toward it.
//
// USB serial at 115200: "d <throttle> <steer>" drives (-1..1), "auto 1|0", "assist 1|0",
// "limit <pct>", "trim <us>", "range <us>", "stop", "ping". Ten times a second it prints
// "T,ms,mode,vbat,left,centre,right,throttle,steer,high,speed,pitch,roll,assists" for the app, and
// with the 8x8 sensor five times a second "Z," and its 64 distances in mm (bottom row first, left to right).
// Licence: CC BY-NC-SA 4.0

#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <ESP32Servo.h>
#include <Adafruit_VL53L0X.h>
#include <SparkFun_VL53L5CX_Library.h>

// ---------- Pins ----------
const int PIN_ESC = 25;
const int PIN_STEER = 26;
const int PIN_SDA = 21;
const int PIN_SCL = 22;
const int PIN_XSHUT[4] = {32, 33, 27, 14};       // left, centre, right, high
const uint8_t TOF_ADDR[4] = {0x30, 0x31, 0x32, 0x33};
const int PIN_VBAT = 34;                         // divider: 100k to battery +, 33k to GND
const int PIN_LED = 2;
const uint8_t MPU = 0x68;                        // MPU6050 on the same I2C bus
const bool USE_L5 = ${c.frontSensor === 'vl53l5cx'};   // VL53L5CX 8x8 in the middle of the bumper
const uint8_t L5_ADDR = 0x44;                    // moved off 0x29 at boot so the VL53L0Xs can start
const bool L5_FLIP_COLS = ${c.l5FlipCols};      // the lens flips the image: check with a hand on the left
const bool L5_FLIP_ROWS = ${c.l5FlipRows};      // and a hand held high

// ---------- Your car (tune these in the app's Setup) ----------
int         STEER_CENTER_US = ${c.steerCenterUs};   // trim: change in 10 us steps until it runs straight
int         STEER_RANGE_US  = ${c.steerRangeUs};    // full lock; keep it short of the linkage end stops
const bool  STEER_REVERSED  = ${c.steerReversed};  // flip if "left" turns right
const int   ESC_NEUTRAL_US  = ${c.escNeutralUs};
const int   ESC_RANGE_US    = ${c.escRangeUs};    // neutral +/- this
const bool  ESC_REVERSED    = ${c.escReversed};  // or swap the two motor wires
float       maxThrottle     = ${fl(c.maxThrottlePct / 100)};    // 0.1..1, raise once you trust the car
bool        assist          = ${c.assist};   // driver assists in manual driving
const float CELLS           = ${fl(c.cells)};
const float CELL_CUTOFF_V   = ${fl(c.cellCutoffV)};    // under load
const float VBAT_SCALE      = (100.0 + 33.0) / 33.0;
const uint32_t FAILSAFE_MS  = ${c.failsafeMs};

// Wi-Fi access point the car makes. Change the key before flashing (8+ characters).
const char* AP_SSID = "${c.apSsid}";
const char* AP_KEY  = "${c.apKey}";

// ---------- Sensor readings and commands (the control loop below reads these) ----------
const float G = 9.81f;
const float D2R = 0.0174533f;
const float TOF_RANGE_M = 2.0;                   // VL53L0X: farther than this reads as clear
const float L5_RANGE_M = 4.0;
bool tofOk[4] = {false, false, false, false};
float dist[4] = {TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M};   // left, centre, right, high (m)
bool tofFresh = false;
bool l5Ok = false, zonesFresh = false;
float zones[64];                                  // metres, row 0 = bottom, col 0 = left
bool imuOk = false;
float imuPitch = 0, imuRoll = 0;           // rad: nose up +, right side down +
float fFwd = 0, fUp = G, fRight = 0;       // specific force (m/s²)
float yawRate = 0;                         // rad/s, left +
float cmdThrottle = 0, cmdSteer = 0;   // from the phone or USB, -1..1
bool cmdBrake = false;
uint32_t lastCmdMs = 0;
bool autopilot = false;
bool lowBattery = false;
float vbat = 0;

${control}

// ---------- Hardware ----------
Servo esc, steer;
Adafruit_VL53L0X tof[4];
WebServer server(80);

// ---------- Outputs ----------
void writeSteer(float s) {
  s = constrain(s, -1.0f, 1.0f);
  if (STEER_REVERSED) s = -s;
  steer.writeMicroseconds(STEER_CENTER_US + (int)(s * STEER_RANGE_US));
}

void writeEscRaw(float t) {
  t = constrain(t, -1.0f, 1.0f);
  if (ESC_REVERSED) t = -t;
  esc.writeMicroseconds(ESC_NEUTRAL_US + (int)(t * ESC_RANGE_US));
}

// Car ESCs in Forward/Brake/Reverse mode treat a reverse pulse after driving forward as brake,
// and only reverse after the stick has gone back to neutral. When the control loop wants to
// reverse this does that "double tap"; when it only wants to brake it sends the brake pulse.
bool revArmed = false;
int revPhase = 0;
uint32_t revPhaseMs = 0;
void writeThrottle(float t, bool reverse) {
  uint32_t now = millis();
  if (t > -0.05f) {
    if (t > 0.05f) revArmed = false;
    revPhase = 0;
    writeEscRaw(t);
    return;
  }
  if (!reverse || revArmed) { writeEscRaw(t); return; }
  if (revPhase == 0) { revPhase = 1; revPhaseMs = now; }
  if (revPhase == 1) {                    // brake
    writeEscRaw(-0.6f);
    if (now - revPhaseMs > 250) { revPhase = 2; revPhaseMs = now; }
  } else {                                // neutral, then reverse is armed
    writeEscRaw(0);
    if (now - revPhaseMs > 150) revArmed = true;
  }
}

// ---------- ToF sensors ----------
void setupTof() {
  for (int i = 0; i < 4; i++) { pinMode(PIN_XSHUT[i], OUTPUT); digitalWrite(PIN_XSHUT[i], LOW); }
  delay(10);
  setupL5();                              // the grid first, while every VL53L0X is held off
  for (int i = 0; i < 4; i++) {
    if (USE_L5 && (i == 1 || i == 3)) continue;   // centre and high are not fitted with the grid
    digitalWrite(PIN_XSHUT[i], HIGH);   // wake one sensor, it answers at 0x29
    delay(10);
    tofOk[i] = tof[i].begin(TOF_ADDR[i], false, &Wire);   // and give it its own address
    if (tofOk[i]) tof[i].startRangeContinuous(33);
    Serial.printf("ToF %d at 0x%02X: %s\n", i, TOF_ADDR[i], tofOk[i] ? "ok" : "NOT FOUND");
  }
}

void readTof() {
  for (int i = 0; i < 4; i++) {
    if (!tofOk[i] || !tof[i].isRangeComplete()) continue;
    uint16_t mm = tof[i].readRangeResult();
    // 8190/8191 or a failed reading means nothing in range: treat it as clear
    dist[i] = (mm == 0 || mm >= 2000) ? TOF_RANGE_M : mm / 1000.0f;
    if (i == 1) tofFresh = true;
  }
}

// ---------- VL53L5CX 8x8 ----------
SparkFun_VL53L5CX l5;
VL53L5CX_ResultsData l5Data;
void setupL5() {
  if (!USE_L5) return;
  Serial.println("VL53L5CX: loading its firmware (a few seconds)...");
  l5Ok = l5.begin(0x29, Wire);
  if (l5Ok) {
    l5.setAddress(L5_ADDR);
    l5.setResolution(64);
    l5.setRangingFrequency(15);
    l5.startRanging();
  }
  for (int k = 0; k < 64; k++) zones[k] = L5_RANGE_M;
  Serial.printf("VL53L5CX: %s\n", l5Ok ? "ok" : "NOT FOUND (falling back to the side sensors only)");
}
void readL5() {
  if (!l5Ok || !l5.isDataReady() || !l5.getRangingData(&l5Data)) return;
  for (int row = 0; row < 8; row++) for (int col = 0; col < 8; col++) {
    int sr = L5_FLIP_ROWS ? row : 7 - row;           // the library's first row is the top of the image
    int sc = L5_FLIP_COLS ? 7 - col : col;
    int k = sr * 8 + sc;
    uint8_t st = l5Data.target_status[k];
    bool ok = (st == 5 || st == 9) && l5Data.distance_mm[k] > 0;
    zones[row * 8 + col] = ok ? fminf(L5_RANGE_M, l5Data.distance_mm[k] / 1000.0f) : L5_RANGE_M;
  }
  zonesFresh = true;
}

// ---------- MPU6050 (raw registers) ----------
// Chip X forward, Y left, Z up. 44 Hz low-pass in the chip, +-4 g, +-500 deg/s.
float gyroBias[3] = {0, 0, 0};

void mpuWrite(uint8_t reg, uint8_t val) {
  Wire.beginTransmission(MPU); Wire.write(reg); Wire.write(val); Wire.endTransmission();
}
bool mpuRead(int16_t* v) {
  Wire.beginTransmission(MPU);
  Wire.write(0x3B);
  if (Wire.endTransmission(false) != 0) return false;
  if (Wire.requestFrom((int)MPU, 14) != 14) return false;
  for (int i = 0; i < 7; i++) { int hi = Wire.read(); int lo = Wire.read(); v[i] = (int16_t)((hi << 8) | lo); }
  return true;
}
void setupImu() {
  mpuWrite(0x6B, 0x01);   // wake, gyro clock
  mpuWrite(0x1A, 0x03);   // DLPF 44 Hz
  mpuWrite(0x1B, 0x08);   // +-500 deg/s
  mpuWrite(0x1C, 0x08);   // +-4 g
  delay(50);
  int16_t v[7];
  float sum[3] = {0, 0, 0};
  int n = 0;
  for (int i = 0; i < 400; i++) {          // keep the car still: gyro bias
    if (mpuRead(v)) { for (int k = 0; k < 3; k++) sum[k] += v[4 + k] / 65.5f; n++; }
    delay(4);
  }
  imuOk = n > 300;
  if (imuOk) for (int k = 0; k < 3; k++) gyroBias[k] = sum[k] / n;
  Serial.printf("MPU6050: %s\n", imuOk ? "ok" : "NOT FOUND (assists that need it are off)");
}
void readImu(float dt) {
  int16_t v[7];
  if (!imuOk || !mpuRead(v)) return;
  float ax = v[0] / 8192.0f * G, ay = v[1] / 8192.0f * G, az = v[2] / 8192.0f * G;
  float gx = (v[4] / 65.5f - gyroBias[0]) * D2R, gy = (v[5] / 65.5f - gyroBias[1]) * D2R, gz = (v[6] / 65.5f - gyroBias[2]) * D2R;
  fFwd = ax; fUp = az; fRight = -ay;
  yawRate = gz;
  float fMag = sqrtf(ax * ax + ay * ay + az * az);
  float k = fabsf(fMag - G) < 2.0f ? 0.02f : 0.0f;     // trust the accelerometer only when it mostly sees gravity
  imuPitch = (1 - k) * (imuPitch - gy * dt) + k * atan2f(ax, az);
  imuRoll = (1 - k) * (imuRoll + gx * dt) + k * atan2f(ay, az);
}

void readBattery() {
  float v = analogReadMilliVolts(PIN_VBAT) / 1000.0f * VBAT_SCALE;
  vbat = vbat == 0 ? v : vbat * 0.9f + v * 0.1f;   // smooth
  static uint32_t lowSince = 0;
  if (vbat > 3.0f && vbat / CELLS < CELL_CUTOFF_V) {   // > 3 V: ignore "no battery, USB only"
    if (!lowSince) lowSince = millis();
    if (millis() - lowSince > 2000) lowBattery = true;
  } else {
    lowSince = 0;
  }
}

const char* modeName() {
  if (lowBattery) return "low";
  if (mode == CRUISE) return "cruise";
  if (mode == REVERSE) return "reverse";
  if (mode == TURN) return "turn";
  return "manual";
}
int flagBits() {
  return rampAhead | onRamp << 1 | downhill << 2 | airborne << 3 | crest << 4 |
         wheelie << 5 | rollGuard << 6 | braking << 7 | steerLimited << 8 | autoBrake << 9;
}

// ---------- Wi-Fi drive page ----------
const char PAGE[] PROGMEM = R"HTML(<!doctype html><html><head><meta name=viewport content="width=device-width,initial-scale=1,user-scalable=no">
<style>body{margin:0;font-family:sans-serif;background:#0b1220;color:#e2e8f0;user-select:none;touch-action:none}
#pad{position:relative;height:60vh;margin:10px;border:2px solid #334155;border-radius:16px}
#dot{position:absolute;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:#f59e0b;left:50%;top:50%}
button{font-size:18px;padding:12px 18px;margin:6px;border-radius:10px;border:0;background:#1e293b;color:#fff}
#t{font-family:monospace;padding:0 12px}</style></head><body>
<div id=pad><div id=dot></div></div>
<button id=ap>Autopilot</button><button id=stop>Stop</button>
<input id=lim type=range min=10 max=100 value=40> <span id=lv>40%</span>
<pre id=t></pre>
<script>
let t=0,s=0;const pad=document.getElementById('pad'),dot=document.getElementById('dot');
function mv(e){const r=pad.getBoundingClientRect();let x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;
x=Math.max(-1,Math.min(1,x));y=Math.max(-1,Math.min(1,y));s=-x;t=-y;dot.style.left=(x+1)*50+'%';dot.style.top=(y+1)*50+'%'}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);mv(e)};pad.onpointermove=e=>{if(e.buttons)mv(e)};
pad.onpointerup=pad.onpointercancel=()=>{t=0;s=0;dot.style.left=dot.style.top='50%'};
document.getElementById('ap').onclick=()=>fetch('/auto?on=1');
document.getElementById('stop').onclick=()=>{t=0;s=0;fetch('/auto?on=0')};
lim.oninput=()=>{lv.textContent=lim.value+'%';fetch('/limit?v='+lim.value)};
setInterval(()=>fetch('/drive?t='+t.toFixed(2)+'&s='+s.toFixed(2)).then(r=>r.text()).then(x=>document.getElementById('t').textContent=x).catch(()=>{}),80);
</script></body></html>)HTML";

String telemetry() {
  char buf[220];
  snprintf(buf, sizeof(buf), "%s %s  bat %.2f V (%.2f V/cell)%s\nToF L %.2f  C %.2f  R %.2f  high %.2f m\n%.1f km/h  pitch %.0f  roll %.0f  limit %d%%",
           autopilot ? "AUTO" : "MANUAL", modeName(), vbat, vbat / CELLS, lowBattery ? "  LOW - STOPPED" : "",
           dist[0], dist[1], dist[2], dist[3], vEst * 3.6f, imuPitch / D2R, imuRoll / D2R, (int)(maxThrottle * 100));
  return String(buf);
}

void setupWeb() {
  WiFi.softAP(AP_SSID, AP_KEY);
  server.on("/", [] { server.send_P(200, "text/html", PAGE); });
  server.on("/drive", [] {
    cmdThrottle = constrain(server.arg("t").toFloat(), -1.0f, 1.0f);
    cmdSteer = constrain(server.arg("s").toFloat(), -1.0f, 1.0f);
    cmdBrake = false;
    lastCmdMs = millis();
    if (autopilot && (fabsf(cmdThrottle) > 0.2f || fabsf(cmdSteer) > 0.2f)) autopilot = false;  // touching the pad takes over
    server.send(200, "text/plain", telemetry());
  });
  server.on("/auto", [] {
    autopilot = server.arg("on") == "1";
    mode = autopilot ? CRUISE : MANUAL; stuckTime = 0;
    server.send(200, "text/plain", "ok");
  });
  server.on("/limit", [] {
    maxThrottle = constrain(server.arg("v").toFloat() / 100.0f, 0.1f, 1.0f);
    server.send(200, "text/plain", "ok");
  });
  server.begin();
}

// ---------- USB serial commands ----------
void handleSerial() {
  static char line[48];
  static int len = 0;
  while (Serial.available()) {
    char ch = Serial.read();
    if (ch != '\n' && ch != '\r') {
      if (len < (int)sizeof(line) - 1) line[len++] = ch;
      continue;
    }
    if (!len) continue;
    line[len] = 0;
    len = 0;
    float a = 0, b = 0;
    if (sscanf(line, "d %f %f", &a, &b) == 2) {
      cmdThrottle = constrain(a, -1.0f, 1.0f);
      cmdSteer = constrain(b, -1.0f, 1.0f);
      cmdBrake = false;
      lastCmdMs = millis();
      if (autopilot && (fabsf(cmdThrottle) > 0.2f || fabsf(cmdSteer) > 0.2f)) autopilot = false;
    } else if (strcmp(line, "brake") == 0) {
      cmdBrake = true; cmdThrottle = 0; lastCmdMs = millis();
    } else if (sscanf(line, "auto %f", &a) == 1) {
      autopilot = a > 0.5f; mode = autopilot ? CRUISE : MANUAL; stuckTime = 0; lastCmdMs = millis();
    } else if (sscanf(line, "assist %f", &a) == 1) {
      assist = a > 0.5f;
    } else if (sscanf(line, "limit %f", &a) == 1) {
      maxThrottle = constrain(a / 100.0f, 0.1f, 1.0f);
    } else if (sscanf(line, "trim %f", &a) == 1) {
      STEER_CENTER_US = constrain((int)a, 1200, 1800);
    } else if (sscanf(line, "range %f", &a) == 1) {
      STEER_RANGE_US = constrain((int)a, 100, 600);
    } else if (strcmp(line, "stop") == 0) {
      autopilot = false; mode = MANUAL; cmdThrottle = 0; cmdSteer = 0;
    } else if (strcmp(line, "ping") == 0) {
      Serial.println("pong");
    } else {
      Serial.printf("? %s\n", line);
    }
  }
}

// ---------- Main ----------
void setup() {
  // Neutral first: the ESC arms only on neutral, and the car must never start moving on its own
  esc.setPeriodHertz(50);
  esc.attach(PIN_ESC, 1000, 2000);
  writeEscRaw(0);
  steer.setPeriodHertz(50);
  steer.attach(PIN_STEER, 500, 2500);
  writeSteer(0);

  Serial.begin(115200);
  pinMode(PIN_LED, OUTPUT);
  analogSetPinAttenuation(PIN_VBAT, ADC_11db);
  Wire.begin(PIN_SDA, PIN_SCL);
  Wire.setClock(USE_L5 ? 1000000 : 400000);       // the 8x8 sensor wants the fast bus
  setupTof();
  setupImu();
  setupWeb();
  Serial.printf("Drive page: join %s, open http://%s\n", AP_SSID, WiFi.softAPIP().toString().c_str());
}

void loop() {
  static uint32_t lastCtl = millis(), lastPrint = 0;
  uint32_t now = millis();

  server.handleClient();
  handleSerial();
  readTof();
  readL5();
  readBattery();

  if (now - lastCtl < 20) return;          // 50 Hz control loop, like the simulator
  float dt = (now - lastCtl) / 1000.0f;
  lastCtl = now;
  readImu(dt);

  float thr = 0, st = 0;
  bool linkOk = now - lastCmdMs < FAILSAFE_MS;
  bool apOk = autopilot && now - lastCmdMs < 1000;         // the open drive page or app is the dead-man switch
  if (lowBattery) {
    controlStep(dt);
    thr = 0;
    wantReverse = false;
    digitalWrite(PIN_LED, (now / 100) % 2);                 // fast blink: recharge
  } else if (apOk || linkOk) {
    if (!apOk) autopilot = autopilot && apOk;
    controlStep(dt);
    thr = outThrottle; st = outSteer;
    digitalWrite(PIN_LED, apOk ? HIGH : (now / 500) % 2);
  } else {
    autopilot = false;                                       // failsafe: no commands, stop
    cmdThrottle = 0; cmdSteer = 0; cmdBrake = false;
    controlStep(dt);
    thr = 0; st = 0;
    wantReverse = false;
    digitalWrite(PIN_LED, LOW);
  }
  writeThrottle(thr, wantReverse);
  writeSteer(st);

  if (now - lastPrint >= 100) {
    lastPrint = now;
    Serial.printf("T,%lu,%s,%.2f,%.3f,%.3f,%.3f,%.2f,%.2f,%.3f,%.2f,%.1f,%.1f,%d\n", (unsigned long)now, modeName(),
                  vbat, dist[0], USE_L5 ? fminf(viewC, 2.0f) : dist[1], dist[2], thr, st, USE_L5 ? fminf(viewH, 2.0f) : dist[3], vEst, imuPitch / D2R, imuRoll / D2R, flagBits());
    static int zCount = 0;
    if (USE_L5 && l5Ok && ++zCount % 2 == 0) {
      Serial.print("Z");
      for (int k = 0; k < 64; k++) { Serial.print(','); Serial.print((int)(zones[k] * 1000)); }
      Serial.println();
    }
  }
}
`;
}

export const CAR_FIRMWARE = buildCarFirmware(CAR_CONFIG_DEFAULTS);
