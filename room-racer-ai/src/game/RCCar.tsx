import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { keyboardInput, mergeKeyboardOverrides, resetControlInput } from './input/UnifiedInput';
import { emitCarState } from './multiplayer/socketClient';
import { RCBuggyModel } from './RCBuggyModel';
import { createVehicleState, stepVehicle, type VehicleState } from './vehiclePhysics';

/** Shared live transform. Mutated every frame: never use as React state. */
export const carRef: { current: VehicleState } = { current: createVehicleState() };

const TELEMETRY_INTERVAL = 1 / 15;

function placeAt(x: number, z: number, heading: number): void {
  carRef.current = createVehicleState(x, z, heading);
}

export function resetToCheckpointOrStart(): void {
  const { sceneData, activeChallenge, carTelemetry } = useGameStore.getState();
  const cps = activeChallenge?.checkpoints ?? sceneData.default_checkpoints;
  const last = carTelemetry.currentCheckpointIndex > 0 ? cps[carTelemetry.currentCheckpointIndex - 1] : undefined;
  if (last) {
    const next = cps[carTelemetry.currentCheckpointIndex];
    const heading = next ? Math.atan2(next.x - last.x, next.z - last.z) : carRef.current.heading;
    placeAt(last.x, last.z, heading);
  } else {
    const st = sceneData.recommended_start;
    placeAt(st.x, st.z, st.rotation_y);
  }
}

export function RCCar() {
  const carColor = useGameStore((s) => s.carColor);
  const sceneData = useGameStore((s) => s.sceneData);
  const phase = useGameStore((s) => s.phase);
  const root = useRef<THREE.Group>(null);
  const steerGroups = useRef<(THREE.Group | null)[]>([]);
  const spinGroups = useRef<(THREE.Group | null)[]>([]);
  const bodyTiltRef = useRef<THREE.Group | null>(null);
  const nitroFlameRef = useRef<THREE.Group | null>(null);
  const prevSpeedRef = useRef(0);
  const telemetryClock = useRef(0);
  const elapsed = useRef(0);
  const collisions = useRef(0);

  useEffect(() => {
    const st = sceneData.recommended_start;
    placeAt(st.x, st.z, st.rotation_y);
    resetControlInput();
    elapsed.current = 0;
    collisions.current = 0;
    prevSpeedRef.current = 0;
  }, [sceneData]);

  useEffect(() => {
    if (phase !== 'RACING') return;
    const st = useGameStore.getState().sceneData.recommended_start;
    placeAt(st.x, st.z, st.rotation_y);
    resetControlInput();
    elapsed.current = 0;
    collisions.current = 0;
    prevSpeedRef.current = 0;
  }, [phase]);

  useEffect(() => {
    const setKey = (e: KeyboardEvent, down: boolean) => {
      switch (e.code) {
        case 'KeyW': case 'ArrowUp': keyDirs.up = down; break;
        case 'KeyS': case 'ArrowDown': keyDirs.down = down; break;
        case 'KeyA': case 'ArrowLeft': keyDirs.left = down; break;
        case 'KeyD': case 'ArrowRight': keyDirs.right = down; break;
        case 'Space': keyboardInput.brake = down; break;
        case 'ShiftLeft': case 'ShiftRight': keyboardInput.nitro = down; break;
        case 'KeyX': keyboardInput.emergencyStop = down; break;
        default: return;
      }
      e.preventDefault();
      keyboardInput.throttle = (keyDirs.up ? 1 : 0) - (keyDirs.down ? 1 : 0);
      keyboardInput.steer = (keyDirs.right ? 1 : 0) - (keyDirs.left ? 1 : 0);
    };
    const onDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyR' && !e.repeat) { resetToCheckpointOrStart(); return; }
      if (e.code === 'KeyC' && !e.repeat) { useGameStore.getState().cycleCameraMode(); return; }
      setKey(e, true);
    };
    const onUp = (e: KeyboardEvent) => setKey(e, false);
    const onBlur = () => {
      keyDirs.up = keyDirs.down = keyDirs.left = keyDirs.right = false;
      resetControlInput();
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useFrame(({ clock }, delta) => {
    const store = useGameStore.getState();
    const racing = store.phase === 'RACING' && !store.isPaused;
    const car = carRef.current;
    let nitroFiring = false;

    if (racing) {
      const control = mergeKeyboardOverrides(store.controlMode);
      nitroFiring =
        control.nitro &&
        car.nitroEnergy > 1 &&
        control.throttle > 0.05 &&
        !control.emergencyStop;

      const bonus = store.activeChallenge?.bonus_obstacles ?? [];
      if (stepVehicle(car, control, delta, store.sceneData, bonus)) collisions.current += 1;
      elapsed.current += delta;

      if (store.roomCode) {
        emitCarState({
          roomCode: store.roomCode,
          x: car.x,
          y: car.y,
          z: car.z,
          heading: car.heading,
          speed: car.speed,
          checkpointIdx: store.carTelemetry.currentCheckpointIndex,
        });
      }

      telemetryClock.current += delta;
      if (telemetryClock.current >= TELEMETRY_INTERVAL) {
        telemetryClock.current = 0;
        store.updateTelemetry({
          speedKmh: car.speed * 3.6,
          x: car.x, z: car.z, heading: car.heading,
          nitroEnergy: car.nitroEnergy,
          collisions: collisions.current,
          elapsedTime: elapsed.current,
        });
      }
    }

    const g = root.current;
    if (!g) return;
    g.position.set(car.x, car.y, car.z);
    g.rotation.set(-car.pitch, car.heading, car.roll, 'YXZ');

    // Arcade suspension pitch & cornering body roll
    if (bodyTiltRef.current) {
      const accel = delta > 0.001 ? (car.speed - prevSpeedRef.current) / delta : 0;
      prevSpeedRef.current = car.speed;
      const targetPitch = THREE.MathUtils.clamp(-accel * 0.009, -0.075, 0.085);
      const targetRoll = THREE.MathUtils.clamp(
        car.steerAngle * Math.min(car.speed / 5, 1.3) * 0.24,
        -0.12,
        0.12
      );
      const k = 1 - Math.exp(-12 * Math.min(delta, 0.05));
      bodyTiltRef.current.rotation.x = THREE.MathUtils.lerp(bodyTiltRef.current.rotation.x, targetPitch, k);
      bodyTiltRef.current.rotation.z = THREE.MathUtils.lerp(bodyTiltRef.current.rotation.z, targetRoll, k);
    }

    if (nitroFlameRef.current) {
      nitroFlameRef.current.visible = nitroFiring;
      if (nitroFiring) {
        const flicker = 0.85 + Math.sin(clock.elapsedTime * 55) * 0.25;
        nitroFlameRef.current.scale.set(1, 1, flicker);
      }
    }

    steerGroups.current.forEach((w) => { if (w) w.rotation.y = -car.steerAngle; });
    spinGroups.current.forEach((w) => { if (w) w.rotation.x = car.wheelSpin; });
  });

  return (
    <group ref={root}>
      <RCBuggyModel
        primaryColor={carColor}
        accentColor="#00D4FF"
        trimColor="#A3FF12"
        numberText="01"
        wingText="RACER AI"
        steerRefs={steerGroups}
        spinRefs={spinGroups}
        bodyTiltRef={bodyTiltRef}
        nitroFlameRef={nitroFlameRef}
        showUnderglowLight
      />
    </group>
  );
}

const keyDirs = { up: false, down: false, left: false, right: false };
