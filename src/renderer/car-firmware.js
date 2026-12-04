// The RC car's ESP32 Arduino sketch, shown and downloadable from the car's Build & learn page.
// The autopilot numbers match sandbox3d-mujoco-car.js so a tune found in the simulator carries over.
export const CAR_FIRMWARE = String.raw`// RC car firmware for an ESP32 DevKit (WROOM-32)
// ESC + steering servo, three VL53L0X time-of-flight sensors, a Wi-Fi drive page,
// failsafes, and the same obstacle autopilot as the Quadruped Lab RC car simulator.
//
// Libraries: ESP32Servo, Adafruit_VL53L0X (Arduino Library Manager). Board: "ESP32 Dev Module".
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
const int PIN_XSHUT[3] = {32, 33, 27};          // left, centre, right
const uint8_t TOF_ADDR[3] = {0x30, 0x31, 0x32};
const int PIN_VBAT = 34;                         // divider: 100k to battery +, 33k to GND
const int PIN_LED = 2;

// ---------- Your car (tune these) ----------
const int   STEER_CENTER_US = 1500;   // trim: change in 10 us steps until it runs straight
const int   STEER_RANGE_US  = 400;    // full lock; keep it short of the linkage end stops
const bool  STEER_REVERSED  = false;  // flip if "left" turns right
const int   ESC_NEUTRAL_US  = 1500;
const int   ESC_RANGE_US    = 500;    // 1000..2000 us
const bool  ESC_REVERSED    = false;  // or swap the two motor wires
float       maxThrottle     = 0.4;    // 0.1..1, raise once you trust the car
const float CELLS           = 2;
const float CELL_CUTOFF_V   = 3.3;    // under load
const float VBAT_SCALE      = (100.0 + 33.0) / 33.0;
const uint32_t FAILSAFE_MS  = 400;

// Wi-Fi access point the car makes. Change the key before flashing (8+ characters).
const char* AP_SSID = "rc-car";
const char* AP_KEY  = "change-this-key";

// ---------- Autopilot (same numbers as the simulator) ----------
const float TOF_RANGE_M   = 2.0;
const float BLOCK_CENTRE  = 0.22;   // m
const float BLOCK_SIDE    = 0.12;   // m
const float SLOW_FROM     = 1.0;    // m: start slowing and turning harder
const float REVERSE_S     = 0.7;
const float TURN_S        = 0.6;
const float STUCK_S       = 0.8;

Servo esc, steer;
Adafruit_VL53L0X tof[3];
bool tofOk[3] = {false, false, false};
float dist[3] = {TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M};
WebServer server(80);

float cmdThrottle = 0, cmdSteer = 0;   // from the phone, -1..1
uint32_t lastCmdMs = 0;
bool autopilot = false;
bool lowBattery = false;
float vbat = 0;

enum ApMode { CRUISE, REVERSE, TURN };
ApMode apMode = CRUISE;
float apTimer = 0, apSide = 1, stuckTime = 0, lastCentre = 0;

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

// Car ESCs in Forward/Brake/Reverse mode treat the first reverse pulse after driving
// forward as brake, and only reverse after the stick has gone back to neutral.
// This does that "double tap" for you.
bool revArmed = false;
int revPhase = 0;
uint32_t revPhaseMs = 0;
void writeThrottle(float t) {
  uint32_t now = millis();
  if (t > -0.05f) {
    if (t > 0.05f) revArmed = false;
    revPhase = 0;
    writeEscRaw(t);
    return;
  }
  if (revArmed) { writeEscRaw(t); return; }
  if (revPhase == 0) { revPhase = 1; revPhaseMs = now; }
  if (revPhase == 1) {                    // brake
    writeEscRaw(-0.6f);
    if (now - revPhaseMs > 250) { revPhase = 2; revPhaseMs = now; }
  } else {                                // neutral, then reverse is armed
    writeEscRaw(0);
    if (now - revPhaseMs > 150) revArmed = true;
  }
}

// ---------- Sensors ----------
void setupTof() {
  for (int i = 0; i < 3; i++) { pinMode(PIN_XSHUT[i], OUTPUT); digitalWrite(PIN_XSHUT[i], LOW); }
  delay(10);
  for (int i = 0; i < 3; i++) {
    digitalWrite(PIN_XSHUT[i], HIGH);   // wake one sensor, it answers at 0x29
    delay(10);
    tofOk[i] = tof[i].begin(TOF_ADDR[i], false, &Wire);   // and give it its own address
    if (tofOk[i]) tof[i].startRangeContinuous(33);
    Serial.printf("ToF %d at 0x%02X: %s\n", i, TOF_ADDR[i], tofOk[i] ? "ok" : "NOT FOUND");
  }
}

void readTof() {
  for (int i = 0; i < 3; i++) {
    if (!tofOk[i] || !tof[i].isRangeComplete()) continue;
    uint16_t mm = tof[i].readRangeResult();
    // 8190/8191 or a failed reading means nothing in range: treat it as clear
    dist[i] = (mm == 0 || mm >= 2000) ? TOF_RANGE_M : mm / 1000.0f;
  }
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

// ---------- Autopilot ----------
void autopilotStep(float dt, float& thr, float& st) {
  float l = dist[0], c = dist[1], r = dist[2];
  if (apMode == REVERSE) {
    apTimer -= dt;
    thr = -0.5f; st = -apSide;            // reversing with opposite lock swings the nose to the open side
    if (apTimer <= 0) { apMode = TURN; apTimer = TURN_S; }
    return;
  }
  if (apMode == TURN) {
    apTimer -= dt;
    thr = 0.35f; st = apSide;
    if (c < 0.07f) { apMode = REVERSE; apTimer = REVERSE_S; }
    else if (apTimer <= 0) apMode = CRUISE;
    return;
  }
  // No wheel encoder: "stuck" = driving but the centre distance is not changing
  if (c < 1.5f && fabsf(c - lastCentre) < 0.02f) stuckTime += dt;
  else { stuckTime = 0; lastCentre = c; }
  bool blocked = c < BLOCK_CENTRE || l < BLOCK_SIDE || r < BLOCK_SIDE;
  if (blocked || stuckTime > STUCK_S) {
    apMode = REVERSE; apTimer = REVERSE_S; stuckTime = 0;
    apSide = l >= r ? 1 : -1;
    thr = 0; st = 0;
    return;
  }
  float open = (l - r) / TOF_RANGE_M;                         // + = more room on the left
  float urgency = constrain((SLOW_FROM - c) / 0.8f, 0.0f, 1.0f);
  float s = 1.6f * open;
  if (urgency > 0) s += (l >= r ? 1 : -1) * urgency * 1.2f;
  st = constrain(s, -1.0f, 1.0f);
  thr = maxThrottle * (1 - 0.65f * urgency);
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
  char buf[200];
  snprintf(buf, sizeof(buf), "%s  bat %.2f V (%.2f V/cell)%s\nToF L %.2f  C %.2f  R %.2f m\nlimit %d%%",
           autopilot ? (apMode == CRUISE ? "AUTO cruise" : apMode == REVERSE ? "AUTO reverse" : "AUTO turn") : "MANUAL",
           vbat, vbat / CELLS, lowBattery ? "  LOW - STOPPED" : "",
           dist[0], dist[1], dist[2], (int)(maxThrottle * 100));
  return String(buf);
}

void setupWeb() {
  WiFi.softAP(AP_SSID, AP_KEY);
  server.on("/", [] { server.send_P(200, "text/html", PAGE); });
  server.on("/drive", [] {
    cmdThrottle = constrain(server.arg("t").toFloat(), -1.0f, 1.0f);
    cmdSteer = constrain(server.arg("s").toFloat(), -1.0f, 1.0f);
    lastCmdMs = millis();
    if (autopilot && (fabsf(cmdThrottle) > 0.2f || fabsf(cmdSteer) > 0.2f)) autopilot = false;  // touching the pad takes over
    server.send(200, "text/plain", telemetry());
  });
  server.on("/auto", [] {
    autopilot = server.arg("on") == "1";
    apMode = CRUISE; stuckTime = 0;
    server.send(200, "text/plain", "ok");
  });
  server.on("/limit", [] {
    maxThrottle = constrain(server.arg("v").toFloat() / 100.0f, 0.1f, 1.0f);
    server.send(200, "text/plain", "ok");
  });
  server.begin();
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
  setupWeb();
  Serial.printf("Drive page: join %s, open http://%s\n", AP_SSID, WiFi.softAPIP().toString().c_str());
}

void loop() {
  static uint32_t lastMs = millis(), lastPrint = 0;
  uint32_t now = millis();
  float dt = (now - lastMs) / 1000.0f;
  lastMs = now;

  server.handleClient();
  readTof();
  readBattery();

  float thr = 0, st = 0;
  if (lowBattery) {
    thr = 0;
    digitalWrite(PIN_LED, (now / 100) % 2);                 // fast blink: recharge
  } else if (autopilot && now - lastCmdMs < 1000) {          // the open drive page is the dead-man switch
    autopilotStep(dt, thr, st);
    digitalWrite(PIN_LED, HIGH);
  } else if (now - lastCmdMs < FAILSAFE_MS) {
    thr = cmdThrottle * maxThrottle;
    st = cmdSteer;
    digitalWrite(PIN_LED, (now / 500) % 2);
  } else {
    thr = 0;                                                 // failsafe: no commands, stop
    st = 0;
    digitalWrite(PIN_LED, LOW);
  }
  writeThrottle(thr);
  writeSteer(st);

  if (now - lastPrint > 200) {
    lastPrint = now;
    Serial.println(telemetry());
  }
  delay(5);
}
`;
