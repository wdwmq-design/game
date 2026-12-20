import { remoteInput, resetControlState, type UnifiedControlState } from '../input/UnifiedInput';
import type { DiscreteGesture, GestureMode, RecognizedFrame } from './GestureRecognizer';

export const STEER_EMA_ALPHA = 0.35;
export const DEBOUNCE_FRAMES = 3;
/** Inference frames without a hand before controls are released (~0.2s). */
export const HAND_LOST_FRAMES = 3;
export const AIR_AUTO_THROTTLE = 0.6;

export interface MappedOutput {
  label: string;
  steer: number;
}

/**
 * Smooths and debounces recognizer output and writes it into the unified control state.
 *
 * Default target is `remoteInput`: RCCar calls `mergeKeyboardOverrides(mode)` every frame,
 * which rebuilds `activeControlInput` from `remoteInput` in gesture / air_steering modes
 * (writing straight into `activeControlInput` would be overwritten before physics runs).
 */
export class GestureMapper {
  private steer = 0;
  private active: DiscreteGesture = 'NONE';
  private candidate: DiscreteGesture = 'NONE';
  private candidateCount = 0;
  private missing = HAND_LOST_FRAMES;

  private readonly target: UnifiedControlState;

  constructor(target: UnifiedControlState = remoteInput) {
    this.target = target;
  }

  reset(): void {
    this.steer = 0;
    this.active = 'NONE';
    this.candidate = 'NONE';
    this.candidateCount = 0;
    this.missing = HAND_LOST_FRAMES;
    resetControlState(this.target);
  }

  apply(frame: RecognizedFrame | null, mode: GestureMode): MappedOutput {
    const t = this.target;

    if (frame) {
      this.missing = 0;
      if (frame.gesture === this.candidate) this.candidateCount++;
      else {
        this.candidate = frame.gesture;
        this.candidateCount = 1;
      }
      if (this.candidateCount >= DEBOUNCE_FRAMES) this.active = this.candidate;
      this.steer += (frame.steer - this.steer) * STEER_EMA_ALPHA;
    } else {
      this.missing++;
      this.steer *= 1 - STEER_EMA_ALPHA;
    }

    const handLost = this.missing >= HAND_LOST_FRAMES;
    if (handLost) {
      this.active = 'NONE';
      this.candidate = 'NONE';
      this.candidateCount = 0;
      if (Math.abs(this.steer) < 0.02) this.steer = 0;
    }

    const g = this.active;
    t.steer = this.steer;
    t.emergencyStop = !handLost && g === 'STOP';
    t.brake = !handLost && g === 'BRAKE';
    t.nitro = !handLost && g === 'NITRO';

    if (handLost || g === 'STOP' || g === 'BRAKE') t.throttle = 0;
    else if (mode === 'air_steering') t.throttle = AIR_AUTO_THROTTLE;
    else t.throttle = g === 'ACCEL' || g === 'NITRO' ? 1 : 0;

    let label: string;
    if (handLost) label = 'NO HAND';
    else if (g === 'NONE') label = mode === 'air_steering' ? 'AUTO DRIVE' : 'NEUTRAL';
    else label = g;
    return { label, steer: this.steer };
  }
}
