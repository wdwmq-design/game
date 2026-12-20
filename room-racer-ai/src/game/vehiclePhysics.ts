import type { BonusObstacle, SceneData } from '../types/schemas';
import type { UnifiedControlState } from './input/UnifiedInput';

/**
 * Convention: heading 0 faces world +Z; forward = (sin h, cos h).
 * Positive heading rotates toward +X (matches three.js rotation.y).
 * steer > 0 means turn right, which DEcreases heading.
 */
export interface VehicleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  steerAngle: number;
  speed: number;
  wheelSpin: number;
  /** nose-up positive */
  pitch: number;
  /** +local X side up positive */
  roll: number;
  nitroEnergy: number;
  collisionCooldown: number;
}

export const CAR = {
  length: 0.45,
  width: 0.28,
  radius: 0.24,
  wheelBase: 0.3,
  wheelRadius: 0.055,
  maxSpeed: 7.5,
  nitroMult: 1.45,
  reverseSpeed: 3.5,
  accel: 11,
  nitroAccel: 16,
  coast: 3.5,
  brakeDecel: 5,
  reverseBrake: 18,
  grip: 9,
  driftGrip: 1.6,
  maxSteer: 0.5,
  maxYawRate: 3.4,
  collisionCooldown: 0.45,
} as const;

export function createVehicleState(x = 0, z = 0, heading = 0): VehicleState {
  return {
    x, y: 0, z, vx: 0, vz: 0, heading, steerAngle: 0, speed: 0,
    wheelSpin: 0, pitch: 0, roll: 0, nitroEnergy: 100, collisionCooldown: 0,
  };
}

const approach = (v: number, target: number, step: number): number =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);

const damp = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

/** Removes inward normal velocity (n points out of the obstacle). Returns impact speed. */
function slideOff(s: VehicleState, nx: number, nz: number): number {
  const vn = s.vx * nx + s.vz * nz;
  if (vn >= 0) return 0;
  s.vx -= vn * nx * 1.08;
  s.vz -= vn * nz * 1.08;
  return -vn;
}

function collideObb(s: VehicleState, o: SceneData['objects'][number]): number {
  const c = Math.cos(o.rotation_y);
  const sn = Math.sin(o.rotation_y);
  const dx = s.x - o.position.x;
  const dz = s.z - o.position.z;
  const lx = dx * c - dz * sn;
  const lz = dx * sn + dz * c;
  const hx = o.width / 2;
  const hz = o.depth / 2;
  const cx = Math.max(-hx, Math.min(hx, lx));
  const cz = Math.max(-hz, Math.min(hz, lz));
  let nx = lx - cx;
  let nz = lz - cz;
  const dist = Math.hypot(nx, nz);
  let push: number;
  if (dist > 1e-6) {
    if (dist >= CAR.radius) return 0;
    push = CAR.radius - dist;
    nx /= dist;
    nz /= dist;
  } else {
    // Center inside box: exit through the nearest face.
    const px = hx - Math.abs(lx);
    const pz = hz - Math.abs(lz);
    if (px < pz) { nx = Math.sign(lx) || 1; nz = 0; push = px + CAR.radius; }
    else { nx = 0; nz = Math.sign(lz) || 1; push = pz + CAR.radius; }
  }
  const wx = nx * c + nz * sn;
  const wz = -nx * sn + nz * c;
  s.x += wx * push;
  s.z += wz * push;
  return slideOff(s, wx, wz);
}

function collideCircle(s: VehicleState, b: BonusObstacle): number {
  const dx = s.x - b.x;
  const dz = s.z - b.z;
  const dist = Math.hypot(dx, dz);
  const minD = CAR.radius + b.radius;
  if (dist >= minD) return 0;
  const nx = dist > 1e-6 ? dx / dist : 1;
  const nz = dist > 1e-6 ? dz / dist : 0;
  s.x += nx * (minD - dist);
  s.z += nz * (minD - dist);
  return slideOff(s, nx, nz);
}

function clampBounds(s: VehicleState, w: number, d: number): number {
  const mx = w / 2 - CAR.radius;
  const mz = d / 2 - CAR.radius;
  let impact = 0;
  if (s.x > mx) { s.x = mx; impact = Math.max(impact, slideOff(s, -1, 0)); }
  if (s.x < -mx) { s.x = -mx; impact = Math.max(impact, slideOff(s, 1, 0)); }
  if (s.z > mz) { s.z = mz; impact = Math.max(impact, slideOff(s, 0, -1)); }
  if (s.z < -mz) { s.z = -mz; impact = Math.max(impact, slideOff(s, 0, 1)); }
  return impact;
}

function applyRamp(s: VehicleState, objects: SceneData['objects'], dt: number): void {
  let targetY = 0;
  let targetPitch = 0;
  let targetRoll = 0;
  let onRamp = false;
  for (const o of objects) {
    if (o.type !== 'ramp') continue;
    const c = Math.cos(o.rotation_y);
    const sn = Math.sin(o.rotation_y);
    const dx = s.x - o.position.x;
    const dz = s.z - o.position.z;
    const lx = dx * c - dz * sn;
    const lz = dx * sn + dz * c;
    if (Math.abs(lx) > o.width / 2 || Math.abs(lz) > o.depth / 2) continue;
    onRamp = true;
    const slope = o.height / o.depth;
    targetY = o.height * ((lz + o.depth / 2) / o.depth);
    // Ramp climb direction (local +Z) in world space.
    const gx = Math.sin(o.rotation_y) * slope;
    const gz = Math.cos(o.rotation_y) * slope;
    const fx = Math.sin(s.heading);
    const fz = Math.cos(s.heading);
    targetPitch = Math.atan(gx * fx + gz * fz);
    targetRoll = Math.atan(gx * fz - gz * fx);
    break;
  }
  const k = damp(onRamp ? 20 : 8, dt);
  s.y += (targetY - s.y) * k;
  s.pitch += (targetPitch - s.pitch) * k;
  s.roll += (targetRoll - s.roll) * k;
}

/** Advances the vehicle in place. Returns true when a (cooldown-gated) collision registered. */
export function stepVehicle(
  s: VehicleState,
  control: UnifiedControlState,
  rawDt: number,
  sceneData: SceneData,
  bonusObstacles: BonusObstacle[] = []
): boolean {
  const dt = Math.min(rawDt, 1 / 30);
  if (dt <= 0) return false;

  const fx = Math.sin(s.heading);
  const fz = Math.cos(s.heading);
  const lx = fz;
  const lz = -fx;
  let vF = s.vx * fx + s.vz * fz;
  let vL = s.vx * lx + s.vz * lz;

  // Nitro
  const nitroActive =
    control.nitro && s.nitroEnergy > 0 && control.throttle > 0.05 && !control.emergencyStop;
  s.nitroEnergy = nitroActive
    ? Math.max(0, s.nitroEnergy - 35 * dt)
    : Math.min(100, s.nitroEnergy + (control.nitro ? 4 : 12) * dt);

  // Longitudinal
  const throttle = Math.max(-1, Math.min(1, control.throttle));
  if (control.emergencyStop) {
    vF = approach(vF, 0, 30 * dt);
    vL = approach(vL, 0, 30 * dt);
  } else if (Math.abs(throttle) > 0.02) {
    const top = CAR.maxSpeed * (nitroActive ? CAR.nitroMult : 1);
    const target = throttle > 0 ? throttle * top : throttle * CAR.reverseSpeed;
    const reversing = vF * target < -0.05;
    const rate = reversing ? CAR.reverseBrake : nitroActive ? CAR.nitroAccel : CAR.accel;
    vF = approach(vF, target, rate * dt);
  } else {
    vF = approach(vF, 0, (control.brake ? CAR.brakeDecel : CAR.coast) * dt);
  }

  // Lateral tire friction (handbrake releases the rear -> drift)
  const grip = control.brake ? CAR.driftGrip : CAR.grip;
  vL *= Math.exp(-grip * dt);

  // Speed-scaled steering
  const maxSteer = CAR.maxSteer / (1 + 0.18 * Math.abs(vF));
  const steerTarget = Math.max(-1, Math.min(1, control.steer)) * maxSteer;
  s.steerAngle += (steerTarget - s.steerAngle) * damp(12, dt);

  // Rebuild world velocity with the pre-rotation axes, then rotate heading.
  s.vx = fx * vF + lx * vL;
  s.vz = fz * vF + lz * vL;

  let yaw = -(vF / CAR.wheelBase) * Math.tan(s.steerAngle);
  if (control.brake) yaw *= 1.35;
  s.heading += Math.max(-CAR.maxYawRate, Math.min(CAR.maxYawRate, yaw)) * dt;

  s.x += s.vx * dt;
  s.z += s.vz * dt;

  // Collisions
  let impact = 0;
  for (const o of sceneData.objects) {
    if (o.obstacle) impact = Math.max(impact, collideObb(s, o));
  }
  for (const b of bonusObstacles) impact = Math.max(impact, collideCircle(s, b));
  const env = sceneData.environment;
  impact = Math.max(impact, clampBounds(s, env.width, env.depth));

  applyRamp(s, sceneData.objects, dt);

  const fwdNow = Math.sin(s.heading);
  const fzNow = Math.cos(s.heading);
  s.speed = Math.hypot(s.vx, s.vz);
  s.wheelSpin += ((s.vx * fwdNow + s.vz * fzNow) * dt) / CAR.wheelRadius;

  s.collisionCooldown = Math.max(0, s.collisionCooldown - dt);
  if (impact > 0.2 && s.collisionCooldown <= 0) {
    s.collisionCooldown = CAR.collisionCooldown;
    return true;
  }
  return false;
}
