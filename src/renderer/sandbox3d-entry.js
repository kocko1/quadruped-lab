import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { buildImportedCircuit3D } from './sandbox3d-circuit-import.js';
import { createQuadrupedPhysicsWorld } from './sandbox3d-physics.js';
import { UBEC_RATINGS } from './servo-model.js';
import {
  MCU_PRESETS,
  DEFAULT_MCU_SKETCH,
  compileMcuStabilizer,
  generateLayoutFirmware,
  exportArduinoIno
} from './sandbox3d-mcu-runtime.js';

const MATERIALS = {
  pla: { id: 'pla', name: 'PLA+', density: 1.0, color: 0x1e293b },
  petg: { id: 'petg', name: 'PETG', density: 1.04, color: 0x1e3a5f },
  cf: { id: 'cf', name: 'Carbon Fiber', density: 0.62, color: 0x111827 }
};

const SERVO_CLASSES = {
  mg90s: { id: 'mg90s', name: 'MG90S', label: 'MG90S (2.2 kg·cm, 13g)', torqueKgCm: 2.2, unitMassG: 13, maxRadPerSec: 9.5, stallCurrentA: 0.65, color: 0x0284c7, scale: 1.0 },
  mg996r: { id: 'mg996r', name: 'MG996R', label: 'MG996R (9.4 kg·cm, 55g)', torqueKgCm: 9.4, unitMassG: 55, maxRadPerSec: 6.2, stallCurrentA: 1.4, color: 0x0f766e, scale: 1.25 },
  apklvsr13: { id: 'apklvsr13', name: 'APKLVSR 13kg', label: 'APKLVSR 13kg (13 kg·cm, 55g)', torqueKgCm: 13.0, unitMassG: 55, maxRadPerSec: 6.8, stallCurrentA: 1.55, color: 0xe11d48, scale: 1.25 },
  ds3218: { id: 'ds3218', name: 'DS3218', label: 'DS3218 (20 kg·cm, 60g)', torqueKgCm: 20.0, unitMassG: 60, maxRadPerSec: 6.5, stallCurrentA: 2.2, color: 0x7c3aed, scale: 1.32 }
};

const COMPONENTS_META = [
  {
    id: 'battery',
    name: '2× 18650 Pack',
    massG: 115,
    desc: '7.4V Li-Ion power pack — heaviest module on the robot, directly governs Center of Gravity.',
    pinsInfo: '7.4V +, GND -',
    placementTip: 'Mount near chassis center or under-belly for neutral pitch balance.'
  },
  {
    id: 'switch',
    name: 'Main Toggle Switch',
    massG: 8,
    desc: 'Master mechanical cutoff between 7.4V battery positive and both voltage regulators.',
    pinsInfo: 'IN (Batt+), OUT (Switched+)',
    placementTip: 'Place on an outer/top edge for quick emergency shutoff.'
  },
  {
    id: 'ubec',
    name: 'Servo UBEC (8/10/20 A)',
    massG: 48,
    desc: 'High-current switching regulator for the servo rail, 5V/6V/7.4V jumper. Pick its rating (8, 10 or 20 A continuous) next to the jumper: twelve MG996R servos can pull more than 8 A, and a starved rail cuts their torque.',
    pinsInfo: 'VIN, GND, VOUT (5V/6V/7.4V jumper)',
    placementTip: 'Bottom or front deck near PCA9685 screw terminals to keep 16 AWG runs short.'
  },
  {
    id: 'mini360',
    name: 'Mini360 5V Buck',
    massG: 4,
    desc: 'Dedicated low-noise 5V logic regulator isolating the ESP32 from servo brownouts.',
    pinsInfo: 'IN+, GND, OUT 5V Logic',
    placementTip: 'Keep close to ESP32 VIN; avoids sharing high-current servo rail.'
  },
  {
    id: 'esp32',
    name: 'ESP32 DevKit',
    massG: 10,
    desc: 'Dual-core 240MHz MCU running IK gait math, Wi-Fi telemetry, and I2C master bus.',
    pinsInfo: 'VIN, 3V3, GND, GPIO21 (SDA), GPIO22 (SCL)',
    placementTip: 'Top front/center keeps USB port and Wi-Fi antenna accessible.'
  },
  {
    id: 'pca9685',
    name: 'PCA9685 16-Ch',
    massG: 12,
    desc: '12-bit I2C PWM servo driver (0x40) driving all 12 leg joints over 2 I2C wires.',
    pinsInfo: 'V+/GND Screw Term, VCC, GND, SDA, SCL, CH0–CH11',
    placementTip: 'Bottom center gives symmetric short harnesses to all 4 hip corners.'
  },
  {
    id: 'mpu6050',
    name: 'MPU6050 IMU',
    massG: 4,
    desc: '6-axis gyroscope + accelerometer (0x68) for pitch/roll terrain self-leveling.',
    pinsInfo: 'VCC (3.3V), GND, SDA, SCL, AD0',
    placementTip: 'Mount flat right-side-up with X arrow pointing forward (+X).'
  },
  {
    id: 'cap',
    name: '1000µF 16V Cap',
    massG: 5,
    desc: 'Bulk electrolytic surge capacitor smoothing sudden multi-servo current spikes.',
    pinsInfo: '+ Leg (V+), - Stripe Leg (GND)',
    placementTip: 'Place next to PCA9685 V+/GND screw terminals; match white - stripe to GND.'
  },
  {
    id: 'esp32cam',
    name: 'ESP32-CAM Vision',
    massG: 35,
    optional: true,
    desc: 'Optional OV2640 Wi-Fi camera module for FPV streaming & AprilTag vision.',
    pinsInfo: 'CAM 5V (Logic), GND',
    placementTip: 'Mount on Top · Front facing forward (+X).'
  },
  {
    id: 'lidar',
    name: '2D LiDAR Turret',
    massG: 120,
    optional: true,
    desc: 'Spinning 360° laser scanner for SLAM mapping and obstacle avoidance.',
    pinsInfo: '5V Motor/Laser (UBEC), GND',
    placementTip: 'Mount centered on Top · Center to keep CoG balanced.'
  },
  {
    id: 'hcsr04',
    name: 'HC-SR04 Ultrasonic',
    massG: 12,
    optional: true,
    desc: 'Dual-transducer sonar rangefinder for short-range front obstacle checks.',
    pinsInfo: 'VCC (3.3V/5V), GND',
    placementTip: 'Place on front deck edge for unobstructed sonar beam.'
  },
  {
    id: 'oled',
    name: '0.96" OLED Display',
    massG: 8,
    optional: true,
    desc: 'I2C 128×64 status screen showing battery voltage, gait mode, and IP.',
    pinsInfo: 'VCC (3.3V), GND, SDA, SCL',
    placementTip: 'Place on Top deck for quick visual telemetry.'
  },
  {
    id: 'batt_extra',
    name: 'Extra 2S 18650 Pack',
    massG: 115,
    optional: true,
    desc: 'Parallel 2S Li-Ion pack doubling runtime while significantly adding chassis weight.',
    pinsInfo: '7.4V +, GND -',
    placementTip: 'Counter-balance against main battery on Under-Belly or Top deck.'
  },
  {
    id: 'payload_block',
    name: 'Custom Payload Weight',
    massG: 150,
    optional: true,
    desc: 'Configurable ballast block to test real servo torque limits & balance under load.',
    pinsInfo: 'Mechanical Only (No Pins)',
    placementTip: 'Adjust custom mass in grams in Mode B to stress-test legs.'
  },
  {
    id: 'gyro_stabilizer',
    name: 'Active Gyro Stabilizer',
    massG: 95,
    optional: true,
    desc: 'Spinning reaction-wheel CMG flywheel actively cancelling pitch/roll tilt & external pushes.',
    pinsInfo: '5V High-Current (UBEC), GND, PWM Ctrl',
    placementTip: 'Mount near center of mass (Center or Under-Belly) for symmetric tilt counter-torque.'
  },
  {
    id: 'bno085',
    name: 'BNO085 9-DOF IMU',
    massG: 6,
    optional: true,
    desc: 'Hardware quaternion-fusion 9-axis gyro+accel+mag IMU (+35% leveling stiffness, replaces or upgrades MPU6050).',
    pinsInfo: 'VCC (3.3V), GND, SDA, SCL',
    placementTip: 'Mount flat right-side-up facing forward (+X) for crisp tilt stabilization.'
  },
  {
    id: 'tof_array',
    name: 'VL53L5CX 8×8 ToF Depth',
    massG: 10,
    optional: true,
    desc: '8×8 multi-zone Time-of-Flight depth array (VL53L5CX / L1X) for spatial step, curb, and obstacle mapping.',
    pinsInfo: 'VCC (3.3V), GND, SDA, SCL',
    placementTip: 'Place on Front deck edge or Under-Belly Front for clear IR depth field.'
  },
  {
    id: 'ld2450_radar',
    name: 'HLK-LD2450 24GHz Radar',
    massG: 7,
    optional: true,
    desc: '24 GHz mmWave Doppler human-tracking radar module (256k baud UART) boosting target & obstacle detection (+3% Acc).',
    pinsInfo: 'VCC (5V Logic), GND, TX, RX',
    placementTip: 'Mount forward-facing on Top Front-R or Top Front for unobstructed mmWave beam.'
  },
  {
    id: 'gps_neo',
    name: 'NEO-M8N GPS+Compass',
    massG: 28,
    optional: true,
    desc: 'Ceramic patch GPS & magnetometer module locking heading & boosting yaw stiffness (+25%).',
    pinsInfo: 'VCC (5V/3.3V), GND',
    placementTip: 'Mount on Top deck with clear sky view.'
  },
  {
    id: 'ina219',
    name: 'INA219 Power Monitor',
    massG: 6,
    optional: true,
    desc: 'I2C shunt current/voltage sensor streaming live Wattage and servo draw in Walk Test.',
    pinsInfo: 'VCC (3.3V), GND, SDA, SCL',
    placementTip: 'Place near UBEC/PCA9685 on Bottom or Top deck.'
  },
  {
    id: 'buzzer_led',
    name: 'Status Buzzer & RGB',
    massG: 10,
    optional: true,
    desc: 'Piezo alarm + live RGB telemetry dome mirroring robot walk/tilt/fault status.',
    pinsInfo: 'VCC (5V), GND',
    placementTip: 'Mount on Top side/rear for visible 360° telemetry glow.'
  },
  {
    id: 'dual_ubec',
    name: 'Secondary 8A UBEC Rail',
    massG: 22,
    optional: true,
    desc: 'Parallel 8A servo regulator doubling bus headroom from 8A to 16A to eliminate DS3218 voltage sag.',
    pinsInfo: 'UBEC2_IN (7.4V), UBEC2_OUT (5V/6V), UBEC2_GND',
    placementTip: 'Mount on Bottom or Under-Belly near main UBEC.'
  },
  {
    id: 'stereo_depth',
    name: 'OAK-D Stereo Depth',
    massG: 48,
    optional: true,
    desc: 'Dual-baseline stereo RGB-D camera providing high-precision 220mm forward obstacle depth (96% Acc).',
    pinsInfo: 'STEREO_VCC (5V), STEREO_GND',
    placementTip: 'Mount on Top Front with clear forward binocular baseline.'
  },
  {
    id: 'elrs_rx',
    name: 'ExpressLRS 2.4GHz RX',
    massG: 8,
    optional: true,
    desc: 'Low-latency CRSF RC link boosting manual yaw turn authority (85°/s vs 65°/s).',
    pinsInfo: 'ELRS_VCC (5V), ELRS_GND',
    placementTip: 'Mount on Top Left/Right for clean RF antenna clearance.'
  },
  {
    id: 'foot_fsr_hub',
    name: '4× Foot FSR Hub',
    massG: 14,
    optional: true,
    desc: 'Quad analog ground-pressure breakout reducing steep slope & camber slip by 35%.',
    pinsInfo: 'FSR_VCC (3.3V), FSR_GND',
    placementTip: 'Mount on Bottom or Under-Belly near leg harness.'
  },
  {
    id: 'as5600_hub',
    name: 'AS5600 Encoder Hub',
    massG: 16,
    optional: true,
    desc: '12-bit closed-loop magnetic joint encoders boosting servo tracking slew (+18%) and self-righting torque (+15%).',
    pinsInfo: 'ENC_VCC (3.3V), ENC_GND, ENC_SDA, ENC_SCL',
    placementTip: 'Mount on Top or Bottom near PCA9685 I2C bus.'
  },
  {
    id: 'pca9548a',
    name: 'PCA9548A 8-Ch I2C Mux',
    massG: 6,
    optional: true,
    desc: 'Isolated I2C multiplexer eliminating sensor address collisions and adding +3% sensor fusion accuracy.',
    pinsInfo: 'MUX_VCC (3.3V), MUX_GND, MUX_SDA, MUX_SCL',
    placementTip: 'Mount on Bottom or Top near ESP32 I2C header.'
  }
];

const COMP_MAP = Object.fromEntries(COMPONENTS_META.map(c => [c.id, c]));

const SLOTS = [
  { id: 'top_front', label: 'Top · Front', deck: 'top', xFrac: 0.44, zFrac: 0 },
  { id: 'top_center', label: 'Top · Center', deck: 'top', xFrac: 0, zFrac: 0 },
  { id: 'top_rear', label: 'Top · Rear', deck: 'top', xFrac: -0.44, zFrac: 0 },
  { id: 'top_left', label: 'Top · Left', deck: 'top', xFrac: 0, zFrac: -0.29 },
  { id: 'top_right', label: 'Top · Right', deck: 'top', xFrac: 0, zFrac: 0.29 },
  { id: 'bot_front', label: 'Bottom · Front', deck: 'bot', xFrac: 0.44, zFrac: 0 },
  { id: 'bot_center', label: 'Bottom · Center', deck: 'bot', xFrac: 0, zFrac: 0 },
  { id: 'bot_rear', label: 'Bottom · Rear', deck: 'bot', xFrac: -0.44, zFrac: 0 },
  { id: 'bot_left', label: 'Bottom · Left', deck: 'bot', xFrac: 0, zFrac: -0.29 },
  { id: 'bot_right', label: 'Bottom · Right', deck: 'bot', xFrac: 0, zFrac: 0.29 },
  { id: 'belly_front', label: 'Under-Belly · Front', deck: 'belly', xFrac: 0.40, zFrac: 0 },
  { id: 'belly_center', label: 'Under-Belly · Center', deck: 'belly', xFrac: 0, zFrac: 0 },
  { id: 'belly_rear', label: 'Under-Belly · Rear', deck: 'belly', xFrac: -0.40, zFrac: 0 },
  { id: 'belly_left', label: 'Under-Belly · Left', deck: 'belly', xFrac: 0, zFrac: -0.29 },
  { id: 'belly_right', label: 'Under-Belly · Right', deck: 'belly', xFrac: 0, zFrac: 0.29 },
  { id: 'top_front_l', label: 'Top · Front-L', deck: 'top', xFrac: 0.34, zFrac: -0.29 },
  { id: 'top_front_r', label: 'Top · Front-R', deck: 'top', xFrac: 0.34, zFrac: 0.29 },
  { id: 'top_rear_l', label: 'Top · Rear-L', deck: 'top', xFrac: -0.34, zFrac: -0.29 },
  { id: 'top_rear_r', label: 'Top · Rear-R', deck: 'top', xFrac: -0.34, zFrac: 0.29 },
  { id: 'bot_front_l', label: 'Bottom · Front-L', deck: 'bot', xFrac: 0.34, zFrac: -0.29 },
  { id: 'bot_front_r', label: 'Bottom · Front-R', deck: 'bot', xFrac: 0.34, zFrac: 0.29 },
  { id: 'bot_rear_l', label: 'Bottom · Rear-L', deck: 'bot', xFrac: -0.34, zFrac: -0.29 },
  { id: 'bot_rear_r', label: 'Bottom · Rear-R', deck: 'bot', xFrac: -0.34, zFrac: 0.29 }
];

const SLOT_MAP = Object.fromEntries(SLOTS.map(s => [s.id, s]));

const DOMAIN_COLORS = {
  '7.4V Batt': 0xef4444,
  '5V High-Current': 0xdc2626,
  '5V Logic': 0xfb7185,
  '3.3V I2C': 0x38bdf8,
  'SDA': 0xfbbf24,
  'SCL': 0x34d399,
  'PWM': 0xf97316,
  'GND': 0x334155
};

const REFERENCE_PLACEMENTS = {
  battery: { slotId: 'belly_center', rotDeg: 0 },
  switch: { slotId: 'top_right', rotDeg: 0 },
  ubec: { slotId: 'bot_front', rotDeg: 0 },
  mini360: { slotId: 'bot_left', rotDeg: 0 },
  esp32: { slotId: 'top_left', rotDeg: 0 },
  pca9685: { slotId: 'bot_rear', rotDeg: 0 },
  mpu6050: { slotId: 'top_rear', rotDeg: 0 },
  cap: { slotId: 'belly_rear', rotDeg: 0 }
};

const DEFAULT_PLACEMENTS = {
  ...REFERENCE_PLACEMENTS,
  esp32cam: { slotId: 'belly_front', rotDeg: 0 },
  lidar: { slotId: 'top_center', rotDeg: 0 },
  hcsr04: { slotId: 'top_front', rotDeg: 0 },
  gyro_stabilizer: { slotId: 'bot_center', rotDeg: 0 }
};

const LAYOUT_PRESETS = {
  full_sensor: {
    label: 'Default Full Sensor',
    servoId: 'mg996r',
    dof: 12,
    ubecVolt: 5.0,
    autoWire: true,
    placements: DEFAULT_PLACEMENTS
  },
  my_s3_8dof: {
    label: 'My Order · S3 8-DOF',
    servoId: 'apklvsr13',
    dof: 8,
    ubecVolt: 6.0,
    autoWire: true,
    placements: {
      battery: { slotId: 'belly_center', rotDeg: 0 },
      switch: { slotId: 'top_right', rotDeg: 0 },
      ubec: { slotId: 'bot_front', rotDeg: 0 },
      mini360: { slotId: 'bot_left', rotDeg: 0 },
      esp32: { slotId: 'top_left', rotDeg: 0 },
      esp32cam: { slotId: 'top_front', rotDeg: 0 },
      pca9685: { slotId: 'bot_rear', rotDeg: 0 },
      bno085: { slotId: 'top_center', rotDeg: 0 },
      cap: { slotId: 'belly_rear', rotDeg: 0 },
      tof_array: { slotId: 'belly_front', rotDeg: 0 },
      ld2450_radar: { slotId: 'top_front_r', rotDeg: 0 }
    }
  },
  balanced: {
    label: 'Balanced (Ref)',
    placements: REFERENCE_PLACEMENTS
  },
  low_cog: {
    label: 'Low CoG (Belly)',
    placements: {
      esp32: { slotId: 'top_front', rotDeg: 0 },
      battery: { slotId: 'belly_center', rotDeg: 0 },
      mpu6050: { slotId: 'top_center', rotDeg: 0 },
      switch: { slotId: 'top_right', rotDeg: 0 },
      mini360: { slotId: 'top_left', rotDeg: 0 },
      ubec: { slotId: 'bot_front', rotDeg: 0 },
      pca9685: { slotId: 'bot_center', rotDeg: 0 },
      cap: { slotId: 'bot_rear', rotDeg: 0 }
    }
  },
  front_heavy: {
    label: 'Front-Heavy',
    placements: {
      esp32: { slotId: 'top_center', rotDeg: 0 },
      battery: { slotId: 'top_front', rotDeg: 0 },
      mpu6050: { slotId: 'top_rear', rotDeg: 0 },
      switch: { slotId: 'top_right', rotDeg: 0 },
      mini360: { slotId: 'top_left', rotDeg: 0 },
      ubec: { slotId: 'bot_front', rotDeg: 0 },
      pca9685: { slotId: 'bot_center', rotDeg: 0 },
      cap: { slotId: 'bot_rear', rotDeg: 0 }
    }
  },
  rear_heavy: {
    label: 'Rear-Heavy',
    placements: {
      esp32: { slotId: 'top_front', rotDeg: 0 },
      battery: { slotId: 'top_rear', rotDeg: 0 },
      mpu6050: { slotId: 'top_center', rotDeg: 0 },
      switch: { slotId: 'top_right', rotDeg: 0 },
      mini360: { slotId: 'top_left', rotDeg: 0 },
      ubec: { slotId: 'bot_front', rotDeg: 0 },
      pca9685: { slotId: 'bot_center', rotDeg: 0 },
      cap: { slotId: 'bot_rear', rotDeg: 0 }
    }
  }
};

const REFERENCE_WIRES = [
  { a: 'BATT_POS', b: 'SW_IN' },
  { a: 'SW_OUT', b: 'UBEC_IN' },
  { a: 'SW_OUT', b: 'M360_IN' },
  { a: 'BATT_GND', b: 'UBEC_GND' },
  { a: 'BATT_GND', b: 'M360_GND' },
  { a: 'M360_OUT', b: 'ESP_VIN' },
  { a: 'M360_GND', b: 'ESP_GND' },
  { a: 'UBEC_OUT', b: 'PCA_VPLUS' },
  { a: 'UBEC_GND', b: 'PCA_PGND' },
  { a: 'UBEC_OUT', b: 'CAP_POS' },
  { a: 'UBEC_GND', b: 'CAP_NEG' },
  { a: 'ESP_GND', b: 'PCA_GND' },
  { a: 'ESP_3V3', b: 'PCA_VCC' },
  { a: 'ESP_SDA', b: 'PCA_SDA' },
  { a: 'ESP_SCL', b: 'PCA_SCL' },
  { a: 'ESP_3V3', b: 'MPU_VCC' },
  { a: 'ESP_GND', b: 'MPU_GND' },
  { a: 'ESP_SDA', b: 'MPU_SDA' },
  { a: 'ESP_SCL', b: 'MPU_SCL' }
];

const DEFAULT_WIRES = [
  ...REFERENCE_WIRES,
  { a: 'M360_OUT', b: 'CAM_VCC' },
  { a: 'ESP_GND', b: 'CAM_GND' },
  { a: 'UBEC_OUT', b: 'LIDAR_VCC' },
  { a: 'UBEC_GND', b: 'LIDAR_GND' },
  { a: 'ESP_3V3', b: 'US_VCC' },
  { a: 'ESP_GND', b: 'US_GND' },
  { a: 'UBEC_OUT', b: 'GYRO_VCC' },
  { a: 'UBEC_GND', b: 'GYRO_GND' },
  { a: 'PCA_CH', b: 'GYRO_PWM' }
];

function classifyWireMeta(aId, bId, domainA, domainB) {
  const pair = [aId, bId].join(' ');
  const doms = [domainA, domainB];

  if (pair.includes('_SDA') || doms.includes('SDA')) {
    return { category: 'i2c_logic', railName: 'I2C SDA (GPIO21)', awg: '24 AWG', radius: 0.72, color: 0xfbbf24, side: 1, lane: 1 };
  }
  if (pair.includes('_SCL') || doms.includes('SCL')) {
    return { category: 'i2c_logic', railName: 'I2C SCL (GPIO22)', awg: '24 AWG', radius: 0.72, color: 0x34d399, side: 1, lane: 2 };
  }
  if (doms.includes('GND') || pair.includes('GND') || pair.includes('CAP_NEG')) {
    return { category: 'power', railName: 'Common Ground Star', awg: '16–20 AWG', radius: 1.45, color: 0x334155, side: -1, lane: 0 };
  }
  if (doms.includes('7.4V Batt')) {
    return { category: 'power', railName: '7.4V Battery Main', awg: '16–18 AWG', radius: 1.75, color: 0xef4444, side: -1, lane: 1 };
  }
  if (doms.includes('5V High-Current')) {
    return { category: 'power', railName: '5V High-Current Servo', awg: '16–18 AWG', radius: 1.75, color: 0xdc2626, side: -1, lane: 2 };
  }
  if (doms.includes('5V Logic')) {
    return { category: 'i2c_logic', railName: '5V Clean Logic', awg: '20–22 AWG', radius: 1.15, color: 0xfb7185, side: 1, lane: 0 };
  }
  return { category: 'i2c_logic', railName: '3.3V Logic Rail', awg: '24 AWG', radius: 0.85, color: 0x38bdf8, side: 1, lane: 3 };
}

export function mountSandbox3D(hostEl, opts = {}) {
  if (!hostEl) throw new Error('Missing sandbox host element');
  const sidebarEl = opts && opts.sidebarEl ? opts.sidebarEl : null;

  const state = {
    mode: 'frame', // 'frame' | 'layout' | 'wire' | 'walk'
    ghostFrame: false,
    wireFilter: 'all', // 'all' | 'power' | 'i2c_logic' | 'servos' | 'none'
    hoveredWireId: null,
    twinMode: 'off', // 'off' | 'live' | 'sim'
    twinData: { pitch: 0, roll: 0, yaw: 0, angles: new Array(12).fill(90), lastPacketAt: 0 },
    frame: {
      length: 150,
      width: 82,
      deckSpacing: 32,
      material: 'pla',
      l1: 55,
      l2: 60,
      hipOffset: 22,
      kneeDir: 'dog', // 'dog' | 'insect'
      dof: 12, // 12 | 8
      servoId: 'mg996r'
    },
    placements: JSON.parse(JSON.stringify(DEFAULT_PLACEMENTS)),
    selectedCompId: 'battery',
    ubecVolt: 5.0,
    ubecAmps: 20,
    mainSwitchOn: false,
    servoHarnessWired: true,
    wires: DEFAULT_WIRES.map((w, i) => ({ id: 'ref_' + i, ...w })),
    selectedPinId: null,
    lastReport: null,
    maxWireLocalY: 0,
    customPayloadMassG: 150,
    simSpeed: 1.0,
    simPaused: false,
    walk: {
      gait: 'trot', // 'stand' | 'rearup' | 'creep' | 'trot' | 'bound'
      terrain: 'flat', // 'flat' | 'ramp' | 'step' | 'stairs' | 'bumpy' | 'camber' | 'rocky' | 'obstacles'
      rampDeg: 10,
      stepHeightMm: 18,
      obstacleHeightMm: 22,
      camberDeg: 10,
      stepLiftMm: 24,
      strideLenMm: 30,
      showFootPaths: true,
      stepClipped: false,
      rollDeg: 0,
      pitchDeg: 0,
      yawDeg: 0,
      imuAutoLevel: true,
      active: false,
      status: 'READY', // 'READY' | 'DROPPING' | 'WALKING' | 'STALL' | 'TIPPED' | 'FAULT'
      controlMode: 'auto', // 'auto' | 'manual'
      manualInput: { forward: 0, turn: 0, boostLift: false },
      sensorData: {
        hasLidar: false,
        hasSonar: false,
        hasCam: false,
        hasImu: true,
        hasVision: false,
        accuracyPct: 0,
        frontDistMm: 240,
        frontObsH: 0,
        autoLiftMm: 24,
        rays: [],
        statusText: 'No Vision Sensors (Blind)'
      },
      yMm: 95,
      vyMm: 0,
      vxMm: 0,
      zMm: 0,
      vzMm: 0,
      prevBipedStanceLeg: -1,
      prevTripodStanceKey: '',
      gyroActive: false,
      gyroTorqueNm: 0,
      simPitchRad: 0,
      simRollRad: 0,
      vPitchRad: 0,
      vRollRad: 0,
      collapseFrac: 0,
      phase: 0,
      distanceCm: 0,
      lateralZMm: 0,
      tippedReason: '',
      tippedRollDir: 0,
      autoSelfRight: true,
      tippedTimer: 0,
      recoverStage: '',
      recoverTimer: 0,
      recoverAttempts: 0,
      recoverFailedReason: '',
      jointLimited: false,
      ubecSag: false,
      estBusCurrentA: 0,
      slopeSlipFrac: 0,
      surface: 'concrete',
      stumbleTimer: 0,
      blockedTimer: 0,
      bellyHit: false,
      collisionLabel: ''
    },
    envMode: 'lab', // 'lab' | 'real'
    hardware: {
      battSocPct: 100,
      battVoltV: 8.4,
      servoTempC: 25,
      imuBiasRollRad: 0,
      imuBiasPitchRad: 0,
      imuCalibrated: true,
      servoTrimDeg: [0, 0, 0, 0]
    },
    mcu: {
      open: false,
      preset: 'balanced',
      code: DEFAULT_MCU_SKETCH,
      loopHz: 100,
      status: 'OK',
      error: '',
      lastTelemetry: null
    }
  };

  let mcuRuntime = compileMcuStabilizer(state.mcu.code);
  let mcuEditor = null;
  let wireSeq = 500;
  let disposed = false;
  let rafId = null;
  let prevTime = performance.now();
  const prevFootLocalX = [null, null, null, null];
  // Per-leg foothold correction (mm along the heading) chosen at touchdown
  const footholdShift = [0, 0, 0, 0];
  const footholdShiftTarget = [null, null, null, null];
  const prevFootOnGround = [false, false, false, false];

  const mcuDrawerHtml = `
    <div id="sbMcuDrawer" class="hidden absolute top-14 right-3 w-[430px] h-[480px] z-20 rounded-xl border border-sky-400/40 bg-[#0b111b]/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden">
      <div data-mcu-resize="n" class="absolute top-0 left-2 right-2 h-1.5 cursor-ns-resize z-30"></div>
      <div data-mcu-resize="s" class="absolute bottom-0 left-2 right-2 h-1.5 cursor-ns-resize z-30"></div>
      <div data-mcu-resize="w" class="absolute top-2 bottom-2 left-0 w-1.5 cursor-ew-resize z-30"></div>
      <div data-mcu-resize="e" class="absolute top-2 bottom-2 right-0 w-1.5 cursor-ew-resize z-30"></div>
      <div data-mcu-resize="nw" class="absolute top-0 left-0 w-3 h-3 cursor-nwse-resize z-40"></div>
      <div data-mcu-resize="ne" class="absolute top-0 right-0 w-3 h-3 cursor-nesw-resize z-40"></div>
      <div data-mcu-resize="sw" class="absolute bottom-0 left-0 w-3 h-3 cursor-nesw-resize z-40"></div>
      <div data-mcu-resize="se" title="Drag to resize window" class="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize z-40 flex items-end justify-end p-0.5 text-sky-400/70 hover:text-sky-300">
        <svg viewBox="0 0 10 10" class="w-2.5 h-2.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 9L9 2M5.5 9L9 5.5"/></svg>
      </div>
      <div id="sbMcuDragHeader" title="Drag to move · Double-click to maximize/restore" class="shrink-0 px-3 py-2 border-b border-lab-border bg-[#0f172a] flex flex-wrap items-center justify-between gap-1.5 cursor-move select-none">
        <span class="font-mono text-[11px] font-semibold text-sky-300">ESP32 Stabilization Firmware</span>
        <div class="flex items-center gap-1">
          <select id="sbMcuPresetSel" title="Stabilization Firmware Preset" class="bg-lab-bg border border-lab-border rounded px-1.5 py-0.5 font-mono text-[10px] text-white cursor-pointer">
            ${Object.values(MCU_PRESETS).map(p => `<option value="${p.id}">${p.label}</option>`).join('')}
          </select>
          <select id="sbMcuHzSel" title="MCU Control Loop Frequency" class="bg-lab-bg border border-lab-border rounded px-1.5 py-0.5 font-mono text-[10px] text-sky-200 cursor-pointer">
            <option value="50">50Hz</option>
            <option value="100" selected>100Hz</option>
            <option value="200">200Hz</option>
          </select>
          <button type="button" id="sbMcuMaxBtn" title="Maximize / Restore Window" class="px-1.5 py-0.5 rounded hover:bg-white/10 font-mono text-[11px] text-slate-300 hover:text-white cursor-pointer">□</button>
          <button type="button" id="sbMcuCloseBtn" title="Close MCU Code Drawer" class="px-1.5 py-0.5 rounded hover:bg-white/10 font-mono text-xs text-slate-300 hover:text-white cursor-pointer">×</button>
        </div>
      </div>
      <div class="shrink-0 px-2.5 py-1.5 border-b border-lab-border/70 bg-lab-inset flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
        <button type="button" id="sbMcuFlashBtn" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">▶ Flash to 3D</button>
        <button type="button" id="sbMcuMatchLayoutBtn" title="Regenerate C++ firmware tailored to current DOF, IMU, and mounted sensors" class="px-2 py-1 rounded border border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 font-semibold">⚡ Match Layout</button>
        <button type="button" id="sbMcuExportInoBtn" class="px-2 py-1 rounded border border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200">Export .ino</button>
        <button type="button" id="sbMcuSync2dBtn" class="px-2 py-1 rounded border border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 text-purple-200">Send to 2D</button>
        <button type="button" id="sbMcuResetBtn" class="px-2 py-1 rounded border border-lab-border hover:bg-white/10 text-slate-300">Reset</button>
      </div>
      <div id="sbMcuEditorMount" class="flex-1 min-h-0 bg-[#090d14] overflow-hidden"></div>
      <div class="shrink-0 px-2.5 py-1.5 border-t border-lab-border bg-[#090d14] space-y-0.5 font-mono text-[10px]">
        <div id="sbMcuStatus" class="text-emerald-300 truncate">✓ Compiled &amp; Active (stabilizeStep loaded)</div>
        <div id="sbMcuTelemetry" class="text-slate-400 truncate">Roll:+0.0° Pitch:+0.0° | LegCmd: 0/0 | Gyro: 0.00Nm | Lab 100Hz</div>
      </div>
    </div>
  `;

  const toolbarExtraBtnsHtml = (isGlass) => {
    const cls = isGlass
      ? 'studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px]'
      : 'ui-btn px-2 py-1 text-[10px] font-mono';
    return `
      <button type="button" id="sbEnvModeBtn" title="Toggle Ideal Lab (0 IMU noise, 0 latency) vs Real-World (IMU noise + drift + discrete loop delay + floor perturbations)" class="${cls} text-emerald-300">Conditions: Lab</button>
      <button type="button" id="sbMcuCodeBtn" title="View &amp; edit C++ stabilization code running on the 3D robot MCU" class="${cls} text-sky-300">MCU Code</button>
    `;
  };

  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <div class="grid grid-cols-2 gap-1" id="sbModeBtns">
        <button type="button" data-sb-mode="frame" class="ui-btn px-2 py-1.5 text-[11px] font-medium ui-btn-active">A. Frame</button>
        <button type="button" data-sb-mode="layout" class="ui-btn px-2 py-1.5 text-[11px] font-medium">B. Layout</button>
        <button type="button" data-sb-mode="wire" class="ui-btn px-2 py-1.5 text-[11px] font-medium">C. Wiring</button>
        <button type="button" data-sb-mode="walk" class="ui-btn px-2 py-1.5 text-[11px] font-medium">D. Walk</button>
        <button type="button" data-sb-mode="circuit" class="col-span-2 ui-btn px-2 py-1.5 text-[11px] font-medium text-emerald-300 border-emerald-500/40">⚡ E. Imported 3D Circuit</button>
      </div>
      <div id="sbPanelLeft" class="space-y-2.5 text-xs"></div>
    `;
    hostEl.innerHTML = `
      <div class="relative w-full h-full bg-[#070a0f] overflow-hidden">
        <div id="sbViewport3D" class="w-full h-full"></div>
        <div id="sbHoverTip" class="pointer-events-none hidden absolute max-w-[280px] px-2.5 py-1.5 rounded-lg studio-glass font-mono text-[10px] text-white leading-snug shadow-lg z-20"></div>

        <!-- Top Floating HUD Row (Left Telemetry + Right Quick Tools, wraps cleanly to prevent overlap) -->
        <div class="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between flex-wrap gap-2 z-10">
          <!-- Top-Left Floating Glassmorphic Status & Telemetry -->
          <div class="flex flex-col gap-1.5 min-w-0 max-w-full">
            <div id="sbOverlayBadge" class="px-2.5 py-1 rounded-lg studio-glass font-mono text-[11px] text-lab-muted">
              Drag to orbit · Scroll to zoom
            </div>
            <div class="px-2.5 py-1 rounded-lg studio-glass font-mono text-[10px] flex flex-wrap items-center gap-2.5">
              <span>Mass: <strong id="sbHudMass" class="text-white">0g</strong></span>
              <span>Load: <strong id="sbHudLoad" class="text-lab-emerald">0%</strong></span>
              <span>Trot Payload: <strong id="sbHudPayload" class="text-lab-accent">+0g</strong></span>
              <span>Dist: <strong id="sbHudDist" class="text-lab-amber">0.0 cm</strong></span>
            </div>
            <div id="sbCircuitSyncHud" class="pointer-events-auto hidden px-2.5 py-1 rounded-lg studio-glass border border-emerald-400/40 font-mono text-[10px] flex flex-wrap items-center gap-1.5">
              <span id="sbCircuitSyncLabel" class="text-emerald-300 font-semibold">⚡ Circuit Sim: PAUSED</span>
              <button type="button" id="sbSyncRunToggleBtn" class="px-1.5 py-0.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white font-semibold">▶ Run</button>
              <button type="button" id="sbSyncModeToggleBtn" class="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-sky-200">Mirror 4 Legs</button>
              <button type="button" id="sbBackToCircuitBtn" class="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-amber-200">← Circuit</button>
            </div>
          </div>

          <!-- Top-Right Floating Glassmorphic Tools -->
          <div class="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5">
            <div class="inline-flex items-center rounded-lg studio-glass overflow-hidden font-mono text-[10px]" title="Camera Presets (Keys 1-5)">
              <button type="button" data-sb-cam="iso" class="px-2 py-1 hover:bg-white/10 text-sky-300 font-semibold">1·Iso</button>
              <button type="button" data-sb-cam="front" class="px-2 py-1 hover:bg-white/10 text-lab-fg border-l border-lab-border">2·Front</button>
              <button type="button" data-sb-cam="side" class="px-2 py-1 hover:bg-white/10 text-lab-fg border-l border-lab-border">3·Side</button>
              <button type="button" data-sb-cam="top" class="px-2 py-1 hover:bg-white/10 text-lab-fg border-l border-lab-border">4·Top</button>
              <button type="button" data-sb-cam="belly" class="px-2 py-1 hover:bg-white/10 text-lab-fg border-l border-lab-border">5·Belly</button>
            </div>
            ${toolbarExtraBtnsHtml(true)}
            <button type="button" id="sbTwinLiveBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px] text-lab-fg">Digital Twin: OFF</button>
            <button type="button" id="sbGhostBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px] text-lab-fg">Ghost Frame</button>
            <button type="button" id="sbResetCamBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px] text-lab-fg">Reset Cam</button>
          </div>
        </div>

        ${mcuDrawerHtml}

        <!-- Bottom-Left Floating X-Ray CoG Badge -->
        <div id="sbCogBadge" class="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-lg studio-glass font-mono text-[10px] text-lab-amber z-10">
          CoG: X +0.0mm, Y +0.0mm, Z +0.0mm | Margin: +0mm (SAFE)
        </div>

        <!-- Bottom-Right Floating Power Health Pill (opens Bottom Serial Console) -->
        <button type="button" id="sbHealthPill" title="Click to open Serial / Build Console" class="absolute bottom-3 right-3 studio-glass rounded-lg font-mono text-[10px] px-2.5 py-1 text-lab-muted hover:border-sky-400/50 z-10">
          Power OFF
        </button>
      </div>
    `;
  } else {
    hostEl.innerHTML = `
      <div class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-lab-inset border border-lab-border p-2.5">
          <div class="flex flex-wrap gap-1.5" id="sbModeBtns">
            <button type="button" data-sb-mode="frame" class="ui-btn px-2.5 py-1.5 text-xs font-medium ui-btn-active">A. Frame &amp; Legs</button>
            <button type="button" data-sb-mode="layout" class="ui-btn px-2.5 py-1.5 text-xs font-medium">B. Component Layout</button>
            <button type="button" data-sb-mode="wire" class="ui-btn px-2.5 py-1.5 text-xs font-medium">C. 3D Wiring</button>
            <button type="button" data-sb-mode="walk" class="ui-btn px-2.5 py-1.5 text-xs font-medium">D. Walk Test</button>
          </div>
          <div class="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            ${toolbarExtraBtnsHtml(false)}
            <button type="button" id="sbTwinLiveBtn" class="ui-btn px-2.5 py-1 text-[10px] font-mono">Digital Twin: OFF</button>
            <span class="text-lab-border">|</span>
            <span>Mass: <strong id="sbHudMass" class="text-white">0g</strong></span>
            <span>Load: <strong id="sbHudLoad" class="text-lab-emerald">0%</strong></span>
            <span>Trot Payload: <strong id="sbHudPayload" class="text-lab-accent">+0g</strong></span>
            <span>Dist: <strong id="sbHudDist" class="text-lab-amber">0.0 cm</strong></span>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div id="sbPanelLeft" class="lg:col-span-4 rounded-xl bg-lab-inset border border-lab-border p-3.5 space-y-3 max-h-[540px] overflow-y-auto text-xs"></div>
          <div class="lg:col-span-8 flex flex-col gap-2.5">
            <div class="relative h-[400px] sm:h-[440px] w-full rounded-xl border border-lab-border bg-lab-bg overflow-hidden">
              <div id="sbViewport3D" class="w-full h-full"></div>
              <div id="sbHoverTip" class="pointer-events-none hidden absolute max-w-[280px] px-2.5 py-1.5 rounded-lg bg-lab-surface/95 border border-lab-accent/60 font-mono text-[10px] text-white leading-snug shadow-lg z-20"></div>
              <div id="sbOverlayBadge" class="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border border-lab-border font-mono text-[11px] text-lab-muted z-10">
                Drag to orbit · Scroll to zoom
              </div>
              <div class="absolute top-3 right-3 flex items-center gap-1.5 z-10">
                <button type="button" id="sbGhostBtn" class="ui-btn px-2.5 py-1 font-mono text-[10px]">Ghost Frame</button>
                <button type="button" id="sbResetCamBtn" class="ui-btn px-2.5 py-1 font-mono text-[10px]">Reset Cam</button>
              </div>
              ${mcuDrawerHtml}
              <div id="sbCogBadge" class="pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border border-lab-border font-mono text-[10px] text-lab-amber z-10">
                CoG: X +0.0mm, Y +0.0mm, Z +0.0mm | Margin: +0mm (SAFE)
              </div>
            </div>
            <div class="rounded-xl bg-lab-inset border border-lab-border p-3 space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="font-mono text-[10px] uppercase text-lab-accent font-semibold">3D Bench Status &amp; Virtual Serial Monitor</span>
                <span id="sbHealthPill" class="font-mono text-[10px] px-2 py-0.5 rounded bg-lab-surface border border-lab-border text-lab-muted">Power OFF</span>
              </div>
              <div id="sbSerialLog" class="h-24 overflow-y-auto rounded-lg bg-lab-bg border border-lab-border p-2 font-mono text-[11px] text-lab-fg space-y-0.5 leading-snug">
                <div class="text-lab-muted">Ready.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  const viewportEl = document.getElementById('sbViewport3D');
  const hoverTipEl = document.getElementById('sbHoverTip');
  const overlayBadgeEl = document.getElementById('sbOverlayBadge');
  function setOverlayBadge(text, colorCls = 'text-lab-muted border-lab-border bg-lab-surface/90') {
    if (!overlayBadgeEl) return;
    overlayBadgeEl.textContent = text;
    overlayBadgeEl.className = sidebarEl
      ? `px-2.5 py-1 rounded-lg studio-glass border font-mono text-[11px] ${colorCls}`
      : `pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg border font-mono text-[11px] z-10 ${colorCls}`;
  }
  const cogBadgeEl = document.getElementById('sbCogBadge');
  const panelLeftEl = document.getElementById('sbPanelLeft');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b11');

  const vw = Math.max(360, viewportEl.clientWidth || 640);
  const vh = Math.max(280, viewportEl.clientHeight || 420);
  const camera = new THREE.PerspectiveCamera(42, vw / vh, 1, 3000);
  camera.position.set(190, 165, 220);

  const initialDprCap = (window.quadrupedStudioShell && typeof window.quadrupedStudioShell.getSettings === 'function')
    ? (window.quadrupedStudioShell.getSettings().renderDpr || 2)
    : 2;

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, initialDprCap));
    renderer.setSize(vw, vh);
    viewportEl.appendChild(renderer.domElement);
  } catch (err) {
    viewportEl.innerHTML = `<div class="p-4 text-xs font-mono text-lab-rose">WebGL failed: ${err.message}</div>`;
  }

  function onSettingsChangedFor3D(e) {
    if (!renderer || !e.detail) return;
    const cap = Number(e.detail.renderDpr) || 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }
  window.addEventListener('quadruped:settings-changed', onSettingsChangedFor3D);

  const controls = renderer ? new OrbitControls(camera, renderer.domElement) : null;
  if (controls) {
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 65, 0);
    controls.update();
  }

  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 1.05));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
  dirLight.position.set(180, 280, 160);
  scene.add(dirLight);
  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
  rimLight.position.set(-180, 120, -140);
  scene.add(rimLight);

  // Terrain & Floor
  const floorGroup = new THREE.Group();
  scene.add(floorGroup);
  const gridHelper = new THREE.GridHelper(900, 45, 0x38bdf8, 0x162033);
  floorGroup.add(gridHelper);
  const terrainGroup = new THREE.Group();
  floorGroup.add(terrainGroup);

  // Dynamic Floor Support Polygon
  const supportOutlineMat = new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.9, depthTest: false });
  const supportOutline = new THREE.LineLoop(new THREE.BufferGeometry(), supportOutlineMat);
  supportOutline.renderOrder = 995;
  scene.add(supportOutline);

  // Always-Visible X-Ray 3D Center of Gravity (CoG) Dot + Crosshair Ring
  const comGroup = new THREE.Group();
  comGroup.renderOrder = 999;
  scene.add(comGroup);

  const comSphereMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
  const comSphere = new THREE.Mesh(new THREE.SphereGeometry(5.5, 20, 16), comSphereMat);
  comSphere.renderOrder = 999;
  comGroup.add(comSphere);

  const comRingMat = new THREE.MeshBasicMaterial({ color: 0xfde68a, side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, opacity: 0.95 });
  const comRing = new THREE.Mesh(new THREE.RingGeometry(8, 10.2, 28), comRingMat);
  comRing.renderOrder = 999;
  comGroup.add(comRing);

  const crossGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-13, 0, 0), new THREE.Vector3(13, 0, 0),
    new THREE.Vector3(0, -13, 0), new THREE.Vector3(0, 13, 0),
    new THREE.Vector3(0, 0, -13), new THREE.Vector3(0, 0, 13)
  ]);
  const comCross = new THREE.LineSegments(crossGeo, new THREE.LineBasicMaterial({ color: 0xfbbf24, depthTest: false, depthWrite: false }));
  comCross.renderOrder = 999;
  comGroup.add(comCross);

  // Dashed Plumb Line + Floor CoG Dot
  const plumbMat = new THREE.LineDashedMaterial({ color: 0xfbbf24, dashSize: 5, gapSize: 3, depthTest: false, depthWrite: false });
  const plumbLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), plumbMat);
  plumbLine.renderOrder = 998;
  scene.add(plumbLine);

  const comFloorDotMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const comFloorDot = new THREE.Mesh(new THREE.CircleGeometry(4.5, 20), comFloorDotMat);
  comFloorDot.rotation.x = -Math.PI / 2;
  comFloorDot.renderOrder = 998;
  scene.add(comFloorDot);

  // Root Robot Group
  const robotRoot = new THREE.Group();
  scene.add(robotRoot);
  const importedCircuitRoot = new THREE.Group();
  importedCircuitRoot.visible = false;
  scene.add(importedCircuitRoot);
  let importedCircuitMeta = {
    signature: '',
    componentCount: 0,
    wireCount: 0,
    types: [],
    handles: { servos: [], dcMotors: [], steppers: [], leds: [] },
    importedRobotReport: null,
    appliedToRobotSig: ''
  };
  const phys = createQuadrupedPhysicsWorld();
  const COMP_DIMS = {
    battery: [74, 20, 42],
    switch: [18, 12, 13],
    ubec: [44, 10, 26],
    mini360: [18, 6, 12],
    esp32: [52, 8, 28],
    pca9685: [62, 10, 26],
    mpu6050: [22, 6, 16],
    cap: [14, 18, 14],
    esp32cam: [27, 10, 20],
    lidar: [34, 16, 34],
    hcsr04: [12, 14, 32],
    oled: [22, 6, 22],
    batt_extra: [70, 20, 38],
    payload_block: [36, 16, 28],
    gyro_stabilizer: [34, 18, 34],
    bno085: [20, 5, 16],
    tof_array: [12, 10, 26],
    gps_neo: [26, 9, 26],
    ina219: [20, 6, 18],
    buzzer_led: [18, 12, 18],
    dual_ubec: [32, 10, 20],
    stereo_depth: [14, 10, 42],
    elrs_rx: [22, 8, 16],
    foot_fsr_hub: [24, 6, 18],
    as5600_hub: [22, 6, 18],
    pca9548a: [20, 5, 16],
    ld2450_radar: [16, 6, 35]
  };
  let gyroRotorMesh = null;
  let beaconLedMat = null;
  const chassisGroup = new THREE.Group();
  robotRoot.add(chassisGroup);
  const slotsGroup = new THREE.Group();
  chassisGroup.add(slotsGroup);
  const componentsGroup = new THREE.Group();
  chassisGroup.add(componentsGroup);
  const wiresGroup = new THREE.Group();
  chassisGroup.add(wiresGroup);
  const legsGroup = new THREE.Group();
  robotRoot.add(legsGroup);

  // Smoke Particle System
  const smokeGroup = new THREE.Group();
  chassisGroup.add(smokeGroup);
  const smokeParticles = [];
  for (let i = 0; i < 18; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(4 + (i % 4) * 1.6, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0 })
    );
    p.userData = { seed: i * 0.43 };
    smokeGroup.add(p);
    smokeParticles.push(p);
  }

  let pinMeshes = [];
  let wireMeshes = [];
  let slotMeshes = [];
  let jumperMeshes = [];
  let legHandles = [];
  let ledMaterials = {};
  let pinWorldMap = {};
  let plateMaterials = [];
  let groundedFeetWorld = [];
  let rampGridMesh = null;
  let bumpyGeo = null;
  let stepGroup = null;
  let stairsGroup = null;
  let rockyGroup = null;
  let obstaclesGroup = null;
  let logsGroup = null;
  let trenchGroup = null;
  let slalomDeckGroup = null;
  let slalomGroup = null;
  let rubbleGroup = null;
  let activeScrollTextures = [];
  const surfaceTexCache = {};
  let camberGridMesh = null;
  const FOOT_RADIUS_MM = 5;
  const footPathsGroup = new THREE.Group();
  scene.add(footPathsGroup);
  const sensorRaysGroup = new THREE.Group();
  scene.add(sensorRaysGroup);

  const SURFACE_PRESETS = {
    concrete: {
      id: 'concrete', lbl: 'Lab Concrete', shortLabel: 'CONCRETE',
      friction: 0.85, restitution: 0.04, contactStiffness: 1e7, contactRelaxation: 3, grip: 1.0, sinkMm: 0, snagMinLiftMm: 0,
      lateralSlip: 0, rollNoise: 0, slopeThreshDeg: 14, dragLoadMul: 1.0,
      color: 0x090d14, roughness: 0.9, metalness: 0.0
    },
    wet_tile: {
      id: 'wet_tile', lbl: 'Wet Tile / Ice', shortLabel: 'WET ICE',
      friction: 0.14, restitution: 0.05, contactStiffness: 1e7, contactRelaxation: 3, grip: 0.34, sinkMm: 0, snagMinLiftMm: 0,
      lateralSlip: 0.62, rollNoise: 0.012, slopeThreshDeg: 4, dragLoadMul: 0.92,
      color: 0x0c2438, roughness: 0.12, metalness: 0.35
    },
    carpet: {
      id: 'carpet', lbl: 'Carpet / Grass', shortLabel: 'CARPET',
      friction: 0.95, restitution: 0.02, contactStiffness: 8e5, contactRelaxation: 4, grip: 0.88, sinkMm: 5.5, snagMinLiftMm: 16,
      lateralSlip: 0.04, rollNoise: 0.008, slopeThreshDeg: 15, dragLoadMul: 1.12,
      color: 0x162b1e, roughness: 0.98, metalness: 0.0
    },
    gravel: {
      id: 'gravel', lbl: 'Loose Gravel', shortLabel: 'GRAVEL',
      friction: 0.45, restitution: 0.04, contactStiffness: 2e6, contactRelaxation: 4, grip: 0.62, sinkMm: 4.0, snagMinLiftMm: 12,
      lateralSlip: 0.32, rollNoise: 0.026, slopeThreshDeg: 9, dragLoadMul: 1.15,
      color: 0x2b2723, roughness: 0.95, metalness: 0.05
    },
    mud: {
      id: 'mud', lbl: 'Soft Mud / Sand', shortLabel: 'MUD',
      friction: 0.38, restitution: 0.01, contactStiffness: 3e5, contactRelaxation: 5, grip: 0.46, sinkMm: 10.5, snagMinLiftMm: 20,
      lateralSlip: 0.28, rollNoise: 0.018, slopeThreshDeg: 7, dragLoadMul: 1.28,
      color: 0x2d1f16, roughness: 0.72, metalness: 0.08
    },
    rubber: {
      id: 'rubber', lbl: 'Grip Rubber Mat', shortLabel: 'RUBBER',
      friction: 1.2, restitution: 0.05, contactStiffness: 2e6, contactRelaxation: 3, grip: 1.0, sinkMm: 1.5, snagMinLiftMm: 0,
      lateralSlip: 0, rollNoise: 0, slopeThreshDeg: 19, dragLoadMul: 1.04,
      color: 0x18181b, roughness: 0.85, metalness: 0.0
    }
  };

  function getActiveSurface() {
    return SURFACE_PRESETS[state.walk.surface] || SURFACE_PRESETS.concrete;
  }

  function getObstacleDefs() {
    const zTrack = state.frame.width * 0.5 + state.frame.hipOffset;
    const hBase = Number(state.walk.obstacleHeightMm) || 22;
    return [
      { x: 105, z: 0, w: 22, d: zTrack * 2 + 56, h: Math.round(hBase * 0.85), kind: 'bar' },
      { x: 165, z: -zTrack, w: 32, d: 38, h: hBase, kind: 'pylon' },
      { x: -170, z: zTrack, w: 32, d: 38, h: hBase, kind: 'pylon' },
      { x: -95, z: 0, w: 26, d: zTrack * 2 + 56, h: Math.round(hBase * 0.72), kind: 'bar' }
    ];
  }

  const STEP_PERIOD_MM = 240;
  const STAIRS_PERIOD_MM = 360;
  const ROCKY_PERIOD_MM = 400;
  const LOG_PERIOD_MM = 280;
  const TRENCH_PERIOD_MM = 260;
  const SLALOM_PERIOD_MM = 320;
  const RUBBLE_PERIOD_MM = 360;
  const ROCKY_BLOCKS = [
    { x: -160, z: -48, w: 38, d: 34, h: 12 },
    { x: -95, z: 36, w: 44, d: 32, h: 16 },
    { x: -30, z: -44, w: 36, d: 38, h: 10 },
    { x: 35, z: 42, w: 42, d: 36, h: 18 },
    { x: 105, z: -38, w: 40, d: 34, h: 14 },
    { x: 168, z: 32, w: 36, d: 40, h: 15 },
    { x: 20, z: 0, w: 34, d: 30, h: 13 },
    { x: -125, z: 4, w: 32, d: 30, h: 11 }
  ];
  const RUBBLE_BLOCKS = [
    { x: -155, z: -52, w: 30, d: 32, h: 18 },
    { x: -135, z: 42, w: 34, d: 28, h: 24 },
    { x: -95, z: -12, w: 28, d: 36, h: 12 },
    { x: -65, z: 50, w: 36, d: 30, h: 16 },
    { x: -35, z: -48, w: 32, d: 34, h: 22 },
    { x: 5, z: 10, w: 26, d: 28, h: 10 },
    { x: 38, z: -42, w: 38, d: 32, h: 26 },
    { x: 75, z: 44, w: 30, d: 34, h: 14 },
    { x: 110, z: -14, w: 34, d: 28, h: 20 },
    { x: 138, z: 48, w: 28, d: 32, h: 17 },
    { x: 162, z: -46, w: 32, d: 30, h: 15 },
    { x: -5, z: -55, w: 24, d: 24, h: 8 }
  ];

  function getLogRadii() {
    const hBase = Number(state.walk.obstacleHeightMm) || 22;
    return [
      Math.max(8, Math.min(16, hBase * 0.52)),
      Math.max(10, Math.min(18, hBase * 0.68))
    ];
  }

  function getSlalomHalfWidth() {
    return Math.max(78, state.frame.width * 0.5 + state.frame.hipOffset + 15);
  }

  function getSlalomBollards() {
    const hBase = Math.max(10, Number(state.walk.obstacleHeightMm) || 22);
    const hw = getSlalomHalfWidth();
    const bz = Math.max(38, hw - 14);
    return [
      { x: -60, z: bz, w: 24, d: 24, h: hBase },
      { x: 80, z: -bz, w: 24, d: 24, h: hBase }
    ];
  }

  // Gaps (the trench) are something to step over, not into. If there is higher
  // ground on both sides within this reach, a foot there is treated as resting on
  // the rims. Only gap terrains use this: on logs or stairs normal dips are real ground.
  const PIT_BRIDGE_REACH_MM = 56;
  const PIT_SCAN_STEP_MM = 4;
  const PIT_MIN_DEPTH_MM = 6;
  const GAP_TERRAINS = new Set(['trench']);

  function getFootholdHeight(x, z) {
    const h = getTerrainHeight(x, z);
    if (!GAP_TERRAINS.has(state.walk.terrain)) return h;
    let leftRim = -Infinity;
    let rightRim = -Infinity;
    for (let d = PIT_SCAN_STEP_MM; d <= PIT_BRIDGE_REACH_MM; d += PIT_SCAN_STEP_MM) {
      leftRim = Math.max(leftRim, getTerrainHeight(x - d, z));
      rightRim = Math.max(rightRim, getTerrainHeight(x + d, z));
    }
    const rim = Math.min(leftRim, rightRim);
    return rim - h > PIT_MIN_DEPTH_MM ? rim : h;
  }

  // True when the whole foot pad rests on solid ground rather than over a pit.
  function isSolidFoothold(x, z) {
    const r = FOOT_RADIUS_MM + 1;
    return [x - r, x, x + r].every(px => getFootholdHeight(px, z) - getTerrainHeight(px, z) <= 1);
  }

  function getTerrainScrollMm() {
    return state.walk.distanceCm * 10;
  }

  function wrapTileCoord(val, period) {
    const half = period / 2;
    return (((val + half) % period) + period) % period - half;
  }

  function getTerrainHeight(x, z) {
    const t = state.walk.terrain;
    const scroll = getTerrainScrollMm();
    const scrollZ = state.walk.lateralZMm || 0;
    const wz = z + scrollZ;
    if (t === 'ramp') {
      const slopeRad = (state.walk.rampDeg * Math.PI) / 180;
      return Math.max(-40, Math.min(60, Math.tan(slopeRad) * x));
    }
    if (t === 'step') {
      const tx = wrapTileCoord(x + scroll, STEP_PERIOD_MM);
      return tx >= 10 && tx <= 110 ? state.walk.stepHeightMm : 0;
    }
    if (t === 'stairs') {
      const hStep = Math.max(8, Math.round(state.walk.stepHeightMm * 0.7));
      const tx = wrapTileCoord(x + scroll, STAIRS_PERIOD_MM);
      if (tx >= -70 && tx < -20) return hStep;
      if (tx >= -20 && tx < 30) return hStep * 2;
      if (tx >= 30 && tx < 80) return hStep * 3;
      if (tx >= 80 && tx < 130) return hStep * 2;
      if (tx >= 130 && tx < 175) return hStep;
      return 0;
    }
    if (t === 'bumpy') {
      return Math.sin((x + scroll) * 0.08) * 7 + Math.cos(wz * 0.09) * 5;
    }
    if (t === 'camber') {
      const camberRad = (state.walk.camberDeg * Math.PI) / 180;
      return Math.max(-45, Math.min(45, Math.tan(camberRad) * wz));
    }
    if (t === 'rocky') {
      const tx = wrapTileCoord(x + scroll, ROCKY_PERIOD_MM);
      let maxH = 0;
      for (let i = 0; i < ROCKY_BLOCKS.length; i++) {
        const b = ROCKY_BLOCKS[i];
        if (Math.abs(tx - b.x) <= b.w * 0.5 && Math.abs(wz - b.z) <= b.d * 0.5) {
          if (b.h > maxH) maxH = b.h;
        }
      }
      return maxH;
    }
    if (t === 'obstacles') {
      const tx = wrapTileCoord(x + scroll, ROCKY_PERIOD_MM);
      const obs = getObstacleDefs();
      let maxH = 0;
      for (let i = 0; i < obs.length; i++) {
        const b = obs[i];
        if (Math.abs(tx - b.x) <= b.w * 0.5 && Math.abs(wz - b.z) <= b.d * 0.5) {
          if (b.h > maxH) maxH = b.h;
        }
      }
      return maxH;
    }
    if (t === 'logs') {
      const tx = wrapTileCoord(x + scroll, LOG_PERIOD_MM);
      const [r1, r2] = getLogRadii();
      const d1 = Math.abs(tx - (-50));
      if (d1 < r1) return Math.sqrt(r1 * r1 - d1 * d1);
      const d2 = Math.abs(tx - 90);
      if (d2 < r2) return Math.sqrt(r2 * r2 - d2 * d2);
      return 0;
    }
    if (t === 'trench') {
      const tx = wrapTileCoord(x + scroll, TRENCH_PERIOD_MM);
      if (tx >= 35 && tx <= 83) return -22;
      return 0;
    }
    if (t === 'slalom') {
      const hw = getSlalomHalfWidth();
      if (Math.abs(wz) > hw) return -34;
      const tx = wrapTileCoord(x + scroll, SLALOM_PERIOD_MM);
      const bols = getSlalomBollards();
      for (let i = 0; i < bols.length; i++) {
        const b = bols[i];
        if (Math.abs(tx - b.x) <= b.w * 0.5 && Math.abs(wz - b.z) <= b.d * 0.5) return b.h;
      }
      return 0;
    }
    if (t === 'rubble') {
      const tx = wrapTileCoord(x + scroll, RUBBLE_PERIOD_MM);
      let maxH = 0;
      for (let i = 0; i < RUBBLE_BLOCKS.length; i++) {
        const b = RUBBLE_BLOCKS[i];
        if (Math.abs(tx - b.x) <= b.w * 0.5 && Math.abs(wz - b.z) <= b.d * 0.5) {
          if (b.h > maxH) maxH = b.h;
        }
      }
      return maxH;
    }
    return 0;
  }

  function getSurfaceTextures(surfId) {
    if (surfaceTexCache[surfId]) return surfaceTexCache[surfId];
    const sz = 256;
    const c = document.createElement('canvas');
    c.width = sz; c.height = sz;
    const ctx = c.getContext('2d');
    const b = document.createElement('canvas');
    b.width = sz; b.height = sz;
    const btx = b.getContext('2d');

    let s = (surfId.charCodeAt(0) * 97 + surfId.length * 31) >>> 0;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    btx.fillStyle = '#808080';
    btx.fillRect(0, 0, sz, sz);
    let bumpScale = 1.0;

    if (surfId === 'wet_tile') {
      bumpScale = 0.45;
      ctx.fillStyle = '#0f2b42';
      ctx.fillRect(0, 0, sz, sz);
      ctx.strokeStyle = '#1e4a6d';
      ctx.lineWidth = 3;
      btx.strokeStyle = '#383838';
      btx.lineWidth = 3;
      for (let k = 0; k <= sz; k += 64) {
        ctx.beginPath(); ctx.moveTo(k, 0); ctx.lineTo(k, sz); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, k); ctx.lineTo(sz, k); ctx.stroke();
        btx.beginPath(); btx.moveTo(k, 0); btx.lineTo(k, sz); btx.stroke();
        btx.beginPath(); btx.moveTo(0, k); btx.lineTo(sz, k); btx.stroke();
      }
      for (let i = 0; i < 16; i++) {
        const px = rnd() * sz, py = rnd() * sz, rad = 18 + rnd() * 28;
        ctx.fillStyle = 'rgba(125,211,252,0.14)';
        ctx.beginPath(); ctx.ellipse(px, py, rad, rad * 0.65, rnd() * 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (surfId === 'carpet') {
      bumpScale = 1.65;
      ctx.fillStyle = '#163020';
      ctx.fillRect(0, 0, sz, sz);
      for (let y = 0; y < sz; y += 4) {
        ctx.fillStyle = y % 8 === 0 ? 'rgba(52,211,153,0.08)' : 'rgba(10,20,14,0.22)';
        ctx.fillRect(0, y, sz, 2);
        btx.fillStyle = y % 8 === 0 ? '#9c9c9c' : '#646464';
        btx.fillRect(0, y, sz, 2);
      }
      for (let i = 0; i < 650; i++) {
        const px = rnd() * sz, py = rnd() * sz;
        ctx.fillStyle = rnd() > 0.5 ? '#265337' : '#0f2217';
        ctx.fillRect(px, py, 2, 4);
        btx.fillStyle = rnd() > 0.5 ? '#b8b8b8' : '#525252';
        btx.fillRect(px, py, 2, 3);
      }
    } else if (surfId === 'gravel') {
      bumpScale = 2.6;
      ctx.fillStyle = '#2d2925';
      ctx.fillRect(0, 0, sz, sz);
      btx.fillStyle = '#5a5a5a';
      btx.fillRect(0, 0, sz, sz);
      const tones = ['#57534e', '#78716c', '#44403c', '#a8a29e', '#3a3632'];
      for (let i = 0; i < 420; i++) {
        const px = rnd() * sz, py = rnd() * sz;
        const rx = 2.5 + rnd() * 5.2, ry = 2.0 + rnd() * 4.2;
        const rot = rnd() * Math.PI;
        ctx.fillStyle = tones[Math.floor(rnd() * tones.length)];
        btx.fillStyle = rnd() > 0.35 ? '#d0d0d0' : '#969696';
        [0, -sz, sz].forEach(ox => [0, -sz, sz].forEach(oy => {
          if (px + ox > -12 && px + ox < sz + 12 && py + oy > -12 && py + oy < sz + 12) {
            ctx.beginPath(); ctx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
            btx.beginPath(); btx.ellipse(px + ox, py + oy, rx, ry, rot, 0, Math.PI * 2); btx.fill();
          }
        }));
      }
    } else if (surfId === 'mud') {
      bumpScale = 1.9;
      ctx.fillStyle = '#332217';
      ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 28; i++) {
        const px = rnd() * sz, py = rnd() * sz, rx = 16 + rnd() * 34, ry = 10 + rnd() * 24;
        ctx.fillStyle = rnd() > 0.4 ? 'rgba(28,16,10,0.45)' : 'rgba(92,62,38,0.32)';
        btx.fillStyle = rnd() > 0.5 ? '#a2a2a2' : '#585858';
        [0, -sz, sz].forEach(ox => [0, -sz, sz].forEach(oy => {
          if (px + ox > -50 && px + ox < sz + 50 && py + oy > -50 && py + oy < sz + 50) {
            ctx.beginPath(); ctx.ellipse(px + ox, py + oy, rx, ry, rnd() * 3, 0, Math.PI * 2); ctx.fill();
            btx.beginPath(); btx.ellipse(px + ox, py + oy, rx, ry, 0, 0, Math.PI * 2); btx.fill();
          }
        }));
      }
    } else if (surfId === 'rubber') {
      bumpScale = 1.45;
      ctx.fillStyle = '#18181c';
      ctx.fillRect(0, 0, sz, sz);
      for (let y = 16; y < sz; y += 32) {
        for (let x = 16; x < sz; x += 32) {
          ctx.fillStyle = '#27272e';
          ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill();
          btx.fillStyle = '#e0e0e0';
          btx.beginPath(); btx.arc(x, y, 6, 0, Math.PI * 2); btx.fill();
        }
      }
    } else {
      bumpScale = 0.65;
      ctx.fillStyle = '#0c111b';
      ctx.fillRect(0, 0, sz, sz);
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(148,163,184,0.06)' : 'rgba(15,23,42,0.28)';
        ctx.fillRect(rnd() * sz, rnd() * sz, 2, 2);
        btx.fillStyle = rnd() > 0.5 ? '#909090' : '#707070';
        btx.fillRect(rnd() * sz, rnd() * sz, 2, 2);
      }
      ctx.strokeStyle = 'rgba(56,189,248,0.12)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(0, 0, sz, sz);
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = THREE.RepeatWrapping;
    map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(8, 8);
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = THREE.RepeatWrapping;
    bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(8, 8);
    const res = { map, bumpMap, bumpScale };
    surfaceTexCache[surfId] = res;
    return res;
  }

  function makeSurfaceMaterial(surf, repX = 8, repZ = 8, isTransparent = false) {
    const tex = getSurfaceTextures(surf.id);
    const mTex = tex.map.clone();
    mTex.repeat.set(repX, repZ);
    mTex.needsUpdate = true;
    const bTex = tex.bumpMap.clone();
    bTex.repeat.set(repX, repZ);
    bTex.needsUpdate = true;
    activeScrollTextures.push(mTex, bTex);
    return new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: mTex,
      bumpMap: bTex,
      bumpScale: tex.bumpScale,
      roughness: surf.roughness,
      metalness: surf.metalness,
      transparent: isTransparent,
      opacity: isTransparent ? 0.82 : 0.96
    });
  }

  function addBaseSurfaceFloor(surf) {
    const base = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      makeSurfaceMaterial(surf, 8, 8, surf.id === 'concrete')
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.4;
    terrainGroup.add(base);
  }

  function rebuildTerrain3D() {
    while (terrainGroup.children.length) terrainGroup.remove(terrainGroup.children[0]);
    activeScrollTextures.forEach(tx => { if (tx && tx.dispose) tx.dispose(); });
    activeScrollTextures = [];
    rampGridMesh = null;
    bumpyGeo = null;
    stepGroup = null;
    stairsGroup = null;
    rockyGroup = null;
    obstaclesGroup = null;
    logsGroup = null;
    trenchGroup = null;
    slalomDeckGroup = null;
    slalomGroup = null;
    rubbleGroup = null;
    camberGridMesh = null;
    gridHelper.position.x = 0;
    gridHelper.position.z = 0;

    const surf = getActiveSurface();
    const t = state.walk.terrain;
    if (t === 'flat') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
    } else if (t === 'ramp') {
      gridHelper.visible = false;
      const slopeRad = (state.walk.rampDeg * Math.PI) / 180;
      const rampMesh = new THREE.Mesh(
        new THREE.BoxGeometry(560, 4, 420),
        makeSurfaceMaterial(surf, 560 / 112.5, 420 / 112.5, false)
      );
      rampMesh.rotation.z = slopeRad;
      rampMesh.position.y = -2;
      rampGridMesh = new THREE.GridHelper(520, 26, 0x38bdf8, 0x1e293b);
      rampGridMesh.rotation.z = slopeRad;
      rampGridMesh.position.y = 0.3;
      terrainGroup.add(rampMesh, rampGridMesh);
    } else if (t === 'step') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
      const h = state.walk.stepHeightMm;
      stepGroup = new THREE.Group();
      const slabMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: surf.roughness });
      const edgeMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
      [-240, 0, 240, 480].forEach(rep => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(100, h, 320), slabMat);
        curb.position.set(rep + 60, h / 2, 0);
        const leadEdge = new THREE.Mesh(new THREE.BoxGeometry(2.5, h + 0.6, 320), edgeMat);
        leadEdge.position.set(rep + 10, h / 2, 0);
        stepGroup.add(curb, leadEdge);
      });
      terrainGroup.add(stepGroup);
    } else if (t === 'stairs') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
      const hStep = Math.max(8, Math.round(state.walk.stepHeightMm * 0.7));
      stairsGroup = new THREE.Group();
      const treadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: surf.roughness });
      const nosingMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const defs = [
        { x: -45, w: 50, h: hStep },
        { x: 5, w: 50, h: hStep * 2 },
        { x: 55, w: 50, h: hStep * 3 },
        { x: 105, w: 50, h: hStep * 2 },
        { x: 152.5, w: 45, h: hStep }
      ];
      [-360, 0, 360].forEach(rep => {
        defs.forEach(d => {
          const box = new THREE.Mesh(new THREE.BoxGeometry(d.w, d.h, 300), treadMat);
          box.position.set(rep + d.x, d.h / 2, 0);
          const nosing = new THREE.Mesh(new THREE.BoxGeometry(2, 1.5, 300), nosingMat);
          nosing.position.set(rep + d.x - d.w / 2 + 1, d.h + 0.4, 0);
          stairsGroup.add(box, nosing);
        });
      });
      terrainGroup.add(stairsGroup);
    } else if (t === 'bumpy') {
      gridHelper.visible = false;
      bumpyGeo = new THREE.PlaneGeometry(520, 400, 48, 36);
      bumpyGeo.rotateX(-Math.PI / 2);
      const pos = bumpyGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        pos.setY(i, Math.sin(vx * 0.08) * 7 + Math.cos(vz * 0.09) * 5);
      }
      bumpyGeo.computeVertexNormals();
      const mesh = new THREE.Mesh(
        bumpyGeo,
        makeSurfaceMaterial(surf, 520 / 112.5, 400 / 112.5, false)
      );
      const wire = new THREE.Mesh(
        bumpyGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.22 })
      );
      wire.position.y = 0.2;
      terrainGroup.add(mesh, wire);
    } else if (t === 'camber') {
      gridHelper.visible = false;
      const camberRad = (state.walk.camberDeg * Math.PI) / 180;
      const camberMesh = new THREE.Mesh(
        new THREE.BoxGeometry(560, 4, 420),
        makeSurfaceMaterial(surf, 560 / 112.5, 420 / 112.5, false)
      );
      camberMesh.rotation.x = -camberRad;
      camberMesh.position.y = -2;
      camberGridMesh = new THREE.GridHelper(520, 26, 0x34d399, 0x1e293b);
      camberGridMesh.rotation.x = -camberRad;
      camberGridMesh.position.y = 0.3;
      terrainGroup.add(camberMesh, camberGridMesh);
    } else if (t === 'rocky') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
      rockyGroup = new THREE.Group();
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.1 });
      const topMat = new THREE.MeshBasicMaterial({ color: 0x64748b, wireframe: true, transparent: true, opacity: 0.35 });
      [-400, 0, 400].forEach(rep => {
        ROCKY_BLOCKS.forEach(b => {
          const rock = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), rockMat);
          rock.position.set(rep + b.x, b.h / 2, b.z);
          const edge = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.4, b.h + 0.4, b.d + 0.4), topMat);
          edge.position.copy(rock.position);
          rockyGroup.add(rock, edge);
        });
      });
      terrainGroup.add(rockyGroup);
    } else if (t === 'obstacles') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
      obstaclesGroup = new THREE.Group();
      const barrierMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
      const pylonMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.45 });
      const barEdgeMat = new THREE.LineBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.75 });
      const pylonEdgeMat = new THREE.LineBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.75 });
      const obs = getObstacleDefs();
      [-400, 0, 400].forEach(rep => {
        obs.forEach(b => {
          const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
          const mesh = new THREE.Mesh(geo, b.kind === 'pylon' ? pylonMat : barrierMat);
          mesh.position.set(rep + b.x, b.h / 2, b.z);
          const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), b.kind === 'pylon' ? pylonEdgeMat : barEdgeMat);
          edge.position.copy(mesh.position);
          obstaclesGroup.add(mesh, edge);
        });
      });
      terrainGroup.add(obstaclesGroup);
    } else if (t === 'logs') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
      logsGroup = new THREE.Group();
      const [r1, r2] = getLogRadii();
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x7c4a26, roughness: 0.9 });
      const ringMat = new THREE.MeshStandardMaterial({ color: 0xc28b5a, roughness: 0.7 });
      [-LOG_PERIOD_MM, 0, LOG_PERIOD_MM, LOG_PERIOD_MM * 2].forEach(rep => {
        [{ x: -50, r: r1 }, { x: 90, r: r2 }].forEach(({ x, r }) => {
          const logMesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 320, 14), barkMat);
          logMesh.rotation.x = Math.PI / 2;
          logMesh.position.set(rep + x, 0, 0);
          const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.5, r * 0.22, 322), ringMat);
          stripe.position.set(rep + x, r * 0.9, 0);
          logsGroup.add(logMesh, stripe);
        });
      });
      terrainGroup.add(logsGroup);
    } else if (t === 'trench') {
      gridHelper.visible = false;
      trenchGroup = new THREE.Group();
      const pitFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(900, 900),
        new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.95 })
      );
      pitFloor.rotation.x = -Math.PI / 2;
      pitFloor.position.y = -22;
      terrainGroup.add(pitFloor);
      const wSlab = TRENCH_PERIOD_MM - 48;
      const deckMat = makeSurfaceMaterial(surf, wSlab / 112.5, 340 / 112.5, false);
      const lipMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      [-TRENCH_PERIOD_MM, 0, TRENCH_PERIOD_MM, TRENCH_PERIOD_MM * 2].forEach(rep => {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(wSlab, 22, 340), deckMat);
        slab.position.set(rep - 71, -11, 0);
        const lip1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.5, 340), lipMat);
        lip1.position.set(rep + 34, 0.2, 0);
        const lip2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.5, 340), lipMat);
        lip2.position.set(rep + 84, 0.2, 0);
        trenchGroup.add(slab, lip1, lip2);
      });
      terrainGroup.add(trenchGroup);
    } else if (t === 'slalom') {
      gridHelper.visible = false;
      slalomGroup = new THREE.Group();
      const hw = getSlalomHalfWidth();
      const pitFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(900, 900),
        new THREE.MeshStandardMaterial({ color: 0x05070b, roughness: 0.95 })
      );
      pitFloor.rotation.x = -Math.PI / 2;
      pitFloor.position.y = -34;
      terrainGroup.add(pitFloor);
      const beamMat = makeSurfaceMaterial(surf, 900 / 112.5, (hw * 2) / 112.5, false);
      const edgeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(900, 34, hw * 2), beamMat);
      beam.position.set(0, -17, 0);
      const railL = new THREE.Mesh(new THREE.BoxGeometry(900, 1.4, 2.5), edgeMat);
      railL.position.set(0, 0.4, -(hw - 1));
      const railR = new THREE.Mesh(new THREE.BoxGeometry(900, 1.4, 2.5), edgeMat);
      railR.position.set(0, 0.4, hw - 1);
      slalomDeckGroup = new THREE.Group();
      slalomDeckGroup.add(beam, railL, railR);
      terrainGroup.add(slalomDeckGroup);

      const bolMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.45 });
      const bolEdge = new THREE.LineBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.8 });
      const bols = getSlalomBollards();
      [-SLALOM_PERIOD_MM, 0, SLALOM_PERIOD_MM].forEach(rep => {
        bols.forEach(b => {
          const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
          const m = new THREE.Mesh(geo, bolMat);
          m.position.set(rep + b.x, b.h / 2, b.z);
          const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), bolEdge);
          e.position.copy(m.position);
          slalomGroup.add(m, e);
        });
      });
      terrainGroup.add(slalomGroup);
    } else if (t === 'rubble') {
      gridHelper.visible = surf.id === 'concrete';
      addBaseSurfaceFloor(surf);
      rubbleGroup = new THREE.Group();
      const rubMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92, metalness: 0.08 });
      const rubEdge = new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 });
      [-RUBBLE_PERIOD_MM, 0, RUBBLE_PERIOD_MM].forEach(rep => {
        RUBBLE_BLOCKS.forEach(b => {
          const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
          const chunk = new THREE.Mesh(geo, rubMat);
          chunk.position.set(rep + b.x, b.h / 2, b.z);
          const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), rubEdge);
          edge.position.copy(chunk.position);
          rubbleGroup.add(chunk, edge);
        });
      });
      terrainGroup.add(rubbleGroup);
    }
    syncPhysicsTerrain();
  }

  function syncPhysicsTerrain() {
    const surf = getActiveSurface();
    phys.setSurfaceMaterial({
      friction: surf.friction,
      restitution: surf.restitution,
      contactStiffness: surf.contactStiffness,
      contactRelaxation: surf.contactRelaxation
    });
    const t = state.walk.terrain;
    let blocks = [];
    let periodMm = 400;
    if (t === 'step') {
      blocks = [{ x: 60, z: 0, w: 100, h: state.walk.stepHeightMm, d: 320 }];
      periodMm = STEP_PERIOD_MM;
    } else if (t === 'stairs') {
      const hStep = Math.max(8, Math.round(state.walk.stepHeightMm * 0.7));
      blocks = [
        { x: -45, z: 0, w: 50, h: hStep, d: 300 },
        { x: 5, z: 0, w: 50, h: hStep * 2, d: 300 },
        { x: 55, z: 0, w: 50, h: hStep * 3, d: 300 },
        { x: 105, z: 0, w: 50, h: hStep * 2, d: 300 },
        { x: 152.5, z: 0, w: 45, h: hStep, d: 300 }
      ];
      periodMm = STAIRS_PERIOD_MM;
    } else if (t === 'rocky') {
      blocks = ROCKY_BLOCKS;
      periodMm = ROCKY_PERIOD_MM;
    } else if (t === 'obstacles') {
      blocks = getObstacleDefs();
      periodMm = ROCKY_PERIOD_MM;
    } else if (t === 'logs') {
      const [r1, r2] = getLogRadii();
      blocks = [
        { x: -50, z: 0, w: r1 * 1.6, h: r1, d: 320 },
        { x: 90, z: 0, w: r2 * 1.6, h: r2, d: 320 }
      ];
      periodMm = LOG_PERIOD_MM;
    } else if (t === 'slalom') {
      blocks = getSlalomBollards();
      periodMm = SLALOM_PERIOD_MM;
    } else if (t === 'rubble') {
      blocks = RUBBLE_BLOCKS;
      periodMm = RUBBLE_PERIOD_MM;
    }
    phys.rebuildTerrainColliders({
      terrain: t,
      rampDeg: state.walk.rampDeg,
      camberDeg: state.walk.camberDeg,
      periodMm,
      blocks
    });
  }

  function syncPhysicsChassis(mechPre) {
    const m = mechPre || computeMassAndCom();
    const parts = [];
    for (const [compId, pl] of Object.entries(state.placements || {})) {
      if (!pl || !pl.slotId || !COMP_MAP[compId]) continue;
      const pos = getSlotLocalPos(pl.slotId);
      const dims = COMP_DIMS[compId] || [24, 12, 20];
      parts.push({
        id: compId,
        massG: getComponentMassG(compId),
        xMm: pos.x,
        yMm: pos.y + (pos.upsideDown ? -dims[1] * 0.5 : dims[1] * 0.5),
        zMm: pos.z,
        wMm: dims[0],
        hMm: dims[1],
        dMm: dims[2]
      });
    }
    phys.rebuildChassisBody({
      lengthMm: state.frame.length,
      widthMm: state.frame.width,
      deckSpacingMm: state.frame.deckSpacing,
      totalMassG: m.totalMass,
      comLocalMm: { x: m.comX, y: m.comY, z: m.comZ },
      parts
    });
  }

  // The robot as the MuJoCo Physics Bench builds it: frame, servos, UBEC jumper and every
  // placed part with its mass, size and slot position (mm, body frame: x forward, y up, z right).
  // Servo rail current limit: the main UBEC's rating, plus 8 A when the secondary rail is fitted
  function getUbecLimitA() {
    const dual = Boolean(state.placements.dual_ubec && state.placements.dual_ubec.slotId);
    return (Number(state.ubecAmps) || 20) + (dual ? 8 : 0);
  }

  function getPhysicsRobotConfig() {
    const m = computeMassAndCom();
    const payload = [];
    for (const [compId, pl] of Object.entries(state.placements || {})) {
      if (!pl || !pl.slotId || !COMP_MAP[compId]) continue;
      const pos = getSlotLocalPos(pl.slotId);
      const dims = COMP_DIMS[compId] || [24, 12, 20];
      payload.push({
        id: compId,
        label: COMP_MAP[compId].name || compId,
        massG: getComponentMassG(compId),
        x: pos.x,
        y: pos.y + (pos.upsideDown ? -dims[1] * 0.5 : dims[1] * 0.5),
        z: pos.z,
        w: dims[0],
        h: dims[1],
        d: dims[2]
      });
    }
    return {
      servoId: state.frame.servoId,
      supplyV: state.ubecVolt,
      ubecMaxA: getUbecLimitA(),
      lengthMm: state.frame.length,
      widthMm: state.frame.width,
      deckMm: state.frame.deckSpacing,
      hipOffsetMm: state.frame.hipOffset,
      l1Mm: state.frame.l1,
      l2Mm: state.frame.l2,
      kneeDir: state.frame.kneeDir,
      frameMassG: m.frameMassG,
      legMassG: m.legMassG,
      payload
    };
  }

  const MUJOCO_TERRAINS = { flat: 'flat', ramp: 'ramp', step: 'step', trench: 'trench' };
  let mujocoOverlay = null;
  function closeMujocoTest() {
    if (!mujocoOverlay) return;
    try { mujocoOverlay.view.dispose(); } catch (_) {}
    window.removeEventListener('keydown', mujocoOverlay.onKey);
    mujocoOverlay.el.remove();
    mujocoOverlay = null;
  }
  function openMujocoTest() {
    const bench = window.QuadrupedLegBench;
    if (!bench || typeof bench.mountRobotView !== 'function') {
      if (window.quadrupedShowToast) window.quadrupedShowToast('The physics bench bundle is not loaded.', { type: 'warn' });
      return;
    }
    closeMujocoTest();
    // The Studio's own walk sim keeps running underneath otherwise
    state.simPaused = true;
    const terrain = MUJOCO_TERRAINS[state.walk.terrain] || 'flat';
    const scenario = state.walk.gait === 'creep' ? 'creep' : state.walk.gait === 'stand' ? 'stand' : 'trot';
    const notes = [];
    if (!MUJOCO_TERRAINS[state.walk.terrain]) notes.push(`MuJoCo has no ${state.walk.terrain} course yet; testing on flat ground.`);
    if (!['trot', 'creep', 'stand'].includes(state.walk.gait)) notes.push(`${state.walk.gait} is not in the MuJoCo controller; testing trot.`);
    if (!['mg90s', 'mg996r', 'ds3218'].includes(state.frame.servoId)) notes.push('No physics model for this servo yet; using MG996R.');
    if (state.frame.dof === 8) notes.push('The physics robot always has 12 servos (with hip roll).');
    const el = document.createElement('div');
    el.className = 'fixed inset-0 flex items-start justify-center overflow-auto p-4';
    el.style.zIndex = '10000';
    el.style.background = 'rgba(0, 0, 0, 0.72)';
    el.innerHTML = `
      <div class="w-full max-w-[1400px] rounded-2xl border border-lab-border bg-lab-surface p-3 space-y-2">
        <div class="flex items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-semibold text-lab-fg">MuJoCo physics test of this layout</h3>
            <p class="text-[11px] text-lab-muted">Same frame, servos, UBEC jumper and parts as the Studio. ${notes.map(n => escapeHtml(n)).join(' ')}</p>
          </div>
          <button type="button" data-mj-close class="ui-btn px-3 py-1.5 text-xs">Close</button>
        </div>
        <div data-mj-host></div>
      </div>`;
    document.body.appendChild(el);
    const onKey = (e) => { if (e.key === 'Escape') closeMujocoTest(); };
    window.addEventListener('keydown', onKey);
    el.querySelector('[data-mj-close]').addEventListener('click', closeMujocoTest);
    const view = bench.mountRobotView(el.querySelector('[data-mj-host]'), { robot: getPhysicsRobotConfig(), terrain, scenario });
    mujocoOverlay = { el, view, onKey };
  }

  function getStandHeightMm() {
    return Math.min(state.frame.l1 + state.frame.l2 - 8, (state.frame.l1 + state.frame.l2) * 0.76);
  }

  function getSlotLocalPos(slotId) {
    const sl = SLOT_MAP[slotId] || SLOT_MAP.top_center;
    const x = sl.xFrac * state.frame.length;
    const z = sl.zFrac * state.frame.width;
    let y = state.frame.deckSpacing / 2 + 2;
    let upsideDown = false;
    if (sl.deck === 'bot') {
      y = -state.frame.deckSpacing / 2 + 2;
    } else if (sl.deck === 'belly') {
      y = -state.frame.deckSpacing / 2 - 2.5;
      upsideDown = true;
    }
    return { x, y, z, upsideDown, deck: sl.deck };
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function findComponentId(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.type === 'component' && cur.userData.compId) {
        return cur.userData.compId;
      }
      cur = cur.parent;
    }
    return null;
  }

  function getSlotOccupant(slotId) {
    if (!slotId) return null;
    for (const [cid, pl] of Object.entries(state.placements)) {
      if (pl && pl.slotId === slotId && COMP_MAP[cid]) return cid;
    }
    return null;
  }

  function moveComponentToSlot(compId, targetSlotId) {
    if (!COMP_MAP[compId]) return;
    if (!state.placements[compId]) state.placements[compId] = { slotId: '', rotDeg: 0 };
    const prevSlotId = state.placements[compId].slotId || '';
    if (!targetSlotId) {
      state.placements[compId].slotId = '';
    } else if (targetSlotId !== prevSlotId) {
      const occId = getSlotOccupant(targetSlotId);
      if (occId && occId !== compId) {
        state.placements[occId] = state.placements[occId] || { rotDeg: 0 };
        state.placements[occId].slotId = prevSlotId;
      }
      state.placements[compId].slotId = targetSlotId;
    }
    rebuildRobotGeometry();
    renderLeftPanel();
  }

  function getComponentMassG(compId) {
    if (compId === 'ubec') return (UBEC_RATINGS.find(u => u.amps === state.ubecAmps) || UBEC_RATINGS[UBEC_RATINGS.length - 1]).massG;
    if (compId === 'payload_block') return Math.max(10, Number(state.customPayloadMassG) || 150);
    return (COMP_MAP[compId] && COMP_MAP[compId].massG) || 0;
  }

  function addComponentToFirstFreeSlot(compId) {
    if (!COMP_MAP[compId]) return false;
    if (state.placements[compId] && state.placements[compId].slotId) {
      state.selectedCompId = compId;
      rebuildRobotGeometry();
      renderLeftPanel();
      return true;
    }
    const prefOrder = (compId === 'batt_extra' || compId === 'payload_block')
      ? ['belly_center', 'belly_front', 'belly_rear', 'bot_front', 'bot_rear', 'top_rear', 'top_center', 'top_front', 'bot_left', 'bot_right', 'top_left', 'top_right']
      : ['top_front', 'top_center', 'top_rear', 'top_left', 'top_right', 'bot_front', 'bot_center', 'bot_rear', 'bot_left', 'bot_right', 'belly_front', 'belly_center', 'belly_rear'];
    const freeSlot = prefOrder.find(sid => !getSlotOccupant(sid)) || SLOTS.find(s => !getSlotOccupant(s.id))?.id;
    if (!freeSlot) {
      if (window.quadrupedShowToast) window.quadrupedShowToast('All 13 chassis slots are full — remove or swap a part first.', { type: 'warn' });
      return false;
    }
    state.placements[compId] = { slotId: freeSlot, rotDeg: 0 };
    state.selectedCompId = compId;
    rebuildRobotGeometry();
    renderLeftPanel();
    return true;
  }

  function removeComponentFromChassis(compId) {
    if (!COMP_MAP[compId]) return false;
    const prefixMap = {
      battery: ['BATT_'], batt_extra: ['BATT2_'], switch: ['SW_'], ubec: ['UBEC_'],
      mini360: ['M360_'], esp32: ['ESP_'], pca9685: ['PCA_'], mpu6050: ['MPU_'], bno085: ['BNO_'],
      cap: ['CAP_'], esp32cam: ['CAM_'], lidar: ['LIDAR_'], hcsr04: ['US_'], oled: ['OLED_'],
      tof_array: ['TOF_'], ld2450_radar: ['RADAR_']
    };
    const prefixes = prefixMap[compId] || [];
    const belongsToComp = (pinId) => {
      const m = pinWorldMap[pinId];
      if (m && m.userData && m.userData.compId === compId) return true;
      return prefixes.some(p => String(pinId).startsWith(p));
    };
    if (state.placements[compId]) state.placements[compId].slotId = '';
    state.wires = state.wires.filter(w => !belongsToComp(w.a) && !belongsToComp(w.b));
    if (state.selectedPinId && belongsToComp(state.selectedPinId)) state.selectedPinId = null;
    rebuildRobotGeometry();
    if (state.mainSwitchOn) triggerPowerTest();
    renderLeftPanel();
    return true;
  }

  function autoWirePlacedComponents(opts = {}) {
    rebuildRobotGeometry();
    const has = pid => Boolean(pinWorldMap[pid]);
    const nextWires = [];
    const seen = new Set();
    const link = (a, b) => {
      if (!has(a) || !has(b) || a === b) return;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(key)) return;
      seen.add(key);
      nextWires.push({ a, b });
    };

    REFERENCE_WIRES.forEach(w => link(w.a, w.b));

    // Optional add-on wiring for placed components
    if (has('CAM_VCC')) link(has('M360_OUT') ? 'M360_OUT' : 'ESP_VIN', 'CAM_VCC');
    if (has('CAM_GND')) link(has('ESP_GND') ? 'ESP_GND' : 'BATT_GND', 'CAM_GND');
    if (has('LIDAR_VCC')) link(has('UBEC_OUT') ? 'UBEC_OUT' : 'BATT_POS', 'LIDAR_VCC');
    if (has('LIDAR_GND')) link(has('UBEC_GND') ? 'UBEC_GND' : 'BATT_GND', 'LIDAR_GND');
    if (has('US_VCC')) link(has('ESP_3V3') ? 'ESP_3V3' : 'ESP_VIN', 'US_VCC');
    if (has('US_GND')) link(has('ESP_GND') ? 'ESP_GND' : 'BATT_GND', 'US_GND');
    if (has('OLED_VCC')) link('ESP_3V3', 'OLED_VCC');
    if (has('OLED_GND')) link('ESP_GND', 'OLED_GND');
    if (has('OLED_SDA')) link('ESP_SDA', 'OLED_SDA');
    if (has('OLED_SCL')) link('ESP_SCL', 'OLED_SCL');
    if (has('BATT2_POS')) link('BATT_POS', 'BATT2_POS');
    if (has('BATT2_GND')) link('BATT_GND', 'BATT2_GND');
    if (has('GYRO_VCC')) link(has('UBEC_OUT') ? 'UBEC_OUT' : 'BATT_POS', 'GYRO_VCC');
    if (has('GYRO_GND')) link(has('UBEC_GND') ? 'UBEC_GND' : 'BATT_GND', 'GYRO_GND');
    if (has('GYRO_PWM')) link(has('PCA_CH') ? 'PCA_CH' : 'ESP_SDA', 'GYRO_PWM');
    if (has('BNO_VCC')) link('ESP_3V3', 'BNO_VCC');
    if (has('BNO_GND')) link('ESP_GND', 'BNO_GND');
    if (has('BNO_SDA')) link('ESP_SDA', 'BNO_SDA');
    if (has('BNO_SCL')) link('ESP_SCL', 'BNO_SCL');
    if (has('TOF_VCC')) link('ESP_3V3', 'TOF_VCC');
    if (has('TOF_GND')) link('ESP_GND', 'TOF_GND');
    if (has('TOF_SDA')) link('ESP_SDA', 'TOF_SDA');
    if (has('TOF_SCL')) link('ESP_SCL', 'TOF_SCL');
    if (has('RADAR_VCC')) link(has('M360_OUT') ? 'M360_OUT' : 'ESP_VIN', 'RADAR_VCC');
    if (has('RADAR_GND')) link('ESP_GND', 'RADAR_GND');
    if (has('GPS_VCC')) link(has('M360_OUT') ? 'M360_OUT' : 'ESP_VIN', 'GPS_VCC');
    if (has('GPS_GND')) link('ESP_GND', 'GPS_GND');
    if (has('INA_VCC')) link('ESP_3V3', 'INA_VCC');
    if (has('INA_GND')) link('ESP_GND', 'INA_GND');
    if (has('INA_SDA')) link('ESP_SDA', 'INA_SDA');
    if (has('INA_SCL')) link('ESP_SCL', 'INA_SCL');
    if (has('BUZ_VCC')) link(has('M360_OUT') ? 'M360_OUT' : 'ESP_VIN', 'BUZ_VCC');
    if (has('BUZ_GND')) link('ESP_GND', 'BUZ_GND');
    if (has('UBEC2_IN')) link(has('SW_OUT') ? 'SW_OUT' : 'BATT_POS', 'UBEC2_IN');
    if (has('UBEC2_OUT')) link(has('PCA_VPLUS') ? 'PCA_VPLUS' : 'UBEC_OUT', 'UBEC2_OUT');
    if (has('UBEC2_GND')) link(has('PCA_PGND') ? 'PCA_PGND' : 'BATT_GND', 'UBEC2_GND');
    if (has('STEREO_VCC')) link(has('UBEC_OUT') ? 'UBEC_OUT' : 'ESP_VIN', 'STEREO_VCC');
    if (has('STEREO_GND')) link('ESP_GND', 'STEREO_GND');
    if (has('ELRS_VCC')) link(has('M360_OUT') ? 'M360_OUT' : 'ESP_VIN', 'ELRS_VCC');
    if (has('ELRS_GND')) link('ESP_GND', 'ELRS_GND');
    if (has('FSR_VCC')) link('ESP_3V3', 'FSR_VCC');
    if (has('FSR_GND')) link('ESP_GND', 'FSR_GND');
    if (has('ENC_VCC')) link('ESP_3V3', 'ENC_VCC');
    if (has('ENC_GND')) link('ESP_GND', 'ENC_GND');
    if (has('ENC_SDA')) link('ESP_SDA', 'ENC_SDA');
    if (has('ENC_SCL')) link('ESP_SCL', 'ENC_SCL');
    if (has('MUX_VCC')) link('ESP_3V3', 'MUX_VCC');
    if (has('MUX_GND')) link('ESP_GND', 'MUX_GND');
    if (has('MUX_SDA')) link('ESP_SDA', 'MUX_SDA');
    if (has('MUX_SCL')) link('ESP_SCL', 'MUX_SCL');

    state.wires = nextWires.map((w, i) => ({ id: 'aw_' + i, ...w }));
    state.servoHarnessWired = Boolean(state.placements.pca9685 && state.placements.pca9685.slotId);
    if (state.ubecVolt > 6.0) state.ubecVolt = 5.0;
    state.selectedPinId = null;
    state.mainSwitchOn = true;
    rebuildRobotGeometry();
    triggerPowerTest();
    if (!opts.skipRender) renderLeftPanel();
    if (!opts.silent && window.quadrupedShowToast) {
      window.quadrupedShowToast(`Auto-wired ${state.wires.length} connections for placed parts`, { type: 'success' });
    }
    return state.wires.length;
  }

  function importWokwiCircuitToRobot(circuitData, opts = {}) {
    const syncData = window.__quadrupedSimSync || (window.quadrupedWokwiBenchApi ? window.quadrupedWokwiBenchApi.get3DSyncState() : null);
    const benchState = window.quadrupedWokwiBenchApi ? window.quadrupedWokwiBenchApi.getState() : null;
    const comps = (circuitData && circuitData.components) || (syncData && syncData.components) || (benchState && benchState.components) || [];
    const wires = (circuitData && circuitData.wires) || (syncData && syncData.wires) || (benchState && benchState.wires) || [];
    const sig = opts.sig || `${comps.map(c => `${c.id}:${c.type}:${Math.round(c.x || 0)}:${Math.round(c.y || 0)}`).join('|')}#${wires.map(w => `${w.from}-${w.to}`).join('|')}`;

    const coreOrder = ['battery', 'switch', 'ubec', 'mini360', 'esp32', 'pca9685', 'mpu6050', 'cap'];
    const mappedCore = new Set();
    const mappedOptional = new Set();

    comps.forEach(c => {
      const t = `${c.type || ''} ${c.id || ''} ${c.label || ''}`.toLowerCase();
      if (/(stereo_depth|oak[-_ ]?d|stereo)/.test(t)) mappedOptional.add('stereo_depth');
      else if (/(esp32[-_ ]?cam|\bcam\b|ov2640)/.test(t)) mappedOptional.add('esp32cam');
      else if (/\blidar\b|rplidar/.test(t)) mappedOptional.add('lidar');
      else if (/(vl53|\btof\b)/.test(t)) mappedOptional.add('tof_array');
      else if (/(gyro_stabilizer|\bcmg\b|flywheel|stabilizer)/.test(t)) mappedOptional.add('gyro_stabilizer');
      else if (/(bno085|bno055)/.test(t)) mappedOptional.add('bno085');
      else if (/(gps_neo|neo-m8n|\bgps\b)/.test(t)) mappedOptional.add('gps_neo');
      else if (/ina219/.test(t)) mappedOptional.add('ina219');
      else if (/(dual_ubec|secondary.*ubec|ubec2)/.test(t)) mappedOptional.add('dual_ubec');
      else if (/(elrs_rx|expresslrs|crsf)/.test(t)) mappedOptional.add('elrs_rx');
      else if (/(foot_fsr_hub|fsr_foot|\bfsr\b)/.test(t)) mappedOptional.add('foot_fsr_hub');
      else if (/(as5600|encoder hub|mag.*enc)/.test(t)) mappedOptional.add('as5600_hub');
      else if (/(pca9548a|i2c mux|multiplexer)/.test(t)) mappedOptional.add('pca9548a');
      else if (/(hc[-_ ]?sr04|ultrasonic|sonar)/.test(t)) mappedOptional.add('hcsr04');
      else if (/(oled|ssd1306|lcd)/.test(t)) mappedOptional.add('oled');
      else if (/(buzzer|rgb_led|neopixel|led_ring)/.test(t)) mappedOptional.add('buzzer_led');
      else if (/(esp32|arduino|uno|nano|pico|stm32|\bmcu\b)/.test(t)) mappedCore.add('esp32');

      if (/pca9685|pwm[-_ ]?driver/.test(t)) mappedCore.add('pca9685');
      if (/mpu6050|\bimu\b/.test(t) && !/bno0/.test(t)) mappedCore.add('mpu6050');
      if (/(power|battery|lipo|18650|\bpsu\b|bms_2s)/.test(t)) mappedCore.add('battery');
      if (/(switch|toggle|slide[-_ ]?sw)/.test(t)) mappedCore.add('switch');
      if (/ubec/.test(t) && !/(dual_ubec|secondary.*ubec|ubec2)/.test(t)) mappedCore.add('ubec');
      if (/(mini360|buck|lm2596)/.test(t)) mappedCore.add('mini360');
      if (/(\bcap\b|capacitor)/.test(t)) mappedCore.add('cap');

      if (/ds3218/.test(t)) state.frame.servoId = 'ds3218';
      else if (/mg996r/.test(t)) state.frame.servoId = 'mg996r';
    });

    const nextPlacements = {};
    const autoAdded = [];
    coreOrder.forEach(cid => {
      if (REFERENCE_PLACEMENTS[cid]) {
        nextPlacements[cid] = { ...REFERENCE_PLACEMENTS[cid] };
      }
      if (!mappedCore.has(cid)) {
        autoAdded.push((COMP_MAP[cid] && COMP_MAP[cid].name) || cid);
      }
    });

    const topPref = ['top_left', 'top_right', 'top_center', 'top_front', 'top_rear', 'bot_left', 'bot_right', 'belly_front', 'belly_center', 'belly_rear'];
    const usedSlots = new Set(Object.values(nextPlacements).map(p => p.slotId));
    mappedOptional.forEach(cid => {
      const slot = topPref.find(sid => !usedSlots.has(sid)) || SLOTS.find(s => !usedSlots.has(s.id))?.id;
      if (slot) {
        nextPlacements[cid] = { slotId: slot, rotDeg: 0 };
        usedSlots.add(slot);
      }
    });

    state.placements = nextPlacements;
    importedCircuitMeta.appliedToRobotSig = sig;
    const wireCount = autoWirePlacedComponents({ skipRender: true, silent: true });

    const mappedFromCircuit = [...mappedCore, ...mappedOptional].map(cid => (COMP_MAP[cid] && COMP_MAP[cid].name) || cid);
    importedCircuitMeta.importedRobotReport = {
      sourceCount: comps.length,
      mappedFromCircuit,
      autoAdded,
      wireCount,
      circuitStatus: (state.lastReport && state.lastReport.status) || 'ok',
      circuitBadge: (state.lastReport && state.lastReport.badge) || 'I2C OK — 12 SERVOS ARMED'
    };
    if (!opts.skipRender) renderLeftPanel();
    return importedCircuitMeta.importedRobotReport;
  }

  function autoConfigureLayout() {
    const coreRequired = ['battery', 'switch', 'ubec', 'mini360', 'esp32', 'pca9685', 'mpu6050', 'cap'];
    const optionalPlaced = COMPONENTS_META
      .filter(c => c.optional && state.placements[c.id] && state.placements[c.id].slotId)
      .map(c => c.id);

    const addedMissing = [];
    coreRequired.forEach(cid => {
      if (!state.placements[cid] || !state.placements[cid].slotId) {
        addedMissing.push((COMP_MAP[cid] && COMP_MAP[cid].name) || cid);
      }
    });
    ['lidar', 'hcsr04', 'gyro_stabilizer'].forEach(vid => {
      if (!optionalPlaced.includes(vid)) {
        optionalPlaced.push(vid);
        addedMissing.push((COMP_MAP[vid] && COMP_MAP[vid].name) || vid);
      }
    });

    const next = {};
    const usedSlots = new Set();
    const assignSlot = (cid, prefs) => {
      const slot = prefs.find(s => !usedSlots.has(s)) || SLOTS.find(s => !usedSlots.has(s.id))?.id;
      if (slot) {
        next[cid] = { slotId: slot, rotDeg: 0 };
        usedSlots.add(slot);
      }
      return slot;
    };

    // 1. Sensors & active stabilizer requiring optimal centered / unobstructed placement
    if (optionalPlaced.includes('lidar')) assignSlot('lidar', ['top_center', 'top_rear', 'top_front']);
    if (optionalPlaced.includes('stereo_depth')) assignSlot('stereo_depth', ['top_front', 'bot_front', 'belly_front', 'top_front_l', 'top_front_r']);
    if (optionalPlaced.includes('hcsr04')) assignSlot('hcsr04', ['top_front', 'belly_front', 'bot_front']);
    if (optionalPlaced.includes('tof_array')) assignSlot('tof_array', ['belly_front', 'top_front', 'bot_front']);
    if (optionalPlaced.includes('ld2450_radar')) assignSlot('ld2450_radar', ['top_front_r', 'top_front_l', 'top_front', 'bot_front']);
    if (optionalPlaced.includes('esp32cam')) assignSlot('esp32cam', ['top_front', 'belly_front', 'bot_front', 'top_left', 'top_right']);
    if (optionalPlaced.includes('gyro_stabilizer')) assignSlot('gyro_stabilizer', ['bot_center', 'belly_center', 'top_center', 'top_rear']);
    if (optionalPlaced.includes('oled')) assignSlot('oled', ['top_rear', 'top_left', 'top_right', 'top_center']);

    // 2. Core electronics in functionally valid & balanced slots
    assignSlot('battery', ['belly_center', 'top_center', 'bot_center', 'belly_rear']);
    assignSlot('pca9685', ['bot_rear', 'bot_left', 'bot_right', 'bot_center', 'bot_front']);
    assignSlot('mpu6050', ['top_rear', 'top_left', 'top_right', 'bot_center', 'bot_rear']);
    if (optionalPlaced.includes('bno085')) assignSlot('bno085', ['top_left', 'top_right', 'top_rear', 'bot_left']);
    assignSlot('ubec', ['bot_front', 'bot_left', 'bot_right', 'top_left']);
    assignSlot('cap', ['belly_rear', 'bot_right', 'bot_left', 'bot_rear']);
    assignSlot('esp32', ['top_left', 'top_right', 'top_front', 'top_rear', 'bot_front']);
    assignSlot('switch', ['top_right', 'top_left', 'bot_right', 'bot_left']);
    assignSlot('mini360', ['bot_left', 'bot_right', 'belly_left', 'belly_right']);
    if (optionalPlaced.includes('dual_ubec')) assignSlot('dual_ubec', ['bot_front_l', 'bot_front_r', 'belly_left', 'belly_right']);
    if (optionalPlaced.includes('elrs_rx')) assignSlot('elrs_rx', ['top_front_l', 'top_front_r', 'top_rear_l', 'top_rear_r']);
    if (optionalPlaced.includes('foot_fsr_hub')) assignSlot('foot_fsr_hub', ['belly_left', 'belly_right', 'bot_rear_l', 'bot_rear_r']);
    if (optionalPlaced.includes('as5600_hub')) assignSlot('as5600_hub', ['bot_front_r', 'bot_front_l', 'top_rear_l', 'top_rear_r']);
    if (optionalPlaced.includes('pca9548a')) assignSlot('pca9548a', ['top_rear_l', 'top_rear_r', 'bot_front_l', 'bot_front_r']);
    if (optionalPlaced.includes('gps_neo')) assignSlot('gps_neo', ['top_rear', 'top_right', 'top_left', 'belly_right']);
    if (optionalPlaced.includes('ina219')) assignSlot('ina219', ['bot_right', 'belly_left', 'belly_right', 'bot_left']);
    if (optionalPlaced.includes('buzzer_led')) assignSlot('buzzer_led', ['belly_right', 'top_right', 'top_left', 'top_rear']);

    // 3. Remaining optional ballast (batt_extra / payload_block): pick slot minimizing world CoG X/Z offset
    const remainingHeavy = optionalPlaced.filter(cid => !next[cid]);
    remainingHeavy.forEach(cid => {
      const mComp = getComponentMassG(cid);
      let wx = 0, wz = 0;
      for (const [k, p] of Object.entries(next)) {
        const sp = getSlotLocalPos(p.slotId);
        const mk = getComponentMassG(k);
        wx += mk * sp.x;
        wz += mk * sp.z;
      }
      const freeList = SLOTS.filter(s => !usedSlots.has(s.id));
      let bestSlot = freeList[0]?.id;
      let bestScore = Infinity;
      freeList.forEach(s => {
        const sp = getSlotLocalPos(s.id);
        const nx = wx + mComp * sp.x;
        const nz = wz + mComp * sp.z;
        const pen = s.deck === 'belly' ? 0 : s.deck === 'bot' ? 200 : 400;
        const sc = Math.hypot(nx, nz) + pen;
        if (sc < bestScore) { bestScore = sc; bestSlot = s.id; }
      });
      if (bestSlot) {
        next[cid] = { slotId: bestSlot, rotDeg: 0 };
        usedSlots.add(bestSlot);
      }
    });

    state.placements = next;
    autoWirePlacedComponents({ skipRender: true, silent: true });
    renderLeftPanel();
    if (window.quadrupedShowToast) {
      const msg = addedMissing.length
        ? `Auto-Configured: added ${addedMissing.length} missing core parts & optimized CoG`
        : 'Auto-Configured optimal sensor slots & CoG balance ✓';
      window.quadrupedShowToast(msg, { type: 'success' });
    }
    return { addedMissing, placedCount: Object.keys(next).length };
  }

  function applyLayoutPreset(presetKey) {
    const preset = LAYOUT_PRESETS[presetKey];
    if (!preset) return;
    if (preset.servoId && SERVO_CLASSES[preset.servoId]) state.frame.servoId = preset.servoId;
    if (preset.dof === 8 || preset.dof === 12) state.frame.dof = preset.dof;
    if (Number.isFinite(preset.ubecVolt)) state.ubecVolt = preset.ubecVolt;
    state.placements = JSON.parse(JSON.stringify(preset.placements));
    if (preset.autoWire) {
      autoWirePlacedComponents({ skipRender: true, silent: true });
      syncCodeToLayout({ silent: false, presetLabel: preset.label });
    } else {
      rebuildRobotGeometry();
    }
    renderLeftPanel();
  }

  function computeMassAndCom() {
    const mat = MATERIALS[state.frame.material];
    const srv = SERVO_CLASSES[state.frame.servoId];
    const areaRatio = (state.frame.length * state.frame.width) / (150 * 82);
    const frameMassG = Math.round(115 * areaRatio * mat.density);
    const legMassG = Math.round(4 * ((state.frame.l1 + state.frame.l2) * 0.35) * mat.density);
    const servoCount = state.frame.dof === 8 ? 8 : 12;
    const servoMassG = servoCount * srv.unitMassG;

    let totalMass = frameMassG + legMassG + servoMassG;
    let wx = 0, wy = 0, wz = 0;

    let lowestLocalY = -(state.frame.deckSpacing * 0.5 + 4);
    for (const [compId, pl] of Object.entries(state.placements)) {
      if (!pl || !pl.slotId || !COMP_MAP[compId]) continue;
      const m = getComponentMassG(compId);
      const pos = getSlotLocalPos(pl.slotId);
      if (pos.upsideDown) {
        lowestLocalY = Math.min(lowestLocalY, pos.y - 22);
      }
      totalMass += m;
      wx += m * pos.x;
      wy += m * pos.y;
      wz += m * pos.z;
    }

    const comX = totalMass > 0 ? wx / totalMass : 0;
    const comY = totalMass > 0 ? wy / totalMass : 0;
    const comZ = totalMass > 0 ? wz / totalMass : 0;

    const xHalf = state.frame.length * 0.42;
    const zHalf = state.frame.width * 0.5 + state.frame.hipOffset;
    const gaitShrink = state.walk.gait === 'rearup' ? 0.11 : state.walk.gait === 'trot' ? 0.14 : state.walk.gait === 'tripod' ? 0.26 : state.walk.gait === 'creep' ? 0.32 : 0.90;
    const effXHalf = xHalf * gaitShrink;
    const effZHalf = zHalf * (state.walk.gait === 'trot' ? 0.45 : state.walk.gait === 'tripod' ? 0.65 : state.walk.gait === 'rearup' ? 0.80 : 0.85);
    const marginMm = Math.min(effXHalf - Math.abs(comX), effZHalf - Math.abs(comZ));

    const totalKg = totalMass / 1000;
    const supportLegs = state.walk.gait === 'rearup' ? 1 : (state.walk.gait === 'trot' || state.walk.gait === 'bound' || state.walk.gait === 'tripod') ? 2 : state.walk.gait === 'creep' ? 3 : 4;
    const dynFactor = (state.walk.gait === 'trot' || state.walk.gait === 'bound') ? 1.38 : state.walk.gait === 'rearup' ? 1.35 : state.walk.gait === 'tripod' ? 1.28 : state.walk.gait === 'creep' ? 1.15 : 1.0;
    const comSkew = 1 + (Math.abs(comX) / Math.max(40, xHalf)) * 0.3;
    const perLegKg = (totalKg / supportLegs) * comSkew;
    const momentArmCm = (state.frame.l1 * 0.54 + state.frame.l2 * 0.16) / 10;
    const reqTorqueKgCm = perLegKg * momentArmCm * dynFactor;
    const peakLoadPct = Math.round((reqTorqueKgCm / srv.torqueKgCm) * 100);

    const checkImu = (pl, label) => {
      if (!pl || !pl.slotId) return { ok: false, msg: '' };
      const slPos = getSlotLocalPos(pl.slotId);
      const rot = ((pl.rotDeg || 0) % 360 + 360) % 360;
      if (slPos.upsideDown) return { ok: false, msg: `${label} mounted upside-down (Under-Belly)!` };
      if (rot !== 0) return { ok: false, msg: `${label} rotated ${rot}° (X arrow must point Forward +X)` };
      return { ok: true, msg: '' };
    };
    const mpuChk = checkImu(state.placements.mpu6050, 'MPU6050');
    const bnoChk = checkImu(state.placements.bno085, 'BNO085');
    const hasBno085 = bnoChk.ok;
    const hasGyroStabilizer = Boolean(state.placements.gyro_stabilizer && state.placements.gyro_stabilizer.slotId);
    const hasGps = Boolean(state.placements.gps_neo && state.placements.gps_neo.slotId);
    const hasIna219 = Boolean(state.placements.ina219 && state.placements.ina219.slotId);
    const hasDualUbec = Boolean(state.placements.dual_ubec && state.placements.dual_ubec.slotId);
    const hasStereoDepth = Boolean(state.placements.stereo_depth && state.placements.stereo_depth.slotId);
    const hasElrsRx = Boolean(state.placements.elrs_rx && state.placements.elrs_rx.slotId);
    const hasFsrHub = Boolean(state.placements.foot_fsr_hub && state.placements.foot_fsr_hub.slotId);
    const hasAs5600 = Boolean(state.placements.as5600_hub && state.placements.as5600_hub.slotId);
    const hasI2cMux = Boolean(state.placements.pca9548a && state.placements.pca9548a.slotId);
    let mpuWarning = '';
    if (!mpuChk.ok && !bnoChk.ok) {
      mpuWarning = bnoChk.msg || mpuChk.msg || 'No IMU (MPU6050 / BNO085) placed on chassis';
    }

    return {
      totalMass,
      frameMassG,
      legMassG,
      servoMassG,
      electronicsMassG: Math.max(0, totalMass - frameMassG - legMassG - servoMassG),
      lowestLocalY,
      comX,
      comY,
      comZ,
      xHalf,
      zHalf,
      effXHalf,
      effZHalf,
      marginMm,
      reqTorqueKgCm,
      peakLoadPct,
      mpuWarning,
      hasBno085,
      hasGyroStabilizer,
      hasGps,
      hasIna219,
      hasDualUbec,
      hasStereoDepth,
      hasElrsRx,
      hasFsrHub,
      hasAs5600,
      hasI2cMux
    };
  }

  function computePayloadMetrics(mech) {
    const m = mech || computeMassAndCom();
    const l1 = Number(state.frame.l1) || 55;
    const l2 = Number(state.frame.l2) || 60;
    const hipOff = Number(state.frame.hipOffset) || 26;
    const standH = getStandHeightMm();
    const srv = SERVO_CLASSES[state.frame.servoId] || SERVO_CLASSES.mg90s;
    const cosA = Math.max(-1, Math.min(1, (l1 * l1 + standH * standH - l2 * l2) / Math.max(1, 2 * l1 * standH)));
    const kneeReachMm = l1 * Math.sin(Math.acos(cosA));
    const legArmCm = Math.max(2.0, (kneeReachMm * 0.85 + l1 * 0.15) / 10);
    const hipArmCm = Math.max(1.5, hipOff / 10);
    const effArmCm = Math.max(legArmCm, hipArmCm);
    const comSkew = 1 +
      (Math.abs(m.comX) / Math.max(30, m.xHalf || 60)) * 0.35 +
      (Math.abs(m.comZ) / Math.max(25, m.zHalf || 55)) * 0.25;
    const safetyFactor = 2.0;

    const evalMode = (legs, dynMul) => {
      const maxTotalStallG = ((srv.torqueKgCm / (effArmCm * comSkew * dynMul)) * legs) * 1000;
      const maxTotalSafeG = maxTotalStallG / safetyFactor;
      return {
        supportLegs: legs,
        grossStallG: Math.round(maxTotalStallG),
        grossSafeG: Math.round(maxTotalSafeG),
        netStallG: Math.round(maxTotalStallG - m.totalMass),
        netSafeG: Math.round(maxTotalSafeG - m.totalMass)
      };
    };
    return {
      effArmCm: Number(effArmCm.toFixed(2)),
      legArmCm: Number(legArmCm.toFixed(2)),
      hipArmCm: Number(hipArmCm.toFixed(2)),
      comSkew: Number(comSkew.toFixed(2)),
      stand: evalMode(4, 1.0),
      creep: evalMode(3, 1.15),
      trot: evalMode(2, 1.35)
    };
  }

  function getRobotConfigHeader() {
    const srv = SERVO_CLASSES[state.frame.servoId];
    const mech = computeMassAndCom();
    return `// Auto-generated by Quadruped Lab 3D Sandbox
#pragma once

#define CHASSIS_LENGTH_MM      ${state.frame.length}.0f
#define CHASSIS_WIDTH_MM       ${state.frame.width}.0f
#define HIP_OFFSET_MM          ${state.frame.hipOffset}.0f
#define L1_THIGH_MM            ${state.frame.l1}.0f
#define L2_SHIN_MM             ${state.frame.l2}.0f
#define KNEE_BACKWARD          ${state.frame.kneeDir === 'dog' ? 'true' : 'false'}
#define SERVO_MAX_TORQUE_KGCM  ${srv.torqueKgCm.toFixed(1)}f
#define EST_MASS_G             ${mech.totalMass}
`;
  }

  const silkscreenCache = {};
  function makeSilkscreenMaterial(key, title, subtitle, bgColor, fgColor = '#f8fafc') {
    if (!silkscreenCache[key]) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 4;
      ctx.strokeRect(4, 4, c.width - 8, c.height - 8);
      ctx.fillStyle = fgColor;
      ctx.font = 'bold 34px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(title, c.width / 2, subtitle ? 46 : 64);
      if (subtitle) {
        ctx.fillStyle = 'rgba(226,232,240,0.88)';
        ctx.font = '600 22px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(subtitle, c.width / 2, 88);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      silkscreenCache[key] = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48, metalness: 0.1 });
    }
    return silkscreenCache[key];
  }

  function makePinMesh(pinId, compId, label, domain, localPos) {
    const color = DOMAIN_COLORS[domain] || 0x38bdf8;
    const selected = state.selectedPinId === pinId;
    const hitGeo = new THREE.SphereGeometry(4.0, 12, 10);
    const hitMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: selected ? 1.15 : 0.3,
      transparent: true,
      opacity: selected ? 0.38 : 0.14,
      depthWrite: false
    });
    const m = new THREE.Mesh(hitGeo, hitMat);
    m.position.copy(localPos);

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 2.0, 1.6, 12),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: selected ? 1.35 : 0.55,
        roughness: 0.35
      })
    );
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 4.4, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.88, roughness: 0.18 })
    );
    post.position.y = 1.9;
    m.add(collar, post);

    m.userData = { type: 'pin', pinId, compId, label, domain };
    pinMeshes.push(m);
    pinWorldMap[pinId] = m;
    return m;
  }

  function buildComponentMesh(compId) {
    const g = new THREE.Group();
    g.userData = { type: 'component', compId };

    const addBox = (w, h, d, color, x = 0, y = 0, z = 0, opts = {}) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({
          color,
          roughness: opts.roughness !== undefined ? opts.roughness : 0.5,
          metalness: opts.metalness !== undefined ? opts.metalness : 0.2
        })
      );
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };

    const addSilkPlate = (w, d, y, x, z, key, title, sub, bg, fg) => {
      const p = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        makeSilkscreenMaterial(key, title, sub, bg, fg)
      );
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, y, z);
      g.add(p);
      return p;
    };

    if (compId === 'battery') {
      // Twin 18650 cradle + positive button tops + negative spring contacts
      addBox(74, 2.8, 42, 0x0f172a, 0, 1.4, 0, { roughness: 0.65 });
      addBox(3.5, 14, 42, 0x0f172a, -36, 7, 0, { roughness: 0.65 });
      addBox(3.5, 14, 42, 0x0f172a, 36, 7, 0, { roughness: 0.65 });
      const cellGeo = new THREE.CylinderGeometry(8.8, 8.8, 64, 18);
      const cellMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.28, metalness: 0.15 });
      const capMetalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
      [-10.2, 10.2].forEach((cz, idx) => {
        const c = new THREE.Mesh(cellGeo, cellMat);
        c.rotation.z = Math.PI / 2;
        c.position.set(0, 11.2, cz);
        g.add(c);
        // White insulator ring + positive nub vs negative nickel contact
        const endPos = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 2.2, 14), capMetalMat);
        endPos.rotation.z = Math.PI / 2;
        endPos.position.set(idx === 0 ? 32.5 : -32.5, 11.2, cz);
        const endNeg = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 1.6, 14), capMetalMat);
        endNeg.rotation.z = Math.PI / 2;
        endNeg.position.set(idx === 0 ? -32.4 : 32.4, 11.2, cz);
        g.add(endPos, endNeg);
      });
      addSilkPlate(46, 14, 20.2, 0, 0, 'batt_lbl', '2S 18650', '7.4V 3000mAh', '#075985', '#f8fafc');
      g.add(makePinMesh('BATT_POS', 'battery', '7.4V +', '7.4V Batt', new THREE.Vector3(37, 6, -10)));
      g.add(makePinMesh('BATT_GND', 'battery', 'GND -', 'GND', new THREE.Vector3(37, 6, 10)));
    } else if (compId === 'switch') {
      // Heavy-duty panel toggle switch with hex nut, threaded bushing, brass lugs & bat lever
      addBox(18, 9, 13, 0x0369a1, 0, 4.5, 0, { roughness: 0.45 });
      addSilkPlate(16, 10, 9.15, 0, 0, 'sw_lbl_' + (state.mainSwitchOn ? 'on' : 'off'), 'MAIN SW', state.mainSwitchOn ? 'ON' : 'OFF', '#0f172a', state.mainSwitchOn ? '#34d399' : '#fb7185');
      const nut = new THREE.Mesh(
        new THREE.CylinderGeometry(4.2, 4.2, 2.2, 6),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.25 })
      );
      nut.position.set(0, 10.2, 0);
      const lever = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 1.3, 12, 12),
        new THREE.MeshStandardMaterial({
          color: state.mainSwitchOn ? 0x34d399 : 0xfb7185,
          metalness: 0.55,
          roughness: 0.25
        })
      );
      lever.position.set(state.mainSwitchOn ? 2 : -2, 15.2, 0);
      lever.rotation.z = state.mainSwitchOn ? -0.35 : 0.35;
      // Brass solder lugs
      addBox(4, 1.2, 3, 0xfacc15, -10.5, 3.8, -4, { metalness: 0.85, roughness: 0.2 });
      addBox(4, 1.2, 3, 0xfacc15, 10.5, 3.8, 4, { metalness: 0.85, roughness: 0.2 });
      g.add(nut, lever);
      g.add(makePinMesh('SW_IN', 'switch', 'IN (Batt+)', '7.4V Batt', new THREE.Vector3(-11, 4.5, -4)));
      g.add(makePinMesh('SW_OUT', 'switch', 'OUT (Switched+)', '7.4V Batt', new THREE.Vector3(11, 4.5, 4)));
    } else if (compId === 'ubec') {
      // Servo UBEC with ribbed aluminum heatsink, label & 3 clickable jumper posts
      addBox(36, 9, 22, 0x111827, 0, 4.5, 0, { roughness: 0.55 });
      for (let f = -1; f <= 1; f += 0.65) {
        addBox(33, 2.8, 1.4, 0x64748b, 0, 10.4, f * 8, { metalness: 0.8, roughness: 0.3 });
      }
      addSilkPlate(26, 10, 12.0, 0, -5, 'ubec_lbl', `UBEC ${state.ubecAmps || 20}A`, '5V/6V/7.4V', '#0f172a', '#38bdf8');
      [5.0, 6.0, 7.4].forEach((v, idx) => {
        const active = state.ubecVolt === v;
        const j = new THREE.Mesh(
          new THREE.BoxGeometry(6.2, 4.5, 5.5),
          new THREE.MeshStandardMaterial({
            color: v === 7.4 ? 0xfb7185 : v === 6.0 ? 0xfbbf24 : 0x34d399,
            emissive: active ? (v === 7.4 ? 0xbe123c : v === 6.0 ? 0xb45309 : 0x047857) : 0x000000,
            emissiveIntensity: active ? 0.95 : 0
          })
        );
        j.position.set(-8 + idx * 8, 13.5, 4.5);
        j.userData = { type: 'ubec-jumper', volt: v };
        jumperMeshes.push(j);
        g.add(j);
      });
      g.add(makePinMesh('UBEC_IN', 'ubec', 'VIN (7.4V)', '7.4V Batt', new THREE.Vector3(-19, 4.5, -6)));
      g.add(makePinMesh('UBEC_GND', 'ubec', 'GND', 'GND', new THREE.Vector3(-19, 4.5, 6)));
      g.add(makePinMesh('UBEC_OUT', 'ubec', `VOUT (${state.ubecVolt}V)`, '5V High-Current', new THREE.Vector3(19, 4.5, 0)));
    } else if (compId === 'mini360') {
      // Mini360 Buck with SMD inductor, brass trimpot & corner pads
      addBox(18, 2.4, 12, 0x065f46, 0, 1.2, 0, { roughness: 0.45 });
      addBox(4.8, 2.8, 4.8, 0x475569, -2.5, 3.8, -1.5, { metalness: 0.35 });
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(1.7, 1.7, 1.6, 12),
        new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.75, roughness: 0.25 })
      );
      pot.position.set(3.5, 3.2, 2.2);
      g.add(pot);
      addSilkPlate(14, 6, 2.5, 1, -2.5, 'm360_lbl', 'MINI360', '5.0V BUCK', '#064e3b', '#6ee7b7');
      g.add(makePinMesh('M360_IN', 'mini360', 'IN+', '7.4V Batt', new THREE.Vector3(-9.5, 3, -4)));
      g.add(makePinMesh('M360_GND', 'mini360', 'GND', 'GND', new THREE.Vector3(-9.5, 3, 4)));
      g.add(makePinMesh('M360_OUT', 'mini360', 'OUT 5V Logic', '5V Logic', new THREE.Vector3(9.5, 3, 0)));
    } else if (compId === 'esp32') {
      // ESP32 DevKit V1: PCB + RF shield can + USB port + dual 15-pin headers + silkscreen
      addBox(52, 2.4, 28, 0x0f172a, 0, 1.2, 0, { roughness: 0.5 });
      addSilkPlate(20, 14, 2.5, -5, 0, 'esp_lbl', 'ESP32', '21:SDA 22:SCL', '#0f172a', '#38bdf8');
      addBox(18, 3.6, 16, 0x94a3b8, 13, 4.2, 0, { metalness: 0.8, roughness: 0.25 });
      addSilkPlate(15, 12, 6.1, 13, 0, 'esp_rf', 'WROOM-32', 'WiFi+BT', '#94a3b8', '#0f172a');
      // Micro-USB / USB-C metallic shell + EN/BOOT tactile switches
      addBox(7.5, 3.8, 9, 0xcbd5e1, -23, 4.1, 0, { metalness: 0.88, roughness: 0.2 });
      addBox(3.5, 1.6, 3.5, 0xe2e8f0, -17, 3.2, -5.5, { metalness: 0.4 });
      addBox(3.5, 1.6, 3.5, 0xe2e8f0, -17, 3.2, 5.5, { metalness: 0.4 });
      // Dual 15-pin black header plastic strips along sides
      addBox(42, 2.8, 3.2, 0x1e293b, 0, 3.6, -12.5, { roughness: 0.7 });
      addBox(42, 2.8, 3.2, 0x1e293b, 0, 3.6, 12.5, { roughness: 0.7 });
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000 });
      ledMaterials.esp32 = ledMat;
      const led = new THREE.Mesh(new THREE.SphereGeometry(1.8, 10, 10), ledMat);
      led.position.set(-16, 4.2, 8.2);
      g.add(led);
      g.add(makePinMesh('ESP_VIN', 'esp32', 'VIN (5V Logic)', '5V Logic', new THREE.Vector3(-16, 4.5, -13)));
      g.add(makePinMesh('ESP_3V3', 'esp32', '3V3 OUT', '3.3V I2C', new THREE.Vector3(-6, 4.5, -13)));
      g.add(makePinMesh('ESP_GND', 'esp32', 'GND', 'GND', new THREE.Vector3(4, 4.5, -13)));
      g.add(makePinMesh('ESP_SDA', 'esp32', 'GPIO21 (SDA)', 'SDA', new THREE.Vector3(-6, 4.5, 13)));
      g.add(makePinMesh('ESP_SCL', 'esp32', 'GPIO22 (SCL)', 'SCL', new THREE.Vector3(6, 4.5, 13)));
    } else if (compId === 'pca9685') {
      // PCA9685 16-Ch Driver: PCB + green Phoenix screw terminal + screws + IC + 16x3 servo header bank
      addBox(62, 2.4, 26, 0x0369a1, 0, 1.2, 0, { roughness: 0.45 });
      addSilkPlate(24, 9, 2.5, 2, -6, 'pca_lbl', 'PCA9685', '16-CH 0x40', '#0369a1', '#f8fafc');
      addBox(11, 8.2, 13, 0x16a34a, -23.5, 6.2, 0, { roughness: 0.45 });
      const screwMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.2 });
      [-3.5, 3.5].forEach(sz => {
        const sc = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1.2, 12), screwMat);
        sc.position.set(-23.5, 10.6, sz);
        g.add(sc);
      });
      // Main IC + 3-row 16ch servo pin bank (PWM yellow, V+ red, GND black)
      addBox(10, 2.6, 9, 0x0f172a, 0, 3.7, 1, { roughness: 0.4 });
      addBox(44, 2.2, 2.2, 0xf59e0b, 6, 3.4, 5.2, { roughness: 0.5 });
      addBox(44, 2.2, 2.2, 0xef4444, 6, 3.4, 8.0, { roughness: 0.5 });
      addBox(44, 2.2, 2.2, 0x1e293b, 6, 3.4, 10.8, { roughness: 0.5 });
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000 });
      ledMaterials.pca9685 = ledMat;
      const led = new THREE.Mesh(new THREE.SphereGeometry(1.8, 10, 10), ledMat);
      led.position.set(17, 4.2, -8);
      g.add(led);
      g.add(makePinMesh('PCA_VPLUS', 'pca9685', 'V+ Screw Term', '5V High-Current', new THREE.Vector3(-24, 10.5, -4)));
      g.add(makePinMesh('PCA_PGND', 'pca9685', 'GND Screw Term', 'GND', new THREE.Vector3(-24, 10.5, 4)));
      g.add(makePinMesh('PCA_VCC', 'pca9685', 'VCC (3.3V)', '3.3V I2C', new THREE.Vector3(-10, 4.5, -12)));
      g.add(makePinMesh('PCA_GND', 'pca9685', 'GND Logic', 'GND', new THREE.Vector3(0, 4.5, -12)));
      g.add(makePinMesh('PCA_SDA', 'pca9685', 'SDA', 'SDA', new THREE.Vector3(10, 4.5, -12)));
      g.add(makePinMesh('PCA_SCL', 'pca9685', 'SCL', 'SCL', new THREE.Vector3(20, 4.5, -12)));
      g.add(makePinMesh('PCA_CH', 'pca9685', 'CH0–CH11 Bus', 'PWM', new THREE.Vector3(27, 4.5, 8)));
    } else if (compId === 'mpu6050') {
      // GY-521 MPU6050 IMU with MEMS QFN package, header block & X-> orientation cone
      addBox(22, 2.4, 16, 0x1d4ed8, 0, 1.2, 0, { roughness: 0.45 });
      addSilkPlate(13, 8, 2.5, 1.5, -3.8, 'mpu_lbl', 'GY-521', 'MPU6050', '#1d4ed8', '#f8fafc');
      addBox(5.5, 1.8, 5.5, 0x0f172a, 0, 3.2, 1.5);
      addBox(2.8, 2.4, 13.5, 0x1e293b, -9.8, 3.2, 0);
      const arrow = new THREE.Mesh(
        new THREE.ConeGeometry(2.3, 6.5, 8),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xb45309, emissiveIntensity: 0.45 })
      );
      arrow.rotation.z = -Math.PI / 2;
      arrow.position.set(6.5, 4.2, 2);
      g.add(arrow);
      const ledMat = new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0x000000 });
      ledMaterials.mpu6050 = ledMat;
      const led = new THREE.Mesh(new THREE.SphereGeometry(1.5, 10, 10), ledMat);
      led.position.set(-5.5, 3.8, -5);
      g.add(led);
      g.add(makePinMesh('MPU_VCC', 'mpu6050', 'VCC (3.3V)', '3.3V I2C', new THREE.Vector3(-10, 4, -6)));
      g.add(makePinMesh('MPU_GND', 'mpu6050', 'GND', 'GND', new THREE.Vector3(-10, 4, -2)));
      g.add(makePinMesh('MPU_SDA', 'mpu6050', 'SDA', 'SDA', new THREE.Vector3(-10, 4, 2)));
      g.add(makePinMesh('MPU_SCL', 'mpu6050', 'SCL', 'SCL', new THREE.Vector3(-10, 4, 6)));
      g.add(makePinMesh('MPU_AD0', 'mpu6050', 'AD0 (Addr)', '3.3V I2C', new THREE.Vector3(10, 4, 6)));
    } else if (compId === 'cap') {
      // 1000uF Electrolytic Cap with aluminum scored vent top, white '-' band & twin leads
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(6.2, 6.2, 16, 18),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.2 })
      );
      body.position.set(0, 10.5, 0);
      const ventTop = new THREE.Mesh(
        new THREE.CylinderGeometry(5.6, 5.6, 0.6, 18),
        new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.88, roughness: 0.22 })
      );
      ventTop.position.set(0, 18.6, 0);
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 15.2, 2.0),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
      );
      stripe.position.set(0, 10.5, 5.4);
      const leadMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.15 });
      const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 4, 8), leadMat);
      l1.position.set(0, 2, -4.5);
      const l2 = l1.clone();
      l2.position.set(0, 2, 4.5);
      g.add(body, ventTop, stripe, l1, l2);
      g.add(makePinMesh('CAP_POS', 'cap', '+ Leg (V+)', '5V High-Current', new THREE.Vector3(0, 3, -5)));
      g.add(makePinMesh('CAP_NEG', 'cap', '- Stripe Leg (GND)', 'GND', new THREE.Vector3(0, 3, 5)));
    } else if (compId === 'esp32cam') {
      addBox(27, 2.4, 20, 0x0f172a, 0, 1.2, 0, { roughness: 0.48 });
      addBox(9, 7, 9, 0x1e293b, 6, 5.2, 0, { roughness: 0.35 });
      const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(3.4, 3.8, 3.5, 16),
        new THREE.MeshStandardMaterial({ color: 0x020617, metalness: 0.6, roughness: 0.25 })
      );
      lens.rotation.z = Math.PI / 2;
      lens.position.set(11.5, 5.2, 0);
      const flash = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.2, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xca8a04, emissiveIntensity: 0.45 })
      );
      flash.position.set(10.8, 6.2, 5.8);
      g.add(lens, flash);
      addSilkPlate(14, 10, 2.5, -5, 0, 'cam_lbl', 'ESP32-CAM', 'OV2640', '#0f172a', '#38bdf8');
      g.add(makePinMesh('CAM_VCC', 'esp32cam', 'CAM 5V', '5V Logic', new THREE.Vector3(-12, 3.5, -6)));
      g.add(makePinMesh('CAM_GND', 'esp32cam', 'CAM GND', 'GND', new THREE.Vector3(-12, 3.5, 6)));
    } else if (compId === 'lidar') {
      addBox(34, 4.5, 34, 0x0f172a, 0, 2.25, 0, { roughness: 0.55 });
      const turret = new THREE.Mesh(
        new THREE.CylinderGeometry(14, 14, 11, 22),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.45, roughness: 0.35 })
      );
      turret.position.set(0, 9.8, 0);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(14.3, 14.3, 3.2, 22),
        new THREE.MeshStandardMaterial({ color: 0xe11d48, emissive: 0xbe123c, emissiveIntensity: 0.5, roughness: 0.2 })
      );
      visor.position.set(0, 10.2, 0);
      g.add(turret, visor);
      addSilkPlate(20, 10, 15.5, 0, 0, 'lidar_lbl', '2D LiDAR', '360° SCAN', '#0f172a', '#fb7185');
      g.add(makePinMesh('LIDAR_VCC', 'lidar', 'LiDAR 5V', '5V High-Current', new THREE.Vector3(-15, 4, -8)));
      g.add(makePinMesh('LIDAR_GND', 'lidar', 'LiDAR GND', 'GND', new THREE.Vector3(-15, 4, 8)));
    } else if (compId === 'hcsr04') {
      addBox(8, 12, 32, 0x1d4ed8, 0, 6, 0, { roughness: 0.45 });
      const drumMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.88, roughness: 0.22 });
      [-8, 8].forEach(cz => {
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.5, 7, 16), drumMat);
        cyl.rotation.z = Math.PI / 2;
        cyl.position.set(6.5, 6.5, cz);
        g.add(cyl);
      });
      g.add(makePinMesh('US_VCC', 'hcsr04', 'Sonar VCC', '3.3V I2C', new THREE.Vector3(-4, 3, -4)));
      g.add(makePinMesh('US_GND', 'hcsr04', 'Sonar GND', 'GND', new THREE.Vector3(-4, 3, 4)));
    } else if (compId === 'oled') {
      addBox(22, 2.5, 22, 0x0284c7, 0, 1.25, 0, { roughness: 0.45 });
      addBox(18, 2.2, 14, 0x020617, 0, 3.2, 1.5, { roughness: 0.2 });
      addSilkPlate(16, 11, 4.4, 0, 1.5, 'oled_lbl', 'OLED 0.96"', '128×64 I2C', '#020617', '#38bdf8');
      g.add(makePinMesh('OLED_VCC', 'oled', 'OLED VCC', '3.3V I2C', new THREE.Vector3(-7, 3, -10)));
      g.add(makePinMesh('OLED_GND', 'oled', 'OLED GND', 'GND', new THREE.Vector3(-2.5, 3, -10)));
      g.add(makePinMesh('OLED_SCL', 'oled', 'OLED SCL', 'SCL', new THREE.Vector3(2.5, 3, -10)));
      g.add(makePinMesh('OLED_SDA', 'oled', 'OLED SDA', 'SDA', new THREE.Vector3(7, 3, -10)));
    } else if (compId === 'batt_extra') {
      addBox(70, 2.8, 38, 0x0f172a, 0, 1.4, 0, { roughness: 0.65 });
      const cGeo = new THREE.CylinderGeometry(8.2, 8.2, 60, 16);
      const cMat = new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.3, metalness: 0.2 });
      [-9.2, 9.2].forEach(cz => {
        const c = new THREE.Mesh(cGeo, cMat);
        c.rotation.z = Math.PI / 2;
        c.position.set(0, 10.5, cz);
        g.add(c);
      });
      addSilkPlate(42, 12, 19, 0, 0, 'batt2_lbl', 'AUX 2S', '18650 PACK', '#0369a1', '#fef08a');
      g.add(makePinMesh('BATT2_POS', 'batt_extra', 'Aux 7.4V +', '7.4V Batt', new THREE.Vector3(34, 6, -9)));
      g.add(makePinMesh('BATT2_GND', 'batt_extra', 'Aux GND -', 'GND', new THREE.Vector3(34, 6, 9)));
    } else if (compId === 'payload_block') {
      addBox(36, 15, 28, 0x475569, 0, 7.5, 0, { metalness: 0.72, roughness: 0.32 });
      const massVal = getComponentMassG('payload_block');
      addSilkPlate(32, 22, 15.2, 0, 0, 'pld_lbl_' + massVal, 'PAYLOAD', `${massVal}g TEST`, '#eab308', '#0f172a');
    } else if (compId === 'gyro_stabilizer') {
      addBox(32, 3.8, 32, 0x0f172a, 0, 1.9, 0, { metalness: 0.55, roughness: 0.35 });
      const gimbalRing = new THREE.Mesh(
        new THREE.TorusGeometry(13, 1.5, 10, 24),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.78, roughness: 0.25 })
      );
      gimbalRing.rotation.x = Math.PI / 2;
      gimbalRing.position.set(0, 10.5, 0);
      const rotorPivot = new THREE.Group();
      rotorPivot.position.set(0, 10.5, 0);
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 });
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 5.2, 20), wheelMat);
      const spoke = new THREE.Mesh(
        new THREE.BoxGeometry(20, 6.2, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5, roughness: 0.4 })
      );
      const capHub = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.2, 7.2, 14),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.25 })
      );
      rotorPivot.add(wheel, spoke, capHub);
      gyroRotorMesh = rotorPivot;
      g.add(gimbalRing, rotorPivot);
      addSilkPlate(18, 9, 14.4, 0, 0, 'gyro_lbl', 'GYRO CMG', 'ACTIVE TILT', '#0f172a', '#fbbf24');
      g.add(makePinMesh('GYRO_VCC', 'gyro_stabilizer', 'Gyro 5V', '5V High-Current', new THREE.Vector3(-14, 4, -8)));
      g.add(makePinMesh('GYRO_GND', 'gyro_stabilizer', 'Gyro GND', 'GND', new THREE.Vector3(-14, 4, 0)));
      g.add(makePinMesh('GYRO_PWM', 'gyro_stabilizer', 'Gyro PWM', 'PWM', new THREE.Vector3(-14, 4, 8)));
    } else if (compId === 'bno085') {
      addBox(20, 2.2, 16, 0x6d28d9, 0, 1.1, 0, { roughness: 0.42 });
      addBox(5, 1.4, 5, 0x0f172a, 1, 2.8, 0, { roughness: 0.3 });
      addBox(8, 0.8, 1.6, 0xfef08a, 4.5, 2.5, 0, { roughness: 0.35 });
      addSilkPlate(16, 12, 2.4, -1, 0, 'bno_lbl', 'BNO085', '9-DOF IMU', '#5b21b6', '#f8fafc');
      g.add(makePinMesh('BNO_VCC', 'bno085', 'BNO VCC (3.3V)', '3.3V I2C', new THREE.Vector3(-8, 3, -5.5)));
      g.add(makePinMesh('BNO_GND', 'bno085', 'BNO GND', 'GND', new THREE.Vector3(-8, 3, -1.8)));
      g.add(makePinMesh('BNO_SDA', 'bno085', 'BNO SDA', 'SDA', new THREE.Vector3(-8, 3, 1.8)));
      g.add(makePinMesh('BNO_SCL', 'bno085', 'BNO SCL', 'SCL', new THREE.Vector3(-8, 3, 5.5)));
    } else if (compId === 'tof_array') {
      addBox(8, 10, 26, 0x1e293b, 0, 5, 0, { roughness: 0.45 });
      const opticMat = new THREE.MeshStandardMaterial({ color: 0x31102f, emissive: 0x7c3aed, emissiveIntensity: 0.45, roughness: 0.2 });
      [-5.5, 5.5].forEach(cz => {
        const win = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.5, 5.2), opticMat);
        win.position.set(4.1, 5.6, cz);
        g.add(win);
      });
      addSilkPlate(8, 18, 10.2, 0, 0, 'tof_lbl', 'VL53L1X', 'ToF IR', '#0f172a', '#c4b5fd');
      g.add(makePinMesh('TOF_VCC', 'tof_array', 'ToF VCC', '3.3V I2C', new THREE.Vector3(-4, 3, -9)));
      g.add(makePinMesh('TOF_GND', 'tof_array', 'ToF GND', 'GND', new THREE.Vector3(-4, 3, -3)));
      g.add(makePinMesh('TOF_SDA', 'tof_array', 'ToF SDA', 'SDA', new THREE.Vector3(-4, 3, 3)));
      g.add(makePinMesh('TOF_SCL', 'tof_array', 'ToF SCL', 'SCL', new THREE.Vector3(-4, 3, 9)));
    } else if (compId === 'ld2450_radar') {
      addBox(14, 2.2, 35, 0x0f172a, 0, 1.1, 0, { roughness: 0.45 });
      const patchMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 });
      [-10, -3.5, 3.5, 10].forEach(pz => {
        const ant = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.6, 3.2), patchMat);
        ant.position.set(7.2, 3.6, pz);
        g.add(ant);
      });
      addSilkPlate(11, 24, 2.5, -1, 0, 'ld2450_lbl', 'LD2450', '24GHz RADAR', '#1e293b', '#facc15');
      g.add(makePinMesh('RADAR_VCC', 'ld2450_radar', 'Radar 5V', '5V Logic', new THREE.Vector3(-5.5, 3, -9)));
      g.add(makePinMesh('RADAR_GND', 'ld2450_radar', 'Radar GND', 'GND', new THREE.Vector3(-5.5, 3, -3)));
    } else if (compId === 'gps_neo') {
      addBox(26, 2.4, 26, 0x1d4ed8, 0, 1.2, 0, { roughness: 0.45 });
      addBox(20, 4.5, 20, 0xd6d3d1, 0, 4.6, 0, { roughness: 0.35 });
      const feedPin = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 1.2, 12),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.15 })
      );
      feedPin.position.set(0, 7.1, 0);
      g.add(feedPin);
      addSilkPlate(16, 12, 7.1, 0, 0, 'gps_lbl', 'NEO-M8N', 'GPS+MAG', '#d6d3d1', '#0f172a');
      g.add(makePinMesh('GPS_VCC', 'gps_neo', 'GPS VCC', '5V Logic', new THREE.Vector3(-11, 3, -5)));
      g.add(makePinMesh('GPS_GND', 'gps_neo', 'GPS GND', 'GND', new THREE.Vector3(-11, 3, 5)));
    } else if (compId === 'ina219') {
      addBox(20, 2.2, 18, 0x0284c7, 0, 1.1, 0, { roughness: 0.45 });
      addBox(6, 2.2, 4, 0x0f172a, 1.5, 3.1, 0, { roughness: 0.35 });
      addBox(6, 4.2, 8, 0x16a34a, 6, 4.2, 0, { roughness: 0.5 });
      addSilkPlate(11, 14, 2.4, -3.5, 0, 'ina_lbl', 'INA219', 'I2C PWR', '#0369a1', '#f8fafc');
      g.add(makePinMesh('INA_VCC', 'ina219', 'INA VCC', '3.3V I2C', new THREE.Vector3(-8, 3, -6)));
      g.add(makePinMesh('INA_GND', 'ina219', 'INA GND', 'GND', new THREE.Vector3(-8, 3, -2)));
      g.add(makePinMesh('INA_SDA', 'ina219', 'INA SDA', 'SDA', new THREE.Vector3(-8, 3, 2)));
      g.add(makePinMesh('INA_SCL', 'ina219', 'INA SCL', 'SCL', new THREE.Vector3(-8, 3, 6)));
    } else if (compId === 'buzzer_led') {
      addBox(18, 2.2, 18, 0x0f172a, 0, 1.1, 0, { roughness: 0.48 });
      const buzCyl = new THREE.Mesh(
        new THREE.CylinderGeometry(5.2, 5.2, 6.8, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
      );
      buzCyl.position.set(-2.5, 5.6, -2.5);
      beaconLedMat = new THREE.MeshStandardMaterial({
        color: 0x34d399,
        emissive: 0x10b981,
        emissiveIntensity: 0.8,
        roughness: 0.18
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 12), beaconLedMat);
      dome.position.set(4.2, 5.2, 4.2);
      g.add(buzCyl, dome);
      g.add(makePinMesh('BUZ_VCC', 'buzzer_led', 'Status 5V', '5V Logic', new THREE.Vector3(-7, 3, 6)));
      g.add(makePinMesh('BUZ_GND', 'buzzer_led', 'Status GND', 'GND', new THREE.Vector3(7, 3, -6)));
    } else if (compId === 'dual_ubec') {
      addBox(32, 2.4, 20, 0x064e3b, 0, 1.2, 0, { roughness: 0.45 });
      addBox(18, 6.5, 14, 0x0284c7, 0, 5.4, 0, { metalness: 0.65, roughness: 0.25 });
      addSilkPlate(20, 14, 8.9, 0, 0, 'ubec2_lbl', 'UBEC #2', '8A RAIL', '#0f172a', '#34d399');
      g.add(makePinMesh('UBEC2_IN', 'dual_ubec', '7.4V Batt In', '7.4V Batt', new THREE.Vector3(-13, 3, -6)));
      g.add(makePinMesh('UBEC2_GND', 'dual_ubec', 'Rail GND', 'GND', new THREE.Vector3(0, 3, 8)));
      g.add(makePinMesh('UBEC2_OUT', 'dual_ubec', 'Aux 5V/6V 8A Out', '5V High-Current', new THREE.Vector3(13, 3, -6)));
    } else if (compId === 'stereo_depth') {
      addBox(12, 9.5, 42, 0x0f172a, 0, 4.8, 0, { metalness: 0.5, roughness: 0.35 });
      const lensMat = new THREE.MeshStandardMaterial({ color: 0x020617, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.15 });
      [-14, 14].forEach(cz => {
        const lens = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 3.5, 16), lensMat);
        lens.rotation.z = Math.PI / 2;
        lens.position.set(6.8, 5.0, cz);
        g.add(lens);
      });
      const rgbCam = new THREE.Mesh(new THREE.BoxGeometry(2.5, 4.2, 4.2), lensMat);
      rgbCam.position.set(6.4, 5.0, 0);
      g.add(rgbCam);
      addSilkPlate(10, 26, 9.8, 0, 0, 'stereo_lbl', 'OAK-D', 'STEREO', '#0c4a6e', '#7dd3fc');
      g.add(makePinMesh('STEREO_VCC', 'stereo_depth', 'Stereo 5V', '5V High-Current', new THREE.Vector3(-4.5, 3, -10)));
      g.add(makePinMesh('STEREO_GND', 'stereo_depth', 'Stereo GND', 'GND', new THREE.Vector3(-4.5, 3, 10)));
    } else if (compId === 'elrs_rx') {
      addBox(22, 2.2, 16, 0x1e1b4b, 0, 1.1, 0, { roughness: 0.45 });
      addBox(12, 2.5, 10, 0x312e81, 0, 3.3, 0, { roughness: 0.35 });
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 18, 10),
        new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.6, roughness: 0.3 })
      );
      ant.position.set(-8, 10, -5);
      g.add(ant);
      addSilkPlate(16, 12, 4.8, 0, 0, 'elrs_lbl', 'ELRS', 'CRSF 2.4', '#1e1b4b', '#c7d2fe');
      g.add(makePinMesh('ELRS_VCC', 'elrs_rx', 'ELRS 5V', '5V Logic', new THREE.Vector3(8, 3, -5)));
      g.add(makePinMesh('ELRS_GND', 'elrs_rx', 'ELRS GND', 'GND', new THREE.Vector3(8, 3, 5)));
    } else if (compId === 'foot_fsr_hub') {
      addBox(24, 2.4, 18, 0x065f46, 0, 1.2, 0, { roughness: 0.45 });
      [-6, -2, 2, 6].forEach(cz => {
        addBox(5, 3.2, 2.8, 0x0f172a, 6, 3.6, cz, { roughness: 0.4 });
      });
      addSilkPlate(13, 15, 2.6, -4, 0, 'fsr_lbl', '4x FSR', 'GRIP HUB', '#064e3b', '#6ee7b7');
      g.add(makePinMesh('FSR_VCC', 'foot_fsr_hub', 'FSR 3.3V', '3.3V I2C', new THREE.Vector3(-9, 3, -5)));
      g.add(makePinMesh('FSR_GND', 'foot_fsr_hub', 'FSR GND', 'GND', new THREE.Vector3(-9, 3, 5)));
    } else if (compId === 'as5600_hub') {
      addBox(22, 2.2, 18, 0x134e4a, 0, 1.1, 0, { roughness: 0.45 });
      const ringMag = new THREE.Mesh(
        new THREE.CylinderGeometry(5.5, 5.5, 2.6, 16),
        new THREE.MeshStandardMaterial({ color: 0x2dd4bf, metalness: 0.75, roughness: 0.2 })
      );
      ringMag.position.set(2, 3.4, 0);
      g.add(ringMag);
      addSilkPlate(12, 14, 2.5, -4, 0, 'enc_lbl', 'AS5600', '12-BIT', '#0f766e', '#ccfbf1');
      g.add(makePinMesh('ENC_VCC', 'as5600_hub', 'ENC 3.3V', '3.3V I2C', new THREE.Vector3(-8.5, 3, -6)));
      g.add(makePinMesh('ENC_GND', 'as5600_hub', 'ENC GND', 'GND', new THREE.Vector3(-8.5, 3, -2)));
      g.add(makePinMesh('ENC_SDA', 'as5600_hub', 'ENC SDA', 'SDA', new THREE.Vector3(-8.5, 3, 2)));
      g.add(makePinMesh('ENC_SCL', 'as5600_hub', 'ENC SCL', 'SCL', new THREE.Vector3(-8.5, 3, 6)));
    } else if (compId === 'pca9548a') {
      addBox(20, 2.2, 16, 0x581c87, 0, 1.1, 0, { roughness: 0.45 });
      addBox(8, 1.8, 8, 0x0f172a, 1.5, 2.8, 0, { roughness: 0.35 });
      addSilkPlate(14, 12, 2.5, -1, 0, 'mux_lbl', 'PCA9548', 'I2C MUX', '#4c1d95', '#e9d5ff');
      g.add(makePinMesh('MUX_VCC', 'pca9548a', 'MUX 3.3V', '3.3V I2C', new THREE.Vector3(-8, 3, -5.5)));
      g.add(makePinMesh('MUX_GND', 'pca9548a', 'MUX GND', 'GND', new THREE.Vector3(-8, 3, -1.8)));
      g.add(makePinMesh('MUX_SDA', 'pca9548a', 'MUX SDA', 'SDA', new THREE.Vector3(-8, 3, 1.8)));
      g.add(makePinMesh('MUX_SCL', 'pca9548a', 'MUX SCL', 'SCL', new THREE.Vector3(-8, 3, 5.5)));
    }
    return g;
  }

  function applyWireVisibility() {
    const f = state.wireFilter;
    wireMeshes.forEach(m => {
      const cat = m.userData.category;
      if (f === 'none') m.visible = false;
      else if (f === 'all') m.visible = true;
      else m.visible = cat === f;

      const isHl = state.hoveredWireId && (m.userData.wireId === state.hoveredWireId);
      if (m.material && m.material.emissive) {
        m.material.emissive.setHex(isHl ? 0x38bdf8 : 0x000000);
        m.material.emissiveIntensity = isHl ? 0.55 : 0;
      }
    });
  }

  function rebuildWires3D() {
    while (wiresGroup.children.length) wiresGroup.remove(wiresGroup.children[0]);
    wireMeshes = [];
    chassisGroup.updateMatrixWorld(true);

    const getLocalToChassis = (mesh) => {
      const worldPos = new THREE.Vector3();
      mesh.getWorldPosition(worldPos);
      return chassisGroup.worldToLocal(worldPos.clone());
    };

    const topSurfaceY = state.frame.deckSpacing / 2 + 3.6;
    const botSurfaceY = -state.frame.deckSpacing / 2 + 3.6;
    const halfW = state.frame.width / 2;
    let maxY = 0;

    for (const w of state.wires) {
      const ma = pinWorldMap[w.a];
      const mb = pinWorldMap[w.b];
      if (!ma || !mb) continue;

      const meta = classifyWireMeta(w.a, w.b, ma.userData.domain, mb.userData.domain);
      const p1 = getLocalToChassis(ma);
      const p2 = getLocalToChassis(mb);

      const y1Deck = p1.y >= 0 ? topSurfaceY : botSurfaceY;
      const y2Deck = p2.y >= 0 ? topSurfaceY : botSurfaceY;

      // Perimeter cable channel outside central 18650 battery/PCB zone
      const channelZ = meta.side * (halfW - 4.5 - meta.lane * 1.4);
      const pts = [
        p1,
        new THREE.Vector3(p1.x, y1Deck + 2.2, p1.z),
        new THREE.Vector3(p1.x, y1Deck + 1.5, channelZ),
        new THREE.Vector3(p2.x, y2Deck + 1.5, channelZ),
        new THREE.Vector3(p2.x, y2Deck + 2.2, p2.z),
        p2
      ];
      pts.forEach(pt => { if (pt.y > maxY) maxY = pt.y; });

      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.25);
      const tubeGeo = new THREE.TubeGeometry(curve, 28, meta.radius, 8, false);
      const mesh = new THREE.Mesh(
        tubeGeo,
        new THREE.MeshStandardMaterial({ color: meta.color, roughness: 0.42, metalness: 0.15 })
      );
      mesh.userData = {
        type: 'wire',
        wireId: w.id,
        a: w.a,
        b: w.b,
        category: meta.category,
        railName: meta.railName,
        awg: meta.awg
      };
      wiresGroup.add(mesh);
      wireMeshes.push(mesh);
    }

    // 12 Servo Harnesses: flat 3-wire ribbon (Orange PWM, Red +5V, Brown GND) hugging underside of bottom deck
    if (state.servoHarnessWired && pinWorldMap.PCA_CH) {
      const start = getLocalToChassis(pinWorldMap.PCA_CH);
      const underY = -state.frame.deckSpacing / 2 - 2.4;
      const halfL = state.frame.length / 2 - 14;
      const hipEdgeZ = state.frame.width / 2 + 2;
      const targets = [
        { x: halfL, z: -hipEdgeZ },
        { x: halfL, z: hipEdgeZ },
        { x: -halfL, z: -hipEdgeZ },
        { x: -halfL, z: hipEdgeZ }
      ];
      const ribbonCols = [
        { col: 0xf97316, dz: -1.6 }, // Orange PWM
        { col: 0xef4444, dz: 0.0 },  // Red +5V
        { col: 0x78350f, dz: 1.6 }   // Brown GND
      ];
      targets.forEach((t, idx) => {
        ribbonCols.forEach(rc => {
          const pts = [
            start,
            new THREE.Vector3(start.x, underY, start.z + rc.dz),
            new THREE.Vector3(t.x, underY, start.z + rc.dz),
            new THREE.Vector3(t.x, -1.5, t.z + rc.dz)
          ];
          const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
          const mesh = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 20, 0.72, 6, false),
            new THREE.MeshStandardMaterial({ color: rc.col, roughness: 0.45 })
          );
          mesh.userData = {
            type: 'wire',
            wireId: `harness_${idx}_${rc.col}`,
            a: 'PCA_CH',
            b: `LEG_${idx}`,
            category: 'servos',
            railName: '3-Wire Servo Ribbon (PWM/+5V/GND)',
            awg: '26 AWG Ribbon'
          };
          wiresGroup.add(mesh);
          wireMeshes.push(mesh);
        });
      });
    }

    state.maxWireLocalY = Number(maxY.toFixed(1));
    applyWireVisibility();
  }

  function rebuildRobotGeometry() {
    let structGrp = chassisGroup.getObjectByName('__struct');
    if (structGrp) chassisGroup.remove(structGrp);
    structGrp = new THREE.Group();
    structGrp.name = '__struct';
    chassisGroup.add(structGrp);

    while (slotsGroup.children.length) slotsGroup.remove(slotsGroup.children[0]);
    while (componentsGroup.children.length) componentsGroup.remove(componentsGroup.children[0]);
    while (legsGroup.children.length) legsGroup.remove(legsGroup.children[0]);

    pinMeshes = [];
    slotMeshes = [];
    jumperMeshes = [];
    legHandles = [];
    ledMaterials = {};
    pinWorldMap = {};
    plateMaterials = [];
    gyroRotorMesh = null;
    beaconLedMat = null;

    const { length, width, deckSpacing, material, l1, l2, hipOffset, servoId } = state.frame;
    const matMeta = MATERIALS[material];
    const srvMeta = SERVO_CLASSES[servoId];

    const plateMat = new THREE.MeshStandardMaterial({
      color: matMeta.color,
      roughness: 0.55,
      metalness: 0.25,
      transparent: state.ghostFrame,
      opacity: state.ghostFrame ? 0.25 : 1.0
    });
    plateMaterials.push(plateMat);

    const topPlate = new THREE.Mesh(new THREE.BoxGeometry(length, 3, width), plateMat);
    topPlate.position.y = deckSpacing / 2;
    const botPlate = new THREE.Mesh(new THREE.BoxGeometry(length, 3, width), plateMat);
    botPlate.position.y = -deckSpacing / 2;
    structGrp.add(topPlate, botPlate);

    const postGeo = new THREE.CylinderGeometry(2.5, 2.5, deckSpacing, 10);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
    [
      [length / 2 - 8, -width / 2 + 8],
      [length / 2 - 8, width / 2 - 8],
      [-length / 2 + 8, -width / 2 + 8],
      [-length / 2 + 8, width / 2 - 8]
    ].forEach(([px, pz]) => {
      const p = new THREE.Mesh(postGeo, postMat);
      p.position.set(px, 0, pz);
      structGrp.add(p);
    });

    const nose = new THREE.Mesh(
      new THREE.BoxGeometry(4, 5, width * 0.48),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })
    );
    nose.position.set(length / 2 + 1, deckSpacing / 2, 0);
    structGrp.add(nose);

    SLOTS.forEach(sl => {
      const pos = getSlotLocalPos(sl.id);
      const occId = getSlotOccupant(sl.id);
      const isSelectedOcc = occId === state.selectedCompId;
      const padColor = isSelectedOcc ? 0x10b981 : occId ? 0xf59e0b : 0x38bdf8;
      const padOpacity = state.mode === 'layout' ? (isSelectedOcc ? 0.55 : occId ? 0.38 : 0.42) : 0.0;
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(26, 1.5, 20),
        new THREE.MeshStandardMaterial({
          color: padColor,
          transparent: true,
          opacity: padOpacity,
          visible: state.mode === 'layout'
        })
      );
      pad.position.set(pos.x, pos.y + (pos.upsideDown ? -0.5 : 0.5), pos.z);
      pad.userData = { type: 'slot', slotId: sl.id, label: sl.label, occId };
      slotsGroup.add(pad);
      slotMeshes.push(pad);
    });

    for (const [compId, pl] of Object.entries(state.placements)) {
      if (!pl || !pl.slotId) continue;
      const pos = getSlotLocalPos(pl.slotId);
      const compGrp = buildComponentMesh(compId);
      compGrp.position.set(pos.x, pos.y, pos.z);
      compGrp.rotation.y = ((pl.rotDeg || 0) * Math.PI) / 180;
      if (pos.upsideDown) compGrp.rotation.x = Math.PI;
      if (state.mode === 'layout' && compId === state.selectedCompId) {
        const box = new THREE.Box3().setFromObject(compGrp);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        compGrp.worldToLocal(center);
        const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x + 5, size.y + 5, size.z + 5));
        const selWire = new THREE.LineSegments(
          selGeo,
          new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 })
        );
        selWire.position.copy(center);
        compGrp.add(selWire);
      }
      componentsGroup.add(compGrp);
    }

    // 4 Articulated 3-DOF Legs with Flush Hip-to-Thigh Servo Hub Bridges
    const hipX = length / 2 - 14;
    const hipZ = width / 2;
    const defs = [
      { id: 'FL', sx: 1, sz: -1, phaseOff: 0.0 },
      { id: 'FR', sx: 1, sz: 1, phaseOff: 0.5 },
      { id: 'RL', sx: -1, sz: -1, phaseOff: 0.5 },
      { id: 'RR', sx: -1, sz: 1, phaseOff: 0.0 }
    ];

    const srvMat = new THREE.MeshStandardMaterial({ color: srvMeta.color, roughness: 0.4, metalness: 0.25 });
    const linkMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
    const footMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.5 });

    defs.forEach(d => {
      const hipMount = new THREE.Mesh(new THREE.BoxGeometry(16 * srvMeta.scale, 14 * srvMeta.scale, 12 * srvMeta.scale), srvMat);
      hipMount.position.set(d.sx * hipX, 0, d.sz * (hipZ + 4));
      structGrp.add(hipMount);

      // Flush coxa arm bridging hipMount directly to shoulder servo hub pivot
      const bridgeLen = Math.max(8, hipOffset - 2);
      const coxaArm = new THREE.Mesh(
        new THREE.BoxGeometry(10 * srvMeta.scale, 8 * srvMeta.scale, bridgeLen),
        linkMat
      );
      coxaArm.position.set(d.sx * hipX, 0, d.sz * (hipZ + bridgeLen / 2));
      structGrp.add(coxaArm);

      const shoulderPivot = new THREE.Group();
      const shoulderHub = new THREE.Mesh(new THREE.CylinderGeometry(6 * srvMeta.scale, 6 * srvMeta.scale, 10 * srvMeta.scale, 14), srvMat);
      shoulderHub.rotation.x = Math.PI / 2;
      const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(8 * srvMeta.scale, l1, 8 * srvMeta.scale), linkMat);
      thighMesh.position.y = -l1 / 2;

      const shinGroup = new THREE.Group();
      const kneeHousing = new THREE.Mesh(new THREE.BoxGeometry(12 * srvMeta.scale, 11 * srvMeta.scale, 10 * srvMeta.scale), srvMat);
      const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(6 * srvMeta.scale, l2, 6 * srvMeta.scale), linkMat);
      shinMesh.position.y = -l2 / 2;
      const footMesh = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10), footMat);
      footMesh.position.y = -l2;

      shoulderPivot.add(shoulderHub, thighMesh);
      shinGroup.add(kneeHousing, shinMesh, footMesh);
      legsGroup.add(shoulderPivot, shinGroup);

      legHandles.push({
        ...d,
        shoulderPivot,
        shinGroup,
        footMesh,
        localHip: new THREE.Vector3(d.sx * hipX, 0, d.sz * (hipZ + hipOffset))
      });
    });

    rebuildWires3D();
    updateComAndSupportVisuals();
    applyWireFeedbackVisuals();
    syncPhysicsChassis();
    if (state.walk.terrain === 'obstacles') rebuildTerrain3D();
  }

  function rebuildImportedCircuit3D(circuitData, sig) {
    while (importedCircuitRoot.children.length) importedCircuitRoot.remove(importedCircuitRoot.children[0]);
    const texFactory = (title, bgCol, fgCol) => {
      const m = makeSilkscreenMaterial(title, '', bgCol || '#0b1220', fgCol || '#e2e8f0');
      return m ? m.map : null;
    };
    const res = buildImportedCircuit3D(THREE, circuitData || {}, texFactory);
    importedCircuitRoot.add(res.group);
    const comps = (circuitData && circuitData.components) || [];
    importedCircuitMeta = {
      ...importedCircuitMeta,
      signature: sig || '',
      componentCount: res.componentCount,
      wireCount: res.wireCount,
      types: comps.map(c => c.type),
      handles: res.handles
    };
  }

  function updateComAndSupportVisuals() {
    const info = computeMassAndCom();
    const comLocal = new THREE.Vector3(info.comX, info.comY, info.comZ);
    chassisGroup.updateMatrixWorld(true);
    const comWorld = chassisGroup.localToWorld(comLocal.clone());
    comGroup.position.copy(comWorld);
    comRing.lookAt(camera.position);

    const floorY = getTerrainHeight(comWorld.x, comWorld.z);
    plumbLine.geometry.setFromPoints([
      comWorld,
      new THREE.Vector3(comWorld.x, floorY + 0.8, comWorld.z)
    ]);
    plumbLine.computeLineDistances();
    comFloorDot.position.set(comWorld.x, floorY + 1.0, comWorld.z);

    // Support polygon connecting grounded feet (4 in Stand, 3 in Creep, 2 in Trot)
    const polyPts = groundedFeetWorld.length >= 2
      ? groundedFeetWorld.map(p => new THREE.Vector3(p.x, getTerrainHeight(p.x, p.z) + 1.1, p.z))
      : [
          new THREE.Vector3(info.effXHalf, 1, -info.effZHalf),
          new THREE.Vector3(info.effXHalf, 1, info.effZHalf),
          new THREE.Vector3(-info.effXHalf, 1, info.effZHalf),
          new THREE.Vector3(-info.effXHalf, 1, -info.effZHalf)
        ];
    supportOutline.geometry.setFromPoints(polyPts);

    const safe = info.marginMm >= 0;
    const statusCol = safe ? 0xfbbf24 : 0xfb7185;
    comSphereMat.color.setHex(statusCol);
    comRingMat.color.setHex(safe ? 0xfde68a : 0xfb7185);
    comFloorDotMat.color.setHex(safe ? 0x34d399 : 0xfb7185);
    supportOutlineMat.color.setHex(safe ? 0x34d399 : 0xfb7185);

    cogBadgeEl.textContent = `CoG: X ${comWorld.x >= 0 ? '+' : ''}${comWorld.x.toFixed(1)}mm, Y ${comWorld.y >= 0 ? '+' : ''}${comWorld.y.toFixed(1)}mm, Z ${comWorld.z >= 0 ? '+' : ''}${comWorld.z.toFixed(1)}mm | Margin: ${info.marginMm >= 0 ? '+' : ''}${info.marginMm.toFixed(0)}mm (${safe ? 'SAFE' : 'TIPPING'})`;
    cogBadgeEl.className = `pointer-events-none absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border font-mono text-[10px] z-10 ${safe ? 'border-lab-border text-lab-amber' : 'border-lab-rose text-lab-rose'}`;

    document.getElementById('sbHudMass').textContent = info.totalMass + 'g';
    const loadEl = document.getElementById('sbHudLoad');
    loadEl.textContent = info.peakLoadPct + '%';
    loadEl.className = info.peakLoadPct > 100 ? 'text-lab-rose' : 'text-lab-emerald';
    const pldEl = document.getElementById('sbHudPayload');
    if (pldEl) {
      const pld = computePayloadMetrics(info);
      const net = pld.trot.netSafeG;
      pldEl.textContent = `${net >= 0 ? '+' : ''}${net}g`;
      pldEl.className = net > 0 ? 'text-lab-emerald' : pld.trot.netStallG > 0 ? 'text-lab-amber' : 'text-lab-rose';
    }
    document.getElementById('sbHudDist').textContent = state.walk.distanceCm.toFixed(1) + ' cm';

    const wDistEl = document.getElementById('sbWalkDistOut');
    if (wDistEl) wDistEl.textContent = state.walk.distanceCm.toFixed(1) + 'cm';
    const wLoadEl = document.getElementById('sbWalkLoadOut');
    if (wLoadEl) {
      wLoadEl.textContent = info.peakLoadPct + '%';
      wLoadEl.className = info.peakLoadPct > 100 ? 'text-lab-rose' : 'text-lab-emerald';
    }
    const wMarginEl = document.getElementById('sbWalkMarginOut');
    if (wMarginEl) {
      wMarginEl.textContent = (info.marginMm >= 0 ? '+' : '') + info.marginMm.toFixed(0) + 'mm';
      wMarginEl.className = info.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald';
    }
    const wStatusEl = document.getElementById('sbWalkStatusOut');
    if (wStatusEl) {
      const ws = state.walk.status;
      const disp = ws === 'WALKING' && state.walk.blockedTimer > 0
        ? 'BLOCKED'
        : ws === 'WALKING' && state.walk.gait === 'rearup' && state.walk.controlMode === 'auto' && !state.walk.sensorData.hasVision
          ? 'NO VISION'
          : ws;
      wStatusEl.textContent = disp;
      wStatusEl.className = disp === 'WALKING'
        ? 'text-lab-emerald'
        : disp === 'RECOVERING'
          ? 'text-sky-300'
          : (disp === 'NO VISION' ? 'text-lab-amber' : (disp === 'READY' ? 'text-lab-accent' : 'text-lab-rose'));
    }
    const sHudEl = document.getElementById('sbSensorHudText');
    if (sHudEl && state.walk.sensorData) {
      sHudEl.textContent = state.walk.sensorData.statusText;
      sHudEl.className = state.walk.sensorData.hasVision ? 'font-mono text-[10px] text-emerald-300' : 'font-mono text-[10px] text-amber-300';
    }
    const yawSlider = document.getElementById('sbYaw');
    const yawVal = document.getElementById('sbYawVal');
    if (yawSlider && document.activeElement !== yawSlider) {
      yawSlider.value = String(Math.round(state.walk.yawDeg));
    }
    if (yawVal) {
      yawVal.textContent = `${Math.round(state.walk.yawDeg)}°`;
    }
    const gyroEl = document.getElementById('sbGyroTiltOut');
    if (gyroEl) {
      const rDeg = (state.walk.simRollRad * 180) / Math.PI;
      const pDeg = (state.walk.simPitchRad * 180) / Math.PI;
      const stabTag = state.walk.gyroActive
        ? `GYRO ON (${(state.walk.gyroTorqueNm || 0).toFixed(2)}Nm)`
        : info.hasBno085
          ? 'BNO085 9-DOF'
          : !info.mpuWarning
            ? 'MPU6050 IMU'
            : 'NO IMU';
      let pwrTag = '';
      if (info.hasIna219 || state.walk.ubecSag) {
        const dynA = state.walk.estBusCurrentA || (state.walk.status === 'WALKING' ? 1.25 : 0.22);
        const volt = state.walk.ubecSag ? 4.3 : (state.ubecVolt || 5.0);
        pwrTag = ` · ${state.walk.ubecSag ? '⚠' : ''}${dynA.toFixed(1)}A/${(dynA * volt).toFixed(0)}W`;
      }
      const slipTag = state.walk.slopeSlipFrac > 0.05 ? ` · SLIP ${Math.round(state.walk.slopeSlipFrac * 100)}%` : '';
      gyroEl.textContent = `R:${rDeg >= 0 ? '+' : ''}${rDeg.toFixed(0)}° P:${pDeg >= 0 ? '+' : ''}${pDeg.toFixed(0)}° · ${stabTag}${pwrTag}${slipTag}`;
      gyroEl.className = `col-span-2 pt-1 border-t border-lab-border/60 font-mono text-[10px] truncate ${state.walk.ubecSag ? 'text-lab-rose' : state.walk.gyroActive ? 'text-sky-300' : !info.mpuWarning ? 'text-lab-muted' : 'text-lab-amber'}`;
    }
  }

  let lastRadarDrawMs = 0;
  function computeSimulatedSensors(mech) {
    const lidarPl = state.placements.lidar;
    const sonarPl = state.placements.hcsr04;
    const camPl = state.placements.esp32cam;
    const tofPl = state.placements.tof_array;
    const stereoPl = state.placements.stereo_depth;
    const radarPl = state.placements.ld2450_radar;
    const hasLidar = Boolean(lidarPl && lidarPl.slotId);
    const hasSonar = Boolean(sonarPl && sonarPl.slotId);
    const hasCam = Boolean(camPl && camPl.slotId);
    const hasTof = Boolean(tofPl && tofPl.slotId);
    const hasStereo = Boolean(stereoPl && stereoPl.slotId);
    const hasRadar = Boolean(radarPl && radarPl.slotId);
    const hasImu = !mech.mpuWarning;
    const hasVision = hasLidar || hasSonar || hasCam || hasTof || hasStereo || hasRadar;

    let acc = 0;
    if (hasVision) {
      let best = 0;
      if (hasStereo) {
        const sl = SLOT_MAP[stereoPl.slotId];
        best = Math.max(best, sl && (sl.id.includes('front') || sl.deck === 'top') ? 96 : 64);
      }
      if (hasLidar) {
        const sl = SLOT_MAP[lidarPl.slotId];
        best = Math.max(best, sl && sl.deck === 'top' ? 95 : 52);
      }
      if (hasTof) {
        const sl = SLOT_MAP[tofPl.slotId];
        best = Math.max(best, sl && (sl.id === 'top_front' || sl.id === 'belly_front' || sl.id === 'bot_front') ? 92 : 60);
      }
      if (hasCam) {
        const sl = SLOT_MAP[camPl.slotId];
        best = Math.max(best, sl && (sl.id === 'top_front' || sl.id === 'belly_front' || sl.id === 'bot_front') ? 88 : 56);
      }
      if (hasRadar) {
        const sl = SLOT_MAP[radarPl.slotId];
        best = Math.max(best, sl && sl.id.includes('front') ? 86 : 62);
      }
      if (hasSonar) {
        const sl = SLOT_MAP[sonarPl.slotId];
        best = Math.max(best, sl && (sl.id === 'top_front' || sl.id === 'belly_front' || sl.id === 'bot_front') ? 80 : 50);
      }
      const multiBonus = ((hasStereo ? 1 : 0) + (hasLidar ? 1 : 0) + (hasTof ? 1 : 0) + (hasCam ? 1 : 0) + (hasRadar ? 1 : 0) + (hasSonar ? 1 : 0) - 1) * 4;
      const imuBonus = hasImu ? (mech.hasBno085 ? 6 : 3) : -18;
      const gpsBonus = mech.hasGps ? 2 : 0;
      const muxBonus = mech.hasI2cMux ? 3 : 0;
      acc = Math.min(99, Math.max(35, best + multiBonus + imuBonus + gpsBonus + muxBonus));
    }

    const yawRad = (state.walk.yawDeg * Math.PI) / 180;
    const rays = [];
    let frontDistMm = 240;
    let frontObsH = 0;
    let leftObsDistMm = 240;
    let corridorObsDistMm = 240;
    let rightObsDistMm = 240;
    const climbLimitMm = 21;
    const robotBaseY = getTerrainHeight(0, 0);

    if (hasVision) {
      const angles = hasLidar
        ? Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2)
        : hasStereo
          ? [-0.68, -0.44, -0.22, 0, 0.22, 0.44, 0.68]
          : [-0.68, -0.44, -0.20, 0, 0.20, 0.44, 0.68];
      const maxRange = hasLidar ? 240 : hasStereo ? 220 : 185;
      leftObsDistMm = maxRange;
      corridorObsDistMm = maxRange;
      rightObsDistMm = maxRange;
      const originY = Math.max(18, state.walk.yMm * 0.55);
      const hitThresh = state.walk.terrain === 'bumpy' ? 11 : 6;
      const legHalfW = state.frame.width * 0.5 + state.frame.hipOffset + 6;

      for (let i = 0; i < angles.length; i++) {
        const ang = angles[i];
        const cosA = Math.cos(ang - yawRad);
        const sinA = Math.sin(ang - yawRad);
        let hitDist = maxRange;
        let hitH = 0;
        let hit = false;
        let hitIsDrop = false;
        for (let d = 55; d <= maxRange; d += 8) {
          const rx = cosA * d;
          const rz = sinA * d;
          const h = getTerrainHeight(rx, rz);
          if (h > robotBaseY + hitThresh || h < robotBaseY - 24) {
            hit = true;
            hitDist = d;
            hitH = h;
            hitIsDrop = h < robotBaseY - 24;
            break;
          }
        }
        rays.push({
          angleRad: ang,
          hit,
          distMm: hitDist,
          obsH: hitH,
          endX: cosA * hitDist,
          endY: hit ? (hitIsDrop ? Math.max(-18, hitH) : Math.max(8, hitH)) : originY,
          endZ: sinA * hitDist
        });
        const normAng = Math.atan2(Math.sin(ang), Math.cos(ang));
        const isUnclimbable = hit && (hitIsDrop || (hitH - robotBaseY) > climbLimitMm);
        if (isUnclimbable) {
          const fwdMm = Math.cos(normAng) * hitDist;
          const latMm = Math.sin(normAng) * hitDist;
          if (fwdMm > 20 && fwdMm < 160 && Math.abs(latMm) <= legHalfW && hitDist < corridorObsDistMm) {
            corridorObsDistMm = hitDist;
          }
          if (fwdMm > 15 && Math.abs(normAng) <= 1.05) {
            if (latMm < -12 && hitDist < leftObsDistMm) leftObsDistMm = hitDist;
            if (latMm > 12 && hitDist < rightObsDistMm) rightObsDistMm = hitDist;
          }
        }
        if (hit && Math.abs(normAng) <= 0.65) {
          if (hitDist < frontDistMm) frontDistMm = hitDist;
          if (!hitIsDrop && hitDist <= 145 && hitH > frontObsH) frontObsH = hitH;
        }
      }
    }

    let autoLiftMm = state.walk.stepLiftMm;
    if (hasVision && frontObsH > 0) {
      const estScale = acc >= 85 ? 1.0 : acc >= 60 ? 0.85 : 0.68;
      autoLiftMm = Math.min(36, Math.max(state.walk.stepLiftMm, Math.round(frontObsH * estScale + 8)));
    }

    const activeNames = [hasStereo ? 'OAK-D' : '', hasLidar ? 'LiDAR' : '', hasTof ? 'ToF' : '', hasCam ? 'CAM' : '', hasRadar ? 'LD2450' : '', hasSonar ? 'Sonar' : ''].filter(Boolean);
    const turnTag = Math.abs(state.walk.yawDeg) > 4
      ? ` · Turn ${state.walk.yawDeg > 0 ? 'L' : 'R'} ${Math.abs(Math.round(state.walk.yawDeg))}°`
      : '';
    const statusText = !hasVision
      ? `No Vision Sensors (Blind · Manual / Step-Blind)${turnTag}`
      : `${activeNames.join('+')} · ${acc}% Acc${frontObsH > 0 ? ` · Obs @ ${Math.round(frontDistMm)}mm (${Math.round(frontObsH)}mm)` : ' · Clear'}${turnTag}`;

    const out = {
      hasStereo,
      hasLidar,
      hasSonar,
      hasCam,
      hasTof,
      hasRadar,
      hasImu,
      hasVision,
      accuracyPct: acc,
      frontDistMm: Math.round(frontDistMm),
      frontObsH: Math.round(frontObsH),
      leftObsDistMm: Math.round(leftObsDistMm),
      centerObsDistMm: Math.round(corridorObsDistMm),
      rightObsDistMm: Math.round(rightObsDistMm),
      autoLiftMm,
      rays,
      statusText
    };
    state.walk.sensorData = out;
    return out;
  }

  function drawSensorRadar2D(sData) {
    const cv = document.getElementById('sbSensorCanvas');
    if (!cv) return;
    const now = performance.now();
    if (now - lastRadarDrawMs < 65) return;
    lastRadarDrawMs = now;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.62;
    const scale = 0.22;

    // Range rings
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.lineWidth = 1;
    [100, 200].forEach(rMm => {
      ctx.beginPath();
      ctx.arc(cx, cy, rMm * scale, 0, Math.PI * 2);
      ctx.stroke();
    });

    if (sData.hasVision && sData.rays.length) {
      sData.rays.forEach(r => {
        const px = cx + r.endZ * scale;
        const py = cy - r.endX * scale;
        ctx.strokeStyle = r.hit ? 'rgba(251,113,133,0.85)' : 'rgba(52,211,153,0.45)';
        ctx.lineWidth = r.hit ? 1.5 : 1;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(px, py);
        ctx.stroke();
        if (r.hit) {
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else {
      ctx.fillStyle = 'rgba(251,191,36,0.75)';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('BLIND (NO VISION SENSOR)', cx, 16);
    }

    // Robot silhouette (+X points UP)
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(cx - 8, cy - 11, 16, 22);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(cx - 4, cy - 13, 8, 3);
  }

  function evaluateCircuit3D() {
    const logs = [];
    if (!state.mainSwitchOn) {
      logs.push('[POWER] Main Power Toggle Switch is OFF.');
      return { status: 'off', badge: 'Power OFF', tone: 'muted', espLit: false, pcaLit: false, mpuLit: false, smokeTarget: null, railVoltage: 0, logs };
    }

    const parent = {};
    Object.keys(pinWorldMap).forEach(p => { parent[p] = p; });
    const find = x => (parent[x] ? (parent[x] === x ? x : (parent[x] = find(parent[x]))) : x);
    const unite = (a, b) => {
      if (!parent[a] || !parent[b]) return;
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[ra] = rb;
    };

    unite('PCA_GND', 'PCA_PGND');
    unite('SW_IN', 'SW_OUT');
    for (const w of state.wires) unite(w.a, w.b);

    const sameNet = (a, b) => Boolean(parent[a] && parent[b] && find(a) === find(b));
    const netHasAny = (a, list) => list.some(b => sameNet(a, b));

    logs.push(`[PSU] 2S 18650 (7.4V) · Switch ON · UBEC Jumper ${state.ubecVolt.toFixed(1)}V`);

    if (state.placements.cap && parent.CAP_POS && parent.CAP_NEG) {
      const capNegHot = netHasAny('CAP_NEG', ['BATT_POS', 'SW_OUT', 'UBEC_OUT', 'PCA_VPLUS', 'M360_OUT', 'ESP_VIN', 'ESP_3V3']);
      const capPosGnd = netHasAny('CAP_POS', ['BATT_GND', 'UBEC_GND', 'PCA_PGND', 'PCA_GND', 'ESP_GND', 'M360_GND']);
      if (capNegHot || capPosGnd || sameNet('CAP_POS', 'CAP_NEG')) {
        logs.push('!! [FAULT] POLARITY ERROR — CAPACITOR SHORT on 1000µF Electrolytic!');
        return { status: 'cap_short', badge: 'POLARITY ERROR — CAPACITOR SHORT', tone: 'rose', espLit: false, pcaLit: false, mpuLit: false, smokeTarget: 'cap', railVoltage: 0.4, logs };
      }
    }

    const servoSharesEsp3V3 = sameNet('PCA_VPLUS', 'ESP_3V3') || sameNet('UBEC_OUT', 'ESP_3V3');
    const servoSharesEspVin = sameNet('PCA_VPLUS', 'ESP_VIN');
    const mini360Used = sameNet('M360_OUT', 'ESP_VIN') && !sameNet('M360_OUT', 'PCA_VPLUS');
    if (servoSharesEsp3V3 || (servoSharesEspVin && !mini360Used)) {
      logs.push('!! ets Jun 8 2016,rst:0xf (BROWNOUT_RESET),boot:0x13 (SPI_FAST_FLASH_BOOT)');
      logs.push('!! [FAULT] ESP32 BROWNOUT REBOOT LOOP: PCA9685 V+ rail tied to ESP32 3V3/VIN.');
      return { status: 'brownout', badge: 'ESP32 BROWNOUT REBOOT LOOP', tone: 'rose', espLit: true, pcaLit: sameNet('ESP_3V3', 'PCA_VCC'), mpuLit: sameNet('ESP_3V3', 'MPU_VCC'), smokeTarget: 'esp32', railVoltage: 2.6, logs };
    }

    const ubecReachesServos = sameNet('UBEC_OUT', 'PCA_VPLUS') || sameNet('BATT_POS', 'PCA_VPLUS');
    const appliedServoV = sameNet('BATT_POS', 'PCA_VPLUS') ? 7.4 : (ubecReachesServos ? state.ubecVolt : 0);
    if (appliedServoV >= 7.4 && state.servoHarnessWired) {
      logs.push('!! [CRITICAL] OVER-VOLTAGE / MAGIC SMOKE: 7.4V applied to servo V+ rail!');
      return { status: 'overvolt_74', badge: 'OVER-VOLTAGE / MAGIC SMOKE (7.4V)', tone: 'rose', espLit: true, pcaLit: sameNet('ESP_3V3', 'PCA_VCC'), mpuLit: sameNet('ESP_3V3', 'MPU_VCC'), smokeTarget: 'pca9685', railVoltage: 7.4, logs };
    }

    const battGndOk = sameNet('BATT_GND', 'UBEC_GND') && sameNet('UBEC_GND', 'PCA_PGND');
    const espGndOk = sameNet('ESP_GND', 'PCA_GND') && sameNet('BATT_GND', 'ESP_GND');
    const mpuGndOk = sameNet('ESP_GND', 'MPU_GND') || sameNet('ESP_GND', 'BNO_GND');
    if (!battGndOk || !espGndOk || !mpuGndOk) {
      logs.push('!! [FAULT] MISSING COMMON GROUND — Servos jitter randomly!');
      return { status: 'missing_gnd', badge: 'MISSING COMMON GROUND — SERVOS JITTER', tone: 'amber', espLit: false, pcaLit: false, mpuLit: false, smokeTarget: null, railVoltage: appliedServoV, logs };
    }

    const espPowered = (sameNet('M360_OUT', 'ESP_VIN') && sameNet('SW_OUT', 'M360_IN')) || sameNet('UBEC_OUT', 'ESP_VIN');
    if (!espPowered) {
      logs.push('!! [FAULT] ESP32 has no 5V logic supply (wire Mini360 OUT → ESP32 VIN).');
      return { status: 'no_esp_pwr', badge: 'ESP32 UNPOWERED — WIRE MINI360 TO VIN', tone: 'amber', espLit: false, pcaLit: false, mpuLit: false, smokeTarget: null, railVoltage: appliedServoV, logs };
    }

    const pcaVccOk = sameNet('ESP_3V3', 'PCA_VCC');
    const mpuVccOk = sameNet('ESP_3V3', 'MPU_VCC') || sameNet('ESP_3V3', 'BNO_VCC');
    const i2cSwapped =
      sameNet('ESP_SDA', 'PCA_SCL') || sameNet('ESP_SCL', 'PCA_SDA') ||
      sameNet('ESP_SDA', 'MPU_SCL') || sameNet('ESP_SCL', 'MPU_SDA') ||
      sameNet('ESP_SDA', 'BNO_SCL') || sameNet('ESP_SCL', 'BNO_SDA') ||
      sameNet('ESP_SDA', 'ESP_SCL');

    const pcaI2cOk = pcaVccOk && !i2cSwapped && sameNet('ESP_SDA', 'PCA_SDA') && sameNet('ESP_SCL', 'PCA_SCL');
    const mpuI2cOk = !i2cSwapped && (
      (sameNet('ESP_3V3', 'MPU_VCC') && sameNet('ESP_SDA', 'MPU_SDA') && sameNet('ESP_SCL', 'MPU_SCL')) ||
      (sameNet('ESP_3V3', 'BNO_VCC') && sameNet('ESP_SDA', 'BNO_SDA') && sameNet('ESP_SCL', 'BNO_SCL'))
    );

    logs.push('[I2C] Scanning bus (GPIO21=SDA, GPIO22=SCL)...');
    if (i2cSwapped || (!pcaI2cOk && !mpuI2cOk)) {
      logs.push('Scanning... 0 I2C devices found.');
      return { status: 'i2c_fail', badge: i2cSwapped ? 'I2C SWAPPED (SDA/SCL) — 0 DEVICES' : '0 I2C DEVICES FOUND', tone: 'amber', espLit: true, pcaLit: pcaVccOk, mpuLit: mpuVccOk, smokeTarget: null, railVoltage: appliedServoV, logs };
    }

    const ad0High = sameNet('MPU_AD0', 'ESP_3V3') || sameNet('MPU_AD0', 'MPU_VCC') || sameNet('MPU_AD0', 'PCA_VCC');
    if (pcaI2cOk && mpuI2cOk && ad0High) {
      logs.push('Found 0x40 (PCA9685) & 0x69 (MPU6050 — Warning: firmware expects 0x68!)');
      return { status: 'ad0_warn', badge: 'MPU6050 AT 0x69 — FIRMWARE EXPECTS 0x68', tone: 'amber', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: appliedServoV, logs };
    }

    if (!pcaI2cOk || !mpuI2cOk) {
      logs.push('Incomplete I2C bus — check PCA9685 and MPU6050 SDA/SCL.');
      return { status: 'partial_i2c', badge: 'INCOMPLETE I2C BUS', tone: 'amber', espLit: true, pcaLit: pcaVccOk, mpuLit: mpuVccOk, smokeTarget: null, railVoltage: appliedServoV, logs };
    }

    const hasCapBuffer = sameNet('CAP_POS', 'PCA_VPLUS') && sameNet('CAP_NEG', 'PCA_PGND');
    if (!ubecReachesServos || !state.servoHarnessWired) {
      logs.push('I2C OK: 0x40, 0x68 — Connect UBEC 5V to PCA9685 V+ & Auto-Wire 12 Servo Harnesses.');
      return { status: 'no_servo_pwr', badge: 'I2C OK — CHECK SERVO RAIL / HARNESS', tone: 'amber', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: appliedServoV, logs };
    }

    if (appliedServoV === 6.0 && state.frame.servoId === 'mg90s') {
      logs.push('⚠ [WARNING] UBEC at 6.0V — near MG90S upper limit.');
      logs.push('I2C OK: 0x40, 0x68 — Servos Armed (6.0V Warning)');
      return { status: 'ok_warn6v', badge: 'ARMED WITH 6.0V WARNING', tone: 'amber', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: 6.0, logs };
    }

    if (!hasCapBuffer) {
      logs.push('⚠ [WARNING] Missing 1000µF Cap — Voltage sag spikes (4.2V dip)!');
      logs.push('I2C OK: 0x40, 0x68 — Servos Armed (No Cap)');
      return { status: 'ok_nocap', badge: 'BOOTED WITH VOLTAGE SAG WARNING', tone: 'amber', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: 4.2, logs };
    }

    const dofLabel = state.frame.dof === 8 ? 8 : 12;
    const imuAddrTag = state.placements.bno085 && state.placements.bno085.slotId ? '0x4A' : '0x68';
    logs.push(`I2C OK: 0x40, ${imuAddrTag} — ${dofLabel} Servos Armed (${appliedServoV.toFixed(1)}V)`);
    return { status: 'ok', badge: `I2C OK: 0x40, ${imuAddrTag} — ${dofLabel} SERVOS ARMED ✓`, tone: 'emerald', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: appliedServoV, logs };
  }

  function applyWireFeedbackVisuals() {
    const r = state.lastReport;
    const setLed = (id, on) => {
      const m = ledMaterials[id];
      if (!m) return;
      m.color.setHex(on ? 0x34d399 : 0x334155);
      m.emissive.setHex(on ? 0x10b981 : 0x000000);
      m.emissiveIntensity = on ? 1.2 : 0;
    };
    setLed('esp32', Boolean(r && r.espLit));
    setLed('pca9685', Boolean(r && r.pcaLit));
    setLed('mpu6050', Boolean(r && r.mpuLit));

    const pill = document.getElementById('sbHealthPill');
    const logEl = document.getElementById('sbSerialLog');
    if (r && pill) {
      pill.textContent = r.badge;
      pill.className = `${sidebarEl ? 'absolute bottom-3 right-3 studio-glass rounded-lg z-10' : 'rounded'} font-mono text-[10px] px-2.5 py-1 border ${
        r.tone === 'emerald' ? 'border-emerald-400/50 text-emerald-300' :
        r.tone === 'amber' ? 'border-amber-400/50 text-amber-300' :
        r.tone === 'rose' ? 'border-rose-400/60 text-rose-300' :
        'border-lab-border text-lab-muted'
      }`;
      if (logEl) {
        logEl.innerHTML = r.logs.map(line => {
          const cls = line.startsWith('!!') ? 'text-lab-rose' : line.startsWith('⚠') ? 'text-lab-amber' : line.startsWith('✓') || line.startsWith('I2C OK') ? 'text-lab-emerald' : 'text-lab-fg';
          return `<div class="${cls}">${line.replace(/</g, '&lt;')}</div>`;
        }).join('');
      }
      window.dispatchEvent(new CustomEvent('quadruped:console-log', {
        detail: { lines: r.logs, tone: r.tone }
      }));
    }
  }

  function applyServoAnglesToLeg(leg, legIdx, abRaw, thighRaw, shinRaw, l1, dt = 0, ignoreHardware = false) {
    const hipW = leg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
    const yawRad = (state.walk.yawDeg * Math.PI) / 180;
    const trimRad = (!ignoreHardware && legIdx >= 0) ? ((Number(state.hardware.servoTrimDeg[legIdx]) || 0) * Math.PI) / 180 : 0;

    let abGoal = state.frame.dof === 8 ? 0 : Math.max(-0.52, Math.min(0.52, abRaw));
    let thGoal = Math.max(-1.45, Math.min(1.65, thighRaw + trimRad));
    let shGoal = shinRaw + trimRad * 0.5;
    const kneeDelta = thGoal !== undefined ? Math.abs(shGoal - thGoal) : 1.0;
    const clamped = Math.abs(abRaw) > 0.53 || thighRaw < -1.46 || thighRaw > 1.66 || kneeDelta < 0.34 || kneeDelta > 2.54;

    if (!ignoreHardware && state.envMode === 'real' && leg.curThigh !== undefined) {
      if (Math.abs(thGoal - leg.curThigh) < 0.012) thGoal = leg.curThigh;
      if (Math.abs(shGoal - leg.curShin) < 0.012) shGoal = leg.curShin;
      if (Math.abs(abGoal - leg.curAb) < 0.010) abGoal = leg.curAb;
    }

    const encBoost = (state.placements.as5600_hub && state.placements.as5600_hub.slotId) ? 1.18 : 1.0;
    const heatMul = state.hardware.servoTempC >= 65 ? 0.75 : 1.0;
    const maxRate = (SERVO_CLASSES[state.frame.servoId]?.maxRadPerSec || 6.5) * encBoost * heatMul * (state.walk.ubecSag ? 0.72 : 1.0);
    if (dt > 0 && leg.curAb !== undefined) {
      const maxStep = maxRate * Math.min(dt, 0.06);
      const stepTo = (cur, tgt) => cur + Math.max(-maxStep, Math.min(maxStep, tgt - cur));
      leg.curAb = stepTo(leg.curAb, abGoal);
      leg.curThigh = stepTo(leg.curThigh, thGoal);
      leg.curShin = stepTo(leg.curShin, shGoal);
    } else {
      leg.curAb = abGoal;
      leg.curThigh = thGoal;
      leg.curShin = shGoal;
    }

    leg.shoulderPivot.position.copy(hipW);
    leg.shoulderPivot.rotation.set(-leg.curAb * leg.sz, yawRad, leg.curThigh, 'YXZ');

    const kneeLocal = new THREE.Vector3(0, -l1, 0).applyEuler(leg.shoulderPivot.rotation).add(hipW);
    leg.shinGroup.position.copy(kneeLocal);
    leg.shinGroup.rotation.set(-leg.curAb * leg.sz, yawRad, leg.curShin, 'YXZ');
    return { clamped };
  }

  function solveLegPose(leg, footWorld, l1, l2, kneeDir, dt = 0) {
    const hipW = leg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
    const yawRad = (state.walk.yawDeg * Math.PI) / 180;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const wx = footWorld.x - hipW.x;
    const dy = footWorld.y - hipW.y;
    const wz = footWorld.z - hipW.z;
    const dx = wx * cosY - wz * sinY;
    const dz = wx * sinY + wz * cosY;

    const rawAb = Math.atan2(dz * leg.sz, Math.max(8, -dy));
    const abTarget = Math.max(-0.52, Math.min(0.52, rawAb));
    const planarY = -Math.hypot(dy, dz);
    const rawDist = Math.hypot(dx, planarY);
    const dist = Math.min(l1 + l2 - 1, Math.max(Math.abs(l1 - l2) + 1, rawDist));
    const baseAngle = Math.atan2(dx, -planarY);
    const cosA = Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
    const bend = Math.acos(cosA);
    const thighTarget = Math.max(-1.45, Math.min(1.65, kneeDir === 'dog' ? baseAngle - bend : baseAngle + bend));
    const cosK = Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2)));
    const kneeAngle = Math.max(0.35, Math.min(2.53, Math.PI - Math.acos(cosK)));
    const shinTarget = kneeDir === 'dog' ? thighTarget + kneeAngle : thighTarget - kneeAngle;
    const legIdx = legHandles.indexOf(leg);
    const res = applyServoAnglesToLeg(leg, legIdx, abTarget, thighTarget, shinTarget, l1, dt, false);
    return { clamped: res.clamped || Math.abs(rawAb) > 0.53 || rawDist > l1 + l2 - 0.5 };
  }

  function measureLegTerrainPenetration(leg, footWorld) {
    const hipW = leg.shoulderPivot.position;
    const kneeW = leg.shinGroup.position;
    let maxPenMm = -999;
    let worstX = footWorld.x;
    let worstZ = footWorld.z;
    let worstH = 0;
    const sampleSeg = (pA, pB, ts) => {
      for (let i = 0; i < ts.length; i++) {
        const u = ts[i];
        const px = pA.x + (pB.x - pA.x) * u;
        const py = pA.y + (pB.y - pA.y) * u;
        const pz = pA.z + (pB.z - pA.z) * u;
        const h = getTerrainHeight(px, pz);
        const pen = (h + 3.5) - py;
        if (pen > maxPenMm) {
          maxPenMm = pen;
          worstX = px;
          worstZ = pz;
          worstH = h;
        }
      }
    };
    sampleSeg(kneeW, footWorld, [0, 0.25, 0.5, 0.75, 1.0]);
    sampleSeg(hipW, kneeW, [0.5, 0.85]);
    return { maxPenMm, worstX, worstZ, worstH };
  }

  function getLegLinkClearance() {
    let maxPenMm = 0;
    const legs = legHandles.map(lg => {
      const kneeW = lg.shinGroup.position;
      const footLocal = new THREE.Vector3(0, -(Number(state.frame.l2) || 60), 0);
      lg.shinGroup.updateMatrixWorld(true);
      const footW = footLocal.applyMatrix4(lg.shinGroup.matrixWorld);
      const pen = measureLegTerrainPenetration(lg, footW);
      if (pen.maxPenMm > maxPenMm) maxPenMm = pen.maxPenMm;
      return { id: lg.id, maxPenMm: Number(pen.maxPenMm.toFixed(2)), kneeY: Number(kneeW.y.toFixed(1)), footY: Number(footW.y.toFixed(1)) };
    });
    return { maxPenMm: Number(maxPenMm.toFixed(2)), legs };
  }

  function evaluateSelfRightCapability(mech) {
    if (!state.mainSwitchOn) {
      return { canRight: false, rightingAuth: 0, reason: 'MAIN POWER OFF' };
    }
    if (mech.mpuWarning) {
      return { canRight: false, rightingAuth: 0, reason: 'NO IMU FOR SELF-RIGHT' };
    }
    const srv = SERVO_CLASSES[state.frame.servoId] || SERVO_CLASSES.mg90s;
    const leverArmCm = (state.frame.width * 0.5 + state.frame.hipOffset * 0.6 + state.frame.l1 * 0.35) / 10;
    const reqRightingKgCm = (mech.totalMass / 1000) * leverArmCm * 0.95;
    const encTorqueMul = mech.hasAs5600 ? 1.15 : 1.0;
    const availRightingKgCm = srv.torqueKgCm * 2 * 0.85 * encTorqueMul + (mech.hasGyroStabilizer ? 1.8 : 0);
    const ratio = availRightingKgCm / Math.max(0.5, reqRightingKgCm);
    const canRight = ratio >= 1.0 && mech.marginMm >= -12;
    const reason = mech.marginMm < -12
      ? 'CoG TOO EXTREME TO SELF-RIGHT'
      : ratio < 1.0
        ? `SERVOS TOO WEAK (${srv.name} ${availRightingKgCm.toFixed(1)} < ${reqRightingKgCm.toFixed(1)} kg·cm)`
        : '';
    return { canRight, rightingAuth: Math.max(0.4, Math.min(2.0, ratio)), reason };
  }

  function updateRobotKinematics(dt) {
    const isCircuitMode = state.mode === 'circuit';
    robotRoot.visible = !isCircuitMode;
    terrainGroup.visible = !isCircuitMode;
    supportOutline.visible = !isCircuitMode;
    comGroup.visible = !isCircuitMode;
    plumbLine.visible = !isCircuitMode;
    comFloorDot.visible = !isCircuitMode;
    importedCircuitRoot.visible = isCircuitMode;

    if (isCircuitMode) {
      const syncData = window.__quadrupedSimSync || (window.quadrupedWokwiBenchApi ? window.quadrupedWokwiBenchApi.get3DSyncState() : null);
      const benchState = window.quadrupedWokwiBenchApi ? window.quadrupedWokwiBenchApi.getState() : null;
      const comps = (syncData && syncData.components) || (benchState && benchState.components) || [];
      const wires = (syncData && syncData.wires) || (benchState && benchState.wires) || [];
      const sig = `${comps.map(c => `${c.id}:${c.type}:${Math.round(c.x)}:${Math.round(c.y)}`).join('|')}#${wires.map(w => `${w.from}-${w.to}`).join('|')}`;
      if (sig !== importedCircuitMeta.signature) {
        rebuildImportedCircuit3D({ components: comps, wires }, sig);
      }
      // Animate imported 3D hardware live
      const srvMap = (syncData && syncData.servoAnglesById) || {};
      const mtrMap = (syncData && syncData.motorSpeedsById) || {};
      const stpMap = (syncData && syncData.stepperAnglesById) || {};
      const ledMap = (syncData && syncData.ledStatesById) || {};
      importedCircuitMeta.handles.servos.forEach(s => {
        const deg = Number(srvMap[s.id] !== undefined ? srvMap[s.id] : 90);
        if (s.isContinuous) {
          const speed = (deg - 90) / 90;
          if (Math.abs(speed) > 0.04) s.pivot.rotation.y += speed * dt * 8;
        } else {
          const targetRad = ((deg - 90) * Math.PI) / 180;
          s.pivot.rotation.y += (targetRad - s.pivot.rotation.y) * Math.min(1, dt * 14);
        }
      });
      importedCircuitMeta.handles.dcMotors.forEach(m => {
        const spd = Number(mtrMap[m.id] || 0);
        if (Math.abs(spd) > 0.02) {
          m.rotor.rotation.z -= spd * dt * 14;
        }
      });
      importedCircuitMeta.handles.steppers.forEach(st => {
        const deg = Number(stpMap[st.id] || 0);
        st.shaft.rotation.y = (-deg * Math.PI) / 180;
      });
      importedCircuitMeta.handles.leds.forEach(ld => {
        ld.mat.emissiveIntensity = ledMap[ld.id] ? 1.4 : 0.1;
      });
      return;
    }

    const standH = getStandHeightMm();
    const { l1, l2, kneeDir } = state.frame;
    const mech = computeMassAndCom();
    const yawRadWalk = (state.walk.yawDeg * Math.PI) / 180;
    const cosYW = Math.cos(yawRadWalk);
    const sinYW = Math.sin(yawRadWalk);
    const toYawWorld = (lx, lz) => ({
      x: lx * cosYW + lz * sinYW,
      z: -lx * sinYW + lz * cosYW
    });

    // Digital Twin Override Mode (with 60 FPS joint interpolation)
    if (state.twinMode !== 'off') {
      const tw = state.twinData;
      if (!tw.smoothedAngles) tw.smoothedAngles = [...tw.angles];
      const lerpAlpha = Math.min(1, Math.max(0.08, dt * 12));
      for (let i = 0; i < 12; i++) {
        const tgt = Number(tw.angles[i] ?? 90);
        const cur = Number(tw.smoothedAngles[i] ?? tgt);
        tw.smoothedAngles[i] = cur + (tgt - cur) * lerpAlpha;
      }

      chassisGroup.position.set(0, standH, 0);
      chassisGroup.rotation.set(
        (tw.roll * Math.PI) / 180,
        (tw.yaw * Math.PI) / 180,
        (tw.pitch * Math.PI) / 180
      );
      chassisGroup.updateMatrixWorld(true);

      // Map 12 servo angles (a0..a11 around 90 deg neutral)
      legHandles.forEach((lg, idx) => {
        const hipW = lg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
        const abDeg = (tw.smoothedAngles[idx * 3] || 90) - 90;
        const hipDeg = (tw.smoothedAngles[idx * 3 + 1] || 90) - 90;
        const kneeDeg = (tw.smoothedAngles[idx * 3 + 2] || 90) - 90;

        const baseSign = kneeDir === 'dog' ? -1 : 1;
        const thAngle = baseSign * 0.48 + (hipDeg * Math.PI) / 180;
        const knAngle = -baseSign * 0.96 + (kneeDeg * Math.PI) / 180;

        lg.shoulderPivot.position.copy(hipW);
        lg.shoulderPivot.rotation.set((abDeg * Math.PI) / 180 * lg.sz, 0, thAngle);
        const kneePos = new THREE.Vector3(0, -l1, 0).applyEuler(lg.shoulderPivot.rotation).add(hipW);
        lg.shinGroup.position.copy(kneePos);
        lg.shinGroup.rotation.set((abDeg * Math.PI) / 180 * lg.sz, 0, thAngle + knAngle);
      });
      groundedFeetWorld = [];
      updateComAndSupportVisuals();
      return;
    }

    const isStaticStance = state.walk.gait === 'stand';
    const baseTerrainCenter = getTerrainHeight(0, 0);
    const maxBellyTerrain = Math.max(getTerrainHeight(-28, 0), getTerrainHeight(0, 0), getTerrainHeight(34, 0));
    const bellyMinY = maxBellyTerrain - mech.lowestLocalY + 1;
    if (state.walk.stumbleTimer > 0) state.walk.stumbleTimer = Math.max(0, state.walk.stumbleTimer - dt);
    if (state.walk.blockedTimer > 0) state.walk.blockedTimer = Math.max(0, state.walk.blockedTimer - dt);
    state.walk.bellyHit = false;
    phys.syncTerrainScroll(getTerrainScrollMm(), state.walk.lateralZMm || 0);

    const sData = computeSimulatedSensors(mech);
    if (state.mode === 'walk') drawSensorRadar2D(sData);

    const hasManualMove = state.walk.manualInput.forward !== 0 || state.walk.manualInput.turn !== 0;
    const gaitIdMap = { stand: 0, creep: 1, trot: 2, bound: 3, tripod: 4 };
    const gaitId = gaitIdMap[state.walk.gait] ?? 2;
    let mcuCtrlOut = null;
    if (mcuRuntime && mcuRuntime.ok && mcuRuntime.hasControlStep) {
      try {
        mcuCtrlOut = mcuRuntime.stepControl({
          dt,
          autoMode: state.walk.controlMode === 'auto' && !hasManualMove,
          cmdForward: state.walk.manualInput.forward,
          cmdTurn: state.walk.manualInput.turn,
          cmdLiftBoost: state.walk.manualInput.boostLift,
          hasVision: sData.hasVision,
          hasLidar: sData.hasLidar,
          hasTof: sData.hasTof,
          hasCam: sData.hasCam,
          hasSonar: sData.hasSonar,
          hasRadar: sData.hasRadar,
          hasStereo: sData.hasStereo,
          hasFsrHub: mech.hasFsrHub,
          hasGps: mech.hasGps,
          hasIna219: mech.hasIna219,
          hasOled: Boolean(state.placements.oled && state.placements.oled.slotId),
          hasBuzzer: Boolean(state.placements.buzzer_led && state.placements.buzzer_led.slotId),
          hasAs5600: mech.hasAs5600,
          hasI2cMux: mech.hasI2cMux,
          hasDualUbec: mech.hasDualUbec,
          dof: state.frame.dof === 8 ? 8 : 12,
          frontObsDistMm: sData.frontDistMm,
          frontObsHeightMm: sData.frontObsH,
          leftObsDistMm: sData.leftObsDistMm,
          centerObsDistMm: sData.centerObsDistMm,
          rightObsDistMm: sData.rightObsDistMm,
          currentYawDeg: state.walk.yawDeg,
          lateralZMm: state.walk.lateralZMm || 0,
          hasElrsRx: mech.hasElrsRx,
          gaitId,
          baseStepLiftMm: state.walk.stepLiftMm,
          baseStrideMm: Number(state.walk.strideLenMm) || 30,
          blockedTimer: state.walk.blockedTimer,
          slopeSlipFrac: state.walk.slopeSlipFrac || 0,
          distanceCm: state.walk.distanceCm || 0,
          battVoltV: state.hardware.battVoltV,
          servoTempC: state.hardware.servoTempC,
          zSpanMm: state.frame.width * 0.5 + state.frame.hipOffset
        });
      } catch (_) {
        mcuCtrlOut = null;
      }
    }

    const driveDir = mcuCtrlOut ? mcuCtrlOut.driveDir : 0;

    if (state.walk.active) {
      if (state.walk.status === 'DROPPING') {
        const dropArmed = Boolean(mcuRuntime && mcuRuntime.ok && mcuRuntime.hasIkStep && state.walk.servosArmed !== false);
        const pr = phys.stepPhysics(dt, {
          status: 'DROPPING',
          standYMm: standH + baseTerrainCenter,
          minBellyYMm: bellyMinY,
          servosArmed: dropArmed
        });
        state.walk.yMm = pr.yMm;
        state.walk.zMm = pr.zMm;
        state.walk.vyMm = pr.vyMm;
        state.walk.vzMm = pr.vzMm;
        state.walk.simPitchRad = pr.pitchRad;
        state.walk.simRollRad = pr.rollRad;
        state.walk.vPitchRad = pr.vPitchRad;
        state.walk.vRollRad = pr.vRollRad;
        if (pr.footTouch) {
          if (mech.marginMm < 0) {
            state.walk.status = 'TIPPED';
            state.walk.tippedReason = mech.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
          } else if (mech.peakLoadPct > 100) {
            state.walk.status = 'STALL';
          } else if (state.walk.gait === 'rearup' && mech.mpuWarning) {
            state.walk.status = 'TIPPED';
            state.walk.tippedReason = 'NO IMU BALANCE';
          } else {
            state.walk.status = 'WALKING';
          }
          renderLeftPanel();
        }
      } else if (state.walk.status === 'STALL') {
        const pr = phys.stepPhysics(dt, {
          status: 'STALL',
          standYMm: standH + baseTerrainCenter,
          minBellyYMm: bellyMinY,
          torqueRatio: 100 / Math.max(100, mech.peakLoadPct),
          tippedDir: mech.comX >= 0 ? -1 : 1
        });
        state.walk.yMm = pr.yMm;
        state.walk.zMm = pr.zMm;
        state.walk.vyMm = pr.vyMm;
        state.walk.vzMm = pr.vzMm;
        state.walk.simPitchRad = pr.pitchRad;
        state.walk.simRollRad = pr.rollRad;
        state.walk.vPitchRad = pr.vPitchRad;
        state.walk.vRollRad = pr.vRollRad;
        state.walk.vxMm *= Math.max(0, 1 - dt * 8);
      } else if (state.walk.status === 'TIPPED') {
        const pr = phys.stepPhysics(dt, {
          status: 'TIPPED',
          standYMm: standH + baseTerrainCenter,
          minBellyYMm: bellyMinY,
          tippedDir: mech.comX >= 0 ? -1 : 1,
          tippedRollDir: state.walk.tippedRollDir || 0
        });
        state.walk.yMm = pr.yMm;
        state.walk.zMm = pr.zMm;
        state.walk.vyMm = pr.vyMm;
        state.walk.vzMm = pr.vzMm;
        state.walk.simPitchRad = pr.pitchRad;
        state.walk.simRollRad = pr.rollRad;
        state.walk.vPitchRad = pr.vPitchRad;
        state.walk.vRollRad = pr.vRollRad;
        state.walk.vxMm *= Math.max(0, 1 - dt * 8);
        state.walk.tippedTimer += dt;
        let wantRecover = false;
        if (mcuRuntime && mcuRuntime.ok && mcuRuntime.hasSelfRightStep) {
          try {
            const srOut = mcuRuntime.stepSelfRight({
              dt,
              isTipped: true,
              tippedSec: state.walk.tippedTimer,
              autoSelfRightEnabled: state.walk.autoSelfRight,
              recoverSec: 0
            });
            wantRecover = Boolean(srOut && srOut.wantRecover) && state.walk.recoverAttempts < 2;
          } catch (_) {}
        }
        if (wantRecover) {
          const cap = evaluateSelfRightCapability(mech);
          if (cap.canRight) {
            state.walk.status = 'RECOVERING';
            state.walk.recoverStage = 'tuck';
            state.walk.recoverTimer = 0;
            state.walk.recoverAttempts += 1;
            state.walk.recoverFailedReason = '';
            renderLeftPanel();
          } else if (state.walk.recoverFailedReason !== cap.reason) {
            state.walk.recoverFailedReason = cap.reason;
            renderLeftPanel();
          }
        }
      } else if (state.walk.status === 'RECOVERING') {
        const cap = evaluateSelfRightCapability(mech);
        if (!cap.canRight || !mcuRuntime || !mcuRuntime.ok || !mcuRuntime.hasSelfRightStep) {
          state.walk.status = 'TIPPED';
          state.walk.recoverFailedReason = !mcuRuntime || !mcuRuntime.hasSelfRightStep ? 'NO SELF-RIGHT FIRMWARE' : (cap.reason || 'SELF-RIGHT ABORTED');
          state.walk.recoverStage = '';
          renderLeftPanel();
        } else {
          state.walk.recoverTimer += dt;
          const rt = state.walk.recoverTimer;
          let recStage = 'tuck';
          try {
            const srOut = mcuRuntime.stepSelfRight({
              dt,
              isTipped: false,
              tippedSec: state.walk.tippedTimer,
              autoSelfRightEnabled: state.walk.autoSelfRight,
              recoverSec: rt
            });
            if (srOut) {
              recStage = srOut.recoverStage === 0 ? 'tuck' : srOut.recoverStage === 1 ? 'roll_push' : 'stand_up';
            }
          } catch (_) {}
          state.walk.recoverStage = recStage;
          const pr = phys.stepPhysics(dt, {
            status: 'RECOVERING',
            recoverStage: state.walk.recoverStage,
            standYMm: standH + baseTerrainCenter,
            minBellyYMm: bellyMinY,
            targetYMm: standH + baseTerrainCenter,
            rightingAuth: cap.rightingAuth,
            gyroStabilizerGain: (mech.hasGyroStabilizer && state.mainSwitchOn) ? 1.0 : 0
          });
          state.walk.yMm = pr.yMm;
          state.walk.zMm = pr.zMm;
          state.walk.vyMm = pr.vyMm;
          state.walk.vzMm = pr.vzMm;
          state.walk.simPitchRad = pr.pitchRad;
          state.walk.simRollRad = pr.rollRad;
          state.walk.vPitchRad = pr.vPitchRad;
          state.walk.vRollRad = pr.vRollRad;
          state.walk.vxMm *= Math.max(0, 1 - dt * 8);
          if (
            rt >= 1.85 &&
            Math.abs(state.walk.simRollRad) < 0.24 &&
            Math.abs(state.walk.simPitchRad) < 0.24 &&
            Math.abs(state.walk.vRollRad) < 0.85 &&
            Math.abs(state.walk.vPitchRad) < 0.85
          ) {
            state.walk.status = 'WALKING';
            state.walk.tippedTimer = 0;
            state.walk.recoverStage = '';
            state.walk.recoverTimer = 0;
            state.walk.tippedReason = '';
            state.walk.tippedRollDir = 0;
            const zSpanNow = state.frame.width * 0.5 + state.frame.hipOffset;
            state.walk.zMm = state.walk.gait === 'tripod' ? -zSpanNow * 0.22 : 0;
            state.walk.vzMm = 0;
            state.walk.vRollRad = 0;
            state.walk.vPitchRad = 0;
            if (state.walk.gait === 'rearup') state.walk.simPitchRad = 0.72;
            phys.resetPose(state.walk.yMm, state.walk.simPitchRad, 0, state.walk.zMm, (state.walk.yawDeg * Math.PI) / 180);
            renderLeftPanel();
          } else if (rt >= 3.6) {
            state.walk.status = 'TIPPED';
            state.walk.recoverStage = '';
            state.walk.recoverFailedReason = 'RECOVERY STALLED ON TERRAIN';
            renderLeftPanel();
          }
        }
      } else if (state.walk.status === 'WALKING') {
        if (mech.marginMm < 0) {
          state.walk.status = 'TIPPED';
          state.walk.tippedReason = mech.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
          renderLeftPanel();
        } else if (mech.peakLoadPct > 100) {
          state.walk.status = 'STALL';
          renderLeftPanel();
        } else {
          if (mcuCtrlOut && mcuCtrlOut.yawRateDeg !== 0 && state.walk.gait !== 'stand') {
            state.walk.yawDeg = Math.max(-55, Math.min(55, state.walk.yawDeg + dt * mcuCtrlOut.yawRateDeg));
          }
          const xSpan = state.frame.length * 0.42;
          const zSpan = state.frame.width * 0.5 + state.frame.hipOffset;
          // Feet stand on pit rims, so the body follows foothold height, not the pit floor
          const frontH = (getFootholdHeight(xSpan, -zSpan) + getFootholdHeight(xSpan, zSpan)) * 0.5;
          const rearH = (getFootholdHeight(-xSpan, -zSpan) + getFootholdHeight(-xSpan, zSpan)) * 0.5;
          const rightH = (getFootholdHeight(-xSpan, zSpan) + getFootholdHeight(xSpan, zSpan)) * 0.5;
          const leftH = (getFootholdHeight(-xSpan, -zSpan) + getFootholdHeight(xSpan, -zSpan)) * 0.5;

          const surf = getActiveSurface();
          const srvSpec = SERVO_CLASSES[state.frame.servoId] || SERVO_CLASSES.mg90s;
          const activeLoadFrac = Math.min(1.2, mech.peakLoadPct / 100);
          const dragMul = (state.walk.gait !== 'stand' && driveDir !== 0) ? surf.dragLoadMul : 1.0;
          const servoCnt = state.frame.dof === 8 ? 8 : 12;
          const estA = 0.25 + (servoCnt * (srvSpec.stallCurrentA || 0.8) * (0.08 + 0.32 * activeLoadFrac) * dragMul) + (sData.hasLidar ? 0.45 : 0) + (mech.hasGyroStabilizer ? 0.55 + (state.walk.gyroTorqueNm || 0) * 1.6 : 0) + (sData.hasCam ? 0.25 : 0) + (sData.hasStereo ? 0.35 : 0) + (sData.hasRadar ? 0.12 : 0);
          state.walk.estBusCurrentA = Number(estA.toFixed(2));
          const ubecLimitA = getUbecLimitA();
          state.walk.ubecSag = estA > ubecLimitA;

          // Real-world Li-Ion battery discharge & servo thermal model
          const hasExtraBatt = Boolean(state.placements.batt_extra && state.placements.batt_extra.slotId);
          const capAh = hasExtraBatt ? 5.2 : 2.6;
          state.hardware.battSocPct = Math.max(0, Number((state.hardware.battSocPct - (estA * dt * 100) / (capAh * 3600)).toFixed(3)));
          state.hardware.battVoltV = Math.max(5.8, Number((6.4 + 2.0 * (state.hardware.battSocPct / 100) - estA * 0.035).toFixed(2)));
          const heatRateC = mech.peakLoadPct > 65 ? (mech.peakLoadPct - 60) * 0.04 : -0.45;
          state.hardware.servoTempC = Math.max(22, Math.min(95, Number((state.hardware.servoTempC + heatRateC * dt).toFixed(2))));
          if (state.hardware.battVoltV < 6.4 && state.walk.active) {
            state.walk.status = 'FAULT';
            state.lastReport = { ...(state.lastReport || {}), badge: 'LOW BATTERY CUTOFF (<6.4V)' };
            renderLeftPanel();
          }

          let torqueReserve = Math.max(0.25, 1.15 - mech.peakLoadPct / 120);
          if (state.walk.ubecSag) torqueReserve *= Math.max(0.45, ubecLimitA / estA);
          if (state.hardware.servoTempC >= 65) torqueReserve *= 0.75;

          const activeSlopeDeg = state.walk.terrain === 'ramp' ? state.walk.rampDeg : state.walk.terrain === 'camber' ? state.walk.camberDeg : 0;
          const slopeSlip = activeSlopeDeg > surf.slopeThreshDeg ? Math.min(0.85, (activeSlopeDeg - surf.slopeThreshDeg) / 8) : 0;
          const flatSurfaceSlip = Math.max(0, 1 - surf.grip);
          let slipFrac = Math.min(0.90, 1 - (1 - slopeSlip) * (1 - flatSurfaceSlip));
          if (mech.hasFsrHub && slipFrac > 0) slipFrac *= 0.65;
          state.walk.slopeSlipFrac = slipFrac;

          let targetBodyY = standH + baseTerrainCenter;
          let targetZ = 0;
          let targetPitch = 0;
          let targetRoll = 0;
          let tippedOut = false;

          if (state.walk.gait === 'rearup') {
            state.walk.prevTripodStanceKey = '';
            if (mech.mpuWarning) {
              state.walk.status = 'TIPPED';
              state.walk.tippedReason = 'NO IMU BALANCE';
              phys.applyPushImpulse(-2.6, 0, 0);
              tippedOut = true;
              renderLeftPanel();
            } else {
              targetPitch = 1.18 + (state.walk.pitchDeg * Math.PI) / 180;
              const maxBipedY = Math.min((l1 + l2) * 1.15, standH * 1.46);
              const rearFootH = (getTerrainHeight(-4, -zSpan) + getTerrainHeight(-4, zSpan)) * 0.5;
              if (driveDir !== 0) {
                state.walk.phase = (state.walk.phase + dt * 1.45 * driveDir + 1) % 1;
                const stanceLeg = state.walk.phase < 0.55 ? 2 : 3;
                if (state.walk.prevBipedStanceLeg !== -1 && state.walk.prevBipedStanceLeg !== stanceLeg) {
                  phys.applyHeelStrikeImpulse();
                }
                state.walk.prevBipedStanceLeg = stanceLeg;
                targetZ = -Math.sin(state.walk.phase * Math.PI * 2) * (zSpan * 0.36);
                targetBodyY = maxBipedY + rearFootH + Math.abs(Math.sin(state.walk.phase * Math.PI * 2)) * 2.5;
                targetRoll = Math.sin(state.walk.phase * Math.PI * 2) * 0.08 + (state.walk.rollDeg * Math.PI) / 180 + state.walk.manualInput.turn * 0.06;
              } else {
                state.walk.phase = (state.walk.phase + dt * 2.1 + 1) % 1;
                const stanceLeg = state.walk.phase < 0.55 ? 2 : 3;
                if (state.walk.prevBipedStanceLeg !== -1 && state.walk.prevBipedStanceLeg !== stanceLeg) {
                  phys.applyHeelStrikeImpulse();
                }
                state.walk.prevBipedStanceLeg = stanceLeg;
                targetZ = -Math.sin(state.walk.phase * Math.PI * 2) * (zSpan * 0.16);
                targetBodyY = maxBipedY + rearFootH + Math.abs(Math.sin(state.walk.phase * Math.PI * 2)) * 1.2;
                targetRoll = Math.sin(state.walk.phase * Math.PI * 2) * 0.035 + (state.walk.rollDeg * Math.PI) / 180 + state.walk.manualInput.turn * 0.06;
              }
            }
          } else if (state.walk.gait === 'tripod') {
            state.walk.prevBipedStanceLeg = -1;
            if (mech.mpuWarning) {
              state.walk.status = 'TIPPED';
              state.walk.tippedReason = 'NO IMU BALANCE';
              phys.applyPushImpulse(1.2, 2.6, 80);
              tippedOut = true;
              renderLeftPanel();
            } else {
              const flH = getTerrainHeight(xSpan, -zSpan);
              const rlH = getTerrainHeight(-xSpan, -zSpan);
              const rrH = getTerrainHeight(-xSpan, zSpan);
              const triAvgH = (flH + rlH + rrH) / 3;
              const triSlopeRad = Math.atan2(flH - rlH, xSpan * 2);
              const triRollRad = Math.atan2(rrH - rlH, zSpan * 2);
              const baseTripodZ = mcuCtrlOut ? mcuCtrlOut.targetZMm : 0;

              if (driveDir !== 0 && mcuCtrlOut) {
                state.walk.phase = (state.walk.phase + dt * (mcuCtrlOut.gaitFreqHz || 1.35) * driveDir + 1) % 1;
                const pFL = (state.walk.phase + 0.0) % 1;
                const pRR = (state.walk.phase + 0.333) % 1;
                const pRL = (state.walk.phase + 0.667) % 1;
                const swKey = `${pFL < 0.7 ? 1 : 0}${pRR < 0.7 ? 1 : 0}${pRL < 0.7 ? 1 : 0}`;
                if (state.walk.prevTripodStanceKey && state.walk.prevTripodStanceKey !== swKey) {
                  phys.applyHeelStrikeImpulse();
                }
                state.walk.prevTripodStanceKey = swKey;
                const swingShiftZ = (pRR >= 0.7 ? -6.5 : 0) + (pRL >= 0.7 ? 5.5 : 0);
                targetZ = baseTripodZ + swingShiftZ;
                targetBodyY = standH + Math.max(triAvgH, maxBellyTerrain * 0.85) + Math.abs(Math.sin(state.walk.phase * Math.PI * 3)) * 2.2;
              } else {
                state.walk.prevTripodStanceKey = '';
                if (mcuCtrlOut) {
                  state.walk.phase = (state.walk.phase + dt * 1.6 + 1) % 1;
                  const idleAmp = mech.hasGyroStabilizer ? 0.5 : 2.2;
                  targetZ = baseTripodZ + Math.sin(state.walk.phase * Math.PI * 2) * idleAmp;
                } else {
                  targetZ = 0;
                }
                targetBodyY = standH + Math.max(triAvgH, maxBellyTerrain * 0.85);
              }

              const imuActive = state.walk.imuAutoLevel && ((!mech.mpuWarning && state.lastReport && state.lastReport.mpuLit) || mech.hasGyroStabilizer);
              targetPitch = (state.walk.pitchDeg * Math.PI) / 180 + (imuActive ? 0 : triSlopeRad);
              targetRoll = (state.walk.rollDeg * Math.PI) / 180 + (imuActive ? 0 : -triRollRad) + (mech.hasGyroStabilizer ? 0 : -0.04);
            }
          } else {
            state.walk.prevBipedStanceLeg = -1;
            state.walk.prevTripodStanceKey = '';
            state.walk.gyroTorqueNm = 0;
            const terrainSlopeRad = Math.atan2(frontH - rearH, xSpan * 2);
            const terrainRollRad = Math.atan2(rightH - leftH, zSpan * 2);
            const avgGroundH = (frontH + rearH + leftH + rightH) * 0.25;
            const gaitBob = isStaticStance || driveDir === 0 || !mcuCtrlOut ? 0 : Math.abs(Math.sin(state.walk.phase * Math.PI * 2)) * 3.0;
            targetBodyY = standH + Math.max(avgGroundH, maxBellyTerrain * 0.85) + gaitBob;

            const imuActive = state.walk.imuAutoLevel && ((!mech.mpuWarning && state.lastReport && state.lastReport.mpuLit) || mech.hasGyroStabilizer);
            targetPitch = (state.walk.pitchDeg * Math.PI) / 180 + (imuActive ? 0 : terrainSlopeRad);
            targetRoll = (state.walk.rollDeg * Math.PI) / 180 + (imuActive ? 0 : -terrainRollRad);

            if (!isStaticStance && driveDir !== 0 && mcuCtrlOut) {
              const freq = mcuCtrlOut.gaitFreqHz;
              if (freq > 0) state.walk.phase = (state.walk.phase + dt * freq * driveDir + 1) % 1;
            }
          }

          if (!tippedOut && state.walk.status === 'WALKING') {
            const maxCtrlAcc = Math.max(8, (100 / Math.max(15, mech.peakLoadPct)) * 28);
            const gyroGain = (mech.hasGyroStabilizer && state.mainSwitchOn) ? 1.0 : 0;
            const isContinuousSurface = state.walk.terrain === 'flat' || state.walk.terrain === 'ramp' || state.walk.terrain === 'bumpy' || state.walk.terrain === 'camber' || state.walk.terrain === 'trench' || state.walk.terrain === 'slalom';
            const chassisSink = (isContinuousSurface || Math.max(frontH, rearH, leftH, rightH, maxBellyTerrain) <= 2) ? surf.sinkMm : 0;
            const pr = phys.stepPhysics(dt, {
              status: 'WALKING',
              standYMm: standH + baseTerrainCenter,
              minBellyYMm: bellyMinY,
              targetYMm: targetBodyY - chassisSink,
              targetZMm: targetZ,
              targetPitchRad: targetPitch,
              targetRollRad: targetRoll,
              targetYawRad: (state.walk.yawDeg * Math.PI) / 180,
              torqueReserve,
              isBiped: state.walk.gait === 'rearup',
              isTripod: state.walk.gait === 'tripod',
              trackZ: state.walk.gait === 'rearup' || state.walk.gait === 'tripod',
              isStepping: driveDir !== 0 && state.walk.gait !== 'stand',
              surfaceRollNoise: surf.rollNoise,
              surfaceLateralSlip: surf.lateralSlip,
              maxCtrlAcc,
              gyroStabilizerGain: gyroGain,
              imuGainMul: mech.hasBno085 ? 1.35 : 1.0,
              yawGainMul: mech.hasGps ? 1.25 : 1.0,
              envMode: state.envMode,
              mcuRuntime,
              mcuLoopHz: state.mcu.loopHz,
              servosArmed: Boolean(mcuRuntime && mcuRuntime.ok && mcuRuntime.hasIkStep && state.walk.servosArmed !== false),
              imuFault: Boolean(mech.mpuWarning),
              imuBiasRollRad: state.hardware.imuBiasRollRad,
              imuBiasPitchRad: state.hardware.imuBiasPitchRad,
              imuRawOffsetRoll: state.envMode === 'real' ? 0.022 : 0,
              imuRawOffsetPitch: state.envMode === 'real' ? -0.018 : 0,
              hasBno085: mech.hasBno085,
              hasFsrHub: mech.hasFsrHub,
              hasElrsRx: mech.hasElrsRx,
              hasIna219: mech.hasIna219,
              hasAs5600: mech.hasAs5600,
              hasDualUbec: mech.hasDualUbec,
              dof: state.frame.dof === 8 ? 8 : 12,
              busCurrentA: state.walk.estBusCurrentA,
              battVoltV: state.hardware.battVoltV,
              servoTempC: state.hardware.servoTempC,
              slopeSlipFrac: state.walk.slopeSlipFrac || 0,
              distanceCm: state.walk.distanceCm || 0,
              ubecSag: state.walk.ubecSag
            });
            state.walk.gyroActive = gyroGain > 0;
            state.walk.gyroTorqueNm = pr.gyroTorqueNm || 0;
            state.mcu.lastTelemetry = pr.mcuTelemetry || null;
            if (state.mcu.open && pr.mcuTelemetry) {
              const telEl = document.getElementById('sbMcuTelemetry');
              if (telEl) {
                const rD = ((pr.rollRad || 0) * 180 / Math.PI).toFixed(1);
                const pD = ((pr.pitchRad || 0) * 180 / Math.PI).toFixed(1);
                const cR = Math.round(pr.mcuTelemetry.rollAcc || 0);
                const cP = Math.round(pr.mcuTelemetry.pitchAcc || 0);
                const gNm = (pr.gyroTorqueNm || 0).toFixed(2);
                const nStr = state.envMode === 'real' ? `Real ±${(pr.mcuTelemetry.imuNoiseRad * 180 / Math.PI).toFixed(2)}°` : 'Lab (Ideal)';
                telEl.textContent = `R:${rD}° P:${pD}° | LegCmd:${cR}/${cP} | Gyro:${gNm}Nm | ${nStr} ${state.mcu.loopHz}Hz`;
              }
            }
            const irlVEl = document.getElementById('sbIrlVoltOut');
            if (irlVEl) irlVEl.textContent = `${state.hardware.battVoltV.toFixed(2)}V (${Math.round(state.hardware.battSocPct)}%)`;
            const irlTEl = document.getElementById('sbIrlTempOut');
            if (irlTEl) {
              irlTEl.textContent = `${Math.round(state.hardware.servoTempC)}°C`;
              irlTEl.className = state.hardware.servoTempC >= 65 ? 'text-lab-rose' : 'text-sky-300';
            }

            state.walk.yMm = pr.yMm;
            state.walk.zMm = pr.zMm;
            state.walk.vyMm = pr.vyMm;
            state.walk.vzMm = pr.vzMm;
            state.walk.simPitchRad = pr.pitchRad;
            state.walk.simRollRad = pr.rollRad;
            state.walk.vPitchRad = pr.vPitchRad;
            state.walk.vRollRad = pr.vRollRad;

            const avgTerrainEst = (getTerrainHeight(-xSpan, 0) + getTerrainHeight(xSpan, 0)) * 0.5;
            const bellyOverrun = maxBellyTerrain > standH + avgTerrainEst + mech.lowestLocalY + 4;
            if (bellyOverrun || (pr.bellyContact && state.walk.yMm < bellyMinY + 1)) {
              state.walk.bellyHit = true;
              state.walk.collisionLabel = 'BELLY BLOCKED BY OBSTACLE';
              state.walk.blockedTimer = 0.20;
              state.walk.vxMm = 0;
            } else if (state.walk.stumbleTimer <= 0 && state.walk.blockedTimer <= 0) {
              state.walk.collisionLabel = '';
            }

            if (state.walk.gait === 'rearup') {
              const lateralOut = Math.abs(state.walk.zMm) > zSpan * 0.72;
              const rollLim = mech.hasGyroStabilizer ? 0.46 : 0.36;
              const rollFall = Math.abs(state.walk.simRollRad) > rollLim;
              const pitchFall = (state.walk.simPitchRad < 0.42 && state.walk.vPitchRad < -0.35) || state.walk.simPitchRad > 1.48;
              if (lateralOut || rollFall || pitchFall) {
                state.walk.status = 'TIPPED';
                state.walk.tippedTimer = 0;
                state.walk.recoverFailedReason = '';
                state.walk.tippedRollDir = Math.abs(state.walk.simRollRad) > 0.2
                  ? Math.sign(state.walk.simRollRad)
                  : (Math.abs(state.walk.zMm) > 8 ? Math.sign(state.walk.zMm) : 0);
                state.walk.tippedReason = (rollFall || lateralOut) ? 'PUSHED / LATERAL TIP' : 'LOST 2-LEG BALANCE';
                renderLeftPanel();
              }
            } else if (state.walk.gait === 'tripod') {
              const rollLim = mech.hasGyroStabilizer ? 0.56 : 0.30;
              const pitchLim = mech.hasGyroStabilizer ? 0.56 : 0.34;
              const lateralLim = zSpan * (mech.hasGyroStabilizer ? 0.90 : 0.72);
              const lateralTriOut = Math.abs(state.walk.zMm - (-zSpan * 0.22)) > lateralLim;
              if (Math.abs(state.walk.simRollRad) > rollLim || Math.abs(state.walk.simPitchRad) > pitchLim || lateralTriOut) {
                state.walk.status = 'TIPPED';
                state.walk.tippedTimer = 0;
                state.walk.recoverFailedReason = '';
                state.walk.tippedRollDir = Math.abs(state.walk.simRollRad) > 0.15
                  ? Math.sign(state.walk.simRollRad)
                  : Math.sign(state.walk.zMm + zSpan * 0.22) || 1;
                state.walk.tippedReason = 'LOST 3-LEG BALANCE';
                renderLeftPanel();
              }
            } else if (Math.abs(state.walk.simRollRad) > 0.55 || Math.abs(state.walk.simPitchRad) > 0.58) {
              state.walk.status = 'TIPPED';
              state.walk.tippedTimer = 0;
              state.walk.recoverFailedReason = '';
              state.walk.tippedRollDir = Math.abs(state.walk.simRollRad) > 0.4 ? Math.sign(state.walk.simRollRad) : 0;
              state.walk.tippedReason = 'EXCESSIVE TILT';
              renderLeftPanel();
            }
          }
        }
      }
    } else {
      state.walk.yMm = standH + baseTerrainCenter;
      state.walk.vyMm = 0;
      state.walk.vxMm = 0;
      state.walk.zMm = 0;
      state.walk.vzMm = 0;
      state.walk.prevBipedStanceLeg = -1;
    state.walk.prevTripodStanceKey = '';
    state.walk.gyroTorqueNm = 0;
      state.walk.prevTripodStanceKey = '';
      state.walk.gyroActive = Boolean(mech.hasGyroStabilizer && state.mainSwitchOn);
      state.walk.gyroTorqueNm = 0;
      state.walk.simPitchRad = (state.walk.pitchDeg * Math.PI) / 180;
      state.walk.simRollRad = (state.walk.rollDeg * Math.PI) / 180;
      state.walk.vPitchRad = 0;
      state.walk.vRollRad = 0;
      state.walk.stepClipped = false;
      state.walk.collisionLabel = '';
      phys.resetPose(state.walk.yMm, state.walk.simPitchRad, state.walk.simRollRad, 0, (state.walk.yawDeg * Math.PI) / 180);
    }

    // Scroll floor grid / terrain visually under walking robot
    const scrollMm = getTerrainScrollMm();
    const scrollZMm = state.walk.lateralZMm || 0;
    if (activeScrollTextures.length) {
      const texOffX = (((scrollMm / 112.5) % 1) + 1) % 1;
      const texOffY = (((scrollZMm / 112.5) % 1) + 1) % 1;
      for (let ti = 0; ti < activeScrollTextures.length; ti++) {
        activeScrollTextures[ti].offset.x = texOffX;
        activeScrollTextures[ti].offset.y = texOffY;
      }
    }
    if (state.walk.terrain === 'flat') {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
    } else if (state.walk.terrain === 'ramp' && rampGridMesh) {
      const stepOffset = -(scrollMm % 20);
      const slopeRad = (state.walk.rampDeg * Math.PI) / 180;
      rampGridMesh.position.x = stepOffset * Math.cos(slopeRad);
      rampGridMesh.position.y = 0.3 + stepOffset * Math.sin(slopeRad);
    } else if (state.walk.terrain === 'step' && stepGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
      stepGroup.position.x = -(scrollMm % STEP_PERIOD_MM);
    } else if (state.walk.terrain === 'stairs' && stairsGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
      stairsGroup.position.x = -(scrollMm % STAIRS_PERIOD_MM);
    } else if (state.walk.terrain === 'bumpy' && bumpyGeo) {
      const pos = bumpyGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        pos.setY(i, Math.sin((vx + scrollMm) * 0.08) * 7 + Math.cos((vz + scrollZMm) * 0.09) * 5);
      }
      pos.needsUpdate = true;
      bumpyGeo.computeVertexNormals();
    } else if (state.walk.terrain === 'camber' && camberGridMesh) {
      camberGridMesh.position.x = -(scrollMm % 20);
    } else if (state.walk.terrain === 'rocky' && rockyGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
      rockyGroup.position.x = -(scrollMm % ROCKY_PERIOD_MM);
      rockyGroup.position.z = -scrollZMm;
    } else if (state.walk.terrain === 'obstacles' && obstaclesGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
      obstaclesGroup.position.x = -(scrollMm % ROCKY_PERIOD_MM);
      obstaclesGroup.position.z = -scrollZMm;
    } else if (state.walk.terrain === 'logs' && logsGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
      logsGroup.position.x = -(scrollMm % LOG_PERIOD_MM);
    } else if (state.walk.terrain === 'trench' && trenchGroup) {
      trenchGroup.position.x = -(scrollMm % TRENCH_PERIOD_MM);
    } else if (state.walk.terrain === 'slalom' && slalomGroup) {
      if (slalomDeckGroup) slalomDeckGroup.position.z = -scrollZMm;
      slalomGroup.position.x = -(scrollMm % SLALOM_PERIOD_MM);
      slalomGroup.position.z = -scrollZMm;
    } else if (state.walk.terrain === 'rubble' && rubbleGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      gridHelper.position.z = -(scrollZMm % 20);
      rubbleGroup.position.x = -(scrollMm % RUBBLE_PERIOD_MM);
      rubbleGroup.position.z = -scrollZMm;
    }

    chassisGroup.position.set(0, state.walk.yMm, state.walk.zMm);
    chassisGroup.rotation.set(state.walk.simRollRad, (state.walk.yawDeg * Math.PI) / 180, state.walk.simPitchRad);
    chassisGroup.updateMatrixWorld(true);

    const activeSurf = getActiveSurface();
    const isBipedBalanceOnly = state.walk.gait === 'rearup' && driveDir === 0;
    const canStepLegs = state.walk.status === 'WALKING' && !isStaticStance && !isBipedBalanceOnly && driveDir !== 0 && Boolean(mcuCtrlOut);
    const strideHalf = canStepLegs ? mcuCtrlOut.strideMm : 0;
    const liftH = canStepLegs ? mcuCtrlOut.stepLiftMm : 0;
    let mcuGaitOut = null;
    if (state.walk.status === 'WALKING' && state.walk.gait !== 'rearup' && mcuRuntime && mcuRuntime.ok && mcuRuntime.hasGaitStep) {
      try {
        mcuGaitOut = mcuRuntime.stepGait({
          dt: 0,
          gaitPhase: state.walk.phase,
          gaitId,
          driveDir,
          strideMm: strideHalf,
          stepLiftMm: liftH,
          gaitFreqHz: mcuCtrlOut ? mcuCtrlOut.gaitFreqHz : 0
        });
      } catch (_) {
        mcuGaitOut = null;
      }
    }
    const reqStepH = state.walk.terrain === 'stairs'
      ? Math.max(8, Math.round(state.walk.stepHeightMm * 0.7))
      : state.walk.terrain === 'logs'
        ? Math.max(...getLogRadii())
        : (state.walk.terrain === 'obstacles' || state.walk.terrain === 'slalom')
          ? state.walk.obstacleHeightMm
          : state.walk.stepHeightMm;
    state.walk.stepClipped = canStepLegs &&
      (state.walk.terrain === 'step' || state.walk.terrain === 'stairs' || state.walk.terrain === 'obstacles' || state.walk.terrain === 'logs' || state.walk.terrain === 'slalom') &&
      reqStepH > liftH + 2;
    const legJitter = state.lastReport && state.lastReport.status === 'missing_gnd' ? (Math.random() - 0.5) * 14 : 0;

    // Order legs clockwise around perimeter for clean Support Polygon loop: FL -> FR -> RR -> RL
    const orderIdx = [0, 1, 3, 2];
    const footResults = [];
    const legTargets = [];
    let anyJointClamped = false;

    const isDiscreteTerrain = state.walk.terrain === 'step' || state.walk.terrain === 'stairs' || state.walk.terrain === 'rocky' || state.walk.terrain === 'obstacles' || state.walk.terrain === 'logs' || state.walk.terrain === 'rubble' || state.walk.terrain === 'slalom';
    const yawRadK = (state.walk.yawDeg * Math.PI) / 180;
    const cosYK = Math.cos(yawRadK);
    const sinYK = Math.sin(yawRadK);

    // Foothold selection for walking legs. A swinging foot never dips below pit rims,
    // and a foot that would land in a gap slides to the nearest solid rim at touchdown
    // and stays there for the stance. After lift-off the correction fades out.
    const FOOTHOLD_SLIDE_MM_S = 600;
    const FOOTHOLD_SEARCH_MM = 44;
    function placeWalkingFoot(idx, localX, localZ, onGround) {
      if (onGround && footholdShiftTarget[idx] === null) {
        footholdShiftTarget[idx] = 0;
        const p = toYawWorld(localX, localZ);
        if (!isSolidFoothold(p.x, p.z)) {
          for (let d = 2; d <= FOOTHOLD_SEARCH_MM; d += 2) {
            const fwd = toYawWorld(localX + d, localZ);
            if (isSolidFoothold(fwd.x, fwd.z)) { footholdShiftTarget[idx] = d; break; }
            const back = toYawWorld(localX - d, localZ);
            if (isSolidFoothold(back.x, back.z)) { footholdShiftTarget[idx] = -d; break; }
          }
        }
      } else if (!onGround) {
        footholdShiftTarget[idx] = null;
      }
      const target = onGround ? footholdShiftTarget[idx] : 0;
      const maxStep = FOOTHOLD_SLIDE_MM_S * Math.max(dt, 0.001);
      footholdShift[idx] += Math.max(-maxStep, Math.min(maxStep, target - footholdShift[idx]));
      const p = toYawWorld(localX + footholdShift[idx], localZ);
      return { fx: p.x, fz: p.z, groundH: getFootholdHeight(p.x, p.z) };
    }

    legHandles.forEach((lg, idx) => {
      let footWorld;
      let onGround = true;
      let fx, fz, groundH, ly = 0;

      if (state.walk.status === 'STALL' || state.walk.status === 'TIPPED') {
        const wPt = toYawWorld(lg.localHip.x + lg.sx * 16, lg.localHip.z + lg.sz * 24);
        fx = wPt.x;
        fz = wPt.z;
        groundH = getTerrainHeight(fx, fz);
        footWorld = new THREE.Vector3(fx, groundH + FOOT_RADIUS_MM, fz);
        onGround = false;
      } else if (state.walk.status === 'RECOVERING') {
        const stg = state.walk.recoverStage;
        const sideMult = stg === 'roll_push' ? 28 : stg === 'tuck' ? -8 : 0;
        const liftOff = stg === 'tuck' ? 12 : 0;
        const wPt = toYawWorld(lg.localHip.x, lg.localHip.z + lg.sz * sideMult);
        fx = wPt.x;
        fz = wPt.z;
        groundH = getTerrainHeight(fx, fz);
        footWorld = new THREE.Vector3(fx, groundH + FOOT_RADIUS_MM + liftOff, fz);
        onGround = stg === 'stand_up';
      } else if (state.walk.status === 'WALKING' && state.walk.gait === 'rearup') {
        if (lg.sx < 0) {
          let sx = 0;
          if (canStepLegs || isBipedBalanceOnly) {
            const bipedStride = canStepLegs ? Math.min(18, (Number(state.walk.strideLenMm) || 30) * 0.55) : 0;
            const microLift = canStepLegs ? liftH : 6;
            const pOff = idx === 2 ? 0.0 : 0.5;
            const p = (state.walk.phase + pOff) % 1;
            const biDuty = 0.55;
            if (p < biDuty) {
              sx = bipedStride * (1 - 2 * (p / biDuty));
              onGround = true;
            } else {
              const u = (p - biDuty) / (1 - biDuty);
              sx = bipedStride * (-1 + 2 * u);
              ly = Math.sin(u * Math.PI) * microLift;
              onGround = false;
            }
          }
          const wPt = toYawWorld(-4 + sx, lg.localHip.z);
          fx = wPt.x;
          fz = wPt.z;
          groundH = getTerrainHeight(fx, fz);
          footWorld = new THREE.Vector3(fx, groundH + FOOT_RADIUS_MM + ly, fz);
        } else {
          const frontHipW = lg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
          const armSwing = (canStepLegs || isBipedBalanceOnly)
            ? Math.sin((state.walk.phase + (idx === 0 ? 0.5 : 0)) * Math.PI * 2) * (canStepLegs ? 10 : 4)
            : 0;
          const wOff = toYawWorld(14 + armSwing, 0);
          fx = frontHipW.x + wOff.x;
          fz = frontHipW.z + wOff.z;
          footWorld = new THREE.Vector3(fx, frontHipW.y - 44 + Math.abs(armSwing) * 0.3, fz);
          onGround = false;
        }
      } else if (state.walk.status === 'WALKING' && state.walk.gait === 'tripod') {
        if (idx === 1) {
          const frontHipW = lg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
          const wOff = toYawWorld(28, 0);
          fx = frontHipW.x + wOff.x;
          fz = frontHipW.z + wOff.z;
          const minObsClearY = getTerrainHeight(fx, fz) + FOOT_RADIUS_MM + 24;
          footWorld = new THREE.Vector3(fx, Math.max(frontHipW.y - 10, minObsClearY), fz);
          onGround = false;
        } else {
          let sx = 0;
          if (mcuGaitOut) {
            const turnDiff = mcuCtrlOut ? Math.max(-0.35, Math.min(0.35, (mcuCtrlOut.yawRateDeg || 0) / 110)) : 0;
            sx = (mcuGaitOut.footX[idx] || 0) * (1 + lg.sz * turnDiff);
            ly = mcuGaitOut.footLift[idx] || 0;
            onGround = mcuGaitOut.legOnGround[idx];
          }
          const fp = placeWalkingFoot(idx, lg.localHip.x + sx + legJitter, lg.localHip.z, onGround);
          fx = fp.fx;
          fz = fp.fz;
          groundH = fp.groundH;
          const footSink = (onGround && (!isDiscreteTerrain || groundH <= 2)) ? activeSurf.sinkMm : 0;
          footWorld = new THREE.Vector3(fx, groundH - footSink + FOOT_RADIUS_MM + ly, fz);
        }
      } else {
        let sx = 0;
        if (mcuGaitOut) {
          const turnDiff = mcuCtrlOut ? Math.max(-0.35, Math.min(0.35, (mcuCtrlOut.yawRateDeg || 0) / 110)) : 0;
          sx = (mcuGaitOut.footX[idx] || 0) * (1 + lg.sz * turnDiff);
          ly = mcuGaitOut.footLift[idx] || 0;
          onGround = mcuGaitOut.legOnGround[idx];
        }
        const fp = placeWalkingFoot(idx, lg.localHip.x + sx + legJitter, lg.localHip.z, onGround);
        fx = fp.fx;
        fz = fp.fz;
        groundH = fp.groundH;
        const footSink = (onGround && (!isDiscreteTerrain || groundH <= 2)) ? activeSurf.sinkMm : 0;
        footWorld = new THREE.Vector3(fx, groundH - footSink + FOOT_RADIUS_MM + ly, fz);
      }

      // Hard Solid Foot-vs-Obstacle Blocking (only on discrete steps/stairs/rocks/hurdles/logs/rubble)
      const isLiftedUnusedPaw = (state.walk.gait === 'rearup' && lg.sx > 0) || (state.walk.gait === 'tripod' && idx === 1);
      if (state.walk.status === 'WALKING' && !onGround && !isLiftedUnusedPaw && canStepLegs && isDiscreteTerrain) {
        const swingStartX = fx - Math.sign(driveDir || 1) * 12;
        const startGroundH = getTerrainHeight(swingStartX, fz);
        const obsAhead = Math.max(
          getTerrainHeight(fx, fz),
          getTerrainHeight(fx + FOOT_RADIUS_MM, fz),
          getTerrainHeight(fx + FOOT_RADIUS_MM + 4, fz)
        );
        const stepRise = obsAhead - startGroundH;
        if (stepRise > 4 && stepRise > liftH + 2) {
          fx = Math.min(fx, lg.localHip.x);
          const blockedGroundH = getTerrainHeight(fx, fz);
          footWorld = new THREE.Vector3(fx, blockedGroundH + FOOT_RADIUS_MM + ly, fz);
          state.walk.blockedTimer = 0.22;
          state.walk.stumbleTimer = 0.35;
          state.walk.vxMm = 0;
          phys.applyFootCollisionImpulse(lg.sz);
          state.walk.stepClipped = true;
          state.walk.collisionLabel = 'FOOT BLOCKED BY OBSTACLE';
        } else if (stepRise > 0) {
          footWorld.y = Math.max(footWorld.y, obsAhead + FOOT_RADIUS_MM);
        }
      }
      if (state.walk.status === 'WALKING' && !onGround && !isLiftedUnusedPaw && canStepLegs && activeSurf.snagMinLiftMm > 0 && liftH < activeSurf.snagMinLiftMm) {
        if (state.walk.stumbleTimer <= 0.01) {
          phys.applyFootCollisionImpulse(lg.sz * 0.22);
          state.walk.stumbleTimer = 0.35;
        } else {
          state.walk.stumbleTimer = Math.max(state.walk.stumbleTimer, 0.22);
        }
        state.walk.vxMm *= 0.68;
        state.walk.collisionLabel = `FOOT SNAGGED (${activeSurf.shortLabel})`;
      }

      const hipW = lg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
      const wx = footWorld.x - hipW.x;
      const dy = footWorld.y - hipW.y;
      const wz = footWorld.z - hipW.z;
      const dx = wx * cosYK - wz * sinYK;
      const dz = wx * sinYK + wz * cosYK;
      legTargets[idx] = { lg, idx, footWorld, onGround, isLiftedUnusedPaw, dx, dy, dz };
    });

    if (!state.walk.active) {
      // Static build-bench pose slider preview
      legTargets.forEach((t) => {
        const ikRes = solveLegPose(t.lg, t.footWorld, l1, l2, kneeDir, dt);
        if (ikRes && ikRes.clamped) anyJointClamped = true;
        prevFootLocalX[t.idx] = null;
        prevFootOnGround[t.idx] = false;
        footResults[t.idx] = { footWorld: t.footWorld, onGround: t.onGround };
      });
    } else {
      let ikOut = null;
      if (mcuRuntime && mcuRuntime.ok && mcuRuntime.hasIkStep) {
        try {
          ikOut = mcuRuntime.stepIk({
            dt,
            dof: state.frame.dof === 8 ? 8 : 12,
            l1Mm: l1,
            l2Mm: l2,
            kneeDir,
            legFootX: legTargets.map(t => t.dx),
            legFootY: legTargets.map(t => t.dy),
            legFootZ: legTargets.map(t => t.dz),
            legSideZ: legTargets.map(t => t.lg.sz)
          });
        } catch (_) {
          ikOut = null;
        }
      }
      state.walk.servosArmed = Boolean(ikOut && ikOut.servosArmed && Array.isArray(ikOut.servoDeg));
      const d2r = Math.PI / 180;
      let propelSum = 0;
      let propelCount = 0;

      legTargets.forEach((t) => {
        if (state.walk.servosArmed) {
          const base = t.idx * 3;
          const sRes = applyServoAnglesToLeg(
            t.lg,
            t.idx,
            (ikOut.servoDeg[base] || 0) * d2r,
            (ikOut.servoDeg[base + 1] || 0) * d2r,
            (ikOut.servoDeg[base + 2] || 0) * d2r,
            l1,
            dt,
            false
          );
          if (sRes && sRes.clamped) anyJointClamped = true;
          const fkX = l1 * Math.sin(t.lg.curThigh) + l2 * Math.sin(t.lg.curShin);
          if (state.walk.status === 'WALKING' && t.onGround && prevFootOnGround[t.idx] && prevFootLocalX[t.idx] !== null) {
            propelSum += -(fkX - prevFootLocalX[t.idx]);
            propelCount++;
          }
          prevFootLocalX[t.idx] = fkX;
          prevFootOnGround[t.idx] = t.onGround;

          if (state.walk.status === 'WALKING' && !t.onGround && !t.isLiftedUnusedPaw && canStepLegs && isDiscreteTerrain) {
            const pen = measureLegTerrainPenetration(t.lg, t.footWorld);
            if (pen.maxPenMm > 2.5) {
              if (state.walk.blockedTimer <= 0.02) {
                phys.applyFootCollisionImpulse(t.lg.sz);
              }
              state.walk.blockedTimer = 0.22;
              state.walk.stumbleTimer = 0.35;
              state.walk.vxMm = 0;
              state.walk.stepClipped = true;
              state.walk.collisionLabel = 'SHIN/LEG BLOCKED BY OBSTACLE';
            }
          }
        } else {
          // Blank ESP32 or disarmed servos: joints relax cleanly under gravity
          applyServoAnglesToLeg(t.lg, t.idx, 0.25, -0.9, 0.6, l1, dt, true);
          prevFootLocalX[t.idx] = null;
          prevFootOnGround[t.idx] = false;
        }
        footResults[t.idx] = { footWorld: t.footWorld, onGround: t.onGround && state.walk.servosArmed };
      });

      if (state.walk.status === 'WALKING') {
        const rawPropelSpd = (state.walk.servosArmed && propelCount > 0 && dt > 0.0005)
          ? Math.max(-220, Math.min(220, (propelSum / propelCount) / dt))
          : 0;
        const snagMul = (state.walk.collisionLabel && state.walk.collisionLabel.startsWith('FOOT SNAGGED')) ? 0.55 : 1.0;
        const effTargetSpd = rawPropelSpd * (1 - (state.walk.slopeSlipFrac || 0)) * snagMul;
        state.walk.vxMm += (effTargetSpd - state.walk.vxMm) * Math.min(1, dt * 8);
        if (!state.walk.servosArmed || (state.walk.blockedTimer > 0 && state.walk.vxMm > 0)) {
          state.walk.vxMm = 0;
        }
        const yawRadMove = (state.walk.yawDeg * Math.PI) / 180;
        state.walk.distanceCm += (state.walk.vxMm * dt * Math.cos(yawRadMove)) / 10;
        state.walk.lateralZMm = Math.max(-220, Math.min(220, (state.walk.lateralZMm || 0) + state.walk.vxMm * dt * (-Math.sin(yawRadMove))));
      }
    }
    state.walk.jointLimited = anyJointClamped;

    // Live 3D Vision / LiDAR / Sonar Rays anchored to actual mounted sensor
    while (sensorRaysGroup.children.length) {
      const ch = sensorRaysGroup.children[0];
      sensorRaysGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
    }
    if (state.mode === 'walk' && sData.hasVision && sData.rays.length) {
      const clearMat = new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.36 });
      const hitMat = new THREE.LineBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.88 });
      const activeCid = sData.hasLidar ? 'lidar' : sData.hasTof ? 'tof_array' : sData.hasRadar ? 'ld2450_radar' : sData.hasCam ? 'esp32cam' : 'hcsr04';
      const activePl = state.placements[activeCid];
      let originV;
      if (activePl && activePl.slotId) {
        const slPos = getSlotLocalPos(activePl.slotId);
        originV = chassisGroup.localToWorld(new THREE.Vector3(slPos.x, slPos.y + 8, slPos.z));
      } else {
        originV = new THREE.Vector3(0, state.walk.yMm + 16, state.walk.zMm);
      }
      sData.rays.forEach(r => {
        const endV = new THREE.Vector3(r.endX, r.hit ? Math.max(8, r.obsH) : originV.y, r.endZ);
        const geo = new THREE.BufferGeometry().setFromPoints([originV, endV]);
        sensorRaysGroup.add(new THREE.Line(geo, r.hit ? hitMat : clearMat));
      });
    }

    // Dynamic glowing 3D foot trajectory loops in Walk Test mode
    while (footPathsGroup.children.length) {
      const child = footPathsGroup.children[0];
      footPathsGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
    }
    if (state.mode === 'walk' && state.walk.showFootPaths && strideHalf > 0) {
      const pathMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.7 });
      const isBi = state.walk.gait === 'rearup';
      const isTri = state.walk.gait === 'tripod';
      const arcSpan = isBi ? Math.min(18, strideHalf * 0.55) : strideHalf;
      legHandles.forEach((lg, idx) => {
        if (isBi && lg.sx > 0) return;
        if (isTri && idx === 1) return;
        const arcCenter = isBi ? -4 : lg.localHip.x;
        const pts = [];
        for (let k = 0; k <= 16; k++) {
          const u = k / 16;
          const pxLocal = arcCenter + arcSpan * (-1 + 2 * u);
          const wPt = toYawWorld(pxLocal, lg.localHip.z);
          const py = getTerrainHeight(wPt.x, wPt.z) + FOOT_RADIUS_MM + Math.sin(u * Math.PI) * liftH;
          pts.push(new THREE.Vector3(wPt.x, py, wPt.z));
        }
        const closePt = toYawWorld(arcCenter - arcSpan, lg.localHip.z);
        pts.push(new THREE.Vector3(closePt.x, getTerrainHeight(closePt.x, closePt.z) + FOOT_RADIUS_MM, closePt.z));
        footPathsGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), pathMat));
      });
    }

    groundedFeetWorld = [];
    orderIdx.forEach(idx => {
      if (footResults[idx] && footResults[idx].onGround) {
        groundedFeetWorld.push(footResults[idx].footWorld);
      }
    });

    if (state.mode === 'walk') {
      if (state.walk.status === 'FAULT') {
        const msg = state.lastReport ? state.lastReport.badge : 'Wiring fault detected';
        setOverlayBadge(`WIRING FAULT: ${msg} — Fix in Mode C or Load Ref Build`, 'bg-rose-950/90 border-lab-rose text-rose-200');
      } else if (state.walk.status === 'STALL') {
        setOverlayBadge(`SERVO STALL (${mech.peakLoadPct}% LOAD > 100%) — Upgrade Servos or Shorten L1`, 'bg-rose-950/90 border-lab-rose text-rose-200');
      } else if (state.walk.status === 'RECOVERING') {
        setOverlayBadge(`AUTO SELF-RIGHTING (${(state.walk.recoverStage || 'TUCK').toUpperCase()}) · Rolling upright...`, 'bg-sky-950/90 border-sky-400 text-sky-200');
      } else if (state.walk.status === 'TIPPED') {
        const recNote = state.walk.recoverFailedReason ? ` · ${state.walk.recoverFailedReason}` : '';
        setOverlayBadge(`TIPPING (${state.walk.tippedReason})${recNote}`, 'bg-rose-950/90 border-lab-rose text-rose-200');
      } else if (state.walk.status === 'WALKING' && (state.walk.stumbleTimer > 0 || state.walk.bellyHit || state.walk.blockedTimer > 0)) {
        setOverlayBadge(`COLLISION: ${state.walk.collisionLabel || 'OBSTACLE BLOCKED'} · Load ${mech.peakLoadPct}%`, 'bg-rose-950/90 border-lab-rose text-rose-200');
      } else if (state.walk.status === 'WALKING' && state.walk.stepClipped) {
        setOverlayBadge(`STEP CLIPPED (${reqStepH}mm > ${liftH}mm lift) — Increase Lift or Mount Vision`, 'bg-amber-950/90 border-lab-amber text-amber-200');
      } else if (state.walk.status === 'WALKING' && isBipedBalanceOnly && state.walk.controlMode === 'auto' && !sData.hasVision) {
        setOverlayBadge(`2-LEG BALANCE (NO VISION) — Use WASD/D-Pad or Mount LiDAR/Sonar/CAM · Load ${mech.peakLoadPct}%`, 'bg-amber-950/90 border-lab-amber text-amber-200');
      } else if (state.walk.status === 'WALKING') {
        const gaitLbl = state.walk.gait === 'stand'
          ? 'STAND (4 LEGS)'
          : state.walk.gait === 'rearup'
            ? `2-LEG WALK (${sData.hasVision ? `${sData.accuracyPct}% SENSOR` : 'MANUAL'})`
            : state.walk.gait === 'tripod'
              ? '3-LEG WALK (TRIPOD)'
              : state.walk.gait.toUpperCase();
        const gyroSuffix = state.walk.gyroActive ? ' · GYRO' : '';
        const warnSuffix = state.walk.ubecSag ? ` · ⚠ UBEC ${getUbecLimitA()}A SAG` : state.walk.slopeSlipFrac > 0.05 ? ' · SLIP' : '';
        setOverlayBadge(`LIVE 3D ${gaitLbl}${gyroSuffix}${warnSuffix} · Terrain: ${state.walk.terrain.toUpperCase()} · Load ${mech.peakLoadPct}%`, 'bg-emerald-950/90 border-lab-emerald text-emerald-200');
      } else {
        setOverlayBadge('Select Terrain & click Drop & Test Walk', 'bg-lab-surface/90 border-lab-border text-lab-muted');
      }
    }

    if (gyroRotorMesh && state.mainSwitchOn) {
      gyroRotorMesh.rotation.y += dt * (14 + (state.walk.gyroTorqueNm || 0) * 45);
    }
    if (beaconLedMat) {
      const ws = state.walk.status;
      const isErr = ws === 'STALL' || ws === 'TIPPED' || ws === 'FAULT' || state.walk.blockedTimer > 0;
      const isWarn = !isErr && (ws === 'READY' || (ws === 'WALKING' && state.walk.gait === 'rearup' && state.walk.controlMode === 'auto' && !sData.hasVision));
      const colHex = !state.mainSwitchOn ? 0x1e293b : isErr ? 0xfb7185 : isWarn ? 0xfbbf24 : 0x34d399;
      beaconLedMat.color.setHex(colHex);
      beaconLedMat.emissive.setHex(state.mainSwitchOn ? colHex : 0x000000);
      beaconLedMat.emissiveIntensity = state.mainSwitchOn ? (isErr ? 1.1 : 0.75) : 0;
    }

    const smokeOn = Boolean(state.lastReport && state.lastReport.smokeTarget && state.mainSwitchOn);
    const tNow = performance.now() / 1000;
    smokeParticles.forEach(sp => {
      if (!smokeOn) { sp.material.opacity = 0; return; }
      const cycle = (tNow * 0.9 + sp.userData.seed) % 1;
      sp.position.set(Math.sin(tNow * 3 + sp.userData.seed * 6) * 8, 16 + cycle * 48, Math.cos(tNow * 2 + sp.userData.seed * 5) * 8);
      sp.scale.setScalar(0.6 + cycle * 1.4);
      sp.material.opacity = (1 - cycle) * 0.6;
    });

    updateComAndSupportVisuals();
  }

  function triggerPowerTest() {
    state.lastReport = evaluateCircuit3D();
    applyWireFeedbackVisuals();
    return state.lastReport;
  }

  function ensureWalkActiveForManualDrive() {
    if (state.walk.gait === 'stand' && state.walk.manualInput.forward !== 0) {
      state.walk.gait = 'trot';
    }
    if (!state.walk.active || state.walk.status === 'READY') {
      if (state.twinMode !== 'off') {
        state.twinMode = 'off';
        updateTwinButtons();
      }
      if (!state.mainSwitchOn) {
        state.lastReport = triggerPowerTest();
        state.walk.active = false;
        state.walk.status = 'FAULT';
        renderLeftPanel();
        return false;
      }
      const rep = triggerPowerTest();
      const canDrive = rep && (rep.status === 'ok' || rep.status === 'ok_warn6v' || rep.status === 'ok_nocap');
      if (!canDrive) {
        state.walk.active = false;
        state.walk.status = 'FAULT';
        renderLeftPanel();
        return false;
      }
      const m = computeMassAndCom();
      state.walk.active = true;
      state.walk.servosArmed = Boolean(mcuRuntime && mcuRuntime.ok && mcuRuntime.hasIkStep);
      for (let i = 0; i < 4; i++) {
        prevFootLocalX[i] = null;
        prevFootOnGround[i] = false;
      }
      if (m.marginMm < 0) {
        state.walk.status = 'TIPPED';
        state.walk.tippedReason = m.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
      } else if (m.peakLoadPct > 100) {
        state.walk.status = 'STALL';
      } else if (state.walk.gait === 'rearup' && m.mpuWarning) {
        state.walk.status = 'TIPPED';
        state.walk.tippedReason = 'NO IMU BALANCE';
      } else {
        state.walk.status = 'WALKING';
        state.walk.simRollRad = 0;
        if (state.walk.gait === 'rearup') {
          state.walk.simPitchRad = Math.max(state.walk.simPitchRad, 0.75);
          state.walk.yMm = Math.max(state.walk.yMm, getStandHeightMm() * 1.15);
        } else {
          state.walk.simPitchRad = 0;
        }
        phys.resetPose(state.walk.yMm, state.walk.simPitchRad, 0, state.walk.zMm, (state.walk.yawDeg * Math.PI) / 180);
      }
      renderLeftPanel();
    }
    return true;
  }

  function startWalkTest() {
    if (state.twinMode !== 'off') {
      state.twinMode = 'off';
      updateTwinButtons();
    }
    if (!state.mainSwitchOn) {
      state.lastReport = triggerPowerTest();
      state.walk.active = false;
      state.walk.status = 'FAULT';
      renderLeftPanel();
      return false;
    }
    const rep = triggerPowerTest();
    const canWalk = rep && (rep.status === 'ok' || rep.status === 'ok_warn6v' || rep.status === 'ok_nocap');
    if (!canWalk) {
      state.walk.active = false;
      state.walk.status = 'FAULT';
      renderLeftPanel();
      return false;
    }
    state.walk.active = true;
    state.walk.status = 'DROPPING';
    state.walk.servosArmed = Boolean(mcuRuntime && mcuRuntime.ok && mcuRuntime.hasIkStep);
    for (let i = 0; i < 4; i++) {
      prevFootLocalX[i] = null;
      prevFootOnGround[i] = false;
    }
    state.walk.yMm = getStandHeightMm() + 95;
    state.walk.vyMm = 0;
    state.walk.vxMm = 0;
    state.walk.zMm = 0;
    state.walk.vzMm = 0;
    state.walk.prevBipedStanceLeg = -1;
    state.walk.prevTripodStanceKey = '';
    state.walk.gyroTorqueNm = 0;
    state.walk.collapseFrac = 0;
    state.walk.simPitchRad = 0;
    state.walk.simRollRad = 0;
    state.walk.vPitchRad = 0;
    state.walk.vRollRad = 0;
    state.walk.distanceCm = 0;
    state.walk.lateralZMm = 0;
    state.walk.stumbleTimer = 0;
    state.walk.blockedTimer = 0;
    state.walk.bellyHit = false;
    state.walk.tippedReason = '';
    state.walk.tippedRollDir = 0;
    state.walk.tippedTimer = 0;
    state.walk.recoverStage = '';
    state.walk.recoverTimer = 0;
    state.walk.recoverAttempts = 0;
    state.walk.recoverFailedReason = '';
    state.walk.jointLimited = false;
    state.walk.ubecSag = false;
    state.walk.slopeSlipFrac = 0;
    state.walk.collisionLabel = '';
    phys.resetPose(state.walk.yMm, 0, 0, 0, (state.walk.yawDeg * Math.PI) / 180);
    renderLeftPanel();
    return true;
  }

  function renderLeftPanel() {
    const mech = computeMassAndCom();

    if (state.mode === 'frame') {
      setOverlayBadge('Mode A · Customize 3D Frame, Leg IK & Export robot_config.h', 'bg-lab-surface/90 border-lab-border text-lab-muted');
      panelLeftEl.innerHTML = `
        <h3 class="font-bold text-sm text-white">Mode A · Frame &amp; Leg Builder</h3>
        <div class="space-y-2">
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[11px]"><span class="text-lab-muted">Chassis Length</span><span class="text-white">${state.frame.length} mm</span></div>
            <input id="sbLen" type="range" min="110" max="220" step="5" value="${state.frame.length}" class="w-full" />
          </label>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[11px]"><span class="text-lab-muted">Chassis Width</span><span class="text-white">${state.frame.width} mm</span></div>
            <input id="sbWid" type="range" min="65" max="120" step="5" value="${state.frame.width}" class="w-full" />
          </label>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[11px]"><span class="text-lab-muted">Deck Spacing</span><span class="text-white">${state.frame.deckSpacing} mm</span></div>
            <input id="sbDeck" type="range" min="24" max="48" step="2" value="${state.frame.deckSpacing}" class="w-full" />
          </label>
          <div class="grid grid-cols-2 gap-2">
            <label class="block space-y-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Thigh L1</span><span class="text-white">${state.frame.l1}mm</span></div>
              <input id="sbL1" type="range" min="40" max="90" step="2" value="${state.frame.l1}" class="w-full" />
            </label>
            <label class="block space-y-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Shin L2</span><span class="text-white">${state.frame.l2}mm</span></div>
              <input id="sbL2" type="range" min="40" max="90" step="2" value="${state.frame.l2}" class="w-full" />
            </label>
          </div>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[11px]"><span class="text-lab-muted">Hip Offset</span><span class="text-white">${state.frame.hipOffset} mm</span></div>
            <input id="sbHip" type="range" min="15" max="35" step="1" value="${state.frame.hipOffset}" class="w-full" />
          </label>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Frame Material</span>
          <div class="grid grid-cols-3 gap-1.5">
            ${Object.values(MATERIALS).map(m => `
              <button type="button" data-sb-mat="${m.id}" class="ui-btn px-2 py-1.5 font-mono text-[10px] ${state.frame.material === m.id ? 'ui-btn-active' : ''}">${m.name}</button>
            `).join('')}
          </div>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Knee Direction</span>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-sb-knee="dog" class="ui-btn px-2 py-1.5 text-[11px] ${state.frame.kneeDir === 'dog' ? 'ui-btn-active' : ''}">Dog (Backward)</button>
            <button type="button" data-sb-knee="insect" class="ui-btn px-2 py-1.5 text-[11px] ${state.frame.kneeDir === 'insect' ? 'ui-btn-active' : ''}">Insect (Forward)</button>
          </div>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">DOF Configuration</span>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" data-sb-dof="12" class="ui-btn px-2 py-1.5 text-[11px] ${state.frame.dof !== 8 ? 'ui-btn-active' : ''}">12-DOF (3/leg)</button>
            <button type="button" data-sb-dof="8" class="ui-btn px-2 py-1.5 text-[11px] ${state.frame.dof === 8 ? 'ui-btn-active' : ''}">8-DOF (2/leg)</button>
          </div>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">${state.frame.dof === 8 ? '8×' : '12×'} Servo Class</span>
          <div class="space-y-1">
            ${Object.values(SERVO_CLASSES).map(s => `
              <button type="button" data-sb-srv="${s.id}" class="w-full text-left ui-btn px-2.5 py-1.5 font-mono text-[11px] ${state.frame.servoId === s.id ? 'ui-btn-active' : ''}">${s.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="pt-2 border-t border-lab-border flex flex-wrap gap-1.5">
          <button type="button" id="sbExpCfgBtn" class="ui-btn-primary flex-1 py-1.5 font-mono text-[11px]">Export robot_config.h</button>
          <button type="button" id="sbSyncCfgBtn" class="ui-btn px-2.5 py-1.5 font-mono text-[11px]">Sync to Folder</button>
        </div>
      `;

      const bindSlider = (id, key) => {
        document.getElementById(id).addEventListener('input', e => {
          state.frame[key] = Number(e.target.value);
          rebuildRobotGeometry();
          renderLeftPanel();
        });
      };
      bindSlider('sbLen', 'length');
      bindSlider('sbWid', 'width');
      bindSlider('sbDeck', 'deckSpacing');
      bindSlider('sbL1', 'l1');
      bindSlider('sbL2', 'l2');
      bindSlider('sbHip', 'hipOffset');
      panelLeftEl.querySelectorAll('[data-sb-mat]').forEach(b => b.addEventListener('click', () => { state.frame.material = b.dataset.sbMat; rebuildRobotGeometry(); renderLeftPanel(); }));
      panelLeftEl.querySelectorAll('[data-sb-knee]').forEach(b => b.addEventListener('click', () => { state.frame.kneeDir = b.dataset.sbKnee; rebuildRobotGeometry(); renderLeftPanel(); }));
      panelLeftEl.querySelectorAll('[data-sb-dof]').forEach(b => b.addEventListener('click', () => { state.frame.dof = Number(b.dataset.sbDof) === 8 ? 8 : 12; rebuildRobotGeometry(); renderLeftPanel(); }));
      panelLeftEl.querySelectorAll('[data-sb-srv]').forEach(b => b.addEventListener('click', () => { state.frame.servoId = b.dataset.sbSrv; rebuildRobotGeometry(); renderLeftPanel(); }));
      document.getElementById('sbExpCfgBtn').addEventListener('click', () => {
        if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.downloadFile === 'function') {
          window.quadrupedAppBridge.downloadFile('robot_config.h', getRobotConfigHeader());
        }
      });
      document.getElementById('sbSyncCfgBtn').addEventListener('click', async () => {
        const d = window.quadrupedDesktop;
        if (!d) return;
        let folder = await d.getProjectFolder();
        if (!folder) {
          const picked = await d.pickProjectFolder();
          if (!picked || !picked.selected) return;
        }
        const res = await d.syncToFolder('robot_config.h', getRobotConfigHeader());
        if (window.quadrupedAppBridge) {
          window.quadrupedAppBridge.showToast(res && res.synced ? 'Synced robot_config.h → project folder' : 'Sync failed.');
        }
      });
    } else if (state.mode === 'layout') {
      setOverlayBadge('Mode B · Click 3D part to select · Click deck pad to move or swap', 'bg-lab-surface/90 border-lab-border text-lab-accent');
      const curPl = state.placements[state.selectedCompId] || { slotId: '', rotDeg: 0 };
      const selMeta = COMP_MAP[state.selectedCompId];
      panelLeftEl.innerHTML = `
        <h3 class="font-bold text-sm text-white">Mode B · 3D Component Placement</h3>
        <div class="p-2.5 rounded-lg bg-lab-surface border border-lab-border font-mono text-[11px] space-y-1">
          <div>Total Mass: <strong id="sbModeBMassOut" class="text-white">${mech.totalMass}g</strong> · CoG: <strong id="sbModeBCogOut" class="text-lab-accent">X=${mech.comX.toFixed(1)}mm, Z=${mech.comZ.toFixed(1)}mm</strong></div>
          <div>Support Margin: <strong id="sbModeBMarginOut" class="${mech.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald'}">${mech.marginMm.toFixed(1)} mm</strong></div>
          ${mech.mpuWarning ? `<div class="text-lab-amber">⚠ ${mech.mpuWarning}</div>` : `<div class="text-lab-emerald">✓ ${mech.hasBno085 ? 'BNO085 9-DOF' : 'MPU6050'} aligned forward (+X)</div>`}
        </div>

        <div class="space-y-1.5">
          <button type="button" id="sbAutoConfigureBtn" class="w-full ui-btn-primary py-2 text-xs font-semibold">⚡ Auto-Configure Layout</button>
          <div class="flex items-center justify-between">
            <span class="font-mono text-[10px] uppercase text-lab-muted">Layout Presets</span>
            <button type="button" id="sbLayoutGhostBtn" class="ui-btn px-2 py-0.5 font-mono text-[10px] ${state.ghostFrame ? 'ui-btn-active' : ''}">Ghost Deck: ${state.ghostFrame ? 'ON' : 'OFF'}</button>
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            ${Object.entries(LAYOUT_PRESETS).map(([k, p]) => `
              <button type="button" data-sb-preset="${k}" class="ui-btn px-2 py-1.5 font-mono text-[10px] text-white">${p.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="p-2.5 rounded-lg bg-sky-950/30 border border-sky-500/35 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <strong class="text-xs text-white">${selMeta.name}</strong>
            <span class="font-mono text-[10px] text-lab-accent">${getComponentMassG(selMeta.id)}g</span>
          </div>
          <div class="text-[11px] text-lab-fg leading-snug">${selMeta.desc}</div>
          <div class="font-mono text-[10px] text-lab-amber">Pins: ${selMeta.pinsInfo}</div>
          <div class="text-[10px] text-lab-muted">${selMeta.placementTip}</div>
          ${state.selectedCompId === 'payload_block' ? `
            <label class="block pt-1 border-t border-sky-500/20 space-y-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-amber">Payload Weight (g)</span><span id="sbCustomMassVal" class="text-white">${state.customPayloadMassG}g</span></div>
              <input id="sbCustomMassIn" type="number" min="10" max="1500" step="10" value="${state.customPayloadMassG}" class="w-full bg-lab-surface border border-lab-border rounded px-2 py-1 font-mono text-xs text-white" />
            </label>` : ''}
        </div>

        ${[
          { title: 'Core Electronics (Click to Edit / Add / Remove)', items: COMPONENTS_META.filter(c => !c.optional) },
          { title: 'Optional Add-Ons & Payload', items: COMPONENTS_META.filter(c => c.optional) }
        ].map(sec => `
          <div class="space-y-1">
            <span class="font-mono text-[10px] uppercase text-lab-muted">${sec.title}</span>
            <div class="grid grid-cols-1 gap-1">
              ${sec.items.map(c => {
                const pl = state.placements[c.id];
                const isPlaced = Boolean(pl && pl.slotId && SLOT_MAP[pl.slotId]);
                const sl = isPlaced ? SLOT_MAP[pl.slotId].label : 'Unplaced';
                return `
                  <div class="flex items-center gap-1">
                    <button type="button" data-sb-comp="${c.id}" class="flex-1 min-w-0 text-left ui-btn px-2 py-1.5 flex items-center justify-between gap-1.5 ${state.selectedCompId === c.id ? 'ui-btn-active' : ''}">
                      <span class="font-semibold text-white truncate">${c.name} <span class="font-mono text-[10px] text-lab-muted">(${getComponentMassG(c.id)}g)</span></span>
                      <span class="font-mono text-[9px] ${isPlaced ? 'text-lab-accent' : 'text-lab-muted'} shrink-0">${sl}</span>
                    </button>
                    ${isPlaced
                      ? `<button type="button" data-sb-rem-comp="${c.id}" class="ui-btn px-2 py-1.5 font-mono text-[10px] text-lab-rose shrink-0" title="Remove from chassis">Remove</button>`
                      : `<button type="button" data-sb-add-comp="${c.id}" class="ui-btn px-2 py-1.5 font-mono text-[10px] text-lab-emerald shrink-0" title="Add to chassis">+ Add</button>`}
                  </div>`;
              }).join('')}
            </div>
          </div>
        `).join('')}

        <div class="space-y-1.5 pt-1 border-t border-lab-border">
          <div class="flex items-center justify-between">
            <span class="font-mono text-[10px] uppercase text-lab-muted">Slot for ${selMeta.name}</span>
            <button type="button" id="sbRotateCompBtn" class="ui-btn px-2 py-0.5 font-mono text-[10px]">Rotate 90° (${curPl.rotDeg || 0}°)</button>
          </div>
          <select id="sbSlotSelect" class="w-full bg-lab-surface border border-lab-border rounded-lg px-2.5 py-1.5 font-mono text-xs text-white">
            <option value="" ${!curPl.slotId ? 'selected' : ''}>— Unplaced (Remove from chassis) —</option>
            ${SLOTS.map(s => {
              const occId = getSlotOccupant(s.id);
              const occTag = occId && occId !== state.selectedCompId ? ` (Swap: ${COMP_MAP[occId].name})` : occId === state.selectedCompId ? ' (Current)' : ' (Empty)';
              return `<option value="${s.id}" ${curPl.slotId === s.id ? 'selected' : ''}>${s.label}${occTag}</option>`;
            }).join('')}
          </select>
        </div>
      `;

      document.getElementById('sbAutoConfigureBtn')?.addEventListener('click', () => {
        autoConfigureLayout();
      });
      panelLeftEl.querySelectorAll('[data-sb-preset]').forEach(b => b.addEventListener('click', () => {
        applyLayoutPreset(b.dataset.sbPreset);
      }));
      document.getElementById('sbLayoutGhostBtn').addEventListener('click', () => {
        state.ghostFrame = !state.ghostFrame;
        const topGhost = document.getElementById('sbGhostBtn');
        if (topGhost) topGhost.classList.toggle('ui-btn-active', state.ghostFrame);
        rebuildRobotGeometry();
        renderLeftPanel();
      });
      panelLeftEl.querySelectorAll('[data-sb-comp]').forEach(b => b.addEventListener('click', () => {
        state.selectedCompId = b.dataset.sbComp;
        rebuildRobotGeometry();
        renderLeftPanel();
      }));
      panelLeftEl.querySelectorAll('[data-sb-add-comp]').forEach(b => b.addEventListener('click', () => {
        addComponentToFirstFreeSlot(b.dataset.sbAddComp);
      }));
      panelLeftEl.querySelectorAll('[data-sb-rem-comp]').forEach(b => b.addEventListener('click', () => {
        removeComponentFromChassis(b.dataset.sbRemComp);
      }));
      document.getElementById('sbCustomMassIn')?.addEventListener('input', e => {
        state.customPayloadMassG = Math.max(10, Math.min(1500, Number(e.target.value) || 150));
        const valLbl = document.getElementById('sbCustomMassVal');
        if (valLbl) valLbl.textContent = `${state.customPayloadMassG}g`;
        rebuildRobotGeometry();
        const updated = computeMassAndCom();
        const mOut = document.getElementById('sbModeBMassOut');
        if (mOut) mOut.textContent = `${updated.totalMass}g`;
        const cOut = document.getElementById('sbModeBCogOut');
        if (cOut) cOut.textContent = `X=${updated.comX.toFixed(1)}mm, Z=${updated.comZ.toFixed(1)}mm`;
        const mgOut = document.getElementById('sbModeBMarginOut');
        if (mgOut) {
          mgOut.textContent = `${updated.marginMm.toFixed(1)} mm`;
          mgOut.className = updated.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald';
        }
      });
      document.getElementById('sbRotateCompBtn').addEventListener('click', () => {
        const cur = state.placements[state.selectedCompId];
        if (cur) cur.rotDeg = ((cur.rotDeg || 0) + 90) % 360;
        rebuildRobotGeometry();
        renderLeftPanel();
      });
      document.getElementById('sbSlotSelect').addEventListener('change', e => {
        moveComponentToSlot(state.selectedCompId, e.target.value);
      });
    } else if (state.mode === 'wire') {
      setOverlayBadge(
        state.selectedPinId
          ? `Wiring from ${state.selectedPinId} — Click destination 3D pin`
          : 'Mode C · Deck-Hugging 3D Routing · Hover wire for AWG & Voltage',
        'bg-lab-surface/90 border-lab-accent/60 text-lab-accent'
      );
      panelLeftEl.innerHTML = `
        <h3 class="font-bold text-sm text-white">Mode C · 3D Pin-to-Pin Wiring</h3>
        <div class="space-y-2">
          <button type="button" id="sbPowerToggleBtn" class="w-full py-2 rounded-xl font-mono text-xs font-bold border transition ${state.mainSwitchOn ? 'bg-emerald-600/25 border-emerald-400 text-emerald-200' : 'bg-sky-600 hover:bg-sky-500 border-sky-400 text-white'}">
            ${state.mainSwitchOn ? '⚡ MAIN SWITCH: ON (Re-Test)' : '⚡ Flip Main Power Switch ON'}
          </button>

          <!-- Wire Visibility Filters -->
          <div class="space-y-1">
            <span class="font-mono text-[10px] uppercase text-lab-muted">Wire Visibility Filter</span>
            <div class="flex flex-wrap gap-1">
              ${[
                { id: 'all', lbl: 'All Wires' },
                { id: 'power', lbl: 'Power Only' },
                { id: 'i2c_logic', lbl: 'I2C & Logic' },
                { id: 'servos', lbl: 'Servos' },
                { id: 'none', lbl: 'Hide' }
              ].map(f => `
                <button type="button" data-sb-wfilter="${f.id}" class="ui-btn px-2 py-1 font-mono text-[10px] ${state.wireFilter === f.id ? 'ui-btn-active' : ''}">${f.lbl}</button>
              `).join('')}
            </div>
          </div>

          <div class="space-y-1">
            <span class="font-mono text-[10px] uppercase text-lab-muted">Servo UBEC rating (continuous)</span>
            <div class="grid grid-cols-3 gap-1.5">
              ${UBEC_RATINGS.map(u => `
                <button type="button" data-sb-ubec-a="${u.amps}" class="ui-btn py-1.5 font-mono text-xs ${state.ubecAmps === u.amps ? 'ui-btn-active' : ''}">${u.label}</button>
              `).join('')}
            </div>
            <span class="font-mono text-[10px] uppercase text-lab-muted">UBEC Voltage Jumper</span>
            <div class="grid grid-cols-3 gap-1.5">
              ${[5.0, 6.0, 7.4].map(v => `
                <button type="button" data-sb-ubec="${v}" class="ui-btn py-1.5 font-mono text-xs ${state.ubecVolt === v ? (v === 7.4 ? 'border-lab-rose text-lab-rose bg-rose-500/15' : v === 6.0 ? 'border-lab-amber text-lab-amber bg-amber-500/15' : 'ui-btn-active') : ''}">${v}V</button>
              `).join('')}
            </div>
          </div>

          <div class="grid grid-cols-1 gap-1.5 pt-1">
            <button type="button" id="sbAutoWireBtn" class="ui-btn-primary px-3 py-1.5 text-xs font-semibold">⚡ Auto-Wire Placed Parts</button>
            <button type="button" id="sbHarnessBtn" class="ui-btn px-3 py-1.5 text-xs font-medium ${state.servoHarnessWired ? 'ui-btn-active' : ''}">
              ${state.servoHarnessWired ? '✓ 12 Servo Ribbons Wired (CH0–CH11)' : 'Auto-Wire 12 Servo Harnesses'}
            </button>
            <button type="button" id="sbLoadRefBtn" class="ui-btn px-3 py-1.5 text-xs font-medium">Load Reference Build</button>
            <button type="button" id="sbClearWiresBtn" class="ui-btn px-3 py-1.5 text-xs font-medium text-lab-rose">Clear Wires</button>
          </div>
        </div>

        <div class="pt-2 border-t border-lab-border space-y-1">
          <div class="font-mono text-[10px] text-lab-muted">3D WIRES (${state.wires.length})</div>
          <div class="max-h-32 overflow-y-auto space-y-1">
            ${state.wires.map(w => `
              <div class="flex items-center justify-between px-2 py-1 rounded bg-lab-surface border border-lab-border font-mono text-[10px]">
                <span class="truncate">${w.a} ↔ ${w.b}</span>
                <button type="button" data-del-wire="${w.id}" class="text-lab-rose ml-2">✕</button>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      document.getElementById('sbPowerToggleBtn').addEventListener('click', () => {
        state.mainSwitchOn = true;
        rebuildRobotGeometry();
        triggerPowerTest();
        renderLeftPanel();
      });
      panelLeftEl.querySelectorAll('[data-sb-wfilter]').forEach(b => b.addEventListener('click', () => {
        state.wireFilter = b.dataset.sbWfilter;
        applyWireVisibility();
        renderLeftPanel();
      }));
      panelLeftEl.querySelectorAll('[data-sb-ubec-a]').forEach(b => b.addEventListener('click', () => {
        state.ubecAmps = Number(b.dataset.sbUbecA);
        rebuildRobotGeometry();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      }));
      panelLeftEl.querySelectorAll('[data-sb-ubec]').forEach(b => b.addEventListener('click', () => {
        state.ubecVolt = Number(b.dataset.sbUbec);
        rebuildRobotGeometry();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      }));
      document.getElementById('sbAutoWireBtn').addEventListener('click', () => {
        autoWirePlacedComponents();
      });
      document.getElementById('sbHarnessBtn').addEventListener('click', () => {
        state.servoHarnessWired = !state.servoHarnessWired;
        rebuildWires3D();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      });
      document.getElementById('sbLoadRefBtn').addEventListener('click', () => {
        state.placements = JSON.parse(JSON.stringify(REFERENCE_PLACEMENTS));
        state.wires = REFERENCE_WIRES.map((w, i) => ({ id: 'ref_' + i, ...w }));
        state.ubecVolt = 5.0;
        state.servoHarnessWired = true;
        state.selectedPinId = null;
        rebuildRobotGeometry();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      });
      document.getElementById('sbClearWiresBtn').addEventListener('click', () => {
        state.wires = [];
        state.servoHarnessWired = false;
        state.selectedPinId = null;
        rebuildWires3D();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      });
      panelLeftEl.querySelectorAll('[data-del-wire]').forEach(b => b.addEventListener('click', () => {
        state.wires = state.wires.filter(w => w.id !== b.dataset.delWire);
        rebuildWires3D();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      }));
    } else if (state.mode === 'walk') {
      const wStatus = state.walk.status;
      const wCls = wStatus === 'WALKING' ? 'text-lab-emerald' : (wStatus === 'STALL' || wStatus === 'TIPPED' || wStatus === 'FAULT') ? 'text-lab-rose' : 'text-lab-accent';
      panelLeftEl.innerHTML = `
        <h3 class="font-bold text-sm text-white">Mode D · Walk Test &amp; Obstacles</h3>
        <button type="button" id="sbWalkPowerBtn" class="w-full py-1.5 rounded-xl font-mono text-xs font-bold border transition ${state.mainSwitchOn ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200' : 'bg-rose-500/15 border-rose-400/60 text-rose-200'}">
          ${state.mainSwitchOn ? '⚡ MAIN POWER: ON (Click to Cut Power)' : '⚡ MAIN POWER: OFF — Click to Power ON'}
        </button>
        <div class="flex gap-1.5">
          <button type="button" id="sbDropWalkBtn" class="ui-btn-primary flex-1 py-2 text-xs font-semibold">▶ Drop &amp; Test Walk</button>
          <button type="button" id="sbPushRobotBtn" class="ui-btn px-2.5 py-2 font-mono text-[11px] text-amber-300" title="Apply rigid-body impulse shove">💥 Push</button>
          <button type="button" id="sbStopWalkBtn" class="ui-btn px-2.5 py-2 font-mono text-xs">Reset</button>
        </div>
        <button type="button" id="sbMujocoTestBtn" class="ui-btn w-full py-1.5 text-xs" title="Run this robot, with this layout, in full MuJoCo physics">MuJoCo physics test of this layout</button>

        <div class="p-2 rounded-lg bg-lab-inset border border-lab-border space-y-1.5">
          <div class="flex items-center justify-between font-mono text-[10px]">
            <span class="uppercase text-lab-muted">Sim Speed</span>
            <strong id="sbSimSpeedVal" class="${state.simPaused ? 'text-lab-amber' : 'text-sky-300'}">${state.simPaused ? 'PAUSED' : state.simSpeed.toFixed(2) + '×'}</strong>
          </div>
          <div class="flex items-center gap-1">
            ${[
              { v: 0, lbl: '⏸' },
              { v: 0.25, lbl: '0.25×' },
              { v: 0.5, lbl: '0.5×' },
              { v: 1.0, lbl: '1×' },
              { v: 2.0, lbl: '2×' }
            ].map(sp => {
              const act = sp.v === 0 ? state.simPaused : (!state.simPaused && Math.abs(state.simSpeed - sp.v) < 0.03);
              return `<button type="button" data-sb-speed="${sp.v}" class="ui-btn px-1.5 py-0.5 font-mono text-[10px] ${act ? 'ui-btn-active' : ''}">${sp.lbl}</button>`;
            }).join('')}
          </div>
          <input id="sbSimSpeed" type="range" min="0.1" max="2.5" step="0.05" value="${state.simSpeed}" class="w-full" />
        </div>

        ${wStatus === 'FAULT' ? `
          <div class="p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/50 text-[11px] space-y-2">
            <div class="font-mono font-semibold text-lab-rose">${state.lastReport ? state.lastReport.badge : 'Wiring fault detected'}</div>
            <button type="button" id="sbWalkFixRefBtn" class="w-full ui-btn py-1.5 font-mono text-[11px] text-white border-lab-accent">Load Reference Build &amp; Walk</button>
          </div>` : ''}

        <div class="p-2 rounded-lg bg-lab-surface border border-lab-border font-mono text-[10px] grid grid-cols-2 gap-x-1.5 gap-y-1">
          <div class="whitespace-nowrap truncate">Status: <strong id="sbWalkStatusOut" class="${wCls}">${wStatus}</strong></div>
          <div class="whitespace-nowrap truncate">Dist: <strong id="sbWalkDistOut" class="text-lab-amber">${state.walk.distanceCm.toFixed(1)}cm</strong></div>
          <div class="whitespace-nowrap truncate">Load: <strong id="sbWalkLoadOut" class="${mech.peakLoadPct > 100 ? 'text-lab-rose' : 'text-lab-emerald'}">${mech.peakLoadPct}%</strong></div>
          <div class="whitespace-nowrap truncate">Margin: <strong id="sbWalkMarginOut" class="${mech.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald'}">${mech.marginMm >= 0 ? '+' : ''}${mech.marginMm.toFixed(0)}mm</strong></div>
          <div id="sbGyroTiltOut" class="col-span-2 pt-1 border-t border-lab-border/60 font-mono text-[10px] text-lab-muted truncate">R:+0° P:+0° · ${mech.hasGyroStabilizer ? 'GYRO READY' : !mech.mpuWarning ? (mech.hasBno085 ? 'BNO085 9-DOF' : 'MPU6050 IMU') : 'NO IMU'}</div>
        </div>

        <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border space-y-2">
          <div class="flex items-center justify-between gap-1.5">
            <span class="font-mono text-[10px] uppercase text-lab-muted">Drive &amp; Vision Sensors</span>
            <div class="flex gap-1">
              <button type="button" data-sb-ctrl="auto" class="ui-btn px-2 py-0.5 font-mono text-[10px] ${state.walk.controlMode === 'auto' ? 'ui-btn-active' : ''}">Auto</button>
              <button type="button" data-sb-ctrl="manual" class="ui-btn px-2 py-0.5 font-mono text-[10px] ${state.walk.controlMode === 'manual' ? 'ui-btn-active' : ''}">Manual</button>
            </div>
          </div>
          <canvas id="sbSensorCanvas" width="220" height="84" class="w-full rounded border border-lab-border bg-[#070b11]"></canvas>
          <div id="sbSensorHudText" class="font-mono text-[10px] ${state.walk.sensorData.hasVision ? 'text-emerald-300' : 'text-amber-300'}">${state.walk.sensorData.statusText}</div>
          <div class="grid grid-cols-3 gap-1 pt-0.5">
            <button type="button" id="sbPadLift" class="ui-btn py-1 font-mono text-[10px] ${state.walk.manualInput.boostLift ? 'ui-btn-active' : ''}" title="Hold Space or click">Lift+</button>
            <button type="button" id="sbPadFwd" class="ui-btn py-1 font-mono text-[10px] ${state.walk.manualInput.forward > 0 ? 'ui-btn-active' : ''}" title="W / Up Arrow">▲ Fwd</button>
            <button type="button" id="sbPadClear" class="ui-btn py-1 font-mono text-[10px] text-lab-muted" title="Stop manual input">■ Stop</button>
            <button type="button" id="sbPadLeft" class="ui-btn py-1 font-mono text-[10px] ${state.walk.manualInput.turn < 0 ? 'ui-btn-active' : ''}" title="A / Left Arrow">◀ Turn</button>
            <button type="button" id="sbPadBack" class="ui-btn py-1 font-mono text-[10px] ${state.walk.manualInput.forward < 0 ? 'ui-btn-active' : ''}" title="S / Down Arrow">▼ Back</button>
            <button type="button" id="sbPadRight" class="ui-btn py-1 font-mono text-[10px] ${state.walk.manualInput.turn > 0 ? 'ui-btn-active' : ''}" title="D / Right Arrow">Turn ▶</button>
          </div>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Physical Surface</span>
          <div class="grid grid-cols-2 gap-1.5">
            ${Object.values(SURFACE_PRESETS).map(s => `
              <button type="button" data-sb-surface="${s.id}" class="ui-btn py-1 text-[11px] ${state.walk.surface === s.id ? 'ui-btn-active' : ''}">${s.lbl}</button>
            `).join('')}
          </div>
          ${(() => {
            const surf = getActiveSurface();
            return `<div class="font-mono text-[10px] text-lab-muted bg-lab-inset border border-lab-border rounded px-2 py-1">
              μ=${surf.friction.toFixed(2)} · Grip ${Math.round(surf.grip * 100)}% · Sink ${surf.sinkMm}mm${surf.snagMinLiftMm > 0 ? ` · MinLift ${surf.snagMinLiftMm}mm` : ''}
            </div>`;
          })()}
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Terrain &amp; Obstacles</span>
          <div class="grid grid-cols-2 gap-1.5">
            ${[
              { id: 'flat', lbl: 'Flat Grid' },
              { id: 'ramp', lbl: 'Tilt Ramp' },
              { id: 'step', lbl: 'Step / Curb' },
              { id: 'stairs', lbl: 'Stairs (3-Step)' },
              { id: 'bumpy', lbl: 'Bumpy Floor' },
              { id: 'camber', lbl: 'Side-Slope' },
              { id: 'rocky', lbl: 'Rocky Blocks' },
              { id: 'obstacles', lbl: 'Obstacle Course' },
              { id: 'logs', lbl: 'Fallen Logs' },
              { id: 'trench', lbl: 'Trench Gap' },
              { id: 'slalom', lbl: 'Narrow Bridge' },
              { id: 'rubble', lbl: 'Rubble Field' }
            ].map(t => `
              <button type="button" data-sb-terrain="${t.id}" class="ui-btn py-1.5 text-[11px] ${state.walk.terrain === t.id ? 'ui-btn-active' : ''}">${t.lbl}</button>
            `).join('')}
          </div>
          ${state.walk.terrain === 'ramp' ? `
            <label class="block space-y-1 pt-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Ramp Slope</span><span class="text-lab-amber">${state.walk.rampDeg}°</span></div>
              <input id="sbRamp" type="range" min="0" max="20" value="${state.walk.rampDeg}" class="w-full" />
            </label>` : ''}
          ${(state.walk.terrain === 'step' || state.walk.terrain === 'stairs') ? `
            <label class="block space-y-1 pt-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">${state.walk.terrain === 'stairs' ? 'Riser Base Height' : 'Step / Curb Height'}</span><span class="text-lab-amber">${state.walk.stepHeightMm} mm</span></div>
              <input id="sbStepH" type="range" min="10" max="30" step="2" value="${state.walk.stepHeightMm}" class="w-full" />
            </label>` : ''}
          ${state.walk.terrain === 'camber' ? `
            <label class="block space-y-1 pt-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Side-Slope Angle</span><span class="text-lab-emerald">${state.walk.camberDeg}°</span></div>
              <input id="sbCamber" type="range" min="0" max="18" value="${state.walk.camberDeg}" class="w-full" />
            </label>` : ''}
          ${(state.walk.terrain === 'obstacles' || state.walk.terrain === 'logs' || state.walk.terrain === 'slalom') ? `
            <label class="block space-y-1 pt-1">
              <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Obstacle Height</span><span class="text-lab-amber">${state.walk.obstacleHeightMm} mm</span></div>
              <input id="sbObsH" type="range" min="10" max="32" step="2" value="${state.walk.obstacleHeightMm}" class="w-full" />
            </label>` : ''}
          <label class="block space-y-1 pt-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Foot Step Lift</span><span class="text-lab-accent">${state.walk.stepLiftMm} mm</span></div>
            <input id="sbStepLift" type="range" min="12" max="36" step="2" value="${state.walk.stepLiftMm}" class="w-full" />
          </label>
          <label class="block space-y-1 pt-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Stride Length</span><span class="text-lab-emerald">${state.walk.strideLenMm} mm</span></div>
            <input id="sbStrideLen" type="range" min="12" max="50" step="2" value="${state.walk.strideLenMm}" class="w-full" />
          </label>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Gait Mode</span>
          <div class="grid grid-cols-2 gap-1.5">
            ${[
              { id: 'stand', label: 'Stand (4L)' },
              { id: 'tripod', label: '3-Leg Walk' },
              { id: 'creep', label: 'Creep 75%' },
              { id: 'trot', label: 'Trot 50%' },
              { id: 'bound', label: 'Bound 50%' }
            ].map(g => `
              <button type="button" data-sb-gait="${g.id}" class="ui-btn py-1.5 text-[11px] ${state.walk.gait === g.id ? 'ui-btn-active' : ''}">${g.label}</button>
            `).join('')}
          </div>
          <button type="button" id="sbFootPathsBtn" class="w-full ui-btn py-1 font-mono text-[11px] ${state.walk.showFootPaths ? 'ui-btn-active' : ''}">
            Foot Trajectory Arcs: ${state.walk.showFootPaths ? 'ON' : 'OFF'}
          </button>
        </div>

        <div class="space-y-2 pt-1 border-t border-lab-border">
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Body Roll</span><span class="text-white">${state.walk.rollDeg}°</span></div>
            <input id="sbRoll" type="range" min="-14" max="14" value="${Math.max(-14, Math.min(14, state.walk.rollDeg))}" class="w-full" />
          </label>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Body Pitch</span><span class="text-white">${state.walk.pitchDeg}°</span></div>
            <input id="sbPitch" type="range" min="-14" max="14" value="${Math.max(-14, Math.min(14, state.walk.pitchDeg))}" class="w-full" />
          </label>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Body Yaw</span><span id="sbYawVal" class="text-white">${Math.round(state.walk.yawDeg)}°</span></div>
            <input id="sbYaw" type="range" min="-55" max="55" value="${Math.max(-55, Math.min(55, Math.round(state.walk.yawDeg)))}" class="w-full" />
          </label>
          <button type="button" id="sbImuBtn" class="w-full ui-btn py-1.5 font-mono text-[11px] ${state.walk.imuAutoLevel ? 'ui-btn-active' : ''}">
            IMU Self-Leveling: ${state.walk.imuAutoLevel ? 'ON' : 'OFF'}
          </button>
          <button type="button" id="sbSelfRightBtn" class="w-full ui-btn py-1.5 font-mono text-[11px] ${state.walk.autoSelfRight ? 'ui-btn-active' : ''}">
            Auto Self-Right: ${state.walk.autoSelfRight ? 'ON' : 'OFF'}
          </button>
        </div>

        <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border space-y-2">
          <div class="flex items-center justify-between font-mono text-[10px]">
            <span class="uppercase text-lab-accent font-semibold">IRL Bring-Up &amp; Calibration</span>
            <span id="sbCalBadge" class="${state.hardware.imuCalibrated ? 'text-lab-emerald' : 'text-lab-amber'}">${state.hardware.imuCalibrated ? 'IMU Cal ✓' : 'IMU Uncal ⚠'}</span>
          </div>
          <div class="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
            <div class="px-2 py-1 rounded bg-lab-surface border border-lab-border">
              Batt: <strong id="sbIrlVoltOut" class="text-emerald-300">${state.hardware.battVoltV.toFixed(2)}V (${Math.round(state.hardware.battSocPct)}%)</strong>
            </div>
            <div class="px-2 py-1 rounded bg-lab-surface border border-lab-border">
              Servo: <strong id="sbIrlTempOut" class="${state.hardware.servoTempC >= 65 ? 'text-lab-rose' : 'text-sky-300'}">${Math.round(state.hardware.servoTempC)}°C</strong>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" id="sbCalImuBtn" class="ui-btn py-1 font-mono text-[10px] ${!state.hardware.imuCalibrated ? 'border-amber-400/60 text-amber-300' : ''}">Calibrate IMU</button>
            <button type="button" id="sbRechargeBtn" class="ui-btn py-1 font-mono text-[10px]">Recharge Pack</button>
          </div>
          <div class="grid grid-cols-2 gap-x-2 gap-y-1 pt-0.5">
            ${['FL', 'FR', 'RL', 'RR'].map((lbl, i) => `
              <label class="block space-y-0.5">
                <div class="flex justify-between font-mono text-[9.5px]"><span class="text-lab-muted">${lbl} Trim</span><span class="text-white">${state.hardware.servoTrimDeg[i]}°</span></div>
                <input type="range" min="-10" max="10" step="1" data-sb-trim="${i}" value="${state.hardware.servoTrimDeg[i]}" class="w-full" />
              </label>
            `).join('')}
          </div>
        </div>
      `;

      document.getElementById('sbWalkPowerBtn')?.addEventListener('click', () => {
        state.mainSwitchOn = !state.mainSwitchOn;
        triggerPowerTest();
        if (!state.mainSwitchOn && state.walk.active) {
          state.walk.active = false;
          state.walk.status = 'READY';
          state.walk.servosArmed = false;
          for (let i = 0; i < 4; i++) {
            prevFootLocalX[i] = null;
            prevFootOnGround[i] = false;
          }
          phys.resetPose(getStandHeightMm() + getTerrainHeight(0, 0), 0, 0, 0, 0);
        }
        renderLeftPanel();
      });
      document.getElementById('sbDropWalkBtn').addEventListener('click', () => startWalkTest());
      document.getElementById('sbMujocoTestBtn')?.addEventListener('click', () => openMujocoTest());
      document.getElementById('sbPushRobotBtn')?.addEventListener('click', () => {
        if (!state.walk.active) return;
        if (state.walk.gait === 'rearup') {
          const rSign = state.walk.vRollRad >= 0 ? 1 : -1;
          phys.applyPushImpulse(-4.2, rSign * 4.4, rSign * 180);
        } else if (state.walk.gait === 'tripod') {
          const rSign = state.walk.vRollRad >= 0 ? 1 : -1;
          phys.applyPushImpulse(2.4, rSign * 4.0, rSign * 160);
        } else {
          phys.applyPushImpulse(2.0, 1.9, 85);
        }
      });
      panelLeftEl.querySelectorAll('[data-sb-speed]').forEach(b => b.addEventListener('click', () => {
        const v = Number(b.dataset.sbSpeed);
        if (v <= 0) {
          state.simPaused = !state.simPaused;
        } else {
          state.simPaused = false;
          state.simSpeed = v;
        }
        renderLeftPanel();
      }));
      document.getElementById('sbSimSpeed')?.addEventListener('input', e => {
        state.simPaused = false;
        state.simSpeed = Math.max(0.1, Math.min(2.5, Number(e.target.value) || 1.0));
        const valEl = document.getElementById('sbSimSpeedVal');
        if (valEl) {
          valEl.textContent = state.simSpeed.toFixed(2) + '×';
          valEl.className = 'text-sky-300';
        }
      });
      document.getElementById('sbStopWalkBtn').addEventListener('click', () => {
        state.walk.active = false;
        state.walk.status = 'READY';
        state.walk.servosArmed = false;
        for (let i = 0; i < 4; i++) {
          prevFootLocalX[i] = null;
          prevFootOnGround[i] = false;
        }
        state.walk.distanceCm = 0;
        state.walk.lateralZMm = 0;
        state.walk.yawDeg = 0;
        state.walk.vyMm = 0;
        state.walk.vxMm = 0;
        state.walk.zMm = 0;
        state.walk.vzMm = 0;
        state.walk.prevBipedStanceLeg = -1;
    state.walk.prevTripodStanceKey = '';
    state.walk.gyroTorqueNm = 0;
        state.walk.vPitchRad = 0;
        state.walk.vRollRad = 0;
        state.walk.stumbleTimer = 0;
        state.walk.blockedTimer = 0;
        state.walk.bellyHit = false;
        state.walk.tippedReason = '';
        state.walk.tippedRollDir = 0;
        state.walk.tippedTimer = 0;
        state.walk.recoverStage = '';
        state.walk.recoverTimer = 0;
        state.walk.recoverAttempts = 0;
        state.walk.recoverFailedReason = '';
        state.walk.jointLimited = false;
        state.walk.ubecSag = false;
        state.walk.slopeSlipFrac = 0;
        state.walk.collisionLabel = '';
        state.walk.manualInput = { forward: 0, turn: 0, boostLift: false };
        phys.resetPose(getStandHeightMm() + getTerrainHeight(0, 0), 0, 0, 0, 0);
        renderLeftPanel();
      });
      panelLeftEl.querySelectorAll('[data-sb-ctrl]').forEach(b => b.addEventListener('click', () => {
        state.walk.controlMode = b.dataset.sbCtrl;
        if (state.walk.controlMode === 'auto') {
          state.walk.manualInput = { forward: 0, turn: 0, boostLift: false };
        }
        renderLeftPanel();
      }));
      const bindPadHold = (id, key, val, isToggle = false) => {
        const el = document.getElementById(id);
        if (!el) return;
        if (isToggle) {
          el.addEventListener('click', () => {
            state.walk.controlMode = 'manual';
            state.walk.manualInput[key] = !state.walk.manualInput[key];
            el.classList.toggle('ui-btn-active', Boolean(state.walk.manualInput[key]));
          });
          return;
        }
        const engage = () => {
          state.walk.controlMode = 'manual';
          state.walk.manualInput[key] = state.walk.manualInput[key] === val ? 0 : val;
          if (state.walk.manualInput[key] !== 0) ensureWalkActiveForManualDrive();
          renderLeftPanel();
        };
        el.addEventListener('click', engage);
      };
      bindPadHold('sbPadFwd', 'forward', 1);
      bindPadHold('sbPadBack', 'forward', -1);
      bindPadHold('sbPadLeft', 'turn', -1);
      bindPadHold('sbPadRight', 'turn', 1);
      bindPadHold('sbPadLift', 'boostLift', true, true);
      document.getElementById('sbPadClear')?.addEventListener('click', () => {
        state.walk.manualInput = { forward: 0, turn: 0, boostLift: false };
        renderLeftPanel();
      });
      if (document.getElementById('sbWalkFixRefBtn')) {
        document.getElementById('sbWalkFixRefBtn').addEventListener('click', () => {
          state.placements = JSON.parse(JSON.stringify(REFERENCE_PLACEMENTS));
          state.wires = REFERENCE_WIRES.map((w, i) => ({ id: 'ref_' + i, ...w }));
          state.ubecVolt = 5.0;
          state.servoHarnessWired = true;
          rebuildRobotGeometry();
          startWalkTest();
        });
      }
      panelLeftEl.querySelectorAll('[data-sb-surface]').forEach(b => b.addEventListener('click', () => {
        state.walk.surface = b.dataset.sbSurface;
        rebuildTerrain3D();
        renderLeftPanel();
      }));
      panelLeftEl.querySelectorAll('[data-sb-terrain]').forEach(b => b.addEventListener('click', () => {
        state.walk.terrain = b.dataset.sbTerrain;
        state.walk.lateralZMm = 0;
        rebuildTerrain3D();
        renderLeftPanel();
      }));
      if (document.getElementById('sbRamp')) {
        document.getElementById('sbRamp').addEventListener('input', e => {
          state.walk.rampDeg = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + '°';
          rebuildTerrain3D();
        });
      }
      if (document.getElementById('sbStepH')) {
        document.getElementById('sbStepH').addEventListener('input', e => {
          state.walk.stepHeightMm = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + ' mm';
          rebuildTerrain3D();
        });
      }
      if (document.getElementById('sbCamber')) {
        document.getElementById('sbCamber').addEventListener('input', e => {
          state.walk.camberDeg = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + '°';
          rebuildTerrain3D();
        });
      }
      if (document.getElementById('sbObsH')) {
        document.getElementById('sbObsH').addEventListener('input', e => {
          state.walk.obstacleHeightMm = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + ' mm';
          rebuildTerrain3D();
        });
      }
      if (document.getElementById('sbStepLift')) {
        document.getElementById('sbStepLift').addEventListener('input', e => {
          state.walk.stepLiftMm = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + ' mm';
        });
      }
      if (document.getElementById('sbStrideLen')) {
        document.getElementById('sbStrideLen').addEventListener('input', e => {
          state.walk.strideLenMm = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + ' mm';
        });
      }
      document.getElementById('sbFootPathsBtn')?.addEventListener('click', () => {
        state.walk.showFootPaths = !state.walk.showFootPaths;
        renderLeftPanel();
      });
      panelLeftEl.querySelectorAll('[data-sb-gait]').forEach(b => b.addEventListener('click', () => {
        state.walk.gait = b.dataset.sbGait;
        if (state.walk.gait === 'stand' || state.walk.gait === 'rearup' || state.walk.gait === 'tripod') {
          if (!state.walk.active || state.walk.status === 'READY') {
            if (state.twinMode !== 'off') {
              state.twinMode = 'off';
              updateTwinButtons();
            }
            if (!state.mainSwitchOn) {
              state.lastReport = triggerPowerTest();
              state.walk.active = false;
              state.walk.status = 'FAULT';
              renderLeftPanel();
              return;
            }
            const rep = triggerPowerTest();
            const canStand = rep && (rep.status === 'ok' || rep.status === 'ok_warn6v' || rep.status === 'ok_nocap');
            if (canStand) {
              const m = computeMassAndCom();
              state.walk.active = true;
              state.walk.servosArmed = Boolean(mcuRuntime && mcuRuntime.ok && mcuRuntime.hasIkStep);
              for (let i = 0; i < 4; i++) {
                prevFootLocalX[i] = null;
                prevFootOnGround[i] = false;
              }
              if (m.marginMm < 0) {
                state.walk.status = 'TIPPED';
                state.walk.tippedReason = m.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
              } else if (m.peakLoadPct > 100) {
                state.walk.status = 'STALL';
              } else if ((state.walk.gait === 'rearup' || state.walk.gait === 'tripod') && m.mpuWarning) {
                state.walk.status = 'TIPPED';
                state.walk.tippedReason = 'NO IMU BALANCE';
              } else {
                state.walk.status = 'WALKING';
                state.walk.simRollRad = 0;
                if (state.walk.gait === 'rearup') {
                  state.walk.simPitchRad = Math.max(state.walk.simPitchRad, 0.75);
                  state.walk.yMm = Math.max(state.walk.yMm, getStandHeightMm() * 1.15);
                } else {
                  state.walk.simPitchRad = 0;
                }
                phys.resetPose(state.walk.yMm, state.walk.simPitchRad, 0, state.walk.zMm, (state.walk.yawDeg * Math.PI) / 180);
              }
            } else {
              state.walk.active = false;
              state.walk.status = 'FAULT';
            }
          } else {
            const m = computeMassAndCom();
            if (m.marginMm < 0) {
              state.walk.status = 'TIPPED';
              state.walk.tippedReason = m.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
            } else if (m.peakLoadPct > 100) {
              state.walk.status = 'STALL';
            } else if ((state.walk.gait === 'rearup' || state.walk.gait === 'tripod') && m.mpuWarning) {
              state.walk.status = 'TIPPED';
              state.walk.tippedReason = 'NO IMU BALANCE';
            } else {
              state.walk.status = 'WALKING';
              if (state.walk.gait === 'rearup' && state.walk.simPitchRad < 0.5) {
                state.walk.simPitchRad = 0.75;
                state.walk.yMm = Math.max(state.walk.yMm, getStandHeightMm() * 1.15);
                phys.resetPose(state.walk.yMm, state.walk.simPitchRad, state.walk.simRollRad, state.walk.zMm, (state.walk.yawDeg * Math.PI) / 180);
              } else if (state.walk.gait === 'tripod' && state.walk.simPitchRad > 0.35) {
                state.walk.simPitchRad = 0;
                state.walk.simRollRad = 0;
                state.walk.yMm = getStandHeightMm();
                phys.resetPose(state.walk.yMm, 0, 0, state.walk.zMm, (state.walk.yawDeg * Math.PI) / 180);
              }
            }
          }
        } else if (state.walk.active) {
          const m = computeMassAndCom();
          if (m.marginMm >= 0 && m.peakLoadPct <= 100) {
            state.walk.status = 'WALKING';
            state.walk.simPitchRad = 0;
          }
        }
        renderLeftPanel();
      }));
      document.getElementById('sbRoll').addEventListener('input', e => { state.walk.rollDeg = Number(e.target.value); e.target.previousElementSibling.lastElementChild.textContent = e.target.value + '°'; });
      document.getElementById('sbPitch').addEventListener('input', e => { state.walk.pitchDeg = Number(e.target.value); e.target.previousElementSibling.lastElementChild.textContent = e.target.value + '°'; });
      document.getElementById('sbYaw').addEventListener('input', e => { state.walk.yawDeg = Number(e.target.value); e.target.previousElementSibling.lastElementChild.textContent = e.target.value + '°'; });
      document.getElementById('sbImuBtn').addEventListener('click', () => {
        state.walk.imuAutoLevel = !state.walk.imuAutoLevel;
        renderLeftPanel();
      });
      document.getElementById('sbSelfRightBtn')?.addEventListener('click', () => {
        state.walk.autoSelfRight = !state.walk.autoSelfRight;
        renderLeftPanel();
      });
      document.getElementById('sbCalImuBtn')?.addEventListener('click', () => calibrateImu());
      document.getElementById('sbRechargeBtn')?.addEventListener('click', () => rechargeBattery());
      panelLeftEl.querySelectorAll('[data-sb-trim]').forEach(inp => inp.addEventListener('input', e => {
        const idx = Number(e.target.dataset.sbTrim);
        setServoTrim(idx, Number(e.target.value));
        e.target.previousElementSibling.lastElementChild.textContent = e.target.value + '°';
      }));
    } else if (state.mode === 'circuit') {
      const syncData = window.__quadrupedSimSync || (window.quadrupedWokwiBenchApi ? window.quadrupedWokwiBenchApi.get3DSyncState() : null);
      const benchState = window.quadrupedWokwiBenchApi ? window.quadrupedWokwiBenchApi.getState() : null;
      const comps = (syncData && syncData.components) || (benchState && benchState.components) || [];
      const wires = (syncData && syncData.wires) || (benchState && benchState.wires) || [];
      const sig = `${comps.map(c => `${c.id}:${c.type}:${Math.round(c.x || 0)}:${Math.round(c.y || 0)}`).join('|')}#${wires.map(w => `${w.from}-${w.to}`).join('|')}`;
      if (sig !== importedCircuitMeta.signature) {
        rebuildImportedCircuit3D({ components: comps, wires }, sig);
      }
      if (comps.length && sig !== importedCircuitMeta.appliedToRobotSig) {
        importWokwiCircuitToRobot({ components: comps, wires }, { sig, skipRender: true });
      }
      const rep = importedCircuitMeta.importedRobotReport;
      setOverlayBadge(
        rep
          ? `Mode E · Auto-Fixed for Robot (${comps.length} parts · ${rep.wireCount} robot wires)`
          : `Mode E · Imported 3D Circuit (${comps.length} parts · ${wires.length} wires)`,
        'bg-emerald-950/60 border-emerald-400/50 text-emerald-200'
      );
      panelLeftEl.innerHTML = `
        <h3 class="font-bold text-sm text-white">Mode E · Imported 3D Circuit</h3>
        <p class="text-[11px] text-lab-muted leading-relaxed">Automatically maps Wokwi parts onto the 3D quadruped, adds missing power/I2C modules, and auto-wires harnesses so the robot is ready to walk.</p>
        ${rep ? `
          <div class="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-400/40 space-y-1.5 font-mono text-[10px]">
            <div class="text-emerald-300 font-semibold">${rep.circuitBadge}</div>
            <div>Mounted (${rep.mappedFromCircuit.length}): <span class="text-white">${rep.mappedFromCircuit.join(', ') || 'Default'}</span></div>
            ${rep.autoAdded.length ? `<div class="text-amber-300">Auto-Added (${rep.autoAdded.length}): ${rep.autoAdded.join(', ')}</div>` : '<div class="text-emerald-300">All core modules present in circuit ✓</div>'}
            <div class="text-sky-300">Auto-Wired: ${rep.wireCount} connections + 12 servo harnesses</div>
          </div>` : ''}
        <div class="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
          <div class="p-2 rounded bg-lab-surface border border-lab-border"><span class="text-lab-muted block">Parts Imported</span><strong class="text-white text-sm">${comps.length}</strong></div>
          <div class="p-2 rounded bg-lab-surface border border-lab-border"><span class="text-lab-muted block">Circuit Wires</span><strong class="text-sky-300 text-sm">${wires.length}</strong></div>
        </div>
        <button type="button" id="sbTestMountedRobotBtn" class="w-full ui-btn-primary py-2 text-xs font-semibold">▶ Test Mounted Robot (Walk Mode)</button>
        <div class="flex gap-1.5">
          <button type="button" id="sbReimportCircuitBtn" class="flex-1 ui-btn py-1.5 text-[11px] font-semibold">↻ Re-Import &amp; Auto-Fix</button>
          <button type="button" id="sbSwitchQuadBtn" class="flex-1 ui-btn py-1.5 text-[11px] font-semibold">← Edit Circuit</button>
        </div>
        <div class="space-y-1 max-h-[240px] overflow-y-auto pr-1">
          ${comps.length ? comps.map(c => `
            <div class="px-2 py-1.5 rounded bg-lab-surface border border-lab-border flex items-center justify-between gap-2 font-mono text-[10px]">
              <span class="text-white truncate">${c.label || c.id}</span>
              <span class="text-sky-300 shrink-0">${c.type}</span>
            </div>
          `).join('') : '<div class="text-[11px] text-lab-muted py-3 text-center">No circuit loaded from Simulator yet.</div>'}
        </div>
      `;
      document.getElementById('sbTestMountedRobotBtn')?.addEventListener('click', () => {
        if (comps.length && sig !== importedCircuitMeta.appliedToRobotSig) {
          importWokwiCircuitToRobot({ components: comps, wires }, { sig, skipRender: true });
        }
        state.mode = 'walk';
        (sidebarEl || hostEl).querySelectorAll('[data-sb-mode]').forEach(b => b.classList.toggle('ui-btn-active', b.dataset.sbMode === 'walk'));
        startWalkTest();
      });
      document.getElementById('sbReimportCircuitBtn')?.addEventListener('click', () => {
        importedCircuitMeta.signature = '';
        importedCircuitMeta.appliedToRobotSig = '';
        if (comps.length) importWokwiCircuitToRobot({ components: comps, wires }, { sig, skipRender: true });
        renderLeftPanel();
      });
      document.getElementById('sbSwitchQuadBtn')?.addEventListener('click', () => {
        if (window.quadrupedStudioShell && typeof window.quadrupedStudioShell.setWorkspace === 'function') {
          window.quadrupedStudioShell.setWorkspace('hardware', 'wokwi');
        }
      });
    }
  }

  // Digital Twin Listener (USB / Wi-Fi / Sim)
  function onTelemetryForTwin(e) {
    if (state.twinMode === 'off') return;
    const d = e.detail || {};
    const line = String(d.line || '');
    const twinMatch = line.match(/TWIN:\s*([^,\s]+)\s*,\s*([^,\s]+)\s*,\s*([^,\s]+)(?:,(.*))?/i);
    if (twinMatch) {
      state.twinData.pitch = parseFloat(twinMatch[1]) || 0;
      state.twinData.roll = parseFloat(twinMatch[2]) || 0;
      state.twinData.yaw = parseFloat(twinMatch[3]) || 0;
      if (twinMatch[4]) {
        const parts = twinMatch[4].split(',').map(n => parseFloat(n));
        for (let i = 0; i < 12; i++) {
          if (!Number.isNaN(parts[i])) state.twinData.angles[i] = parts[i];
        }
      }
      state.twinData.lastPacketAt = Date.now();
    } else if (typeof d.pitch === 'number' && typeof d.roll === 'number') {
      state.twinData.pitch = d.pitch;
      state.twinData.roll = d.roll;
      state.twinData.lastPacketAt = Date.now();
    }
  }
  window.addEventListener('quadruped:telemetry-line', onTelemetryForTwin);

  const twinLiveBtn = document.getElementById('sbTwinLiveBtn');

  function updateTwinButtons() {
    if (!twinLiveBtn) return;
    if (state.twinMode === 'sim-circuit') {
      twinLiveBtn.textContent = '⚡ Circuit Sim Sync: LIVE';
      twinLiveBtn.classList.add('ui-btn-active');
      return;
    }
    twinLiveBtn.textContent = state.twinMode === 'live' ? 'Digital Twin: LIVE' : 'Digital Twin: OFF';
    twinLiveBtn.classList.toggle('ui-btn-active', state.twinMode === 'live');
  }

  const circuitSyncHud = document.getElementById('sbCircuitSyncHud');
  const circuitSyncLabel = document.getElementById('sbCircuitSyncLabel');
  const syncRunToggleBtn = document.getElementById('sbSyncRunToggleBtn');
  const syncModeToggleBtn = document.getElementById('sbSyncModeToggleBtn');
  const backToCircuitBtn = document.getElementById('sbBackToCircuitBtn');

  function updateCircuitSyncHud(d) {
    if (!circuitSyncHud) return;
    const benchApi = window.quadrupedWokwiBenchApi;
    const syncData = d || window.__quadrupedSimSync || (benchApi ? benchApi.get3DSyncState() : null);
    const hasBench = Boolean(benchApi || syncData);
    circuitSyncHud.classList.toggle('hidden', !hasBench);
    if (!hasBench) return;

    const isRunning = Boolean(syncData && syncData.running) || Boolean(benchApi && benchApi.getState().simStatus === 'running');
    const angles = syncData && Array.isArray(syncData.angles) ? syncData.angles : state.twinData.angles;
    const mode = (syncData && syncData.mode) || (benchApi ? benchApi.getState().sync3dMode : 'mirror');

    if (circuitSyncLabel) {
      circuitSyncLabel.textContent = isRunning
        ? `⚡ Circuit Sim: LIVE · ${Math.round(angles[0] ?? 90)}° / ${Math.round(angles[1] ?? 90)}° / ${Math.round(angles[2] ?? 90)}°`
        : 'Circuit Sim: PAUSED';
      circuitSyncLabel.className = isRunning ? 'text-emerald-300 font-semibold' : 'text-lab-muted';
    }
    if (syncRunToggleBtn) {
      syncRunToggleBtn.textContent = isRunning ? '⏹ Stop' : '▶ Run';
      syncRunToggleBtn.className = isRunning
        ? 'px-1.5 py-0.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white font-semibold'
        : 'px-1.5 py-0.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white font-semibold';
    }
    if (syncModeToggleBtn) {
      syncModeToggleBtn.textContent = mode === 'mirror' ? 'Mirror 4 Legs' : '12-Ch';
    }
    if (d && d.preferCircuitView && Array.isArray(d.components) && d.components.length) {
      const sig = `${d.components.map(c => `${c.id}:${c.type}:${Math.round(c.x || 0)}:${Math.round(c.y || 0)}`).join('|')}#${(d.wires || []).map(w => `${w.from}-${w.to}`).join('|')}`;
      if (sig !== importedCircuitMeta.appliedToRobotSig) {
        importWokwiCircuitToRobot({ components: d.components, wires: d.wires || [] }, { sig, skipRender: state.mode !== 'circuit' });
      }
      if (state.mode !== 'circuit') {
        state.mode = 'circuit';
        (sidebarEl || hostEl).querySelectorAll('[data-sb-mode]').forEach(b => b.classList.toggle('ui-btn-active', b.dataset.sbMode === 'circuit'));
        renderLeftPanel();
      }
    }
  }

  function applySimServoSync(d) {
    if (!d) {
      updateCircuitSyncHud(null);
      return;
    }
    if (d.enabled && d.running && Array.isArray(d.angles)) {
      state.twinMode = 'sim-circuit';
      for (let i = 0; i < 12; i++) {
        if (!Number.isNaN(Number(d.angles[i]))) state.twinData.angles[i] = Number(d.angles[i]);
      }
      state.twinData.lastPacketAt = d.updatedAt || Date.now();
      updateTwinButtons();
    } else if (state.twinMode === 'sim-circuit') {
      state.twinMode = 'off';
      updateTwinButtons();
    }
    updateCircuitSyncHud(d);
  }

  if (syncRunToggleBtn) {
    syncRunToggleBtn.addEventListener('click', () => {
      const benchApi = window.quadrupedWokwiBenchApi;
      if (!benchApi) return;
      if (benchApi.getState().simStatus === 'running') {
        benchApi.stopSimulation(false);
      } else {
        benchApi.set3DSync(true);
        benchApi.runSimulation();
      }
      updateCircuitSyncHud(benchApi.get3DSyncState());
    });
  }
  if (syncModeToggleBtn) {
    syncModeToggleBtn.addEventListener('click', () => {
      const benchApi = window.quadrupedWokwiBenchApi;
      if (!benchApi) return;
      const next = benchApi.getState().sync3dMode === 'mirror' ? 'direct' : 'mirror';
      benchApi.set3DSync(true, next);
      updateCircuitSyncHud(benchApi.get3DSyncState());
    });
  }
  if (backToCircuitBtn) {
    backToCircuitBtn.addEventListener('click', () => {
      if (window.quadrupedStudioShell && typeof window.quadrupedStudioShell.setWorkspace === 'function') {
        window.quadrupedStudioShell.setWorkspace('hardware', 'wokwi');
      } else {
        document.querySelector('#activityRail [data-workspace="hardware"]')?.click();
      }
    });
  }

  function onSimServoSync(e) {
    applySimServoSync(e.detail);
  }
  window.addEventListener('quadruped:sim-servo-sync', onSimServoSync);
  if (window.__quadrupedSimSync && window.__quadrupedSimSync.enabled && window.__quadrupedSimSync.running) {
    applySimServoSync(window.__quadrupedSimSync);
  } else {
    updateCircuitSyncHud(window.__quadrupedSimSync || null);
  }

  twinLiveBtn.addEventListener('click', () => {
    state.twinMode = state.twinMode === 'live' ? 'off' : 'live';
    updateTwinButtons();
  });

  // Ghost Frame & Reset Cam
  const ghostBtn = document.getElementById('sbGhostBtn');
  ghostBtn.addEventListener('click', () => {
    state.ghostFrame = !state.ghostFrame;
    ghostBtn.classList.toggle('ui-btn-active', state.ghostFrame);
    plateMaterials.forEach(m => {
      m.transparent = state.ghostFrame;
      m.opacity = state.ghostFrame ? 0.25 : 1.0;
      m.needsUpdate = true;
    });
  });

  const CAM_PRESETS = {
    iso: { pos: new THREE.Vector3(190, 165, 220), target: new THREE.Vector3(0, 65, 0) },
    front: { pos: new THREE.Vector3(260, 88, 0), target: new THREE.Vector3(0, 65, 0) },
    side: { pos: new THREE.Vector3(0, 88, 260), target: new THREE.Vector3(0, 65, 0) },
    top: { pos: new THREE.Vector3(1, 310, 1), target: new THREE.Vector3(0, 50, 0) },
    belly: { pos: new THREE.Vector3(120, -45, 160), target: new THREE.Vector3(0, 72, 0) }
  };
  let camTransition = null;
  function applyCameraPreset(name) {
    const p = CAM_PRESETS[name];
    if (!p || !controls) return;
    camTransition = { pos: p.pos.clone(), target: p.target.clone() };
    document.querySelectorAll('[data-sb-cam]').forEach(btn => {
      const act = btn.dataset.sbCam === name;
      btn.classList.toggle('text-sky-300', act);
      btn.classList.toggle('font-semibold', act);
      btn.classList.toggle('bg-sky-500/20', act);
    });
  }
  document.querySelectorAll('[data-sb-cam]').forEach(btn => {
    btn.addEventListener('click', () => applyCameraPreset(btn.dataset.sbCam));
  });
  const onCamPresetKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pane = document.getElementById('studio3dPane');
    if (pane && pane.classList.contains('hidden')) return;
    const act = document.activeElement;
    const tag = act && act.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (act && act.closest('.cm-editor'))) return;
    const keyMap = { '1': 'iso', '2': 'front', '3': 'side', '4': 'top', '5': 'belly' };
    if (keyMap[e.key]) {
      e.preventDefault();
      applyCameraPreset(keyMap[e.key]);
    }
  };
  const onManualDriveKeyDown = e => {
    const pane = document.getElementById('studio3dPane');
    if (pane && pane.classList.contains('hidden')) return;
    if (state.mode !== 'walk') return;
    const act = document.activeElement;
    const tag = act && act.tagName;
    if ((tag === 'INPUT' && act.type !== 'range' && act.type !== 'checkbox' && act.type !== 'button') || tag === 'TEXTAREA' || tag === 'SELECT' || (act && act.closest('.cm-editor'))) return;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') { state.walk.manualInput.forward = 1; ensureWalkActiveForManualDrive(); e.preventDefault(); e.stopPropagation(); }
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') { state.walk.manualInput.forward = -1; ensureWalkActiveForManualDrive(); e.preventDefault(); e.stopPropagation(); }
    else if (e.code === 'KeyA' || e.code === 'ArrowLeft') { state.walk.manualInput.turn = -1; ensureWalkActiveForManualDrive(); e.preventDefault(); e.stopPropagation(); }
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') { state.walk.manualInput.turn = 1; ensureWalkActiveForManualDrive(); e.preventDefault(); e.stopPropagation(); }
    else if (e.code === 'Space') { state.walk.manualInput.boostLift = true; e.preventDefault(); e.stopPropagation(); }
  };
  const onManualDriveKeyUp = e => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'KeyS' || e.code === 'ArrowDown') state.walk.manualInput.forward = 0;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft' || e.code === 'KeyD' || e.code === 'ArrowRight') state.walk.manualInput.turn = 0;
    if (e.code === 'Space') state.walk.manualInput.boostLift = false;
  };
  window.addEventListener('keydown', onCamPresetKey);
  window.addEventListener('keydown', onManualDriveKeyDown);
  window.addEventListener('keyup', onManualDriveKeyUp);

  const onPosePreviewFor3D = e => {
    const d = e.detail;
    if (!d) return;
    if (Number.isFinite(d.pitch)) state.walk.pitchDeg = d.pitch;
    if (Number.isFinite(d.roll)) state.walk.rollDeg = d.roll;
    if (Number.isFinite(d.yaw)) state.walk.yawDeg = d.yaw;
  };
  window.addEventListener('quadruped:pose-preview', onPosePreviewFor3D);

  document.getElementById('sbResetCamBtn').addEventListener('click', () => {
    applyCameraPreset('iso');
  });

  // Lab vs Real-World Conditions & Live 3D MCU Code Drawer
  const envModeBtnEl = document.getElementById('sbEnvModeBtn');
  const mcuCodeBtnEl = document.getElementById('sbMcuCodeBtn');
  const mcuDrawerEl = document.getElementById('sbMcuDrawer');
  const mcuPresetSelEl = document.getElementById('sbMcuPresetSel');
  const mcuHzSelEl = document.getElementById('sbMcuHzSel');
  const mcuStatusEl = document.getElementById('sbMcuStatus');
  const mcuEditorMountEl = document.getElementById('sbMcuEditorMount');

  function ensureMcuEditorMounted() {
    if (mcuEditor || !mcuEditorMountEl) return;
    if (window.QuadrupedCodeEditor && typeof window.QuadrupedCodeEditor.createCppEditor === 'function') {
      mcuEditor = window.QuadrupedCodeEditor.createCppEditor(mcuEditorMountEl, {
        doc: state.mcu.code,
        onChange: (val) => { state.mcu.code = val; }
      });
    } else {
      mcuEditorMountEl.innerHTML = `<textarea id="sbMcuFallbackTa" class="w-full h-full bg-[#090d14] text-lab-fg font-mono text-[11px] p-2.5 resize-none focus:outline-none"></textarea>`;
      const ta = document.getElementById('sbMcuFallbackTa');
      if (ta) {
        ta.value = state.mcu.code;
        ta.addEventListener('input', () => { state.mcu.code = ta.value; });
        mcuEditor = {
          getValue: () => ta.value,
          setValue: (v) => { ta.value = String(v ?? ''); },
          dispose: () => {}
        };
      }
    }
  }

  function updateEnvModeUi() {
    if (!envModeBtnEl) return;
    const isReal = state.envMode === 'real';
    envModeBtnEl.textContent = isReal ? 'Conditions: Real-World' : 'Conditions: Lab';
    envModeBtnEl.classList.toggle('text-amber-300', isReal);
    envModeBtnEl.classList.toggle('border-amber-400/50', isReal);
    envModeBtnEl.classList.toggle('text-emerald-300', !isReal);
  }

  function setEnvMode(mode) {
    state.envMode = mode === 'real' ? 'real' : 'lab';
    if (state.envMode === 'real') {
      if (state.hardware.imuBiasRollRad === 0 && state.hardware.imuBiasPitchRad === 0) {
        state.hardware.imuCalibrated = false;
      }
    } else {
      state.hardware.imuCalibrated = true;
      state.hardware.imuBiasRollRad = 0;
      state.hardware.imuBiasPitchRad = 0;
    }
    updateEnvModeUi();
    if (state.mode === 'walk') renderLeftPanel();
    if (window.quadrupedShowToast) {
      window.quadrupedShowToast(
        state.envMode === 'real'
          ? 'Real-World Conditions ON (IMU noise + mounting bias + discrete loop + backlash)'
          : 'Ideal Lab Conditions ON (0 noise, 0 latency)',
        { type: state.envMode === 'real' ? 'info' : 'success' }
      );
    }
    return state.envMode;
  }

  function calibrateImu() {
    state.hardware.imuBiasRollRad = state.envMode === 'real' ? 0.022 : 0;
    state.hardware.imuBiasPitchRad = state.envMode === 'real' ? -0.018 : 0;
    state.hardware.imuCalibrated = true;
    if (state.mode === 'walk') renderLeftPanel();
    if (window.quadrupedShowToast) {
      window.quadrupedShowToast(`IMU calibrated ✓ (Bias: R=${state.hardware.imuBiasRollRad} P=${state.hardware.imuBiasPitchRad} rad)`, { type: 'success' });
    }
    return { imuCalibrated: true, imuBiasRollRad: state.hardware.imuBiasRollRad, imuBiasPitchRad: state.hardware.imuBiasPitchRad };
  }

  function rechargeBattery() {
    state.hardware.battSocPct = 100;
    state.hardware.battVoltV = 8.4;
    state.hardware.servoTempC = 25;
    if (state.walk.status === 'FAULT' && state.lastReport && String(state.lastReport.badge || '').includes('LOW BATTERY')) {
      state.walk.status = 'READY';
      state.walk.active = false;
    }
    if (state.mode === 'walk') renderLeftPanel();
    if (window.quadrupedShowToast) window.quadrupedShowToast('Battery recharged (8.40V / 100%) & servos cooled to 25°C', { type: 'success' });
    return { battSocPct: state.hardware.battSocPct, battVoltV: state.hardware.battVoltV, servoTempC: state.hardware.servoTempC };
  }

  function setServoTrim(legIdx, deg) {
    const i = Math.max(0, Math.min(3, Math.round(Number(legIdx) || 0)));
    state.hardware.servoTrimDeg[i] = Math.max(-10, Math.min(10, Math.round(Number(deg) || 0)));
    return [...state.hardware.servoTrimDeg];
  }

  const MCU_WIN_KEY = 'quadruped_mcu_win_v1';
  const mcuWinState = (() => {
    try {
      const raw = localStorage.getItem(MCU_WIN_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return {
        left: Number.isFinite(parsed.left) ? parsed.left : null,
        top: Number.isFinite(parsed.top) ? parsed.top : null,
        width: Number.isFinite(parsed.width) ? parsed.width : null,
        height: Number.isFinite(parsed.height) ? parsed.height : null,
        maximized: Boolean(parsed.maximized)
      };
    } catch (_) {
      return { left: null, top: null, width: null, height: null, maximized: false };
    }
  })();

  function saveMcuWinState() {
    try {
      localStorage.setItem(MCU_WIN_KEY, JSON.stringify(mcuWinState));
    } catch (_) {}
  }

  function getMcuParentBounds() {
    const parent = (mcuDrawerEl && mcuDrawerEl.offsetParent) || hostEl;
    const w = parent ? parent.clientWidth : 900;
    const h = parent ? parent.clientHeight : 640;
    return { w: Math.max(360, w || 900), h: Math.max(300, h || 640) };
  }

  function applyMcuWinLayout() {
    if (!mcuDrawerEl) return;
    const { w: pw, h: ph } = getMcuParentBounds();
    const pad = 8;
    const maxBtn = document.getElementById('sbMcuMaxBtn');
    if (mcuWinState.maximized) {
      mcuDrawerEl.style.right = 'auto';
      mcuDrawerEl.style.bottom = 'auto';
      mcuDrawerEl.style.left = `${pad}px`;
      mcuDrawerEl.style.top = `${pad}px`;
      mcuDrawerEl.style.width = `${Math.max(320, pw - pad * 2)}px`;
      mcuDrawerEl.style.height = `${Math.max(240, ph - pad * 2)}px`;
      if (maxBtn) maxBtn.textContent = '❐';
      return;
    }
    const minW = Math.min(320, pw - pad * 2);
    const minH = Math.min(240, ph - pad * 2);
    const defW = Math.min(440, pw - pad * 2);
    const defH = Math.max(minH, Math.min(540, ph - 104));
    const width = Math.max(minW, Math.min(pw - pad * 2, mcuWinState.width || defW));
    const height = Math.max(minH, Math.min(ph - pad * 2, mcuWinState.height || defH));
    const defLeft = Math.max(pad, pw - width - 12);
    const defTop = Math.min(Math.max(pad, 56), Math.max(pad, ph - height - pad));
    const left = Math.max(pad, Math.min(pw - width - pad, mcuWinState.left !== null ? mcuWinState.left : defLeft));
    const top = Math.max(pad, Math.min(ph - height - pad, mcuWinState.top !== null ? mcuWinState.top : defTop));

    mcuWinState.left = left;
    mcuWinState.top = top;
    mcuWinState.width = width;
    mcuWinState.height = height;

    mcuDrawerEl.style.right = 'auto';
    mcuDrawerEl.style.bottom = 'auto';
    mcuDrawerEl.style.left = `${Math.round(left)}px`;
    mcuDrawerEl.style.top = `${Math.round(top)}px`;
    mcuDrawerEl.style.width = `${Math.round(width)}px`;
    mcuDrawerEl.style.height = `${Math.round(height)}px`;
    if (maxBtn) maxBtn.textContent = '□';
  }

  function toggleMcuMaximize() {
    mcuWinState.maximized = !mcuWinState.maximized;
    applyMcuWinLayout();
    saveMcuWinState();
  }

  const mcuDragHeaderEl = document.getElementById('sbMcuDragHeader');
  if (mcuDragHeaderEl && mcuDrawerEl) {
    mcuDragHeaderEl.addEventListener('dblclick', (e) => {
      if (e.target.closest('button, select, input')) return;
      toggleMcuMaximize();
    });
    mcuDragHeaderEl.addEventListener('mousedown', (downEvt) => {
      if (downEvt.button !== 0 || downEvt.target.closest('button, select, input')) return;
      downEvt.preventDefault();
      if (mcuWinState.maximized) return;
      applyMcuWinLayout();
      const startX = downEvt.clientX;
      const startY = downEvt.clientY;
      const startL = mcuWinState.left || 0;
      const startT = mcuWinState.top || 0;
      const { w: pw, h: ph } = getMcuParentBounds();
      const onMove = (ev) => {
        const wNow = mcuWinState.width || 430;
        const hNow = mcuWinState.height || 440;
        mcuWinState.left = Math.max(8, Math.min(pw - wNow - 8, startL + (ev.clientX - startX)));
        mcuWinState.top = Math.max(8, Math.min(ph - hNow - 8, startT + (ev.clientY - startY)));
        applyMcuWinLayout();
      };
      const onUp = () => {
        saveMcuWinState();
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
  }

  if (mcuDrawerEl) {
    mcuDrawerEl.querySelectorAll('[data-mcu-resize]').forEach((hdl) => {
      hdl.addEventListener('mousedown', (downEvt) => {
        if (downEvt.button !== 0) return;
        downEvt.preventDefault();
        downEvt.stopPropagation();
        if (mcuWinState.maximized) mcuWinState.maximized = false;
        applyMcuWinLayout();
        const dir = hdl.dataset.mcuResize || 'se';
        const startX = downEvt.clientX;
        const startY = downEvt.clientY;
        const startL = mcuWinState.left;
        const startT = mcuWinState.top;
        const startW = mcuWinState.width;
        const startH = mcuWinState.height;
        const { w: pw, h: ph } = getMcuParentBounds();
        const pad = 8;
        const minW = Math.min(320, pw - pad * 2);
        const minH = Math.min(240, ph - pad * 2);

        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          let nextL = startL;
          let nextT = startT;
          let nextW = startW;
          let nextH = startH;

          if (dir.includes('e')) {
            nextW = Math.max(minW, Math.min(pw - pad - startL, startW + dx));
          }
          if (dir.includes('s')) {
            nextH = Math.max(minH, Math.min(ph - pad - startT, startH + dy));
          }
          if (dir.includes('w')) {
            const maxShrinkL = startL + startW - minW;
            nextL = Math.max(pad, Math.min(maxShrinkL, startL + dx));
            nextW = startW + (startL - nextL);
          }
          if (dir.includes('n')) {
            const maxShrinkT = startT + startH - minH;
            nextT = Math.max(pad, Math.min(maxShrinkT, startT + dy));
            nextH = startH + (startT - nextT);
          }
          mcuWinState.left = nextL;
          mcuWinState.top = nextT;
          mcuWinState.width = nextW;
          mcuWinState.height = nextH;
          applyMcuWinLayout();
        };
        const onUp = () => {
          saveMcuWinState();
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    });
  }

  const onMcuWinResize = () => {
    if (state.mcu.open) applyMcuWinLayout();
  };
  window.addEventListener('resize', onMcuWinResize);

  function toggleMcuDrawer(open) {
    const next = typeof open === 'boolean' ? open : !state.mcu.open;
    state.mcu.open = next;
    if (mcuDrawerEl) mcuDrawerEl.classList.toggle('hidden', !next);
    if (mcuCodeBtnEl) mcuCodeBtnEl.classList.toggle('ui-btn-active', next);
    if (next) {
      applyMcuWinLayout();
      ensureMcuEditorMounted();
    }
    return state.mcu.open;
  }

  function setMcuCode(code) {
    state.mcu.code = String(code ?? '');
    if (mcuEditor && typeof mcuEditor.setValue === 'function') {
      mcuEditor.setValue(state.mcu.code);
    }
  }

  function flashMcuCode(src) {
    const codeStr = typeof src === 'string'
      ? src
      : (mcuEditor && typeof mcuEditor.getValue === 'function' ? mcuEditor.getValue() : state.mcu.code);
    state.mcu.code = String(codeStr || '');
    const compiled = compileMcuStabilizer(state.mcu.code);
    if (compiled.ok) {
      mcuRuntime = compiled;
      state.mcu.status = 'OK';
      state.mcu.error = '';
      const active = [
        compiled.hasStabilizeStep && 'stabilize',
        compiled.hasControlStep && 'control',
        compiled.hasGaitStep && 'gait',
        compiled.hasIkStep && 'ik',
        compiled.hasSelfRightStep && 'selfRight'
      ].filter(Boolean);
      if (mcuStatusEl) {
        mcuStatusEl.textContent = active.length
          ? `✓ Flashed [${active.join(', ')}] active on 3D MCU`
          : '✓ Blank ESP32 — 0 loops active (robot unprogrammed)';
        mcuStatusEl.className = active.length ? 'text-emerald-300 truncate' : 'text-amber-300 truncate';
      }
      if (window.quadrupedShowToast) {
        window.quadrupedShowToast(
          active.length ? `Flashed ESP32 firmware [${active.join(', ')}] ✓` : 'Flashed Blank ESP32 (0 control loops active)',
          { type: active.length ? 'success' : 'info' }
        );
      }
    } else {
      state.mcu.status = 'ERROR';
      state.mcu.error = compiled.error || 'Compile error';
      if (mcuStatusEl) {
        mcuStatusEl.textContent = `✗ Compile Error: ${state.mcu.error}`;
        mcuStatusEl.className = 'text-rose-400 truncate';
      }
      if (window.quadrupedShowToast) {
        window.quadrupedShowToast(`MCU Compile Error: ${state.mcu.error}`, { type: 'error' });
      }
    }
    return { ok: compiled.ok, error: state.mcu.error };
  }

  if (envModeBtnEl) envModeBtnEl.addEventListener('click', () => setEnvMode(state.envMode === 'real' ? 'lab' : 'real'));
  if (mcuCodeBtnEl) mcuCodeBtnEl.addEventListener('click', () => toggleMcuDrawer());
  document.getElementById('sbMcuMaxBtn')?.addEventListener('click', () => toggleMcuMaximize());
  document.getElementById('sbMcuCloseBtn')?.addEventListener('click', () => toggleMcuDrawer(false));
  document.getElementById('sbMcuFlashBtn')?.addEventListener('click', () => flashMcuCode());
  document.getElementById('sbMcuMatchLayoutBtn')?.addEventListener('click', () => syncCodeToLayout({ silent: false }));
  document.getElementById('sbMcuResetBtn')?.addEventListener('click', () => {
    state.mcu.preset = 'balanced';
    if (mcuPresetSelEl) mcuPresetSelEl.value = 'balanced';
    setMcuCode(DEFAULT_MCU_SKETCH);
    flashMcuCode(DEFAULT_MCU_SKETCH);
  });
  mcuPresetSelEl?.addEventListener('change', () => {
    const p = MCU_PRESETS[mcuPresetSelEl.value];
    if (!p) return;
    state.mcu.preset = p.id;
    setMcuCode(p.code);
    flashMcuCode(p.code);
  });
  mcuHzSelEl?.addEventListener('change', () => {
    state.mcu.loopHz = Math.max(20, Number(mcuHzSelEl.value) || 100);
  });
  function getHardwareFirmwareSpec(presetLabel) {
    const mech = computeMassAndCom();
    const sData = computeSimulatedSensors(mech);
    const srv = SERVO_CLASSES[state.frame.servoId] || SERVO_CLASSES.mg996r;
    return {
      presetLabel: presetLabel || (state.frame.dof === 8 ? 'My Order · 8-DOF' : 'Current Layout'),
      loopHz: state.mcu.loopHz,
      dof: state.frame.dof === 8 ? 8 : 12,
      servoName: srv.name,
      ubecVolt: state.ubecVolt,
      hasBno085: mech.hasBno085,
      hasGyroStabilizer: mech.hasGyroStabilizer,
      hasFsrHub: mech.hasFsrHub,
      hasElrsRx: mech.hasElrsRx,
      hasLidar: sData.hasLidar,
      hasTof: sData.hasTof,
      hasCam: sData.hasCam,
      hasSonar: sData.hasSonar,
      hasRadar: sData.hasRadar,
      hasStereo: sData.hasStereo,
      hasGps: mech.hasGps,
      hasIna219: mech.hasIna219,
      hasOled: Boolean(state.placements.oled && state.placements.oled.slotId),
      hasBuzzer: Boolean(state.placements.buzzer_led && state.placements.buzzer_led.slotId),
      hasAs5600: mech.hasAs5600,
      hasI2cMux: mech.hasI2cMux,
      hasDualUbec: mech.hasDualUbec,
      hasVision: sData.hasVision,
      imuBiasRollRad: state.hardware.imuBiasRollRad,
      imuBiasPitchRad: state.hardware.imuBiasPitchRad,
      servoTrimDeg: state.hardware.servoTrimDeg,
      l1Mm: state.frame.l1,
      l2Mm: state.frame.l2,
      kneeDir: state.frame.kneeDir
    };
  }

  function syncCodeToLayout(opts = {}) {
    const spec = getHardwareFirmwareSpec(opts.presetLabel);
    const code = generateLayoutFirmware(spec);
    state.mcu.preset = 'balanced';
    if (mcuPresetSelEl) mcuPresetSelEl.value = 'balanced';
    setMcuCode(code);
    const res = flashMcuCode(code);
    if (!opts.silent && res.ok && window.quadrupedShowToast) {
      window.quadrupedShowToast(`Firmware synced to ${spec.dof}-DOF ${spec.servoName} layout ✓`, { type: 'success' });
    }
    return { ...res, dof: spec.dof, hasVision: spec.hasVision };
  }

  function buildExportIno() {
    return exportArduinoIno(mcuEditor ? mcuEditor.getValue() : state.mcu.code, getHardwareFirmwareSpec());
  }
  document.getElementById('sbMcuExportInoBtn')?.addEventListener('click', () => {
    const ino = buildExportIno();
    const blob = new Blob([ino], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'quadruped_stabilizer.ino';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    if (window.quadrupedShowToast) window.quadrupedShowToast('Downloaded quadruped_stabilizer.ino', { type: 'success' });
  });
  document.getElementById('sbMcuSync2dBtn')?.addEventListener('click', () => {
    const ino = buildExportIno();
    if (window.quadrupedWokwiBenchApi && typeof window.quadrupedWokwiBenchApi.setCode === 'function') {
      window.quadrupedWokwiBenchApi.setCode(ino);
      if (window.quadrupedShowToast) window.quadrupedShowToast('Sent stabilization sketch to 2D Schematic MCU ✓', { type: 'success' });
    }
  });
  updateEnvModeUi();

  const modeContainer = sidebarEl || hostEl;
  modeContainer.querySelectorAll('[data-sb-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      api.setMode(btn.dataset.sbMode);
    });
  });

  if (sidebarEl) {
    const hp = document.getElementById('sbHealthPill');
    if (hp) {
      hp.addEventListener('click', () => {
        if (window.quadrupedStudioShell && typeof window.quadrupedStudioShell.openBottomConsole === 'function') {
          window.quadrupedStudioShell.openBottomConsole();
        }
      });
    }
  }

  // 3D Raycasting
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downXY = { x: 0, y: 0 };

  if (renderer) {
    renderer.domElement.addEventListener('pointerdown', (e) => { downXY = { x: e.clientX, y: e.clientY }; });

    renderer.domElement.addEventListener('pointermove', (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const clampTip = (leftPx, topPx) => {
        hoverTipEl.style.left = Math.max(8, Math.min(rect.width - 292, leftPx)) + 'px';
        hoverTipEl.style.top = Math.max(8, Math.min(rect.height - 96, topPx)) + 'px';
      };

      const visibleWires = wireMeshes.filter(w => w.visible);
      const hits = raycaster.intersectObjects([...pinMeshes, ...jumperMeshes, ...visibleWires], false);
      if (hits.length) {
        const ud = hits[0].object.userData;
        renderer.domElement.style.cursor = 'pointer';
        hoverTipEl.classList.remove('hidden');
        clampTip(e.clientX - rect.left + 12, e.clientY - rect.top - 28);
        if (ud.type === 'pin') {
          state.hoveredWireId = null;
          const compMeta = COMP_MAP[ud.compId];
          hoverTipEl.innerHTML = `<div class="font-semibold text-lab-accent">${escapeHtml(compMeta ? compMeta.name : ud.compId.toUpperCase())} · ${escapeHtml(ud.label)}</div><div class="text-slate-300">[${escapeHtml(ud.domain)}]${compMeta ? ' — ' + escapeHtml(compMeta.desc) : ''}</div>`;
        } else if (ud.type === 'ubec-jumper') {
          state.hoveredWireId = null;
          hoverTipEl.textContent = `Click to set UBEC Jumper → ${ud.volt}V`;
        } else if (ud.type === 'wire') {
          state.hoveredWireId = ud.wireId;
          hoverTipEl.textContent = `${ud.a} → ${ud.b} | ${ud.railName} | ${ud.awg}`;
        }
        applyWireVisibility();
        return;
      }

      if (state.hoveredWireId) {
        state.hoveredWireId = null;
        applyWireVisibility();
      }

      if (state.mode === 'layout') {
        const slotHits = raycaster.intersectObjects(slotMeshes, false);
        if (slotHits.length) {
          const sud = slotHits[0].object.userData;
          const occMeta = sud.occId ? COMP_MAP[sud.occId] : null;
          const selMeta = COMP_MAP[state.selectedCompId];
          const actionText = sud.occId === state.selectedCompId
            ? `Currently holding ${selMeta.name}`
            : occMeta
              ? `Occupied by ${occMeta.name} — Click to swap with ${selMeta.name}`
              : `Empty slot — Click to place ${selMeta.name} here`;
          renderer.domElement.style.cursor = 'pointer';
          hoverTipEl.classList.remove('hidden');
          clampTip(e.clientX - rect.left + 12, e.clientY - rect.top - 32);
          hoverTipEl.innerHTML = `<div class="font-semibold text-sky-300">${escapeHtml(sud.label)}</div><div class="text-slate-200">${escapeHtml(actionText)}</div>`;
          return;
        }
      }

      const compHits = raycaster.intersectObjects(componentsGroup.children, true);
      if (compHits.length) {
        const compId = findComponentId(compHits[0].object);
        const meta = compId ? COMP_MAP[compId] : null;
        if (meta) {
          const pl = state.placements[compId];
          const slLabel = pl && SLOT_MAP[pl.slotId] ? SLOT_MAP[pl.slotId].label : 'Unplaced';
          const footer = state.mode === 'layout'
            ? (compId === state.selectedCompId ? 'Selected — click any deck pad to move or swap' : 'Click to select this component for moving')
            : meta.placementTip;
          renderer.domElement.style.cursor = 'pointer';
          hoverTipEl.classList.remove('hidden');
          clampTip(e.clientX - rect.left + 14, e.clientY - rect.top - 38);
          hoverTipEl.innerHTML = `
            <div class="flex items-center justify-between gap-2 border-b border-white/10 pb-0.5 mb-1">
              <strong class="text-white">${escapeHtml(meta.name)} (${meta.massG}g)</strong>
              <span class="text-sky-300">${escapeHtml(slLabel)}</span>
            </div>
            <div class="text-slate-200">${escapeHtml(meta.desc)}</div>
            <div class="text-amber-300 mt-1">Connections: ${escapeHtml(meta.pinsInfo)}</div>
            <div class="text-slate-400 mt-0.5">${escapeHtml(footer)}</div>
          `;
          return;
        }
      }

      renderer.domElement.style.cursor = 'grab';
      hoverTipEl.classList.add('hidden');
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downXY.x, e.clientY - downXY.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const jHits = raycaster.intersectObjects(jumperMeshes, false);
      if (jHits.length) {
        state.ubecVolt = jHits[0].object.userData.volt;
        rebuildRobotGeometry();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
        return;
      }

      if (state.mode === 'layout') {
        const sHits = raycaster.intersectObjects(slotMeshes, false);
        if (sHits.length) {
          moveComponentToSlot(state.selectedCompId, sHits[0].object.userData.slotId);
          return;
        }
        const cHits = raycaster.intersectObjects(componentsGroup.children, true);
        if (cHits.length) {
          const compId = findComponentId(cHits[0].object);
          if (compId && COMP_MAP[compId]) {
            state.selectedCompId = compId;
            rebuildRobotGeometry();
            renderLeftPanel();
            return;
          }
        }
      }

      const pHits = raycaster.intersectObjects(pinMeshes, false);
      if (pHits.length) {
        const pinId = pHits[0].object.userData.pinId;
        if (!state.selectedPinId) {
          state.selectedPinId = pinId;
          rebuildRobotGeometry();
          renderLeftPanel();
        } else if (state.selectedPinId === pinId) {
          state.selectedPinId = null;
          rebuildRobotGeometry();
          renderLeftPanel();
        } else {
          const a = state.selectedPinId, b = pinId;
          if (!state.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) {
            state.wires.push({ id: 'w_' + (++wireSeq), a, b });
          }
          state.selectedPinId = null;
          rebuildRobotGeometry();
          if (state.mainSwitchOn) triggerPowerTest();
          renderLeftPanel();
        }
        return;
      }

      const wHits = raycaster.intersectObjects(wireMeshes.filter(w => w.visible), false);
      if (wHits.length) {
        const wid = wHits[0].object.userData.wireId;
        if (String(wid).startsWith('harness_')) {
          state.servoHarnessWired = false;
        } else {
          state.wires = state.wires.filter(w => w.id !== wid);
        }
        rebuildWires3D();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      }
    });
  }

  const resizeObserver = new ResizeObserver(() => {
    if (disposed || !renderer) return;
    const w = Math.max(300, viewportEl.clientWidth);
    const h = Math.max(240, viewportEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(viewportEl);

  rebuildTerrain3D();
  rebuildRobotGeometry();
  renderLeftPanel();

  function animate(now) {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.004, (now - prevTime) / 1000));
    prevTime = now;
    if (camTransition && controls) {
      const alpha = Math.min(1, dt * 8);
      camera.position.lerp(camTransition.pos, alpha);
      controls.target.lerp(camTransition.target, alpha);
      if (camera.position.distanceTo(camTransition.pos) < 1.2 && controls.target.distanceTo(camTransition.target) < 0.8) {
        camera.position.copy(camTransition.pos);
        controls.target.copy(camTransition.target);
        camTransition = null;
      }
    }
    if (!state.simPaused) {
      const scaledDt = dt * Math.max(0.1, Math.min(2.5, Number(state.simSpeed) || 1.0));
      const steps = Math.max(1, Math.min(4, Math.ceil(scaledDt / 0.033)));
      const stepDt = scaledDt / steps;
      for (let k = 0; k < steps; k++) {
        updateRobotKinematics(stepDt);
      }
    }
    if (controls) controls.update();
    if (renderer) renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }
  rafId = requestAnimationFrame(animate);

  const api = {
    getState: () => state,
    computeMassAndCom,
    evaluateCircuit3D,
    triggerPowerTest,
    startWalkTest,
    rebuildRobotGeometry,
    rebuildTerrain3D,
    getTerrainHeight,
    getRobotConfigHeader,
    applyWireVisibility,
    renderLeftPanel,
    moveComponentToSlot,
    applyLayoutPreset,
    autoConfigureLayout,
    addComponentToFirstFreeSlot,
    removeComponentFromChassis,
    autoWirePlacedComponents,
    importWokwiCircuitToRobot,
    applyPushImpulse: phys.applyPushImpulse,
    getPhysicsBodyInfo: phys.getBodyInfo,
    getLegLinkClearance,
    setSimSpeed: (spd) => {
      const v = Number(spd);
      if (v <= 0) {
        state.simPaused = true;
      } else {
        state.simPaused = false;
        state.simSpeed = Math.max(0.1, Math.min(2.5, v || 1.0));
      }
      renderLeftPanel();
    },
    getSensorData: () => state.walk.sensorData,
    setControlMode: (m) => {
      state.walk.controlMode = m === 'manual' ? 'manual' : 'auto';
      if (state.walk.controlMode === 'auto') state.walk.manualInput = { forward: 0, turn: 0, boostLift: false };
      renderLeftPanel();
    },
    setManualInput: (inp) => {
      state.walk.manualInput = {
        forward: Number(inp && inp.forward) || 0,
        turn: Number(inp && inp.turn) || 0,
        boostLift: Boolean(inp && inp.boostLift)
      };
      if (state.walk.manualInput.forward !== 0 || state.walk.manualInput.turn !== 0) {
        ensureWalkActiveForManualDrive();
      }
    },
    getComponentScreenPos: (compId) => {
      const target = componentsGroup.children.find(c => c.userData && c.userData.compId === compId);
      if (!target || !renderer) return null;
      const box = new THREE.Box3().setFromObject(target);
      const v = new THREE.Vector3();
      box.getCenter(v);
      v.project(camera);
      const rect = renderer.domElement.getBoundingClientRect();
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height
      };
    },
    applyCameraPreset,
    getPhysicsRobotConfig,
    getPayloadSnapshot: () => {
      const m = computeMassAndCom();
      const srv = SERVO_CLASSES[state.frame.servoId] || SERVO_CLASSES.mg90s;
      const placedList = Object.entries(state.placements || {})
        .filter(([compId, pl]) => pl && pl.slotId && COMP_MAP[compId])
        .map(([compId, pl]) => ({
          id: compId,
          name: (COMP_MAP[compId] && COMP_MAP[compId].name) || compId,
          massG: getComponentMassG(compId),
          slotId: pl.slotId
        }));
      return {
        frame: {
          l1: state.frame.l1,
          l2: state.frame.l2,
          hipOffset: state.frame.hipOffset,
          standH: Math.round(getStandHeightMm()),
          length: state.frame.length,
          width: state.frame.width,
          servoId: state.frame.servoId,
          torqueKgCm: srv.torqueKgCm,
          unitMassG: srv.unitMassG
        },
        mass: {
          frameMassG: m.frameMassG,
          legMassG: m.legMassG,
          servoMassG: m.servoMassG,
          electronicsMassG: m.electronicsMassG,
          totalMassG: m.totalMass,
          placedList
        },
        com: {
          comX: Number(m.comX.toFixed(1)),
          comZ: Number(m.comZ.toFixed(1)),
          xHalf: Number(m.xHalf.toFixed(1)),
          zHalf: Number(m.zHalf.toFixed(1))
        },
        payload: computePayloadMetrics(m)
      };
    },
    getVisualDiagnostics: () => ({
      cogDepthTest: comSphereMat.depthTest,
      cogRenderOrder: comSphere.renderOrder,
      plateOpacity: plateMaterials[0] ? plateMaterials[0].opacity : 1,
      maxWireLocalY: state.maxWireLocalY,
      deckTopY: state.frame.deckSpacing / 2 + 3.6,
      visibleWireCount: wireMeshes.filter(m => m.visible).length,
      totalWireCount: wireMeshes.length,
      gridHelperX: Number(gridHelper.position.x.toFixed(2)),
      stepGroupX: stepGroup ? Number(stepGroup.position.x.toFixed(2)) : null,
      stairsGroupX: stairsGroup ? Number(stairsGroup.position.x.toFixed(2)) : null,
      rockyGroupX: rockyGroup ? Number(rockyGroup.position.x.toFixed(2)) : null,
      stepClipped: Boolean(state.walk.stepClipped),
      footPathCount: footPathsGroup.children.length,
      componentCount: componentsGroup.children.length,
      importedComponentCount: importedCircuitMeta.componentCount,
      importedWireCount: importedCircuitMeta.wireCount,
      importedTypes: [...importedCircuitMeta.types],
      pinCount: pinMeshes.length,
      legPitch0: legHandles[0] ? Number(legHandles[0].shoulderPivot.rotation.z.toFixed(3)) : 0,
      twinMode: state.twinMode,
      twinAngles: [...state.twinData.angles]
    }),
    setEnvMode,
    setSurface: (id) => {
      if (!SURFACE_PRESETS[id]) return;
      state.walk.surface = id;
      rebuildTerrain3D();
      renderLeftPanel();
    },
    toggleMcuDrawer,
    getMcuWindowRect: () => {
      if (!mcuDrawerEl) return null;
      const r = mcuDrawerEl.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height), maximized: mcuWinState.maximized };
    },
    setMcuCode,
    flashMcuCode,
    syncCodeToLayout,
    calibrateImu,
    rechargeBattery,
    setServoTrim,
    getHardwareState: () => ({
      ...state.hardware,
      servoTrimDeg: [...state.hardware.servoTrimDeg]
    }),
    getMcuState: () => ({
      envMode: state.envMode,
      open: state.mcu.open,
      preset: state.mcu.preset,
      loopHz: state.mcu.loopHz,
      status: state.mcu.status,
      error: state.mcu.error,
      code: mcuEditor && typeof mcuEditor.getValue === 'function' ? mcuEditor.getValue() : state.mcu.code,
      lastTelemetry: state.mcu.lastTelemetry ? { ...state.mcu.lastTelemetry } : null
    }),
    setMode: (mode) => {
      state.mode = mode;
      modeContainer.querySelectorAll('[data-sb-mode]').forEach(b => b.classList.toggle('ui-btn-active', b.dataset.sbMode === mode));
      rebuildRobotGeometry();
      renderLeftPanel();
      window.dispatchEvent(new CustomEvent('quadruped:sandbox-mode', { detail: { mode } }));
    },
    dispose() {
      try {
        const lastSnap = api.getPayloadSnapshot();
        window.quadrupedLast3DPayloadSnap = lastSnap;
        localStorage.setItem('quadruped_lab_3d_payload_snap_v1', JSON.stringify(lastSnap));
        localStorage.setItem('quadruped_lab_3d_physics_robot_v1', JSON.stringify(getPhysicsRobotConfig()));
      } catch (_) {}
      closeMujocoTest();
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (mcuEditor && typeof mcuEditor.dispose === 'function') mcuEditor.dispose();
      window.removeEventListener('keydown', onCamPresetKey);
      window.removeEventListener('keydown', onManualDriveKeyDown);
      window.removeEventListener('keyup', onManualDriveKeyUp);
      window.removeEventListener('quadruped:pose-preview', onPosePreviewFor3D);
      window.removeEventListener('quadruped:telemetry-line', onTelemetryForTwin);
      window.removeEventListener('quadruped:sim-servo-sync', onSimServoSync);
      window.removeEventListener('quadruped:settings-changed', onSettingsChangedFor3D);
      window.removeEventListener('resize', onMcuWinResize);
      resizeObserver.disconnect();
      Object.values(silkscreenCache).forEach(mat => {
        if (mat && mat.map) mat.map.dispose();
        if (mat) mat.dispose();
      });
      if (controls) controls.dispose();
      if (renderer) renderer.dispose();
      delete window.quadrupedSandbox3DApi;
    }
  };
  window.quadrupedSandbox3DApi = api;
  try {
    const initSnap = api.getPayloadSnapshot();
    window.quadrupedLast3DPayloadSnap = initSnap;
    localStorage.setItem('quadruped_lab_3d_payload_snap_v1', JSON.stringify(initSnap));
  } catch (_) {}
  return api;
}

export function createMiniJointPreview(containerEl) {
  if (!containerEl) return { setActiveChannel: () => {}, triggerWiggle: () => {}, dispose: () => {} };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b11');
  const w = Math.max(200, containerEl.clientWidth || 260);
  const h = Math.max(160, containerEl.clientHeight || 200);
  const camera = new THREE.PerspectiveCamera(42, w / h, 1, 1000);
  camera.position.set(140, 105, 145);
  camera.lookAt(0, 35, 0);

  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    containerEl.innerHTML = '';
    containerEl.appendChild(renderer.domElement);
  } catch {
    return { setActiveChannel: () => {}, triggerWiggle: () => {}, dispose: () => {} };
  }

  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 1.1));
  const dl = new THREE.DirectionalLight(0xffffff, 1.0);
  dl.position.set(100, 150, 100);
  scene.add(dl);
  scene.add(new THREE.GridHelper(220, 12, 0x38bdf8, 0x162033));

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(96, 14, 52),
    new THREE.MeshStandardMaterial({ color: 0x1e293b })
  );
  body.position.y = 54;
  scene.add(body);

  const jointNodes = [];
  const legPos = [
    { sx: 1, sz: -1 }, // FL: ch 0,1,2
    { sx: 1, sz: 1 },  // FR: ch 3,4,5
    { sx: -1, sz: -1 },// RL: ch 6,7,8
    { sx: -1, sz: 1 }  // RR: ch 9,10,11
  ];

  legPos.forEach(lp => {
    const hipM = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    hipM.position.set(lp.sx * 42, 54, lp.sz * 30);
    const thighPiv = new THREE.Group();
    thighPiv.position.set(lp.sx * 42, 54, lp.sz * 38);
    const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(6, 30, 6), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
    thighMesh.position.y = -15;
    const thighHub = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10), new THREE.MeshStandardMaterial({ color: 0x334155 }));

    const kneePiv = new THREE.Group();
    kneePiv.position.y = -30;
    const kneeHub = new THREE.Mesh(new THREE.SphereGeometry(5, 12, 10), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(5, 28, 5), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
    shinMesh.position.y = -14;

    kneePiv.add(kneeHub, shinMesh);
    thighPiv.add(thighHub, thighMesh, kneePiv);
    scene.add(hipM, thighPiv);

    jointNodes.push(
      { mesh: hipM, piv: thighPiv, axis: 'x' },
      { mesh: thighHub, piv: thighPiv, axis: 'z' },
      { mesh: kneeHub, piv: kneePiv, axis: 'z' }
    );
  });

  let activeCh = 0;
  let wiggleEnd = 0;
  let disposed = false;
  let rafId = null;

  function setActiveChannel(ch) {
    activeCh = Math.max(0, Math.min(11, ch));
    jointNodes.forEach((jn, i) => {
      const on = i === activeCh;
      jn.mesh.material.color.setHex(on ? 0x34d399 : 0x334155);
      jn.mesh.material.emissive.setHex(on ? 0x10b981 : 0x000000);
      jn.mesh.scale.setScalar(on ? 1.55 : 1.0);
    });
  }

  function triggerWiggle() {
    wiggleEnd = performance.now() + 950;
  }

  setActiveChannel(0);

  function animate(now) {
    if (disposed) return;
    jointNodes.forEach((jn, i) => {
      if (i === activeCh && now < wiggleEnd) {
        const ang = Math.sin((now / 90)) * 0.32;
        jn.piv.rotation[jn.axis] = ang;
      } else {
        jn.piv.rotation[jn.axis] = 0;
      }
    });
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }
  rafId = requestAnimationFrame(animate);

  return {
    setActiveChannel,
    triggerWiggle,
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      renderer.dispose();
    }
  };
}
