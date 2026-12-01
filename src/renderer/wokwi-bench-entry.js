import '@wokwi/elements';
import { createArduinoRunner } from './wokwi-sim-engine.js';

const WIRE_PALETTE = [
  { id: 'auto', label: 'Auto', color: null },
  { id: 'red', label: 'Red (V+)', color: '#ef4444' },
  { id: 'black', label: 'Black (GND)', color: '#334155' },
  { id: 'yellow', label: 'Yellow (SDA)', color: '#facc15' },
  { id: 'green', label: 'Green (SCL)', color: '#22c55e' },
  { id: 'blue', label: 'Blue (3V3)', color: '#38bdf8' },
  { id: 'orange', label: 'Orange (PWM)', color: '#f97316' }
];

const PART_CATALOG = [
  // Microcontrollers
  { type: 'esp32', category: 'Microcontrollers', label: 'ESP32 DevKit V1', tag: 'wokwi-esp32-devkit-v1', scale: 1.22 },
  { type: 'arduino_nano', category: 'Microcontrollers', label: 'Arduino Nano', tag: 'wokwi-arduino-nano', scale: 1.22 },
  { type: 'arduino_uno', category: 'Microcontrollers', label: 'Arduino Uno', tag: 'wokwi-arduino-uno', scale: 0.9 },
  { type: 'arduino_mega', category: 'Microcontrollers', label: 'Arduino Mega 2560', tag: 'wokwi-arduino-mega', scale: 0.78 },
  // Drivers & Power
  { type: 'pca9685', category: 'Drivers & Power', label: 'PCA9685 16-Ch PWM', custom: true, scale: 1 },
  { type: 'power', category: 'Drivers & Power', label: '2S 18650 + UBEC', custom: true, scale: 1 },
  { type: 'cap', category: 'Drivers & Power', label: '1000µF 16V Cap', custom: true, scale: 1 },
  { type: 'resistor', category: 'Drivers & Power', label: '220Ω Resistor', tag: 'wokwi-resistor', scale: 1.2 },
  { type: 'switch', category: 'Drivers & Power', label: 'Slide Switch', tag: 'wokwi-slide-switch', scale: 1.35 },
  // Actuators & Displays
  { type: 'servo', category: 'Actuators & Displays', label: 'MG90S Servo', tag: 'wokwi-servo', scale: 1.1 },
  { type: 'led', category: 'Actuators & Displays', label: 'LED (5mm)', tag: 'wokwi-led', scale: 1.2 },
  { type: 'rgb_led', category: 'Actuators & Displays', label: 'RGB LED (5mm)', tag: 'wokwi-rgb-led', scale: 1.4 },
  { type: 'lcd1602', category: 'Actuators & Displays', label: 'LCD 16×2 (I2C)', tag: 'wokwi-lcd1602', scale: 0.9 },
  { type: 'buzzer', category: 'Actuators & Displays', label: 'Piezo Buzzer', tag: 'wokwi-buzzer', scale: 1.1 },
  // Sensors & Inputs
  { type: 'mpu6050', category: 'Sensors & Inputs', label: 'MPU6050 IMU', tag: 'wokwi-mpu6050', scale: 1.32 },
  { type: 'ultrasonic', category: 'Sensors & Inputs', label: 'HC-SR04 Ultrasonic', tag: 'wokwi-hc-sr04', scale: 0.9 },
  { type: 'dht22', category: 'Sensors & Inputs', label: 'DHT22 Temp/Humidity', tag: 'wokwi-dht22', scale: 1.25 },
  { type: 'pir', category: 'Sensors & Inputs', label: 'PIR Motion Sensor', tag: 'wokwi-pir-motion-sensor', scale: 0.95 },
  { type: 'button', category: 'Sensors & Inputs', label: 'Pushbutton', tag: 'wokwi-pushbutton', scale: 0.95 },
  { type: 'pot', category: 'Sensors & Inputs', label: 'Potentiometer', tag: 'wokwi-potentiometer', scale: 1.15 },
  { type: 'joystick', category: 'Sensors & Inputs', label: 'Analog Joystick', tag: 'wokwi-analog-joystick', scale: 0.85 }
];

const PART_MAP = Object.fromEntries(PART_CATALOG.map(p => [p.type, p]));

const MCU_TYPES = {
  esp32: {
    label: 'ESP32',
    vccLogic: '3V3',
    vcc5: 'VIN',
    vin: 'VIN',
    sda: 'D21',
    scl: 'D22',
    gnds: ['GND.1', 'GND.2'],
    builtinLedPin: 2,
    ledProp: 'led1',
    analogMax: 4095,
    logicVolt: '3.3V',
    pwmPool: ['D13', 'D12', 'D14', 'D27', 'D26', 'D25', 'D33', 'D32', 'D15', 'D4', 'D5', 'D18', 'D19', 'D23'],
    gpioPool: ['D2', 'D4', 'D5', 'D15', 'D18', 'D19', 'D23', 'D13', 'D12', 'D14', 'D27', 'D26', 'D25'],
    adcPool: ['D34', 'D35', 'D32', 'D33', 'VP', 'VN']
  },
  arduino_nano: {
    label: 'Arduino Nano',
    vccLogic: '5V',
    vcc5: '5V',
    vin: 'VIN',
    sda: 'A4',
    scl: 'A5',
    gnds: ['GND.1', 'GND.2'],
    builtinLedPin: 13,
    ledProp: 'led13',
    analogMax: 1023,
    logicVolt: '5.0V',
    pwmPool: ['3', '5', '6', '9', '10', '11'],
    gpioPool: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'],
    adcPool: ['A0', 'A1', 'A2', 'A3', 'A6', 'A7']
  },
  arduino_uno: {
    label: 'Arduino Uno',
    vccLogic: '5V',
    vcc5: '5V',
    vin: 'VIN',
    sda: 'A4',
    scl: 'A5',
    gnds: ['GND.1', 'GND.2', 'GND.3'],
    builtinLedPin: 13,
    ledProp: 'led13',
    analogMax: 1023,
    logicVolt: '5.0V',
    pwmPool: ['3', '5', '6', '9', '10', '11'],
    gpioPool: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'],
    adcPool: ['A0', 'A1', 'A2', 'A3']
  },
  arduino_mega: {
    label: 'Arduino Mega',
    vccLogic: '5V',
    vcc5: '5V',
    vin: 'VIN',
    sda: 'SDA',
    scl: 'SCL',
    gnds: ['GND.1', 'GND.2', 'GND.3'],
    builtinLedPin: 13,
    ledProp: 'led13',
    analogMax: 1023,
    logicVolt: '5.0V',
    pwmPool: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'],
    gpioPool: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '22', '23', '24', '25'],
    adcPool: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7']
  }
};

function isMcuType(type) {
  return Boolean(MCU_TYPES[type]);
}

const CUSTOM_BOARDS = {
  power: {
    label: '2S 18650 + HENGE 8A UBEC',
    pinInfo: [
      { name: 'UBEC_VOUT', label: 'UBEC VOUT (Servo V+)', x: 204, y: 42 },
      { name: 'M360_5V', label: 'Mini360 5V Logic OUT', x: 204, y: 70 },
      { name: 'GND', label: 'Battery / UBEC GND', x: 204, y: 98 }
    ]
  },
  cap: {
    label: '1000µF 16V Electrolytic Cap',
    pinInfo: [
      { name: 'POS', label: '+ Leg (V+)', x: 24, y: 74 },
      { name: 'NEG', label: '- White Stripe (GND)', x: 64, y: 74 }
    ]
  },
  pca9685: {
    label: 'PCA9685 16-Ch PWM Driver',
    pinInfo: [
      { name: 'V+', label: 'V+ Screw Terminal', x: 22, y: 47 },
      { name: 'GND_PWR', label: 'GND Screw Terminal', x: 22, y: 75 },
      { name: 'VCC', label: 'VCC (3.3V Logic)', x: 86, y: 31 },
      { name: 'GND', label: 'GND (Logic)', x: 112, y: 31 },
      { name: 'SCL', label: 'SCL (I2C Clock)', x: 138, y: 31 },
      { name: 'SDA', label: 'SDA (I2C Data)', x: 164, y: 31 },
      { name: 'CH0_PWM', label: 'CH0 PWM', x: 233, y: 34 },
      { name: 'CH0_V+', label: 'CH0 V+', x: 233, y: 44 },
      { name: 'CH0_GND', label: 'CH0 GND', x: 233, y: 54 },
      { name: 'CH1_PWM', label: 'CH1 PWM', x: 233, y: 74 },
      { name: 'CH1_V+', label: 'CH1 V+', x: 233, y: 84 },
      { name: 'CH1_GND', label: 'CH1 GND', x: 233, y: 94 },
      { name: 'CH2_PWM', label: 'CH2 PWM', x: 233, y: 114 },
      { name: 'CH2_V+', label: 'CH2 V+', x: 233, y: 124 },
      { name: 'CH2_GND', label: 'CH2 GND', x: 233, y: 134 },
      { name: 'CH3_PWM', label: 'CH3 PWM', x: 233, y: 154 },
      { name: 'CH3_V+', label: 'CH3 V+', x: 233, y: 164 },
      { name: 'CH3_GND', label: 'CH3 GND', x: 233, y: 174 }
    ]
  }
};

const ESP_PIN_HINTS = {
  VIN: '5V+ Unregulated Input',
  '3V3': '3.3V Regulated Output',
  '3.3V': '3.3V Output',
  '5V': '5V Regulated Rail',
  'GND.1': 'Common GND',
  'GND.2': 'Common GND',
  'GND.3': 'Common GND',
  D21: 'GPIO21 (SDA)',
  D22: 'GPIO22 (SCL)',
  D2: 'GPIO2 (Onboard LED)',
  D13: 'GPIO13 (PWM)',
  D34: 'GPIO34 (ADC1_CH6)',
  A4: 'Analog 4 / I2C SDA',
  A5: 'Analog 5 / I2C SCL',
  'A4.2': 'I2C SDA',
  'A5.2': 'I2C SCL',
  SDA: 'I2C Data (SDA)',
  SCL: 'I2C Clock (SCL)',
  '13': 'D13 / Onboard LED',
  '9': 'D9 (PWM)',
  '10': 'D10 (PWM)',
  '11': 'D11 (PWM)'
};

const CIRCUIT_PRESETS = {
  quadruped: {
    label: 'Quadruped 3-Servo Bench',
    ubecVolt: 5.0,
    components: [
      { id: 'power', type: 'power', label: '2S 18650 + UBEC', x: 18, y: 18, scale: 1 },
      { id: 'switch', type: 'switch', label: 'Main Switch', x: 268, y: 34, scale: 1.35 },
      { id: 'cap', type: 'cap', label: '1000µF Cap', x: 268, y: 112, scale: 1 },
      { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 34, y: 178, scale: 1.24 },
      { id: 'pca9685', type: 'pca9685', label: 'PCA9685', x: 392, y: 20, scale: 1 },
      { id: 'mpu6050', type: 'mpu6050', label: 'MPU6050 IMU', x: 406, y: 232, scale: 1.32 },
      { id: 'servo1', type: 'servo', label: 'Servo CH0 (Hip)', x: 690, y: 22, scale: 1.1 },
      { id: 'servo2', type: 'servo', label: 'Servo CH1 (Thigh)', x: 690, y: 180, scale: 1.1 },
      { id: 'servo3', type: 'servo', label: 'Servo CH2 (Knee)', x: 690, y: 338, scale: 1.1 }
    ],
    wires: [
      ['power:M360_5V', 'esp32:VIN'],
      ['power:GND', 'esp32:GND.2'],
      ['power:UBEC_VOUT', 'pca9685:V+'],
      ['power:GND', 'pca9685:GND_PWR'],
      ['power:UBEC_VOUT', 'cap:POS'],
      ['power:GND', 'cap:NEG'],
      ['esp32:3V3', 'pca9685:VCC'],
      ['esp32:GND.1', 'pca9685:GND'],
      ['esp32:D21', 'pca9685:SDA'],
      ['esp32:D22', 'pca9685:SCL'],
      ['esp32:3V3', 'mpu6050:VCC'],
      ['esp32:GND.1', 'mpu6050:GND'],
      ['esp32:D21', 'mpu6050:SDA'],
      ['esp32:D22', 'mpu6050:SCL'],
      ['pca9685:CH0_PWM', 'servo1:PWM'],
      ['pca9685:CH0_V+', 'servo1:V+'],
      ['pca9685:CH0_GND', 'servo1:GND'],
      ['pca9685:CH1_PWM', 'servo2:PWM'],
      ['pca9685:CH1_V+', 'servo2:V+'],
      ['pca9685:CH1_GND', 'servo2:GND'],
      ['pca9685:CH2_PWM', 'servo3:PWM'],
      ['pca9685:CH2_V+', 'servo3:V+'],
      ['pca9685:CH2_GND', 'servo3:GND']
    ],
    code: `#include <Wire.h>
#include <Adafruit_PWMServoDriver.h>

Adafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);
#define SERVOMIN 150
#define SERVOMAX 520

int degToTick(int deg) {
  deg = constrain(deg, 0, 180);
  return map(deg, 0, 180, SERVOMIN, SERVOMAX);
}

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);
  pwm.begin();
  pwm.setPWMFreq(50);
  Serial.println("Quadruped Leg Test Armed!");
}

void loop() {
  for (int angle = 45; angle <= 135; angle += 15) {
    pwm.setPWM(0, 0, degToTick(angle));
    pwm.setPWM(1, 0, degToTick(180 - angle));
    pwm.setPWM(2, 0, degToTick(angle));
    Serial.print("Sweep angle = ");
    Serial.println(angle);
    delay(180);
  }
  for (int angle = 135; angle >= 45; angle -= 15) {
    pwm.setPWM(0, 0, degToTick(angle));
    pwm.setPWM(1, 0, degToTick(180 - angle));
    pwm.setPWM(2, 0, degToTick(angle));
    delay(180);
  }
}`
  },
  blink_button: {
    label: 'LED + Button + Buzzer',
    ubecVolt: 5.0,
    components: [
      { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 60, y: 120, scale: 1.3 },
      { id: 'res1', type: 'resistor', label: '220Ω Resistor', x: 310, y: 155, scale: 1.2, props: { value: '220' } },
      { id: 'led1', type: 'led', label: 'Status LED', x: 430, y: 118, scale: 1.35, props: { color: 'red' } },
      { id: 'btn1', type: 'button', label: 'Test Button', x: 320, y: 260, scale: 1.05, props: { color: 'blue' } },
      { id: 'buz1', type: 'buzzer', label: 'Piezo Buzzer', x: 495, y: 245, scale: 1.15 }
    ],
    wires: [
      ['esp32:D2', 'res1:1'],
      ['res1:2', 'led1:A'],
      ['led1:C', 'esp32:GND.1'],
      ['esp32:D4', 'btn1:1.l'],
      ['btn1:2.r', 'esp32:GND.1'],
      ['esp32:D5', 'buz1:1'],
      ['buz1:2', 'esp32:GND.1']
    ],
    code: `#define LED_PIN 2
#define BTN_PIN 4
#define BUZZER_PIN 5

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BTN_PIN, INPUT_PULLUP);
  pinMode(BUZZER_PIN, OUTPUT);
  Serial.println("Blink + Button Ready — click the blue pushbutton!");
}

void loop() {
  int pressed = (digitalRead(BTN_PIN) == LOW);
  if (pressed) {
    digitalWrite(LED_PIN, HIGH);
    tone(BUZZER_PIN, 880);
    Serial.println("BUTTON PRESSED -> LED ON + BEEP");
    delay(150);
  } else {
    noTone(BUZZER_PIN);
    digitalWrite(LED_PIN, HIGH);
    delay(280);
    digitalWrite(LED_PIN, LOW);
    delay(280);
  }
}`
  },
  pot_servo: {
    label: 'Potentiometer → Servo Knob',
    ubecVolt: 5.0,
    components: [
      { id: 'power', type: 'power', label: '2S 18650 + UBEC', x: 24, y: 22, scale: 1 },
      { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 58, y: 175, scale: 1.26 },
      { id: 'pot1', type: 'pot', label: 'Knob Potentiometer', x: 350, y: 150, scale: 1.25 },
      { id: 'servo1', type: 'servo', label: 'Joint Servo', x: 600, y: 120, scale: 1.25 }
    ],
    wires: [
      ['power:M360_5V', 'esp32:VIN'],
      ['power:GND', 'esp32:GND.2'],
      ['esp32:3V3', 'pot1:VCC'],
      ['esp32:GND.1', 'pot1:GND'],
      ['pot1:SIG', 'esp32:D34'],
      ['esp32:D13', 'servo1:PWM'],
      ['power:UBEC_VOUT', 'servo1:V+'],
      ['power:GND', 'servo1:GND']
    ],
    code: `#include <Servo.h>

Servo jointServo;
#define POT_PIN 34

void setup() {
  Serial.begin(115200);
  jointServo.attach(13);
  Serial.println("Turn the potentiometer knob to steer the servo!");
}

void loop() {
  int raw = analogRead(POT_PIN);
  int angle = map(raw, 0, 4095, 0, 180);
  jointServo.write(angle);
  Serial.print("ADC=");
  Serial.print(raw);
  Serial.print(" -> Angle=");
  Serial.println(angle);
  delay(120);
}`
  },
  nano_ultrasonic_rgb: {
    label: 'Nano + HC-SR04 + RGB + LCD',
    ubecVolt: 5.0,
    components: [
      { id: 'nano', type: 'arduino_nano', label: 'Arduino Nano', x: 26, y: 120, scale: 1.22 },
      { id: 'hcsr04', type: 'ultrasonic', label: 'HC-SR04 Rangefinder', x: 350, y: 24, scale: 0.9, props: { distCm: 42 } },
      { id: 'lcd', type: 'lcd1602', label: 'LCD 16×2 (I2C)', x: 615, y: 24, scale: 0.9 },
      { id: 'r1', type: 'resistor', label: '220Ω (R)', x: 255, y: 255, scale: 1.2, props: { value: '220' } },
      { id: 'r2', type: 'resistor', label: '220Ω (G)', x: 255, y: 300, scale: 1.2, props: { value: '220' } },
      { id: 'r3', type: 'resistor', label: '220Ω (B)', x: 255, y: 345, scale: 1.2, props: { value: '220' } },
      { id: 'rgb', type: 'rgb_led', label: 'Status RGB LED', x: 400, y: 268, scale: 1.4 }
    ],
    wires: [
      ['nano:5V', 'hcsr04:VCC'],
      ['nano:GND.1', 'hcsr04:GND'],
      ['nano:7', 'hcsr04:TRIG'],
      ['nano:8', 'hcsr04:ECHO'],
      ['nano:5V', 'lcd:VCC'],
      ['nano:GND.1', 'lcd:GND'],
      ['nano:A4', 'lcd:SDA'],
      ['nano:A5', 'lcd:SCL'],
      ['nano:9', 'r1:1'],
      ['r1:2', 'rgb:R'],
      ['nano:10', 'r2:1'],
      ['r2:2', 'rgb:G'],
      ['nano:11', 'r3:1'],
      ['r3:2', 'rgb:B'],
      ['rgb:COM', 'nano:GND.2']
    ],
    code: `#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
const int TRIG_PIN = 7;
const int ECHO_PIN = 8;
const int RED_PIN = 9;
const int GREEN_PIN = 10;
const int BLUE_PIN = 11;

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(RED_PIN, OUTPUT);
  pinMode(GREEN_PIN, OUTPUT);
  pinMode(BLUE_PIN, OUTPUT);
  lcd.init();
  lcd.backlight();
  lcd.setCursor(0, 0);
  lcd.print("Nano Rangefinder");
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH);
  int distCm = duration / 58;

  lcd.setCursor(0, 1);
  lcd.print("Dist: " + String(distCm) + " cm     ");
  Serial.print("Distance: ");
  Serial.print(distCm);
  Serial.println(" cm");

  if (distCm < 25) {
    analogWrite(RED_PIN, 255);
    analogWrite(GREEN_PIN, 0);
    analogWrite(BLUE_PIN, 0);
  } else if (distCm < 80) {
    analogWrite(RED_PIN, 0);
    analogWrite(GREEN_PIN, 255);
    analogWrite(BLUE_PIN, 80);
  } else {
    analogWrite(RED_PIN, 0);
    analogWrite(GREEN_PIN, 80);
    analogWrite(BLUE_PIN, 255);
  }
  delay(180);
}`
  },
  empty: {
    label: 'Blank Canvas (ESP32 Only)',
    ubecVolt: 5.0,
    components: [
      { id: 'esp32', type: 'esp32', label: 'ESP32 DevKit', x: 110, y: 115, scale: 1.3 }
    ],
    wires: [],
    code: `void setup() {
  Serial.begin(115200);
  pinMode(2, OUTPUT);
  Serial.println("Custom circuit ready!");
}

void loop() {
  digitalWrite(2, HIGH);
  delay(400);
  digitalWrite(2, LOW);
  delay(400);
}`
  }
};

function inferWireColor(aKey, bKey) {
  const s = `${aKey} ${bKey}`;
  if (s.includes('SDA') || s.includes(':D21') || s.includes(':A4')) return '#facc15';
  if (s.includes('SCL') || s.includes(':D22') || s.includes(':A5')) return '#22c55e';
  if (s.includes('GND') || s.includes(':NEG') || s.includes(':COM')) return '#475569';
  if (s.includes('3V3') || s.includes('3.3V') || s.includes(':VCC')) return '#38bdf8';
  if (s.includes('PWM') || s.includes(':TRIG') || s.includes(':ECHO')) return '#f97316';
  if (s.includes('M360_5V') || s.includes(':VIN') || s.includes(':5V')) return '#fb7185';
  if (s.includes('V+') || s.includes('UBEC') || s.includes(':POS')) return '#ef4444';
  if (s.includes(':SIG') || s.includes(':VERT') || s.includes(':HORZ') || s.includes(':D34') || s.includes(':OUT')) return '#c084fc';
  if (s.includes(':R')) return '#ef4444';
  if (s.includes(':G')) return '#22c55e';
  if (s.includes(':B')) return '#3b82f6';
  return '#38bdf8';
}

function getPinBadgeColor(pin) {
  const name = pin.name || '';
  if (name.includes('GND') || name === 'NEG' || name === 'C' || name === 'COM') return '#64748b';
  if (name.includes('D21') || name.startsWith('A4') || name.includes('SDA')) return '#facc15';
  if (name.includes('D22') || name.startsWith('A5') || name.includes('SCL')) return '#22c55e';
  if (name === '3V3' || name === '3.3V' || name === 'VCC') return '#38bdf8';
  if (name.includes('PWM') || name === 'TRIG' || name === 'ECHO') return '#f97316';
  if (name === 'V+' || name === 'UBEC_VOUT' || name === 'POS' || name === 'VIN' || name === '5V' || name === 'M360_5V' || name === 'A') return '#ef4444';
  if (name === 'R') return '#f87171';
  if (name === 'G') return '#4ade80';
  if (name === 'B') return '#60a5fa';
  return '#94a3b8';
}

export function mountWokwiBench(hostEl) {
  if (!hostEl) return { dispose: () => {} };

  const state = {
    presetId: 'quadruped',
    ubecVolt: 5.0,
    wireColorMode: 'auto',
    selectedPin: null,
    components: [],
    wires: [],
    code: CIRCUIT_PRESETS.quadruped.code,
    simStatus: 'stopped', // 'stopped' | 'running' | 'fault'
    statusBadge: 'Stopped — Edit wiring or code, then click Run Simulation',
    statusTone: 'muted',
    serialLines: [],
    serialRxBuffer: '',
    lastResult: null,
    selectedCompId: null
  };

  let nextCompSeq = 10;
  let nextWireSeq = 100;
  let pointerXY = null;
  let canvasScale = 1;
  let panX = 0;
  let panY = 0;
  let userCustomZoom = false;
  let gridSnap = true;
  let codeFontPx = 12;
  let undoStack = [];
  let redoStack = [];
  let simClockTimer = null;
  let simStartMs = 0;
  let disposed = false;
  let codeEditor = null;

  const compDomMap = {};
  const wokwiElMap = {};
  const pinCoords = {};
  const interactiveState = {
    gpioMode: {},
    gpioOut: {},
    pwmAnalog: {},
    toneFreq: {},
    pwmTargets: {},
    servoAngles: {},
    mpuInitialized: false,
    lcdBuffer: Array(32).fill(' '),
    lcdCursor: { col: 0, row: 0 },
    lcdBacklight: true
  };

  hostEl.innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
      <!-- LEFT: Arduino / ESP32 Code Editor + Serial Monitor -->
      <div class="lg:col-span-5 flex flex-col gap-2.5 min-w-0">
        <div class="rounded-xl bg-lab-inset border border-lab-border p-3 space-y-2.5 flex-1 flex flex-col">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-1.5">
              <span class="font-mono text-[10px] uppercase font-semibold text-lab-accent">MCU Sketch</span>
              <select id="wbPresetSelect" class="bg-lab-surface border border-lab-border rounded-lg px-2 py-1 font-mono text-[11px] text-white">
                ${Object.entries(CIRCUIT_PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('')}
              </select>
              <button type="button" id="wbCodeZoomOutBtn" title="Decrease Code Font" class="ui-btn px-1.5 py-1 font-mono text-[10px]">A−</button>
              <button type="button" id="wbCodeZoomInBtn" title="Increase Code Font" class="ui-btn px-1.5 py-1 font-mono text-[10px]">A+</button>
            </div>
            <div class="flex items-center gap-1.5">
              <span id="wbSimClock" class="font-mono text-[10px] px-2 py-1 rounded bg-lab-surface border border-lab-border text-lab-muted">00:00.0s</span>
              <button type="button" id="wbRunBtn" class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-semibold transition">▶ Run Simulation</button>
              <button type="button" id="wbStopBtn" class="hidden px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-mono text-xs font-semibold transition">■ Stop</button>
            </div>
          </div>

          <div id="wbCodeEditorMount" class="rounded-lg border border-lab-border bg-[#090d14] overflow-hidden h-[clamp(220px,38vh,500px)] flex-1"></div>
        </div>

        <!-- Serial Monitor + Interactive Input -->
        <div class="rounded-xl bg-lab-inset border border-lab-border p-3 space-y-2">
          <div class="flex items-center justify-between font-mono text-[10px]">
            <span class="uppercase text-lab-accent font-semibold">Serial Monitor (115200 baud)</span>
            <button type="button" id="wbClearSerialBtn" class="text-lab-muted hover:text-white">Clear</button>
          </div>
          <div id="wbSerialLog" class="h-[clamp(100px,18vh,220px)] overflow-y-auto rounded-lg bg-[#090d14] border border-lab-border p-2 font-mono text-[11px] text-lab-fg space-y-0.5 leading-snug select-text"></div>
          <div class="flex gap-1.5">
            <input id="wbSerialInput" type="text" placeholder="Send serial input (e.g. command)..." class="flex-1 bg-lab-surface border border-lab-border rounded-lg px-2.5 py-1 font-mono text-[11px] text-white focus:outline-none focus:border-lab-accent" />
            <button type="button" id="wbSerialSendBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px]">Send</button>
          </div>
        </div>
      </div>

      <!-- RIGHT: Component Palette + Interactive Wokwi Canvas -->
      <div class="lg:col-span-7 flex flex-col gap-2.5 min-w-0">
        <!-- Component Add Palette & Wiring Bar -->
        <div class="rounded-xl bg-lab-inset border border-lab-border p-2.5 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <select id="wbAddTypeSelect" class="bg-lab-surface border border-lab-border rounded-lg px-2 py-1 font-mono text-[11px] text-white">
                ${['Microcontrollers', 'Drivers & Power', 'Actuators & Displays', 'Sensors & Inputs'].map(cat => `
                  <optgroup label="${cat}">
                    ${PART_CATALOG.filter(p => p.category === cat).map(p => `<option value="${p.type}">${p.label}</option>`).join('')}
                  </optgroup>
                `).join('')}
              </select>
              <button type="button" id="wbAddBtn" class="ui-btn-primary px-2.5 py-1 font-mono text-[11px]">+ Add Part</button>
              ${[
                ['arduino_nano', '+ Nano'],
                ['servo', '+ Servo'],
                ['led', '+ LED'],
                ['rgb_led', '+ RGB'],
                ['ultrasonic', '+ HC-SR04'],
                ['lcd1602', '+ LCD']
              ].map(([t, lbl]) => `
                <button type="button" data-wb-quickadd="${t}" class="ui-btn px-2 py-1 font-mono text-[10px]">${lbl}</button>
              `).join('')}
            </div>

            <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <button type="button" id="wbAutoFixBtn" title="Automatically add missing PCA9685/Power/Cap/Resistors without changing wires" class="px-2.5 py-1 rounded border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-mono text-[10px] font-semibold">🔧 Auto-Fix Parts</button>
              <button type="button" id="wbAutoWireBtn" title="Auto-route wires between existing components without adding/removing parts" class="px-2.5 py-1 rounded border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-mono text-[10px] font-semibold">⚡ Auto-Wire</button>
              <button type="button" id="wbUndoBtn" title="Undo (Ctrl+Z)" class="ui-btn px-2 py-1 font-mono text-[10px]">↶ Undo</button>
              <button type="button" id="wbRedoBtn" title="Redo (Ctrl+Y)" class="ui-btn px-2 py-1 font-mono text-[10px]">↷ Redo</button>
              <button type="button" id="wbSaveProjBtn" title="Export Project (.qsim.json)" class="ui-btn px-2 py-1 font-mono text-[10px]">Save</button>
              <button type="button" id="wbLoadProjBtn" title="Import Project (.qsim.json)" class="ui-btn px-2 py-1 font-mono text-[10px]">Load</button>
              <input id="wbLoadProjInput" type="file" accept=".json,.qsim.json" class="hidden" />
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-lab-border/70">
            <div class="flex flex-wrap items-center gap-1 font-mono text-[10px]" id="wbColorBar">
              <span class="text-lab-muted mr-1">Wire:</span>
              ${WIRE_PALETTE.map(c => `
                <button type="button" data-wb-color="${c.id}" title="${c.label}" class="px-2 py-0.5 rounded border text-[10px] ${state.wireColorMode === c.id ? 'border-lab-accent text-white bg-sky-500/20' : 'border-lab-border text-lab-muted bg-lab-surface hover:text-white'}">
                  ${c.color ? `<span class="inline-block w-2 h-2 rounded-full mr-1" style="background:${c.color}"></span>` : ''}${c.id === 'auto' ? 'Auto' : c.id}
                </button>
              `).join('')}
              <span class="text-lab-muted ml-2">UBEC:</span>
              <div class="inline-flex rounded-lg border border-lab-border overflow-hidden bg-lab-surface">
                ${[5.0, 6.0, 7.4].map(v => `
                  <button type="button" data-wb-volt="${v}" class="px-2 py-0.5 text-[10px] transition ${state.ubecVolt === v ? 'bg-sky-500/25 text-white font-semibold' : 'text-lab-muted hover:text-white'}">${v}V</button>
                `).join('')}
              </div>
              <button type="button" id="wbClearWiresBtn" class="ui-btn px-2 py-0.5 font-mono text-[10px] text-lab-rose ml-1">Clear Wires</button>
            </div>
            <span id="wbStatusPill" class="font-mono text-[10px] px-2.5 py-0.5 rounded bg-lab-surface border border-lab-border text-lab-muted">Stopped</span>
          </div>
        </div>

        <!-- Hint Line -->
        <div id="wbHintLine" class="font-mono text-[10px] text-lab-muted px-1">
          Scroll to zoom · Drag background to pan · Click pin → pin to wire · Hover running pin to probe voltage
        </div>

        <!-- Interactive Wokwi Dot-Grid Workbench (zoomable & pannable) -->
        <div id="wbCanvasViewport" class="relative rounded-xl border border-lab-border bg-[#181a1f] overflow-hidden w-full h-[clamp(340px,62vh,760px)] cursor-grab">
          <div id="wbCanvas" class="relative w-[1400px] h-[820px] select-none origin-top-left" style="background-image: radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px); background-size: 20px 20px;">
            <svg id="wbWiresSvg" class="absolute inset-0 w-full h-full z-20 pointer-events-none" viewBox="0 0 1400 820"></svg>
            <div id="wbPartsLayer" class="absolute inset-0 z-10"></div>
            <div id="wbPinsLayer" class="absolute inset-0 z-30 pointer-events-none"></div>
            <div id="wbSmokeBadge" class="hidden absolute z-40 px-2.5 py-1 rounded-lg bg-rose-950/95 border border-rose-400 font-mono text-[11px] text-rose-200 shadow-lg pointer-events-none">
              🔥 OVER-VOLTAGE MAGIC SMOKE
            </div>
            <div id="wbPinTip" class="hidden absolute z-40 px-2.5 py-1 rounded-lg bg-[#0c111a]/95 border border-sky-400/60 font-mono text-[10px] text-white shadow-xl pointer-events-none"></div>
          </div>

          <!-- Canvas Zoom, Tidy & Snap HUD -->
          <div class="absolute bottom-2.5 right-2.5 z-40 flex items-center gap-1 rounded-lg studio-glass px-2 py-1 font-mono text-[10px]">
            <button type="button" id="wbZoomOutBtn" title="Zoom Out" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-white">−</button>
            <span id="wbZoomPct" class="px-1.5 text-sky-300 min-w-[40px] text-center">100%</span>
            <button type="button" id="wbZoomInBtn" title="Zoom In" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-white">+</button>
            <span class="text-slate-600">|</span>
            <button type="button" id="wbZoomFitBtn" title="Fit Circuit to Window" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200">Fit</button>
            <button type="button" id="wbZoom100Btn" title="Reset Zoom to 100%" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200">100%</button>
            <button type="button" id="wbTidyBtn" title="Tidy & Arrange Components into Clean Zones" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-emerald-300">Tidy</button>
            <span class="text-slate-600">|</span>
            <button type="button" id="wbSnapBtn" title="Toggle 10px Grid Snap" class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">Snap: ON</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const canvasViewportEl = document.getElementById('wbCanvasViewport');
  const canvasEl = document.getElementById('wbCanvas');
  const wiresSvg = document.getElementById('wbWiresSvg');
  const partsLayer = document.getElementById('wbPartsLayer');
  const pinsLayer = document.getElementById('wbPinsLayer');
  const pinTipEl = document.getElementById('wbPinTip');
  const smokeBadgeEl = document.getElementById('wbSmokeBadge');
  const statusPillEl = document.getElementById('wbStatusPill');
  const serialLogEl = document.getElementById('wbSerialLog');
  const hintLineEl = document.getElementById('wbHintLine');
  const runBtnEl = document.getElementById('wbRunBtn');
  const stopBtnEl = document.getElementById('wbStopBtn');
  const presetSelectEl = document.getElementById('wbPresetSelect');

  function appendSerial(text, tone = 'out', newline = true) {
    const str = String(text ?? '');
    if (!newline && state.serialLines.length && state.serialLines[state.serialLines.length - 1].partial) {
      state.serialLines[state.serialLines.length - 1].text += str;
    } else {
      state.serialLines.push({ text: str, tone, partial: !newline });
      if (state.serialLines.length > 140) state.serialLines.shift();
    }
    if (!newline) state.serialLines[state.serialLines.length - 1].partial = true;
    else if (state.serialLines.length) state.serialLines[state.serialLines.length - 1].partial = false;

    serialLogEl.innerHTML = state.serialLines.map(item => {
      const cls = item.tone === 'err' ? 'text-lab-rose' : item.tone === 'warn' ? 'text-lab-amber' : item.tone === 'ok' ? 'text-lab-emerald' : item.tone === 'info' ? 'text-sky-300' : 'text-lab-fg';
      return `<div class="${cls}">${item.text.replace(/</g, '&lt;')}</div>`;
    }).join('');
    serialLogEl.scrollTop = serialLogEl.scrollHeight;
  }

  function renderCustomBoardSvg(comp) {
    if (comp.type === 'power') {
      return `
        <div class="rounded-lg border border-slate-700 bg-[#141923] shadow-lg overflow-hidden" style="width:224px;height:118px;">
          <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#0d1118] border-b border-slate-700 flex items-center justify-between font-mono text-[9px] text-sky-300 cursor-move">
            <span class="truncate">${comp.label}</span>
            <span class="flex items-center gap-1.5">
              <span class="text-amber-300 font-bold">${state.ubecVolt}V</span>
              <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold px-0.5">×</button>
            </span>
          </div>
          <svg width="224" height="98" viewBox="0 0 224 98" xmlns="http://www.w3.org/2000/svg">
            <rect x="8" y="8" width="102" height="82" rx="6" fill="#0f172a" stroke="#334155"/>
            <rect x="14" y="15" width="90" height="30" rx="5" fill="#0284c7"/>
            <text x="59" y="34" text-anchor="middle" fill="#f8fafc" font-size="10" font-family="monospace" font-weight="bold">18650 3.7V+</text>
            <rect x="14" y="52" width="90" height="30" rx="5" fill="#0369a1"/>
            <text x="59" y="71" text-anchor="middle" fill="#f8fafc" font-size="10" font-family="monospace" font-weight="bold">18650 3.7V+</text>
            <rect x="118" y="10" width="98" height="78" rx="6" fill="#1e293b" stroke="#475569"/>
            <text x="124" y="25" fill="#94a3b8" font-size="8.5" font-family="monospace">UBEC VOUT</text>
            <text x="124" y="53" fill="#fda4af" font-size="8.5" font-family="monospace">MINI360 5V</text>
            <text x="124" y="81" fill="#cbd5e1" font-size="8.5" font-family="monospace">COMMON GND</text>
            <circle cx="204" cy="22" r="5" fill="#d1c479" stroke="#1e293b" stroke-width="1.5"/>
            <circle cx="204" cy="50" r="5" fill="#d1c479" stroke="#1e293b" stroke-width="1.5"/>
            <circle cx="204" cy="78" r="5" fill="#d1c479" stroke="#1e293b" stroke-width="1.5"/>
          </svg>
        </div>`;
    }
    if (comp.type === 'cap') {
      return `
        <div class="rounded-lg border border-slate-700 bg-[#141923] shadow-lg overflow-hidden" style="width:88px;height:88px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#0d1118] border-b border-slate-700 flex items-center justify-between font-mono text-[8px] text-slate-300 cursor-move">
            <span>1000µF</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold">×</button>
          </div>
          <svg width="88" height="72" viewBox="0 0 88 72" xmlns="http://www.w3.org/2000/svg">
            <circle cx="44" cy="28" r="20" fill="#1e293b" stroke="#64748b" stroke-width="2"/>
            <path d="M44 8 A20 20 0 0 1 64 28 L44 28 Z" fill="#e2e8f0" opacity="0.88"/>
            <line x1="30" y1="28" x2="58" y2="28" stroke="#94a3b8" stroke-width="1.5"/>
            <line x1="44" y1="14" x2="44" y2="42" stroke="#94a3b8" stroke-width="1.5"/>
            <text x="14" y="54" fill="#fb7185" font-size="11" font-family="monospace" font-weight="bold">+</text>
            <text x="70" y="54" fill="#e2e8f0" font-size="11" font-family="monospace" font-weight="bold">-</text>
            <circle cx="24" cy="58" r="5" fill="#d1c479"/>
            <circle cx="64" cy="58" r="5" fill="#d1c479"/>
          </svg>
        </div>`;
    }
    // pca9685 (4 servo header banks: CH0..CH3 + configurable I2C address)
    const addr = (comp.props && comp.props.addr) || '0x40';
    return `
      <div class="rounded-lg border border-sky-700/80 bg-[#16619d] shadow-lg overflow-hidden" style="width:248px;height:184px;">
        <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#0f4570] border-b border-sky-500/40 flex items-center justify-between font-mono text-[9px] text-white cursor-move">
          <span class="truncate">${comp.label}</span>
          <span class="flex items-center gap-1.5 shrink-0">
            <span id="wbPcaLed_${comp.id}" class="inline-block w-2 h-2 rounded-full bg-slate-600"></span> ${addr}
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-rose-400 font-bold">×</button>
          </span>
        </div>
        <svg width="248" height="164" viewBox="0 0 248 164" xmlns="http://www.w3.org/2000/svg">
          <rect x="8" y="14" width="32" height="54" rx="4" fill="#16a34a" stroke="#14532d" stroke-width="1.5"/>
          <circle cx="22" cy="27" r="7" fill="#cbd5e1" stroke="#334155"/>
          <line x1="17" y1="27" x2="27" y2="27" stroke="#334155" stroke-width="1.5"/>
          <circle cx="22" cy="55" r="7" fill="#cbd5e1" stroke="#334155"/>
          <line x1="17" y1="55" x2="27" y2="55" stroke="#334155" stroke-width="1.5"/>
          <text x="45" y="30" fill="#fef08a" font-size="8" font-family="monospace">V+</text>
          <text x="45" y="58" fill="#e2e8f0" font-size="8" font-family="monospace">GND</text>
          <circle cx="86" cy="11" r="4.5" fill="#d1c479" stroke="#0f172a"/>
          <circle cx="112" cy="11" r="4.5" fill="#d1c479" stroke="#0f172a"/>
          <circle cx="138" cy="11" r="4.5" fill="#d1c479" stroke="#0f172a"/>
          <circle cx="164" cy="11" r="4.5" fill="#d1c479" stroke="#0f172a"/>
          <text x="86" y="25" text-anchor="middle" fill="#bae6fd" font-size="7.5" font-family="monospace">VCC</text>
          <text x="112" y="25" text-anchor="middle" fill="#cbd5e1" font-size="7.5" font-family="monospace">GND</text>
          <text x="138" y="25" text-anchor="middle" fill="#86efac" font-size="7.5" font-family="monospace">SCL</text>
          <text x="164" y="25" text-anchor="middle" fill="#fde047" font-size="7.5" font-family="monospace">SDA</text>
          <rect x="92" y="58" width="56" height="44" rx="3" fill="#1e293b" stroke="#94a3b8"/>
          <text x="120" y="79" text-anchor="middle" fill="#e2e8f0" font-size="9" font-family="monospace" font-weight="bold">PCA9685</text>
          <text x="120" y="92" text-anchor="middle" fill="#38bdf8" font-size="8" font-family="monospace">${addr}</text>
          <text x="198" y="27" fill="#fed7aa" font-size="8" font-family="monospace">CH0</text>
          <text x="198" y="67" fill="#fed7aa" font-size="8" font-family="monospace">CH1</text>
          <text x="198" y="107" fill="#fed7aa" font-size="8" font-family="monospace">CH2</text>
          <text x="198" y="147" fill="#fed7aa" font-size="8" font-family="monospace">CH3</text>
          <rect x="223" y="6" width="20" height="36" rx="2" fill="#0f172a"/>
          <rect x="223" y="46" width="20" height="36" rx="2" fill="#0f172a"/>
          <rect x="223" y="86" width="20" height="36" rx="2" fill="#0f172a"/>
          <rect x="223" y="126" width="20" height="36" rx="2" fill="#0f172a"/>
          ${[14, 24, 34, 54, 64, 74, 94, 104, 114, 134, 144, 154].map(py => `
            <circle cx="233" cy="${py}" r="3.3" fill="#d1c479"/>
          `).join('')}
        </svg>
      </div>`;
  }

  function createWokwiElement(comp) {
    const def = PART_MAP[comp.type];
    const el = document.createElement(def.tag);
    if (comp.type === 'servo') {
      el.horn = 'single';
      el.angle = 90;
      el.hornColor = '#38bdf8';
    } else if (comp.type === 'led') {
      el.color = (comp.props && comp.props.color) || 'red';
      el.value = false;
    } else if (comp.type === 'resistor') {
      el.value = (comp.props && comp.props.value) || '220';
    } else if (comp.type === 'button') {
      el.color = (comp.props && comp.props.color) || 'blue';
      el.pressed = false;
      const setPressed = (v) => {
        el.pressed = Boolean(v);
        comp.pressed = Boolean(v);
      };
      el.addEventListener('button-press', () => setPressed(true));
      el.addEventListener('button-release', () => setPressed(false));
      el.addEventListener('pointerdown', () => setPressed(true));
      el.addEventListener('pointerup', () => setPressed(false));
      el.addEventListener('pointerleave', () => setPressed(false));
    } else if (comp.type === 'pot') {
      el.min = 0;
      el.max = 1023;
      el.value = 512;
      el.addEventListener('input', () => {
        comp.potValue = Number(el.value || 0);
      });
      comp.potValue = 512;
    } else if (comp.type === 'switch') {
      el.value = 1;
      comp.switchOn = true;
      el.addEventListener('input', () => {
        comp.switchOn = Boolean(el.value);
      });
    } else if (comp.type === 'rgb_led') {
      el.ledRed = 0;
      el.ledGreen = 0;
      el.ledBlue = 0;
    } else if (comp.type === 'lcd1602') {
      el.pins = 'i2c';
      el.rows = 2;
      el.cols = 16;
      el.backlight = true;
      el.text = '16x2 I2C LCD    Ready           ';
    } else if (comp.type === 'joystick') {
      el.xValue = 0;
      el.yValue = 0;
      el.pressed = false;
      comp.xValue = 0;
      comp.yValue = 0;
      comp.pressed = false;
      el.addEventListener('input', () => {
        comp.xValue = Number(el.xValue || 0);
        comp.yValue = Number(el.yValue || 0);
        comp.pressed = Boolean(el.pressed);
      });
      el.addEventListener('button-press', () => { comp.pressed = true; el.pressed = true; });
      el.addEventListener('button-release', () => { comp.pressed = false; el.pressed = false; });
    } else if (comp.type === 'ultrasonic') {
      if (comp.props && comp.props.distCm !== undefined) comp.distCm = Number(comp.props.distCm);
      else comp.distCm = 42;
    } else if (comp.type === 'dht22') {
      comp.tempC = (comp.props && comp.props.tempC !== undefined) ? Number(comp.props.tempC) : 24;
      comp.humPct = (comp.props && comp.props.humPct !== undefined) ? Number(comp.props.humPct) : 48;
    } else if (comp.type === 'pir') {
      comp.motion = Boolean(comp.props && comp.props.motion);
    }
    return el;
  }

  function renderAllComponents() {
    partsLayer.innerHTML = '';
    Object.keys(compDomMap).forEach(k => delete compDomMap[k]);
    Object.keys(wokwiElMap).forEach(k => delete wokwiElMap[k]);

    state.components.forEach(comp => {
      const wrap = document.createElement('div');
      wrap.className = `absolute ${state.selectedCompId === comp.id ? 'ring-1 ring-sky-400 rounded' : ''}`;
      wrap.style.left = `${comp.x}px`;
      wrap.style.top = `${comp.y}px`;
      wrap.dataset.wbComp = comp.id;

      const def = PART_MAP[comp.type];
      if (def && def.custom) {
        wrap.innerHTML = renderCustomBoardSvg(comp);
      } else {
        const hdr = document.createElement('div');
        hdr.dataset.wbDrag = comp.id;
        hdr.className = 'mb-0.5 px-1.5 py-0.5 rounded bg-[#0c111a]/90 border border-slate-700/80 font-mono text-[9px] text-slate-300 flex items-center justify-between gap-2 cursor-move';
        let propPillHtml = '';
        if (comp.type === 'led') {
          propPillHtml = `<button type="button" data-wb-ledcolor="${comp.id}" title="Cycle LED color" class="px-1 rounded bg-slate-800 text-[8px] text-amber-300">${(comp.props && comp.props.color) || 'red'}</button>`;
        } else if (comp.type === 'resistor') {
          const rv = String((comp.props && comp.props.value) || '220');
          const rLbl = rv === '1000' ? '1kΩ' : rv === '10000' ? '10kΩ' : rv + 'Ω';
          propPillHtml = `<button type="button" data-wb-resval="${comp.id}" title="Cycle resistance (220Ω / 1kΩ / 10kΩ)" class="px-1 rounded bg-slate-800 text-[8px] text-sky-300">${rLbl}</button>`;
        } else if (comp.type === 'servo') {
          const hv = (comp.props && comp.props.horn) || 'single';
          propPillHtml = `<button type="button" data-wb-horn="${comp.id}" title="Cycle servo horn" class="px-1 rounded bg-slate-800 text-[8px] text-emerald-300">${hv}</button>`;
        } else if (comp.type === 'ultrasonic') {
          const d = Number(comp.distCm !== undefined ? comp.distCm : (comp.props && comp.props.distCm) || 42);
          propPillHtml = `<button type="button" data-wb-dist="${comp.id}" title="Cycle HC-SR04 target distance (15 / 42 / 120 cm)" class="px-1 rounded bg-slate-800 text-[8px] text-cyan-300">${d}cm</button>`;
        } else if (comp.type === 'dht22') {
          const t = Number(comp.tempC !== undefined ? comp.tempC : (comp.props && comp.props.tempC) || 24);
          propPillHtml = `<button type="button" data-wb-dht="${comp.id}" title="Cycle DHT22 temp/humidity" class="px-1 rounded bg-slate-800 text-[8px] text-amber-300">${t}°C</button>`;
        } else if (comp.type === 'pir') {
          const m = Boolean(comp.motion);
          propPillHtml = `<button type="button" data-wb-pir="${comp.id}" title="Toggle PIR motion detection" class="px-1 rounded ${m ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300'} text-[8px]">${m ? 'Motion:ON' : 'Motion:OFF'}</button>`;
        } else if (comp.type === 'lcd1602') {
          const bg = (comp.props && comp.props.background) || 'green';
          propPillHtml = `<button type="button" data-wb-lcdbg="${comp.id}" title="Toggle LCD backlight color" class="px-1 rounded bg-slate-800 text-[8px] text-emerald-300">${bg}</button>`;
        }
        hdr.innerHTML = `
          <span class="truncate">${comp.label}</span>
          <span class="flex items-center gap-1 shrink-0">${propPillHtml}<button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold px-0.5">×</button></span>
        `;
        const holder = document.createElement('div');
        holder.style.transformOrigin = '0 0';
        const sc = comp.scale || (def ? def.scale : 1);
        if (sc && sc !== 1) holder.style.transform = `scale(${sc})`;
        const el = createWokwiElement(comp);
        if (comp.type === 'servo' && comp.props && comp.props.horn) el.horn = comp.props.horn;
        if (comp.type === 'lcd1602' && comp.props && comp.props.background) el.background = comp.props.background;
        wokwiElMap[comp.id] = el;
        holder.appendChild(el);
        wrap.appendChild(hdr);
        wrap.appendChild(holder);
      }

      // Drag, Select, Property & Remove handlers
      let dragging = null;
      wrap.addEventListener('pointerdown', e => {
        if (e.target.closest('[data-wb-remove],[data-wb-ledcolor],[data-wb-resval],[data-wb-horn],[data-wb-dist],[data-wb-dht],[data-wb-pir],[data-wb-lcdbg]')) {
          e.stopPropagation();
          return;
        }
        const handle = e.target.closest('[data-wb-drag]');
        if (!handle) return;
        e.stopPropagation();
        if (state.selectedCompId !== comp.id) {
          state.selectedCompId = comp.id;
          Object.entries(compDomMap).forEach(([cid, el]) => {
            el.classList.toggle('ring-1', cid === comp.id);
            el.classList.toggle('ring-sky-400', cid === comp.id);
            el.classList.toggle('rounded', cid === comp.id);
          });
        }
        dragging = { startX: e.clientX, startY: e.clientY, origX: comp.x, origY: comp.y, moved: false };
        handle.setPointerCapture(e.pointerId);
      });
      wrap.addEventListener('click', e => {
        const rmBtn = e.target.closest('[data-wb-remove]');
        if (rmBtn) {
          e.stopPropagation();
          removeComponent(rmBtn.dataset.wbRemove);
          return;
        }
        const ledBtn = e.target.closest('[data-wb-ledcolor]');
        if (ledBtn) {
          e.stopPropagation();
          pushHistory();
          const colors = ['red', 'green', 'blue', 'yellow'];
          const cur = (comp.props && comp.props.color) || 'red';
          const nxt = colors[(colors.indexOf(cur) + 1) % colors.length];
          comp.props = { ...(comp.props || {}), color: nxt };
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].color = nxt;
          ledBtn.textContent = nxt;
          return;
        }
        const resBtn = e.target.closest('[data-wb-resval]');
        if (resBtn) {
          e.stopPropagation();
          pushHistory();
          const vals = ['220', '1000', '10000'];
          const cur = String((comp.props && comp.props.value) || '220');
          const nxt = vals[(vals.indexOf(cur) + 1) % vals.length];
          comp.props = { ...(comp.props || {}), value: nxt };
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].value = nxt;
          resBtn.textContent = nxt === '1000' ? '1kΩ' : nxt === '10000' ? '10kΩ' : nxt + 'Ω';
          return;
        }
        const hornBtn = e.target.closest('[data-wb-horn]');
        if (hornBtn) {
          e.stopPropagation();
          pushHistory();
          const horns = ['single', 'double', 'cross'];
          const cur = (comp.props && comp.props.horn) || 'single';
          const nxt = horns[(horns.indexOf(cur) + 1) % horns.length];
          comp.props = { ...(comp.props || {}), horn: nxt };
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].horn = nxt;
          hornBtn.textContent = nxt;
          return;
        }
        const distBtn = e.target.closest('[data-wb-dist]');
        if (distBtn) {
          e.stopPropagation();
          const steps = [15, 42, 120];
          const cur = Number(comp.distCm !== undefined ? comp.distCm : 42);
          const nxt = steps[(steps.indexOf(cur) + 1) % steps.length];
          comp.distCm = nxt;
          comp.props = { ...(comp.props || {}), distCm: nxt };
          distBtn.textContent = `${nxt}cm`;
          return;
        }
        const dhtBtn = e.target.closest('[data-wb-dht]');
        if (dhtBtn) {
          e.stopPropagation();
          const presets = [[20, 40], [24, 48], [32, 72]];
          const cur = Number(comp.tempC !== undefined ? comp.tempC : 24);
          const idx = presets.findIndex(p => p[0] === cur);
          const [nt, nh] = presets[(idx + 1) % presets.length];
          comp.tempC = nt;
          comp.humPct = nh;
          comp.props = { ...(comp.props || {}), tempC: nt, humPct: nh };
          dhtBtn.textContent = `${nt}°C`;
          return;
        }
        const pirBtn = e.target.closest('[data-wb-pir]');
        if (pirBtn) {
          e.stopPropagation();
          comp.motion = !comp.motion;
          comp.props = { ...(comp.props || {}), motion: comp.motion };
          pirBtn.textContent = comp.motion ? 'Motion:ON' : 'Motion:OFF';
          pirBtn.className = `px-1 rounded ${comp.motion ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300'} text-[8px]`;
          return;
        }
        const lcdBtn = e.target.closest('[data-wb-lcdbg]');
        if (lcdBtn) {
          e.stopPropagation();
          const bgs = ['green', 'blue'];
          const cur = (comp.props && comp.props.background) || 'green';
          const nxt = bgs[(bgs.indexOf(cur) + 1) % bgs.length];
          comp.props = { ...(comp.props || {}), background: nxt };
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].background = nxt;
          lcdBtn.textContent = nxt;
        }
      });
      wrap.addEventListener('pointermove', e => {
        if (!dragging) return;
        if (!dragging.moved && Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY) > 3) {
          pushHistory();
          dragging.moved = true;
        }
        let nx = dragging.origX + (e.clientX - dragging.startX) / (canvasScale || 1);
        let ny = dragging.origY + (e.clientY - dragging.startY) / (canvasScale || 1);
        if (gridSnap) {
          nx = Math.round(nx / 10) * 10;
          ny = Math.round(ny / 10) * 10;
        }
        comp.x = Math.max(4, Math.min(1280, nx));
        comp.y = Math.max(4, Math.min(720, ny));
        wrap.style.left = `${comp.x}px`;
        wrap.style.top = `${comp.y}px`;
        syncAllPinsAndWires();
      });
      wrap.addEventListener('pointerup', () => { dragging = null; });

      partsLayer.appendChild(wrap);
      compDomMap[comp.id] = wrap;
    });
  }

  function computePinPositions() {
    const canvasRect = canvasEl.getBoundingClientRect();
    Object.keys(pinCoords).forEach(k => delete pinCoords[k]);

    state.components.forEach(comp => {
      const def = PART_MAP[comp.type];
      if (!def) return;

      if (def.custom && CUSTOM_BOARDS[comp.type]) {
        const meta = CUSTOM_BOARDS[comp.type];
        meta.pinInfo.forEach(pin => {
          const key = `${comp.id}:${pin.name}`;
          pinCoords[key] = {
            x: comp.x + pin.x,
            y: comp.y + pin.y,
            compId: comp.id,
            compType: comp.type,
            compLabel: comp.label,
            pin
          };
        });
        return;
      }

      const el = wokwiElMap[comp.id];
      if (!el || !Array.isArray(el.pinInfo)) return;
      const svg = el.shadowRoot ? el.shadowRoot.querySelector('svg') : null;
      const svgRect = svg ? svg.getBoundingClientRect() : el.getBoundingClientRect();
      const compScale = comp.scale || def.scale || 1;
      const visiblePins = el.pinInfo.filter(p => !p.noBreadboard);

      visiblePins.forEach(pin => {
        const key = `${comp.id}:${pin.name}`;
        let px, py;
        if (canvasRect.width > 0 && svgRect.width > 0) {
          const scC = canvasScale || 1;
          px = (svgRect.left - canvasRect.left) / scC + pin.x * compScale;
          py = (svgRect.top - canvasRect.top) / scC + pin.y * compScale;
        } else {
          px = comp.x + pin.x * compScale;
          py = comp.y + 18 + pin.y * compScale;
        }
        pinCoords[key] = {
          x: px,
          y: py,
          compId: comp.id,
          compType: comp.type,
          compLabel: comp.label,
          pin
        };
      });
    });
  }

  function renderPinHotspots() {
    pinsLayer.innerHTML = '';
    for (const [key, info] of Object.entries(pinCoords)) {
      const isSelected = state.selectedPin === key;
      const isWired = state.wires.some(w => w.from === key || w.to === key);
      const badgeColor = getPinBadgeColor(info.pin);
      const isKeyPin = !isMcuType(info.compType) || Boolean(ESP_PIN_HINTS[info.pin.name]);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.wbPin = key;
      btn.style.left = `${info.x - 6}px`;
      btn.style.top = `${info.y - 6}px`;
      btn.style.width = '12px';
      btn.style.height = '12px';
      btn.className = 'pointer-events-auto absolute rounded-full transition-transform hover:scale-125 focus:outline-none';
      btn.style.border = isSelected ? '2px solid #ffffff' : `1.5px solid ${badgeColor}`;
      btn.style.background = isSelected ? '#38bdf8' : isWired ? badgeColor : isKeyPin ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.12)';
      btn.style.boxShadow = isSelected ? '0 0 10px #38bdf8' : 'none';

      btn.addEventListener('mouseenter', () => {
        const hint = info.pin.label || ESP_PIN_HINTS[info.pin.name] || (info.pin.signals && info.pin.signals[0] ? info.pin.signals[0].signal || info.pin.signals[0].type : 'Pin');
        const probe = state.simStatus === 'running' ? ` | Probe: ${getPinProbeReading(key)}` : '';
        pinTipEl.textContent = `${info.compLabel} · ${info.pin.name} (${hint})${probe}`;
        pinTipEl.style.left = `${Math.min(1100, Math.max(8, info.x + 10))}px`;
        pinTipEl.style.top = `${Math.max(6, info.y - 28)}px`;
        pinTipEl.classList.remove('hidden');
      });
      btn.addEventListener('mouseleave', () => pinTipEl.classList.add('hidden'));
      btn.addEventListener('click', e => {
        e.stopPropagation();
        if (!state.selectedPin) {
          state.selectedPin = key;
          hintLineEl.textContent = `Routing from ${key} — click destination pin to connect (Esc to cancel)`;
          renderPinHotspots();
          renderWiresSvg();
        } else if (state.selectedPin === key) {
          state.selectedPin = null;
          hintLineEl.textContent = 'Scroll to zoom · Drag background to pan · Click pin → pin to wire · Hover running pin to probe voltage';
          renderPinHotspots();
          renderWiresSvg();
        } else {
          const from = state.selectedPin;
          const to = key;
          const exists = state.wires.some(w => (w.from === from && w.to === to) || (w.from === to && w.to === from));
          if (!exists) {
            pushHistory();
            const pal = WIRE_PALETTE.find(c => c.id === state.wireColorMode);
            const color = pal && pal.color ? pal.color : inferWireColor(from, to);
            state.wires.push({ id: 'w_' + (++nextWireSeq), from, to, color });
          }
          state.selectedPin = null;
          hintLineEl.textContent = 'Wire connected · Click wire to delete · Click ▶ Run Simulation to test';
          syncAllPinsAndWires();
        }
      });

      pinsLayer.appendChild(btn);
    }
  }

  function makeWirePathD(a, b, idx) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const offset = ((idx % 5) - 2) * 8;
    const midX = a.x + dx * 0.5 + offset;
    if (Math.abs(dy) < 12 && Math.abs(dx) > 40) {
      return `M ${a.x} ${a.y} Q ${midX} ${a.y - 18 + offset} ${b.x} ${b.y}`;
    }
    return `M ${a.x} ${a.y} L ${midX} ${a.y} L ${midX} ${b.y} L ${b.x} ${b.y}`;
  }

  function renderWiresSvg() {
    wiresSvg.innerHTML = '';
    const ns = 'http://www.w3.org/2000/svg';

    state.wires.forEach((w, idx) => {
      const a = pinCoords[w.from];
      const b = pinCoords[w.to];
      if (!a || !b) return;
      const d = makeWirePathD(a, b, idx);

      const g = document.createElementNS(ns, 'g');
      g.style.pointerEvents = 'auto';
      g.style.cursor = 'pointer';

      const halo = document.createElementNS(ns, 'path');
      halo.setAttribute('d', d);
      halo.setAttribute('fill', 'none');
      halo.setAttribute('stroke', '#090d14');
      halo.setAttribute('stroke-width', '5');
      halo.setAttribute('stroke-linecap', 'round');
      halo.setAttribute('stroke-linejoin', 'round');

      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', w.color || '#38bdf8');
      path.setAttribute('stroke-width', '2.8');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');

      const hit = document.createElementNS(ns, 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('fill', 'none');
      hit.setAttribute('stroke', 'transparent');
      hit.setAttribute('stroke-width', '12');

      const title = document.createElementNS(ns, 'title');
      title.textContent = `${w.from} → ${w.to} (Click to delete)`;
      g.append(halo, path, hit, title);

      g.addEventListener('mouseenter', () => path.setAttribute('stroke-width', '4.2'));
      g.addEventListener('mouseleave', () => path.setAttribute('stroke-width', '2.8'));
      g.addEventListener('click', e => {
        e.stopPropagation();
        pushHistory();
        state.wires = state.wires.filter(x => x.id !== w.id);
        syncAllPinsAndWires();
      });

      wiresSvg.appendChild(g);
    });

    if (state.selectedPin && pinCoords[state.selectedPin] && pointerXY) {
      const start = pinCoords[state.selectedPin];
      const preview = document.createElementNS(ns, 'path');
      preview.setAttribute('d', makeWirePathD(start, pointerXY, 0));
      preview.setAttribute('fill', 'none');
      preview.setAttribute('stroke', '#38bdf8');
      preview.setAttribute('stroke-width', '2.5');
      preview.setAttribute('stroke-dasharray', '6 4');
      wiresSvg.appendChild(preview);
    }
  }

  function syncAllPinsAndWires() {
    computePinPositions();
    renderPinHotspots();
    renderWiresSvg();
  }

  function buildNetlist() {
    const parent = new Map();
    Object.keys(pinCoords).forEach(k => parent.set(k, k));
    const find = x => {
      if (!parent.has(x)) parent.set(x, x);
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r);
      let cur = x;
      while (cur !== r) {
        const nxt = parent.get(cur);
        parent.set(cur, r);
        cur = nxt;
      }
      return r;
    };
    const union = (a, b) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent.set(ra, rb);
    };

    // Internal board connections
    state.components.forEach(comp => {
      if (isMcuType(comp.type)) {
        const spec = MCU_TYPES[comp.type];
        const g0 = `${comp.id}:${spec.gnds[0]}`;
        spec.gnds.slice(1).forEach(g => union(g0, `${comp.id}:${g}`));
        if (comp.type === 'arduino_uno') {
          union(`${comp.id}:A4`, `${comp.id}:A4.2`);
          union(`${comp.id}:A5`, `${comp.id}:A5.2`);
        } else if (comp.type === 'arduino_mega') {
          union(`${comp.id}:SDA`, `${comp.id}:20`);
          union(`${comp.id}:SCL`, `${comp.id}:21`);
        }
      } else if (comp.type === 'pca9685') {
        union(`${comp.id}:GND`, `${comp.id}:GND_PWR`);
        ['CH0_GND', 'CH1_GND', 'CH2_GND', 'CH3_GND'].forEach(g => union(`${comp.id}:GND_PWR`, `${comp.id}:${g}`));
        ['CH0_V+', 'CH1_V+', 'CH2_V+', 'CH3_V+'].forEach(v => union(`${comp.id}:V+`, `${comp.id}:${v}`));
      } else if (comp.type === 'resistor') {
        union(`${comp.id}:1`, `${comp.id}:2`);
      } else if (comp.type === 'button') {
        union(`${comp.id}:1.l`, `${comp.id}:1.r`);
        union(`${comp.id}:2.l`, `${comp.id}:2.r`);
        if (comp.pressed) union(`${comp.id}:1.l`, `${comp.id}:2.l`);
      } else if (comp.type === 'switch') {
        if (comp.switchOn) union(`${comp.id}:2`, `${comp.id}:3`);
        else union(`${comp.id}:2`, `${comp.id}:1`);
      } else if (comp.type === 'joystick') {
        if (comp.pressed) union(`${comp.id}:SEL`, `${comp.id}:GND`);
      }
    });

    state.wires.forEach(w => union(w.from, w.to));
    return {
      find,
      same: (a, b) => find(a) === find(b)
    };
  }

  function getActiveMcu() {
    return state.components.find(c => isMcuType(c.type)) || null;
  }

  function getMcuSpec(mcu) {
    return mcu && MCU_TYPES[mcu.type] ? MCU_TYPES[mcu.type] : MCU_TYPES.esp32;
  }

  function mcuPinKey(mcu, pinNum) {
    if (!mcu) return `esp32:${pinNum}`;
    const pStr = String(pinNum);
    if (pStr === '3V3' || pStr === '3.3V') return pinCoords[`${mcu.id}:3V3`] ? `${mcu.id}:3V3` : `${mcu.id}:3.3V`;
    if (pStr === '5V') return pinCoords[`${mcu.id}:5V`] ? `${mcu.id}:5V` : `${mcu.id}:VIN`;
    if (pStr === 'VIN') return `${mcu.id}:VIN`;
    const candidates = mcu.type === 'esp32'
      ? [`${mcu.id}:D${pStr}`, `${mcu.id}:${pStr}`]
      : [`${mcu.id}:${pStr}`, `${mcu.id}:D${pStr}`];
    for (const c of candidates) {
      if (pinCoords[c]) return c;
    }
    return candidates[0];
  }

  function getMcuNets(net, mcu) {
    const spec = getMcuSpec(mcu);
    const gndNets = new Set();
    const highNets = new Set();
    const logicHighNets = new Set();
    if (mcu) {
      spec.gnds.forEach(g => gndNets.add(net.find(`${mcu.id}:${g}`)));
      const lKey = mcuPinKey(mcu, spec.vccLogic);
      if (lKey) {
        highNets.add(net.find(lKey));
        logicHighNets.add(net.find(lKey));
      }
      if (spec.vcc5) {
        const k5 = mcuPinKey(mcu, spec.vcc5);
        if (k5) {
          highNets.add(net.find(k5));
          logicHighNets.add(net.find(k5));
        }
      }
      const k3 = mcuPinKey(mcu, '3V3');
      if (k3) {
        highNets.add(net.find(k3));
        logicHighNets.add(net.find(k3));
      }
    }
    state.components.filter(c => c.type === 'power').forEach(p => {
      gndNets.add(net.find(`${p.id}:GND`));
      highNets.add(net.find(`${p.id}:M360_5V`));
      highNets.add(net.find(`${p.id}:UBEC_VOUT`));
      logicHighNets.add(net.find(`${p.id}:M360_5V`));
    });
    return { gndNets, highNets, logicHighNets };
  }

  function getNetPwmDuty(net, mcu, targetNet) {
    if (!mcu) return 0;
    for (const [pin, duty] of Object.entries(interactiveState.pwmAnalog)) {
      if (duty > 0 && net.find(mcuPinKey(mcu, pin)) === targetNet) {
        return Math.min(1, duty / 255);
      }
    }
    for (const [pin, val] of Object.entries(interactiveState.gpioOut)) {
      if (val && net.find(mcuPinKey(mcu, pin)) === targetNet) return 1;
    }
    return 0;
  }

  function syncLcdElements(net) {
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    const txt = interactiveState.lcdBuffer.join('');
    state.components.filter(c => c.type === 'lcd1602').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      if (mcu && (!net.same(`${mcu.id}:${spec.sda}`, `${c.id}:SDA`) || !net.same(`${mcu.id}:${spec.scl}`, `${c.id}:SCL`))) return;
      el.text = txt;
      el.backlight = interactiveState.lcdBacklight;
    });
  }

  function refreshDigitalOutputs(net) {
    const mcu = getActiveMcu();
    const { gndNets, highNets } = getMcuNets(net, mcu);

    if (mcu) {
      const spec = getMcuSpec(mcu);
      for (const [pin, val] of Object.entries(interactiveState.gpioOut)) {
        if (val) highNets.add(net.find(mcuPinKey(mcu, pin)));
      }
      for (const [pin, duty] of Object.entries(interactiveState.pwmAnalog)) {
        if (duty > 0) highNets.add(net.find(mcuPinKey(mcu, pin)));
      }
      for (const [pin, freq] of Object.entries(interactiveState.toneFreq)) {
        if (freq > 0) highNets.add(net.find(mcuPinKey(mcu, pin)));
      }
      if (wokwiElMap[mcu.id] && spec.ledProp) {
        wokwiElMap[mcu.id][spec.ledProp] = Boolean(interactiveState.gpioOut[spec.builtinLedPin] || (interactiveState.pwmAnalog[spec.builtinLedPin] || 0) > 127);
      }
    }

    // Update LEDs wired to active nets + GND
    state.components.filter(c => c.type === 'led').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      const aNet = net.find(`${c.id}:A`);
      const cNet = net.find(`${c.id}:C`);
      el.value = highNets.has(aNet) && gndNets.has(cNet);
    });

    // Update RGB LEDs (Common Cathode / Common Anode + PWM analogWrite support)
    state.components.filter(c => c.type === 'rgb_led').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      const comNet = net.find(`${c.id}:COM`);
      const rNet = net.find(`${c.id}:R`);
      const gNet = net.find(`${c.id}:G`);
      const bNet = net.find(`${c.id}:B`);
      if (gndNets.has(comNet)) {
        el.ledRed = getNetPwmDuty(net, mcu, rNet);
        el.ledGreen = getNetPwmDuty(net, mcu, gNet);
        el.ledBlue = getNetPwmDuty(net, mcu, bNet);
      } else if (highNets.has(comNet)) {
        el.ledRed = 1 - getNetPwmDuty(net, mcu, rNet);
        el.ledGreen = 1 - getNetPwmDuty(net, mcu, gNet);
        el.ledBlue = 1 - getNetPwmDuty(net, mcu, bNet);
      } else {
        el.ledRed = 0;
        el.ledGreen = 0;
        el.ledBlue = 0;
      }
    });

    // Update Buzzers wired to active nets + GND
    state.components.filter(c => c.type === 'buzzer').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      const p1 = net.find(`${c.id}:1`);
      const p2 = net.find(`${c.id}:2`);
      const active = (highNets.has(p1) && gndNets.has(p2)) || (highNets.has(p2) && gndNets.has(p1));
      el.hasSignal = active;
    });
  }

  function checkElectricalSafety() {
    const net = buildNetlist();
    const power = state.components.find(c => c.type === 'power');
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    const cap = state.components.find(c => c.type === 'cap');
    const servos = state.components.filter(c => c.type === 'servo');

    if (power && servos.length && state.ubecVolt >= 7.0) {
      const voutNet = net.find(`${power.id}:UBEC_VOUT`);
      const servoOnUbec = servos.some(s => net.find(`${s.id}:V+`) === voutNet);
      if (servoOnUbec) {
        return {
          ok: false,
          status: 'overvoltage',
          badge: 'OVER-VOLTAGE 7.4V — MAGIC SMOKE',
          tone: 'rose',
          smokeTarget: servos[0],
          reason: '!! [OVER-VOLTAGE 7.4V] MG90S max rating is 6.0V — UBEC 7.4V burned the servo rail!'
        };
      }
    }

    if (cap && power) {
      const posNet = net.find(`${cap.id}:POS`);
      const negNet = net.find(`${cap.id}:NEG`);
      const gndNet = net.find(`${power.id}:GND`);
      const vNet = net.find(`${power.id}:UBEC_VOUT`);
      if (negNet === vNet || posNet === gndNet) {
        return {
          ok: false,
          status: 'cap_polarity',
          badge: 'POLARITY ERROR — CAPACITOR SHORT',
          tone: 'rose',
          smokeTarget: cap,
          reason: '!! [POLARITY ERROR] 1000µF Capacitor reversed! White stripe (-) must go to GND.'
        };
      }
    }

    if (mcu && servos.length) {
      const mcuLogic = net.find(mcuPinKey(mcu, spec.vccLogic));
      const mcuVin = net.find(mcuPinKey(mcu, spec.vin));
      const badServo = servos.some(s => {
        const sv = net.find(`${s.id}:V+`);
        return sv === mcuLogic || sv === mcuVin;
      });
      if (badServo) {
        return {
          ok: false,
          status: 'brownout',
          badge: `${spec.label.toUpperCase()} BROWNOUT RESET`,
          tone: 'rose',
          reason: `!! [BROWNOUT] Servo V+ drawn from ${spec.label} logic rail! Move Servo V+ to UBEC.`
        };
      }
    }

    const pcas = state.components.filter(c => c.type === 'pca9685');
    if (pcas.length && mcu) {
      const sdaKey = `${mcu.id}:${spec.sda}`;
      const sclKey = `${mcu.id}:${spec.scl}`;
      const swapped = pcas.some(p => net.same(sdaKey, `${p.id}:SCL`) || net.same(sclKey, `${p.id}:SDA`));
      if (swapped) {
        return {
          ok: false,
          status: 'i2c_swapped',
          badge: 'I2C ERROR — SDA/SCL SWAPPED',
          tone: 'rose',
          reason: `!! [I2C ERROR] ${spec.sda} (SDA) and ${spec.scl} (SCL) are swapped on PCA9685.`
        };
      }
    }

    return { ok: true };
  }

  function updateStatusPill(badge, tone) {
    state.statusBadge = badge;
    state.statusTone = tone;
    statusPillEl.textContent = badge;
    statusPillEl.className = `font-mono text-[10px] px-2.5 py-0.5 rounded border ${
      tone === 'emerald' ? 'bg-emerald-950/50 border-emerald-400/50 text-emerald-300' :
      tone === 'amber' ? 'bg-amber-950/50 border-amber-400/50 text-amber-300' :
      tone === 'rose' ? 'bg-rose-950/60 border-rose-400/60 text-rose-300' :
      'bg-lab-surface border-lab-border text-lab-muted'
    }`;
  }

  const runner = createArduinoRunner({
    serialPrint: (text, tone, nl) => appendSerial(text, tone, nl),
    serialAvailable: () => state.serialRxBuffer.length,
    serialReadChar: () => {
      if (!state.serialRxBuffer.length) return -1;
      const ch = state.serialRxBuffer.charCodeAt(0);
      state.serialRxBuffer = state.serialRxBuffer.slice(1);
      return ch;
    },
    serialReadUntil: (delim = '\n') => {
      const idx = state.serialRxBuffer.indexOf(delim);
      if (idx === -1) {
        const out = state.serialRxBuffer;
        state.serialRxBuffer = '';
        return out;
      }
      const out = state.serialRxBuffer.slice(0, idx);
      state.serialRxBuffer = state.serialRxBuffer.slice(idx + delim.length);
      return out;
    },
    getBuiltinLed: () => getMcuSpec(getActiveMcu()).builtinLedPin,
    pinMode: (pin, mode) => {
      interactiveState.gpioMode[pin] = mode;
    },
    digitalWrite: (pin, val) => {
      interactiveState.gpioOut[pin] = val ? 1 : 0;
      delete interactiveState.pwmAnalog[pin];
      refreshDigitalOutputs(buildNetlist());
    },
    digitalRead: (pin) => {
      const mcu = getActiveMcu();
      if (!mcu) return 0;
      const net = buildNetlist();
      const targetNet = net.find(mcuPinKey(mcu, pin));
      const { gndNets, highNets } = getMcuNets(net, mcu);
      if (gndNets.has(targetNet)) return 0;
      if (highNets.has(targetNet)) return 1;

      const pir = state.components.find(c => c.type === 'pir' && net.find(`${c.id}:OUT`) === targetNet);
      if (pir) return pir.motion ? 1 : 0;

      if (interactiveState.gpioMode[pin] === 2) return 1; // INPUT_PULLUP
      return interactiveState.gpioOut[pin] ? 1 : 0;
    },
    analogRead: (pin) => {
      const mcu = getActiveMcu();
      if (!mcu) return 0;
      const spec = getMcuSpec(mcu);
      const net = buildNetlist();
      const targetNet = net.find(mcuPinKey(mcu, pin));
      const pot = state.components.find(c => c.type === 'pot' && net.find(`${c.id}:SIG`) === targetNet);
      if (pot) {
        const raw = pot.potValue !== undefined ? pot.potValue : 512;
        return Math.round((raw / 1023) * spec.analogMax);
      }
      const joyH = state.components.find(c => c.type === 'joystick' && net.find(`${c.id}:HORZ`) === targetNet);
      if (joyH) {
        const xv = Number(joyH.xValue || 0);
        return Math.round(((xv + 1) / 2) * spec.analogMax);
      }
      const joyV = state.components.find(c => c.type === 'joystick' && net.find(`${c.id}:VERT`) === targetNet);
      if (joyV) {
        const yv = Number(joyV.yValue || 0);
        return Math.round(((yv + 1) / 2) * spec.analogMax);
      }
      return 0;
    },
    analogWrite: (pin, val) => {
      const clamped = Math.max(0, Math.min(255, Number(val) || 0));
      interactiveState.pwmAnalog[pin] = clamped;
      interactiveState.gpioOut[pin] = clamped > 127 ? 1 : 0;
      refreshDigitalOutputs(buildNetlist());
    },
    pulseIn: (pin) => {
      const mcu = getActiveMcu();
      if (!mcu) return 0;
      const net = buildNetlist();
      const targetNet = net.find(mcuPinKey(mcu, pin));
      const us = state.components.find(c => c.type === 'ultrasonic' && net.find(`${c.id}:ECHO`) === targetNet);
      if (!us) return 0;
      const dist = Number(us.distCm !== undefined ? us.distCm : 42);
      return Math.round(dist * 58);
    },
    lcdInit: () => {
      interactiveState.lcdBuffer = Array(32).fill(' ');
      interactiveState.lcdCursor = { col: 0, row: 0 };
      interactiveState.lcdBacklight = true;
      syncLcdElements(buildNetlist());
    },
    lcdClear: () => {
      interactiveState.lcdBuffer = Array(32).fill(' ');
      interactiveState.lcdCursor = { col: 0, row: 0 };
      syncLcdElements(buildNetlist());
    },
    lcdSetCursor: (col, row) => {
      interactiveState.lcdCursor = {
        col: Math.max(0, Math.min(15, Number(col) || 0)),
        row: Math.max(0, Math.min(1, Number(row) || 0))
      };
    },
    lcdPrint: (str) => {
      const txt = String(str ?? '');
      let pos = interactiveState.lcdCursor.row * 16 + interactiveState.lcdCursor.col;
      for (let i = 0; i < txt.length && pos < 32; i++) {
        interactiveState.lcdBuffer[pos++] = txt[i];
      }
      interactiveState.lcdCursor = { col: pos % 16, row: Math.min(1, Math.floor(pos / 16)) };
      syncLcdElements(buildNetlist());
    },
    lcdBacklight: (on) => {
      interactiveState.lcdBacklight = Boolean(on);
      syncLcdElements(buildNetlist());
    },
    dhtRead: (pin) => {
      const mcu = getActiveMcu();
      if (!mcu) return { temp: 24, hum: 48 };
      const net = buildNetlist();
      const targetNet = net.find(mcuPinKey(mcu, pin));
      const dht = state.components.find(c => c.type === 'dht22' && net.find(`${c.id}:SDA`) === targetNet);
      if (!dht) return { temp: 0, hum: 0 };
      return {
        temp: Number(dht.tempC !== undefined ? dht.tempC : 24),
        hum: Number(dht.humPct !== undefined ? dht.humPct : 48)
      };
    },
    tone: (pin, freq) => {
      interactiveState.toneFreq[pin] = freq || 440;
      refreshDigitalOutputs(buildNetlist());
    },
    noTone: (pin) => {
      interactiveState.toneFreq[pin] = 0;
      refreshDigitalOutputs(buildNetlist());
    },
    wireBegin: () => {},
    pcaBegin: (addr) => {
      const pcas = state.components.filter(c => c.type === 'pca9685');
      const mcu = getActiveMcu();
      const spec = getMcuSpec(mcu);
      if (!pcas.length || !mcu) {
        appendSerial('⚠ [I2C] PCA9685 or MCU missing from bench.', 'warn');
        return false;
      }
      const hexAddr = '0x' + Number(addr || 0x40).toString(16).toLowerCase();
      const pca = pcas.find(p => ((p.props && p.props.addr) || '0x40').toLowerCase() === hexAddr) || pcas[0];
      const net = buildNetlist();
      const { logicHighNets } = getMcuNets(net, mcu);
      const ok = net.same(`${mcu.id}:${spec.sda}`, `${pca.id}:SDA`) &&
        net.same(`${mcu.id}:${spec.scl}`, `${pca.id}:SCL`) &&
        logicHighNets.has(net.find(`${pca.id}:VCC`));
      const led = document.getElementById(`wbPcaLed_${pca.id}`);
      if (led) led.className = `inline-block w-2 h-2 rounded-full ${ok ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-rose-500'}`;
      if (!ok) appendSerial(`⚠ [PCA9685 ${hexAddr}] I2C check failed — verify ${spec.vccLogic}→VCC, ${spec.sda}→SDA, ${spec.scl}→SCL.`, 'warn');
      return ok;
    },
    pcaSetFreq: () => {},
    pcaSetPWM: (ch, on, off, addr) => {
      const safe = checkElectricalSafety();
      if (!safe.ok) {
        haltOnFault(safe);
        return;
      }
      const deg = Math.max(0, Math.min(180, Math.round(((Number(off) - 150) / (520 - 150)) * 180)));
      const pcas = state.components.filter(c => c.type === 'pca9685');
      if (!pcas.length) return;
      const hexAddr = addr !== undefined ? '0x' + Number(addr).toString(16).toLowerCase() : null;
      const byAddr = hexAddr ? pcas.find(p => ((p.props && p.props.addr) || '0x40').toLowerCase() === hexAddr) : null;
      const chNum = Math.max(0, Number(ch) || 0);
      const boardIdx = byAddr && chNum < 4 ? pcas.indexOf(byAddr) : Math.min(pcas.length - 1, Math.floor(chNum / 4));
      const localCh = byAddr && chNum < 4 ? chNum : (chNum % 4);
      const pca = pcas[boardIdx];
      if (!pca) return;
      const net = buildNetlist();
      const chPwmNet = net.find(`${pca.id}:CH${localCh}_PWM`);
      const chVNet = net.find(`${pca.id}:CH${localCh}_V+`);
      const chGNet = net.find(`${pca.id}:CH${localCh}_GND`);
      state.components.filter(c => c.type === 'servo').forEach(s => {
        if (net.find(`${s.id}:PWM`) === chPwmNet && net.find(`${s.id}:V+`) === chVNet && net.find(`${s.id}:GND`) === chGNet) {
          if (wokwiElMap[s.id]) wokwiElMap[s.id].angle = deg;
        }
      });
    },
    servoAttach: (pin) => {
      interactiveState.pwmTargets[pin] = true;
    },
    servoWrite: (pin, deg) => {
      const safe = checkElectricalSafety();
      if (!safe.ok) {
        haltOnFault(safe);
        return;
      }
      const mcu = getActiveMcu();
      if (!mcu) return;
      const net = buildNetlist();
      const pwmNet = net.find(mcuPinKey(mcu, pin));
      state.components.filter(c => c.type === 'servo').forEach(s => {
        if (net.find(`${s.id}:PWM`) === pwmNet) {
          if (wokwiElMap[s.id]) wokwiElMap[s.id].angle = Math.max(0, Math.min(180, Math.round(deg)));
        }
      });
    },
    mpuInit: () => {
      interactiveState.mpuInitialized = true;
    },
    mpuConnected: () => {
      const mpu = state.components.find(c => c.type === 'mpu6050');
      const mcu = getActiveMcu();
      if (!mpu || !mcu) return false;
      const spec = getMcuSpec(mcu);
      const net = buildNetlist();
      const ok = net.same(`${mcu.id}:${spec.sda}`, `${mpu.id}:SDA`) && net.same(`${mcu.id}:${spec.scl}`, `${mpu.id}:SCL`);
      if (wokwiElMap[mpu.id]) wokwiElMap[mpu.id].led1 = ok;
      return ok;
    },
    mpuRead: () => ({ ax: 120, ay: -45, az: 16384, gx: 0, gy: 0, gz: 0 }),
    onRuntimeError: () => {
      stopSimulation(true);
      updateStatusPill('Code Error — Check Serial Monitor', 'rose');
    }
  });

  function haltOnFault(safe) {
    runner.stop();
    stopSimClock();
    state.simStatus = 'fault';
    state.lastResult = safe;
    appendSerial(safe.reason, 'err');
    updateStatusPill(safe.badge, 'rose');
    runBtnEl.classList.remove('hidden');
    stopBtnEl.classList.add('hidden');
    if (safe.smokeTarget) {
      smokeBadgeEl.style.left = `${safe.smokeTarget.x - 10}px`;
      smokeBadgeEl.style.top = `${Math.max(4, safe.smokeTarget.y - 26)}px`;
      smokeBadgeEl.classList.remove('hidden');
    }
  }

  function syncHistoryButtons() {
    const uBtn = document.getElementById('wbUndoBtn');
    const rBtn = document.getElementById('wbRedoBtn');
    if (uBtn) uBtn.disabled = undoStack.length === 0;
    if (rBtn) rBtn.disabled = redoStack.length === 0;
  }

  function pushHistory() {
    undoStack.push({
      components: JSON.parse(JSON.stringify(state.components)),
      wires: JSON.parse(JSON.stringify(state.wires)),
      ubecVolt: state.ubecVolt
    });
    if (undoStack.length > 40) undoStack.shift();
    redoStack = [];
    syncHistoryButtons();
  }

  function restoreSnapshot(snap) {
    if (!snap) return;
    if (state.simStatus === 'running') stopSimulation();
    state.components = JSON.parse(JSON.stringify(snap.components));
    state.wires = JSON.parse(JSON.stringify(snap.wires));
    state.ubecVolt = snap.ubecVolt || 5.0;
    state.selectedPin = null;
    syncVoltButtons();
    renderAllComponents();
    requestAnimationFrame(() => { if (!disposed) syncAllPinsAndWires(); });
    syncHistoryButtons();
  }

  function undo() {
    if (!undoStack.length) return false;
    redoStack.push({
      components: JSON.parse(JSON.stringify(state.components)),
      wires: JSON.parse(JSON.stringify(state.wires)),
      ubecVolt: state.ubecVolt
    });
    restoreSnapshot(undoStack.pop());
    appendSerial('[BENCH] Undo', 'info');
    return true;
  }

  function redo() {
    if (!redoStack.length) return false;
    undoStack.push({
      components: JSON.parse(JSON.stringify(state.components)),
      wires: JSON.parse(JSON.stringify(state.wires)),
      ubecVolt: state.ubecVolt
    });
    restoreSnapshot(redoStack.pop());
    appendSerial('[BENCH] Redo', 'info');
    return true;
  }

  function getPinProbeReading(pinKey) {
    const net = buildNetlist();
    const targetNet = net.find(pinKey);
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    const pwr = state.components.find(c => c.type === 'power');
    const { gndNets } = getMcuNets(net, mcu);

    if (pwr && net.find(`${pwr.id}:UBEC_VOUT`) === targetNet) return `${state.ubecVolt.toFixed(1)}V (UBEC)`;
    if (pwr && net.find(`${pwr.id}:M360_5V`) === targetNet) return '5.0V (Logic)';
    if (gndNets.has(targetNet)) return '0.0V (GND)';
    if (mcu && mcuPinKey(mcu, '3V3') && net.find(mcuPinKey(mcu, '3V3')) === targetNet) return '3.3V (Regulated)';
    if (mcu && spec.vcc5 === '5V' && net.find(`${mcu.id}:5V`) === targetNet) return '5.0V (Regulated)';

    if (mcu) {
      for (const [pin, duty] of Object.entries(interactiveState.pwmAnalog)) {
        if (net.find(mcuPinKey(mcu, pin)) === targetNet) {
          return `PWM ${Math.round((duty / 255) * 100)}% (${duty}/255)`;
        }
      }
      for (const [pin, val] of Object.entries(interactiveState.gpioOut)) {
        if (net.find(mcuPinKey(mcu, pin)) === targetNet) {
          return val ? `HIGH (${spec.logicVolt})` : 'LOW (0.0V)';
        }
      }
      for (const [pin, freq] of Object.entries(interactiveState.toneFreq)) {
        if (freq > 0 && net.find(mcuPinKey(mcu, pin)) === targetNet) {
          return `TONE ${freq}Hz`;
        }
      }
    }

    const pot = state.components.find(c => c.type === 'pot' && net.find(`${c.id}:SIG`) === targetNet);
    if (pot) {
      const adc = Math.round(((pot.potValue !== undefined ? pot.potValue : 512) / 1023) * spec.analogMax);
      return `ADC ${adc}`;
    }

    const srv = state.components.find(c => c.type === 'servo' && net.find(`${c.id}:PWM`) === targetNet);
    if (srv && wokwiElMap[srv.id]) {
      return `PWM ${wokwiElMap[srv.id].angle}°`;
    }

    const us = state.components.find(c => c.type === 'ultrasonic' && net.find(`${c.id}:ECHO`) === targetNet);
    if (us) {
      return `Echo (${us.distCm ?? 42}cm)`;
    }

    return state.wires.some(w => w.from === pinKey || w.to === pinKey) ? 'Signal Active' : 'Floating';
  }

  function startSimClock() {
    if (simClockTimer) clearInterval(simClockTimer);
    simStartMs = performance.now();
    const el = document.getElementById('wbSimClock');
    if (el) el.textContent = '00:00.0s';
    simClockTimer = setInterval(() => {
      const secs = Math.max(0, (performance.now() - simStartMs) / 1000);
      const mins = Math.floor(secs / 60);
      const rem = (secs % 60).toFixed(1).padStart(4, '0');
      const clk = document.getElementById('wbSimClock');
      if (clk) clk.textContent = `${String(mins).padStart(2, '0')}:${rem}s`;
    }, 100);
  }

  function stopSimClock() {
    if (simClockTimer) {
      clearInterval(simClockTimer);
      simClockTimer = null;
    }
  }

  function exportProjectJson() {
    if (codeEditor) state.code = codeEditor.getValue();
    return JSON.stringify({
      version: 1,
      presetId: state.presetId,
      ubecVolt: state.ubecVolt,
      components: state.components,
      wires: state.wires,
      code: state.code
    }, null, 2);
  }

  function importProjectJson(jsonStr) {
    const data = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!data || !Array.isArray(data.components) || !Array.isArray(data.wires)) {
      throw new Error('Invalid .qsim.json project file');
    }
    pushHistory();
    if (state.simStatus === 'running') stopSimulation();
    state.ubecVolt = Number(data.ubecVolt) || 5.0;
    state.components = JSON.parse(JSON.stringify(data.components));
    state.wires = JSON.parse(JSON.stringify(data.wires));
    state.code = String(data.code || '');
    if (codeEditor) codeEditor.setValue(state.code);
    syncVoltButtons();
    renderAllComponents();
    requestAnimationFrame(() => { if (!disposed) syncAllPinsAndWires(); });
    appendSerial(`[PROJECT] Loaded ${state.components.length} parts, ${state.wires.length} wires`, 'ok');
    return true;
  }

  function runSimulation() {
    if (codeEditor) state.code = codeEditor.getValue();
    smokeBadgeEl.classList.add('hidden');

    const safe = checkElectricalSafety();
    if (!safe.ok) {
      haltOnFault(safe);
      return safe;
    }

    state.simStatus = 'running';
    state.lastResult = { status: 'running' };
    Object.keys(interactiveState.gpioOut).forEach(k => delete interactiveState.gpioOut[k]);
    Object.keys(interactiveState.pwmAnalog).forEach(k => delete interactiveState.pwmAnalog[k]);
    Object.keys(interactiveState.toneFreq).forEach(k => delete interactiveState.toneFreq[k]);
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    if (mcu && wokwiElMap[mcu.id]) wokwiElMap[mcu.id].ledPower = true;
    const mpu = state.components.find(c => c.type === 'mpu6050');
    if (mpu && wokwiElMap[mpu.id]) wokwiElMap[mpu.id].led1 = true;

    runBtnEl.classList.add('hidden');
    stopBtnEl.classList.remove('hidden');
    updateStatusPill(`Running ${spec.label} Sketch ✓`, 'emerald');
    startSimClock();
    appendSerial('--- Simulation Started ---', 'ok');
    runner.start(state.code);
    return { ok: true, status: 'running' };
  }

  function stopSimulation(keepBadge = false) {
    runner.stop();
    stopSimClock();
    state.simStatus = 'stopped';
    state.lastResult = { status: 'stopped' };
    Object.keys(interactiveState.gpioOut).forEach(k => delete interactiveState.gpioOut[k]);
    Object.keys(interactiveState.pwmAnalog).forEach(k => delete interactiveState.pwmAnalog[k]);
    Object.keys(interactiveState.toneFreq).forEach(k => delete interactiveState.toneFreq[k]);
    refreshDigitalOutputs(buildNetlist());
    state.components.filter(c => isMcuType(c.type)).forEach(m => {
      if (wokwiElMap[m.id]) {
        wokwiElMap[m.id].ledPower = false;
        wokwiElMap[m.id].led1 = false;
        wokwiElMap[m.id].led13 = false;
      }
    });
    const mpu = state.components.find(c => c.type === 'mpu6050');
    if (mpu && wokwiElMap[mpu.id]) wokwiElMap[mpu.id].led1 = false;
    state.components.filter(c => c.type === 'pca9685').forEach(p => {
      const led = document.getElementById(`wbPcaLed_${p.id}`);
      if (led) led.className = 'inline-block w-2 h-2 rounded-full bg-slate-600';
    });
    runBtnEl.classList.remove('hidden');
    stopBtnEl.classList.add('hidden');
    if (!keepBadge) updateStatusPill('Stopped', 'muted');
  }

  function addComponent(type, opts = {}) {
    const def = PART_MAP[type];
    if (!def) return null;
    pushHistory();
    const id = `${type}_${++nextCompSeq}`;
    const idx = state.components.length;
    const comp = {
      id,
      type,
      label: opts.label || `${def.label} #${nextCompSeq}`,
      x: opts.x !== undefined ? opts.x : 60 + ((idx * 55) % 720),
      y: opts.y !== undefined ? opts.y : 40 + ((idx * 42) % 420),
      scale: def.scale || 1,
      props: opts.props || {}
    };
    state.components.push(comp);
    state.selectedCompId = id;
    renderAllComponents();
    requestAnimationFrame(() => {
      if (!disposed) syncAllPinsAndWires();
    });
    appendSerial(`[BENCH] Added ${comp.label}`, 'info');
    return comp;
  }

  function removeComponent(compId) {
    const comp = state.components.find(c => c.id === compId);
    if (!comp) return false;
    pushHistory();
    if (state.simStatus === 'running') stopSimulation();
    state.components = state.components.filter(c => c.id !== compId);
    state.wires = state.wires.filter(w => !w.from.startsWith(compId + ':') && !w.to.startsWith(compId + ':'));
    if (state.selectedPin && state.selectedPin.startsWith(compId + ':')) state.selectedPin = null;
    if (state.selectedCompId === compId) state.selectedCompId = null;
    renderAllComponents();
    requestAnimationFrame(() => {
      if (!disposed) syncAllPinsAndWires();
    });
    appendSerial(`[BENCH] Removed ${comp.label}`, 'warn');
    return true;
  }

  function findFreeSlotXY(startX, startY, stepX = 0, stepY = 195) {
    let x = startX;
    let y = startY;
    for (let k = 0; k < 20; k++) {
      const overlaps = state.components.some(c => Math.abs(c.x - x) < 120 && Math.abs(c.y - y) < 85);
      if (!overlaps && x <= 1160 && y <= 660) return { x, y };
      x += stepX;
      y += stepY;
      if (y > 620) {
        y = startY;
        x += 260;
      }
      if (x > 1160) x = 40 + ((k * 60) % 900);
    }
    return { x: Math.min(1160, startX), y: Math.min(640, startY) };
  }

  function spawnPartDirect(type, opts = {}) {
    const def = PART_MAP[type];
    if (!def) return null;
    const id = `${type}_${++nextCompSeq}`;
    const pos = opts.x !== undefined && opts.y !== undefined ? { x: opts.x, y: opts.y } : findFreeSlotXY(390, 20);
    const comp = {
      id,
      type,
      label: opts.label || def.label,
      x: pos.x,
      y: pos.y,
      scale: def.scale || 1,
      props: opts.props || {}
    };
    state.components.push(comp);
    return comp;
  }

  function autoFixComponents() {
    const mcus = state.components.filter(c => isMcuType(c.type));
    const powers = state.components.filter(c => c.type === 'power');
    const caps = state.components.filter(c => c.type === 'cap');
    const pcas = state.components.filter(c => c.type === 'pca9685');
    const servos = state.components.filter(c => c.type === 'servo');
    const leds = state.components.filter(c => c.type === 'led');
    const rgbLeds = state.components.filter(c => c.type === 'rgb_led');
    const resistors = state.components.filter(c => c.type === 'resistor');

    const added = [];
    let fixedVoltage = false;

    const needsMcu = !mcus.length;
    const needsPower = (servos.length > 0 || pcas.length > 0) && !powers.length;
    const needsVoltFix = servos.length > 0 && state.ubecVolt >= 7.0;
    const needsCap = (servos.length >= 2 || pcas.length > 0) && !caps.length;
    const neededPcas = (servos.length >= 2 || pcas.length > 0) ? Math.max(1, Math.ceil(servos.length / 4)) : 0;
    const missingPcas = Math.max(0, neededPcas - pcas.length);
    const neededResistors = leds.length + rgbLeds.length * 3;
    const missingResistors = Math.max(0, neededResistors - resistors.length);

    if (!needsMcu && !needsPower && !needsVoltFix && !needsCap && missingPcas === 0 && missingResistors === 0) {
      appendSerial('[AUTO-FIX] All required components & voltages are already present!', 'ok');
      updateStatusPill('Parts OK ✓', 'emerald');
      return { added: [], fixedVoltage: false };
    }

    pushHistory();
    if (state.simStatus === 'running') stopSimulation();

    if (needsMcu) {
      const p = findFreeSlotXY(34, 178, 150, 0);
      added.push(spawnPartDirect('esp32', { label: 'ESP32 DevKit', ...p }).label);
    }
    if (needsPower) {
      const p = findFreeSlotXY(18, 18, 0, 140);
      added.push(spawnPartDirect('power', { label: '2S 18650 + UBEC', ...p }).label);
    }
    if (needsVoltFix) {
      state.ubecVolt = 5.0;
      fixedVoltage = true;
      syncVoltButtons();
    }
    if (needsCap) {
      const p = findFreeSlotXY(268, 112, 0, 110);
      added.push(spawnPartDirect('cap', { label: '1000µF Cap', ...p }).label);
    }
    for (let i = 0; i < missingPcas; i++) {
      const idx = pcas.length + i;
      const addr = '0x' + (0x40 + idx).toString(16);
      const p = findFreeSlotXY(392, 20 + idx * 195, 270, 195);
      added.push(spawnPartDirect('pca9685', {
        label: `PCA9685 #${idx + 1}`,
        props: { addr },
        ...p
      }).label + ` (${addr})`);
    }
    for (let i = 0; i < missingResistors; i++) {
      const p = findFreeSlotXY(290 + i * 95, 220, 95, 60);
      added.push(spawnPartDirect('resistor', {
        label: `220Ω Resistor #${resistors.length + i + 1}`,
        props: { value: '220' },
        ...p
      }).label);
    }

    tidyLayout(true);
    const summary = [
      added.length ? `Added: ${added.join(', ')}` : null,
      fixedVoltage ? 'Set UBEC to safe 5.0V' : null
    ].filter(Boolean).join(' · ');
    appendSerial(`[AUTO-FIX] ${summary}`, 'ok');
    updateStatusPill(`Auto-Fixed (${added.length} added)`, 'amber');
    return { added, fixedVoltage };
  }

  function tidyLayout(skipHistory = false) {
    if (!skipHistory) pushHistory();

    const powers = state.components.filter(c => c.type === 'power');
    const mcus = state.components.filter(c => isMcuType(c.type));
    const switches = state.components.filter(c => c.type === 'switch');
    const caps = state.components.filter(c => c.type === 'cap');
    const mpus = state.components.filter(c => c.type === 'mpu6050');
    const pcas = state.components.filter(c => c.type === 'pca9685');
    const servos = state.components.filter(c => c.type === 'servo');
    const leds = state.components.filter(c => c.type === 'led');
    const rgbLeds = state.components.filter(c => c.type === 'rgb_led');
    const lcds = state.components.filter(c => c.type === 'lcd1602');
    const ultrasonics = state.components.filter(c => c.type === 'ultrasonic');
    const dhts = state.components.filter(c => c.type === 'dht22');
    const pirs = state.components.filter(c => c.type === 'pir');
    const joysticks = state.components.filter(c => c.type === 'joystick');
    const resistors = [...state.components.filter(c => c.type === 'resistor')];
    const buttons = state.components.filter(c => c.type === 'button');
    const pots = state.components.filter(c => c.type === 'pot');
    const buzzers = state.components.filter(c => c.type === 'buzzer');

    // Zone 1: Power & MCU
    powers.forEach((c, i) => { c.x = 24; c.y = 20 + i * 135; });
    const mcuStartY = powers.length ? 20 + powers.length * 145 : 30;
    mcus.forEach((c, i) => { c.x = 24 + i * 240; c.y = mcuStartY; });

    // Zone 2: Support Modules (Switches, Capacitors, IMUs)
    let supY = 24;
    switches.forEach(c => { c.x = 272; c.y = supY; supY += 85; });
    caps.forEach(c => { c.x = 272; c.y = supY; supY += 105; });
    mpus.forEach(c => { c.x = 264; c.y = supY; supY += 120; });

    // Zone 3: PCA9685 Drivers (up to 4 stacked cleanly per column)
    pcas.forEach((c, i) => {
      const col = Math.floor(i / 4);
      const row = i % 4;
      c.x = 415 + col * 270;
      c.y = 20 + row * 195;
    });

    // Zone 4: Servos (columns of 5 aligned right of Drivers)
    const pcaCols = pcas.length > 0 ? Math.ceil(pcas.length / 4) : 0;
    const servoStartX = pcas.length > 0 ? 415 + pcaCols * 285 : 415;
    servos.forEach((c, i) => {
      const col = Math.floor(i / 5);
      const row = i % 5;
      c.x = servoStartX + col * 225;
      c.y = 20 + row * 150;
    });

    // Zone 5: Peripherals (LEDs paired with Resistors, Buttons, Pots, Buzzers)
    const servoCols = servos.length > 0 ? Math.ceil(servos.length / 5) : 0;
    let perX = servos.length > 0 ? servoStartX + servoCols * 230 : (pcas.length > 0 ? 415 + pcaCols * 285 : 415);
    let perY = 24;
    const advancePer = (h) => {
      perY += h;
      if (perY > 650) {
        perY = 24;
        perX += 195;
      }
    };

    leds.forEach(led => {
      const res = resistors.shift();
      if (res) {
        res.x = perX;
        res.y = perY + 18;
        led.x = perX + 105;
        led.y = perY;
      } else {
        led.x = perX;
        led.y = perY;
      }
      advancePer(105);
    });
    rgbLeds.forEach(rgb => {
      const rSet = [resistors.shift(), resistors.shift(), resistors.shift()].filter(Boolean);
      rSet.forEach((res, idx) => {
        res.x = perX;
        res.y = perY + idx * 36;
      });
      rgb.x = rSet.length ? perX + 108 : perX;
      rgb.y = perY + 12;
      advancePer(Math.max(115, rSet.length * 38));
    });
    lcds.forEach(lcd => {
      lcd.x = perX;
      lcd.y = perY;
      advancePer(170);
    });
    ultrasonics.forEach(us => {
      us.x = perX;
      us.y = perY;
      advancePer(145);
    });
    dhts.forEach(dht => {
      dht.x = perX;
      dht.y = perY;
      advancePer(175);
    });
    pirs.forEach(pir => {
      pir.x = perX;
      pir.y = perY;
      advancePer(140);
    });
    joysticks.forEach(joy => {
      joy.x = perX;
      joy.y = perY;
      advancePer(165);
    });
    resistors.forEach(res => {
      res.x = perX;
      res.y = perY;
      advancePer(70);
    });
    buttons.forEach(btn => {
      btn.x = perX;
      btn.y = perY;
      advancePer(95);
    });
    pots.forEach(pot => {
      pot.x = perX;
      pot.y = perY;
      advancePer(115);
    });
    buzzers.forEach(buz => {
      buz.x = perX;
      buz.y = perY;
      advancePer(120);
    });

    renderAllComponents();
    userCustomZoom = false;
    requestAnimationFrame(() => {
      if (!disposed) {
        syncAllPinsAndWires();
        fitCanvasToViewport();
      }
    });
    if (!skipHistory) appendSerial('[BENCH] Auto-arranged components into clean zones', 'info');
  }

  function autoWireCircuit() {
    const mcu = getActiveMcu();
    if (!mcu) {
      appendSerial('⚠ [AUTO-WIRE] No microcontroller found — add an ESP32/Nano/Uno/Mega or click Auto-Fix Parts first.', 'warn');
      updateStatusPill('Auto-Wire Needs MCU', 'amber');
      return { wireCount: 0, warnings: ['Missing MCU'] };
    }
    const spec = getMcuSpec(mcu);
    const vccLogicKey = `${mcu.id}:${spec.vccLogic}`;
    const gndKey = `${mcu.id}:${spec.gnds[0]}`;
    const gndAltKey = `${mcu.id}:${spec.gnds[1] || spec.gnds[0]}`;
    const sdaKey = `${mcu.id}:${spec.sda}`;
    const sclKey = `${mcu.id}:${spec.scl}`;

    pushHistory();
    if (state.simStatus === 'running') stopSimulation();

    const power = state.components.find(c => c.type === 'power');
    const caps = state.components.filter(c => c.type === 'cap');
    const pcas = state.components.filter(c => c.type === 'pca9685');
    const mpus = state.components.filter(c => c.type === 'mpu6050');
    const servos = state.components.filter(c => c.type === 'servo');
    const leds = state.components.filter(c => c.type === 'led');
    const rgbLeds = state.components.filter(c => c.type === 'rgb_led');
    const lcds = state.components.filter(c => c.type === 'lcd1602');
    const ultrasonics = state.components.filter(c => c.type === 'ultrasonic');
    const dhts = state.components.filter(c => c.type === 'dht22');
    const pirs = state.components.filter(c => c.type === 'pir');
    const joysticks = state.components.filter(c => c.type === 'joystick');
    const resistors = [...state.components.filter(c => c.type === 'resistor')];
    const buttons = state.components.filter(c => c.type === 'button');
    const pots = state.components.filter(c => c.type === 'pot');
    const buzzers = state.components.filter(c => c.type === 'buzzer');

    const newWires = [];
    const wireSet = new Set();
    const warnings = [];
    const addW = (from, to) => {
      if (!from || !to || from === to) return;
      const k = from < to ? `${from}|${to}` : `${to}|${from}`;
      if (wireSet.has(k)) return;
      wireSet.add(k);
      newWires.push({ id: 'aw_' + (++nextWireSeq), from, to, color: inferWireColor(from, to) });
    };

    const usedGpios = new Set();
    if (pcas.length || mpus.length || lcds.length) {
      usedGpios.add(spec.sda);
      usedGpios.add(spec.scl);
    }
    const allocPin = (candidates) => {
      for (const p of candidates) {
        if (!usedGpios.has(p) && pinCoords[`${mcu.id}:${p}`]) {
          usedGpios.add(p);
          return p;
        }
      }
      return candidates.find(p => pinCoords[`${mcu.id}:${p}`]) || candidates[0];
    };

    if (power) {
      addW(`${power.id}:M360_5V`, `${mcu.id}:${spec.vin}`);
      addW(`${power.id}:GND`, gndAltKey);
      caps.forEach(cap => {
        addW(`${power.id}:UBEC_VOUT`, `${cap.id}:POS`);
        addW(`${power.id}:GND`, `${cap.id}:NEG`);
      });
    } else if (caps.length) {
      warnings.push('No Power/UBEC found to power Capacitor rail');
    }

    pcas.forEach(pca => {
      addW(vccLogicKey, `${pca.id}:VCC`);
      addW(gndKey, `${pca.id}:GND`);
      addW(sdaKey, `${pca.id}:SDA`);
      addW(sclKey, `${pca.id}:SCL`);
      if (power) {
        addW(`${power.id}:UBEC_VOUT`, `${pca.id}:V+`);
        addW(`${power.id}:GND`, `${pca.id}:GND_PWR`);
      }
    });

    mpus.forEach(mpu => {
      addW(vccLogicKey, `${mpu.id}:VCC`);
      addW(gndKey, `${mpu.id}:GND`);
      addW(sdaKey, `${mpu.id}:SDA`);
      addW(sclKey, `${mpu.id}:SCL`);
    });

    lcds.forEach(lcd => {
      addW(vccLogicKey, `${lcd.id}:VCC`);
      addW(gndKey, `${lcd.id}:GND`);
      addW(sdaKey, `${lcd.id}:SDA`);
      addW(sclKey, `${lcd.id}:SCL`);
    });

    servos.forEach((srv, idx) => {
      const pcaIdx = Math.floor(idx / 4);
      const ch = idx % 4;
      if (pcaIdx < pcas.length) {
        const pca = pcas[pcaIdx];
        addW(`${pca.id}:CH${ch}_PWM`, `${srv.id}:PWM`);
        addW(`${pca.id}:CH${ch}_V+`, `${srv.id}:V+`);
        addW(`${pca.id}:CH${ch}_GND`, `${srv.id}:GND`);
      } else {
        const gpio = allocPin(spec.pwmPool);
        addW(`${mcu.id}:${gpio}`, `${srv.id}:PWM`);
        if (power) {
          addW(`${power.id}:UBEC_VOUT`, `${srv.id}:V+`);
          addW(`${power.id}:GND`, `${srv.id}:GND`);
        } else {
          warnings.push(`Servo ${srv.label} has no UBEC power — run Auto-Fix Parts`);
        }
        if (idx === pcas.length * 4) {
          warnings.push(`Exceeded PCA9685 capacity (${pcas.length * 4}ch) — overflow routed to ${spec.label} PWM; run Auto-Fix Parts to add PCA9685`);
        }
      }
    });

    leds.forEach(led => {
      const gpio = allocPin(spec.gpioPool);
      const res = resistors.shift();
      if (res) {
        addW(`${mcu.id}:${gpio}`, `${res.id}:1`);
        addW(`${res.id}:2`, `${led.id}:A`);
      } else {
        addW(`${mcu.id}:${gpio}`, `${led.id}:A`);
        warnings.push(`LED ${led.label} wired without series resistor (run Auto-Fix Parts)`);
      }
      addW(`${led.id}:C`, gndKey);
    });

    rgbLeds.forEach(rgb => {
      ['R', 'G', 'B'].forEach(chPin => {
        const gpio = allocPin(spec.pwmPool);
        const res = resistors.shift();
        if (res) {
          addW(`${mcu.id}:${gpio}`, `${res.id}:1`);
          addW(`${res.id}:2`, `${rgb.id}:${chPin}`);
        } else {
          addW(`${mcu.id}:${gpio}`, `${rgb.id}:${chPin}`);
          warnings.push(`RGB LED ${rgb.label} channel ${chPin} wired without resistor (run Auto-Fix Parts)`);
        }
      });
      addW(`${rgb.id}:COM`, gndKey);
    });

    ultrasonics.forEach(us => {
      const trig = allocPin(spec.gpioPool);
      const echo = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${us.id}:VCC`);
      addW(gndKey, `${us.id}:GND`);
      addW(`${mcu.id}:${trig}`, `${us.id}:TRIG`);
      addW(`${mcu.id}:${echo}`, `${us.id}:ECHO`);
    });

    dhts.forEach(dht => {
      const pin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${dht.id}:VCC`);
      addW(gndKey, `${dht.id}:GND`);
      addW(`${mcu.id}:${pin}`, `${dht.id}:SDA`);
    });

    pirs.forEach(pir => {
      const pin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${pir.id}:VCC`);
      addW(gndKey, `${pir.id}:GND`);
      addW(`${mcu.id}:${pin}`, `${pir.id}:OUT`);
    });

    buttons.forEach(btn => {
      const gpio = allocPin(spec.gpioPool);
      addW(`${mcu.id}:${gpio}`, `${btn.id}:1.l`);
      addW(`${btn.id}:2.r`, gndKey);
    });

    pots.forEach(pot => {
      const adcPin = allocPin(spec.adcPool);
      addW(vccLogicKey, `${pot.id}:VCC`);
      addW(gndKey, `${pot.id}:GND`);
      addW(`${pot.id}:SIG`, `${mcu.id}:${adcPin}`);
    });

    joysticks.forEach(joy => {
      const xPin = allocPin(spec.adcPool);
      const yPin = allocPin(spec.adcPool);
      const selPin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${joy.id}:VCC`);
      addW(gndKey, `${joy.id}:GND`);
      addW(`${joy.id}:HORZ`, `${mcu.id}:${xPin}`);
      addW(`${joy.id}:VERT`, `${mcu.id}:${yPin}`);
      addW(`${joy.id}:SEL`, `${mcu.id}:${selPin}`);
    });

    buzzers.forEach(buz => {
      const gpio = allocPin(spec.gpioPool);
      addW(`${mcu.id}:${gpio}`, `${buz.id}:1`);
      addW(`${buz.id}:2`, gndKey);
    });

    state.wires = newWires;
    state.selectedPin = null;
    syncAllPinsAndWires();

    warnings.forEach(w => appendSerial(`⚠ [AUTO-WIRE] ${w}`, 'warn'));
    appendSerial(`[AUTO-WIRE] Routed ${newWires.length} wires across ${state.components.length} components (${spec.label})`, warnings.length ? 'warn' : 'ok');
    updateStatusPill(`Auto-Wired (${newWires.length} wires)`, warnings.length ? 'amber' : 'emerald');
    return { wireCount: newWires.length, warnings };
  }

  function loadPreset(presetKey) {
    const preset = CIRCUIT_PRESETS[presetKey];
    if (!preset) return;
    stopSimulation();
    smokeBadgeEl.classList.add('hidden');
    state.presetId = presetKey;
    state.ubecVolt = preset.ubecVolt || 5.0;
    state.components = JSON.parse(JSON.stringify(preset.components));
    state.wires = preset.wires.map(([from, to], i) => ({
      id: 'pre_' + (i + 1),
      from,
      to,
      color: inferWireColor(from, to)
    }));
    state.selectedPin = null;
    state.code = preset.code;
    if (codeEditor) codeEditor.setValue(state.code);
    presetSelectEl.value = presetKey;
    syncVoltButtons();
    renderAllComponents();
    requestAnimationFrame(() => {
      if (disposed) return;
      syncAllPinsAndWires();
      setTimeout(() => { if (!disposed) syncAllPinsAndWires(); }, 80);
    });
    appendSerial(`[PRESET] Loaded "${preset.label}" (${state.components.length} parts, ${state.wires.length} wires)`, 'info');
  }

  function syncVoltButtons() {
    hostEl.querySelectorAll('[data-wb-volt]').forEach(b => {
      const act = Number(b.dataset.wbVolt) === state.ubecVolt;
      b.className = `px-2 py-0.5 text-[10px] transition ${act ? 'bg-sky-500/25 text-white font-semibold' : 'text-lab-muted hover:text-white'}`;
    });
  }

  function setUbecVolt(v) {
    state.ubecVolt = Number(v);
    syncVoltButtons();
    renderAllComponents();
    requestAnimationFrame(() => { if (!disposed) syncAllPinsAndWires(); });
    if (state.simStatus === 'running') {
      const safe = checkElectricalSafety();
      if (!safe.ok) haltOnFault(safe);
    }
  }

  function setCode(newCode) {
    state.code = String(newCode ?? '');
    if (codeEditor) codeEditor.setValue(state.code);
  }

  function clearWires() {
    state.wires = [];
    state.selectedPin = null;
    syncAllPinsAndWires();
    appendSerial('[BENCH] Cleared all wires.', 'warn');
  }

  // Mount CodeMirror 6 editor
  const editorMount = document.getElementById('wbCodeEditorMount');
  if (window.QuadrupedCodeEditor && typeof window.QuadrupedCodeEditor.createCppEditor === 'function') {
    codeEditor = window.QuadrupedCodeEditor.createCppEditor(editorMount, {
      doc: state.code,
      onChange: (val) => { state.code = val; }
    });
  } else {
    editorMount.innerHTML = `<textarea id="wbFallbackTa" class="w-full h-72 bg-[#090d14] text-lab-fg font-mono text-xs p-3 focus:outline-none">${state.code}</textarea>`;
    const ta = document.getElementById('wbFallbackTa');
    ta.addEventListener('input', () => { state.code = ta.value; });
    codeEditor = {
      getValue: () => ta.value,
      setValue: (v) => { ta.value = v; },
      dispose: () => {}
    };
  }

  function setCodeFontSize(px) {
    codeFontPx = Math.max(10, Math.min(20, Number(px) || 12));
    const mount = document.getElementById('wbCodeEditorMount');
    if (mount) {
      const cm = mount.querySelector('.cm-editor');
      const ta = mount.querySelector('textarea');
      if (cm) cm.style.fontSize = `${codeFontPx}px`;
      if (ta) ta.style.fontSize = `${codeFontPx}px`;
    }
    return codeFontPx;
  }

  // Bind UI handlers
  runBtnEl.addEventListener('click', runSimulation);
  stopBtnEl.addEventListener('click', () => stopSimulation(false));
  presetSelectEl.addEventListener('change', e => loadPreset(e.target.value));
  document.getElementById('wbCodeZoomOutBtn').addEventListener('click', () => setCodeFontSize(codeFontPx - 1));
  document.getElementById('wbCodeZoomInBtn').addEventListener('click', () => setCodeFontSize(codeFontPx + 1));
  document.getElementById('wbAddBtn').addEventListener('click', () => {
    addComponent(document.getElementById('wbAddTypeSelect').value);
  });
  hostEl.querySelectorAll('[data-wb-quickadd]').forEach(b => b.addEventListener('click', () => addComponent(b.dataset.wbQuickadd)));
  document.getElementById('wbAutoFixBtn').addEventListener('click', autoFixComponents);
  document.getElementById('wbAutoWireBtn').addEventListener('click', autoWireCircuit);
  document.getElementById('wbUndoBtn').addEventListener('click', undo);
  document.getElementById('wbRedoBtn').addEventListener('click', redo);
  document.getElementById('wbSaveProjBtn').addEventListener('click', () => {
    const json = exportProjectJson();
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.downloadFile === 'function') {
      window.quadrupedAppBridge.downloadFile('quadruped_sim.qsim.json', json);
    }
  });
  document.getElementById('wbLoadProjBtn').addEventListener('click', () => {
    document.getElementById('wbLoadProjInput').click();
  });
  document.getElementById('wbLoadProjInput').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      importProjectJson(text);
    } catch (err) {
      appendSerial(`!! [LOAD ERROR] ${err.message}`, 'err');
    }
    e.target.value = '';
  });
  document.getElementById('wbClearWiresBtn').addEventListener('click', () => {
    pushHistory();
    clearWires();
  });
  hostEl.querySelectorAll('[data-wb-volt]').forEach(b => b.addEventListener('click', () => setUbecVolt(b.dataset.wbVolt)));
  hostEl.querySelectorAll('[data-wb-color]').forEach(b => b.addEventListener('click', () => {
    state.wireColorMode = b.dataset.wbColor;
    hostEl.querySelectorAll('[data-wb-color]').forEach(x => {
      const act = x.dataset.wbColor === state.wireColorMode;
      x.className = `px-2 py-0.5 rounded border text-[10px] ${act ? 'border-lab-accent text-white bg-sky-500/20' : 'border-lab-border text-lab-muted bg-lab-surface hover:text-white'}`;
    });
  }));
  document.getElementById('wbClearSerialBtn').addEventListener('click', () => {
    state.serialLines = [];
    serialLogEl.innerHTML = '';
  });
  const sendSerial = () => {
    const inp = document.getElementById('wbSerialInput');
    if (!inp.value) return;
    state.serialRxBuffer += inp.value + '\n';
    appendSerial(`> ${inp.value}`, 'info');
    inp.value = '';
  };
  document.getElementById('wbSerialSendBtn').addEventListener('click', sendSerial);
  document.getElementById('wbSerialInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') sendSerial();
  });

  function applyCanvasTransform() {
    if (!canvasEl) return;
    canvasEl.style.transform = `translate(${panX}px, ${panY}px) scale(${canvasScale})`;
    const zEl = document.getElementById('wbZoomPct');
    if (zEl) zEl.textContent = `${Math.round(canvasScale * 100)}%`;
  }

  function setZoom(nextScale, anchorClientX, anchorClientY) {
    const clamped = Math.max(0.4, Math.min(2.5, Number(nextScale) || 1));
    if (anchorClientX !== undefined && anchorClientY !== undefined && canvasViewportEl) {
      const vpRect = canvasViewportEl.getBoundingClientRect();
      const vx = anchorClientX - vpRect.left;
      const vy = anchorClientY - vpRect.top;
      const lx = (vx - panX) / canvasScale;
      const ly = (vy - panY) / canvasScale;
      canvasScale = clamped;
      panX = Math.round(vx - lx * canvasScale);
      panY = Math.round(vy - ly * canvasScale);
    } else {
      canvasScale = clamped;
    }
    applyCanvasTransform();
    syncAllPinsAndWires();
    return canvasScale;
  }

  function fitCanvasToViewport() {
    if (!canvasViewportEl || !canvasEl) return 1;
    const vw = canvasViewportEl.clientWidth;
    const vh = canvasViewportEl.clientHeight;
    if (vw <= 0 || vh <= 0) return 1;
    let maxRight = 920;
    let maxBottom = 510;
    state.components.forEach(c => {
      const wEst = (c.type === 'pca9685' || c.type === 'power' || c.type === 'arduino_mega' || c.type === 'lcd1602') ? 290 : (c.type === 'arduino_uno' ? 260 : 210);
      const hEst = (c.type === 'esp32' || c.type === 'arduino_mega') ? 290 : (c.type === 'arduino_nano' || c.type === 'arduino_uno' || c.type === 'pca9685') ? 210 : 165;
      if (c.x + wEst > maxRight) maxRight = c.x + wEst;
      if (c.y + hEst > maxBottom) maxBottom = c.y + hEst;
    });
    const contentW = Math.min(1400, maxRight + 24);
    const contentH = Math.min(820, maxBottom + 24);
    canvasScale = Math.max(0.38, Math.min(1.5, Math.min(vw / contentW, vh / contentH)));
    panX = 0;
    panY = 0;
    applyCanvasTransform();
    syncAllPinsAndWires();
    return canvasScale;
  }

  const vpObserver = new ResizeObserver(() => {
    if (!userCustomZoom) fitCanvasToViewport();
  });
  if (canvasViewportEl) {
    vpObserver.observe(canvasViewportEl);
    canvasViewportEl.addEventListener('wheel', e => {
      e.preventDefault();
      userCustomZoom = true;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setZoom(canvasScale * factor, e.clientX, e.clientY);
    }, { passive: false });

    let panning = null;
    canvasViewportEl.addEventListener('pointerdown', e => {
      const isInteractive = e.target.closest('[data-wb-comp],[data-wb-pin],button,svg g');
      if (e.button !== 1 && isInteractive) return;
      panning = { startX: e.clientX, startY: e.clientY, origPanX: panX, origPanY: panY };
      canvasViewportEl.classList.add('cursor-grabbing');
      canvasViewportEl.setPointerCapture(e.pointerId);
    });
    canvasViewportEl.addEventListener('pointermove', e => {
      if (!panning) return;
      userCustomZoom = true;
      panX = panning.origPanX + (e.clientX - panning.startX);
      panY = panning.origPanY + (e.clientY - panning.startY);
      applyCanvasTransform();
    });
    const endPan = () => {
      panning = null;
      canvasViewportEl.classList.remove('cursor-grabbing');
    };
    canvasViewportEl.addEventListener('pointerup', endPan);
    canvasViewportEl.addEventListener('pointercancel', endPan);
  }

  document.getElementById('wbZoomInBtn').addEventListener('click', () => {
    userCustomZoom = true;
    setZoom(canvasScale * 1.15);
  });
  document.getElementById('wbZoomOutBtn').addEventListener('click', () => {
    userCustomZoom = true;
    setZoom(canvasScale / 1.15);
  });
  document.getElementById('wbZoomFitBtn').addEventListener('click', () => {
    userCustomZoom = false;
    fitCanvasToViewport();
  });
  document.getElementById('wbZoom100Btn').addEventListener('click', () => {
    userCustomZoom = true;
    panX = 0;
    panY = 0;
    setZoom(1);
  });
  document.getElementById('wbTidyBtn').addEventListener('click', () => tidyLayout(false));
  document.getElementById('wbSnapBtn').addEventListener('click', e => {
    gridSnap = !gridSnap;
    e.target.textContent = `Snap: ${gridSnap ? 'ON' : 'OFF'}`;
    e.target.className = `px-1.5 py-0.5 rounded ${gridSnap ? 'bg-sky-500/20 text-sky-300' : 'bg-white/5 text-slate-400'}`;
  });

  function onBenchKeyDown(e) {
    const tag = document.activeElement && document.activeElement.tagName;
    const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (document.activeElement && document.activeElement.closest('.cm-editor'));
    if (e.key === 'Escape') {
      if (state.selectedPin || state.selectedCompId) {
        state.selectedPin = null;
        state.selectedCompId = null;
        renderAllComponents();
        syncAllPinsAndWires();
      }
      return;
    }
    if (inInput) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedCompId) {
      e.preventDefault();
      removeComponent(state.selectedCompId);
    }
  }
  window.addEventListener('keydown', onBenchKeyDown);

  canvasEl.addEventListener('pointermove', e => {
    if (!state.selectedPin) return;
    const rect = canvasEl.getBoundingClientRect();
    pointerXY = {
      x: (e.clientX - rect.left) / (canvasScale || 1),
      y: (e.clientY - rect.top) / (canvasScale || 1)
    };
    renderWiresSvg();
  });
  canvasEl.addEventListener('click', () => {
    if (state.selectedPin) {
      state.selectedPin = null;
      renderPinHotspots();
      renderWiresSvg();
    }
  });

  loadPreset('quadruped');
  syncHistoryButtons();
  requestAnimationFrame(() => fitCanvasToViewport());

  const api = {
    getState: () => state,
    getCanvasScale: () => canvasScale,
    getPan: () => ({ x: panX, y: panY }),
    setZoom,
    zoomIn: () => { userCustomZoom = true; return setZoom(canvasScale * 1.15); },
    zoomOut: () => { userCustomZoom = true; return setZoom(canvasScale / 1.15); },
    fitCanvasToViewport,
    setCodeFontSize,
    getPinProbeReading,
    autoFixComponents,
    autoWireCircuit,
    tidyLayout,
    undo,
    redo,
    exportProjectJson,
    importProjectJson,
    addComponent,
    removeComponent,
    loadPreset,
    setCode,
    getCode: () => (codeEditor ? codeEditor.getValue() : state.code),
    runSimulation,
    stopSimulation,
    setUbecVolt,
    clearWires,
    dispose() {
      disposed = true;
      stopSimClock();
      vpObserver.disconnect();
      window.removeEventListener('keydown', onBenchKeyDown);
      runner.stop();
      if (codeEditor) codeEditor.dispose();
      delete window.quadrupedWokwiBenchApi;
    }
  };
  window.quadrupedWokwiBenchApi = api;
  return api;
}
