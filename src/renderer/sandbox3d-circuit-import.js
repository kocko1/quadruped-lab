// Procedural 3D Workbench Importer for ALL 59 Wokwi Circuit Simulator Components
// Maps 2D bench positions + wires into interactive 3D hardware models with live actuation handles.

const CIRCUIT_PALETTE = {
  pcbDark: 0x0f172a,
  pcbBlue: 0x0369a1,
  pcbTeal: 0x0d5c63,
  pcbRed: 0x9f1239,
  pcbGreen: 0x15803d,
  pcbPurple: 0x6b21a8,
  metal: 0xcbd5e1,
  gold: 0xfbbf24,
  copper: 0xd97706,
  heatsink: 0x1e293b,
  blackPlastic: 0x18181b,
  whitePlastic: 0xe2e8f0
};

function makeMat(THREE, color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness !== undefined ? opts.roughness : 0.48,
    metalness: opts.metalness !== undefined ? opts.metalness : 0.25,
    transparent: Boolean(opts.transparent),
    opacity: opts.opacity !== undefined ? opts.opacity : 1.0,
    emissive: opts.emissive || 0x000000,
    emissiveIntensity: opts.emissiveIntensity || 0
  });
}

function addLabelPlate(THREE, parent, labelText, width, height, yPos, makeLabelTexture) {
  if (!makeLabelTexture || !labelText) return;
  const tex = makeLabelTexture(String(labelText).slice(0, 18), '#0b1220', '#e2e8f0');
  if (!tex) return;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.94 })
  );
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = yPos;
  parent.add(plane);
}

function buildSinglePart3D(THREE, comp, makeLabelTexture, handles) {
  const grp = new THREE.Group();
  grp.userData = { compId: comp.id, compType: comp.type, label: comp.label };
  const t = comp.type;
  let topY = 8;

  const box = (w, h, d, color, x = 0, y = h / 2, z = 0, opts = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), makeMat(THREE, color, opts));
    m.position.set(x, y, z);
    grp.add(m);
    return m;
  };
  const cyl = (rTop, rBot, h, color, x = 0, y = h / 2, z = 0, opts = {}, segs = 18) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), makeMat(THREE, color, opts));
    m.position.set(x, y, z);
    grp.add(m);
    return m;
  };

  if (t === 'esp32') {
    box(38, 2.2, 22, CIRCUIT_PALETTE.pcbDark, 0, 1.1, 0);
    box(13, 2.6, 13, CIRCUIT_PALETTE.metal, 9, 3.3, 0, { metalness: 0.8, roughness: 0.25 }); // RF shield
    box(6, 2.6, 6, CIRCUIT_PALETTE.blackPlastic, -16, 3.2, 0, { metalness: 0.5 }); // USB
    topY = 5.0;
  } else if (t === 'arduino_nano' || t === 'nano_rp2040') {
    box(34, 2.0, 15, t === 'nano_rp2040' ? CIRCUIT_PALETTE.pcbDark : CIRCUIT_PALETTE.pcbTeal, 0, 1.0, 0);
    box(7, 3.0, 6, CIRCUIT_PALETTE.metal, -14, 3.2, 0, { metalness: 0.85, roughness: 0.2 });
    box(8, 1.8, 8, CIRCUIT_PALETTE.blackPlastic, 1, 2.8, 0);
    topY = 4.4;
  } else if (t === 'arduino_uno' || t === 'arduino_mega') {
    const len = t === 'arduino_mega' ? 56 : 44;
    box(len, 2.2, 34, CIRCUIT_PALETTE.pcbTeal, 0, 1.1, 0);
    box(9, 7, 8, CIRCUIT_PALETTE.metal, -len / 2 + 5, 5.5, -7, { metalness: 0.8 }); // USB-B
    box(9, 7, 7, CIRCUIT_PALETTE.blackPlastic, -len / 2 + 5, 5.5, 9); // Barrel Jack
    box(16, 2.2, 6, CIRCUIT_PALETTE.blackPlastic, 4, 3.1, 3);
    topY = 4.5;
  } else if (t === 'pca9685') {
    box(40, 2.2, 22, CIRCUIT_PALETTE.pcbBlue, 0, 1.1, 0);
    box(7, 7, 10, CIRCUIT_PALETTE.pcbGreen, -16, 5.2, 0); // V+ terminal block
    box(8, 2.0, 8, CIRCUIT_PALETTE.blackPlastic, 0, 3.0, 0);
    for (let i = -1; i <= 2; i++) box(3, 5, 16, CIRCUIT_PALETTE.gold, 8 + i * 3, 4.5, 0);
    topY = 8.2;
  } else if (t === 'servo' || t === 'servo_mg996r' || t === 'servo_ds3218' || t === 'servo_sg90' || t === 'servo_360') {
    const isLarge = t === 'servo_mg996r' || t === 'servo_ds3218';
    const w = isLarge ? 32 : 22;
    const h = isLarge ? 26 : 18;
    const d = isLarge ? 16 : 11;
    const bodyCol = t === 'servo_ds3218' ? 0x1e293b : t === 'servo_mg996r' ? 0x111827 : 0x0284c7;
    const accentCol = t === 'servo_ds3218' ? 0xf43f5e : t === 'servo_mg996r' ? 0xf59e0b : t === 'servo_360' ? 0x10b981 : t === 'servo_sg90' ? 0xe2e8f0 : 0x38bdf8;
    box(w, h, d, bodyCol, 0, h / 2, 0);
    box(w + 7, 2.2, d, bodyCol, 0, h * 0.7, 0); // Mounting flange
    cyl(isLarge ? 5 : 3.5, isLarge ? 5 : 3.5, 4, CIRCUIT_PALETTE.metal, w * 0.24, h + 1.5, 0, { metalness: 0.7 });
    const hornPivot = new THREE.Group();
    hornPivot.position.set(w * 0.24, h + 4.0, 0);
    if (t === 'servo_360') {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 2.4, 18), makeMat(THREE, accentCol));
      hornPivot.add(wheel);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(15, 2.8, 2), makeMat(THREE, CIRCUIT_PALETTE.whitePlastic));
      hornPivot.add(spoke);
    } else {
      const armLen = isLarge ? 16 : 12;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 2.0, 4.0), makeMat(THREE, accentCol));
      arm.position.x = isLarge ? 4 : 3.5;
      hornPivot.add(arm);
    }
    grp.add(hornPivot);
    handles.servos.push({ id: comp.id, pivot: hornPivot, isContinuous: t === 'servo_360' });
    topY = h + 6.5;
  } else if (t === 'dc_motor') {
    box(26, 13, 12, 0xfacc15, -4, 6.5, 0); // Yellow TT gearbox
    cyl(5.5, 5.5, 14, CIRCUIT_PALETTE.metal, 13, 6.5, 0, { metalness: 0.75 });
    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(-8, 6.5, 8.5);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(11, 11, 4.5, 20), makeMat(THREE, 0x1e293b));
    wheel.rotation.x = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.BoxGeometry(17, 2.5, 5.2), makeMat(THREE, 0xfef08a));
    rotorPivot.add(wheel, hub);
    grp.add(rotorPivot);
    handles.dcMotors.push({ id: comp.id, rotor: rotorPivot });
    topY = 18.5;
  } else if (t === 'l298n') {
    box(32, 2.2, 32, CIRCUIT_PALETTE.pcbRed, 0, 1.1, 0);
    box(16, 16, 12, CIRCUIT_PALETTE.heatsink, 0, 9.5, -5, { metalness: 0.65 }); // Aluminum heatsink fins
    for (let i = -2; i <= 2; i++) box(1.4, 17, 13, 0x334155, i * 3, 9.5, -5, { metalness: 0.7 });
    box(6, 6, 10, 0x2563eb, -11, 4.5, 9);
    box(6, 6, 10, 0x2563eb, 11, 4.5, 9);
    box(6, 6, 9, 0x2563eb, 0, 4.5, 10);
    topY = 18.5;
  } else if (t === 'tb6612' || t === 'a4988') {
    box(20, 2.2, 16, CIRCUIT_PALETTE.pcbRed, 0, 1.1, 0);
    box(8, 2.5, 8, CIRCUIT_PALETTE.blackPlastic, 0, 3.3, 0);
    if (t === 'a4988') cyl(2.2, 2.2, 2.2, CIRCUIT_PALETTE.metal, 6, 3.0, -4, { metalness: 0.8 });
    topY = 5.5;
  } else if (t === 'stepper') {
    box(28, 24, 28, CIRCUIT_PALETTE.blackPlastic, 0, 12, 0);
    box(29, 4, 29, CIRCUIT_PALETTE.metal, 0, 22, 0, { metalness: 0.75 });
    const shaftPivot = new THREE.Group();
    shaftPivot.position.set(0, 26, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 10, 14), makeMat(THREE, CIRCUIT_PALETTE.metal, { metalness: 0.85 }));
    const flag = new THREE.Mesh(new THREE.BoxGeometry(14, 2.0, 2.5), makeMat(THREE, 0x38bdf8));
    flag.position.set(5, 3.8, 0);
    shaftPivot.add(shaft, flag);
    grp.add(shaftPivot);
    handles.steppers.push({ id: comp.id, shaft: shaftPivot });
    topY = 31;
  } else if (t === 'lipo_3s') {
    box(38, 16, 20, CIRCUIT_PALETTE.blackPlastic, 0, 8, 0);
    box(39, 3, 20.5, 0xf59e0b, 0, 8, 0);
    box(6, 5, 7, 0xeab308, 20, 7, 0); // XT60 yellow connector
    topY = 17;
  } else if (t === 'power') {
    box(34, 3, 22, CIRCUIT_PALETTE.blackPlastic, 0, 1.5, 0);
    const c1 = cyl(6, 6, 30, 0x0284c7, 0, 9, -5.5, { metalness: 0.3 });
    c1.rotation.z = Math.PI / 2;
    const c2 = cyl(6, 6, 30, 0x0369a1, 0, 9, 5.5, { metalness: 0.3 });
    c2.rotation.z = Math.PI / 2;
    topY = 16;
  } else if (t === 'buck_lm2596') {
    box(30, 2.2, 16, CIRCUIT_PALETTE.pcbBlue, 0, 1.1, 0);
    cyl(4.5, 4.5, 5, CIRCUIT_PALETTE.blackPlastic, -4, 4.5, 0); // 33uH inductor
    box(5, 5, 5, 0x0284c7, 7, 4.5, -3);
    cyl(1.4, 1.4, 2, CIRCUIT_PALETTE.gold, 7, 7.5, -3, { metalness: 0.8 });
    topY = 8.5;
  } else if (t === 'breadboard') {
    box(56, 5, 32, CIRCUIT_PALETTE.whitePlastic, 0, 2.5, 0);
    box(54, 0.4, 1.2, 0xef4444, 0, 5.2, -13);
    box(54, 0.4, 1.2, 0x2563eb, 0, 5.2, -10.5);
    box(54, 0.4, 1.2, 0xef4444, 0, 5.2, 10.5);
    box(54, 0.4, 1.2, 0x2563eb, 0, 5.2, 13);
    topY = 6.2;
  } else if (t === 'cap') {
    cyl(5.5, 5.5, 14, 0x1e293b, 0, 7.5, 0, { metalness: 0.4 });
    cyl(5.55, 5.55, 13, CIRCUIT_PALETTE.whitePlastic, 0, 7.5, 0, { opacity: 0.9 });
    topY = 15.5;
  } else if (t === 'ultrasonic') {
    box(30, 14, 2.5, CIRCUIT_PALETTE.pcbBlue, 0, 8, 0);
    const lEar = cyl(5.2, 5.2, 8, CIRCUIT_PALETTE.metal, -8, 8, 4.5, { metalness: 0.85 });
    lEar.rotation.x = Math.PI / 2;
    const rEar = cyl(5.2, 5.2, 8, CIRCUIT_PALETTE.metal, 8, 8, 4.5, { metalness: 0.85 });
    rEar.rotation.x = Math.PI / 2;
    topY = 16;
  } else if (t === 'ssd1306') {
    box(24, 2.2, 22, CIRCUIT_PALETTE.pcbBlue, 0, 1.1, 0);
    box(20, 1.6, 14, 0x05080f, 0, 2.8, 1);
    topY = 4.5;
  } else if (t === 'lcd1602' || t === 'lcd2004') {
    const w = t === 'lcd2004' ? 54 : 44;
    const d = t === 'lcd2004' ? 28 : 22;
    box(w, 2.4, d, CIRCUIT_PALETTE.pcbGreen, 0, 1.2, 0);
    box(w - 6, 4.0, d - 6, 0x14532d, 0, 4.0, 0, { emissive: 0x16a34a, emissiveIntensity: 0.25 });
    topY = 6.8;
  } else if (t === 'led' || t === 'rgb_led' || t === 'neopixel' || t === 'led_ring') {
    const baseCol = t === 'led' ? 0xef4444 : 0x38bdf8;
    const domeMat = makeMat(THREE, baseCol, { transparent: true, opacity: 0.88, emissive: baseCol, emissiveIntensity: 0.1 });
    if (t === 'led_ring') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(13, 2.2, 10, 24), domeMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 3;
      grp.add(ring);
      topY = 6;
    } else {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 16, 12), domeMat);
      dome.position.y = 6;
      grp.add(dome);
      cyl(4.5, 4.5, 2.5, 0x334155, 0, 1.3, 0);
      topY = 11;
    }
    handles.leds.push({ id: comp.id, mat: domeMat, baseCol });
  } else if (t === 'joystick') {
    box(22, 2.2, 24, CIRCUIT_PALETTE.pcbBlack || CIRCUIT_PALETTE.pcbDark, 0, 1.1, 0);
    box(11, 7, 11, CIRCUIT_PALETTE.metal, 0, 5.5, 0, { metalness: 0.6 });
    cyl(7, 6, 4, CIRCUIT_PALETTE.blackPlastic, 0, 14, 0);
    cyl(1.6, 1.6, 7, CIRCUIT_PALETTE.metal, 0, 10.5, 0);
    topY = 17;
  } else if (t === 'pot' || t === 'slide_pot' || t === 'rotary_enc') {
    box(16, 5, 16, CIRCUIT_PALETTE.pcbBlue, 0, 2.5, 0);
    cyl(5.2, 5.2, 8, CIRCUIT_PALETTE.metal, 0, 9, 0, { metalness: 0.7 });
    topY = 14;
  } else if (t === 'mosfet_n') {
    box(10, 10, 4, CIRCUIT_PALETTE.blackPlastic, 0, 7, 0);
    box(10, 6, 1.5, CIRCUIT_PALETTE.metal, 0, 14, -1.2, { metalness: 0.85 });
    topY = 18;
  } else if (t === 'lidar') {
    box(26, 4, 26, CIRCUIT_PALETTE.blackPlastic, 0, 2, 0);
    cyl(11, 11, 10, CIRCUIT_PALETTE.metal, 0, 9, 0, { metalness: 0.6 });
    cyl(11.4, 11.4, 3, 0xe11d48, 0, 9.5, 0);
    topY = 15;
  } else if (t === 'gyro_stabilizer') {
    box(24, 4, 24, CIRCUIT_PALETTE.blackPlastic, 0, 2, 0);
    cyl(9.5, 9.5, 5, 0xf59e0b, 0, 8, 0, { metalness: 0.85 });
    topY = 12;
  } else if (t === 'esp32cam') {
    box(24, 3, 18, CIRCUIT_PALETTE.blackPlastic, 0, 2, 0);
    box(9, 6, 9, 0x1e293b, 0, 6.5, 0);
    cyl(3.5, 3.8, 3, CIRCUIT_PALETTE.blackPlastic, 5.5, 6.5, 0);
    topY = 11;
  } else if (t === 'gps_neo') {
    box(22, 2.5, 22, CIRCUIT_PALETTE.pcbBlue, 0, 2, 0);
    box(16, 4, 16, 0xd6d3d1, 0, 5.2, 0);
    topY = 8.5;
  } else if (t === 'stereo_depth') {
    box(30, 5, 11, 0x0f172a, 0, 3.5, 0);
    cyl(2.8, 2.8, 3, 0x38bdf8, -9, 6.2, 0);
    cyl(2.8, 2.8, 3, 0x38bdf8, 9, 6.2, 0);
    topY = 8.5;
  } else if (t === 'dual_ubec') {
    box(24, 3.5, 16, CIRCUIT_PALETTE.pcbGreen, 0, 2.5, 0);
    box(14, 4.5, 12, 0x0284c7, 0, 5.5, 0);
    topY = 8.5;
  } else if (t === 'elrs_rx') {
    box(18, 2.5, 14, 0x1e1b4b, 0, 2, 0);
    cyl(0.8, 0.8, 16, 0xfbbf24, -8, 9.5, 0);
    topY = 17.5;
  } else {
    // Sensors, relays, resistors, switches, diodes, RTC, MicroSD, etc.
    const boardCol =
      t === 'vl53l0x' || t === 'bno085' || t === 'pca9548a' ? CIRCUIT_PALETTE.pcbPurple :
      t === 'ina219' || t === 'bms_2s' || t === 'fsr_foot' || t === 'foot_fsr_hub' ? CIRCUIT_PALETTE.pcbGreen :
      t === 'as5600_hub' ? 0x0f766e :
      t === 'resistor' || t === 'diode_1n4007' ? 0xd6b88d :
      CIRCUIT_PALETTE.pcbBlue;
    const isTiny = t === 'resistor' || t === 'diode_1n4007' || t === 'button' || t === 'switch';
    box(isTiny ? 15 : 22, isTiny ? 3 : 2.5, isTiny ? 9 : 18, boardCol, 0, 2, 0);
    if (!isTiny) box(7, 2.5, 7, CIRCUIT_PALETTE.blackPlastic, 0, 4.2, 0);
    topY = isTiny ? 5.5 : 6.2;
  }

  addLabelPlate(THREE, grp, comp.label || comp.type, 26, 7, topY + 1.2, makeLabelTexture);
  return grp;
}

export function buildImportedCircuit3D(THREE, circuitData, makeLabelTexture) {
  const group = new THREE.Group();
  group.name = 'ImportedCircuit3D';

  const components = Array.isArray(circuitData && circuitData.components) ? circuitData.components : [];
  const wires = Array.isArray(circuitData && circuitData.wires) ? circuitData.wires : [];

  // Dark ESD Workbench Mat under imported parts
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(300, 3, 210),
    makeMat(THREE, 0x0b111b, { roughness: 0.85, metalness: 0.1 })
  );
  matMesh.position.y = -1.6;
  group.add(matMesh);

  const handles = { servos: [], dcMotors: [], steppers: [], leds: [] };
  const anchors = {};

  if (!components.length) {
    return { group, handles, componentCount: 0, wireCount: 0 };
  }

  // Compute bounding box of 2D Wokwi layout to center cleanly on the 3D workbench
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  components.forEach(c => {
    const cx = Number(c.x || 0);
    const cy = Number(c.y || 0);
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  });
  const spanX = Math.max(220, maxX - minX);
  const spanY = Math.max(160, maxY - minY);
  const scaleX = 220 / spanX;
  const scaleZ = 150 / spanY;
  const scale = Math.min(scaleX, scaleZ, 0.34);
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  components.forEach(c => {
    const wx = (Number(c.x || 0) - midX) * scale;
    const wz = (Number(c.y || 0) - midY) * scale;
    const partGrp = buildSinglePart3D(THREE, c, makeLabelTexture, handles);
    partGrp.position.set(wx, 0, wz);
    if (c.rot) partGrp.rotation.y = (-Number(c.rot) * Math.PI) / 180;
    group.add(partGrp);
    anchors[c.id] = new THREE.Vector3(wx, 4.5, wz);
  });

  // Render smooth arched 3D wires between connected components
  let wireCount = 0;
  wires.forEach((w, idx) => {
    const idA = String(w.from || '').split(':')[0];
    const idB = String(w.to || '').split(':')[0];
    const a = anchors[idA];
    const b = anchors[idB];
    if (!a || !b || idA === idB) return;

    const jitter = ((idx % 5) - 2) * 2.4;
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 14 + (idx % 4) * 3.5;
    mid.x += jitter;
    mid.z -= jitter;

    const curve = new THREE.CatmullRomCurve3([
      a.clone().add(new THREE.Vector3(jitter * 0.4, 0, 0)),
      mid,
      b.clone().add(new THREE.Vector3(-jitter * 0.4, 0, 0))
    ]);
    const colHex = typeof w.color === 'string' && w.color.startsWith('#')
      ? parseInt(w.color.slice(1), 16)
      : 0x38bdf8;
    const wireMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.85, 6, false),
      makeMat(THREE, Number.isNaN(colHex) ? 0x38bdf8 : colHex, { roughness: 0.4, metalness: 0.15 })
    );
    group.add(wireMesh);
    wireCount++;
  });

  return { group, handles, componentCount: components.length, wireCount };
}
