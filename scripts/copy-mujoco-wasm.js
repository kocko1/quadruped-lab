// Copies the MuJoCo WebAssembly binary next to the Physics Bench bundle.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'node_modules', '@mujoco', 'mujoco', 'mujoco.wasm');
const outDir = path.join(__dirname, '..', 'src', 'renderer', 'vendor');
fs.mkdirSync(outDir, { recursive: true });
fs.copyFileSync(src, path.join(outDir, 'mujoco.wasm'));
console.log('Copied mujoco.wasm to src/renderer/vendor/');
