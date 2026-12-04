// Leg Test Bench: one physical leg (Rapier) on a test stand, with live plots.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  initRapier,
  createLegRig,
  createScenario,
  SCENARIOS,
  SERVO_SPECS
} from './sandbox3d-rapier-leg.js';

const PLOT_SECONDS = 6;
const PLOT_COLORS = {
  hipCmd: '#7dd3fc', hip: '#38bdf8',
  kneeCmd: '#fcd34d', knee: '#fbbf24',
  hipTau: '#38bdf8', kneeTau: '#fbbf24', stall: 'rgba(251,113,133,0.7)',
  current: '#34d399', height: '#c4b5fd'
};

function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export function mountLegBench(hostEl) {
  if (!hostEl) throw new Error('Missing host element');

  const cfg = {
    servoId: 'mg996r',
    loadKg: 0.3,
    supplyV: 6.0,
    l1Mm: 55,
    l2Mm: 60,
    kneeDir: 'dog',
    scenario: 'stand',
    speed: 1
  };

  hostEl.innerHTML = `
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-end gap-3 text-xs">
        <div>
          <h2 class="text-sm font-semibold text-lab-fg">Leg Test Bench</h2>
          <p class="text-[11px] text-lab-muted">One physical leg with servo models on a test stand. The sled carries this leg's share of the robot's weight.</p>
        </div>
      </div>
      <div class="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div class="flex flex-col gap-2">
          <div data-lb="view" class="relative h-[340px] rounded-xl border border-lab-border bg-lab-inset overflow-hidden">
            <div data-lb="status" class="absolute left-2 top-2 z-10 px-2 py-1 rounded-md bg-black/50 font-mono text-[11px] text-lab-muted">Loading physics…</div>
          </div>
          <div class="flex flex-wrap gap-2" data-lb="scenarios">
            ${SCENARIOS.map(s => `<button type="button" data-scn="${s.id}" class="ui-btn px-3 py-1.5 text-xs">${esc(s.label)}</button>`).join('')}
            <button type="button" data-lb="pause" class="ui-btn px-3 py-1.5 text-xs">Pause</button>
            <button type="button" data-lb="slow" class="ui-btn px-3 py-1.5 text-xs">Slow motion</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
            <label class="flex flex-col gap-1 text-lab-muted">Servo
              <select data-cfg="servoId" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">
                ${Object.entries(SERVO_SPECS).map(([id, s]) => `<option value="${id}">${esc(s.label)}</option>`).join('')}
              </select>
            </label>
            <label class="flex flex-col gap-1 text-lab-muted">Load on leg (kg)
              <input data-cfg="loadKg" type="number" min="0.05" max="1.5" step="0.05" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">
            </label>
            <label class="flex flex-col gap-1 text-lab-muted">Servo supply (V)
              <input data-cfg="supplyV" type="number" min="4" max="8.4" step="0.1" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">
            </label>
            <label class="flex flex-col gap-1 text-lab-muted">Thigh L1 (mm)
              <input data-cfg="l1Mm" type="number" min="30" max="150" step="1" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">
            </label>
            <label class="flex flex-col gap-1 text-lab-muted">Shin L2 (mm)
              <input data-cfg="l2Mm" type="number" min="30" max="150" step="1" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">
            </label>
            <label class="flex flex-col gap-1 text-lab-muted">Knee
              <select data-cfg="kneeDir" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">
                <option value="dog">Dog (knee back)</option>
                <option value="insect">Insect (knee forward)</option>
              </select>
            </label>
          </div>
          <p class="text-[10px] text-lab-muted">Load tip: robot mass ÷ 4 when standing still, ÷ 2 for a trot (two feet down). Changing a setting restarts the test.</p>
        </div>
        <div class="flex flex-col gap-2">
          <div data-lb="verdict" class="rounded-xl border border-lab-border bg-lab-inset px-3 py-2 text-xs text-lab-muted">Waiting for physics…</div>
          <div class="rounded-xl border border-lab-border bg-lab-inset overflow-x-auto">
            <table class="w-full text-left font-mono text-[11px]">
              <thead class="text-[10px] uppercase text-lab-muted border-b border-lab-border">
                <tr><th class="px-2 py-1.5">Joint</th><th class="px-2 py-1.5">Cmd°</th><th class="px-2 py-1.5">Actual°</th><th class="px-2 py-1.5">Err°</th><th class="px-2 py-1.5">N·m</th><th class="px-2 py-1.5">Load</th><th class="px-2 py-1.5">A</th></tr>
              </thead>
              <tbody data-lb="joints"></tbody>
            </table>
          </div>
          <canvas data-plot="angle" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
          <canvas data-plot="torque" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
          <canvas data-plot="power" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
        </div>
      </div>
    </div>`;

  const q = (sel) => hostEl.querySelector(sel);
  const viewEl = q('[data-lb="view"]');
  const statusEl = q('[data-lb="status"]');
  const verdictEl = q('[data-lb="verdict"]');
  const jointsEl = q('[data-lb="joints"]');
  const plotEls = {
    angle: q('[data-plot="angle"]'),
    torque: q('[data-plot="torque"]'),
    power: q('[data-plot="power"]')
  };

  hostEl.querySelectorAll('[data-cfg]').forEach(el => {
    el.value = cfg[el.dataset.cfg];
    el.addEventListener('change', () => {
      const key = el.dataset.cfg;
      cfg[key] = el.type === 'number' ? Number(el.value) : el.value;
      restart();
    });
  });
  hostEl.querySelectorAll('[data-scn]').forEach(btn => {
    btn.addEventListener('click', () => {
      cfg.scenario = btn.dataset.scn;
      restart();
    });
  });

  let paused = false;
  q('[data-lb="pause"]').addEventListener('click', (e) => {
    paused = !paused;
    e.currentTarget.textContent = paused ? 'Resume' : 'Pause';
  });
  q('[data-lb="slow"]').addEventListener('click', (e) => {
    cfg.speed = cfg.speed === 1 ? 0.2 : 1;
    e.currentTarget.classList.toggle('ui-btn-active', cfg.speed !== 1);
  });

  // ---- Three.js scene (rendered in millimetres) ----
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#070b11');
  const camera = new THREE.PerspectiveCamera(40, 1, 1, 5000);
  camera.position.set(90, 120, 260);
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
  controls.target.set(10, 55, 0);
  controls.enableDamping = true;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xe2e8f0, 0x0f172a, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(120, 220, 160);
  scene.add(sun);
  const grid = new THREE.GridHelper(300, 30, 0x38bdf8, 0x1e293b);
  scene.add(grid);

  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...extra });
  const standMat = mat(0x334155);
  const standPost = new THREE.Mesh(new THREE.BoxGeometry(8, 200, 8), standMat);
  standPost.position.set(-60, 100, -30);
  scene.add(standPost);

  const parts = { sled: new THREE.Group(), bracket: new THREE.Group(), thigh: new THREE.Group(), shin: new THREE.Group() };
  Object.values(parts).forEach(g => scene.add(g));
  let blockMesh = null;
  let footMarker = null;
  let targetMarker = null;
  const geoms = [];

  function clearGroup(g) {
    while (g.children.length) g.remove(g.children[0]);
  }

  function buildMeshes(geom) {
    Object.values(parts).forEach(clearGroup);
    geoms.forEach(g => g.dispose());
    geoms.length = 0;
    const add = (group, geometry, material, x, y, z) => {
      geoms.push(geometry);
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, z);
      group.add(m);
      return m;
    };
    const l1 = geom.l1 * 1000;
    const l2 = geom.l2 * 1000;
    add(parts.sled, new THREE.BoxGeometry(40, 24, 40), mat(0x475569), 0, 30, 0);
    add(parts.sled, new THREE.BoxGeometry(60, 6, 6), standMat, -30, 30, -30);
    add(parts.bracket, new THREE.BoxGeometry(24, 24, 24), mat(0x1e3a5f), 0, 0, 0);
    add(parts.thigh, new THREE.CylinderGeometry(6, 6, l1, 16), mat(0x38bdf8), 0, -l1 / 2, 0);
    add(parts.thigh, new THREE.BoxGeometry(20, 20, 20), mat(0x0f172a), 0, -12, 0);
    add(parts.shin, new THREE.CylinderGeometry(4.8, 4.8, l2, 16), mat(0xfbbf24), 0, -l2 / 2, 0);
    add(parts.shin, new THREE.SphereGeometry(geom.footR * 1000, 16, 12), mat(0x18181b, { roughness: 0.9 }), 0, -l2, 0);
    add(parts.shin, new THREE.SphereGeometry(7, 16, 12), mat(0x0f172a), 0, 0, 0);
  }

  function setBlockMesh(block) {
    if (blockMesh) {
      scene.remove(blockMesh);
      blockMesh.geometry.dispose();
      blockMesh = null;
    }
    if (block) {
      blockMesh = new THREE.Mesh(new THREE.BoxGeometry(block.wMm, block.hMm, 100), mat(0x64748b));
      blockMesh.position.set(block.xMm + block.wMm / 2, block.hMm / 2, 0);
      scene.add(blockMesh);
    }
  }

  footMarker = new THREE.Mesh(new THREE.RingGeometry(5, 7, 24), new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide }));
  footMarker.rotation.x = -Math.PI / 2;
  scene.add(footMarker);
  targetMarker = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfb7185 }));
  scene.add(targetMarker);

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
  let rig = null;
  let scn = null;
  let scnTime = 0;
  let history = [];
  let disposed = false;
  let ready = false;

  function restart() {
    if (!ready || disposed) return;
    if (rig) rig.dispose();
    rig = createLegRig({
      servoId: cfg.servoId,
      loadKg: cfg.loadKg,
      supplyV: cfg.supplyV,
      l1Mm: cfg.l1Mm,
      l2Mm: cfg.l2Mm,
      kneeDir: cfg.kneeDir
    });
    scn = createScenario(cfg.scenario, rig, { supplyV: cfg.supplyV });
    scnTime = 0;
    history = [];
    buildMeshes(rig.geometry);
    setBlockMesh(cfg.scenario === 'step' ? { xMm: 22, wMm: 70, hMm: 20 } : null);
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

  function renderTable(st) {
    jointsEl.innerHTML = st.joints.map(j => {
      const hot = j.loadPct >= 90 ? 'text-lab-rose' : j.loadPct >= 60 ? 'text-lab-amber' : 'text-lab-emerald';
      return `<tr class="border-b border-lab-borderSoft">
        <td class="px-2 py-1 text-lab-fg">${esc(j.name)}</td>
        <td class="px-2 py-1">${j.cmdDeg.toFixed(1)}</td>
        <td class="px-2 py-1">${j.angleDeg.toFixed(1)}</td>
        <td class="px-2 py-1">${j.errDeg.toFixed(1)}</td>
        <td class="px-2 py-1">${j.torqueNm.toFixed(2)}</td>
        <td class="px-2 py-1 ${hot}">${Math.round(j.loadPct)}%</td>
        <td class="px-2 py-1">${j.currentA.toFixed(2)}</td>
      </tr>`;
    }).join('');
  }

  function renderVerdict(st) {
    const maxLoad = Math.max(...st.joints.map(j => j.loadPct));
    let sagMm = 0;
    if (rig) {
      const legMm = (rig.geometry.l1 + rig.geometry.l2) * 1000;
      const standMm = Math.min(legMm - 8, legMm * 0.76) + rig.geometry.footR * 1000;
      sagMm = standMm - st.hipHeightMm;
    }
    let cls = 'text-lab-emerald';
    let msg = 'Holding comfortably.';
    if (cfg.scenario === 'step') {
      // Skip the opening move from a straight leg to the standing pose
      const lag = history.reduce((m, p) => (p.t < 0.8 ? m : Math.max(m, Math.abs(p.j[1].errDeg), Math.abs(p.j[2].errDeg))), 0);
      msg = `Stepping: joints lag the command by up to ${lag.toFixed(1)}°.`;
      if (lag > 8) {
        cls = 'text-lab-amber';
        msg += ' The servo is at its speed limit, so fast swings fall behind.';
      }
    } else if (!st.footContact && !st.clamped) {
      cls = 'text-lab-rose';
      msg = 'Foot is off the ground.';
    } else if (maxLoad >= 95) {
      cls = 'text-lab-rose';
      msg = 'A servo is at stall torque: this load is too much for it.';
    } else if (maxLoad >= 70) {
      cls = 'text-lab-amber';
      msg = 'Working hard: little torque left for walking or recovering from a push.';
    }
    verdictEl.innerHTML = `<span class="${cls} font-semibold">${esc(msg)}</span>
      <span class="block mt-1 font-mono text-[11px] text-lab-muted">
        ${esc(st.joints[0] ? SERVO_SPECS[cfg.servoId].label : '')} @ ${st.supplyV.toFixed(2)} V · hip ${st.hipHeightMm.toFixed(1)} mm (sag ${Math.max(0, sagMm).toFixed(1)} mm) ·
        total ${st.totalCurrentA.toFixed(2)} A · foot ${st.footContact ? 'down' : 'up'}${st.ikReachable ? '' : ' · target out of reach'}
      </span>`;
  }

  function drawPlot(canvas, series, opts) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    if (history.length < 2) return;
    const t1 = history[history.length - 1].t;
    const t0 = t1 - PLOT_SECONDS;
    let lo = Infinity;
    let hi = -Infinity;
    series.forEach(s => history.forEach(p => {
      const v = s.get(p);
      if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }));
    if (opts.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (hi - lo < (opts.minSpan || 1)) {
      const mid = (hi + lo) / 2;
      lo = mid - (opts.minSpan || 1) / 2;
      hi = mid + (opts.minSpan || 1) / 2;
    }
    const pad = (hi - lo) * 0.08;
    lo -= pad;
    hi += pad;
    const X = (t) => ((t - t0) / PLOT_SECONDS) * w;
    const Y = (v) => h - ((v - lo) / (hi - lo)) * h;
    if (lo < 0 && hi > 0) {
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
      ctx.beginPath();
      ctx.moveTo(0, Y(0));
      ctx.lineTo(w, Y(0));
      ctx.stroke();
    }
    series.forEach(s => {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width || 1.5;
      ctx.setLineDash(s.dash || []);
      ctx.beginPath();
      let started = false;
      history.forEach(p => {
        const v = s.get(p);
        if (!Number.isFinite(v)) return;
        if (!started) { ctx.moveTo(X(p.t), Y(v)); started = true; } else ctx.lineTo(X(p.t), Y(v));
      });
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(opts.title, 6, 12);
    ctx.fillText(`${hi.toFixed(opts.digits ?? 1)}`, w - 44, 12);
    ctx.fillText(`${lo.toFixed(opts.digits ?? 1)}`, w - 44, h - 4);
    let lx = 6;
    series.forEach(s => {
      if (!s.label) return;
      ctx.fillStyle = s.color;
      ctx.fillText(s.label, lx, h - 4);
      lx += ctx.measureText(s.label).width + 10;
    });
  }

  function drawPlots() {
    drawPlot(plotEls.angle, [
      { label: 'hip cmd', color: PLOT_COLORS.hipCmd, dash: [4, 3], width: 1, get: p => p.j[1].cmdDeg },
      { label: 'hip', color: PLOT_COLORS.hip, get: p => p.j[1].angleDeg },
      { label: 'knee cmd', color: PLOT_COLORS.kneeCmd, dash: [4, 3], width: 1, get: p => p.j[2].cmdDeg },
      { label: 'knee', color: PLOT_COLORS.knee, get: p => p.j[2].angleDeg }
    ], { title: 'Joint angle (deg)', minSpan: 10 });
    const stall = SERVO_SPECS[cfg.servoId].stallNm;
    drawPlot(plotEls.torque, [
      { label: 'hip', color: PLOT_COLORS.hipTau, get: p => p.j[1].torqueNm },
      { label: 'knee', color: PLOT_COLORS.kneeTau, get: p => p.j[2].torqueNm },
      { label: 'stall', color: PLOT_COLORS.stall, dash: [2, 3], width: 1, get: p => stall * Math.min(1.3, p.v / SERVO_SPECS[cfg.servoId].ratedV) },
      { color: PLOT_COLORS.stall, dash: [2, 3], width: 1, get: p => -stall * Math.min(1.3, p.v / SERVO_SPECS[cfg.servoId].ratedV) }
    ], { title: 'Servo torque (N·m)', zero: true, minSpan: 0.2, digits: 2 });
    drawPlot(plotEls.power, [
      { label: 'current A', color: PLOT_COLORS.current, get: p => p.a },
      { label: 'hip height ÷10 mm', color: PLOT_COLORS.height, get: p => p.hip / 10 }
    ], { title: 'Leg current (A) · hip height', zero: true, minSpan: 1, digits: 1 });
  }

  // ---- Main loop ----
  let rafId = null;
  let lastTs = null;
  let uiAccum = 0;
  function frame(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const frameDt = lastTs === null ? 0 : Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    controls.update();
    if (rig && scn && !paused) {
      const dt = frameDt * cfg.speed;
      scn.update(rig, scnTime);
      rig.step(dt);
      scnTime += dt;
      const st = rig.getState();
      history.push({ t: st.t, j: st.joints, a: st.totalCurrentA, hip: st.hipHeightMm, v: st.supplyV });
      while (history.length && history[0].t < st.t - PLOT_SECONDS) history.shift();
      applyPose(parts.sled, st.poses.sled);
      applyPose(parts.bracket, st.poses.bracket);
      applyPose(parts.thigh, st.poses.thigh);
      applyPose(parts.shin, st.poses.shin);
      footMarker.position.set(st.footMm.x, 0.3, 0);
      footMarker.material.color.set(st.footContact ? 0x34d399 : 0x475569);
      targetMarker.position.set(st.footTargetMm.x, st.hipHeightMm + st.footTargetMm.y, 0);
      uiAccum += frameDt;
      if (uiAccum > 0.1) {
        uiAccum = 0;
        renderTable(st);
        renderVerdict(st);
        statusEl.textContent = `${scn.label} · t ${scnTime.toFixed(1)} s${cfg.speed !== 1 ? ' · slow motion' : ''}`;
      }
      drawPlots();
    }
    renderer.render(scene, camera);
  }
  rafId = requestAnimationFrame(frame);

  return {
    dispose() {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      if (rig) rig.dispose();
      rig = null;
      geoms.forEach(g => g.dispose());
      scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
      renderer.dispose();
      hostEl.innerHTML = '';
    }
  };
}
