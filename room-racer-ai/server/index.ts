import 'dotenv/config';
import http from 'node:http';
import { GoogleGenAI } from '@google/genai';
import Anthropic from '@anthropic-ai/sdk';
import cors from 'cors';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { Server as SocketIOServer } from 'socket.io';

const PORT = Number(process.env.PORT) || 3001;
const PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase() === 'claude' ? 'claude' : 'gemini';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-sonnet-5-5';

const MAX_IMAGES = 3;
const MAX_BASE64_CHARS = 4_000_000; // ~3MB of JPEG per image after client compression
const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
type MediaType = (typeof MEDIA_TYPES)[number];
interface InImage { base64: string; mediaType: MediaType }

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const INDOOR_TYPES = 'sofa, table, chair, bed, desk, cabinet, plant, rug, box';
const OUTDOOR_TYPES = 'tree, bush, bench, cone, car, barrier, ramp';

const SCENE_SYSTEM_PROMPT = `You are the vision engine of "Room Racer AI". You turn photos of a real space into a JSON layout for a miniature RC-car racetrack.
Respond with ONE raw JSON object only. No markdown, no code fences, no commentary.

All photos show the SAME space from different angles: merge them into one layout and never duplicate an object.
Coordinates are metres on a top-down floor plan centred on the origin: x runs left-right in [-width/2, width/2], z runs back-front in [-depth/2, depth/2]. rotation_y is radians (0 = object's front faces +z).

Schema:
{
  "environment": {
    "type": "indoor_room" | "outdoor_area",
    "room_name": string (short, evocative),
    "width": number 4-24, "depth": number 4-24, "wall_height": number (default 2.8),
    "floor_type": "wood" | "tile" | "carpet" | "concrete" | "grass" | "asphalt" | "dirt",
    "floor_color": "#RRGGBB", "wall_color": "#RRGGBB",
    "lighting_mood": "warm" | "cool" | "dim" | "outdoor"
  },
  "objects": [ {
    "id": string (unique), "label": string,
    "type": one of the allowed types,
    "position": { "x": number, "z": number },
    "width": number (x-size m), "depth": number (z-size m), "height": number (m),
    "rotation_y": number, "color": "#RRGGBB" (sample the real dominant colour),
    "obstacle": boolean (false for rug and ramp, true otherwise)
  } ],
  "recommended_start": { "x": number, "z": number, "rotation_y": number },
  "default_checkpoints": [ { "x": number, "z": number } ]
}

Rules:
- Classify the space: indoor_room for interiors, outdoor_area for courtyards, streets, gardens, parking lots.
- Indoor object types: ${INDOOR_TYPES}. Outdoor object types: ${OUTDOOR_TYPES}. Pick the closest type for anything else (e.g. TV unit -> cabinet, ottoman -> box).
- Estimate plausible real-world dimensions; match floor and wall colours to the photos.
- Detect 4 to 12 of the most prominent objects with realistic sizes and positions that stay inside the room.
- recommended_start must sit on open floor, at least 0.6 m from any object or wall, facing the first checkpoint.
- default_checkpoints: 4 or 5 points forming a loop around the open floor, at least 1.5 m apart, each at least 0.6 m clear of objects and walls.`;

const CHALLENGE_SYSTEM_PROMPT = `You design RC-car time-trial missions for "Room Racer AI" inside a given scene.
Respond with ONE raw JSON object only. No markdown, no code fences, no commentary.

Schema:
{
  "mission_name": string,
  "difficulty": "easy" | "medium" | "hard",
  "time_limit": number (seconds, 20-180, generous enough to be beatable),
  "checkpoints": [ { "x": number, "z": number } ] (3 to 6 points, ordered, last one is the finish),
  "bonus_obstacles": [ { "x": number, "z": number, "radius": number 0.2-0.5 } ] (0 to 4 optional traffic cones),
  "instructions": string (one or two punchy sentences)
}

Rules:
- Coordinates are metres on the scene's floor plan, centred on the origin, within the room width and depth.
- Keep every checkpoint on open floor at least 0.6 m from objects and walls and at least 1.2 m from each other.
- Honour the player's request (difficulty, theme, style) while keeping the course drivable.`;

function stripFences(text: string): string {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  return start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
}

function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(stripFences(text));
  } catch {
    throw new HttpError(502, 'AI returned invalid JSON.');
  }
}

async function askModel(system: string, userText: string, images: InImage[]): Promise<unknown> {
  if (PROVIDER === 'claude') {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) throw new HttpError(503, 'ANTHROPIC_API_KEY is not configured.');
    const client = new Anthropic({ apiKey });
    const msg = await client.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 4096,
      system,
      messages: [{
        role: 'user',
        content: [
          ...images.map((img) => ({
            type: 'image' as const,
            source: { type: 'base64' as const, media_type: img.mediaType, data: img.base64 },
          })),
          { type: 'text' as const, text: userText },
        ],
      }],
    });
    const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    return parseModelJson(text);
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) throw new HttpError(503, 'GEMINI_API_KEY is not configured.');
  const ai = new GoogleGenAI({ apiKey });
  const res = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [{
      role: 'user',
      parts: [
        ...images.map((img) => ({ inlineData: { mimeType: img.mediaType, data: img.base64 } })),
        { text: userText },
      ],
    }],
    config: { systemInstruction: system, responseMimeType: 'application/json', temperature: 0.3 },
  });
  return parseModelJson(res.text ?? '');
}

function readImages(body: unknown): InImage[] {
  const raw = (body as { images?: unknown } | null)?.images;
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > MAX_IMAGES) {
    throw new HttpError(400, `Provide 1 to ${MAX_IMAGES} images.`);
  }
  return raw.map((item, i) => {
    const { base64, mediaType } = (item ?? {}) as { base64?: unknown; mediaType?: unknown };
    if (typeof base64 !== 'string' || base64.length === 0 || base64.length > MAX_BASE64_CHARS) {
      throw new HttpError(400, `Image ${i + 1} has invalid or oversized base64 data.`);
    }
    if (!MEDIA_TYPES.includes(mediaType as MediaType)) {
      throw new HttpError(400, `Image ${i + 1} has unsupported mediaType.`);
    }
    return { base64: base64.replace(/^data:[^,]+,/, ''), mediaType: mediaType as MediaType };
  });
}

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, provider: PROVIDER, model: PROVIDER === 'claude' ? CLAUDE_MODEL : GEMINI_MODEL });
});

app.post('/api/analyze', async (req, res) => {
  const images = readImages(req.body);
  const n = images.length;
  const text = `Analyze ${n === 1 ? 'this photo' : `these ${n} photos (different angles of the same space)`} and return the SceneData JSON.`;
  res.json(await askModel(SCENE_SYSTEM_PROMPT, text, images));
});

app.post('/api/challenge', async (req, res) => {
  const { prompt, sceneData } = (req.body ?? {}) as { prompt?: unknown; sceneData?: unknown };
  if (typeof prompt !== 'string' || prompt.trim().length === 0 || prompt.length > 500) {
    throw new HttpError(400, 'prompt must be a non-empty string up to 500 characters.');
  }
  if (typeof sceneData !== 'object' || sceneData === null) {
    throw new HttpError(400, 'sceneData object is required.');
  }
  const text = `Scene:\n${JSON.stringify(sceneData)}\n\nPlayer request: ${prompt.trim()}\n\nReturn the ChallengeData JSON.`;
  res.json(await askModel(CHALLENGE_SYSTEM_PROMPT, text, []));
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const rawStatus = (err as { status?: unknown } | null)?.status;
  const status = typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
  const message = err instanceof Error ? err.message : 'Unknown error';
  if (status >= 500) console.error('[api]', message);
  res.status(status).json({ error: message });
});

// ---------------------------------------------------------- Socket.IO Battle

interface RoomPlayer {
  socketId: string;
  playerName: string;
  carColor: string;
  isHost: boolean;
}

interface RacePlayerResult {
  socketId: string;
  playerName: string;
  carColor: string;
  elapsedTime: number;
  collisions: number;
  score: number;
}

interface RoomState {
  roomCode: string;
  sceneData: unknown;
  challenge: unknown;
  players: RoomPlayer[];
  results: RacePlayerResult[];
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const rooms = new Map<string, RoomState>();
const socketToRoom = new Map<string, string>();

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return Math.random().toString(36).slice(2, 8).toUpperCase();
}

function removeSocketFromCurrentRoom(
  socketId: string,
  notify: (roomCode: string) => void
): void {
  const code = socketToRoom.get(socketId);
  if (!code) return;
  socketToRoom.delete(socketId);
  const room = rooms.get(code);
  if (!room) return;
  room.players = room.players.filter((p) => p.socketId !== socketId);
  room.results = room.results.filter((r) => r.socketId !== socketId);
  if (room.players.length === 0) {
    rooms.delete(code);
  } else {
    notify(code);
  }
}

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
  },
});

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    (payload: {
      sceneData?: unknown;
      challenge?: unknown;
      playerName?: string;
      carColor?: string;
    }) => {
      removeSocketFromCurrentRoom(socket.id, (oldCode) => {
        void socket.leave(oldCode);
        socket.to(oldCode).emit('room:opponent_left', { roomCode: oldCode, socketId: socket.id });
      });

      const roomCode = generateRoomCode();
      const player: RoomPlayer = {
        socketId: socket.id,
        playerName: (payload?.playerName || 'Player 1').trim().slice(0, 24),
        carColor: payload?.carColor || '#00F0FF',
        isHost: true,
      };
      rooms.set(roomCode, {
        roomCode,
        sceneData: payload?.sceneData ?? null,
        challenge: payload?.challenge ?? null,
        players: [player],
        results: [],
      });
      socketToRoom.set(socket.id, roomCode);
      void socket.join(roomCode);
      socket.emit('room:created', { roomCode });
    }
  );

  socket.on(
    'room:join',
    (payload: { roomCode?: string; playerName?: string; carColor?: string }) => {
      const code = (payload?.roomCode || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        socket.emit('room:error', { message: `Room "${code || '?'}" not found.` });
        return;
      }
      if (room.players.length >= 2) {
        socket.emit('room:error', { message: `Room "${code}" is already full.` });
        return;
      }

      removeSocketFromCurrentRoom(socket.id, (oldCode) => {
        void socket.leave(oldCode);
        socket.to(oldCode).emit('room:opponent_left', { roomCode: oldCode, socketId: socket.id });
      });

      const guest: RoomPlayer = {
        socketId: socket.id,
        playerName: (payload?.playerName || 'Player 2').trim().slice(0, 24),
        carColor: payload?.carColor || '#A3FF12',
        isHost: false,
      };
      room.players.push(guest);
      room.results = [];
      socketToRoom.set(socket.id, code);
      void socket.join(code);

      io.to(code).emit('room:ready', {
        roomCode: code,
        sceneData: room.sceneData,
        challenge: room.challenge,
        players: room.players,
      });
    }
  );

  socket.on('race:start', (payload: { roomCode?: string }) => {
    const code = (payload?.roomCode || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      socket.emit('room:error', { message: 'Room not found.' });
      return;
    }
    room.results = [];
    io.to(code).emit('race:countdown', {
      roomCode: code,
      startAt: Date.now() + 3200,
    });
  });

  socket.on(
    'car:state',
    (payload: {
      roomCode?: string;
      x: number;
      y: number;
      z: number;
      heading: number;
      speed: number;
      checkpointIdx: number;
    }) => {
      const code = (payload?.roomCode || socketToRoom.get(socket.id) || '').trim().toUpperCase();
      if (!code || !rooms.has(code)) return;
      socket.to(code).emit('car:state', {
        x: payload.x,
        y: payload.y,
        z: payload.z,
        heading: payload.heading,
        speed: payload.speed,
        checkpointIdx: payload.checkpointIdx,
      });
    }
  );

  socket.on(
    'race:finish',
    (payload: {
      roomCode?: string;
      elapsedTime: number;
      collisions: number;
      score: number;
    }) => {
      const code = (payload?.roomCode || socketToRoom.get(socket.id) || '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) return;
      const player = room.players.find((p) => p.socketId === socket.id);
      if (!player) return;

      const entry: RacePlayerResult = {
        socketId: socket.id,
        playerName: player.playerName,
        carColor: player.carColor,
        elapsedTime: Number(payload.elapsedTime) || 0,
        collisions: Number(payload.collisions) || 0,
        score: Number(payload.score) || 0,
      };
      room.results = [...room.results.filter((r) => r.socketId !== socket.id), entry];

      const sorted = [...room.results].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.elapsedTime !== b.elapsedTime) return a.elapsedTime - b.elapsedTime;
        return a.collisions - b.collisions;
      });
      const winnerSocketId = sorted[0]?.socketId ?? null;

      io.to(code).emit('race:result', {
        roomCode: code,
        results: sorted,
        winnerSocketId,
      });
    }
  );

  socket.on('room:leave', () => {
    removeSocketFromCurrentRoom(socket.id, (code) => {
      void socket.leave(code);
      socket.to(code).emit('room:opponent_left', { roomCode: code, socketId: socket.id });
    });
  });

  socket.on('disconnect', () => {
    removeSocketFromCurrentRoom(socket.id, (code) => {
      socket.to(code).emit('room:opponent_left', { roomCode: code, socketId: socket.id });
    });
  });
});

httpServer.listen(PORT, () => {
  console.log(`[room-racer] API + Socket.IO on http://localhost:${PORT} (${PROVIDER}: ${PROVIDER === 'claude' ? CLAUDE_MODEL : GEMINI_MODEL})`);
});
