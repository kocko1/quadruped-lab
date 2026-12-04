// Small canvas line plot shared by the Physics Bench views.
// history: [{ t, ... }]; series: [{ label, color, get(p), dash, width }]

export function drawPlot(canvas, history, windowS, series, opts) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr);
  if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (history.length < 2) return;
  const t1 = history[history.length - 1].t;
  const t0 = t1 - windowS;
  let lo = Infinity;
  let hi = -Infinity;
  series.forEach(s => history.forEach(p => {
    const v = s.get(p);
    if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }));
  if (!Number.isFinite(lo)) return;
  if (opts.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi - lo < (opts.minSpan || 1)) {
    const mid = (hi + lo) / 2;
    lo = mid - (opts.minSpan || 1) / 2;
    hi = mid + (opts.minSpan || 1) / 2;
  }
  const pad = (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const X = (t) => ((t - t0) / windowS) * w;
  const Y = (v) => h - ((v - lo) / (hi - lo)) * h;
  if (lo < 0 && hi > 0) {
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.beginPath();
    ctx.moveTo(0, Y(0));
    ctx.lineTo(w, Y(0));
    ctx.stroke();
  }
  series.forEach(s => {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width || 1.5;
    ctx.setLineDash(s.dash || []);
    ctx.beginPath();
    let started = false;
    history.forEach(p => {
      const v = s.get(p);
      if (!Number.isFinite(v)) return;
      if (!started) { ctx.moveTo(X(p.t), Y(v)); started = true; } else ctx.lineTo(X(p.t), Y(v));
    });
    ctx.stroke();
  });
  ctx.setLineDash([]);
  ctx.font = '10px "JetBrains Mono", monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(opts.title, 6, 12);
  ctx.fillText(`${hi.toFixed(opts.digits ?? 1)}`, w - 44, 12);
  ctx.fillText(`${lo.toFixed(opts.digits ?? 1)}`, w - 44, h - 4);
  let lx = 6;
  series.forEach(s => {
    if (!s.label) return;
    ctx.fillStyle = s.color;
    ctx.fillText(s.label, lx, h - 4);
    lx += ctx.measureText(s.label).width + 10;
  });
}

export function esc(s) {
  return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
