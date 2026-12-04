const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');
const {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  screen,
  session
} = require('electron');

// Guarantee consistent userData path for localStorage & window state persistence
app.setName('QuadrupedLab');
app.setPath('userData', path.join(app.getPath('appData'), 'QuadrupedLab'));

const WEBVIEW_PARTITION = 'persist:quadruped-web';
const WINDOW_STATE_FILE = path.join(app.getPath('userData'), 'window-state.json');
const SETTINGS_FILE = path.join(app.getPath('userData'), 'settings.json');

let mainWindow = null;
let popoutVideoWindow = null;
let popoutPinoutWindow = null;
let pendingPinoutPayload = null;
let pendingSerialCallback = null;
let liveSerialPorts = [];

function getCleanDesktopUserAgent(rawUa) {
  return String(rawUa || '')
    .replace(/\sElectron\/[^\s]+/g, '')
    .replace(/\sQuadrupedLab\/[^\s]+/g, '')
    .trim();
}

function loadSettings() {
  try {
    if (!fs.existsSync(SETTINGS_FILE)) return {};
    return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) || {};
  } catch {
    return {};
  }
}

function saveSettings(next) {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(next, null, 2), 'utf8');
  } catch {
    // Ignore settings write failure
  }
}

function loadWindowState() {
  const defaults = { width: 1360, height: 880, isMaximized: false };
  try {
    if (!fs.existsSync(WINDOW_STATE_FILE)) return defaults;
    const parsed = JSON.parse(fs.readFileSync(WINDOW_STATE_FILE, 'utf8'));
    const width = Number.isFinite(parsed.width) ? Math.max(760, parsed.width) : defaults.width;
    const height = Number.isFinite(parsed.height) ? Math.max(560, parsed.height) : defaults.height;
    const state = {
      width,
      height,
      isMaximized: Boolean(parsed.isMaximized)
    };
    if (Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      const display = screen.getDisplayMatching({ x: parsed.x, y: parsed.y, width, height });
      const area = display.workArea;
      const inBounds =
        parsed.x >= area.x - 100 &&
        parsed.y >= area.y - 40 &&
        parsed.x < area.x + area.width - 100 &&
        parsed.y < area.y + area.height - 80;
      if (inBounds) {
        state.x = parsed.x;
        state.y = parsed.y;
      }
    }
    return state;
  } catch {
    return defaults;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const isMaximized = win.isMaximized();
    const bounds = isMaximized ? win.getNormalBounds() : win.getBounds();
    const payload = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      isMaximized
    };
    fs.mkdirSync(path.dirname(WINDOW_STATE_FILE), { recursive: true });
    fs.writeFileSync(WINDOW_STATE_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch {
    // Ignore disk write errors during shutdown
  }
}

function formatSerialPort(port) {
  const vid = port.vendorId ? String(port.vendorId).toUpperCase().padStart(4, '0') : '';
  const pid = port.productId ? String(port.productId).toUpperCase().padStart(4, '0') : '';

  let chipHint = '';
  if (vid === '10C4') chipHint = 'Silicon Labs CP210x (ESP32)';
  else if (vid === '1A86') chipHint = 'WCH CH340 / CH9102 (ESP32)';
  else if (vid === '303A') chipHint = 'Espressif Native USB (ESP32-S2/S3/C3)';
  else if (vid === '0403') chipHint = 'FTDI FT232R USB-UART';
  else if (vid === '2341') chipHint = 'Arduino / USB CDC';

  const portName = port.portName || port.deviceInstanceId || port.portId || 'Serial Port';
  const friendlyName = port.displayName || chipHint || portName;

  return {
    portId: port.portId,
    portName,
    displayName: port.displayName || '',
    friendlyName,
    chipHint,
    vendorId: vid,
    productId: pid,
    serialNumber: port.serialNumber || ''
  };
}

function resolvePendingSerial(portId) {
  if (typeof pendingSerialCallback !== 'function') return;
  const cb = pendingSerialCallback;
  pendingSerialCallback = null;
  try {
    cb(portId || '');
  } catch {
    // Callback already resolved or cancelled
  }
}

function configureWebviewSession(rawUa) {
  const cleanUa = getCleanDesktopUserAgent(rawUa);
  const webviewSession = session.fromPartition(WEBVIEW_PARTITION);
  webviewSession.setUserAgent(cleanUa);

  webviewSession.webRequest.onBeforeSendHeaders((details, callback) => {
    const headers = { ...details.requestHeaders };
    headers['User-Agent'] = cleanUa;
    callback({ requestHeaders: headers });
  });

  // Never allow external window spawning from webview contents
  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') {
      contents.setUserAgent(cleanUa);
      contents.setWindowOpenHandler(({ url }) => {
        if (/^https?:/i.test(url) && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('desktop:open-url', { url });
        }
        return { action: 'deny' };
      });
    }
  });

  return cleanUa;
}

function configureSerialPermissions() {
  const ses = session.defaultSession;

  ses.setPermissionCheckHandler((_webContents, permission) => {
    return (
      permission === 'serial' ||
      permission === 'clipboard-sanitized-write' ||
      permission === 'clipboard-read'
    );
  });

  ses.setDevicePermissionHandler((details) => {
    return details.deviceType === 'serial';
  });

  ses.on('select-serial-port', (event, portList, _webContents, callback) => {
    event.preventDefault();
    resolvePendingSerial('');
    pendingSerialCallback = callback;
    liveSerialPorts = Array.isArray(portList) ? portList : [];

    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('serial:select-port-request', {
        ports: liveSerialPorts.map(formatSerialPort)
      });
    } else {
      resolvePendingSerial('');
    }
  });

  ses.on('serial-port-added', (_event, port) => {
    if (!port) return;
    if (!liveSerialPorts.some(p => p.portId === port.portId)) {
      liveSerialPorts = [...liveSerialPorts, port];
    }
    if (pendingSerialCallback && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('serial:ports-updated', {
        ports: liveSerialPorts.map(formatSerialPort)
      });
    }
  });

  ses.on('serial-port-removed', (_event, port) => {
    if (!port) return;
    liveSerialPorts = liveSerialPorts.filter(p => p.portId !== port.portId);
    if (pendingSerialCallback && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('serial:ports-updated', {
        ports: liveSerialPorts.map(formatSerialPort)
      });
    }
  });
}

function getDialogFilters(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (ext === '.ino') {
    return [
      { name: 'Arduino Sketch', extensions: ['ino'] },
      { name: 'All Files', extensions: ['*'] }
    ];
  }
  if (ext === '.h' || ext === '.hpp') {
    return [
      { name: 'C/C++ Header', extensions: ['h', 'hpp'] },
      { name: 'All Files', extensions: ['*'] }
    ];
  }
  if (ext === '.json') {
    return [
      { name: 'JSON Backup', extensions: ['json'] },
      { name: 'All Files', extensions: ['*'] }
    ];
  }
  if (ext === '.csv') {
    return [
      { name: 'CSV Telemetry Log', extensions: ['csv'] },
      { name: 'All Files', extensions: ['*'] }
    ];
  }
  return [{ name: 'All Files', extensions: ['*'] }];
}

function getTitlebarOptions(isMac, isWin, height = 32, color = '#090d14') {
  if (isWin) {
    return {
      titleBarStyle: 'hidden',
      titleBarOverlay: {
        color,
        symbolColor: '#e2e8f0',
        height
      }
    };
  }
  if (isMac) {
    return { titleBarStyle: 'hiddenInset' };
  }
  return {};
}

function attachInAppLinkGuards(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url) && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:open-url', { url });
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (/^https?:/i.test(url)) {
      event.preventDefault();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('desktop:open-url', { url });
      }
    }
  });
}

function execAsync(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { windowsHide: true, timeout: 10000 }, (err, stdout, stderr) => {
      resolve({ err, stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

function spawnStreamed(cmd, args, onChunk) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { windowsHide: true });
    child.stdout.on('data', d => onChunk(d.toString(), 'stdout'));
    child.stderr.on('data', d => onChunk(d.toString(), 'stderr'));
    child.on('error', err => {
      onChunk(err.message + '\n', 'stderr');
      resolve({ code: -1, error: err });
    });
    child.on('close', code => resolve({ code: code ?? 0 }));
  });
}

function registerIpcHandlers(cleanUa) {
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';

  ipcMain.handle('desktop:get-webview-ua', () => cleanUa);

  ipcMain.handle('desktop:copy-text', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('desktop:save-file', async (_event, { filename, content }) => {
    const safeName = path.basename(filename || 'export.txt');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export File — Quadruped Lab',
      defaultPath: path.join(app.getPath('documents'), safeName),
      filters: getDialogFilters(safeName)
    });
    if (result.canceled || !result.filePath) {
      return { saved: false, cancelled: true };
    }
    await fs.promises.writeFile(result.filePath, String(content ?? ''), 'utf8');
    return { saved: true, filePath: result.filePath };
  });

  // Local Firmware Folder Sync
  ipcMain.handle('desktop:get-project-folder', () => {
    return loadSettings().projectFolder || '';
  });

  ipcMain.handle('desktop:pick-project-folder', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Link ESP32 Firmware Project Folder',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths || !res.filePaths[0]) {
      return { selected: false, folderPath: loadSettings().projectFolder || '' };
    }
    const folderPath = res.filePaths[0];
    const next = { ...loadSettings(), projectFolder: folderPath };
    saveSettings(next);
    return { selected: true, folderPath };
  });

  ipcMain.handle('desktop:sync-to-folder', async (_event, { filename, content }) => {
    const folder = loadSettings().projectFolder;
    if (!folder || !fs.existsSync(folder)) {
      return { synced: false, error: 'No project folder linked.' };
    }
    const safeName = path.basename(filename || 'export.txt');
    const targetPath = path.join(folder, safeName);
    await fs.promises.writeFile(targetPath, String(content ?? ''), 'utf8');
    return { synced: true, filePath: targetPath };
  });

  // One-Click ESP32 Flasher via arduino-cli
  ipcMain.handle('desktop:check-arduino-cli', async () => {
    const ver = await execAsync('arduino-cli', ['version']);
    if (ver.err && ver.err.code === 'ENOENT') {
      return { available: false, error: 'arduino-cli not found in PATH' };
    }
    if (ver.err) {
      return { available: false, error: ver.err.message };
    }
    let boards = [];
    const bl = await execAsync('arduino-cli', ['board', 'list', '--format', 'json']);
    if (!bl.err && bl.stdout) {
      try {
        const parsed = JSON.parse(bl.stdout);
        const list = Array.isArray(parsed) ? parsed : (parsed.detected_ports || []);
        boards = list.map(entry => ({
          address: entry.port ? entry.port.address : (entry.address || ''),
          protocol: entry.port ? entry.port.protocol : '',
          boardName: entry.matching_boards && entry.matching_boards[0] ? entry.matching_boards[0].name : ''
        })).filter(b => b.address);
      } catch {
        boards = [];
      }
    }
    return { available: true, version: ver.stdout.trim(), boards };
  });

  ipcMain.handle('desktop:flash-esp32', async (_event, { sketchName, code, port, fqbn }) => {
    const emit = (chunk, stream = 'stdout') => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('flash:output', { chunk, stream });
      }
    };
    const emitProgress = (pct, label) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('flash:progress', { pct, label });
      }
    };

    const safeSketch = path.basename(sketchName || 'quadruped_sketch.ino').replace(/\.ino$/i, '');
    const sketchDir = path.join(os.tmpdir(), 'quadruped-flash', safeSketch);
    fs.mkdirSync(sketchDir, { recursive: true });
    const inoPath = path.join(sketchDir, safeSketch + '.ino');
    await fs.promises.writeFile(inoPath, String(code || ''), 'utf8');

    const boardFqbn = fqbn || 'esp32:esp32:esp32';
    emitProgress(10, 'Compiling sketch...');
    emit(`$ arduino-cli compile --fqbn ${boardFqbn} "${sketchDir}"\n`, 'info');
    const compileRes = await spawnStreamed('arduino-cli', ['compile', '--fqbn', boardFqbn, sketchDir], emit);
    if (compileRes.code !== 0) {
      emitProgress(0, 'Compile failed');
      return { ok: false, stage: 'compile', code: compileRes.code };
    }

    emitProgress(50, 'Compile succeeded');
    if (!port) {
      emit('Compile succeeded. Select a COM/serial port to upload.\n', 'info');
      emitProgress(100, 'Verified');
      return { ok: true, stage: 'compile-only', code: 0 };
    }

    emitProgress(65, 'Uploading via USB Serial...');
    emit(`\n$ arduino-cli upload -p ${port} --fqbn ${boardFqbn} "${sketchDir}"\n`, 'info');
    const uploadRes = await spawnStreamed('arduino-cli', ['upload', '-p', port, '--fqbn', boardFqbn, sketchDir], (chunk, stream) => {
      emit(chunk, stream);
      const m = chunk.match(/(\d{1,3})\s*%/);
      if (m) emitProgress(Math.min(99, 50 + Math.round(Number(m[1]) * 0.5)), `Uploading ${m[1]}%`);
    });
    if (uploadRes.code === 0) emitProgress(100, 'USB Upload complete');
    return { ok: uploadRes.code === 0, stage: 'upload', code: uploadRes.code };
  });

  ipcMain.handle('desktop:discover-ota-devices', async () => {
    const ver = await execAsync('arduino-cli', ['version']);
    if (ver.err) {
      return { available: false, devices: [], error: ver.err.code === 'ENOENT' ? 'arduino-cli not found in PATH' : ver.err.message };
    }
    const bl = await execAsync('arduino-cli', ['board', 'list', '--format', 'json']);
    const devices = [];
    if (!bl.err && bl.stdout) {
      try {
        const parsed = JSON.parse(bl.stdout);
        const list = Array.isArray(parsed) ? parsed : (parsed.detected_ports || []);
        for (const entry of list) {
          const proto = entry.port ? entry.port.protocol : '';
          const addr = entry.port ? entry.port.address : '';
          if (addr && (proto === 'network' || /^\d+\.\d+\.\d+\.\d+$/.test(addr))) {
            devices.push({
              ip: addr,
              label: (entry.port && entry.port.label) || addr,
              protocol: proto
            });
          }
        }
      } catch {}
    }
    return { available: true, devices };
  });

  ipcMain.handle('desktop:flash-esp32-ota', async (_event, { sketchName, code, ip, password, fqbn }) => {
    const emit = (chunk, stream = 'stdout') => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('flash:output', { chunk, stream });
      }
    };
    const emitProgress = (pct, label) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('flash:progress', { pct, label });
      }
    };

    const targetIp = String(ip || '').trim();
    if (!targetIp) {
      emit('Error: Please enter an ESP32 IP address for Wi-Fi OTA upload.\n', 'stderr');
      return { ok: false, stage: 'validate', code: -1 };
    }

    const safeSketch = path.basename(sketchName || 'quadruped_sketch.ino').replace(/\.ino$/i, '');
    const sketchDir = path.join(os.tmpdir(), 'quadruped-flash', safeSketch);
    fs.mkdirSync(sketchDir, { recursive: true });
    await fs.promises.writeFile(path.join(sketchDir, safeSketch + '.ino'), String(code || ''), 'utf8');

    const boardFqbn = fqbn || 'esp32:esp32:esp32';
    emitProgress(10, 'Compiling firmware for Wi-Fi OTA...');
    emit(`$ arduino-cli compile --fqbn ${boardFqbn} "${sketchDir}"\n`, 'info');
    const compileRes = await spawnStreamed('arduino-cli', ['compile', '--fqbn', boardFqbn, sketchDir], emit);
    if (compileRes.code !== 0) {
      emitProgress(0, 'Compile failed');
      return { ok: false, stage: 'compile', code: compileRes.code };
    }

    emitProgress(50, `Connecting to ${targetIp} via OTA...`);
    const uploadArgs = ['upload', '--protocol', 'network', '-p', targetIp, '--fqbn', boardFqbn];
    if (password) {
      uploadArgs.push('--upload-field', `password=${password}`);
    }
    uploadArgs.push(sketchDir);

    emit(`\n$ arduino-cli ${uploadArgs.join(' ')}\n`, 'info');
    const uploadRes = await spawnStreamed('arduino-cli', uploadArgs, (chunk, stream) => {
      emit(chunk, stream);
      const m = chunk.match(/(\d{1,3})\s*%/);
      if (m) emitProgress(Math.min(99, 50 + Math.round(Number(m[1]) * 0.5)), `OTA Uploading ${m[1]}%`);
    });
    if (uploadRes.code === 0) emitProgress(100, 'Wi-Fi OTA Upload complete!');
    return { ok: uploadRes.code === 0, stage: 'ota-upload', code: uploadRes.code };
  });

  // Always-on-Top Pop-Out Windows
  ipcMain.handle('desktop:open-popout-video', async (_event, { url, title }) => {
    if (popoutVideoWindow && !popoutVideoWindow.isDestroyed()) {
      popoutVideoWindow.loadFile(path.join(__dirname, '../renderer/popout-video.html'), {
        query: { url: url || '', title: title || 'Quadruped Video' }
      });
      popoutVideoWindow.setAlwaysOnTop(true);
      popoutVideoWindow.focus();
      return { opened: true, alwaysOnTop: popoutVideoWindow.isAlwaysOnTop() };
    }

    popoutVideoWindow = new BrowserWindow({
      width: 540,
      height: 360,
      minWidth: 360,
      minHeight: 240,
      alwaysOnTop: true,
      backgroundColor: '#090d14',
      title: title || 'Quadruped Video — Bench Pop-Out',
      icon: path.join(__dirname, '../../build/icons/icon.png'),
      ...getTitlebarOptions(isMac, isWin),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: true,
        sandbox: false
      }
    });

    attachInAppLinkGuards(popoutVideoWindow);
    popoutVideoWindow.on('closed', () => {
      popoutVideoWindow = null;
    });

    await popoutVideoWindow.loadFile(path.join(__dirname, '../renderer/popout-video.html'), {
      query: { url: url || '', title: title || 'Quadruped Video' }
    });
    return { opened: true, alwaysOnTop: popoutVideoWindow.isAlwaysOnTop() };
  });

  ipcMain.handle('desktop:open-popout-pinout', async (_event, payload) => {
    pendingPinoutPayload = payload || {};
    if (popoutPinoutWindow && !popoutPinoutWindow.isDestroyed()) {
      popoutPinoutWindow.webContents.send('popout:pinout-data', pendingPinoutPayload);
      popoutPinoutWindow.setAlwaysOnTop(true);
      popoutPinoutWindow.focus();
      return { opened: true, alwaysOnTop: popoutPinoutWindow.isAlwaysOnTop() };
    }

    popoutPinoutWindow = new BrowserWindow({
      width: 720,
      height: 540,
      minWidth: 480,
      minHeight: 360,
      alwaysOnTop: true,
      backgroundColor: '#090d14',
      title: 'Pinout Schematic — Bench Pop-Out',
      icon: path.join(__dirname, '../../build/icons/icon.png'),
      ...getTitlebarOptions(isMac, isWin),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    });

    attachInAppLinkGuards(popoutPinoutWindow);
    popoutPinoutWindow.on('closed', () => {
      popoutPinoutWindow = null;
    });

    await popoutPinoutWindow.loadFile(path.join(__dirname, '../renderer/popout-pinout.html'));
    popoutPinoutWindow.webContents.send('popout:pinout-data', pendingPinoutPayload);
    return { opened: true, alwaysOnTop: popoutPinoutWindow.isAlwaysOnTop() };
  });

  ipcMain.handle('desktop:set-always-on-top', (event, flag) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return false;
    win.setAlwaysOnTop(Boolean(flag));
    return win.isAlwaysOnTop();
  });

  ipcMain.on('serial:port-selected', (_event, portId) => {
    resolvePendingSerial(portId || '');
  });
}

function createMainWindow() {
  const winState = loadWindowState();
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';

  const windowOptions = {
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: 640,
    minHeight: 480,
    resizable: true,
    thickFrame: true,
    backgroundColor: '#070a0f',
    title: 'Quadruped Lab — 12-DOF ESP32 Robotics Course',
    icon: path.join(__dirname, '../../build/icons/icon.png'),
    show: false,
    ...getTitlebarOptions(isMac, isWin, 44, '#0c111a'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      webviewTag: true,
      sandbox: false
    }
  };

  mainWindow = new BrowserWindow(windowOptions);

  if (winState.isMaximized) {
    mainWindow.maximize();
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  let saveTimer = null;
  const scheduleSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => saveWindowState(mainWindow), 250);
  };
  mainWindow.on('resize', scheduleSave);
  mainWindow.on('move', scheduleSave);
  mainWindow.on('close', () => {
    clearTimeout(saveTimer);
    saveWindowState(mainWindow);
    resolvePendingSerial('');
    if (popoutVideoWindow && !popoutVideoWindow.isDestroyed()) popoutVideoWindow.close();
    if (popoutPinoutWindow && !popoutPinoutWindow.isDestroyed()) popoutPinoutWindow.close();
  });

  attachInAppLinkGuards(mainWindow);
  mainWindow.loadFile(path.join(__dirname, '../renderer/launcher.html'));
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createMainWindow();
    const cleanUa = configureWebviewSession(mainWindow.webContents.getUserAgent());
    configureSerialPermissions();
    registerIpcHandlers(cleanUa);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
