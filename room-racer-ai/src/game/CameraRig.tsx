import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { carRef } from './RCCar';

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();

export function CameraRig() {
  const smoothHeading = useRef(0);
  const initialized = useRef(false);

  useFrame(({ camera, clock }, delta) => {
    const { phase, cameraMode, sceneData } = useGameStore.getState();
    if (phase === 'BUILDER') {
      initialized.current = false;
      return; // OrbitControls owns the camera
    }

    if (phase !== 'RACING') {
      initialized.current = false;
      const { width, depth } = sceneData.environment;
      const radius = Math.max(width, depth) * 0.85;
      const a = clock.elapsedTime * 0.12;
      camera.position.set(Math.cos(a) * radius, 5.5 + Math.sin(a * 0.7) * 0.8, Math.sin(a) * radius);
      camera.lookAt(0, 0.3, 0);
      return;
    }

    const car = carRef.current;
    if (!initialized.current) {
      smoothHeading.current = car.heading;
      initialized.current = true;
    }
    let diff = car.heading - smoothHeading.current;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    smoothHeading.current += diff * (1 - Math.exp(-5 * delta));
    const h = smoothHeading.current;
    const fx = Math.sin(h);
    const fz = Math.cos(h);

    let k = 1 - Math.exp(-7 * delta);
    if (cameraMode === 'chase') {
      _pos.set(car.x - fx * 2.1, car.y + 1.15, car.z - fz * 2.1);
      _look.set(car.x + fx * 0.6, car.y + 0.15, car.z + fz * 0.6);
    } else if (cameraMode === 'hood') {
      const ch = car.heading;
      _pos.set(car.x + Math.sin(ch) * 0.05, car.y + 0.25, car.z + Math.cos(ch) * 0.05);
      _look.set(car.x + Math.sin(ch) * 3, car.y + 0.2, car.z + Math.cos(ch) * 3);
      k = 1 - Math.exp(-25 * delta);
    } else {
      _pos.set(car.x, 6.5, car.z + 1.2);
      _look.set(car.x, 0, car.z);
    }

    camera.position.lerp(_pos, k);
    camera.lookAt(_look);
  });

  return null;
}
