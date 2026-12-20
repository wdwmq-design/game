import {
  ChallengeDataSchema,
  SceneDataSchema,
  type ChallengeData,
  type SceneData,
  type Vec2,
} from '../types/schemas';
import { FALLBACK_PRESETS, type TrackPreset } from '../utils/fallbackPresets';
import { compressImages, fnv1a } from '../utils/imageCompress';
import { validateAndFixChallenge, validateAndFixScene } from '../utils/spatialValidator';

const CACHE_PREFIX = 'rr:scene:v1:';
const SCAN_DELAY_MS = 1200;
const REQUEST_TIMEOUT_MS = 60_000;
const MIN_USABLE_OBJECTS = 2;

export interface AnalyzeResult {
  sceneData: SceneData;
  /** Matching challenge when a preset was used; null for fresh AI scenes. */
  challenge: ChallengeData | null;
  usedFallback: boolean;
  fromCache: boolean;
  presetId?: string;
  /** Compressed JPEG data URLs (for the SOURCE REALITY PiP). */
  thumbnails: string[];
  error?: string;
}

export interface ChallengeResult {
  challenge: ChallengeData;
  usedFallback: boolean;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function postJson(path: string, body: unknown): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (data as { error?: string } | null)?.error;
      throw new Error(msg ?? `Request failed (${res.status})`);
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------- cache

function readCache(hash: string): SceneData | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + hash);
    if (!raw) return null;
    const scene = SceneDataSchema.parse(JSON.parse(raw));
    return scene.objects.length >= MIN_USABLE_OBJECTS ? scene : null;
  } catch {
    return null;
  }
}

function writeCache(hash: string, scene: SceneData): void {
  try {
    localStorage.setItem(CACHE_PREFIX + hash, JSON.stringify(scene));
  } catch {
    // quota exceeded / private mode: caching is best-effort
  }
}

// ---------------------------------------------------------------- fallback

function pickClosestPreset(hash: string, hint?: SceneData): TrackPreset {
  if (hint) {
    const sameType = FALLBACK_PRESETS.filter((p) => p.scene.environment.type === hint.environment.type);
    const pool = sameType.length > 0 ? sameType : FALLBACK_PRESETS;
    const area = hint.environment.width * hint.environment.depth;
    return pool.reduce((best, p) => {
      const diff = (q: TrackPreset) => Math.abs(q.scene.environment.width * q.scene.environment.depth - area);
      return diff(p) < diff(best) ? p : best;
    });
  }
  // No usable hint: deterministic per photo set so the same upload always maps to the same track.
  const n = parseInt(hash.slice(-8), 16);
  return FALLBACK_PRESETS[(Number.isFinite(n) ? n : 0) % FALLBACK_PRESETS.length];
}

function fallbackResult(preset: TrackPreset, thumbnails: string[], error: string): AnalyzeResult {
  return {
    sceneData: preset.scene,
    challenge: preset.challenge,
    usedFallback: true,
    fromCache: false,
    presetId: preset.id,
    thumbnails,
    error,
  };
}

// ----------------------------------------------------------------- analyze

export async function analyzeEnvironmentImages(files: File[]): Promise<AnalyzeResult> {
  let hash = 'none';
  let thumbnails: string[] = [];
  let hint: SceneData | undefined;

  try {
    const compressed = await compressImages(files);
    hash = compressed.hash;
    thumbnails = compressed.images.map((img) => img.dataUrl);

    const cached = readCache(hash);
    if (cached) {
      await sleep(SCAN_DELAY_MS);
      return { sceneData: cached, challenge: null, usedFallback: false, fromCache: true, thumbnails };
    }

    const raw = await postJson('/api/analyze', {
      images: compressed.images.map((img) => ({ base64: img.base64, mediaType: img.mediaType })),
    });

    const parsed = SceneDataSchema.parse(raw);
    hint = parsed;
    if (parsed.objects.length < MIN_USABLE_OBJECTS) {
      throw new Error('AI scene contained too few usable objects.');
    }

    const sceneData = validateAndFixScene(parsed);
    if (sceneData.default_checkpoints.length < 2) {
      throw new Error('Could not build a drivable checkpoint loop for this space.');
    }

    writeCache(hash, sceneData);
    return { sceneData, challenge: null, usedFallback: false, fromCache: false, thumbnails };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Scan failed.';
    return fallbackResult(pickClosestPreset(hash, hint), thumbnails, message);
  }
}

// --------------------------------------------------------------- challenges

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAME_PREFIX = ['Neon', 'Apex', 'Turbo', 'Phantom', 'Velocity', 'Midnight', 'Rogue', 'Quantum'];
const NAME_SUFFIX = ['Dash', 'Circuit', 'Gauntlet', 'Sprint', 'Slalom', 'Rush', 'Trial', 'Run'];

/** Deterministic offline challenge: same prompt + scene always produces the same mission. */
function localChallenge(prompt: string, scene: SceneData): ChallengeData {
  const rand = mulberry32(parseInt(fnv1a(`${prompt}|${scene.environment.room_name}`), 16));
  const lower = prompt.toLowerCase();
  const difficulty: ChallengeData['difficulty'] = /hard|insane|expert|extreme|brutal|tough/.test(lower)
    ? 'hard'
    : /easy|chill|relax|simple|beginner|slow/.test(lower)
      ? 'easy'
      : (['easy', 'medium', 'medium', 'hard'] as const)[Math.floor(rand() * 4)];

  const base: Vec2[] = scene.default_checkpoints.map((c) => ({ x: c.x, z: c.z }));
  if (rand() < 0.5) base.reverse();
  const rot = base.length > 0 ? Math.floor(rand() * base.length) : 0;
  const rotated = [...base.slice(rot), ...base.slice(0, rot)];
  const count = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 4 : 5;
  const checkpoints = rotated.slice(0, Math.max(count, Math.min(rotated.length, 3)));

  const bonusCount = difficulty === 'hard' ? 3 : difficulty === 'medium' ? 1 : 0;
  const bonus: ChallengeData['bonus_obstacles'] = [];
  for (let i = 0; i < bonusCount && checkpoints.length > 1; i++) {
    const a = checkpoints[i % checkpoints.length];
    const b = checkpoints[(i + 1) % checkpoints.length];
    bonus.push({ x: (a.x + b.x) / 2 + (rand() - 0.5), z: (a.z + b.z) / 2 + (rand() - 0.5), radius: 0.3 });
  }

  const name = `${NAME_PREFIX[Math.floor(rand() * NAME_PREFIX.length)]} ${NAME_SUFFIX[Math.floor(rand() * NAME_SUFFIX.length)]}`;
  const timeLimit = difficulty === 'easy' ? 60 : difficulty === 'medium' ? 45 : 35;
  const flavor = prompt.trim() ? ` Brief: "${prompt.trim().slice(0, 80)}".` : '';

  return {
    mission_name: name,
    difficulty,
    time_limit: timeLimit,
    checkpoints,
    bonus_obstacles: bonus.length > 0 ? bonus : undefined,
    instructions: `Clear ${checkpoints.length} gates before the clock runs out.${flavor}`,
  };
}

export async function generateAIChallenge(prompt: string, sceneData: SceneData): Promise<ChallengeResult> {
  try {
    const raw = await postJson('/api/challenge', { prompt, sceneData });
    const parsed = ChallengeDataSchema.parse(raw);
    if (parsed.checkpoints.length < 2) throw new Error('AI challenge had too few checkpoints.');
    return { challenge: validateAndFixChallenge(parsed, sceneData), usedFallback: false };
  } catch {
    const offline = validateAndFixChallenge(ChallengeDataSchema.parse(localChallenge(prompt, sceneData)), sceneData);
    return { challenge: offline, usedFallback: true };
  }
}
