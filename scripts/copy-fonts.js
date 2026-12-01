const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FONTS_OUT_DIR = path.join(ROOT, 'src', 'renderer', 'fonts');
const interSrcDir = path.join(ROOT, 'node_modules', '@fontsource', 'inter', 'files');
const monoSrcDir = path.join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files');

fs.mkdirSync(FONTS_OUT_DIR, { recursive: true });

let count = 0;
for (const w of ['400', '500', '600', '700']) {
  for (const subset of ['latin', 'latin-ext']) {
    for (const [dir, file] of [
      [interSrcDir, `inter-${subset}-${w}-normal.woff2`],
      [monoSrcDir, `jetbrains-mono-${subset}-${w}-normal.woff2`]
    ]) {
      const src = path.join(dir, file);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(FONTS_OUT_DIR, file));
        count++;
      }
    }
  }
}

console.log(`Copied ${count} local font files -> src/renderer/fonts`);
