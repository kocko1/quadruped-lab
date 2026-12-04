(function () {
  'use strict';

  const desktop = window.quadrupedDesktop || null;

  function toast(msg) {
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.showToast === 'function') {
      window.quadrupedAppBridge.showToast(msg);
      return;
    }
    const box = document.getElementById('toastBox');
    if (box) {
      box.textContent = msg;
      box.classList.remove('hidden');
      setTimeout(() => box.classList.add('hidden'), 2600);
    }
  }

  function sendCmd(line) {
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.sendSerialLine === 'function') {
      return window.quadrupedAppBridge.sendSerialLine(line);
    }
    return Promise.resolve(false);
  }

  /* =========================================================================
     1. PROJECT FOLDER LINK & SYNC HELPER
  ========================================================================= */
  let cachedFolder = '';
  if (desktop && typeof desktop.getProjectFolder === 'function') {
    desktop.getProjectFolder().then(f => { cachedFolder = f || ''; }).catch(() => {});
  }

  function buildFolderSyncBar(getFilenameAndContent) {
    const wrap = document.createElement('div');
    wrap.className = 'rounded-xl bg-lab-inset border border-lab-border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs';

    const renderBar = () => {
      wrap.innerHTML = `
        <div class="flex items-center gap-2 min-w-0">
          <span class="w-2 h-2 rounded-full ${cachedFolder ? 'bg-lab-emerald' : 'bg-slate-500'} shrink-0"></span>
          <span class="font-mono text-[11px] text-lab-muted truncate">
            ${cachedFolder ? `Linked Folder: <strong class="text-lab-fg">${cachedFolder.replace(/</g, '&lt;')}</strong>` : 'No local Arduino project folder linked yet'}
          </span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" data-link-folder class="ui-btn px-2.5 py-1 font-mono text-[11px]">${cachedFolder ? 'Change Folder' : 'Link Project Folder'}</button>
          <button type="button" data-sync-folder class="ui-btn-primary px-2.5 py-1 font-mono text-[11px]">Sync to Folder</button>
        </div>
      `;

      wrap.querySelector('[data-link-folder]').addEventListener('click', async () => {
        if (!desktop || typeof desktop.pickProjectFolder !== 'function') return;
        const res = await desktop.pickProjectFolder();
        if (res && res.selected) {
          cachedFolder = res.folderPath;
          if (window.quadrupedStudioShell) window.quadrupedStudioShell.syncFolderStatusLabel();
          toast('Linked folder: ' + cachedFolder);
          renderBar();
        }
      });

      wrap.querySelector('[data-sync-folder]').addEventListener('click', async () => {
        if (!desktop || typeof desktop.syncToFolder !== 'function') return;
        if (!cachedFolder) {
          const picked = await desktop.pickProjectFolder();
          if (!picked || !picked.selected) return;
          cachedFolder = picked.folderPath;
          renderBar();
        }
        const { filename, content } = getFilenameAndContent();
        const res = await desktop.syncToFolder(filename, content);
        if (res && res.synced) {
          toast('Synced ' + filename + ' → project folder');
        } else {
          toast(res && res.error ? res.error : 'Sync failed.');
        }
      });
    };

    renderBar();
    return wrap;
  }

  /* =========================================================================
     2. ONE-CLICK ESP32 FLASHER MODAL (USB SERIAL + WI-FI OTA)
  ========================================================================= */
  const flashHost = document.createElement('div');
  flashHost.innerHTML = `
    <div id="espFlashModal" role="dialog" aria-label="ESP32 Arduino-CLI Flasher" class="fixed inset-0 z-[92] hidden bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
      <div class="w-full max-w-2xl rounded-2xl bg-lab-surface border border-lab-border shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div class="px-5 py-3.5 bg-lab-bg border-b border-lab-border flex items-center justify-between gap-3">
          <div>
            <h2 class="font-bold text-sm text-white">One-Click ESP32 Flasher (USB + Wi-Fi OTA)</h2>
            <p id="flashSketchLabel" class="font-mono text-[10px] text-lab-accent">Sketch: stage1_servo_sweep.ino</p>
          </div>
          <button type="button" id="flashCloseBtn" class="ui-btn px-3 py-1 font-mono text-xs">Close ✕</button>
        </div>
        <div class="p-4 space-y-3 overflow-y-auto flex-1">
          <div id="flashSetupBanner" class="hidden rounded-xl bg-amber-500/10 border border-amber-400/40 p-3.5 text-xs space-y-2">
            <div class="font-bold text-lab-amber">arduino-cli was not detected on your PATH</div>
            <p class="text-lab-muted leading-relaxed">
              Install <code>arduino-cli</code> and the ESP32 core to enable one-click USB &amp; Wi-Fi OTA flashing:
            </p>
            <pre class="p-2 rounded-lg bg-lab-bg border border-lab-border font-mono text-[11px] text-sky-200 overflow-x-auto">winget install ArduinoSA.CLI
arduino-cli core update-index
arduino-cli core install esp32:esp32</pre>
            <a href="https://arduino.github.io/arduino-cli/" class="inline-block ui-btn px-2.5 py-1 text-[11px] font-mono text-lab-accent">Open Arduino CLI Docs ↗</a>
          </div>

          <!-- Flash Method Toggle -->
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-mono text-[10px] uppercase text-lab-muted">Flash Method:</span>
            <button type="button" id="flashMethodUsb" class="ui-btn px-3 py-1.5 font-mono text-xs ui-btn-active">USB Serial (COM)</button>
            <button type="button" id="flashMethodOta" class="ui-btn px-3 py-1.5 font-mono text-xs">Wi-Fi OTA (Wireless)</button>
          </div>

          <!-- USB Controls -->
          <div id="flashUsbRow" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <label class="space-y-1">
              <span class="font-mono text-[10px] text-lab-muted uppercase">Target COM / Serial Port</span>
              <select id="flashPortSelect" class="w-full bg-lab-inset border border-lab-border rounded-lg px-2.5 py-2 font-mono text-xs text-white"></select>
            </label>
            <label class="space-y-1">
              <span class="font-mono text-[10px] text-lab-muted uppercase">Board FQBN</span>
              <select id="flashFqbnSelect" class="w-full bg-lab-inset border border-lab-border rounded-lg px-2.5 py-2 font-mono text-xs text-white">
                <option value="esp32:esp32:esp32">ESP32 Dev Module (esp32:esp32:esp32)</option>
                <option value="esp32:esp32:esp32s3">ESP32-S3 Dev Module (esp32:esp32:esp32s3)</option>
                <option value="esp32:esp32:esp32c3">ESP32-C3 Dev Module (esp32:esp32:esp32c3)</option>
              </select>
            </label>
          </div>

          <!-- Wi-Fi OTA Controls -->
          <div id="flashOtaRow" class="hidden grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
            <label class="sm:col-span-6 space-y-1">
              <span class="font-mono text-[10px] text-lab-muted uppercase">ESP32 IP / mDNS Address</span>
              <div class="flex gap-1.5">
                <input id="flashOtaIp" type="text" value="192.168.1.50" placeholder="192.168.1.50" class="flex-1 bg-lab-inset border border-lab-border rounded-lg px-2.5 py-2 font-mono text-xs text-white" />
                <button type="button" id="flashOtaDiscoverBtn" class="ui-btn px-2.5 py-1.5 font-mono text-[10px] shrink-0">Discover mDNS</button>
              </div>
            </label>
            <label class="sm:col-span-3 space-y-1">
              <span class="font-mono text-[10px] text-lab-muted uppercase">OTA Password</span>
              <input id="flashOtaPass" type="password" placeholder="optional" class="w-full bg-lab-inset border border-lab-border rounded-lg px-2.5 py-2 font-mono text-xs text-white" />
            </label>
            <label class="sm:col-span-3 space-y-1">
              <span class="font-mono text-[10px] text-lab-muted uppercase">Discovered</span>
              <select id="flashOtaDiscSelect" class="w-full bg-lab-inset border border-lab-border rounded-lg px-2 py-2 font-mono text-[11px] text-white">
                <option value="">Manual IP</option>
              </select>
            </label>
          </div>

          <div class="flex flex-wrap gap-2">
            <button type="button" id="flashRunBtn" class="ui-btn-primary px-3.5 py-1.5 text-xs font-semibold">⚡ Compile &amp; Upload to ESP32</button>
            <button type="button" id="flashCompileOnlyBtn" class="ui-btn px-3 py-1.5 text-xs font-mono">Verify / Compile Only</button>
            <button type="button" id="flashRefreshBtn" class="ui-btn px-3 py-1.5 text-xs font-mono">Refresh Ports</button>
          </div>

          <!-- Progress Bar -->
          <div class="space-y-1">
            <div class="flex justify-between font-mono text-[10px] text-lab-muted">
              <span id="flashProgressLabel">Idle</span>
              <span id="flashProgressPct">0%</span>
            </div>
            <div class="h-1.5 w-full rounded-full bg-lab-bg border border-lab-border overflow-hidden">
              <div id="flashProgressBar" class="h-full bg-lab-accent transition-all duration-200" style="width:0%"></div>
            </div>
          </div>

          <pre id="flashConsole" class="h-44 overflow-y-auto rounded-xl bg-lab-bg border border-lab-border p-3 font-mono text-[11px] text-emerald-300 leading-relaxed whitespace-pre-wrap">Ready to compile &amp; flash.</pre>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(flashHost);

  const flashModal = document.getElementById('espFlashModal');
  const flashConsole = document.getElementById('flashConsole');
  const flashPortSelect = document.getElementById('flashPortSelect');
  const flashFqbnSelect = document.getElementById('flashFqbnSelect');
  const flashSetupBanner = document.getElementById('flashSetupBanner');
  const flashUsbRow = document.getElementById('flashUsbRow');
  const flashOtaRow = document.getElementById('flashOtaRow');
  const flashProgressBar = document.getElementById('flashProgressBar');
  const flashProgressLabel = document.getElementById('flashProgressLabel');
  const flashProgressPct = document.getElementById('flashProgressPct');
  let flashMethod = 'usb'; // 'usb' | 'ota'
  let activeFlashSketch = { name: 'stage1_servo_sweep.ino', code: '' };

  if (desktop && typeof desktop.onFlashOutput === 'function') {
    desktop.onFlashOutput(({ chunk }) => {
      if (!chunk) return;
      flashConsole.textContent += chunk;
      flashConsole.scrollTop = flashConsole.scrollHeight;
    });
  }
  if (desktop && typeof desktop.onFlashProgress === 'function') {
    desktop.onFlashProgress(({ pct, label }) => {
      const p = Math.max(0, Math.min(100, Number(pct) || 0));
      flashProgressBar.style.width = p + '%';
      flashProgressPct.textContent = p + '%';
      if (label) flashProgressLabel.textContent = label;
    });
  }

  function setFlashMethod(method) {
    flashMethod = method;
    document.getElementById('flashMethodUsb').classList.toggle('ui-btn-active', method === 'usb');
    document.getElementById('flashMethodOta').classList.toggle('ui-btn-active', method === 'ota');
    flashUsbRow.classList.toggle('hidden', method !== 'usb');
    flashOtaRow.classList.toggle('hidden', method !== 'ota');
    document.getElementById('flashRunBtn').textContent = method === 'ota' ? '📡 Compile & Flash Wi-Fi OTA' : '⚡ Compile & Upload to ESP32';
  }
  document.getElementById('flashMethodUsb').addEventListener('click', () => setFlashMethod('usb'));
  document.getElementById('flashMethodOta').addEventListener('click', () => setFlashMethod('ota'));

  document.getElementById('flashOtaDiscSelect').addEventListener('change', (e) => {
    if (e.target.value) document.getElementById('flashOtaIp').value = e.target.value;
  });

  document.getElementById('flashOtaDiscoverBtn').addEventListener('click', async () => {
    if (!desktop || typeof desktop.discoverOtaDevices !== 'function') return;
    flashConsole.textContent += 'Scanning network for mDNS (_arduino._tcp) ESP32 OTA targets...\n';
    const res = await desktop.discoverOtaDevices();
    const sel = document.getElementById('flashOtaDiscSelect');
    if (res && res.devices && res.devices.length) {
      sel.innerHTML = res.devices.map(d => `<option value="${d.ip}">${d.label}</option>`).join('');
      document.getElementById('flashOtaIp').value = res.devices[0].ip;
      flashConsole.textContent += `Found OTA device: ${res.devices[0].ip}\n`;
    } else {
      sel.innerHTML = '<option value="">None found</option>';
      flashConsole.textContent += res && !res.available
        ? 'arduino-cli not installed — enter ESP32 IP manually once installed.\n'
        : 'No mDNS OTA devices found on LAN.\n';
    }
  });

  async function refreshFlashEnvironment() {
    if (!desktop || typeof desktop.checkArduinoCli !== 'function') return;
    flashPortSelect.innerHTML = '<option value="">Detecting boards...</option>';
    const info = await desktop.checkArduinoCli();
    if (!info || !info.available) {
      flashSetupBanner.classList.remove('hidden');
      flashPortSelect.innerHTML = '<option value="">arduino-cli not installed</option>';
      return;
    }
    flashSetupBanner.classList.add('hidden');
    if (info.boards && info.boards.length) {
      flashPortSelect.innerHTML = info.boards.map(b =>
        `<option value="${b.address}">${b.address}${b.boardName ? ' — ' + b.boardName : ''}</option>`
      ).join('');
    } else {
      flashPortSelect.innerHTML = '<option value="">No ESP32 board detected (Compile Only available)</option>';
    }
  }

  function openFlashModal(sketchName, code) {
    activeFlashSketch = { name: sketchName, code };
    document.getElementById('flashSketchLabel').textContent = 'Sketch: ' + sketchName;
    flashProgressBar.style.width = '0%';
    flashProgressPct.textContent = '0%';
    flashProgressLabel.textContent = 'Idle';
    flashConsole.textContent = 'Checking arduino-cli & connected boards...\n';
    flashModal.classList.remove('hidden');
    refreshFlashEnvironment();
  }

  document.getElementById('flashCloseBtn').addEventListener('click', () => flashModal.classList.add('hidden'));
  flashModal.addEventListener('click', e => { if (e.target === flashModal) flashModal.classList.add('hidden'); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !flashModal.classList.contains('hidden')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      flashModal.classList.add('hidden');
    }
  }, true);
  document.getElementById('flashRefreshBtn').addEventListener('click', refreshFlashEnvironment);

  async function runFlash(compileOnly) {
    if (!desktop) return;
    flashConsole.textContent = '';
    flashProgressBar.style.width = '5%';
    flashProgressPct.textContent = '5%';
    flashProgressLabel.textContent = 'Starting...';
    const fqbn = flashFqbnSelect.value;
    let res;
    if (!compileOnly && flashMethod === 'ota' && typeof desktop.flashEsp32Ota === 'function') {
      res = await desktop.flashEsp32Ota({
        sketchName: activeFlashSketch.name,
        code: activeFlashSketch.code,
        ip: document.getElementById('flashOtaIp').value,
        password: document.getElementById('flashOtaPass').value,
        fqbn
      });
    } else {
      res = await desktop.flashEsp32({
        sketchName: activeFlashSketch.name,
        code: activeFlashSketch.code,
        port: compileOnly ? '' : flashPortSelect.value,
        fqbn
      });
    }
    if (res && res.ok) {
      toast(compileOnly ? 'Compile succeeded!' : (flashMethod === 'ota' ? 'Wi-Fi OTA flashed!' : 'ESP32 flashed successfully!'));
    } else {
      toast('Flash/Compile failed — check console.');
    }
  }

  document.getElementById('flashRunBtn').addEventListener('click', () => runFlash(false));
  document.getElementById('flashCompileOnlyBtn').addEventListener('click', () => runFlash(true));

  /* =========================================================================
     2B. AUTOMATED 12-SERVO HARDWARE SELF-TEST RUNNER MODAL
  ========================================================================= */
  const selfTestHost = document.createElement('div');
  selfTestHost.innerHTML = `
    <div id="servoSelfTestModal" role="dialog" aria-label="12-Servo Hardware Self-Test" class="fixed inset-0 z-[94] hidden bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
      <div class="w-full max-w-2xl rounded-2xl bg-lab-surface border border-lab-border shadow-2xl overflow-hidden flex flex-col">
        <div class="px-5 py-3.5 bg-lab-bg border-b border-lab-border flex items-center justify-between gap-3">
          <div>
            <h2 class="font-bold text-sm text-white">Automated 12-Servo Hardware Self-Test</h2>
            <p class="font-mono text-[10px] text-lab-accent">Safe ±15° Wiggle Sweep · Visual 3D Joint Sync · Live Direction Flip</p>
          </div>
          <button type="button" id="stCloseBtn" class="ui-btn px-3 py-1 font-mono text-xs">Close ✕</button>
        </div>
        <div class="p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div class="sm:col-span-6 h-56 rounded-xl border border-lab-border bg-lab-bg overflow-hidden">
            <div id="stMini3DHost" class="w-full h-full"></div>
          </div>
          <div class="sm:col-span-6 space-y-3 text-xs">
            <div class="p-3 rounded-xl bg-lab-inset border border-lab-border space-y-1">
              <div class="font-mono text-[10px] text-lab-muted uppercase">Active Joint (<span id="stStepNum">1</span> / 12)</div>
              <div id="stJointName" class="font-mono text-base font-bold text-lab-emerald">CH0 · FL_HIP</div>
              <div id="stDirLabel" class="font-mono text-[11px] text-lab-fg">Direction: +1 · Trim: 0°</div>
              <div id="stTxStatus" class="font-mono text-[10px] text-lab-accent">Wiggling 90° → 105° → 75° → 90°</div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" id="stWiggleBtn" class="ui-btn py-2 font-mono text-xs">↻ Wiggle Again</button>
              <button type="button" id="stFlipDirBtn" class="ui-btn py-2 font-mono text-xs text-lab-amber">⇄ Flip Dir (+1/-1)</button>
              <button type="button" id="stSkipBtn" class="ui-btn py-2 font-mono text-xs">Skip →</button>
              <button type="button" id="stPassBtn" class="ui-btn-primary py-2 text-xs font-semibold">✓ Looks Good (Next)</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(selfTestHost);

  const stModal = document.getElementById('servoSelfTestModal');
  let stIndex = 0;
  let stMiniPreview = null;

  function runChannelWiggle(ch) {
    if (stMiniPreview) {
      stMiniPreview.setActiveChannel(ch);
      stMiniPreview.triggerWiggle();
    }
    const seq = [105, 75, 90];
    transmitDriveCmd(`S:${ch}:90`);
    seq.forEach((deg, idx) => {
      setTimeout(() => {
        if (!stModal.classList.contains('hidden')) {
          transmitDriveCmd(`S:${ch}:${deg}`);
        }
      }, (idx + 1) * 220);
    });
  }

  function renderSelfTestStep() {
    const bridge = window.quadrupedAppBridge;
    const appState = bridge ? bridge.getState() : null;
    const calib = appState && appState.calib ? appState.calib[stIndex] : { ch: stIndex, joint: 'JOINT_' + stIndex, trim: 0, dir: 1 };
    document.getElementById('stStepNum').textContent = String(stIndex + 1);
    document.getElementById('stJointName').textContent = `CH${calib.ch} · ${calib.joint}`;
    document.getElementById('stDirLabel').textContent = `Direction: ${calib.dir > 0 ? '+1' : '-1'} · Trim: ${calib.trim}°`;
    runChannelWiggle(calib.ch);
  }

  function openSelfTestModal() {
    stIndex = 0;
    stModal.classList.remove('hidden');
    if (stMiniPreview) { stMiniPreview.dispose(); stMiniPreview = null; }
    if (window.QuadrupedSandbox3D && typeof window.QuadrupedSandbox3D.createMiniJointPreview === 'function') {
      stMiniPreview = window.QuadrupedSandbox3D.createMiniJointPreview(document.getElementById('stMini3DHost'));
    }
    renderSelfTestStep();
  }

  function closeSelfTestModal() {
    stModal.classList.add('hidden');
    if (stMiniPreview) { stMiniPreview.dispose(); stMiniPreview = null; }
  }

  document.getElementById('stCloseBtn').addEventListener('click', closeSelfTestModal);
  stModal.addEventListener('click', e => { if (e.target === stModal) closeSelfTestModal(); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !stModal.classList.contains('hidden')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeSelfTestModal();
    }
  }, true);

  document.getElementById('stWiggleBtn').addEventListener('click', () => {
    const bridge = window.quadrupedAppBridge;
    const ch = bridge ? bridge.getState().calib[stIndex].ch : stIndex;
    runChannelWiggle(ch);
  });

  document.getElementById('stFlipDirBtn').addEventListener('click', () => {
    const bridge = window.quadrupedAppBridge;
    if (!bridge) return;
    const appState = bridge.getState();
    appState.calib[stIndex].dir = -appState.calib[stIndex].dir;
    if (typeof bridge.saveState === 'function') bridge.saveState();
    renderSelfTestStep();
    toast(`Flipped CH${appState.calib[stIndex].ch} direction to ${appState.calib[stIndex].dir > 0 ? '+1' : '-1'}`);
    if (document.getElementById('dlCalibBtn') && typeof bridge.renderToolboxTab === 'function') {
      bridge.renderToolboxTab('calib');
    }
  });

  const advanceSelfTest = () => {
    if (stIndex < 11) {
      stIndex += 1;
      renderSelfTestStep();
    } else {
      toast('All 12 servos tested!');
      closeSelfTestModal();
    }
  };
  document.getElementById('stPassBtn').addEventListener('click', advanceSelfTest);
  document.getElementById('stSkipBtn').addEventListener('click', advanceSelfTest);

  /* =========================================================================
     3. TELEMETRY OSCILLOSCOPE + CSV RECORDER + DRIVE MODE + ESTOP (TAB 8)
  ========================================================================= */
  const telemetrySamples = [];
  const MAX_SCOPE_POINTS = 120;
  let isRecording = false;
  let recordedRows = [];
  let driveModeActive = false;
  let driveTransport = 'usb'; // 'usb' | 'ws'
  let driveWsUrl = 'ws://192.168.4.1/ws';
  let driveWs = null;
  let driveSpeedPct = 65;
  let gamepadRaf = null;
  let lastGamepadCmdAt = 0;

  function parseTelemetryLine(detail) {
    if (typeof detail.pitch === 'number' && typeof detail.roll === 'number') {
      return {
        ts: Date.now(),
        pitch: detail.pitch,
        roll: detail.roll,
        pid: typeof detail.pid === 'number' ? detail.pid : 0
      };
    }
    const line = String(detail.line || '');
    const pMatch = line.match(/pitch\s*=\s*(-?\d+(?:\.\d+)?)/i);
    const rMatch = line.match(/roll\s*=\s*(-?\d+(?:\.\d+)?)/i);
    const pidMatch = line.match(/pid\s*=\s*(-?\d+(?:\.\d+)?)/i);
    if (pMatch && rMatch) {
      return {
        ts: Date.now(),
        pitch: parseFloat(pMatch[1]),
        roll: parseFloat(rMatch[1]),
        pid: pidMatch ? parseFloat(pidMatch[1]) : 0
      };
    }
    const csv = line.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)(?:\s*,\s*(-?\d+(?:\.\d+)?))?\s*$/);
    if (csv) {
      return {
        ts: Date.now(),
        pitch: parseFloat(csv[1]),
        roll: parseFloat(csv[2]),
        pid: csv[3] !== undefined ? parseFloat(csv[3]) : 0
      };
    }
    return null;
  }

  function drawOscilloscope() {
    const canvas = document.getElementById('telemetryScopeCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(260, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#070b11';
    ctx.fillRect(0, 0, w, h);

    // Zero line + grid
    const midY = h / 2;
    ctx.strokeStyle = '#131b2b';
    ctx.lineWidth = 1;
    for (let y = 20; y < h; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    ctx.strokeStyle = '#334155';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(w, midY); ctx.stroke();
    ctx.setLineDash([]);

    const plotSeries = (key, color) => {
      if (telemetrySamples.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      telemetrySamples.forEach((pt, i) => {
        const x = (i / (MAX_SCOPE_POINTS - 1)) * (w - 16) + 8;
        const y = midY - Math.max(-20, Math.min(20, pt[key])) * (h * 0.021);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    };

    plotSeries('pitch', '#38bdf8');
    plotSeries('roll', '#34d399');
    plotSeries('pid', '#fbbf24');

    const latest = telemetrySamples[telemetrySamples.length - 1];
    ctx.font = '600 10px JetBrains Mono';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`Pitch: ${latest ? latest.pitch.toFixed(1) : '0.0'}°`, 10, 16);
    ctx.fillStyle = '#34d399';
    ctx.fillText(`Roll: ${latest ? latest.roll.toFixed(1) : '0.0'}°`, 112, 16);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`PID: ${latest ? latest.pid.toFixed(1) : '0.0'}`, 206, 16);
  }

  window.addEventListener('quadruped:telemetry-line', (e) => {
    const sample = parseTelemetryLine(e.detail || {});
    if (!sample) return;
    telemetrySamples.push(sample);
    if (telemetrySamples.length > MAX_SCOPE_POINTS) telemetrySamples.shift();
    if (isRecording) {
      recordedRows.push(sample);
      const cntEl = document.getElementById('csvSampleCount');
      if (cntEl) cntEl.textContent = recordedRows.length + ' samples';
    }
    drawOscilloscope();
  });

  function buildTelemetryCsv() {
    const header = 'timestamp_ms,pitch,roll,pid\n';
    const body = recordedRows.map(r => `${r.ts},${r.pitch},${r.roll},${r.pid}`).join('\n');
    return header + body + (body ? '\n' : '');
  }

  async function transmitDriveCmd(cmd) {
    let ok = false;
    if (driveTransport === 'ws' && driveWs && driveWs.readyState === WebSocket.OPEN) {
      try {
        driveWs.send(cmd);
        ok = true;
      } catch {}
    } else {
      ok = await sendCmd(cmd);
    }
    const via = driveTransport === 'ws' ? 'WS' : 'USB';
    const logText = ok ? `TX (${via}) → ${cmd}` : `DRIVE (offline sim) → ${cmd}`;
    const logEl = document.getElementById('usbLog');
    if (logEl) {
      const div = document.createElement('div');
      div.className = cmd === 'ESTOP' ? 'text-lab-rose font-bold' : 'text-lab-accent';
      div.textContent = logText;
      logEl.appendChild(div);
      logEl.scrollTop = logEl.scrollHeight;
    }
    window.dispatchEvent(new CustomEvent('quadruped:console-log', {
      detail: { lines: [cmd === 'ESTOP' ? '!! ' + logText : logText] }
    }));
    if (cmd === 'ESTOP') {
      toast('EMERGENCY STOP SENT (ESTOP)!');
    }
  }

  function pollGamepadLoop() {
    if (!driveModeActive) {
      gamepadRaf = null;
      return;
    }
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    const gpLabel = document.getElementById('gamepadStatusLabel');
    if (gpLabel) {
      gpLabel.textContent = pads.length ? `Gamepad: ${pads[0].id.slice(0, 28)}` : 'Gamepad: None (use WASD or buttons)';
    }
    if (pads.length && performance.now() - lastGamepadCmdAt > 180) {
      const gp = pads[0];
      const axX = gp.axes[0] || 0;
      const axY = gp.axes[1] || 0;
      if (gp.buttons[0] && gp.buttons[0].pressed) {
        transmitDriveCmd('POSE:BOW');
        lastGamepadCmdAt = performance.now();
      } else if (gp.buttons[1] && gp.buttons[1].pressed) {
        transmitDriveCmd('ESTOP');
        lastGamepadCmdAt = performance.now();
      } else if (axY < -0.45) {
        transmitDriveCmd('CMD:FWD');
        lastGamepadCmdAt = performance.now();
      } else if (axY > 0.45) {
        transmitDriveCmd('CMD:BACK');
        lastGamepadCmdAt = performance.now();
      } else if (axX < -0.45) {
        transmitDriveCmd('CMD:LEFT');
        lastGamepadCmdAt = performance.now();
      } else if (axX > 0.45) {
        transmitDriveCmd('CMD:RIGHT');
        lastGamepadCmdAt = performance.now();
      }
    }
    gamepadRaf = requestAnimationFrame(pollGamepadLoop);
  }

  // Global Drive Mode WASD + SPACE ESTOP hotkey
  window.addEventListener('keydown', (e) => {
    if (!driveModeActive) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = e.key.toLowerCase();
    if (e.code === 'Space') {
      e.preventDefault();
      transmitDriveCmd('ESTOP');
    } else if (key === 'w') transmitDriveCmd('CMD:FWD');
    else if (key === 's') transmitDriveCmd('CMD:BACK');
    else if (key === 'a') transmitDriveCmd('CMD:LEFT');
    else if (key === 'd') transmitDriveCmd('CMD:RIGHT');
    else if (key === '1') transmitDriveCmd('POSE:BOW');
    else if (key === '2') transmitDriveCmd('POSE:SIT');
  });

  function enhanceSerialTab(detail) {
    const { body, downloadFile } = detail;

    // Add One-Click Flash ESP32 & 12-Servo Self-Test buttons next to Demo Telemetry Stream in Tab 8
    const usbDemoBtn = document.getElementById('usbDemoBtn');
    if (usbDemoBtn && usbDemoBtn.parentElement && !document.getElementById('tab8FlashBtn')) {
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.id = 'tab8FlashBtn';
      fb.className = 'ui-btn px-3 py-1.5 font-mono text-xs text-lab-emerald border-emerald-500/40';
      fb.textContent = '⚡ Flash ESP32';
      fb.addEventListener('click', () => {
        const bridge = window.quadrupedAppBridge;
        const b = bridge && bridge.getActiveStageBuild ? bridge.getActiveStageBuild() : { inoName: 'stage1_servo_sweep.ino', ino: '' };
        const edited = stageEditor ? stageEditor.getValue() : b.ino;
        openFlashModal(b.inoName, edited);
      });
      usbDemoBtn.parentElement.appendChild(fb);

      const stBtn = document.createElement('button');
      stBtn.type = 'button';
      stBtn.id = 'tab8SelfTestBtn';
      stBtn.className = 'ui-btn px-3 py-1.5 font-mono text-xs text-lab-accent border-sky-500/40';
      stBtn.textContent = 'Run 12-Servo Self-Test';
      stBtn.addEventListener('click', openSelfTestModal);
      usbDemoBtn.parentElement.appendChild(stBtn);
    }

    // Add Oscilloscope + CSV + Drive Mode + ESTOP section below existing Tab 8 grid
    const extra = document.createElement('div');
    extra.className = 'grid grid-cols-1 lg:grid-cols-12 gap-4';
    extra.innerHTML = `
      <!-- Live Telemetry Oscilloscope & CSV Recorder -->
      <div class="lg:col-span-7 rounded-xl bg-lab-inset border border-lab-border p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-sm text-white">Live Hardware Telemetry Oscilloscope</h3>
            <p class="text-[11px] text-lab-muted">Plots real USB serial or Demo Stream (<code>pitch=.. roll=.. pid=..</code>).</p>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" id="csvRecBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px] ${isRecording ? 'border-lab-rose text-lab-rose bg-rose-500/15' : ''}">${isRecording ? '■ Stop Record' : '● Start Record'}</button>
            <button type="button" id="csvExpBtn" class="ui-btn-primary px-2.5 py-1 font-mono text-[11px]">Export .CSV</button>
          </div>
        </div>
        <div class="h-44 w-full rounded-xl border border-lab-border overflow-hidden">
          <canvas id="telemetryScopeCanvas" class="sim-canvas"></canvas>
        </div>
        <div class="flex items-center justify-between text-[11px] font-mono text-lab-muted">
          <span>Recorded: <strong id="csvSampleCount" class="text-lab-fg">${recordedRows.length} samples</strong></span>
          <span>Channels: <span class="text-lab-accent">Pitch</span> · <span class="text-lab-emerald">Roll</span> · <span class="text-lab-amber">PID</span></span>
        </div>
      </div>

      <!-- Gamepad / WASD Drive Mode (USB + Wi-Fi WS) + Emergency Stop -->
      <div class="lg:col-span-5 rounded-xl bg-lab-inset border border-lab-border p-4 space-y-2.5 flex flex-col justify-between">
        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-bold text-sm text-white">Gamepad &amp; WASD Drive Mode</h3>
            <button type="button" id="driveModeToggle" class="ui-btn px-2.5 py-1 font-mono text-[11px] ${driveModeActive ? 'ui-btn-active' : ''}">${driveModeActive ? 'Drive: ACTIVE' : 'Enable Drive'}</button>
          </div>

          <div class="flex items-center gap-1.5 text-[10px] font-mono">
            <button type="button" id="driveViaUsb" class="ui-btn px-2 py-1 ${driveTransport === 'usb' ? 'ui-btn-active' : ''}">USB Serial</button>
            <button type="button" id="driveViaWs" class="ui-btn px-2 py-1 ${driveTransport === 'ws' ? 'ui-btn-active' : ''}">Wi-Fi WebSocket</button>
            <span id="wsConnBadge" class="ml-auto ${driveWs && driveWs.readyState === 1 ? 'text-lab-emerald' : 'text-lab-muted'}">${driveWs && driveWs.readyState === 1 ? 'WS Connected' : 'WS Idle'}</span>
          </div>

          <div id="driveWsBar" class="${driveTransport === 'ws' ? 'flex' : 'hidden'} items-center gap-1.5">
            <input id="driveWsUrlIn" type="text" value="${driveWsUrl}" placeholder="ws://192.168.4.1/ws" class="flex-1 bg-lab-surface border border-lab-border rounded-lg px-2 py-1 font-mono text-[11px] text-white" />
            <button type="button" id="driveWsConnBtn" class="ui-btn-primary px-2.5 py-1 font-mono text-[10px]">${driveWs && driveWs.readyState === 1 ? 'Disconnect' : 'Connect'}</button>
          </div>

          <label class="block space-y-0.5">
            <div class="flex justify-between font-mono text-[10px]">
              <span class="text-lab-muted">Walk Speed</span>
              <span id="driveSpeedVal" class="text-lab-accent">${driveSpeedPct}%</span>
            </div>
            <input id="driveSpeedSlider" type="range" min="20" max="100" step="5" value="${driveSpeedPct}" class="w-full" />
          </label>

          <div id="gamepadStatusLabel" class="font-mono text-[10px] text-lab-muted">Gamepad: Use WASD or connect Xbox/PS controller</div>
          <div class="grid grid-cols-3 gap-1.5 max-w-[230px] mx-auto">
            <div></div>
            <button type="button" data-drive-cmd="CMD:FWD" class="ui-btn py-1 font-mono text-xs">W · FWD</button>
            <div></div>
            <button type="button" data-drive-cmd="CMD:LEFT" class="ui-btn py-1 font-mono text-xs">A · LEFT</button>
            <button type="button" data-drive-cmd="CMD:BACK" class="ui-btn py-1 font-mono text-xs">S · BACK</button>
            <button type="button" data-drive-cmd="CMD:RIGHT" class="ui-btn py-1 font-mono text-xs">D · RIGHT</button>
          </div>
          <div class="flex gap-2 justify-center">
            <button type="button" data-drive-cmd="POSE:BOW" class="ui-btn px-3 py-1 font-mono text-[11px]">1 · POSE:BOW</button>
            <button type="button" data-drive-cmd="POSE:SIT" class="ui-btn px-3 py-1 font-mono text-[11px]">2 · POSE:SIT</button>
          </div>
        </div>
        <button type="button" id="driveEstopBtn" class="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-400 text-white font-mono text-xs font-bold tracking-wide shadow-lg transition">
          SPACE — EMERGENCY STOP (ESTOP)
        </button>
      </div>
    `;
    body.appendChild(extra);
    drawOscilloscope();

    document.getElementById('csvRecBtn').addEventListener('click', () => {
      isRecording = !isRecording;
      if (isRecording) {
        recordedRows = [];
        toast('Recording telemetry samples...');
      } else {
        toast(`Stopped recording (${recordedRows.length} samples).`);
      }
      const btn = document.getElementById('csvRecBtn');
      btn.textContent = isRecording ? '■ Stop Record' : '● Start Record';
      btn.className = `ui-btn px-2.5 py-1 font-mono text-[11px] ${isRecording ? 'border-lab-rose text-lab-rose bg-rose-500/15' : ''}`;
      document.getElementById('csvSampleCount').textContent = recordedRows.length + ' samples';
    });

    document.getElementById('csvExpBtn').addEventListener('click', () => {
      const csv = buildTelemetryCsv();
      downloadFile('quadruped_telemetry.csv', csv);
    });

    document.getElementById('driveModeToggle').addEventListener('click', () => {
      driveModeActive = !driveModeActive;
      const btn = document.getElementById('driveModeToggle');
      btn.textContent = driveModeActive ? 'Drive: ACTIVE' : 'Enable Drive';
      btn.classList.toggle('ui-btn-active', driveModeActive);
      if (driveModeActive && !gamepadRaf) pollGamepadLoop();
      window.dispatchEvent(new CustomEvent('quadruped:drive-state', { detail: { active: driveModeActive } }));
      toast(driveModeActive ? 'Drive Mode active (WASD + Space ESTOP).' : 'Drive Mode disabled.');
    });

    document.getElementById('driveViaUsb').addEventListener('click', () => {
      driveTransport = 'usb';
      document.getElementById('driveViaUsb').classList.add('ui-btn-active');
      document.getElementById('driveViaWs').classList.remove('ui-btn-active');
      document.getElementById('driveWsBar').classList.add('hidden');
      document.getElementById('driveWsBar').classList.remove('flex');
    });
    document.getElementById('driveViaWs').addEventListener('click', () => {
      driveTransport = 'ws';
      document.getElementById('driveViaWs').classList.add('ui-btn-active');
      document.getElementById('driveViaUsb').classList.remove('ui-btn-active');
      document.getElementById('driveWsBar').classList.remove('hidden');
      document.getElementById('driveWsBar').classList.add('flex');
    });
    document.getElementById('driveWsConnBtn').addEventListener('click', () => {
      const badge = document.getElementById('wsConnBadge');
      const btn = document.getElementById('driveWsConnBtn');
      if (driveWs && driveWs.readyState <= 1) {
        driveWs.close();
        driveWs = null;
        badge.textContent = 'WS Idle';
        badge.className = 'ml-auto text-lab-muted';
        btn.textContent = 'Connect';
        return;
      }
      driveWsUrl = document.getElementById('driveWsUrlIn').value.trim() || 'ws://192.168.4.1/ws';
      try {
        driveWs = new WebSocket(driveWsUrl);
        badge.textContent = 'Connecting...';
        driveWs.onopen = () => {
          badge.textContent = 'WS Connected';
          badge.className = 'ml-auto text-lab-emerald';
          btn.textContent = 'Disconnect';
          window.dispatchEvent(new CustomEvent('quadruped:ws-status', { detail: { connected: true, url: driveWsUrl } }));
          toast('Connected Wi-Fi WebSocket: ' + driveWsUrl);
        };
        driveWs.onmessage = (ev) => {
          window.dispatchEvent(new CustomEvent('quadruped:telemetry-line', {
            detail: { line: String(ev.data || ''), source: 'ws' }
          }));
        };
        driveWs.onerror = () => {
          badge.textContent = 'WS Error';
          badge.className = 'ml-auto text-lab-rose';
        };
        driveWs.onclose = () => {
          badge.textContent = 'WS Idle';
          badge.className = 'ml-auto text-lab-muted';
          btn.textContent = 'Connect';
          window.dispatchEvent(new CustomEvent('quadruped:ws-status', { detail: { connected: false, url: '' } }));
        };
      } catch {
        toast('Invalid WebSocket URL.');
      }
    });
    document.getElementById('driveSpeedSlider').addEventListener('input', e => {
      driveSpeedPct = Number(e.target.value);
      document.getElementById('driveSpeedVal').textContent = driveSpeedPct + '%';
      transmitDriveCmd('SPEED:' + driveSpeedPct);
    });

    extra.querySelectorAll('[data-drive-cmd]').forEach(btn => {
      btn.addEventListener('click', () => transmitDriveCmd(btn.dataset.driveCmd));
    });
    document.getElementById('driveEstopBtn').addEventListener('click', () => transmitDriveCmd('ESTOP'));
  }

  /* =========================================================================
     3B. INLINE WORKSPACE VIEWS (MOTION: SELFTEST & FIRMWARE: CODE EDITOR)
  ========================================================================= */
  let inlineSelfTestPreview = null;
  let inlineStIndex = 0;

  function renderInlineSelfTest(detail) {
    const { body, state } = detail;
    if (inlineSelfTestPreview) { inlineSelfTestPreview.dispose(); inlineSelfTestPreview = null; }

    body.innerHTML = `
      <div class="rounded-xl bg-lab-surface border border-lab-border p-4 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-sm sm:text-base text-white">Automated 12-Servo Hardware Self-Test</h2>
            <p class="font-mono text-[11px] text-lab-muted">Step CH0–CH11 with safe ±15° wiggle sweeps, live 3D highlight, and instant direction flip.</p>
          </div>
          <div class="flex items-center gap-1.5 font-mono text-[11px]">
            ${state.calib.map((c, i) => `
              <button type="button" data-st-jump="${i}" class="px-2 py-1 rounded border text-[10px] ${i === inlineStIndex ? 'bg-sky-500/20 border-sky-400 text-white' : 'bg-lab-inset border-lab-border text-lab-muted hover:text-white'}">${c.ch}</button>
            `).join('')}
          </div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div class="lg:col-span-6 h-64 rounded-xl border border-lab-border bg-[#070a0f] overflow-hidden">
            <div id="inlineStMini3DHost" class="w-full h-full"></div>
          </div>
          <div class="lg:col-span-6 space-y-3 text-xs">
            <div class="p-4 rounded-xl bg-lab-inset border border-lab-border space-y-1.5">
              <div class="font-mono text-[10px] text-lab-muted uppercase">Active Joint (<span id="inStStepNum">${inlineStIndex + 1}</span> / 12)</div>
              <div id="inStJointName" class="font-mono text-lg font-bold text-lab-emerald">CH${state.calib[inlineStIndex].ch} · ${state.calib[inlineStIndex].joint}</div>
              <div id="inStDirLabel" class="font-mono text-xs text-lab-fg">Direction: ${state.calib[inlineStIndex].dir > 0 ? '+1' : '-1'} · Trim: ${state.calib[inlineStIndex].trim}°</div>
              <div class="font-mono text-[11px] text-lab-accent">Command: S:${state.calib[inlineStIndex].ch}:90 → 105 → 75 → 90</div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" id="inStWiggleBtn" class="ui-btn py-2 font-mono text-xs">↻ Wiggle Again</button>
              <button type="button" id="inStFlipBtn" class="ui-btn py-2 font-mono text-xs text-lab-amber">⇄ Flip Dir (+1/-1)</button>
              <button type="button" id="inStSkipBtn" class="ui-btn py-2 font-mono text-xs">Skip →</button>
              <button type="button" id="inStPassBtn" class="ui-btn-primary py-2 text-xs font-semibold">✓ Looks Good (Next)</button>
            </div>
          </div>
        </div>
      </div>
    `;

    if (window.QuadrupedSandbox3D && typeof window.QuadrupedSandbox3D.createMiniJointPreview === 'function') {
      inlineSelfTestPreview = window.QuadrupedSandbox3D.createMiniJointPreview(document.getElementById('inlineStMini3DHost'));
    }

    const triggerWiggle = (ch) => {
      if (inlineSelfTestPreview) {
        inlineSelfTestPreview.setActiveChannel(ch);
        inlineSelfTestPreview.triggerWiggle();
      }
      transmitDriveCmd(`S:${ch}:90`);
      [105, 75, 90].forEach((deg, idx) => {
        setTimeout(() => {
          if (document.getElementById('inlineStMini3DHost')) transmitDriveCmd(`S:${ch}:${deg}`);
        }, (idx + 1) * 200);
      });
    };

    triggerWiggle(state.calib[inlineStIndex].ch);

    body.querySelectorAll('[data-st-jump]').forEach(btn => btn.addEventListener('click', () => {
      inlineStIndex = Number(btn.dataset.stJump);
      renderInlineSelfTest(detail);
    }));
    document.getElementById('inStWiggleBtn').addEventListener('click', () => triggerWiggle(state.calib[inlineStIndex].ch));
    document.getElementById('inStFlipBtn').addEventListener('click', () => {
      state.calib[inlineStIndex].dir = -state.calib[inlineStIndex].dir;
      if (window.quadrupedAppBridge && window.quadrupedAppBridge.saveState) window.quadrupedAppBridge.saveState();
      toast(`Flipped CH${state.calib[inlineStIndex].ch} direction to ${state.calib[inlineStIndex].dir > 0 ? '+1' : '-1'}`);
      renderInlineSelfTest(detail);
    });
    const nextStep = () => {
      inlineStIndex = (inlineStIndex + 1) % 12;
      renderInlineSelfTest(detail);
    };
    document.getElementById('inStPassBtn').addEventListener('click', nextStep);
    document.getElementById('inStSkipBtn').addEventListener('click', nextStep);
  }

  function renderInlineCodeEditor(detail) {
    const { body, downloadFile } = detail;
    const bridge = window.quadrupedAppBridge;
    const appState = bridge ? bridge.getState() : detail.state;
    const activeBuild = bridge && bridge.getActiveStageBuild ? bridge.getActiveStageBuild() : { inoName: 'stage1_servo_sweep.ino', ino: '' };
    const filesMap = {
      ino: { name: activeBuild.inoName, content: stageEditor ? stageEditor.getValue() : activeBuild.ino },
      robot_config: {
        name: 'robot_config.h',
        content: window.quadrupedSandbox3DApi
          ? window.quadrupedSandbox3DApi.getRobotConfigHeader()
          : '// Generated by Quadruped Lab 3D Studio\n#pragma once\n#define CHASSIS_LENGTH_MM 150.0f\n#define CHASSIS_WIDTH_MM 82.0f\n#define L1_THIGH_MM 55.0f\n#define L2_SHIN_MM 60.0f\n#define KNEE_BACKWARD true\n#define SERVO_MAX_TORQUE_KGCM 2.2f\n'
      },
      calibration: {
        name: 'calibration.h',
        content: `// Auto-generated by Quadruped Lab\n#pragma once\nstruct JointCalib { uint8_t ch; uint16_t minTick; uint16_t maxTick; float trimDeg; int8_t dir; };\nconst JointCalib CALIB[12] = {\n` +
          appState.calib.map(c => `  { ${c.ch}, ${c.min}, ${c.max}, ${c.trim}.0f, ${c.dir} }, // ${c.joint}`).join('\n') + `\n};\n`
      },
      poses: {
        name: 'poses.h',
        content: `// Auto-generated poses.h\n#pragma once\nstruct BodyPose { const char* name; float height; float pitch; float roll; float yaw; uint16_t ms; };\nconst BodyPose POSES[${appState.poses.length}] = {\n` +
          appState.poses.map(p => `  { "${p.name}", ${p.height}.0f, ${p.pitch}.0f, ${p.roll}.0f, ${p.yaw}.0f, ${p.ms} }`).join(',\n') + `\n};\n`
      }
    };
    let activeEditorKey = 'ino';
    const dirtyFiles = { ino: false, robot_config: false, calibration: false, poses: false };
    let suppressDirtyOnce = false;

    const refreshEdDirtyDots = () => {
      Object.keys(dirtyFiles).forEach(k => {
        const dot = body.querySelector(`[data-ed-dirty="${k}"]`);
        if (dot) dot.classList.toggle('hidden', !dirtyFiles[k]);
      });
    };

    body.innerHTML = `
      <div class="rounded-xl bg-lab-surface border border-lab-border p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="font-mono text-[10px] uppercase text-lab-accent font-semibold mr-1">Firmware Editor (CodeMirror 6):</span>
            <button type="button" data-ed-file="ino" class="ui-btn px-2.5 py-1 font-mono text-[11px] ui-btn-active">${activeBuild.inoName}<span data-ed-dirty="ino" class="hidden text-amber-400 ml-1">●</span></button>
            <button type="button" data-ed-file="robot_config" class="ui-btn px-2.5 py-1 font-mono text-[11px]">robot_config.h<span data-ed-dirty="robot_config" class="hidden text-amber-400 ml-1">●</span></button>
            <button type="button" data-ed-file="calibration" class="ui-btn px-2.5 py-1 font-mono text-[11px]">calibration.h<span data-ed-dirty="calibration" class="hidden text-amber-400 ml-1">●</span></button>
            <button type="button" data-ed-file="poses" class="ui-btn px-2.5 py-1 font-mono text-[11px]">poses.h<span data-ed-dirty="poses" class="hidden text-amber-400 ml-1">●</span></button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="tab8EdSaveBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px]">Save to Folder</button>
            <button type="button" id="tab8EdDlBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px]">Export File</button>
            <button type="button" id="edExportBundleBtn" class="ui-btn px-2.5 py-1 font-mono text-[11px] text-lab-emerald">Export Project Bundle</button>
            <button type="button" id="tab8EdFlashBtn" class="ui-btn-primary px-3 py-1 font-mono text-[11px]">Compile &amp; Flash (USB / OTA)</button>
          </div>
        </div>
        <div id="tab8CodeMirrorHost" class="rounded-xl border border-lab-border overflow-hidden min-h-[360px]"></div>
      </div>
    `;

    if (tab8Editor) { tab8Editor.dispose(); tab8Editor = null; }
    if (window.QuadrupedCodeEditor && typeof window.QuadrupedCodeEditor.createCppEditor === 'function') {
      tab8Editor = window.QuadrupedCodeEditor.createCppEditor(document.getElementById('tab8CodeMirrorHost'), {
        doc: filesMap.ino.content,
        onChange: (val) => {
          filesMap[activeEditorKey].content = val;
          if (suppressDirtyOnce) { suppressDirtyOnce = false; return; }
          dirtyFiles[activeEditorKey] = true;
          refreshEdDirtyDots();
        }
      });
    }

    body.querySelectorAll('[data-ed-file]').forEach(btn => {
      btn.addEventListener('click', () => {
        activeEditorKey = btn.dataset.edFile;
        body.querySelectorAll('[data-ed-file]').forEach(b => b.classList.toggle('ui-btn-active', b.dataset.edFile === activeEditorKey));
        if (tab8Editor) {
          suppressDirtyOnce = true;
          tab8Editor.setValue(filesMap[activeEditorKey].content);
          suppressDirtyOnce = false;
        }
      });
    });

    document.getElementById('tab8EdSaveBtn').addEventListener('click', async () => {
      if (!desktop) return;
      if (!cachedFolder) {
        const p = await desktop.pickProjectFolder();
        if (!p || !p.selected) return;
        cachedFolder = p.folderPath;
      }
      const f = filesMap[activeEditorKey];
      const res = await desktop.syncToFolder(f.name, tab8Editor ? tab8Editor.getValue() : f.content);
      if (res && res.synced) {
        dirtyFiles[activeEditorKey] = false;
        refreshEdDirtyDots();
      }
      toast(res && res.synced ? `Saved ${f.name} → project folder` : 'Save failed.');
    });
    document.getElementById('tab8EdDlBtn').addEventListener('click', () => {
      const f = filesMap[activeEditorKey];
      downloadFile(f.name, tab8Editor ? tab8Editor.getValue() : f.content);
      dirtyFiles[activeEditorKey] = false;
      refreshEdDirtyDots();
    });
    document.getElementById('edExportBundleBtn').addEventListener('click', async () => {
      if (tab8Editor) filesMap[activeEditorKey].content = tab8Editor.getValue();
      const platformioIni = `[env:esp32dev]\nplatform = espressif32\nboard = esp32dev\nframework = arduino\nmonitor_speed = 115200\nlib_deps =\n  adafruit/Adafruit PWM Servo Driver Library\n  adafruit/Adafruit MPU6050\n`;
      const bundle = [
        `# Quadruped Lab — Complete Firmware Project Bundle`,
        `## \`platformio.ini\`\n\`\`\`ini\n${platformioIni}\`\`\``,
        ...Object.values(filesMap).map(f => `## \`${f.name}\`\n\`\`\`cpp\n${f.content.trimEnd()}\n\`\`\``)
      ].join('\n\n');
      downloadFile('quadruped_project_bundle.md', bundle);
      if (desktop && cachedFolder) {
        for (const f of Object.values(filesMap)) {
          try { await desktop.syncToFolder(f.name, f.content); } catch (_) {}
        }
        try { await desktop.syncToFolder('platformio.ini', platformioIni); } catch (_) {}
      }
      Object.keys(dirtyFiles).forEach(k => { dirtyFiles[k] = false; });
      refreshEdDirtyDots();
      toast('Exported full firmware project bundle (.ino + calibration.h + poses.h + robot_config.h + platformio.ini)');
    });
    document.getElementById('tab8EdFlashBtn').addEventListener('click', () => {
      openFlashModal(filesMap.ino.name, activeEditorKey === 'ino' && tab8Editor ? tab8Editor.getValue() : filesMap.ino.content);
    });
  }

  /* =========================================================================
     4. 3D STL INSPECTOR IN TAB 6 (power3d)
  ========================================================================= */
  let activeStlInspector = null;

  function generateSampleLegStlBuffer() {
    // Generate a valid binary STL (55mm x 14mm x 10mm chamfered quadruped thigh link prism)
    const boxes = [
      { x0: -27.5, x1: 27.5, y0: 0, y1: 10, z0: -7, z1: 7 },
      { x0: -25, x1: -15, y0: 10, y1: 16, z0: -6, z1: 6 },
      { x0: 15, x1: 25, y0: 10, y1: 16, z0: -6, z1: 6 }
    ];
    const tris = [];
    const pushQuad = (a, b, c, d) => {
      tris.push([a, b, c], [a, c, d]);
    };
    for (const bx of boxes) {
      const { x0, x1, y0, y1, z0, z1 } = bx;
      pushQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); // +Z
      pushQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); // -Z
      pushQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); // +Y
      pushQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); // -Y
      pushQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); // +X
      pushQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); // -X
    }
    const buf = new ArrayBuffer(84 + tris.length * 50);
    const dv = new DataView(buf);
    dv.setUint32(80, tris.length, true);
    let off = 84;
    for (const [p1, p2, p3] of tris) {
      dv.setFloat32(off + 12, p1[0], true); dv.setFloat32(off + 16, p1[1], true); dv.setFloat32(off + 20, p1[2], true);
      dv.setFloat32(off + 24, p2[0], true); dv.setFloat32(off + 28, p2[1], true); dv.setFloat32(off + 32, p2[2], true);
      dv.setFloat32(off + 36, p3[0], true); dv.setFloat32(off + 40, p3[1], true); dv.setFloat32(off + 44, p3[2], true);
      off += 50;
    }
    return buf;
  }

  function enhancePower3DTab(detail) {
    const { body } = detail;
    if (activeStlInspector) {
      activeStlInspector.dispose();
      activeStlInspector = null;
    }

    const card = document.createElement('div');
    card.className = 'rounded-xl bg-lab-inset border border-lab-border p-4 space-y-3';
    card.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="font-bold text-sm text-white">In-App 3D STL Inspector (Three.js)</h3>
          <p class="text-xs text-lab-muted">Drag &amp; drop any <code>.stl</code> leg/chassis file or pick from disk to inspect millimeter bounds before slicing.</p>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <label class="ui-btn-primary px-3 py-1.5 font-mono text-xs cursor-pointer">
            Open .STL
            <input id="stlFileInput" type="file" accept=".stl" class="hidden" />
          </label>
          <button type="button" id="stlSampleBtn" class="ui-btn px-2.5 py-1.5 font-mono text-[11px]">Sample Thigh Link</button>
          <button type="button" id="stlWireBtn" class="ui-btn px-2.5 py-1.5 font-mono text-[11px]">Wireframe</button>
          <button type="button" id="stlResetBtn" class="ui-btn px-2.5 py-1.5 font-mono text-[11px]">Reset View</button>
        </div>
      </div>

      <div id="stlDropZone" class="relative h-64 w-full rounded-xl border border-dashed border-lab-border bg-lab-bg overflow-hidden">
        <div id="stlCanvasHost" class="w-full h-full"></div>
      </div>

      <div id="stlDimsReadout" class="px-3 py-2 rounded-lg bg-lab-surface border border-lab-border font-mono text-xs text-lab-accent flex flex-wrap items-center justify-between gap-2">
        <span>Drop an .stl file above or click Sample Thigh Link to inspect 3D geometry.</span>
      </div>
    `;
    body.appendChild(card);

    const canvasHost = document.getElementById('stlCanvasHost');
    const dimsOut = document.getElementById('stlDimsReadout');
    let wire = false;

    if (window.QuadrupedSTLViewer && typeof window.QuadrupedSTLViewer.createSTLInspector === 'function') {
      activeStlInspector = window.QuadrupedSTLViewer.createSTLInspector(canvasHost, {
        onLoaded: (dims) => {
          dimsOut.innerHTML = `
            <span>Part: <strong class="text-white">${dims.filename}</strong></span>
            <span>Dimensions: <strong id="stlBoundsText" class="text-lab-emerald">${dims.x} × ${dims.y} × ${dims.z} mm</strong></span>
            <span>Triangles: <strong class="text-lab-fg">${dims.triangles}</strong></span>
          `;
        }
      });
    }

    const loadFileBuffer = (buf, name) => {
      if (!activeStlInspector) return;
      return activeStlInspector.loadArrayBuffer(buf, name);
    };

    document.getElementById('stlFileInput').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const buf = await f.arrayBuffer();
      loadFileBuffer(buf, f.name);
    });

    const dropZone = document.getElementById('stlDropZone');
    dropZone.addEventListener('dragover', e => {
      e.preventDefault();
      dropZone.classList.add('border-lab-accent');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('border-lab-accent'));
    dropZone.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropZone.classList.remove('border-lab-accent');
      const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      const buf = await f.arrayBuffer();
      loadFileBuffer(buf, f.name);
    });

    document.getElementById('stlSampleBtn').addEventListener('click', () => {
      loadFileBuffer(generateSampleLegStlBuffer(), 'thigh_55mm_link.stl');
    });
    document.getElementById('stlWireBtn').addEventListener('click', () => {
      wire = !wire;
      if (activeStlInspector) activeStlInspector.setWireframe(wire);
      document.getElementById('stlWireBtn').classList.toggle('ui-btn-active', wire);
    });
    document.getElementById('stlResetBtn').addEventListener('click', () => {
      if (activeStlInspector) activeStlInspector.resetView();
    });

    window.quadrupedStlInspector = activeStlInspector;
  }

  /* =========================================================================
     5. TOOLBOX & STAGE HOOKS (SYNC + FLASH + POP-OUT PINOUT + 3D SANDBOX)
  ========================================================================= */
  let activeSandbox3D = null;
  let activeWokwiBench = null;
  let activeLegBench = null;
  let stageEditor = null;
  let tab8Editor = null;

  const closeToolboxBtn = document.getElementById('closeToolboxBtn');
  if (closeToolboxBtn) {
    closeToolboxBtn.addEventListener('click', () => {
      if (activeSandbox3D) { activeSandbox3D.dispose(); activeSandbox3D = null; }
      if (activeLegBench) { activeLegBench.dispose(); activeLegBench = null; }
      if (activeWokwiBench) { activeWokwiBench.dispose(); activeWokwiBench = null; }
      if (activeStlInspector) { activeStlInspector.dispose(); activeStlInspector = null; }
      if (tab8Editor) { tab8Editor.dispose(); tab8Editor = null; }
    });
  }

  function disposeToolboxViews(keepTab) {
    if (keepTab !== 'power3d' && activeStlInspector) {
      activeStlInspector.dispose();
      activeStlInspector = null;
    }
    if (keepTab !== 'sandbox3d' && activeSandbox3D) {
      activeSandbox3D.dispose();
      activeSandbox3D = null;
    }
    if (keepTab !== 'editor' && tab8Editor) {
      tab8Editor.dispose();
      tab8Editor = null;
    }
    if (keepTab !== 'selftest' && inlineSelfTestPreview) {
      inlineSelfTestPreview.dispose();
      inlineSelfTestPreview = null;
    }
    if (activeLegBench) {
      // Always rebuilt on entry: the tab body is cleared on every render
      activeLegBench.dispose();
      activeLegBench = null;
    }
  }

  window.addEventListener('quadruped:toolbox-tab', (e) => {
    const detail = e.detail || {};
    const { tab, body, state, selectedPinId, PINOUT_NODES, renderPinoutSchematicSVG } = detail;

    disposeToolboxViews(tab);

    if (tab === 'sandbox3d') {
      if (window.QuadrupedSandbox3D && typeof window.QuadrupedSandbox3D.mountSandbox3D === 'function') {
        const pane = document.getElementById('studio3dPane');
        const sbSlot = document.getElementById('sidebar3dSlot');
        if (pane && sbSlot) {
          activeSandbox3D = window.QuadrupedSandbox3D.mountSandbox3D(pane, { sidebarEl: sbSlot });
        } else {
          activeSandbox3D = window.QuadrupedSandbox3D.mountSandbox3D(body);
        }
      }
    } else if (tab === 'wokwi') {
      const host = document.getElementById('wokwiBenchHost');
      if (!activeWokwiBench && host && window.QuadrupedWokwiBench && typeof window.QuadrupedWokwiBench.mountWokwiBench === 'function') {
        activeWokwiBench = window.QuadrupedWokwiBench.mountWokwiBench(host);
      } else if (activeWokwiBench && typeof activeWokwiBench.fitCanvasToViewport === 'function') {
        requestAnimationFrame(() => activeWokwiBench.fitCanvasToViewport());
      }
    } else if (tab === 'legbench') {
      if (body && window.QuadrupedLegBench && typeof window.QuadrupedLegBench.mountLegBench === 'function') {
        activeLegBench = window.QuadrupedLegBench.mountLegBench(body);
      }
    } else if (tab === 'selftest') {
      renderInlineSelfTest(detail);
    } else if (tab === 'editor') {
      renderInlineCodeEditor(detail);
    } else if (tab === 'calib') {
      const genCalib = () =>
        `// Auto-generated by Quadruped Lab\n#pragma once\nstruct JointCalib { uint8_t ch; uint16_t minTick; uint16_t maxTick; float trimDeg; int8_t dir; };\nconst JointCalib CALIB[12] = {\n` +
        state.calib.map(c => `  { ${c.ch}, ${c.min}, ${c.max}, ${c.trim}.0f, ${c.dir} }, // ${c.joint}`).join('\n') +
        `\n};\n`;
      const zeroBtn = document.getElementById('zeroAllBtn');
      if (zeroBtn && zeroBtn.parentElement && !document.getElementById('calibSelfTestBtn')) {
        const stBtn = document.createElement('button');
        stBtn.type = 'button';
        stBtn.id = 'calibSelfTestBtn';
        stBtn.className = 'ui-btn px-3 py-1.5 font-mono text-xs text-lab-accent border-sky-500/40';
        stBtn.textContent = 'Run 12-Servo Self-Test';
        stBtn.addEventListener('click', openSelfTestModal);
        zeroBtn.parentElement.prepend(stBtn);
      }
      body.prepend(buildFolderSyncBar(() => ({ filename: 'calibration.h', content: genCalib() })));
    } else if (tab === 'poses') {
      const genPoses = () =>
        `// Auto-generated poses.h\n#pragma once\nstruct BodyPose { const char* name; float height; float pitch; float roll; float yaw; uint16_t ms; };\nconst BodyPose POSES[${state.poses.length}] = {\n` +
        state.poses.map(p => `  { "${p.name}", ${p.height}.0f, ${p.pitch}.0f, ${p.roll}.0f, ${p.yaw}.0f, ${p.ms} }`).join(',\n') +
        `\n};\n`;
      body.prepend(buildFolderSyncBar(() => ({ filename: 'poses.h', content: genPoses() })));
    } else if (tab === 'pinout') {
      const bar = document.createElement('div');
      bar.className = 'flex items-center justify-between gap-2';
      bar.innerHTML = `
        <span class="text-xs text-lab-muted">Pin a floating Always-on-Top schematic window beside your breadboard or Arduino IDE.</span>
        <button type="button" id="popoutPinoutBtn" class="ui-btn-primary px-3 py-1.5 font-mono text-xs shrink-0">Pop Out (Always on Top) ↗</button>
      `;
      body.prepend(bar);
      document.getElementById('popoutPinoutBtn').addEventListener('click', () => {
        if (!desktop || typeof desktop.openPopoutPinout !== 'function') return;
        const activePin = PINOUT_NODES.find(p => p.id === selectedPinId) || PINOUT_NODES[0];
        desktop.openPopoutPinout({
          svgHtml: renderPinoutSchematicSVG(activePin.id),
          activePin,
          nodes: PINOUT_NODES
        });
      });
    } else if (tab === 'power3d') {
      enhancePower3DTab(detail);
    } else if (tab === 'serial') {
      enhanceSerialTab(detail);
    }
  });

  window.addEventListener('quadruped:stage-rendered', (e) => {
    const { stage, mount, downloadFile } = e.detail || {};
    if (!stage || !mount) return;
    if (stageEditor) { stageEditor.dispose(); stageEditor = null; }

    const dlBtnOld = document.getElementById('dlInoBtn');
    const copyBtnOld = document.getElementById('copyInoBtn');
    if (!dlBtnOld || !dlBtnOld.parentElement) return;

    const codeCard = dlBtnOld.closest('.rounded-xl.bg-lab-bg');
    const preEl = codeCard ? codeCard.querySelector('pre') : null;
    if (preEl && window.QuadrupedCodeEditor && typeof window.QuadrupedCodeEditor.createCppEditor === 'function') {
      const edHost = document.createElement('div');
      edHost.id = 'stageCodeEditorHost';
      edHost.className = 'min-h-[180px]';
      preEl.replaceWith(edHost);
      stageEditor = window.QuadrupedCodeEditor.createCppEditor(edHost, { doc: stage.build.ino });
    }

    const getEditorCode = () => (stageEditor ? stageEditor.getValue() : stage.build.ino);

    // Re-bind Copy & Download so they export edited CodeMirror content
    const dlBtn = dlBtnOld.cloneNode(true);
    dlBtnOld.replaceWith(dlBtn);
    dlBtn.addEventListener('click', () => downloadFile(stage.build.inoName, getEditorCode()));

    if (copyBtnOld) {
      const copyBtn = copyBtnOld.cloneNode(true);
      copyBtnOld.replaceWith(copyBtn);
      copyBtn.addEventListener('click', async () => {
        const txt = getEditorCode();
        if (desktop && typeof desktop.copyText === 'function') await desktop.copyText(txt);
        toast(stage.build.inoName + ' copied!');
      });
    }

    // Add One-Click Flash ESP32 button next to Download .ino
    if (!document.getElementById('flashStageInoBtn')) {
      const flashBtn = document.createElement('button');
      flashBtn.type = 'button';
      flashBtn.id = 'flashStageInoBtn';
      flashBtn.className = 'ui-btn px-2.5 py-1 font-mono text-[11px] text-lab-emerald border-emerald-500/40';
      flashBtn.textContent = '⚡ Flash ESP32';
      flashBtn.addEventListener('click', () => openFlashModal(stage.build.inoName, getEditorCode()));
      dlBtn.parentElement.appendChild(flashBtn);
    }

    // Add Link & Sync Folder bar right below the code block inside Stage Build & Test drawer
    if (codeCard && codeCard.parentElement && !codeCard.parentElement.querySelector('[data-link-folder]')) {
      codeCard.parentElement.appendChild(
        buildFolderSyncBar(() => ({ filename: stage.build.inoName, content: getEditorCode() }))
      );
    }
  });

  window.quadrupedBenchUpgrades = {
    getTelemetrySamples: () => telemetrySamples,
    getRecordedRows: () => recordedRows,
    buildTelemetryCsv,
    generateSampleLegStlBuffer,
    openFlashModal,
    openSelfTestModal,
    transmitDriveCmd,
    disposeToolboxViews,
    getStageEditor: () => stageEditor,
    getTab8Editor: () => tab8Editor
  };
})();
