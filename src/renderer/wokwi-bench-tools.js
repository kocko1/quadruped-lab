// Modular engineering utilities for the Wokwi Circuit Simulator:
// - Starter C++ Code Generator from live circuit wiring
// - Live Power & Current Rail Budget Estimator
// - Bill of Materials (BOM) & Pin-Map Markdown Exporter
// - Vector SVG Diagram Exporter (Layer-View & Waypoint aware)
// - Serial Plotter + Multi-Channel Logic Analyzer Controller

function buildWireAdjacency(components, wires) {
  const adj = new Map();
  const link = (a, b) => {
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a).add(b);
    adj.get(b).add(a);
  };
  components.forEach(c => {
    if (c.type === 'resistor') link(`${c.id}:1`, `${c.id}:2`);
  });
  wires.forEach(w => link(w.from, w.to));
  return adj;
}

function findConnectedMcuPin(adj, startPinKey, mcuId) {
  if (!mcuId || !adj.has(startPinKey)) return null;
  const visited = new Set([startPinKey]);
  const queue = [startPinKey];
  while (queue.length) {
    const cur = queue.shift();
    if (cur.startsWith(mcuId + ':')) {
      const pName = cur.slice(mcuId.length + 1);
      if (!['GND.1', 'GND.2', 'GND.3', '3V3', '3.3V', '5V', 'VIN'].includes(pName)) {
        return pName;
      }
    }
    const nbrs = adj.get(cur);
    if (!nbrs) continue;
    for (const nxt of nbrs) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  return null;
}

function toCppPinLiteral(pinName, fallback = '2') {
  const s = String(pinName || fallback).trim();
  if (/^D\d+$/i.test(s)) return s.slice(1);
  if (/^A\d+$/i.test(s)) return s.toUpperCase();
  if (/^\d+$/.test(s)) return s;
  return `"${s}"`;
}

function isServoType(t) {
  return t === 'servo' || t === 'servo_mg996r' || t === 'servo_ds3218' || t === 'servo_sg90' || t === 'servo_360';
}

export function generateStarterCode(components, wires, activeMcu, mcuSpec) {
  if (!activeMcu) {
    return `// Add a microcontroller (ESP32, Arduino Nano, Uno, or Mega) first.\nvoid setup() {\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  delay(500);\n}`;
  }

  const adj = buildWireAdjacency(components, wires);
  const mcuId = activeMcu.id;
  const includes = new Set();
  const globals = [];
  const setupLines = ['  Serial.begin(115200);'];
  const loopLines = [];

  const pcas = components.filter(c => c.type === 'pca9685');
  const servos = components.filter(c => isServoType(c.type));
  const lcds = components.filter(c => c.type === 'lcd1602' || c.type === 'lcd2004');
  const oleds = components.filter(c => c.type === 'ssd1306');
  const ultrasonics = components.filter(c => c.type === 'ultrasonic');
  const dhts = components.filter(c => c.type === 'dht22');
  const neopixels = components.filter(c => c.type === 'neopixel' || c.type === 'led_ring');
  const steppers = components.filter(c => c.type === 'stepper');
  const hbridges = components.filter(c => c.type === 'l298n' || c.type === 'tb6612');
  const vl53s = components.filter(c => c.type === 'vl53l0x');
  const bnos = components.filter(c => c.type === 'bno055');
  const inas = components.filter(c => c.type === 'ina219');
  const rgbLeds = components.filter(c => c.type === 'rgb_led');
  const leds = components.filter(c => c.type === 'led');
  const pots = components.filter(c => c.type === 'pot' || c.type === 'slide_pot');
  const pirs = components.filter(c => c.type === 'pir');
  const buttons = components.filter(c => c.type === 'button');
  const buzzers = components.filter(c => c.type === 'buzzer');
  const mpus = components.filter(c => c.type === 'mpu6050');
  const bno085s = components.filter(c => c.type === 'bno085');
  const pcaMuxes = components.filter(c => c.type === 'pca9548a');
  const lidars = components.filter(c => c.type === 'lidar');
  const gyros = components.filter(c => c.type === 'gyro_stabilizer');
  const espCams = components.filter(c => c.type === 'esp32cam');
  const stereos = components.filter(c => c.type === 'stereo_depth');
  const elrsRxs = components.filter(c => c.type === 'elrs_rx');
  const gpsNeos = components.filter(c => c.type === 'gps_neo');
  const fsrFeet = components.filter(c => c.type === 'fsr_foot');
  const fsrHubs = components.filter(c => c.type === 'foot_fsr_hub');
  const as5600s = components.filter(c => c.type === 'as5600_hub');
  const loras = components.filter(c => c.type === 'lora_sx1278');
  const dualUbecs = components.filter(c => c.type === 'dual_ubec');
  const bmsUnits = components.filter(c => c.type === 'bms_2s');
  let wireBegun = false;
  const ensureWireSetup = () => {
    includes.add('#include <Wire.h>');
    if (!wireBegun) {
      wireBegun = true;
      setupLines.push('  Wire.begin();');
    }
  };

  if (pcas.length) {
    includes.add('#include <Wire.h>');
    includes.add('#include <Adafruit_PWMServoDriver.h>');
    pcas.forEach((pca, idx) => {
      const addr = (pca.props && pca.props.addr) || '0x40';
      const obj = pcas.length === 1 ? 'pwm' : `pwm${idx + 1}`;
      globals.push(`Adafruit_PWMServoDriver ${obj} = Adafruit_PWMServoDriver(${addr});`);
      setupLines.push(`  ${obj}.begin();`);
      setupLines.push(`  ${obj}.setPWMFreq(50);`);
    });
    const activeServos = Math.min(servos.length, pcas.length * 4);
    if (activeServos > 0) {
      globals.push('float phase = 0.0;');
      for (let i = 0; i < activeServos; i++) {
        const obj = pcas.length === 1 ? 'pwm' : `pwm${Math.floor(i / 4) + 1}`;
        loopLines.push(`  ${obj}.setPWM(${i % 4}, 0, (int)(335 + sin(phase + ${(i * 0.8).toFixed(1)}) * 115));`);
      }
      loopLines.push('  Serial.println((int)(335 + sin(phase) * 115));');
      loopLines.push('  phase += 0.25;');
    }
  } else if (servos.length) {
    includes.add('#include <Servo.h>');
    servos.forEach((srv, idx) => {
      const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${srv.id}:PWM`, mcuId), mcuSpec.pwmPool[idx % mcuSpec.pwmPool.length]);
      globals.push(`Servo servo${idx + 1};`);
      setupLines.push(`  servo${idx + 1}.attach(${pin});`);
      loopLines.push(`  servo${idx + 1}.write((millis() / 20) % 180);`);
    });
  }

  if (lcds.length) {
    includes.add('#include <Wire.h>');
    includes.add('#include <LiquidCrystal_I2C.h>');
    const cols = lcds[0].type === 'lcd2004' ? 20 : 16;
    const rows = lcds[0].type === 'lcd2004' ? 4 : 2;
    globals.push(`LiquidCrystal_I2C lcd(0x27, ${cols}, ${rows});`);
    setupLines.push('  lcd.init();');
    setupLines.push('  lcd.backlight();');
    setupLines.push(`  lcd.setCursor(0, 0);`);
    setupLines.push(`  lcd.print("${mcuSpec.label} Bench");`);
  }

  if (oleds.length) {
    includes.add('#include <Wire.h>');
    includes.add('#include <Adafruit_SSD1306.h>');
    globals.push('Adafruit_SSD1306 oled(128, 64, &Wire, -1);');
    setupLines.push('  oled.begin();');
    loopLines.push('  oled.clearDisplay();');
    loopLines.push('  oled.setTextSize(1);');
    loopLines.push('  oled.setTextColor(SSD1306_WHITE);');
    loopLines.push('  oled.setCursor(4, 8);');
    loopLines.push('  oled.println("Wokwi OLED Active");');
    loopLines.push('  oled.display();');
  }

  ultrasonics.forEach((us, idx) => {
    const trig = toCppPinLiteral(findConnectedMcuPin(adj, `${us.id}:TRIG`, mcuId), '7');
    const echo = toCppPinLiteral(findConnectedMcuPin(adj, `${us.id}:ECHO`, mcuId), '8');
    const pfx = idx === 0 ? '' : `${idx + 1}`;
    globals.push(`const int TRIG${pfx}_PIN = ${trig};`, `const int ECHO${pfx}_PIN = ${echo};`);
    setupLines.push(`  pinMode(TRIG${pfx}_PIN, OUTPUT);`, `  pinMode(ECHO${pfx}_PIN, INPUT);`);
    loopLines.push(
      `  digitalWrite(TRIG${pfx}_PIN, LOW); delayMicroseconds(2);`,
      `  digitalWrite(TRIG${pfx}_PIN, HIGH); delayMicroseconds(10);`,
      `  digitalWrite(TRIG${pfx}_PIN, LOW);`,
      `  int distCm${pfx} = pulseIn(ECHO${pfx}_PIN, HIGH) / 58;`,
      `  Serial.println(distCm${pfx});`
    );
    if (lcds.length && idx === 0) {
      loopLines.push('  lcd.setCursor(0, 1);', '  lcd.print("Dist: " + String(distCm) + " cm    ");');
    }
  });

  dhts.forEach((dht, idx) => {
    includes.add('#include <DHT.h>');
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${dht.id}:SDA`, mcuId), '2');
    const varName = idx === 0 ? 'dht' : `dht${idx + 1}`;
    globals.push(`DHT ${varName}(${pin}, DHT22);`);
    setupLines.push(`  ${varName}.begin();`);
    loopLines.push(`  Serial.println(${varName}.readTemperature());`);
  });

  neopixels.forEach((np, idx) => {
    includes.add('#include <Adafruit_NeoPixel.h>');
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${np.id}:DIN`, mcuId), '6');
    const count = np.type === 'led_ring' ? 16 : 1;
    const varName = idx === 0 ? 'strip' : `strip${idx + 1}`;
    globals.push(`Adafruit_NeoPixel ${varName}(${count}, ${pin}, NEO_GRB + NEO_KHZ800);`);
    globals.push(`int npIdx${idx} = 0;`);
    setupLines.push(`  ${varName}.begin();`, `  ${varName}.setBrightness(180);`);
    loopLines.push(
      `  ${varName}.clear();`,
      `  ${varName}.setPixelColor(npIdx${idx} % ${count}, 0, 220, 255);`,
      `  ${varName}.show();`,
      `  npIdx${idx}++;`
    );
  });

  steppers.forEach((st, idx) => {
    includes.add('#include <Stepper.h>');
    const varName = idx === 0 ? 'stepper' : `stepper${idx + 1}`;
    globals.push(`Stepper ${varName}(200, 8, 9, 10, 11);`);
    setupLines.push(`  ${varName}.setSpeed(60);`);
    loopLines.push(`  ${varName}.step(25);`);
  });

  rgbLeds.forEach((rgb, idx) => {
    const rPin = toCppPinLiteral(findConnectedMcuPin(adj, `${rgb.id}:R`, mcuId), '9');
    const gPin = toCppPinLiteral(findConnectedMcuPin(adj, `${rgb.id}:G`, mcuId), '10');
    const bPin = toCppPinLiteral(findConnectedMcuPin(adj, `${rgb.id}:B`, mcuId), '11');
    setupLines.push(`  pinMode(${rPin}, OUTPUT); pinMode(${gPin}, OUTPUT); pinMode(${bPin}, OUTPUT);`);
    loopLines.push(`  analogWrite(${rPin}, 0); analogWrite(${gPin}, 255); analogWrite(${bPin}, 120);`);
  });

  leds.forEach((led, idx) => {
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${led.id}:A`, mcuId), mcuSpec.builtinLedPin);
    setupLines.push(`  pinMode(${pin}, OUTPUT);`);
    loopLines.push(`  digitalWrite(${pin}, (millis() / 350 + ${idx}) % 2);`);
  });

  pots.forEach((pot, idx) => {
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${pot.id}:SIG`, mcuId), mcuSpec.adcPool[0]);
    loopLines.push(`  int pot${idx + 1} = analogRead(${pin});`, `  Serial.println(pot${idx + 1});`);
  });

  pirs.forEach((pir, idx) => {
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${pir.id}:OUT`, mcuId), '2');
    setupLines.push(`  pinMode(${pin}, INPUT);`);
    loopLines.push(`  if (digitalRead(${pin}) == HIGH) Serial.println("Motion #${idx + 1}!");`);
  });

  buttons.forEach(btn => {
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${btn.id}:1.l`, mcuId), '4');
    setupLines.push(`  pinMode(${pin}, INPUT_PULLUP);`);
  });

  buzzers.forEach(buz => {
    const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${buz.id}:1`, mcuId), '8');
    setupLines.push(`  pinMode(${pin}, OUTPUT);`);
  });

  if (hbridges.length) {
    const hb = hbridges[0];
    const pPwm = toCppPinLiteral(findConnectedMcuPin(adj, `${hb.id}:${hb.type === 'l298n' ? 'ENA' : 'PWMA'}`, mcuId), mcuSpec.pwmPool[0] || '5');
    const pIn1 = toCppPinLiteral(findConnectedMcuPin(adj, `${hb.id}:${hb.type === 'l298n' ? 'IN1' : 'AIN1'}`, mcuId), '6');
    const pIn2 = toCppPinLiteral(findConnectedMcuPin(adj, `${hb.id}:${hb.type === 'l298n' ? 'IN2' : 'AIN2'}`, mcuId), '7');
    globals.push(`const int MOTOR_PWM = ${pPwm}, MOTOR_IN1 = ${pIn1}, MOTOR_IN2 = ${pIn2};`);
    setupLines.push('  pinMode(MOTOR_PWM, OUTPUT);', '  pinMode(MOTOR_IN1, OUTPUT);', '  pinMode(MOTOR_IN2, OUTPUT);');
    loopLines.push('  digitalWrite(MOTOR_IN1, HIGH); digitalWrite(MOTOR_IN2, LOW); analogWrite(MOTOR_PWM, 180);');
  }

  if (vl53s.length) {
    ensureWireSetup();
    loopLines.push('  // VL53L0X Laser ToF sensor on I2C (0x29)');
  }
  if (bnos.length) {
    ensureWireSetup();
    loopLines.push('  // BNO055 9-DOF IMU quaternion orientation on I2C (0x28)');
  }
  if (inas.length) {
    ensureWireSetup();
    loopLines.push('  // INA219 Bus Voltage & Current monitor on I2C (0x40)');
  }

  if (mpus.length) {
    ensureWireSetup();
    setupLines.push('  // MPU6050 6-Axis IMU wake (I2C 0x68)', '  Wire.beginTransmission(0x68); Wire.write(0x6B); Wire.write(0); Wire.endTransmission(true);');
    loopLines.push('  // Read MPU6050 accel/gyro tilt feedback from I2C 0x68');
  }

  if (bno085s.length) {
    ensureWireSetup();
    setupLines.push('  // BNO085 9-DOF Absolute IMU init on I2C (0x4A)');
    loopLines.push('  // Poll BNO085 quaternion fusion report (0x4A)');
  }

  if (pcaMuxes.length) {
    ensureWireSetup();
    globals.push('void tcaSelect(uint8_t ch) {\n  Wire.beginTransmission(0x70);\n  Wire.write(1 << (ch & 0x07));\n  Wire.endTransmission();\n}');
    setupLines.push('  tcaSelect(0); // Enable PCA9548A I2C Mux channel 0');
  }

  lidars.forEach((ld, idx) => {
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const pwmPin = toCppPinLiteral(findConnectedMcuPin(adj, `${ld.id}:PWM`, mcuId), mcuSpec.pwmPool[0] || '5');
    const rxPin = toCppPinLiteral(findConnectedMcuPin(adj, `${ld.id}:TX`, mcuId), '16');
    const txPin = toCppPinLiteral(findConnectedMcuPin(adj, `${ld.id}:RX`, mcuId), '17');
    globals.push(`const int LIDAR_PWM${pfx}_PIN = ${pwmPin};`, `const int LIDAR_RX${pfx}_PIN = ${rxPin};`, `const int LIDAR_TX${pfx}_PIN = ${txPin};`);
    setupLines.push(`  pinMode(LIDAR_PWM${pfx}_PIN, OUTPUT);`, `  analogWrite(LIDAR_PWM${pfx}_PIN, 200); // 2D LiDAR motor spin`);
    loopLines.push(`  // Read 360° SLAM LiDAR frames on UART (RX=${rxPin}, TX=${txPin})`);
  });

  gyros.forEach((gy, idx) => {
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const pwmPin = toCppPinLiteral(findConnectedMcuPin(adj, `${gy.id}:PWM`, mcuId), mcuSpec.pwmPool[1] || mcuSpec.pwmPool[0] || '6');
    const dirPin = toCppPinLiteral(findConnectedMcuPin(adj, `${gy.id}:DIR`, mcuId), '12');
    globals.push(`const int GYRO_PWM${pfx}_PIN = ${pwmPin};`, `const int GYRO_DIR${pfx}_PIN = ${dirPin};`);
    setupLines.push(`  pinMode(GYRO_PWM${pfx}_PIN, OUTPUT);`, `  pinMode(GYRO_DIR${pfx}_PIN, OUTPUT);`);
    loopLines.push(`  digitalWrite(GYRO_DIR${pfx}_PIN, HIGH); // CMG reaction-wheel tilt counter-torque`, `  analogWrite(GYRO_PWM${pfx}_PIN, 140);`);
  });

  espCams.forEach((cm, idx) => {
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const rxPin = toCppPinLiteral(findConnectedMcuPin(adj, `${cm.id}:U0T`, mcuId), '13');
    const txPin = toCppPinLiteral(findConnectedMcuPin(adj, `${cm.id}:U0R`, mcuId), '14');
    globals.push(`const int CAM_RX${pfx}_PIN = ${rxPin};`, `const int CAM_TX${pfx}_PIN = ${txPin};`);
    loopLines.push(`  // ESP32-CAM OV2640 vision bridge (RX=${rxPin}, TX=${txPin})`);
  });

  stereos.forEach((sd, idx) => {
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const rxPin = toCppPinLiteral(findConnectedMcuPin(adj, `${sd.id}:TX`, mcuId), '18');
    const txPin = toCppPinLiteral(findConnectedMcuPin(adj, `${sd.id}:RX`, mcuId), '19');
    globals.push(`const int STEREO_RX${pfx}_PIN = ${rxPin};`, `const int STEREO_TX${pfx}_PIN = ${txPin};`);
    loopLines.push(`  // OAK-D Stereo Depth RGB-D forward range frame (RX=${rxPin}, TX=${txPin})`);
  });

  elrsRxs.forEach((rx, idx) => {
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const rxPin = toCppPinLiteral(findConnectedMcuPin(adj, `${rx.id}:TX`, mcuId), '25');
    const txPin = toCppPinLiteral(findConnectedMcuPin(adj, `${rx.id}:RX`, mcuId), '26');
    globals.push(`const int ELRS_RX${pfx}_PIN = ${rxPin};`, `const int ELRS_TX${pfx}_PIN = ${txPin};`);
    setupLines.push(`  // ELRS CRSF 420000-baud RC input configured on RX=${rxPin}, TX=${txPin}`);
    loopLines.push(`  // Parse ELRS CRSF stick & turn channels (85 deg/s yaw authority)`);
  });

  gpsNeos.forEach((gp, idx) => {
    ensureWireSetup();
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const rxPin = toCppPinLiteral(findConnectedMcuPin(adj, `${gp.id}:TXD`, mcuId), '4');
    const txPin = toCppPinLiteral(findConnectedMcuPin(adj, `${gp.id}:RXD`, mcuId), '5');
    globals.push(`const int GPS_RX${pfx}_PIN = ${rxPin};`, `const int GPS_TX${pfx}_PIN = ${txPin};`);
    loopLines.push(`  // Parse NEO-M8N GPS NMEA + I2C HMC5883L compass heading`);
  });

  fsrFeet.forEach((fs, idx) => {
    const pfx = idx === 0 ? '' : `${idx + 1}`;
    const adcPin = toCppPinLiteral(findConnectedMcuPin(adj, `${fs.id}:AO`, mcuId), mcuSpec.adcPool[idx % mcuSpec.adcPool.length]);
    globals.push(`const int FSR${pfx}_PIN = ${adcPin};`);
    loopLines.push(`  int fsrContact${pfx} = analogRead(FSR${pfx}_PIN);`, `  Serial.println(fsrContact${pfx});`);
  });

  fsrHubs.forEach((fh) => {
    const channels = ['FL', 'FR', 'RL', 'RR'];
    const vars = channels.map((ch, idx) => {
      const pin = toCppPinLiteral(findConnectedMcuPin(adj, `${fh.id}:${ch}`, mcuId), mcuSpec.adcPool[idx % mcuSpec.adcPool.length]);
      globals.push(`const int FSR_${ch}_PIN = ${pin};`);
      return `analogRead(FSR_${ch}_PIN)`;
    });
    loopLines.push(`  // 4-Foot FSR Contact Hub ground grip check`, `  Serial.println(${vars.join(' + ')});`);
  });

  as5600s.forEach((enc, idx) => {
    ensureWireSetup();
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const outPin = toCppPinLiteral(findConnectedMcuPin(adj, `${enc.id}:OUT`, mcuId), mcuSpec.adcPool[0]);
    globals.push(`const int AS5600_OUT${pfx}_PIN = ${outPin};`);
    loopLines.push(`  // Read AS5600 12-bit magnetic joint encoder on I2C (0x36) & pin ${outPin}`);
  });

  loras.forEach((lr, idx) => {
    includes.add('#include <SPI.h>');
    const pfx = idx === 0 ? '' : `_${idx + 1}`;
    const csPin = toCppPinLiteral(findConnectedMcuPin(adj, `${lr.id}:NSS`, mcuId), '5');
    globals.push(`const int LORA_CS${pfx}_PIN = ${csPin};`);
    setupLines.push(`  pinMode(LORA_CS${pfx}_PIN, OUTPUT);`, '  SPI.begin();');
    loopLines.push(`  // Poll/transmit SX1278 LoRa telemetry packet (CS=${csPin})`);
  });

  if (includes.has('#include <Wire.h>')) ensureWireSetup();

  if (loopLines.length === 0) {
    setupLines.push(`  pinMode(${toCppPinLiteral(mcuSpec.builtinLedPin)}, OUTPUT);`);
    loopLines.push(`  digitalWrite(${toCppPinLiteral(mcuSpec.builtinLedPin)}, HIGH);`, '  delay(350);', `  digitalWrite(${toCppPinLiteral(mcuSpec.builtinLedPin)}, LOW);`);
  }

  const powerNotes = [];
  if (dualUbecs.length) powerNotes.push('// Power Rail: 16A Dual UBEC servo headroom active (sag-immune DS3218 drive)');
  if (bmsUnits.length) powerNotes.push('// Battery: 2S 18650 8A BMS cell balance & overcurrent protection wired');

  return [
    `// Auto-generated sketch for ${mcuSpec.label}`,
    ...powerNotes,
    ...Array.from(includes),
    includes.size ? '' : null,
    ...globals,
    globals.length ? '' : null,
    'void setup() {',
    ...setupLines,
    '}',
    '',
    'void loop() {',
    ...loopLines,
    '  delay(150);',
    '}'
  ].filter(l => l !== null).join('\n');
}

export function estimatePowerBudget(components, ubecVolt = 5.0, simRunning = false) {
  let logicMa = 0;
  let ubecMa = 0;

  components.forEach(c => {
    switch (c.type) {
      case 'esp32': logicMa += simRunning ? 140 : 45; break;
      case 'arduino_nano':
      case 'arduino_uno': logicMa += simRunning ? 35 : 18; break;
      case 'arduino_mega': logicMa += simRunning ? 55 : 25; break;
      case 'nano_rp2040': logicMa += simRunning ? 95 : 30; break;
      case 'servo': ubecMa += simRunning ? 450 : 12; break;
      case 'servo_mg996r': ubecMa += simRunning ? 1200 : 25; break;
      case 'servo_ds3218': ubecMa += simRunning ? 1500 : 30; break;
      case 'servo_sg90': ubecMa += simRunning ? 350 : 10; break;
      case 'servo_360': ubecMa += simRunning ? 500 : 15; break;
      case 'dc_motor': ubecMa += simRunning ? 600 : 0; break;
      case 'stepper': ubecMa += simRunning ? 650 : 0; break;
      case 'l298n': logicMa += 25; break;
      case 'tb6612': logicMa += 10; break;
      case 'a4988': logicMa += 20; break;
      case 'pca9685': logicMa += 15; break;
      case 'relay': logicMa += 70; break;
      case 'hc05': logicMa += simRunning ? 35 : 8; break;
      case 'vl53l0x': logicMa += 20; break;
      case 'bno055': logicMa += 15; break;
      case 'ina219': logicMa += 5; break;
      case 'lcd1602':
      case 'lcd2004': logicMa += simRunning ? 42 : 5; break;
      case 'ssd1306': logicMa += simRunning ? 22 : 2; break;
      case 'led': logicMa += simRunning ? 15 : 0; break;
      case 'rgb_led': logicMa += simRunning ? 35 : 0; break;
      case 'neopixel': logicMa += simRunning ? 45 : 2; break;
      case 'led_ring': logicMa += simRunning ? 280 : 5; break;
      case 'led_bar': logicMa += simRunning ? 60 : 0; break;
      case 'sevenseg': logicMa += simRunning ? 45 : 0; break;
      case 'ultrasonic': logicMa += 15; break;
      case 'gas_sensor': logicMa += 120; break;
      case 'buzzer': logicMa += simRunning ? 25 : 0; break;
      case 'mpu6050':
      case 'dht22':
      case 'pir':
      case 'ds1307':
      case 'microsd':
      case 'photoresistor':
      case 'ntc_temp':
      case 'flame_sensor':
      case 'sound_sensor':
        logicMa += 8;
        break;
      default: break;
    }
  });

  const hasUbec = components.some(c => c.type === 'power' || c.type === 'buck_lm2596' || c.type === 'lipo_3s');
  const ubecMaxMa = components.some(c => c.type === 'lipo_3s') ? 12000 : components.some(c => c.type === 'power') ? 8000 : hasUbec ? 3000 : 500;
  const logicMaxMa = 500;
  const overVolt = (Number(ubecVolt) >= 7.0 && components.some(c => c.type === 'servo' || c.type === 'servo_sg90' || c.type === 'servo_360')) ||
    (Number(ubecVolt) >= 7.6 && components.some(c => c.type === 'servo_mg996r' || c.type === 'servo_ds3218'));
  const overDraw = ubecMa > ubecMaxMa || logicMa > logicMaxMa;
  const tone = (overVolt || overDraw) ? 'rose' : (logicMa > 380 || ubecMa > 6000) ? 'amber' : 'emerald';

  return {
    ubecMa,
    ubecMaxMa,
    logicMa,
    logicMaxMa,
    tone,
    label: `Rail: ${(ubecMa / 1000).toFixed(2)}A/${(ubecMaxMa / 1000).toFixed(1)}A · Logic: ${logicMa}mA`
  };
}

export function generateBomMarkdown(components, wires, partMap) {
  const groups = new Map();
  components.forEach(c => {
    const def = partMap[c.type] || {};
    const extra = c.props && c.props.addr ? ` (${c.props.addr})` : c.props && c.props.value ? ` (${c.props.value}Ω)` : c.props && c.props.color ? ` (${c.props.color})` : '';
    const key = `${c.type}|${extra}`;
    if (!groups.has(key)) {
      groups.set(key, {
        qty: 0,
        name: (def.label || c.label) + extra,
        layer: def.layer || 'misc',
        ids: []
      });
    }
    const g = groups.get(key);
    g.qty++;
    g.ids.push(c.id);
  });

  const lines = [
    '# Circuit Bill of Materials & Wiring Table',
    '',
    '## Parts List (BOM)',
    '| Qty | Component | Layer | Designators |',
    '| ---: | --- | --- | --- |'
  ];
  for (const g of groups.values()) {
    lines.push(`| ${g.qty} | ${g.name} | ${g.layer} | \`${g.ids.join('`, `')}\` |`);
  }

  lines.push('', '## Pin-to-Pin Connections', '| # | From | To | Color |', '| ---: | --- | --- | --- |');
  wires.forEach((w, i) => {
    lines.push(`| ${i + 1} | \`${w.from}\` | \`${w.to}\` | ${w.color || '#38bdf8'} |`);
  });

  return lines.join('\n');
}

function escXml(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function exportCircuitSvg(components, wires, pinCoords, layers = {}, layerMode = 'hide', partMap = {}) {
  const isVis = (c) => {
    const layer = (partMap[c.type] && partMap[c.type].layer) || 'sensors';
    return layers[layer] !== false;
  };

  const partBoxes = components.map(c => {
    const vis = isVis(c);
    if (!vis && layerMode === 'hide') return '';
    const op = vis ? 1 : 0.15;
    const rot = Number(c.rot || 0);
    const w = c.type === 'breadboard' ? 310 : (c.type === 'pca9685' || c.type === 'power' || c.type === 'arduino_mega') ? 240 : 175;
    const h = c.type === 'breadboard' ? 145 : c.type === 'esp32' ? 230 : 120;
    const cx = c.x + w / 2;
    const cy = c.y + h / 2;
    return `
      <g opacity="${op}" transform="rotate(${rot} ${cx} ${cy})">
        <rect x="${c.x}" y="${c.y}" width="${w}" height="${h}" rx="8" fill="#0f172a" stroke="#38bdf8" stroke-width="1.5"/>
        <text x="${c.x + 10}" y="${c.y + 18}" fill="#e2e8f0" font-family="monospace" font-size="11" font-weight="bold">${escXml(c.label)}</text>
        <text x="${c.x + 10}" y="${c.y + 34}" fill="#64748b" font-family="monospace" font-size="9">${escXml(c.type)}${rot ? ` (${rot}°)` : ''}</text>
      </g>`;
  }).join('');

  const wirePaths = (layers.wires === false) ? '' : wires.map(w => {
    const a = pinCoords[w.from];
    const b = pinCoords[w.to];
    if (!a || !b) return '';
    const compA = components.find(c => c.id === a.compId);
    const compB = components.find(c => c.id === b.compId);
    const bothVis = (!compA || isVis(compA)) && (!compB || isVis(compB));
    if (!bothVis && layerMode === 'hide') return '';
    const op = bothVis ? 1 : 0.15;
    const pts = [{ x: a.x, y: a.y }, ...(Array.isArray(w.waypoints) ? w.waypoints : []), { x: b.x, y: b.y }];
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i];
      const midX = (p0.x + p1.x) / 2;
      d += ` L ${midX} ${p0.y} L ${midX} ${p1.y} L ${p1.x} ${p1.y}`;
    }
    return `<path d="${d}" fill="none" stroke="${escXml(w.color || '#38bdf8')}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
  }).join('');

  const pinDots = (layers.pins === false) ? '' : Object.values(pinCoords).map(p => {
    const comp = components.find(c => c.id === p.compId);
    const vis = comp ? isVis(comp) : true;
    if (!vis && layerMode === 'hide') return '';
    return `<circle cx="${p.x}" cy="${p.y}" r="3.2" fill="#38bdf8" opacity="${vis ? 0.9 : 0.15}"/>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="820" viewBox="0 0 1400 820">
  <rect width="1400" height="820" fill="#181a1f"/>
  ${partBoxes}
  ${wirePaths}
  ${pinDots}
</svg>`;
}

export function estimateComponentThermals(components, ubecVolt, running) {
  const out = [];
  if (!running) return out;
  const servos = components.filter(c => isServoType(c.type)).length;
  const motors = components.filter(c => c.type === 'dc_motor').length;
  const leds = components.filter(c => c.type === 'led').length;
  const resistors = components.filter(c => c.type === 'resistor').length;
  components.forEach(c => {
    if (c.type === 'l298n') {
      const w = +(motors * 1.4).toFixed(1);
      const degC = Math.round(36 + motors * 18);
      if (motors > 0) out.push({ id: c.id, tempC: degC, watts: w, hot: degC >= 58, label: `${degC}°C (${w}W BJT drop)` });
    } else if (c.type === 'power' || c.type === 'buck_lm2596') {
      const amps = servos * 0.55 + motors * 0.8;
      const degC = Math.round(30 + amps * 7);
      if (degC >= 48) out.push({ id: c.id, tempC: degC, watts: +(amps * 0.6).toFixed(1), hot: degC >= 60, label: `${degC}°C (${amps.toFixed(1)}A)` });
    } else if (c.type === 'led' && leds > resistors) {
      out.push({ id: c.id, tempC: 85, watts: 0.25, hot: true, label: '85°C (Needs 220Ω)' });
    } else if (isServoType(c.type) && ubecVolt >= 6.8) {
      out.push({ id: c.id, tempC: 72, watts: 3.2, hot: true, label: `72°C (${ubecVolt}V stress)` });
    }
  });
  return out;
}

export function createInstrumentsController({ plotterCanvasEl, logicCanvasEl, scopeCanvasEl, plotterEmptyEl, logicEmptyEl, scopeEmptyEl }) {
  const MAX_SERIES = 4;
  const MAX_SAMPLES = 80;
  const COLORS = ['#38bdf8', '#34d399', '#facc15', '#fb7185', '#c084fc', '#f97316'];

  const plotSeries = []; // array of arrays
  const logicChannels = new Map(); // pinLabel -> [{ t, v }]
  const scopeRailHistory = [];
  let scopePulseUs = 1500;
  let lastDigitalVal = new Map();
  let startMs = performance.now();

  function clear() {
    plotSeries.length = 0;
    logicChannels.clear();
    lastDigitalVal.clear();
    scopeRailHistory.length = 0;
    scopePulseUs = 1500;
    startMs = performance.now();
    render();
  }

  function recordScopeSample({ pulseUs, railVolt }) {
    if (Number.isFinite(pulseUs)) scopePulseUs = Math.max(400, Math.min(2600, pulseUs));
    if (Number.isFinite(railVolt)) {
      scopeRailHistory.push(railVolt);
      if (scopeRailHistory.length > 72) scopeRailHistory.shift();
    }
    renderScope();
  }

  function recordSerialLine(text) {
    const matches = String(text || '').match(/-?\d+(?:\.\d+)?/g);
    if (!matches || !matches.length) return;
    // Ignore bench banner lines starting with '[' or '---' or '!!'
    const trimmed = String(text || '').trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('---') || trimmed.startsWith('!!') || trimmed.startsWith('>')) return;
    matches.slice(0, MAX_SERIES).forEach((tok, idx) => {
      const val = Number(tok);
      if (!Number.isFinite(val)) return;
      if (!plotSeries[idx]) plotSeries[idx] = [];
      plotSeries[idx].push(val);
      if (plotSeries[idx].length > MAX_SAMPLES) plotSeries[idx].shift();
    });
    renderPlotter();
  }

  function recordLogicSample(pinLabel, level) {
    const key = String(pinLabel);
    const val = level ? 1 : 0;
    if (!logicChannels.has(key)) {
      if (logicChannels.size >= 6) return;
      logicChannels.set(key, []);
    }
    const now = performance.now() - startMs;
    const arr = logicChannels.get(key);
    if (lastDigitalVal.get(key) === val && arr.length > 0) return;
    lastDigitalVal.set(key, val);
    arr.push({ t: now, v: val });
    if (arr.length > 80) arr.shift();
    renderLogic();
  }

  function renderPlotter() {
    if (!plotterCanvasEl) return;
    const hasData = plotSeries.some(s => s && s.length > 0);
    if (plotterEmptyEl) plotterEmptyEl.classList.toggle('hidden', hasData);
    const w = plotterCanvasEl.width = plotterCanvasEl.clientWidth || 380;
    const h = plotterCanvasEl.height = plotterCanvasEl.clientHeight || 130;
    const ctx = plotterCanvasEl.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);
    if (!hasData) return;

    const allVals = plotSeries.flat();
    let minV = Math.min(...allVals);
    let maxV = Math.max(...allVals);
    if (maxV === minV) { maxV += 1; minV -= 1; }

    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let g = 1; g < 4; g++) {
      const gy = (h * g) / 4;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    plotSeries.forEach((arr, idx) => {
      if (!arr || !arr.length) return;
      ctx.strokeStyle = COLORS[idx % COLORS.length];
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / Math.max(1, MAX_SAMPLES - 1)) * (w - 16) + 8;
        const y = h - 10 - ((v - minV) / (maxV - minV)) * (h - 24);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      const last = arr[arr.length - 1];
      ctx.fillStyle = COLORS[idx % COLORS.length];
      ctx.font = '10px monospace';
      ctx.fillText(`CH${idx + 1}:${last}`, 8 + idx * 78, 12);
    });
  }

  function renderLogic() {
    if (!logicCanvasEl) return;
    const hasData = logicChannels.size > 0;
    if (logicEmptyEl) logicEmptyEl.classList.toggle('hidden', hasData);
    const w = logicCanvasEl.width = logicCanvasEl.clientWidth || 380;
    const h = logicCanvasEl.height = logicCanvasEl.clientHeight || 130;
    const ctx = logicCanvasEl.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);
    if (!hasData) return;

    const entries = Array.from(logicChannels.entries());
    const rowH = Math.max(18, Math.floor((h - 8) / Math.max(1, entries.length)));
    const nowT = Math.max(1000, performance.now() - startMs);
    const winMs = 6000;
    const minT = Math.max(0, nowT - winMs);

    entries.forEach(([pin, pts], idx) => {
      const top = 6 + idx * rowH;
      const hiY = top + 3;
      const loY = top + rowH - 6;
      const color = COLORS[idx % COLORS.length];

      ctx.fillStyle = '#94a3b8';
      ctx.font = '10px monospace';
      ctx.fillText(`P${pin}`, 6, top + rowH * 0.65);

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const xStart = 44;
      const plotW = w - xStart - 8;
      let prevY = loY;
      pts.forEach((pt, i) => {
        const clampedT = Math.max(minT, pt.t);
        const x = xStart + ((clampedT - minT) / Math.max(1, nowT - minT)) * plotW;
        const y = pt.v ? hiY : loY;
        if (i === 0) ctx.moveTo(xStart, y);
        else {
          ctx.lineTo(x, prevY);
          ctx.lineTo(x, y);
        }
        prevY = y;
      });
      ctx.lineTo(w - 8, prevY);
      ctx.stroke();
    });
  }

  function renderScope() {
    if (!scopeCanvasEl) return;
    const hasData = scopeRailHistory.length > 0;
    if (scopeEmptyEl) scopeEmptyEl.classList.toggle('hidden', hasData);
    const w = scopeCanvasEl.width = scopeCanvasEl.clientWidth || 380;
    const h = scopeCanvasEl.height = scopeCanvasEl.clientHeight || 130;
    const ctx = scopeCanvasEl.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#090d14';
    ctx.fillRect(0, 0, w, h);
    if (!hasData) return;

    // Subtle oscilloscope reticle grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let x = 1; x < 6; x++) {
      const gx = (w * x) / 6;
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (let y = 1; y < 4; y++) {
      const gy = (h * y) / 4;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }

    // CH1: 50 Hz PWM Pulse Width (µs inside 20ms frame, visually expanded)
    const dutyFrac = Math.min(0.82, Math.max(0.08, scopePulseUs / 3200));
    const pw = Math.round((w - 28) * dutyFrac);
    const yLo = Math.round(h * 0.45);
    const yHi = 18;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, yLo);
    ctx.lineTo(24, yLo);
    ctx.lineTo(24, yHi);
    ctx.lineTo(24 + pw, yHi);
    ctx.lineTo(24 + pw, yLo);
    ctx.lineTo(w - 10, yLo);
    ctx.stroke();

    // CH2: UBEC Rail Voltage Droop (V)
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    scopeRailHistory.forEach((v, i) => {
      const px = 10 + (i / Math.max(1, scopeRailHistory.length - 1)) * (w - 20);
      const norm = Math.max(0, Math.min(1, (v - 3.0) / 5.0));
      const py = h - 10 - norm * (h * 0.38);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    const lastV = scopeRailHistory[scopeRailHistory.length - 1];
    ctx.font = '10px monospace';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`CH1 PWM: ${Math.round(scopePulseUs)}µs (50Hz)`, 10, 12);
    ctx.fillStyle = '#34d399';
    ctx.fillText(`CH2 Rail: ${lastV.toFixed(2)}V`, w - 122, h - 12);
  }

  function render() {
    renderPlotter();
    renderLogic();
    renderScope();
  }

  function getStats() {
    return {
      plotChannels: plotSeries.filter(s => s && s.length > 0).length,
      plotSamples: plotSeries.reduce((a, s) => a + (s ? s.length : 0), 0),
      logicChannels: Array.from(logicChannels.keys()),
      logicEvents: Array.from(logicChannels.values()).reduce((a, c) => a + c.length, 0),
      scopeSamples: scopeRailHistory.length
    };
  }

  return { clear, recordSerialLine, recordLogicSample, recordScopeSample, render, getStats };
}
