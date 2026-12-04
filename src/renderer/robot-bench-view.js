// Physics Bench, full robot: the four-leg Rapier robot walking on test terrain.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  initRapier,
  createRobot,
  createRobotScenario,
  ROBOT_SCENARIOS,
  TERRAINS,
  GAITS,
  SERVO_SPECS,
  SHOVE_N,
  SHOVE_S
} from './sandbox3d-rapier-robot.js';
import { drawPlot, esc } from './bench-plot.js';

const PLOT_SECONDS = 8;
const DEFAULT_SPEED_MM_S = { trot: 80, creep: 40 };
const LEG_IDS = ['FL', 'FR', 'RL', 'RR'];
const VIEW_X = [-0.4, 1.6];        // m: terrain drawn in this window
const VIEW_Z = 0.35;
const VIEW_DEPTH = 0.03;           // m: slabs drawn this thick below their top

export function mountRobotView(hostEl) {
  const cfg = {
    servoId: 'mg996r',
    supplyV: 6.0,
    bodyMassKg: 0.45,
    l1Mm: 55,
    l2Mm: 60,
    terrain: 'flat',
    scenario: 'trot',
    timeScale: 1
  };
  const live = { speed: DEFAULT_SPEED_MM_S.trot / 1000, turn: 0, level: true };

  const sel = 'rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg';
  hostEl.innerHTML = `
    <div class="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div class="flex flex-col gap-2">
        <div data-rb="view" class="relative h-[380px] rounded-xl border border-lab-border bg-lab-inset overflow-hidden">
          <div data-rb="status" class="absolute left-2 top-2 z-10 px-2 py-1 rounded-md bg-black/50 font-mono text-[11px] text-lab-muted">Loading physics…</div>
        </div>
        <div class="flex flex-wrap gap-2">
          ${ROBOT_SCENARIOS.map(s => `<button type="button" data-scn="${s.id}" class="ui-btn px-3 py-1.5 text-xs">${esc(s.label)}</button>`).join('')}
          <button type="button" data-rb="pause" class="ui-btn px-3 py-1.5 text-xs">Pause</button>
          <button type="button" data-rb="slow" class="ui-btn px-3 py-1.5 text-xs">Slow motion</button>
          <button type="button" data-rb="restart" class="ui-btn px-3 py-1.5 text-xs">Restart</button>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
          <label class="flex flex-col gap-1 text-lab-muted">Terrain
            <select data-cfg="terrain" class="${sel}">
              ${Object.entries(TERRAINS).map(([id, t]) => `<option value="${id}">${esc(t.label)}</option>`).join('')}
            </select>
          </label>
          <label class="flex flex-col gap-1 text-lab-muted">Servos
            <select data-cfg="servoId" class="${sel}">
              ${Object.entries(SERVO_SPECS).map(([id, s]) => `<option value="${id}">${esc(s.label)}</option>`).join('')}
            </select>
          </label>
          <label class="flex flex-col gap-1 text-lab-muted">Servo supply (V)
            <input data-live="supplyV" type="number" min="4" max="8.4" step="0.1" class="${sel}">
          </label>
          <label class="flex flex-col gap-1 text-lab-muted">Body + electronics (kg)
            <input data-cfg="bodyMassKg" type="number" min="0.15" max="2" step="0.05" class="${sel}">
          </label>
          <label class="flex flex-col gap-1 text-lab-muted">Thigh L1 (mm)
            <input data-cfg="l1Mm" type="number" min="35" max="120" step="1" class="${sel}">
          </label>
          <label class="flex flex-col gap-1 text-lab-muted">Shin L2 (mm)
            <input data-cfg="l2Mm" type="number" min="35" max="120" step="1" class="${sel}">
          </label>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-lab-muted">
          <label class="flex flex-col gap-1">Speed <span data-rb="speedVal" class="font-mono text-lab-fg"></span>
            <input data-live="speed" type="range" min="0" max="200" step="5">
          </label>
          <label class="flex flex-col gap-1">Turn <span data-rb="turnVal" class="font-mono text-lab-fg"></span>
            <input data-live="turn" type="range" min="-60" max="60" step="5">
          </label>
          <label class="flex items-center gap-2 sm:mt-4">
            <input data-live="level" type="checkbox"> IMU body leveling
          </label>
        </div>
        <p class="text-[10px] text-lab-muted">Nothing holds the body up but the feet. A 200 Hz gait loop plays the firmware: trot or creep foot paths, leg IK, gyro heading hold and IMU leveling, all blind to the terrain. Speed, turn, leveling and supply voltage change live; other settings restart the test.</p>
      </div>
      <div class="flex flex-col gap-2">
        <div data-rb="verdict" class="rounded-xl border border-lab-border bg-lab-inset px-3 py-2 text-xs text-lab-muted">Waiting for physics…</div>
        <div class="rounded-xl border border-lab-border bg-lab-inset overflow-x-auto">
          <table class="w-full text-left font-mono text-[11px]">
            <thead class="text-[10px] uppercase text-lab-muted border-b border-lab-border">
              <tr><th class="px-2 py-1.5">Leg</th><th class="px-2 py-1.5">Roll°</th><th class="px-2 py-1.5">Hip°</th><th class="px-2 py-1.5">Knee°</th><th class="px-2 py-1.5">Peak load</th><th class="px-2 py-1.5">A</th><th class="px-2 py-1.5">Foot</th></tr>
            </thead>
            <tbody data-rb="legs"></tbody>
          </table>
        </div>
        <canvas data-plot="attitude" class="w-full h-[105px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
        <canvas data-plot="motion" class="w-full h-[105px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
        <canvas data-plot="power" class="w-full h-[105px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
      </div>
    </div>`;

  const q = (s) => hostEl.querySelector(s);
  const viewEl = q('[data-rb="view"]');
  const statusEl = q('[data-rb="status"]');
  const verdictEl = q('[data-rb="verdict"]');
  const legsEl = q('[data-rb="legs"]');
  const speedValEl = q('[data-rb="speedVal"]');
  const turnValEl = q('[data-rb="turnVal"]');
  const plotEls = {
    attitude: q('[data-plot="attitude"]'),
    motion: q('[data-plot="motion"]'),
    power: q('[data-plot="power"]')
  };
  const speedInput = q('[data-live="speed"]');
  const turnInput = q('[data-live="turn"]');
  const levelInput = q('[data-live="level"]');
  const supplyInput = q('[data-live="supplyV"]');

  function syncLiveInputs() {
    speedInput.value = Math.round(live.speed * 1000);
    turnInput.value = Math.round((live.turn * 180) / Math.PI);
    levelInput.checked = live.level;
    supplyInput.value = cfg.supplyV;
    speedValEl.textContent = `${Math.round(live.speed * 1000)} mm/s`;
    turnValEl.textContent = `${Math.round((live.turn * 180) / Math.PI)} °/s`;
  }

  hostEl.querySelectorAll('[data-cfg]').forEach(el => {
    el.value = cfg[el.dataset.cfg];
    el.addEventListener('change', () => {
      const key = el.dataset.cfg;
      cfg[key] = el.type === 'number' ? Number(el.value) : el.value;
      restart();
    });
  });
  speedInput.addEventListener('input', () => { live.speed = Number(speedInput.value) / 1000; syncLiveInputs(); });
  turnInput.addEventListener('input', () => { live.turn = (Number(turnInput.value) * Math.PI) / 180; syncLiveInputs(); });
  levelInput.addEventListener('change', () => { live.level = levelInput.checked; });
  supplyInput.addEventListener('change', () => {
    cfg.supplyV = Math.min(8.4, Math.max(4, Number(supplyInput.value) || 6));
    if (robot) robot.setSupplyVoltage(cfg.supplyV);
    syncLiveInputs();
  });
  hostEl.querySelectorAll('[data-scn]').forEach(btn => {
    btn.addEventListener('click', () => {
      cfg.scenario = btn.dataset.scn;
      if (DEFAULT_SPEED_MM_S[cfg.scenario]) live.speed = DEFAULT_SPEED_MM_S[cfg.scenario] / 1000;
      live.turn = 0;
      syncLiveInputs();
      restart();
    });
  });
  syncLiveInputs();

  let paused = false;
  q('[data-rb="pause"]').addEventListener('click', (e) => {
    paused = !paused;
    e.currentTarget.textContent = paused ? 'Resume' : 'Pause';
  });
  q('[data-rb="slow"]').addEventListener('click', (e) => {
    cfg.timeScale = cfg.timeScale === 1 ? 0.2 : 1;
    e.currentTarget.classList.toggle('ui-btn-active', cfg.timeScale !== 1);
  });
  q('[data-rb="restart"]').addEventListener('click', () => restart());

  // ---- Three.js scene (millimetres) ----
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b11');
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 8000);
  camera.position.set(-260, 260, 420);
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
  controls.target.set(0, 60, 0);
  controls.enableDamping = true;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(200, 400, 260);
  scene.add(sun);

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra });
  const terrainGroup = new THREE.Group();
  scene.add(terrainGroup);
  const robotGroup = new THREE.Group();
  scene.add(robotGroup);
  const markerGroup = new THREE.Group();
  scene.add(markerGroup);
  let bodyMesh = null;
  let legMeshes = [];
  let footMarkers = [];

  function disposeGroup(g) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    while (g.children.length) g.remove(g.children[0]);
  }

  function buildTerrain(geom) {
    disposeGroup(terrainGroup);
    const grid = new THREE.GridHelper(2000, 80, 0x38bdf8, 0x1e293b);
    grid.position.set(600, 0.2, 0);
    terrainGroup.add(grid);
    geom.terrainBoxes.forEach((b) => {
      const hyVis = Math.min(b.hy, VIEW_DEPTH / 2);
      let cx = b.cx;
      let hx = b.hx;
      if (!b.rotZ) {
        const lo = Math.max(b.cx - b.hx, VIEW_X[0]);
        const hi = Math.min(b.cx + b.hx, VIEW_X[1]);
        if (hi <= lo) return;
        cx = (lo + hi) / 2;
        hx = (hi - lo) / 2;
      }
      const hz = Math.min(b.hz, VIEW_Z);
      // Keep the top surface where it is, draw only a thin slice under it
      const nx = -Math.sin(b.rotZ || 0);
      const ny = Math.cos(b.rotZ || 0);
      const shift = b.hy - hyVis;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(hx * 2000, hyVis * 2000, hz * 2000),
        mat(0x3f4b5c, { transparent: true, opacity: 0.92 })
      );
      mesh.position.set((cx + nx * shift) * 1000, (b.cy + ny * shift) * 1000, b.cz * 1000);
      if (b.rotZ) mesh.rotation.z = b.rotZ;
      terrainGroup.add(mesh);
    });
  }

  function buildRobot(geom) {
    disposeGroup(robotGroup);
    disposeGroup(markerGroup);
    const L = geom.L * 1000;
    const W = geom.W * 1000;
    const H = geom.H * 1000;
    const l1 = geom.l1 * 1000;
    const l2 = geom.l2 * 1000;
    bodyMesh = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(L, H, W), mat(0x1e293b));
    bodyMesh.add(shell);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(L * 0.98, 2, W * 0.98), mat(0x38bdf8, { emissive: 0x0c4a6e, emissiveIntensity: 0.4 }));
    deck.position.y = H / 2 + 1;
    bodyMesh.add(deck);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(6, H * 0.5, W * 0.5), mat(0xfbbf24));
    nose.position.x = L / 2 + 3;
    bodyMesh.add(nose);
    robotGroup.add(bodyMesh);
    legMeshes = LEG_IDS.map(() => {
      const bracket = new THREE.Group();
      bracket.add(new THREE.Mesh(new THREE.BoxGeometry(24, 24, 24), mat(0x1e3a5f)));
      const thigh = new THREE.Group();
      const tm = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, l1, 14), mat(0x38bdf8));
      tm.position.y = -l1 / 2;
      thigh.add(tm);
      const servo = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), mat(0x0f172a));
      servo.position.y = -12;
      thigh.add(servo);
      const shin = new THREE.Group();
      const sm = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, l2, 14), mat(0xfbbf24));
      sm.position.y = -l2 / 2;
      shin.add(sm);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(geom.footR * 1000, 14, 10), mat(0x18181b, { roughness: 0.9 }));
      foot.position.y = -l2;
      shin.add(foot);
      [bracket, thigh, shin].forEach(g => robotGroup.add(g));
      return { bracket, thigh, shin, footLocal: new THREE.Vector3(0, -l2, 0) };
    });
    footMarkers = LEG_IDS.map(() => {
      const m = new THREE.Mesh(new THREE.RingGeometry(6, 8.5, 24), new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      markerGroup.add(m);
      return m;
    });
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
  let robot = null;
  let scn = null;
  let scnTime = 0;
  let history = [];
  let disposed = false;
  let ready = false;
  let run = null;

  function restart() {
    if (!ready || disposed) return;
    if (robot) robot.dispose();
    robot = createRobot({
      servoId: cfg.servoId,
      supplyV: cfg.supplyV,
      bodyMassKg: cfg.bodyMassKg,
      l1Mm: cfg.l1Mm,
      l2Mm: cfg.l2Mm,
      terrain: cfg.terrain
    });
    scn = createRobotScenario(cfg.scenario, robot, live);
    scnTime = 0;
    history = [];
    run = { startX: null, walkT0: null, maxTilt: 0, fellAtMm: null, recent: [] };
    buildTerrain(robot.geometry);
    buildRobot(robot.geometry);
    hostEl.querySelectorAll('[data-scn]').forEach(b => b.classList.toggle('ui-btn-active', b.dataset.scn === cfg.scenario));
  }

  initRapier().then(() => {
    if (disposed) return;
    ready = true;
    restart();
  }).catch(err => {
    statusEl.textContent = `Physics failed to load: ${err && err.message ? err.message : err}`;
    statusEl.classList.add('text-lab-rose');
  });

  function applyPose(group, p) {
    group.position.set(p.x * 1000, p.y * 1000, p.z * 1000);
    group.quaternion.set(p.qx, p.qy, p.qz, p.qw);
  }

  function legRows(st) {
    return LEG_IDS.map((id, i) => {
      const js = st.joints.slice(i * 3, i * 3 + 3);
      const load = Math.max(...js.map(j => j.loadPct));
      const amps = js.reduce((a, j) => a + j.currentA, 0);
      const hot = load >= 90 ? 'text-lab-rose' : load >= 60 ? 'text-lab-amber' : 'text-lab-emerald';
      return `<tr class="border-b border-lab-borderSoft">
        <td class="px-2 py-1 text-lab-fg">${id}</td>
        <td class="px-2 py-1">${js[0].angleDeg.toFixed(0)}</td>
        <td class="px-2 py-1">${js[1].angleDeg.toFixed(0)}</td>
        <td class="px-2 py-1">${js[2].angleDeg.toFixed(0)}</td>
        <td class="px-2 py-1 ${hot}">${Math.round(load)}%</td>
        <td class="px-2 py-1">${amps.toFixed(2)}</td>
        <td class="px-2 py-1 ${st.contacts[i] ? 'text-lab-emerald' : 'text-lab-muted'}">${st.contacts[i] ? 'down' : 'up'}</td>
      </tr>`;
    }).join('');
  }

  function featureEndM(geom) {
    if (geom.terrain === 'step') return geom.featureX;
    if (geom.terrain === 'trench') return geom.featureX + 0.048;
    if (geom.terrain === 'ramp') return geom.featureX + 0.5 * Math.cos((10 * Math.PI) / 180);
    return null;
  }

  function verdict(st) {
    const geom = robot.geometry;
    const xMm = st.posMm.x;
    let cls = 'text-lab-emerald';
    let msg;
    if (st.diverged) {
      cls = 'text-lab-rose';
      msg = 'The physics solver lost stability. Press Restart.';
    } else if (st.held) {
      cls = 'text-lab-muted';
      msg = 'Lowering the robot onto its feet…';
    } else if (st.servosOff || st.fallen) {
      cls = 'text-lab-rose';
      if (run.fellAtMm === null) run.fellAtMm = xMm;
      msg = `Fell over at x = ${run.fellAtMm.toFixed(0)} mm. The firmware cut servo power.`;
      if (st.maxLoadSeenPct >= 95) msg += ' Servos were at stall torque before the fall.';
    } else if (cfg.scenario === 'stand' || cfg.scenario === 'push') {
      msg = `Standing. Peak servo load ${Math.round(st.maxLoadPct)}% (${st.hottestJoint}).`;
      if (cfg.scenario === 'push') {
        msg = scnTime < 2
          ? `Standing; a ${SHOVE_N} N shove for ${SHOVE_S} s comes at 2 s.`
          : `Took a ${SHOVE_N} N shove for ${SHOVE_S} s: tilted at most ${run.maxTilt.toFixed(1)}° and stayed up.`;
      }
      if (st.maxLoadPct >= 95) { cls = 'text-lab-rose'; msg += ' A servo is at stall: too heavy for these servos.'; }
      else if (st.maxLoadPct >= 70) { cls = 'text-lab-amber'; msg += ' Little torque left for walking.'; }
    } else {
      const walkS = run.walkT0 === null ? 0 : st.t - run.walkT0;
      const dist = run.startX === null ? 0 : xMm - run.startX;
      const avg = walkS > 0.5 ? dist / walkS : 0;
      const cmd = live.speed * 1000;
      msg = `${GAITS[st.gait].label}: ${dist.toFixed(0)} mm in ${walkS.toFixed(1)} s, ${avg.toFixed(0)} mm/s`;
      if (cmd > 0 && walkS > 1.5) msg += ` (${Math.round((100 * avg) / cmd)}% of the ${cmd.toFixed(0)} mm/s command)`;
      msg += '.';
      const end = featureEndM(geom);
      const rearHipX = (st.posMm.x / 1000) - geom.xSpan;
      const recentSpeed = run.recent.length > 1
        ? (run.recent[run.recent.length - 1].x - run.recent[0].x) / Math.max(0.1, run.recent[run.recent.length - 1].t - run.recent[0].t)
        : 0;
      if (end !== null && rearHipX > end) {
        msg += ` Made it over the ${TERRAINS[geom.terrain].label.toLowerCase()}.`;
      } else if (cmd > 10 && walkS > 4 && recentSpeed < cmd * 0.15) {
        cls = 'text-lab-amber';
        msg += ` Stalled at x = ${xMm.toFixed(0)} mm: the blind gait cannot get its feet over this.`;
      }
      if (st.maxLoadPct >= 95) { cls = 'text-lab-amber'; msg += ' Servos are hitting stall torque.'; }
    }
    const c = st.contacts.map((d, i) => `${LEG_IDS[i]}${d ? '▼' : '△'}`).join(' ');
    verdictEl.innerHTML = `<span class="${cls} font-semibold">${esc(msg)}</span>
      <span class="block mt-1 font-mono text-[11px] text-lab-muted">
        ${esc(SERVO_SPECS[cfg.servoId].label)} @ ${st.supplyV.toFixed(1)} V · ${geom.totalMassKg.toFixed(2)} kg total ·
        body ${st.posMm.y.toFixed(0)} mm high · roll ${st.rollDeg.toFixed(1)}° pitch ${st.pitchDeg.toFixed(1)}° ·
        ${st.totalCurrentA.toFixed(2)} A · ${esc(c)}
      </span>`;
  }

  function drawPlots() {
    drawPlot(plotEls.attitude, history, PLOT_SECONDS, [
      { label: 'roll', color: '#38bdf8', get: p => p.roll },
      { label: 'pitch', color: '#fbbf24', get: p => p.pitch }
    ], { title: 'Body tilt (deg)', zero: true, minSpan: 4 });
    drawPlot(plotEls.motion, history, PLOT_SECONDS, [
      { label: 'forward mm/s', color: '#34d399', get: p => p.v },
      { label: 'cmd', color: 'rgba(52,211,153,0.5)', dash: [4, 3], width: 1, get: p => p.cmd },
      { label: 'height mm', color: '#c4b5fd', get: p => p.h }
    ], { title: 'Speed · body height', zero: true, minSpan: 40, digits: 0 });
    drawPlot(plotEls.power, history, PLOT_SECONDS, [
      { label: 'current A', color: '#34d399', get: p => p.a },
      { label: 'peak load ÷10 %', color: '#fb7185', get: p => p.load / 10 }
    ], { title: 'Total servo current (A) · peak load', zero: true, minSpan: 2, digits: 1 });
  }

  // ---- Main loop ----
  let rafId = null;
  let lastTs = null;
  let uiAccum = 0;
  const footWorld = new THREE.Vector3();
  function frame(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const frameDt = lastTs === null ? 0 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    if (robot && scn && !paused) {
      const dt = frameDt * cfg.timeScale;
      scn.update(robot, scnTime);
      robot.setCommand({ level: live.level });
      robot.step(dt);
      scnTime += dt;
      const st = robot.getState();
      if (!st.held && run.startX === null) run.startX = st.posMm.x;
      if (st.walking && run.walkT0 === null) run.walkT0 = st.t;
      if (scnTime > 2) run.maxTilt = Math.max(run.maxTilt, Math.abs(st.rollDeg), Math.abs(st.pitchDeg));
      run.recent.push({ t: st.t, x: st.posMm.x });
      while (run.recent.length && run.recent[0].t < st.t - 3) run.recent.shift();
      history.push({
        t: st.t, roll: st.rollDeg, pitch: st.pitchDeg, v: st.forwardSpeedMmS, h: st.posMm.y,
        cmd: st.walking ? live.speed * 1000 : 0, a: st.totalCurrentA, load: st.maxLoadPct
      });
      while (history.length && history[0].t < st.t - PLOT_SECONDS) history.shift();

      applyPose(bodyMesh, st.poses.body);
      st.poses.legs.forEach((lp, i) => {
        applyPose(legMeshes[i].bracket, lp.bracket);
        applyPose(legMeshes[i].thigh, lp.thigh);
        applyPose(legMeshes[i].shin, lp.shin);
        legMeshes[i].shin.updateMatrixWorld();
        footWorld.copy(legMeshes[i].footLocal).applyMatrix4(legMeshes[i].shin.matrixWorld);
        footMarkers[i].position.set(footWorld.x, footWorld.y - robot.geometry.footR * 1000 + 0.6, footWorld.z);
        footMarkers[i].visible = st.contacts[i];
      });

      // Camera follows the robot, keeping the user's orbit offset
      const bx = st.posMm.x;
      const bz = st.posMm.z;
      const dx = (bx - controls.target.x) * 0.08;
      const dz = (bz - controls.target.z) * 0.08;
      controls.target.x += dx;
      controls.target.z += dz;
      camera.position.x += dx;
      camera.position.z += dz;

      uiAccum += frameDt;
      if (uiAccum > 0.1) {
        uiAccum = 0;
        legsEl.innerHTML = legRows(st);
        verdict(st);
        statusEl.textContent = `${scn.label} · ${TERRAINS[cfg.terrain].label} · t ${scnTime.toFixed(1)} s${cfg.timeScale !== 1 ? ' · slow motion' : ''}`;
      }
      drawPlots();
    }
    controls.update();
    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(frame);

  return {
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      if (robot) robot.dispose();
      robot = null;
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      renderer.dispose();
      hostEl.innerHTML = '';
    }
  };
}
