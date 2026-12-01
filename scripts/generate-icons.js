const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');

const ROOT = path.resolve(__dirname, '..');
const ICON_DIR = path.join(ROOT, 'build', 'icons');
fs.mkdirSync(ICON_DIR, { recursive: true });

// Custom Quadruped Lab vector icon (#090d14 bg, #0f172a plate, #38bdf8 quadruped silhouette)
const SVG_SOURCE = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#090d14"/>
    </linearGradient>
    <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </linearGradient>
  </defs>
  <rect x="24" y="24" width="464" height="464" rx="108" fill="url(#bgGrad)" stroke="#1e293b" stroke-width="14"/>
  <rect x="64" y="64" width="384" height="384" rx="76" fill="#0f172a" stroke="#162033" stroke-width="6"/>
  <!-- Subtle grid lines -->
  <path d="M128 96v320M256 96v320M384 96v320M96 192h320M96 320h320" stroke="#1e293b" stroke-width="2" opacity="0.55"/>
  <!-- Chassis body -->
  <rect x="128" y="168" width="256" height="96" rx="28" fill="#131b2b" stroke="url(#accentGrad)" stroke-width="18"/>
  <!-- Sensor head / Lidar eye -->
  <circle cx="332" cy="216" r="18" fill="#38bdf8"/>
  <circle cx="332" cy="216" r="8" fill="#090d14"/>
  <rect x="166" y="202" width="96" height="28" rx="14" fill="#1e293b"/>
  <circle cx="186" cy="216" r="7" fill="#34d399"/>
  <circle cx="214" cy="216" r="7" fill="#fbbf24"/>
  <circle cx="242" cy="216" r="7" fill="#38bdf8"/>
  <!-- 4 Articulated Legs -->
  <path d="M164 264 L132 346 L114 396" fill="none" stroke="#38bdf8" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M214 264 L204 344 L196 396" fill="none" stroke="#0284c7" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M298 264 L308 344 L316 396" fill="none" stroke="#0284c7" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M348 264 L380 346 L398 396" fill="none" stroke="#38bdf8" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
  <!-- Joint pins -->
  <circle cx="164" cy="264" r="12" fill="#e2e8f0"/>
  <circle cx="132" cy="346" r="10" fill="#34d399"/>
  <circle cx="348" cy="264" r="12" fill="#e2e8f0"/>
  <circle cx="380" cy="346" r="10" fill="#34d399"/>
</svg>`;

function renderPng(svg, width) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width }
  });
  return resvg.render().asPng();
}

function buildIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, buffer } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); // width (0 = 256)
    entry.writeUInt8(size >= 256 ? 0 : size, 1); // height (0 = 256)
    entry.writeUInt8(0, 2); // color palette
    entry.writeUInt8(0, 3); // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(buffer.length, 8); // image size
    entry.writeUInt32LE(offset, 12); // image offset
    dirEntries.push(entry);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngBuffersWithSizes.map(x => x.buffer)]);
}

function main() {
  const svgPath = path.join(ICON_DIR, 'icon.svg');
  fs.writeFileSync(svgPath, SVG_SOURCE, 'utf8');

  const png512 = renderPng(SVG_SOURCE, 512);
  fs.writeFileSync(path.join(ICON_DIR, 'icon.png'), png512);

  const icoSizes = [256, 64, 48, 32, 16];
  const frames = icoSizes.map(size => ({
    size,
    buffer: renderPng(SVG_SOURCE, size)
  }));
  const icoBuffer = buildIco(frames);
  fs.writeFileSync(path.join(ICON_DIR, 'icon.ico'), icoBuffer);

  console.log('Generated icons in build/icons/: icon.svg, icon.png (512x512), icon.ico (multi-frame)');
}

main();
