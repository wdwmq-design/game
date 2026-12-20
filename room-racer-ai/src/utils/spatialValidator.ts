import type { BonusObstacle, ChallengeData, SceneData, SceneObject, Vec2 } from '../types/schemas';

/** 0.25m occupancy grid, 0.4m wall margin, 0.38m car clearance, BFS reachability. */
const CELL = 0.25;
const WALL_MARGIN = 0.4;
const CLEARANCE = 0.38;
const MIN_SPACING = 1.2;
const MIN_DRIVABLE_PCT = 12;
const MAX_CHECKPOINTS = 8;
const MIN_CHECKPOINTS = 3;
const MAX_BONUS = 6;

interface Circle {
  x: number;
  z: number;
  r: number;
}

interface Grid {
  nx: number;
  nz: number;
  width: number;
  depth: number;
  blocked: Uint8Array;
}

interface Analysis {
  grid: Grid;
  reach: Uint8Array;
  reachCount: number;
  startIdx: number;
  start: Vec2;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- grid core

const cellX = (g: Grid, i: number): number => -g.width / 2 + (i + 0.5) * CELL;
const cellZ = (g: Grid, j: number): number => -g.depth / 2 + (j + 0.5) * CELL;
const toI = (g: Grid, x: number): number => Math.max(0, Math.min(g.nx - 1, Math.floor((x + g.width / 2) / CELL)));
const toJ = (g: Grid, z: number): number => Math.max(0, Math.min(g.nz - 1, Math.floor((z + g.depth / 2) / CELL)));
const inRoom = (g: Grid, x: number, z: number): boolean => Math.abs(x) <= g.width / 2 && Math.abs(z) <= g.depth / 2;

/** Distance from a world point to a rotated box (0 when inside). Same transform as vehiclePhysics. */
function distToObb(o: SceneObject, x: number, z: number): number {
  const c = Math.cos(o.rotation_y);
  const s = Math.sin(o.rotation_y);
  const dx = x - o.position.x;
  const dz = z - o.position.z;
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.hypot(Math.max(Math.abs(lx) - o.width / 2, 0), Math.max(Math.abs(lz) - o.depth / 2, 0));
}

function buildGrid(scene: SceneData, circles: Circle[] = []): Grid {
  const { width, depth } = scene.environment;
  const nx = Math.max(1, Math.ceil(width / CELL));
  const nz = Math.max(1, Math.ceil(depth / CELL));
  const grid: Grid = { nx, nz, width, depth, blocked: new Uint8Array(nx * nz) };

  // Wall margin
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = cellX(grid, i);
      const z = cellZ(grid, j);
      if (Math.abs(x) > width / 2 - WALL_MARGIN || Math.abs(z) > depth / 2 - WALL_MARGIN) {
        grid.blocked[j * nx + i] = 1;
      }
    }
  }

  // Rotated OBB obstacles inflated by the car safety margin
  for (const o of scene.objects) {
    if (!o.obstacle) continue;
    const c = Math.abs(Math.cos(o.rotation_y));
    const s = Math.abs(Math.sin(o.rotation_y));
    const ex = c * (o.width / 2) + s * (o.depth / 2) + CLEARANCE;
    const ez = s * (o.width / 2) + c * (o.depth / 2) + CLEARANCE;
    const i0 = toI(grid, o.position.x - ex);
    const i1 = toI(grid, o.position.x + ex);
    const j0 = toJ(grid, o.position.z - ez);
    const j1 = toJ(grid, o.position.z + ez);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        if (distToObb(o, cellX(grid, i), cellZ(grid, j)) < CLEARANCE) grid.blocked[j * nx + i] = 1;
      }
    }
  }

  // Circular extras (bonus obstacles)
  for (const k of circles) {
    const rr = k.r + CLEARANCE;
    const i0 = toI(grid, k.x - rr);
    const i1 = toI(grid, k.x + rr);
    const j0 = toJ(grid, k.z - rr);
    const j1 = toJ(grid, k.z + rr);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        if (Math.hypot(cellX(grid, i) - k.x, cellZ(grid, j) - k.z) < rr) grid.blocked[j * nx + i] = 1;
      }
    }
  }
  return grid;
}

/** 8-connected BFS (no diagonal corner cutting). Returns reachable mask and its size. */
function bfs(g: Grid, startIdx: number): { reach: Uint8Array; count: number } {
  const reach = new Uint8Array(g.nx * g.nz);
  if (startIdx < 0 || g.blocked[startIdx]) return { reach, count: 0 };
  const queue = new Int32Array(g.nx * g.nz);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIdx;
  reach[startIdx] = 1;
  while (head < tail) {
    const cur = queue[head++];
    const ci = cur % g.nx;
    const cj = (cur - ci) / g.nx;
    for (let dj = -1; dj <= 1; dj++) {
      for (let di = -1; di <= 1; di++) {
        if (di === 0 && dj === 0) continue;
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= g.nx || nj >= g.nz) continue;
        const ni1 = nj * g.nx + ni;
        if (reach[ni1] || g.blocked[ni1]) continue;
        if (di !== 0 && dj !== 0 && (g.blocked[cj * g.nx + ni] || g.blocked[nj * g.nx + ci])) continue;
        reach[ni1] = 1;
        queue[tail++] = ni1;
      }
    }
  }
  return { reach, count: tail };
}

function nearestIndex(g: Grid, mask: Uint8Array, x: number, z: number, want: 0 | 1, ok?: (cx: number, cz: number) => boolean): number {
  let best = -1;
  let bestD = Infinity;
  for (let j = 0; j < g.nz; j++) {
    for (let i = 0; i < g.nx; i++) {
      const idx = j * g.nx + i;
      if (mask[idx] !== want) continue;
      const cx = cellX(g, i);
      const cz = cellZ(g, j);
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bestD && (!ok || ok(cx, cz))) {
        bestD = d;
        best = idx;
      }
    }
  }
  return best;
}

function largestComponentSeed(g: Grid): number {
  const seen = new Uint8Array(g.nx * g.nz);
  let bestSeed = -1;
  let bestSize = 0;
  for (let idx = 0; idx < seen.length; idx++) {
    if (g.blocked[idx] || seen[idx]) continue;
    const { reach, count } = bfs(g, idx);
    for (let k = 0; k < reach.length; k++) if (reach[k]) seen[k] = 1;
    if (count > bestSize) {
      bestSize = count;
      bestSeed = idx;
    }
  }
  return bestSeed;
}

function analyze(scene: SceneData): Analysis {
  const grid = buildGrid(scene);
  const freeMask = new Uint8Array(grid.blocked.length);
  for (let k = 0; k < freeMask.length; k++) freeMask[k] = grid.blocked[k] ? 0 : 1;

  const s = scene.recommended_start;
  let startIdx = grid.blocked[toJ(grid, s.z) * grid.nx + toI(grid, s.x)]
    ? nearestIndex(grid, freeMask, s.x, s.z, 1)
    : toJ(grid, s.z) * grid.nx + toI(grid, s.x);
  let res = bfs(grid, startIdx);

  // Start landed in a tiny sealed pocket: jump to the biggest drivable region instead.
  const seed = largestComponentSeed(grid);
  if (seed >= 0) {
    const big = bfs(grid, seed);
    if (res.count < big.count * 0.25) {
      startIdx = nearestIndex(grid, big.reach, s.x, s.z, 1);
      res = bfs(grid, startIdx);
    }
  }

  const start: Vec2 = { x: s.x, z: s.z };
  if (startIdx >= 0 && (grid.blocked[toJ(grid, s.z) * grid.nx + toI(grid, s.x)] || !inRoom(grid, s.x, s.z) || !res.reach[toJ(grid, s.z) * grid.nx + toI(grid, s.x)])) {
    start.x = cellX(grid, startIdx % grid.nx);
    start.z = cellZ(grid, Math.floor(startIdx / grid.nx));
  }
  return { grid, reach: res.reach, reachCount: res.count, startIdx, start };
}

// ---------------------------------------------------------- placement tools

/** Keep a point if it is reachable and spaced; otherwise move it to the nearest reachable cell. */
function relocate(a: Analysis, p: Vec2, avoid: Vec2[], minGap: number): Vec2 | null {
  const g = a.grid;
  const cellOk = (x: number, z: number): boolean => a.reach[toJ(g, z) * g.nx + toI(g, x)] === 1;
  const spaced = (x: number, z: number, gap: number): boolean => avoid.every((q) => Math.hypot(q.x - x, q.z - z) >= gap);

  if (Number.isFinite(p.x) && Number.isFinite(p.z) && inRoom(g, p.x, p.z) && cellOk(p.x, p.z) && spaced(p.x, p.z, minGap)) {
    return { x: round2(p.x), z: round2(p.z) };
  }
  const tx = Number.isFinite(p.x) ? p.x : 0;
  const tz = Number.isFinite(p.z) ? p.z : 0;
  for (const gap of [minGap, minGap * 0.75, minGap * 0.5]) {
    const idx = nearestIndex(g, a.reach, tx, tz, 1, (cx, cz) => spaced(cx, cz, gap));
    if (idx >= 0) {
      return { x: round2(cellX(g, idx % g.nx)), z: round2(cellZ(g, Math.floor(idx / g.nx))) };
    }
  }
  return null;
}

function placeCheckpoints(a: Analysis, candidates: Vec2[]): Vec2[] {
  const placed: Vec2[] = [];
  candidates.slice(0, MAX_CHECKPOINTS).forEach((c, k) => {
    // First gate must not be instantly cleared from the grid start.
    const avoid = k === 0 ? [a.start, ...placed] : placed;
    const p = relocate(a, c, avoid, MIN_SPACING);
    if (p) placed.push(p);
  });

  // Top up with a generated loop if the AI returned too few usable gates.
  if (placed.length < MIN_CHECKPOINTS) {
    const g = a.grid;
    const rx = Math.max(1, g.width / 2 - WALL_MARGIN - 1) * 0.8;
    const rz = Math.max(1, g.depth / 2 - WALL_MARGIN - 1) * 0.8;
    const theta0 = Math.atan2(a.start.z, a.start.x);
    const want = 4;
    for (let k = 0; k < want * 2 && placed.length < want; k++) {
      const th = theta0 + (Math.PI * 2 * (k + 1)) / (want + 1);
      const p = relocate(a, { x: Math.cos(th) * rx, z: Math.sin(th) * rz }, [a.start, ...placed], MIN_SPACING);
      if (p) placed.push(p);
    }
  }
  return placed;
}

function placeBonus(a: Analysis, scene: SceneData, candidates: BonusObstacle[], checkpoints: Vec2[]): BonusObstacle[] {
  const placed: BonusObstacle[] = [];
  const keepClear = [a.start, ...checkpoints];
  for (const raw of candidates.slice(0, MAX_BONUS)) {
    const r = Math.max(0.15, Math.min(1, Number.isFinite(raw.radius) ? raw.radius : 0.35));
    const gap = Math.max(MIN_SPACING, r + CLEARANCE + 0.1);
    const spot = relocate(a, { x: raw.x, z: raw.z }, keepClear, gap);
    if (!spot) continue;
    if (placed.some((b) => Math.hypot(b.x - spot.x, b.z - spot.z) < b.radius + r + 0.5)) continue;

    // Reject placements that would seal off the course.
    const trial = [...placed, { x: spot.x, z: spot.z, radius: r }];
    const g = buildGrid(scene, trial.map((b) => ({ x: b.x, z: b.z, r: b.radius })));
    const { reach } = bfs(g, a.startIdx);
    const open = checkpoints.every((c) => reach[toJ(g, c.z) * g.nx + toI(g, c.x)] === 1);
    if (open) placed.push({ x: spot.x, z: spot.z, radius: r });
  }
  return placed;
}

function uniqueSanitizedObjects(objects: SceneObject[], w: number, d: number): SceneObject[] {
  const seen = new Set<string>();
  return objects.map((o, i) => {
    let id = o.id || `obj-${i + 1}`;
    while (seen.has(id)) id = `${id}-${i + 1}`;
    seen.add(id);
    const x = Math.max(-w / 2, Math.min(w / 2, Number.isFinite(o.position.x) ? o.position.x : 0));
    const z = Math.max(-d / 2, Math.min(d / 2, Number.isFinite(o.position.z) ? o.position.z : 0));
    return { ...o, id, position: { x: round2(x), z: round2(z) } };
  });
}

// --------------------------------------------------------------- public API

export function validateAndFixScene(raw: SceneData): SceneData {
  const { width, depth } = raw.environment;
  let scene: SceneData = { ...raw, objects: uniqueSanitizedObjects(raw.objects, width, depth) };
  let a = analyze(scene);
  const total = a.grid.nx * a.grid.nz;

  // Over-stuffed room: drop the biggest obstacles until the car can actually drive.
  while ((a.reachCount / total) * 100 < MIN_DRIVABLE_PCT && scene.objects.some((o) => o.obstacle)) {
    const biggest = scene.objects.filter((o) => o.obstacle).reduce((m, o) => (o.width * o.depth > m.width * m.depth ? o : m));
    scene = { ...scene, objects: scene.objects.filter((o) => o !== biggest) };
    a = analyze(scene);
  }

  const start = { x: round2(a.start.x), z: round2(a.start.z), rotation_y: raw.recommended_start.rotation_y };
  const checkpoints = placeCheckpoints(a, raw.default_checkpoints);
  return { ...scene, recommended_start: start, default_checkpoints: checkpoints };
}

export function validateAndFixChallenge(challenge: ChallengeData, scene: SceneData): ChallengeData {
  const a = analyze(scene);
  const candidates = challenge.checkpoints.length > 0 ? challenge.checkpoints : scene.default_checkpoints;
  const checkpoints = placeCheckpoints(a, candidates);
  const bonus = placeBonus(a, scene, challenge.bonus_obstacles ?? [], checkpoints);

  // Make sure the clock is humanly beatable: ~3 m/s average over the polyline + reaction buffer.
  let length = 0;
  let prev: Vec2 = a.start;
  for (const c of checkpoints) {
    length += Math.hypot(c.x - prev.x, c.z - prev.z);
    prev = c;
  }
  const minTime = Math.ceil(length / 3 + 8);
  const timeLimit = Math.min(300, Math.max(15, challenge.time_limit, minTime));

  return {
    ...challenge,
    checkpoints,
    bonus_obstacles: bonus.length > 0 ? bonus : undefined,
    time_limit: timeLimit,
  };
}

/** Percent (0-100, 1 decimal) of the room floor the car can actually reach from the start. */
export function computeDrivableAreaPercent(scene: SceneData): number {
  const a = analyze(scene);
  const total = a.grid.nx * a.grid.nz;
  return total > 0 ? Math.round((a.reachCount / total) * 1000) / 10 : 0;
}
