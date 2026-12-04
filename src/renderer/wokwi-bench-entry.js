import '@wokwi/elements';
import { createArduinoRunner } from './wokwi-sim-engine.js';
import {
  generateStarterCode,
  estimatePowerBudget,
  estimateComponentThermals,
  generateBomMarkdown,
  exportCircuitSvg,
  createInstrumentsController
} from './wokwi-bench-tools.js';
import {
  COMPONENT_GUIDES,
  FAULT_COACH_GUIDES,
  explainArduinoSketch
} from './wokwi-learn-data.js';
import {
  EXTRA_ROBOTICS_PRESETS,
  runElectricalRuleCheck,
  PART_SPEC_BADGES,
  getPartThumbnailSvg
} from './wokwi-erc-presets.js';

const WIRE_PALETTE = [
  { id: 'auto', label: 'Auto', color: null },
  { id: 'red', label: 'Red (V+)', color: '#ef4444' },
  { id: 'black', label: 'Black (GND)', color: '#334155' },
  { id: 'yellow', label: 'Yellow (SDA)', color: '#facc15' },
  { id: 'green', label: 'Green (SCL)', color: '#22c55e' },
  { id: 'blue', label: 'Blue (3V3)', color: '#38bdf8' },
  { id: 'orange', label: 'Orange (PWM)', color: '#f97316' }
];

const LAYER_DEFS = [
  { id: 'mcu', label: 'MCU', color: '#38bdf8' },
  { id: 'motors', label: 'Motors', color: '#f97316' },
  { id: 'sensors', label: 'Sensors', color: '#c084fc' },
  { id: 'displays', label: 'Displays', color: '#4ade80' },
  { id: 'power', label: 'Power', color: '#facc15' },
  { id: 'wires', label: 'Wires', color: '#94a3b8' },
  { id: 'pins', label: 'Pins', color: '#e2e8f0' }
];

const PART_CATALOG = [
  // Microcontrollers
  { type: 'esp32', category: 'Microcontrollers', layer: 'mcu', label: 'ESP32 DevKit V1', tag: 'wokwi-esp32-devkit-v1', scale: 1.22, keywords: 'esp32 wifi bluetooth mcu devkit espressif' },
  { type: 'arduino_nano', category: 'Microcontrollers', layer: 'mcu', label: 'Arduino Nano', tag: 'wokwi-arduino-nano', scale: 1.22, keywords: 'nano atmega328p avr arduino mcu' },
  { type: 'arduino_uno', category: 'Microcontrollers', layer: 'mcu', label: 'Arduino Uno', tag: 'wokwi-arduino-uno', scale: 0.9, keywords: 'uno atmega328p avr arduino mcu' },
  { type: 'arduino_mega', category: 'Microcontrollers', layer: 'mcu', label: 'Arduino Mega 2560', tag: 'wokwi-arduino-mega', scale: 0.78, keywords: 'mega 2560 avr arduino mcu' },
  { type: 'nano_rp2040', category: 'Microcontrollers', layer: 'mcu', label: 'Nano RP2040 Connect', tag: 'wokwi-nano-rp2040-connect', scale: 1.22, keywords: 'rp2040 pico nano wifi imu arduino mcu' },
  // Motors & Drivers
  { type: 'pca9685', category: 'Motors & Drivers', layer: 'motors', label: 'PCA9685 16-Ch PWM', custom: true, scale: 1, keywords: 'pca9685 pwm servo driver i2c 16 channel motor' },
  { type: 'servo', category: 'Motors & Drivers', layer: 'motors', label: 'MG90S Micro Servo (9g)', tag: 'wokwi-servo', scale: 1.05, keywords: 'servo motor mg90s metal gear micro actuator pwm' },
  { type: 'servo_mg996r', category: 'Motors & Drivers', layer: 'motors', label: 'MG996R High-Torque Servo (11kg)', tag: 'wokwi-servo', scale: 1.36, keywords: 'servo motor mg996r mg995 high torque standard robot arm leg pwm' },
  { type: 'servo_ds3218', category: 'Motors & Drivers', layer: 'motors', label: 'DS3218 20kg Digital Servo', tag: 'wokwi-servo', scale: 1.44, keywords: 'servo motor ds3218 20kg waterproof digital metal robot dog pwm' },
  { type: 'servo_sg90', category: 'Motors & Drivers', layer: 'motors', label: 'SG90 9g Micro Servo', tag: 'wokwi-servo', scale: 0.95, keywords: 'servo motor sg90 nylon gear 9g mini pwm' },
  { type: 'servo_360', category: 'Motors & Drivers', layer: 'motors', label: 'FS90R 360° Continuous Servo', tag: 'wokwi-servo', scale: 1.05, keywords: 'servo 360 continuous rotation wheel fs90r motor pwm' },
  { type: 'dc_motor', category: 'Motors & Drivers', layer: 'motors', label: 'DC Geared Motor (TT / 12V)', custom: true, scale: 1, keywords: 'dc motor geared tt yellow 12v wheel brushed' },
  { type: 'l298n', category: 'Motors & Drivers', layer: 'motors', label: 'L298N Dual H-Bridge Driver', custom: true, scale: 1, keywords: 'l298n h-bridge motor driver dc dual 12v 5v' },
  { type: 'tb6612', category: 'Motors & Drivers', layer: 'motors', label: 'TB6612FNG Dual MOSFET Driver', custom: true, scale: 1, keywords: 'tb6612 tb6612fng mosfet motor driver efficient h-bridge' },
  { type: 'stepper', category: 'Motors & Drivers', layer: 'motors', label: 'Stepper Motor (NEMA17)', tag: 'wokwi-stepper-motor', scale: 0.9, keywords: 'stepper motor nema17 bipolar coil a4988' },
  { type: 'a4988', category: 'Motors & Drivers', layer: 'motors', label: 'A4988 Stepper Driver', custom: true, scale: 1, keywords: 'a4988 drv8825 stepper motor driver step dir pololu' },
  { type: 'gyro_stabilizer', category: 'Motors & Drivers', layer: 'motors', label: 'Active Gyro Stabilizer (CMG)', custom: true, scale: 1, keywords: 'gyro stabilizer cmg flywheel reaction wheel tilt balance pwm' },
  { type: 'relay', category: 'Motors & Drivers', layer: 'motors', label: 'Relay Module (5V)', tag: 'wokwi-ks2e-m-dc5', scale: 1.0, keywords: 'relay coil switch actuator motor' },
  // Power & Passives
  { type: 'breadboard', category: 'Power & Passives', layer: 'power', label: 'Half Breadboard', custom: true, scale: 1, keywords: 'breadboard protoboard rails strips solderless' },
  { type: 'power', category: 'Power & Passives', layer: 'power', label: '2S 18650 + UBEC', custom: true, scale: 1, keywords: 'battery 18650 ubec power 5v 6v regulator' },
  { type: 'lipo_3s', category: 'Power & Passives', layer: 'power', label: '3S LiPo Battery Pack (11.1V)', custom: true, scale: 1, keywords: 'lipo 3s 11.1v 12.6v battery xt60 high current power' },
  { type: 'bms_2s', category: 'Power & Passives', layer: 'power', label: '2S 18650 BMS Protection (8A)', custom: true, scale: 1, keywords: 'bms 2s 18650 protection battery balance lipo liion' },
  { type: 'dual_ubec', category: 'Power & Passives', layer: 'power', label: 'Secondary 8A UBEC Rail', custom: true, scale: 1, keywords: 'ubec dual secondary 8a 16a bec regulator servo power sag' },
  { type: 'buck_lm2596', category: 'Power & Passives', layer: 'power', label: 'LM2596 Buck Converter (DC-DC)', custom: true, scale: 1, keywords: 'lm2596 buck converter step down regulator dc-dc 5v 6v' },
  { type: 'cap', category: 'Power & Passives', layer: 'power', label: '1000µF 16V Cap', custom: true, scale: 1, keywords: 'capacitor 1000uf decoupling power' },
  { type: 'mosfet_n', category: 'Power & Passives', layer: 'power', label: 'IRLZ44N Logic N-MOSFET', custom: true, scale: 1, keywords: 'mosfet irlz44n transistor n-channel pwm switch high current' },
  { type: 'diode_1n4007', category: 'Power & Passives', layer: 'power', label: '1N4007 Flyback Diode', custom: true, scale: 1, keywords: 'diode 1n4007 flyback freewheeling rectifier polarity protection' },
  { type: 'resistor', category: 'Power & Passives', layer: 'power', label: '220Ω Resistor', tag: 'wokwi-resistor', scale: 1.2, keywords: 'resistor 220 ohm 1k 10k passive pullup' },
  { type: 'switch', category: 'Power & Passives', layer: 'power', label: 'Slide Switch', tag: 'wokwi-slide-switch', scale: 1.35, keywords: 'switch slide power toggle' },
  { type: 'dip_switch', category: 'Power & Passives', layer: 'power', label: 'DIP Switch (8-Way)', tag: 'wokwi-dip-switch-8', scale: 1.15, keywords: 'dip switch 8 channel toggle config passive' },
  // Displays & LEDs
  { type: 'led', category: 'Displays & LEDs', layer: 'displays', label: 'LED (5mm)', tag: 'wokwi-led', scale: 1.2, keywords: 'led light indicator diode 5mm' },
  { type: 'rgb_led', category: 'Displays & LEDs', layer: 'displays', label: 'RGB LED (5mm)', tag: 'wokwi-rgb-led', scale: 1.4, keywords: 'rgb led tricolor color pwm' },
  { type: 'lcd1602', category: 'Displays & LEDs', layer: 'displays', label: 'LCD 16×2 (I2C)', tag: 'wokwi-lcd1602', scale: 0.9, keywords: 'lcd 1602 16x2 display screen i2c text' },
  { type: 'lcd2004', category: 'Displays & LEDs', layer: 'displays', label: 'LCD 20×4 (I2C)', tag: 'wokwi-lcd2004', scale: 0.8, keywords: 'lcd 2004 20x4 display screen i2c text' },
  { type: 'ssd1306', category: 'Displays & LEDs', layer: 'displays', label: 'OLED SSD1306 128×64', tag: 'wokwi-ssd1306', scale: 1.05, keywords: 'oled ssd1306 display i2c spi screen 128x64' },
  { type: 'sevenseg', category: 'Displays & LEDs', layer: 'displays', label: '7-Segment Display', tag: 'wokwi-7segment', scale: 1.1, keywords: '7 segment digit numeric display led' },
  { type: 'led_bar', category: 'Displays & LEDs', layer: 'displays', label: '10-LED Bar Graph', tag: 'wokwi-led-bar-graph', scale: 1.1, keywords: 'led bar graph meter 10 level' },
  { type: 'neopixel', category: 'Displays & LEDs', layer: 'displays', label: 'NeoPixel RGB LED', tag: 'wokwi-neopixel', scale: 1.3, keywords: 'neopixel ws2812b addressable rgb led' },
  { type: 'led_ring', category: 'Displays & LEDs', layer: 'displays', label: 'NeoPixel Ring (16 LED)', tag: 'wokwi-led-ring', scale: 0.9, keywords: 'neopixel ring ws2812 16 led circle rgb' },
  { type: 'buzzer', category: 'Displays & LEDs', layer: 'displays', label: 'Piezo Buzzer', tag: 'wokwi-buzzer', scale: 1.1, keywords: 'buzzer piezo speaker tone sound alarm' },
  // Sensors & Modules
  { type: 'mpu6050', category: 'Sensors & Modules', layer: 'sensors', label: 'MPU6050 IMU', tag: 'wokwi-mpu6050', scale: 1.32, keywords: 'mpu6050 imu gyro accelerometer i2c balance' },
  { type: 'bno085', category: 'Sensors & Modules', layer: 'sensors', label: 'BNO085 9-DOF Absolute IMU', custom: true, scale: 1, keywords: 'bno085 imu 9dof gyro quaternion fusion i2c balance' },
  { type: 'bno055', category: 'Sensors & Modules', layer: 'sensors', label: 'BNO055 9-DOF Absolute IMU', custom: true, scale: 1, keywords: 'bno055 imu 9dof quaternion orientation sensor fusion i2c' },
  { type: 'lidar', category: 'Sensors & Modules', layer: 'sensors', label: '2D LiDAR Turret (360° SLAM)', custom: true, scale: 1, keywords: 'lidar rplidar 360 laser slam scanner uart pwm' },
  { type: 'vl53l0x', category: 'Sensors & Modules', layer: 'sensors', label: 'VL53L0X Laser ToF Distance', custom: true, scale: 1, keywords: 'vl53l0x tof time of flight laser lidar distance range i2c' },
  { type: 'esp32cam', category: 'Sensors & Modules', layer: 'sensors', label: 'ESP32-CAM OV2640 Vision', custom: true, scale: 1, keywords: 'esp32cam camera ov2640 vision fpv wifi uart' },
  { type: 'gps_neo', category: 'Sensors & Modules', layer: 'sensors', label: 'NEO-M8N GPS + Compass', custom: true, scale: 1, keywords: 'gps neo m8n compass magnetometer navigation uart i2c' },
  { type: 'fsr_foot', category: 'Sensors & Modules', layer: 'sensors', label: 'FSR402 Foot Contact Sensor', custom: true, scale: 1, keywords: 'fsr foot pressure force contact ground tactile analog' },
  { type: 'lora_sx1278', category: 'Sensors & Modules', layer: 'sensors', label: 'LoRa SX1278 Long-Range RF', custom: true, scale: 1, keywords: 'lora sx1278 rf wireless telemetry rc spi radio' },
  { type: 'ina219', category: 'Sensors & Modules', layer: 'sensors', label: 'INA219 Current & Power Sensor', custom: true, scale: 1, keywords: 'ina219 current voltage power shunt i2c battery telemetry' },
  { type: 'hc05', category: 'Sensors & Modules', layer: 'sensors', label: 'HC-05 Bluetooth UART Module', custom: true, scale: 1, keywords: 'hc05 hc-05 bluetooth wireless uart serial rx tx telemetry' },
  { type: 'ultrasonic', category: 'Sensors & Modules', layer: 'sensors', label: 'HC-SR04 Ultrasonic', tag: 'wokwi-hc-sr04', scale: 0.9, keywords: 'hcsr04 ultrasonic distance sonar rangefinder sensor' },
  { type: 'dht22', category: 'Sensors & Modules', layer: 'sensors', label: 'DHT22 Temp/Humidity', tag: 'wokwi-dht22', scale: 1.25, keywords: 'dht22 temperature humidity sensor weather' },
  { type: 'pir', category: 'Sensors & Modules', layer: 'sensors', label: 'PIR Motion Sensor', tag: 'wokwi-pir-motion-sensor', scale: 0.95, keywords: 'pir motion infrared detector sensor' },
  { type: 'photoresistor', category: 'Sensors & Modules', layer: 'sensors', label: 'Photoresistor (LDR)', tag: 'wokwi-photoresistor-sensor', scale: 0.95, keywords: 'ldr photoresistor light lux brightness sensor' },
  { type: 'ntc_temp', category: 'Sensors & Modules', layer: 'sensors', label: 'NTC Thermistor Temp', tag: 'wokwi-ntc-temperature-sensor', scale: 0.95, keywords: 'ntc thermistor temperature analog sensor' },
  { type: 'gas_sensor', category: 'Sensors & Modules', layer: 'sensors', label: 'MQ-2 Gas Sensor', tag: 'wokwi-gas-sensor', scale: 0.95, keywords: 'gas smoke mq2 air quality sensor' },
  { type: 'flame_sensor', category: 'Sensors & Modules', layer: 'sensors', label: 'IR Flame Sensor', tag: 'wokwi-flame-sensor', scale: 0.95, keywords: 'flame fire infrared detector sensor' },
  { type: 'sound_sensor', category: 'Sensors & Modules', layer: 'sensors', label: 'Big Sound Sensor', tag: 'wokwi-big-sound-sensor', scale: 0.95, keywords: 'sound mic microphone audio noise sensor' },
  { type: 'ds1307', category: 'Sensors & Modules', layer: 'sensors', label: 'DS1307 RTC Clock', tag: 'wokwi-ds1307', scale: 1.0, keywords: 'ds1307 rtc real time clock i2c timer' },
  { type: 'microsd', category: 'Sensors & Modules', layer: 'sensors', label: 'MicroSD Card Module', tag: 'wokwi-microsd-card', scale: 1.0, keywords: 'microsd sd card storage spi logger' },
  { type: 'ir_receiver', category: 'Sensors & Modules', layer: 'sensors', label: 'IR Receiver Sensor', tag: 'wokwi-ir-receiver', scale: 1.1, keywords: 'ir infrared receiver remote sensor' },
  { type: 'stereo_depth', category: 'Sensors & Modules', layer: 'sensors', label: 'OAK-D Stereo Depth Camera', custom: true, scale: 1, keywords: 'oakd oak-d stereo depth camera vision obstacle rgbd' },
  { type: 'elrs_rx', category: 'Sensors & Modules', layer: 'sensors', label: 'ExpressLRS / CRSF RC Receiver', custom: true, scale: 1, keywords: 'elrs expresslrs crsf rc receiver 2.4ghz telemetry radio' },
  { type: 'foot_fsr_hub', category: 'Sensors & Modules', layer: 'sensors', label: '4× Foot FSR Contact Hub', custom: true, scale: 1, keywords: 'fsr foot contact hub 4ch pressure grip slope traction' },
  { type: 'as5600_hub', category: 'Sensors & Modules', layer: 'sensors', label: 'AS5600 Magnetic Encoder Hub', custom: true, scale: 1, keywords: 'as5600 magnetic encoder joint feedback i2c slew' },
  { type: 'pca9548a', category: 'Sensors & Modules', layer: 'sensors', label: 'PCA9548A 8-Ch I2C Mux', custom: true, scale: 1, keywords: 'pca9548a i2c mux multiplexer 8ch sensor fusion' },
  // Inputs & Switches
  { type: 'button', category: 'Inputs & Switches', layer: 'sensors', label: 'Pushbutton', tag: 'wokwi-pushbutton', scale: 0.95, keywords: 'button pushbutton switch tactile input' },
  { type: 'pot', category: 'Inputs & Switches', layer: 'sensors', label: 'Potentiometer', tag: 'wokwi-potentiometer', scale: 1.15, keywords: 'potentiometer knob dial analog input' },
  { type: 'slide_pot', category: 'Inputs & Switches', layer: 'sensors', label: 'Slide Potentiometer', tag: 'wokwi-slide-potentiometer', scale: 0.95, keywords: 'slide potentiometer fader slider analog input' },
  { type: 'joystick', category: 'Inputs & Switches', layer: 'sensors', label: 'Analog Joystick', tag: 'wokwi-analog-joystick', scale: 0.85, keywords: 'joystick thumbstick xy analog input' },
  { type: 'rotary_enc', category: 'Inputs & Switches', layer: 'sensors', label: 'KY-040 Rotary Encoder', tag: 'wokwi-ky-040', scale: 1.0, keywords: 'ky040 rotary encoder dial knob input' },
  { type: 'keypad', category: 'Inputs & Switches', layer: 'sensors', label: '4×4 Membrane Keypad', tag: 'wokwi-membrane-keypad', scale: 0.78, keywords: 'keypad 4x4 matrix keys membrane input' }
];

const PART_MAP = Object.fromEntries(PART_CATALOG.map(p => [p.type, p]));
const SERVO_TYPES = new Set(['servo', 'servo_mg996r', 'servo_ds3218', 'servo_sg90', 'servo_360']);
function isServoType(type) {
  return SERVO_TYPES.has(type);
}
const SERVO_SPECS = {
  servo: { name: 'MG90S', hornColor: '#38bdf8', maxVolt: 6.0, activeMa: 450, stallMa: 750, defaultHorn: 'single' },
  servo_mg996r: { name: 'MG996R', hornColor: '#f59e0b', maxVolt: 7.2, activeMa: 1200, stallMa: 2500, defaultHorn: 'double' },
  servo_ds3218: { name: 'DS3218', hornColor: '#f43f5e', maxVolt: 6.8, activeMa: 1500, stallMa: 3000, defaultHorn: 'double' },
  servo_sg90: { name: 'SG90', hornColor: '#e2e8f0', maxVolt: 6.0, activeMa: 350, stallMa: 500, defaultHorn: 'single' },
  servo_360: { name: 'FS90R', hornColor: '#10b981', maxVolt: 6.0, activeMa: 500, stallMa: 800, defaultHorn: 'cross' }
};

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
  },
  nano_rp2040: {
    label: 'Nano RP2040',
    vccLogic: '3.3V',
    vcc5: '5V',
    vin: 'VIN',
    sda: 'A4',
    scl: 'A5',
    gnds: ['GND.1', 'GND.2'],
    builtinLedPin: 13,
    ledProp: 'ledBuiltIn',
    analogMax: 1023,
    logicVolt: '3.3V',
    pwmPool: ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'],
    gpioPool: ['D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13'],
    adcPool: ['A0', 'A1', 'A2', 'A3', 'A6', 'A7']
  }
};

function isMcuType(type) {
  return Boolean(MCU_TYPES[type]);
}

const CUSTOM_BOARDS = {
  power: {
    label: '2S 18650 + HENGE 8A UBEC',
    width: 224,
    height: 118,
    pinInfo: [
      { name: 'UBEC_VOUT', label: 'UBEC VOUT (Servo V+)', x: 204, y: 42 },
      { name: 'M360_5V', label: 'Mini360 5V Logic OUT', x: 204, y: 70 },
      { name: 'GND', label: 'Battery / UBEC GND', x: 204, y: 98 }
    ]
  },
  cap: {
    label: '1000µF 16V Electrolytic Cap',
    width: 88,
    height: 88,
    pinInfo: [
      { name: 'POS', label: '+ Leg (V+)', x: 24, y: 74 },
      { name: 'NEG', label: '- White Stripe (GND)', x: 64, y: 74 }
    ]
  },
  breadboard: {
    label: 'Half-Size Solderless Breadboard',
    width: 312,
    height: 148,
    pinInfo: [
      ...[0, 1, 2, 3, 4, 5].map(i => ({ name: `TP${i + 1}`, label: `Top Rail + (${i + 1})`, x: 26 + i * 52, y: 34 })),
      ...[0, 1, 2, 3, 4, 5].map(i => ({ name: `TN${i + 1}`, label: `Top Rail - (${i + 1})`, x: 26 + i * 52, y: 46 })),
      ...Array.from({ length: 10 }, (_, c) => ({ name: `A${c + 1}`, label: `Strip A${c + 1} (linked B${c + 1})`, x: 24 + c * 28, y: 64 })),
      ...Array.from({ length: 10 }, (_, c) => ({ name: `B${c + 1}`, label: `Strip B${c + 1} (linked A${c + 1})`, x: 24 + c * 28, y: 76 })),
      ...Array.from({ length: 10 }, (_, c) => ({ name: `F${c + 1}`, label: `Strip F${c + 1} (linked G${c + 1})`, x: 24 + c * 28, y: 94 })),
      ...Array.from({ length: 10 }, (_, c) => ({ name: `G${c + 1}`, label: `Strip G${c + 1} (linked F${c + 1})`, x: 24 + c * 28, y: 106 })),
      ...[0, 1, 2, 3, 4, 5].map(i => ({ name: `BP${i + 1}`, label: `Bottom Rail + (${i + 1})`, x: 26 + i * 52, y: 124 })),
      ...[0, 1, 2, 3, 4, 5].map(i => ({ name: `BN${i + 1}`, label: `Bottom Rail - (${i + 1})`, x: 26 + i * 52, y: 136 }))
    ]
  },
  pca9685: {
    label: 'PCA9685 16-Ch PWM Driver',
    width: 248,
    height: 184,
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
  },
  dc_motor: {
    label: 'DC Geared Motor (TT / 12V)',
    width: 140,
    height: 84,
    pinInfo: [
      { name: 'M+', label: 'Motor + (PWM/OutA)', x: 126, y: 34 },
      { name: 'M-', label: 'Motor - (GND/OutB)', x: 126, y: 66 }
    ]
  },
  l298n: {
    label: 'L298N Dual H-Bridge Driver',
    width: 220,
    height: 152,
    pinInfo: [
      { name: '12V', label: 'Motor Supply (+7V..24V)', x: 18, y: 40 },
      { name: 'GND', label: 'Common GND', x: 18, y: 68 },
      { name: '5V', label: '5V Logic Out/In', x: 18, y: 96 },
      { name: 'OUT1', label: 'Motor A Out 1', x: 202, y: 40 },
      { name: 'OUT2', label: 'Motor A Out 2', x: 202, y: 64 },
      { name: 'OUT3', label: 'Motor B Out 3', x: 202, y: 100 },
      { name: 'OUT4', label: 'Motor B Out 4', x: 202, y: 124 },
      { name: 'ENA', label: 'Ch A PWM Speed', x: 52, y: 138 },
      { name: 'IN1', label: 'Dir A1', x: 76, y: 138 },
      { name: 'IN2', label: 'Dir A2', x: 100, y: 138 },
      { name: 'IN3', label: 'Dir B1', x: 124, y: 138 },
      { name: 'IN4', label: 'Dir B2', x: 148, y: 138 },
      { name: 'ENB', label: 'Ch B PWM Speed', x: 172, y: 138 }
    ]
  },
  tb6612: {
    label: 'TB6612FNG Dual MOSFET Driver',
    width: 190,
    height: 136,
    pinInfo: [
      { name: 'VM', label: 'Motor Power (4.5V–13.5V)', x: 16, y: 38 },
      { name: 'VCC', label: 'Logic Supply (3.3V/5V)', x: 16, y: 60 },
      { name: 'GND', label: 'Common GND', x: 16, y: 82 },
      { name: 'STBY', label: 'Standby (Pull HIGH)', x: 16, y: 108 },
      { name: 'AO1', label: 'Motor A Out 1', x: 174, y: 38 },
      { name: 'AO2', label: 'Motor A Out 2', x: 174, y: 60 },
      { name: 'BO1', label: 'Motor B Out 1', x: 174, y: 90 },
      { name: 'BO2', label: 'Motor B Out 2', x: 174, y: 112 },
      { name: 'PWMA', label: 'PWM A', x: 50, y: 124 },
      { name: 'AIN1', label: 'AIN1', x: 74, y: 124 },
      { name: 'AIN2', label: 'AIN2', x: 98, y: 124 },
      { name: 'BIN1', label: 'BIN1', x: 122, y: 124 },
      { name: 'PWMB', label: 'PWM B', x: 146, y: 124 }
    ]
  },
  a4988: {
    label: 'A4988 Stepper Motor Driver',
    width: 148,
    height: 126,
    pinInfo: [
      { name: 'VMOT', label: 'Motor Supply (8V–35V)', x: 18, y: 34 },
      { name: 'GND_M', label: 'Motor GND', x: 18, y: 54 },
      { name: 'VDD', label: 'Logic 3.3V/5V', x: 18, y: 84 },
      { name: 'GND', label: 'Logic GND', x: 18, y: 104 },
      { name: '2B', label: 'Coil 2B', x: 130, y: 34 },
      { name: '2A', label: 'Coil 2A', x: 130, y: 52 },
      { name: '1A', label: 'Coil 1A', x: 130, y: 70 },
      { name: '1B', label: 'Coil 1B', x: 130, y: 88 },
      { name: 'STEP', label: 'STEP Pulse Pin', x: 56, y: 114 },
      { name: 'DIR', label: 'Direction Pin', x: 94, y: 114 }
    ]
  },
  lipo_3s: {
    label: '3S LiPo Battery Pack (11.1V)',
    width: 178,
    height: 92,
    pinInfo: [
      { name: 'V+', label: '11.1V–12.6V Main + (Red XT60)', x: 162, y: 40 },
      { name: 'GND', label: 'Battery - GND (Black XT60)', x: 162, y: 68 }
    ]
  },
  buck_lm2596: {
    label: 'LM2596 DC-DC Buck Converter',
    width: 192,
    height: 102,
    pinInfo: [
      { name: 'IN+', label: 'Input + (4V–35V)', x: 18, y: 38 },
      { name: 'IN-', label: 'Input - (GND)', x: 18, y: 74 },
      { name: 'OUT+', label: 'Regulated Out + (5.0V/6.0V)', x: 174, y: 38 },
      { name: 'OUT-', label: 'Output - (GND)', x: 174, y: 74 }
    ]
  },
  mosfet_n: {
    label: 'IRLZ44N Logic-Level N-MOSFET',
    width: 118,
    height: 92,
    pinInfo: [
      { name: 'G', label: 'Gate (MCU PWM Signal)', x: 26, y: 78 },
      { name: 'D', label: 'Drain (Load - Side)', x: 59, y: 78 },
      { name: 'S', label: 'Source (Common GND)', x: 92, y: 78 }
    ]
  },
  diode_1n4007: {
    label: '1N4007 Flyback Diode',
    width: 128,
    height: 62,
    pinInfo: [
      { name: 'A', label: 'Anode (+ / Low Side)', x: 16, y: 40 },
      { name: 'K', label: 'Cathode (Stripe -> V+)', x: 112, y: 40 }
    ]
  },
  bno055: {
    label: 'BNO055 9-DOF Absolute IMU',
    width: 136,
    height: 100,
    pinInfo: [
      { name: 'VIN', label: 'Power (3.3V–5V)', x: 26, y: 86 },
      { name: 'GND', label: 'Common GND', x: 54, y: 86 },
      { name: 'SDA', label: 'I2C Data (SDA)', x: 82, y: 86 },
      { name: 'SCL', label: 'I2C Clock (SCL)', x: 110, y: 86 }
    ]
  },
  vl53l0x: {
    label: 'VL53L0X Laser ToF Range Sensor',
    width: 136,
    height: 94,
    pinInfo: [
      { name: 'VIN', label: 'Power (3.3V–5V)', x: 24, y: 80 },
      { name: 'GND', label: 'Common GND', x: 50, y: 80 },
      { name: 'SCL', label: 'I2C Clock (SCL)', x: 78, y: 80 },
      { name: 'SDA', label: 'I2C Data (SDA)', x: 108, y: 80 }
    ]
  },
  ina219: {
    label: 'INA219 I2C Current & Power Sensor',
    width: 162,
    height: 106,
    pinInfo: [
      { name: 'VIN+', label: 'Shunt High-Side In (Battery +)', x: 18, y: 40 },
      { name: 'VIN-', label: 'Shunt Out to Load (Load V+)', x: 18, y: 72 },
      { name: 'VCC', label: 'Logic 3.3V/5V', x: 52, y: 92 },
      { name: 'GND', label: 'Common GND', x: 80, y: 92 },
      { name: 'SCL', label: 'I2C Clock (SCL)', x: 108, y: 92 },
      { name: 'SDA', label: 'I2C Data (SDA)', x: 136, y: 92 }
    ]
  },
  hc05: {
    label: 'HC-05 Bluetooth UART Module',
    width: 158,
    height: 106,
    pinInfo: [
      { name: 'VCC', label: 'Power (5V)', x: 34, y: 92 },
      { name: 'GND', label: 'Common GND', x: 64, y: 92 },
      { name: 'TXD', label: 'Serial TX -> MCU RX', x: 94, y: 92 },
      { name: 'RXD', label: 'Serial RX <- MCU TX', x: 124, y: 92 }
    ]
  },
  lidar: {
    label: '2D LiDAR Turret (360° SLAM)',
    width: 166,
    height: 112,
    pinInfo: [
      { name: '5V', label: 'Motor & Laser 5V Power', x: 24, y: 98 },
      { name: 'GND', label: 'Common GND', x: 54, y: 98 },
      { name: 'TX', label: 'LiDAR UART TX -> MCU RX', x: 84, y: 98 },
      { name: 'RX', label: 'LiDAR UART RX <- MCU TX', x: 114, y: 98 },
      { name: 'PWM', label: 'Motor Speed PWM', x: 144, y: 98 }
    ]
  },
  gyro_stabilizer: {
    label: 'Active Gyro Stabilizer (CMG)',
    width: 162,
    height: 110,
    pinInfo: [
      { name: '5V', label: 'High-Current 5V (UBEC)', x: 28, y: 96 },
      { name: 'GND', label: 'Common GND', x: 62, y: 96 },
      { name: 'PWM', label: 'Flywheel Throttle PWM', x: 98, y: 96 },
      { name: 'DIR', label: 'Gimbal Precession Dir', x: 134, y: 96 }
    ]
  },
  bno085: {
    label: 'BNO085 9-DOF Absolute IMU',
    width: 136,
    height: 100,
    pinInfo: [
      { name: 'VIN', label: 'Power (3.3V–5V)', x: 26, y: 86 },
      { name: 'GND', label: 'Common GND', x: 54, y: 86 },
      { name: 'SDA', label: 'I2C Data (SDA)', x: 82, y: 86 },
      { name: 'SCL', label: 'I2C Clock (SCL)', x: 110, y: 86 }
    ]
  },
  esp32cam: {
    label: 'ESP32-CAM OV2640 Vision',
    width: 156,
    height: 108,
    pinInfo: [
      { name: '5V', label: 'Regulated 5V Input', x: 24, y: 94 },
      { name: 'GND', label: 'Common GND', x: 52, y: 94 },
      { name: 'U0T', label: 'UART0 TX (Stream)', x: 80, y: 94 },
      { name: 'U0R', label: 'UART0 RX (Cmd)', x: 108, y: 94 },
      { name: 'IO0', label: 'Flash / Trigger GPIO0', x: 136, y: 94 }
    ]
  },
  gps_neo: {
    label: 'NEO-M8N GPS + Compass',
    width: 164,
    height: 108,
    pinInfo: [
      { name: 'VCC', label: 'Power (3.3V–5V)', x: 22, y: 94 },
      { name: 'GND', label: 'Common GND', x: 48, y: 94 },
      { name: 'TXD', label: 'NMEA UART TX', x: 74, y: 94 },
      { name: 'RXD', label: 'NMEA UART RX', x: 100, y: 94 },
      { name: 'SDA', label: 'Compass QMC5883L SDA', x: 126, y: 94 },
      { name: 'SCL', label: 'Compass QMC5883L SCL', x: 150, y: 94 }
    ]
  },
  fsr_foot: {
    label: 'FSR402 Foot Contact Sensor',
    width: 136,
    height: 96,
    pinInfo: [
      { name: 'VCC', label: 'Logic Supply (3.3V/5V)', x: 24, y: 82 },
      { name: 'GND', label: 'Common GND', x: 54, y: 82 },
      { name: 'AO', label: 'Analog Force Out -> ADC', x: 84, y: 82 },
      { name: 'DO', label: 'Threshold Contact Out', x: 114, y: 82 }
    ]
  },
  lora_sx1278: {
    label: 'LoRa SX1278 Long-Range RF',
    width: 164,
    height: 108,
    pinInfo: [
      { name: '3V3', label: '3.3V RF Supply (Strict)', x: 22, y: 94 },
      { name: 'GND', label: 'Common GND', x: 48, y: 94 },
      { name: 'MOSI', label: 'SPI MOSI', x: 74, y: 94 },
      { name: 'MISO', label: 'SPI MISO', x: 100, y: 94 },
      { name: 'SCK', label: 'SPI SCK', x: 126, y: 94 },
      { name: 'NSS', label: 'SPI CS / NSS', x: 150, y: 94 }
    ]
  },
  bms_2s: {
    label: '2S 18650 BMS Protection (8A)',
    width: 162,
    height: 104,
    pinInfo: [
      { name: 'B+', label: 'Battery Cell 2+ (8.4V)', x: 18, y: 36 },
      { name: 'BM', label: 'Cell Balance Midpoint (4.2V)', x: 18, y: 58 },
      { name: 'B-', label: 'Battery Cell 1- (0V)', x: 18, y: 80 },
      { name: 'P+', label: 'Protected Load Output +', x: 144, y: 44 },
      { name: 'P-', label: 'Protected Load Output -', x: 144, y: 74 }
    ]
  },
  dual_ubec: {
    label: 'Secondary 8A UBEC Rail',
    width: 168,
    height: 102,
    pinInfo: [
      { name: 'VIN+', label: 'Battery 7.4V+ In', x: 18, y: 44 },
      { name: 'VIN-', label: 'Battery GND In', x: 18, y: 72 },
      { name: 'VOUT', label: 'Secondary 5V/6V 8A Servo Rail', x: 150, y: 44 },
      { name: 'GND', label: 'Common Rail GND', x: 150, y: 72 }
    ]
  },
  stereo_depth: {
    label: 'OAK-D Stereo Depth Camera',
    width: 176,
    height: 106,
    pinInfo: [
      { name: '5V', label: 'Stereo Camera 5V Supply', x: 26, y: 92 },
      { name: 'GND', label: 'Common GND', x: 64, y: 92 },
      { name: 'TX', label: 'Depth Map UART TX -> RX', x: 104, y: 92 },
      { name: 'RX', label: 'Control UART RX <- TX', x: 142, y: 92 }
    ]
  },
  elrs_rx: {
    label: 'ExpressLRS / CRSF RC Receiver',
    width: 156,
    height: 98,
    pinInfo: [
      { name: '5V', label: 'ELRS Receiver 5V Power', x: 24, y: 84 },
      { name: 'GND', label: 'Common GND', x: 58, y: 84 },
      { name: 'TX', label: 'CRSF Telemetry TX -> MCU RX', x: 94, y: 84 },
      { name: 'RX', label: 'CRSF Channel RX <- MCU TX', x: 130, y: 84 }
    ]
  },
  foot_fsr_hub: {
    label: '4× Foot FSR Contact Hub',
    width: 178,
    height: 108,
    pinInfo: [
      { name: 'VCC', label: '3.3V Logic Supply', x: 22, y: 94 },
      { name: 'GND', label: 'Common GND', x: 50, y: 94 },
      { name: 'FL', label: 'Front-Left Foot FSR Out', x: 78, y: 94 },
      { name: 'FR', label: 'Front-Right Foot FSR Out', x: 104, y: 94 },
      { name: 'RL', label: 'Rear-Left Foot FSR Out', x: 130, y: 94 },
      { name: 'RR', label: 'Rear-Right Foot FSR Out', x: 156, y: 94 }
    ]
  },
  as5600_hub: {
    label: 'AS5600 Magnetic Encoder Hub',
    width: 174,
    height: 104,
    pinInfo: [
      { name: '3V3', label: '3.3V Encoder Supply', x: 22, y: 90 },
      { name: 'GND', label: 'Common GND', x: 56, y: 90 },
      { name: 'SDA', label: 'I2C Angle Data SDA', x: 90, y: 90 },
      { name: 'SCL', label: 'I2C Clock SCL', x: 124, y: 90 },
      { name: 'OUT', label: 'Analog Angle Sync', x: 154, y: 90 }
    ]
  },
  pca9548a: {
    label: 'PCA9548A 8-Ch I2C Mux',
    width: 176,
    height: 104,
    pinInfo: [
      { name: 'VIN', label: '3.3V Logic Supply', x: 22, y: 90 },
      { name: 'GND', label: 'Common GND', x: 52, y: 90 },
      { name: 'SDA', label: 'Main Bus SDA', x: 82, y: 90 },
      { name: 'SCL', label: 'Main Bus SCL', x: 110, y: 90 },
      { name: 'SD0', label: 'Branch Ch0 SDA', x: 136, y: 90 },
      { name: 'SC0', label: 'Branch Ch0 SCL', x: 160, y: 90 }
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
  ...EXTRA_ROBOTICS_PRESETS,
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
    selectedCompId: null,
    sync3dEnabled: true,
    sync3dMode: 'mirror',
    wireFlowEnabled: true,
    partDrawerOpen: false,
    ercDrawerOpen: false,
    layerMode: 'hide',
    layers: {
      mcu: true,
      motors: true,
      sensors: true,
      displays: true,
      power: true,
      wires: true,
      pins: true
    }
  };

  if (!document.getElementById('wbFlowCss')) {
    const st = document.createElement('style');
    st.id = 'wbFlowCss';
    st.textContent = `@keyframes wbFlowDash { to { stroke-dashoffset: -24; } } .wb-wire-flow { animation: wbFlowDash 0.85s linear infinite; }`;
    document.head.appendChild(st);
  }

  let nextCompSeq = 10;
  let nextWireSeq = 100;
  let pointerXY = null;
  let pendingWaypoints = [];
  let multimeterMode = false;
  let meterProbeA = null;
  let keypadQueue = [];
  let activeChallenge = null;
  let explainOpen = false;
  let drawerCategory = 'All';
  let drawerQuery = '';
  let dcSpinTimer = null;
  const motorDriveState = {};
  const dcRotorAngles = {};
  const lastA4988Step = {};
  const simServoMap = {};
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
  let instruments = null;
  let highlightedNetPins = null;
  let benchDirty = false;
  let pip3dOpen = false;
  let pip3dRaf = null;
  const RECENT_CIRCUITS_KEY = 'quadruped_lab_recent_circuits_v1';
  const MY_CIRCUITS_KEY = 'quadruped_lab_my_circuits_v1';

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

  const curWirePalette = WIRE_PALETTE.find(c => c.id === state.wireColorMode) || WIRE_PALETTE[0];
  let leftPanePct = 40;

  hostEl.innerHTML = `
    <div id="wbRootLayout" class="flex-1 min-h-0 flex flex-col gap-2">
      <!-- TIER 1: Primary IDE Toolbar -->
      <div class="shrink-0 rounded-xl bg-lab-inset border border-lab-border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" id="wbRunBtn" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[11px] font-semibold transition">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
            <span>Run</span>
          </button>
          <button type="button" id="wbStopBtn" class="hidden inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-mono text-[11px] font-semibold transition">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="1.5"/></svg>
            <span>Stop</span>
          </button>
          <span id="wbSimClock" class="font-mono text-[11px] px-2 py-1 rounded bg-lab-surface border border-lab-border text-lab-muted tabular-nums">00:00.0s</span>
          <select id="wbPresetSelect" title="Load Circuit Preset" class="bg-lab-surface border border-lab-border rounded-lg px-2 py-1 font-mono text-[11px] text-white">
            ${Object.entries(CIRCUIT_PRESETS).map(([k, p]) => `<option value="${k}">${p.label}</option>`).join('')}
          </select>
          <div class="inline-flex items-center gap-1">
            <button type="button" id="wbUndoBtn" title="Undo (Ctrl+Z)" class="ui-btn inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px]">
              <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
              <span>Undo</span>
            </button>
            <button type="button" id="wbRedoBtn" title="Redo (Ctrl+Y)" class="ui-btn inline-flex items-center gap-1 px-2 py-1 font-mono text-[11px]">
              <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/></svg>
              <span>Redo</span>
            </button>
          </div>
          <button type="button" id="wbAutoFixBtn" title="Automatically add missing PCA9685/Power/Cap/Resistors without changing wires" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-mono text-[11px] font-semibold transition">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>
            <span>Auto-Fix</span>
          </button>
          <button type="button" id="wbAutoWireBtn" title="Auto-route wires between existing components without adding/removing parts" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 font-mono text-[11px] font-semibold transition">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            <span>Auto-Wire</span>
          </button>
          <button type="button" id="wbGenCodeBtn" title="Auto-generate Arduino/ESP32 C++ starter code for all wired schematic parts" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-mono text-[11px] font-semibold transition">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
            <span>Auto-Code</span>
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          <button type="button" id="wbSync3dBtn" title="Live sync simulated servo angles to the 3D Studio quadruped" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 text-emerald-200 font-mono text-[11px] font-semibold transition">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>
            <span id="wbSync3dLabel">3D Sync: ON</span>
          </button>
          <button type="button" id="wbPip3dBtn" title="Toggle floating Mini 3D Quadruped preview canvas" class="ui-btn px-2 py-1 font-mono text-[11px]">3D PiP</button>
          <button type="button" id="wbSync3dModeBtn" title="Switch between mirroring CH0..CH2 on all 4 legs or 12 individual channels" class="ui-btn px-2 py-1 font-mono text-[11px]">Mirror 4 Legs</button>
          <button type="button" id="wbOpen3dBtn" title="Switch to 3D Studio while keeping simulation running live" class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-purple-400/50 bg-purple-500/15 hover:bg-purple-500/25 text-purple-200 font-mono text-[11px] font-semibold transition">View 3D ↗</button>

          <button type="button" id="wbErcBadge" title="Real-Time Electrical Rule Check — click for details" class="font-mono text-[11px] px-2 py-1 rounded-lg border border-emerald-400/50 bg-emerald-950/40 text-emerald-300 hover:brightness-110 transition">✓ ERC: OK</button>
          <span id="wbPowerMeter" class="font-mono text-[11px] px-2 py-1 rounded-lg bg-lab-surface border border-lab-border text-emerald-300">Rail: 0.00A · Logic: 0mA</span>
          <span id="wbStatusPill" class="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-lab-surface border border-lab-border text-lab-muted">Stopped</span>

          <div class="relative">
            <button type="button" id="wbProjectMenuBtn" aria-expanded="false" class="ui-btn inline-flex items-center gap-1 px-2.5 py-1 font-mono text-[11px]">
              <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
              <span>Project / Export ▾</span>
            </button>
            <div id="wbProjectMenu" class="hidden absolute right-0 top-full mt-1.5 w-60 z-50 rounded-xl border border-lab-border bg-lab-surface shadow-2xl p-1.5 space-y-1 font-mono text-[11px]">
              <button type="button" id="wbSaveMyCircuitBtn" title="Save snapshot into My Circuits browser gallery" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-lab-inset text-emerald-300 flex items-center gap-2 transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
                <span>Save to My Circuits</span>
              </button>
              <button type="button" id="wbSaveProjBtn" title="Export Project (.qsim.json)" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-lab-inset text-lab-fg flex items-center gap-2 transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                <span>Export (.qsim.json)</span>
              </button>
              <button type="button" id="wbLoadProjBtn" title="Import Project (.qsim.json)" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-lab-inset text-lab-fg flex items-center gap-2 transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                <span>Load (.qsim.json)</span>
              </button>
              <div class="border-t border-lab-border/70 my-1"></div>
              <button type="button" id="wbExportBomBtn" title="Export BOM & Pin Wiring Markdown (.md)" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-lab-inset text-lab-fg flex items-center gap-2 transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/></svg>
                <span>Export BOM (.md)</span>
              </button>
              <button type="button" id="wbExportSvgBtn" title="Export Visible Circuit Vector Diagram (.svg)" class="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-lab-inset text-lab-fg flex items-center gap-2 transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
                <span>Export Diagram (.svg)</span>
              </button>
              <div class="border-t border-lab-border/70 my-1"></div>
              <div class="px-2 py-0.5 text-[10px] uppercase tracking-wider text-lab-muted">Recent &amp; My Circuits</div>
              <div id="wbSavedCircuitsList" class="max-h-36 overflow-y-auto space-y-0.5"></div>
              <input id="wbLoadProjInput" type="file" accept=".json,.qsim.json" class="hidden" />
            </div>
          </div>
        </div>
      </div>

      <!-- FULL-HEIGHT RESIZABLE SPLIT: Code/Serial (Left) | Canvas Workbench (Right) -->
      <div id="wbSplitWrap" class="flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
        <!-- LEFT: Arduino / ESP32 Code Editor + Serial Monitor -->
        <div id="wbLeftPane" class="lg:w-[40%] shrink-0 flex flex-col gap-2 min-w-0 min-h-0">
          <div class="rounded-xl bg-lab-inset border border-lab-border p-2.5 space-y-2 flex-1 flex flex-col min-h-0">
            <div class="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-1.5">
                <span class="font-mono text-[11px] uppercase font-semibold text-lab-accent">MCU Sketch</span>
                <span id="wbDirtyDot" title="Unsaved changes" class="hidden font-mono text-xs text-amber-400 leading-none">●</span>
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" id="wbCodeZoomOutBtn" title="Decrease Code Font" class="ui-btn px-2 py-0.5 font-mono text-[11px]">A−</button>
                <button type="button" id="wbCodeZoomInBtn" title="Increase Code Font" class="ui-btn px-2 py-0.5 font-mono text-[11px]">A+</button>
                <button type="button" id="wbSketchAutoCodeBtn" title="Auto-generate Arduino/ESP32 C++ starter code from wired schematic parts" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-mono text-[11px] font-semibold transition">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>
                  <span>Auto-Code</span>
                </button>
                <button type="button" id="wbExplainCodeBtn" title="Explain what each block of this C++ sketch does" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 font-mono text-[11px] font-semibold transition">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
                  <span>Explain</span>
                </button>
              </div>
            </div>

            <div id="wbCodeExplainPanel" class="hidden rounded-lg border border-sky-500/40 bg-lab-bg p-2.5 max-h-40 overflow-y-auto space-y-1.5 text-[11px] shrink-0"></div>
            <div id="wbCodeEditorMount" class="rounded-lg border border-lab-border bg-lab-bg overflow-hidden flex-1 min-h-[180px]"></div>
          </div>

          <!-- Serial Monitor / Plotter / Logic Analyzer -->
          <div class="shrink-0 rounded-xl bg-lab-inset border border-lab-border p-2.5 space-y-2">
            <div class="flex items-center justify-between font-mono text-[11px]">
              <div class="flex items-center gap-1">
                <button type="button" data-wb-insttab="monitor" class="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-white font-semibold">Monitor</button>
                <button type="button" data-wb-insttab="plotter" class="px-2 py-0.5 rounded bg-lab-surface border border-lab-border text-lab-muted hover:text-white">Plotter</button>
                <button type="button" data-wb-insttab="logic" class="px-2 py-0.5 rounded bg-lab-surface border border-lab-border text-lab-muted hover:text-white">Logic</button>
                <button type="button" data-wb-insttab="scope" class="px-2 py-0.5 rounded bg-lab-surface border border-lab-border text-lab-muted hover:text-white">Scope</button>
              </div>
              <button type="button" id="wbClearSerialBtn" class="text-lab-muted hover:text-white">Clear</button>
            </div>
            <div id="wbInstPanelMonitor">
              <div id="wbSerialLog" class="h-[clamp(96px,16vh,190px)] overflow-y-auto rounded-lg bg-lab-bg border border-lab-border p-2 font-mono text-[11px] text-lab-fg space-y-0.5 leading-snug select-text"></div>
            </div>
            <div id="wbInstPanelPlotter" class="hidden relative h-[clamp(96px,16vh,190px)] rounded-lg bg-lab-bg border border-lab-border overflow-hidden">
              <canvas id="wbPlotterCanvas" class="w-full h-full block"></canvas>
              <div id="wbPlotterEmpty" class="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-lab-muted pointer-events-none">Run simulation with numeric Serial.println() values to plot...</div>
            </div>
            <div id="wbInstPanelLogic" class="hidden relative h-[clamp(96px,16vh,190px)] rounded-lg bg-lab-bg border border-lab-border overflow-hidden">
              <canvas id="wbLogicCanvas" class="w-full h-full block"></canvas>
              <div id="wbLogicEmpty" class="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-lab-muted pointer-events-none">Run simulation with digitalWrite/PWM toggles to capture waveforms...</div>
            </div>
            <div id="wbInstPanelScope" class="hidden relative h-[clamp(96px,16vh,190px)] rounded-lg bg-lab-bg border border-lab-border overflow-hidden">
              <canvas id="wbScopeCanvas" class="w-full h-full block"></canvas>
              <div id="wbScopeEmpty" class="absolute inset-0 flex items-center justify-center font-mono text-[10px] text-lab-muted pointer-events-none">Run simulation to trace 50 Hz Servo PWM &amp; UBEC rail voltage...</div>
            </div>
            <div class="flex gap-1.5">
              <input id="wbSerialInput" type="text" placeholder="Send serial input (e.g. command)..." class="flex-1 bg-lab-surface border border-lab-border rounded-lg px-2.5 py-1 font-mono text-[11px] text-white focus:outline-none focus:border-lab-accent" />
              <button type="button" id="wbSerialSendBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px]">Send</button>
            </div>
          </div>
        </div>

        <!-- Draggable Horizontal Split Handle -->
        <div id="wbSplitHandle" title="Drag to resize code / circuit split" class="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center rounded hover:bg-sky-400/25 transition-colors group">
          <div class="w-0.5 h-10 rounded-full bg-lab-border group-hover:bg-sky-400"></div>
        </div>

        <!-- RIGHT: Tier 2 Canvas Toolbar + Interactive Wokwi Canvas -->
        <div id="wbRightPane" class="flex-1 min-w-0 min-h-0 flex flex-col gap-2">
          <!-- TIER 2: Part Search, Visual Library, Wire Color & Bench Tools -->
          <div class="shrink-0 rounded-xl bg-lab-inset border border-lab-border px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <div class="relative">
                <input id="wbPartSearch" type="search" autocomplete="off" placeholder="Search ${PART_CATALOG.length} parts (motor, oled, ldr)..." class="w-52 sm:w-60 bg-lab-surface border border-lab-border rounded-lg px-2.5 py-1 font-mono text-[11px] text-white placeholder:text-lab-muted focus:outline-none focus:border-lab-accent" />
                <div id="wbPartSearchResults" class="hidden absolute left-0 top-full mt-1 w-72 max-h-64 overflow-y-auto z-50 rounded-lg border border-lab-border bg-lab-surface shadow-2xl p-1 space-y-0.5 font-mono text-[11px]"></div>
              </div>
              <button type="button" id="wbPartDrawerBtn" title="Browse visual SVG component library of all ${PART_CATALOG.length} parts" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-400/60 bg-sky-500/20 hover:bg-sky-500/30 text-white font-mono text-[11px] font-semibold transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
                <span>Visual Library (${PART_CATALOG.length})</span>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <div class="relative">
                <button type="button" id="wbColorMenuBtn" aria-expanded="false" title="Select next wire color" class="ui-btn inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11px]">
                  <span id="wbColorSwatchDot" class="inline-block w-2.5 h-2.5 rounded-full border border-white/30" style="background:${curWirePalette.color || 'conic-gradient(#ef4444,#38bdf8,#22c55e,#facc15,#ef4444)'}"></span>
                  <span id="wbColorSwatchLabel">Wire: ${curWirePalette.id === 'auto' ? 'Auto' : curWirePalette.id}</span>
                  <span>▾</span>
                </button>
                <div id="wbColorMenu" class="hidden absolute right-0 top-full mt-1.5 w-44 z-50 rounded-xl border border-lab-border bg-lab-surface shadow-2xl p-1.5 space-y-1 font-mono text-[11px]">
                  ${WIRE_PALETTE.map(c => `
                    <button type="button" data-wb-color="${c.id}" title="${c.label}" class="w-full text-left px-2.5 py-1 rounded-lg border flex items-center gap-2 transition ${state.wireColorMode === c.id ? 'border-lab-accent text-white bg-sky-500/20' : 'border-transparent text-lab-muted hover:bg-lab-inset hover:text-white'}">
                      <span class="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-white/25" style="background:${c.color || 'conic-gradient(#ef4444,#38bdf8,#22c55e,#facc15,#ef4444)'}"></span>
                      <span class="truncate">${c.id === 'auto' ? 'Auto (By Pin)' : c.label}</span>
                    </button>
                  `).join('')}
                </div>
              </div>

              <div class="inline-flex items-center rounded-lg border border-lab-border overflow-hidden bg-lab-surface" title="UBEC Servo Rail Voltage">
                <span class="px-1.5 text-[10px] text-lab-muted border-r border-lab-border">UBEC</span>
                ${[5.0, 6.0, 7.4].map(v => `
                  <button type="button" data-wb-volt="${v}" class="px-2 py-1 text-[11px] transition ${state.ubecVolt === v ? 'bg-sky-500/25 text-white font-semibold' : 'text-lab-muted hover:text-white'}">${v}V</button>
                `).join('')}
              </div>

              <button type="button" id="wbMeterBtn" title="Multimeter: click 2 pins to measure Voltage ΔV & Continuity" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-lab-border bg-lab-surface text-amber-300 hover:text-white font-mono text-[11px] transition">
                <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 12l3.5-3.5"/><path d="M12 7v1M16 12h1M8 12H7"/></svg>
                <span>Meter</span>
              </button>
              <span id="wbMeterReadout" class="hidden font-mono text-[11px] px-2 py-0.5 rounded bg-amber-950/50 border border-amber-400/50 text-amber-200"></span>
              <button type="button" id="wbClearWiresBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px] text-lab-rose">Clear Wires</button>
            </div>
          </div>

          <!-- Visual Component Picker Drawer & ERC Drawer -->
          <div id="wbPartDrawer" class="hidden shrink-0 rounded-xl bg-lab-surface border border-sky-500/40 p-2.5 space-y-2"></div>
          <div id="wbErcDrawer" class="hidden shrink-0 rounded-xl bg-lab-surface border border-amber-500/40 p-2.5 space-y-1.5 text-xs"></div>

          <!-- Interactive Wokwi Dot-Grid Workbench (zoomable, pannable, full-height flex) -->
          <div id="wbCanvasViewport" class="relative flex-1 min-h-[280px] rounded-xl border border-lab-border bg-[#181a1f] overflow-hidden w-full cursor-grab">
            <div id="wbHintLine" class="pointer-events-none absolute top-2 left-2.5 z-40 px-2.5 py-0.5 rounded-lg studio-glass font-mono text-[10px] text-lab-muted max-w-[75%] truncate">
              Scroll to zoom · Drag background to pan · Click pin/wire to trace net · Right-click part/wire for actions
            </div>

            <!-- Right-Click Context Menu -->
            <div id="wbContextMenu" class="hidden fixed z-[90] w-48 rounded-xl border border-lab-border bg-lab-surface shadow-2xl p-1.5 space-y-1 font-mono text-[11px]"></div>

            <!-- Floating Draggable Mini 3D PiP Preview -->
            <div id="wbPip3dBox" class="hidden absolute top-10 right-2.5 z-40 w-60 rounded-xl border border-sky-400/60 bg-lab-surface/95 shadow-2xl overflow-hidden">
              <div id="wbPip3dHeader" class="h-6 px-2 bg-lab-bg border-b border-lab-border flex items-center justify-between cursor-move select-none font-mono text-[10px]">
                <span class="text-sky-300 font-semibold">Mini 3D Pose Preview</span>
                <button type="button" id="wbPip3dCloseBtn" class="text-lab-muted hover:text-white px-1">✕</button>
              </div>
              <canvas id="wbPip3dCanvas" width="240" height="150" class="w-full h-[145px] block bg-lab-bg"></canvas>
            </div>

            <div id="wbCanvas" class="relative w-[1400px] h-[820px] select-none origin-top-left" style="background-image: radial-gradient(rgba(148,163,184,0.18) 1px, transparent 1px); background-size: 20px 20px;">
              <svg id="wbWiresSvg" class="absolute inset-0 w-full h-full z-20 pointer-events-none" viewBox="0 0 1400 820"></svg>
              <div id="wbPartsLayer" class="absolute inset-0 z-10"></div>
              <div id="wbPinsLayer" class="absolute inset-0 z-30 pointer-events-none"></div>
              <div id="wbSmokeBadge" class="hidden absolute z-40 px-2.5 py-1 rounded-lg bg-rose-950/95 border border-rose-400 font-mono text-[11px] text-rose-200 shadow-lg pointer-events-none">
                OVER-VOLTAGE MAGIC SMOKE
              </div>
              <div id="wbPinTip" class="hidden absolute z-40 px-2.5 py-1 rounded-lg bg-lab-surface/95 border border-sky-400/60 font-mono text-[10px] text-white shadow-xl pointer-events-none"></div>
            </div>

            <!-- Canvas Zoom, Tidy, Snap & Floating Layers Popover HUD -->
            <div class="absolute bottom-2.5 right-2.5 z-40 flex items-center gap-1 rounded-lg studio-glass px-2 py-1 font-mono text-[11px]">
              <button type="button" id="wbZoomOutBtn" title="Zoom Out" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-white">−</button>
              <span id="wbZoomPct" class="px-1.5 text-sky-300 min-w-[42px] text-center">100%</span>
              <button type="button" id="wbZoomInBtn" title="Zoom In" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-white">+</button>
              <span class="text-slate-600">|</span>
              <button type="button" id="wbZoomFitBtn" title="Fit Circuit to Window" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200">Fit</button>
              <button type="button" id="wbZoom100Btn" title="Reset Zoom to 100%" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200">100%</button>
              <button type="button" id="wbTidyBtn" title="Tidy & Arrange Components into Clean Zones" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-emerald-300">Tidy</button>
              <span class="text-slate-600">|</span>
              <button type="button" id="wbSnapBtn" title="Toggle 10px Grid Snap" class="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300">Snap: ON</button>
              <span class="text-slate-600">|</span>
              <div class="relative">
                <button type="button" id="wbLayersMenuBtn" aria-expanded="false" title="Toggle component visibility layers" class="px-1.5 py-0.5 rounded hover:bg-white/10 text-slate-200 inline-flex items-center gap-1">
                  <svg viewBox="0 0 24 24" class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
                  <span>Layers ▾</span>
                </button>
                <div id="wbLayersMenu" class="hidden absolute bottom-full right-0 mb-2 w-60 z-50 rounded-xl border border-lab-border bg-lab-surface shadow-2xl p-2 space-y-1.5 font-mono text-[11px]">
                  <div class="flex items-center justify-between border-b border-lab-border/70 pb-1">
                    <span class="text-[10px] uppercase tracking-wider text-lab-muted">Circuit Layers</span>
                    <div class="flex items-center gap-1">
                      <button type="button" id="wbLayerAllBtn" title="Show all layers" class="ui-btn px-1.5 py-0.5 text-[10px]">All</button>
                      <button type="button" id="wbLayerModeBtn" title="Toggle whether hidden layers vanish or dim" class="ui-btn px-1.5 py-0.5 text-[10px]">Mode: Hide</button>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-1">
                    ${LAYER_DEFS.map(l => `
                      <button type="button" data-wb-layer="${l.id}" title="Click to toggle ${l.label} · Double-click to solo" class="px-2 py-1 rounded border border-sky-400/50 bg-sky-500/15 text-white text-left transition flex items-center gap-1.5">
                        <span class="inline-block w-2 h-2 rounded-full shrink-0" style="background:${l.color}"></span>
                        <span class="truncate">${l.label}</span>
                      </button>
                    `).join('')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- Inspector & Coach Drawers -->
          <div id="wbInspector" class="hidden shrink-0 rounded-xl bg-lab-inset border border-lab-border px-3 py-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"></div>
          <div id="wbChallengeBar" class="hidden shrink-0 rounded-xl bg-sky-950/40 border border-sky-400/50 px-3 py-2.5 space-y-1.5 text-xs"></div>
          <div id="wbFaultCoach" class="hidden shrink-0 rounded-xl bg-rose-950/45 border border-rose-400/60 px-3 py-2.5 space-y-1.5 text-xs"></div>
          <div id="wbLearnDrawer" class="hidden shrink-0 rounded-xl bg-lab-surface border border-sky-500/40 px-3.5 py-3 space-y-2 text-xs"></div>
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
  const inspectorEl = document.getElementById('wbInspector');
  const powerMeterEl = document.getElementById('wbPowerMeter');
  const meterBtnEl = document.getElementById('wbMeterBtn');
  const meterReadoutEl = document.getElementById('wbMeterReadout');
  const challengeBarEl = document.getElementById('wbChallengeBar');
  const faultCoachEl = document.getElementById('wbFaultCoach');
  const learnDrawerEl = document.getElementById('wbLearnDrawer');
  const codeExplainPanelEl = document.getElementById('wbCodeExplainPanel');

  instruments = createInstrumentsController({
    plotterCanvasEl: document.getElementById('wbPlotterCanvas'),
    logicCanvasEl: document.getElementById('wbLogicCanvas'),
    scopeCanvasEl: document.getElementById('wbScopeCanvas'),
    plotterEmptyEl: document.getElementById('wbPlotterEmpty'),
    logicEmptyEl: document.getElementById('wbLogicEmpty'),
    scopeEmptyEl: document.getElementById('wbScopeEmpty')
  });

  function setBenchDirty(isDirty) {
    benchDirty = Boolean(isDirty);
    const dot = document.getElementById('wbDirtyDot');
    if (dot) dot.classList.toggle('hidden', !benchDirty);
  }

  function updatePowerMeter() {
    if (!powerMeterEl) return;
    const est = estimatePowerBudget(state.components, state.ubecVolt, state.simStatus === 'running');
    powerMeterEl.textContent = est.label;
    powerMeterEl.className = `font-mono text-[10px] px-2 py-0.5 rounded border ${
      est.tone === 'rose' ? 'bg-rose-950/60 border-rose-400/50 text-rose-300' :
      est.tone === 'amber' ? 'bg-amber-950/60 border-amber-400/50 text-amber-300' :
      'bg-lab-surface border-lab-border text-emerald-300'
    }`;
    const thermals = estimateComponentThermals(state.components, state.ubecVolt, state.simStatus === 'running');
    const thermById = new Map(thermals.map(t => [t.id, t]));
    Object.entries(compDomMap).forEach(([id, wrap]) => {
      let badge = wrap.querySelector('[data-wb-therm]');
      const t = thermById.get(id);
      if (t) {
        if (!badge) {
          badge = document.createElement('div');
          badge.dataset.wbTherm = '1';
          badge.className = 'pointer-events-none mt-0.5 px-1.5 py-0.5 rounded font-mono text-[9px] text-center border';
          wrap.appendChild(badge);
        }
        badge.textContent = t.label;
        badge.className = `pointer-events-none mt-0.5 px-1.5 py-0.5 rounded font-mono text-[9px] text-center border ${
          t.hot ? 'bg-rose-950/90 border-rose-400/70 text-rose-200' : 'bg-amber-950/85 border-amber-400/60 text-amber-200'
        }`;
      } else if (badge) {
        badge.remove();
      }
    });
  }

  function appendSerial(text, tone = 'out', newline = true) {
    const str = String(text ?? '');
    if (!newline && state.serialLines.length && state.serialLines[state.serialLines.length - 1].partial) {
      state.serialLines[state.serialLines.length - 1].text += str;
    } else {
      state.serialLines.push({ text: str, tone, partial: !newline });
      if (state.serialLines.length > 140) state.serialLines.shift();
    }
    if (!newline) state.serialLines[state.serialLines.length - 1].partial = true;
    else if (state.serialLines.length) {
      state.serialLines[state.serialLines.length - 1].partial = false;
      if (instruments && tone === 'out') {
        instruments.recordSerialLine(state.serialLines[state.serialLines.length - 1].text);
      }
    }

    serialLogEl.innerHTML = state.serialLines.map(item => {
      const cls = item.tone === 'err' ? 'text-lab-rose' : item.tone === 'warn' ? 'text-lab-amber' : item.tone === 'ok' ? 'text-lab-emerald' : item.tone === 'info' ? 'text-sky-300' : 'text-lab-fg';
      return `<div class="${cls}">${item.text.replace(/</g, '&lt;')}</div>`;
    }).join('');
    serialLogEl.scrollTop = serialLogEl.scrollHeight;
  }

  function renderCustomBoardSvg(comp) {
    if (comp.type === 'breadboard') {
      return `
        <div class="rounded-lg border border-slate-600 bg-[#f1f5f9] shadow-lg overflow-hidden" style="width:312px;height:148px;">
          <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#0d1118] border-b border-slate-700 flex items-center justify-between font-mono text-[9px] text-slate-200 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold px-0.5">×</button>
          </div>
          <svg width="312" height="128" viewBox="0 0 312 128" xmlns="http://www.w3.org/2000/svg">
            <rect width="312" height="128" fill="#e2e8f0"/>
            <line x1="12" y1="8" x2="300" y2="8" stroke="#ef4444" stroke-width="1.5"/>
            <line x1="12" y1="32" x2="300" y2="32" stroke="#2563eb" stroke-width="1.5"/>
            <text x="8" y="17" fill="#dc2626" font-size="9" font-family="monospace" font-weight="bold">+</text>
            <text x="8" y="29" fill="#2563eb" font-size="9" font-family="monospace" font-weight="bold">-</text>
            <rect x="8" y="61" width="296" height="6" rx="2" fill="#94a3b8"/>
            <line x1="12" y1="98" x2="300" y2="98" stroke="#ef4444" stroke-width="1.5"/>
            <line x1="12" y1="122" x2="300" y2="122" stroke="#2563eb" stroke-width="1.5"/>
            <text x="8" y="107" fill="#dc2626" font-size="9" font-family="monospace" font-weight="bold">+</text>
            <text x="8" y="119" fill="#2563eb" font-size="9" font-family="monospace" font-weight="bold">-</text>
            ${[0, 1, 2, 3, 4, 5].map(i => `
              <circle cx="${26 + i * 52}" cy="14" r="3.4" fill="#1e293b"/>
              <circle cx="${26 + i * 52}" cy="26" r="3.4" fill="#1e293b"/>
              <circle cx="${26 + i * 52}" cy="104" r="3.4" fill="#1e293b"/>
              <circle cx="${26 + i * 52}" cy="116" r="3.4" fill="#1e293b"/>
            `).join('')}
            ${Array.from({ length: 10 }, (_, c) => `
              <rect x="${18 + c * 28}" y="38" width="12" height="22" rx="2" fill="#cbd5e1"/>
              <rect x="${18 + c * 28}" y="68" width="12" height="22" rx="2" fill="#cbd5e1"/>
              <circle cx="${24 + c * 28}" cy="44" r="3.4" fill="#1e293b"/>
              <circle cx="${24 + c * 28}" cy="56" r="3.4" fill="#1e293b"/>
              <circle cx="${24 + c * 28}" cy="74" r="3.4" fill="#1e293b"/>
              <circle cx="${24 + c * 28}" cy="86" r="3.4" fill="#1e293b"/>
            `).join('')}
          </svg>
        </div>`;
    }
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
    if (comp.type === 'dc_motor') {
      return `
        <div class="rounded-lg border border-amber-600/80 bg-[#18181b] shadow-lg overflow-hidden" style="width:140px;height:84px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#0f172a] border-b border-amber-500/40 flex items-center justify-between font-mono text-[8.5px] text-amber-300 cursor-move">
            <span class="truncate">${comp.label}</span>
            <span class="flex items-center gap-1 shrink-0">
              <span id="wbDcRpm_${comp.id}" class="text-[7.5px] text-slate-400">STOP</span>
              <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold">×</button>
            </span>
          </div>
          <svg width="140" height="68" viewBox="0 0 140 68" xmlns="http://www.w3.org/2000/svg">
            <rect x="10" y="12" width="70" height="44" rx="5" fill="#eab308" stroke="#a16207" stroke-width="1.5"/>
            <rect x="80" y="20" width="32" height="28" rx="4" fill="#cbd5e1" stroke="#475569"/>
            <g id="wbDcRotor_${comp.id}" style="transform-origin:38px 34px">
              <circle cx="38" cy="34" r="11" fill="#f8fafc" stroke="#475569" stroke-width="2"/>
              <line x1="27" y1="34" x2="49" y2="34" stroke="#0f172a" stroke-width="2.5"/>
              <line x1="38" y1="23" x2="38" y2="45" stroke="#ef4444" stroke-width="2"/>
            </g>
            <circle cx="126" cy="18" r="4.5" fill="#d1c479" stroke="#0f172a"/>
            <circle cx="126" cy="50" r="4.5" fill="#d1c479" stroke="#0f172a"/>
            <text x="115" y="21" text-anchor="end" fill="#fca5a5" font-size="8" font-family="monospace">M+</text>
            <text x="115" y="53" text-anchor="end" fill="#93c5fd" font-size="8" font-family="monospace">M-</text>
          </svg>
        </div>`;
    }
    if (comp.type === 'l298n') {
      return `
        <div class="rounded-lg border border-rose-700/80 bg-[#7f1d1d] shadow-lg overflow-hidden" style="width:220px;height:152px;">
          <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#450a0a] border-b border-rose-500/40 flex items-center justify-between font-mono text-[9px] text-rose-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <span class="flex items-center gap-1 shrink-0">
              <span id="wbDrvLedA_${comp.id}" class="inline-block w-2 h-2 rounded-full bg-slate-600" title="Channel A"></span>
              <span id="wbDrvLedB_${comp.id}" class="inline-block w-2 h-2 rounded-full bg-slate-600" title="Channel B"></span>
              <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
            </span>
          </div>
          <svg width="220" height="132" viewBox="0 0 220 132" xmlns="http://www.w3.org/2000/svg">
            <rect x="64" y="14" width="90" height="58" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
            ${[0,1,2,3,4,5].map(i => `<line x1="${72 + i * 14}" y1="18" x2="${72 + i * 14}" y2="68" stroke="#334155" stroke-width="4"/>`).join('')}
            <text x="109" y="88" text-anchor="middle" fill="#fecaca" font-size="9" font-family="monospace" font-weight="bold">L298N H-BRIDGE</text>
            <rect x="6" y="10" width="24" height="74" rx="3" fill="#2563eb"/>
            <text x="34" y="24" fill="#fef08a" font-size="7.5" font-family="monospace">12V</text>
            <text x="34" y="52" fill="#e2e8f0" font-size="7.5" font-family="monospace">GND</text>
            <text x="34" y="80" fill="#86efac" font-size="7.5" font-family="monospace">5V</text>
            <rect x="190" y="10" width="24" height="104" rx="3" fill="#2563eb"/>
            <text x="186" y="24" text-anchor="end" fill="#bae6fd" font-size="7.5" font-family="monospace">OUT1</text>
            <text x="186" y="48" text-anchor="end" fill="#bae6fd" font-size="7.5" font-family="monospace">OUT2</text>
            <text x="186" y="84" text-anchor="end" fill="#bae6fd" font-size="7.5" font-family="monospace">OUT3</text>
            <text x="186" y="108" text-anchor="end" fill="#bae6fd" font-size="7.5" font-family="monospace">OUT4</text>
            ${[52,76,100,124,148,172].map((px, idx) => `
              <circle cx="${px}" cy="118" r="4" fill="#d1c479" stroke="#0f172a"/>
              <text x="${px}" y="109" text-anchor="middle" fill="#fef08a" font-size="6.5" font-family="monospace">${['ENA','IN1','IN2','IN3','IN4','ENB'][idx]}</text>
            `).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'tb6612') {
      return `
        <div class="rounded-lg border border-rose-500/80 bg-[#881337] shadow-lg overflow-hidden" style="width:190px;height:136px;">
          <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#4c0519] border-b border-rose-400/40 flex items-center justify-between font-mono text-[9px] text-rose-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <span class="flex items-center gap-1 shrink-0">
              <span id="wbDrvLedA_${comp.id}" class="inline-block w-2 h-2 rounded-full bg-slate-600"></span>
              <span id="wbDrvLedB_${comp.id}" class="inline-block w-2 h-2 rounded-full bg-slate-600"></span>
              <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
            </span>
          </div>
          <svg width="190" height="116" viewBox="0 0 190 116" xmlns="http://www.w3.org/2000/svg">
            <rect x="64" y="20" width="60" height="44" rx="3" fill="#0f172a" stroke="#94a3b8"/>
            <text x="94" y="40" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-family="monospace" font-weight="bold">TB6612</text>
            <text x="94" y="53" text-anchor="middle" fill="#fb7185" font-size="7.5" font-family="monospace">MOSFET</text>
            ${[['VM',18],['VCC',40],['GND',62],['STBY',88]].map(([l,py]) => `<circle cx="16" cy="${py}" r="4" fill="#d1c479"/><text x="24" y="${py+3}" fill="#fde68a" font-size="7.5" font-family="monospace">${l}</text>`).join('')}
            ${[['AO1',18],['AO2',40],['BO1',70],['BO2',92]].map(([l,py]) => `<circle cx="174" cy="${py}" r="4" fill="#d1c479"/><text x="166" y="${py+3}" text-anchor="end" fill="#bae6fd" font-size="7.5" font-family="monospace">${l}</text>`).join('')}
            ${[50,74,98,122,146].map((px, idx) => `<circle cx="${px}" cy="104" r="4" fill="#d1c479"/><text x="${px}" y="95" text-anchor="middle" fill="#e2e8f0" font-size="6.5" font-family="monospace">${['PWMA','AIN1','AIN2','BIN1','PWMB'][idx]}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'a4988') {
      return `
        <div class="rounded-lg border border-rose-500/80 bg-[#9f1239] shadow-lg overflow-hidden" style="width:148px;height:126px;">
          <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#4c0519] border-b border-rose-400/40 flex items-center justify-between font-mono text-[9px] text-white cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="148" height="106" viewBox="0 0 148 106" xmlns="http://www.w3.org/2000/svg">
            <rect x="46" y="16" width="54" height="44" rx="3" fill="#1e293b" stroke="#94a3b8"/>
            <text x="73" y="37" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-family="monospace" font-weight="bold">A4988</text>
            <circle cx="73" cy="52" r="5" fill="#cbd5e1" stroke="#475569"/>
            ${[['VMOT',14],['GND',34],['VDD',64],['GND',84]].map(([l,py]) => `<circle cx="18" cy="${py}" r="4" fill="#d1c479"/><text x="25" y="${py+3}" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
            ${[['2B',14],['2A',32],['1A',50],['1B',68]].map(([l,py]) => `<circle cx="130" cy="${py}" r="4" fill="#d1c479"/><text x="123" y="${py+3}" text-anchor="end" fill="#bae6fd" font-size="7" font-family="monospace">${l}</text>`).join('')}
            <circle cx="56" cy="94" r="4" fill="#d1c479"/><text x="56" y="85" text-anchor="middle" fill="#86efac" font-size="7" font-family="monospace">STEP</text>
            <circle cx="94" cy="94" r="4" fill="#d1c479"/><text x="94" y="85" text-anchor="middle" fill="#fde047" font-size="7" font-family="monospace">DIR</text>
          </svg>
        </div>`;
    }
    if (comp.type === 'lipo_3s') {
      return `
        <div class="rounded-lg border border-amber-500/80 bg-[#18181b] shadow-lg overflow-hidden" style="width:178px;height:92px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-2 bg-[#0f172a] border-b border-amber-500/40 flex items-center justify-between font-mono text-[8.5px] text-amber-300 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold">×</button>
          </div>
          <svg width="178" height="76" viewBox="0 0 178 76" xmlns="http://www.w3.org/2000/svg">
            <rect x="8" y="8" width="128" height="60" rx="6" fill="#1e293b" stroke="#f59e0b" stroke-width="1.5"/>
            <text x="72" y="30" text-anchor="middle" fill="#fbbf24" font-size="11" font-family="monospace" font-weight="bold">3S LiPo 11.1V</text>
            <text x="72" y="46" text-anchor="middle" fill="#94a3b8" font-size="8.5" font-family="monospace">2200mAh 30C</text>
            <text x="72" y="59" text-anchor="middle" fill="#34d399" font-size="7.5" font-family="monospace">XT60 High Current</text>
            <line x1="136" y1="24" x2="158" y2="24" stroke="#ef4444" stroke-width="3.5"/>
            <line x1="136" y1="52" x2="158" y2="52" stroke="#64748b" stroke-width="3.5"/>
            <circle cx="162" cy="24" r="5" fill="#d1c479"/><circle cx="162" cy="52" r="5" fill="#d1c479"/>
          </svg>
        </div>`;
    }
    if (comp.type === 'buck_lm2596') {
      return `
        <div class="rounded-lg border border-sky-600/80 bg-[#0c4a6e] shadow-lg overflow-hidden" style="width:192px;height:102px;">
          <div data-wb-drag="${comp.id}" class="h-5 px-2 bg-[#082f49] border-b border-sky-400/40 flex items-center justify-between font-mono text-[9px] text-sky-200 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-rose-400 font-bold">×</button>
          </div>
          <svg width="192" height="82" viewBox="0 0 192 82" xmlns="http://www.w3.org/2000/svg">
            <rect x="46" y="14" width="38" height="38" rx="6" fill="#0f172a" stroke="#64748b"/>
            <text x="65" y="36" text-anchor="middle" fill="#cbd5e1" font-size="8" font-family="monospace">33µH</text>
            <rect x="94" y="14" width="22" height="24" rx="2" fill="#0284c7" stroke="#bae6fd"/>
            <circle cx="105" cy="20" r="3" fill="#fbbf24"/>
            <text x="96" y="62" text-anchor="middle" fill="#e0f2fe" font-size="8.5" font-family="monospace" font-weight="bold">LM2596 BUCK 3A</text>
            <circle cx="18" cy="18" r="5" fill="#d1c479"/><text x="27" y="21" fill="#fca5a5" font-size="8" font-family="monospace">IN+</text>
            <circle cx="18" cy="54" r="5" fill="#d1c479"/><text x="27" y="57" fill="#cbd5e1" font-size="8" font-family="monospace">IN-</text>
            <circle cx="174" cy="18" r="5" fill="#d1c479"/><text x="165" y="21" text-anchor="end" fill="#86efac" font-size="8" font-family="monospace">OUT+</text>
            <circle cx="174" cy="54" r="5" fill="#d1c479"/><text x="165" y="57" text-anchor="end" fill="#cbd5e1" font-size="8" font-family="monospace">OUT-</text>
          </svg>
        </div>`;
    }
    if (comp.type === 'mosfet_n') {
      return `
        <div class="rounded-lg border border-slate-600 bg-[#141923] shadow-lg overflow-hidden" style="width:118px;height:92px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#0d1118] border-b border-slate-700 flex items-center justify-between font-mono text-[8.5px] text-amber-300 cursor-move">
            <span class="truncate">IRLZ44N</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold">×</button>
          </div>
          <svg width="118" height="76" viewBox="0 0 118 76" xmlns="http://www.w3.org/2000/svg">
            <rect x="30" y="6" width="58" height="14" rx="2" fill="#cbd5e1" stroke="#64748b"/>
            <circle cx="59" cy="13" r="4" fill="#1e293b"/>
            <rect x="26" y="18" width="66" height="30" rx="2" fill="#0f172a" stroke="#475569"/>
            <text x="59" y="36" text-anchor="middle" fill="#e2e8f0" font-size="8.5" font-family="monospace" font-weight="bold">N-MOSFET</text>
            ${[['G',26],['D',59],['S',92]].map(([l,px]) => `<line x1="${px}" y1="48" x2="${px}" y2="62" stroke="#94a3b8" stroke-width="3"/><circle cx="${px}" cy="62" r="4.5" fill="#d1c479"/><text x="${px}" y="73" text-anchor="middle" fill="#38bdf8" font-size="8" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'diode_1n4007') {
      return `
        <div class="rounded-lg border border-slate-600 bg-[#141923] shadow-lg overflow-hidden" style="width:128px;height:62px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#0d1118] border-b border-slate-700 flex items-center justify-between font-mono text-[8px] text-slate-300 cursor-move">
            <span>1N4007</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-400 hover:text-rose-400 font-bold">×</button>
          </div>
          <svg width="128" height="46" viewBox="0 0 128 46" xmlns="http://www.w3.org/2000/svg">
            <line x1="16" y1="24" x2="112" y2="24" stroke="#94a3b8" stroke-width="2.5"/>
            <rect x="34" y="12" width="60" height="24" rx="4" fill="#0f172a" stroke="#475569"/>
            <rect x="78" y="12" width="10" height="24" fill="#e2e8f0"/>
            <circle cx="16" cy="24" r="4.5" fill="#d1c479"/><circle cx="112" cy="24" r="4.5" fill="#d1c479"/>
            <text x="16" y="40" text-anchor="middle" fill="#cbd5e1" font-size="7.5" font-family="monospace">A</text>
            <text x="112" y="40" text-anchor="middle" fill="#fef08a" font-size="7.5" font-family="monospace">K</text>
          </svg>
        </div>`;
    }
    if (comp.type === 'bno055') {
      return `
        <div class="rounded-lg border border-sky-500/80 bg-[#0369a1] shadow-lg overflow-hidden" style="width:136px;height:100px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#0c4a6e] border-b border-sky-400/40 flex items-center justify-between font-mono text-[8.5px] text-white cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="136" height="84" viewBox="0 0 136 84" xmlns="http://www.w3.org/2000/svg">
            <rect x="44" y="16" width="48" height="28" rx="3" fill="#0f172a" stroke="#38bdf8"/>
            <text x="68" y="33" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-family="monospace" font-weight="bold">BNO055</text>
            <text x="68" y="55" text-anchor="middle" fill="#bae6fd" font-size="7.5" font-family="monospace">9-DOF FUSION</text>
            ${[['VIN',26],['GND',54],['SDA',82],['SCL',110]].map(([l,px]) => `<circle cx="${px}" cy="70" r="4" fill="#d1c479"/><text x="${px}" y="62" text-anchor="middle" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'vl53l0x') {
      return `
        <div class="rounded-lg border border-purple-500/80 bg-[#581c87] shadow-lg overflow-hidden" style="width:136px;height:94px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#3b0764] border-b border-purple-400/40 flex items-center justify-between font-mono text-[8.5px] text-purple-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="136" height="78" viewBox="0 0 136 78" xmlns="http://www.w3.org/2000/svg">
            <rect x="42" y="12" width="52" height="28" rx="4" fill="#0f172a" stroke="#c084fc"/>
            <circle cx="58" cy="26" r="5" fill="#a855f7"/><circle cx="78" cy="26" r="5" fill="#1e1b4b" stroke="#c084fc"/>
            <text x="68" y="51" text-anchor="middle" fill="#f3e8ff" font-size="7.5" font-family="monospace">LASER ToF 2m</text>
            ${[['VIN',24],['GND',50],['SCL',78],['SDA',108]].map(([l,px]) => `<circle cx="${px}" cy="64" r="4" fill="#d1c479"/><text x="${px}" y="57" text-anchor="middle" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'ina219') {
      return `
        <div class="rounded-lg border border-emerald-600/80 bg-[#065f46] shadow-lg overflow-hidden" style="width:162px;height:106px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#022c22] border-b border-emerald-400/40 flex items-center justify-between font-mono text-[8.5px] text-emerald-200 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="162" height="90" viewBox="0 0 162 90" xmlns="http://www.w3.org/2000/svg">
            <rect x="52" y="12" width="52" height="24" rx="2" fill="#0f172a" stroke="#34d399"/>
            <text x="78" y="27" text-anchor="middle" fill="#fef08a" font-size="8.5" font-family="monospace" font-weight="bold">R100 0.1Ω</text>
            <text x="116" y="48" text-anchor="middle" fill="#a7f3d0" font-size="8" font-family="monospace">INA219 I/V</text>
            <circle cx="18" cy="24" r="5" fill="#d1c479"/><text x="27" y="27" fill="#fca5a5" font-size="7.5" font-family="monospace">IN+</text>
            <circle cx="18" cy="56" r="5" fill="#d1c479"/><text x="27" y="59" fill="#fde68a" font-size="7.5" font-family="monospace">IN-</text>
            ${[['VCC',52],['GND',80],['SCL',108],['SDA',136]].map(([l,px]) => `<circle cx="${px}" cy="76" r="4" fill="#d1c479"/><text x="${px}" y="68" text-anchor="middle" fill="#e2e8f0" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'hc05') {
      return `
        <div class="rounded-lg border border-blue-500/80 bg-[#1d4ed8] shadow-lg overflow-hidden" style="width:158px;height:106px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#1e3a8a] border-b border-blue-400/40 flex items-center justify-between font-mono text-[8.5px] text-white cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="158" height="90" viewBox="0 0 158 90" xmlns="http://www.w3.org/2000/svg">
            <rect x="14" y="10" width="96" height="42" rx="4" fill="#16a34a" stroke="#86efac"/>
            <path d="M116 14 h16 v8 h-10 v8 h10 v8 h-16" fill="none" stroke="#fde047" stroke-width="2.5"/>
            <text x="62" y="34" text-anchor="middle" fill="#ffffff" font-size="9.5" font-family="monospace" font-weight="bold">HC-05 BT</text>
            ${[['VCC',34],['GND',64],['TXD',94],['RXD',124]].map(([l,px]) => `<circle cx="${px}" cy="76" r="4" fill="#d1c479"/><text x="${px}" y="68" text-anchor="middle" fill="#dbeafe" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'lidar') {
      return `
        <div class="rounded-lg border border-rose-500/80 bg-[#1e293b] shadow-lg overflow-hidden" style="width:166px;height:112px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#881337] border-b border-rose-400/40 flex items-center justify-between font-mono text-[8.5px] text-rose-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="166" height="96" viewBox="0 0 166 96" xmlns="http://www.w3.org/2000/svg">
            <circle cx="83" cy="34" r="22" fill="#0f172a" stroke="#fb7185" stroke-width="2"/>
            <circle cx="83" cy="34" r="10" fill="#be123c" stroke="#fda4af"/>
            <text x="83" y="37" text-anchor="middle" fill="#fff1f2" font-size="7.5" font-family="monospace" font-weight="bold">360°</text>
            ${[['5V',24],['GND',54],['TX',84],['RX',114],['PWM',144]].map(([l,px]) => `<circle cx="${px}" cy="82" r="4" fill="#d1c479"/><text x="${px}" y="74" text-anchor="middle" fill="#fecdd3" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'gyro_stabilizer') {
      return `
        <div class="rounded-lg border border-amber-500/80 bg-[#1e293b] shadow-lg overflow-hidden" style="width:162px;height:110px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#78350f] border-b border-amber-400/40 flex items-center justify-between font-mono text-[8.5px] text-amber-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="162" height="94" viewBox="0 0 162 94" xmlns="http://www.w3.org/2000/svg">
            <circle cx="81" cy="34" r="21" fill="none" stroke="#94a3b8" stroke-width="2.5"/>
            <circle cx="81" cy="34" r="14" fill="#f59e0b" stroke="#fef08a"/>
            <line x1="69" y1="34" x2="93" y2="34" stroke="#0f172a" stroke-width="2.5"/>
            <text x="81" y="37" text-anchor="middle" fill="#0f172a" font-size="7.5" font-family="monospace" font-weight="bold">CMG</text>
            ${[['5V',28],['GND',62],['PWM',98],['DIR',134]].map(([l,px]) => `<circle cx="${px}" cy="80" r="4" fill="#d1c479"/><text x="${px}" y="72" text-anchor="middle" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'bno085') {
      return `
        <div class="rounded-lg border border-violet-500/80 bg-[#5b21b6] shadow-lg overflow-hidden" style="width:136px;height:100px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#3b0764] border-b border-violet-400/40 flex items-center justify-between font-mono text-[8.5px] text-violet-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="136" height="84" viewBox="0 0 136 84" xmlns="http://www.w3.org/2000/svg">
            <rect x="44" y="14" width="48" height="28" rx="3" fill="#0f172a" stroke="#c4b5fd"/>
            <text x="68" y="31" text-anchor="middle" fill="#f8fafc" font-size="8.5" font-family="monospace" font-weight="bold">BNO085</text>
            <text x="68" y="53" text-anchor="middle" fill="#ddd6fe" font-size="7.5" font-family="monospace">9-DOF IMU</text>
            ${[['VIN',26],['GND',54],['SDA',82],['SCL',110]].map(([l,px]) => `<circle cx="${px}" cy="70" r="4" fill="#d1c479"/><text x="${px}" y="62" text-anchor="middle" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'esp32cam') {
      return `
        <div class="rounded-lg border border-sky-500/80 bg-[#0f172a] shadow-lg overflow-hidden" style="width:156px;height:108px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#0369a1] border-b border-sky-400/40 flex items-center justify-between font-mono text-[8.5px] text-white cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="156" height="92" viewBox="0 0 156 92" xmlns="http://www.w3.org/2000/svg">
            <rect x="52" y="10" width="52" height="38" rx="4" fill="#1e293b" stroke="#38bdf8"/>
            <circle cx="78" cy="29" r="11" fill="#020617" stroke="#94a3b8" stroke-width="2"/>
            <circle cx="78" cy="29" r="5" fill="#0284c7"/>
            <rect x="112" y="14" width="12" height="12" rx="2" fill="#fef08a"/>
            ${[['5V',24],['GND',52],['U0T',80],['U0R',108],['IO0',136]].map(([l,px]) => `<circle cx="${px}" cy="78" r="4" fill="#d1c479"/><text x="${px}" y="70" text-anchor="middle" fill="#bae6fd" font-size="6.8" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'gps_neo') {
      return `
        <div class="rounded-lg border border-blue-500/80 bg-[#1e40af] shadow-lg overflow-hidden" style="width:164px;height:108px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#1e3a8a] border-b border-blue-400/40 flex items-center justify-between font-mono text-[8.5px] text-blue-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="164" height="92" viewBox="0 0 164 92" xmlns="http://www.w3.org/2000/svg">
            <rect x="52" y="8" width="60" height="40" rx="3" fill="#d6d3d1" stroke="#78716c" stroke-width="1.5"/>
            <circle cx="82" cy="28" r="4" fill="#facc15"/>
            <text x="82" y="58" text-anchor="middle" fill="#dbeafe" font-size="7.5" font-family="monospace" font-weight="bold">NEO-M8N GPS+MAG</text>
            ${[['VCC',22],['GND',48],['TXD',74],['RXD',100],['SDA',126],['SCL',150]].map(([l,px]) => `<circle cx="${px}" cy="78" r="3.8" fill="#d1c479"/><text x="${px}" y="70" text-anchor="middle" fill="#fef08a" font-size="6.5" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'fsr_foot') {
      return `
        <div class="rounded-lg border border-teal-500/80 bg-[#115e59] shadow-lg overflow-hidden" style="width:136px;height:96px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#134e4a] border-b border-teal-400/40 flex items-center justify-between font-mono text-[8.5px] text-teal-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="136" height="80" viewBox="0 0 136 80" xmlns="http://www.w3.org/2000/svg">
            <circle cx="68" cy="24" r="15" fill="#0f172a" stroke="#5eead4" stroke-width="1.5"/>
            <circle cx="68" cy="24" r="8" fill="#14b8a6" opacity="0.6"/>
            <text x="68" y="48" text-anchor="middle" fill="#ccfbf1" font-size="7.2" font-family="monospace">FSR402 FORCE</text>
            ${[['VCC',24],['GND',54],['AO',84],['DO',114]].map(([l,px]) => `<circle cx="${px}" cy="66" r="4" fill="#d1c479"/><text x="${px}" y="58" text-anchor="middle" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'lora_sx1278') {
      return `
        <div class="rounded-lg border border-indigo-500/80 bg-[#312e81] shadow-lg overflow-hidden" style="width:164px;height:108px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#1e1b4b] border-b border-indigo-400/40 flex items-center justify-between font-mono text-[8.5px] text-indigo-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="164" height="92" viewBox="0 0 164 92" xmlns="http://www.w3.org/2000/svg">
            <rect x="44" y="10" width="76" height="36" rx="3" fill="#94a3b8" stroke="#e2e8f0"/>
            <text x="82" y="31" text-anchor="middle" fill="#0f172a" font-size="8.5" font-family="monospace" font-weight="bold">SX1278 LoRa</text>
            <text x="82" y="57" text-anchor="middle" fill="#c7d2fe" font-size="7" font-family="monospace">433/915MHz SPI RF</text>
            ${[['3V3',22],['GND',48],['MOSI',74],['MISO',100],['SCK',126],['NSS',150]].map(([l,px]) => `<circle cx="${px}" cy="78" r="3.8" fill="#d1c479"/><text x="${px}" y="70" text-anchor="middle" fill="#fef08a" font-size="6.2" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'bms_2s') {
      return `
        <div class="rounded-lg border border-emerald-500/80 bg-[#064e3b] shadow-lg overflow-hidden" style="width:162px;height:104px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#022c22] border-b border-emerald-400/40 flex items-center justify-between font-mono text-[8.5px] text-emerald-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="162" height="88" viewBox="0 0 162 88" xmlns="http://www.w3.org/2000/svg">
            <rect x="48" y="18" width="66" height="48" rx="4" fill="#0f172a" stroke="#34d399"/>
            <text x="81" y="39" text-anchor="middle" fill="#6ee7b7" font-size="8.5" font-family="monospace" font-weight="bold">2S BMS 8A</text>
            <text x="81" y="53" text-anchor="middle" fill="#a7f3d0" font-size="7" font-family="monospace">PROTECTION</text>
            ${[['B+',20],['BM',42],['B-',64]].map(([l,py]) => `<circle cx="18" cy="${py}" r="4.2" fill="#d1c479"/><text x="27" y="${py+3}" fill="#fca5a5" font-size="7" font-family="monospace">${l}</text>`).join('')}
            ${[['P+',28],['P-',58]].map(([l,py]) => `<circle cx="144" cy="${py}" r="4.2" fill="#d1c479"/><text x="124" y="${py+3}" fill="#fde68a" font-size="7" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'dual_ubec') {
      return `
        <div class="rounded-lg border border-emerald-500/80 bg-[#064e3b] shadow-lg overflow-hidden" style="width:168px;height:102px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#022c22] border-b border-emerald-400/40 flex items-center justify-between font-mono text-[8.5px] text-emerald-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="168" height="86" viewBox="0 0 168 86" xmlns="http://www.w3.org/2000/svg">
            <rect x="46" y="14" width="76" height="54" rx="4" fill="#0f172a" stroke="#10b981"/>
            <text x="84" y="37" text-anchor="middle" fill="#34d399" font-size="8.5" font-family="monospace" font-weight="bold">UBEC2 +8A</text>
            <text x="84" y="51" text-anchor="middle" fill="#a7f3d0" font-size="7" font-family="monospace">16A DUAL RAIL</text>
            ${[['VIN+',28],['VIN-',56]].map(([l,py]) => `<circle cx="18" cy="${py}" r="4.2" fill="#d1c479"/><text x="27" y="${py+3}" fill="#fca5a5" font-size="6.8" font-family="monospace">${l}</text>`).join('')}
            ${[['VOUT',28],['GND',56]].map(([l,py]) => `<circle cx="150" cy="${py}" r="4.2" fill="#d1c479"/><text x="125" y="${py+3}" fill="#fde68a" font-size="6.8" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'stereo_depth') {
      return `
        <div class="rounded-lg border border-sky-500/80 bg-[#0c4a6e] shadow-lg overflow-hidden" style="width:176px;height:106px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#082f49] border-b border-sky-400/40 flex items-center justify-between font-mono text-[8.5px] text-sky-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="176" height="90" viewBox="0 0 176 90" xmlns="http://www.w3.org/2000/svg">
            <rect x="26" y="10" width="124" height="38" rx="6" fill="#0f172a" stroke="#38bdf8"/>
            <circle cx="52" cy="29" r="9" fill="#020617" stroke="#38bdf8" stroke-width="1.5"/>
            <circle cx="88" cy="29" r="6" fill="#1e293b" stroke="#94a3b8"/>
            <circle cx="124" cy="29" r="9" fill="#020617" stroke="#38bdf8" stroke-width="1.5"/>
            <text x="88" y="57" text-anchor="middle" fill="#bae6fd" font-size="7" font-family="monospace">OAK-D STEREO RGBD</text>
            ${[['5V',26],['GND',64],['TX',104],['RX',142]].map(([l,px]) => `<circle cx="${px}" cy="76" r="4" fill="#d1c479"/><text x="${px}" y="68" text-anchor="middle" fill="#fde68a" font-size="6.8" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'elrs_rx') {
      return `
        <div class="rounded-lg border border-indigo-500/80 bg-[#312e81] shadow-lg overflow-hidden" style="width:156px;height:98px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#1e1b4b] border-b border-indigo-400/40 flex items-center justify-between font-mono text-[8.5px] text-indigo-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="156" height="82" viewBox="0 0 156 82" xmlns="http://www.w3.org/2000/svg">
            <line x1="18" y1="24" x2="18" y2="6" stroke="#fbbf24" stroke-width="2.5"/>
            <rect x="34" y="12" width="88" height="32" rx="4" fill="#0f172a" stroke="#818cf8"/>
            <text x="78" y="31" text-anchor="middle" fill="#c7d2fe" font-size="8" font-family="monospace" font-weight="bold">ELRS CRSF</text>
            ${[['5V',24],['GND',58],['TX',94],['RX',130]].map(([l,px]) => `<circle cx="${px}" cy="68" r="4" fill="#d1c479"/><text x="${px}" y="60" text-anchor="middle" fill="#fde68a" font-size="6.8" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'foot_fsr_hub') {
      return `
        <div class="rounded-lg border border-emerald-500/80 bg-[#065f46] shadow-lg overflow-hidden" style="width:178px;height:108px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#064e3b] border-b border-emerald-400/40 flex items-center justify-between font-mono text-[8.5px] text-emerald-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="178" height="92" viewBox="0 0 178 92" xmlns="http://www.w3.org/2000/svg">
            <rect x="28" y="12" width="122" height="38" rx="4" fill="#0f172a" stroke="#34d399"/>
            <text x="89" y="29" text-anchor="middle" fill="#6ee7b7" font-size="8" font-family="monospace" font-weight="bold">4x FOOT FSR HUB</text>
            <text x="89" y="42" text-anchor="middle" fill="#a7f3d0" font-size="6.8" font-family="monospace">SLOPE GRIP SENSE</text>
            ${[['VCC',22],['GND',50],['FL',78],['FR',104],['RL',130],['RR',156]].map(([l,px]) => `<circle cx="${px}" cy="78" r="3.8" fill="#d1c479"/><text x="${px}" y="69" text-anchor="middle" fill="#fde68a" font-size="6.2" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'as5600_hub') {
      return `
        <div class="rounded-lg border border-teal-500/80 bg-[#134e4a] shadow-lg overflow-hidden" style="width:174px;height:104px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#042f2e] border-b border-teal-400/40 flex items-center justify-between font-mono text-[8.5px] text-teal-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="174" height="88" viewBox="0 0 174 88" xmlns="http://www.w3.org/2000/svg">
            <circle cx="87" cy="29" r="16" fill="#0f172a" stroke="#2dd4bf" stroke-width="1.5"/>
            <text x="87" y="32" text-anchor="middle" fill="#5eead4" font-size="7.5" font-family="monospace" font-weight="bold">AS5600</text>
            <text x="87" y="55" text-anchor="middle" fill="#99f6e4" font-size="6.8" font-family="monospace">12-BIT MAG ENCODER</text>
            ${[['3V3',22],['GND',56],['SDA',90],['SCL',124],['OUT',154]].map(([l,px]) => `<circle cx="${px}" cy="74" r="3.8" fill="#d1c479"/><text x="${px}" y="66" text-anchor="middle" fill="#fde68a" font-size="6.4" font-family="monospace">${l}</text>`).join('')}
          </svg>
        </div>`;
    }
    if (comp.type === 'pca9548a') {
      return `
        <div class="rounded-lg border border-purple-500/80 bg-[#4c1d95] shadow-lg overflow-hidden" style="width:176px;height:104px;">
          <div data-wb-drag="${comp.id}" class="h-4 px-1.5 bg-[#2e1065] border-b border-purple-400/40 flex items-center justify-between font-mono text-[8.5px] text-purple-100 cursor-move">
            <span class="truncate">${comp.label}</span>
            <button type="button" data-wb-remove="${comp.id}" title="Remove part" class="text-slate-300 hover:text-white font-bold">×</button>
          </div>
          <svg width="176" height="88" viewBox="0 0 176 88" xmlns="http://www.w3.org/2000/svg">
            <rect x="42" y="12" width="92" height="36" rx="4" fill="#0f172a" stroke="#c084fc"/>
            <text x="88" y="29" text-anchor="middle" fill="#e9d5ff" font-size="8" font-family="monospace" font-weight="bold">PCA9548A</text>
            <text x="88" y="42" text-anchor="middle" fill="#d8b4fe" font-size="6.8" font-family="monospace">8-CH I2C MUX</text>
            ${[['VIN',22],['GND',52],['SDA',82],['SCL',110],['SD0',136],['SC0',160]].map(([l,px]) => `<circle cx="${px}" cy="74" r="3.8" fill="#d1c479"/><text x="${px}" y="66" text-anchor="middle" fill="#fde68a" font-size="6.2" font-family="monospace">${l}</text>`).join('')}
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
    if (isServoType(comp.type)) {
      const spec = SERVO_SPECS[comp.type] || SERVO_SPECS.servo;
      el.horn = (comp.props && comp.props.horn) || spec.defaultHorn || 'single';
      el.angle = 90;
      el.hornColor = spec.hornColor;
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
    } else if (comp.type === 'lcd2004') {
      el.pins = 'i2c';
      el.rows = 4;
      el.cols = 20;
      el.numRows = 4;
      el.numCols = 20;
      el.backlight = true;
      el.characters = new Uint8Array(80);
      el.text = '20x4 I2C LCD Ready  '.padEnd(80, ' ');
    } else if (comp.type === 'led_ring') {
      el.pixels = (comp.props && comp.props.pixels) || 16;
    } else if (comp.type === 'sevenseg') {
      el.digits = (comp.props && comp.props.digits) || 1;
      el.color = (comp.props && comp.props.color) || 'red';
    } else if (comp.type === 'neopixel') {
      const rgb = (comp.props && comp.props.rgb) || [0, 0.8, 1];
      el.r = rgb[0];
      el.g = rgb[1];
      el.b = rgb[2];
    } else if (comp.type === 'stepper') {
      comp.angle = (comp.props && comp.props.angle) || 0;
      el.angle = comp.angle;
      el.arrow = 'black';
    } else if (comp.type === 'slide_pot') {
      el.min = 0;
      el.max = 1023;
      el.value = 512;
      comp.potValue = 512;
      el.addEventListener('input', () => {
        comp.potValue = Number(el.value || 0);
      });
    } else if (comp.type === 'rotary_enc') {
      comp.angle = 0;
      comp.pressed = false;
      el.addEventListener('rotate-cw', () => { comp.angle = (comp.angle || 0) + 18; });
      el.addEventListener('rotate-ccw', () => { comp.angle = (comp.angle || 0) - 18; });
      el.addEventListener('button-press', () => { comp.pressed = true; el.pressed = true; });
      el.addEventListener('button-release', () => { comp.pressed = false; el.pressed = false; });
    } else if (comp.type === 'photoresistor') {
      comp.analogVal = (comp.props && comp.props.analogVal !== undefined) ? Number(comp.props.analogVal) : 640;
      el.ledPower = true;
      el.ledDO = comp.analogVal > 512;
    } else if (comp.type === 'ntc_temp') {
      comp.tempC = (comp.props && comp.props.tempC !== undefined) ? Number(comp.props.tempC) : 25;
      comp.analogVal = Math.max(0, Math.min(1023, Math.round(512 + (25 - comp.tempC) * 12)));
    } else if (comp.type === 'gas_sensor') {
      comp.alert = Boolean(comp.props && comp.props.alert);
      el.ledPower = true;
      el.ledD0 = comp.alert;
    } else if (comp.type === 'flame_sensor') {
      comp.alert = Boolean(comp.props && comp.props.alert);
      el.ledPower = true;
      el.ledSignal = comp.alert;
    } else if (comp.type === 'sound_sensor') {
      comp.alert = Boolean(comp.props && comp.props.alert);
      el.led1 = true;
      el.led2 = comp.alert;
    } else if (comp.type === 'keypad') {
      el.addEventListener('button-press', e => {
        const key = (e.detail && e.detail.key) || e.detail || '';
        if (key) keypadQueue.push(String(key));
      });
    }
    el.addEventListener('pininfo-change', () => {
      requestAnimationFrame(() => {
        if (!disposed) syncAllPinsAndWires();
      });
    });
    return el;
  }

  function isCompLayerVisible(comp) {
    const def = PART_MAP[comp.type];
    const layerId = (def && def.layer) || 'sensors';
    return state.layers[layerId] !== false;
  }

  function applyLayerVisibility() {
    state.components.forEach(comp => {
      const wrap = compDomMap[comp.id];
      if (!wrap) return;
      const vis = isCompLayerVisible(comp);
      if (vis) {
        wrap.style.display = '';
        wrap.style.opacity = '1';
        wrap.style.pointerEvents = '';
      } else if (state.layerMode === 'dim') {
        wrap.style.display = '';
        wrap.style.opacity = '0.14';
        wrap.style.pointerEvents = 'none';
      } else {
        wrap.style.display = 'none';
      }
    });

    if (pinsLayer) {
      pinsLayer.style.display = state.layers.pins ? '' : 'none';
      pinsLayer.querySelectorAll('[data-wb-pin]').forEach(btn => {
        const compId = btn.dataset.wbPin.split(':')[0];
        const comp = state.components.find(c => c.id === compId);
        const vis = comp ? isCompLayerVisible(comp) : true;
        if (vis) {
          btn.style.display = '';
          btn.style.opacity = '1';
          btn.style.pointerEvents = 'auto';
        } else if (state.layerMode === 'dim') {
          btn.style.display = '';
          btn.style.opacity = '0.12';
          btn.style.pointerEvents = 'none';
        } else {
          btn.style.display = 'none';
        }
      });
    }

    if (wiresSvg) {
      wiresSvg.style.display = state.layers.wires ? '' : 'none';
    }

    hostEl.querySelectorAll('[data-wb-layer]').forEach(btn => {
      const lid = btn.dataset.wbLayer;
      const def = LAYER_DEFS.find(x => x.id === lid);
      const act = state.layers[lid] !== false;
      btn.className = `px-2 py-1 rounded border text-left transition flex items-center gap-1.5 ${
        act
          ? 'border-sky-400/50 bg-sky-500/15 text-white'
          : 'border-lab-border bg-lab-surface text-lab-muted opacity-55 hover:text-white'
      }`;
      if (def) {
        const dot = btn.querySelector('span');
        if (dot) dot.style.background = def.color;
      }
    });
    const modeBtn = document.getElementById('wbLayerModeBtn');
    if (modeBtn) modeBtn.textContent = `Mode: ${state.layerMode === 'dim' ? 'Dim' : 'Hide'}`;
  }

  function setLayerVisible(layerId, visible) {
    if (!Object.prototype.hasOwnProperty.call(state.layers, layerId)) return;
    state.layers[layerId] = Boolean(visible);
    renderWiresSvg();
    applyLayerVisibility();
  }

  function soloLayer(layerId) {
    Object.keys(state.layers).forEach(k => {
      if (k === 'wires' || k === 'pins') state.layers[k] = true;
      else state.layers[k] = (k === layerId);
    });
    renderWiresSvg();
    applyLayerVisibility();
  }

  function resetLayers() {
    Object.keys(state.layers).forEach(k => { state.layers[k] = true; });
    renderWiresSvg();
    applyLayerVisibility();
  }

  function setLayerMode(mode) {
    state.layerMode = mode === 'dim' ? 'dim' : 'hide';
    renderWiresSvg();
    applyLayerVisibility();
  }

  function searchParts(query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return PART_CATALOG.slice();
    const terms = q.split(/\s+/).filter(Boolean);
    return PART_CATALOG.filter(p => {
      const hay = `${p.label} ${p.type} ${p.category} ${p.layer} ${p.keywords || ''}`.toLowerCase();
      return terms.every(t => hay.includes(t));
    });
  }

  function rotateComponent(compId, deltaDeg = 90) {
    const comp = state.components.find(c => c.id === compId);
    if (!comp) return null;
    pushHistory();
    comp.rot = (((Number(comp.rot || 0) + Number(deltaDeg)) % 360) + 360) % 360;
    renderAllComponents();
    requestAnimationFrame(() => { if (!disposed) syncAllPinsAndWires(); });
    return comp.rot;
  }

  function duplicateComponent(compId) {
    const comp = state.components.find(c => c.id === compId);
    if (!comp) return null;
    return addComponent(comp.type, {
      label: `${comp.label} Copy`,
      x: Math.min(1240, comp.x + 30),
      y: Math.min(680, comp.y + 30),
      rot: comp.rot || 0,
      props: JSON.parse(JSON.stringify(comp.props || {}))
    });
  }

  function updateInspector() {
    if (!inspectorEl) return;
    const comp = state.components.find(c => c.id === state.selectedCompId);
    if (!comp) {
      inspectorEl.classList.add('hidden');
      inspectorEl.innerHTML = '';
      return;
    }
    inspectorEl.classList.remove('hidden');

    let contextual = '';
    if (comp.type === 'pca9685') {
      const addr = (comp.props && comp.props.addr) || '0x40';
      contextual = `<label class="flex items-center gap-1 text-lab-muted">I2C:<select id="wbInspAddr" class="bg-lab-surface border border-lab-border rounded px-1.5 py-0.5 text-sky-300">${['0x40','0x41','0x42','0x43','0x44','0x45'].map(a => `<option value="${a}" ${addr===a?'selected':''}>${a}</option>`).join('')}</select></label>`;
    } else if (comp.type === 'resistor') {
      const val = String((comp.props && comp.props.value) || '220');
      contextual = `<label class="flex items-center gap-1 text-lab-muted">Ω:<select id="wbInspRes" class="bg-lab-surface border border-lab-border rounded px-1.5 py-0.5 text-sky-300">${['100','220','330','1000','4700','10000'].map(v => `<option value="${v}" ${val===v?'selected':''}>${v}Ω</option>`).join('')}</select></label>`;
    } else if (comp.type === 'led') {
      const col = (comp.props && comp.props.color) || 'red';
      contextual = `<label class="flex items-center gap-1 text-lab-muted">Color:<select id="wbInspLed" class="bg-lab-surface border border-lab-border rounded px-1.5 py-0.5 text-amber-300">${['red','green','blue','yellow','white'].map(c => `<option value="${c}" ${col===c?'selected':''}>${c}</option>`).join('')}</select></label>`;
    } else if (comp.type === 'ultrasonic') {
      const d = Number(comp.distCm !== undefined ? comp.distCm : 42);
      contextual = `<label class="flex items-center gap-1.5 text-lab-muted">Dist: <input id="wbInspSlider" type="range" min="2" max="400" value="${d}" class="w-28 accent-sky-400"/> <span id="wbInspVal" class="text-cyan-300 w-11">${d}cm</span></label>`;
    } else if (comp.type === 'pot' || comp.type === 'slide_pot' || comp.type === 'photoresistor') {
      const key = comp.type === 'photoresistor' ? 'analogVal' : 'potValue';
      const v = Number(comp[key] !== undefined ? comp[key] : 512);
      contextual = `<label class="flex items-center gap-1.5 text-lab-muted">Val: <input id="wbInspSlider" type="range" min="0" max="1023" value="${v}" class="w-28 accent-sky-400"/> <span id="wbInspVal" class="text-sky-300 w-10">${v}</span></label>`;
    } else if (comp.type === 'dht22' || comp.type === 'ntc_temp') {
      const t = Number(comp.tempC !== undefined ? comp.tempC : 24);
      contextual = `<label class="flex items-center gap-1.5 text-lab-muted">Temp: <input id="wbInspSlider" type="range" min="-10" max="60" value="${t}" class="w-24 accent-amber-400"/> <span id="wbInspVal" class="text-amber-300 w-10">${t}°C</span></label>`;
    }

    inspectorEl.innerHTML = `
      <div class="flex flex-wrap items-center gap-2">
        <span class="text-[10px] uppercase text-sky-400 font-semibold">${comp.type}</span>
        <input id="wbInspLabel" type="text" value="${String(comp.label).replace(/"/g, '&quot;')}" class="bg-lab-surface border border-lab-border rounded px-2 py-0.5 text-white w-36 focus:outline-none focus:border-sky-400" />
        ${contextual}
      </div>
      <div class="flex items-center gap-1.5">
        <span class="text-lab-muted text-[10px]">${comp.rot || 0}°</span>
        <button type="button" id="wbInspLearnBtn" title="How this component works & pinout guide" class="px-2 py-0.5 rounded border border-sky-400/50 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-[10px] font-semibold">? Learn</button>
        <button type="button" id="wbInspRotBtn" title="Rotate 90° (R)" class="ui-btn px-2 py-0.5 text-[10px]">↻ Rotate 90°</button>
        <button type="button" id="wbInspDupBtn" title="Duplicate (Ctrl+D)" class="ui-btn px-2 py-0.5 text-[10px]">⧉ Duplicate</button>
        <button type="button" id="wbInspDelBtn" title="Delete (Del)" class="ui-btn px-2 py-0.5 text-[10px] text-lab-rose">✕ Delete</button>
      </div>
    `;

    document.getElementById('wbInspLabel').addEventListener('change', e => {
      comp.label = e.target.value.trim() || comp.label;
      renderAllComponents();
      syncAllPinsAndWires();
    });
    document.getElementById('wbInspLearnBtn').addEventListener('click', () => openComponentGuide(comp.type, comp.id));
    document.getElementById('wbInspRotBtn').addEventListener('click', () => rotateComponent(comp.id, 90));
    document.getElementById('wbInspDupBtn').addEventListener('click', () => duplicateComponent(comp.id));
    document.getElementById('wbInspDelBtn').addEventListener('click', () => removeComponent(comp.id));

    const addrSel = document.getElementById('wbInspAddr');
    if (addrSel) addrSel.addEventListener('change', e => {
      comp.props = { ...(comp.props || {}), addr: e.target.value };
      renderAllComponents();
      syncAllPinsAndWires();
    });
    const resSel = document.getElementById('wbInspRes');
    if (resSel) resSel.addEventListener('change', e => {
      comp.props = { ...(comp.props || {}), value: e.target.value };
      if (wokwiElMap[comp.id]) wokwiElMap[comp.id].value = e.target.value;
      renderAllComponents();
    });
    const ledSel = document.getElementById('wbInspLed');
    if (ledSel) ledSel.addEventListener('change', e => {
      comp.props = { ...(comp.props || {}), color: e.target.value };
      if (wokwiElMap[comp.id]) wokwiElMap[comp.id].color = e.target.value;
      renderAllComponents();
    });
    const slider = document.getElementById('wbInspSlider');
    const sVal = document.getElementById('wbInspVal');
    if (slider && sVal) slider.addEventListener('input', e => {
      const num = Number(e.target.value);
      if (comp.type === 'ultrasonic') {
        comp.distCm = num;
        comp.props = { ...(comp.props || {}), distCm: num };
        sVal.textContent = `${num}cm`;
      } else if (comp.type === 'dht22' || comp.type === 'ntc_temp') {
        comp.tempC = num;
        comp.analogVal = Math.max(0, Math.min(1023, Math.round(512 + (25 - num) * 12)));
        comp.props = { ...(comp.props || {}), tempC: num };
        sVal.textContent = `${num}°C`;
      } else {
        if (comp.type === 'photoresistor') comp.analogVal = num;
        else {
          comp.potValue = num;
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].value = num;
        }
        sVal.textContent = String(num);
      }
    });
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
      wrap.style.transformOrigin = 'center center';
      if (comp.rot) wrap.style.transform = `rotate(${comp.rot}deg)`;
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
        } else if (isServoType(comp.type)) {
          const spec = SERVO_SPECS[comp.type] || SERVO_SPECS.servo;
          const hv = (comp.props && comp.props.horn) || spec.defaultHorn || 'single';
          propPillHtml = `<span class="px-1 rounded bg-slate-900 text-[8px] text-amber-300">${spec.name}</span><button type="button" data-wb-horn="${comp.id}" title="Cycle servo horn" class="px-1 rounded bg-slate-800 text-[8px] text-emerald-300">${hv}</button>`;
        } else if (comp.type === 'ultrasonic') {
          const d = Number(comp.distCm !== undefined ? comp.distCm : (comp.props && comp.props.distCm) || 42);
          propPillHtml = `<button type="button" data-wb-dist="${comp.id}" title="Cycle HC-SR04 target distance (15 / 42 / 120 cm)" class="px-1 rounded bg-slate-800 text-[8px] text-cyan-300">${d}cm</button>`;
        } else if (comp.type === 'dht22') {
          const t = Number(comp.tempC !== undefined ? comp.tempC : (comp.props && comp.props.tempC) || 24);
          propPillHtml = `<button type="button" data-wb-dht="${comp.id}" title="Cycle DHT22 temp/humidity" class="px-1 rounded bg-slate-800 text-[8px] text-amber-300">${t}°C</button>`;
        } else if (comp.type === 'pir') {
          const m = Boolean(comp.motion);
          propPillHtml = `<button type="button" data-wb-pir="${comp.id}" title="Toggle PIR motion detection" class="px-1 rounded ${m ? 'bg-emerald-700 text-white' : 'bg-slate-800 text-slate-300'} text-[8px]">${m ? 'Motion:ON' : 'Motion:OFF'}</button>`;
        } else if (comp.type === 'lcd1602' || comp.type === 'lcd2004') {
          const bg = (comp.props && comp.props.background) || 'green';
          propPillHtml = `<button type="button" data-wb-lcdbg="${comp.id}" title="Toggle LCD backlight color" class="px-1 rounded bg-slate-800 text-[8px] text-emerald-300">${bg}</button>`;
        } else if (comp.type === 'stepper') {
          const ang = Number(comp.angle || 0);
          propPillHtml = `<button type="button" data-wb-step="${comp.id}" title="Step motor +45°" class="px-1 rounded bg-slate-800 text-[8px] text-orange-300">${ang}°</button>`;
        } else if (comp.type === 'neopixel') {
          const cname = (comp.props && comp.props.colorName) || 'cyan';
          propPillHtml = `<button type="button" data-wb-npcolor="${comp.id}" title="Cycle NeoPixel test color" class="px-1 rounded bg-slate-800 text-[8px] text-cyan-300">${cname}</button>`;
        } else if (comp.type === 'photoresistor') {
          const v = Number(comp.analogVal !== undefined ? comp.analogVal : 640);
          propPillHtml = `<button type="button" data-wb-ldr="${comp.id}" title="Cycle light level (Dark / Room / Bright)" class="px-1 rounded bg-slate-800 text-[8px] text-amber-300">${v > 750 ? 'Bright' : v > 350 ? 'Room' : 'Dark'}</button>`;
        } else if (comp.type === 'ntc_temp') {
          const t = Number(comp.tempC !== undefined ? comp.tempC : 25);
          propPillHtml = `<button type="button" data-wb-ntc="${comp.id}" title="Cycle NTC thermistor temperature" class="px-1 rounded bg-slate-800 text-[8px] text-amber-300">${t}°C</button>`;
        } else if (comp.type === 'gas_sensor' || comp.type === 'flame_sensor' || comp.type === 'sound_sensor') {
          const al = Boolean(comp.alert);
          const lbl = comp.type === 'gas_sensor' ? (al ? 'Gas:HIGH' : 'Gas:OK') : comp.type === 'flame_sensor' ? (al ? 'Flame:ON' : 'Flame:OFF') : (al ? 'Sound:LOUD' : 'Sound:QUIET');
          propPillHtml = `<button type="button" data-wb-alert="${comp.id}" title="Toggle sensor trigger state" class="px-1 rounded ${al ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-300'} text-[8px]">${lbl}</button>`;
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
        if (isServoType(comp.type) && comp.props && comp.props.horn) el.horn = comp.props.horn;
        if ((comp.type === 'lcd1602' || comp.type === 'lcd2004') && comp.props && comp.props.background) el.background = comp.props.background;
        wokwiElMap[comp.id] = el;
        holder.appendChild(el);
        wrap.appendChild(hdr);
        wrap.appendChild(holder);
      }

      // Drag, Select, Property & Remove handlers
      let dragging = null;
      wrap.addEventListener('pointerdown', e => {
        if (e.target.closest('[data-wb-remove],[data-wb-ledcolor],[data-wb-resval],[data-wb-horn],[data-wb-dist],[data-wb-dht],[data-wb-pir],[data-wb-lcdbg],[data-wb-step],[data-wb-npcolor],[data-wb-ldr],[data-wb-ntc],[data-wb-alert]')) {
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
          updateInspector();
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
          return;
        }
        const stepBtn = e.target.closest('[data-wb-step]');
        if (stepBtn) {
          e.stopPropagation();
          comp.angle = ((Number(comp.angle || 0) + 45) % 360);
          comp.props = { ...(comp.props || {}), angle: comp.angle };
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].angle = comp.angle;
          stepBtn.textContent = `${comp.angle}°`;
          return;
        }
        const npBtn = e.target.closest('[data-wb-npcolor]');
        if (npBtn) {
          e.stopPropagation();
          const opts = [
            ['cyan', [0, 0.9, 1]],
            ['magenta', [1, 0.1, 0.8]],
            ['amber', [1, 0.7, 0]],
            ['green', [0.1, 1, 0.2]]
          ];
          const cur = (comp.props && comp.props.colorName) || 'cyan';
          const idx = opts.findIndex(o => o[0] === cur);
          const [name, rgb] = opts[(idx + 1) % opts.length];
          comp.props = { ...(comp.props || {}), colorName: name, rgb };
          if (wokwiElMap[comp.id]) {
            wokwiElMap[comp.id].r = rgb[0];
            wokwiElMap[comp.id].g = rgb[1];
            wokwiElMap[comp.id].b = rgb[2];
          }
          npBtn.textContent = name;
          return;
        }
        const ldrBtn = e.target.closest('[data-wb-ldr]');
        if (ldrBtn) {
          e.stopPropagation();
          const lvls = [['Dark', 120, false], ['Room', 640, true], ['Bright', 960, true]];
          const cur = Number(comp.analogVal !== undefined ? comp.analogVal : 640);
          const idx = cur > 750 ? 2 : cur > 350 ? 1 : 0;
          const [lbl, val, doVal] = lvls[(idx + 1) % lvls.length];
          comp.analogVal = val;
          comp.props = { ...(comp.props || {}), analogVal: val };
          if (wokwiElMap[comp.id]) wokwiElMap[comp.id].ledDO = doVal;
          ldrBtn.textContent = lbl;
          return;
        }
        const ntcBtn = e.target.closest('[data-wb-ntc]');
        if (ntcBtn) {
          e.stopPropagation();
          const temps = [18, 25, 45];
          const cur = Number(comp.tempC !== undefined ? comp.tempC : 25);
          const nxt = temps[(temps.indexOf(cur) + 1) % temps.length];
          comp.tempC = nxt;
          comp.analogVal = Math.max(0, Math.min(1023, Math.round(512 + (25 - nxt) * 12)));
          comp.props = { ...(comp.props || {}), tempC: nxt };
          ntcBtn.textContent = `${nxt}°C`;
          return;
        }
        const alertBtn = e.target.closest('[data-wb-alert]');
        if (alertBtn) {
          e.stopPropagation();
          comp.alert = !comp.alert;
          comp.props = { ...(comp.props || {}), alert: comp.alert };
          const el = wokwiElMap[comp.id];
          if (comp.type === 'gas_sensor') {
            if (el) el.ledD0 = comp.alert;
            alertBtn.textContent = comp.alert ? 'Gas:HIGH' : 'Gas:OK';
          } else if (comp.type === 'flame_sensor') {
            if (el) el.ledSignal = comp.alert;
            alertBtn.textContent = comp.alert ? 'Flame:ON' : 'Flame:OFF';
          } else {
            if (el) el.led2 = comp.alert;
            alertBtn.textContent = comp.alert ? 'Sound:LOUD' : 'Sound:QUIET';
          }
          alertBtn.className = `px-1 rounded ${comp.alert ? 'bg-rose-700 text-white' : 'bg-slate-800 text-slate-300'} text-[8px]`;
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
      wrap.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        openBenchContextMenu(e.clientX, e.clientY, { kind: 'comp', comp });
      });

      partsLayer.appendChild(wrap);
      compDomMap[comp.id] = wrap;
    });
    applyLayerVisibility();
    updateInspector();
    updatePowerMeter();
  }

  function rotatePointAround(px, py, cx, cy, deg) {
    if (!deg) return { x: px, y: py };
    const rad = (deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = px - cx;
    const dy = py - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  }

  function computePinPositions() {
    const canvasRect = canvasEl.getBoundingClientRect();
    Object.keys(pinCoords).forEach(k => delete pinCoords[k]);

    state.components.forEach(comp => {
      const def = PART_MAP[comp.type];
      if (!def) return;
      const rot = Number(comp.rot || 0);
      const wrap = compDomMap[comp.id];

      if (def.custom && CUSTOM_BOARDS[comp.type]) {
        const meta = CUSTOM_BOARDS[comp.type];
        const cx = comp.x + (meta.width || (wrap ? wrap.offsetWidth : 200)) / 2;
        const cy = comp.y + (meta.height || (wrap ? wrap.offsetHeight : 120)) / 2;
        meta.pinInfo.forEach(pin => {
          const pt = rotatePointAround(comp.x + pin.x, comp.y + pin.y, cx, cy, rot);
          const key = `${comp.id}:${pin.name}`;
          pinCoords[key] = {
            x: pt.x,
            y: pt.y,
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
      if (rot && wrap) wrap.style.transform = '';
      const svg = el.shadowRoot ? el.shadowRoot.querySelector('svg') : null;
      const svgRect = svg ? svg.getBoundingClientRect() : el.getBoundingClientRect();
      const wrapW = wrap ? wrap.offsetWidth : 150;
      const wrapH = wrap ? wrap.offsetHeight : 120;
      const cx = comp.x + wrapW / 2;
      const cy = comp.y + wrapH / 2;
      const compScale = comp.scale || def.scale || 1;
      const visiblePins = el.pinInfo.filter(p => !p.noBreadboard);

      visiblePins.forEach(pin => {
        const key = `${comp.id}:${pin.name}`;
        let px0, py0;
        if (canvasRect.width > 0 && svgRect.width > 0) {
          const scC = canvasScale || 1;
          px0 = (svgRect.left - canvasRect.left) / scC + pin.x * compScale;
          py0 = (svgRect.top - canvasRect.top) / scC + pin.y * compScale;
        } else {
          px0 = comp.x + pin.x * compScale;
          py0 = comp.y + 18 + pin.y * compScale;
        }
        const pt = rotatePointAround(px0, py0, cx, cy, rot);
        pinCoords[key] = {
          x: pt.x,
          y: pt.y,
          compId: comp.id,
          compType: comp.type,
          compLabel: comp.label,
          pin
        };
      });
      if (rot && wrap) wrap.style.transform = `rotate(${rot}deg)`;
    });
  }

  function computeConnectedNet(startPinKey) {
    if (!startPinKey) return null;
    const adj = new Map();
    const link = (a, b) => {
      if (!adj.has(a)) adj.set(a, new Set());
      if (!adj.has(b)) adj.set(b, new Set());
      adj.get(a).add(b);
      adj.get(b).add(a);
    };
    state.wires.forEach(w => link(w.from, w.to));
    state.components.forEach(c => {
      if (c.type === 'resistor') link(`${c.id}:1`, `${c.id}:2`);
    });
    const visited = new Set([startPinKey]);
    const queue = [startPinKey];
    while (queue.length) {
      const cur = queue.shift();
      const nbrs = adj.get(cur);
      if (!nbrs) continue;
      for (const nxt of nbrs) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return visited;
  }

  const contextMenuEl = document.getElementById('wbContextMenu');
  function closeBenchContextMenu() {
    if (contextMenuEl) {
      contextMenuEl.classList.add('hidden');
      contextMenuEl.innerHTML = '';
    }
  }
  function openBenchContextMenu(clientX, clientY, target) {
    if (!contextMenuEl) return;
    if (target.kind === 'comp' && target.comp) {
      const comp = target.comp;
      contextMenuEl.innerHTML = `
        <div class="px-2 py-1 text-[10px] text-lab-accent font-semibold truncate border-b border-lab-border/70">${comp.label}</div>
        <button type="button" data-ctx="rot" class="w-full text-left px-2.5 py-1 rounded-lg hover:bg-lab-inset text-lab-fg transition">Rotate 90°</button>
        <button type="button" data-ctx="dup" class="w-full text-left px-2.5 py-1 rounded-lg hover:bg-lab-inset text-lab-fg transition">Duplicate</button>
        <button type="button" data-ctx="learn" class="w-full text-left px-2.5 py-1 rounded-lg hover:bg-lab-inset text-sky-300 transition">Inspect Datasheet</button>
        <button type="button" data-ctx="del" class="w-full text-left px-2.5 py-1 rounded-lg hover:bg-rose-950/60 text-lab-rose transition">Delete</button>
      `;
      contextMenuEl.querySelectorAll('[data-ctx]').forEach(btn => btn.addEventListener('click', () => {
        const act = btn.dataset.ctx;
        closeBenchContextMenu();
        if (act === 'rot') rotateComponent(comp.id, 90);
        else if (act === 'dup') duplicateComponent(comp.id);
        else if (act === 'learn') openComponentGuide(comp.type, comp.id);
        else if (act === 'del') removeComponent(comp.id);
      }));
    } else if (target.kind === 'wire' && target.wire) {
      const w = target.wire;
      contextMenuEl.innerHTML = `
        <div class="px-2 py-1 text-[10px] text-lab-muted truncate border-b border-lab-border/70">${w.from} → ${w.to}</div>
        <div class="px-2 py-1 text-[10px] text-lab-muted">Change Color</div>
        <div class="flex flex-wrap gap-1 px-2 pb-1">
          ${WIRE_PALETTE.map(c => `
            <button type="button" data-ctx-wcol="${c.id}" title="${c.label}" class="w-5 h-5 rounded-full border border-white/30 hover:scale-110 transition" style="background:${c.color || 'conic-gradient(#ef4444,#38bdf8,#22c55e,#facc15,#ef4444)'}"></button>
          `).join('')}
        </div>
        <button type="button" data-ctx="delwire" class="w-full text-left px-2.5 py-1 rounded-lg hover:bg-rose-950/60 text-lab-rose border-t border-lab-border/70 mt-0.5 transition">Delete Wire</button>
      `;
      contextMenuEl.querySelectorAll('[data-ctx-wcol]').forEach(btn => btn.addEventListener('click', () => {
        const cObj = WIRE_PALETTE.find(c => c.id === btn.dataset.ctxWcol);
        pushHistory();
        w.color = cObj && cObj.color ? cObj.color : inferWireColor(w.from, w.to);
        closeBenchContextMenu();
        renderWiresSvg();
      }));
      contextMenuEl.querySelector('[data-ctx="delwire"]')?.addEventListener('click', () => {
        pushHistory();
        state.wires = state.wires.filter(x => x.id !== w.id);
        highlightedNetPins = null;
        closeBenchContextMenu();
        syncAllPinsAndWires();
      });
    }
    const left = Math.min(window.innerWidth - 205, Math.max(8, clientX));
    const top = Math.min(window.innerHeight - 210, Math.max(8, clientY));
    contextMenuEl.style.left = `${left}px`;
    contextMenuEl.style.top = `${top}px`;
    contextMenuEl.classList.remove('hidden');
  }

  function renderPinHotspots() {
    pinsLayer.innerHTML = '';
    for (const [key, info] of Object.entries(pinCoords)) {
      const isSelected = state.selectedPin === key;
      const inNet = Boolean(highlightedNetPins && highlightedNetPins.has(key));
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
      btn.style.border = (isSelected || inNet) ? '2px solid #ffffff' : `1.5px solid ${badgeColor}`;
      btn.style.background = isSelected ? '#38bdf8' : inNet ? '#38bdf8' : isWired ? badgeColor : isKeyPin ? 'rgba(56,189,248,0.22)' : 'rgba(148,163,184,0.12)';
      btn.style.boxShadow = (isSelected || inNet) ? '0 0 10px #38bdf8' : 'none';
      if (highlightedNetPins && !inNet && !isSelected) btn.style.opacity = '0.3';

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
        if (multimeterMode) {
          if (!meterProbeA) {
            meterProbeA = key;
            if (meterReadoutEl) {
              meterReadoutEl.textContent = `Red: ${key} → click Black pin`;
              meterReadoutEl.classList.remove('hidden');
            }
          } else {
            const res = measureMultimeter(meterProbeA, key);
            if (meterReadoutEl) {
              meterReadoutEl.textContent = res.summary;
              meterReadoutEl.classList.remove('hidden');
            }
            appendSerial(`[METER] ${res.summary}`, 'info');
            meterProbeA = null;
          }
          return;
        }
        if (!state.selectedPin) {
          state.selectedPin = key;
          highlightedNetPins = computeConnectedNet(key);
          pendingWaypoints = [];
          hintLineEl.textContent = `Routing from ${key} · Net highlighted — click destination pin (Esc to cancel)`;
          renderPinHotspots();
          renderWiresSvg();
        } else if (state.selectedPin === key) {
          state.selectedPin = null;
          highlightedNetPins = null;
          pendingWaypoints = [];
          hintLineEl.textContent = 'Scroll to zoom · Drag background to pan · Click pin/wire to trace net · Right-click part/wire for actions';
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
            state.wires.push({ id: 'w_' + (++nextWireSeq), from, to, color, waypoints: pendingWaypoints.slice() });
          }
          state.selectedPin = null;
          highlightedNetPins = null;
          pendingWaypoints = [];
          hintLineEl.textContent = 'Wire connected · Click wire to highlight net · Right-click wire for color/delete · Double-click to bend';
          syncAllPinsAndWires();
        }
      });

      pinsLayer.appendChild(btn);
    }
    applyLayerVisibility();
  }

  function makeWirePathD(a, b, idx, waypoints) {
    if (Array.isArray(waypoints) && waypoints.length > 0) {
      const pts = [a, ...waypoints, b];
      let d = `M ${pts[0].x} ${pts[0].y}`;
      for (let i = 1; i < pts.length; i++) {
        d += ` L ${pts[i].x} ${pts[i].y}`;
      }
      return d;
    }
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
      const compA = state.components.find(c => c.id === a.compId);
      const compB = state.components.find(c => c.id === b.compId);
      const bothVisible = (!compA || isCompLayerVisible(compA)) && (!compB || isCompLayerVisible(compB));
      if (!bothVisible && state.layerMode === 'hide') return;

      const d = makeWirePathD(a, b, idx, w.waypoints);
      const wireInNet = Boolean(highlightedNetPins && (highlightedNetPins.has(w.from) || highlightedNetPins.has(w.to)));

      const g = document.createElementNS(ns, 'g');
      g.style.pointerEvents = bothVisible ? 'auto' : 'none';
      g.style.cursor = bothVisible ? 'pointer' : 'default';
      if (!bothVisible) g.style.opacity = '0.12';
      else if (highlightedNetPins && !wireInNet) g.style.opacity = '0.25';

      const halo = document.createElementNS(ns, 'path');
      halo.setAttribute('d', d);
      halo.setAttribute('fill', 'none');
      halo.setAttribute('stroke', wireInNet ? '#38bdf8' : '#090d14');
      halo.setAttribute('stroke-width', wireInNet ? '6.5' : '5');
      halo.setAttribute('stroke-opacity', wireInNet ? '0.45' : '1');
      halo.setAttribute('stroke-linecap', 'round');
      halo.setAttribute('stroke-linejoin', 'round');

      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', wireInNet ? '#38bdf8' : (w.color || '#38bdf8'));
      path.setAttribute('stroke-width', wireInNet ? '3.5' : '2.8');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');

      const hit = document.createElementNS(ns, 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('fill', 'none');
      hit.setAttribute('stroke', 'transparent');
      hit.setAttribute('stroke-width', '12');

      const title = document.createElementNS(ns, 'title');
      title.textContent = `${w.from} → ${w.to} (Click to highlight net · Right-click for options · Double-click to bend)`;
      g.append(halo, path);

      if (state.simStatus === 'running' && state.wireFlowEnabled) {
        const keyTxt = `${w.from} ${w.to}`;
        const isPowerRail = /V\+|UBEC|POS|5V|3V3|3\.3V|12V|OUT\+|VM|VMOT/i.test(keyTxt);
        const isSignalBus = /PWM|SDA|SCL|ENA|ENB|STEP|DIR|DIN|TRIG|ECHO|TX|RX/i.test(keyTxt);
        if (isPowerRail || isSignalBus) {
          const flow = document.createElementNS(ns, 'path');
          flow.setAttribute('d', d);
          flow.setAttribute('fill', 'none');
          flow.setAttribute('stroke', isPowerRail ? '#fef08a' : '#ffffff');
          flow.setAttribute('stroke-width', isPowerRail ? '2' : '1.6');
          flow.setAttribute('stroke-opacity', isPowerRail ? '0.8' : '0.65');
          flow.setAttribute('stroke-dasharray', '4 8');
          flow.setAttribute('stroke-linecap', 'round');
          flow.setAttribute('class', 'wb-wire-flow');
          g.appendChild(flow);
        }
      }

      g.append(hit, title);

      g.addEventListener('mouseenter', () => path.setAttribute('stroke-width', wireInNet ? '4.5' : '4.2'));
      g.addEventListener('mouseleave', () => path.setAttribute('stroke-width', wireInNet ? '3.5' : '2.8'));
      g.addEventListener('dblclick', e => {
        e.stopPropagation();
        pushHistory();
        const rect = canvasEl.getBoundingClientRect();
        const wx = Math.round((e.clientX - rect.left) / (canvasScale || 1));
        const wy = Math.round((e.clientY - rect.top) / (canvasScale || 1));
        w.waypoints = [...(w.waypoints || []), { x: wx, y: wy }];
        renderWiresSvg();
      });
      g.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        openBenchContextMenu(e.clientX, e.clientY, { kind: 'wire', wire: w });
      });
      g.addEventListener('click', e => {
        e.stopPropagation();
        closeBenchContextMenu();
        if (e.shiftKey) {
          pushHistory();
          state.wires = state.wires.filter(x => x.id !== w.id);
          highlightedNetPins = null;
          syncAllPinsAndWires();
          return;
        }
        const already = highlightedNetPins && (highlightedNetPins.has(w.from) || highlightedNetPins.has(w.to));
        highlightedNetPins = already ? null : computeConnectedNet(w.from);
        renderPinHotspots();
        renderWiresSvg();
      });

      wiresSvg.appendChild(g);
    });

    if (state.selectedPin && pinCoords[state.selectedPin] && pointerXY) {
      const start = pinCoords[state.selectedPin];
      const preview = document.createElementNS(ns, 'path');
      preview.setAttribute('d', makeWirePathD(start, pointerXY, 0, pendingWaypoints));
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
    updatePowerMeter();
    if (typeof updateErcBadge === 'function') updateErcBadge();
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
      } else if (comp.type === 'buck_lm2596') {
        union(`${comp.id}:IN-`, `${comp.id}:OUT-`);
      } else if (comp.type === 'a4988') {
        union(`${comp.id}:GND_M`, `${comp.id}:GND`);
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
      } else if (comp.type === 'breadboard') {
        for (let i = 2; i <= 6; i++) {
          union(`${comp.id}:TP1`, `${comp.id}:TP${i}`);
          union(`${comp.id}:TN1`, `${comp.id}:TN${i}`);
          union(`${comp.id}:BP1`, `${comp.id}:BP${i}`);
          union(`${comp.id}:BN1`, `${comp.id}:BN${i}`);
        }
        for (let c = 1; c <= 10; c++) {
          union(`${comp.id}:A${c}`, `${comp.id}:B${c}`);
          union(`${comp.id}:F${c}`, `${comp.id}:G${c}`);
        }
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
    const candidates = (mcu.type === 'esp32' || mcu.type === 'nano_rp2040')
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
    state.components.filter(c => c.type === 'lcd1602' || c.type === 'lcd2004').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      if (mcu && (!net.same(`${mcu.id}:${spec.sda}`, `${c.id}:SDA`) || !net.same(`${mcu.id}:${spec.scl}`, `${c.id}:SCL`))) return;
      el.text = c.type === 'lcd2004' ? txt.padEnd(80, ' ') : txt;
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

    // Update 10-LED Bar Graph
    state.components.filter(c => c.type === 'led_bar').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      const vals = [];
      for (let i = 1; i <= 10; i++) {
        const aNet = net.find(`${c.id}:A${i}`);
        const cNet = net.find(`${c.id}:C${i}`);
        vals.push(highNets.has(aNet) && gndNets.has(cNet) ? 1 : 0);
      }
      el.values = vals;
    });

    // Update 7-Segment Display
    state.components.filter(c => c.type === 'sevenseg').forEach(c => {
      const el = wokwiElMap[c.id];
      if (!el) return;
      const comNet = net.find(`${c.id}:COM.1`) !== `${c.id}:COM.1` ? net.find(`${c.id}:COM.1`)
        : pinCoords[`${c.id}:COM.1`] ? net.find(`${c.id}:COM.1`) : net.find(`${c.id}:COM`);
      const isCC = gndNets.has(comNet);
      const isCA = highNets.has(comNet);
      const segs = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP'];
      el.values = segs.map(s => {
        const sn = net.find(`${c.id}:${s}`);
        if (isCC) return highNets.has(sn) ? 1 : 0;
        if (isCA) return gndNets.has(sn) ? 1 : 0;
        return 0;
      });
    });

    updateMotorDriversPhysics(net);
  }

  function readMcuPinSignal(net, mcu, pinKey) {
    if (!mcu || !net) return { high: false, pwm: 0 };
    const tNet = net.find(pinKey);
    for (const [pin, duty] of Object.entries(interactiveState.pwmAnalog)) {
      if (net.find(mcuPinKey(mcu, pin)) === tNet) {
        return { high: duty > 0, pwm: duty / 255 };
      }
    }
    for (const [pin, val] of Object.entries(interactiveState.gpioOut)) {
      if (net.find(mcuPinKey(mcu, pin)) === tNet) {
        return { high: Boolean(val), pwm: val ? 1 : 0 };
      }
    }
    const { highNets } = getMcuNets(net, mcu);
    return { high: highNets.has(tNet), pwm: highNets.has(tNet) ? 1 : 0 };
  }

  function updateMotorDriversPhysics(net) {
    const mcu = getActiveMcu();
    Object.keys(motorDriveState).forEach(k => delete motorDriveState[k]);

    // L298N Dual H-Bridge Physics
    state.components.filter(c => c.type === 'l298n').forEach(drv => {
      const enA = readMcuPinSignal(net, mcu, `${drv.id}:ENA`);
      const in1 = readMcuPinSignal(net, mcu, `${drv.id}:IN1`);
      const in2 = readMcuPinSignal(net, mcu, `${drv.id}:IN2`);
      const enB = readMcuPinSignal(net, mcu, `${drv.id}:ENB`);
      const in3 = readMcuPinSignal(net, mcu, `${drv.id}:IN3`);
      const in4 = readMcuPinSignal(net, mcu, `${drv.id}:IN4`);

      const enAWired = state.wires.some(w => w.from === `${drv.id}:ENA` || w.to === `${drv.id}:ENA`);
      const enBWired = state.wires.some(w => w.from === `${drv.id}:ENB` || w.to === `${drv.id}:ENB`);
      const speedA = (enAWired ? enA.pwm : 1) * (in1.high && !in2.high ? 1 : !in1.high && in2.high ? -1 : 0);
      const speedB = (enBWired ? enB.pwm : 1) * (in3.high && !in4.high ? 1 : !in3.high && in4.high ? -1 : 0);

      const ledA = document.getElementById(`wbDrvLedA_${drv.id}`);
      const ledB = document.getElementById(`wbDrvLedB_${drv.id}`);
      if (ledA) ledA.className = `inline-block w-2 h-2 rounded-full ${speedA > 0 ? 'bg-emerald-400' : speedA < 0 ? 'bg-sky-400' : 'bg-slate-600'}`;
      if (ledB) ledB.className = `inline-block w-2 h-2 rounded-full ${speedB > 0 ? 'bg-emerald-400' : speedB < 0 ? 'bg-sky-400' : 'bg-slate-600'}`;

      state.components.filter(c => c.type === 'dc_motor').forEach(dc => {
        const mPos = net.find(`${dc.id}:M+`);
        const mNeg = net.find(`${dc.id}:M-`);
        if (mPos === net.find(`${drv.id}:OUT1`) && mNeg === net.find(`${drv.id}:OUT2`)) motorDriveState[dc.id] = speedA;
        else if (mNeg === net.find(`${drv.id}:OUT1`) && mPos === net.find(`${drv.id}:OUT2`)) motorDriveState[dc.id] = -speedA;
        else if (mPos === net.find(`${drv.id}:OUT3`) && mNeg === net.find(`${drv.id}:OUT4`)) motorDriveState[dc.id] = speedB;
        else if (mNeg === net.find(`${drv.id}:OUT3`) && mPos === net.find(`${drv.id}:OUT4`)) motorDriveState[dc.id] = -speedB;
      });
    });

    // TB6612FNG Dual MOSFET Driver Physics
    state.components.filter(c => c.type === 'tb6612').forEach(drv => {
      const stby = readMcuPinSignal(net, mcu, `${drv.id}:STBY`).high;
      const pwmA = readMcuPinSignal(net, mcu, `${drv.id}:PWMA`);
      const ain1 = readMcuPinSignal(net, mcu, `${drv.id}:AIN1`);
      const ain2 = readMcuPinSignal(net, mcu, `${drv.id}:AIN2`);
      const pwmB = readMcuPinSignal(net, mcu, `${drv.id}:PWMB`);
      const bin1 = readMcuPinSignal(net, mcu, `${drv.id}:BIN1`);
      const speedA = stby ? pwmA.pwm * (ain1.high && !ain2.high ? 1 : !ain1.high && ain2.high ? -1 : 0) : 0;
      const speedB = stby ? pwmB.pwm * (bin1.high ? 1 : 0) : 0;

      const ledA = document.getElementById(`wbDrvLedA_${drv.id}`);
      const ledB = document.getElementById(`wbDrvLedB_${drv.id}`);
      if (ledA) ledA.className = `inline-block w-2 h-2 rounded-full ${speedA > 0 ? 'bg-emerald-400' : speedA < 0 ? 'bg-sky-400' : 'bg-slate-600'}`;
      if (ledB) ledB.className = `inline-block w-2 h-2 rounded-full ${speedB !== 0 ? 'bg-emerald-400' : 'bg-slate-600'}`;

      state.components.filter(c => c.type === 'dc_motor').forEach(dc => {
        const mPos = net.find(`${dc.id}:M+`);
        const mNeg = net.find(`${dc.id}:M-`);
        if (mPos === net.find(`${drv.id}:AO1`) && mNeg === net.find(`${drv.id}:AO2`)) motorDriveState[dc.id] = speedA;
        else if (mNeg === net.find(`${drv.id}:AO1`) && mPos === net.find(`${drv.id}:AO2`)) motorDriveState[dc.id] = -speedA;
        else if (mPos === net.find(`${drv.id}:BO1`) && mNeg === net.find(`${drv.id}:BO2`)) motorDriveState[dc.id] = speedB;
      });
    });

    // Direct DC Motor drive from MOSFET / MCU pin
    state.components.filter(c => c.type === 'dc_motor').forEach(dc => {
      if (motorDriveState[dc.id] !== undefined) return;
      const mPos = readMcuPinSignal(net, mcu, `${dc.id}:M+`);
      const mNeg = net.find(`${dc.id}:M-`);
      const { gndNets } = getMcuNets(net, mcu);
      if (mPos.high && gndNets.has(mNeg)) motorDriveState[dc.id] = mPos.pwm;
    });

    // A4988 STEP / DIR pulse detection -> rotates connected NEMA17 Stepper
    state.components.filter(c => c.type === 'a4988').forEach(drv => {
      const stepHigh = readMcuPinSignal(net, mcu, `${drv.id}:STEP`).high;
      const dirHigh = readMcuPinSignal(net, mcu, `${drv.id}:DIR`).high;
      const prev = Boolean(lastA4988Step[drv.id]);
      lastA4988Step[drv.id] = stepHigh;
      if (stepHigh && !prev) {
        const delta = dirHigh ? 15 : -15;
        state.components.filter(c => c.type === 'stepper').forEach(st => {
          const linked = net.same(`${drv.id}:1A`, `${st.id}:A+`) || net.same(`${drv.id}:2B`, `${st.id}:B+`);
          if (linked || state.components.filter(x => x.type === 'stepper').length === 1) {
            st.angle = (((Number(st.angle || 0) + delta) % 360) + 360) % 360;
            if (wokwiElMap[st.id]) wokwiElMap[st.id].angle = Math.round(st.angle);
          }
        });
      }
    });

    stepDcMotorRotors();
    if (state.simStatus === 'running') {
      broadcastSimSyncTo3D();
    }
  }

  function stepDcMotorRotors() {
    state.components.filter(c => c.type === 'dc_motor').forEach(dc => {
      const spd = state.simStatus === 'running' ? Number(motorDriveState[dc.id] || 0) : 0;
      if (spd !== 0) {
        dcRotorAngles[dc.id] = ((dcRotorAngles[dc.id] || 0) + spd * 26) % 360;
      }
      const rotEl = document.getElementById(`wbDcRotor_${dc.id}`);
      const rpmEl = document.getElementById(`wbDcRpm_${dc.id}`);
      if (rotEl) rotEl.style.transform = `rotate(${Math.round(dcRotorAngles[dc.id] || 0)}deg)`;
      if (rpmEl) {
        if (Math.abs(spd) > 0.02) {
          const rpm = Math.round(Math.abs(spd) * 220);
          rpmEl.textContent = `${spd > 0 ? 'CW' : 'CCW'} ${rpm}`;
          rpmEl.className = `text-[7.5px] font-bold ${spd > 0 ? 'text-emerald-300' : 'text-sky-300'}`;
        } else {
          rpmEl.textContent = 'STOP';
          rpmEl.className = 'text-[7.5px] text-slate-400';
        }
      }
    });
  }

  function broadcastSimSyncTo3D() {
    const servos = state.components.filter(c => isServoType(c.type));
    const angles = new Array(12).fill(90);
    const servoAnglesById = {};
    const liveVals = servos.map(s => {
      const a = simServoMap[s.id] !== undefined
        ? simServoMap[s.id]
        : (wokwiElMap[s.id] && typeof wokwiElMap[s.id].angle === 'number' ? wokwiElMap[s.id].angle : 90);
      servoAnglesById[s.id] = a;
      return a;
    });

    const motorSpeedsById = {};
    state.components.filter(c => c.type === 'dc_motor').forEach(dc => {
      motorSpeedsById[dc.id] = state.simStatus === 'running' ? Number(motorDriveState[dc.id] || 0) : 0;
    });

    const stepperAnglesById = {};
    state.components.filter(c => c.type === 'stepper').forEach(st => {
      stepperAnglesById[st.id] = Number(st.angle || 0);
    });

    const ledStatesById = {};
    state.components.filter(c => c.type === 'led' || c.type === 'rgb_led' || c.type === 'neopixel' || c.type === 'led_ring').forEach(ld => {
      const el = wokwiElMap[ld.id];
      ledStatesById[ld.id] = Boolean(el && (el.value || el.ledRed > 0 || el.ledGreen > 0 || el.ledBlue > 0 || el.r > 0 || el.g > 0 || el.b > 0));
    });

    if (state.sync3dMode === 'direct') {
      for (let i = 0; i < 12; i++) {
        if (liveVals[i] !== undefined) angles[i] = liveVals[i];
      }
    } else {
      // Mirror first 3 servos (hip abduct, thigh hip, shin knee) symmetrically across all 4 quadruped legs
      const ab = liveVals[0] !== undefined ? liveVals[0] : 90;
      const hip = liveVals[1] !== undefined ? liveVals[1] : 90;
      const knee = liveVals[2] !== undefined ? liveVals[2] : 90;
      for (let leg = 0; leg < 4; leg++) {
        const inv = leg % 2 === 1 ? -1 : 1;
        angles[leg * 3] = 90 + (ab - 90) * (leg < 2 ? 1 : -1);
        angles[leg * 3 + 1] = 90 + (hip - 90) * inv;
        angles[leg * 3 + 2] = 90 + (knee - 90) * inv;
      }
    }

    const quadRefIds = new Set(['power', 'switch', 'cap', 'esp32', 'pca9685', 'mpu6050', 'servo1', 'servo2', 'servo3']);
    const isUnmodifiedQuadPreset = state.presetId === 'quadruped' &&
      state.components.length === 9 &&
      state.components.every(c => quadRefIds.has(c.id));

    const detail = {
      enabled: Boolean(state.sync3dEnabled),
      running: state.simStatus === 'running',
      mode: state.sync3dMode,
      presetId: state.presetId,
      preferCircuitView: !isUnmodifiedQuadPreset,
      angles,
      activeServos: servos.length,
      servoAnglesById,
      motorSpeedsById,
      stepperAnglesById,
      ledStatesById,
      components: state.components.map(c => ({
        id: c.id,
        type: c.type,
        label: c.label,
        x: c.x,
        y: c.y,
        rot: c.rot || 0,
        scale: c.scale || 1,
        props: c.props || {}
      })),
      wires: state.wires.map(w => ({ from: w.from, to: w.to, color: w.color })),
      updatedAt: Date.now()
    };
    window.__quadrupedSimSync = detail;
    window.dispatchEvent(new CustomEvent('quadruped:sim-servo-sync', { detail }));
  }

  function checkElectricalSafety() {
    const net = buildNetlist();
    const power = state.components.find(c => c.type === 'power');
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    const cap = state.components.find(c => c.type === 'cap');
    const servos = state.components.filter(c => isServoType(c.type));

    if (power && servos.length && state.ubecVolt >= 7.0) {
      const voutNet = net.find(`${power.id}:UBEC_VOUT`);
      const burnedServo = servos.find(s => {
        if (net.find(`${s.id}:V+`) !== voutNet) return false;
        const spec = SERVO_SPECS[s.type] || SERVO_SPECS.servo;
        return state.ubecVolt > spec.maxVolt + 0.3;
      });
      if (burnedServo) {
        const sSpec = SERVO_SPECS[burnedServo.type] || SERVO_SPECS.servo;
        return {
          ok: false,
          status: 'overvoltage',
          badge: `OVER-VOLTAGE ${state.ubecVolt}V — MAGIC SMOKE`,
          tone: 'rose',
          smokeTarget: burnedServo,
          reason: `!! [OVER-VOLTAGE ${state.ubecVolt}V] ${sSpec.name} max rating is ${sSpec.maxVolt.toFixed(1)}V — UBEC ${state.ubecVolt}V burned the servo rail!`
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
      if (instruments) instruments.recordLogicSample(pin, val ? 1 : 0);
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

      const ldrD = state.components.find(c => c.type === 'photoresistor' && net.find(`${c.id}:DO`) === targetNet);
      if (ldrD) return (ldrD.analogVal !== undefined ? ldrD.analogVal : 640) > 512 ? 1 : 0;

      const gasD = state.components.find(c => (c.type === 'gas_sensor' || c.type === 'flame_sensor' || c.type === 'sound_sensor') && net.find(`${c.id}:DOUT`) === targetNet);
      if (gasD) return gasD.alert ? 1 : 0;

      if (interactiveState.gpioMode[pin] === 2) return 1; // INPUT_PULLUP
      return interactiveState.gpioOut[pin] ? 1 : 0;
    },
    analogRead: (pin) => {
      const mcu = getActiveMcu();
      if (!mcu) return 0;
      const spec = getMcuSpec(mcu);
      const net = buildNetlist();
      const targetNet = net.find(mcuPinKey(mcu, pin));
      const pot = state.components.find(c => (c.type === 'pot' || c.type === 'slide_pot') && net.find(`${c.id}:SIG`) === targetNet);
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
      const ldrA = state.components.find(c => c.type === 'photoresistor' && net.find(`${c.id}:AO`) === targetNet);
      if (ldrA) return Math.round(((ldrA.analogVal ?? 640) / 1023) * spec.analogMax);

      const ntc = state.components.find(c => c.type === 'ntc_temp' && net.find(`${c.id}:OUT`) === targetNet);
      if (ntc) return Math.round(((ntc.analogVal ?? 512) / 1023) * spec.analogMax);

      const envA = state.components.find(c => (c.type === 'gas_sensor' || c.type === 'flame_sensor' || c.type === 'sound_sensor') && net.find(`${c.id}:AOUT`) === targetNet);
      if (envA) return Math.round(((envA.alert ? 850 : 180) / 1023) * spec.analogMax);
      return 0;
    },
    analogWrite: (pin, val) => {
      const clamped = Math.max(0, Math.min(255, Number(val) || 0));
      interactiveState.pwmAnalog[pin] = clamped;
      interactiveState.gpioOut[pin] = clamped > 127 ? 1 : 0;
      if (instruments) instruments.recordLogicSample(pin, clamped > 127 ? 1 : 0);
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
      if (instruments) instruments.recordLogicSample(pin, 1);
      refreshDigitalOutputs(buildNetlist());
    },
    noTone: (pin) => {
      interactiveState.toneFreq[pin] = 0;
      if (instruments) instruments.recordLogicSample(pin, 0);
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
      let movedServo = false;
      state.components.filter(c => isServoType(c.type)).forEach(s => {
        if (net.find(`${s.id}:PWM`) === chPwmNet && net.find(`${s.id}:V+`) === chVNet && net.find(`${s.id}:GND`) === chGNet) {
          simServoMap[s.id] = deg;
          movedServo = true;
          if (wokwiElMap[s.id]) wokwiElMap[s.id].angle = deg;
        }
      });
      if (movedServo) broadcastSimSyncTo3D();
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
      const clampedDeg = Math.max(0, Math.min(180, Math.round(deg)));
      let movedServo = false;
      state.components.filter(c => isServoType(c.type)).forEach(s => {
        if (net.find(`${s.id}:PWM`) === pwmNet) {
          simServoMap[s.id] = clampedDeg;
          movedServo = true;
          if (wokwiElMap[s.id]) wokwiElMap[s.id].angle = clampedDeg;
        }
      });
      if (movedServo) broadcastSimSyncTo3D();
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
    neopixelShow: (pin, pixels) => {
      const mcu = getActiveMcu();
      const net = buildNetlist();
      const pinNet = mcu ? net.find(mcuPinKey(mcu, pin)) : null;
      state.components.filter(c => c.type === 'neopixel' || c.type === 'led_ring').forEach(c => {
        const el = wokwiElMap[c.id];
        if (!el) return;
        if (pinNet && net.find(`${c.id}:DIN`) !== pinNet && state.wires.some(w => w.from.startsWith(c.id + ':DIN') || w.to.startsWith(c.id + ':DIN'))) return;
        if (c.type === 'neopixel' && pixels[0]) {
          el.r = pixels[0].r;
          el.g = pixels[0].g;
          el.b = pixels[0].b;
        } else if (c.type === 'led_ring' && typeof el.setPixel === 'function') {
          pixels.forEach((p, idx) => el.setPixel(idx, p));
        }
      });
    },
    oledFlush: (cmds) => {
      state.components.filter(c => c.type === 'ssd1306').forEach(c => {
        const el = wokwiElMap[c.id];
        if (!el) return;
        if (!el.ctx && typeof el.initContext === 'function') el.initContext();
        const ctx = el.ctx;
        if (!ctx) return;
        for (const cmd of cmds) {
          if (cmd.type === 'clear') {
            ctx.fillStyle = '#090d14';
            ctx.fillRect(0, 0, el.screenWidth || 128, el.screenHeight || 64);
          } else if (cmd.type === 'text') {
            ctx.fillStyle = cmd.color ? '#38bdf8' : '#090d14';
            ctx.font = `${Math.max(8, cmd.size * 8)}px monospace`;
            ctx.fillText(cmd.text, cmd.x, cmd.y + Math.max(8, cmd.size * 8));
          } else if (cmd.type === 'rect') {
            ctx.fillStyle = cmd.color ? '#38bdf8' : '#090d14';
            ctx.strokeStyle = ctx.fillStyle;
            if (cmd.fill) ctx.fillRect(cmd.x, cmd.y, cmd.w, cmd.h);
            else ctx.strokeRect(cmd.x, cmd.y, cmd.w, cmd.h);
          } else if (cmd.type === 'circle') {
            ctx.strokeStyle = cmd.color ? '#38bdf8' : '#090d14';
            ctx.beginPath();
            ctx.arc(cmd.x, cmd.y, cmd.r, 0, Math.PI * 2);
            ctx.stroke();
          } else if (cmd.type === 'line') {
            ctx.strokeStyle = cmd.color ? '#38bdf8' : '#090d14';
            ctx.beginPath();
            ctx.moveTo(cmd.x0, cmd.y0);
            ctx.lineTo(cmd.x1, cmd.y1);
            ctx.stroke();
          }
        }
        try {
          el.imageData = ctx.getImageData(0, 0, el.screenWidth || 128, el.screenHeight || 64);
          if (typeof el.redraw === 'function') el.redraw();
        } catch (_) {}
      });
    },
    stepperStep: (pins, deltaDeg) => {
      state.components.filter(c => c.type === 'stepper').forEach(c => {
        c.angle = (((Number(c.angle || 0) + Number(deltaDeg || 0)) % 360) + 360) % 360;
        if (wokwiElMap[c.id]) wokwiElMap[c.id].angle = Math.round(c.angle);
      });
    },
    keypadGetKey: () => keypadQueue.shift() || '',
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
    const coach = FAULT_COACH_GUIDES[safe.status];
    if (faultCoachEl && coach) {
      faultCoachEl.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <strong class="font-mono text-rose-300">🩺 ${coach.title}</strong>
          <button type="button" id="wbFaultDismissBtn" class="text-slate-400 hover:text-white font-mono text-[10px]">Dismiss ✕</button>
        </div>
        <p class="text-slate-200 leading-relaxed">${coach.explanation}</p>
        <div class="font-mono text-[11px] text-amber-300">🔍 Meter Check: ${coach.check}</div>
        <div class="font-mono text-[11px] text-emerald-300">🛠️ Fix: ${coach.fix}</div>
      `;
      faultCoachEl.classList.remove('hidden');
      document.getElementById('wbFaultDismissBtn').addEventListener('click', () => faultCoachEl.classList.add('hidden'));
    }
  }

  function openComponentGuide(type, compId) {
    if (!learnDrawerEl) return;
    const def = PART_MAP[type] || {};
    const g = COMPONENT_GUIDES[type];
    const compPins = compId ? Object.values(pinCoords).filter(p => p.compId === compId).map(p => [p.pin.name, p.pin.label || 'Pin']) : [];
    const title = (g && g.title) || def.label || type;
    const summary = (g && g.summary) || `Interactive ${def.label || type} module (${def.category || 'Component'}).`;
    const physics = (g && g.physics) || `Wire pins carefully matching VCC voltage ratings and shared 0V Common GND. Keywords: ${def.keywords || type}.`;
    const pins = (g && g.pins) || compPins.slice(0, 6);
    const mistake = (g && g.mistake) || 'Ensure Common GND is shared with your microcontroller and double-check voltage limits.';
    const snippet = g && g.snippet ? g.snippet : '';

    learnDrawerEl.innerHTML = `
      <div class="flex items-center justify-between gap-2 border-b border-lab-border/70 pb-1.5">
        <div>
          <span class="font-mono text-[10px] uppercase text-sky-400">Component Datasheet & Physics</span>
          <h4 class="text-sm font-bold text-white">${title}</h4>
        </div>
        <button type="button" id="wbLearnCloseBtn" class="ui-btn px-2 py-0.5 font-mono text-[10px]">Close ✕</button>
      </div>
      <p class="text-sky-100/90">${summary}</p>
      <p class="text-lab-muted leading-relaxed"><strong class="text-white">How It Works:</strong> ${physics}</p>
      ${pins.length ? `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono text-[10px]">
          ${pins.map(([pn, pd]) => `<div class="rounded bg-[#090d14] border border-lab-border px-2 py-1"><span class="text-amber-300">${pn}</span>: <span class="text-slate-300">${pd}</span></div>`).join('')}
        </div>
      ` : ''}
      <div class="rounded bg-rose-950/35 border border-rose-500/30 px-2.5 py-1.5 text-[11px] text-rose-200">
        <strong>⚠ Common Mistake:</strong> ${mistake}
      </div>
      ${snippet ? `
        <div class="space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-mono text-[10px] uppercase text-emerald-400">Starter C++ Example</span>
            <button type="button" id="wbLearnLoadSnippetBtn" class="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-[10px] font-semibold">Load into Simulator</button>
          </div>
          <pre class="rounded bg-[#090d14] border border-lab-border p-2 font-mono text-[10px] text-emerald-300 overflow-x-auto">${snippet.replace(/</g, '&lt;')}</pre>
        </div>
      ` : ''}
    `;
    learnDrawerEl.classList.remove('hidden');
    document.getElementById('wbLearnCloseBtn').addEventListener('click', () => learnDrawerEl.classList.add('hidden'));
    const loadBtn = document.getElementById('wbLearnLoadSnippetBtn');
    if (loadBtn && snippet) {
      loadBtn.addEventListener('click', () => {
        setCode(snippet);
        appendSerial(`[LEARN] Loaded starter snippet for ${title}`, 'ok');
      });
    }
  }

  function renderCodeExplainPanel() {
    if (!codeExplainPanelEl) return;
    if (!explainOpen) {
      codeExplainPanelEl.classList.add('hidden');
      return;
    }
    const code = codeEditor ? codeEditor.getValue() : state.code;
    const items = explainArduinoSketch(code);
    codeExplainPanelEl.innerHTML = `
      <div class="flex items-center justify-between font-mono text-[10px] text-sky-300 border-b border-sky-500/30 pb-1">
        <span>📖 Sketch Line & Concept Walkthrough</span>
        <button type="button" id="wbExplainCloseBtn" class="text-slate-400 hover:text-white">Hide ✕</button>
      </div>
      ${items.map(it => `
        <div class="rounded bg-[#090d14] border border-lab-border/80 px-2 py-1.5">
          <div class="flex items-center justify-between font-mono text-[10px]">
            <code class="text-emerald-300 font-semibold">${it.token}</code>
            <span class="text-sky-400">${it.category}</span>
          </div>
          <p class="text-slate-300 text-[11px] mt-0.5">${it.text}</p>
        </div>
      `).join('')}
    `;
    codeExplainPanelEl.classList.remove('hidden');
    const cBtn = document.getElementById('wbExplainCloseBtn');
    if (cBtn) cBtn.addEventListener('click', () => toggleCodeExplain(false));
  }

  function toggleCodeExplain(forceState) {
    explainOpen = forceState !== undefined ? Boolean(forceState) : !explainOpen;
    renderCodeExplainPanel();
    return explainOpen;
  }

  function renderChallengeBar(resultObj) {
    if (!challengeBarEl) return;
    if (!activeChallenge) {
      challengeBarEl.classList.add('hidden');
      return;
    }
    challengeBarEl.classList.remove('hidden');
    challengeBarEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span class="font-mono text-[10px] uppercase text-sky-300">🛠️ Challenge · ${activeChallenge.level}</span>
          <strong class="text-white ml-1.5">${activeChallenge.title}</strong>
        </div>
        <div class="flex items-center gap-1.5 font-mono text-[10px]">
          <button type="button" id="wbGradeChallengeBtn" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">✓ Check My Circuit</button>
          <button type="button" id="wbExitChallengeBtn" class="ui-btn px-2 py-1">Exit</button>
        </div>
      </div>
      <p class="text-slate-200">${activeChallenge.desc}</p>
      ${resultObj ? `<div id="wbChallengeResult" class="font-mono text-[11px] font-semibold ${resultObj.passed ? 'text-emerald-300' : 'text-amber-300'}">${resultObj.message}</div>` : ''}
    `;
    document.getElementById('wbGradeChallengeBtn').addEventListener('click', gradeActiveChallenge);
    document.getElementById('wbExitChallengeBtn').addEventListener('click', () => {
      activeChallenge = null;
      challengeBarEl.classList.add('hidden');
    });
  }

  function loadChallenge(ch) {
    if (!ch) return;
    stopSimulation();
    if (faultCoachEl) faultCoachEl.classList.add('hidden');
    smokeBadgeEl.classList.add('hidden');
    activeChallenge = ch;
    state.ubecVolt = ch.ubecVolt || 5.0;
    state.components = JSON.parse(JSON.stringify(ch.components || []));
    state.wires = (ch.wires || []).map(([from, to], i) => ({
      id: 'chg_' + (i + 1),
      from,
      to,
      color: inferWireColor(from, to)
    }));
    state.code = String(ch.code || '');
    if (codeEditor) codeEditor.setValue(state.code);
    syncVoltButtons();
    renderAllComponents();
    requestAnimationFrame(() => {
      if (disposed) return;
      syncAllPinsAndWires();
      fitCanvasToViewport();
    });
    renderChallengeBar(null);
    appendSerial(`[CHALLENGE] Loaded "${ch.title}"`, 'info');
  }

  function gradeActiveChallenge() {
    if (!activeChallenge) return { passed: false, message: 'No active challenge' };
    const net = buildNetlist();
    const safe = checkElectricalSafety();
    let passed = false;
    let message = '';

    switch (activeChallenge.id) {
      case 'safe_led': {
        const res = state.components.filter(c => c.type === 'resistor');
        const led = state.components.find(c => c.type === 'led');
        const mcu = getActiveMcu();
        const d2HasRes = mcu && res.some(r => net.same(`${mcu.id}:D2`, `${r.id}:1`) || net.same(`${mcu.id}:D2`, `${r.id}:2`));
        const directShort = mcu && led && state.wires.some(w =>
          (w.from === `${mcu.id}:D2` && w.to === `${led.id}:A`) || (w.to === `${mcu.id}:D2` && w.from === `${led.id}:A`)
        );
        passed = Boolean(res.length && led && mcu && d2HasRes && !directShort && net.same(`${led.id}:C`, `${mcu.id}:GND.1`));
        message = passed
          ? 'PASS ✓ Series resistor properly limits LED current!'
          : 'Not yet — insert a 220Ω resistor between ESP32:D2 and LED:A (remove the direct wire).';
        break;
      }
      case 'fix_overvolt':
        passed = safe.ok && state.ubecVolt < 7.0;
        message = passed
          ? `PASS ✓ Safe ${state.ubecVolt}V UBEC rail — MG90S servos protected!`
          : 'Not yet — lower UBEC voltage to 5.0V or 6.0V so servos do not burn!';
        break;
      case 'fix_cap_polarity': {
        const cap = state.components.find(c => c.type === 'cap');
        const pwr = state.components.find(c => c.type === 'power');
        passed = Boolean(safe.ok && cap && pwr && net.same(`${cap.id}:POS`, `${pwr.id}:UBEC_VOUT`) && net.same(`${cap.id}:NEG`, `${pwr.id}:GND`));
        message = passed
          ? 'PASS ✓ Capacitor polarity corrected (POS → UBEC_VOUT, NEG → GND)!'
          : 'Not yet — wire cap:POS to power:UBEC_VOUT and cap:NEG to power:GND.';
        break;
      }
      case 'fix_i2c_swap': {
        const pca = state.components.find(c => c.type === 'pca9685');
        const mcu = getActiveMcu();
        const spec = getMcuSpec(mcu);
        passed = Boolean(safe.ok && pca && mcu && net.same(`${mcu.id}:${spec.sda}`, `${pca.id}:SDA`) && net.same(`${mcu.id}:${spec.scl}`, `${pca.id}:SCL`));
        message = passed
          ? 'PASS ✓ I2C bus aligned (SDA→SDA, SCL→SCL)!'
          : `Not yet — wire ${spec.sda}→SDA and ${spec.scl}→SCL without crossing them.`;
        break;
      }
      case 'scale_6_servos': {
        const pcas = state.components.filter(c => c.type === 'pca9685');
        const nanos = state.components.filter(c => c.type === 'arduino_nano');
        const pwrs = state.components.filter(c => c.type === 'power');
        const caps = state.components.filter(c => c.type === 'cap');
        const nano = nanos[0];
        const i2cOk = nano && pcas.every(p => net.same(`${nano.id}:A4`, `${p.id}:SDA`) && net.same(`${nano.id}:A5`, `${p.id}:SCL`));
        passed = Boolean(safe.ok && nanos.length === 1 && pcas.length >= 2 && pwrs.length >= 1 && caps.length >= 1 && i2cOk);
        message = passed
          ? 'PASS ✓ Kept Arduino Nano, added 2× PCA9685 + UBEC + Cap, and wired I2C on A4/A5!'
          : 'Not yet — click 🔧 Auto-Fix Parts and ⚡ Auto-Wire to add UBEC, Cap, 2× PCA9685 and wire A4/A5.';
        break;
      }
      case 'build_2wd_car': {
        const mcu = getActiveMcu();
        const motors = state.components.filter(c => c.type === 'dc_motor');
        const l298 = state.components.find(c => c.type === 'l298n' || c.type === 'tb6612');
        const buck = state.components.find(c => c.type === 'buck_lm2596');
        const lipo = state.components.find(c => c.type === 'lipo_3s');
        const us = state.components.find(c => c.type === 'ultrasonic');
        passed = Boolean(safe.ok && mcu && l298 && motors.length >= 2 && buck && lipo && us && state.wires.length >= 10);
        message = passed
          ? 'PASS ✓ 2-Motor Obstacle Car powered cleanly via 3S LiPo + LM2596 Buck and wired!'
          : 'Not yet — ensure 3S LiPo + LM2596 5V Buck are added and L298N, 2× Motors, and HC-SR04 are wired.';
        break;
      }
      case 'build_oled_imu': {
        const mcu = getActiveMcu();
        const spec = getMcuSpec(mcu);
        const imu = state.components.find(c => c.type === 'mpu6050');
        const oled = state.components.find(c => c.type === 'ssd1306');
        const busOk = Boolean(mcu && imu && oled &&
          net.same(`${mcu.id}:${spec.sda}`, `${imu.id}:SDA`) &&
          net.same(`${mcu.id}:${spec.sda}`, `${oled.id}:DATA`) &&
          net.same(`${mcu.id}:${spec.scl}`, `${imu.id}:SCL`) &&
          net.same(`${mcu.id}:${spec.scl}`, `${oled.id}:CLK`));
        passed = Boolean(safe.ok && busOk);
        message = passed
          ? 'PASS ✓ Shared I2C bus wired to both MPU6050 (0x68) and SSD1306 OLED!'
          : 'Not yet — wire both MPU6050 (SDA/SCL) and SSD1306 (DATA/CLK) onto GPIO21 & GPIO22 + 3.3V/GND.';
        break;
      }
      case 'build_pan_tilt': {
        const mcu = getActiveMcu();
        const servos = state.components.filter(c => isServoType(c.type));
        const pca = state.components.find(c => c.type === 'pca9685');
        const cap = state.components.find(c => c.type === 'cap');
        const pwr = state.components.find(c => c.type === 'power' || c.type === 'lipo_3s');
        passed = Boolean(safe.ok && mcu && servos.length >= 2 && pca && cap && pwr && state.wires.length >= 10);
        message = passed
          ? 'PASS ✓ Dual-Servo Pan/Tilt Gimbal wired with PCA9685, UBEC power, and 1000µF capacitor!'
          : 'Not yet — add UBEC power, PCA9685, 1000µF Cap and wire servos + potentiometer.';
        break;
      }
      default:
        passed = safe.ok;
        message = safe.ok ? 'PASS ✓ Circuit verified!' : safe.reason;
    }

    const out = { passed, message };
    renderChallengeBar(out);
    appendSerial(`[GRADE] ${message}`, passed ? 'ok' : 'warn');
    return out;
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
    setBenchDirty(true);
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

    const srv = state.components.find(c => isServoType(c.type) && net.find(`${c.id}:PWM`) === targetNet);
    if (srv && wokwiElMap[srv.id]) {
      return `PWM ${wokwiElMap[srv.id].angle}°`;
    }

    const us = state.components.find(c => c.type === 'ultrasonic' && net.find(`${c.id}:ECHO`) === targetNet);
    if (us) {
      return `Echo (${us.distCm ?? 42}cm)`;
    }

    return state.wires.some(w => w.from === pinKey || w.to === pinKey) ? 'Signal Active' : 'Floating';
  }

  function getPinVoltageNumeric(pinKey, net) {
    const targetNet = net.find(pinKey);
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    const pwr = state.components.find(c => c.type === 'power');
    const { gndNets } = getMcuNets(net, mcu);

    if (pwr && net.find(`${pwr.id}:UBEC_VOUT`) === targetNet) return Number(state.ubecVolt || 5.0);
    if (pwr && net.find(`${pwr.id}:M360_5V`) === targetNet) return 5.0;
    if (gndNets.has(targetNet)) return 0.0;
    if (mcu && mcuPinKey(mcu, '3V3') && net.find(mcuPinKey(mcu, '3V3')) === targetNet) return 3.3;
    if (mcu && spec.vcc5 === '5V' && net.find(`${mcu.id}:5V`) === targetNet) return 5.0;
    if (mcu) {
      const logicV = parseFloat(spec.logicVolt) || 5.0;
      for (const [pin, duty] of Object.entries(interactiveState.pwmAnalog)) {
        if (net.find(mcuPinKey(mcu, pin)) === targetNet) return (duty / 255) * logicV;
      }
      for (const [pin, val] of Object.entries(interactiveState.gpioOut)) {
        if (net.find(mcuPinKey(mcu, pin)) === targetNet) return val ? logicV : 0.0;
      }
    }
    return 0.0;
  }

  function measureMultimeter(pinA, pinB) {
    const net = buildNetlist();
    const continuity = net.same(pinA, pinB);
    const vA = getPinVoltageNumeric(pinA, net);
    const vB = getPinVoltageNumeric(pinB, net);
    const deltaV = Math.abs(vA - vB);
    return {
      pinA,
      pinB,
      vA,
      vB,
      deltaV,
      continuity,
      summary: `ΔV = ${deltaV.toFixed(2)}V · ${continuity ? 'CONTINUITY (BEEP)' : 'OPEN'}`
    };
  }

  function startSimClock() {
    if (simClockTimer) clearInterval(simClockTimer);
    if (dcSpinTimer) clearInterval(dcSpinTimer);
    simStartMs = performance.now();
    const el = document.getElementById('wbSimClock');
    if (el) el.textContent = '00:00.0s';
    simClockTimer = setInterval(() => {
      const secs = Math.max(0, (performance.now() - simStartMs) / 1000);
      const mins = Math.floor(secs / 60);
      const rem = (secs % 60).toFixed(1).padStart(4, '0');
      const clk = document.getElementById('wbSimClock');
      if (clk) clk.textContent = `${String(mins).padStart(2, '0')}:${rem}s`;
      if (instruments && state.simStatus === 'running') {
        const servos = state.components.filter(c => isServoType(c.type));
        const firstAng = servos.length && simServoMap[servos[0].id] !== undefined ? simServoMap[servos[0].id] : 90;
        const pulseUs = 500 + (firstAng / 180) * 2000;
        const est = estimatePowerBudget(state.components, state.ubecVolt, true);
        const railDrop = Math.min(0.8, (est.railAmps || 0) * 0.06);
        instruments.recordScopeSample({ pulseUs, railVolt: Math.max(3.3, state.ubecVolt - railDrop) });
      }
    }, 100);
    dcSpinTimer = setInterval(() => {
      if (!disposed && state.simStatus === 'running') stepDcMotorRotors();
    }, 60);
  }

  function stopSimClock() {
    if (simClockTimer) {
      clearInterval(simClockTimer);
      simClockTimer = null;
    }
    if (dcSpinTimer) {
      clearInterval(dcSpinTimer);
      dcSpinTimer = null;
    }
  }

  function loadSavedList(key) {
    try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (_) { return []; }
  }
  function writeSavedList(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (_) {}
  }
  function pushRecentCircuit(label, payloadStr) {
    const list = loadSavedList(RECENT_CIRCUITS_KEY).filter(x => x.label !== label);
    list.unshift({ id: 'rec_' + Date.now(), label, savedAt: new Date().toLocaleTimeString(), data: payloadStr });
    writeSavedList(RECENT_CIRCUITS_KEY, list.slice(0, 5));
    renderSavedCircuitsMenu();
  }
  function saveToMyCircuits(customName) {
    const json = buildProjectJsonString();
    const label = customName || `Circuit (${state.components.length}p · ${new Date().toLocaleTimeString()})`;
    const list = loadSavedList(MY_CIRCUITS_KEY).filter(x => x.label !== label);
    list.unshift({ id: 'my_' + Date.now(), label, savedAt: new Date().toLocaleTimeString(), data: json });
    writeSavedList(MY_CIRCUITS_KEY, list.slice(0, 12));
    pushRecentCircuit(label, json);
    setBenchDirty(false);
    renderSavedCircuitsMenu();
    if (window.quadrupedShowToast) window.quadrupedShowToast(`Saved "${label}" to My Circuits`, { type: 'success' });
  }
  function renderSavedCircuitsMenu() {
    const listEl = document.getElementById('wbSavedCircuitsList');
    if (!listEl) return;
    const myList = loadSavedList(MY_CIRCUITS_KEY).map(x => ({ ...x, kind: 'my' }));
    const recList = loadSavedList(RECENT_CIRCUITS_KEY).map(x => ({ ...x, kind: 'recent' }));
    const combined = [...myList, ...recList];
    if (!combined.length) {
      listEl.innerHTML = '<div class="px-2 py-1.5 text-[10px] text-lab-muted">No recent or saved circuits yet.</div>';
      return;
    }
    listEl.innerHTML = combined.map((it, idx) => `
      <div class="flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg hover:bg-lab-inset text-[10px]">
        <button type="button" data-wb-load-saved="${idx}" class="flex-1 text-left truncate text-lab-fg hover:text-white">
          <span class="${it.kind === 'my' ? 'text-emerald-300' : 'text-sky-300'} mr-1">${it.kind === 'my' ? '★' : '↺'}</span>${it.label}
        </button>
        <button type="button" data-wb-del-saved="${idx}" title="Remove" class="text-lab-muted hover:text-lab-rose px-1">✕</button>
      </div>
    `).join('');
    listEl.querySelectorAll('[data-wb-load-saved]').forEach(btn => btn.addEventListener('click', () => {
      const it = combined[Number(btn.dataset.wbLoadSaved)];
      if (!it) return;
      try {
        importProjectJson(it.data, it.label);
        closeAllBenchMenus();
      } catch (_) {}
    }));
    listEl.querySelectorAll('[data-wb-del-saved]').forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const it = combined[Number(btn.dataset.wbDelSaved)];
      if (!it) return;
      const key = it.kind === 'my' ? MY_CIRCUITS_KEY : RECENT_CIRCUITS_KEY;
      writeSavedList(key, loadSavedList(key).filter(x => x.id !== it.id));
      renderSavedCircuitsMenu();
    }));
  }

  function buildProjectJsonString() {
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

  function exportProjectJson() {
    const json = buildProjectJsonString();
    setBenchDirty(false);
    pushRecentCircuit(`${state.presetId || 'custom'} (${state.components.length}p)`, json);
    return json;
  }

  function importProjectJson(jsonStr, label) {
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
    setBenchDirty(false);
    pushRecentCircuit(label || `${data.presetId || 'imported'} (${state.components.length}p)`, JSON.stringify(data, null, 2));
    syncVoltButtons();
    renderAllComponents();
    requestAnimationFrame(() => { if (!disposed) syncAllPinsAndWires(); });
    appendSerial(`[PROJECT] Loaded ${state.components.length} parts, ${state.wires.length} wires`, 'ok');
    return true;
  }

  function runSimulation() {
    if (codeEditor) state.code = codeEditor.getValue();
    smokeBadgeEl.classList.add('hidden');
    if (faultCoachEl) faultCoachEl.classList.add('hidden');
    renderCodeExplainPanel();

    const safe = checkElectricalSafety();
    if (!safe.ok) {
      haltOnFault(safe);
      return safe;
    }

    state.simStatus = 'running';
    state.lastResult = { status: 'running' };
    keypadQueue = [];
    if (instruments) instruments.clear();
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
    updatePowerMeter();
    renderWiresSvg();
    broadcastSimSyncTo3D();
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
    keypadQueue = [];
    Object.keys(interactiveState.gpioOut).forEach(k => delete interactiveState.gpioOut[k]);
    Object.keys(interactiveState.pwmAnalog).forEach(k => delete interactiveState.pwmAnalog[k]);
    Object.keys(interactiveState.toneFreq).forEach(k => delete interactiveState.toneFreq[k]);
    refreshDigitalOutputs(buildNetlist());
    renderWiresSvg();
    broadcastSimSyncTo3D();
    state.components.filter(c => isMcuType(c.type)).forEach(m => {
      if (wokwiElMap[m.id]) {
        wokwiElMap[m.id].ledPower = false;
        wokwiElMap[m.id].led1 = false;
        wokwiElMap[m.id].led13 = false;
        wokwiElMap[m.id].ledBuiltIn = false;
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
    updatePowerMeter();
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
      rot: opts.rot || 0,
      scale: def.scale || 1,
      props: opts.props || {}
    };
    state.components.push(comp);
    state.selectedCompId = id;
    renderAllComponents();
    requestAnimationFrame(() => {
      if (!disposed) syncAllPinsAndWires();
    });
    broadcastSimSyncTo3D();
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
    broadcastSimSyncTo3D();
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
    const lipos = state.components.filter(c => c.type === 'lipo_3s');
    const bucks = state.components.filter(c => c.type === 'buck_lm2596');
    const caps = state.components.filter(c => c.type === 'cap');
    const pcas = state.components.filter(c => c.type === 'pca9685');
    const servos = state.components.filter(c => isServoType(c.type));
    const dcMotors = state.components.filter(c => c.type === 'dc_motor');
    const l298ns = state.components.filter(c => c.type === 'l298n');
    const tb6612s = state.components.filter(c => c.type === 'tb6612');
    const steppers = state.components.filter(c => c.type === 'stepper');
    const a4988s = state.components.filter(c => c.type === 'a4988');
    const inas = state.components.filter(c => c.type === 'ina219');
    const relays = state.components.filter(c => c.type === 'relay');
    const diodes = state.components.filter(c => c.type === 'diode_1n4007');
    const leds = state.components.filter(c => c.type === 'led');
    const rgbLeds = state.components.filter(c => c.type === 'rgb_led');
    const resistors = state.components.filter(c => c.type === 'resistor');

    const added = [];
    const fixedNotes = [];
    let fixedVoltage = false;

    const needsMcu = !mcus.length;
    const neededHBridges = dcMotors.length > 0 ? Math.ceil(dcMotors.length / 2) : 0;
    const missingHBridges = Math.max(0, neededHBridges - (l298ns.length + tb6612s.length));
    const missingA4988s = Math.max(0, steppers.length - a4988s.length);
    const hasMotorsOrDrivers = dcMotors.length > 0 || l298ns.length > 0 || tb6612s.length > 0 || steppers.length > 0 || a4988s.length > 0;
    const needsLipo = (hasMotorsOrDrivers || bucks.length > 0) && !lipos.length && !powers.length;
    const willHaveLipo = lipos.length > 0 || needsLipo;
    const needsBuck = willHaveLipo && (mcus.length > 0 || needsMcu) && !bucks.length && !powers.length;
    const needsPower = (servos.length > 0 || pcas.length > 0) && !powers.length && !willHaveLipo;
    const needsVoltFix = servos.length > 0 && state.ubecVolt >= 7.0 &&
      servos.some(s => state.ubecVolt > (SERVO_SPECS[s.type]?.maxVolt || 6.0) + 0.3);
    const needsCap = (servos.length >= 2 || pcas.length > 0 || steppers.length > 0) && !caps.length;
    const neededPcas = (servos.length >= 2 || pcas.length > 0) ? Math.max(1, Math.ceil(servos.length / 4)) : 0;
    const missingPcas = Math.max(0, neededPcas - pcas.length);
    const missingFlybackDiodes = Math.max(0, relays.length - diodes.length);
    const neededResistors = leds.length + rgbLeds.length * 3;
    const missingResistors = Math.max(0, neededResistors - resistors.length);
    const conflictingPca = inas.length > 0 ? pcas.find(p => ((p.props && p.props.addr) || '0x40').toLowerCase() === '0x40') : null;

    if (!needsMcu && !needsPower && !needsLipo && !needsBuck && !needsVoltFix && !needsCap &&
        missingPcas === 0 && missingHBridges === 0 && missingA4988s === 0 && missingFlybackDiodes === 0 && missingResistors === 0 && !conflictingPca) {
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
    if (needsLipo) {
      const p = findFreeSlotXY(20, 20, 0, 110);
      added.push(spawnPartDirect('lipo_3s', { label: '3S LiPo 11.1V', ...p }).label);
    }
    if (needsBuck) {
      const p = findFreeSlotXY(20, 130, 0, 110);
      added.push(spawnPartDirect('buck_lm2596', { label: 'LM2596 5V Buck', ...p }).label);
    }
    if (needsVoltFix) {
      state.ubecVolt = 5.0;
      fixedVoltage = true;
      fixedNotes.push('Set UBEC to safe 5.0V');
      syncVoltButtons();
    }
    if (needsCap) {
      const p = findFreeSlotXY(268, 112, 0, 110);
      added.push(spawnPartDirect('cap', { label: '1000µF Cap', ...p }).label);
    }
    if (conflictingPca) {
      conflictingPca.props = { ...(conflictingPca.props || {}), addr: '0x41' };
      fixedNotes.push(`${conflictingPca.label} I2C → 0x41`);
    }
    for (let i = 0; i < missingHBridges; i++) {
      const idx = l298ns.length + i + 1;
      const p = findFreeSlotXY(320, 30 + (idx - 1) * 170, 240, 170);
      added.push(spawnPartDirect('l298n', { label: `L298N Driver #${idx}`, ...p }).label);
    }
    for (let i = 0; i < missingA4988s; i++) {
      const idx = a4988s.length + i + 1;
      const p = findFreeSlotXY(320, 40 + (idx - 1) * 145, 170, 145);
      added.push(spawnPartDirect('a4988', { label: `A4988 Driver #${idx}`, ...p }).label);
    }
    for (let i = 0; i < missingPcas; i++) {
      const idx = pcas.length + i;
      const addrHex = inas.length ? 0x41 + idx : 0x40 + idx;
      const addr = '0x' + addrHex.toString(16);
      const p = findFreeSlotXY(392, 20 + idx * 195, 270, 195);
      added.push(spawnPartDirect('pca9685', {
        label: `PCA9685 #${idx + 1}`,
        props: { addr },
        ...p
      }).label + ` (${addr})`);
    }
    for (let i = 0; i < missingFlybackDiodes; i++) {
      const p = findFreeSlotXY(300 + i * 110, 320, 110, 65);
      added.push(spawnPartDirect('diode_1n4007', {
        label: `1N4007 Flyback #${diodes.length + i + 1}`,
        ...p
      }).label);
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
    broadcastSimSyncTo3D();
    const summary = [
      added.length ? `Added: ${added.join(', ')}` : null,
      ...fixedNotes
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
    const servos = state.components.filter(c => isServoType(c.type));
    const steppers = state.components.filter(c => c.type === 'stepper');
    const relays = state.components.filter(c => c.type === 'relay');
    const leds = state.components.filter(c => c.type === 'led');
    const rgbLeds = state.components.filter(c => c.type === 'rgb_led');
    const lcds = state.components.filter(c => c.type === 'lcd1602' || c.type === 'lcd2004');
    const oleds = state.components.filter(c => c.type === 'ssd1306');
    const displaysMisc = state.components.filter(c => ['sevenseg', 'led_bar', 'neopixel', 'led_ring'].includes(c.type));
    const ultrasonics = state.components.filter(c => c.type === 'ultrasonic');
    const dhts = state.components.filter(c => c.type === 'dht22');
    const pirs = state.components.filter(c => c.type === 'pir');
    const joysticks = state.components.filter(c => c.type === 'joystick');
    const extraSensors = state.components.filter(c => ['photoresistor', 'ntc_temp', 'gas_sensor', 'flame_sensor', 'sound_sensor', 'ds1307', 'microsd', 'ir_receiver', 'rotary_enc', 'keypad', 'dip_switch', 'bno055', 'bno085', 'vl53l0x', 'ina219', 'hc05', 'lidar', 'esp32cam', 'gps_neo', 'fsr_foot', 'lora_sx1278', 'stereo_depth', 'elrs_rx', 'foot_fsr_hub', 'as5600_hub', 'pca9548a'].includes(c.type));
    const powerExtra = state.components.filter(c => ['lipo_3s', 'bms_2s', 'dual_ubec', 'buck_lm2596', 'mosfet_n', 'diode_1n4007'].includes(c.type));
    const motorExtra = state.components.filter(c => ['dc_motor', 'l298n', 'tb6612', 'a4988', 'gyro_stabilizer'].includes(c.type));
    const breadboards = state.components.filter(c => c.type === 'breadboard');
    const resistors = [...state.components.filter(c => c.type === 'resistor')];
    const buttons = state.components.filter(c => c.type === 'button');
    const pots = state.components.filter(c => c.type === 'pot' || c.type === 'slide_pot');
    const buzzers = state.components.filter(c => c.type === 'buzzer');

    // Zone 1: Power & MCU
    powers.forEach((c, i) => { c.x = 24; c.y = 20 + i * 135; });
    const mcuStartY = powers.length ? 20 + powers.length * 145 : 30;
    mcus.forEach((c, i) => { c.x = 24 + i * 240; c.y = mcuStartY; });

    // Zone 2: Support Modules & Breadboards
    let supY = 24;
    switches.forEach(c => { c.x = 272; c.y = supY; supY += 85; });
    caps.forEach(c => { c.x = 272; c.y = supY; supY += 105; });
    mpus.forEach(c => { c.x = 264; c.y = supY; supY += 120; });
    breadboards.forEach((b, i) => { b.x = 24 + i * 330; b.y = Math.max(460, supY + 20); });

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
      advancePer(lcd.type === 'lcd2004' ? 210 : 170);
    });
    oleds.forEach(ol => {
      ol.x = perX;
      ol.y = perY;
      advancePer(165);
    });
    displaysMisc.forEach(dp => {
      dp.x = perX;
      dp.y = perY;
      advancePer(150);
    });
    steppers.forEach(st => {
      st.x = perX;
      st.y = perY;
      advancePer(190);
    });
    motorExtra.forEach(m => {
      m.x = perX;
      m.y = perY;
      advancePer(m.type === 'l298n' ? 165 : m.type === 'dc_motor' ? 100 : 145);
    });
    powerExtra.forEach(p => {
      p.x = perX;
      p.y = perY;
      advancePer(115);
    });
    relays.forEach(rl => {
      rl.x = perX;
      rl.y = perY;
      advancePer(135);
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
    extraSensors.forEach(s => {
      s.x = perX;
      s.y = perY;
      advancePer(s.type === 'keypad' ? 210 : 145);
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
    const lipo = state.components.find(c => c.type === 'lipo_3s');
    const buck = state.components.find(c => c.type === 'buck_lm2596');
    const caps = state.components.filter(c => c.type === 'cap');
    const pcas = state.components.filter(c => c.type === 'pca9685');
    const mpus = state.components.filter(c => c.type === 'mpu6050');
    const servos = state.components.filter(c => isServoType(c.type));
    const dcMotors = state.components.filter(c => c.type === 'dc_motor');
    const l298ns = state.components.filter(c => c.type === 'l298n');
    const tb6612s = state.components.filter(c => c.type === 'tb6612');
    const steppers = state.components.filter(c => c.type === 'stepper');
    const a4988s = state.components.filter(c => c.type === 'a4988');
    const oleds = state.components.filter(c => c.type === 'ssd1306');
    const hc05s = state.components.filter(c => c.type === 'hc05');
    const relays = state.components.filter(c => c.type === 'relay');
    const leds = state.components.filter(c => c.type === 'led');
    const rgbLeds = state.components.filter(c => c.type === 'rgb_led');
    const lcds = state.components.filter(c => c.type === 'lcd1602' || c.type === 'lcd2004');
    const ds1307s = state.components.filter(c => c.type === 'ds1307');
    const i2cMiscSensors = state.components.filter(c => ['vl53l0x', 'bno055', 'bno085', 'ina219'].includes(c.type));
    const lidars = state.components.filter(c => c.type === 'lidar');
    const gyroStabs = state.components.filter(c => c.type === 'gyro_stabilizer');
    const espCams = state.components.filter(c => c.type === 'esp32cam');
    const gpsNeos = state.components.filter(c => c.type === 'gps_neo');
    const fsrFeet = state.components.filter(c => c.type === 'fsr_foot');
    const loras = state.components.filter(c => c.type === 'lora_sx1278');
    const bmsUnits = state.components.filter(c => c.type === 'bms_2s');
    const dualUbecs = state.components.filter(c => c.type === 'dual_ubec');
    const stereoDepths = state.components.filter(c => c.type === 'stereo_depth');
    const elrsRxs = state.components.filter(c => c.type === 'elrs_rx');
    const fsrHubs = state.components.filter(c => c.type === 'foot_fsr_hub');
    const as5600Hubs = state.components.filter(c => c.type === 'as5600_hub');
    const pcaMuxes = state.components.filter(c => c.type === 'pca9548a');
    const neopixels = state.components.filter(c => c.type === 'neopixel' || c.type === 'led_ring');
    const analogSensors = state.components.filter(c => ['photoresistor', 'ntc_temp', 'gas_sensor', 'flame_sensor', 'sound_sensor'].includes(c.type));
    const irs = state.components.filter(c => c.type === 'ir_receiver');
    const encoders = state.components.filter(c => c.type === 'rotary_enc');
    const ultrasonics = state.components.filter(c => c.type === 'ultrasonic');
    const dhts = state.components.filter(c => c.type === 'dht22');
    const pirs = state.components.filter(c => c.type === 'pir');
    const joysticks = state.components.filter(c => c.type === 'joystick');
    const resistors = [...state.components.filter(c => c.type === 'resistor')];
    const buttons = state.components.filter(c => c.type === 'button');
    const pots = state.components.filter(c => c.type === 'pot' || c.type === 'slide_pot');
    const buzzers = state.components.filter(c => c.type === 'buzzer');
    const breadboards = state.components.filter(c => c.type === 'breadboard');
    const mosfets = state.components.filter(c => c.type === 'mosfet_n');
    const diodes = state.components.filter(c => c.type === 'diode_1n4007');
    const switches = state.components.filter(c => c.type === 'switch');
    const dipSwitches = state.components.filter(c => c.type === 'dip_switch');
    const sevensegs = state.components.filter(c => c.type === 'sevenseg');
    const ledBars = state.components.filter(c => c.type === 'led_bar');
    const microsds = state.components.filter(c => c.type === 'microsd');
    const keypads = state.components.filter(c => c.type === 'keypad');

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
    if (pcas.length || mpus.length || lcds.length || oleds.length || i2cMiscSensors.length || ds1307s.length || as5600Hubs.length || pcaMuxes.length) {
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
    } else if (lipo && buck) {
      addW(`${lipo.id}:V+`, `${buck.id}:IN+`);
      addW(`${lipo.id}:GND`, `${buck.id}:IN-`);
      addW(`${buck.id}:OUT+`, `${mcu.id}:${spec.vin}`);
      addW(`${buck.id}:OUT-`, gndAltKey);
      caps.forEach(cap => {
        addW(`${lipo.id}:V+`, `${cap.id}:POS`);
        addW(`${lipo.id}:GND`, `${cap.id}:NEG`);
      });
    } else if (buck) {
      addW(`${buck.id}:OUT+`, `${mcu.id}:${spec.vin}`);
      addW(`${buck.id}:OUT-`, gndAltKey);
      caps.forEach(cap => {
        addW(`${buck.id}:OUT+`, `${cap.id}:POS`);
        addW(`${buck.id}:OUT-`, `${cap.id}:NEG`);
      });
    } else if (caps.length) {
      caps.forEach(cap => {
        addW(vccLogicKey, `${cap.id}:POS`);
        addW(gndAltKey, `${cap.id}:NEG`);
      });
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

    oleds.forEach(ol => {
      const vPin = pinCoords[`${ol.id}:VIN`] ? 'VIN' : pinCoords[`${ol.id}:3V3`] ? '3V3' : 'VCC';
      const sdaPin = pinCoords[`${ol.id}:DATA`] ? 'DATA' : 'SDA';
      const sclPin = pinCoords[`${ol.id}:CLK`] ? 'CLK' : 'SCL';
      addW(vccLogicKey, `${ol.id}:${vPin}`);
      addW(gndKey, `${ol.id}:GND`);
      addW(sdaKey, `${ol.id}:${sdaPin}`);
      addW(sclKey, `${ol.id}:${sclPin}`);
    });

    hc05s.forEach(bt => {
      const rxPin = allocPin(spec.gpioPool);
      const txPin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${bt.id}:VCC`);
      addW(gndKey, `${bt.id}:GND`);
      addW(`${bt.id}:TXD`, `${mcu.id}:${rxPin}`);
      addW(`${bt.id}:RXD`, `${mcu.id}:${txPin}`);
    });

    // Wire H-Bridge DC Motor Drivers (L298N + TB6612FNG) & DC Motors
    const dcQueue = [...dcMotors];
    const motorRailPos = lipo ? `${lipo.id}:V+` : power ? `${power.id}:UBEC_VOUT` : null;
    const motorRailGnd = lipo ? `${lipo.id}:GND` : power ? `${power.id}:GND` : gndKey;

    l298ns.forEach(drv => {
      if (motorRailPos) addW(motorRailPos, `${drv.id}:12V`);
      addW(motorRailGnd, `${drv.id}:GND`);
      addW(gndKey, `${drv.id}:GND`);
      const mA = dcQueue.shift();
      const mB = dcQueue.shift();
      if (mA) {
        const ena = allocPin(spec.pwmPool);
        const in1 = allocPin(spec.gpioPool);
        const in2 = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${ena}`, `${drv.id}:ENA`);
        addW(`${mcu.id}:${in1}`, `${drv.id}:IN1`);
        addW(`${mcu.id}:${in2}`, `${drv.id}:IN2`);
        addW(`${drv.id}:OUT1`, `${mA.id}:M+`);
        addW(`${drv.id}:OUT2`, `${mA.id}:M-`);
      }
      if (mB) {
        const enb = allocPin(spec.pwmPool);
        const in3 = allocPin(spec.gpioPool);
        const in4 = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${enb}`, `${drv.id}:ENB`);
        addW(`${mcu.id}:${in3}`, `${drv.id}:IN3`);
        addW(`${mcu.id}:${in4}`, `${drv.id}:IN4`);
        addW(`${drv.id}:OUT3`, `${mB.id}:M+`);
        addW(`${drv.id}:OUT4`, `${mB.id}:M-`);
      }
    });

    tb6612s.forEach(drv => {
      if (motorRailPos) addW(motorRailPos, `${drv.id}:VM`);
      addW(vccLogicKey, `${drv.id}:VCC`);
      addW(vccLogicKey, `${drv.id}:STBY`);
      addW(gndKey, `${drv.id}:GND`);
      const mA = dcQueue.shift();
      const mB = dcQueue.shift();
      if (mA) {
        const pwma = allocPin(spec.pwmPool);
        const ain1 = allocPin(spec.gpioPool);
        const ain2 = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${pwma}`, `${drv.id}:PWMA`);
        addW(`${mcu.id}:${ain1}`, `${drv.id}:AIN1`);
        addW(`${mcu.id}:${ain2}`, `${drv.id}:AIN2`);
        addW(`${drv.id}:AO1`, `${mA.id}:M+`);
        addW(`${drv.id}:AO2`, `${mA.id}:M-`);
      }
      if (mB) {
        const pwmb = allocPin(spec.pwmPool);
        const bin1 = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${pwmb}`, `${drv.id}:PWMB`);
        addW(`${mcu.id}:${bin1}`, `${drv.id}:BIN1`);
        addW(`${drv.id}:BO1`, `${mB.id}:M+`);
        addW(`${drv.id}:BO2`, `${mB.id}:M-`);
      }
    });

    dcQueue.forEach(m => {
      warnings.push(`DC Motor ${m.label} needs an L298N or TB6612 driver — run Auto-Fix Parts`);
    });

    // Wire A4988 Stepper Drivers & NEMA17 Steppers
    const stpQueue = [...steppers];
    a4988s.forEach(drv => {
      if (motorRailPos) addW(motorRailPos, `${drv.id}:VMOT`);
      addW(motorRailGnd, `${drv.id}:GND_M`);
      addW(vccLogicKey, `${drv.id}:VDD`);
      addW(gndKey, `${drv.id}:GND`);
      const stepPin = allocPin(spec.gpioPool);
      const dirPin = allocPin(spec.gpioPool);
      addW(`${mcu.id}:${stepPin}`, `${drv.id}:STEP`);
      addW(`${mcu.id}:${dirPin}`, `${drv.id}:DIR`);
      const st = stpQueue.shift();
      if (st) {
        addW(`${drv.id}:2B`, `${st.id}:B+`);
        addW(`${drv.id}:2A`, `${st.id}:B-`);
        addW(`${drv.id}:1A`, `${st.id}:A+`);
        addW(`${drv.id}:1B`, `${st.id}:A-`);
      }
    });
    stpQueue.forEach(st => {
      warnings.push(`Stepper ${st.label} needs an A4988 driver — run Auto-Fix Parts`);
    });

    lcds.forEach(lcd => {
      addW(vccLogicKey, `${lcd.id}:VCC`);
      addW(gndKey, `${lcd.id}:GND`);
      addW(sdaKey, `${lcd.id}:SDA`);
      addW(sclKey, `${lcd.id}:SCL`);
    });

    ds1307s.forEach(rtc => {
      addW(vccLogicKey, `${rtc.id}:5V`);
      addW(gndKey, `${rtc.id}:GND`);
      addW(sdaKey, `${rtc.id}:SDA`);
      addW(sclKey, `${rtc.id}:SCL`);
    });

    i2cMiscSensors.forEach(sen => {
      const vPin = sen.type === 'ina219' ? 'VCC' : 'VIN';
      addW(vccLogicKey, `${sen.id}:${vPin}`);
      addW(gndKey, `${sen.id}:GND`);
      addW(sdaKey, `${sen.id}:SDA`);
      addW(sclKey, `${sen.id}:SCL`);
    });

    lidars.forEach(ldr => {
      const rxPin = allocPin(spec.gpioPool);
      const txPin = allocPin(spec.gpioPool);
      const pwmPin = allocPin(spec.pwmPool);
      addW(power ? `${power.id}:UBEC_VOUT` : vccLogicKey, `${ldr.id}:5V`);
      addW(gndKey, `${ldr.id}:GND`);
      addW(`${ldr.id}:TX`, `${mcu.id}:${rxPin}`);
      addW(`${ldr.id}:RX`, `${mcu.id}:${txPin}`);
      addW(`${mcu.id}:${pwmPin}`, `${ldr.id}:PWM`);
    });

    gyroStabs.forEach(gy => {
      const pwmPin = allocPin(spec.pwmPool);
      const dirPin = allocPin(spec.gpioPool);
      addW(power ? `${power.id}:UBEC_VOUT` : vccLogicKey, `${gy.id}:5V`);
      addW(gndKey, `${gy.id}:GND`);
      addW(`${mcu.id}:${pwmPin}`, `${gy.id}:PWM`);
      addW(`${mcu.id}:${dirPin}`, `${gy.id}:DIR`);
    });

    espCams.forEach(cm => {
      const rxPin = allocPin(spec.gpioPool);
      const txPin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${cm.id}:5V`);
      addW(gndKey, `${cm.id}:GND`);
      addW(`${cm.id}:U0T`, `${mcu.id}:${rxPin}`);
      addW(`${cm.id}:U0R`, `${mcu.id}:${txPin}`);
    });

    gpsNeos.forEach(gp => {
      const rxPin = allocPin(spec.gpioPool);
      const txPin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${gp.id}:VCC`);
      addW(gndKey, `${gp.id}:GND`);
      addW(`${gp.id}:TXD`, `${mcu.id}:${rxPin}`);
      addW(`${gp.id}:RXD`, `${mcu.id}:${txPin}`);
      addW(sdaKey, `${gp.id}:SDA`);
      addW(sclKey, `${gp.id}:SCL`);
    });

    fsrFeet.forEach(fs => {
      const adcPin = allocPin(spec.adcPool);
      addW(vccLogicKey, `${fs.id}:VCC`);
      addW(gndKey, `${fs.id}:GND`);
      addW(`${fs.id}:AO`, `${mcu.id}:${adcPin}`);
    });

    loras.forEach(lr => {
      const mosi = allocPin(spec.gpioPool);
      const miso = allocPin(spec.gpioPool);
      const sck = allocPin(spec.gpioPool);
      const nss = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${lr.id}:3V3`);
      addW(gndKey, `${lr.id}:GND`);
      addW(`${mcu.id}:${mosi}`, `${lr.id}:MOSI`);
      addW(`${mcu.id}:${miso}`, `${lr.id}:MISO`);
      addW(`${mcu.id}:${sck}`, `${lr.id}:SCK`);
      addW(`${mcu.id}:${nss}`, `${lr.id}:NSS`);
    });

    bmsUnits.forEach(bms => {
      if (power) {
        addW(`${bms.id}:P+`, `${power.id}:UBEC_VOUT`);
        addW(`${bms.id}:P-`, `${power.id}:GND`);
      } else {
        addW(`${bms.id}:P-`, gndKey);
      }
    });

    dualUbecs.forEach(ub => {
      if (power) {
        addW(`${power.id}:VBATT`, `${ub.id}:VIN+`);
        addW(`${power.id}:GND`, `${ub.id}:VIN-`);
      } else {
        addW(gndKey, `${ub.id}:VIN-`);
      }
      if (pcas.length) {
        addW(`${ub.id}:VOUT`, `${pcas[0].id}:VPLUS`);
        addW(`${ub.id}:GND`, `${pcas[0].id}:GND`);
      } else {
        addW(`${ub.id}:GND`, gndKey);
      }
    });

    stereoDepths.forEach(sd => {
      const rxPin = allocPin(spec.gpioPool);
      const txPin = allocPin(spec.gpioPool);
      addW(power ? `${power.id}:UBEC_VOUT` : vccLogicKey, `${sd.id}:5V`);
      addW(gndKey, `${sd.id}:GND`);
      addW(`${sd.id}:TX`, `${mcu.id}:${rxPin}`);
      addW(`${sd.id}:RX`, `${mcu.id}:${txPin}`);
    });

    elrsRxs.forEach(rx => {
      const rxPin = allocPin(spec.gpioPool);
      const txPin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${rx.id}:5V`);
      addW(gndKey, `${rx.id}:GND`);
      addW(`${rx.id}:TX`, `${mcu.id}:${rxPin}`);
      addW(`${rx.id}:RX`, `${mcu.id}:${txPin}`);
    });

    fsrHubs.forEach(fh => {
      addW(vccLogicKey, `${fh.id}:VCC`);
      addW(gndKey, `${fh.id}:GND`);
      ['FL', 'FR', 'RL', 'RR'].forEach(ch => {
        const adcPin = allocPin(spec.adcPool);
        if (adcPin) addW(`${fh.id}:${ch}`, `${mcu.id}:${adcPin}`);
      });
    });

    as5600Hubs.forEach(enc => {
      const adcPin = allocPin(spec.adcPool);
      addW(vccLogicKey, `${enc.id}:3V3`);
      addW(gndKey, `${enc.id}:GND`);
      addW(sdaKey, `${enc.id}:SDA`);
      addW(sclKey, `${enc.id}:SCL`);
      if (adcPin) addW(`${enc.id}:OUT`, `${mcu.id}:${adcPin}`);
    });

    pcaMuxes.forEach(mx => {
      addW(vccLogicKey, `${mx.id}:VIN`);
      addW(gndKey, `${mx.id}:GND`);
      addW(sdaKey, `${mx.id}:SDA`);
      addW(sclKey, `${mx.id}:SCL`);
    });

    neopixels.forEach(np => {
      const pin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${np.id}:${np.type === 'neopixel' ? 'VDD' : 'VCC'}`);
      addW(gndKey, `${np.id}:${np.type === 'neopixel' ? 'VSS' : 'GND'}`);
      addW(`${mcu.id}:${pin}`, `${np.id}:DIN`);
    });

    analogSensors.forEach(s => {
      const aPinName = (s.type === 'photoresistor') ? 'AO' : (s.type === 'ntc_temp') ? 'OUT' : 'AOUT';
      const adcPin = allocPin(spec.adcPool);
      addW(vccLogicKey, `${s.id}:VCC`);
      addW(gndKey, `${s.id}:GND`);
      addW(`${s.id}:${aPinName}`, `${mcu.id}:${adcPin}`);
    });

    irs.forEach(ir => {
      const pin = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${ir.id}:VCC`);
      addW(gndKey, `${ir.id}:GND`);
      addW(`${mcu.id}:${pin}`, `${ir.id}:DAT`);
    });

    encoders.forEach(enc => {
      const clk = allocPin(spec.gpioPool);
      const dt = allocPin(spec.gpioPool);
      const sw = allocPin(spec.gpioPool);
      addW(vccLogicKey, `${enc.id}:VCC`);
      addW(gndKey, `${enc.id}:GND`);
      addW(`${mcu.id}:${clk}`, `${enc.id}:CLK`);
      addW(`${mcu.id}:${dt}`, `${enc.id}:DT`);
      addW(`${mcu.id}:${sw}`, `${enc.id}:SW`);
    });

    relays.forEach(rl => {
      const pin = allocPin(spec.gpioPool);
      addW(`${mcu.id}:${pin}`, `${rl.id}:COIL1`);
      addW(gndKey, `${rl.id}:COIL2`);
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
        if (idx === pcas.length * 4 && (pcas.length > 0 || servos.length >= 2)) {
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

    breadboards.forEach(bb => {
      addW(vccLogicKey, `${bb.id}:TP1`);
      addW(gndKey, `${bb.id}:TN1`);
    });

    mosfets.forEach(mf => {
      const gatePin = allocPin(spec.pwmPool);
      addW(`${mcu.id}:${gatePin}`, `${mf.id}:G`);
      addW(gndKey, `${mf.id}:S`);
      addW(vccLogicKey, `${mf.id}:D`);
    });

    diodes.forEach((di, idx) => {
      const rel = relays[idx];
      if (rel) {
        addW(`${rel.id}:COIL1`, `${di.id}:K`);
        addW(`${rel.id}:COIL2`, `${di.id}:A`);
      } else {
        addW(vccLogicKey, `${di.id}:K`);
        addW(gndKey, `${di.id}:A`);
      }
    });

    resistors.forEach(res => {
      const gpio = allocPin(spec.gpioPool);
      addW(`${mcu.id}:${gpio}`, `${res.id}:1`);
      addW(`${res.id}:2`, gndKey);
    });

    switches.forEach(sw => {
      const gpio = allocPin(spec.gpioPool);
      addW(`${mcu.id}:${gpio}`, `${sw.id}:2`);
      addW(`${sw.id}:1`, gndKey);
    });

    dipSwitches.forEach(dip => {
      ['1', '2', '3', '4'].forEach(ch => {
        const gpio = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${gpio}`, `${dip.id}:${ch}a`);
        addW(`${dip.id}:${ch}b`, gndKey);
      });
    });

    sevensegs.forEach(seg => {
      const comPin = pinCoords[`${seg.id}:COM.1`] ? 'COM.1' : 'COM';
      addW(`${seg.id}:${comPin}`, gndKey);
      ['A', 'B', 'C', 'D', 'E', 'F', 'G'].forEach(s => {
        const gpio = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${gpio}`, `${seg.id}:${s}`);
      });
    });

    ledBars.forEach(bar => {
      ['1', '2', '3', '4', '5', '6'].forEach(idx => {
        const gpio = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${gpio}`, `${bar.id}:A${idx}`);
        addW(`${bar.id}:C${idx}`, gndKey);
      });
    });

    microsds.forEach(sd => {
      addW(vccLogicKey, `${sd.id}:VCC`);
      addW(gndKey, `${sd.id}:GND`);
      ['CS', 'DI', 'DO', 'SCK'].forEach(pName => {
        const gpio = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${gpio}`, `${sd.id}:${pName}`);
      });
    });

    keypads.forEach(kp => {
      ['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'].forEach(kPin => {
        const gpio = allocPin(spec.gpioPool);
        addW(`${mcu.id}:${gpio}`, `${kp.id}:${kPin}`);
      });
    });

    state.wires = newWires;
    state.selectedPin = null;
    syncAllPinsAndWires();
    broadcastSimSyncTo3D();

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
    broadcastSimSyncTo3D();
    setBenchDirty(false);
    appendSerial(`[PRESET] Loaded "${preset.label}" (${state.components.length} parts, ${state.wires.length} wires)`, 'info');
  }

  function syncVoltButtons() {
    hostEl.querySelectorAll('[data-wb-volt]').forEach(b => {
      const act = Number(b.dataset.wbVolt) === state.ubecVolt;
      b.className = `px-2 py-1 text-[11px] transition ${act ? 'bg-sky-500/25 text-white font-semibold' : 'text-lab-muted hover:text-white'}`;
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
      onChange: (val) => { state.code = val; setBenchDirty(true); }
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
  const partSearchEl = document.getElementById('wbPartSearch');
  const partSearchResultsEl = document.getElementById('wbPartSearchResults');
  let searchMatches = [];

  const hideSearchResults = () => {
    if (partSearchResultsEl) partSearchResultsEl.classList.add('hidden');
  };

  const renderSearchResults = (query) => {
    if (!partSearchResultsEl) return;
    const q = String(query || '').trim();
    searchMatches = searchParts(q);
    if (!q) {
      partSearchResultsEl.classList.add('hidden');
      partSearchResultsEl.innerHTML = '';
      return;
    }
    if (!searchMatches.length) {
      partSearchResultsEl.innerHTML = '<div class="px-2.5 py-2 text-lab-muted">No matching components found.</div>';
      partSearchResultsEl.classList.remove('hidden');
      return;
    }
    partSearchResultsEl.innerHTML = searchMatches.slice(0, 14).map((p, idx) => `
      <button type="button" data-wb-searchpick="${p.type}" class="w-full text-left px-2 py-1.5 rounded hover:bg-sky-500/20 flex items-center justify-between gap-2 ${idx === 0 ? 'bg-sky-500/10' : ''}">
        <span class="text-white truncate">${p.label}</span>
        <span class="text-[9px] text-sky-300 shrink-0">${p.layer}</span>
      </button>
    `).join('');
    partSearchResultsEl.classList.remove('hidden');
  };

  if (partSearchEl && partSearchResultsEl) {
    partSearchEl.addEventListener('input', () => renderSearchResults(partSearchEl.value));
    partSearchEl.addEventListener('focus', () => {
      if (partSearchEl.value.trim()) renderSearchResults(partSearchEl.value);
    });
    partSearchEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' && searchMatches.length) {
        e.preventDefault();
        addComponent(searchMatches[0].type);
        partSearchEl.value = '';
        hideSearchResults();
      } else if (e.key === 'Escape') {
        hideSearchResults();
      }
    });
    partSearchResultsEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-wb-searchpick]');
      if (!btn) return;
      addComponent(btn.dataset.wbSearchpick);
      partSearchEl.value = '';
      hideSearchResults();
    });
  }

  hostEl.querySelectorAll('[data-wb-layer]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lid = btn.dataset.wbLayer;
      setLayerVisible(lid, state.layers[lid] === false);
    });
    btn.addEventListener('dblclick', () => soloLayer(btn.dataset.wbLayer));
  });
  const layerAllBtn = document.getElementById('wbLayerAllBtn');
  if (layerAllBtn) layerAllBtn.addEventListener('click', resetLayers);
  const layerModeBtn = document.getElementById('wbLayerModeBtn');
  if (layerModeBtn) {
    layerModeBtn.addEventListener('click', () => {
      setLayerMode(state.layerMode === 'hide' ? 'dim' : 'hide');
    });
  }

  runBtnEl.addEventListener('click', runSimulation);
  stopBtnEl.addEventListener('click', () => stopSimulation(false));
  presetSelectEl.addEventListener('change', e => loadPreset(e.target.value));
  document.getElementById('wbCodeZoomOutBtn').addEventListener('click', () => setCodeFontSize(codeFontPx - 1));
  document.getElementById('wbCodeZoomInBtn').addEventListener('click', () => setCodeFontSize(codeFontPx + 1));
  const explainBtnEl = document.getElementById('wbExplainCodeBtn');
  if (explainBtnEl) explainBtnEl.addEventListener('click', () => toggleCodeExplain());
  const partDrawerEl = document.getElementById('wbPartDrawer');
  const ercBadgeEl = document.getElementById('wbErcBadge');
  const ercDrawerEl = document.getElementById('wbErcDrawer');
  const sync3dBtnEl = document.getElementById('wbSync3dBtn');
  const sync3dModeBtnEl = document.getElementById('wbSync3dModeBtn');
  const open3dBtnEl = document.getElementById('wbOpen3dBtn');

  function updateErcBadge() {
    if (!ercBadgeEl) return { status: 'ok', issues: [] };
    const report = runElectricalRuleCheck(state.components, state.wires, state.ubecVolt, isMcuType, isServoType);
    const count = report.issues.length;
    if (report.status === 'error') {
      ercBadgeEl.textContent = `⛔ ERC: ${count}`;
      ercBadgeEl.className = 'font-mono text-[10px] px-2 py-0.5 rounded border border-rose-400/70 bg-rose-950/60 text-rose-200 font-semibold transition';
    } else if (report.status === 'warn') {
      ercBadgeEl.textContent = `⚠ ERC: ${count}`;
      ercBadgeEl.className = 'font-mono text-[10px] px-2 py-0.5 rounded border border-amber-400/70 bg-amber-950/60 text-amber-200 font-semibold transition';
    } else {
      ercBadgeEl.textContent = '✓ ERC: OK';
      ercBadgeEl.className = 'font-mono text-[10px] px-2 py-0.5 rounded border border-emerald-400/50 bg-emerald-950/40 text-emerald-300 transition';
    }
    if (state.ercDrawerOpen) renderErcDrawer(report);
    return report;
  }

  function renderErcDrawer(cachedReport) {
    if (!ercDrawerEl) return;
    if (!state.ercDrawerOpen) {
      ercDrawerEl.classList.add('hidden');
      return;
    }
    const report = cachedReport || runElectricalRuleCheck(state.components, state.wires, state.ubecVolt, isMcuType, isServoType);
    ercDrawerEl.innerHTML = `
      <div class="flex items-center justify-between border-b border-lab-border/70 pb-1">
        <span class="font-mono text-[10px] uppercase tracking-wider text-amber-300 font-semibold">Real-Time Electrical Rule Check (ERC)</span>
        <button type="button" id="wbErcCloseBtn" class="text-slate-400 hover:text-white font-mono text-[10px]">Close ✕</button>
      </div>
      ${report.issues.length ? report.issues.map(iss => `
        <div class="rounded-lg border px-2.5 py-1.5 ${iss.severity === 'error' ? 'bg-rose-950/40 border-rose-500/50 text-rose-200' : 'bg-amber-950/40 border-amber-500/50 text-amber-200'}">
          <div class="font-mono text-[11px] font-semibold">${iss.severity === 'error' ? '⛔' : '⚠'} ${iss.title}</div>
          <div class="text-[11px] opacity-90">${iss.detail}</div>
        </div>
      `).join('') : '<div class="font-mono text-[11px] text-emerald-300 py-1">All checked power rails, common grounds, I2C addresses, and driver enable pins look healthy ✓</div>'}
    `;
    ercDrawerEl.classList.remove('hidden');
    document.getElementById('wbErcCloseBtn')?.addEventListener('click', () => {
      state.ercDrawerOpen = false;
      ercDrawerEl.classList.add('hidden');
    });
  }

  function renderPartDrawer() {
    if (!partDrawerEl) return;
    if (!state.partDrawerOpen) {
      partDrawerEl.classList.add('hidden');
      return;
    }
    const cats = ['All', 'Microcontrollers', 'Motors & Drivers', 'Power & Passives', 'Displays & LEDs', 'Sensors & Modules', 'Inputs & Switches'];
    const q = drawerQuery.trim().toLowerCase();
    const list = PART_CATALOG.filter(p => {
      if (drawerCategory !== 'All' && p.category !== drawerCategory) return false;
      if (!q) return true;
      return `${p.label} ${p.type} ${p.keywords || ''} ${PART_SPEC_BADGES[p.type] || ''}`.toLowerCase().includes(q);
    });
    const layerColors = Object.fromEntries(LAYER_DEFS.map(l => [l.id, l.color]));
    partDrawerEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-lab-border/70">
        <div class="flex flex-wrap items-center gap-1">
          ${cats.map(cat => `
            <button type="button" data-wb-dcat="${cat}" class="px-2 py-0.5 rounded font-mono text-[10px] border transition ${
              drawerCategory === cat ? 'bg-sky-500/25 border-sky-400/60 text-white font-semibold' : 'bg-lab-surface border-lab-border text-lab-muted hover:text-white'
            }">${cat === 'All' ? `All (${PART_CATALOG.length})` : cat.split(' ')[0]}</button>
          `).join('')}
        </div>
        <div class="flex items-center gap-1.5">
          <input id="wbDrawerSearch" type="search" value="${drawerQuery.replace(/"/g, '&quot;')}" placeholder="Filter visual cards (996, motor, buck)..." class="w-48 bg-lab-surface border border-lab-border rounded px-2 py-0.5 font-mono text-[10px] text-white focus:outline-none focus:border-sky-400" />
          <button type="button" id="wbPartDrawerCloseBtn" class="ui-btn px-2 py-0.5 font-mono text-[10px]">✕</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1 pb-1.5 border-b border-lab-border/70">
        <span class="font-mono text-[10px] uppercase text-lab-muted mr-1">Quick Add:</span>
        ${[
          ['arduino_nano', '+ Nano'],
          ['servo', '+ MG90S'],
          ['servo_mg996r', '+ MG996R'],
          ['l298n', '+ L298N'],
          ['dc_motor', '+ DC Motor'],
          ['led', '+ LED'],
          ['ssd1306', '+ OLED'],
          ['ultrasonic', '+ HC-SR04']
        ].map(([t, lbl]) => `
          <button type="button" data-wb-quickadd="${t}" class="ui-btn px-2 py-0.5 font-mono text-[11px]">${lbl}</button>
        `).join('')}
      </div>
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1 pt-0.5">
        ${list.map(p => `
          <button type="button" data-wb-dspawn="${p.type}" class="group text-left p-2 rounded-xl border border-lab-border bg-lab-surface hover:border-sky-400/70 hover:bg-sky-950/35 transition flex flex-col gap-1.5">
            <div class="flex items-center justify-between gap-1.5">
              ${getPartThumbnailSvg(p.type)}
              <span class="font-mono text-[10px] px-1.5 py-0.5 rounded bg-lab-bg border border-lab-border text-sky-300 truncate">${PART_SPEC_BADGES[p.type] || p.layer}</span>
            </div>
            <div class="flex items-center gap-1 min-w-0">
              <span class="inline-block w-1.5 h-1.5 rounded-full shrink-0" style="background:${layerColors[p.layer] || '#38bdf8'}"></span>
              <span class="font-mono text-[11px] font-semibold text-white leading-snug line-clamp-1">${p.label}</span>
            </div>
          </button>
        `).join('')}
      </div>
    `;
    partDrawerEl.classList.remove('hidden');

    partDrawerEl.querySelectorAll('[data-wb-quickadd]').forEach(b => b.addEventListener('click', () => addComponent(b.dataset.wbQuickadd)));
    partDrawerEl.querySelectorAll('[data-wb-dcat]').forEach(b => b.addEventListener('click', () => {
      drawerCategory = b.dataset.wbDcat;
      renderPartDrawer();
    }));
    partDrawerEl.querySelectorAll('[data-wb-dspawn]').forEach(b => b.addEventListener('click', () => {
      addComponent(b.dataset.wbDspawn);
      b.classList.add('border-emerald-400', 'bg-emerald-950/40');
      setTimeout(() => b.classList.remove('border-emerald-400', 'bg-emerald-950/40'), 350);
    }));
    document.getElementById('wbPartDrawerCloseBtn')?.addEventListener('click', () => {
      state.partDrawerOpen = false;
      renderPartDrawer();
    });
    const ds = document.getElementById('wbDrawerSearch');
    if (ds) ds.addEventListener('input', e => {
      drawerQuery = e.target.value;
      renderPartDrawer();
      const f = document.getElementById('wbDrawerSearch');
      if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
    });
  }

  function closeAllBenchMenus() {
    closeBenchContextMenu();
    [
      ['wbProjectMenu', 'wbProjectMenuBtn'],
      ['wbColorMenu', 'wbColorMenuBtn'],
      ['wbLayersMenu', 'wbLayersMenuBtn']
    ].forEach(([menuId, btnId]) => {
      document.getElementById(menuId)?.classList.add('hidden');
      document.getElementById(btnId)?.setAttribute('aria-expanded', 'false');
    });
  }
  function bindBenchMenu(btnId, menuId) {
    const btn = document.getElementById(btnId);
    const menu = document.getElementById(menuId);
    if (!btn || !menu) return;
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const wasHidden = menu.classList.contains('hidden');
      closeAllBenchMenus();
      if (wasHidden) {
        if (menuId === 'wbProjectMenu') renderSavedCircuitsMenu();
        menu.classList.remove('hidden');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  }
  bindBenchMenu('wbProjectMenuBtn', 'wbProjectMenu');
  bindBenchMenu('wbColorMenuBtn', 'wbColorMenu');
  bindBenchMenu('wbLayersMenuBtn', 'wbLayersMenu');
  const onDocClickMenus = e => {
    if (!e.target.closest('#wbProjectMenu,#wbProjectMenuBtn,#wbColorMenu,#wbColorMenuBtn,#wbLayersMenu,#wbLayersMenuBtn,#wbContextMenu')) {
      closeAllBenchMenus();
    }
  };
  document.addEventListener('click', onDocClickMenus);

  // Mini 3D PiP Preview Card (draggable floating preview of live servo angles)
  const pip3dBtnEl = document.getElementById('wbPip3dBtn');
  const pip3dBoxEl = document.getElementById('wbPip3dBox');
  const pip3dHdrEl = document.getElementById('wbPip3dHeader');
  const pip3dCvEl = document.getElementById('wbPip3dCanvas');
  function drawMiniPipFrame() {
    if (!pip3dOpen || !pip3dCvEl || disposed) { pip3dRaf = null; return; }
    const ctx = pip3dCvEl.getContext('2d');
    if (ctx) {
      const w = pip3dCvEl.width, h = pip3dCvEl.height;
      ctx.fillStyle = '#070a0f';
      ctx.fillRect(0, 0, w, h);
      const servos = state.components.filter(c => isServoType(c.type));
      const ang = idx => {
        const s = servos[idx % Math.max(1, servos.length)];
        return s && simServoMap[s.id] !== undefined ? simServoMap[s.id] : 90;
      };
      const hips = state.sync3dMode === 'direct' ? [ang(0), ang(3), ang(6), ang(9)] : [ang(0), ang(0), ang(0), ang(0)];
      const thighs = state.sync3dMode === 'direct' ? [ang(1), ang(4), ang(7), ang(10)] : [ang(1), ang(1), ang(1), ang(1)];
      const knees = state.sync3dMode === 'direct' ? [ang(2), ang(5), ang(8), ang(11)] : [ang(2), ang(2), ang(2), ang(2)];
      // Draw isometric mini quadruped chassis & 4 legs driven live
      const cx = w / 2, cy = h * 0.42;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.beginPath();
      ctx.moveTo(cx - 46, cy - 12); ctx.lineTo(cx + 36, cy - 22);
      ctx.lineTo(cx + 52, cy + 12); ctx.lineTo(cx - 30, cy + 22);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      const mounts = [[cx - 46, cy - 12], [cx + 36, cy - 22], [cx - 30, cy + 22], [cx + 52, cy + 12]];
      const labels = ['FL', 'FR', 'RL', 'RR'];
      mounts.forEach(([mx, my], i) => {
        const a0 = ((hips[i] - 90) * Math.PI) / 180;
        const a1 = ((thighs[i] - 60) * Math.PI) / 180;
        const a2 = ((knees[i] - 35) * Math.PI) / 180;
        const side = i % 2 === 0 ? -1 : 1;
        const kx = mx + side * (16 + Math.sin(a0) * 8);
        const ky = my + 24 + Math.cos(a1) * 14;
        const fx = kx + side * Math.sin(a2) * 12;
        const fy = ky + 26 + Math.cos(a2) * 10;
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
        ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(kx, ky, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fb7185'; ctx.beginPath(); ctx.arc(fx, fy, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#94a3b8'; ctx.font = '9px monospace'; ctx.fillText(labels[i], mx - 6, my - 5);
      });
      ctx.fillStyle = state.simStatus === 'running' ? '#34d399' : '#94a3b8';
      ctx.font = '10px monospace';
      ctx.fillText(state.simStatus === 'running' ? `LIVE · ${servos.length} servos synced` : 'PAUSED · Click Run', 8, h - 8);
    }
    pip3dRaf = requestAnimationFrame(drawMiniPipFrame);
  }
  function setPip3dOpen(open) {
    pip3dOpen = Boolean(open);
    if (pip3dBoxEl) pip3dBoxEl.classList.toggle('hidden', !pip3dOpen);
    if (pip3dBtnEl) pip3dBtnEl.classList.toggle('ui-btn-active', pip3dOpen);
    if (pip3dOpen && !pip3dRaf) drawMiniPipFrame();
    else if (!pip3dOpen && pip3dRaf) { cancelAnimationFrame(pip3dRaf); pip3dRaf = null; }
  }
  pip3dBtnEl?.addEventListener('click', () => setPip3dOpen(!pip3dOpen));
  document.getElementById('wbPip3dCloseBtn')?.addEventListener('click', () => setPip3dOpen(false));
  if (pip3dHdrEl && pip3dBoxEl && canvasViewportEl) {
    pip3dHdrEl.addEventListener('mousedown', downEvt => {
      if (downEvt.target.closest('button')) return;
      downEvt.preventDefault();
      const boxRect = pip3dBoxEl.getBoundingClientRect();
      const vpRect = canvasViewportEl.getBoundingClientRect();
      const offX = downEvt.clientX - boxRect.left;
      const offY = downEvt.clientY - boxRect.top;
      const onMove = mv => {
        const l = Math.max(6, Math.min(vpRect.width - pip3dBoxEl.offsetWidth - 6, mv.clientX - vpRect.left - offX));
        const t = Math.max(6, Math.min(vpRect.height - pip3dBoxEl.offsetHeight - 6, mv.clientY - vpRect.top - offY));
        pip3dBoxEl.style.left = `${l}px`;
        pip3dBoxEl.style.top = `${t}px`;
        pip3dBoxEl.style.right = 'auto';
      };
      const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }
  renderSavedCircuitsMenu();

  // Draggable split handle between Left Pane (Code/Serial) and Right Pane (Circuit Canvas)
  const splitHandleEl = document.getElementById('wbSplitHandle');
  const splitWrapEl = document.getElementById('wbSplitWrap');
  const leftPaneEl = document.getElementById('wbLeftPane');
  if (splitHandleEl && splitWrapEl && leftPaneEl) {
    splitHandleEl.addEventListener('mousedown', downEvt => {
      downEvt.preventDefault();
      const onMove = moveEvt => {
        const rect = splitWrapEl.getBoundingClientRect();
        if (rect.width <= 0) return;
        leftPanePct = Math.max(24, Math.min(62, ((moveEvt.clientX - rect.left) / rect.width) * 100));
        leftPaneEl.style.width = `${leftPanePct.toFixed(1)}%`;
        fitCanvasToViewport();
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }

  function updateSync3dBtnUi() {
    if (!sync3dBtnEl) return;
    const lbl = document.getElementById('wbSync3dLabel');
    if (lbl) lbl.textContent = `3D Sync: ${state.sync3dEnabled ? 'ON' : 'OFF'}`;
    sync3dBtnEl.className = state.sync3dEnabled
      ? 'inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-400/60 bg-emerald-500/20 text-emerald-200 font-mono text-[11px] font-semibold transition'
      : 'inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-lab-border bg-lab-surface text-lab-muted font-mono text-[11px] transition';
  }

  document.getElementById('wbPartDrawerBtn')?.addEventListener('click', () => {
    state.partDrawerOpen = !state.partDrawerOpen;
    renderPartDrawer();
  });
  ercBadgeEl?.addEventListener('click', () => {
    state.ercDrawerOpen = !state.ercDrawerOpen;
    renderErcDrawer();
  });
  sync3dBtnEl?.addEventListener('click', () => {
    state.sync3dEnabled = !state.sync3dEnabled;
    updateSync3dBtnUi();
    broadcastSimSyncTo3D();
  });
  sync3dModeBtnEl?.addEventListener('click', () => {
    state.sync3dMode = state.sync3dMode === 'mirror' ? 'direct' : 'mirror';
    sync3dModeBtnEl.textContent = state.sync3dMode === 'mirror' ? 'Mirror 4 Legs' : '12-Ch Direct';
    broadcastSimSyncTo3D();
  });
  open3dBtnEl?.addEventListener('click', () => {
    state.sync3dEnabled = true;
    updateSync3dBtnUi();
    if (state.simStatus !== 'running') {
      const res = runSimulation();
      if (res && !res.ok) return;
    }
    broadcastSimSyncTo3D();
    if (window.quadrupedStudioShell && typeof window.quadrupedStudioShell.setWorkspace === 'function') {
      window.quadrupedStudioShell.setWorkspace('studio3d');
    } else {
      document.querySelector('#activityRail [data-workspace="studio3d"]')?.click();
    }
  });

  function runAutoCode() {
    closeAllBenchMenus();
    const mcu = getActiveMcu();
    const spec = getMcuSpec(mcu);
    const wasRunning = state.simStatus === 'running';
    const code = generateStarterCode(state.components, state.wires, mcu, spec, pinCoords);
    setCode(code);
    renderCodeExplainPanel();
    appendSerial(`[CODEGEN] Generated starter sketch for ${spec.label} (${state.components.length} parts, ${state.wires.length} wires)`, 'ok');
    if (window.quadrupedShowToast) {
      window.quadrupedShowToast(`Generated starter sketch for ${spec.label} (${state.components.length} parts)`, { type: 'success' });
    }
    if (wasRunning) {
      stopSimulation();
      runSimulation();
    }
    return code;
  }

  document.getElementById('wbAutoFixBtn').addEventListener('click', autoFixComponents);
  document.getElementById('wbAutoWireBtn').addEventListener('click', autoWireCircuit);
  document.getElementById('wbGenCodeBtn').addEventListener('click', runAutoCode);
  document.getElementById('wbSketchAutoCodeBtn')?.addEventListener('click', runAutoCode);
  document.getElementById('wbUndoBtn').addEventListener('click', undo);
  document.getElementById('wbRedoBtn').addEventListener('click', redo);
  document.getElementById('wbSaveMyCircuitBtn')?.addEventListener('click', () => {
    closeAllBenchMenus();
    saveToMyCircuits();
  });
  document.getElementById('wbSaveProjBtn').addEventListener('click', () => {
    closeAllBenchMenus();
    const json = exportProjectJson();
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.downloadFile === 'function') {
      window.quadrupedAppBridge.downloadFile('quadruped_sim.qsim.json', json);
    }
  });
  document.getElementById('wbLoadProjBtn').addEventListener('click', () => {
    closeAllBenchMenus();
    document.getElementById('wbLoadProjInput').click();
  });
  document.getElementById('wbExportBomBtn').addEventListener('click', () => {
    closeAllBenchMenus();
    const md = generateBomMarkdown(state.components, state.wires, PART_MAP);
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.downloadFile === 'function') {
      window.quadrupedAppBridge.downloadFile('circuit_bom.md', md);
    }
    appendSerial(`[EXPORT] Exported BOM & Pin Table (${state.components.length} parts, ${state.wires.length} wires)`, 'ok');
  });
  document.getElementById('wbExportSvgBtn').addEventListener('click', () => {
    closeAllBenchMenus();
    const svgStr = exportCircuitSvg(state.components, state.wires, pinCoords, state.layers, state.layerMode, PART_MAP);
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.downloadFile === 'function') {
      window.quadrupedAppBridge.downloadFile('circuit_diagram.svg', svgStr);
    }
    appendSerial('[EXPORT] Exported visible Circuit Vector SVG', 'ok');
  });
  if (meterBtnEl) {
    meterBtnEl.addEventListener('click', () => {
      multimeterMode = !multimeterMode;
      meterProbeA = null;
      state.selectedPin = null;
      pendingWaypoints = [];
      meterBtnEl.className = `inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-mono text-[11px] transition ${
        multimeterMode ? 'border-amber-400 bg-amber-500/25 text-white font-semibold' : 'border-lab-border bg-lab-surface text-amber-300 hover:text-white'
      }`;
      if (meterReadoutEl) {
        meterReadoutEl.textContent = multimeterMode ? 'Click Red probe pin...' : '';
        meterReadoutEl.classList.toggle('hidden', !multimeterMode);
      }
      renderPinHotspots();
      renderWiresSvg();
    });
  }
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
    if (!state.wires.length) {
      if (window.quadrupedShowToast) window.quadrupedShowToast('No wires to clear.', { type: 'info' });
      return;
    }
    pushHistory();
    clearWires();
    if (window.quadrupedShowToast) {
      window.quadrupedShowToast('All wires cleared', {
        type: 'warn',
        actionLabel: 'Undo',
        onAction: () => undo(),
        duration: 5000
      });
    }
  });
  hostEl.querySelectorAll('[data-wb-volt]').forEach(b => b.addEventListener('click', () => setUbecVolt(b.dataset.wbVolt)));
  hostEl.querySelectorAll('[data-wb-color]').forEach(b => b.addEventListener('click', () => {
    state.wireColorMode = b.dataset.wbColor;
    const chosen = WIRE_PALETTE.find(c => c.id === state.wireColorMode) || WIRE_PALETTE[0];
    const swatchDot = document.getElementById('wbColorSwatchDot');
    const swatchLbl = document.getElementById('wbColorSwatchLabel');
    if (swatchDot) swatchDot.style.background = chosen.color || 'conic-gradient(#ef4444,#38bdf8,#22c55e,#facc15,#ef4444)';
    if (swatchLbl) swatchLbl.textContent = `Wire: ${chosen.id === 'auto' ? 'Auto' : chosen.id}`;
    hostEl.querySelectorAll('[data-wb-color]').forEach(x => {
      const act = x.dataset.wbColor === state.wireColorMode;
      x.className = `w-full text-left px-2.5 py-1 rounded-lg border flex items-center gap-2 transition ${act ? 'border-lab-accent text-white bg-sky-500/20' : 'border-transparent text-lab-muted hover:bg-lab-inset hover:text-white'}`;
    });
    closeAllBenchMenus();
  }));
  hostEl.querySelectorAll('[data-wb-insttab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.wbInsttab;
      hostEl.querySelectorAll('[data-wb-insttab]').forEach(b => {
        const act = b.dataset.wbInsttab === tab;
        b.className = `px-2 py-0.5 rounded border ${act ? 'bg-sky-500/20 border-sky-400/50 text-white font-semibold' : 'bg-lab-surface border-lab-border text-lab-muted hover:text-white'}`;
      });
      document.getElementById('wbInstPanelMonitor').classList.toggle('hidden', tab !== 'monitor');
      document.getElementById('wbInstPanelPlotter').classList.toggle('hidden', tab !== 'plotter');
      document.getElementById('wbInstPanelLogic').classList.toggle('hidden', tab !== 'logic');
      document.getElementById('wbInstPanelScope')?.classList.toggle('hidden', tab !== 'scope');
      if (instruments && (tab === 'plotter' || tab === 'logic' || tab === 'scope')) instruments.render();
    });
  });

  document.getElementById('wbClearSerialBtn').addEventListener('click', () => {
    state.serialLines = [];
    serialLogEl.innerHTML = '';
    if (instruments) instruments.clear();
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
      closeAllBenchMenus();
      if (state.selectedPin || state.selectedCompId || multimeterMode || highlightedNetPins) {
        state.selectedPin = null;
        highlightedNetPins = null;
        pendingWaypoints = [];
        state.selectedCompId = null;
        multimeterMode = false;
        meterProbeA = null;
        if (meterReadoutEl) meterReadoutEl.classList.add('hidden');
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
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && state.selectedCompId) {
      e.preventDefault();
      duplicateComponent(state.selectedCompId);
    } else if (!e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'r' && state.selectedCompId) {
      e.preventDefault();
      rotateComponent(state.selectedCompId, 90);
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
  canvasEl.addEventListener('click', e => {
    hideSearchResults();
    closeAllBenchMenus();
    if (state.selectedPin) {
      const rect = canvasEl.getBoundingClientRect();
      let wx = (e.clientX - rect.left) / (canvasScale || 1);
      let wy = (e.clientY - rect.top) / (canvasScale || 1);
      if (gridSnap) {
        wx = Math.round(wx / 10) * 10;
        wy = Math.round(wy / 10) * 10;
      }
      pendingWaypoints.push({ x: wx, y: wy });
      renderWiresSvg();
    } else if (highlightedNetPins) {
      highlightedNetPins = null;
      renderPinHotspots();
      renderWiresSvg();
    }
  });
  canvasEl.addEventListener('contextmenu', e => {
    if (state.selectedPin) {
      e.preventDefault();
      state.selectedPin = null;
      pendingWaypoints = [];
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
    rotateComponent,
    duplicateComponent,
    generateStarterCode: () => {
      const mcu = getActiveMcu();
      return generateStarterCode(state.components, state.wires, mcu, getMcuSpec(mcu), pinCoords);
    },
    getPowerEstimate: () => estimatePowerBudget(state.components, state.ubecVolt, state.simStatus === 'running'),
    exportBomMarkdown: () => generateBomMarkdown(state.components, state.wires, PART_MAP),
    exportCircuitSvg: () => exportCircuitSvg(state.components, state.wires, pinCoords, state.layers, state.layerMode, PART_MAP),
    measureMultimeter,
    getInstrumentStats: () => (instruments ? instruments.getStats() : null),
    getErcReport: () => runElectricalRuleCheck(state.components, state.wires, state.ubecVolt, isMcuType, isServoType),
    set3DSync: (enabled, mode) => {
      state.sync3dEnabled = Boolean(enabled);
      if (mode) state.sync3dMode = mode;
      updateSync3dBtnUi();
      if (sync3dModeBtnEl) sync3dModeBtnEl.textContent = state.sync3dMode === 'mirror' ? 'Mirror 4 Legs' : '12-Ch Direct';
      broadcastSimSyncTo3D();
    },
    get3DSyncState: () => window.__quadrupedSimSync || null,
    openComponentGuide,
    toggleCodeExplain,
    loadChallenge,
    gradeActiveChallenge,
    searchParts,
    setLayerVisible,
    soloLayer,
    resetLayers,
    setLayerMode,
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
      if (pip3dRaf) { cancelAnimationFrame(pip3dRaf); pip3dRaf = null; }
      vpObserver.disconnect();
      document.removeEventListener('click', onDocClickMenus);
      window.removeEventListener('keydown', onBenchKeyDown);
      runner.stop();
      if (codeEditor) codeEditor.dispose();
      delete window.quadrupedWokwiBenchApi;
    }
  };
  window.quadrupedWokwiBenchApi = api;
  return api;
}
