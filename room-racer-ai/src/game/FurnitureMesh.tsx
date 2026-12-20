import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { SceneObject } from '../types/schemas';

interface FurnitureMeshProps {
  object: SceneObject;
  showBounds?: boolean;
}

function shadeColor(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.l = THREE.MathUtils.clamp(hsl.l * factor, 0.04, 0.94);
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return `#${c.getHexString()}`;
}

function RampWedge({
  w,
  h,
  d,
  color,
  accent,
}: {
  w: number;
  h: number;
  d: number;
  color: string;
  accent: string;
}) {
  const geometry = useMemo(() => {
    const hw = w / 2;
    const hd = d / 2;
    // Rises from y=0 at -hd (back) to y=h at +hd (front, local +Z)
    const shape = new THREE.Shape();
    shape.moveTo(-hd, 0);
    shape.lineTo(hd, 0);
    shape.lineTo(hd, h);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: w,
      bevelEnabled: false,
    });
    // ExtrudeGeometry puts shape in XY and extrudes along +Z.
    // Rotate +90deg around Y maps shape X -> -Z, so rotate -90deg around Y maps shape X -> +Z.
    geo.translate(0, 0, -hw);
    geo.rotateY(-Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  }, [w, h, d]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.65} metalness={0.15} />
      </mesh>
      <mesh position={[0, h - 0.015, d / 2 - 0.06]} receiveShadow>
        <boxGeometry args={[w * 0.94, 0.03, 0.12]} />
        <meshStandardMaterial
          color={accent}
          emissive="#A3FF12"
          emissiveIntensity={0.45}
          roughness={0.4}
        />
      </mesh>
    </group>
  );
}

function BoundsWireframe({ w, h, d }: { w: number; h: number; d: number }) {
  const edges = useMemo(() => {
    const box = new THREE.BoxGeometry(w, Math.max(h, 0.08), d);
    const geo = new THREE.EdgesGeometry(box);
    box.dispose();
    return geo;
  }, [w, h, d]);

  useEffect(() => () => edges.dispose(), [edges]);

  return (
    <lineSegments geometry={edges} position={[0, Math.max(h, 0.08) / 2, 0]}>
      <lineBasicMaterial color="#00F0FF" transparent opacity={0.95} />
    </lineSegments>
  );
}

function renderObjectGeometry(
  type: SceneObject['type'],
  w: number,
  h: number,
  d: number,
  base: string,
  light: string,
  dark: string
) {
  switch (type) {
    case 'sofa': {
      const armW = Math.min(w * 0.14, 0.24);
      const backD = Math.min(d * 0.26, 0.26);
      const seatH = h * 0.48;
      return (
        <group>
          <mesh position={[0, seatH * 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, seatH * 0.84, d]} />
            <meshStandardMaterial color={dark} roughness={0.85} />
          </mesh>
          <mesh position={[0, seatH * 0.82, backD * 0.35]} castShadow receiveShadow>
            <boxGeometry args={[w - armW * 2, seatH * 0.42, d - backD * 0.85]} />
            <meshStandardMaterial color={light} roughness={0.88} />
          </mesh>
          <mesh position={[0, h * 0.62, -d / 2 + backD / 2]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.76, backD]} />
            <meshStandardMaterial color={base} roughness={0.85} />
          </mesh>
          <mesh position={[-w / 2 + armW / 2, h * 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[armW, h * 0.56, d]} />
            <meshStandardMaterial color={base} roughness={0.85} />
          </mesh>
          <mesh position={[w / 2 - armW / 2, h * 0.42, 0]} castShadow receiveShadow>
            <boxGeometry args={[armW, h * 0.56, d]} />
            <meshStandardMaterial color={base} roughness={0.85} />
          </mesh>
        </group>
      );
    }

    case 'table': {
      const topH = Math.max(h * 0.12, 0.04);
      const legS = Math.min(w, d) * 0.08;
      const lx = w / 2 - legS * 1.1;
      const lz = d / 2 - legS * 1.1;
      const legH = h - topH;
      return (
        <group>
          <mesh position={[0, h - topH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, topH, d]} />
            <meshStandardMaterial color={base} roughness={0.45} metalness={0.08} />
          </mesh>
          {[
            [-lx, -lz],
            [lx, -lz],
            [-lx, lz],
            [lx, lz],
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, legH / 2, z]} castShadow receiveShadow>
              <boxGeometry args={[legS, legH, legS]} />
              <meshStandardMaterial color={dark} roughness={0.5} metalness={0.25} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'desk': {
      const topH = Math.max(h * 0.08, 0.045);
      const legT = 0.055;
      const legH = h - topH;
      return (
        <group>
          <mesh position={[0, h - topH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, topH, d]} />
            <meshStandardMaterial color={light} roughness={0.48} />
          </mesh>
          <mesh position={[-w / 2 + legT, legH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[legT, legH, d * 0.88]} />
            <meshStandardMaterial color={dark} roughness={0.6} metalness={0.2} />
          </mesh>
          <mesh position={[w / 2 - legT * 2.2, legH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[Math.min(w * 0.22, 0.34), legH, d * 0.88]} />
            <meshStandardMaterial color={base} roughness={0.58} />
          </mesh>
          {/* Subtle laptop/monitor accent */}
          <mesh position={[0, h + 0.14, -d * 0.2]} castShadow>
            <boxGeometry args={[Math.min(w * 0.34, 0.52), 0.26, 0.03]} />
            <meshStandardMaterial
              color="#1A2230"
              emissive="#00F0FF"
              emissiveIntensity={0.28}
              roughness={0.25}
              metalness={0.6}
            />
          </mesh>
          <mesh position={[0, h + 0.015, -d * 0.2]} castShadow>
            <boxGeometry args={[0.14, 0.03, 0.12]} />
            <meshStandardMaterial color="#1E242D" metalness={0.5} roughness={0.4} />
          </mesh>
        </group>
      );
    }

    case 'bed': {
      const frameH = h * 0.36;
      const mattH = h * 0.42;
      return (
        <group>
          <mesh position={[0, frameH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, frameH, d]} />
            <meshStandardMaterial color={dark} roughness={0.7} />
          </mesh>
          <mesh position={[0, frameH + mattH / 2, 0.02]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.96, mattH, d * 0.94]} />
            <meshStandardMaterial color={base} roughness={0.85} />
          </mesh>
          <mesh position={[0, frameH + mattH + 0.02, d * 0.14]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.98, 0.06, d * 0.66]} />
            <meshStandardMaterial color={light} roughness={0.9} />
          </mesh>
          {/* Headboard */}
          <mesh position={[0, h * 0.62, -d / 2 + 0.05]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 1.15, 0.09]} />
            <meshStandardMaterial color={dark} roughness={0.65} />
          </mesh>
          {/* Pillows */}
          {[-w * 0.23, w * 0.23].map((px, i) => (
            <mesh
              key={i}
              position={[px, frameH + mattH + 0.06, -d * 0.28]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[w * 0.38, 0.12, d * 0.22]} />
              <meshStandardMaterial color="#E2E8F0" roughness={0.92} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'chair': {
      const seatY = h * 0.5;
      const legT = 0.045;
      const lx = w * 0.38;
      const lz = d * 0.38;
      return (
        <group>
          <mesh position={[0, seatY, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.92, 0.07, d * 0.92]} />
            <meshStandardMaterial color={base} roughness={0.65} />
          </mesh>
          <mesh position={[0, h * 0.76, -d * 0.38]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.9, h * 0.48, 0.065]} />
            <meshStandardMaterial color={light} roughness={0.65} />
          </mesh>
          {[
            [-lx, -lz],
            [lx, -lz],
            [-lx, lz],
            [lx, lz],
          ].map(([x, z], i) => (
            <mesh key={i} position={[x, seatY / 2, z]} castShadow receiveShadow>
              <boxGeometry args={[legT, seatY, legT]} />
              <meshStandardMaterial color={dark} roughness={0.5} metalness={0.3} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'cabinet': {
      const doorW = w * 0.44;
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={base} roughness={0.5} metalness={0.12} />
          </mesh>
          {[-doorW * 0.54, doorW * 0.54].map((dx, i) => (
            <group key={i}>
              <mesh position={[dx, h * 0.5, d / 2 + 0.012]} castShadow receiveShadow>
                <boxGeometry args={[doorW, h * 0.86, 0.024]} />
                <meshStandardMaterial color={light} roughness={0.48} />
              </mesh>
              <mesh position={[dx + (i === 0 ? doorW * 0.36 : -doorW * 0.36), h * 0.52, d / 2 + 0.032]}>
                <boxGeometry args={[0.02, Math.min(h * 0.22, 0.24), 0.02]} />
                <meshStandardMaterial color="#CBD5E1" metalness={0.8} roughness={0.25} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, h + 0.015, 0]} receiveShadow>
            <boxGeometry args={[w * 1.02, 0.03, d * 1.02]} />
            <meshStandardMaterial color={dark} roughness={0.42} />
          </mesh>
        </group>
      );
    }

    case 'plant': {
      const potH = h * 0.34;
      const potR = Math.min(w, d) * 0.38;
      return (
        <group>
          <mesh position={[0, potH / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[potR * 0.95, potR * 0.72, potH, 10]} />
            <meshStandardMaterial color="#8A5A44" roughness={0.82} />
          </mesh>
          <mesh position={[0, potH * 0.94, 0]}>
            <cylinderGeometry args={[potR * 0.86, potR * 0.86, 0.04, 10]} />
            <meshStandardMaterial color="#2D1E16" roughness={0.95} />
          </mesh>
          <mesh position={[0, potH + h * 0.28, 0]} castShadow receiveShadow>
            <dodecahedronGeometry args={[Math.min(w, d) * 0.44, 0]} />
            <meshStandardMaterial color={base} roughness={0.8} />
          </mesh>
          <mesh position={[w * 0.16, potH + h * 0.42, d * 0.1]} castShadow>
            <dodecahedronGeometry args={[Math.min(w, d) * 0.3, 0]} />
            <meshStandardMaterial color={light} roughness={0.82} />
          </mesh>
          <mesh position={[-w * 0.15, potH + h * 0.34, -d * 0.12]} castShadow>
            <dodecahedronGeometry args={[Math.min(w, d) * 0.26, 0]} />
            <meshStandardMaterial color={dark} roughness={0.85} />
          </mesh>
        </group>
      );
    }

    case 'rug':
      return (
        <group>
          <mesh position={[0, 0.01, 0]} receiveShadow>
            <boxGeometry args={[w, 0.02, d]} />
            <meshStandardMaterial color={base} roughness={0.96} />
          </mesh>
          <mesh position={[0, 0.021, 0]} receiveShadow>
            <boxGeometry args={[w * 0.86, 0.004, d * 0.82]} />
            <meshStandardMaterial color={light} roughness={0.95} />
          </mesh>
        </group>
      );

    case 'tree': {
      const trunkH = h * 0.42;
      const trunkR = Math.min(w, d) * 0.14;
      const crownR = Math.max(w, d) * 0.56;
      return (
        <group>
          <mesh position={[0, trunkH / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[trunkR * 0.78, trunkR, trunkH, 8]} />
            <meshStandardMaterial color="#5C4033" roughness={0.92} />
          </mesh>
          <mesh position={[0, trunkH + h * 0.2, 0]} castShadow receiveShadow>
            <coneGeometry args={[crownR, h * 0.46, 8]} />
            <meshStandardMaterial color={dark} roughness={0.84} />
          </mesh>
          <mesh position={[0, trunkH + h * 0.4, 0]} castShadow receiveShadow>
            <coneGeometry args={[crownR * 0.76, h * 0.4, 8]} />
            <meshStandardMaterial color={base} roughness={0.82} />
          </mesh>
          <mesh position={[0, trunkH + h * 0.54, 0]} castShadow>
            <dodecahedronGeometry args={[crownR * 0.34, 0]} />
            <meshStandardMaterial color={light} roughness={0.8} />
          </mesh>
        </group>
      );
    }

    case 'bush': {
      const r = Math.min(w, d) * 0.44;
      return (
        <group>
          <mesh position={[-w * 0.22, h * 0.42, 0]} castShadow receiveShadow>
            <dodecahedronGeometry args={[r * 0.85, 1]} />
            <meshStandardMaterial color={dark} roughness={0.88} />
          </mesh>
          <mesh position={[0, h * 0.54, 0.04]} castShadow receiveShadow>
            <dodecahedronGeometry args={[r, 1]} />
            <meshStandardMaterial color={base} roughness={0.85} />
          </mesh>
          <mesh position={[w * 0.24, h * 0.4, -0.05]} castShadow receiveShadow>
            <dodecahedronGeometry args={[r * 0.8, 1]} />
            <meshStandardMaterial color={light} roughness={0.86} />
          </mesh>
        </group>
      );
    }

    case 'bench': {
      const seatY = h * 0.48;
      const legW = 0.08;
      const lx = w * 0.38;
      return (
        <group>
          <mesh position={[-lx, seatY / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[legW, seatY, d * 0.8]} />
            <meshStandardMaterial color="#1F242D" metalness={0.6} roughness={0.45} />
          </mesh>
          <mesh position={[lx, seatY / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[legW, seatY, d * 0.8]} />
            <meshStandardMaterial color="#1F242D" metalness={0.6} roughness={0.45} />
          </mesh>
          {[-0.22, 0, 0.22].map((fz, i) => (
            <mesh key={i} position={[0, seatY + 0.025, d * fz]} castShadow receiveShadow>
              <boxGeometry args={[w, 0.05, d * 0.2]} />
              <meshStandardMaterial color={i === 1 ? light : base} roughness={0.72} />
            </mesh>
          ))}
          <mesh position={[0, h * 0.82, -d * 0.36]} rotation={[-0.18, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h * 0.28, 0.06]} />
            <meshStandardMaterial color={base} roughness={0.72} />
          </mesh>
        </group>
      );
    }

    case 'cone': {
      const baseH = 0.06;
      const r = Math.min(w, d) * 0.38;
      return (
        <group>
          <mesh position={[0, baseH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.92, baseH, d * 0.92]} />
            <meshStandardMaterial color="#1E232A" roughness={0.85} />
          </mesh>
          <mesh position={[0, baseH + (h - baseH) / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[r * 0.2, r, h - baseH, 12]} />
            <meshStandardMaterial color={base} roughness={0.5} />
          </mesh>
          <mesh position={[0, baseH + (h - baseH) * 0.45, 0]}>
            <cylinderGeometry args={[r * 0.52, r * 0.68, (h - baseH) * 0.22, 12]} />
            <meshStandardMaterial
              color="#F8FAFC"
              emissive="#FFFFFF"
              emissiveIntensity={0.2}
              roughness={0.35}
            />
          </mesh>
        </group>
      );
    }

    case 'car': {
      const wheelR = Math.min(h * 0.24, 0.32);
      const bodyH = h * 0.42;
      const cabH = h * 0.38;
      return (
        <group>
          <mesh position={[0, wheelR + bodyH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, bodyH, d]} />
            <meshStandardMaterial color={base} roughness={0.32} metalness={0.55} />
          </mesh>
          <mesh position={[0, wheelR + bodyH + cabH / 2, -d * 0.06]} castShadow receiveShadow>
            <boxGeometry args={[w * 0.84, cabH, d * 0.54]} />
            <meshStandardMaterial color={light} roughness={0.28} metalness={0.5} />
          </mesh>
          <mesh position={[0, wheelR + bodyH + cabH * 0.46, -d * 0.06]}>
            <boxGeometry args={[w * 0.86, cabH * 0.6, d * 0.48]} />
            <meshStandardMaterial color="#0F172A" roughness={0.12} metalness={0.85} />
          </mesh>
          {[
            [-w * 0.48, -d * 0.3],
            [w * 0.48, -d * 0.3],
            [-w * 0.48, d * 0.3],
            [w * 0.48, d * 0.3],
          ].map(([wx, wz], i) => (
            <mesh
              key={i}
              position={[wx, wheelR, wz]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            >
              <cylinderGeometry args={[wheelR, wheelR, 0.22, 12]} />
              <meshStandardMaterial color="#111318" roughness={0.9} />
            </mesh>
          ))}
          {[-w * 0.32, w * 0.32].map((hx, i) => (
            <mesh key={`h-${i}`} position={[hx, wheelR + bodyH * 0.6, d / 2 + 0.01]}>
              <boxGeometry args={[w * 0.2, 0.08, 0.04]} />
              <meshStandardMaterial color="#FEF9C3" emissive="#FEF08A" emissiveIntensity={0.8} />
            </mesh>
          ))}
          {[-w * 0.32, w * 0.32].map((tx, i) => (
            <mesh key={`t-${i}`} position={[tx, wheelR + bodyH * 0.6, -d / 2 - 0.01]}>
              <boxGeometry args={[w * 0.22, 0.08, 0.04]} />
              <meshStandardMaterial color="#EF4444" emissive="#DC2626" emissiveIntensity={0.7} />
            </mesh>
          ))}
        </group>
      );
    }

    case 'barrier': {
      const stripes = 5;
      const segW = w / stripes;
      return (
        <group>
          {[-w * 0.36, w * 0.36].map((fx, i) => (
            <mesh key={i} position={[fx, h * 0.34, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.14, h * 0.68, d * 0.96]} />
              <meshStandardMaterial color="#1E242E" roughness={0.75} metalness={0.3} />
            </mesh>
          ))}
          {Array.from({ length: stripes }).map((_, i) => (
            <mesh
              key={i}
              position={[-w / 2 + segW * (i + 0.5), h * 0.68, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[segW * 0.98, h * 0.42, d * 0.65]} />
              <meshStandardMaterial
                color={i % 2 === 0 ? base : '#F1F5F9'}
                emissive={i % 2 === 0 ? '#FF9F1C' : '#000000'}
                emissiveIntensity={i % 2 === 0 ? 0.2 : 0}
                roughness={0.45}
              />
            </mesh>
          ))}
        </group>
      );
    }

    case 'ramp':
      return <RampWedge w={w} h={h} d={d} color={base} accent={light} />;

    case 'box':
    default:
      return (
        <group>
          <mesh position={[0, h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={base} roughness={0.72} />
          </mesh>
          <mesh position={[0, h * 0.5, 0]} receiveShadow>
            <boxGeometry args={[w * 1.015, h * 0.14, d * 1.015]} />
            <meshStandardMaterial color={dark} roughness={0.65} />
          </mesh>
          <mesh position={[0, h + 0.008, 0]} receiveShadow>
            <boxGeometry args={[w * 0.82, 0.016, d * 0.82]} />
            <meshStandardMaterial color={light} roughness={0.75} />
          </mesh>
        </group>
      );
  }
}

export function FurnitureMesh({ object, showBounds = false }: FurnitureMeshProps) {
  const { width, height, depth, color, type, position, rotation_y } = object;

  const palette = useMemo(
    () => ({
      base: color,
      light: shadeColor(color, 1.28),
      dark: shadeColor(color, 0.68),
    }),
    [color]
  );

  return (
    <group position={[position.x, 0, position.z]} rotation={[0, rotation_y, 0]}>
      {renderObjectGeometry(type, width, height, depth, palette.base, palette.light, palette.dark)}
      {showBounds && <BoundsWireframe w={width} h={height} d={depth} />}
    </group>
  );
}
