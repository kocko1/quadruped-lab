// Extra Robotics Presets, Real-Time Electrical Rule Check (ERC) & Component Spec Badges

export const PART_SPEC_BADGES = {
  esp32: '240MHz · 3.3V',
  arduino_nano: 'ATmega328 · 5V',
  arduino_uno: 'ATmega328 · 5V',
  arduino_mega: '54 I/O · 5V',
  nano_rp2040: 'RP2040 · 3.3V',
  pca9685: 'I2C 0x40 · 16-Ch',
  servo: '2.2kg·cm · ≤6V',
  servo_mg996r: '11kg·cm · 2.5A',
  servo_ds3218: '20kg·cm · 3.0A',
  servo_sg90: '1.8kg·cm · 9g',
  servo_360: '360° Continuous',
  dc_motor: 'Brushed 6–12V',
  l298n: 'Dual H-Bridge 2A',
  tb6612: 'MOSFET Dual 1.2A',
  stepper: 'NEMA17 200-Step',
  a4988: 'STEP/DIR · 35V',
  relay: '5V Coil Switch',
  breadboard: '400-Pt Strip',
  power: '2S + 8A UBEC',
  lipo_3s: '11.1V 30C XT60',
  buck_lm2596: 'Step-Down 3A',
  cap: '1000µF Buffer',
  mosfet_n: 'Logic Gate N-Ch',
  diode_1n4007: 'Flyback 1A 1000V',
  resistor: 'Current Limit',
  switch: 'Slide Toggle',
  dip_switch: '8-Bit Config',
  led: '2V 15mA Diode',
  rgb_led: '3-Ch PWM LED',
  lcd1602: 'I2C 16×2 Text',
  lcd2004: 'I2C 20×4 Text',
  ssd1306: 'I2C 128×64 OLED',
  sevenseg: '7-Seg Numeric',
  led_bar: '10-LED Meter',
  neopixel: 'WS2812B Address',
  led_ring: '16-LED Ring',
  buzzer: 'Piezo Tone',
  mpu6050: 'I2C 0x68 6-DOF',
  bno055: 'I2C 0x28 9-DOF',
  vl53l0x: 'I2C 0x29 Laser',
  ina219: 'I2C 0x40 Shunt',
  hc05: 'Bluetooth UART',
  ultrasonic: 'TRIG/ECHO 4m',
  dht22: 'Temp/Humid',
  pir: 'IR Motion',
  photoresistor: 'Analog Light',
  ntc_temp: 'Thermistor',
  gas_sensor: 'MQ-2 Smoke',
  flame_sensor: 'IR Flame',
  sound_sensor: 'Audio Mic',
  ds1307: 'I2C 0x68 RTC',
  microsd: 'SPI Storage',
  ir_receiver: '38kHz IR',
  button: 'Tactile Switch',
  pot: '10kΩ Analog',
  slide_pot: 'Linear Fader',
  joystick: 'XY + Select',
  rotary_enc: 'CLK/DT Encoder',
  keypad: '4×4 Matrix'
};

export const EXTRA_ROBOTICS_PRESETS = {
  rover_2wd: {
    label: '2WD Robot Car (L298N + 2× DC Motors)',
    ubecVolt: 6.0,
    components: [
      { id: 'lipo', type: 'lipo_3s', label: '3S LiPo 11.1V', x: 24, y: 24, scale: 1 },
      { id: 'buck', type: 'buck_lm2596', label: 'LM2596 5V Buck', x: 24, y: 145, scale: 1 },
      { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 26, y: 270, scale: 1.2 },
      { id: 'l298n', type: 'l298n', label: 'L298N Dual H-Bridge', x: 340, y: 36, scale: 1 },
      { id: 'motorL', type: 'dc_motor', label: 'Left Wheel Motor', x: 640, y: 26, scale: 1 },
      { id: 'motorR', type: 'dc_motor', label: 'Right Wheel Motor', x: 640, y: 140, scale: 1 }
    ],
    wires: [
      ['lipo:V+', 'l298n:12V'],
      ['lipo:GND', 'l298n:GND'],
      ['lipo:V+', 'buck:IN+'],
      ['lipo:GND', 'buck:IN-'],
      ['buck:OUT+', 'esp32:VIN'],
      ['buck:OUT-', 'esp32:GND.1'],
      ['esp32:GND.2', 'l298n:GND'],
      ['esp32:D13', 'l298n:ENA'],
      ['esp32:D12', 'l298n:IN1'],
      ['esp32:D14', 'l298n:IN2'],
      ['esp32:D27', 'l298n:IN3'],
      ['esp32:D26', 'l298n:IN4'],
      ['esp32:D25', 'l298n:ENB'],
      ['l298n:OUT1', 'motorL:M+'],
      ['l298n:OUT2', 'motorL:M-'],
      ['l298n:OUT3', 'motorR:M+'],
      ['l298n:OUT4', 'motorR:M-']
    ],
    code: `// 2WD Robot Car: ESP32 + L298N + 2x DC Geared Motors
const int ENA = 13, IN1 = 12, IN2 = 14;
const int ENB = 25, IN3 = 27, IN4 = 26;

void setup() {
  Serial.begin(115200);
  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);
  pinMode(ENB, OUTPUT); pinMode(IN3, OUTPUT); pinMode(IN4, OUTPUT);
}

void loop() {
  // Drive Forward (both CW)
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH); digitalWrite(IN4, LOW);
  analogWrite(ENA, 210); analogWrite(ENB, 210);
  Serial.println("2WD: Forward 82%");
  delay(800);

  // Spin Right (Left CW, Right CCW)
  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);  digitalWrite(IN4, HIGH);
  analogWrite(ENA, 180); analogWrite(ENB, 180);
  Serial.println("2WD: Pivot Right");
  delay(600);
}`
  },
  arm_mg996r: {
    label: 'MG996R 2-DOF Robot Arm (Joystick)',
    ubecVolt: 6.0,
    components: [
      { id: 'pwr', type: 'power', label: '2S 18650 + UBEC (6V)', x: 20, y: 20, scale: 1 },
      { id: 'nano', type: 'arduino_nano', label: 'Arduino Nano', x: 26, y: 175, scale: 1.2 },
      { id: 'joy', type: 'joystick', label: 'Arm Control Stick', x: 310, y: 185, scale: 0.85 },
      { id: 'base996', type: 'servo_mg996r', label: 'MG996R Base', x: 540, y: 24, scale: 1.36 },
      { id: 'elbow996', type: 'servo_mg996r', label: 'MG996R Elbow', x: 540, y: 200, scale: 1.36 }
    ],
    wires: [
      ['pwr:M360_5V', 'nano:5V'],
      ['pwr:GND', 'nano:GND.1'],
      ['nano:5V', 'joy:VCC'],
      ['nano:GND.2', 'joy:GND'],
      ['nano:A0', 'joy:HORZ'],
      ['nano:A1', 'joy:VERT'],
      ['pwr:UBEC_VOUT', 'base996:V+'],
      ['pwr:GND', 'base996:GND'],
      ['nano:9', 'base996:PWM'],
      ['pwr:UBEC_VOUT', 'elbow996:V+'],
      ['pwr:GND', 'elbow996:GND'],
      ['nano:10', 'elbow996:PWM']
    ],
    code: `#include <Servo.h>
Servo baseServo;
Servo elbowServo;

void setup() {
  Serial.begin(115200);
  baseServo.attach(9);
  elbowServo.attach(10);
}

void loop() {
  int bx = analogRead(A0);
  int ey = analogRead(A1);
  int degA = map(bx, 0, 1023, 20, 160);
  int degB = map(ey, 0, 1023, 25, 155);
  baseServo.write(degA);
  elbowServo.write(degB);
  Serial.print("Arm Angles: "); Serial.print(degA); Serial.print(","); Serial.println(degB);
  delay(120);
}`
  },
  stepper_a4988: {
    label: 'NEMA17 Stepper + A4988 Driver Axis',
    ubecVolt: 5.0,
    components: [
      { id: 'lipo', type: 'lipo_3s', label: '12V Motor Supply', x: 24, y: 24, scale: 1 },
      { id: 'uno', type: 'arduino_uno', label: 'Arduino Uno', x: 24, y: 155, scale: 0.9 },
      { id: 'a4988', type: 'a4988', label: 'A4988 Driver', x: 340, y: 40, scale: 1 },
      { id: 'stepper', type: 'stepper', label: 'NEMA17 Stepper', x: 540, y: 26, scale: 0.9 }
    ],
    wires: [
      ['lipo:V+', 'a4988:VMOT'],
      ['lipo:GND', 'a4988:GND_M'],
      ['uno:5V', 'a4988:VDD'],
      ['uno:GND.1', 'a4988:GND'],
      ['lipo:GND', 'uno:GND.2'],
      ['uno:3', 'a4988:STEP'],
      ['uno:4', 'a4988:DIR'],
      ['a4988:2B', 'stepper:B+'],
      ['a4988:2A', 'stepper:B-'],
      ['a4988:1A', 'stepper:A+'],
      ['a4988:1B', 'stepper:A-']
    ],
    code: `// NEMA17 Stepper + A4988 STEP/DIR Control
const int STEP_PIN = 3;
const int DIR_PIN = 4;

void setup() {
  Serial.begin(115200);
  pinMode(STEP_PIN, OUTPUT);
  pinMode(DIR_PIN, OUTPUT);
  digitalWrite(DIR_PIN, HIGH);
}

void loop() {
  digitalWrite(STEP_PIN, HIGH);
  delay(60);
  digitalWrite(STEP_PIN, LOW);
  delay(60);
}`
  },
  obstacle_tof: {
    label: 'Obstacle Bot (TB6612 + VL53L0X + OLED)',
    ubecVolt: 5.0,
    components: [
      { id: 'pwr', type: 'power', label: '2S 18650 + UBEC', x: 20, y: 20, scale: 1 },
      { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 24, y: 170, scale: 1.2 },
      { id: 'tb6612', type: 'tb6612', label: 'TB6612FNG Driver', x: 320, y: 24, scale: 1 },
      { id: 'dc1', type: 'dc_motor', label: 'Drive Motor', x: 560, y: 28, scale: 1 },
      { id: 'tof', type: 'vl53l0x', label: 'VL53L0X Laser', x: 330, y: 190, scale: 1 },
      { id: 'oled', type: 'ssd1306', label: 'OLED SSD1306', x: 540, y: 175, scale: 1.05 }
    ],
    wires: [
      ['pwr:M360_5V', 'esp32:VIN'],
      ['pwr:GND', 'esp32:GND.1'],
      ['pwr:UBEC_VOUT', 'tb6612:VM'],
      ['esp32:3V3', 'tb6612:VCC'],
      ['esp32:GND.2', 'tb6612:GND'],
      ['esp32:3V3', 'tb6612:STBY'],
      ['esp32:D13', 'tb6612:PWMA'],
      ['esp32:D12', 'tb6612:AIN1'],
      ['esp32:D14', 'tb6612:AIN2'],
      ['tb6612:AO1', 'dc1:M+'],
      ['tb6612:AO2', 'dc1:M-'],
      ['esp32:3V3', 'tof:VIN'],
      ['esp32:GND.2', 'tof:GND'],
      ['esp32:D21', 'tof:SDA'],
      ['esp32:D22', 'tof:SCL'],
      ['esp32:3V3', 'oled:VIN'],
      ['esp32:GND.2', 'oled:GND'],
      ['esp32:D21', 'oled:DATA'],
      ['esp32:D22', 'oled:CLK']
    ],
    code: `#include <Wire.h>
#include <Adafruit_SSD1306.h>
Adafruit_SSD1306 oled(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  oled.begin();
  pinMode(13, OUTPUT); pinMode(12, OUTPUT); pinMode(14, OUTPUT);
}

void loop() {
  digitalWrite(12, HIGH); digitalWrite(14, LOW);
  analogWrite(13, 190);
  oled.clearDisplay();
  oled.setCursor(4, 12);
  oled.println("ToF Laser: CLEAR");
  oled.println("Motor: CRUISING");
  oled.display();
  delay(250);
}`
  }
};

function makeUf(wires, components = []) {
  const parent = new Map();
  const find = x => {
    if (!parent.has(x)) parent.set(x, x);
    if (parent.get(x) !== x) parent.set(x, find(parent.get(x)));
    return parent.get(x);
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  components.forEach(c => {
    if (c.type === 'buck_lm2596') union(`${c.id}:IN-`, `${c.id}:OUT-`);
    else if (c.type === 'a4988') union(`${c.id}:GND_M`, `${c.id}:GND`);
    else if (c.type === 'pca9685') union(`${c.id}:GND`, `${c.id}:GND_PWR`);
  });
  wires.forEach(w => union(w.from, w.to));
  return { find, same: (a, b) => find(a) === find(b) };
}

export function runElectricalRuleCheck(components, wires, ubecVolt, isMcuType, isServoType) {
  const issues = [];
  const net = makeUf(wires, components);
  const mcu = components.find(c => isMcuType(c.type));

  // 1. Common Ground check between MCU and external power / motor drivers
  if (mcu) {
    const mcuGndCandidates = [`${mcu.id}:GND.1`, `${mcu.id}:GND.2`, `${mcu.id}:GND.3`];
    const mcuGndNets = new Set(mcuGndCandidates.map(k => net.find(k)));
    const extGnds = [];
    components.forEach(c => {
      if (c.type === 'power') extGnds.push({ c, pin: 'GND' });
      else if (c.type === 'lipo_3s') extGnds.push({ c, pin: 'GND' });
      else if (c.type === 'l298n') extGnds.push({ c, pin: 'GND' });
      else if (c.type === 'tb6612') extGnds.push({ c, pin: 'GND' });
      else if (c.type === 'pca9685') extGnds.push({ c, pin: 'GND' });
    });
    extGnds.forEach(({ c, pin }) => {
      const hasAnyWire = wires.some(w => w.from.startsWith(c.id + ':') || w.to.startsWith(c.id + ':'));
      if (hasAnyWire && !mcuGndNets.has(net.find(`${c.id}:${pin}`))) {
        issues.push({
          severity: 'error',
          title: `Missing Common GND: ${c.label}`,
          detail: `${c.label}:${pin} is not linked to ${mcu.label} GND. Signals float without a shared return reference.`
        });
      }
    });
  }

  // 2. 3S LiPo (11.1V) direct connection check
  const lipos = components.filter(c => c.type === 'lipo_3s');
  lipos.forEach(lp => {
    const lpNet = net.find(`${lp.id}:V+`);
    if (mcu && ['VIN', '5V', '3V3', '3.3V'].some(p => net.find(`${mcu.id}:${p}`) === lpNet)) {
      issues.push({
        severity: 'error',
        title: `11.1V Directly Into ${mcu.label}!`,
        detail: `${lp.label}:V+ feeds ${mcu.label} without a step-down buck/UBEC — instant regulator failure!`
      });
    }
    components.filter(c => isServoType(c.type)).forEach(sv => {
      if (net.find(`${sv.id}:V+`) === lpNet) {
        issues.push({
          severity: 'error',
          title: `11.1V Directly Into ${sv.label}!`,
          detail: 'Hobby servos max out at 6.0V–7.2V. Step 3S LiPo down through an LM2596 Buck or UBEC first.'
        });
      }
    });
  });

  // 3. I2C Address collisions (INA219 default 0x40 vs PCA9685 default 0x40, duplicate PCA9685 addresses)
  const pcas = components.filter(c => c.type === 'pca9685');
  const pcaAddrs = new Map();
  pcas.forEach(p => {
    const a = (p.props && p.props.addr) || '0x40';
    if (pcaAddrs.has(a)) {
      issues.push({
        severity: 'error',
        title: `I2C Address Conflict (${a})`,
        detail: `Two PCA9685 boards share address ${a}. Change the second board to 0x41 in the Component Inspector.`
      });
    }
    pcaAddrs.set(a, p);
  });
  if (components.some(c => c.type === 'ina219') && pcaAddrs.has('0x40')) {
    issues.push({
      severity: 'warn',
      title: 'I2C Address Collision at 0x40 (INA219 + PCA9685)',
      detail: 'INA219 defaults to 0x40, which collides with PCA9685 (0x40). Select PCA9685 and bump its address to 0x41.'
    });
  }

  // 4. TB6612 STBY pin unwired warning
  components.filter(c => c.type === 'tb6612').forEach(tb => {
    const stbyWired = wires.some(w => w.from === `${tb.id}:STBY` || w.to === `${tb.id}:STBY`);
    if (!stbyWired) {
      issues.push({
        severity: 'warn',
        title: `${tb.label}: STBY Left Unwired`,
        detail: 'TB6612FNG stays disabled in standby until STBY is pulled HIGH (to 3V3 / 5V or a GPIO pin).'
      });
    }
  });

  // 5. LED missing current-limiting resistor
  if (mcu) {
    const leds = components.filter(c => c.type === 'led');
    const resistors = components.filter(c => c.type === 'resistor');
    leds.forEach(led => {
      const aNet = net.find(`${led.id}:A`);
      const hasResistor = resistors.some(r => net.find(`${r.id}:1`) === aNet || net.find(`${r.id}:2`) === aNet);
      const wiredToMcuDirect = wires.some(w =>
        (net.find(w.from) === aNet && w.to.startsWith(mcu.id + ':')) ||
        (net.find(w.to) === aNet && w.from.startsWith(mcu.id + ':'))
      );
      if (wiredToMcuDirect && !hasResistor) {
        issues.push({
          severity: 'warn',
          title: `${led.label} Missing Series Resistor`,
          detail: 'Wire a 220Ω resistor in series with the LED Anode (A) to avoid overcurrent on the GPIO pin.'
        });
      }
    });
  }

  // 6. UBEC over-voltage on servos
  if (Number(ubecVolt) >= 7.0 && components.some(c => c.type === 'servo' || c.type === 'servo_sg90' || c.type === 'servo_360')) {
    issues.push({
      severity: 'error',
      title: `UBEC ${ubecVolt}V Exceeds 6.0V Micro Servo Rating`,
      detail: 'Lower UBEC voltage to 5.0V or 6.0V, or swap to high-voltage MG996R/DS3218 servos.'
    });
  }

  const hasErr = issues.some(i => i.severity === 'error');
  const status = hasErr ? 'error' : issues.length ? 'warn' : 'ok';
  return { status, issues };
}

export function getPartThumbnailSvg(type) {
  const wrap = (inner) => `<svg viewBox="0 0 64 38" class="w-16 h-9 shrink-0 rounded bg-[#070b12] border border-slate-800/90">${inner}</svg>`;
  switch (type) {
    case 'esp32':
      return wrap(`<rect x="10" y="7" width="44" height="24" rx="2.5" fill="#1e293b" stroke="#475569"/><rect x="34" y="10" width="16" height="18" rx="1.5" fill="#cbd5e1"/><rect x="8" y="14" width="6" height="10" rx="1" fill="#94a3b8"/>`);
    case 'arduino_nano':
    case 'nano_rp2040':
      return wrap(`<rect x="10" y="10" width="44" height="18" rx="2" fill="${type === 'nano_rp2040' ? '#1e293b' : '#0f766e'}" stroke="#2dd4bf"/><rect x="8" y="14" width="7" height="10" fill="#cbd5e1"/><rect x="27" y="14" width="10" height="10" rx="1" fill="#0f172a"/>`);
    case 'arduino_uno':
    case 'arduino_mega':
      return wrap(`<rect x="8" y="5" width="48" height="28" rx="2.5" fill="#0e7490" stroke="#38bdf8"/><rect x="6" y="9" width="8" height="8" fill="#cbd5e1"/><rect x="7" y="21" width="8" height="7" fill="#0f172a"/><rect x="26" y="15" width="22" height="7" fill="#0f172a"/>`);
    case 'pca9685':
      return wrap(`<rect x="8" y="6" width="48" height="26" rx="2" fill="#0369a1" stroke="#38bdf8"/><rect x="10" y="10" width="8" height="18" rx="1" fill="#16a34a"/><rect x="25" y="13" width="10" height="12" fill="#0f172a"/><rect x="42" y="9" width="10" height="20" fill="#fbbf24" opacity="0.85"/>`);
    case 'servo':
    case 'servo_sg90':
      return wrap(`<rect x="16" y="11" width="26" height="18" rx="2" fill="#0284c7"/><rect x="11" y="17" width="36" height="4" fill="#38bdf8"/><circle cx="35" cy="11" r="4" fill="#0f172a"/><rect x="33" y="6" width="18" height="4" rx="2" fill="${type === 'servo_sg90' ? '#e2e8f0' : '#38bdf8'}"/>`);
    case 'servo_mg996r':
    case 'servo_ds3218':
      return wrap(`<rect x="14" y="10" width="32" height="21" rx="2" fill="#111827" stroke="${type === 'servo_ds3218' ? '#f43f5e' : '#f59e0b'}"/><rect x="9" y="17" width="42" height="4" fill="#334155"/><circle cx="37" cy="10" r="4.5" fill="#94a3b8"/><rect x="25" y="5" width="25" height="4.5" rx="2" fill="${type === 'servo_ds3218' ? '#f43f5e' : '#f59e0b'}"/>`);
    case 'servo_360':
      return wrap(`<rect x="14" y="11" width="24" height="18" rx="2" fill="#0284c7"/><circle cx="42" cy="19" r="10" fill="#10b981" opacity="0.85" stroke="#ecfdf5"/><circle cx="42" cy="19" r="3" fill="#0f172a"/>`);
    case 'dc_motor':
      return wrap(`<rect x="12" y="11" width="32" height="16" rx="2.5" fill="#eab308" stroke="#a16207"/><circle cx="24" cy="19" r="7" fill="#0f172a" stroke="#e2e8f0"/><line x1="18" y1="19" x2="30" y2="19" stroke="#fef08a" stroke-width="2"/><rect x="44" y="13" width="10" height="12" rx="1.5" fill="#cbd5e1"/>`);
    case 'l298n':
      return wrap(`<rect x="14" y="4" width="36" height="30" rx="2" fill="#9f1239" stroke="#fb7185"/><rect x="22" y="7" width="20" height="14" rx="1.5" fill="#1e293b"/><rect x="10" y="10" width="6" height="18" fill="#2563eb"/><rect x="48" y="10" width="6" height="18" fill="#2563eb"/>`);
    case 'tb6612':
    case 'a4988':
      return wrap(`<rect x="16" y="7" width="32" height="24" rx="2" fill="#be123c" stroke="#fda4af"/><rect x="26" y="13" width="12" height="12" fill="#0f172a"/>${type === 'a4988' ? '<circle cx="42" cy="12" r="3" fill="#cbd5e1"/>' : ''}`);
    case 'stepper':
      return wrap(`<rect x="18" y="5" width="28" height="28" rx="3" fill="#1e293b" stroke="#94a3b8"/><circle cx="32" cy="19" r="10" fill="#cbd5e1"/><circle cx="32" cy="19" r="3.5" fill="#0f172a"/>`);
    case 'relay':
      return wrap(`<rect x="12" y="6" width="40" height="26" rx="2" fill="#1d4ed8"/><rect x="18" y="9" width="24" height="20" rx="1.5" fill="#0284c7" stroke="#bae6fd"/>`);
    case 'breadboard':
      return wrap(`<rect x="6" y="7" width="52" height="24" rx="2" fill="#e2e8f0"/><line x1="9" y1="11" x2="55" y2="11" stroke="#ef4444" stroke-width="1.5"/><line x1="9" y1="27" x2="55" y2="27" stroke="#2563eb" stroke-width="1.5"/><line x1="9" y1="19" x2="55" y2="19" stroke="#94a3b8" stroke-width="2"/>`);
    case 'power':
      return wrap(`<rect x="10" y="6" width="44" height="26" rx="3" fill="#0f172a" stroke="#38bdf8"/><rect x="13" y="9" width="20" height="9" rx="2" fill="#0284c7"/><rect x="13" y="20" width="20" height="9" rx="2" fill="#0369a1"/><rect x="36" y="10" width="15" height="18" rx="1.5" fill="#1e293b"/>`);
    case 'lipo_3s':
      return wrap(`<rect x="10" y="8" width="38" height="22" rx="3" fill="#18181b" stroke="#f59e0b" stroke-width="1.5"/><rect x="48" y="14" width="8" height="10" rx="1" fill="#eab308"/><text x="29" y="22" text-anchor="middle" fill="#fbbf24" font-size="8" font-family="monospace" font-weight="bold">3S 11V</text>`);
    case 'buck_lm2596':
      return wrap(`<rect x="10" y="8" width="44" height="22" rx="2" fill="#0c4a6e" stroke="#38bdf8"/><circle cx="24" cy="19" r="6" fill="#0f172a" stroke="#64748b"/><rect x="36" y="12" width="10" height="12" fill="#0284c7"/><circle cx="41" cy="15" r="2.2" fill="#fbbf24"/>`);
    case 'cap':
      return wrap(`<circle cx="32" cy="18" r="12" fill="#1e293b" stroke="#94a3b8" stroke-width="1.5"/><path d="M32 6 A12 12 0 0 1 44 18 L32 18 Z" fill="#e2e8f0" opacity="0.85"/>`);
    case 'mosfet_n':
      return wrap(`<rect x="22" y="6" width="20" height="7" fill="#cbd5e1"/><rect x="20" y="12" width="24" height="13" fill="#0f172a"/><line x1="25" y1="25" x2="25" y2="33" stroke="#94a3b8" stroke-width="2.5"/><line x1="32" y1="25" x2="32" y2="33" stroke="#94a3b8" stroke-width="2.5"/><line x1="39" y1="25" x2="39" y2="33" stroke="#94a3b8" stroke-width="2.5"/>`);
    case 'diode_1n4007':
      return wrap(`<line x1="8" y1="19" x2="56" y2="19" stroke="#94a3b8" stroke-width="2.5"/><rect x="18" y="12" width="28" height="14" rx="2" fill="#0f172a"/><rect x="39" y="12" width="5" height="14" fill="#e2e8f0"/>`);
    case 'resistor':
      return wrap(`<line x1="8" y1="19" x2="56" y2="19" stroke="#94a3b8" stroke-width="2"/><rect x="18" y="13" width="28" height="12" rx="4" fill="#e7cfa0"/><rect x="22" y="13" width="3" height="12" fill="#ef4444"/><rect x="28" y="13" width="3" height="12" fill="#ef4444"/><rect x="34" y="13" width="3" height="12" fill="#92400e"/>`);
    case 'switch':
    case 'dip_switch':
      return wrap(`<rect x="14" y="10" width="36" height="18" rx="2" fill="${type === 'dip_switch' ? '#dc2626' : '#334155'}"/><rect x="22" y="14" width="12" height="10" rx="1" fill="#e2e8f0"/>`);
    case 'led':
    case 'rgb_led':
    case 'neopixel':
      return wrap(`<circle cx="32" cy="17" r="10" fill="${type === 'led' ? '#ef4444' : '#38bdf8'}" opacity="0.85" stroke="#ffffff"/><line x1="28" y1="27" x2="28" y2="34" stroke="#94a3b8" stroke-width="2"/><line x1="36" y1="27" x2="36" y2="34" stroke="#94a3b8" stroke-width="2"/>`);
    case 'led_ring':
      return wrap(`<circle cx="32" cy="19" r="12" fill="none" stroke="#38bdf8" stroke-width="4" stroke-dasharray="3 2.5"/>`);
    case 'lcd1602':
    case 'lcd2004':
      return wrap(`<rect x="8" y="7" width="48" height="24" rx="2" fill="#15803d"/><rect x="12" y="11" width="40" height="16" rx="1" fill="#84cc16" opacity="0.85"/>`);
    case 'ssd1306':
      return wrap(`<rect x="14" y="5" width="36" height="28" rx="2" fill="#0369a1"/><rect x="17" y="10" width="30" height="18" rx="1" fill="#020617" stroke="#38bdf8"/>`);
    case 'sevenseg':
      return wrap(`<rect x="18" y="4" width="28" height="30" rx="2" fill="#0f172a" stroke="#475569"/><rect x="24" y="8" width="16" height="3" fill="#ef4444"/><rect x="24" y="17.5" width="16" height="3" fill="#ef4444"/><rect x="24" y="27" width="16" height="3" fill="#ef4444"/><rect x="37" y="9" width="3" height="20" fill="#ef4444"/>`);
    case 'led_bar':
      return wrap(`<rect x="10" y="11" width="44" height="16" rx="2" fill="#0f172a"/>${[0,1,2,3,4,5,6].map(i => `<rect x="${13+i*5.5}" y="14" width="3.8" height="10" fill="${i<4 ? '#22c55e' : i<6 ? '#facc15' : '#ef4444'}"/>`).join('')}`);
    case 'buzzer':
      return wrap(`<circle cx="32" cy="19" r="12" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/><circle cx="32" cy="19" r="3" fill="#0f172a"/>`);
    case 'ultrasonic':
      return wrap(`<rect x="10" y="8" width="44" height="22" rx="2" fill="#0284c7"/><circle cx="21" cy="19" r="7.5" fill="#cbd5e1" stroke="#475569"/><circle cx="43" cy="19" r="7.5" fill="#cbd5e1" stroke="#475569"/>`);
    case 'vl53l0x':
      return wrap(`<rect x="14" y="7" width="36" height="24" rx="2" fill="#581c87" stroke="#c084fc"/><rect x="24" y="13" width="16" height="11" rx="1.5" fill="#0f172a"/><circle cx="29" cy="18.5" r="2.5" fill="#a855f7"/>`);
    case 'mpu6050':
    case 'bno055':
      return wrap(`<rect x="14" y="7" width="36" height="24" rx="2" fill="#0369a1" stroke="#38bdf8"/><rect x="26" y="13" width="12" height="12" fill="#0f172a"/><text x="32" y="30" text-anchor="middle" fill="#bae6fd" font-size="6.5" font-family="monospace">IMU</text>`);
    case 'ina219':
      return wrap(`<rect x="14" y="7" width="36" height="24" rx="2" fill="#065f46" stroke="#34d399"/><rect x="22" y="12" width="20" height="9" fill="#0f172a"/><text x="32" y="18.5" text-anchor="middle" fill="#fef08a" font-size="6.5" font-family="monospace">R100</text>`);
    case 'hc05':
      return wrap(`<rect x="12" y="8" width="40" height="22" rx="2" fill="#1d4ed8"/><rect x="15" y="11" width="24" height="16" fill="#16a34a"/><path d="M42 12 h6 v5 h-4 v5 h4" fill="none" stroke="#fde047" stroke-width="1.8"/>`);
    case 'joystick':
      return wrap(`<rect x="16" y="6" width="32" height="26" rx="2" fill="#0f172a" stroke="#475569"/><circle cx="32" cy="19" r="9" fill="#334155"/><circle cx="32" cy="19" r="5" fill="#0f172a"/>`);
    case 'pot':
    case 'slide_pot':
    case 'rotary_enc':
      return wrap(`<rect x="18" y="7" width="28" height="24" rx="2" fill="#0369a1"/><circle cx="32" cy="19" r="7.5" fill="#cbd5e1"/><line x1="32" y1="19" x2="36" y2="13" stroke="#0f172a" stroke-width="2"/>`);
    case 'button':
      return wrap(`<rect x="20" y="9" width="24" height="20" rx="2" fill="#cbd5e1"/><circle cx="32" cy="19" r="6" fill="#2563eb"/>`);
    case 'keypad':
      return wrap(`<rect x="18" y="4" width="28" height="30" rx="2" fill="#1e293b" stroke="#64748b"/>${[0,1,2,3].map(r=>[0,1,2,3].map(c=>`<rect x="${21+c*6}" y="${7+r*6.5}" width="4" height="4.5" rx="0.5" fill="#38bdf8"/>`).join('')).join('')}`);
    default:
      return wrap(`<rect x="14" y="7" width="36" height="24" rx="2" fill="#1e293b" stroke="#64748b"/><rect x="24" y="13" width="16" height="12" rx="1" fill="#0284c7"/><circle cx="19" cy="19" r="2.2" fill="#fbbf24"/>`);
  }
}
