// Full ESP32 / Arduino C++ Firmware Transpiler & Presets for 3D Studio
// Covers Drive Control, Gait Trajectory, Closed-Loop IMU Stabilization, and Self-Righting

const COMMON_ROBOT_FIRMWARE_TAIL = `
// Autonomous Steering & Unstick State + Obstacle Memory
static float steerHoldTimer = 0.0f;
static float backOffTimer   = 0.0f;
static float avoidDir       = 1.0f;
static float blockAccum     = 0.0f;
static float climbTimer     = 0.0f;
static int   climbTries     = 0;
static bool  wasBlocked     = false;
static float memObsH        = 0.0f;
static float memObsDistCm   = -999.0f;

// ---- 2. Drive & Vision Control Loop ----
void controlStep(float dt) {
  float turnRate = hasElrsRx ? 85.0f : 65.0f;
  outYawRateDeg = 0.0f;

  if (gaitId == 0) {
    outDriveDir = 0;
  } else if (autoMode) {
    outDriveDir = 1;
  } else {
    outDriveDir = (cmdForward > 0.1f) ? 1 : ((cmdForward < -0.1f) ? -1 : 0);
  }

  float lift = baseStepLiftMm;
  float strideScale = 1.0f;
  float freqScale = 1.0f;
  if (hasVision && frontObsHeightMm > 0.0f && frontObsDistMm < 130.0f) {
    memObsH = frontObsHeightMm;
    memObsDistCm = distanceCm;
  }
  float effObsH = frontObsHeightMm;
  if (memObsH > effObsH && fabs(distanceCm - memObsDistCm) <= 16.0f) {
    effObsH = memObsH;
  }
  if (autoMode && hasVision && effObsH > 0.0f) {
    float visionLift = effObsH + 10.0f;
    if (visionLift > lift) lift = visionLift;
    if (frontObsDistMm > 0.0f && frontObsDistMm < 95.0f) {
      strideScale = 0.80f;
      freqScale = 0.88f;
    }
  }

  if (fabs(cmdTurn) > 0.05f) {
    outYawRateDeg = cmdTurn * turnRate;
    steerHoldTimer = 0.0f;
    backOffTimer = 0.0f;
    blockAccum = 0.0f;
    climbTimer = 0.0f;
    climbTries = 0;
  } else if (autoMode && gaitId != 0) {
    bool blockedNow = blockedTimer > 0.0f;
    bool newBlock = blockedNow && !wasBlocked;
    wasBlocked = blockedNow;
    if (blockedNow) {
      blockAccum += dt;
    } else {
      blockAccum = max(0.0f, blockAccum - dt * 0.5f);
    }

    // 1) A foot or shin hit something: first try to climb it with maximum
    //    foot lift and shorter, slower steps, and remember that for a while.
    if (newBlock && backOffTimer <= 0.0f) {
      climbTries++;
      climbTimer = 1.6f;
    }
    if (climbTimer > 0.0f) {
      climbTimer = max(0.0f, climbTimer - dt);
      lift = max(lift, 36.0f);
      strideScale = min(strideScale, 0.7f);
      freqScale = min(freqScale, 0.85f);
      if (climbTimer <= 0.0f) climbTries = 0;   // no new hits for 1.6 s: obstacle cleared
    }

    // 2) Only back off when climbing keeps failing, the body stays jammed,
    //    or vision says the obstacle is taller than the legs can step over.
    bool tooTall = hasVision && frontObsHeightMm > 34.0f && centerObsDistMm < 145.0f;
    if (blockedNow && backOffTimer <= 0.0f && (climbTries >= 3 || blockAccum >= 1.2f || (tooTall && newBlock))) {
      avoidDir = (leftObsDistMm > rightObsDistMm + 8.0f)
        ? 1.0f
        : ((rightObsDistMm > leftObsDistMm + 8.0f)
          ? -1.0f
          : (lateralZMm >= 0.0f ? 1.0f : -1.0f));
      backOffTimer = 0.45f;
      steerHoldTimer = 0.9f;
      climbTries = 0;
      climbTimer = 0.0f;
      blockAccum = 0.0f;
    }
    if (backOffTimer > 0.0f) {
      backOffTimer = max(0.0f, backOffTimer - dt);
      outDriveDir = -1;
      strideScale = 0.55f;
      lift = max(lift, 32.0f);
      outYawRateDeg = constrain((avoidDir * 28.0f - currentYawDeg) * 3.0f, -48.0f, 48.0f);
    } else {
      bool triggeredAvoid = false;
      if (hasVision && centerObsDistMm < 140.0f) {
        float sideDiff = leftObsDistMm - rightObsDistMm;
        bool canGoAround = (fabs(sideDiff) > 16.0f) || (max(leftObsDistMm, rightObsDistMm) > centerObsDistMm + 18.0f);
        if (canGoAround) {
          avoidDir = (fabs(sideDiff) > 16.0f)
            ? ((sideDiff >= 0.0f) ? 1.0f : -1.0f)
            : (lateralZMm >= 0.0f ? 1.0f : -1.0f);
          steerHoldTimer = 0.25f;
          outYawRateDeg = constrain((avoidDir * 26.0f - currentYawDeg) * 2.8f, -45.0f, 45.0f);
          strideScale = min(strideScale, 0.82f);
          triggeredAvoid = true;
        } else {
          outYawRateDeg = constrain(-currentYawDeg * 2.2f, -32.0f, 32.0f);
          triggeredAvoid = true;
        }
      }
      if (!triggeredAvoid) {
        if (steerHoldTimer > 0.0f) {
          // Keep the avoid heading until the obstacle is beside us, not ahead again
          steerHoldTimer = max(0.0f, steerHoldTimer - dt);
          outYawRateDeg = constrain((avoidDir * 24.0f - currentYawDeg) * 2.8f, -42.0f, 42.0f);
        } else {
          bool returnBlocked = (lateralZMm > 8.0f && leftObsDistMm < 95.0f) || (lateralZMm < -8.0f && rightObsDistMm < 95.0f);
          if (returnBlocked) {
            outYawRateDeg = constrain((0.0f - currentYawDeg) * 2.5f, -38.0f, 38.0f);
          } else {
            float desiredYaw = constrain(lateralZMm * 0.45f, -26.0f, 26.0f);
            outYawRateDeg = constrain((desiredYaw - currentYawDeg) * 2.6f, -45.0f, 45.0f);
          }
        }
      }
    }
  }

  if (cmdLiftBoost) lift += 12.0f;
  outStepLiftMm = constrain(lift, 10.0f, 36.0f);
  outStrideMm   = (outDriveDir == 0) ? 0.0f : (baseStrideMm * strideScale);
  outTargetZMm  = 0.0f;

  if (gaitId == 2) {          // Trot 50%
    outGaitFreqHz = 1.85f * freqScale;
  } else if (gaitId == 3) {   // Bound 50%
    outGaitFreqHz = 2.10f * freqScale;
  } else if (gaitId == 4) {   // 3-Leg Tripod CoG shift + walk
    outGaitFreqHz = 1.35f * freqScale;
    outTargetZMm  = -zSpanMm * 0.22f;
  } else if (gaitId == 1) {   // Creep 75%
    outGaitFreqHz = 1.15f * freqScale;
  } else {                    // Stand
    outGaitFreqHz = 0.0f;
  }
}

// ---- 3. Four-Leg Gait Generator (FL=0, FR=1, RL=2, RR=3) ----
void gaitStep(float dt) {
  if (outDriveDir == 0 || gaitId == 0) {
    for (int i = 0; i < 4; i++) {
      outFootX[i] = 0.0f;
      outFootLift[i] = 0.0f;
      outLegOnGround[i] = true;
    }
    if (gaitId == 4) outLegOnGround[1] = false;
    return;
  }

  gaitPhase = gaitPhase + dt * outGaitFreqHz * outDriveDir;
  while (gaitPhase >= 1.0f) gaitPhase -= 1.0f;
  while (gaitPhase < 0.0f)  gaitPhase += 1.0f;

  float duty = (gaitId == 2 || gaitId == 3) ? 0.50f : ((gaitId == 1) ? 0.75f : 0.70f);
  float phaseOff[4] = {0.0f, 0.5f, 0.5f, 0.0f};
  if (gaitId == 1) { // Creep 75%
    phaseOff[0] = 0.0f; phaseOff[1] = 0.5f; phaseOff[2] = 0.25f; phaseOff[3] = 0.75f;
  } else if (gaitId == 3) { // Bound 50%
    phaseOff[0] = 0.0f; phaseOff[1] = 0.0f; phaseOff[2] = 0.5f;  phaseOff[3] = 0.5f;
  } else if (gaitId == 4) { // 3-Leg Tripod (FR lifted)
    phaseOff[0] = 0.0f; phaseOff[1] = 0.0f; phaseOff[2] = 0.667f; phaseOff[3] = 0.333f;
  }

  for (int i = 0; i < 4; i++) {
    if (gaitId == 4 && i == 1) {
      outFootX[1] = 0.0f;
      outFootLift[1] = 24.0f;
      outLegOnGround[1] = false;
      continue;
    }
    float p = gaitPhase + phaseOff[i];
    if (p >= 1.0f) p -= 1.0f;
    if (p < duty) {
      outFootX[i] = outStrideMm * (1.0f - 2.0f * (p / duty));
      outFootLift[i] = 0.0f;
      outLegOnGround[i] = true;
    } else {
      float u = (p - duty) / (1.0f - duty);
      float s = u - sin(2.0f * PI * u) / (2.0f * PI);
      outFootX[i] = outStrideMm * (-1.0f + 2.0f * s);
      outFootLift[i] = sin(u * PI) * outStepLiftMm;
      outLegOnGround[i] = false;
    }
  }
}

// ---- 4. Automatic Self-Righting State Machine ----
void selfRightStep(float dt) {
  if (!isTipped && recoverSec <= 0.0f) {
    outWantRecover = false;
    outRecoverStage = 0;
    return;
  }
  outWantRecover = autoSelfRightEnabled && (tippedSec >= 1.05f);
  if (recoverSec < 0.45f)      outRecoverStage = 0; // tuck
  else if (recoverSec < 1.25f) outRecoverStage = 1; // roll_push
  else                         outRecoverStage = 2; // stand_up
}

// ---- 5. 12-Servo Inverse Kinematics (Abduction / Hip / Knee per leg) ----
void ikStep(float dt) {
  outServosArmed = true;
  for (int i = 0; i < 4; i++) {
    float dx = legFootX[i];
    float dy = legFootY[i];
    float dz = legFootZ[i];
    float sz = legSideZ[i];

    float rawAb = atan2(dz * sz, max(8.0f, -dy));
    float abRad = constrain(rawAb, -0.52f, 0.52f);
    float planarY = -sqrt(dy * dy + dz * dz);
    float rawDist = sqrt(dx * dx + planarY * planarY);
    float dist = constrain(rawDist, fabs(L1_MM - L2_MM) + 1.0f, L1_MM + L2_MM - 1.0f);

    float baseAngle = atan2(dx, -planarY);
    float cosA = constrain((L1_MM * L1_MM + dist * dist - L2_MM * L2_MM) / (2.0f * L1_MM * dist), -1.0f, 1.0f);
    float bend = acos(cosA);
    float thighRad = constrain(KNEE_DIR_DOG ? (baseAngle - bend) : (baseAngle + bend), -1.45f, 1.65f);

    float cosK = constrain((L1_MM * L1_MM + L2_MM * L2_MM - dist * dist) / (2.0f * L1_MM * L2_MM), -1.0f, 1.0f);
    float kneeAng = constrain(PI - acos(cosK), 0.35f, 2.53f);
    float shinRad = KNEE_DIR_DOG ? (thighRad + kneeAng) : (thighRad - kneeAng);

    outServoDeg[i * 3 + 0] = abRad * RAD_TO_DEG;
    outServoDeg[i * 3 + 1] = thighRad * RAD_TO_DEG;
    outServoDeg[i * 3 + 2] = shinRad * RAD_TO_DEG;
  }
}`;

export const MCU_PRESETS = {
  balanced: {
    id: 'balanced',
    label: 'Full Firmware · Balanced PID + CMG',
    code: `// ESP32 Full Robot Firmware (Stabilization + Control + Gait + Self-Right)
// Everything running on the 3D robot lives right here and is editable!

float KP_ROLL  = 95.0f;
float KD_ROLL  = 14.0f;
float KP_PITCH = 95.0f;
float KD_PITCH = 14.0f;
float KI_TILT  = 4.0f;

float GYRO_KP  = 185.0f;
float GYRO_KD  = 34.0f;

static float rollInt  = 0.0f;
static float pitchInt = 0.0f;
static float fGyroX   = 0.0f;
static float fGyroZ   = 0.0f;

// ---- 1. Closed-Loop IMU + CMG Stabilization (Filtered + Tilt-Boosted + Sag-Protected) ----
void stabilizeStep(float dt) {
  float calRoll  = imuRoll  - imuBiasRoll;
  float calPitch = imuPitch - imuBiasPitch;
  float errRoll  = targetRoll  - calRoll;
  float errPitch = targetPitch - calPitch;

  float alpha = constrain(dt * 28.0f, 0.15f, 0.85f);
  fGyroX += alpha * (gyroX - fGyroX);
  fGyroZ += alpha * (gyroZ - fGyroZ);

  if (fabs(errRoll) < 0.008f || errRoll * rollInt < 0.0f) rollInt *= 0.88f;
  if (fabs(errPitch) < 0.008f || errPitch * pitchInt < 0.0f) pitchInt *= 0.88f;
  rollInt  = constrain(rollInt  + errRoll  * dt, -0.18f, 0.18f);
  pitchInt = constrain(pitchInt + errPitch * dt, -0.18f, 0.18f);

  float rollBoost  = 1.0f + min(0.85f, fabs(errRoll)  * 1.8f);
  float pitchBoost = 1.0f + min(0.85f, fabs(errPitch) * 1.8f);
  float sagScale   = ubecSag ? 0.78f : 1.0f;

  outRollAcc  = (KP_ROLL  * rollBoost  * errRoll  + KI_TILT * rollInt  - KD_ROLL  * fGyroX) * sagScale;
  outPitchAcc = (KP_PITCH * pitchBoost * errPitch + KI_TILT * pitchInt - KD_PITCH * fGyroZ) * sagScale;

  if (hasGyroStabilizer) {
    outGyroRollAcc  = (GYRO_KP * rollBoost  * errRoll  - GYRO_KD * fGyroX) * sagScale;
    outGyroPitchAcc = (GYRO_KP * pitchBoost * errPitch - GYRO_KD * fGyroZ) * sagScale;
  } else {
    outGyroRollAcc  = 0.0f;
    outGyroPitchAcc = 0.0f;
  }
}
${COMMON_ROBOT_FIRMWARE_TAIL}`
  },
  stiff: {
    id: 'stiff',
    label: 'Full Firmware · Stiff Anti-Tip',
    code: `// High-Gain Anti-Tip Tune (Fast recovery, aggressive CMG)
float KP_ROLL  = 145.0f;
float KD_ROLL  = 20.0f;
float KP_PITCH = 145.0f;
float KD_PITCH = 20.0f;
float GYRO_KP  = 250.0f;
float GYRO_KD  = 44.0f;

void stabilizeStep(float dt) {
  float errRoll  = targetRoll  - (imuRoll  - imuBiasRoll);
  float errPitch = targetPitch - (imuPitch - imuBiasPitch);

  outRollAcc  = KP_ROLL  * errRoll  - KD_ROLL  * gyroX;
  outPitchAcc = KP_PITCH * errPitch - KD_PITCH * gyroZ;

  if (hasGyroStabilizer) {
    outGyroRollAcc  = GYRO_KP * errRoll  - GYRO_KD * gyroX;
    outGyroPitchAcc = GYRO_KP * errPitch - GYRO_KD * gyroZ;
  } else {
    outGyroRollAcc  = 0.0f;
    outGyroPitchAcc = 0.0f;
  }
}
${COMMON_ROBOT_FIRMWARE_TAIL}`
  },
  compliant: {
    id: 'compliant',
    label: 'Full Firmware · Soft Suspension',
    code: `// Soft Suspension Tune (Lower servo current draw, gentle footfalls)
float KP_ROLL  = 52.0f;
float KD_ROLL  = 10.0f;
float KP_PITCH = 56.0f;
float KD_PITCH = 11.0f;

void stabilizeStep(float dt) {
  float errRoll  = targetRoll  - (imuRoll  - imuBiasRoll);
  float errPitch = targetPitch - (imuPitch - imuBiasPitch);

  if (fabs(errRoll)  < 0.015f) errRoll  = 0.0f;
  if (fabs(errPitch) < 0.015f) errPitch = 0.0f;

  outRollAcc  = KP_ROLL  * errRoll  - KD_ROLL  * gyroX;
  outPitchAcc = KP_PITCH * errPitch - KD_PITCH * gyroZ;
  outGyroRollAcc  = hasGyroStabilizer ? (110.0f * errRoll  - 22.0f * gyroX) : 0.0f;
  outGyroPitchAcc = hasGyroStabilizer ? (110.0f * errPitch - 22.0f * gyroZ) : 0.0f;
}
${COMMON_ROBOT_FIRMWARE_TAIL}`
  },
  zero: {
    id: 'zero',
    label: 'Open-Loop (Zero Stabilization)',
    code: `// Open-Loop Demo: Active stabilization disabled!
float KP_ROLL  = 0.0f;
float KD_ROLL  = 0.0f;
float KP_PITCH = 0.0f;
float KD_PITCH = 0.0f;

void stabilizeStep(float dt) {
  outRollAcc      = 0.0f;
  outPitchAcc     = 0.0f;
  outGyroRollAcc  = 0.0f;
  outGyroPitchAcc = 0.0f;
}
${COMMON_ROBOT_FIRMWARE_TAIL}`
  },
  inverted: {
    id: 'inverted',
    label: 'Inverted Sign Bug (Demo)',
    code: `// Classic Real-World Bug: Inverted IMU sign (+ instead of -)
float KP_ROLL  = -95.0f;
float KD_ROLL  = 14.0f;
float KP_PITCH = -95.0f;
float KD_PITCH = 14.0f;

void stabilizeStep(float dt) {
  float errRoll  = targetRoll  - (imuRoll  - imuBiasRoll);
  float errPitch = targetPitch - (imuPitch - imuBiasPitch);

  outRollAcc      = KP_ROLL  * errRoll  - KD_ROLL  * gyroX;
  outPitchAcc     = KP_PITCH * errPitch - KD_PITCH * gyroZ;
  outGyroRollAcc  = 0.0f;
  outGyroPitchAcc = 0.0f;
}
${COMMON_ROBOT_FIRMWARE_TAIL}`
  },
  blank: {
    id: 'blank',
    label: 'Blank ESP32 (No Firmware)',
    code: `// Blank ESP32 — 0 active control loops!
// Write stabilizeStep(), controlStep(), gaitStep(), selfRightStep() from scratch.
`
  }
};

export const DEFAULT_MCU_SKETCH = MCU_PRESETS.balanced.code;

function transpileCppToJs(source) {
  let code = String(source || '');
  const strings = [];
  code = code.replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, (m) => {
    const idx = strings.length;
    strings.push(m);
    return `__STR_LIT_${idx}__`;
  });

  code = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  code = code.replace(/^\s*#\s*define\s+([A-Za-z_]\w*)\s+(.+)$/gm, 'const $1 = ($2);');
  code = code.replace(/^\s*#.*$/gm, '');
  code = code.replace(/\b(\d+(?:\.\d+)?|\.\d+)(?:[fF]|[uU]?[lL]{0,2})\b/g, '$1');

  const cTypes = '(?:void|float|double|int|long|short|bool|boolean|byte|char|unsigned\\s+int|unsigned\\s+long|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t)';
  const fnRe = new RegExp(`\\b(?:static\\s+|inline\\s+)?${cTypes}\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)\\s*\\{`, 'g');
  code = code.replace(fnRe, (_, fnName, params) => {
    const cleanParams = params
      .split(',')
      .map(p => p.trim())
      .filter(Boolean)
      .map(p => {
        const cleaned = p.replace(new RegExp(`^(?:const\\s+)?${cTypes}\\s*[&*]*\\s*`), '').replace(/\[\d*\]$/, '').trim();
        return cleaned || p;
      })
      .join(', ');
    return `function ${fnName}(${cleanParams}) {`;
  });

  // C++ initialized array declarations: float arr[4] = {0, 1, 2, 3}; -> let arr = [0, 1, 2, 3];
  const arrInitRe = new RegExp(`\\b(?:static\\s+)?(?:const\\s+)?${cTypes}\\s+([A-Za-z_]\\w*)\\s*\\[[^\\]]*\\]\\s*=\\s*\\{([^}]*)\\}`, 'g');
  code = code.replace(arrInitRe, 'let $1 = [$2]');

  // C++ uninitialized fixed array declarations: float arr[4]; -> let arr = new Array(4).fill(0);
  const arrEmptyRe = new RegExp(`\\b(?:static\\s+)?${cTypes}\\s+([A-Za-z_]\\w*)\\s*\\[(\\d+)\\]`, 'g');
  code = code.replace(arrEmptyRe, 'let $1 = new Array($2).fill(0)');

  const constRe = new RegExp(`\\b(?:static\\s+)?(?:const|constexpr)\\s+${cTypes}\\s+`, 'g');
  code = code.replace(constRe, 'let ');

  const varRe = new RegExp(`\\b(?:static\\s+|volatile\\s+)?${cTypes}\\s+`, 'g');
  code = code.replace(varRe, 'let ');

  code = code.replace(/__STR_LIT_(\d+)__/g, (_, i) => strings[Number(i)] || '""');
  return code;
}

export function compileMcuStabilizer(cppSource) {
  const raw = String(cppSource || '');

  let jsBody;
  try {
    jsBody = transpileCppToJs(raw);
  } catch (err) {
    return { ok: false, error: `Transpile error: ${err && err.message ? err.message : String(err)}` };
  }

  const factorySource = `
    "use strict";
    const constrain = (x, a, b) => Math.max(a, Math.min(b, x));
    const fabs = Math.abs;
    const abs = Math.abs;
    const sin = Math.sin;
    const cos = Math.cos;
    const tan = Math.tan;
    const asin = Math.asin;
    const acos = Math.acos;
    const atan = Math.atan;
    const atan2 = Math.atan2;
    const sqrt = Math.sqrt;
    const pow = Math.pow;
    const exp = Math.exp;
    const min = Math.min;
    const max = Math.max;
    const round = Math.round;
    const floor = Math.floor;
    const ceil = Math.ceil;
    const PI = Math.PI;
    const TWO_PI = Math.PI * 2;
    const HALF_PI = Math.PI * 0.5;
    const DEG_TO_RAD = Math.PI / 180;
    const RAD_TO_DEG = 180 / Math.PI;

    let __simMs = 0;
    const millis = () => Math.round(__simMs);
    const micros = () => Math.round(__simMs * 1000);
    const __serialLogs = [];
    let __serialBuf = '';
    const Serial = {
      print(v) {
        __serialBuf += String(v ?? '');
        if (__serialBuf.length > 240) __serialBuf = __serialBuf.slice(-240);
      },
      println(v) {
        const line = __serialBuf + String(v ?? '');
        __serialBuf = '';
        __serialLogs.push(line);
        if (__serialLogs.length > 20) __serialLogs.shift();
      }
    };

    // IMU & Stabilizer context
    let imuRoll = 0, imuPitch = 0, imuYaw = 0;
    let imuBiasRoll = 0, imuBiasPitch = 0;
    let gyroX = 0, gyroY = 0, gyroZ = 0;
    let targetRoll = 0, targetPitch = 0, targetYaw = 0;
    let DOF_COUNT = 12;
    let hasGyroStabilizer = false, hasBno085 = false, hasFsrHub = false, hasElrsRx = false, ubecSag = false;
    let hasLidar = false, hasTof = false, hasCam = false, hasSonar = false, hasRadar = false, hasStereo = false;
    let hasGps = false, hasIna219 = false, hasOled = false, hasBuzzer = false, hasAs5600 = false, hasI2cMux = false, hasDualUbec = false;
    let busCurrentA = 0, battVoltV = 8.4, servoTempC = 25.0, slopeSlipFrac = 0.0, distanceCm = 0.0;
    let outRollAcc = 0, outPitchAcc = 0, outGyroRollAcc = 0, outGyroPitchAcc = 0;

    // Control context
    let autoMode = true;
    let cmdForward = 0, cmdTurn = 0;
    let cmdLiftBoost = false;
    let hasVision = false;
    let frontObsDistMm = 240, frontObsHeightMm = 0;
    let leftObsDistMm = 240, rightObsDistMm = 240, centerObsDistMm = 240;
    let currentYawDeg = 0, lateralZMm = 0;
    let gaitId = 2;
    let baseStepLiftMm = 24, baseStrideMm = 30, blockedTimer = 0, zSpanMm = 63;
    let outDriveDir = 0, outYawRateDeg = 0, outStepLiftMm = 0, outStrideMm = 0, outGaitFreqHz = 0, outSpeedMm = 0, outTargetZMm = 0;

    // Gait context
    let gaitPhase = 0;
    let outFootX = [0, 0, 0, 0];
    let outFootLift = [0, 0, 0, 0];
    let outLegOnGround = [true, true, true, true];

    // Self-righting context
    let isTipped = false, tippedSec = 0, autoSelfRightEnabled = true, recoverSec = 0;
    let outWantRecover = false, outRecoverStage = 0;

    // 12-Servo IK context
    let L1_MM = 55, L2_MM = 60, KNEE_DIR_DOG = true;
    let legFootX = [0, 0, 0, 0], legFootY = [-88, -88, -88, -88], legFootZ = [0, 0, 0, 0], legSideZ = [-1, 1, -1, 1];
    let outServosArmed = false;
    let outServoDeg = new Array(12).fill(0);

    ${jsBody}

    const __hasStabilize = (typeof stabilizeStep === 'function');
    const __hasControl = (typeof controlStep === 'function');
    const __hasGait = (typeof gaitStep === 'function');
    const __hasSelfRight = (typeof selfRightStep === 'function');
    const __hasIk = (typeof ikStep === 'function');

    const clampFinite = (v, lim = 2500) => {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error('Controller produced NaN/Infinity');
      return Math.max(-lim, Math.min(lim, n));
    };

    return {
      hasStabilizeStep: __hasStabilize,
      hasControlStep: __hasControl,
      hasGaitStep: __hasGait,
      hasSelfRightStep: __hasSelfRight,
      hasIkStep: __hasIk,
      step(ctx) {
        if (!__hasStabilize) {
          return { rollAcc: 0, pitchAcc: 0, gyroRollAcc: 0, gyroPitchAcc: 0 };
        }
        const dt = Number(ctx && ctx.dt) || 0.01;
        __simMs += dt * 1000;
        const imu = (ctx && ctx.imu) || {};
        imuRoll = Number(imu.roll) || 0;
        imuPitch = Number(imu.pitch) || 0;
        imuYaw = Number(imu.yaw) || 0;
        imuBiasRoll = Number(ctx && ctx.imuBiasRoll) || 0;
        imuBiasPitch = Number(ctx && ctx.imuBiasPitch) || 0;
        gyroX = Number(imu.gyroX) || 0;
        gyroY = Number(imu.gyroY) || 0;
        gyroZ = Number(imu.gyroZ) || 0;
        targetRoll = Number(ctx && ctx.targetRoll) || 0;
        targetPitch = Number(ctx && ctx.targetPitch) || 0;
        targetYaw = Number(ctx && ctx.targetYaw) || 0;
        DOF_COUNT = (ctx && ctx.dof) === 8 ? 8 : 12;
        hasGyroStabilizer = Boolean(ctx && ctx.hasGyroStabilizer);
        hasBno085 = Boolean(ctx && ctx.hasBno085);
        hasFsrHub = Boolean(ctx && ctx.hasFsrHub);
        hasElrsRx = Boolean(ctx && ctx.hasElrsRx);
        hasIna219 = Boolean(ctx && ctx.hasIna219);
        hasAs5600 = Boolean(ctx && ctx.hasAs5600);
        hasDualUbec = Boolean(ctx && ctx.hasDualUbec);
        ubecSag = Boolean(ctx && ctx.ubecSag);
        busCurrentA = Number(ctx && ctx.busCurrentA) || 0;
        battVoltV = ctx && ctx.battVoltV !== undefined ? Number(ctx.battVoltV) : 8.4;
        servoTempC = ctx && ctx.servoTempC !== undefined ? Number(ctx.servoTempC) : 25.0;
        slopeSlipFrac = Number(ctx && ctx.slopeSlipFrac) || 0;
        distanceCm = Number(ctx && ctx.distanceCm) || 0;

        outRollAcc = 0;
        outPitchAcc = 0;
        outGyroRollAcc = 0;
        outGyroPitchAcc = 0;

        stabilizeStep(dt);

        return {
          rollAcc: clampFinite(outRollAcc),
          pitchAcc: clampFinite(outPitchAcc),
          gyroRollAcc: clampFinite(outGyroRollAcc),
          gyroPitchAcc: clampFinite(outGyroPitchAcc)
        };
      },
      stepControl(ctx) {
        if (!__hasControl) return null;
        const dt = Number(ctx && ctx.dt) || 0.01;
        autoMode = Boolean(ctx && ctx.autoMode);
        cmdForward = Number(ctx && ctx.cmdForward) || 0;
        cmdTurn = Number(ctx && ctx.cmdTurn) || 0;
        cmdLiftBoost = Boolean(ctx && ctx.cmdLiftBoost);
        hasVision = Boolean(ctx && ctx.hasVision);
        hasLidar = Boolean(ctx && ctx.hasLidar);
        hasTof = Boolean(ctx && ctx.hasTof);
        hasCam = Boolean(ctx && ctx.hasCam);
        hasSonar = Boolean(ctx && ctx.hasSonar);
        hasRadar = Boolean(ctx && ctx.hasRadar);
        hasStereo = Boolean(ctx && ctx.hasStereo);
        hasFsrHub = Boolean(ctx && ctx.hasFsrHub);
        hasGps = Boolean(ctx && ctx.hasGps);
        hasIna219 = Boolean(ctx && ctx.hasIna219);
        hasOled = Boolean(ctx && ctx.hasOled);
        hasBuzzer = Boolean(ctx && ctx.hasBuzzer);
        hasAs5600 = Boolean(ctx && ctx.hasAs5600);
        hasI2cMux = Boolean(ctx && ctx.hasI2cMux);
        hasDualUbec = Boolean(ctx && ctx.hasDualUbec);
        DOF_COUNT = (ctx && ctx.dof) === 8 ? 8 : 12;
        frontObsDistMm = Number(ctx && ctx.frontObsDistMm) || 240;
        frontObsHeightMm = Number(ctx && ctx.frontObsHeightMm) || 0;
        leftObsDistMm = ctx && ctx.leftObsDistMm !== undefined ? Number(ctx.leftObsDistMm) : 240;
        rightObsDistMm = ctx && ctx.rightObsDistMm !== undefined ? Number(ctx.rightObsDistMm) : 240;
        centerObsDistMm = ctx && ctx.centerObsDistMm !== undefined ? Number(ctx.centerObsDistMm) : 240;
        currentYawDeg = Number(ctx && ctx.currentYawDeg) || 0;
        lateralZMm = Number(ctx && ctx.lateralZMm) || 0;
        slopeSlipFrac = Number(ctx && ctx.slopeSlipFrac) || 0;
        distanceCm = Number(ctx && ctx.distanceCm) || 0;
        battVoltV = ctx && ctx.battVoltV !== undefined ? Number(ctx.battVoltV) : 8.4;
        servoTempC = ctx && ctx.servoTempC !== undefined ? Number(ctx.servoTempC) : 25.0;
        hasElrsRx = Boolean(ctx && ctx.hasElrsRx);
        gaitId = Number(ctx && ctx.gaitId) || 0;
        baseStepLiftMm = Number(ctx && ctx.baseStepLiftMm) || 24;
        baseStrideMm = Number(ctx && ctx.baseStrideMm) || 30;
        blockedTimer = Number(ctx && ctx.blockedTimer) || 0;
        zSpanMm = Number(ctx && ctx.zSpanMm) || 63;

        outDriveDir = 0;
        outYawRateDeg = 0;
        outStepLiftMm = baseStepLiftMm;
        outStrideMm = 0;
        outGaitFreqHz = 0;
        outSpeedMm = 0;
        outTargetZMm = 0;

        controlStep(dt);

        return {
          driveDir: Math.sign(Number(outDriveDir) || 0),
          yawRateDeg: clampFinite(outYawRateDeg, 360),
          stepLiftMm: clampFinite(outStepLiftMm, 50),
          strideMm: clampFinite(outStrideMm, 60),
          gaitFreqHz: Math.max(0, clampFinite(outGaitFreqHz, 8)),
          speedMm: clampFinite(outSpeedMm, 300),
          targetZMm: clampFinite(outTargetZMm, 80)
        };
      },
      stepGait(ctx) {
        if (!__hasGait) return null;
        const dt = Number(ctx && ctx.dt) || 0.01;
        gaitPhase = Number(ctx && ctx.gaitPhase) || 0;
        gaitId = Number(ctx && ctx.gaitId) || 0;
        outDriveDir = Number(ctx && ctx.driveDir) || 0;
        outStrideMm = Number(ctx && ctx.strideMm) || 0;
        outStepLiftMm = Number(ctx && ctx.stepLiftMm) || 0;
        outGaitFreqHz = Number(ctx && ctx.gaitFreqHz) || 0;

        gaitStep(dt);

        return {
          phase: ((Number(gaitPhase) || 0) % 1 + 1) % 1,
          footX: [0, 1, 2, 3].map(i => clampFinite(outFootX[i] || 0, 80)),
          footLift: [0, 1, 2, 3].map(i => Math.max(0, clampFinite(outFootLift[i] || 0, 50))),
          legOnGround: [0, 1, 2, 3].map(i => Boolean(outLegOnGround[i]))
        };
      },
      stepSelfRight(ctx) {
        if (!__hasSelfRight) return null;
        const dt = Number(ctx && ctx.dt) || 0.01;
        isTipped = Boolean(ctx && ctx.isTipped);
        tippedSec = Number(ctx && ctx.tippedSec) || 0;
        autoSelfRightEnabled = Boolean(ctx && ctx.autoSelfRightEnabled);
        recoverSec = Number(ctx && ctx.recoverSec) || 0;

        selfRightStep(dt);

        return {
          wantRecover: Boolean(outWantRecover),
          recoverStage: Math.max(0, Math.min(2, Math.round(Number(outRecoverStage) || 0)))
        };
      },
      stepIk(ctx) {
        if (!__hasIk) return { servosArmed: false, servoDeg: null };
        const dt = Number(ctx && ctx.dt) || 0.01;
        DOF_COUNT = (ctx && ctx.dof) === 8 ? 8 : 12;
        L1_MM = Math.max(15, Number(ctx && ctx.l1Mm) || 55);
        L2_MM = Math.max(15, Number(ctx && ctx.l2Mm) || 60);
        KNEE_DIR_DOG = (ctx && ctx.kneeDir) !== 'insect';
        const fx = (ctx && ctx.legFootX) || [0, 0, 0, 0];
        const fy = (ctx && ctx.legFootY) || [-88, -88, -88, -88];
        const fz = (ctx && ctx.legFootZ) || [0, 0, 0, 0];
        const sz = (ctx && ctx.legSideZ) || [-1, 1, -1, 1];
        for (let i = 0; i < 4; i++) {
          legFootX[i] = Number(fx[i]) || 0;
          legFootY[i] = Number(fy[i]) || -88;
          legFootZ[i] = Number(fz[i]) || 0;
          legSideZ[i] = Number(sz[i]) || (i % 2 === 0 ? -1 : 1);
        }
        outServosArmed = false;

        ikStep(dt);

        return {
          servosArmed: Boolean(outServosArmed),
          servoDeg: outServoDeg.slice(0, 12).map(v => clampFinite(v, 180))
        };
      },
      getSerialLines() {
        return __serialLogs.slice();
      }
    };
  `;

  try {
    const buildClosure = new Function(factorySource);
    const inst = buildClosure();
    if (inst.hasStabilizeStep) {
      inst.step({
        dt: 0.01,
        targetRoll: 0, targetPitch: 0, targetYaw: 0,
        imuBiasRoll: 0, imuBiasPitch: 0,
        imu: { roll: 0.04, pitch: -0.02, yaw: 0, gyroX: 0.1, gyroY: 0, gyroZ: -0.05 },
        hasGyroStabilizer: true, hasBno085: false, hasFsrHub: false, hasElrsRx: false, busCurrentA: 3.5, ubecSag: false
      });
    }
    if (inst.hasControlStep) {
      inst.stepControl({ dt: 0.01, autoMode: true, cmdForward: 0, cmdTurn: 0, cmdLiftBoost: false, hasVision: true, frontObsDistMm: 240, frontObsHeightMm: 0, hasElrsRx: false, gaitId: 2, baseStepLiftMm: 24, baseStrideMm: 30, blockedTimer: 0, zSpanMm: 63 });
    }
    if (inst.hasGaitStep) {
      inst.stepGait({ dt: 0.01, gaitPhase: 0.1, gaitId: 2, driveDir: 1, strideMm: 30, stepLiftMm: 24, gaitFreqHz: 1.85 });
    }
    if (inst.hasSelfRightStep) {
      inst.stepSelfRight({ dt: 0.01, isTipped: true, tippedSec: 1.2, autoSelfRightEnabled: true, recoverSec: 0 });
    }
    if (inst.hasIkStep) {
      inst.stepIk({ dt: 0.01, l1Mm: 55, l2Mm: 60, kneeDir: 'dog', legFootX: [0, 0, 0, 0], legFootY: [-88, -88, -88, -88], legFootZ: [0, 0, 0, 0], legSideZ: [-1, 1, -1, 1] });
    }
    const freshInst = buildClosure();
    return {
      ok: true,
      hasStabilizeStep: freshInst.hasStabilizeStep,
      hasControlStep: freshInst.hasControlStep,
      hasGaitStep: freshInst.hasGaitStep,
      hasSelfRightStep: freshInst.hasSelfRightStep,
      hasIkStep: freshInst.hasIkStep,
      step: (ctx) => freshInst.step(ctx),
      stepControl: (ctx) => freshInst.stepControl(ctx),
      stepGait: (ctx) => freshInst.stepGait(ctx),
      stepSelfRight: (ctx) => freshInst.stepSelfRight(ctx),
      stepIk: (ctx) => freshInst.stepIk(ctx),
      getSerialLines: () => freshInst.getSerialLines(),
      reset: () => buildClosure()
    };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

export const compileMcuFirmware = compileMcuStabilizer;

export function generateLayoutFirmware(hw = {}) {
  const dof = hw.dof === 8 ? 8 : 12;
  const servoName = hw.servoName || 'MG996R';
  const imuName = hw.hasBno085 ? 'BNO085 9-DOF Quaternion (0x4A)' : 'MPU6050 6-DOF IMU (0x68)';
  const visionTags = [
    hw.hasStereo ? 'OAK-D Stereo' : '',
    hw.hasLidar ? '2D LiDAR' : '',
    hw.hasTof ? 'VL53L5CX 8x8 ToF (0x29)' : '',
    hw.hasRadar ? 'HLK-LD2450 24GHz Radar' : '',
    hw.hasCam ? 'ESP32-S3-CAM' : '',
    hw.hasSonar ? 'HC-SR04' : ''
  ].filter(Boolean);
  const helperTags = [
    hw.hasGyroStabilizer ? 'Active CMG Flywheel' : '',
    hw.hasFsrHub ? '4x Foot FSR' : '',
    hw.hasElrsRx ? 'ELRS 2.4GHz' : '',
    hw.hasGps ? 'NEO-M8N GPS' : '',
    hw.hasIna219 ? 'INA219 Power' : '',
    hw.hasAs5600 ? 'AS5600 Encoders' : '',
    hw.hasI2cMux ? 'PCA9548A Mux' : '',
    hw.hasDualUbec ? 'Dual UBEC' : ''
  ].filter(Boolean);

  const kp = hw.hasBno085 ? '108.0f' : '95.0f';
  const kd = hw.hasBno085 ? '15.5f' : '14.0f';
  const gyroConsts = hw.hasGyroStabilizer
    ? `\nfloat GYRO_KP  = 185.0f;\nfloat GYRO_KD  = 34.0f;`
    : '';
  const gyroBlock = hw.hasGyroStabilizer
    ? `  if (hasGyroStabilizer) {\n    outGyroRollAcc  = (GYRO_KP * rollBoost  * errRoll  - GYRO_KD * fGyroX) * sagScale;\n    outGyroPitchAcc = (GYRO_KP * pitchBoost * errPitch - GYRO_KD * fGyroZ) * sagScale;\n  } else {\n    outGyroRollAcc  = 0.0f;\n    outGyroPitchAcc = 0.0f;\n  }`
    : `  // No flywheel CMG mounted in this layout\n  outGyroRollAcc  = 0.0f;\n  outGyroPitchAcc = 0.0f;`;

  const hasVision = Boolean(hw.hasVision || visionTags.length);
  const visionCtrlBlock = hasVision
    ? `  // Active Vision (${visionTags.join(', ')}) + Odometry Obstacle Memory for rear legs\n  if (hasVision && frontObsHeightMm > 0.0f && frontObsDistMm < 130.0f) {\n    memObsH = frontObsHeightMm;\n    memObsDistCm = distanceCm;\n  }\n  float effObsH = frontObsHeightMm;\n  if (memObsH > effObsH && fabs(distanceCm - memObsDistCm) <= 16.0f) {\n    effObsH = memObsH;\n  }\n  if (autoMode && hasVision && effObsH > 0.0f) {\n    float visionLift = effObsH + 10.0f;\n    if (visionLift > lift) lift = visionLift;\n    if (frontObsDistMm > 0.0f && frontObsDistMm < 95.0f) {\n      strideScale = 0.80f;\n      freqScale = 0.88f;\n    }\n  }`
    : `  // No vision sensors mounted — blind open-loop stride/lift`;

  const obsMemDecls = hasVision
    ? `\nstatic float memObsH      = 0.0f;\nstatic float memObsDistCm = -999.0f;`
    : '';

  const visionAvoidBlock = hasVision
    ? `      if (hasVision && centerObsDistMm < 140.0f) {\n        float sideDiff = leftObsDistMm - rightObsDistMm;\n        bool canGoAround = (fabs(sideDiff) > 16.0f) || (max(leftObsDistMm, rightObsDistMm) > centerObsDistMm + 18.0f);\n        if (canGoAround) {\n          avoidDir = (fabs(sideDiff) > 16.0f)\n            ? ((sideDiff >= 0.0f) ? 1.0f : -1.0f)\n            : (lateralZMm >= 0.0f ? 1.0f : -1.0f);\n          steerHoldTimer = 0.25f;\n          outYawRateDeg = constrain((avoidDir * 26.0f - currentYawDeg) * 2.8f, -45.0f, 45.0f);\n          strideScale = min(strideScale, 0.82f);\n          triggeredAvoid = true;\n        } else {\n          outYawRateDeg = constrain(-currentYawDeg * 2.2f, -32.0f, 32.0f);\n          triggeredAvoid = true;\n        }\n      }\n`
    : '';

  const fsrCtrlBlock = hw.hasFsrHub
    ? `\n  if (hasFsrHub && slopeSlipFrac > 0.15f) {\n    strideScale *= 0.85f;\n    freqScale *= 0.90f;\n  }`
    : '';

  const ikAbductionBlock = dof === 8
    ? `    // 8-DOF (2 servos/leg): hip abduction locked to 0 deg\n    outServoDeg[i * 3 + 0] = 0.0f;`
    : `    float rawAb = atan2(dz * sz, max(8.0f, -dy));\n    float abRad = constrain(rawAb, -0.52f, 0.52f);\n    outServoDeg[i * 3 + 0] = abRad * RAD_TO_DEG;`;

  const yawRateVal = hw.hasElrsRx ? '85.0f' : '65.0f';

  return `// Auto-Generated Layout-Specific Firmware (${hw.presetLabel || 'Custom Layout'})
// Build: ${dof}-DOF · ${servoName} · ${imuName}
// Sensors: ${visionTags.length ? visionTags.join(', ') : 'None (Blind)'}${helperTags.length ? ' · Helpers: ' + helperTags.join(', ') : ''}

float KP_ROLL  = ${kp};
float KD_ROLL  = ${kd};
float KP_PITCH = ${kp};
float KD_PITCH = ${kd};
float KI_TILT  = 4.0f;${gyroConsts}

static float rollInt  = 0.0f;
static float pitchInt = 0.0f;
static float fGyroX   = 0.0f;
static float fGyroZ   = 0.0f;

// ---- 1. Stabilization (${imuName}) ----
void stabilizeStep(float dt) {
  float calRoll  = imuRoll  - imuBiasRoll;
  float calPitch = imuPitch - imuBiasPitch;
  float errRoll  = targetRoll  - calRoll;
  float errPitch = targetPitch - calPitch;

  float alpha = constrain(dt * 28.0f, 0.15f, 0.85f);
  fGyroX += alpha * (gyroX - fGyroX);
  fGyroZ += alpha * (gyroZ - fGyroZ);

  if (fabs(errRoll) < 0.008f || errRoll * rollInt < 0.0f) rollInt *= 0.88f;
  if (fabs(errPitch) < 0.008f || errPitch * pitchInt < 0.0f) pitchInt *= 0.88f;
  rollInt  = constrain(rollInt  + errRoll  * dt, -0.18f, 0.18f);
  pitchInt = constrain(pitchInt + errPitch * dt, -0.18f, 0.18f);

  float rollBoost  = 1.0f + min(0.85f, fabs(errRoll)  * 1.8f);
  float pitchBoost = 1.0f + min(0.85f, fabs(errPitch) * 1.8f);
  float sagScale   = (ubecSag || servoTempC >= 65.0f) ? 0.78f : 1.0f;

  outRollAcc  = (KP_ROLL  * rollBoost  * errRoll  + KI_TILT * rollInt  - KD_ROLL  * fGyroX) * sagScale;
  outPitchAcc = (KP_PITCH * pitchBoost * errPitch + KI_TILT * pitchInt - KD_PITCH * fGyroZ) * sagScale;

${gyroBlock}
}

static float steerHoldTimer = 0.0f;
static float backOffTimer   = 0.0f;
static float avoidDir       = 1.0f;
static float blockAccum     = 0.0f;
static float climbTimer     = 0.0f;
static int   climbTries     = 0;
static bool  wasBlocked     = false;${obsMemDecls}

// ---- 2. Drive & Sensor Fusion Control ----
void controlStep(float dt) {
  outYawRateDeg = 0.0f;

  if (gaitId == 0) {
    outDriveDir = 0;
  } else if (autoMode) {
    outDriveDir = 1;
  } else {
    outDriveDir = (cmdForward > 0.1f) ? 1 : ((cmdForward < -0.1f) ? -1 : 0);
  }

  float lift = baseStepLiftMm;
  float strideScale = 1.0f;
  float freqScale = 1.0f;
${visionCtrlBlock}${fsrCtrlBlock}
  if (fabs(cmdTurn) > 0.05f) {
    outYawRateDeg = cmdTurn * ${yawRateVal};
    steerHoldTimer = 0.0f;
    backOffTimer = 0.0f;
    blockAccum = 0.0f;
    climbTimer = 0.0f;
    climbTries = 0;
  } else if (autoMode && gaitId != 0) {
    bool blockedNow = blockedTimer > 0.0f;
    bool newBlock = blockedNow && !wasBlocked;
    wasBlocked = blockedNow;
    if (blockedNow) {
      blockAccum += dt;
    } else {
      blockAccum = max(0.0f, blockAccum - dt * 0.5f);
    }

    // 1) A foot or shin hit something: first try to climb it with maximum
    //    foot lift and shorter, slower steps, and remember that for a while.
    if (newBlock && backOffTimer <= 0.0f) {
      climbTries++;
      climbTimer = 1.6f;
    }
    if (climbTimer > 0.0f) {
      climbTimer = max(0.0f, climbTimer - dt);
      lift = max(lift, 36.0f);
      strideScale = min(strideScale, 0.7f);
      freqScale = min(freqScale, 0.85f);
      if (climbTimer <= 0.0f) climbTries = 0;   // no new hits for 1.6 s: obstacle cleared
    }

    // 2) Only back off when climbing keeps failing, the body stays jammed,
    //    or vision says the obstacle is taller than the legs can step over.
    bool tooTall = hasVision && frontObsHeightMm > 34.0f && centerObsDistMm < 145.0f;
    if (blockedNow && backOffTimer <= 0.0f && (climbTries >= 3 || blockAccum >= 1.2f || (tooTall && newBlock))) {
      avoidDir = (leftObsDistMm > rightObsDistMm + 8.0f)
        ? 1.0f
        : ((rightObsDistMm > leftObsDistMm + 8.0f)
          ? -1.0f
          : (lateralZMm >= 0.0f ? 1.0f : -1.0f));
      backOffTimer = 0.45f;
      steerHoldTimer = 0.9f;
      climbTries = 0;
      climbTimer = 0.0f;
      blockAccum = 0.0f;
    }
    if (backOffTimer > 0.0f) {
      backOffTimer = max(0.0f, backOffTimer - dt);
      outDriveDir = -1;
      strideScale = 0.55f;
      lift = max(lift, 32.0f);
      outYawRateDeg = constrain((avoidDir * 28.0f - currentYawDeg) * 3.0f, -48.0f, 48.0f);
    } else {
      bool triggeredAvoid = false;
${visionAvoidBlock}      if (!triggeredAvoid) {
        if (steerHoldTimer > 0.0f) {
          // Keep the avoid heading until the obstacle is beside us, not ahead again
          steerHoldTimer = max(0.0f, steerHoldTimer - dt);
          outYawRateDeg = constrain((avoidDir * 24.0f - currentYawDeg) * 2.8f, -42.0f, 42.0f);
        } else {
          bool returnBlocked = (lateralZMm > 8.0f && leftObsDistMm < 95.0f) || (lateralZMm < -8.0f && rightObsDistMm < 95.0f);
          if (returnBlocked) {
            outYawRateDeg = constrain((0.0f - currentYawDeg) * 2.5f, -38.0f, 38.0f);
          } else {
            float desiredYaw = constrain(lateralZMm * 0.45f, -26.0f, 26.0f);
            outYawRateDeg = constrain((desiredYaw - currentYawDeg) * 2.6f, -45.0f, 45.0f);
          }
        }
      }
    }
  }
  if (cmdLiftBoost) lift += 12.0f;
  outStepLiftMm = constrain(lift, 10.0f, 36.0f);
  outStrideMm   = (outDriveDir == 0) ? 0.0f : (baseStrideMm * strideScale);
  outTargetZMm  = 0.0f;

  if (gaitId == 2) {
    outGaitFreqHz = 1.85f * freqScale;
  } else if (gaitId == 3) {
    outGaitFreqHz = 2.10f * freqScale;
  } else if (gaitId == 4) {
    outGaitFreqHz = 1.35f * freqScale;
    outTargetZMm  = -zSpanMm * 0.22f;
  } else if (gaitId == 1) {
    outGaitFreqHz = 1.15f * freqScale;
  } else {
    outGaitFreqHz = 0.0f;
  }
}

// ---- 3. Gait Trajectory (Cycloidal Swing) ----
void gaitStep(float dt) {
  if (outDriveDir == 0 || gaitId == 0) {
    for (int i = 0; i < 4; i++) {
      outFootX[i] = 0.0f;
      outFootLift[i] = 0.0f;
      outLegOnGround[i] = true;
    }
    if (gaitId == 4) outLegOnGround[1] = false;
    return;
  }

  gaitPhase = gaitPhase + dt * outGaitFreqHz * outDriveDir;
  while (gaitPhase >= 1.0f) gaitPhase -= 1.0f;
  while (gaitPhase < 0.0f)  gaitPhase += 1.0f;

  float duty = (gaitId == 2 || gaitId == 3) ? 0.50f : ((gaitId == 1) ? 0.75f : 0.70f);
  float phaseOff[4] = {0.0f, 0.5f, 0.5f, 0.0f};
  if (gaitId == 1) {
    phaseOff[0] = 0.0f; phaseOff[1] = 0.5f; phaseOff[2] = 0.25f; phaseOff[3] = 0.75f;
  } else if (gaitId == 3) {
    phaseOff[0] = 0.0f; phaseOff[1] = 0.0f; phaseOff[2] = 0.5f;  phaseOff[3] = 0.5f;
  } else if (gaitId == 4) {
    phaseOff[0] = 0.0f; phaseOff[1] = 0.0f; phaseOff[2] = 0.667f; phaseOff[3] = 0.333f;
  }

  for (int i = 0; i < 4; i++) {
    if (gaitId == 4 && i == 1) {
      outFootX[1] = 0.0f;
      outFootLift[1] = 24.0f;
      outLegOnGround[1] = false;
      continue;
    }
    float p = gaitPhase + phaseOff[i];
    if (p >= 1.0f) p -= 1.0f;
    if (p < duty) {
      outFootX[i] = outStrideMm * (1.0f - 2.0f * (p / duty));
      outFootLift[i] = 0.0f;
      outLegOnGround[i] = true;
    } else {
      float u = (p - duty) / (1.0f - duty);
      float s = u - sin(2.0f * PI * u) / (2.0f * PI);
      outFootX[i] = outStrideMm * (-1.0f + 2.0f * s);
      outFootLift[i] = sin(u * PI) * outStepLiftMm;
      outLegOnGround[i] = false;
    }
  }
}

// ---- 4. Self-Righting ----
void selfRightStep(float dt) {
  if (!isTipped && recoverSec <= 0.0f) {
    outWantRecover = false;
    outRecoverStage = 0;
    return;
  }
  outWantRecover = autoSelfRightEnabled && (tippedSec >= 1.05f);
  if (recoverSec < 0.45f)      outRecoverStage = 0;
  else if (recoverSec < 1.25f) outRecoverStage = 1;
  else                         outRecoverStage = 2;
}

// ---- 5. ${dof}-DOF Inverse Kinematics (${dof === 8 ? '2 Servos/Leg' : '3 Servos/Leg'}) ----
void ikStep(float dt) {
  outServosArmed = true;
  for (int i = 0; i < 4; i++) {
    float dx = legFootX[i];
    float dy = legFootY[i];
    float dz = legFootZ[i];
    float sz = legSideZ[i];

${ikAbductionBlock}
    float planarY = -sqrt(dy * dy + dz * dz);
    float rawDist = sqrt(dx * dx + planarY * planarY);
    float dist = constrain(rawDist, fabs(L1_MM - L2_MM) + 1.0f, L1_MM + L2_MM - 1.0f);

    float baseAngle = atan2(dx, -planarY);
    float cosA = constrain((L1_MM * L1_MM + dist * dist - L2_MM * L2_MM) / (2.0f * L1_MM * dist), -1.0f, 1.0f);
    float bend = acos(cosA);
    float thighRad = constrain(KNEE_DIR_DOG ? (baseAngle - bend) : (baseAngle + bend), -1.45f, 1.65f);

    float cosK = constrain((L1_MM * L1_MM + L2_MM * L2_MM - dist * dist) / (2.0f * L1_MM * L2_MM), -1.0f, 1.0f);
    float kneeAng = constrain(PI - acos(cosK), 0.35f, 2.53f);
    float shinRad = KNEE_DIR_DOG ? (thighRad + kneeAng) : (thighRad - kneeAng);

    outServoDeg[i * 3 + 1] = thighRad * RAD_TO_DEG;
    outServoDeg[i * 3 + 2] = shinRad * RAD_TO_DEG;
  }
}
`;
}

export function exportArduinoIno(cppSource, hwInfo = {}) {
  const loopHz = Math.max(20, Number(hwInfo.loopHz) || 100);
  const imuType = hwInfo.hasBno085 ? 'BNO085 (I2C 0x4A)' : 'MPU6050 (I2C 0x68)';
  const periodUs = Math.round(1000000 / loopHz);
  const biasRoll = (Number(hwInfo.imuBiasRollRad) || 0).toFixed(4);
  const biasPitch = (Number(hwInfo.imuBiasPitchRad) || 0).toFixed(4);
  const trims = Array.isArray(hwInfo.servoTrimDeg) ? hwInfo.servoTrimDeg : [0, 0, 0, 0];
  const l1Mm = (Number(hwInfo.l1Mm) || 55).toFixed(1);
  const l2Mm = (Number(hwInfo.l2Mm) || 60).toFixed(1);
  const dof = hwInfo.dof === 8 ? 8 : 12;
  const boardName = hwInfo.hasCam && dof === 8 ? 'Freenove ESP32-S3-CAM' : 'ESP32 DevKit';
  const radarHint = hwInfo.hasRadar ? '\n// + HLK-LD2450 24GHz mmWave Radar: Serial1 @ 256000 baud' : '';
  const tofHint = hwInfo.hasTof ? '\n// + VL53L5CX 8x8 ToF Depth Sensor: I2C 0x29' : '';

  return `// Quadruped Lab — Complete Real Hardware Firmware Export (.ino)
// Target MCU: ${boardName} + PCA9685 + ${imuType} (${dof}-DOF)${radarHint}${tofHint}
// Loop Rate: ${loopHz} Hz (${periodUs} us)

#include <Wire.h>
#include <math.h>
#include <Adafruit_PWMServoDriver.h>

Adafruit_PWMServoDriver pwm = Adafruit_PWMServoDriver(0x40);

// Calibrated Hardware Offsets
int DOF_COUNT = ${dof};
float imuBiasRoll = ${biasRoll}f;
float imuBiasPitch = ${biasPitch}f;
float SERVO_TRIM_DEG[4] = {${trims.map(v => Number(v || 0).toFixed(1) + 'f').join(', ')}};

// Live Sensor & Control Globals
float imuRoll = 0.0f, imuPitch = 0.0f, imuYaw = 0.0f;
float gyroX = 0.0f, gyroY = 0.0f, gyroZ = 0.0f;
float targetRoll = 0.0f, targetPitch = 0.0f, targetYaw = 0.0f;
bool hasGyroStabilizer = ${hwInfo.hasGyroStabilizer ? 'true' : 'false'};
bool hasBno085 = ${hwInfo.hasBno085 ? 'true' : 'false'};
bool hasFsrHub = ${hwInfo.hasFsrHub ? 'true' : 'false'};
bool hasElrsRx = ${hwInfo.hasElrsRx ? 'true' : 'false'};
bool hasLidar = ${hwInfo.hasLidar ? 'true' : 'false'};
bool hasTof = ${hwInfo.hasTof ? 'true' : 'false'};
bool hasCam = ${hwInfo.hasCam ? 'true' : 'false'};
bool hasSonar = ${hwInfo.hasSonar ? 'true' : 'false'};
bool hasRadar = ${hwInfo.hasRadar ? 'true' : 'false'};
bool hasStereo = ${hwInfo.hasStereo ? 'true' : 'false'};
bool hasGps = ${hwInfo.hasGps ? 'true' : 'false'};
bool hasIna219 = ${hwInfo.hasIna219 ? 'true' : 'false'};
bool hasOled = ${hwInfo.hasOled ? 'true' : 'false'};
bool hasBuzzer = ${hwInfo.hasBuzzer ? 'true' : 'false'};
bool hasAs5600 = ${hwInfo.hasAs5600 ? 'true' : 'false'};
bool hasI2cMux = ${hwInfo.hasI2cMux ? 'true' : 'false'};
bool hasDualUbec = ${hwInfo.hasDualUbec ? 'true' : 'false'};
bool ubecSag = false;
float busCurrentA = 0.0f, battVoltV = 8.4f, servoTempC = 25.0f, slopeSlipFrac = 0.0f, distanceCm = 0.0f;
float outRollAcc = 0.0f, outPitchAcc = 0.0f, outGyroRollAcc = 0.0f, outGyroPitchAcc = 0.0f;

bool autoMode = true, cmdLiftBoost = false, hasVision = ${hwInfo.hasVision ? 'true' : 'false'};
float cmdForward = 0.0f, cmdTurn = 0.0f, frontObsDistMm = 240.0f, frontObsHeightMm = 0.0f;
float leftObsDistMm = 240.0f, rightObsDistMm = 240.0f, centerObsDistMm = 240.0f, currentYawDeg = 0.0f, lateralZMm = 0.0f;
int gaitId = 2;
float baseStepLiftMm = 24.0f, baseStrideMm = 30.0f, blockedTimer = 0.0f, zSpanMm = 63.0f;
int outDriveDir = 0;
float outYawRateDeg = 0.0f, outStepLiftMm = 24.0f, outStrideMm = 0.0f, outGaitFreqHz = 0.0f, outSpeedMm = 0.0f, outTargetZMm = 0.0f;
float gaitPhase = 0.0f;
float outFootX[4] = {0, 0, 0, 0};
float outFootLift[4] = {0, 0, 0, 0};
bool outLegOnGround[4] = {true, true, true, true};
bool isTipped = false, autoSelfRightEnabled = true, outWantRecover = false;
float tippedSec = 0.0f, recoverSec = 0.0f;
int outRecoverStage = 0;
float L1_MM = ${l1Mm}f, L2_MM = ${l2Mm}f;
bool KNEE_DIR_DOG = ${hwInfo.kneeDir !== 'insect' ? 'true' : 'false'};
float legFootX[4] = {0, 0, 0, 0}, legFootY[4] = {-88, -88, -88, -88}, legFootZ[4] = {0, 0, 0, 0}, legSideZ[4] = {-1, 1, -1, 1};
bool outServosArmed = false;
float outServoDeg[12] = {0};

// --- Edited 3D Studio Complete ESP32 Firmware ---
${String(cppSource || DEFAULT_MCU_SKETCH).trim()}
// -------------------------------------------------

unsigned long lastMicros = 0;

void readImuSample() {
  Wire.beginTransmission(${hwInfo.hasBno085 ? '0x4A' : '0x68'});
  Wire.write(0x3B);
  Wire.endTransmission(false);
  Wire.requestFrom(${hwInfo.hasBno085 ? '0x4A' : '0x68'}, 6, true);
  // TODO: Feed calibrated Madgwick / BNO08x quaternion readout into imuRoll, imuPitch, gyroX, gyroZ
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  Wire.setClock(400000);
  pwm.begin();
  pwm.setPWMFreq(50);
  lastMicros = micros();
}

void loop() {
  unsigned long now = micros();
  if (now - lastMicros < ${periodUs}UL) return;
  float dt = (now - lastMicros) * 1e-6f;
  lastMicros = now;

  readImuSample();
  controlStep(dt);
  gaitStep(dt);
  stabilizeStep(dt);
  ikStep(dt);
  selfRightStep(dt);
}
`;
}
