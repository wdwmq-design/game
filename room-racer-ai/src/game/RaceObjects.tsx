import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { computeRaceGrade, useGameStore } from '../store/useGameStore';
import { recordSoloCompletion } from './ghost/GhostSystem';
import { emitRaceFinish } from './multiplayer/socketClient';
import { carRef } from './RCCar';

const CHECKPOINT_RADIUS = 0.85;

let audioCtx: AudioContext | null = null;
function playChime(kind: 'checkpoint' | 'finish' | 'fail'): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }

    const now = audioCtx.currentTime;
    const notes =
      kind === 'checkpoint'
        ? [523.25, 783.99]
        : kind === 'finish'
          ? [523.25, 659.25, 783.99, 1046.5]
          : [220, 164.81];

    notes.forEach((freq, idx) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = kind === 'fail' ? 'sawtooth' : 'triangle';
      const start = now + idx * 0.085;
      const dur = kind === 'finish' ? 0.28 : 0.16;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(kind === 'fail' ? 0.09 : 0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  } catch {
    // Ignore audio context errors when browser blocks autoplay
  }
}

function createCheckeredTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 64;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    // Side checkered flag blocks
    const cell = 16;
    for (let y = 0; y < h / cell; y++) {
      for (let x = 0; x < 3; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#00F0FF' : '#1E293B';
        ctx.fillRect(x * cell, y * cell, cell, cell);
        ctx.fillStyle = (x + y) % 2 === 0 ? '#A3FF12' : '#1E293B';
        ctx.fillRect(w - (x + 1) * cell, y * cell, cell, cell);
      }
    }

    ctx.fillStyle = '#A3FF12';
    ctx.font = '900 28px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', w / 2, h / 2 + 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function ArcadeGateArch({
  x,
  z,
  yaw,
  isActive,
  isFinish,
  checkeredTex,
}: {
  x: number;
  z: number;
  yaw: number;
  isActive: boolean;
  isFinish: boolean;
  checkeredTex: THREE.CanvasTexture;
}) {
  const chevronRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (chevronRef.current) {
      chevronRef.current.position.y = 1.66 + Math.sin(t * 4.5) * 0.12;
      chevronRef.current.rotation.y = t * 1.6;
    }
    if (pulseRef.current) {
      const s = 1 + (Math.sin(t * 5) * 0.5 + 0.5) * 0.35;
      pulseRef.current.scale.set(s, s, 1);
      const mat = pulseRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.72 - (s - 1) * 1.45;
    }
  });

  const primaryNeon = isFinish ? '#00F0FF' : '#A3FF12';
  const secondaryNeon = isFinish ? '#A3FF12' : '#00F0FF';
  const glow = isActive ? 1.65 : 0.45;

  return (
    <group position={[x, 0, z]} rotation={[0, yaw, 0]}>
      {/* Weighted base pads */}
      {[-0.86, 0.86].map((px, i) => (
        <group key={i} position={[px, 0, 0]}>
          <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.08, 0.34]} />
            <meshStandardMaterial color="#181E29" metalness={0.55} roughness={0.4} />
          </mesh>
          {/* Main carbon pillar */}
          <mesh position={[0, 0.62, 0]} castShadow>
            <boxGeometry args={[0.12, 1.12, 0.14]} />
            <meshStandardMaterial color="#1E2533" metalness={0.6} roughness={0.35} />
          </mesh>
          {/* Neon inner edge LED strip */}
          <mesh position={[px < 0 ? 0.068 : -0.068, 0.62, 0]}>
            <boxGeometry args={[0.024, 1.04, 0.06]} />
            <meshStandardMaterial
              color={primaryNeon}
              emissive={primaryNeon}
              emissiveIntensity={glow}
            />
          </mesh>
          {/* Outer accent LED tick bars */}
          {[0.32, 0.62, 0.92].map((ty, idx) => (
            <mesh key={idx} position={[0, ty, 0.075]}>
              <boxGeometry args={[0.075, 0.05, 0.015]} />
              <meshStandardMaterial
                color={secondaryNeon}
                emissive={secondaryNeon}
                emissiveIntensity={glow}
              />
            </mesh>
          ))}
        </group>
      ))}

      {/* Chamfered top gantry beam */}
      <mesh position={[0, 1.24, 0]} castShadow>
        <boxGeometry args={[1.9, 0.22, 0.16]} />
        <meshStandardMaterial color="#161C27" metalness={0.65} roughness={0.32} />
      </mesh>
      <mesh position={[0, 1.36, 0]}>
        <boxGeometry args={[1.76, 0.032, 0.12]} />
        <meshStandardMaterial
          color={primaryNeon}
          emissive={primaryNeon}
          emissiveIntensity={glow}
        />
      </mesh>

      {/* Header sign (checkered FINISH banner or neon strip) */}
      {isFinish ? (
        <mesh position={[0, 1.24, 0.085]}>
          <planeGeometry args={[1.55, 0.18]} />
          <meshStandardMaterial
            map={checkeredTex}
            emissiveMap={checkeredTex}
            emissive="#FFFFFF"
            emissiveIntensity={isActive ? 0.85 : 0.35}
          />
        </mesh>
      ) : (
        <mesh position={[0, 1.24, 0.085]}>
          <boxGeometry args={[1.38, 0.065, 0.015]} />
          <meshStandardMaterial
            color={secondaryNeon}
            emissive={secondaryNeon}
            emissiveIntensity={glow}
          />
        </mesh>
      )}

      {/* Active floor beacon & floating chevron */}
      {isActive && (
        <>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]}>
            <ringGeometry args={[0.62, 0.84, 32]} />
            <meshBasicMaterial
              color={primaryNeon}
              transparent
              opacity={0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh ref={pulseRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[0.78, 0.9, 32]} />
            <meshBasicMaterial
              color={primaryNeon}
              transparent
              opacity={0.65}
              side={THREE.DoubleSide}
            />
          </mesh>
          <group ref={chevronRef} position={[0, 1.66, 0]}>
            <mesh rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.18, 0.3, 4]} />
              <meshStandardMaterial
                color={primaryNeon}
                emissive={primaryNeon}
                emissiveIntensity={1.6}
                roughness={0.2}
              />
            </mesh>
          </group>
        </>
      )}
    </group>
  );
}

export function RaceObjects() {
  const sceneData = useGameStore((s) => s.sceneData);
  const activeChallenge = useGameStore((s) => s.activeChallenge);
  const currentIdx = useGameStore((s) => s.carTelemetry.currentCheckpointIndex);
  const phase = useGameStore((s) => s.phase);
  const endedRef = useRef(false);

  const checkeredTex = useMemo(() => createCheckeredTexture(), []);
  useEffect(() => () => checkeredTex.dispose(), [checkeredTex]);

  useEffect(() => {
    if (phase === 'RACING') endedRef.current = false;
  }, [phase]);

  const checkpoints = activeChallenge?.checkpoints.length
    ? activeChallenge.checkpoints
    : sceneData.default_checkpoints;
  const bonusObstacles = activeChallenge?.bonus_obstacles ?? [];

  useFrame(() => {
    const store = useGameStore.getState();
    if (store.phase !== 'RACING' || store.isPaused || endedRef.current) return;

    const cps = store.activeChallenge?.checkpoints.length
      ? store.activeChallenge.checkpoints
      : store.sceneData.default_checkpoints;
    const timeLimit = store.activeChallenge?.time_limit ?? 60;

    if (store.carTelemetry.elapsedTime >= timeLimit) {
      endedRef.current = true;
      playChime('fail');
      store.failRace();
      return;
    }

    const idx = store.carTelemetry.currentCheckpointIndex;
    const target = cps[idx];
    if (!target) return;

    const car = carRef.current;
    const dist = Math.hypot(car.x - target.x, car.z - target.z);
    if (dist <= CHECKPOINT_RADIUS) {
      const nextIdx = idx + 1;
      if (nextIdx >= cps.length) {
        endedRef.current = true;
        store.updateTelemetry({ currentCheckpointIndex: nextIdx });
        playChime('finish');
        store.finishRace();
        const after = useGameStore.getState();
        if (after.roomCode) {
          emitRaceFinish({
            roomCode: after.roomCode,
            elapsedTime: after.carTelemetry.elapsedTime,
            collisions: after.carTelemetry.collisions,
            score: after.carTelemetry.score,
          });
        } else {
          const grade = computeRaceGrade(after.carTelemetry.score, true);
          recordSoloCompletion(
            after.sceneData.environment.room_name,
            after.carTelemetry,
            grade
          );
        }
      } else {
        store.updateTelemetry({ currentCheckpointIndex: nextIdx });
        playChime('checkpoint');
      }
    }
  });

  return (
    <group>
      {checkpoints.map((cp, i) => {
        const isCleared = i < currentIdx;
        const isActive = i === currentIdx;
        const isFinish = i === checkpoints.length - 1;

        // Orient archway cleanly along the incoming travel vector
        const prev = i === 0 ? sceneData.recommended_start : checkpoints[i - 1];
        const yaw = Math.atan2(cp.x - prev.x, cp.z - prev.z);

        return (
          <group key={i}>
            {(isActive || isFinish) && (
              <ArcadeGateArch
                x={cp.x}
                z={cp.z}
                yaw={yaw}
                isActive={isActive}
                isFinish={isFinish}
                checkeredTex={checkeredTex}
              />
            )}

            {isCleared && !isFinish && (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cp.x, 0.014, cp.z]}>
                <circleGeometry args={[0.72, 24]} />
                <meshBasicMaterial
                  color="#22C55E"
                  transparent
                  opacity={0.22}
                  side={THREE.DoubleSide}
                />
              </mesh>
            )}

            {!isActive && !isCleared && !isFinish && (
              <group position={[cp.x, 0, cp.z]} rotation={[0, yaw, 0]}>
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
                  <ringGeometry args={[0.56, 0.68, 24]} />
                  <meshBasicMaterial
                    color="#00F0FF"
                    transparent
                    opacity={0.34}
                    side={THREE.DoubleSide}
                  />
                </mesh>
                {[-0.72, 0.72].map((px, k) => (
                  <mesh key={k} position={[px, 0.36, 0]}>
                    <boxGeometry args={[0.06, 0.72, 0.06]} />
                    <meshStandardMaterial
                      color="#00F0FF"
                      emissive="#00F0FF"
                      emissiveIntensity={0.45}
                      transparent
                      opacity={0.45}
                    />
                  </mesh>
                ))}
              </group>
            )}
          </group>
        );
      })}

      {/* Bonus glowing amber traffic cones/pylons */}
      {bonusObstacles.map((obs, i) => (
        <group key={`bonus-${i}`} position={[obs.x, 0, obs.z]}>
          <mesh position={[0, 0.04, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[obs.radius, obs.radius * 1.05, 0.08, 12]} />
            <meshStandardMaterial color="#1E242E" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.34, 0]} castShadow>
            <cylinderGeometry args={[obs.radius * 0.22, obs.radius * 0.72, 0.54, 12]} />
            <meshStandardMaterial
              color="#FF9F1C"
              emissive="#FF9F1C"
              emissiveIntensity={0.75}
              roughness={0.35}
            />
          </mesh>
          <mesh position={[0, 0.38, 0]}>
            <cylinderGeometry args={[obs.radius * 0.4, obs.radius * 0.5, 0.09, 12]} />
            <meshStandardMaterial color="#FFFFFF" emissive="#FFF7D6" emissiveIntensity={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
