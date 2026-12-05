// RC car simulator workspace: the MuJoCo car, keyboard driving, the ToF autopilot and live telemetry.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadMujocoInPage } from './mujoco-loader.js';
import { initCarPhysics, createCar, MOTORS, BATTERIES, COURSES, TOF_SENSORS, FRONT_SENSORS, L5 } from './sandbox3d-mujoco-car.js';
import { drawPlot, esc } from './bench-plot.js';
import { compileCarController } from './cpp-sim.js';
import { mountCarCodeDrawer } from './car-sim-code.js';

const PLOT_SECONDS = 10;
const KEY_STEER_RATE = 4;     // 1/s: how fast the keyboard steering reaches full lock
const KEY_THROTTLE_RATE = 3;  // 1/s

// appHooks (from the car app, optional): getConfig(), getSketch(), putIntoSketch(code), toast(msg)
export function mountCarSim(hostEl, appHooks = {}) {
  const cfg = { course: 'arena', motorId: 'brushed370', batteryId: 'lipo2s', drive: '4wd', maxThrottle: 0.6, timeScale: 1, assist: true, frontSensor: 'vl53l5cx' };
  const sel = 'rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg';
  const opt = (obj) => Object.entries(obj).map(([id, o]) => `<option value="${id}">${esc(o.label)}</option>`).join('');
  hostEl.innerHTML = `
    <div class="grid gap-3 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)] p-3">
      <div class="flex flex-col gap-2 min-w-0">
        <div data-c="view" class="relative h-[58vh] min-h-[340px] rounded-xl border border-lab-border bg-lab-inset overflow-hidden">
          <div data-c="status" class="absolute left-2 top-2 z-10 px-2 py-1 rounded-md bg-black/50 font-mono text-[11px] text-lab-muted">Loading physics…</div>
          <div data-c="hud" class="absolute right-2 top-2 z-10 px-3 py-2 rounded-lg bg-black/55 font-mono text-right"></div>
          <div class="absolute left-2 bottom-2 z-10 px-2 py-1 rounded-md bg-black/50 font-mono text-[10px] text-lab-muted">W/S or ↑/↓ throttle · A/D or ←/→ steer · Space brake · P autopilot · R reset · C camera</div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button type="button" data-c="auto" class="ui-btn px-3 py-1.5 text-xs">Autopilot: off</button>
          <button type="button" data-c="reset" class="ui-btn px-3 py-1.5 text-xs">Reset</button>
          <button type="button" data-c="pause" class="ui-btn px-3 py-1.5 text-xs">Pause</button>
          <button type="button" data-c="slow" class="ui-btn px-3 py-1.5 text-xs">Slow motion</button>
          <button type="button" data-c="cam" class="ui-btn px-3 py-1.5 text-xs">Camera: chase</button>
          <button type="button" data-c="code" class="ui-btn px-3 py-1.5 text-xs text-sky-300" title="Read and edit the firmware's C++ control loop, and run it on the simulated car">MCU Code</button>
          <button type="button" data-c="assist" class="ui-btn px-3 py-1.5 text-xs" title="Throttle ramp, anti-wheelie, steering limit, rollover guard, ramp and crest limits, pitch control in the air, emergency braking">Driver assist: on</button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-6 gap-2 text-[11px]">
          <label class="flex flex-col gap-1 text-lab-muted">Front sensor<select data-cfg="frontSensor" class="${sel}">${opt(FRONT_SENSORS)}</select></label>
          <label class="flex flex-col gap-1 text-lab-muted">Course<select data-cfg="course" class="${sel}">${opt(COURSES)}</select></label>
          <label class="flex flex-col gap-1 text-lab-muted">Motor<select data-cfg="motorId" class="${sel}">${opt(MOTORS)}</select></label>
          <label class="flex flex-col gap-1 text-lab-muted">Battery<select data-cfg="batteryId" class="${sel}">${opt(BATTERIES)}</select></label>
          <label class="flex flex-col gap-1 text-lab-muted">Drive<select data-cfg="drive" class="${sel}"><option value="4wd">4WD</option><option value="rwd">Rear-wheel drive</option></select></label>
          <label class="flex flex-col gap-1 text-lab-muted">Throttle limit <span data-c="limVal" class="font-mono text-lab-fg"></span>
            <input data-c="lim" type="range" min="10" max="100" step="5">
          </label>
        </div>
        <p class="text-[10px] text-lab-muted">MuJoCo physics: a sprung 1.2–1.3 kg car with its mass placed part by part (battery low in the tub, motor at the back), four tyres, a DS3218 steering servo, the motor through an open differential, a car ESC that brakes and only reverses after brake-neutral-reverse, and a LiPo that sags under load. The control loop is the ESP32 firmware's (MCU Code shows it, and runs your edits): four VL53L0X sensors (three on the bumper, one high to tell ramps from walls) and an MPU6050. It estimates its own speed, brakes for walls in time, meets ramps square and eases over crests, levels the car in the air, and stops wheelies and rollovers. Course, motor, battery and drive changes restart the run.</p>
      </div>
      <div class="flex flex-col gap-2 min-w-0">
        <div data-c="verdict" class="rounded-xl border border-lab-border bg-lab-inset px-3 py-2 text-xs text-lab-muted">Waiting for physics…</div>
        <div data-c="tof" class="rounded-xl border border-lab-border bg-lab-inset px-3 py-2 space-y-1.5"></div>
        <canvas data-plot="speed" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
        <canvas data-plot="power" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
        <canvas data-plot="tilt" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
      </div>
    </div>`;

  const q = (s) => hostEl.querySelector(s);
  const viewEl = q('[data-c="view"]');
  const statusEl = q('[data-c="status"]');
  const hudEl = q('[data-c="hud"]');
  const verdictEl = q('[data-c="verdict"]');
  const tofEl = q('[data-c="tof"]');
  const autoBtn = q('[data-c="auto"]');
  const camBtn = q('[data-c="cam"]');
  const assistBtn = q('[data-c="assist"]');
  assistBtn.addEventListener('click', () => { cfg.assist = !cfg.assist; syncInputs(); });
  const limInput = q('[data-c="lim"]');
  const limVal = q('[data-c="limVal"]');
  const plots = { speed: q('[data-plot="speed"]'), power: q('[data-plot="power"]'), tilt: q('[data-plot="tilt"]') };

  let autopilot = false;
  let paused = false;
  let chase = true;
  const keys = new Set();
  const manual = { throttle: 0, steer: 0 };

  function syncInputs() {
    limInput.value = Math.round(cfg.maxThrottle * 100);
    limVal.textContent = `${Math.round(cfg.maxThrottle * 100)} %`;
    autoBtn.textContent = `Autopilot: ${autopilot ? 'on' : 'off'}`;
    autoBtn.classList.toggle('ui-btn-active', autopilot);
    camBtn.textContent = `Camera: ${chase ? 'chase' : 'orbit'}`;
    assistBtn.textContent = `Driver assist: ${cfg.assist ? 'on' : 'off'}`;
    assistBtn.classList.toggle('ui-btn-active', cfg.assist);
  }
  hostEl.querySelectorAll('[data-cfg]').forEach((el) => {
    el.value = cfg[el.dataset.cfg];
    el.addEventListener('change', () => {
      cfg[el.dataset.cfg] = el.value;
      restart();
    });
  });
  limInput.addEventListener('input', () => {
    cfg.maxThrottle = Number(limInput.value) / 100;
    syncInputs();
  });
  const toggleAuto = () => {
    autopilot = !autopilot;
    syncInputs();
  };
  const toggleCam = () => {
    chase = !chase;
    controls.enabled = !chase;
    syncInputs();
  };
  autoBtn.addEventListener('click', toggleAuto);
  camBtn.addEventListener('click', () => toggleCam());
  q('[data-c="reset"]').addEventListener('click', () => restart());
  q('[data-c="pause"]').addEventListener('click', (e) => {
    paused = !paused;
    e.currentTarget.textContent = paused ? 'Resume' : 'Pause';
  });
  q('[data-c="slow"]').addEventListener('click', (e) => {
    cfg.timeScale = cfg.timeScale === 1 ? 0.25 : 1;
    e.currentTarget.classList.toggle('ui-btn-active', cfg.timeScale !== 1);
  });

  const DRIVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ']);
  function onKeyDown(e) {
    if (hostEl.offsetParent === null) return;   // the simulator tab is hidden
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;   // typing in the code editor
    const k = e.key.toLowerCase();
    if (DRIVE_KEYS.has(k)) {
      keys.add(k);
      e.preventDefault();
      if (autopilot && k !== ' ') {
        autopilot = false;   // touching the controls takes over from the autopilot
        syncInputs();
      }
    } else if (k === 'p') toggleAuto();
    else if (k === 'r') restart();
    else if (k === 'c') toggleCam();
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => keys.clear());

  // ---- Three.js scene (metres) ----
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b11');
  scene.fog = new THREE.Fog('#070b11', 8, 22);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.02, 80);
  camera.position.set(-1.2, 0.6, 0);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    viewEl.appendChild(renderer.domElement);
  } catch (err) {
    viewEl.innerHTML = `<div class="p-4 text-xs font-mono text-lab-rose">WebGL initialization failed: ${esc(err.message)}</div>`;
    return { dispose: () => { hostEl.innerHTML = ''; } };
  }
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enabled = false;
  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  sun.position.set(3, 6, 2);
  scene.add(sun);
  const grid = new THREE.GridHelper(60, 120, 0x38bdf8, 0x1e293b);
  grid.position.y = 0.001;
  scene.add(grid);

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra });
  const courseGroup = new THREE.Group();
  const carGroup = new THREE.Group();
  const wheelGroups = [];
  const rayLines = [];
  scene.add(courseGroup, carGroup);

  function disposeGroup(g) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    while (g.children.length) g.remove(g.children[0]);
  }

  const KIND_COLORS = { wall: 0x334155, block: 0xb45309, ramp: 0x0e7490, table: 0x155e75, bump: 0x475569, cone: 0xf97316, leg: 0x94a3b8 };
  function buildCourse(geom) {
    disposeGroup(courseGroup);
    geom.boxes.forEach((b) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2), mat(KIND_COLORS[b.kind] || 0x475569));
      m.position.set(b.cx, b.cy, b.cz);
      m.rotation.set(0, b.rotY || 0, b.rotZ || 0);
      courseGroup.add(m);
    });
    geom.cyls.forEach((c) => {
      const shape = c.kind === 'leg' ? new THREE.CylinderGeometry(c.r, c.r, c.hy * 2, 12) : new THREE.ConeGeometry(c.r, c.hy * 2, 18);
      const m = new THREE.Mesh(shape, mat(KIND_COLORS[c.kind] || 0xf97316));
      m.position.set(c.cx, c.hy, c.cz);
      courseGroup.add(m);
    });
  }

  function buildCar(geom) {
    disposeGroup(carGroup);
    wheelGroups.length = 0;
    rayLines.length = 0;
    const body = new THREE.Group();
    const c = geom.chassis;
    const tub = new THREE.Mesh(new THREE.BoxGeometry(c.hx * 2, c.hy * 2, c.hz * 2), mat(0x1e293b));
    body.add(tub);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(c.hx * 1.5, 0.05, c.hz * 2.2), mat(0xf59e0b, { metalness: 0.3, roughness: 0.35 }));
    shell.position.set(-0.01, 0.05, 0);
    body.add(shell);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(c.hx * 0.7, 0.04, c.hz * 1.6), mat(0x0f172a, { metalness: 0.5, roughness: 0.2 }));
    cabin.position.set(-0.03, 0.09, 0);
    body.add(cabin);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.025, c.hz * 1.8), mat(0x38bdf8, { emissive: 0x0c4a6e, emissiveIntensity: 0.6 }));
    bumper.position.set(c.hx, 0.01, 0);
    body.add(bumper);
    carGroup.add(body);
    carGroup.userData.body = body;
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(geom.wheelR, geom.wheelR, geom.wheelW, 28), mat(0x111827, { roughness: 0.95 }));
      tire.rotation.x = Math.PI / 2;
      g.add(tire);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(geom.wheelR * 0.6, geom.wheelR * 0.6, geom.wheelW * 1.02, 6), mat(0xe5e7eb, { metalness: 0.6, roughness: 0.3 }));
      rim.rotation.x = Math.PI / 2;
      g.add(rim);
      carGroup.add(g);
      wheelGroups.push(g);
    }
    // The 8x8 grid's 64 hits, as dots coloured by distance
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(64 * 3), 3));
    pg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(64 * 3), 3));
    const dots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, opacity: 0.95 }));
    dots.visible = geom.frontSensor === 'vl53l5cx';
    carGroup.add(dots);
    carGroup.userData.dots = dots;
    for (let i = 0; i < TOF_SENSORS.length; i++) {
      const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]);
      const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.85 }));
      carGroup.add(line);
      rayLines.push(line);
    }
  }

  function resize() {
    const w = Math.max(200, viewEl.clientWidth);
    const h = Math.max(200, viewEl.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(viewEl);
  resize();

  // ---- Simulation lifecycle ----
  let car = null;
  let ready = false;
  let disposed = false;
  let history = [];
  let run = null;

  // The C++ control loop from the MCU Code drawer, compiled for the car as it is now built
  const cppEnv = () => ({ useL5: cfg.frontSensor === 'vl53l5cx', tofRangeM: 2, l5RangeM: L5.rangeM });
  const codeBtn = q('[data-c="code"]');
  const codeDrawer = mountCarCodeDrawer(viewEl, {
    flash(source) {
      const res = compileCarController(source, cppEnv());
      if (res.ok && car) car.setController(res.create());
      else if (car) car.setController(null);
      return res;
    },
    check: (source) => compileCarController(source, cppEnv()),
    useBuiltin() { if (car) car.setController(null); },
    state: () => (car ? car.getState() : null),
    serial: () => (car ? car.controllerSerial() : [])
  }, { ...appHooks, onOpenChange: (open) => codeBtn.classList.toggle('ui-btn-active', open) });
  codeBtn.addEventListener('click', () => codeDrawer.toggle());
  codeBtn.classList.toggle('ui-btn-active', codeDrawer.isOpen());

  function restart() {
    if (!ready || disposed) return;
    if (car) car.dispose();
    car = null;
    const source = codeDrawer.activeCode();
    const compiled = source ? compileCarController(source, cppEnv()) : null;
    try {
      car = createCar({ course: cfg.course, motorId: cfg.motorId, batteryId: cfg.batteryId, drive: cfg.drive, frontSensor: cfg.frontSensor, controller: compiled && compiled.ok ? compiled.create() : undefined });
      codeDrawer.reportBuild(compiled);
    } catch (err) {
      statusEl.textContent = `Could not build the car: ${err && err.message ? err.message : err}`;
      statusEl.classList.add('text-lab-rose');
      return;
    }
    statusEl.classList.remove('text-lab-rose');
    manual.throttle = 0;
    manual.steer = 0;
    history = [];
    run = { topKmh: 0, airTime: 0, maxAir: 0, airNow: 0, minV: 99 };
    buildCourse(car.geometry);
    buildCar(car.geometry);
    const st = car.getState();
    camera.position.set(st.pos.x - 1.2, 0.6, st.pos.z);
    controls.target.set(st.pos.x, 0.05, st.pos.z);
  }

  loadMujocoInPage()
    .then(() => initCarPhysics())
    .then(() => {
      if (disposed) return;
      ready = true;
      restart();
    })
    .catch((err) => {
      statusEl.textContent = `Physics failed to load: ${err && err.message ? err.message : err}`;
      statusEl.classList.add('text-lab-rose');
    });

  function applyPose(obj, p) {
    obj.position.set(p.x, p.y, p.z);
    obj.quaternion.set(p.qx, p.qy, p.qz, p.qw);
  }

  function updateManual(dt) {
    const up = keys.has('w') || keys.has('arrowup');
    const down = keys.has('s') || keys.has('arrowdown');
    const left = keys.has('a') || keys.has('arrowleft');
    const right = keys.has('d') || keys.has('arrowright');
    const tT = up && !down ? 1 : down && !up ? -1 : 0;
    const sT = left && !right ? 1 : right && !left ? -1 : 0;
    const step = (v, target, rate) => v + Math.max(-rate * dt, Math.min(rate * dt, target - v));
    manual.throttle = tT === 0 ? 0 : step(manual.throttle, tT, KEY_THROTTLE_RATE);
    manual.steer = step(manual.steer, sT, KEY_STEER_RATE);
  }

  function tofRow(t) {
    const pct = Math.min(100, (t.distM / car.geometry.tofRangeM) * 100);
    const color = t.distM < 0.25 ? 'bg-rose-500' : t.distM < 0.8 ? 'bg-amber-400' : 'bg-emerald-400';
    return `<div class="flex items-center gap-2 font-mono text-[11px]">
      <span class="w-14 text-lab-muted">${esc(t.label)}</span>
      <div class="flex-1 h-2 rounded bg-lab-bg overflow-hidden"><div class="h-full ${color}" style="width:${pct.toFixed(0)}%"></div></div>
      <span class="w-16 text-right text-lab-fg">${t.inRange ? Math.round(t.distM * 1000) + ' mm' : 'clear'}</span>
    </div>`;
  }

  // Near red, far blue; no hit dark
  function depthColor(d) {
    if (d === null) return [0.12, 0.16, 0.23];
    const t = Math.min(1, d / 2.5);
    return [1 - 0.8 * t, 0.35 + 0.45 * (1 - Math.abs(t - 0.5) * 2), 0.25 + 0.75 * t];
  }
  function depthCells(z) {
    let html = '';
    for (let row = 7; row >= 0; row--) {
      for (let col = 0; col < 8; col++) {
        const d = z[row * 8 + col];
        const hit = d < L5.rangeM * 0.98;
        const [r, g, b] = depthColor(hit ? d : null);
        html += `<div title="${hit ? Math.round(d * 100) + ' cm' : 'nothing in range'}" class="aspect-square text-[7px] leading-none flex items-center justify-center text-black/70" style="background:rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})">${hit && d < 1 ? Math.round(d * 10) : ''}</div>`;
      }
    }
    return html;
  }

  function verdict(st) {
    const g = car.geometry;
    let cls = 'text-lab-emerald';
    let msg;
    if (st.diverged) {
      cls = 'text-lab-rose';
      msg = 'The physics solver lost stability. Press Reset.';
    } else if (st.upsideDown) {
      cls = 'text-lab-rose';
      msg = 'Upside down. Press R to put it back on its wheels.';
    } else if (st.autopilot) {
      const b = st.brain || {};
      const toGo = b.target !== undefined ? Math.round(Math.abs(Math.atan2(Math.sin(b.target - b.yaw), Math.cos(b.target - b.yaw))) * 180 / Math.PI) : 0;
      msg = st.autopilotMode === 'reverse' || st.autopilotMode === 'turn'
        ? `Autopilot: K-turn ${b.dir > 0 ? 'to the left' : 'to the right'}, leg ${(b.legs || 0) + 1} ${st.autopilotMode === 'reverse' ? 'backward' : 'forward'}, ${toGo}° to go toward the most open direction it remembers.`
        : 'Autopilot: driving, braking for walls in time and steering toward open space.';
    } else {
      msg = cfg.assist ? 'Manual driving with driver assists. Press P to hand over to the autopilot.' : 'Manual driving, assists off: nothing stops a wheelie or a rollover.';
    }
    const ASSIST_LABELS = { autoBrake: 'emergency brake', wheelie: 'anti-wheelie', rollGuard: 'rollover guard', steerLimited: 'steering limited for speed', rampAhead: 'ramp ahead', onRamp: 'on a ramp', downhill: 'downhill', crest: 'easing over the crest', airborne: 'in the air: levelling with throttle and brake', braking: 'braking' };
    const active = Object.keys(ASSIST_LABELS).filter(k => st.assists && st.assists[k]);
    if (active.length && !st.upsideDown) msg += ' ' + active.map(k => ASSIST_LABELS[k]).join(' · ') + '.';
    if (st.batteryPct < 20) {
      cls = 'text-lab-amber';
      msg += ' Battery low: a LiPo should not go below 3.3 V per cell.';
    }
    const air = run.maxAir > 0.05 ? ` · longest jump ${run.maxAir.toFixed(2)} s` : '';
    verdictEl.innerHTML = `<span class="${cls} font-semibold">${esc(msg)}</span>
      <span class="block mt-1 font-mono text-[11px] text-lab-muted">
        ${esc(g.motor.label)} · ${esc(g.battery.label)} · ${g.drive.toUpperCase()} · ${g.totalMassKg.toFixed(2)} kg ·
        top ${run.topKmh.toFixed(1)} km/h · firmware's speed estimate ${st.vEstMs.toFixed(1)} m/s (real ${st.speedMs.toFixed(1)}) · ${st.odometerM.toFixed(1)} m driven · ${st.collisions} hits${air}
      </span>
      <span class="block mt-1 font-mono text-[11px] text-lab-muted">
        Battery ${st.batteryV.toFixed(2)} V (${(st.batteryV / g.battery.cells).toFixed(2)} V/cell, low ${run.minV.toFixed(2)} V) · ${st.batteryPct.toFixed(0)} % · ${st.mAhUsed.toFixed(0)} mAh used ·
        current ${st.currentA.toFixed(1)} A, peak ${st.peakA.toFixed(1)} A of the ESC's ${g.motor.escMaxA} A
      </span>`;
  }

  function drawPlots() {
    drawPlot(plots.speed, history, PLOT_SECONDS, [
      { label: 'speed km/h', color: '#34d399', get: p => p.v },
      { label: 'throttle ×10', color: 'rgba(251,191,36,0.8)', width: 1, get: p => p.thr * 10 }
    ], { title: 'Speed (km/h) · throttle', zero: true, minSpan: 4, digits: 1 });
    drawPlot(plots.power, history, PLOT_SECONDS, [
      { label: 'current A', color: '#fb7185', get: p => p.a },
      { label: 'battery V', color: '#38bdf8', get: p => p.bv }
    ], { title: 'Battery current (A) · voltage (V)', zero: true, minSpan: 4, digits: 1 });
    drawPlot(plots.tilt, history, PLOT_SECONDS, [
      { label: 'pitch', color: '#fbbf24', get: p => p.pitch },
      { label: 'roll', color: '#38bdf8', get: p => p.roll },
      { label: 'steer', color: 'rgba(196,181,253,0.8)', width: 1, get: p => p.steer }
    ], { title: 'Pitch · roll · steering (deg)', zero: true, minSpan: 6, digits: 0 });
  }

  // ---- Main loop ----
  let rafId = null;
  let lastTs = null;
  let uiAccum = 0;
  const camGoal = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const lastCarPos = new THREE.Vector3();
  function frame(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    if (hostEl.offsetParent === null) {         // hidden behind the Build & learn tab: pause
      lastTs = null;
      return;
    }
    const frameDt = lastTs === null ? 0 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (car && !paused) {
      const dt = frameDt * cfg.timeScale;
      updateManual(frameDt);
      const braking = keys.has(' ');
      if (autopilot) {
        car.setDrive({ autopilot: true, maxThrottle: cfg.maxThrottle });
      } else {
        car.setDrive({ autopilot: false, brake: braking, throttle: braking ? 0 : manual.throttle, steer: manual.steer, maxThrottle: cfg.maxThrottle, assist: cfg.assist });
      }
      car.step(dt);
      const st = car.getState();
      run.topKmh = Math.max(run.topKmh, Math.abs(st.speedKmh));
      run.minV = Math.min(run.minV, st.batteryV);
      run.airNow = st.airborne ? run.airNow + dt : 0;
      run.maxAir = Math.max(run.maxAir, run.airNow);
      history.push({ t: st.t, v: st.speedKmh, thr: st.throttle, a: st.currentA, bv: st.batteryV, pitch: st.pitchDeg, roll: st.rollDeg, steer: st.steerDeg });
      while (history.length && history[0].t < st.t - PLOT_SECONDS) history.shift();

      applyPose(carGroup.userData.body, st.poses.car);
      st.poses.wheels.forEach((p, i) => applyPose(wheelGroups[i], p));
      const dots = carGroup.userData.dots;
      if (dots && st.zones) {
        const pos = dots.geometry.attributes.position;
        const col = dots.geometry.attributes.color;
        st.zones.forEach((d, k) => {
          const dir = st.zoneDirs[k];
          const hit = d < L5.rangeM * 0.98;
          const dd = hit ? d : 0;
          pos.setXYZ(k, st.zoneOrigin.x + dir.x * dd, st.zoneOrigin.y + dir.y * dd, st.zoneOrigin.z + dir.z * dd);
          const c = depthColor(hit ? d : null);
          col.setXYZ(k, c[0], c[1], c[2]);
        });
        pos.needsUpdate = true;
        col.needsUpdate = true;
        dots.geometry.computeBoundingSphere();
      }
      const hideCentre = car.geometry.frontSensor === 'vl53l5cx';
      st.tof.forEach((t, i) => {
        const line = rayLines[i];
        line.visible = !(hideCentre && (t.id === 'center' || t.id === 'high'));
        const pos = line.geometry.attributes.position;
        pos.setXYZ(0, t.from.x, t.from.y, t.from.z);
        pos.setXYZ(1, t.from.x + t.dir.x * t.distM, t.from.y + t.dir.y * t.distM, t.from.z + t.dir.z * t.distM);
        pos.needsUpdate = true;
        line.geometry.computeBoundingSphere();
        line.material.color.setHex(t.distM < 0.25 ? 0xfb7185 : t.distM < 0.8 ? 0xfbbf24 : 0x34d399);
        line.material.opacity = t.inRange ? 0.9 : 0.25;
      });

      // Camera
      const p = st.poses.car;
      const qc = new THREE.Quaternion(p.qx, p.qy, p.qz, p.qw);
      const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(qc);
      fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) fwd.set(1, 0, 0);
      fwd.normalize();
      if (chase) {
        camGoal.set(p.x - fwd.x * 1.1, Math.max(0.35, p.y + 0.45), p.z - fwd.z * 1.1);
        camera.position.lerp(camGoal, 1 - Math.exp(-4 * frameDt));
        lookAt.set(p.x + fwd.x * 0.4, p.y + 0.05, p.z + fwd.z * 0.4);
        camera.lookAt(lookAt);
        controls.target.copy(lookAt);
      } else {
        const delta = new THREE.Vector3(p.x, p.y, p.z).sub(lastCarPos);
        controls.target.add(delta);
        camera.position.add(delta);
        controls.update();
      }
      lastCarPos.set(p.x, p.y, p.z);

      uiAccum += frameDt;
      if (uiAccum > 0.1) {
        uiAccum = 0;
        hudEl.innerHTML = `<div class="text-2xl font-bold text-white">${Math.abs(st.speedKmh).toFixed(1)}<span class="text-xs text-lab-muted"> km/h</span></div>
          <div class="text-[11px] ${st.batteryPct < 20 ? 'text-lab-amber' : 'text-lab-muted'}">${st.batteryV.toFixed(2)} V · ${st.currentA.toFixed(1)} A</div>
          <div class="text-[11px] ${st.autopilot ? 'text-amber-300' : 'text-lab-muted'}">${st.autopilot ? 'AUTOPILOT' : 'MANUAL'}${st.airborne ? ' · AIRBORNE' : ''}</div>
          ${st.assists && st.assists.autoBrake ? '<div class="text-[11px] text-rose-300">AUTO BRAKE</div>' : st.assists && (st.assists.wheelie || st.assists.rollGuard) ? '<div class="text-[11px] text-amber-300">STABILITY</div>' : st.assists && (st.assists.onRamp || st.assists.rampAhead) ? '<div class="text-[11px] text-sky-300">RAMP</div>' : ''}`;
        if (st.zones) {
          const sides = st.tof.filter(t => t.id === 'left' || t.id === 'right');
          tofEl.innerHTML = `<div class="text-[10px] uppercase text-lab-muted font-semibold">VL53L5CX 8×8 depth grid (top row up, as the car sees it)</div>
            <div class="flex gap-3 items-start">
              <div class="grid grid-cols-8 gap-px w-40 shrink-0 rounded overflow-hidden border border-lab-border">${depthCells(st.zones)}</div>
              <div class="flex-1 space-y-1 text-[10px] font-mono text-lab-muted">
                ${st.view ? `<div>path clear <span class="text-white">${st.view.pathC >= 3.9 ? '4 m+' : Math.round(st.view.pathC * 100) + ' cm'}</span></div>
                <div>heading for the gap at <span class="text-white">${Math.round(-st.view.gapAz * 180 / Math.PI)}°</span></div>
                <div>${st.view.ramp ? '<span class="text-sky-300">ramp ahead</span>' : 'no ramp'} · ${st.view.cols.some(c => c.low && c.clear < 3) ? '<span class="text-amber-300">low obstacle seen</span>' : 'nothing low'}</div>` : ''}
              </div>
            </div>${sides.map(tofRow).join('')}`;
        } else {
          tofEl.innerHTML = `<div class="text-[10px] uppercase text-lab-muted font-semibold">VL53L0X time-of-flight sensors (the high one tells a ramp from a wall)</div>${st.tof.map(tofRow).join('')}`;
        }
        verdict(st);
        statusEl.textContent = `${COURSES[cfg.course].label} · t ${st.t.toFixed(1)} s${cfg.timeScale !== 1 ? ' · slow motion' : ''}${st.controller === 'cpp' ? ' · your C++ control loop' : ''}`;
        if (codeDrawer.isOpen()) codeDrawer.update();
      }
      drawPlots();
    } else if (!chase) {
      controls.update();
    }
    renderer.render(scene, camera);
  }
  syncInputs();
  rafId = requestAnimationFrame(frame);

  return {
    refreshCode: () => codeDrawer.refreshFromSetup(),
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      ro.disconnect();
      codeDrawer.dispose();
      controls.dispose();
      if (car) car.dispose();
      car = null;
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      renderer.dispose();
      hostEl.innerHTML = '';
    }
  };
}
