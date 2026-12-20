import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { EnvironmentData } from '../types/schemas';
import { useGameStore } from '../store/useGameStore';
import { FurnitureMesh } from './FurnitureMesh';

function createFloorTexture(
  floorType: EnvironmentData['floor_type'],
  floorColor: string,
  width: number,
  depth: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.fillStyle = floorColor;
    ctx.fillRect(0, 0, size, size);

    const drawNoise = (count: number, alpha: number, minS = 1, maxS = 3) => {
      for (let i = 0; i < count; i++) {
        const x = (i * 73) % size;
        const y = ((i * 151) + Math.floor(i / 4) * 19) % size;
        const s = minS + (i % maxS);
        ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 1.4})`;
        ctx.fillRect(x, y, s, s);
      }
    };

    switch (floorType) {
      case 'wood': {
        const plankH = size / 6;
        for (let i = 0; i < 6; i++) {
          // Warm plank tone variation + subtle wood grain streaks
          const shade = i % 3 === 0 ? 'rgba(255,220,175,0.08)' : i % 3 === 1 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.03)';
          ctx.fillStyle = shade;
          ctx.fillRect(0, i * plankH, size, plankH);

          // Horizontal wood grain lines
          ctx.strokeStyle = 'rgba(0,0,0,0.09)';
          ctx.lineWidth = 1;
          for (let g = 1; g <= 4; g++) {
            const gy = i * plankH + (plankH * g) / 5;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(size, gy + ((i + g) % 2 === 0 ? 1.5 : -1.5));
            ctx.stroke();
          }

          // Plank seam bevel
          ctx.strokeStyle = 'rgba(0,0,0,0.34)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, i * plankH);
          ctx.lineTo(size, i * plankH);
          ctx.stroke();

          const jointX = ((i * 97 + 40) % (size - 40)) + 20;
          ctx.beginPath();
          ctx.moveTo(jointX, i * plankH);
          ctx.lineTo(jointX, (i + 1) * plankH);
          ctx.stroke();
        }
        drawNoise(180, 0.025, 1, 2);
        break;
      }

      case 'tile': {
        const step = size / 2;
        for (let y = 0; y < 2; y++) {
          for (let x = 0; x < 2; x++) {
            if ((x + y) % 2 === 0) {
              ctx.fillStyle = 'rgba(255,255,255,0.045)';
              ctx.fillRect(x * step, y * step, step, step);
            }
          }
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 4;
        ctx.strokeRect(0, 0, size, size);
        ctx.beginPath();
        ctx.moveTo(step, 0);
        ctx.lineTo(step, size);
        ctx.moveTo(0, step);
        ctx.lineTo(size, step);
        ctx.stroke();
        break;
      }

      case 'carpet':
        drawNoise(900, 0.055, 1, 2);
        break;

      case 'grass':
        drawNoise(700, 0.06, 2, 3);
        ctx.fillStyle = 'rgba(163,255,18,0.04)';
        for (let i = 0; i < 24; i++) {
          ctx.fillRect((i * 43) % size, (i * 89) % size, 3, 12);
        }
        break;

      case 'asphalt':
        drawNoise(1000, 0.07, 1, 2);
        break;

      case 'dirt':
        drawNoise(650, 0.08, 2, 4);
        break;

      case 'concrete':
      default:
        drawNoise(480, 0.045, 1, 3);
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, size, size);
        break;
    }

    // Subtle tactical grid overlay etched into the floor tile
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(Math.max(1, width / 2), Math.max(1, depth / 2));
  texture.anisotropy = 4;
  return texture;
}

function IndoorWalls({
  width,
  depth,
  wallColor,
}: {
  width: number;
  depth: number;
  wallColor: string;
}) {
  const wallH = 1.35;
  const thick = 0.16;
  const trimH = 0.07;

  const segments: Array<{ pos: [number, number, number]; size: [number, number, number]; trimSize: [number, number, number]; trimPos: [number, number, number] }> = [
    {
      pos: [0, wallH / 2, -depth / 2 - thick / 2],
      size: [width + thick * 2, wallH, thick],
      trimPos: [0, trimH / 2 + 0.005, -depth / 2 + 0.012],
      trimSize: [width, trimH, 0.024],
    },
    {
      pos: [0, wallH / 2, depth / 2 + thick / 2],
      size: [width + thick * 2, wallH, thick],
      trimPos: [0, trimH / 2 + 0.005, depth / 2 - 0.012],
      trimSize: [width, trimH, 0.024],
    },
    {
      pos: [-width / 2 - thick / 2, wallH / 2, 0],
      size: [thick, wallH, depth],
      trimPos: [-width / 2 + 0.012, trimH / 2 + 0.005, 0],
      trimSize: [0.024, trimH, depth],
    },
    {
      pos: [width / 2 + thick / 2, wallH / 2, 0],
      size: [thick, wallH, depth],
      trimPos: [width / 2 - 0.012, trimH / 2 + 0.005, 0],
      trimSize: [0.024, trimH, depth],
    },
  ];

  return (
    <group>
      {segments.map((seg, i) => (
        <group key={i}>
          <mesh position={seg.pos} castShadow receiveShadow>
            <boxGeometry args={seg.size} />
            <meshStandardMaterial color={wallColor} roughness={0.82} metalness={0.08} />
          </mesh>
          <mesh position={seg.trimPos}>
            <boxGeometry args={seg.trimSize} />
            <meshStandardMaterial
              color="#00F0FF"
              emissive="#00F0FF"
              emissiveIntensity={0.85}
              roughness={0.25}
            />
          </mesh>
          {/* Thin cap line along top edge of cutaway wall */}
          <mesh position={[seg.pos[0], wallH + 0.01, seg.pos[2]]}>
            <boxGeometry args={[seg.size[0], 0.02, seg.size[2]]} />
            <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function OutdoorGuardrails({ width, depth }: { width: number; depth: number }) {
  const railH = 0.35;
  const thick = 0.22;
  const segLen = 1.6;

  const buildSide = (
    length: number,
    axis: 'x' | 'z',
    offset: number,
    keyPrefix: string
  ) => {
    const count = Math.max(2, Math.round(length / segLen));
    const actualLen = length / count;
    return Array.from({ length: count }).map((_, i) => {
      const along = -length / 2 + actualLen * (i + 0.5);
      const isAmber = i % 2 === 0;
      const pos: [number, number, number] =
        axis === 'x' ? [along, railH / 2, offset] : [offset, railH / 2, along];
      const size: [number, number, number] =
        axis === 'x'
          ? [actualLen - 0.06, railH, thick]
          : [thick, railH, actualLen - 0.06];
      const stripePos: [number, number, number] =
        axis === 'x'
          ? [along, railH + 0.02, offset]
          : [offset, railH + 0.02, along];
      const stripeSize: [number, number, number] =
        axis === 'x' ? [actualLen - 0.1, 0.04, thick * 0.72] : [thick * 0.72, 0.04, actualLen - 0.1];

      return (
        <group key={`${keyPrefix}-${i}`}>
          <mesh position={pos} castShadow receiveShadow>
            <boxGeometry args={size} />
            <meshStandardMaterial color="#1E293B" roughness={0.68} metalness={0.28} />
          </mesh>
          <mesh position={stripePos}>
            <boxGeometry args={stripeSize} />
            <meshStandardMaterial
              color={isAmber ? '#FF9F1C' : '#00F0FF'}
              emissive={isAmber ? '#FF9F1C' : '#00F0FF'}
              emissiveIntensity={0.6}
              roughness={0.3}
            />
          </mesh>
        </group>
      );
    });
  };

  return (
    <group>
      {/* Distant horizon ground skirt */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#0C1322" roughness={0.98} />
      </mesh>
      {buildSide(width, 'x', -depth / 2 - thick / 2, 'n')}
      {buildSide(width, 'x', depth / 2 + thick / 2, 's')}
      {buildSide(depth, 'z', -width / 2 - thick / 2, 'w')}
      {buildSide(depth, 'z', width / 2 + thick / 2, 'e')}
    </group>
  );
}

function TacticalGrid({ width, depth }: { width: number; depth: number }) {
  const geometry = useMemo(() => {
    const pts: number[] = [];
    const hw = width / 2;
    const hd = depth / 2;
    const y = 0.005;

    for (let x = Math.ceil(-hw); x <= Math.floor(hw); x += 1) {
      pts.push(x, y, -hd, x, y, hd);
    }
    for (let z = Math.ceil(-hd); z <= Math.floor(hd); z += 1) {
      pts.push(-hw, y, z, hw, y, z);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }, [width, depth]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color="#00F0FF" transparent opacity={0.14} />
    </lineSegments>
  );
}

function createSomaiyaGroundTexture(width: number, depth: number): THREE.CanvasTexture {
  const cw = 1024;
  const ch = 768;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  const toPxX = (x: number) => ((x + width / 2) / width) * cw;
  const toPxY = (z: number) => ((z + depth / 2) / depth) * ch;
  const sx = cw / width;
  const sy = ch / depth;

  if (ctx) {
    // 1. Lush outer Somaiya campus grass
    ctx.fillStyle = '#3B7A23';
    ctx.fillRect(0, 0, cw, ch);

    // Subtle organic lawn grain
    for (let i = 0; i < 1600; i++) {
      const gx = (i * 197) % cw;
      const gy = ((i * 353) + Math.floor(i / 6) * 29) % ch;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.055)';
      ctx.fillRect(gx, gy, 3, 3);
    }

    // 2. Red synthetic 400m athletics running track oval
    const drawStadium = (outerX: number, outerZ: number, fill?: string, stroke?: string, lw = 2) => {
      const rx = outerX * sx;
      const ry = outerZ * sy;
      const r = ry;
      const straightHalf = Math.max(0, rx - r);
      const cx = cw / 2;
      const cy = ch / 2;
      ctx.beginPath();
      ctx.moveTo(cx - straightHalf, cy - r);
      ctx.lineTo(cx + straightHalf, cy - r);
      ctx.arc(cx + straightHalf, cy, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(cx - straightHalf, cy + r);
      ctx.arc(cx - straightHalf, cy, r, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lw;
        ctx.stroke();
      }
    };

    // Brick-red synthetic track surface
    drawStadium(10.8, 7.5, '#B93B2C', '#F8FAFC', 3);

    // 6 crisp concentric white running lanes
    const lanes = 5;
    for (let l = 1; l <= lanes; l++) {
      const frac = l / (lanes + 1);
      const ox = 10.8 - frac * (10.8 - 8.1);
      const oz = 7.5 - frac * (7.5 - 5.1);
      drawStadium(ox, oz, undefined, 'rgba(255,255,255,0.68)', 1.6);
    }

    // Inner bright manicured football pitch turf
    drawStadium(8.1, 5.1, '#54A42D', '#FFFFFF', 2.6);

    // Alternating mowed grass stripes inside the football pitch
    const pitchL = toPxX(-7.1);
    const pitchR = toPxX(7.1);
    const pitchT = toPxY(-4.2);
    const pitchB = toPxY(4.2);
    const pitchW = pitchR - pitchL;
    const pitchH = pitchB - pitchT;

    const stripeCount = 12;
    const stripeW = pitchW / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#5CB032' : '#4C9827';
      ctx.fillRect(pitchL + i * stripeW, pitchT, stripeW, pitchH);
    }

    // Realistic earthy brown wear patch near the bottom-right corner (as in Photo 1)
    const dirtGrad = ctx.createRadialGradient(
      toPxX(3.8),
      toPxY(4.9),
      10,
      toPxX(3.8),
      toPxY(4.9),
      3.4 * sx
    );
    dirtGrad.addColorStop(0, 'rgba(139, 90, 43, 0.78)');
    dirtGrad.addColorStop(0.55, 'rgba(139, 90, 43, 0.35)');
    dirtGrad.addColorStop(1, 'rgba(139, 90, 43, 0)');
    ctx.fillStyle = dirtGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Crisp white football pitch markings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(pitchL, pitchT, pitchW, pitchH);

    // Halfway line & center circle
    const midX = toPxX(0);
    const midY = toPxY(0);
    ctx.beginPath();
    ctx.moveTo(midX, pitchT);
    ctx.lineTo(midX, pitchB);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, 1.45 * sx, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Penalty boxes & 6-yard goal boxes (West & East)
    const penW = 2.1 * sx;
    const penH = 4.2 * sy;
    const sixW = 0.8 * sx;
    const sixH = 2.1 * sy;
    ctx.strokeRect(pitchL, midY - penH / 2, penW, penH);
    ctx.strokeRect(pitchL, midY - sixH / 2, sixW, sixH);
    ctx.strokeRect(pitchR - penW, midY - penH / 2, penW, penH);
    ctx.strokeRect(pitchR - sixW, midY - sixH / 2, sixW, sixH);

    // Penalty arcs
    ctx.beginPath();
    ctx.arc(pitchL + 1.5 * sx, midY, 1.15 * sx, -0.68, 0.68);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pitchR - 1.5 * sx, midY, 1.15 * sx, Math.PI - 0.68, Math.PI + 0.68);
    ctx.stroke();

    // Painted stadium lettering on both straightaways
    ctx.save();
    ctx.font = '900 28px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillText('SOMAIYA COLLEGE', midX, toPxY(-6.3));

    ctx.font = '800 22px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fillText('SOMAIYA VIDYAVIHAR • ATHLETICS TRACK', midX, toPxY(6.3));
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function SomaiyaStadiumProps({ width, depth }: { width: number; depth: number }) {
  const bannerTex = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#11161F';
      ctx.fillRect(0, 0, 1024, 192);
      // Somaiya crimson & amber racing stripe trim
      ctx.fillStyle = '#B93B2C';
      ctx.fillRect(0, 0, 1024, 22);
      ctx.fillStyle = '#FF9F1C';
      ctx.fillRect(0, 170, 1024, 22);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 72px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('SOMAIYA COLLEGE', 512, 84);

      ctx.fillStyle = '#00F0FF';
      ctx.font = '700 26px "JetBrains Mono", monospace';
      ctx.fillText('VIDYAVIHAR • FOOTBALL & ATHLETICS ARENA', 512, 142);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => () => bannerTex.dispose(), [bannerTex]);

  const northZ = -depth / 2 - 0.75;

  return (
    <group>
      {/* Far north SOMAIYA COLLEGE stadium banner board (outside guardrails) */}
      <group position={[0, 0, northZ]}>
        {[-3.4, 3.4].map((px, i) => (
          <mesh key={i} position={[px, 1.05, 0]} castShadow>
            <cylinderGeometry args={[0.08, 0.1, 2.1, 8]} />
            <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[0, 1.55, 0.08]} castShadow>
          <boxGeometry args={[8.4, 1.45, 0.14]} />
          <meshStandardMaterial color="#0F172A" roughness={0.5} metalness={0.4} />
        </mesh>
        <mesh position={[0, 1.55, 0.16]}>
          <planeGeometry args={[8.2, 1.32]} />
          <meshStandardMaterial
            map={bannerTex}
            emissiveMap={bannerTex}
            emissive="#FFFFFF"
            emissiveIntensity={0.45}
            roughness={0.35}
          />
        </mesh>
      </group>

      {/* Tall campus stadium floodlight towers (as visible in both photos) */}
      {[-width / 2 + 1.2, width / 2 - 1.2].map((fx, i) => (
        <group key={i} position={[fx, 0, northZ - 0.8]}>
          <mesh position={[0, 4.2, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.16, 8.4, 10]} />
            <meshStandardMaterial color="#CBD5E1" metalness={0.65} roughness={0.35} />
          </mesh>
          <mesh position={[0, 8.3, 0.18]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[1.35, 0.55, 0.18]} />
            <meshStandardMaterial color="#1E293B" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0, 8.28, 0.28]} rotation={[0.35, 0, 0]}>
            <boxGeometry args={[1.2, 0.4, 0.04]} />
            <meshStandardMaterial
              color="#FFFBEB"
              emissive="#FEF3C7"
              emissiveIntensity={2.2}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function RoomBuilder() {
  const sceneData = useGameStore((s) => s.sceneData);
  const showBounds = useGameStore((s) => s.showBounds);
  const { environment, objects } = sceneData;
  const { width, depth, floor_type, floor_color, wall_color, type, room_name } = environment;
  const isSomaiya = room_name.toLowerCase().includes('somaiya');

  const floorTexture = useMemo(
    () =>
      isSomaiya
        ? createSomaiyaGroundTexture(width, depth)
        : createFloorTexture(floor_type, floor_color, width, depth),
    [isSomaiya, floor_type, floor_color, width, depth]
  );

  useEffect(() => {
    return () => {
      floorTexture.dispose();
    };
  }, [floorTexture]);

  return (
    <group>
      {/* Main drivable surface */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial
          map={floorTexture}
          roughness={floor_type === 'tile' ? 0.34 : floor_type === 'wood' ? 0.42 : 0.85}
          metalness={floor_type === 'tile' ? 0.14 : floor_type === 'wood' ? 0.08 : 0.02}
        />
      </mesh>

      {/* Perimeter framing */}
      {type === 'indoor_room' ? (
        <IndoorWalls width={width} depth={depth} wallColor={wall_color} />
      ) : (
        <OutdoorGuardrails width={width} depth={depth} />
      )}

      {/* Decorative Somaiya stadium banner + floodlights outside perimeter */}
      {isSomaiya && <SomaiyaStadiumProps width={width} depth={depth} />}

      {/* Subtle faint tactical grid overlay clipped to arena */}
      {!isSomaiya && <TacticalGrid width={width} depth={depth} />}

      {/* Furniture / Outdoor obstacles */}
      {objects.map((obj) => (
        <FurnitureMesh key={obj.id} object={obj} showBounds={showBounds} />
      ))}
    </group>
  );
}
