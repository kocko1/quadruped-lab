(function () {
  'use strict';

  const desktop = window.quadrupedDesktop || null;
  if (desktop && desktop.platform === 'darwin') {
    const rightCluster = document.getElementById('topBarRightCluster');
    if (rightCluster) rightCluster.classList.remove('pr-[136px]');
  }

  const WORKSPACES = {
    learn: { label: 'Learn', sidebarTitle: 'Course Roadmap', tabs: [] },
    studio3d: { label: '3D Studio', sidebarTitle: '3D Studio Tools', tabs: [] },
    hardware: {
      label: 'Hardware',
      sidebarTitle: 'Bench & Parts',
      tabs: [
        { id: 'wokwi', label: 'Wokwi Wiring Bench' },
        { id: 'pinout', label: 'Pinout Schematic' },
        { id: 'tools', label: 'Visual Tools' },
        { id: 'bom', label: 'Parts BOM' },
        { id: 'power3d', label: 'Battery & 3D Print' },
        { id: 'trouble', label: 'Troubleshoot' }
      ]
    },
    motion: {
      label: 'Motion',
      sidebarTitle: 'Calibration & Poses',
      tabs: [
        { id: 'calib', label: '12-Servo Calib.h' },
        { id: 'selftest', label: '12-Servo Self-Test' },
        { id: 'poses', label: 'Pose Sequencer' }
      ]
    },
    firmware: {
      label: 'Firmware',
      sidebarTitle: 'Code, Flash & Live',
      tabs: [
        { id: 'editor', label: 'Code Editor' },
        { id: 'serial', label: 'Telemetry & Drive' }
      ]
    },
    library: {
      label: 'Library',
      sidebarTitle: 'Study Resources',
      tabs: [
        { id: 'all', label: 'All Resources' },
        { id: 'videos', label: 'YouTube Tutorials' },
        { id: 'guides', label: 'Guides & Code' }
      ]
    },
    settings: {
      label: 'Settings',
      sidebarTitle: 'Preferences',
      tabs: [
        { id: 'display', label: 'Display & Scaling' },
        { id: 'hardware_cfg', label: 'Hardware & Firmware' },
        { id: 'shortcuts', label: 'Keyboard Shortcuts' },
        { id: 'data', label: 'Data & Reset' }
      ]
    }
  };

  const MODE_LABELS = {
    frame: 'Mode A: Frame & Legs',
    layout: 'Mode B: Component Layout',
    wire: 'Mode C: 3D Pin-to-Pin Wiring',
    walk: 'Mode D: Live 3D Walk Test'
  };

  const SETTINGS_KEY = 'quadruped_lab_settings_v1';
  const DEFAULT_SETTINGS = {
    autoScaleWindow: true,
    uiScalePct: 100,
    fluidLayout: true,
    sidebarWidthPx: 230,
    autoCollapseSidebar: true,
    renderDpr: 2,
    defaultBaud: 115200
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  let settings = loadSettings();
  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (_) {}
  }

  let currentWorkspace = 'learn';
  let currentSubTab = {
    hardware: 'wokwi',
    motion: 'calib',
    firmware: 'editor',
    library: 'all',
    settings: 'display'
  };
  let current3dMode = 'frame';
  let sidebarCollapsed = window.innerWidth < 1024;
  let bottomOpen = false;
  let bottomHeightPx = 210;
  let usbConnected = false;
  let wsConnectedUrl = '';
  let driveActive = false;

  const breadcrumbEl = document.getElementById('studioBreadcrumb');
  const contextSidebar = document.getElementById('contextSidebar');
  const sidebarTitleEl = document.getElementById('sidebarTitle');
  const sidebarLearnSlot = document.getElementById('sidebarLearnSlot');
  const sidebar3dSlot = document.getElementById('sidebar3dSlot');
  const sidebarNavSlot = document.getElementById('sidebarNavSlot');
  const subTabBar = document.getElementById('workspaceSubTabBar');
  const learnPane = document.getElementById('learnScrollPane');
  const studio3dPane = document.getElementById('studio3dPane');
  const toolboxPane = document.getElementById('toolboxScrollPane');

  function triggerResizeSync() {
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
  }

  function appendConsoleLine(text, tone = 'emerald') {
    const logEl = document.getElementById('bottomConsoleLog');
    if (!logEl) return;
    const div = document.createElement('div');
    div.className = tone === 'rose' ? 'text-lab-rose' : tone === 'amber' ? 'text-lab-amber' : tone === 'accent' ? 'text-lab-accent' : tone === 'muted' ? 'text-lab-muted' : 'text-lab-emerald';
    div.textContent = text;
    logEl.appendChild(div);
    while (logEl.children.length > 220) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function updateBreadcrumb() {
    const ws = WORKSPACES[currentWorkspace];
    if (!breadcrumbEl || !ws) return;
    if (currentWorkspace === 'learn') {
      const bridge = window.quadrupedAppBridge;
      const stNum = bridge ? bridge.getState().stage : 1;
      const stObj = bridge ? bridge.getStages().find(s => s.num === stNum) : null;
      breadcrumbEl.textContent = `Learn / Stage 0${stNum}${stObj ? ' · ' + stObj.shortTitle : ''}`;
    } else if (currentWorkspace === 'studio3d') {
      breadcrumbEl.textContent = `3D Studio / ${MODE_LABELS[current3dMode] || 'Mode A'}`;
    } else {
      const subId = currentSubTab[currentWorkspace];
      const subObj = ws.tabs.find(t => t.id === subId);
      breadcrumbEl.textContent = `${ws.label}${subObj ? ' / ' + subObj.label : ''}`;
    }
  }

  function applyResponsiveScale() {
    const curZoom = (desktop && typeof desktop.getZoomFactor === 'function')
      ? (desktop.getZoomFactor() || 1)
      : 1;
    const physicalW = window.innerWidth * curZoom;
    let nextZoom = (Number(settings.uiScalePct) || 100) / 100;
    if (settings.autoScaleWindow) {
      const autoFactor = Math.max(0.78, Math.min(1.22, physicalW / 1380));
      nextZoom = autoFactor * nextZoom;
    }
    nextZoom = Math.max(0.7, Math.min(1.45, Math.round(nextZoom * 100) / 100));

    if (desktop && typeof desktop.setZoomFactor === 'function') {
      if (Math.abs(nextZoom - curZoom) > 0.015) {
        desktop.setZoomFactor(nextZoom);
      }
    } else {
      document.documentElement.style.fontSize = `${Math.round(nextZoom * 16)}px`;
    }
    return nextZoom;
  }

  function applySettings() {
    applyResponsiveScale();

    if (contextSidebar) {
      contextSidebar.style.width = `${Math.max(180, Math.min(320, Number(settings.sidebarWidthPx) || 230))}px`;
    }

    const tbBody = document.getElementById('toolboxBody');
    if (tbBody) {
      tbBody.classList.toggle('max-w-none', Boolean(settings.fluidLayout));
      tbBody.classList.toggle('w-full', Boolean(settings.fluidLayout));
      tbBody.classList.toggle('max-w-6xl', !settings.fluidLayout);
      tbBody.classList.toggle('mx-auto', !settings.fluidLayout);
    }

    const stMount = document.getElementById('stageMount');
    if (stMount) {
      stMount.classList.toggle('max-w-none', Boolean(settings.fluidLayout));
      stMount.classList.toggle('w-full', Boolean(settings.fluidLayout));
      stMount.classList.toggle('max-w-5xl', !settings.fluidLayout);
      stMount.classList.toggle('mx-auto', !settings.fluidLayout);
    }

    window.dispatchEvent(new CustomEvent('quadruped:settings-changed', { detail: { ...settings } }));
    triggerResizeSync();
  }

  function updateSettings(patch) {
    settings = { ...settings, ...(patch || {}) };
    saveSettings();
    applySettings();
    return { ...settings };
  }

  function resetSettings() {
    settings = { ...DEFAULT_SETTINGS };
    saveSettings();
    applySettings();
    if (currentWorkspace === 'settings') renderSettingsView(currentSubTab.settings);
    return { ...settings };
  }

  function applySidebarState() {
    if (!contextSidebar) return;
    contextSidebar.classList.toggle('hidden', sidebarCollapsed);
    contextSidebar.style.width = `${Math.max(180, Math.min(320, Number(settings.sidebarWidthPx) || 230))}px`;
    triggerResizeSync();
  }

  function updateHardwareTopBar() {
    const dot = document.getElementById('usbDotDesk');
    const lbl = document.getElementById('studioHwStatusLabel');
    const estop = document.getElementById('studioGlobalEstopBtn');
    if (dot && lbl) {
      if (usbConnected) {
        dot.className = 'w-2 h-2 rounded-full bg-emerald-400 animate-pulse';
        lbl.textContent = 'USB: Connected';
        lbl.className = 'text-lab-emerald';
      } else if (wsConnectedUrl) {
        dot.className = 'w-2 h-2 rounded-full bg-sky-400 animate-pulse';
        lbl.textContent = 'Wi-Fi: ' + wsConnectedUrl.replace(/^ws:\/\//, '').split('/')[0];
        lbl.className = 'text-lab-accent';
      } else {
        dot.className = 'w-2 h-2 rounded-full bg-slate-500';
        lbl.textContent = 'Disconnected';
        lbl.className = 'text-lab-muted';
      }
    }
    if (estop) {
      const showEstop = usbConnected || Boolean(wsConnectedUrl) || driveActive;
      estop.classList.toggle('hidden', !showEstop);
    }
  }

  function renderSidebarNavSlot(wsKey) {
    const ws = WORKSPACES[wsKey];
    if (!ws || !ws.tabs.length) {
      sidebarNavSlot.innerHTML = '';
      return;
    }
    const activeTab = currentSubTab[wsKey];
    sidebarNavSlot.innerHTML = `
      <div class="space-y-1">
        ${ws.tabs.map(t => `
          <button type="button" data-side-subtab="${t.id}" class="w-full text-left px-3 py-2 rounded-lg border text-xs font-medium transition ${t.id === activeTab ? 'bg-sky-500/15 border-sky-400/50 text-white' : 'bg-[#121926] border-lab-border text-lab-muted hover:text-white hover:border-sky-400/40'}">
            ${t.label}
          </button>
        `).join('')}
      </div>
    `;
    sidebarNavSlot.querySelectorAll('[data-side-subtab]').forEach(btn => {
      btn.addEventListener('click', () => setWorkspace(wsKey, btn.dataset.sideSubtab));
    });
  }

  function renderSubTabBar(wsKey) {
    const ws = WORKSPACES[wsKey];
    if (!ws || !ws.tabs.length) {
      subTabBar.classList.add('hidden');
      subTabBar.innerHTML = '';
      return;
    }
    subTabBar.classList.remove('hidden');
    const activeTab = currentSubTab[wsKey];
    subTabBar.innerHTML = ws.tabs.map(t => `
      <button type="button" data-top-subtab="${t.id}" class="px-3 py-1 rounded-lg border text-xs font-medium whitespace-nowrap transition ${t.id === activeTab ? 'bg-sky-500/15 border-sky-400/50 text-white' : 'bg-[#121926] border-lab-border text-lab-muted hover:text-white'}">
        ${t.label}
      </button>
    `).join('');
    subTabBar.querySelectorAll('[data-top-subtab]').forEach(btn => {
      btn.addEventListener('click', () => setWorkspace(wsKey, btn.dataset.topSubtab));
    });
  }

  function renderLibraryView(filter) {
    const body = document.getElementById('toolboxBody');
    const bridge = window.quadrupedAppBridge;
    const stages = bridge && bridge.getStages ? bridge.getStages() : [];
    const items = [];
    stages.forEach(st => {
      (st.resources || []).forEach(r => items.push({ ...r, stageNum: st.num, stageTitle: st.shortTitle }));
    });
    const filtered = items.filter(it => {
      if (filter === 'videos') return it.type === 'Video';
      if (filter === 'guides') return it.type !== 'Video';
      return true;
    });

    body.innerHTML = `
      <div class="space-y-4">
        <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-base text-white">Study Library — In-App Videos, Guides &amp; Code</h2>
            <p class="text-xs text-lab-muted">Every YouTube tutorial, playlist, and guide opens strictly inside Quadruped Lab's integrated player &amp; split browser.</p>
          </div>
          <span class="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-[#121926] border border-lab-border text-lab-accent">${filtered.length} resources</span>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          ${filtered.map(r => `
            <article class="rounded-xl bg-[#0c111a] border border-lab-border p-4 flex flex-col justify-between gap-3 hover:border-sky-400/40 transition">
              <div class="space-y-2">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-[#121926] border border-lab-border text-lab-amber">${r.type}</span>
                  <span class="font-mono text-[10px] text-lab-muted">Stage 0${r.stageNum}</span>
                </div>
                <h3 class="font-semibold text-sm text-white leading-snug">${r.title}</h3>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <a href="${r.url}" target="_blank" rel="noopener noreferrer" class="ui-btn-primary px-2.5 py-1 text-xs font-medium">Open In-App ↗</a>
                ${r.type === 'Video' ? `<button type="button" data-lib-pip="${r.url}" class="ui-btn px-2.5 py-1 text-xs">Mini PiP</button>` : ''}
                <button type="button" data-lib-copy="${r.url}" class="ui-btn px-2.5 py-1 font-mono text-[11px]">Copy URL</button>
              </div>
            </article>
          `).join('')}
        </div>
      </div>
    `;

    body.querySelectorAll('[data-lib-pip]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (window.quadrupedDesktopUI) window.quadrupedDesktopUI.openVideo(btn.dataset.libPip, { mini: true });
      });
    });
    body.querySelectorAll('[data-lib-copy]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (desktop && desktop.copyText) await desktop.copyText(btn.dataset.libCopy);
        if (bridge) bridge.showToast('URL copied!');
      });
    });
  }

  function renderSettingsView(subTab) {
    const body = document.getElementById('toolboxBody');
    const bridge = window.quadrupedAppBridge;
    const curZoomPct = Math.round(((desktop && desktop.getZoomFactor) ? desktop.getZoomFactor() : 1) * 100);

    if (subTab === 'hardware_cfg') {
      body.innerHTML = `
        <div class="space-y-4">
          <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-1">
            <h2 class="font-bold text-base text-white">Hardware &amp; Firmware Defaults</h2>
            <p class="text-xs text-lab-muted">Configure default serial baud rate, Arduino project sync directory, and toolchain checks.</p>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-3">
              <div class="font-mono text-[11px] uppercase text-lab-accent font-semibold">Serial Communication</div>
              <label class="block space-y-1.5">
                <span class="text-xs text-lab-muted">Default Serial Baud Rate</span>
                <select id="setDefaultBaud" class="w-full bg-[#121926] border border-lab-border rounded-lg px-3 py-2 font-mono text-xs text-white">
                  ${[9600, 57600, 115200, 230400, 460800, 921600].map(b => `
                    <option value="${b}" ${Number(settings.defaultBaud) === b ? 'selected' : ''}>${b} baud</option>
                  `).join('')}
                </select>
              </label>
            </div>
            <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-3">
              <div class="font-mono text-[11px] uppercase text-lab-accent font-semibold">Toolchain &amp; Project Folder</div>
              <div class="text-xs text-lab-muted">Current Folder: <strong id="setFolderName" class="text-white font-mono">Checking...</strong></div>
              <div class="flex flex-wrap gap-2">
                <button type="button" id="setPickFolderBtn" class="ui-btn px-3 py-1.5 font-mono text-xs">Link Project Folder</button>
                <button type="button" id="setCheckCliBtn" class="ui-btn-primary px-3 py-1.5 font-mono text-xs">Check arduino-cli</button>
              </div>
              <div id="setCliResult" class="font-mono text-[11px] text-lab-muted"></div>
            </div>
          </div>
        </div>
      `;

      document.getElementById('setDefaultBaud').addEventListener('change', e => {
        updateSettings({ defaultBaud: Number(e.target.value) });
        if (bridge) bridge.showToast(`Default baud set to ${e.target.value}`);
      });
      (async () => {
        const el = document.getElementById('setFolderName');
        if (el && desktop && desktop.getProjectFolder) {
          const f = await desktop.getProjectFolder();
          el.textContent = f || 'Not Linked';
        }
      })();
      document.getElementById('setPickFolderBtn').addEventListener('click', async () => {
        if (!desktop || !desktop.pickProjectFolder) return;
        const r = await desktop.pickProjectFolder();
        if (r && r.selected) {
          const el = document.getElementById('setFolderName');
          if (el) el.textContent = r.folderPath;
          syncFolderStatusLabel();
        }
      });
      document.getElementById('setCheckCliBtn').addEventListener('click', async () => {
        const out = document.getElementById('setCliResult');
        if (!desktop || !desktop.checkArduinoCli) {
          if (out) out.textContent = 'Desktop IPC unavailable.';
          return;
        }
        out.textContent = 'Checking arduino-cli...';
        const res = await desktop.checkArduinoCli();
        out.textContent = res && res.available ? `✓ Found (${res.devices ? res.devices.length : 0} device(s))` : `✕ ${res && res.error ? res.error : 'Not found in PATH'}`;
        out.className = `font-mono text-[11px] ${res && res.available ? 'text-lab-emerald' : 'text-lab-rose'}`;
      });
      return;
    }

    if (subTab === 'shortcuts') {
      const rows = [
        ['Ctrl + K', 'Open Command Search & Formula Sheet'],
        ['Ctrl + 1 .. 7', 'Switch Workspaces (Learn → Settings)'],
        ['Ctrl + = / - / 0', 'Zoom In / Out / Reset App Scale'],
        ['Mouse Wheel (Circuit)', 'Zoom Wokwi Circuit Canvas Under Cursor'],
        ['Drag Background (Circuit)', 'Pan Around Wokwi Circuit Canvas'],
        ['Ctrl + Z / Ctrl + Y', 'Undo / Redo Wiring & Part Changes'],
        ['Delete / Backspace', 'Remove Selected Component on Canvas'],
        ['Esc', 'Cancel Active Wire / Deselect Part'],
        ['Space (Drive Mode)', 'Trigger Global E-STOP']
      ];
      body.innerHTML = `
        <div class="space-y-4">
          <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-1">
            <h2 class="font-bold text-base text-white">Keyboard &amp; Navigation Shortcuts</h2>
            <p class="text-xs text-lab-muted">Quick controls across workspaces, Wokwi Circuit Simulator, and 3D Studio.</p>
          </div>
          <div class="rounded-xl bg-[#0c111a] border border-lab-border overflow-hidden">
            <div class="divide-y divide-lab-border">
              ${rows.map(([k, d]) => `
                <div class="px-4 py-2.5 flex items-center justify-between gap-4 text-xs">
                  <span class="text-lab-fg">${d}</span>
                  <kbd class="px-2 py-0.5 rounded bg-[#121926] border border-lab-border font-mono text-[11px] text-lab-accent shrink-0">${k}</kbd>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
      return;
    }

    if (subTab === 'data') {
      body.innerHTML = `
        <div class="space-y-4">
          <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-1">
            <h2 class="font-bold text-base text-white">Workspace Data &amp; Reset</h2>
            <p class="text-xs text-lab-muted">Export preferences or restore default UI scaling and course state.</p>
          </div>
          <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 flex flex-wrap gap-2.5">
            <button type="button" id="setExportBtn" class="ui-btn px-3.5 py-2 font-mono text-xs">Export Settings JSON</button>
            <button type="button" id="setResetDefaultsBtn" class="ui-btn-primary px-3.5 py-2 font-mono text-xs">Reset Settings to Defaults</button>
            <button type="button" id="setResetProgressBtn" class="ui-btn px-3.5 py-2 font-mono text-xs text-lab-rose">Clear Course Progress</button>
          </div>
        </div>
      `;
      document.getElementById('setExportBtn').addEventListener('click', () => {
        if (bridge && bridge.downloadFile) {
          bridge.downloadFile('quadruped_lab_settings.json', JSON.stringify(settings, null, 2));
        }
      });
      document.getElementById('setResetDefaultsBtn').addEventListener('click', () => {
        resetSettings();
        if (bridge) bridge.showToast('Settings restored to defaults');
      });
      document.getElementById('setResetProgressBtn').addEventListener('click', () => {
        try { localStorage.removeItem('quadruped_lab_v6_state'); } catch (_) {}
        if (bridge) bridge.showToast('Course progress cleared — reload app to reset checklist');
      });
      return;
    }

    // Default subTab: 'display'
    body.innerHTML = `
      <div class="space-y-4">
        <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-base text-white">Display, Window Scaling &amp; Layout</h2>
            <p class="text-xs text-lab-muted">Control automatic window-proportional UI zoom, fluid container width, sidebar sizing, and 3D render quality.</p>
          </div>
          <span id="setLiveZoomOut" class="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-[#121926] border border-lab-border text-lab-accent">Current Zoom: ${curZoomPct}%</span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-4">
            <div class="font-mono text-[11px] uppercase text-lab-accent font-semibold">Window Scaling</div>

            <label class="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div class="text-xs font-semibold text-white">Auto-Scale UI with Window Size</div>
                <div class="text-[11px] text-lab-muted">Proportionally scales interface zoom as you resize the window</div>
              </div>
              <input id="setAutoScale" type="checkbox" ${settings.autoScaleWindow ? 'checked' : ''} class="w-4 h-4 accent-sky-400" />
            </label>

            <label class="block space-y-1.5">
              <div class="flex justify-between font-mono text-xs">
                <span class="text-lab-muted">UI Scale Multiplier</span>
                <span id="setUiScaleVal" class="text-white">${settings.uiScalePct}%</span>
              </div>
              <div class="flex items-center gap-2">
                <input id="setUiScale" type="range" min="75" max="135" step="5" value="${settings.uiScalePct}" class="flex-1" />
                <button type="button" id="setResetScaleBtn" class="ui-btn px-2 py-1 font-mono text-[10px]">100%</button>
              </div>
            </label>

            <label class="flex items-center justify-between gap-3 cursor-pointer pt-1 border-t border-lab-border">
              <div>
                <div class="text-xs font-semibold text-white">Full-Width Fluid Workspace</div>
                <div class="text-[11px] text-lab-muted">Stretch Learn, Hardware &amp; Wokwi views across wide windows</div>
              </div>
              <input id="setFluidLayout" type="checkbox" ${settings.fluidLayout ? 'checked' : ''} class="w-4 h-4 accent-sky-400" />
            </label>
          </div>

          <div class="rounded-xl bg-[#0c111a] border border-lab-border p-4 space-y-4">
            <div class="font-mono text-[11px] uppercase text-lab-accent font-semibold">Sidebar &amp; 3D Studio</div>

            <label class="block space-y-1.5">
              <div class="flex justify-between font-mono text-xs">
                <span class="text-lab-muted">Sidebar Width</span>
                <span id="setSidebarWVal" class="text-white">${settings.sidebarWidthPx} px</span>
              </div>
              <input id="setSidebarWidth" type="range" min="190" max="300" step="10" value="${settings.sidebarWidthPx}" class="w-full" />
            </label>

            <label class="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div class="text-xs font-semibold text-white">Auto-Collapse Sidebar on Narrow Windows</div>
                <div class="text-[11px] text-lab-muted">Automatically hides sidebar below 1024px width</div>
              </div>
              <input id="setAutoCollapse" type="checkbox" ${settings.autoCollapseSidebar ? 'checked' : ''} class="w-4 h-4 accent-sky-400" />
            </label>

            <div class="space-y-1.5 pt-1 border-t border-lab-border">
              <span class="font-mono text-[11px] text-lab-muted">3D Render Pixel Ratio Cap</span>
              <div class="grid grid-cols-3 gap-1.5">
                ${[
                  { v: 1, lbl: '1× Fast' },
                  { v: 1.5, lbl: '1.5× Balanced' },
                  { v: 2, lbl: '2× Crisp' }
                ].map(d => `
                  <button type="button" data-set-dpr="${d.v}" class="ui-btn py-1.5 font-mono text-[11px] ${Number(settings.renderDpr) === d.v ? 'ui-btn-active' : ''}">${d.lbl}</button>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const refreshZoomLabel = () => {
      const zLbl = document.getElementById('setLiveZoomOut');
      if (zLbl) {
        const z = (desktop && desktop.getZoomFactor) ? desktop.getZoomFactor() : 1;
        zLbl.textContent = `Current Zoom: ${Math.round(z * 100)}%`;
      }
    };

    document.getElementById('setAutoScale').addEventListener('change', e => {
      updateSettings({ autoScaleWindow: e.target.checked });
      refreshZoomLabel();
    });
    document.getElementById('setUiScale').addEventListener('input', e => {
      const v = Number(e.target.value);
      document.getElementById('setUiScaleVal').textContent = `${v}%`;
      updateSettings({ uiScalePct: v });
      refreshZoomLabel();
    });
    document.getElementById('setResetScaleBtn').addEventListener('click', () => {
      document.getElementById('setUiScale').value = '100';
      document.getElementById('setUiScaleVal').textContent = '100%';
      updateSettings({ uiScalePct: 100 });
      refreshZoomLabel();
    });
    document.getElementById('setFluidLayout').addEventListener('change', e => {
      updateSettings({ fluidLayout: e.target.checked });
    });
    document.getElementById('setSidebarWidth').addEventListener('input', e => {
      const v = Number(e.target.value);
      document.getElementById('setSidebarWVal').textContent = `${v} px`;
      updateSettings({ sidebarWidthPx: v });
    });
    document.getElementById('setAutoCollapse').addEventListener('change', e => {
      updateSettings({ autoCollapseSidebar: e.target.checked });
    });
    body.querySelectorAll('[data-set-dpr]').forEach(btn => btn.addEventListener('click', () => {
      updateSettings({ renderDpr: Number(btn.dataset.setDpr) });
      renderSettingsView('display');
    }));
  }

  function setWorkspace(wsKey, subTabId) {
    if (!WORKSPACES[wsKey]) return;
    const prevWorkspace = currentWorkspace;
    currentWorkspace = wsKey;

    if (subTabId && WORKSPACES[wsKey].tabs.some(t => t.id === subTabId)) {
      currentSubTab[wsKey] = subTabId;
    }

    // Pause off-screen Learn RAF animations when leaving Learn
    const bridge = window.quadrupedAppBridge;
    if (prevWorkspace === 'learn' && wsKey !== 'learn' && bridge && typeof bridge.cleanupLabs === 'function') {
      bridge.cleanupLabs();
    }
    if (prevWorkspace === 'motion' && wsKey !== 'motion' && bridge && typeof bridge.closeToolbox === 'function') {
      bridge.closeToolbox();
    }

    // Highlight active rail icon
    document.querySelectorAll('#activityRail [data-workspace]').forEach(btn => {
      btn.classList.toggle('activity-btn-active', btn.dataset.workspace === wsKey);
    });

    // Update Context Sidebar slot
    sidebarTitleEl.textContent = WORKSPACES[wsKey].sidebarTitle;
    sidebarLearnSlot.classList.toggle('hidden', wsKey !== 'learn');
    sidebar3dSlot.classList.toggle('hidden', wsKey !== 'studio3d');
    sidebarNavSlot.classList.toggle('hidden', wsKey === 'learn' || wsKey === 'studio3d');
    if (wsKey !== 'learn' && wsKey !== 'studio3d') renderSidebarNavSlot(wsKey);

    // Toggle main viewport panes
    learnPane.classList.toggle('hidden', wsKey !== 'learn');
    studio3dPane.classList.toggle('hidden', wsKey !== 'studio3d');
    toolboxPane.classList.toggle('hidden', wsKey === 'learn' || wsKey === 'studio3d');
    renderSubTabBar(wsKey);

    // Cleanly dispose off-screen WebGL contexts / render workspace content
    if (wsKey === 'learn') {
      if (bridge) {
        if (window.quadrupedBenchUpgrades && window.quadrupedBenchUpgrades.disposeToolboxViews) {
          window.quadrupedBenchUpgrades.disposeToolboxViews('learn');
        }
        if (prevWorkspace !== 'learn') {
          bridge.initStageLab(bridge.getState().stage);
        }
      }
    } else if (wsKey === 'studio3d') {
      if (bridge && typeof bridge.renderToolboxTab === 'function') {
        bridge.renderToolboxTab('sandbox3d');
      }
    } else if (wsKey === 'library') {
      if (bridge && typeof bridge.renderToolboxTab === 'function') {
        bridge.renderToolboxTab('library');
      }
      renderLibraryView(currentSubTab.library);
    } else if (wsKey === 'settings') {
      if (window.quadrupedBenchUpgrades && window.quadrupedBenchUpgrades.disposeToolboxViews) {
        window.quadrupedBenchUpgrades.disposeToolboxViews('settings');
      }
      renderSettingsView(currentSubTab.settings);
    } else {
      const targetTab = currentSubTab[wsKey];
      if (bridge && typeof bridge.renderToolboxTab === 'function') {
        bridge.renderToolboxTab(targetTab);
      }
    }

    updateBreadcrumb();
    triggerResizeSync();
  }

  function navigateFromTool(tab) {
    if (tab === 'sandbox3d' || tab === 'wiring' || tab === 'walktest') {
      setWorkspace('studio3d');
      return;
    }
    if (['wokwi', 'pinout', 'tools', 'bom', 'power3d', 'trouble'].includes(tab)) {
      setWorkspace('hardware', tab);
      return;
    }
    if (['calib', 'selftest', 'poses'].includes(tab)) {
      setWorkspace('motion', tab);
      return;
    }
    if (['editor', 'serial'].includes(tab)) {
      setWorkspace('firmware', tab);
      return;
    }
    if (tab === 'library') {
      setWorkspace('library', 'all');
      return;
    }
    setWorkspace('learn');
  }

  // Activity Rail clicks
  document.querySelectorAll('#activityRail [data-workspace]').forEach(btn => {
    btn.addEventListener('click', () => setWorkspace(btn.dataset.workspace));
  });

  // Sidebar collapse buttons
  const toggleSidebar = () => {
    sidebarCollapsed = !sidebarCollapsed;
    applySidebarState();
  };
  document.getElementById('toggleSidebarBtn').addEventListener('click', toggleSidebar);
  document.getElementById('railToggleSidebarBtn').addEventListener('click', toggleSidebar);

  // Learn Quick Jump Links
  document.querySelectorAll('#learnJumpLinks [data-jump]').forEach(btn => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.jump;
      const mount = document.getElementById('stageMount');
      if (!mount) return;
      let target = mount;
      if (key === 'overview') target = mount.children[0] || mount;
      else if (key === 'build') target = mount.querySelector('details');
      else if (key === 'sim') target = mount.querySelector('.sim-canvas')?.closest('section');
      else if (key === 'lessons') target = mount.querySelector('.lesson-header')?.closest('section');
      else if (key === 'quiz') target = mount.querySelector('.quiz-opt')?.closest('section');
      else if (key === 'notebook') target = document.getElementById('stageNotes')?.closest('section');
      if (target && target.scrollIntoView) {
        if (key === 'build' && target.tagName === 'DETAILS') target.open = true;
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });

  // Top Command Bar Actions
  document.getElementById('studioHwStatusBtn').addEventListener('click', () => {
    setWorkspace('firmware', 'serial');
  });

  document.getElementById('studioGlobalEstopBtn').addEventListener('click', () => {
    if (window.quadrupedBenchUpgrades && typeof window.quadrupedBenchUpgrades.transmitDriveCmd === 'function') {
      window.quadrupedBenchUpgrades.transmitDriveCmd('ESTOP');
    } else if (window.quadrupedAppBridge) {
      window.quadrupedAppBridge.sendSerialLine('ESTOP');
      window.quadrupedAppBridge.showToast('EMERGENCY STOP SENT (ESTOP)!');
    }
    appendConsoleLine('TX !! ESTOP (Emergency Stop Triggered)', 'rose');
  });

  document.getElementById('studioQuickPopoutBtn').addEventListener('click', async () => {
    const dui = window.quadrupedDesktopUI;
    if (dui && dui.isVideoOpen && dui.isVideoOpen()) {
      await dui.popoutCurrentVideo();
      return;
    }
    if (dui && dui.isBrowserOpen && dui.isBrowserOpen()) {
      dui.toggleSplitView();
      return;
    }
    setWorkspace('hardware', 'pinout');
    const popBtn = document.getElementById('popoutPinoutBtn');
    if (popBtn) popBtn.click();
  });

  // Bottom Utility Drawer (28px Status Bar <-> Resizable Console)
  const bottomConsoleBody = document.getElementById('bottomConsoleBody');
  const bottomResizeHandle = document.getElementById('bottomDrawerResizeHandle');
  const toggleBottomBtn = document.getElementById('toggleBottomConsoleBtn');

  function setBottomConsole(open) {
    bottomOpen = Boolean(open);
    bottomConsoleBody.classList.toggle('hidden', !bottomOpen);
    bottomResizeHandle.classList.toggle('hidden', !bottomOpen);
    bottomConsoleBody.style.height = bottomHeightPx + 'px';
    toggleBottomBtn.textContent = bottomOpen ? 'Serial / OTA Console ▾' : 'Serial / OTA Console ▴';
    triggerResizeSync();
  }

  toggleBottomBtn.addEventListener('click', () => setBottomConsole(!bottomOpen));
  document.getElementById('bottomConsoleCollapseBtn').addEventListener('click', () => setBottomConsole(false));
  document.getElementById('bottomConsoleClearBtn').addEventListener('click', () => {
    document.getElementById('bottomConsoleLog').innerHTML = '';
  });

  bottomResizeHandle.addEventListener('mousedown', (downEvt) => {
    downEvt.preventDefault();
    const startY = downEvt.clientY;
    const startH = bottomHeightPx;
    const onMove = (moveEvt) => {
      bottomHeightPx = Math.min(420, Math.max(120, startH + (startY - moveEvt.clientY)));
      bottomConsoleBody.style.height = bottomHeightPx + 'px';
      triggerResizeSync();
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  // Project Folder Link in Status Bar
  async function syncFolderStatusLabel() {
    if (!desktop || typeof desktop.getProjectFolder !== 'function') return;
    const folder = await desktop.getProjectFolder();
    const lbl = document.getElementById('statusFolderLabel');
    if (lbl) lbl.textContent = folder ? folder.split(/[\\/]/).pop() : 'Not Linked';
  }
  syncFolderStatusLabel();

  document.getElementById('statusFolderBtn').addEventListener('click', async () => {
    if (!desktop || typeof desktop.pickProjectFolder !== 'function') return;
    const res = await desktop.pickProjectFolder();
    if (res && res.selected) {
      syncFolderStatusLabel();
      if (window.quadrupedAppBridge) window.quadrupedAppBridge.showToast('Linked folder: ' + res.folderPath);
    }
  });

  // Event Listeners for Status & Console Mirroring
  window.addEventListener('quadruped:stage-rendered', () => {
    if (currentWorkspace === 'learn') updateBreadcrumb();
  });
  window.addEventListener('quadruped:sandbox-mode', (e) => {
    if (e.detail && e.detail.mode) {
      current3dMode = e.detail.mode;
      if (currentWorkspace === 'studio3d') updateBreadcrumb();
    }
  });
  window.addEventListener('quadruped:usb-status', (e) => {
    usbConnected = Boolean(e.detail && e.detail.connected);
    updateHardwareTopBar();
  });
  window.addEventListener('quadruped:ws-status', (e) => {
    wsConnectedUrl = (e.detail && e.detail.connected) ? (e.detail.url || 'Wi-Fi') : '';
    updateHardwareTopBar();
  });
  window.addEventListener('quadruped:drive-state', (e) => {
    driveActive = Boolean(e.detail && e.detail.active);
    updateHardwareTopBar();
  });
  window.addEventListener('quadruped:telemetry-line', (e) => {
    if (e.detail && e.detail.line && e.detail.source !== 'sim-twin') {
      appendConsoleLine(e.detail.line, e.detail.source === 'usb' ? 'accent' : 'emerald');
    }
  });
  window.addEventListener('quadruped:console-log', (e) => {
    const lines = (e.detail && e.detail.lines) || [];
    lines.forEach(l => appendConsoleLine(l, l.startsWith('!!') ? 'rose' : l.startsWith('⚠') ? 'amber' : 'emerald'));
  });
  if (desktop && typeof desktop.onFlashOutput === 'function') {
    desktop.onFlashOutput(({ chunk }) => {
      if (chunk) appendConsoleLine(chunk.trimEnd(), 'accent');
    });
  }

  window.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const key = e.key;
    if (key >= '1' && key <= '7') {
      const order = ['learn', 'studio3d', 'hardware', 'motion', 'firmware', 'library', 'settings'];
      const ws = order[Number(key) - 1];
      if (ws) {
        e.preventDefault();
        setWorkspace(ws);
      }
      return;
    }
    if (key === '=' || key === '+') {
      e.preventDefault();
      updateSettings({ uiScalePct: Math.min(135, (Number(settings.uiScalePct) || 100) + 5) });
    } else if (key === '-') {
      e.preventDefault();
      updateSettings({ uiScalePct: Math.max(75, (Number(settings.uiScalePct) || 100) - 5) });
    } else if (key === '0') {
      e.preventDefault();
      updateSettings({ uiScalePct: 100 });
    }
  });

  window.addEventListener('resize', () => {
    applyResponsiveScale();
    if (settings.autoCollapseSidebar && window.innerWidth < 1024 && !sidebarCollapsed) {
      sidebarCollapsed = true;
      applySidebarState();
    }
  });

  applySidebarState();
  applySettings();
  updateBreadcrumb();
  updateHardwareTopBar();

  window.quadrupedStudioShell = {
    setWorkspace,
    navigateFromTool,
    getWorkspace: () => currentWorkspace,
    getSubTab: (ws) => currentSubTab[ws || currentWorkspace],
    toggleSidebar,
    openBottomConsole: () => setBottomConsole(true),
    setBottomConsole,
    appendConsoleLine,
    syncFolderStatusLabel,
    getSettings: () => ({ ...settings }),
    updateSettings,
    resetSettings,
    applyResponsiveScale
  };
})();
