import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { carRef } from '../RCCar';
import {
  clearRecordedGhost,
  loadBestGhost,
  pushGhostFrame,
  type GhostFrame,
} from './GhostSystem';

const RECORD_INTERVAL_SEC = 0.1; // 10 Hz

function sampleGhost(frames: GhostFrame[], t: number): GhostFrame {
  if (t <= frames[0].t) return frames[0];
  const last = frames[frames.length - 1];
  if (t >= last.t) return last;

  // Binary search for segment [lo, lo + 1]
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }

  const a = frames[lo];
  const b = frames[lo + 1];
  const span = Math.max(1e-4, b.t - a.t);
  const alpha = Math.max(0, Math.min(1, (t - a.t) / span));
  const diff = Math.atan2(
    Math.sin(b.heading - a.heading),
    Math.cos(b.heading - a.heading)
  );

  return {
    t,
    x: THREE.MathUtils.lerp(a.x, b.x, alpha),
    y: THREE.MathUtils.lerp(a.y, b.y, alpha),
    z: THREE.MathUtils.lerp(a.z, b.z, alpha),
    heading: a.heading + diff * alpha,
  };
}

export function GhostCar() {
  const phase = useGameStore((s) => s.phase);
  const roomName = useGameStore((s) => s.sceneData.environment.room_name);
  const roomCode = useGameStore((s) => s.roomCode);

  const root = useRef<THREE.Group>(null);
  const playbackRef = useRef<GhostFrame[] | null>(null);
  const raceTimeRef = useRef(0);
  const recordClockRef = useRef(0);

  useEffect(() => {
    if (phase === 'RACING' && !roomCode) {
      clearRecordedGhost();
      raceTimeRef.current = 0;
      recordClockRef.current = 0;
      const saved = loadBestGhost(roomName);
      playbackRef.current = saved ? saved.frames : null;
    } else {
      playbackRef.current = null;
    }
  }, [phase, roomName, roomCode]);

  useFrame((_, delta) => {
    const store = useGameStore.getState();
    const g = root.current;
    const isSoloRacing = store.phase === 'RACING' && !store.roomCode;

    if (!isSoloRacing) {
      if (g) g.visible = false;
      return;
    }

    if (!store.isPaused) {
      raceTimeRef.current += delta;
      recordClockRef.current += delta;
      if (recordClockRef.current >= RECORD_INTERVAL_SEC) {
        recordClockRef.current = 0;
        const c = carRef.current;
        pushGhostFrame({
          t: raceTimeRef.current,
          x: c.x,
          y: c.y,
          z: c.z,
          heading: c.heading,
        });
      }
    }

    const frames = playbackRef.current;
    if (!g || !frames || frames.length < 2) {
      if (g) g.visible = false;
      return;
    }

    g.visible = true;
    const pose = sampleGhost(frames, raceTimeRef.current);
    g.position.set(pose.x, pose.y, pose.z);
    g.rotation.set(0, pose.heading, 0);
  });

  return (
    <group ref={root} visible={false}>
      <mesh position={[0, 0.085, 0]}>
        <boxGeometry args={[0.2, 0.05, 0.38]} />
        <meshBasicMaterial color="#00F0FF" wireframe transparent opacity={0.45} />
      </mesh>
      <mesh position={[0, 0.125, 0.06]}>
        <boxGeometry args={[0.15, 0.04, 0.2]} />
        <meshBasicMaterial color="#00F0FF" transparent opacity={0.22} />
      </mesh>
      <mesh position={[0, 0.17, -0.18]}>
        <boxGeometry args={[0.24, 0.012, 0.05]} />
        <meshBasicMaterial color="#00F0FF" transparent opacity={0.35} />
      </mesh>
    </group>
  );
}
