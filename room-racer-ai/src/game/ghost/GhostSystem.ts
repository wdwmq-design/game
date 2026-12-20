import type { CarTelemetry } from '../../store/useGameStore';

export interface GhostFrame {
  t: number;
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface SavedGhostTrace {
  bestTime: number;
  frames: GhostFrame[];
}

export interface LeaderboardEntry {
  time: number;
  collisions: number;
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  date: string;
}

const GHOST_PREFIX = 'rr:ghost:v1:';
const LB_PREFIX = 'rr:lb:v1:';
const MAX_LEADERBOARD = 5;

/** Mutable recording buffer mutated at ~10 Hz during solo racing. */
let recordedFrames: GhostFrame[] = [];

export function clearRecordedGhost(): void {
  recordedFrames = [];
}

export function pushGhostFrame(frame: GhostFrame): void {
  recordedFrames.push(frame);
}

export function loadBestGhost(roomName: string): SavedGhostTrace | null {
  try {
    const raw = localStorage.getItem(GHOST_PREFIX + roomName);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedGhostTrace;
    if (
      typeof parsed?.bestTime !== 'number' ||
      !Array.isArray(parsed?.frames) ||
      parsed.frames.length < 2
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function loadLeaderboard(roomName: string): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LB_PREFIX + roomName);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LeaderboardEntry[]) : [];
  } catch {
    return [];
  }
}

export function getBestLapTime(roomName: string): number | null {
  const ghost = loadBestGhost(roomName);
  if (ghost) return ghost.bestTime;
  const lb = loadLeaderboard(roomName);
  return lb.length > 0 ? lb[0].time : null;
}

/**
 * Saves solo race completion to the per-track leaderboard (top 5)
 * and overwrites the saved ghost trace if this run beat the previous best time.
 */
export function recordSoloCompletion(
  roomName: string,
  telemetry: Pick<CarTelemetry, 'elapsedTime' | 'collisions' | 'score'>,
  grade: 'S' | 'A' | 'B' | 'C'
): { isNewBest: boolean } {
  const time = Math.max(0.1, Math.round(telemetry.elapsedTime * 100) / 100);

  // Update leaderboard
  const currentLb = loadLeaderboard(roomName);
  const entry: LeaderboardEntry = {
    time,
    collisions: telemetry.collisions,
    score: telemetry.score,
    grade,
    date: new Date().toISOString().slice(0, 10),
  };
  const nextLb = [...currentLb, entry]
    .sort((a, b) => (a.time !== b.time ? a.time - b.time : b.score - a.score))
    .slice(0, MAX_LEADERBOARD);
  try {
    localStorage.setItem(LB_PREFIX + roomName, JSON.stringify(nextLb));
  } catch {
    // Ignore storage quota errors
  }

  // Update best ghost trace if faster
  const existing = loadBestGhost(roomName);
  const isNewBest = !existing || time < existing.bestTime;
  if (isNewBest && recordedFrames.length >= 2) {
    const payload: SavedGhostTrace = {
      bestTime: time,
      frames: recordedFrames,
    };
    try {
      localStorage.setItem(GHOST_PREFIX + roomName, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }

  return { isNewBest };
}

export { GhostCar } from './GhostCar';
