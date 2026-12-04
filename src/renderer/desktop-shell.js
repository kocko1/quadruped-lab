(function () {
  'use strict';

  const desktop = window.quadrupedDesktop || null;
  if (desktop && desktop.platform) {
    document.body.classList.add('platform-' + desktop.platform);
  }

  let cachedCleanUa = '';
  const uaReady = desktop && typeof desktop.getWebviewUserAgent === 'function'
    ? desktop.getWebviewUserAgent().then(ua => { cachedCleanUa = ua || ''; return cachedCleanUa; }).catch(() => '')
    : Promise.resolve('');

  function notifyToast(msg, opts) {
    if (typeof window.quadrupedShowToast === 'function') {
      window.quadrupedShowToast(msg, opts);
      return;
    }
    if (window.quadrupedAppBridge && typeof window.quadrupedAppBridge.showToast === 'function') {
      window.quadrupedAppBridge.showToast(msg, opts);
      return;
    }
    const box = document.getElementById('toastBox');
    if (!box) return;
    const msgEl = document.getElementById('toastMsg') || box;
    msgEl.textContent = msg;
    box.classList.remove('hidden');
    clearTimeout(notifyToast._timer);
    notifyToast._timer = setTimeout(() => box.classList.add('hidden'), 2600);
  }

  async function copyString(text, label) {
    try {
      if (desktop && typeof desktop.copyText === 'function') {
        await desktop.copyText(text);
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      }
      notifyToast(label || 'URL copied to clipboard!', { type: 'success' });
    } catch {
      notifyToast('Copy failed.', { type: 'error' });
    }
  }

  function isHttpUrl(url) {
    return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
  }

  function isYouTubeUrl(url) {
    try {
      const host = new URL(url).hostname.toLowerCase();
      return (
        host === 'youtube.com' ||
        host.endsWith('.youtube.com') ||
        host === 'youtu.be' ||
        host.endsWith('.youtu.be') ||
        host === 'youtube-nocookie.com' ||
        host.endsWith('.youtube-nocookie.com')
      );
    } catch {
      return false;
    }
  }

  function triggerCanvasResync() {
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 220);
  }

  // Inject Desktop Overlays (Browser Drawer, Video Modal, Serial Port Picker)
  const overlayHost = document.createElement('div');
  overlayHost.id = 'desktopOverlayHost';
  overlayHost.innerHTML = `
    <!-- IN-APP BROWSER DRAWER -->
    <div id="inAppBrowserBackdrop" class="fixed inset-x-0 top-11 bottom-0 z-[75] hidden bg-black/65 backdrop-blur-[2px]"></div>
    <aside id="inAppBrowserDrawer" aria-label="In-App Resource Browser" class="fixed top-11 bottom-0 right-0 z-[80] hidden w-[min(780px,92vw)] bg-lab-bg border-l border-lab-border shadow-2xl flex flex-col">
      <div id="browserResizeHandle" title="Drag to resize" class="absolute inset-y-0 -left-1.5 w-3 cursor-ew-resize z-10 hover:bg-lab-accent/25 transition-colors"></div>

      <!-- Header -->
      <div class="px-3 py-2 bg-lab-surface border-b border-lab-border flex items-center gap-2 shrink-0">
        <div class="flex items-center gap-1">
          <button type="button" id="browserBackBtn" title="Back" disabled class="ui-btn px-2 py-1 text-xs font-mono disabled:opacity-40">←</button>
          <button type="button" id="browserFwdBtn" title="Forward" disabled class="ui-btn px-2 py-1 text-xs font-mono disabled:opacity-40">→</button>
          <button type="button" id="browserReloadBtn" title="Reload" class="ui-btn px-2 py-1 text-xs font-mono">↻</button>
        </div>
        <div class="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-lab-bg border border-lab-border">
          <span class="w-2 h-2 rounded-full bg-lab-accent shrink-0"></span>
          <input id="browserUrlBar" type="text" readonly value="" class="w-full bg-transparent text-[11px] font-mono text-lab-fg focus:outline-none truncate" />
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="browserCopyBtn" class="ui-btn px-2.5 py-1 text-[11px] font-mono">Copy URL</button>
          <button type="button" id="browserSplitBtn" title="Pin Side-by-Side (Split View)" class="ui-btn px-2.5 py-1 text-[11px] font-medium inline-flex items-center gap-1">
            <span>Split View</span>
          </button>
          <button type="button" id="browserCloseBtn" class="ui-btn px-2.5 py-1 text-[11px] font-mono text-lab-rose hover:border-lab-rose">ESC ✕</button>
        </div>
      </div>

      <!-- Subtle Loading Progress Bar -->
      <div id="browserProgressBar" class="lab-progress-bar h-[2px] w-full bg-lab-borderSoft overflow-hidden opacity-0 transition-opacity duration-200 shrink-0"></div>

      <!-- Webview Container -->
      <div id="browserWebviewSlot" class="flex-1 min-h-0 bg-lab-bg relative">
        <webview id="inAppBrowserWebview" class="lab-webview" partition="persist:quadruped-web" allowpopups></webview>
      </div>
    </aside>

    <!-- IN-APP YOUTUBE VIDEO PLAYER MODAL / PIP -->
    <div id="inAppVideoBackdrop" class="fixed inset-x-0 top-11 bottom-0 z-[82] hidden bg-black/75 backdrop-blur-sm"></div>
    <section id="inAppVideoModal" role="dialog" aria-label="In-App Video Player" class="fixed z-[85] hidden bg-lab-surface border border-lab-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      <!-- Header (Draggable in PiP mode) -->
      <div id="videoDragHeader" class="px-3 py-2 bg-lab-bg border-b border-lab-border flex items-center justify-between gap-2 shrink-0 select-none">
        <div class="flex items-center gap-1.5 min-w-0">
          <button type="button" id="videoBackBtn" title="Back" disabled class="ui-btn px-2 py-1 text-xs font-mono disabled:opacity-40">←</button>
          <button type="button" id="videoFwdBtn" title="Forward" disabled class="ui-btn px-2 py-1 text-xs font-mono disabled:opacity-40">→</button>
          <button type="button" id="videoReloadBtn" title="Reload" class="ui-btn px-2 py-1 text-xs font-mono">↻</button>
          <span class="w-2 h-2 rounded-full bg-lab-rose ml-1 shrink-0"></span>
          <span id="videoTitleLabel" class="text-xs font-semibold text-white truncate">In-App Video Player</span>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="videoCopyBtn" class="ui-btn px-2.5 py-1 text-[11px] font-mono">Copy URL</button>
          <button type="button" id="videoPipBtn" class="ui-btn px-2.5 py-1 text-[11px] font-medium text-lab-accent">Mini PiP</button>
          <button type="button" id="videoPopoutBtn" title="Open Always-on-Top Pop-Out Window" class="ui-btn px-2.5 py-1 text-[11px] font-medium text-lab-emerald">Pop Out ↗</button>
          <button type="button" id="videoCloseBtn" class="ui-btn px-2.5 py-1 text-[11px] font-mono text-lab-rose hover:border-lab-rose">ESC ✕</button>
        </div>
      </div>

      <!-- Subtle Loading Progress Bar -->
      <div id="videoProgressBar" class="lab-progress-bar h-[2px] w-full bg-lab-borderSoft overflow-hidden opacity-0 transition-opacity duration-200 shrink-0"></div>

      <!-- Video Webview Slot -->
      <div class="flex-1 min-h-0 bg-black relative">
        <webview id="inAppVideoWebview" class="lab-webview" partition="persist:quadruped-web" allowfullscreen allowpopups></webview>
      </div>

      <!-- Corner Resize Handle -->
      <div id="videoResizeHandle" title="Drag to resize" class="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-20 flex items-end justify-end p-0.5 text-lab-muted hover:text-lab-accent">
        <svg viewBox="0 0 12 12" class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M11 5L5 11M11 9L9 11"></path>
        </svg>
      </div>
    </section>

    <!-- IN-APP ESP32 SERIAL PORT PICKER MODAL -->
    <div id="serialPortModal" role="dialog" aria-label="Select ESP32 Serial Port" class="fixed inset-0 z-[95] hidden bg-black/80 backdrop-blur-sm p-4 flex items-center justify-center">
      <div class="w-full max-w-lg rounded-2xl bg-lab-surface border border-lab-border shadow-2xl overflow-hidden flex flex-col">
        <div class="px-5 py-3.5 bg-lab-bg border-b border-lab-border flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <span class="w-2.5 h-2.5 rounded-full bg-lab-accent shadow-[0_0_8px_rgba(56,189,248,0.8)]"></span>
            <div>
              <h2 class="font-bold text-sm text-white">Connect ESP32 USB Serial Port</h2>
              <p class="font-mono text-[10px] text-lab-muted">Web Serial · 115200 baud · CP2102 / CH340 / Native USB</p>
            </div>
          </div>
          <button type="button" id="serialCancelTopBtn" class="ui-btn px-2.5 py-1 font-mono text-xs">ESC ✕</button>
        </div>

        <div id="serialPortList" class="p-4 space-y-2.5 max-h-[55vh] overflow-y-auto"></div>

        <div class="px-5 py-3 bg-lab-inset border-t border-lab-border flex items-center justify-between gap-2">
          <span class="text-[11px] text-lab-muted">Select your board port to stream live servo &amp; IMU commands.</span>
          <button type="button" id="serialCancelBtn" class="ui-btn px-3 py-1.5 font-mono text-xs">Cancel</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlayHost);

  /* =========================================================================
     BROWSER DRAWER STATE & CONTROLS
  ========================================================================= */
  const browserBackdrop = document.getElementById('inAppBrowserBackdrop');
  const browserDrawer = document.getElementById('inAppBrowserDrawer');
  const browserWebview = document.getElementById('inAppBrowserWebview');
  const browserUrlBar = document.getElementById('browserUrlBar');
  const browserBackBtn = document.getElementById('browserBackBtn');
  const browserFwdBtn = document.getElementById('browserFwdBtn');
  const browserReloadBtn = document.getElementById('browserReloadBtn');
  const browserCopyBtn = document.getElementById('browserCopyBtn');
  const browserSplitBtn = document.getElementById('browserSplitBtn');
  const browserCloseBtn = document.getElementById('browserCloseBtn');
  const browserProgress = document.getElementById('browserProgressBar');
  const browserResizeHandle = document.getElementById('browserResizeHandle');

  let browserOpen = false;
  let browserSplitPinned = false;
  let browserWidthPx = Math.min(760, Math.max(440, Math.round(window.innerWidth * 0.46)));
  let browserCurrentUrl = '';

  function syncBrowserDrawerLayout() {
    const clampedWidth = Math.min(browserWidthPx, Math.max(320, Math.round(window.innerWidth * 0.92)));
    browserDrawer.style.width = clampedWidth + 'px';
    document.documentElement.style.setProperty('--split-browser-width', clampedWidth + 'px');
    const showBackdrop = browserOpen && !browserSplitPinned;
    browserBackdrop.classList.toggle('hidden', !showBackdrop);
    document.body.classList.toggle('split-browser-open', browserOpen && browserSplitPinned);
    browserSplitBtn.classList.toggle('ui-btn-active', browserSplitPinned);
    browserSplitBtn.textContent = browserSplitPinned ? 'Unpin Split' : 'Split View';
    triggerCanvasResync();
  }

  function updateBrowserNavButtons() {
    try {
      browserBackBtn.disabled = !browserWebview.canGoBack();
      browserFwdBtn.disabled = !browserWebview.canGoForward();
    } catch {
      browserBackBtn.disabled = true;
      browserFwdBtn.disabled = true;
    }
  }

  async function openBrowser(url) {
    if (!isHttpUrl(url)) return;
    await uaReady;
    if (cachedCleanUa && browserWebview.getAttribute('useragent') !== cachedCleanUa) {
      browserWebview.setAttribute('useragent', cachedCleanUa);
    }
    browserOpen = true;
    browserCurrentUrl = url;
    browserUrlBar.value = url;
    browserDrawer.classList.remove('hidden');
    syncBrowserDrawerLayout();
    browserProgress.classList.add('is-loading');
    browserWebview.src = url;
  }

  function closeBrowser() {
    if (!browserOpen) return;
    browserOpen = false;
    browserDrawer.classList.add('hidden');
    browserBackdrop.classList.add('hidden');
    document.body.classList.remove('split-browser-open');
    browserProgress.classList.remove('is-loading');
    try {
      browserWebview.src = 'about:blank';
    } catch {}
    triggerCanvasResync();
  }

  browserBackBtn.addEventListener('click', () => {
    try { if (browserWebview.canGoBack()) browserWebview.goBack(); } catch {}
  });
  browserFwdBtn.addEventListener('click', () => {
    try { if (browserWebview.canGoForward()) browserWebview.goForward(); } catch {}
  });
  browserReloadBtn.addEventListener('click', () => {
    try { browserWebview.reload(); } catch {}
  });
  browserCopyBtn.addEventListener('click', () => copyString(browserCurrentUrl || browserUrlBar.value));
  browserSplitBtn.addEventListener('click', () => {
    browserSplitPinned = !browserSplitPinned;
    syncBrowserDrawerLayout();
  });
  browserCloseBtn.addEventListener('click', closeBrowser);
  browserBackdrop.addEventListener('click', closeBrowser);

  browserWebview.addEventListener('did-start-loading', () => {
    browserProgress.classList.add('is-loading');
  });
  browserWebview.addEventListener('did-stop-loading', () => {
    browserProgress.classList.remove('is-loading');
    updateBrowserNavButtons();
  });
  browserWebview.addEventListener('did-navigate', (e) => {
    if (e.url && e.url !== 'about:blank') {
      browserCurrentUrl = e.url;
      browserUrlBar.value = e.url;
    }
    updateBrowserNavButtons();
  });
  browserWebview.addEventListener('did-navigate-in-page', (e) => {
    if (e.url && e.url !== 'about:blank') {
      browserCurrentUrl = e.url;
      browserUrlBar.value = e.url;
    }
    updateBrowserNavButtons();
  });

  // Left-edge drag resize for browser drawer
  browserResizeHandle.addEventListener('mousedown', (downEvt) => {
    downEvt.preventDefault();
    document.body.classList.add('is-dragging-overlay');
    const onMove = (moveEvt) => {
      const next = Math.min(Math.round(window.innerWidth * 0.82), Math.max(360, window.innerWidth - moveEvt.clientX));
      browserWidthPx = next;
      syncBrowserDrawerLayout();
    };
    const onUp = () => {
      document.body.classList.remove('is-dragging-overlay');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  /* =========================================================================
     YOUTUBE VIDEO MODAL / PIP CONTROLS
  ========================================================================= */
  const videoBackdrop = document.getElementById('inAppVideoBackdrop');
  const videoModal = document.getElementById('inAppVideoModal');
  const videoDragHeader = document.getElementById('videoDragHeader');
  const videoWebview = document.getElementById('inAppVideoWebview');
  const videoBackBtn = document.getElementById('videoBackBtn');
  const videoFwdBtn = document.getElementById('videoFwdBtn');
  const videoReloadBtn = document.getElementById('videoReloadBtn');
  const videoTitleLabel = document.getElementById('videoTitleLabel');
  const videoCopyBtn = document.getElementById('videoCopyBtn');
  const videoPipBtn = document.getElementById('videoPipBtn');
  const videoPopoutBtn = document.getElementById('videoPopoutBtn');
  const videoCloseBtn = document.getElementById('videoCloseBtn');
  const videoProgress = document.getElementById('videoProgressBar');
  const videoResizeHandle = document.getElementById('videoResizeHandle');

  let videoOpen = false;
  let videoMiniMode = false;
  let videoCurrentUrl = '';
  let videoBox = { width: 960, height: 600, left: null, top: null };
  let pipBox = { width: 480, height: 310, left: null, top: null };

  function clampVideoGeometry(box) {
    const maxW = Math.max(360, window.innerWidth - 24);
    const maxH = Math.max(240, window.innerHeight - 56);
    const w = Math.min(maxW, Math.max(340, box.width));
    const h = Math.min(maxH, Math.max(230, box.height));
    const left = box.left !== null
      ? Math.min(window.innerWidth - w - 12, Math.max(12, box.left))
      : Math.max(12, Math.round((window.innerWidth - w) / 2));
    const top = box.top !== null
      ? Math.min(window.innerHeight - h - 12, Math.max(44, box.top))
      : Math.max(48, Math.round((window.innerHeight - h) / 2));
    return { width: w, height: h, left, top };
  }

  function applyVideoLayout() {
    if (videoMiniMode) {
      if (pipBox.left === null || pipBox.top === null) {
        pipBox.left = Math.max(16, window.innerWidth - pipBox.width - 20);
        pipBox.top = Math.max(48, window.innerHeight - pipBox.height - 20);
      }
      const g = clampVideoGeometry(pipBox);
      pipBox = g;
      videoModal.style.width = g.width + 'px';
      videoModal.style.height = g.height + 'px';
      videoModal.style.left = g.left + 'px';
      videoModal.style.top = g.top + 'px';
      videoBackdrop.classList.add('hidden');
      videoDragHeader.classList.add('cursor-move');
      videoPipBtn.textContent = 'Expand';
      videoPipBtn.classList.add('ui-btn-active');
    } else {
      const targetW = Math.min(1040, Math.round(window.innerWidth * 0.88));
      const targetH = Math.min(680, Math.round(window.innerHeight * 0.78));
      if (videoBox.left === null) {
        videoBox.width = targetW;
        videoBox.height = targetH;
      }
      const g = clampVideoGeometry(videoBox);
      videoModal.style.width = g.width + 'px';
      videoModal.style.height = g.height + 'px';
      videoModal.style.left = g.left + 'px';
      videoModal.style.top = g.top + 'px';
      videoBackdrop.classList.toggle('hidden', !videoOpen);
      videoDragHeader.classList.add('cursor-move');
      videoPipBtn.textContent = 'Mini PiP';
      videoPipBtn.classList.remove('ui-btn-active');
    }
  }

  function updateVideoNavButtons() {
    try {
      videoBackBtn.disabled = !videoWebview.canGoBack();
      videoFwdBtn.disabled = !videoWebview.canGoForward();
    } catch {
      videoBackBtn.disabled = true;
      videoFwdBtn.disabled = true;
    }
  }

  async function openVideo(url, opts = {}) {
    if (!isHttpUrl(url)) return;
    await uaReady;
    if (cachedCleanUa && videoWebview.getAttribute('useragent') !== cachedCleanUa) {
      videoWebview.setAttribute('useragent', cachedCleanUa);
    }
    videoOpen = true;
    videoMiniMode = Boolean(opts.mini);
    videoCurrentUrl = url;
    videoTitleLabel.textContent = opts.title || 'YouTube Tutorial — Quadruped Lab';
    videoModal.classList.remove('hidden');
    applyVideoLayout();
    videoProgress.classList.add('is-loading');
    videoWebview.src = url;
  }

  function closeVideo() {
    if (!videoOpen) return;
    videoOpen = false;
    videoModal.classList.add('hidden');
    videoBackdrop.classList.add('hidden');
    videoProgress.classList.remove('is-loading');
    try {
      videoWebview.src = 'about:blank';
    } catch {}
  }

  videoBackBtn.addEventListener('click', () => {
    try { if (videoWebview.canGoBack()) videoWebview.goBack(); } catch {}
  });
  videoFwdBtn.addEventListener('click', () => {
    try { if (videoWebview.canGoForward()) videoWebview.goForward(); } catch {}
  });
  videoReloadBtn.addEventListener('click', () => {
    try { videoWebview.reload(); } catch {}
  });
  videoCopyBtn.addEventListener('click', () => copyString(videoCurrentUrl));
  videoPipBtn.addEventListener('click', () => {
    videoMiniMode = !videoMiniMode;
    applyVideoLayout();
  });
  videoPopoutBtn.addEventListener('click', async () => {
    const url = videoCurrentUrl;
    const title = videoTitleLabel.textContent || 'Quadruped Video';
    if (desktop && typeof desktop.openPopoutVideo === 'function' && url) {
      closeVideo();
      await desktop.openPopoutVideo(url, title);
    }
  });
  videoCloseBtn.addEventListener('click', closeVideo);
  videoBackdrop.addEventListener('click', closeVideo);

  videoWebview.addEventListener('did-start-loading', () => {
    videoProgress.classList.add('is-loading');
  });
  videoWebview.addEventListener('did-stop-loading', () => {
    videoProgress.classList.remove('is-loading');
    updateVideoNavButtons();
  });
  videoWebview.addEventListener('page-title-updated', (e) => {
    if (e.title && e.title !== 'about:blank') {
      videoTitleLabel.textContent = e.title.replace(/\s*-\s*YouTube$/i, '');
    }
  });
  videoWebview.addEventListener('did-navigate', (e) => {
    if (e.url && e.url !== 'about:blank') videoCurrentUrl = e.url;
    updateVideoNavButtons();
  });

  // Drag video player by header
  videoDragHeader.addEventListener('mousedown', (downEvt) => {
    if (downEvt.target.closest('button')) return;
    downEvt.preventDefault();
    document.body.classList.add('is-dragging-overlay');
    const rect = videoModal.getBoundingClientRect();
    const offsetX = downEvt.clientX - rect.left;
    const offsetY = downEvt.clientY - rect.top;

    const onMove = (moveEvt) => {
      const box = videoMiniMode ? pipBox : videoBox;
      box.width = rect.width;
      box.height = rect.height;
      box.left = moveEvt.clientX - offsetX;
      box.top = moveEvt.clientY - offsetY;
      applyVideoLayout();
    };
    const onUp = () => {
      document.body.classList.remove('is-dragging-overlay');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  // Resize video player by bottom-right corner
  videoResizeHandle.addEventListener('mousedown', (downEvt) => {
    downEvt.preventDefault();
    downEvt.stopPropagation();
    document.body.classList.add('is-dragging-overlay');
    const rect = videoModal.getBoundingClientRect();
    const startX = downEvt.clientX;
    const startY = downEvt.clientY;

    const onMove = (moveEvt) => {
      const box = videoMiniMode ? pipBox : videoBox;
      box.left = rect.left;
      box.top = rect.top;
      box.width = rect.width + (moveEvt.clientX - startX);
      box.height = rect.height + (moveEvt.clientY - startY);
      applyVideoLayout();
    };
    const onUp = () => {
      document.body.classList.remove('is-dragging-overlay');
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  /* =========================================================================
     ESP32 USB SERIAL PORT PICKER MODAL
  ========================================================================= */
  const serialModal = document.getElementById('serialPortModal');
  const serialPortListEl = document.getElementById('serialPortList');
  const serialCancelTopBtn = document.getElementById('serialCancelTopBtn');
  const serialCancelBtn = document.getElementById('serialCancelBtn');
  let serialOpen = false;

  function renderSerialPorts(ports) {
    if (!Array.isArray(ports) || ports.length === 0) {
      serialPortListEl.innerHTML = `
        <div class="rounded-xl bg-lab-inset border border-lab-border p-4 text-center space-y-2">
          <div class="font-mono text-xs text-lab-amber">No USB / COM serial ports detected</div>
          <p class="text-xs text-lab-muted leading-relaxed">
            Plug in your ESP32 with a data-capable USB cable (CP2102, CH340, or Native USB). Ports plugged in while this window is open will appear automatically.
          </p>
        </div>`;
      return;
    }

    serialPortListEl.innerHTML = ports.map((p, idx) => `
      <div class="p-3 rounded-xl bg-lab-inset border border-lab-border hover:border-lab-accent/60 transition flex items-center justify-between gap-3">
        <div class="min-w-0 space-y-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/40 text-lab-accent">${escapeHtml(p.portName)}</span>
            <span class="text-xs font-semibold text-white truncate">${escapeHtml(p.friendlyName)}</span>
          </div>
          <div class="font-mono text-[10px] text-lab-muted flex flex-wrap gap-2">
            ${p.chipHint ? `<span>${escapeHtml(p.chipHint)}</span>` : ''}
            ${p.vendorId ? `<span>VID:${escapeHtml(p.vendorId)}${p.productId ? ' PID:' + escapeHtml(p.productId) : ''}</span>` : ''}
          </div>
        </div>
        <button type="button" data-pick-port="${idx}" class="ui-btn-primary px-3 py-1.5 text-xs font-medium shrink-0">Connect</button>
      </div>
    `).join('');

    serialPortListEl.querySelectorAll('[data-pick-port]').forEach(btn => {
      btn.addEventListener('click', () => {
        const chosen = ports[Number(btn.dataset.pickPort)];
        closeSerialPicker(chosen ? chosen.portId : '');
      });
    });
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function openSerialPicker(ports) {
    serialOpen = true;
    renderSerialPorts(ports);
    serialModal.classList.remove('hidden');
  }

  function closeSerialPicker(selectedPortId) {
    if (!serialOpen) return;
    serialOpen = false;
    serialModal.classList.add('hidden');
    if (desktop && typeof desktop.selectSerialPort === 'function') {
      desktop.selectSerialPort(selectedPortId || '');
    }
  }

  serialCancelTopBtn.addEventListener('click', () => closeSerialPicker(''));
  serialCancelBtn.addEventListener('click', () => closeSerialPicker(''));
  serialModal.addEventListener('click', (e) => {
    if (e.target === serialModal) closeSerialPicker('');
  });

  if (desktop) {
    if (typeof desktop.onSerialPortRequest === 'function') {
      desktop.onSerialPortRequest((payload) => {
        openSerialPicker(payload && payload.ports ? payload.ports : []);
      });
    }
    if (typeof desktop.onSerialPortsUpdated === 'function') {
      desktop.onSerialPortsUpdated((payload) => {
        if (serialOpen) {
          renderSerialPorts(payload && payload.ports ? payload.ports : []);
        }
      });
    }
  }

  /* =========================================================================
     UNIFIED EXTERNAL LINK & WINDOW.OPEN INTERCEPTION
  ========================================================================= */
  function openInAppUrl(url, opts = {}) {
    if (!isHttpUrl(url)) return;
    if (isYouTubeUrl(url)) {
      openVideo(url, opts);
    } else {
      openBrowser(url);
    }
  }

  // Intercept every <a href="https://..."> click before browser navigation occurs
  document.addEventListener('click', (e) => {
    const anchor = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!anchor) return;
    const href = anchor.getAttribute('href') || anchor.href || '';
    if (!isHttpUrl(href)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const cardTitle = anchor.closest('.ui-card, div')?.querySelector('h3')?.textContent?.trim();
    openInAppUrl(href, { title: cardTitle });
  }, true);

  // Intercept any direct window.open() calls in renderer
  window.open = function (url, target) {
    if (isHttpUrl(url)) {
      openInAppUrl(url, { mini: target === 'QuadrupedVideoPopup' });
    }
    return { closed: false, focus() {}, close() {} };
  };

  if (desktop && typeof desktop.onOpenUrl === 'function') {
    desktop.onOpenUrl((payload) => {
      if (payload && payload.url) {
        openInAppUrl(payload.url, { mini: Boolean(payload.mini) });
      }
    });
  }

  // Handle ESC strictly for top-most overlay first
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (serialOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeSerialPicker('');
      return;
    }
    if (videoOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeVideo();
      return;
    }
    if (browserOpen) {
      e.preventDefault();
      e.stopImmediatePropagation();
      closeBrowser();
    }
  }, true);

  window.addEventListener('resize', () => {
    if (browserOpen) syncBrowserDrawerLayout();
    if (videoOpen) applyVideoLayout();
  });

  window.quadrupedDesktopUI = {
    openUrl: openInAppUrl,
    openVideo,
    openBrowser,
    closeBrowser,
    closeVideo,
    isBrowserOpen: () => browserOpen,
    isVideoOpen: () => videoOpen,
    popoutCurrentVideo: async () => {
      if (videoOpen && videoCurrentUrl && desktop && typeof desktop.openPopoutVideo === 'function') {
        const u = videoCurrentUrl;
        const t = videoTitleLabel.textContent || 'Quadruped Video';
        closeVideo();
        await desktop.openPopoutVideo(u, t);
        return true;
      }
      return false;
    },
    toggleSplitView: () => {
      browserSplitPinned = !browserSplitPinned;
      syncBrowserDrawerLayout();
    }
  };
})();
