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
  topSpeedKmh: 18,
  cruiseMs: 2.6,
  rampMs: 1.6,
  aBrake: 3.0,
  latMaxG: 0.6,
  blockCentreM: 0.22,
  blockSideM: 0.12,
  slowFromM: 1.0,
  reverseS: 1.1,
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

export function buildCarFirmware(input) {
  const c = normalizeCarConfig(input);
  return String.raw`// RC car firmware for an ESP32 DevKit (WROOM-32)
// ESC + steering servo, four VL53L0X time-of-flight sensors, an MPU6050 IMU, a Wi-Fi drive page,
// USB serial control, driver assists and the obstacle autopilot. The control loop is the same as
// the Quadruped Lab RC car simulator's, so tunes carry over.
//
// Libraries: ESP32Servo, Adafruit_VL53L0X (Arduino Library Manager). Board: "ESP32 Dev Module".
// The MPU6050 is read directly over I2C, no library needed. Mount it flat with its X arrow
// pointing forward, and keep the car still and level for 2 s at power-on (gyro calibration).
//
// USB serial at 115200: "d <throttle> <steer>" drives (-1..1), "auto 1|0", "assist 1|0",
// "limit <pct>", "trim <us>", "range <us>", "stop", "ping". Ten times a second it prints
// "T,ms,mode,vbat,left,centre,right,throttle,steer,high,speed,pitch,roll,assists" for the app.
// Licence: CC BY-NC-SA 4.0

#include <WiFi.h>
#include <WebServer.h>
#include <Wire.h>
#include <ESP32Servo.h>
#include <Adafruit_VL53L0X.h>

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

// ---------- Control loop numbers (defaults are the simulator's) ----------
const float G = 9.81f;
const float D2R = 0.0174533f;
const float TOF_RANGE_M   = 2.0;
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
const float REVERSE_S     = ${fl(c.reverseS)};   // includes the ESC double tap
const float REVERSE_MS    = 0.7;     // it cannot see behind: reverse slowly
const float TURN_S        = ${fl(c.turnS)};
const float STUCK_S       = ${fl(c.stuckS)};

Servo esc, steer;
Adafruit_VL53L0X tof[4];
bool tofOk[4] = {false, false, false, false};
float dist[4] = {TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M};
bool tofFresh = false;
WebServer server(80);

float cmdThrottle = 0, cmdSteer = 0;   // from the phone or USB, -1..1
bool cmdBrake = false;
uint32_t lastCmdMs = 0;
bool autopilot = false;
bool lowBattery = false;
float vbat = 0;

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
  for (int i = 0; i < 4; i++) {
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

// ---------- MPU6050 (raw registers) ----------
// Chip X forward, Y left, Z up. 44 Hz low-pass in the chip, +-4 g, +-500 deg/s.
bool imuOk = false;
float gyroBias[3] = {0, 0, 0};
float imuPitch = 0, imuRoll = 0;           // rad: nose up +, right side down +
float fFwd = 0, fUp = G, fRight = 0;       // specific force (m/s²)
float yawRate = 0;                         // rad/s, left +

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

// ---------- Control loop (same rules as the simulator's car-autopilot.js) ----------
enum Mode { MANUAL, CRUISE, REVERSE, TURN };
Mode mode = MANUAL;
struct Flags { bool rampAhead, onRamp, downhill, airborne, crest, wheelie, rollGuard, braking, steerLimited, autoBrake; } flags;
float apTimer = 0, apSide = 1, stuckTime = 0;
float vEst = 0, vFull = TOP_SPEED_MS, vc = 0, prevC = -1, tofAge = 0;
float thrOut = 0, steerOut = 0, airT = 0, landT = 0, climbT = 0, crestT = 0, rampT = 0, lastPitch = 0;
float brakeT = 0, still = 0, staticT = 0, tofMotion = 1;
float prevTof[3] = {-1, -1, -1};
bool wantReverse = false;

float clampf(float v, float lo, float hi) { return v < lo ? lo : v > hi ? hi : v; }

void autopilotStep(float l, float c, float r, float wallC, bool surface, float roll, float dt, float& thr, float& st) {
  if (mode == MANUAL) mode = CRUISE;
  if (mode == REVERSE) {
    apTimer -= dt;
    stuckTime = (fabsf(vEst) < 0.05f && apTimer < REVERSE_S - 0.3f) ? stuckTime + dt : 0;
    bool climbing = fabsf(lastPitch) > 5 * D2R || fabsf(roll) > 8 * D2R;   // blind reverse: tilting means climbing something
    if (apTimer <= 0 || stuckTime > 0.35f || climbing) { mode = TURN; apTimer = TURN_S; stuckTime = 0; }
    thr = vEst < -REVERSE_MS * 1.3f ? -0.08f : -clampf(REVERSE_MS / vFull + 0.5f * fmaxf(0, REVERSE_MS + vEst), 0.12f, 0.6f);
    st = -apSide;
    return;
  }
  if (mode == TURN) {
    apTimer -= dt;
    if (wallC < 0.1f) { mode = REVERSE; apTimer = REVERSE_S; }
    else if (apTimer <= 0) mode = CRUISE;
    thr = 0.35f * fminf(1, maxThrottle / 0.6f);
    st = apSide;
    return;
  }
  bool blocked = (!surface && wallC < BLOCK_CENTRE) || l < BLOCK_SIDE || r < BLOCK_SIDE;
  stuckTime = (thrOut > 0.1f && (vEst < 0.08f || staticT > 0) && !flags.onRamp) ? stuckTime + dt : 0;
  if (blocked || stuckTime > STUCK_S) {
    mode = REVERSE; apTimer = REVERSE_S; stuckTime = 0;
    apSide = l >= r ? 1 : -1;
    thr = -0.6f; st = 0;
    return;
  }
  float s;
  if (flags.onRamp || flags.downhill) {
    s = clampf(3 * roll, -0.4f, 0.4f);                       // steer away from the side that drops
  } else if (surface) {
    s = clampf(0.6f * ((r - l) / TOF_RANGE_M), -0.3f, 0.3f);  // meet the ramp square
  } else {
    float open = (l - r) / TOF_RANGE_M;
    float urgency = clampf((SLOW_FROM - wallC) / 0.8f, 0, 1);
    s = 1.6f * open + (urgency > 0 ? (l >= r ? 1 : -1) * urgency * 1.2f : 0);
    if (l < WALL_REPEL_M) s -= ((WALL_REPEL_M - l) / WALL_REPEL_M) * 0.9f;
    if (r < WALL_REPEL_M) s += ((WALL_REPEL_M - r) / WALL_REPEL_M) * 0.9f;
  }
  st = clampf(s, -1, 1);
  float sideAhead = fminf(l, r) * 0.87f;
  float dAhead = fminf(wallC, sideAhead < 0.6f ? sideAhead + 0.1f : TOF_RANGE_M);
  float vStopCap = sqrtf(2 * A_BRAKE * fmaxf(0, TOF_RANGE_M * 0.95f - STOP_M));
  float vT = fminf(CRUISE_MS * (maxThrottle / 0.6f), vStopCap);
  vT = fminf(vT, sqrtf(2 * A_BRAKE * fmaxf(0, dAhead - STOP_M)) + 0.25f);
  if (flags.rampAhead || flags.onRamp) vT = fminf(vT, RAMP_MS);
  if (flags.downhill) vT = fminf(vT, DOWNHILL_MS);
  if (flags.crest) vT = fminf(vT, 1.0f);
  float turnMs = sqrtf((LAT_MAX_G * G * WHEELBASE_M) / fmaxf(0.05f, tanf(fabsf(st) * STEER_MAX_RAD)));
  vT = fmaxf(0.5f, fminf(vT, turnMs));
  thr = vT / vFull + 0.6f * (vT - vEst);
  if (vEst > vT + 0.25f) thr = -clampf(0.35f + 0.5f * (vEst - vT), 0, 1);   // ESC brake
  thr = clampf(thr, -1, maxThrottle);
}

void controlStep(float dt, float& thrCmd, float& stCmd) {
  float l = dist[0], c = dist[1], r = dist[2], h = dist[3];
  float pitch = imuPitch, roll = imuRoll;
  float fMag = sqrtf(fFwd * fFwd + fUp * fUp + fRight * fRight);
  memset(&flags, 0, sizeof(flags));
  bool useImu = imuOk;

  airT = (useImu && fMag < 0.35f * G) ? airT + dt : 0;
  flags.airborne = airT > 0.04f;
  landT = flags.airborne ? 0.25f : fmaxf(0, landT - dt);
  flags.onRamp = useImu && pitch > 6 * D2R;
  flags.downhill = useImu && pitch < -6 * D2R;
  climbT = pitch > 8 * D2R ? 0.5f : fmaxf(0, climbT - dt);
  if (climbT > 0 && pitch < 4 * D2R && pitch < lastPitch) crestT = 0.7f;
  crestT = fmaxf(0, crestT - dt);
  flags.crest = crestT > 0;
  float pitchRate = (pitch - lastPitch) / fmaxf(dt, 1e-3f);
  lastPitch = pitch;

  float range = TOF_RANGE_M * 0.95f;
  bool rampSig = tofOk[3] && c < 1.5f && h > c + RAMP_DIFF_M;
  rampT = rampSig ? fminf(0.6f, rampT + dt) : fmaxf(0, rampT - dt);
  flags.rampAhead = rampT > 0.08f;
  bool surface = flags.rampAhead || flags.onRamp || flags.downhill;
  float wallC = (fabsf(h - c) < WALL_SAME_M || h < c) ? c : (surface ? TOF_RANGE_M : c);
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
  bool sceneStatic = l < range && c < range && r < range && tofMotion < 0.012f && fabsf(yawRate) < 0.1f;
  staticT = sceneStatic ? staticT + dt : 0;
  if (staticT > 0.3f) vEst *= 0.8f;
  tofAge += dt;

  // Speed estimate: IMU, ToF closing speed, motor model
  if (useImu && !flags.airborne) vEst += (fFwd - G * sinf(pitch)) * dt;
  bool closingValid = c < range && fabsf(steerOut) < 0.5f && !surface;
  if (closingValid) vEst += (vc > vEst ? 0.3f : 0.1f) * (vc - vEst);
  still = (closingValid && fabsf(vc) < 0.05f && fabsf(yawRate) < 0.15f) ? still + dt : 0;
  if (still > 0.3f) vEst *= 0.8f;
  if (thrOut > 0.05f && !flags.airborne) vEst += 0.02f * (thrOut * vFull - vEst);
  if (thrOut < -0.05f && mode == REVERSE) vEst += 0.03f * (thrOut * vFull * 0.7f - vEst);
  if (fabsf(thrOut) < 0.03f && fabsf(yawRate) < 0.1f && fabsf(fMag - G) < 0.6f) vEst *= 0.95f;
  vEst = clampf(vEst, -4, 20);
  if (closingValid && fabsf(steerOut) < 0.15f && thrOut > 0.3f && vc > 0.5f && c > 0.5f && fabsf(fFwd) < 1.5f)
    vFull = clampf(vFull + 0.05f * (vc / thrOut - vFull), 1, 16);

  float thr, st;
  bool reverse;
  if (autopilot) {
    autopilotStep(l, c, r, wallC, surface, roll, dt, thr, st);
    reverse = mode == REVERSE;
  } else {
    mode = MANUAL;
    thr = cmdThrottle * maxThrottle;
    st = cmdSteer;
    reverse = thr < 0;
    if (cmdBrake) { thr = -0.8f; reverse = false; }
    if (assist && (flags.onRamp || flags.rampAhead) && vEst > RAMP_MS * 1.6f) thr = fminf(thr, 0.25f);
    if (assist && flags.downhill) thr = fminf(thr, 0.3f);
    if (assist && !cmdBrake && thr > -0.05f && wallC < range && vEst > 0.6f) {   // emergency braking
      float need = (vEst * vEst) / (2 * fmaxf(0.05f, wallC - STOP_M * 0.6f));
      if (need > A_BRAKE * 1.3f) { flags.autoBrake = true; thr = -1; reverse = false; }
    }
  }

  if (assist || autopilot) {
    float v = fmaxf(0.3f, fabsf(vEst));
    float sMax = clampf(atanf((LAT_MAX_G * G * WHEELBASE_M) / (v * v)) / STEER_MAX_RAD, 0.25f, 1);
    if (fabsf(st) > sMax) { st = clampf(st, -sMax, sMax); flags.steerLimited = true; }
    if (useImu && (fabsf(roll) > ROLL_GUARD_DEG * D2R || fabsf(fRight) > 0.85f * G)) {
      flags.rollGuard = true; st *= 0.3f; thr = fminf(thr, 0.15f);
    }
    if (useImu && (pitch > WHEELIE_DEG * D2R || (pitch > 8 * D2R && pitchRate > 1.0f && !flags.rampAhead))) {
      flags.wheelie = true; thr = fminf(thr, 0);
    }
    if (flags.crest) thr = fminf(thr, 0.15f);
    if (useImu && fabsf(roll) > 10 * D2R && thr < 0 && !reverse) thr = 0.1f;
    if (flags.airborne) {                    // throttle lifts the nose, brake drops it
      thr = pitch < -6 * D2R ? 0.5f : pitch > 6 * D2R ? -0.6f : 0;
      st = 0;
    } else if (landT > 0) {
      st *= 0.3f;
    }
    if (thr > thrOut && thr > 0 && !flags.airborne) thr = fminf(thr, fmaxf(0, thrOut) + THROTTLE_RISE * dt);
  }
  brakeT = (thr < -0.02f && !reverse) ? brakeT + dt : 0;
  if (brakeT > 1.0f) { thr = 0; vEst *= 0.5f; }
  flags.braking = thr < -0.02f && !reverse;
  thrOut = thr;
  steerOut = st;
  wantReverse = reverse;
  thrCmd = clampf(thr, -1, 1);
  stCmd = clampf(st, -1, 1);
}

const char* modeName() {
  if (lowBattery) return "low";
  switch (mode) { case CRUISE: return "cruise"; case REVERSE: return "reverse"; case TURN: return "turn"; default: return "manual"; }
}
int flagBits() {
  return flags.rampAhead | flags.onRamp << 1 | flags.downhill << 2 | flags.airborne << 3 | flags.crest << 4 |
         flags.wheelie << 5 | flags.rollGuard << 6 | flags.braking << 7 | flags.steerLimited << 8 | flags.autoBrake << 9;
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
  Wire.setClock(400000);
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
  readBattery();

  if (now - lastCtl < 20) return;          // 50 Hz control loop, like the simulator
  float dt = (now - lastCtl) / 1000.0f;
  lastCtl = now;
  readImu(dt);

  float thr = 0, st = 0;
  bool linkOk = now - lastCmdMs < FAILSAFE_MS;
  bool apOk = autopilot && now - lastCmdMs < 1000;         // the open drive page or app is the dead-man switch
  if (lowBattery) {
    controlStep(dt, thr, st);
    thr = 0;
    wantReverse = false;
    digitalWrite(PIN_LED, (now / 100) % 2);                 // fast blink: recharge
  } else if (apOk || linkOk) {
    if (!apOk) autopilot = autopilot && apOk;
    controlStep(dt, thr, st);
    digitalWrite(PIN_LED, apOk ? HIGH : (now / 500) % 2);
  } else {
    autopilot = false;                                       // failsafe: no commands, stop
    cmdThrottle = 0; cmdSteer = 0; cmdBrake = false;
    controlStep(dt, thr, st);
    thr = 0; st = 0;
    wantReverse = false;
    digitalWrite(PIN_LED, LOW);
  }
  writeThrottle(thr, wantReverse);
  writeSteer(st);

  if (now - lastPrint >= 100) {
    lastPrint = now;
    Serial.printf("T,%lu,%s,%.2f,%.3f,%.3f,%.3f,%.2f,%.2f,%.3f,%.2f,%.1f,%.1f,%d\n", (unsigned long)now, modeName(),
                  vbat, dist[0], dist[1], dist[2], thr, st, dist[3], vEst, imuPitch / D2R, imuRoll / D2R, flagBits());
  }
}
`;
}

export const CAR_FIRMWARE = buildCarFirmware(CAR_CONFIG_DEFAULTS);
