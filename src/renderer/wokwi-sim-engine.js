// Lightweight Arduino / ESP32 C++ transpiler and async simulation runner

class SimStopError extends Error {
  constructor() {
    super('Simulation stopped');
    this.isSimStop = true;
  }
}

export function transpileArduinoCpp(rawCode) {
  let code = String(rawCode || '');

  // Protect string literals from type/keyword rewrites
  const strings = [];
  code = code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) => {
    const idx = strings.length;
    strings.push(m);
    return `__STR_${idx}__`;
  });

  // Strip block and line comments safely after strings are masked
  code = code.replace(/\/\*[\s\S]*?\*\//g, ' ');
  code = code.replace(/\/\/[^\r\n]*/g, '');

  // Strip includes & pragmas
  code = code.replace(/^\s*#\s*(?:include|pragma)\b[^\r\n]*/gm, '');

  // Convert #define constants
  code = code.replace(/^\s*#\s*define\s+([A-Za-z_]\w*)\s+([^\r\n]+)/gm, 'const $1 = $2;');

  // Remove C++ struct/array-size brackets inside parameters or simple array initializers
  // Convert C++ array declarations like `int pins[] = {2, 4, 5};` -> `let pins = [2, 4, 5];`
  code = code.replace(
    /\b(?:const\s+)?(?:unsigned\s+|signed\s+)?(?:int8_t|uint8_t|int16_t|uint16_t|int32_t|uint32_t|int|float|double|long|bool|boolean|char|byte|String)\s+([A-Za-z_]\w*)\s*\[[^\]]*\]\s*=\s*\{([^}]*)\}\s*;/g,
    'let $1 = [$2];'
  );

  // Convert C++ object instantiations:
  // Adafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);
  // Adafruit_PWMServoDriver pwm(0x40);  or  Adafruit_PWMServoDriver pwm;
  // Servo s1; / MPU6050 mpu; / LiquidCrystal_I2C lcd(0x27,16,2); / DHT dht(2,DHT22);
  // Adafruit_NeoPixel strip(16,6,NEO_GRB+NEO_KHZ800); / Adafruit_SSD1306 oled(128,64,&Wire,-1); / Stepper st(200,8,9,10,11); / Keypad kp(...);
  code = code.replace(/\bAdafruit_NeoPixel::/g, 'Adafruit_NeoPixel.');
  code = code.replace(
    /\b(Adafruit_PWMServoDriver|Servo|MPU6050|LiquidCrystal_I2C|DHT|Adafruit_NeoPixel|Adafruit_SSD1306|Stepper|Keypad)\s+([A-Za-z_]\w*)\s*=\s*\1\s*\(([^)]*)\)\s*;/g,
    'let $2 = new $1($3);'
  );
  code = code.replace(
    /\b(Adafruit_PWMServoDriver|Servo|MPU6050|LiquidCrystal_I2C|DHT|Adafruit_NeoPixel|Adafruit_SSD1306|Stepper|Keypad)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*;/g,
    'let $2 = new $1($3);'
  );
  code = code.replace(
    /\b(Adafruit_PWMServoDriver|Servo|MPU6050|LiquidCrystal_I2C|DHT|Adafruit_NeoPixel|Adafruit_SSD1306|Stepper|Keypad)\s+([A-Za-z_]\w*)\s*;/g,
    'let $2 = new $1();'
  );

  // Strip C++ address-of operator on Wire / SPI pointers (e.g. `&Wire`)
  code = code.replace(/(^|[(\s,])&\s*(Wire\d*|SPI\d*)\b/gm, '$1$2');

  // Clean simple C-style casts like `(float)x` or `(int)(expr)`
  code = code.replace(/\(\s*(?:float|double|int|long|uint16_t|uint8_t|int16_t|bool)\s*\)/g, '');

  // Float literal suffixes like `90.0f` -> `90.0`
  code = code.replace(/(\d+(?:\.\d+)?)[fF]\b/g, '$1');

  const cppTypeRe = '(?:const\\s+|static\\s+|volatile\\s+|unsigned\\s+|signed\\s+)*(?:void|int8_t|uint8_t|int16_t|uint16_t|int32_t|uint32_t|size_t|int|float|double|long|short|bool|boolean|char|byte|String)';

  // Convert C++ function declarations
  const asyncFuncs = new Set(['setup', 'loop']);
  const fnRe = new RegExp(`(^|\\n|\\})\\s*${cppTypeRe}\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)\\s*\\{`, 'g');
  code = code.replace(fnRe, (_, prefix, fnName, params) => {
    const cleanParams = params
      .split(',')
      .map(p => p.trim())
      .filter(p => p && p !== 'void')
      .map(p => p.replace(new RegExp(`^${cppTypeRe}\\s*[*&]?\\s*`), '').replace(/\s*=.*$/, '').trim())
      .filter(Boolean)
      .join(', ');
    const kw = (fnName === 'setup' || fnName === 'loop') ? 'async function' : 'function';
    return `${prefix}\n${kw} ${fnName}(${cleanParams}) {`;
  });

  // Convert `const <type> x = ...;` -> `const x = ...;`
  code = code.replace(
    /\bconst\s+(?:unsigned\s+|signed\s+)?(?:int8_t|uint8_t|int16_t|uint16_t|int32_t|uint32_t|size_t|int|float|double|long|short|bool|boolean|char|byte|String)\s+/g,
    'const '
  );

  // Convert variable declarations `<type> x = ...;` or `<type> x;` -> `let x = ...;`
  code = code.replace(
    /\b(?:static\s+|volatile\s+)?(?:unsigned\s+|signed\s+)?(?:int8_t|uint8_t|int16_t|uint16_t|int32_t|uint32_t|size_t|int|float|double|long|short|bool|boolean|char|byte|String)\s+(?=[A-Za-z_]\w*)/g,
    'let '
  );

  // Convert delay calls
  code = code.replace(/\bdelay\s*\(/g, 'await __delay(');
  code = code.replace(/\bdelayMicroseconds\s*\(/g, 'await __delayUs(');

  // If any user helper function uses `await `, promote it to `async function` and await its calls
  const fnBodyMatches = [...code.matchAll(/function\s+([A-Za-z_]\w*)\s*\([^)]*\)\s*\{/g)];
  for (const m of fnBodyMatches) {
    const name = m[1];
    if (name === 'setup' || name === 'loop') continue;
    const startIdx = m.index + m[0].length;
    let depth = 1;
    let i = startIdx;
    while (i < code.length && depth > 0) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') depth--;
      i++;
    }
    const body = code.slice(startIdx, i);
    if (body.includes('await ')) {
      asyncFuncs.add(name);
    }
  }
  asyncFuncs.forEach(name => {
    if (name === 'setup' || name === 'loop') return;
    code = code.replace(new RegExp(`\\bfunction\\s+${name}\\b`, 'g'), `async function ${name}`);
    code = code.replace(new RegExp(`(?<!async function )\\b${name}\\s*\\(`, 'g'), `await ${name}(`);
  });

  // Guard loops with cooperative yield / stop check to prevent browser freeze on `while(true)`
  code = code.replace(/\b(while\s*\([^)]*\)\s*\{|for\s*\([^)]*\)\s*\{)/g, '$1 await __tick();');

  // Restore string literals
  code = code.replace(/__STR_(\d+)__/g, (_, i) => strings[Number(i)]);

  return `${code}
return {
  setup: typeof setup === 'function' ? setup : null,
  loop: typeof loop === 'function' ? loop : null
};`;
}

export function createArduinoRunner(hw) {
  let running = false;
  let runToken = 0;
  let startMs = 0;
  let loopTicks = 0;
  const timers = new Set();

  function isStopped(tok) {
    return !running || tok !== runToken;
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  function makeEnv(tok) {
    const __delay = (ms) => new Promise((resolve, reject) => {
      if (isStopped(tok)) return reject(new SimStopError());
      const msClamped = Math.max(0, Math.min(30000, Number(ms) || 0));
      const tid = setTimeout(() => {
        timers.delete(tid);
        if (isStopped(tok)) reject(new SimStopError());
        else resolve();
      }, msClamped);
      timers.add(tid);
    });

    const __delayUs = (us) => __delay(Math.max(1, (Number(us) || 0) / 1000));

    let ticksInFrame = 0;
    const __tick = async () => {
      if (isStopped(tok)) throw new SimStopError();
      ticksInFrame++;
      if (ticksInFrame >= 40) {
        ticksInFrame = 0;
        await __delay(8);
      }
    };

    const Serial = {
      begin: (baud) => hw.serialPrint(`[Serial] Initialized @ ${baud || 115200} baud`, 'info'),
      print: (v) => hw.serialPrint(String(v ?? ''), 'out', false),
      println: (v = '') => hw.serialPrint(String(v ?? ''), 'out', true),
      available: () => hw.serialAvailable(),
      read: () => hw.serialReadChar(),
      readStringUntil: (ch) => hw.serialReadUntil(ch),
      readString: () => hw.serialReadUntil('\n'),
      parseInt: () => {
        const s = hw.serialReadUntil('\n');
        const n = parseInt(s, 10);
        return Number.isNaN(n) ? 0 : n;
      },
      parseFloat: () => {
        const s = hw.serialReadUntil('\n');
        const n = parseFloat(s);
        return Number.isNaN(n) ? 0 : n;
      }
    };

    const Wire = {
      begin: (sda, scl) => hw.wireBegin(sda, scl),
      beginTransmission: () => {},
      write: () => 1,
      endTransmission: () => 0,
      requestFrom: () => 0,
      available: () => 0,
      read: () => 0
    };

    class Adafruit_PWMServoDriver {
      constructor(addr = 0x40) {
        this.addr = addr;
      }
      begin() {
        return hw.pcaBegin(this.addr);
      }
      setPWMFreq(freq) {
        return hw.pcaSetFreq(freq);
      }
      setPWM(ch, on, off) {
        return hw.pcaSetPWM(ch, on, off, this.addr);
      }
      setPin(ch, val) {
        return hw.pcaSetPWM(ch, 0, val, this.addr);
      }
    }

    const normPin = (p) => {
      if (typeof p === 'string') {
        const t = p.trim().toUpperCase();
        if (/^A\d+$/.test(t)) return t;
      }
      return Number(p);
    };

    class Servo {
      constructor() {
        this.pin = null;
      }
      attach(pin) {
        this.pin = normPin(pin);
        hw.servoAttach(this.pin);
        return this.pin;
      }
      write(deg) {
        if (this.pin !== null) hw.servoWrite(this.pin, Number(deg));
      }
      writeMicroseconds(us) {
        const deg = Math.max(0, Math.min(180, ((Number(us) - 544) / (2400 - 544)) * 180));
        this.write(deg);
      }
      detach() {
        this.pin = null;
      }
    }

    class MPU6050 {
      initialize() {
        hw.mpuInit();
      }
      testConnection() {
        return hw.mpuConnected();
      }
      getMotion6() {
        return hw.mpuRead();
      }
      getRotation() {
        const d = hw.mpuRead();
        return [d.gx, d.gy, d.gz];
      }
      getAcceleration() {
        const d = hw.mpuRead();
        return [d.ax, d.ay, d.az];
      }
    }

    class LiquidCrystal_I2C {
      constructor(addr = 0x27, cols = 16, rows = 2) {
        this.addr = addr;
        this.cols = cols;
        this.rows = rows;
      }
      init() {
        if (hw.lcdInit) hw.lcdInit(this.addr, this.cols, this.rows);
      }
      begin(cols = 16, rows = 2) {
        this.cols = cols;
        this.rows = rows;
        if (hw.lcdInit) hw.lcdInit(this.addr, cols, rows);
      }
      clear() {
        if (hw.lcdClear) hw.lcdClear();
      }
      home() {
        if (hw.lcdSetCursor) hw.lcdSetCursor(0, 0);
      }
      setCursor(col, row) {
        if (hw.lcdSetCursor) hw.lcdSetCursor(Number(col), Number(row));
      }
      print(val) {
        if (hw.lcdPrint) hw.lcdPrint(String(val ?? ''));
      }
      backlight() {
        if (hw.lcdBacklight) hw.lcdBacklight(true);
      }
      noBacklight() {
        if (hw.lcdBacklight) hw.lcdBacklight(false);
      }
    }

    class DHT {
      constructor(pin, type = 22) {
        this.pin = normPin(pin);
        this.type = type;
      }
      begin() {}
      readTemperature() {
        return hw.dhtRead ? hw.dhtRead(this.pin).temp : 24.0;
      }
      readHumidity() {
        return hw.dhtRead ? hw.dhtRead(this.pin).hum : 48.0;
      }
    }

    class Adafruit_NeoPixel {
      constructor(count = 16, pin = 6, type = 0) {
        this.count = Math.max(1, Number(count) || 1);
        this.pin = normPin(pin);
        this.type = type;
        this.brightness = 255;
        this.pixels = Array.from({ length: this.count }, () => ({ r: 0, g: 0, b: 0 }));
      }
      static Color(r = 0, g = 0, b = 0) {
        return ((Number(r) & 0xff) << 16) | ((Number(g) & 0xff) << 8) | (Number(b) & 0xff);
      }
      Color(r = 0, g = 0, b = 0) {
        return Adafruit_NeoPixel.Color(r, g, b);
      }
      begin() {}
      clear() {
        this.pixels.forEach(p => { p.r = 0; p.g = 0; p.b = 0; });
      }
      setBrightness(b = 255) {
        this.brightness = Math.max(0, Math.min(255, Number(b) || 0));
      }
      numPixels() {
        return this.count;
      }
      setPixelColor(i, rOrPacked, g, b) {
        const idx = Number(i);
        if (idx < 0 || idx >= this.count) return;
        let rVal, gVal, bVal;
        if (g === undefined && b === undefined) {
          const packed = Number(rOrPacked) || 0;
          rVal = (packed >> 16) & 0xff;
          gVal = (packed >> 8) & 0xff;
          bVal = packed & 0xff;
        } else {
          rVal = Number(rOrPacked) || 0;
          gVal = Number(g) || 0;
          bVal = Number(b) || 0;
        }
        const scale = this.brightness / 255;
        this.pixels[idx] = {
          r: Math.max(0, Math.min(1, (rVal * scale) / 255)),
          g: Math.max(0, Math.min(1, (gVal * scale) / 255)),
          b: Math.max(0, Math.min(1, (bVal * scale) / 255))
        };
      }
      show() {
        if (hw.neopixelShow) hw.neopixelShow(this.pin, this.pixels.map(p => ({ ...p })));
      }
    }

    class Adafruit_SSD1306 {
      constructor(w = 128, h = 64, wire = null, rst = -1) {
        this.w = w;
        this.h = h;
        this.wire = wire;
        this.rst = rst;
        this.cmds = [];
        this.textSize = 1;
        this.textColor = 1;
        this.cx = 0;
        this.cy = 0;
      }
      begin() {
        return true;
      }
      clearDisplay() {
        this.cmds = [{ type: 'clear' }];
      }
      setTextSize(s = 1) {
        this.textSize = Math.max(1, Number(s) || 1);
      }
      setTextColor(c = 1) {
        this.textColor = Number(c) || 0;
      }
      setCursor(x = 0, y = 0) {
        this.cx = Number(x) || 0;
        this.cy = Number(y) || 0;
      }
      print(s) {
        const txt = String(s ?? '');
        this.cmds.push({ type: 'text', x: this.cx, y: this.cy, size: this.textSize, color: this.textColor, text: txt });
        this.cx += txt.length * 6 * this.textSize;
      }
      println(s = '') {
        this.print(s);
        this.cx = 0;
        this.cy += 8 * this.textSize;
      }
      drawRect(x, y, w, h, c = 1) {
        this.cmds.push({ type: 'rect', x: Number(x), y: Number(y), w: Number(w), h: Number(h), color: c, fill: false });
      }
      fillRect(x, y, w, h, c = 1) {
        this.cmds.push({ type: 'rect', x: Number(x), y: Number(y), w: Number(w), h: Number(h), color: c, fill: true });
      }
      drawCircle(x, y, r, c = 1) {
        this.cmds.push({ type: 'circle', x: Number(x), y: Number(y), r: Number(r), color: c });
      }
      drawLine(x0, y0, x1, y1, c = 1) {
        this.cmds.push({ type: 'line', x0: Number(x0), y0: Number(y0), x1: Number(x1), y1: Number(y1), color: c });
      }
      display() {
        if (hw.oledFlush) hw.oledFlush(this.cmds.slice());
      }
    }

    class Stepper {
      constructor(stepsPerRev = 200, ...pins) {
        this.stepsPerRev = Math.max(1, Number(stepsPerRev) || 200);
        this.pins = pins.map(normPin);
        this.rpm = 60;
      }
      setSpeed(rpm) {
        this.rpm = Number(rpm) || 60;
      }
      step(n) {
        const deg = (Number(n || 0) / this.stepsPerRev) * 360;
        if (hw.stepperStep) hw.stepperStep(this.pins, deg);
      }
    }

    class Keypad {
      constructor(...args) {
        this.args = args;
      }
      getKey() {
        return hw.keypadGetKey ? hw.keypadGetKey() : '';
      }
    }

    const analogConsts = {};
    for (let i = 0; i <= 15; i++) analogConsts[`A${i}`] = `A${i}`;

    return {
      ...analogConsts,
      DHT11: 11,
      DHT22: 22,
      NEO_GRB: 0,
      NEO_KHZ800: 0,
      SSD1306_WHITE: 1,
      SSD1306_BLACK: 0,
      WHITE: 1,
      BLACK: 0,
      SSD1306_SWITCHCAPVCC: 2,
      NO_KEY: '',
      makeKeymap: (k) => k,
      HIGH: 1,
      LOW: 0,
      INPUT: 0,
      OUTPUT: 1,
      INPUT_PULLUP: 2,
      LED_BUILTIN: hw.getBuiltinLed ? hw.getBuiltinLed() : 2,
      PI: Math.PI,
      TWO_PI: Math.PI * 2,
      DEG_TO_RAD: Math.PI / 180,
      RAD_TO_DEG: 180 / Math.PI,
      millis: () => Math.max(0, Math.round(performance.now() - startMs)),
      micros: () => Math.max(0, Math.round((performance.now() - startMs) * 1000)),
      map: (x, inMin, inMax, outMin, outMax) => {
        if (inMax === inMin) return outMin;
        return Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
      },
      constrain: (x, a, b) => Math.max(a, Math.min(b, x)),
      abs: Math.abs,
      min: Math.min,
      max: Math.max,
      pow: Math.pow,
      sqrt: Math.sqrt,
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      atan2: Math.atan2,
      round: Math.round,
      floor: Math.floor,
      ceil: Math.ceil,
      random: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : Math.floor(a + Math.random() * (b - a))),
      pinMode: (pin, mode) => hw.pinMode(normPin(pin), mode),
      digitalWrite: (pin, val) => hw.digitalWrite(normPin(pin), val ? 1 : 0),
      digitalRead: (pin) => hw.digitalRead(normPin(pin)),
      analogRead: (pin) => hw.analogRead(normPin(pin)),
      analogWrite: (pin, val) => hw.analogWrite(normPin(pin), Number(val)),
      pulseIn: (pin, state, timeout = 30000) => (hw.pulseIn ? hw.pulseIn(normPin(pin), state ? 1 : 0, Number(timeout)) : 0),
      tone: (pin, freq, dur) => hw.tone(normPin(pin), Number(freq), dur),
      noTone: (pin) => hw.noTone(normPin(pin)),
      Serial,
      Wire,
      Adafruit_PWMServoDriver,
      Servo,
      MPU6050,
      LiquidCrystal_I2C,
      DHT,
      Adafruit_NeoPixel,
      Adafruit_SSD1306,
      Stepper,
      Keypad,
      String: (v) => String(v ?? ''),
      __delay,
      __delayUs,
      __tick,
      __isStopped: () => isStopped(tok),
      __SimStop: SimStopError
    };
  }

  async function start(code) {
    stop();
    running = true;
    loopTicks = 0;
    const myTok = ++runToken;
    startMs = performance.now();

    let compiledFn;
    try {
      const jsSource = transpileArduinoCpp(code);
      const env = makeEnv(myTok);
      const keys = Object.keys(env);
      const vals = Object.values(env);
      compiledFn = new Function(...keys, jsSource);
      const hooks = compiledFn(...vals);

      if (hooks.setup) {
        await hooks.setup();
      }
      while (!isStopped(myTok) && hooks.loop) {
        await hooks.loop();
        loopTicks++;
        // Guarantee browser event loop yield even when loop() has no delay()
        await env.__delay(18);
      }
    } catch (err) {
      if (err && err.isSimStop) return;
      if (!isStopped(myTok)) {
        running = false;
        hw.serialPrint(`!! [CODE ERROR] ${err && err.message ? err.message : String(err)}`, 'err', true);
        if (typeof hw.onRuntimeError === 'function') hw.onRuntimeError(err);
      }
    }
  }

  function stop() {
    running = false;
    runToken++;
    clearTimers();
  }

  return {
    start,
    stop,
    isRunning: () => running,
    getLoopTicks: () => loopTicks
  };
}
