import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { useGameStore } from '../../store/useGameStore';
import { remoteInput, resetControlState } from '../input/UnifiedInput';
import { GestureMapper } from './GestureMapping';
import { computeRoll, recognize, type GestureMode } from './GestureRecognizer';
import { HandTracker, HandTrackingError } from './HandTracking';

export type WebcamStatus = 'off' | 'requesting_camera' | 'loading_model' | 'active' | 'denied' | 'no_camera' | 'error';

export interface GestureHudStatus {
  gestureLabel: string;
  /** -1 (left) .. +1 (right), smoothed. */
  steeringValue: number;
  webcamStatus: WebcamStatus;
}

export type GestureStatusListener = (status: GestureHudStatus) => void;

const HUD_INTERVAL_MS = 100;
const IDLE: GestureHudStatus = { gestureLabel: 'OFF', steeringValue: 0, webcamStatus: 'off' };

export class GestureController {
  private readonly tracker = new HandTracker();
  private readonly mapper = new GestureMapper();
  private readonly listeners = new Set<GestureStatusListener>();
  private mode: GestureMode = 'gesture';
  private status: GestureHudStatus = { ...IDLE };
  private neutralRoll: number | null = null;
  private lastLandmarks: NormalizedLandmark[] | null = null;
  private lastEmit = 0;
  private flushTimer = 0;
  private startToken = 0;

  /** Subscribes to throttled HUD updates (immediate for webcamStatus changes). Returns unsubscribe. */
  subscribe(listener: GestureStatusListener): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  getStatus(): GestureHudStatus {
    return this.status;
  }

  async start(videoEl: HTMLVideoElement, mode: GestureMode): Promise<void> {
    const token = ++this.startToken;
    this.mode = mode;
    this.neutralRoll = null;
    this.lastLandmarks = null;
    this.mapper.reset();
    this.patch({ gestureLabel: 'NO HAND', steeringValue: 0, webcamStatus: 'requesting_camera' }, true);

    try {
      await this.tracker.start(
        videoEl,
        (lm) => this.onLandmarks(lm),
        (stage) => {
          if (token === this.startToken) {
            this.patch({ webcamStatus: stage === 'camera' ? 'requesting_camera' : 'loading_model' }, true);
          }
        }
      );
    } catch (err) {
      if (token !== this.startToken) return;
      this.cleanup();
      const code = err instanceof HandTrackingError ? err.code : 'unknown';
      this.patch(
        { gestureLabel: 'OFF', steeringValue: 0, webcamStatus: code === 'denied' ? 'denied' : code === 'no_camera' ? 'no_camera' : 'error' },
        true
      );
      return;
    }

    // stop() (or a newer start()) ran while we were awaiting: leave their state alone.
    if (token !== this.startToken) return;
    useGameStore.getState().setControlMode(mode);
    this.patch({ webcamStatus: 'active' }, true);
  }

  stop(): void {
    this.startToken++;
    this.tracker.stop();
    this.cleanup();
    this.patch({ ...IDLE }, true);
  }

  setMode(mode: GestureMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.neutralRoll = null; // air steering re-calibrates on the next visible hand
    this.mapper.reset();
    if (this.status.webcamStatus === 'active') useGameStore.getState().setControlMode(mode);
  }

  /** Captures the current hand roll as the air-steering neutral (centre) position. */
  calibrateNeutral(): boolean {
    if (!this.lastLandmarks) return false;
    this.neutralRoll = computeRoll(this.lastLandmarks);
    return true;
  }

  private cleanup(): void {
    this.mapper.reset();
    resetControlState(remoteInput);
    this.neutralRoll = null;
    this.lastLandmarks = null;
    if (useGameStore.getState().controlMode !== 'keyboard') {
      useGameStore.getState().setControlMode('keyboard');
    }
  }

  private onLandmarks(lm: NormalizedLandmark[] | null): void {
    this.lastLandmarks = lm;
    if (lm && this.mode === 'air_steering' && this.neutralRoll === null && lm.length >= 21) {
      this.neutralRoll = computeRoll(lm); // first visible pose becomes neutral until recalibrated
    }
    const frame = lm ? recognize(lm, this.mode, this.neutralRoll) : null;
    const out = this.mapper.apply(frame, this.mode);
    this.patch({ gestureLabel: out.label, steeringValue: out.steer });
  }

  private patch(next: Partial<GestureHudStatus>, immediate = false): void {
    this.status = { ...this.status, ...next };
    const now = performance.now();
    if (immediate || now - this.lastEmit >= HUD_INTERVAL_MS) {
      this.emit(now);
    } else if (!this.flushTimer) {
      // Trailing flush so the HUD never sticks on a stale value.
      this.flushTimer = window.setTimeout(() => this.emit(performance.now()), HUD_INTERVAL_MS);
    }
  }

  private emit(now: number): void {
    window.clearTimeout(this.flushTimer);
    this.flushTimer = 0;
    this.lastEmit = now;
    this.listeners.forEach((l) => l(this.status));
  }
}

export const gestureController = new GestureController();
