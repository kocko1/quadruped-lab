const { contextBridge, ipcRenderer, webFrame } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('quadrupedDesktop', {
  platform: process.platform,
  onOpenUrl: (callback) => subscribe('desktop:open-url', callback),
  saveFile: (filename, content) => ipcRenderer.invoke('desktop:save-file', { filename, content }),
  copyText: (text) => ipcRenderer.invoke('desktop:copy-text', text),
  getWebviewUserAgent: () => ipcRenderer.invoke('desktop:get-webview-ua'),
  onSerialPortRequest: (callback) => subscribe('serial:select-port-request', callback),
  onSerialPortsUpdated: (callback) => subscribe('serial:ports-updated', callback),
  selectSerialPort: (portId) => ipcRenderer.send('serial:port-selected', portId || ''),

  // Hardware & Bench IPC
  pickProjectFolder: () => ipcRenderer.invoke('desktop:pick-project-folder'),
  getProjectFolder: () => ipcRenderer.invoke('desktop:get-project-folder'),
  syncToFolder: (filename, content) => ipcRenderer.invoke('desktop:sync-to-folder', { filename, content }),
  checkArduinoCli: () => ipcRenderer.invoke('desktop:check-arduino-cli'),
  flashEsp32: (opts) => ipcRenderer.invoke('desktop:flash-esp32', opts),
  discoverOtaDevices: () => ipcRenderer.invoke('desktop:discover-ota-devices'),
  flashEsp32Ota: (opts) => ipcRenderer.invoke('desktop:flash-esp32-ota', opts),
  onFlashOutput: (callback) => subscribe('flash:output', callback),
  onFlashProgress: (callback) => subscribe('flash:progress', callback),
  openPopoutVideo: (url, title) => ipcRenderer.invoke('desktop:open-popout-video', { url, title }),
  openPopoutPinout: (payload) => ipcRenderer.invoke('desktop:open-popout-pinout', payload),
  onPopoutPinoutData: (callback) => subscribe('popout:pinout-data', callback),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke('desktop:set-always-on-top', Boolean(flag)),
  setZoomFactor: (factor) => webFrame.setZoomFactor(Math.max(0.7, Math.min(1.5, Number(factor) || 1))),
  getZoomFactor: () => webFrame.getZoomFactor()
});
