// Loads MuJoCo in the app. mujoco.wasm sits next to the bundles in vendor/. The app runs
// from file://, where fetch may refuse, so fall back to XHR, then hand the bytes to the loader.
import { initMujoco } from './sandbox3d-mujoco-robot.js';

function loadWasmBinary(url) {
  const viaXhr = () => new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('GET', url);
    x.responseType = 'arraybuffer';
    x.onload = () => ((x.status === 200 || x.status === 0) && x.response ? resolve(x.response) : reject(new Error('Could not load ' + url)));
    x.onerror = () => reject(new Error('Could not load ' + url));
    x.send();
  });
  return fetch(url).then(r => (r.ok ? r.arrayBuffer() : viaXhr())).catch(viaXhr);
}

let wasmReady = null;
export function loadMujocoInPage() {
  if (!wasmReady) {
    const url = new URL('vendor/mujoco.wasm', document.baseURI).href;
    wasmReady = loadWasmBinary(url)
      .then(bin => initMujoco({ wasmBinary: bin, locateFile: () => url }))
      .catch((err) => {
        wasmReady = null;
        throw err;
      });
  }
  return wasmReady;
}
