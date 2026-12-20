import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import type { ControlMode } from '../input/UnifiedInput';

export type GestureMode = Exclude<ControlMode, 'keyboard'>;
export type DiscreteGesture = 'STOP' | 'ACCEL' | 'BRAKE' | 'NITRO' | 'NONE';

export interface RecognizedFrame {
  gesture: DiscreteGesture;
  /** Raw (unsmoothed) steering, -1 (left) .. +1 (right), deadzone applied. */
  steer: number;
}

export const STEER_DEADZONE = 0.12;
/** Hand tilt / roll (radians) that maps to full lock (~40 degrees). */
export const MAX_STEER_ANGLE = 0.7;

// Landmark indices (MediaPipe hand model)
const WRIST = 0;
const THUMB_MCP = 2;
const THUMB_IP = 3;
const THUMB_TIP = 4;
const INDEX_MCP = 5;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const MIDDLE_TIP = 12;
const RING_MCP = 13;
const RING_TIP = 16;
const PINKY_MCP = 17;
const PINKY_TIP = 20;

/** Landmarks are normalised to the frame; scale x by the 4:3 aspect so distances/angles are isotropic. */
const ASPECT = 4 / 3;
const EXTENDED_RATIO = 1.45;
const MIN_PALM = 0.03;

type Pt = { x: number; y: number };
const pt = (l: NormalizedLandmark): Pt => ({ x: l.x * ASPECT, y: l.y });
const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Wraps an angle to the open half-turn (-PI/2, PI/2]: a line has no direction. */
function wrapHalfTurn(a: number): number {
  let d = a % Math.PI;
  if (d > Math.PI / 2) d -= Math.PI;
  else if (d <= -Math.PI / 2) d += Math.PI;
  return d;
}

export function applyDeadzone(value: number, deadzone = STEER_DEADZONE): number {
  const v = Math.max(-1, Math.min(1, value));
  const mag = Math.abs(v);
  if (mag <= deadzone) return 0;
  return Math.sign(v) * ((mag - deadzone) / (1 - deadzone));
}

/**
 * Hand tilt from wrist -> middle-MCP, measured against screen-up in MIRRORED space
 * (the webcam image is not flipped, so tilting toward your right is +).
 */
export function computeTilt(lm: NormalizedLandmark[]): number {
  const w = pt(lm[WRIST]);
  const m = pt(lm[MIDDLE_MCP]);
  return Math.atan2(-(m.x - w.x), -(m.y - w.y));
}

/**
 * Roll of the index-MCP -> pinky-MCP line in mirrored space (+ = clockwise as seen in a mirror).
 * Direction-agnostic: works for either hand and palm/back facing the camera.
 */
export function computeRoll(lm: NormalizedLandmark[]): number {
  const a = pt(lm[INDEX_MCP]);
  const b = pt(lm[PINKY_MCP]);
  return Math.atan2(b.y - a.y, -(b.x - a.x));
}

function palmSize(lm: NormalizedLandmark[]): number {
  return dist(pt(lm[WRIST]), pt(lm[MIDDLE_MCP]));
}

function fingerExtended(lm: NormalizedLandmark[], tip: number, mcp: number): boolean {
  const w = pt(lm[WRIST]);
  return dist(w, pt(lm[tip])) > EXTENDED_RATIO * dist(w, pt(lm[mcp]));
}

function classifyDiscrete(lm: NormalizedLandmark[]): DiscreteGesture {
  const palm = palmSize(lm);
  const index = fingerExtended(lm, INDEX_TIP, INDEX_MCP);
  const middle = fingerExtended(lm, MIDDLE_TIP, MIDDLE_MCP);
  const ring = fingerExtended(lm, RING_TIP, RING_MCP);
  const pinky = fingerExtended(lm, PINKY_TIP, PINKY_MCP);

  if (index && middle && ring && pinky) return 'STOP';
  if (index && middle && !ring && !pinky) return 'NITRO';

  if (!index && !middle && !ring && !pinky) {
    const tip = lm[THUMB_TIP];
    const thumbUp =
      tip.y < lm[THUMB_IP].y &&
      lm[THUMB_IP].y < lm[THUMB_MCP].y &&
      tip.y < lm[INDEX_MCP].y - 0.5 * palm &&
      dist(pt(tip), pt(lm[INDEX_MCP])) > 0.8 * palm;
    return thumbUp ? 'ACCEL' : 'BRAKE';
  }
  return 'NONE';
}

function isOpenPalm(lm: NormalizedLandmark[]): boolean {
  return (
    fingerExtended(lm, INDEX_TIP, INDEX_MCP) &&
    fingerExtended(lm, MIDDLE_TIP, MIDDLE_MCP) &&
    fingerExtended(lm, RING_TIP, RING_MCP) &&
    fingerExtended(lm, PINKY_TIP, PINKY_MCP)
  );
}

/**
 * Classifies one frame of 21 landmarks.
 * @param neutralRoll calibrated air-steering neutral (radians); null => steering stays 0.
 */
export function recognize(
  lm: NormalizedLandmark[],
  mode: GestureMode,
  neutralRoll: number | null
): RecognizedFrame | null {
  if (lm.length < 21 || palmSize(lm) < MIN_PALM) return null;

  if (mode === 'air_steering') {
    const steer =
      neutralRoll === null
        ? 0
        : applyDeadzone(wrapHalfTurn(computeRoll(lm) - neutralRoll) / MAX_STEER_ANGLE);
    return { gesture: isOpenPalm(lm) ? 'STOP' : 'NONE', steer };
  }

  return {
    gesture: classifyDiscrete(lm),
    steer: applyDeadzone(computeTilt(lm) / MAX_STEER_ANGLE),
  };
}
