import { io, type Socket } from 'socket.io-client';
import type { ChallengeData, SceneData } from '../../types/schemas';

export interface RoomPlayer {
  socketId: string;
  playerName: string;
  carColor: string;
  isHost: boolean;
}

export interface RoomReadyPayload {
  roomCode: string;
  sceneData: SceneData;
  challenge: ChallengeData | null;
  players: RoomPlayer[];
}

export interface RaceCountdownPayload {
  roomCode: string;
  startAt: number;
}

export interface CarStatePayload {
  roomCode: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  checkpointIdx: number;
}

export interface RaceFinishPayload {
  roomCode: string;
  elapsedTime: number;
  collisions: number;
  score: number;
}

export interface RacePlayerResult {
  socketId: string;
  playerName: string;
  carColor: string;
  elapsedTime: number;
  collisions: number;
  score: number;
}

export interface RaceResultPayload {
  roomCode: string;
  results: RacePlayerResult[];
  winnerSocketId: string | null;
}

export interface OpponentLeftPayload {
  roomCode: string;
  socketId: string;
}

export interface RoomErrorPayload {
  message: string;
}

export interface OpponentCarState {
  active: boolean;
  name: string;
  carColor: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  checkpointIdx: number;
  lastUpdatedAt: number;
}

const CAR_STATE_MIN_INTERVAL_MS = 66;
const REQUEST_TIMEOUT_MS = 8000;

/**
 * Mutable opponent transform read at 60 FPS by RemoteCar.tsx.
 * Mutated in place so incoming packets never trigger React re-renders.
 */
export const opponentCarRef: { current: OpponentCarState } = {
  current: {
    active: false,
    name: '',
    carColor: '#A3FF12',
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speed: 0,
    checkpointIdx: 0,
    lastUpdatedAt: 0,
  },
};

type IncomingCarState = Omit<CarStatePayload, 'roomCode'>;

let socket: Socket | null = null;
let lastCarEmitAt = 0;

const readyListeners = new Set<(payload: RoomReadyPayload) => void>();
const countdownListeners = new Set<(payload: RaceCountdownPayload) => void>();
const resultListeners = new Set<(payload: RaceResultPayload) => void>();
const opponentLeftListeners = new Set<(payload: OpponentLeftPayload) => void>();
const errorListeners = new Set<(payload: RoomErrorPayload) => void>();

function resetOpponent(): void {
  const o = opponentCarRef.current;
  o.active = false;
  o.name = '';
  o.x = 0;
  o.y = 0;
  o.z = 0;
  o.heading = 0;
  o.speed = 0;
  o.checkpointIdx = 0;
  o.lastUpdatedAt = 0;
}

function ensureSocket(): Socket {
  if (socket) return socket;

  socket = io(window.location.origin, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
  });

  socket.on('room:ready', (payload: RoomReadyPayload) => {
    const opp = payload.players.find((p) => p.socketId !== socket?.id);
    if (opp) {
      const start = payload.sceneData?.recommended_start;
      const o = opponentCarRef.current;
      o.active = true;
      o.name = opp.playerName;
      o.carColor = opp.carColor || '#A3FF12';
      o.x = start?.x ?? 0;
      o.y = 0;
      o.z = start?.z ?? 0;
      o.heading = start?.rotation_y ?? 0;
      o.speed = 0;
      o.checkpointIdx = 0;
      o.lastUpdatedAt = performance.now();
    }
    readyListeners.forEach((fn) => fn(payload));
  });

  socket.on('car:state', (state: IncomingCarState) => {
    const o = opponentCarRef.current;
    o.active = true;
    o.x = state.x;
    o.y = state.y;
    o.z = state.z;
    o.heading = state.heading;
    o.speed = state.speed;
    o.checkpointIdx = state.checkpointIdx;
    o.lastUpdatedAt = performance.now();
  });

  socket.on('race:countdown', (payload: RaceCountdownPayload) => {
    countdownListeners.forEach((fn) => fn(payload));
  });

  socket.on('race:result', (payload: RaceResultPayload) => {
    resultListeners.forEach((fn) => fn(payload));
  });

  socket.on('room:opponent_left', (payload: OpponentLeftPayload) => {
    resetOpponent();
    opponentLeftListeners.forEach((fn) => fn(payload));
  });

  socket.on('room:error', (payload: RoomErrorPayload) => {
    errorListeners.forEach((fn) => fn(payload));
  });

  return socket;
}

export function connectSocket(): Socket {
  const s = ensureSocket();
  if (!s.connected) s.connect();
  return s;
}

export function getSocketId(): string | null {
  return socket?.id ?? null;
}

export function createRoom(params: {
  sceneData: SceneData;
  challenge: ChallengeData | null;
  playerName: string;
  carColor: string;
}): Promise<{ roomCode: string }> {
  const s = connectSocket();
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      s.off('room:created', onCreated);
      s.off('room:error', onError);
    };
    const onCreated = (payload: { roomCode: string }) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(payload);
    };
    const onError = (payload: RoomErrorPayload) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(payload.message));
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Timed out creating room.'));
    }, REQUEST_TIMEOUT_MS);

    s.once('room:created', onCreated);
    s.once('room:error', onError);
    s.emit('room:create', params);
  });
}

export function joinRoom(params: {
  roomCode: string;
  playerName: string;
  carColor: string;
}): Promise<RoomReadyPayload> {
  const s = connectSocket();
  return new Promise((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      window.clearTimeout(timer);
      s.off('room:ready', onReady);
      s.off('room:error', onError);
    };
    const onReady = (payload: RoomReadyPayload) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(payload);
    };
    const onError = (payload: RoomErrorPayload) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(payload.message));
    };
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Timed out joining room.'));
    }, REQUEST_TIMEOUT_MS);

    s.once('room:ready', onReady);
    s.once('room:error', onError);
    s.emit('room:join', {
      ...params,
      roomCode: params.roomCode.trim().toUpperCase(),
    });
  });
}

export function triggerRaceStart(roomCode: string): void {
  const s = ensureSocket();
  if (!s.connected) return;
  s.emit('race:start', { roomCode: roomCode.trim().toUpperCase() });
}

/** Throttled to ~15 Hz (minimum 66ms between emits). */
export function emitCarState(payload: CarStatePayload): void {
  const s = socket;
  if (!s || !s.connected) return;
  const now = performance.now();
  if (now - lastCarEmitAt < CAR_STATE_MIN_INTERVAL_MS) return;
  lastCarEmitAt = now;
  s.emit('car:state', payload);
}

export function emitRaceFinish(payload: RaceFinishPayload): void {
  const s = socket;
  if (!s || !s.connected) return;
  s.emit('race:finish', payload);
}

export function leaveRoom(): void {
  if (socket?.connected) {
    socket.emit('room:leave');
  }
  lastCarEmitAt = 0;
  resetOpponent();
}

export function onRoomReady(cb: (payload: RoomReadyPayload) => void): () => void {
  readyListeners.add(cb);
  return () => {
    readyListeners.delete(cb);
  };
}

export function onRaceCountdown(cb: (payload: RaceCountdownPayload) => void): () => void {
  countdownListeners.add(cb);
  return () => {
    countdownListeners.delete(cb);
  };
}

export function onRaceResult(cb: (payload: RaceResultPayload) => void): () => void {
  resultListeners.add(cb);
  return () => {
    resultListeners.delete(cb);
  };
}

export function onOpponentLeft(cb: (payload: OpponentLeftPayload) => void): () => void {
  opponentLeftListeners.add(cb);
  return () => {
    opponentLeftListeners.delete(cb);
  };
}

export function onRoomError(cb: (payload: RoomErrorPayload) => void): () => void {
  errorListeners.add(cb);
  return () => {
    errorListeners.delete(cb);
  };
}
