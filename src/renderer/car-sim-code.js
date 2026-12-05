// The car simulator's Code drawer: the firmware's CONTROL LOOP section in a C++ editor. Flash it to
// the simulated car, try it on the courses, then put it back into the Firmware sketch.
import { buildCarControlCode, buildCarFirmware } from './car-firmware.js';
import { extractCarControl } from './cpp-sim.js';
import { esc } from './bench-plot.js';

const CODE_KEY = 'quadruped_lab_car_sim_code_v1';

function load() {
  try {
    const v = JSON.parse(localStorage.getItem(CODE_KEY));
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

// host: the 3D view (position: relative). sim: { flash(code) -> {ok, error}, useBuiltin(), state(), serial() }.
// app: { getConfig(), getSketch(), putIntoSketch(code), toast(msg) } from the car app (all optional).
export function mountCarCodeDrawer(host, sim, app = {}) {
  const saved = load();
  const store = {
    code: typeof saved.code === 'string' && saved.code.trim() ? saved.code : '',
    edited: Boolean(saved.edited),
    runCpp: saved.runCpp !== false,
    open: Boolean(saved.open),
    win: saved.win && typeof saved.win === 'object' ? saved.win : {}
  };
  const config = () => (app.getConfig ? app.getConfig() : {});
  if (!store.code) store.code = buildCarControlCode(config());
  const save = () => {
    try { localStorage.setItem(CODE_KEY, JSON.stringify(store)); } catch { /* not kept */ }
  };
  const toast = (msg) => (app.toast ? app.toast(msg) : null);

  const btn = 'px-2 py-1 rounded border font-mono text-[10px]';
  const el = document.createElement('div');
  el.className = 'hidden absolute z-20 rounded-xl border border-sky-400/40 bg-[#0b111b]/95 backdrop-blur-md shadow-2xl flex flex-col overflow-hidden';
  el.innerHTML = `
    <div data-k="resize" title="Drag to resize" class="absolute bottom-0 right-0 w-3.5 h-3.5 cursor-nwse-resize z-40 flex items-end justify-end p-0.5 text-sky-400/70 hover:text-sky-300">
      <svg viewBox="0 0 10 10" class="w-2.5 h-2.5 pointer-events-none" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 9L9 2M5.5 9L9 5.5"/></svg>
    </div>
    <div data-k="head" title="Drag to move · double-click to maximise" class="shrink-0 px-3 py-2 border-b border-lab-border bg-[#0f172a] flex flex-wrap items-center justify-between gap-1.5 cursor-move select-none">
      <span class="font-mono text-[11px] font-semibold text-sky-300">ESP32 control loop (C++)</span>
      <div class="flex items-center gap-1">
        <select data-k="run" title="Which control loop drives the simulated car" class="bg-lab-bg border border-lab-border rounded px-1.5 py-0.5 font-mono text-[10px] text-white cursor-pointer">
          <option value="cpp">Runs: this C++</option>
          <option value="builtin">Runs: built-in</option>
        </select>
        <span class="px-1.5 py-0.5 rounded border border-lab-border font-mono text-[10px] text-sky-200" title="The firmware's loop() calls controlStep() every 20 ms">50 Hz</span>
        <button type="button" data-k="max" title="Maximise / restore" class="px-1.5 py-0.5 rounded hover:bg-white/10 font-mono text-[11px] text-slate-300 hover:text-white">□</button>
        <button type="button" data-k="close" title="Close" class="px-1.5 py-0.5 rounded hover:bg-white/10 font-mono text-xs text-slate-300 hover:text-white">×</button>
      </div>
    </div>
    <div class="shrink-0 px-2.5 py-1.5 border-b border-lab-border/70 bg-lab-inset flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
      <button type="button" data-k="flash" title="Compile this code and run it on the simulated car (Ctrl+S)" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">▶ Flash to sim</button>
      <button type="button" data-k="from" title="Load the CONTROL LOOP section of the Firmware workspace's sketch" class="${btn} border-amber-400/50 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200">From sketch</button>
      <button type="button" data-k="into" title="Put this code into the Firmware workspace's sketch, ready to upload to the car" class="${btn} border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 text-purple-200">Put into sketch</button>
      <button type="button" data-k="export" title="Download the whole sketch with this control loop" class="${btn} border-sky-400/40 bg-sky-500/15 hover:bg-sky-500/25 text-sky-200">Export .ino</button>
      <button type="button" data-k="reset" title="Rebuild the control loop from the Setup values" class="${btn} border-lab-border hover:bg-white/10 text-slate-300">Reset</button>
    </div>
    <div data-k="editor" class="flex-1 min-h-0 bg-[#090d14] overflow-auto text-[12px]"></div>
    <div class="shrink-0 px-2.5 py-1.5 border-t border-lab-border bg-[#090d14] space-y-0.5 font-mono text-[10px]">
      <div data-k="status" class="truncate text-slate-400"></div>
      <div data-k="tele" class="truncate text-slate-400"></div>
      <pre data-k="serial" class="max-h-16 overflow-auto whitespace-pre-wrap text-emerald-200/80 hidden"></pre>
    </div>`;
  host.appendChild(el);
  const q = (k) => el.querySelector(`[data-k="${k}"]`);
  const statusEl = q('status');
  const teleEl = q('tele');
  const serialEl = q('serial');
  const runSel = q('run');
  runSel.value = store.runCpp ? 'cpp' : 'builtin';

  // ---- Editor ----
  let editor = null;
  function mountEditor() {
    if (editor) return;
    const mount = q('editor');
    const lib = window.QuadrupedCodeEditor;
    const onChange = (text) => {
      store.code = text;
      store.edited = true;
      save();
      if (lastFlashed !== null) setStatus(text === lastFlashed ? flashedMsg : 'Edited: press ▶ Flash to sim (Ctrl+S) to run the change.', text === lastFlashed ? 'ok' : 'warn');
    };
    if (lib && typeof lib.createCppEditor === 'function') {
      editor = lib.createCppEditor(mount, { doc: store.code, onChange });
    } else {
      mount.innerHTML = '<textarea spellcheck="false" class="w-full h-full bg-[#090d14] text-lab-fg font-mono text-[11px] p-2.5 resize-none focus:outline-none"></textarea>';
      const ta = mount.querySelector('textarea');
      ta.value = store.code;
      ta.addEventListener('input', () => onChange(ta.value));
      editor = { getValue: () => ta.value, setValue: (v) => { ta.value = String(v ?? ''); } };
    }
  }
  const code = () => (editor ? editor.getValue() : store.code);
  function setCode(text, edited) {
    store.code = text;
    store.edited = edited;
    save();
    if (editor) editor.setValue(text);
  }

  // ---- Status ----
  let lastFlashed = null;
  let flashedMsg = '';
  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = `truncate ${kind === 'ok' ? 'text-emerald-300' : kind === 'err' ? 'text-rose-300' : kind === 'warn' ? 'text-amber-300' : 'text-slate-400'}`;
    statusEl.title = text;
  }
  function flash() {
    const text = code();
    if (runSel.value !== 'cpp') {
      runSel.value = 'cpp';
      store.runCpp = true;
      save();
    }
    const res = sim.flash(text);
    if (res.ok) {
      lastFlashed = text;
      flashedMsg = `✓ Compiled and running on the simulated car (${text.split('\n').length} lines, controlStep() at 50 Hz).`;
      setStatus(flashedMsg, 'ok');
    } else {
      lastFlashed = null;
      setStatus(`✗ ${res.error}. The built-in loop drives the car meanwhile.`, 'err');
    }
    return res;
  }

  // ---- Buttons ----
  q('flash').addEventListener('click', flash);
  el.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      flash();
    }
  });
  runSel.addEventListener('change', () => {
    store.runCpp = runSel.value === 'cpp';
    save();
    if (store.runCpp) flash();
    else {
      sim.useBuiltin();
      lastFlashed = null;
      setStatus('The built-in control loop (car-autopilot.js) drives the car. Pick "Runs: this C++" or press ▶ Flash to run yours.', 'info');
    }
  });
  q('from').addEventListener('click', () => {
    const sketch = app.getSketch ? app.getSketch() : '';
    const part = extractCarControl(sketch);
    if (!part) {
      toast('The Firmware sketch has no "CONTROL LOOP" section. Rebuild it from Setup first.');
      setStatus('The Firmware sketch has no "// ===== CONTROL LOOP =====" section to load.', 'warn');
      return;
    }
    if (store.edited && part.trim() !== code().trim() && !window.confirm('Replace the code here with the control loop from the Firmware sketch?')) return;
    setCode(part, true);
    flash();
  });
  q('into').addEventListener('click', () => {
    if (!app.putIntoSketch) {
      toast('Open the Firmware workspace to use the sketch.');
      return;
    }
    const res = sim.check(code());
    if (!res.ok && !window.confirm(`This code does not run in the simulator yet (${res.error}). Put it into the sketch anyway?`)) return;
    if (app.putIntoSketch(code())) setStatus('Put into the Firmware sketch. Upload it from the Firmware workspace.', 'ok');
  });
  q('export').addEventListener('click', () => {
    const blob = new Blob([buildCarFirmware(config(), code())], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'rc_car.ino';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  q('reset').addEventListener('click', () => {
    if (store.edited && !window.confirm('Replace your edits with a fresh control loop from the Setup values?')) return;
    setCode(buildCarControlCode(config()), false);
    flash();
  });

  // ---- Window: open, close, drag, resize, maximise ----
  function bounds() {
    return { w: Math.max(320, host.clientWidth), h: Math.max(240, host.clientHeight) };
  }
  function layout() {
    const { w, h } = bounds();
    if (store.win.max) {
      Object.assign(el.style, { left: '8px', top: '8px', width: `${w - 16}px`, height: `${h - 16}px` });
      return;
    }
    const ww = Math.min(w - 16, Math.max(320, store.win.width || 480));
    const hh = Math.min(h - 16, Math.max(220, store.win.height || 520));
    const left = Math.min(w - ww - 8, Math.max(8, store.win.left ?? w - ww - 12));
    const top = Math.min(h - hh - 8, Math.max(8, store.win.top ?? 44));
    Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${ww}px`, height: `${hh}px` });
  }
  function setOpen(open) {
    store.open = open;
    save();
    el.classList.toggle('hidden', !open);
    if (open) {
      mountEditor();
      layout();
    }
    if (app.onOpenChange) app.onOpenChange(open);
  }
  q('close').addEventListener('click', () => setOpen(false));
  const toggleMax = () => {
    store.win.max = !store.win.max;
    save();
    layout();
  };
  q('max').addEventListener('click', toggleMax);
  q('head').addEventListener('dblclick', (e) => {
    if (e.target.closest('select,button')) return;
    toggleMax();
  });
  function drag(e, kind) {
    if (e.button !== 0 || e.target.closest('select,button')) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    if (store.win.max) {
      store.win.max = false;
      Object.assign(store.win, { left: start.left, top: start.top, width: start.w, height: start.h });
    }
    const move = (ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (kind === 'move') Object.assign(store.win, { left: start.left + dx, top: start.top + dy, width: start.w, height: start.h });
      else Object.assign(store.win, { left: start.left, top: start.top, width: start.w + dx, height: start.h + dy });
      layout();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      save();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  q('head').addEventListener('pointerdown', (e) => drag(e, 'move'));
  q('resize').addEventListener('pointerdown', (e) => drag(e, 'size'));
  const ro = new ResizeObserver(() => { if (store.open) layout(); });
  ro.observe(host);

  // ---- Live line: what the control loop is doing ----
  let serialSeen = '';
  function update() {
    const st = sim.state();
    if (!st) return;
    if (st.controllerError && lastFlashed !== null) {
      lastFlashed = null;
      setStatus(`✗ Stopped: ${st.controllerError}. The built-in loop took over; fix it and flash again.`, 'err');
    }
    const who = st.controller === 'cpp' ? '<span class="text-emerald-300">C++</span>' : '<span class="text-slate-300">built-in</span>';
    teleEl.innerHTML = `${who} · mode ${esc(st.autopilot ? st.autopilotMode : 'manual')} · vEst ${st.vEstMs.toFixed(2)} m/s (real ${st.speedMs.toFixed(2)}) · outThrottle ${st.throttle.toFixed(2)} · steer ${st.steerDeg.toFixed(0)}°`;
    const lines = sim.serial();
    const text = lines.slice(-8).join('\n');
    if (text !== serialSeen) {
      serialSeen = text;
      serialEl.textContent = text;
      serialEl.classList.toggle('hidden', !text);
      serialEl.scrollTop = serialEl.scrollHeight;
    }
  }

  if (store.open) setOpen(true);
  setStatus(store.runCpp ? 'Starting…' : 'The built-in control loop drives the car.', 'info');
  return {
    toggle: () => setOpen(el.classList.contains('hidden')),
    isOpen: () => !el.classList.contains('hidden'),
    // The code to run when the car is (re)built, or null for the built-in loop
    activeCode: () => (store.runCpp ? (lastFlashed ?? code()) : null),
    // after the car was rebuilt: report how the code compiled for it
    reportBuild(res) {
      if (!store.runCpp) return;
      if (res && res.ok) {
        lastFlashed = lastFlashed ?? code();
        flashedMsg = `✓ Compiled and running on the simulated car (${lastFlashed.split('\n').length} lines, controlStep() at 50 Hz).`;
        if (code() === lastFlashed) setStatus(flashedMsg, 'ok');
      } else if (res) {
        lastFlashed = null;
        setStatus(`✗ ${res.error}. The built-in loop drives the car meanwhile.`, 'err');
      }
    },
    // the Setup values changed and the code is still the generated one: follow them
    refreshFromSetup() {
      if (store.edited) return;
      const fresh = buildCarControlCode(config());
      if (fresh !== code()) {
        setCode(fresh, false);
        if (store.runCpp) flash();
      }
    },
    update,
    dispose() {
      ro.disconnect();
      if (editor && editor.dispose) editor.dispose();
      el.remove();
    }
  };
}
