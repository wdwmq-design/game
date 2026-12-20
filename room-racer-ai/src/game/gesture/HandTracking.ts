import type { HandLandmarker, NormalizedLandmark } from '@mediapipe/tasks-vision';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task';

/** Minimum gap between inferences (~13 Hz) so detection never starves the WebGL loop. */
export const MIN_INFERENCE_INTERVAL_MS = 72;

export type HandTrackingErrorCode = 'denied' | 'no_camera' | 'insecure' | 'model' | 'unknown';

export class HandTrackingError extends Error {
  readonly code: HandTrackingErrorCode;
  constructor(code: HandTrackingErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export type LandmarkCallback = (landmarks: NormalizedLandmark[] | null) => void;
export type StageCallback = (stage: 'camera' | 'model') => void;

function mapCameraError(err: unknown): HandTrackingError {
  const name = (err as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return new HandTrackingError('denied', 'Camera permission was denied.');
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError') {
    return new HandTrackingError('no_camera', 'No usable webcam was found.');
  }
  return new HandTrackingError('unknown', err instanceof Error ? err.message : 'Camera failed to start.');
}

async function createLandmarker(): Promise<HandLandmarker> {
  // Lazy import keeps MediaPipe out of the main bundle until webcam control is enabled.
  const { FilesetResolver, HandLandmarker: HL } = await import('@mediapipe/tasks-vision');
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  const make = (delegate: 'GPU' | 'CPU') =>
    HL.createFromOptions(vision, {
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numHands: 1,
    });
  try {
    return await make('GPU');
  } catch {
    return make('CPU');
  }
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private rafId = 0;
  private lastInference = 0;
  /** Incremented on every start/stop so stale async work can detect cancellation. */
  private session = 0;

  get running(): boolean {
    return this.landmarker !== null && this.stream !== null;
  }

  async start(video: HTMLVideoElement, onLandmarks: LandmarkCallback, onStage?: StageCallback): Promise<void> {
    this.stop();
    const session = ++this.session;
    const cancelled = () => session !== this.session;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new HandTrackingError('insecure', 'Webcam access requires HTTPS or localhost.');
    }

    onStage?.('camera');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });
    } catch (err) {
      throw mapCameraError(err);
    }
    if (cancelled()) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;

    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    this.video = video;
    try {
      await video.play();
    } catch (err) {
      if (cancelled()) return;
      this.stop();
      throw mapCameraError(err);
    }
    if (cancelled()) return;

    onStage?.('model');
    let landmarker: HandLandmarker;
    try {
      landmarker = await createLandmarker();
    } catch (err) {
      if (!cancelled()) this.stop();
      throw new HandTrackingError('model', err instanceof Error ? err.message : 'Hand model failed to load.');
    }
    if (cancelled()) {
      landmarker.close();
      return;
    }
    this.landmarker = landmarker;
    this.lastInference = 0;

    const loop = () => {
      if (cancelled()) return;
      this.rafId = requestAnimationFrame(loop);
      const now = performance.now();
      if (now - this.lastInference < MIN_INFERENCE_INTERVAL_MS) return;
      if (video.readyState < 2 || video.videoWidth === 0) return;
      this.lastInference = now;
      try {
        const result = this.landmarker?.detectForVideo(video, now);
        onLandmarks(result?.landmarks[0] ?? null);
      } catch {
        onLandmarks(null);
      }
    };
    this.rafId = requestAnimationFrame(loop);
  }

  /** Stops camera tracks, cancels the loop and closes the landmarker. Safe to call repeatedly. */
  stop(): void {
    this.session++;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.video) {
      this.video.pause();
      this.video.srcObject = null;
      this.video = null;
    }
    try {
      this.landmarker?.close();
    } catch {
      // already closed
    }
    this.landmarker = null;
  }
}
