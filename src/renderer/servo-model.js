// Hobby-servo figures and leg kinematics shared by the physics benches.
// No physics engine in here, so any bundle can use it.

// Approximate vendor figures. stallNm and freeRadS are at ratedV and scale
// linearly with supply voltage; current at stall scales the same way.
// armatureKgM2 (rotor inertia seen through the gearbox) is an estimate.
export const SERVO_SPECS = {
  mg90s: {
    label: 'MG90S', ratedV: 6.0, stallNm: 0.216, freeRadS: 13.1,
    stallA: 0.7, idleA: 0.01, deadbandDeg: 0.6, lashDeg: 1.5, massKg: 0.0134, armatureKgM2: 0.0002
  },
  mg996r: {
    label: 'MG996R', ratedV: 6.0, stallNm: 1.079, freeRadS: 7.48,
    stallA: 2.5, idleA: 0.01, deadbandDeg: 0.5, lashDeg: 1.0, massKg: 0.055, armatureKgM2: 0.001
  },
  ds3218: {
    label: 'DS3218', ratedV: 6.8, stallNm: 2.109, freeRadS: 7.48,
    stallA: 3.0, idleA: 0.01, deadbandDeg: 0.3, lashDeg: 0.7, massKg: 0.060, armatureKgM2: 0.0012
  }
};

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function wrapAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

// Rotate vector v by unit quaternion q.
export function rotateVec(q, v) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx)
  };
}

/**
 * Two-link sagittal IK. Foot target (x forward, y up) relative to the hip pitch axis.
 * Angles are 0 with the leg hanging straight down; positive swings the link forward.
 * kneeDir 'dog' puts the knee behind the hip-foot line, 'insect' in front.
 */
export function solveLegIk(footX, footY, l1, l2, kneeDir = 'dog') {
  const reachMax = l1 + l2 - 1e-4;
  const reachMin = Math.abs(l1 - l2) + 1e-4;
  let d = Math.hypot(footX, footY);
  const reachable = d <= reachMax && d >= reachMin;
  d = clamp(d, reachMin, reachMax);
  const phi = Math.atan2(footX, -footY);
  const alpha = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const beta = Math.acos(clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
  const kneeBend = Math.PI - beta;
  return kneeDir === 'insect'
    ? { hip: phi + alpha, knee: -kneeBend, reachable }
    : { hip: phi - alpha, knee: kneeBend, reachable };
}

// Servo UBEC ratings: continuous amps -> typical module mass (g). The rating sets where the
// rail starts to fold back; a bigger UBEC is heavier, and that mass sits at the UBEC's slot.
export const UBEC_RATINGS = [
  { amps: 8, massG: 22, label: '8 A' },
  { amps: 10, massG: 30, label: '10 A' },
  { amps: 20, massG: 48, label: '20 A' }
];
export const DEFAULT_UBEC_A = 20;
