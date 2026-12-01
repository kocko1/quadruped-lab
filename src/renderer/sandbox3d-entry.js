import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const MATERIALS = {
  pla: { id: 'pla', name: 'PLA+', density: 1.0, color: 0x1e293b },
  petg: { id: 'petg', name: 'PETG', density: 1.04, color: 0x1e3a5f },
  cf: { id: 'cf', name: 'Carbon Fiber', density: 0.62, color: 0x111827 }
};

const SERVO_CLASSES = {
  mg90s: { id: 'mg90s', name: 'MG90S', label: 'MG90S (2.2 kg·cm, 13g)', torqueKgCm: 2.2, unitMassG: 13, color: 0x0284c7, scale: 1.0 },
  mg996r: { id: 'mg996r', name: 'MG996R', label: 'MG996R (9.4 kg·cm, 55g)', torqueKgCm: 9.4, unitMassG: 55, color: 0x0f766e, scale: 1.25 },
  ds3218: { id: 'ds3218', name: 'DS3218', label: 'DS3218 (20 kg·cm, 60g)', torqueKgCm: 20.0, unitMassG: 60, color: 0x7c3aed, scale: 1.32 }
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
    name: 'HENGE 8A UBEC',
    massG: 22,
    desc: 'High-current switching regulator supplying 5V (safe for MG90S) up to 8A peak servo draw.',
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
  { id: 'belly_rear', label: 'Under-Belly · Rear', deck: 'belly', xFrac: -0.40, zFrac: 0 }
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
  esp32: { slotId: 'top_front', rotDeg: 0 },
  battery: { slotId: 'top_center', rotDeg: 0 },
  mpu6050: { slotId: 'top_rear', rotDeg: 0 },
  switch: { slotId: 'top_right', rotDeg: 0 },
  mini360: { slotId: 'top_left', rotDeg: 0 },
  ubec: { slotId: 'bot_front', rotDeg: 0 },
  pca9685: { slotId: 'bot_center', rotDeg: 0 },
  cap: { slotId: 'bot_rear', rotDeg: 0 }
};

const LAYOUT_PRESETS = {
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
      servoId: 'mg90s'
    },
    placements: JSON.parse(JSON.stringify(REFERENCE_PLACEMENTS)),
    selectedCompId: 'battery',
    ubecVolt: 5.0,
    mainSwitchOn: false,
    servoHarnessWired: true,
    wires: REFERENCE_WIRES.map((w, i) => ({ id: 'ref_' + i, ...w })),
    selectedPinId: null,
    lastReport: null,
    maxWireLocalY: 0,
    walk: {
      gait: 'trot', // 'stand' | 'creep' | 'trot'
      terrain: 'flat', // 'flat' | 'ramp' | 'step' | 'stairs' | 'bumpy' | 'camber' | 'rocky'
      rampDeg: 10,
      stepHeightMm: 18,
      camberDeg: 10,
      stepLiftMm: 24,
      stepClipped: false,
      rollDeg: 0,
      pitchDeg: 0,
      yawDeg: 0,
      imuAutoLevel: true,
      active: false,
      status: 'READY', // 'READY' | 'DROPPING' | 'WALKING' | 'STALL' | 'TIPPED' | 'FAULT'
      yMm: 95,
      vyMm: 0,
      simPitchRad: 0,
      simRollRad: 0,
      collapseFrac: 0,
      phase: 0,
      distanceCm: 0,
      tippedReason: ''
    }
  };

  let wireSeq = 500;
  let disposed = false;
  let rafId = null;
  let twinSimTimer = null;
  let prevTime = performance.now();

  if (sidebarEl) {
    sidebarEl.innerHTML = `
      <div class="grid grid-cols-2 gap-1" id="sbModeBtns">
        <button type="button" data-sb-mode="frame" class="ui-btn px-2 py-1.5 text-[11px] font-medium ui-btn-active">A. Frame</button>
        <button type="button" data-sb-mode="layout" class="ui-btn px-2 py-1.5 text-[11px] font-medium">B. Layout</button>
        <button type="button" data-sb-mode="wire" class="ui-btn px-2 py-1.5 text-[11px] font-medium">C. Wiring</button>
        <button type="button" data-sb-mode="walk" class="ui-btn px-2 py-1.5 text-[11px] font-medium">D. Walk</button>
      </div>
      <div id="sbPanelLeft" class="space-y-2.5 text-xs"></div>
    `;
    hostEl.innerHTML = `
      <div class="relative w-full h-full bg-[#070a0f] overflow-hidden">
        <div id="sbViewport3D" class="w-full h-full"></div>
        <div id="sbHoverTip" class="pointer-events-none hidden absolute max-w-[280px] px-2.5 py-1.5 rounded-lg studio-glass font-mono text-[10px] text-white leading-snug shadow-lg z-20"></div>

        <!-- Top-Left Floating Glassmorphic Status & Telemetry -->
        <div class="pointer-events-none absolute top-3 left-3 flex flex-col gap-1.5 z-10 max-w-[60%]">
          <div id="sbOverlayBadge" class="px-2.5 py-1 rounded-lg studio-glass font-mono text-[11px] text-lab-muted">
            Drag to orbit · Scroll to zoom
          </div>
          <div class="px-2.5 py-1 rounded-lg studio-glass font-mono text-[10px] flex flex-wrap items-center gap-2.5">
            <span>Mass: <strong id="sbHudMass" class="text-white">0g</strong></span>
            <span>Load: <strong id="sbHudLoad" class="text-lab-emerald">0%</strong></span>
            <span>Dist: <strong id="sbHudDist" class="text-lab-amber">0.0 cm</strong></span>
          </div>
        </div>

        <!-- Top-Right Floating Glassmorphic Tools -->
        <div class="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-1.5 z-10">
          <button type="button" id="sbTwinLiveBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px] text-lab-fg">Digital Twin: OFF</button>
          <button type="button" id="sbTwinSimBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2 py-1 font-mono text-[10px] text-lab-accent">Sim Twin</button>
          <button type="button" id="sbGhostBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px] text-lab-fg">Ghost Frame</button>
          <button type="button" id="sbResetCamBtn" class="studio-glass hover:border-sky-400/50 rounded-lg px-2.5 py-1 font-mono text-[10px] text-lab-fg">Reset Cam</button>
        </div>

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
            <button type="button" id="sbTwinLiveBtn" class="ui-btn px-2.5 py-1 text-[10px] font-mono">Digital Twin: OFF</button>
            <button type="button" id="sbTwinSimBtn" class="ui-btn px-2 py-1 text-[10px] font-mono text-lab-accent">Sim Twin</button>
            <span class="text-lab-border">|</span>
            <span>Mass: <strong id="sbHudMass" class="text-white">0g</strong></span>
            <span>Load: <strong id="sbHudLoad" class="text-lab-emerald">0%</strong></span>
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
  let camberGridMesh = null;

  const STEP_PERIOD_MM = 240;
  const STAIRS_PERIOD_MM = 360;
  const ROCKY_PERIOD_MM = 400;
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

  function getTerrainScrollMm() {
    return state.walk.status === 'WALKING' && state.walk.gait !== 'stand'
      ? state.walk.distanceCm * 10
      : 0;
  }

  function wrapTileCoord(val, period) {
    const half = period / 2;
    return (((val + half) % period) + period) % period - half;
  }

  function getTerrainHeight(x, z) {
    const t = state.walk.terrain;
    const scroll = getTerrainScrollMm();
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
      return Math.sin((x + scroll) * 0.08) * 7 + Math.cos(z * 0.09) * 5;
    }
    if (t === 'camber') {
      const camberRad = (state.walk.camberDeg * Math.PI) / 180;
      return Math.max(-45, Math.min(45, Math.tan(camberRad) * z));
    }
    if (t === 'rocky') {
      const tx = wrapTileCoord(x + scroll, ROCKY_PERIOD_MM);
      let maxH = 0;
      for (let i = 0; i < ROCKY_BLOCKS.length; i++) {
        const b = ROCKY_BLOCKS[i];
        if (Math.abs(tx - b.x) <= b.w * 0.5 && Math.abs(z - b.z) <= b.d * 0.5) {
          if (b.h > maxH) maxH = b.h;
        }
      }
      return maxH;
    }
    return 0;
  }

  function rebuildTerrain3D() {
    while (terrainGroup.children.length) terrainGroup.remove(terrainGroup.children[0]);
    rampGridMesh = null;
    bumpyGeo = null;
    stepGroup = null;
    stairsGroup = null;
    rockyGroup = null;
    camberGridMesh = null;
    gridHelper.position.x = 0;

    const t = state.walk.terrain;
    if (t === 'flat') {
      gridHelper.visible = true;
      const base = new THREE.Mesh(
        new THREE.PlaneGeometry(900, 900),
        new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.9, transparent: true, opacity: 0.72 })
      );
      base.rotation.x = -Math.PI / 2;
      base.position.y = -0.4;
      terrainGroup.add(base);
    } else if (t === 'ramp') {
      gridHelper.visible = false;
      const slopeRad = (state.walk.rampDeg * Math.PI) / 180;
      const rampMesh = new THREE.Mesh(
        new THREE.BoxGeometry(560, 4, 420),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
      );
      rampMesh.rotation.z = slopeRad;
      rampMesh.position.y = -2;
      rampGridMesh = new THREE.GridHelper(520, 26, 0x38bdf8, 0x1e293b);
      rampGridMesh.rotation.z = slopeRad;
      rampGridMesh.position.y = 0.3;
      terrainGroup.add(rampMesh, rampGridMesh);
    } else if (t === 'step') {
      gridHelper.visible = true;
      const h = state.walk.stepHeightMm;
      stepGroup = new THREE.Group();
      const slabMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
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
      gridHelper.visible = true;
      const hStep = Math.max(8, Math.round(state.walk.stepHeightMm * 0.7));
      stairsGroup = new THREE.Group();
      const treadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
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
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75, wireframe: false })
      );
      const wire = new THREE.Mesh(
        bumpyGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.28 })
      );
      wire.position.y = 0.2;
      terrainGroup.add(mesh, wire);
    } else if (t === 'camber') {
      gridHelper.visible = false;
      const camberRad = (state.walk.camberDeg * Math.PI) / 180;
      const camberMesh = new THREE.Mesh(
        new THREE.BoxGeometry(560, 4, 420),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 })
      );
      camberMesh.rotation.x = -camberRad;
      camberMesh.position.y = -2;
      camberGridMesh = new THREE.GridHelper(520, 26, 0x34d399, 0x1e293b);
      camberGridMesh.rotation.x = -camberRad;
      camberGridMesh.position.y = 0.3;
      terrainGroup.add(camberMesh, camberGridMesh);
    } else if (t === 'rocky') {
      gridHelper.visible = true;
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
    }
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

  function applyLayoutPreset(presetKey) {
    const preset = LAYOUT_PRESETS[presetKey];
    if (!preset) return;
    state.placements = JSON.parse(JSON.stringify(preset.placements));
    rebuildRobotGeometry();
    renderLeftPanel();
  }

  function computeMassAndCom() {
    const mat = MATERIALS[state.frame.material];
    const srv = SERVO_CLASSES[state.frame.servoId];
    const areaRatio = (state.frame.length * state.frame.width) / (150 * 82);
    const frameMassG = Math.round(115 * areaRatio * mat.density);
    const legMassG = Math.round(4 * ((state.frame.l1 + state.frame.l2) * 0.35) * mat.density);
    const servoMassG = 12 * srv.unitMassG;

    let totalMass = frameMassG + legMassG + servoMassG;
    let wx = 0, wy = 0, wz = 0;

    for (const [compId, pl] of Object.entries(state.placements)) {
      if (!pl || !pl.slotId || !COMP_MAP[compId]) continue;
      const m = COMP_MAP[compId].massG;
      const pos = getSlotLocalPos(pl.slotId);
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
    const gaitShrink = state.walk.gait === 'trot' ? 0.14 : state.walk.gait === 'creep' ? 0.32 : 0.90;
    const effXHalf = xHalf * gaitShrink;
    const effZHalf = zHalf * (state.walk.gait === 'trot' ? 0.45 : 0.85);
    const marginMm = Math.min(effXHalf - Math.abs(comX), effZHalf - Math.abs(comZ));

    const totalKg = totalMass / 1000;
    const supportLegs = state.walk.gait === 'trot' ? 2 : state.walk.gait === 'creep' ? 3 : 4;
    const dynFactor = state.walk.gait === 'trot' ? 1.38 : state.walk.gait === 'creep' ? 1.15 : 1.0;
    const comSkew = 1 + (Math.abs(comX) / Math.max(40, xHalf)) * 0.3;
    const perLegKg = (totalKg / supportLegs) * comSkew;
    const momentArmCm = (state.frame.l1 * 0.54 + state.frame.l2 * 0.16) / 10;
    const reqTorqueKgCm = perLegKg * momentArmCm * dynFactor;
    const peakLoadPct = Math.round((reqTorqueKgCm / srv.torqueKgCm) * 100);

    const mpuPl = state.placements.mpu6050;
    let mpuWarning = '';
    if (!mpuPl || !mpuPl.slotId) {
      mpuWarning = 'MPU6050 not placed on chassis';
    } else {
      const slPos = getSlotLocalPos(mpuPl.slotId);
      const rot = ((mpuPl.rotDeg || 0) % 360 + 360) % 360;
      if (slPos.upsideDown) mpuWarning = 'MPU6050 mounted upside-down (Under-Belly)!';
      else if (rot !== 0) mpuWarning = `MPU6050 rotated ${rot}° (X arrow must point Forward +X)`;
    }

    return {
      totalMass,
      frameMassG,
      servoMassG,
      comX,
      comY,
      comZ,
      effXHalf,
      effZHalf,
      marginMm,
      reqTorqueKgCm,
      peakLoadPct,
      mpuWarning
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
      // HENGE 8A UBEC with ribbed aluminum heatsink, label & 3 clickable jumper posts
      addBox(36, 9, 22, 0x111827, 0, 4.5, 0, { roughness: 0.55 });
      for (let f = -1; f <= 1; f += 0.65) {
        addBox(33, 2.8, 1.4, 0x64748b, 0, 10.4, f * 8, { metalness: 0.8, roughness: 0.3 });
      }
      addSilkPlate(26, 10, 12.0, 0, -5, 'ubec_lbl', 'HENGE 8A', '5V/6V/7.4V', '#0f172a', '#38bdf8');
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
    document.getElementById('sbHudDist').textContent = state.walk.distanceCm.toFixed(1) + ' cm';

    const wDistEl = document.getElementById('sbWalkDistOut');
    if (wDistEl) wDistEl.textContent = state.walk.distanceCm.toFixed(1) + ' cm';
    const wLoadEl = document.getElementById('sbWalkLoadOut');
    if (wLoadEl) {
      wLoadEl.textContent = info.peakLoadPct + '%';
      wLoadEl.className = info.peakLoadPct > 100 ? 'text-lab-rose' : 'text-lab-emerald';
    }
    const wMarginEl = document.getElementById('sbWalkMarginOut');
    if (wMarginEl) {
      wMarginEl.textContent = (info.marginMm >= 0 ? '+' : '') + info.marginMm.toFixed(1) + ' mm';
      wMarginEl.className = info.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald';
    }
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
    const mpuGndOk = sameNet('ESP_GND', 'MPU_GND');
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
    const mpuVccOk = sameNet('ESP_3V3', 'MPU_VCC');
    const i2cSwapped =
      sameNet('ESP_SDA', 'PCA_SCL') || sameNet('ESP_SCL', 'PCA_SDA') ||
      sameNet('ESP_SDA', 'MPU_SCL') || sameNet('ESP_SCL', 'MPU_SDA') ||
      sameNet('ESP_SDA', 'ESP_SCL');

    const pcaI2cOk = pcaVccOk && !i2cSwapped && sameNet('ESP_SDA', 'PCA_SDA') && sameNet('ESP_SCL', 'PCA_SCL');
    const mpuI2cOk = mpuVccOk && !i2cSwapped && sameNet('ESP_SDA', 'MPU_SDA') && sameNet('ESP_SCL', 'MPU_SCL');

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

    if (appliedServoV === 6.0) {
      logs.push('⚠ [WARNING] UBEC at 6.0V — near MG90S upper limit.');
      logs.push('I2C OK: 0x40, 0x68 — 12 Servos Armed (6.0V Warning)');
      return { status: 'ok_warn6v', badge: 'ARMED WITH 6.0V WARNING', tone: 'amber', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: 6.0, logs };
    }

    if (!hasCapBuffer) {
      logs.push('⚠ [WARNING] Missing 1000µF Cap — Voltage sag spikes (4.2V dip)!');
      logs.push('I2C OK: 0x40, 0x68 — 12 Servos Armed (No Cap)');
      return { status: 'ok_nocap', badge: 'BOOTED WITH VOLTAGE SAG WARNING', tone: 'amber', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: 4.2, logs };
    }

    logs.push('I2C OK: 0x40, 0x68 — 12 Servos Armed');
    return { status: 'ok', badge: 'I2C OK: 0x40, 0x68 — 12 SERVOS ARMED ✓', tone: 'emerald', espLit: true, pcaLit: true, mpuLit: true, smokeTarget: null, railVoltage: 5.0, logs };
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

  function solveLegPose(leg, footWorld, l1, l2, kneeDir) {
    const hipW = leg.localHip.clone().applyMatrix4(chassisGroup.matrixWorld);
    const dx = footWorld.x - hipW.x;
    const dy = footWorld.y - hipW.y;
    const dz = footWorld.z - hipW.z;

    const abAngle = Math.atan2(dz * leg.sz, -dy);
    const planarY = -Math.hypot(dy, dz);
    const dist = Math.min(l1 + l2 - 1, Math.max(Math.abs(l1 - l2) + 1, Math.hypot(dx, planarY)));
    const baseAngle = Math.atan2(dx, -planarY);
    const cosA = Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
    const bend = Math.acos(cosA);
    const thighPitch = kneeDir === 'dog' ? baseAngle - bend : baseAngle + bend;
    const cosK = Math.min(1, Math.max(-1, (l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2)));
    const kneeAngle = Math.PI - Math.acos(cosK);
    const shinPitch = kneeDir === 'dog' ? thighPitch + kneeAngle : thighPitch - kneeAngle;

    leg.shoulderPivot.position.copy(hipW);
    leg.shoulderPivot.rotation.set(abAngle * leg.sz, 0, thighPitch);

    const kneeLocal = new THREE.Vector3(0, -l1, 0).applyEuler(leg.shoulderPivot.rotation).add(hipW);
    leg.shinGroup.position.copy(kneeLocal);
    leg.shinGroup.rotation.set(abAngle * leg.sz, 0, shinPitch);
  }

  function updateRobotKinematics(dt) {
    const standH = getStandHeightMm();
    const { l1, l2, kneeDir } = state.frame;
    const mech = computeMassAndCom();

    // Digital Twin Override Mode
    if (state.twinMode !== 'off') {
      const tw = state.twinData;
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
        const abDeg = (tw.angles[idx * 3] || 90) - 90;
        const hipDeg = (tw.angles[idx * 3 + 1] || 90) - 90;
        const kneeDeg = (tw.angles[idx * 3 + 2] || 90) - 90;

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

    const baseTerrainCenter = getTerrainHeight(0, 0);

    if (state.walk.active) {
      if (state.walk.status === 'DROPPING') {
        state.walk.vyMm -= 2400 * dt;
        state.walk.yMm += state.walk.vyMm * dt;
        if (state.walk.yMm <= standH + baseTerrainCenter) {
          state.walk.yMm = standH + baseTerrainCenter;
          state.walk.vyMm = 0;
          if (mech.marginMm < 0) {
            state.walk.status = 'TIPPED';
            state.walk.tippedReason = mech.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
          } else if (mech.peakLoadPct > 100) {
            state.walk.status = 'STALL';
          } else {
            state.walk.status = 'WALKING';
          }
          renderLeftPanel();
        }
      } else if (state.walk.status === 'STALL') {
        state.walk.collapseFrac = Math.min(1, state.walk.collapseFrac + dt * 2.2);
        state.walk.yMm = Math.max(16 + baseTerrainCenter, (standH + baseTerrainCenter) * (1 - state.walk.collapseFrac) + (16 + baseTerrainCenter) * state.walk.collapseFrac);
      } else if (state.walk.status === 'TIPPED') {
        const dir = mech.comX >= 0 ? -1 : 1;
        state.walk.simPitchRad += (dir * 0.42 - state.walk.simPitchRad) * Math.min(1, dt * 6);
        state.walk.yMm = Math.max(28 + baseTerrainCenter, standH * 0.55 + baseTerrainCenter);
      } else if (state.walk.status === 'WALKING') {
        if (mech.marginMm < 0) {
          state.walk.status = 'TIPPED';
          state.walk.tippedReason = mech.comX >= 0 ? 'FRONT-HEAVY' : 'REAR-HEAVY';
          renderLeftPanel();
        } else if (mech.peakLoadPct > 100) {
          state.walk.status = 'STALL';
          renderLeftPanel();
        } else {
          const xSpan = state.frame.length * 0.42;
          const zSpan = state.frame.width * 0.5 + state.frame.hipOffset;
          const frontH = (getTerrainHeight(xSpan, -zSpan) + getTerrainHeight(xSpan, zSpan)) * 0.5;
          const rearH = (getTerrainHeight(-xSpan, -zSpan) + getTerrainHeight(-xSpan, zSpan)) * 0.5;
          const rightH = (getTerrainHeight(-xSpan, zSpan) + getTerrainHeight(xSpan, zSpan)) * 0.5;
          const leftH = (getTerrainHeight(-xSpan, -zSpan) + getTerrainHeight(xSpan, -zSpan)) * 0.5;
          const terrainSlopeRad = Math.atan2(frontH - rearH, xSpan * 2);
          const terrainRollRad = Math.atan2(rightH - leftH, zSpan * 2);
          const avgGroundH = (frontH + rearH + leftH + rightH) * 0.25;
          const gaitBob = state.walk.gait === 'stand' ? 0 : Math.abs(Math.sin(state.walk.phase * Math.PI * 2)) * 3.0;
          const targetBodyY = standH + avgGroundH + gaitBob;
          state.walk.yMm += (targetBodyY - state.walk.yMm) * Math.min(1, dt * 8);

          const imuActive = state.walk.imuAutoLevel && !mech.mpuWarning && state.lastReport && state.lastReport.mpuLit;
          const targetPitch = (state.walk.pitchDeg * Math.PI) / 180 + (imuActive ? 0 : terrainSlopeRad);
          const targetRoll = (state.walk.rollDeg * Math.PI) / 180 + (imuActive ? 0 : -terrainRollRad);
          state.walk.simPitchRad += (targetPitch - state.walk.simPitchRad) * Math.min(1, dt * 8);
          state.walk.simRollRad += (targetRoll - state.walk.simRollRad) * Math.min(1, dt * 8);

          if (state.walk.gait !== 'stand') {
            const freq = state.walk.gait === 'trot' ? 1.85 : 1.15;
            const speed = state.walk.gait === 'trot' ? 12.0 : 6.4;
            state.walk.phase = (state.walk.phase + dt * freq) % 1;
            state.walk.distanceCm += speed * dt;
          }
        }
      }
    } else {
      state.walk.yMm = standH + baseTerrainCenter;
      state.walk.simPitchRad = (state.walk.pitchDeg * Math.PI) / 180;
      state.walk.simRollRad = (state.walk.rollDeg * Math.PI) / 180;
      state.walk.stepClipped = false;
    }

    // Scroll floor grid / terrain visually under walking robot
    const scrollMm = getTerrainScrollMm();
    if (state.walk.terrain === 'flat') {
      gridHelper.position.x = -(scrollMm % 20);
    } else if (state.walk.terrain === 'ramp' && rampGridMesh) {
      const stepOffset = -(scrollMm % 20);
      const slopeRad = (state.walk.rampDeg * Math.PI) / 180;
      rampGridMesh.position.x = stepOffset * Math.cos(slopeRad);
      rampGridMesh.position.y = 0.3 + stepOffset * Math.sin(slopeRad);
    } else if (state.walk.terrain === 'step' && stepGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      stepGroup.position.x = -(scrollMm % STEP_PERIOD_MM);
    } else if (state.walk.terrain === 'stairs' && stairsGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      stairsGroup.position.x = -(scrollMm % STAIRS_PERIOD_MM);
    } else if (state.walk.terrain === 'bumpy' && bumpyGeo) {
      const pos = bumpyGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        pos.setY(i, Math.sin((vx + scrollMm) * 0.08) * 7 + Math.cos(vz * 0.09) * 5);
      }
      pos.needsUpdate = true;
      bumpyGeo.computeVertexNormals();
    } else if (state.walk.terrain === 'camber' && camberGridMesh) {
      camberGridMesh.position.x = -(scrollMm % 20);
    } else if (state.walk.terrain === 'rocky' && rockyGroup) {
      gridHelper.position.x = -(scrollMm % 20);
      rockyGroup.position.x = -(scrollMm % ROCKY_PERIOD_MM);
    }

    chassisGroup.position.set(0, state.walk.yMm, 0);
    chassisGroup.rotation.set(state.walk.simRollRad, (state.walk.yawDeg * Math.PI) / 180, state.walk.simPitchRad);
    chassisGroup.updateMatrixWorld(true);

    const duty = state.walk.gait === 'trot' ? 0.5 : state.walk.gait === 'creep' ? 0.75 : 1.0;
    const strideHalf = state.walk.status === 'WALKING' && state.walk.gait !== 'stand' ? 30 : 0;
    const liftH = state.walk.status === 'WALKING' && state.walk.gait !== 'stand' ? state.walk.stepLiftMm : 0;
    const reqStepH = state.walk.terrain === 'stairs' ? Math.max(8, Math.round(state.walk.stepHeightMm * 0.7)) : state.walk.stepHeightMm;
    state.walk.stepClipped = state.walk.status === 'WALKING' &&
      state.walk.gait !== 'stand' &&
      (state.walk.terrain === 'step' || state.walk.terrain === 'stairs') &&
      reqStepH > state.walk.stepLiftMm + 2;
    const legJitter = state.lastReport && state.lastReport.status === 'missing_gnd' ? (Math.random() - 0.5) * 14 : 0;

    // Order legs clockwise around perimeter for clean Support Polygon loop: FL -> FR -> RR -> RL
    const orderIdx = [0, 1, 3, 2];
    const footResults = [];

    legHandles.forEach((lg, idx) => {
      const pOff = state.walk.gait === 'creep' ? [0, 0.5, 0.25, 0.75][idx] : lg.phaseOff;
      const p = (state.walk.phase + pOff) % 1;
      let sx = 0, ly = 0, onGround = true;
      if (strideHalf > 0) {
        if (p < duty) {
          sx = strideHalf * (1 - 2 * (p / duty));
          onGround = true;
        } else {
          const u = (p - duty) / (1 - duty);
          sx = strideHalf * (-1 + 2 * u);
          ly = Math.sin(u * Math.PI) * liftH;
          onGround = false;
        }
      }
      const fx = lg.localHip.x + sx + legJitter;
      const fz = lg.localHip.z;
      const groundH = getTerrainHeight(fx, fz);
      const footWorld = new THREE.Vector3(fx, groundH + ly, fz);
      solveLegPose(lg, footWorld, l1, l2, kneeDir);
      footResults[idx] = { footWorld, onGround };
    });

    groundedFeetWorld = [];
    orderIdx.forEach(idx => {
      if (footResults[idx] && footResults[idx].onGround) {
        groundedFeetWorld.push(footResults[idx].footWorld);
      }
    });

    if (state.mode === 'walk') {
      if (state.walk.status === 'FAULT') {
        const msg = state.lastReport ? state.lastReport.badge : 'Wiring fault detected';
        overlayBadgeEl.textContent = `WIRING FAULT: ${msg} — Fix in Mode C or Load Ref Build`;
        overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-rose-950/90 border border-lab-rose font-mono text-[11px] text-rose-200 z-10';
      } else if (state.walk.status === 'STALL') {
        overlayBadgeEl.textContent = `SERVO STALL (${mech.peakLoadPct}% LOAD > 100%) — Upgrade Servos or Shorten L1`;
        overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-rose-950/90 border border-lab-rose font-mono text-[11px] text-rose-200 z-10';
      } else if (state.walk.status === 'TIPPED') {
        overlayBadgeEl.textContent = `TIPPING (${state.walk.tippedReason}) — Rebalance 18650 Battery in Mode B`;
        overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-rose-950/90 border border-lab-rose font-mono text-[11px] text-rose-200 z-10';
      } else if (state.walk.status === 'WALKING' && state.walk.stepClipped) {
        overlayBadgeEl.textContent = `STEP CLIPPED (${reqStepH}mm > ${state.walk.stepLiftMm}mm lift) — Increase Step Lift`;
        overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-amber-950/90 border border-lab-amber font-mono text-[11px] text-amber-200 z-10';
      } else if (state.walk.status === 'WALKING') {
        overlayBadgeEl.textContent = `LIVE 3D ${state.walk.gait.toUpperCase()} · Terrain: ${state.walk.terrain.toUpperCase()} · Load ${mech.peakLoadPct}%`;
        overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-emerald-950/90 border border-lab-emerald font-mono text-[11px] text-emerald-200 z-10';
      } else {
        overlayBadgeEl.textContent = 'Select Terrain & click Drop & Test Walk';
        overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border border-lab-border font-mono text-[11px] text-lab-muted z-10';
      }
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

  function startWalkTest() {
    if (twinSimTimer) {
      clearInterval(twinSimTimer);
      twinSimTimer = null;
    }
    if (state.twinMode !== 'off') {
      state.twinMode = 'off';
      updateTwinButtons();
    }
    state.mainSwitchOn = true;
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
    state.walk.yMm = getStandHeightMm() + 95;
    state.walk.vyMm = 0;
    state.walk.collapseFrac = 0;
    state.walk.simPitchRad = 0;
    state.walk.simRollRad = 0;
    state.walk.distanceCm = 0;
    renderLeftPanel();
    return true;
  }

  function renderLeftPanel() {
    const mech = computeMassAndCom();

    if (state.mode === 'frame') {
      overlayBadgeEl.textContent = 'Mode A · Customize 3D Frame, Leg IK & Export robot_config.h';
      overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border border-lab-border font-mono text-[11px] text-lab-muted z-10';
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
          <span class="font-mono text-[10px] uppercase text-lab-muted">12× Servo Class</span>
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
      overlayBadgeEl.textContent = 'Mode B · Click 3D part to select · Click deck pad to move or swap';
      overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border border-lab-border font-mono text-[11px] text-lab-accent z-10';
      const curPl = state.placements[state.selectedCompId] || { slotId: '', rotDeg: 0 };
      const selMeta = COMP_MAP[state.selectedCompId];
      panelLeftEl.innerHTML = `
        <h3 class="font-bold text-sm text-white">Mode B · 3D Component Placement</h3>
        <div class="p-2.5 rounded-lg bg-lab-surface border border-lab-border font-mono text-[11px] space-y-1">
          <div>Total Mass: <strong class="text-white">${mech.totalMass}g</strong> · CoG: <strong class="text-lab-accent">X=${mech.comX.toFixed(1)}mm, Z=${mech.comZ.toFixed(1)}mm</strong></div>
          <div>Support Margin: <strong class="${mech.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald'}">${mech.marginMm.toFixed(1)} mm</strong></div>
          ${mech.mpuWarning ? `<div class="text-lab-amber">⚠ ${mech.mpuWarning}</div>` : '<div class="text-lab-emerald">✓ MPU6050 aligned forward (+X)</div>'}
        </div>

        <div class="space-y-1">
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

        <div class="p-2.5 rounded-lg bg-sky-950/30 border border-sky-500/35 space-y-1">
          <div class="flex items-center justify-between gap-2">
            <strong class="text-xs text-white">${selMeta.name}</strong>
            <span class="font-mono text-[10px] text-lab-accent">${selMeta.massG}g</span>
          </div>
          <div class="text-[11px] text-lab-fg leading-snug">${selMeta.desc}</div>
          <div class="font-mono text-[10px] text-lab-amber">Pins: ${selMeta.pinsInfo}</div>
          <div class="text-[10px] text-lab-muted">${selMeta.placementTip}</div>
        </div>

        <div class="space-y-1">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Parts Tray (Click to Edit)</span>
          <div class="grid grid-cols-1 gap-1">
            ${COMPONENTS_META.map(c => {
              const pl = state.placements[c.id];
              const sl = pl && SLOT_MAP[pl.slotId] ? SLOT_MAP[pl.slotId].label : 'Unplaced';
              return `
                <button type="button" data-sb-comp="${c.id}" class="w-full text-left ui-btn px-2.5 py-1.5 flex items-center justify-between gap-2 ${state.selectedCompId === c.id ? 'ui-btn-active' : ''}">
                  <span class="font-semibold text-white truncate">${c.name} <span class="font-mono text-[10px] text-lab-muted">(${c.massG}g)</span></span>
                  <span class="font-mono text-[10px] text-lab-accent shrink-0">${sl}</span>
                </button>`;
            }).join('')}
          </div>
        </div>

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
      overlayBadgeEl.textContent = state.selectedPinId
        ? `Wiring from ${state.selectedPinId} — Click destination 3D pin`
        : 'Mode C · Deck-Hugging 3D Routing · Hover wire for AWG & Voltage';
      overlayBadgeEl.className = 'pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-lab-surface/90 border border-lab-accent/60 font-mono text-[11px] text-lab-accent z-10';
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
            <span class="font-mono text-[10px] uppercase text-lab-muted">HENGE 8A UBEC Voltage Jumper</span>
            <div class="grid grid-cols-3 gap-1.5">
              ${[5.0, 6.0, 7.4].map(v => `
                <button type="button" data-sb-ubec="${v}" class="ui-btn py-1.5 font-mono text-xs ${state.ubecVolt === v ? (v === 7.4 ? 'border-lab-rose text-lab-rose bg-rose-500/15' : v === 6.0 ? 'border-lab-amber text-lab-amber bg-amber-500/15' : 'ui-btn-active') : ''}">${v}V</button>
              `).join('')}
            </div>
          </div>

          <div class="grid grid-cols-1 gap-1.5 pt-1">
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
      panelLeftEl.querySelectorAll('[data-sb-ubec]').forEach(b => b.addEventListener('click', () => {
        state.ubecVolt = Number(b.dataset.sbUbec);
        rebuildRobotGeometry();
        if (state.mainSwitchOn) triggerPowerTest();
        renderLeftPanel();
      }));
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
        <div class="flex gap-2">
          <button type="button" id="sbDropWalkBtn" class="ui-btn-primary flex-1 py-2 text-xs font-semibold">▶ Drop &amp; Test Walk</button>
          <button type="button" id="sbStopWalkBtn" class="ui-btn px-3 py-2 font-mono text-xs">Reset</button>
        </div>

        ${wStatus === 'FAULT' ? `
          <div class="p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/50 text-[11px] space-y-2">
            <div class="font-mono font-semibold text-lab-rose">${state.lastReport ? state.lastReport.badge : 'Wiring fault detected'}</div>
            <button type="button" id="sbWalkFixRefBtn" class="w-full ui-btn py-1.5 font-mono text-[11px] text-white border-lab-accent">Load Reference Build &amp; Walk</button>
          </div>` : ''}

        <div class="p-2.5 rounded-lg bg-lab-surface border border-lab-border font-mono text-[11px] grid grid-cols-2 gap-1.5">
          <div>Status: <strong id="sbWalkStatusOut" class="${wCls}">${wStatus}</strong></div>
          <div>Dist: <strong id="sbWalkDistOut" class="text-lab-amber">${state.walk.distanceCm.toFixed(1)} cm</strong></div>
          <div>Load: <strong id="sbWalkLoadOut" class="${mech.peakLoadPct > 100 ? 'text-lab-rose' : 'text-lab-emerald'}">${mech.peakLoadPct}%</strong></div>
          <div>Margin: <strong id="sbWalkMarginOut" class="${mech.marginMm < 0 ? 'text-lab-rose' : 'text-lab-emerald'}">${mech.marginMm >= 0 ? '+' : ''}${mech.marginMm.toFixed(1)} mm</strong></div>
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
              { id: 'rocky', lbl: 'Rocky Blocks' }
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
          <label class="block space-y-1 pt-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Foot Step Lift</span><span class="text-lab-accent">${state.walk.stepLiftMm} mm</span></div>
            <input id="sbStepLift" type="range" min="12" max="36" step="2" value="${state.walk.stepLiftMm}" class="w-full" />
          </label>
        </div>

        <div class="space-y-1.5">
          <span class="font-mono text-[10px] uppercase text-lab-muted">Gait Mode</span>
          <div class="grid grid-cols-3 gap-1.5">
            ${[
              { id: 'stand', label: 'Stand' },
              { id: 'creep', label: 'Creep 75%' },
              { id: 'trot', label: 'Trot 50%' }
            ].map(g => `
              <button type="button" data-sb-gait="${g.id}" class="ui-btn py-1.5 text-[11px] ${state.walk.gait === g.id ? 'ui-btn-active' : ''}">${g.label}</button>
            `).join('')}
          </div>
        </div>

        <div class="space-y-2 pt-1 border-t border-lab-border">
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Body Roll</span><span class="text-white">${state.walk.rollDeg}°</span></div>
            <input id="sbRoll" type="range" min="-18" max="18" value="${state.walk.rollDeg}" class="w-full" />
          </label>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Body Pitch</span><span class="text-white">${state.walk.pitchDeg}°</span></div>
            <input id="sbPitch" type="range" min="-18" max="18" value="${state.walk.pitchDeg}" class="w-full" />
          </label>
          <label class="block space-y-1">
            <div class="flex justify-between font-mono text-[10px]"><span class="text-lab-muted">Body Yaw</span><span class="text-white">${state.walk.yawDeg}°</span></div>
            <input id="sbYaw" type="range" min="-20" max="20" value="${state.walk.yawDeg}" class="w-full" />
          </label>
          <button type="button" id="sbImuBtn" class="w-full ui-btn py-1.5 font-mono text-[11px] ${state.walk.imuAutoLevel ? 'ui-btn-active' : ''}">
            IMU Self-Leveling: ${state.walk.imuAutoLevel ? 'ON' : 'OFF'}
          </button>
        </div>
      `;

      document.getElementById('sbDropWalkBtn').addEventListener('click', () => startWalkTest());
      document.getElementById('sbStopWalkBtn').addEventListener('click', () => {
        state.walk.active = false;
        state.walk.status = 'READY';
        state.walk.distanceCm = 0;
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
      panelLeftEl.querySelectorAll('[data-sb-terrain]').forEach(b => b.addEventListener('click', () => {
        state.walk.terrain = b.dataset.sbTerrain;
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
      if (document.getElementById('sbStepLift')) {
        document.getElementById('sbStepLift').addEventListener('input', e => {
          state.walk.stepLiftMm = Number(e.target.value);
          e.target.previousElementSibling.lastElementChild.textContent = e.target.value + ' mm';
        });
      }
      panelLeftEl.querySelectorAll('[data-sb-gait]').forEach(b => b.addEventListener('click', () => {
        state.walk.gait = b.dataset.sbGait;
        if (state.walk.active) {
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
  const twinSimBtn = document.getElementById('sbTwinSimBtn');

  function updateTwinButtons() {
    twinLiveBtn.textContent = state.twinMode === 'live' ? 'Digital Twin: LIVE' : 'Digital Twin: OFF';
    twinLiveBtn.classList.toggle('ui-btn-active', state.twinMode === 'live');
    twinSimBtn.classList.toggle('ui-btn-active', state.twinMode === 'sim');
  }

  twinLiveBtn.addEventListener('click', () => {
    if (twinSimTimer) { clearInterval(twinSimTimer); twinSimTimer = null; }
    state.twinMode = state.twinMode === 'live' ? 'off' : 'live';
    updateTwinButtons();
  });

  twinSimBtn.addEventListener('click', () => {
    if (twinSimTimer) {
      clearInterval(twinSimTimer);
      twinSimTimer = null;
      state.twinMode = 'off';
      updateTwinButtons();
      return;
    }
    state.twinMode = 'sim';
    updateTwinButtons();
    twinSimTimer = setInterval(() => {
      const t = Date.now() / 550;
      const p = (Math.sin(t) * 9).toFixed(1);
      const r = (Math.cos(t * 0.8) * 7).toFixed(1);
      const y = (Math.sin(t * 0.4) * 5).toFixed(1);
      const angs = Array.from({ length: 12 }, (_, i) => (90 + Math.sin(t * 2 + i * 0.6) * 14).toFixed(0)).join(',');
      window.dispatchEvent(new CustomEvent('quadruped:telemetry-line', {
        detail: { line: `TWIN:${p},${r},${y},${angs}`, source: 'sim-twin' }
      }));
    }, 50);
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

  document.getElementById('sbResetCamBtn').addEventListener('click', () => {
    if (!controls) return;
    camera.position.set(190, 165, 220);
    controls.target.set(0, 65, 0);
    controls.update();
  });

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
    updateRobotKinematics(dt);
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
      componentCount: componentsGroup.children.length,
      pinCount: pinMeshes.length,
      legPitch0: legHandles[0] ? Number(legHandles[0].shoulderPivot.rotation.z.toFixed(3)) : 0
    }),
    setMode: (mode) => {
      state.mode = mode;
      modeContainer.querySelectorAll('[data-sb-mode]').forEach(b => b.classList.toggle('ui-btn-active', b.dataset.sbMode === mode));
      rebuildRobotGeometry();
      renderLeftPanel();
      window.dispatchEvent(new CustomEvent('quadruped:sandbox-mode', { detail: { mode } }));
    },
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (twinSimTimer) clearInterval(twinSimTimer);
      window.removeEventListener('quadruped:telemetry-line', onTelemetryForTwin);
      window.removeEventListener('quadruped:settings-changed', onSettingsChangedFor3D);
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
