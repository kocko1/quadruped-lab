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
    }
  };

  const MODE_LABELS = {
    frame: 'Mode A: Frame & Legs',
    layout: 'Mode B: Component Layout',
    wire: 'Mode C: 3D Pin-to-Pin Wiring',
    walk: 'Mode D: Live 3D Walk Test'
  };

  let currentWorkspace = 'learn';
  let currentSubTab = {
    hardware: 'pinout',
    motion: 'calib',
    firmware: 'editor',
    library: 'all'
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

  function applySidebarState() {
    if (!contextSidebar) return;
    contextSidebar.classList.toggle('hidden', sidebarCollapsed);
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
    if (['pinout', 'tools', 'bom', 'power3d', 'trouble'].includes(tab)) {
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

  window.addEventListener('resize', () => {
    if (window.innerWidth < 1024 && !sidebarCollapsed) {
      sidebarCollapsed = true;
      applySidebarState();
    }
  });

  applySidebarState();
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
    syncFolderStatusLabel
  };
})();
