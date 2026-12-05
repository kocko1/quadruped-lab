// Runs Arduino-style C++ in the simulators. A small translator turns the plain subset the control
// loops use (functions, numbers, bools, one-dimensional arrays, #define, if/for/while/switch) into
// JavaScript. Structs, classes, pointers, references, lambdas and 2D arrays are not supported.

const C_TYPES = '(?:void|float|double|int|long|short|bool|boolean|byte|char|unsigned\\s+int|unsigned\\s+long|unsigned\\s+char|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|size_t)';
const LOOP_LIMIT = 2000000;   // loop iterations allowed per call before the code counts as stuck

// Reads from `i` up to the `;` that ends the statement, skipping brackets. Returns the end index.
function statementEnd(code, i) {
  let depth = 0;
  for (; i < code.length; i++) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (depth === 0) return -1;
      depth--;
    } else if (ch === ';' && depth === 0) return i;
  }
  return -1;
}

function splitTopLevel(text, sep) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    else if (ch === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

// "a[4] = {1, 2}", "b[N]", "c = 3", "d" -> JS declarators. Globals and locals start at 0, like C globals.
function convertDeclarator(d) {
  const m = d.match(/^\s*[*&]*\s*([A-Za-z_]\w*)\s*((?:\[[^\]]*\]\s*)*)(?:=\s*([\s\S]*))?$/);
  if (!m) throw new Error(`cannot read the declaration "${d.trim()}"`);
  const [, name, dims, init] = m;
  const sizes = [...dims.matchAll(/\[([^\]]*)\]/g)].map(x => x[1].trim());
  if (sizes.length > 1) throw new Error(`"${name}" is a 2D array: use a flat one, e.g. ${name}[rows * cols]`);
  if (sizes.length === 1) {
    if (init !== undefined) {
      const body = init.trim().replace(/^\{/, '').replace(/\}$/, '');
      const n = sizes[0] ? `(${sizes[0]})` : null;
      return n ? `${name} = __arr(${n}, [${body}])` : `${name} = [${body}]`;
    }
    return `${name} = new Array(${sizes[0] || 0}).fill(0)`;
  }
  return init !== undefined ? `${name} = ${init.trim()}` : `${name} = 0`;
}

const lineCount = (s) => s.split('\n').length - 1;

export function transpileCppToJs(source) {
  let code = String(source || '');
  const strings = [];
  // Strings and comments in one pass, so an apostrophe in a comment ("car's") is not read as a char
  code = code.replace(/R"(\w*)\(([\s\S]*?)\)\1"|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, tag, raw) => {
    if (m.startsWith('/')) return m.startsWith('/*') ? m.replace(/[^\n]/g, '') : '';
    strings.push(raw !== undefined ? JSON.stringify(raw) : m);
    return `__STR_LIT_${strings.length - 1}__`;
  });
  code = code.replace(/^\s*#\s*define\s+([A-Za-z_]\w*)\s+(.+)$/gm, 'const $1 = ($2);');
  code = code.replace(/^\s*#.*$/gm, '');
  if (/\b(?:struct|class|enum|template|namespace)\b/.test(code)) {
    const kw = code.match(/\b(struct|class|enum|template|namespace)\b/)[1];
    throw new Error(`"${kw}" is not supported in the simulator: use plain variables and const ints`);
  }
  code = code.replace(/(\d)'(?=\d)/g, '$1');   // digit separators
  code = code.replace(/\b(\d+\.\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|\d+[eE][-+]?\d+)[fF]\b/g, '$1');
  code = code.replace(/\b(0[xX][0-9a-fA-F]+|\d+)[uU]?[lL]{0,2}\b/g, '$1');
  // Functions: "float name(float a, int b[]) {" -> "function name(a, b) {"
  const fnRe = new RegExp(`\\b(?:static\\s+|inline\\s+)*(?:const\\s+)?${C_TYPES}\\s*[*&]?\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)\\s*(?:const\\s*)?\\{`, 'g');
  code = code.replace(fnRe, (_, fnName, params) => {
    const names = params.split(',').map(p => p.trim()).filter(p => p && p !== 'void').map((p) => {
      if (/&/.test(p)) throw new Error(`${fnName}(): reference parameters (${p}) are not supported; return the value or use a global`);
      const m = p.match(/([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*(?:=.*)?$/);
      return m ? m[1] : p;
    });
    return `function ${fnName}(${names.join(', ')}) {` + '\n'.repeat(lineCount(params));   // keep line numbers
  });
  const proto = new RegExp(`\\b(?:static\\s+|inline\\s+)*(?:const\\s+)?${C_TYPES}\\s*[*&]?\\s+[A-Za-z_]\\w*\\s*\\([^)]*\\)\\s*;`, 'g');
  code = code.replace(proto, '');   // forward declarations
  // Casts: (int)x, (float)(a + b). The value keeps its fraction; floorf() where truncation matters.
  code = code.replace(new RegExp(`\\(\\s*(?:const\\s+)?${C_TYPES}\\s*\\)`, 'g'), '');
  code = code.replace(/\b(?:static_cast|reinterpret_cast)\s*<[^>]*>/g, '');

  // Declarations: "static const float a = 1, b[3] = {1, 2, 3}, c;" -> "let a = 1, b = [...], c = 0;"
  const declRe = new RegExp(`\\b(?:(?:static|const|constexpr|volatile|unsigned|signed)\\s+)*${C_TYPES}\\s*[*&]?\\s*(?=[A-Za-z_*&])`, 'g');
  let out = '';
  let last = 0;
  let m;
  while ((m = declRe.exec(code))) {
    const end = statementEnd(code, m.index + m[0].length);
    if (end < 0) continue;
    const decl = code.slice(m.index + m[0].length, end);
    const conv = 'let ' + splitTopLevel(decl, ',').map(convertDeclarator).join(', ');
    const lost = lineCount(decl) - lineCount(conv);   // keep line numbers
    out += code.slice(last, m.index) + conv + '\n'.repeat(Math.max(0, lost));
    last = end;
    declRe.lastIndex = end;
  }
  code = out + code.slice(last);

  // Loop guard: a loop that never ends stops with an error instead of freezing the app
  code = code.replace(/\bwhile\s*\(/g, 'while (__guard() && ');
  code = code.replace(/\bfor\s*\(([^;]*);(\s*;)?/g, (_, init, empty) => (empty ? `for (${init}; __guard();` : `for (${init}; __guard() && `));

  code = code.replace(/__STR_LIT_(\d+)__/g, (_, i) => strings[Number(i)] || '""');
  return code;
}

// What translated code needs: array set-up, and the loop guard (a stuck loop throws within a
// moment; normal code resets the count long before it adds up)
export const CPP_HELPERS = `
  const __arr = (n, v) => { const a = new Array(n).fill(0); for (let i = 0; i < Math.min(n, v.length); i++) a[i] = v[i]; return a; };
  let __loops = 0, __loopT = Date.now();
  const __guard = () => {
    if (++__loops > ${LOOP_LIMIT}) {
      if (Date.now() - __loopT < 2000) throw new Error('a loop ran ${LOOP_LIMIT} times without stopping: it never ends?');
      __loops = 0; __loopT = Date.now();
    }
    return true;
  };
`;

// Arduino and math.h names the control loops use
export const CPP_PRELUDE = CPP_HELPERS + `
  const constrain = (x, a, b) => Math.max(a, Math.min(b, x));
  const map = (x, a, b, c, d) => c + (x - a) * (d - c) / (b - a);
  const fabs = Math.abs, fabsf = Math.abs, abs = Math.abs;
  const sin = Math.sin, sinf = Math.sin, cos = Math.cos, cosf = Math.cos, tan = Math.tan, tanf = Math.tan;
  const asin = Math.asin, asinf = Math.asin, acos = Math.acos, acosf = Math.acos, atan = Math.atan, atanf = Math.atan;
  const atan2 = Math.atan2, atan2f = Math.atan2, sqrt = Math.sqrt, sqrtf = Math.sqrt, pow = Math.pow, powf = Math.pow;
  const exp = Math.exp, expf = Math.exp, log = Math.log, logf = Math.log, hypot = Math.hypot, hypotf = Math.hypot;
  const min = Math.min, max = Math.max, fmin = Math.min, fminf = Math.min, fmax = Math.max, fmaxf = Math.max;
  const round = Math.round, roundf = Math.round, floor = Math.floor, floorf = Math.floor, ceil = Math.ceil, ceilf = Math.ceil;
  const isnan = Number.isNaN, isfinite = Number.isFinite;
  const PI = Math.PI, TWO_PI = Math.PI * 2, HALF_PI = Math.PI / 2, DEG_TO_RAD = Math.PI / 180, RAD_TO_DEG = 180 / Math.PI;
  const radians = (d) => d * DEG_TO_RAD, degrees = (r) => r * RAD_TO_DEG;
  const sq = (x) => x * x;
  let __simMs = 0;
  const millis = () => Math.round(__simMs);
  const micros = () => Math.round(__simMs * 1000);
  const __serialLogs = [];
  let __serialBuf = '';
  const __fmt = (v, d) => (typeof v === 'number' && d !== undefined ? v.toFixed(d) : String(v ?? ''));
  const __line = (s) => { __serialLogs.push(s); if (__serialLogs.length > 40) __serialLogs.shift(); };
  const Serial = {
    print(v, d) { __serialBuf += __fmt(v, d); if (__serialBuf.length > 240) __serialBuf = __serialBuf.slice(-240); },
    println(v, d) { __line(__serialBuf + (v === undefined ? '' : __fmt(v, d))); __serialBuf = ''; },
    printf(f, ...a) {
      let i = 0;
      const s = String(f).replace(/%[-+ 0#]*\\d*(?:\\.(\\d+))?[lh]*([dfsuxXc%])/g, (all, p, t) => {
        if (t === '%') return '%';
        const v = a[i++];
        if (t === 'f') return Number(v).toFixed(p === undefined ? 6 : Number(p));
        if (t === 'd' || t === 'u') return String(Math.trunc(Number(v)));
        if (t === 'x' || t === 'X') { const h = (Math.trunc(Number(v)) >>> 0).toString(16); return t === 'X' ? h.toUpperCase() : h; }
        return String(v);
      });
      const parts = (__serialBuf + s).split('\\n');
      __serialBuf = parts.pop();
      parts.forEach(__line);
    }
  };
`;

// A syntax error from new Function() has no line number. Find the first line that fails on its own
// with the same complaint (the translation keeps the source's line breaks).
function syntaxLine(js, err) {
  const lines = js.split('\n');
  if (/end of input/i.test(err.message)) return 'a { or ( is not closed. ';
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    try {
      new Function(`return () => { ${t.replace(/\{\s*$/, '{}').replace(/^\}\s*(else\b)?/, '')} };`);
    } catch (e) {
      if (e.message === err.message) return `line ${i + 1}: `;
    }
  }
  return '';
}

// The RC car's control loop (the CONTROL LOOP section of the car sketch), driven by the simulator.
// step() takes the same inputs as car-autopilot.js and returns the same shape, so the simulator can
// run either one.
export function compileCarController(source, env = {}) {
  let js;
  try {
    js = transpileCppToJs(source);
  } catch (err) {
    return { ok: false, error: `Translate: ${err.message}` };
  }
  const useL5 = env.useL5 !== false;
  const pre = `
    "use strict";
    ${CPP_PRELUDE}
    // The sketch's sensor readings and commands, filled in by the simulator before every step
    const G = 9.81, D2R = 0.0174533, TOF_RANGE_M = ${Number(env.tofRangeM) || 2}, L5_RANGE_M = ${Number(env.l5RangeM) || 4};
    const USE_L5 = ${useL5};
    let dist = [TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M, TOF_RANGE_M];
    let tofOk = [true, ${!useL5}, true, ${!useL5}];
    let tofFresh = false;
    let zones = new Array(64).fill(L5_RANGE_M);
    let l5Ok = USE_L5, zonesFresh = false;
    let imuOk = true, imuPitch = 0, imuRoll = 0, fFwd = 0, fUp = G, fRight = 0, yawRate = 0;
    let cmdThrottle = 0, cmdSteer = 0, cmdBrake = false, autopilot = false;
    let maxThrottle = 0.6, assist = true;
`;
  const post = `
    if (typeof controlStep !== 'function') throw new Error('no controlStep(float dt) function');
    const __v = (get, d) => { try { const x = get(); return x === undefined ? d : x; } catch (_) { return d; } };
    return {
      step(inp, dt) {
        const t = inp.tof, imu = inp.imu;
        for (let i = 0; i < 4; i++) dist[i] = t.dist[i];
        tofFresh = Boolean(t.fresh);
        if (t.zones) for (let k = 0; k < 64; k++) zones[k] = t.zones[k];
        zonesFresh = Boolean(t.zones && t.zonesFresh);
        imuPitch = imu.pitch; imuRoll = imu.roll; yawRate = imu.gyro.y;
        fFwd = imu.accel.x; fUp = imu.accel.y; fRight = imu.accel.z;
        autopilot = Boolean(inp.autopilot);
        assist = inp.assist !== false;
        cmdThrottle = Number(inp.throttle) || 0;
        cmdSteer = Number(inp.steer) || 0;
        cmdBrake = Boolean(inp.brake);
        maxThrottle = constrain(inp.maxThrottle ?? 0.6, 0.1, 1);
        __simMs += dt * 1000;
        __loops = 0; __loopT = Date.now();
        controlStep(dt);
        return {
          throttle: __v(() => outThrottle, 0),
          steer: __v(() => outSteer, 0),
          reverse: Boolean(__v(() => wantReverse, false)),
          modeId: __v(() => mode, 0),
          flags: {
            roll: imuRoll,
            rampAhead: __v(() => rampAhead, false), onRamp: __v(() => onRamp, false), downhill: __v(() => downhill, false),
            airborne: __v(() => airborne, false), crest: __v(() => crest, false), wheelie: __v(() => wheelie, false),
            rollGuard: __v(() => rollGuard, false), braking: __v(() => braking, false), steerLimited: __v(() => steerLimited, false),
            autoBrake: __v(() => autoBrake, false)
          },
          vEst: __v(() => vEst, 0),
          vFull: __v(() => vFull, 0),
          debug: { yaw: __v(() => yawH, 0), target: __v(() => target, 0), dir: __v(() => dir, 1), legs: __v(() => legs, 0), legM: 0, planned: __v(() => planned, 0) },
          view: USE_L5 && __v(() => haveView, false) ? {
            cols: [0, 1, 2, 3, 4, 5, 6, 7].map(j => ({ az: colAz[j], clear: colClear[j], low: Boolean(colLow[j]), foot: colFoot[j] })),
            pathC: __v(() => pathC, 4), ramp: Boolean(__v(() => viewRamp, false)), gapAz: __v(() => gapAz, 0)
          } : null
        };
      },
      serial() { return __serialLogs.slice(); }
    };
  `;
  const factory = pre + js + post;
  // new Function() puts two lines of its own before the body
  const preLines = pre.split('\n').length - 1 + 2;
  const jsLines = js.split('\n').length;
  const withLine = (err) => {
    const msg = err && err.message ? err.message : String(err);
    // the first stack frame inside the sketch's own code (a loop guard throws from the prelude)
    for (const m of String(err && err.stack || '').matchAll(/<anonymous>:(\d+):\d+/g)) {
      const line = Number(m[1]) - preLines;
      if (line >= 1 && line <= jsLines) return `line ${line}: ${msg}`;
    }
    return msg;
  };
  let make;
  try {
    make = new Function(factory);
  } catch (err) {
    const given = /Identifier '(\w+)' has already been declared/.exec(err.message);
    const hint = given && /^(G|D2R|TOF_RANGE_M|L5_RANGE_M|USE_L5|dist|tofOk|tofFresh|zones|l5Ok|zonesFresh|imuOk|imuPitch|imuRoll|fFwd|fUp|fRight|yawRate|cmdThrottle|cmdSteer|cmdBrake|autopilot|maxThrottle|assist)$/.test(given[1])
      ? ` (${given[1]} is already declared in the sketch above the control loop)` : '';
    return { ok: false, error: `Syntax: ${syntaxLine(js, err)}${err.message}${hint}`, js };
  }
  const instance = () => {
    const inst = make();
    return {
      step(inp, dt) {
        let out;
        try {
          out = inst.step(inp, dt);
        } catch (err) {
          throw new Error(withLine(err));
        }
        for (const k of ['throttle', 'steer', 'vEst']) {
          if (!Number.isFinite(out[k])) throw new Error(`${k === 'throttle' ? 'outThrottle' : k === 'steer' ? 'outSteer' : 'vEst'} became ${out[k]}`);
        }
        out.mode = ['manual', 'cruise', 'reverse', 'turn'][out.modeId] || 'cruise';
        return out;
      },
      serial: () => inst.serial()
    };
  };
  // Try it once on a still car, so a mistake shows now rather than in the middle of a run
  try {
    let probe;
    try {
      probe = instance();
    } catch (err) {
      throw new Error(withLine(err));
    }
    const inp = { tof: { dist: [2, 2, 2, 2], fresh: true, zones: new Array(64).fill(4), zonesFresh: true }, imu: { pitch: 0, roll: 0, gyro: { x: 0, y: 0, z: 0 }, accel: { x: 0, y: 9.81, z: 0 } }, autopilot: true, assist: true, throttle: 0, steer: 0, maxThrottle: 0.6 };
    for (let i = 0; i < 5; i++) probe.step(inp, 0.02);
    probe.step({ ...inp, autopilot: false, throttle: 0.5 }, 0.02);
  } catch (err) {
    return { ok: false, error: `Runtime: ${err.message}`, js };
  }
  return {
    ok: true,
    js,
    // A controller with the createCarBrain() shape: step(inp, dt), reset()
    create() {
      let inst = instance();
      return {
        step: (inp, dt) => inst.step(inp, dt),
        reset() { inst = instance(); },
        serial: () => inst.serial(),
        isCpp: true
      };
    }
  };
}

// Cuts the CONTROL LOOP section out of a whole car sketch, or null
export const CAR_CONTROL_BEGIN = '// ===== CONTROL LOOP =====';
export const CAR_CONTROL_END = '// ===== END OF CONTROL LOOP =====';
export function extractCarControl(sketch) {
  const s = String(sketch || '');
  const a = s.indexOf(CAR_CONTROL_BEGIN);
  const b = s.indexOf(CAR_CONTROL_END);
  if (a < 0 || b < a) return null;
  return s.slice(a, b + CAR_CONTROL_END.length) + '\n';
}
export function replaceCarControl(sketch, control) {
  const s = String(sketch || '');
  const a = s.indexOf(CAR_CONTROL_BEGIN);
  const b = s.indexOf(CAR_CONTROL_END);
  if (a < 0 || b < a) return null;
  const body = String(control).trim();
  return s.slice(0, a) + body + s.slice(b + CAR_CONTROL_END.length);
}
