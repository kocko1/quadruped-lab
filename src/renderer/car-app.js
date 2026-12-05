// RC car workspace app: the same shell as the dog lab (activity rail, context sidebar, top bar with
// search, USB status and E-STOP, serial console and status bar) around five workspaces:
// Learn, Simulator, Hardware, Setup and Firmware.
import { mountCarSim } from './car-sim-entry.js';
import { CAR_PARTS, CAR_PINS, CAR_STEPS, CAR_LESSONS, CAR_TROUBLE, wiringSvg, loadLearnStore, saveLearnStore } from './car-learn.js';
import { CAR_CONFIG_DEFAULTS, normalizeCarConfig, buildCarFirmware } from './car-firmware.js';
import { replaceCarControl } from './cpp-sim.js';
import { drawPlot, esc } from './bench-plot.js';

const APP_KEY = 'quadruped_lab_car_app_v1';
const SKETCH_KEY = 'quadruped_lab_car_sketch_v1';
const BAUD = 115200;
const TELEMETRY_SECONDS = 15;

const WORKSPACES = {
  learn: { label: 'Learn', sidebar: 'Lessons' },
  sim: { label: 'Simulator', sidebar: 'Simulator' },
  hardware: { label: 'Hardware', sidebar: 'Build sections' },
  setup: { label: 'Setup', sidebar: 'Calibration' },
  firmware: { label: 'Firmware', sidebar: 'Sketch & flashing' }
};
const HW_SECTIONS = [
  ['parts', 'Parts list'],
  ['wiring', 'Wiring & pins'],
  ['assembly', 'Assembly checklist'],
  ['calc', 'Calculators'],
  ['trouble', 'Troubleshooting']
];

function loadJson(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key));
    return v && typeof v === 'object' ? v : fallback;
  } catch {
    return fallback;
  }
}
function saveJson(key, v) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage blocked: settings are just not kept */
  }
}

export function mountCarApp() {
  const $ = (id) => document.getElementById(id);
  const desktop = window.quadrupedDesktop || null;
  const app = Object.assign({ ws: 'learn', sidebar: true, lesson: CAR_LESSONS[0].id, hw: 'parts', owned: {}, config: { ...CAR_CONFIG_DEFAULTS } }, loadJson(APP_KEY, {}));
  app.config = normalizeCarConfig(app.config);
  const learn = Object.assign({ steps: {}, quiz: {} }, loadLearnStore());
  const saveApp = () => saveJson(APP_KEY, { ws: app.ws, sidebar: app.sidebar, lesson: app.lesson, hw: app.hw, owned: app.owned, config: app.config });
  const panes = Object.fromEntries(Object.keys(WORKSPACES).map(id => [id, document.querySelector(`[data-pane="${id}"]`)]));
  const sidebarBody = $('carSidebarBody');
  const card = 'ui-card';

  // ---------- Toast ----------
  let toastTimer = null;
  function toast(msg) {
    const box = $('toastBox');
    box.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => box.classList.add('hidden'), 2600);
  }

  // ---------- Progress ----------
  function learnPct() {
    const total = CAR_LESSONS.reduce((n, l) => n + l.quiz.length, 0);
    const right = CAR_LESSONS.reduce((n, l) => n + l.quiz.filter((q, i) => (learn.quiz[l.id] || {})[i] === q.ans).length, 0);
    return Math.round((100 * right) / total);
  }
  function lessonDone(l) {
    const a = learn.quiz[l.id] || {};
    return l.quiz.every((q, i) => a[i] === q.ans);
  }
  function updateStatus() {
    $('carStatusLearn').textContent = `${learnPct()}%`;
    $('carStatusBuild').textContent = `${CAR_STEPS.filter(s => learn.steps[s.id]).length}/${CAR_STEPS.length}`;
  }

  // ---------- Serial (USB) ----------
  const serial = { port: null, reader: null, writer: null, connected: false, lines: [], history: [], histIdx: -1, telemetry: [], lastT: null, hzCount: 0, hz: 0 };
  const consoleLog = $('carConsoleLog');
  function logLine(text, cls = '') {
    serial.lines.push({ text, cls });
    if (serial.lines.length > 400) serial.lines.splice(0, serial.lines.length - 400);
    if (!$('carConsole').classList.contains('hidden')) renderConsole();
  }
  function renderConsole() {
    consoleLog.innerHTML = serial.lines.map(l => `<span class="${l.cls}">${esc(l.text)}</span>`).join('\n');
    consoleLog.scrollTop = consoleLog.scrollHeight;
  }
  function setUsbUi() {
    $('carUsbDot').className = `w-2 h-2 rounded-full ${serial.connected ? 'bg-emerald-400' : 'bg-slate-500'}`;
    $('carUsbLabel').textContent = serial.connected ? 'Connected' : 'Disconnected';
    $('carEstopBtn').classList.toggle('hidden', !serial.connected);
    if (!serial.connected) {
      $('carPillMode').textContent = 'Offline';
      $('carPillHz').textContent = '0 Hz';
    }
    if (app.ws === 'firmware') renderFirmwareSide();
    if (app.ws === 'setup') renderSetupStatus();
  }
  async function connect() {
    if (!('serial' in navigator)) {
      toast('USB serial is not available here. Use the desktop app.');
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: BAUD });
      serial.port = port;
      serial.connected = true;
      serial.writer = port.writable.getWriter();
      logLine(`Connected at ${BAUD} baud.`, 'text-emerald-300');
      setUsbUi();
      readLoop(port);
    } catch (err) {
      if (err && err.name !== 'NotFoundError') toast(`Could not open the port: ${err.message || err}`);
    }
  }
  async function readLoop(port) {
    const decoder = new TextDecoder();
    let buf = '';
    try {
      serial.reader = port.readable.getReader();
      for (;;) {
        const { value, done } = await serial.reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).replace(/\r$/, '');
          buf = buf.slice(nl + 1);
          if (line) onLine(line);
        }
      }
    } catch (err) {
      logLine(`Serial read stopped: ${err.message || err}`, 'text-rose-300');
    } finally {
      try { serial.reader && serial.reader.releaseLock(); } catch { /* already released */ }
      if (serial.connected) disconnect(true);
    }
  }
  async function disconnect(silent) {
    drive.armed = false;
    serial.connected = false;
    try { if (serial.reader) await serial.reader.cancel(); } catch { /* closed */ }
    try { if (serial.writer) { serial.writer.releaseLock(); } } catch { /* closed */ }
    try { if (serial.port) await serial.port.close(); } catch { /* closed */ }
    serial.port = serial.reader = serial.writer = null;
    if (!silent) logLine('Disconnected.', 'text-lab-muted');
    setUsbUi();
  }
  async function send(line, quiet) {
    if (!serial.connected || !serial.writer) {
      if (!quiet) toast('Connect the car over USB first.');
      return false;
    }
    try {
      await serial.writer.write(new TextEncoder().encode(line + '\n'));
      if (!quiet) logLine('> ' + line, 'text-amber-300');
      return true;
    } catch (err) {
      logLine(`Write failed: ${err.message || err}`, 'text-rose-300');
      return false;
    }
  }
  function onLine(line) {
    if (line.startsWith('Z,')) {
      const v = line.slice(2).split(',').map(Number);
      if (v.length === 64) {
        serial.zones = v.map(mm => mm / 1000);
        if (app.ws === 'firmware') drawZones();
      }
      return;
    }
    if (line.startsWith('T,')) {
      const p = line.split(',');
      if (p.length >= 9) {
        const s = { ms: Number(p[1]), mode: p[2], vbat: Number(p[3]), l: Number(p[4]), c: Number(p[5]), r: Number(p[6]), thr: Number(p[7]), steer: Number(p[8]),
          h: Number(p[9] ?? NaN), v: Number(p[10] ?? NaN), pitch: Number(p[11] ?? NaN), roll: Number(p[12] ?? NaN), flags: Number(p[13] ?? 0) };
        if (serial.lastT === null || s.ms < serial.lastT) serial.telemetry = [];
        serial.lastT = s.ms;
        s.t = s.ms / 1000;
        serial.telemetry.push(s);
        while (serial.telemetry.length && serial.telemetry[0].t < s.t - TELEMETRY_SECONDS) serial.telemetry.shift();
        serial.hzCount++;
        $('carPillBat').textContent = `Bat ${s.vbat.toFixed(2)} V`;
        $('carPillTof').textContent = `ToF ${Math.round(s.c * 1000)} mm`;
        $('carPillMode').textContent = s.mode + (s.flags & 512 ? ' · AUTO BRAKE' : s.flags & 96 ? ' · STABILITY' : s.flags & 3 ? ' · RAMP' : '');
        if (app.ws === 'firmware') drawTelemetry();
      }
      return;
    }
    logLine(line);
  }
  setInterval(() => {
    serial.hz = serial.hzCount;
    serial.hzCount = 0;
    if (serial.connected) $('carPillHz').textContent = `${serial.hz} Hz`;
  }, 1000);
  if (desktop && typeof desktop.onSerialPortRequest === 'function') {
    const modal = $('carPortModal');
    const list = $('carPortList');
    const pick = (id) => {
      modal.classList.add('hidden');
      desktop.selectSerialPort(id || '');
    };
    const render = (ports) => {
      list.innerHTML = ports.length
        ? ports.map(p => `<button type="button" data-port="${esc(p.portId)}" class="w-full text-left ui-btn px-3 py-2"><div class="text-sm text-white">${esc(p.friendlyName || p.portName)}</div><div class="text-[11px] font-mono text-lab-muted">${esc(p.portName)} ${p.vendorId ? '· ' + esc(p.vendorId) + ':' + esc(p.productId) : ''}</div></button>`).join('')
        : '<div class="text-xs text-lab-muted p-2">No serial ports found. Plug the ESP32 in with a data USB cable.</div>';
    };
    desktop.onSerialPortRequest((payload) => {
      render((payload && payload.ports) || []);
      modal.classList.remove('hidden');
    });
    if (typeof desktop.onSerialPortsUpdated === 'function') desktop.onSerialPortsUpdated((payload) => render((payload && payload.ports) || []));
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-port]');
      if (b) pick(b.dataset.port);
    });
    $('carPortCancel').addEventListener('click', () => pick(''));
  }
  $('carUsbBtn').addEventListener('click', () => (serial.connected ? disconnect() : connect()));
  function estop() {
    drive.armed = false;
    drive.auto = false;
    send('stop', true);
    send('d 0 0', true);
    logLine('E-STOP sent.', 'text-rose-300');
    toast('E-STOP: motor stopped, autopilot off.');
    if (app.ws === 'firmware') renderFirmwareSide();
  }
  $('carEstopBtn').addEventListener('click', estop);

  // ---------- Console ----------
  $('carConsoleToggle').addEventListener('click', () => {
    const c = $('carConsole');
    c.classList.toggle('hidden');
    $('carConsoleToggle').textContent = c.classList.contains('hidden') ? 'Serial console ▴' : 'Serial console ▾';
    if (!c.classList.contains('hidden')) renderConsole();
  });
  const consoleInput = $('carConsoleInput');
  const sendConsole = () => {
    const v = consoleInput.value.trim();
    if (!v) return;
    serial.history.push(v);
    serial.histIdx = serial.history.length;
    consoleInput.value = '';
    send(v);
  };
  $('carConsoleSend').addEventListener('click', sendConsole);
  $('carConsoleClear').addEventListener('click', () => { serial.lines = []; renderConsole(); });
  consoleInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendConsole();
    else if (e.key === 'ArrowUp' && serial.history.length) {
      serial.histIdx = Math.max(0, serial.histIdx - 1);
      consoleInput.value = serial.history[serial.histIdx] || '';
      e.preventDefault();
    } else if (e.key === 'ArrowDown' && serial.history.length) {
      serial.histIdx = Math.min(serial.history.length, serial.histIdx + 1);
      consoleInput.value = serial.history[serial.histIdx] || '';
      e.preventDefault();
    }
  });

  // ---------- Workspace switching ----------
  let simApi = null;
  function show(ws, opts = {}) {
    if (!WORKSPACES[ws]) ws = 'learn';
    app.ws = ws;
    if (opts.hw) app.hw = opts.hw;
    if (opts.lesson) app.lesson = opts.lesson;
    saveApp();
    document.querySelectorAll('[data-ws]').forEach(b => {
      const on = b.dataset.ws === ws;
      b.classList.toggle('activity-btn-active', on);
      if (on) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    Object.entries(panes).forEach(([id, el]) => el.classList.toggle('hidden', id !== ws));
    $('carSidebarTitle').textContent = WORKSPACES[ws].sidebar;
    const sub = ws === 'hardware' ? ' / ' + HW_SECTIONS.find(h => h[0] === app.hw)[1] : ws === 'learn' ? ' / ' + (CAR_LESSONS.find(l => l.id === app.lesson) || CAR_LESSONS[0]).title : '';
    $('carBreadcrumb').textContent = `RC Car / ${WORKSPACES[ws].label}${sub}`;
    if (ws === 'sim' && !simApi) simApi = mountCarSim(panes.sim, simHooks);
    else if (ws === 'sim') simApi.refreshCode();   // follow changed Setup values, unless the code was edited
    RENDER[ws]();
    if (opts.scrollTo) {
      const el = document.getElementById(opts.scrollTo);
      if (el) el.scrollIntoView({ block: 'center' });
    }
  }
  document.querySelectorAll('[data-ws]').forEach(b => b.addEventListener('click', () => show(b.dataset.ws)));
  function setSidebar(open) {
    app.sidebar = open;
    $('carSidebar').classList.toggle('hidden', !open);
    saveApp();
  }
  $('carSidebarToggle').addEventListener('click', () => setSidebar(!app.sidebar));

  // ---------- Learn ----------
  function renderLearn() {
    const pct = learnPct();
    sidebarBody.innerHTML = `
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border space-y-1.5">
        <div class="flex items-center justify-between text-[11px] font-mono"><span class="text-lab-muted">Knowledge checks</span><span class="font-semibold text-lab-emerald">${pct}%</span></div>
        <div class="w-full h-1.5 rounded-full bg-lab-bg overflow-hidden"><div class="h-full bg-lab-emerald" style="width:${pct}%"></div></div>
      </div>
      <div class="space-y-1">${CAR_LESSONS.map((l, i) => `
        <button type="button" data-lesson="${l.id}" class="w-full text-left px-2.5 py-2 rounded-lg border text-xs ${l.id === app.lesson ? 'border-amber-400/60 bg-amber-500/10 text-white' : 'border-lab-border bg-lab-inset text-lab-muted hover:text-white'}">
          <span class="font-mono text-[10px] ${lessonDone(l) ? 'text-lab-emerald' : 'text-lab-muted'}">${lessonDone(l) ? '✓' : String(i + 1).padStart(2, '0')}</span> ${esc(l.title)}
        </button>`).join('')}</div>`;
    const idx = Math.max(0, CAR_LESSONS.findIndex(l => l.id === app.lesson));
    const l = CAR_LESSONS[idx];
    const answers = learn.quiz[l.id] || {};
    panes.learn.innerHTML = `<div class="max-w-3xl mx-auto p-4 sm:p-6 space-y-4">
      <section class="${card} p-5 sm:p-6 space-y-3">
        <div class="font-mono text-[11px] text-amber-300">LESSON ${String(idx + 1).padStart(2, '0')} OF ${CAR_LESSONS.length}</div>
        <h1 class="text-xl font-bold text-white">${esc(l.title)}</h1>
        <div class="px-3 py-2 rounded-lg bg-lab-inset border border-lab-border font-mono text-xs text-sky-300">${esc(l.formula)}</div>
        <p class="text-sm leading-relaxed text-lab-fg">${esc(l.body)}</p>
        <div class="px-3 py-2 rounded-lg border border-amber-400/30 bg-amber-500/10 text-xs text-amber-100"><span class="font-semibold">Tip:</span> ${esc(l.tip)}</div>
      </section>
      <section class="${card} p-5 space-y-3.5">
        <h2 class="text-sm font-semibold text-white">Knowledge check</h2>
        ${l.quiz.map((q, qi) => {
          const picked = answers[qi];
          return `<div class="space-y-1.5"><div class="text-xs text-white">${qi + 1}. ${esc(q.q)}</div>
            <div class="grid gap-1.5">${q.opts.map((o, oi) => {
              let cls = 'border-lab-border text-lab-muted hover:text-white hover:border-amber-400/40';
              if (picked === oi) cls = oi === q.ans ? 'border-emerald-400 text-emerald-200 bg-emerald-500/10' : 'border-rose-400 text-rose-200 bg-rose-500/10';
              else if (picked !== undefined && oi === q.ans) cls = 'border-emerald-400/50 text-emerald-300/90';
              return `<button type="button" data-quiz="${l.id}" data-q="${qi}" data-o="${oi}" class="text-left px-3 py-2 rounded-lg border bg-lab-inset text-xs ${cls}">${esc(o)}</button>`;
            }).join('')}</div></div>`;
        }).join('')}
      </section>
      <div class="flex justify-between">
        <button type="button" data-lesson-step="-1" class="ui-btn px-3 py-1.5 text-xs" ${idx === 0 ? 'disabled' : ''}>← Previous</button>
        <button type="button" data-ws-go="sim" class="ui-btn px-3 py-1.5 text-xs">Try it in the simulator</button>
        <button type="button" data-lesson-step="1" class="ui-btn-primary px-3 py-1.5 text-xs" ${idx === CAR_LESSONS.length - 1 ? 'disabled' : ''}>Next →</button>
      </div>
    </div>`;
    updateStatus();
  }

  // ---------- Simulator ----------
  function renderSim() {
    sidebarBody.innerHTML = `
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border text-[11px] text-lab-muted space-y-1.5">
        <div class="font-mono text-[10px] uppercase text-amber-300">Keys</div>
        <div><span class="text-white font-mono">W/S ↑/↓</span> throttle</div>
        <div><span class="text-white font-mono">A/D ←/→</span> steer</div>
        <div><span class="text-white font-mono">Space</span> brake</div>
        <div><span class="text-white font-mono">P</span> autopilot · <span class="text-white font-mono">R</span> reset · <span class="text-white font-mono">C</span> camera</div>
      </div>
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border text-[11px] text-lab-muted space-y-1.5">
        <div class="font-mono text-[10px] uppercase text-amber-300">Same numbers as the car</div>
        <p>The autopilot here runs the firmware's state machine with the default distances. Tune them in Setup, then compare runs.</p>
        <button type="button" data-ws-go="setup" class="ui-btn w-full px-2 py-1.5 text-[11px]">Open Setup</button>
      </div>`;
  }

  // ---------- Hardware ----------
  function renderHardware() {
    const ownedN = CAR_PARTS.filter((p, i) => app.owned[i]).length;
    const stepsN = CAR_STEPS.filter(s => learn.steps[s.id]).length;
    sidebarBody.innerHTML = `
      <div class="space-y-1">${HW_SECTIONS.map(([id, label]) => `
        <button type="button" data-hw="${id}" class="w-full text-left px-2.5 py-2 rounded-lg border text-xs ${id === app.hw ? 'border-amber-400/60 bg-amber-500/10 text-white' : 'border-lab-border bg-lab-inset text-lab-muted hover:text-white'}">${label}
          ${id === 'parts' ? `<span class="float-right font-mono text-[10px]">${ownedN}/${CAR_PARTS.length}</span>` : id === 'assembly' ? `<span class="float-right font-mono text-[10px]">${stepsN}/${CAR_STEPS.length}</span>` : ''}
        </button>`).join('')}</div>`;
    const body = { parts: hwParts, wiring: hwWiring, assembly: hwAssembly, calc: hwCalc, trouble: hwTrouble }[app.hw] || hwParts;
    panes.hardware.innerHTML = `<div class="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">${body()}</div>`;
    if (app.hw === 'calc') updateCalc();
    updateStatus();
  }
  function hwParts() {
    const groups = [...new Set(CAR_PARTS.map(p => p.group))];
    return `<section class="${card} p-5 space-y-1">
        <h1 class="text-lg font-bold text-white">Parts list</h1>
        <p class="text-xs text-lab-muted">Everything for the simulator's car: a 1.3 kg 4WD on a 370 motor and 2S LiPo, steered by a DS3218, with three ToF sensors and an ESP32. Tick what you already have.</p>
      </section>
      ${groups.map(g => `<section class="${card} p-4 space-y-2">
        <h2 class="text-[11px] uppercase font-semibold text-amber-300">${esc(g)}</h2>
        ${CAR_PARTS.map((p, i) => (p.group !== g ? '' : `
          <label class="flex gap-3 px-3 py-2 rounded-lg bg-lab-inset border border-lab-border cursor-pointer ${app.owned[i] ? 'opacity-70' : ''}">
            <input type="checkbox" data-own="${i}" class="mt-1" ${app.owned[i] ? 'checked' : ''}>
            <span class="flex-1 min-w-0">
              <span class="flex items-baseline justify-between gap-3"><span class="text-sm text-white font-semibold">${esc(p.name)}</span><span class="font-mono text-xs text-lab-muted shrink-0">× ${p.qty}</span></span>
              <span class="block text-xs text-lab-muted mt-0.5">${esc(p.why)}</span>
              ${p.note ? `<span class="block text-xs text-amber-200/90 mt-0.5">${esc(p.note)}</span>` : ''}
            </span>
          </label>`)).join('')}
      </section>`).join('')}`;
  }
  function hwWiring() {
    return `<section class="${card} p-5 space-y-3">
        <h1 class="text-lg font-bold text-white">Wiring & pins</h1>
        <div class="rounded-xl bg-lab-inset border border-lab-border p-3">${wiringSvg()}</div>
      </section>
      <section class="${card} p-5">
        <table class="w-full text-xs">
          <thead><tr class="text-left text-lab-muted"><th class="py-1 pr-2">From</th><th class="py-1 pr-2">To</th><th class="py-1">Note</th></tr></thead>
          <tbody>${CAR_PINS.map((p, i) => `<tr id="pin-${i}" class="border-t border-lab-border"><td class="py-1.5 pr-2 text-white">${esc(p.from)}</td><td class="py-1.5 pr-2 font-mono text-sky-300">${esc(p.to)}</td><td class="py-1.5 text-lab-muted">${esc(p.note)}</td></tr>`).join('')}</tbody>
        </table>
      </section>
      <section class="${card} p-5 text-xs text-lab-muted space-y-1.5">
        <div><span class="text-white font-semibold">Three power rails.</span> Motor power goes from the battery through the ESC. The servo gets its own 6 V UBEC and the ESP32 its own 5 V buck, so motor and servo spikes cannot reset the brain.</div>
        <div><span class="text-white font-semibold">One ground.</span> Battery −, ESC, UBEC, buck, ESP32, servo and sensors all join.</div>
        <div><span class="text-white font-semibold">Before connecting the ESP32</span>, set the buck to 5.0 V with a multimeter.</div>
      </section>`;
  }
  function hwAssembly() {
    const done = CAR_STEPS.filter(s => learn.steps[s.id]).length;
    return `<section class="${card} p-5 space-y-2">
        <h1 class="text-lg font-bold text-white">Assembly checklist</h1>
        <div class="flex items-center gap-3">
          <div class="flex-1 h-2 rounded bg-lab-bg overflow-hidden"><div class="h-full bg-emerald-400" style="width:${Math.round((done / CAR_STEPS.length) * 100)}%"></div></div>
          <span class="font-mono text-xs text-lab-muted">${done} / ${CAR_STEPS.length} done</span>
        </div>
      </section>
      <ol class="space-y-2">${CAR_STEPS.map((s, i) => `
        <li id="step-${s.id}" class="${card} p-4 ${learn.steps[s.id] ? 'opacity-70' : ''}">
          <div class="flex items-baseline gap-2"><span class="font-mono text-xs text-amber-300">${i + 1}.</span><span class="text-sm text-white font-semibold">${esc(s.title)}</span></div>
          <p class="text-xs text-lab-muted mt-1 leading-relaxed">${esc(s.body)}</p>
          <label class="mt-2 flex items-center gap-2 text-xs text-lab-fg cursor-pointer"><input type="checkbox" data-step="${s.id}" ${learn.steps[s.id] ? 'checked' : ''}> <span>${esc(s.check)}</span></label>
        </li>`).join('')}</ol>`;
  }
  const calc = { capMah: 2200, avgA: 3, usable: 80, cRating: 25, peakA: 20, r1k: 100, r2k: 33, cells: 2, wireA: 20 };
  function hwCalc() {
    const inp = (k, label, unit, step = 1) => `<label class="flex flex-col gap-1 text-[11px] text-lab-muted">${label}<span class="flex items-center gap-1.5"><input data-calc="${k}" type="number" step="${step}" value="${calc[k]}" class="w-full rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg"><span class="font-mono">${unit}</span></span></label>`;
    return `<section class="${card} p-5"><h1 class="text-lg font-bold text-white">Calculators</h1><p class="text-xs text-lab-muted">Quick checks for the battery, the C rating, the voltage divider and the wire size. The simulator shows typical currents: about 3 A cruising and 15–20 A peaks on a 370 motor.</p></section>
      <div class="grid gap-4 md:grid-cols-2">
        <section class="${card} p-5 space-y-3"><h2 class="text-sm font-semibold text-white">Run time</h2>
          <div class="grid grid-cols-3 gap-2">${inp('capMah', 'Capacity', 'mAh', 100)}${inp('avgA', 'Average draw', 'A', 0.5)}${inp('usable', 'Usable', '%', 5)}</div>
          <div data-out="runtime" class="font-mono text-sm text-emerald-300"></div></section>
        <section class="${card} p-5 space-y-3"><h2 class="text-sm font-semibold text-white">C rating vs peak current</h2>
          <div class="grid grid-cols-3 gap-2">${inp('cRating', 'C rating', 'C')}${inp('peakA', 'Peak draw', 'A')}<div></div></div>
          <div data-out="crating" class="font-mono text-sm"></div></section>
        <section class="${card} p-5 space-y-3"><h2 class="text-sm font-semibold text-white">Battery divider for GPIO 34</h2>
          <div class="grid grid-cols-3 gap-2">${inp('r1k', 'R1 (to battery +)', 'kΩ')}${inp('r2k', 'R2 (to GND)', 'kΩ')}${inp('cells', 'Cells', 'S')}</div>
          <div data-out="divider" class="font-mono text-sm"></div></section>
        <section class="${card} p-5 space-y-3"><h2 class="text-sm font-semibold text-white">Wire size</h2>
          <div class="grid grid-cols-3 gap-2">${inp('wireA', 'Current', 'A')}<div></div><div></div></div>
          <div data-out="wire" class="font-mono text-sm text-sky-300"></div></section>
      </div>`;
  }
  function updateCalc() {
    const out = (k) => panes.hardware.querySelector(`[data-out="${k}"]`);
    if (!out('runtime')) return;
    const mins = (calc.capMah / 1000) * (calc.usable / 100) / Math.max(0.1, calc.avgA) * 60;
    out('runtime').textContent = `≈ ${mins.toFixed(0)} min of driving`;
    const maxA = (calc.capMah / 1000) * calc.cRating;
    const ok = maxA >= calc.peakA * 1.5;
    out('crating').className = `font-mono text-sm ${ok ? 'text-emerald-300' : 'text-rose-300'}`;
    out('crating').textContent = `Pack can give ${maxA.toFixed(0)} A: ${ok ? 'plenty of margin' : 'too close to the peak, the pack will sag and heat up'}`;
    const vmax = calc.cells * 4.2;
    const vadc = vmax * calc.r2k / Math.max(1, calc.r1k + calc.r2k);
    const dOk = vadc <= 3.1;
    out('divider').className = `font-mono text-sm ${dOk ? 'text-emerald-300' : 'text-rose-300'}`;
    out('divider').textContent = `${vmax.toFixed(1)} V full → ${vadc.toFixed(2)} V on the pin ${dOk ? '(safe, under 3.1 V)' : '(too high: raise R1 or lower R2)'} · VBAT_SCALE ${((calc.r1k + calc.r2k) / calc.r2k).toFixed(3)}`;
    const a = calc.wireA;
    const awg = a <= 3 ? '22 AWG' : a <= 7 ? '20 AWG' : a <= 12 ? '18 AWG' : a <= 20 ? '16 AWG' : a <= 35 ? '14 AWG' : a <= 55 ? '12 AWG' : '10 AWG or thicker';
    out('wire').textContent = `${a} A → ${awg} silicone wire (short runs)`;
  }
  function hwTrouble() {
    return `<section class="${card} p-5"><h1 class="text-lg font-bold text-white">Troubleshooting</h1><p class="text-xs text-lab-muted">Symptom, likely cause, fix. The serial console (bottom bar) shows the car's boot log, which answers most of these.</p></section>
      <div class="space-y-2">${CAR_TROUBLE.map((t, i) => `
        <div id="trouble-${i}" class="${card} p-4 grid gap-1 sm:grid-cols-3 text-xs">
          <div class="text-white font-semibold">${esc(t.sym)}</div>
          <div class="text-lab-muted">${esc(t.cause)}</div>
          <div class="text-emerald-200/90">${esc(t.fix)}</div>
        </div>`).join('')}</div>`;
  }

  // ---------- Setup ----------
  const SETUP_FIELDS = [
    { group: 'Steering servo', key: 'steerCenterUs', label: 'Centre (trim)', unit: 'µs', min: 1200, max: 1800, step: 5, live: 'trim', hint: 'Change in small steps until the car drives straight.' },
    { group: 'Steering servo', key: 'steerRangeUs', label: 'Full-lock range', unit: '± µs', min: 100, max: 600, step: 10, live: 'range', hint: 'Stop just short of the linkage end stops: no buzzing at full lock.' },
    { group: 'Steering servo', key: 'steerReversed', label: 'Reverse steering', type: 'bool' },
    { group: 'ESC & motor', key: 'escNeutralUs', label: 'Neutral', unit: 'µs', min: 1400, max: 1600, step: 5 },
    { group: 'ESC & motor', key: 'escRangeUs', label: 'Range', unit: '± µs', min: 200, max: 600, step: 10 },
    { group: 'ESC & motor', key: 'escReversed', label: 'Reverse motor', type: 'bool' },
    { group: 'ESC & motor', key: 'maxThrottlePct', label: 'Throttle limit', unit: '%', min: 10, max: 100, step: 5, live: 'limit', hint: 'Start at 40 % and raise it once you trust the car.' },
    { group: 'Front sensor', key: 'frontSensor', label: 'Front sensor', type: 'select', options: [['vl53l5cx', 'VL53L5CX 8×8 depth grid (2 side VL53L0X)'], ['vl53l0x', '3 VL53L0X lines + high VL53L0X']] },
    { group: 'Front sensor', key: 'l5TiltDeg', label: '8×8 mount tilt (down)', unit: '°', min: 0, max: 15, step: 1, hint: 'Tilted about 5° down, the middle rows also sweep low things. Match the real mount.' },
    { group: 'Front sensor', key: 'l5FlipCols', label: 'Flip the 8×8 image left-right', type: 'bool', hint: 'Hold a hand to the car\'s left: the depth image in Firmware should light up on the left.' },
    { group: 'Front sensor', key: 'l5FlipRows', label: 'Flip the 8×8 image up-down', type: 'bool' },
    { group: 'Driver assists', key: 'assist', label: 'Assists in manual driving', type: 'bool', live: 'assist', hint: 'Throttle ramp, anti-wheelie, steering limit, rollover guard, ramp and crest limits, pitch control in the air, emergency braking.' },
    { group: 'Driver assists', key: 'topSpeedKmh', label: 'Top speed at full throttle (first guess)', unit: 'km/h', min: 4, max: 60, step: 1, hint: 'The car learns the real figure while it drives; the simulator shows yours.' },
    { group: 'Driver assists', key: 'latMaxG', label: 'Cornering limit', unit: 'g', min: 0.3, max: 1, step: 0.05, hint: 'Steering is reduced at speed to stay under this sideways acceleration.' },
    { group: 'Driver assists', key: 'aBrake', label: 'Braking it plans with', unit: 'm/s²', min: 1, max: 6, step: 0.5, hint: 'Lower on dusty or smooth floors.' },
    { group: 'Battery & safety', key: 'cells', label: 'LiPo cells', unit: 'S', min: 1, max: 4, step: 1 },
    { group: 'Battery & safety', key: 'cellCutoffV', label: 'Cut-off per cell', unit: 'V', min: 3.0, max: 3.7, step: 0.05 },
    { group: 'Battery & safety', key: 'failsafeMs', label: 'Failsafe timeout', unit: 'ms', min: 150, max: 2000, step: 50, hint: 'The motor stops when no command arrives for this long.' },
    { group: 'Wi-Fi drive page', key: 'apSsid', label: 'Network name', type: 'text' },
    { group: 'Wi-Fi drive page', key: 'apKey', label: 'Network key (8+ characters)', type: 'text' },
    { group: 'Autopilot', key: 'cruiseMs', label: 'Cruise speed (at a 60 % limit)', unit: 'm/s', min: 0.5, max: 5, step: 0.1 },
    { group: 'Autopilot', key: 'rampMs', label: 'Speed on ramps', unit: 'm/s', min: 0.5, max: 4, step: 0.1 },
    { group: 'Autopilot', key: 'blockCentreM', label: 'Blocked ahead below', unit: 'm', min: 0.08, max: 0.6, step: 0.01 },
    { group: 'Autopilot', key: 'blockSideM', label: 'Blocked at the side below', unit: 'm', min: 0.05, max: 0.4, step: 0.01 },
    { group: 'Autopilot', key: 'slowFromM', label: 'Start slowing at', unit: 'm', min: 0.3, max: 2, step: 0.05 },
    { group: 'Autopilot', key: 'reverseS', label: 'Reverse for (incl. ESC double tap)', unit: 's', min: 0.5, max: 2.5, step: 0.05 },
    { group: 'Autopilot', key: 'turnS', label: 'Turn away for', unit: 's', min: 0.2, max: 2, step: 0.05 },
    { group: 'Autopilot', key: 'stuckS', label: 'Stuck after', unit: 's', min: 0.3, max: 3, step: 0.1 }
  ];
  function steerPreview() {
    const c = app.config;
    const deg = (c.steerRangeUs / 400) * 26;
    const off = ((c.steerCenterUs - 1500) / 400) * 26;
    const wheel = (x, a, color) => `<g transform="translate(${x} 70) rotate(${-a})"><rect x="-7" y="-18" width="14" height="36" rx="4" fill="${color}"/></g>`;
    return `<svg viewBox="0 0 300 140" class="w-full h-auto">
      <rect x="95" y="40" width="110" height="80" rx="10" fill="#0b1220" stroke="#334155"/>
      ${wheel(80, off - deg, 'rgba(56,189,248,0.35)')}${wheel(220, off - deg, 'rgba(56,189,248,0.35)')}
      ${wheel(80, off + deg, 'rgba(251,191,36,0.35)')}${wheel(220, off + deg, 'rgba(251,191,36,0.35)')}
      ${wheel(80, off, '#e2e8f0')}${wheel(220, off, '#e2e8f0')}
      <text x="150" y="20" text-anchor="middle" fill="#94a3b8" font-size="11" font-family="monospace">full lock ≈ ±${deg.toFixed(0)}° · trim ${off >= 0 ? '+' : ''}${off.toFixed(1)}°</text>
      <text x="150" y="135" text-anchor="middle" fill="#64748b" font-size="10" font-family="monospace">rough guide: 400 µs ≈ 26° at the wheels</text>
    </svg>`;
  }
  function renderSetupStatus() {
    const el = panes.setup.querySelector('[data-setup-usb]');
    if (el) el.innerHTML = serial.connected
      ? '<span class="text-emerald-300">Car connected: fields marked LIVE are sent as you change them.</span>'
      : '<span class="text-lab-muted">Connect the car (top bar) to try trim, range and throttle live before you flash.</span>';
  }
  function renderSetup() {
    sidebarBody.innerHTML = `
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border text-[11px] text-lab-muted space-y-1.5">
        <div class="font-mono text-[10px] uppercase text-amber-300">How it works</div>
        <p>These numbers go into the firmware sketch. Fields marked LIVE can be tried on a connected car right away; flash the sketch to keep them.</p>
      </div>
      <button type="button" data-setup="apply" class="ui-btn-primary w-full px-2 py-1.5 text-xs">Put into the sketch →</button>
      <button type="button" data-setup="reset" class="ui-btn w-full px-2 py-1.5 text-xs">Reset to defaults</button>
      <button type="button" data-setup="center" class="ui-btn w-full px-2 py-1.5 text-xs">Hold wheels straight (USB)</button>`;
    const groups = [...new Set(SETUP_FIELDS.map(f => f.group))];
    panes.setup.innerHTML = `<div class="max-w-5xl mx-auto p-4 sm:p-6 space-y-4">
      <section class="${card} p-5 space-y-2">
        <h1 class="text-lg font-bold text-white">Setup & calibration</h1>
        <div data-setup-usb class="text-xs"></div>
        <div class="rounded-xl bg-lab-inset border border-lab-border p-2 max-w-md">${steerPreview()}</div>
      </section>
      <div class="grid gap-4 md:grid-cols-2">${groups.map(g => `
        <section class="${card} p-5 space-y-3"><h2 class="text-sm font-semibold text-white">${esc(g)}</h2>
          ${SETUP_FIELDS.filter(f => f.group === g).map(f => {
            const v = app.config[f.key];
            if (f.type === 'bool') return `<label class="flex items-center gap-2 text-xs text-lab-fg"><input type="checkbox" data-cfg-key="${f.key}" ${v ? 'checked' : ''}> ${esc(f.label)}</label>`;
            if (f.type === 'select') return `<label class="flex flex-col gap-1 text-[11px] text-lab-muted">${esc(f.label)}<select data-cfg-key="${f.key}" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg">${f.options.map(([v, lbl]) => `<option value="${v}" ${v === app.config[f.key] ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}</select></label>`;
            if (f.type === 'text') return `<label class="flex flex-col gap-1 text-[11px] text-lab-muted">${esc(f.label)}<input type="text" data-cfg-key="${f.key}" value="${esc(v)}" maxlength="31" class="rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-lab-fg font-mono"></label>`;
            return `<label class="block text-[11px] text-lab-muted">
              <span class="flex justify-between"><span>${esc(f.label)}${f.live ? ' <span class="px-1 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[9px]">LIVE</span>' : ''}</span><span data-val="${f.key}" class="font-mono text-lab-fg">${v} ${f.unit}</span></span>
              <input type="range" data-cfg-key="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}" class="w-full">
              ${f.hint ? `<span class="block text-[10px] text-lab-muted">${esc(f.hint)}</span>` : ''}
            </label>`;
          }).join('')}
        </section>`).join('')}</div>
    </div>`;
    renderSetupStatus();
  }
  let liveTimer = null;
  function onSetupInput(el) {
    const key = el.dataset.cfgKey;
    const f = SETUP_FIELDS.find(x => x.key === key);
    if (!f) return;
    if (f.type === 'bool') app.config[key] = el.checked;
    else if (f.type === 'text' || f.type === 'select') app.config[key] = el.value;
    else app.config[key] = Number(el.value);
    if (f.type !== 'text') app.config = normalizeCarConfig(app.config);
    saveApp();
    const valEl = panes.setup.querySelector(`[data-val="${key}"]`);
    if (valEl) valEl.textContent = `${app.config[key]} ${f.unit}`;
    if (key === 'steerCenterUs' || key === 'steerRangeUs') {
      const prev = panes.setup.querySelector('.max-w-md');
      if (prev) prev.innerHTML = steerPreview();
    }
    if (f.live && serial.connected) {
      clearTimeout(liveTimer);
      liveTimer = setTimeout(() => {
        const v = app.config[key];
        send(`${f.live} ${typeof v === 'boolean' ? (v ? 1 : 0) : v}`);
        if (key === 'steerRangeUs') send('d 0 1', true);   // show full lock briefly
      }, 120);
    }
  }

  // ---------- Firmware ----------
  let editor = null;
  const sketch = Object.assign({ text: '', edited: false }, loadJson(SKETCH_KEY, {}));
  if (!sketch.text) sketch.text = buildCarFirmware(app.config);
  const saveSketch = () => saveJson(SKETCH_KEY, sketch);
  const flash = { cli: null, boards: [], port: '', busy: false, log: '', pct: 0, label: '' };
  const drive = { armed: false, auto: false, keys: new Set(), t: 0, s: 0 };
  function sketchText() {
    return editor ? editor.getValue() : sketch.text;
  }
  function setSketch(text, edited) {
    sketch.text = text;
    sketch.edited = edited;
    saveSketch();
    if (editor) editor.setValue(text);
  }
  // The simulator's MCU Code drawer reads and writes the sketch's CONTROL LOOP section
  const simHooks = {
    getConfig: () => app.config,
    getSketch: () => sketchText(),
    putIntoSketch(code) {
      let text = replaceCarControl(sketchText(), code);
      if (text === null) {
        if (!window.confirm('The Firmware sketch has no CONTROL LOOP section (it is an older one). Rebuild it from the Setup values with this control loop?')) return false;
        text = buildCarFirmware(app.config, code);
      }
      setSketch(text, true);
      if (app.ws === 'firmware') renderFirmwareSide();
      toast('Control loop put into the Firmware sketch.');
      return true;
    },
    toast: (msg) => toast(msg)
  };

  function regenerate(force) {
    if (sketch.edited && !force && !window.confirm('The sketch has your own edits. Replace it with a fresh one from the Setup values?')) return;
    setSketch(buildCarFirmware(app.config), false);
    toast('Sketch rebuilt from the Setup values.');
    if (app.ws === 'firmware') renderFirmwareSide();
  }
  function renderFirmwareSide() {
    sidebarBody.innerHTML = `
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border text-[11px] text-lab-muted space-y-1">
        <div class="font-mono text-[10px] uppercase text-amber-300">Sketch</div>
        <div>rc_car.ino · ${sketch.edited ? '<span class="text-amber-300">edited by you</span>' : 'from Setup values'}</div>
      </div>
      <button type="button" data-fw="regen" class="ui-btn w-full px-2 py-1.5 text-xs">Rebuild from Setup</button>
      <button type="button" data-fw="download" class="ui-btn w-full px-2 py-1.5 text-xs">Download rc_car.ino</button>
      <button type="button" data-fw="copy" class="ui-btn w-full px-2 py-1.5 text-xs">Copy sketch</button>
      ${desktop && desktop.syncToFolder ? '<button type="button" data-fw="folder" class="ui-btn w-full px-2 py-1.5 text-xs">Save to project folder</button>' : ''}
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border text-[11px] text-lab-muted space-y-1">
        <div class="font-mono text-[10px] uppercase text-amber-300">Libraries</div>
        <div>Install once:</div>
        <code class="block text-[10px] text-lab-fg break-words">arduino-cli lib install ESP32Servo "Adafruit_VL53L0X"</code>
      </div>
      <div class="p-2.5 rounded-lg bg-lab-inset border border-lab-border text-[11px] space-y-1 ${serial.connected ? 'text-emerald-300' : 'text-lab-muted'}">
        ${serial.connected ? 'Car connected over USB.' : 'Connect the car from the top bar to drive it and see telemetry.'}
      </div>`;
    const dr = panes.firmware.querySelector('[data-drive-state]');
    if (dr) dr.innerHTML = driveStateHtml();
  }
  function driveStateHtml() {
    if (!serial.connected) return '<span class="text-lab-muted">Connect the car over USB to drive it from here.</span>';
    if (drive.auto) return '<span class="text-amber-300">Autopilot on. Keep this page open: the car stops if commands stop for 1 s.</span>';
    if (drive.armed) return '<span class="text-emerald-300">Armed: W/A/S/D or arrows drive, Space is E-STOP.</span>';
    return '<span class="text-lab-muted">Wheels off the ground for the first test. Then arm.</span>';
  }
  function renderFirmware() {
    renderFirmwareSide();
    if (panes.firmware.dataset.built) {
      drawTelemetry();
      return;
    }
    panes.firmware.dataset.built = '1';
    panes.firmware.innerHTML = `<div class="p-4 sm:p-6 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(340px,1fr)]">
      <section class="${card} p-0 overflow-hidden flex flex-col min-h-[520px]">
        <div class="px-4 py-2 border-b border-lab-border flex items-center justify-between"><span class="font-mono text-xs text-white">rc_car.ino</span><span class="text-[10px] text-lab-muted">ESP32 Dev Module · 115200 baud</span></div>
        <div data-editor class="flex-1 min-h-[480px] overflow-auto text-[12px]"></div>
      </section>
      <div class="space-y-4">
        <section class="${card} p-4 space-y-2.5">
          <h2 class="text-sm font-semibold text-white">Compile & upload (USB)</h2>
          <div data-flash-status class="text-[11px] text-lab-muted">Checking arduino-cli…</div>
          <div class="flex gap-2">
            <select data-flash-port class="flex-1 rounded-md bg-lab-inset border border-lab-border px-2 py-1 text-xs text-lab-fg"></select>
            <button type="button" data-fw="refresh" class="ui-btn px-2 py-1 text-xs">↻</button>
          </div>
          <div class="flex gap-2">
            <button type="button" data-fw="verify" class="ui-btn flex-1 px-3 py-1.5 text-xs">Verify</button>
            <button type="button" data-fw="upload" class="ui-btn-primary flex-1 px-3 py-1.5 text-xs">Upload</button>
          </div>
          <div class="h-1.5 rounded bg-lab-bg overflow-hidden"><div data-flash-bar class="h-full bg-amber-400" style="width:0%"></div></div>
          <pre data-flash-log class="h-28 overflow-auto rounded-lg bg-lab-inset border border-lab-border p-2 font-mono text-[10px] text-lab-muted"></pre>
        </section>
        <section class="${card} p-4 space-y-2.5">
          <h2 class="text-sm font-semibold text-white">Drive over USB</h2>
          <div data-drive-state class="text-[11px]"></div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-drive="arm" class="ui-btn px-3 py-1.5 text-xs">Arm keyboard drive</button>
            <button type="button" data-drive="auto" class="ui-btn px-3 py-1.5 text-xs">Autopilot</button>
            <button type="button" data-drive="stop" class="px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 border border-rose-400 text-white text-xs font-bold">E-STOP</button>
          </div>
          <div class="grid grid-cols-2 gap-2 font-mono text-[11px]">
            <div class="px-2 py-1 rounded bg-lab-inset border border-lab-border">throttle <span data-drive-t class="text-white">0.00</span></div>
            <div class="px-2 py-1 rounded bg-lab-inset border border-lab-border">steer <span data-drive-s class="text-white">0.00</span></div>
          </div>
        </section>
        <section class="${card} p-4 space-y-2">
          <h2 class="text-sm font-semibold text-white">Live telemetry</h2>
          <canvas data-tele="tof" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
          <canvas data-tele="drive" class="w-full h-[110px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
          <div class="flex gap-3 items-start">
            <canvas data-zones width="160" height="160" class="w-28 h-28 shrink-0 rounded-lg border border-lab-border bg-lab-inset"></canvas>
            <div class="text-[11px] text-lab-muted">VL53L5CX 8×8 from the car (near red, far blue), top row up as the car sees it. Hold a hand to the car's left: the left of the image should light up. If not, flip it in Setup.</div>
          </div>
          <canvas data-tele="imu" class="w-full h-[100px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
          <canvas data-tele="bat" class="w-full h-[90px] rounded-lg border border-lab-border bg-lab-inset"></canvas>
        </section>
      </div>
    </div>`;
    const host = panes.firmware.querySelector('[data-editor]');
    const lib = window.QuadrupedCodeEditor;
    if (lib && typeof lib.createCppEditor === 'function') {
      editor = lib.createCppEditor(host, {
        doc: sketch.text,
        onChange: (text) => {
          sketch.text = text;
          if (!sketch.edited) {
            sketch.edited = true;
            renderFirmwareSide();
          }
          saveSketch();
        }
      });
    } else {
      host.innerHTML = '<textarea class="w-full h-full min-h-[480px] bg-lab-inset p-3 font-mono text-[12px] text-lab-fg"></textarea>';
      const ta = host.querySelector('textarea');
      ta.value = sketch.text;
      ta.addEventListener('input', () => { sketch.text = ta.value; sketch.edited = true; saveSketch(); });
      editor = { getValue: () => ta.value, setValue: (t) => { ta.value = t; } };
    }
    checkCli();
    renderFirmwareSide();
    drawTelemetry();
  }
  function flashUi() {
    const p = panes.firmware;
    const st = p.querySelector('[data-flash-status]');
    if (!st) return;
    if (!desktop || !desktop.flashEsp32) st.innerHTML = 'Uploading needs the desktop app. Here you can download the sketch and open it in the Arduino IDE.';
    else if (!flash.cli) st.textContent = 'Checking arduino-cli…';
    else if (!flash.cli.available) st.innerHTML = `<span class="text-amber-300">arduino-cli not found.</span> Install it and the esp32 core, or download the sketch and use the Arduino IDE.`;
    else st.innerHTML = `<span class="text-emerald-300">arduino-cli ${esc(flash.cli.version.split('\n')[0])}</span>${flash.label ? ' · ' + esc(flash.label) : ''}`;
    const sel = p.querySelector('[data-flash-port]');
    sel.innerHTML = `<option value="">Compile only (no port)</option>` + flash.boards.map(b => `<option value="${esc(b.address)}">${esc(b.address)}${b.boardName ? ' · ' + esc(b.boardName) : ''}</option>`).join('');
    sel.value = flash.boards.some(b => b.address === flash.port) ? flash.port : '';
    p.querySelector('[data-flash-bar]').style.width = `${flash.pct}%`;
    const log = p.querySelector('[data-flash-log]');
    log.textContent = flash.log.slice(-6000);
    log.scrollTop = log.scrollHeight;
    p.querySelectorAll('[data-fw="verify"],[data-fw="upload"]').forEach(b => { b.disabled = flash.busy || !flash.cli || !flash.cli.available; });
  }
  async function checkCli() {
    if (!desktop || !desktop.checkArduinoCli) {
      flashUi();
      return;
    }
    try {
      flash.cli = await desktop.checkArduinoCli();
      flash.boards = (flash.cli && flash.cli.boards) || [];
      if (!flash.port && flash.boards[0]) flash.port = flash.boards[0].address;
    } catch (err) {
      flash.cli = { available: false, error: String(err) };
    }
    flashUi();
  }
  if (desktop && desktop.onFlashOutput) {
    desktop.onFlashOutput(({ chunk }) => { flash.log += chunk; if (app.ws === 'firmware') flashUi(); });
    desktop.onFlashProgress(({ pct, label }) => { flash.pct = pct; flash.label = label; if (app.ws === 'firmware') flashUi(); });
  }
  async function runFlash(upload) {
    if (!desktop || !desktop.flashEsp32 || flash.busy) return;
    const port = upload ? panes.firmware.querySelector('[data-flash-port]').value : '';
    if (upload && !port) {
      toast('Pick the car\'s port first, or use Verify to compile only.');
      return;
    }
    if (upload && serial.connected) await disconnect();   // the upload needs the port to itself
    flash.busy = true;
    flash.log = '';
    flash.pct = 0;
    flash.port = port;
    flashUi();
    try {
      const res = await desktop.flashEsp32({ sketchName: 'rc_car.ino', code: sketchText(), port, fqbn: 'esp32:esp32:esp32' });
      toast(res && res.ok ? (upload ? 'Uploaded to the car.' : 'Sketch compiles.') : `Failed at ${res && res.stage ? res.stage : 'flash'}: see the log.`);
      if (res && !res.ok && res.stage === 'compile' && /No such file|\.h: No such/i.test(flash.log)) {
        flash.log += '\nA library is missing: arduino-cli lib install ESP32Servo "Adafruit_VL53L0X"\n';
      }
    } catch (err) {
      flash.log += `\n${err.message || err}\n`;
    }
    flash.busy = false;
    flashUi();
  }
  function drawZones() {
    const cv = panes.firmware.querySelector('[data-zones]');
    if (!cv || !serial.zones) return;
    const ctx = cv.getContext('2d');
    const cell = cv.width / 8;
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      const d = serial.zones[row * 8 + col];
      const hit = d < 3.9;
      const t = Math.min(1, d / 2.5);
      ctx.fillStyle = hit ? `rgb(${Math.round(255 * (1 - 0.8 * t))},${Math.round(255 * (0.35 + 0.45 * (1 - Math.abs(t - 0.5) * 2)))},${Math.round(255 * (0.25 + 0.75 * t))})` : '#1e293b';
      ctx.fillRect(col * cell, (7 - row) * cell, cell - 1, cell - 1);
    }
  }

  function drawTelemetry() {
    drawZones();
    const p = panes.firmware;
    const c = (k) => p.querySelector(`[data-tele="${k}"]`);
    if (!c('tof')) return;
    const h = serial.telemetry;
    drawPlot(c('tof'), h, TELEMETRY_SECONDS, [
      { label: 'left', color: '#38bdf8', get: s => s.l },
      { label: 'centre', color: '#34d399', get: s => s.c },
      { label: 'right', color: '#fbbf24', get: s => s.r },
      { label: 'high', color: 'rgba(196,181,253,0.8)', width: 1, get: s => (Number.isFinite(s.h) ? s.h : null) }
    ], { title: 'ToF distance (m)', zero: true, minSpan: 0.5, digits: 2 });
    drawPlot(c('drive'), h, TELEMETRY_SECONDS, [
      { label: 'throttle', color: '#fb7185', get: s => s.thr },
      { label: 'steer', color: '#c4b5fd', get: s => s.steer },
      { label: 'speed m/s ÷4', color: '#34d399', width: 1, get: s => (Number.isFinite(s.v) ? s.v / 4 : null) }
    ], { title: 'Throttle · steering · estimated speed', zero: true, minSpan: 1, digits: 2 });
    drawPlot(c('bat'), h, TELEMETRY_SECONDS, [
      { label: 'battery V', color: '#38bdf8', get: s => s.vbat }
    ], { title: 'Battery (V)', minSpan: 0.5, digits: 2 });
    drawPlot(c('imu'), h, TELEMETRY_SECONDS, [
      { label: 'pitch', color: '#fbbf24', get: s => (Number.isFinite(s.pitch) ? s.pitch : null) },
      { label: 'roll', color: '#38bdf8', get: s => (Number.isFinite(s.roll) ? s.roll : null) }
    ], { title: 'MPU6050 pitch · roll (deg)', zero: true, minSpan: 10, digits: 0 });
  }

  // Keyboard drive over USB: 20 Hz commands while armed; the firmware stops on its own if they stop
  const DRIVE_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright']);
  setInterval(() => {
    if (!serial.connected || (!drive.armed && !drive.auto)) return;
    if (drive.auto) {
      send('d 0 0', true);   // keep-alive: the firmware's autopilot needs an open controller
      return;
    }
    const k = drive.keys;
    const tT = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
    const sT = (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0);
    drive.t += Math.max(-0.15, Math.min(0.15, tT - drive.t));
    drive.s += Math.max(-0.25, Math.min(0.25, sT - drive.s));
    if (tT === 0) drive.t = 0;
    send(`d ${drive.t.toFixed(2)} ${drive.s.toFixed(2)}`, true);
    const pt = panes.firmware.querySelector('[data-drive-t]');
    if (pt) {
      pt.textContent = drive.t.toFixed(2);
      panes.firmware.querySelector('[data-drive-s]').textContent = drive.s.toFixed(2);
    }
  }, 50);
  window.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openSearch();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      setSidebar(!app.sidebar);
      return;
    }
    if (e.key === 'Escape') closeSearch();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (!drive.armed && !drive.auto) return;
    const k = e.key.toLowerCase();
    if (k === ' ') {
      e.preventDefault();
      estop();
    } else if (DRIVE_KEYS.has(k) && drive.armed) {
      e.preventDefault();
      drive.keys.add(k);
    }
  });
  window.addEventListener('keyup', (e) => drive.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => drive.keys.clear());

  // ---------- Search ----------
  const SEARCH = [
    ...CAR_LESSONS.map(l => ({ kind: 'Lesson', title: l.title, text: l.body + ' ' + l.formula, go: () => show('learn', { lesson: l.id }) })),
    ...CAR_PARTS.map(p => ({ kind: 'Part', title: p.name, text: p.why + ' ' + p.note, go: () => show('hardware', { hw: 'parts' }) })),
    ...CAR_PINS.map((p, i) => ({ kind: 'Pin', title: `${p.from} → ${p.to}`, text: p.note, go: () => show('hardware', { hw: 'wiring', scrollTo: `pin-${i}` }) })),
    ...CAR_STEPS.map(s => ({ kind: 'Build step', title: s.title, text: s.body, go: () => show('hardware', { hw: 'assembly', scrollTo: `step-${s.id}` }) })),
    ...CAR_TROUBLE.map((t, i) => ({ kind: 'Fix', title: t.sym, text: t.cause + ' ' + t.fix, go: () => show('hardware', { hw: 'trouble', scrollTo: `trouble-${i}` }) })),
    ...SETUP_FIELDS.map(f => ({ kind: 'Setup', title: f.label, text: (f.hint || '') + ' ' + f.group, go: () => show('setup') }))
  ];
  let searchHits = [];
  function openSearch() {
    $('carSearchModal').classList.remove('hidden');
    $('carSearchInput').value = '';
    runSearch('');
    setTimeout(() => $('carSearchInput').focus(), 0);
  }
  function closeSearch() {
    $('carSearchModal').classList.add('hidden');
  }
  function runSearch(q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    searchHits = (words.length ? SEARCH.filter(it => words.every(w => (it.title + ' ' + it.text).toLowerCase().includes(w))) : SEARCH.filter(it => it.kind === 'Lesson')).slice(0, 30);
    $('carSearchResults').innerHTML = searchHits.length
      ? searchHits.map((it, i) => `<button type="button" data-hit="${i}" class="w-full text-left px-3 py-2 rounded-lg bg-lab-inset border border-lab-border hover:border-amber-400/50"><span class="font-mono text-[10px] text-amber-300 uppercase">${esc(it.kind)}</span><div class="text-sm text-white">${esc(it.title)}</div><div class="text-[11px] text-lab-muted truncate">${esc(it.text)}</div></button>`).join('')
      : '<div class="text-xs text-lab-muted p-2">Nothing found.</div>';
  }
  $('carSearchBtn').addEventListener('click', openSearch);
  $('carSearchClose').addEventListener('click', closeSearch);
  $('carSearchInput').addEventListener('input', (e) => runSearch(e.target.value));
  $('carSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && searchHits[0]) {
      closeSearch();
      searchHits[0].go();
    }
  });
  $('carSearchResults').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hit]');
    if (!b) return;
    closeSearch();
    searchHits[Number(b.dataset.hit)].go();
  });
  $('carSearchModal').addEventListener('click', (e) => { if (e.target.id === 'carSearchModal') closeSearch(); });

  // ---------- Delegated events ----------
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.lesson) show('learn', { lesson: d.lesson });
    else if (d.lessonStep) {
      const i = CAR_LESSONS.findIndex(l => l.id === app.lesson) + Number(d.lessonStep);
      if (CAR_LESSONS[i]) show('learn', { lesson: CAR_LESSONS[i].id });
    } else if (d.quiz) {
      const a = learn.quiz[d.quiz] || (learn.quiz[d.quiz] = {});
      a[Number(d.q)] = Number(d.o);
      saveLearnStore(learn);
      const y = document.getElementById('carMain').scrollTop;
      renderLearn();
      document.getElementById('carMain').scrollTop = y;
    } else if (d.wsGo) show(d.wsGo);
    else if (d.hw) show('hardware', { hw: d.hw });
    else if (d.setup === 'apply') {
      regenerate(false);
      show('firmware');
    } else if (d.setup === 'reset') {
      app.config = { ...CAR_CONFIG_DEFAULTS };
      saveApp();
      renderSetup();
      toast('Setup values reset to the defaults.');
    } else if (d.setup === 'center') {
      send('d 0 0');
    } else if (d.fw === 'regen') regenerate(false);
    else if (d.fw === 'download') {
      const url = URL.createObjectURL(new Blob([sketchText()], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'rc_car.ino';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } else if (d.fw === 'copy') {
      const text = sketchText();
      const done = () => toast('Sketch copied.');
      if (desktop && desktop.copyText) desktop.copyText(text).then(done, () => toast('Copy failed.'));
      else navigator.clipboard.writeText(text).then(done, () => toast('Copy failed: use Download.'));
    } else if (d.fw === 'folder') {
      desktop.syncToFolder('rc_car.ino', sketchText()).then(
        (r) => toast(r && r.synced ? `Saved ${r.filePath}` : 'No project folder linked: link one from the dog lab\'s status bar first.'),
        () => toast('Could not save to the project folder.')
      );
    } else if (d.fw === 'refresh') checkCli();
    else if (d.fw === 'verify') runFlash(false);
    else if (d.fw === 'upload') runFlash(true);
    else if (d.drive === 'arm') {
      if (!serial.connected) { toast('Connect the car over USB first.'); return; }
      drive.armed = !drive.armed;
      drive.auto = false;
      if (drive.armed) send('auto 0', true);
      b.classList.toggle('ui-btn-active', drive.armed);
      renderFirmwareSide();
    } else if (d.drive === 'auto') {
      if (!serial.connected) { toast('Connect the car over USB first.'); return; }
      drive.auto = !drive.auto;
      drive.armed = false;
      send(`auto ${drive.auto ? 1 : 0}`);
      b.classList.toggle('ui-btn-active', drive.auto);
      renderFirmwareSide();
    } else if (d.drive === 'stop') estop();
  });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.own !== undefined) {
      app.owned[t.dataset.own] = t.checked;
      saveApp();
      renderHardware();
    } else if (t.dataset.step) {
      learn.steps[t.dataset.step] = t.checked;
      saveLearnStore(learn);
      const y = document.getElementById('carMain').scrollTop;
      renderHardware();
      document.getElementById('carMain').scrollTop = y;
    } else if (t.dataset.cfgKey && (t.type === 'checkbox' || t.type === 'text' || t.tagName === 'SELECT')) onSetupInput(t);
    else if (t.dataset.flashPort !== undefined) flash.port = t.value;
  });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset.cfgKey && t.type === 'range') onSetupInput(t);
    else if (t.dataset.calc) {
      calc[t.dataset.calc] = Number(t.value) || 0;
      updateCalc();
    }
  });

  const RENDER = { learn: renderLearn, sim: renderSim, hardware: renderHardware, setup: renderSetup, firmware: renderFirmware };
  setSidebar(app.sidebar !== false);
  let start = app.ws;
  try {
    const q = new URLSearchParams(location.search).get('ws');
    if (q && WORKSPACES[q]) start = q;
  } catch { /* default */ }
  show(start);
  updateStatus();
  return { show, send, connect, disconnect };
}

if (typeof document !== 'undefined') {
  const start = () => {
    if (!document.getElementById('carRail') || window.quadrupedCarApp) return;
    window.quadrupedCarApp = mountCarApp();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
}
