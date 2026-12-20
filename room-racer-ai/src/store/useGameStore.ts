import { create } from 'zustand';
import type {
  CameraMode,
  ChallengeData,
  GamePhase,
  SceneData,
} from '../types/schemas';
import { FALLBACK_PRESETS } from '../utils/fallbackPresets';
import type { ControlMode } from '../game/input/UnifiedInput';
import type { RaceResultPayload } from '../game/multiplayer/socketClient';

export interface CarTelemetry {
  speedKmh: number;
  x: number;
  z: number;
  heading: number;
  nitroEnergy: number;
  collisions: number;
  currentCheckpointIndex: number;
  elapsedTime: number;
  score: number;
  finished: boolean;
  failed: boolean;
}

interface GameState {
  phase: GamePhase;
  uploadedImageUrl: string | null;
  uploadedImageUrls: string[];
  pendingScanFiles: File[] | null;
  sceneData: SceneData;
  activeChallenge: ChallengeData | null;
  cameraMode: CameraMode;
  controlMode: ControlMode;
  carColor: string;
  isPaused: boolean;
  showBounds: boolean;
  usedFallback: boolean;
  mpModalOpen: boolean;
  roomCode: string | null;
  isHost: boolean;
  mpCountdownStartAt: number | null;
  mpResults: RaceResultPayload | null;
  mpToast: string | null;
  carTelemetry: CarTelemetry;

  setPhase: (phase: GamePhase) => void;
  setMpModalOpen: (open: boolean) => void;
  setMpRoom: (roomCode: string | null, isHost: boolean) => void;
  setMpCountdownStartAt: (startAt: number | null) => void;
  setMpResults: (results: RaceResultPayload | null) => void;
  setMpToast: (message: string | null) => void;
  clearMpSession: () => void;
  setUploadedImages: (urls: string[]) => void;
  setPendingScanFiles: (files: File[] | null) => void;
  setSceneData: (scene: SceneData, usedFallback?: boolean) => void;
  setActiveChallenge: (challenge: ChallengeData | null) => void;
  setCameraMode: (mode: CameraMode) => void;
  cycleCameraMode: () => void;
  setControlMode: (mode: ControlMode) => void;
  setCarColor: (color: string) => void;
  togglePaused: () => void;
  setPaused: (paused: boolean) => void;
  toggleShowBounds: () => void;
  updateTelemetry: (partial: Partial<CarTelemetry>) => void;
  resetTelemetry: () => void;
  startRace: () => void;
  finishRace: () => void;
  failRace: () => void;
  loadPreset: (presetId: string) => void;
}

const defaultPreset = FALLBACK_PRESETS[0];

const createInitialTelemetry = (scene: SceneData): CarTelemetry => ({
  speedKmh: 0,
  x: scene.recommended_start.x,
  z: scene.recommended_start.z,
  heading: scene.recommended_start.rotation_y,
  nitroEnergy: 100,
  collisions: 0,
  currentCheckpointIndex: 0,
  elapsedTime: 0,
  score: 0,
  finished: false,
  failed: false,
});

export function computeRaceScore(timeRemaining: number, collisions: number): number {
  return Math.max(100, Math.round(1000 + Math.max(0, timeRemaining) * 25 - collisions * 75));
}

export function computeRaceGrade(score: number, finished: boolean): 'S' | 'A' | 'B' | 'C' {
  if (!finished) return 'C';
  if (score >= 1500) return 'S';
  if (score >= 1200) return 'A';
  if (score >= 900) return 'B';
  return 'C';
}

export const useGameStore = create<GameState>((set, get) => ({
  phase: 'UPLOAD',
  uploadedImageUrl: defaultPreset.thumbnailUrl ?? null,
  uploadedImageUrls: defaultPreset.thumbnailUrl
    ? [defaultPreset.thumbnailUrl]
    : [],
  pendingScanFiles: null,
  sceneData: defaultPreset.scene,
  activeChallenge: defaultPreset.challenge,
  cameraMode: 'chase',
  controlMode: 'keyboard',
  carColor: '#2563EB',
  isPaused: false,
  showBounds: false,
  usedFallback: false,
  mpModalOpen: false,
  roomCode: null,
  isHost: false,
  mpCountdownStartAt: null,
  mpResults: null,
  mpToast: null,
  carTelemetry: createInitialTelemetry(defaultPreset.scene),

  setPhase: (phase) => set({ phase }),

  setMpModalOpen: (mpModalOpen) => set({ mpModalOpen }),

  setMpRoom: (roomCode, isHost) => set({ roomCode, isHost }),

  setMpCountdownStartAt: (mpCountdownStartAt) => set({ mpCountdownStartAt }),

  setMpResults: (mpResults) => set({ mpResults }),

  setMpToast: (mpToast) => set({ mpToast }),

  clearMpSession: () =>
    set({
      roomCode: null,
      isHost: false,
      mpCountdownStartAt: null,
      mpResults: null,
    }),

  setUploadedImages: (urls) =>
    set({
      uploadedImageUrls: urls.slice(0, 3),
      uploadedImageUrl: urls[0] ?? null,
    }),

  setPendingScanFiles: (pendingScanFiles) => set({ pendingScanFiles }),

  setSceneData: (sceneData, usedFallback = false) =>
    set({
      sceneData,
      usedFallback,
      carTelemetry: createInitialTelemetry(sceneData),
    }),

  setActiveChallenge: (activeChallenge) => set({ activeChallenge }),

  setCameraMode: (cameraMode) => set({ cameraMode }),

  cycleCameraMode: () =>
    set((state) => ({
      cameraMode:
        state.cameraMode === 'chase'
          ? 'hood'
          : state.cameraMode === 'hood'
            ? 'topdown'
            : 'chase',
    })),

  setControlMode: (controlMode) => set({ controlMode }),

  setCarColor: (carColor) => set({ carColor }),

  togglePaused: () => set((state) => ({ isPaused: !state.isPaused })),

  setPaused: (isPaused) => set({ isPaused }),

  toggleShowBounds: () => set((state) => ({ showBounds: !state.showBounds })),

  updateTelemetry: (partial) =>
    set((state) => ({
      carTelemetry: { ...state.carTelemetry, ...partial },
    })),

  resetTelemetry: () => {
    const { sceneData } = get();
    set({
      isPaused: false,
      carTelemetry: createInitialTelemetry(sceneData),
    });
  },

  startRace: () => {
    const { sceneData } = get();
    set({
      phase: 'RACING',
      isPaused: false,
      carTelemetry: createInitialTelemetry(sceneData),
    });
  },

  finishRace: () => {
    const { activeChallenge, carTelemetry } = get();
    const timeLimit = activeChallenge?.time_limit ?? 60;
    const timeRemaining = Math.max(0, timeLimit - carTelemetry.elapsedTime);
    const score = computeRaceScore(timeRemaining, carTelemetry.collisions);
    set({
      phase: 'RESULTS',
      isPaused: false,
      carTelemetry: {
        ...carTelemetry,
        score,
        finished: true,
        failed: false,
      },
    });
  },

  failRace: () => {
    const { carTelemetry } = get();
    set({
      phase: 'RESULTS',
      isPaused: false,
      carTelemetry: {
        ...carTelemetry,
        score: 0,
        finished: false,
        failed: true,
      },
    });
  },

  loadPreset: (presetId) => {
    const preset =
      FALLBACK_PRESETS.find((item) => item.id === presetId) ?? defaultPreset;
    set({
      sceneData: preset.scene,
      activeChallenge: preset.challenge,
      uploadedImageUrl: preset.thumbnailUrl ?? null,
      uploadedImageUrls: preset.thumbnailUrl ? [preset.thumbnailUrl] : [],
      usedFallback: true,
      isPaused: false,
      carTelemetry: createInitialTelemetry(preset.scene),
    });
  },
}));
