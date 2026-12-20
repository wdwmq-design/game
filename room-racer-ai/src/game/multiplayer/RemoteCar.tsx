import { useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RCBuggyModel } from '../RCBuggyModel';
import { opponentCarRef } from './socketClient';

export function RemoteCar() {
  const root = useRef<THREE.Group>(null);
  const tagRef = useRef<HTMLDivElement>(null);
  const tagNameRef = useRef<HTMLSpanElement>(null);
  const spinGroups = useRef<(THREE.Group | null)[]>([]);
  const wheelSpinRef = useRef(0);
  const posRef = useRef({ x: 0, y: 0, z: 0, heading: 0, initialized: false });
  const colorRef = useRef('#FF9F1C');
  const [carColor, setCarColor] = useState('#FF9F1C');

  useFrame((_, delta) => {
    const opp = opponentCarRef.current;
    const g = root.current;
    if (!g) return;

    g.visible = opp.active;
    if (tagRef.current) {
      tagRef.current.style.display = opp.active ? 'flex' : 'none';
    }
    if (!opp.active) {
      posRef.current.initialized = false;
      return;
    }

    if (tagNameRef.current && tagNameRef.current.textContent !== (opp.name || 'Opponent')) {
      tagNameRef.current.textContent = opp.name || 'Opponent';
    }
    const nextColor = opp.carColor || '#FF9F1C';
    if (nextColor !== colorRef.current) {
      colorRef.current = nextColor;
      setCarColor(nextColor);
    }

    const p = posRef.current;
    if (!p.initialized) {
      p.x = opp.x;
      p.y = opp.y;
      p.z = opp.z;
      p.heading = opp.heading;
      p.initialized = true;
    } else {
      const k = 1 - Math.exp(-14 * Math.min(delta, 0.05));
      p.x = THREE.MathUtils.lerp(p.x, opp.x, k);
      p.y = THREE.MathUtils.lerp(p.y, opp.y, k);
      p.z = THREE.MathUtils.lerp(p.z, opp.z, k);
      const diff = Math.atan2(
        Math.sin(opp.heading - p.heading),
        Math.cos(opp.heading - p.heading)
      );
      p.heading += diff * k;
    }

    g.position.set(p.x, p.y, p.z);
    g.rotation.set(0, p.heading, 0);

    wheelSpinRef.current += (opp.speed * delta) / 0.068;
    for (const w of spinGroups.current) {
      if (w) w.rotation.x = wheelSpinRef.current;
    }
  });

  return (
    <group ref={root} visible={false}>
      <RCBuggyModel
        primaryColor={carColor}
        accentColor="#FF9F1C"
        trimColor="#00F0FF"
        numberText="02"
        wingText="RIVAL 02"
        spinRefs={spinGroups}
        showUnderglowLight={false}
      />

      {/* Floating name tag */}
      <Html position={[0, 0.44, 0]} center distanceFactor={8} zIndexRange={[10, 0]}>
        <div
          ref={tagRef}
          style={{ display: 'none' }}
          className="pointer-events-none items-center gap-1 whitespace-nowrap rounded-full border border-[#FF9F1C]/60 bg-[#0B0D11]/90 px-2 py-0.5 shadow-lg"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#FF9F1C]" />
          <span
            ref={tagNameRef}
            className="telemetry-mono text-[9px] font-bold tracking-wider text-white uppercase"
          >
            Opponent
          </span>
        </div>
      </Html>
    </group>
  );
}
