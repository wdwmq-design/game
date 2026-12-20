import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface RCBuggyModelProps {
  primaryColor?: string;
  accentColor?: string;
  trimColor?: string;
  numberText?: string;
  wingText?: string;
  steerRefs?: React.MutableRefObject<(THREE.Group | null)[]>;
  spinRefs?: React.MutableRefObject<(THREE.Group | null)[]>;
  bodyTiltRef?: React.MutableRefObject<THREE.Group | null>;
  nitroFlameRef?: React.MutableRefObject<THREE.Group | null>;
  showUnderglowLight?: boolean;
}

const WHEEL_LAYOUT: ReadonlyArray<{ x: number; z: number; front: boolean }> = [
  { x: -0.158, z: 0.145, front: true },
  { x: 0.158, z: 0.145, front: true },
  { x: -0.162, z: -0.142, front: false },
  { x: 0.162, z: -0.142, front: false },
];

function createTireTreadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#15181E';
    ctx.fillRect(0, 0, 256, 128);
    // Bold chevron off-road lugs
    const cols = 10;
    const step = 256 / cols;
    for (let i = 0; i < cols; i++) {
      const x = i * step;
      ctx.fillStyle = '#242933';
      ctx.beginPath();
      ctx.moveTo(x + 2, 12);
      ctx.lineTo(x + step * 0.65, 12);
      ctx.lineTo(x + step * 0.9, 58);
      ctx.lineTo(x + step * 0.25, 58);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(x + step * 0.25, 70);
      ctx.lineTo(x + step * 0.9, 70);
      ctx.lineTo(x + step * 0.65, 116);
      ctx.lineTo(x + 2, 116);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#0A0C10';
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 0, step, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createHoodDecalTexture(
  primary: string,
  accent: string,
  trim: string,
  numberText: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Base royal blue body coat
    ctx.fillStyle = primary;
    ctx.fillRect(0, 0, 256, 256);

    // Dynamic cyan racing slashes
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, 40);
    ctx.lineTo(95, 12);
    ctx.lineTo(68, 256);
    ctx.lineTo(0, 256);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(256, 40);
    ctx.lineTo(161, 12);
    ctx.lineTo(188, 256);
    ctx.lineTo(256, 256);
    ctx.closePath();
    ctx.fill();

    // Neon lime speed stripes
    ctx.fillStyle = trim;
    ctx.fillRect(62, 0, 16, 256);
    ctx.fillRect(178, 0, 16, 256);

    // Crisp white rounded "01" number plate
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(66, 76, 124, 108, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '900 72px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numberText, 128, 134);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createWingTexture(
  primary: string,
  accent: string,
  trim: string,
  wingText: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, accent);
    grad.addColorStop(0.22, primary);
    grad.addColorStop(0.78, primary);
    grad.addColorStop(1, accent);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);

    // Neon lime racing stripes near endplates
    ctx.fillStyle = trim;
    ctx.fillRect(58, 0, 16, 128);
    ctx.fillRect(438, 0, 16, 128);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 58px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wingText, 256, 66);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSidePlateTexture(numberText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(8, 12, 112, 104, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.font = '900 62px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numberText, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}

function createBuggyShellGeometry(): THREE.ExtrudeGeometry {
  // Side profile in (z -> shape.x, y -> shape.y); extruded across chassis width
  const s = new THREE.Shape();
  s.moveTo(-0.175, 0.068); // rear lower deck
  s.lineTo(0.195, 0.068); // front nose bottom
  s.lineTo(0.205, 0.095); // front grille face
  s.lineTo(0.105, 0.132); // sloped racing hood
  s.lineTo(0.032, 0.195); // raked windshield
  s.lineTo(-0.068, 0.195); // roof top
  s.lineTo(-0.145, 0.132); // fastback rear pillar
  s.lineTo(-0.185, 0.125); // rear engine deck
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.165,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  // Center extrusion on X and orient shape.x along +Z
  geo.translate(0, 0, -0.0825);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function CoiloverShock({
  x,
  z,
  tiltX,
}: {
  x: number;
  z: number;
  tiltX: number;
}) {
  return (
    <group position={[x, 0.095, z]} rotation={[0, 0, tiltX]}>
      {/* Silver damper piston */}
      <mesh>
        <cylinderGeometry args={[0.008, 0.008, 0.088, 8]} />
        <meshStandardMaterial color="#CBD5E1" metalness={0.88} roughness={0.2} />
      </mesh>
      {/* Top chrome shock cap */}
      <mesh position={[0, 0.044, 0]}>
        <cylinderGeometry args={[0.013, 0.013, 0.016, 10]} />
        <meshStandardMaterial color="#E2E8F0" metalness={0.9} roughness={0.18} />
      </mesh>
      {/* Bright orange/copper coil spring rings */}
      {[-0.024, -0.01, 0.004, 0.018, 0.03].map((cy, idx) => (
        <mesh key={idx} position={[0, cy, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.014, 0.0036, 6, 14]} />
          <meshStandardMaterial
            color="#FF6B1A"
            metalness={0.55}
            roughness={0.28}
          />
        </mesh>
      ))}
    </group>
  );
}

function BuggyWheel({
  x,
  z,
  front,
  tireTex,
  accentColor,
  trimColor,
  spinRef,
  steerRef,
}: {
  x: number;
  z: number;
  front: boolean;
  tireTex: THREE.CanvasTexture;
  accentColor: string;
  trimColor: string;
  spinRef?: (g: THREE.Group | null) => void;
  steerRef?: (g: THREE.Group | null) => void;
}) {
  const side = Math.sign(x);
  const wheelR = front ? 0.064 : 0.07;
  const wheelW = front ? 0.056 : 0.064;

  return (
    <group position={[x, wheelR, z]} ref={front ? steerRef : undefined}>
      <group ref={spinRef}>
        {/* Chunky treaded rubber tire */}
        <mesh rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
          <cylinderGeometry args={[wheelR, wheelR, wheelW, 20]} />
          <meshStandardMaterial
            map={tireTex}
            roughness={0.9}
            metalness={0.05}
          />
        </mesh>

        {/* Recessed cyan alloy wheel barrel */}
        <mesh
          rotation={[0, 0, Math.PI / 2]}
          position={[side * (wheelW * 0.34), 0, 0]}
        >
          <cylinderGeometry args={[wheelR * 0.62, wheelR * 0.62, wheelW * 0.38, 14]} />
          <meshStandardMaterial
            color={accentColor}
            metalness={0.55}
            roughness={0.25}
          />
        </mesh>

        {/* Electric lime beadlock outer rim ring */}
        <mesh
          position={[side * (wheelW * 0.49), 0, 0]}
          rotation={[0, Math.PI / 2, 0]}
        >
          <torusGeometry args={[wheelR * 0.59, 0.0065, 8, 20]} />
          <meshStandardMaterial
            color={trimColor}
            emissive={trimColor}
            emissiveIntensity={0.28}
            roughness={0.32}
            metalness={0.35}
          />
        </mesh>

        {/* Multi-spoke cyan rim bars */}
        {[0, Math.PI / 3, (2 * Math.PI) / 3].map((ang, idx) => (
          <mesh
            key={idx}
            position={[side * (wheelW * 0.5), 0, 0]}
            rotation={[ang, 0, 0]}
          >
            <boxGeometry args={[0.007, wheelR * 1.12, 0.009]} />
            <meshStandardMaterial
              color={accentColor}
              metalness={0.65}
              roughness={0.25}
            />
          </mesh>
        ))}

        {/* Metallic axle center hub nut */}
        <mesh
          rotation={[0, 0, Math.PI / 2]}
          position={[side * (wheelW * 0.52), 0, 0]}
        >
          <cylinderGeometry args={[0.012, 0.014, 0.01, 8]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.92} roughness={0.2} />
        </mesh>
      </group>
    </group>
  );
}

export function RCBuggyModel({
  primaryColor = '#2563EB',
  accentColor = '#00D4FF',
  trimColor = '#A3FF12',
  numberText = '01',
  wingText = 'RACER AI',
  steerRefs,
  spinRefs,
  bodyTiltRef,
  nitroFlameRef,
  showUnderglowLight = true,
}: RCBuggyModelProps) {
  const antennaRef = useRef<THREE.Group>(null);

  const shellGeo = useMemo(() => createBuggyShellGeometry(), []);
  const tireTex = useMemo(() => createTireTreadTexture(), []);
  const hoodTex = useMemo(
    () => createHoodDecalTexture(primaryColor, accentColor, trimColor, numberText),
    [primaryColor, accentColor, trimColor, numberText]
  );
  const wingTex = useMemo(
    () => createWingTexture(primaryColor, accentColor, trimColor, wingText),
    [primaryColor, accentColor, trimColor, wingText]
  );
  const sidePlateTex = useMemo(() => createSidePlateTexture(numberText), [numberText]);
  const shadowTex = useMemo(() => createContactShadowTexture(), []);

  useEffect(() => () => shellGeo.dispose(), [shellGeo]);
  useEffect(() => () => tireTex.dispose(), [tireTex]);
  useEffect(() => () => hoodTex.dispose(), [hoodTex]);
  useEffect(() => () => wingTex.dispose(), [wingTex]);
  useEffect(() => () => sidePlateTex.dispose(), [sidePlateTex]);
  useEffect(() => () => shadowTex.dispose(), [shadowTex]);

  useFrame(({ clock }) => {
    if (antennaRef.current) {
      const t = clock.elapsedTime;
      antennaRef.current.rotation.z = 0.14 + Math.sin(t * 7.5) * 0.07;
      antennaRef.current.rotation.x = -0.18 + Math.cos(t * 6.2) * 0.05;
    }
  });

  return (
    <group>
      {/* Grounded contact shadow disc right beneath the buggy */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <planeGeometry args={[0.48, 0.62]} />
        <meshBasicMaterial
          map={shadowTex}
          transparent
          opacity={0.75}
          depthWrite={false}
        />
      </mesh>

      {/* Lower dark composite tub chassis + suspension A-arms */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.16, 0.028, 0.36]} />
        <meshStandardMaterial color="#1A1F28" roughness={0.65} metalness={0.35} />
      </mesh>

      {/* 4 Suspension wishbone A-arms connecting chassis tub to wheel hubs */}
      {WHEEL_LAYOUT.map((w, i) => (
        <mesh
          key={`arm-${i}`}
          position={[w.x * 0.56, 0.06, w.z]}
          rotation={[0, 0, Math.sign(w.x) * -0.08]}
          castShadow
        >
          <boxGeometry args={[0.12, 0.014, 0.036]} />
          <meshStandardMaterial color="#252B36" roughness={0.55} metalness={0.45} />
        </mesh>
      ))}

      {/* 4 Angled orange coilover shocks */}
      <CoiloverShock x={-0.118} z={0.145} tiltX={0.32} />
      <CoiloverShock x={0.118} z={0.145} tiltX={-0.32} />
      <CoiloverShock x={-0.12} z={-0.142} tiltX={0.28} />
      <CoiloverShock x={0.12} z={-0.142} tiltX={-0.28} />

      {/* Sprung buggy body group (supports dynamic pitch/roll suspension feel) */}
      <group ref={bodyTiltRef}>
        {/* Main sculpted aerodynamic buggy shell */}
        <mesh geometry={shellGeo} castShadow receiveShadow>
          <meshPhysicalMaterial
            color={primaryColor}
            roughness={0.22}
            metalness={0.28}
            clearcoat={0.85}
            clearcoatRoughness={0.16}
          />
        </mesh>

        {/* Racing livery hood decal ("01" + cyan/lime stripes) */}
        <mesh position={[0, 0.127, 0.148]} rotation={[-1.22, 0, 0]}>
          <planeGeometry args={[0.14, 0.115]} />
          <meshStandardMaterial
            map={hoodTex}
            roughness={0.28}
            metalness={0.18}
          />
        </mesh>

        {/* Roof cyan/lime speed stripe + roof air scoop */}
        <mesh position={[0, 0.212, -0.015]} castShadow>
          <boxGeometry args={[0.072, 0.022, 0.085]} />
          <meshStandardMaterial color={primaryColor} roughness={0.25} metalness={0.35} />
        </mesh>
        <mesh position={[0, 0.212, 0.029]}>
          <boxGeometry args={[0.056, 0.014, 0.008]} />
          <meshStandardMaterial color="#0A0D12" roughness={0.8} />
        </mesh>
        {[-0.048, 0.048].map((sx, i) => (
          <mesh key={`rs-${i}`} position={[sx, 0.209, -0.015]}>
            <boxGeometry args={[0.014, 0.004, 0.095]} />
            <meshStandardMaterial color={trimColor} emissive={trimColor} emissiveIntensity={0.25} />
          </mesh>
        ))}

        {/* Dark glossy windshield & side windows */}
        <mesh position={[0, 0.17, 0.072]} rotation={[-0.72, 0, 0]}>
          <boxGeometry args={[0.148, 0.008, 0.092]} />
          <meshPhysicalMaterial
            color="#0B111C"
            roughness={0.06}
            metalness={0.85}
            clearcoat={1}
          />
        </mesh>
        {[-0.096, 0.096].map((wx, i) => (
          <mesh key={`sw-${i}`} position={[wx, 0.164, -0.018]}>
            <boxGeometry args={[0.006, 0.048, 0.12]} />
            <meshPhysicalMaterial
              color="#0B111C"
              roughness={0.08}
              metalness={0.88}
              clearcoat={1}
            />
          </mesh>
        ))}

        {/* Side pods + "01" racing door number plates + cyan rocker LED strips */}
        {[-1, 1].map((side) => (
          <group key={`pod-${side}`}>
            <mesh position={[side * 0.104, 0.098, 0.01]} castShadow>
              <boxGeometry args={[0.032, 0.048, 0.16]} />
              <meshStandardMaterial color={accentColor} roughness={0.28} metalness={0.3} />
            </mesh>
            <mesh
              position={[side * 0.122, 0.1, 0.015]}
              rotation={[0, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0]}
            >
              <planeGeometry args={[0.062, 0.046]} />
              <meshStandardMaterial map={sidePlateTex} roughness={0.32} />
            </mesh>
            {/* Glowing cyan underbody rocker bar */}
            <mesh position={[side * 0.102, 0.056, 0.005]}>
              <boxGeometry args={[0.012, 0.009, 0.19]} />
              <meshStandardMaterial
                color="#00F0FF"
                emissive="#00F0FF"
                emissiveIntensity={1.65}
              />
            </mesh>
            {/* Flared front wheel arch eyebrow */}
            <mesh
              position={[side * 0.118, 0.125, 0.13]}
              rotation={[0.25, 0, side * -0.18]}
              castShadow
            >
              <boxGeometry args={[0.052, 0.012, 0.095]} />
              <meshStandardMaterial color={accentColor} roughness={0.28} metalness={0.3} />
            </mesh>
          </group>
        ))}

        {/* Tubular front bullbar bumper + silver skid plate + grille */}
        <group position={[0, 0.074, 0.215]}>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0, 0.014, 0.016]} castShadow>
            <cylinderGeometry args={[0.0085, 0.0085, 0.195, 10]} />
            <meshStandardMaterial color="#363D4A" metalness={0.75} roughness={0.3} />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[0, -0.012, 0.012]}>
            <cylinderGeometry args={[0.007, 0.007, 0.165, 8]} />
            <meshStandardMaterial color="#363D4A" metalness={0.75} roughness={0.3} />
          </mesh>
          {/* Brushed aluminum skid plate */}
          <mesh position={[0, -0.008, 0.014]} rotation={[0.48, 0, 0]} castShadow>
            <boxGeometry args={[0.095, 0.036, 0.008]} />
            <meshStandardMaterial color="#94A3B8" metalness={0.85} roughness={0.25} />
          </mesh>
        </group>

        {/* Twin round projector LED headlights */}
        {[-0.072, 0.072].map((hx, i) => (
          <group key={`hl-${i}`} position={[hx, 0.105, 0.205]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.022, 0.024, 0.02, 14]} />
              <meshStandardMaterial color="#272D38" metalness={0.8} roughness={0.25} />
            </mesh>
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.01]}>
              <cylinderGeometry args={[0.017, 0.017, 0.006, 14]} />
              <meshStandardMaterial
                color="#FFFFFF"
                emissive="#E0F7FF"
                emissiveIntensity={2.6}
              />
            </mesh>
          </group>
        ))}

        {/* Exposed rear chrome engine heatsink + red nitro bottle */}
        <mesh position={[0, 0.145, -0.132]} castShadow>
          <boxGeometry args={[0.075, 0.032, 0.065]} />
          <meshStandardMaterial color="#CBD5E1" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh position={[-0.048, 0.136, -0.15]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.014, 0.014, 0.055, 10]} />
          <meshStandardMaterial color="#DC2626" metalness={0.6} roughness={0.28} />
        </mesh>

        {/* High-mounted "RACER AI" rear racing wing + endplates */}
        <group position={[0, 0.195, -0.188]}>
          {[-0.068, 0.068].map((sx, i) => (
            <mesh key={`ws-${i}`} position={[sx, -0.042, 0.012]} rotation={[0.25, 0, 0]} castShadow>
              <boxGeometry args={[0.014, 0.072, 0.032]} />
              <meshStandardMaterial color="#1E242E" metalness={0.6} roughness={0.35} />
            </mesh>
          ))}
          <mesh rotation={[0.18, 0, 0]} castShadow>
            <boxGeometry args={[0.265, 0.012, 0.072]} />
            <meshStandardMaterial color={primaryColor} roughness={0.25} metalness={0.35} />
          </mesh>
          <mesh position={[0, 0.007, 0]} rotation={[-Math.PI / 2 + 0.18, 0, 0]}>
            <planeGeometry args={[0.255, 0.068]} />
            <meshStandardMaterial map={wingTex} roughness={0.28} />
          </mesh>
          {[-0.136, 0.136].map((ex, i) => (
            <mesh key={`ep-${i}`} position={[ex, 0.002, 0]} rotation={[0.18, 0, 0]} castShadow>
              <boxGeometry args={[0.01, 0.056, 0.088]} />
              <meshStandardMaterial color={accentColor} roughness={0.3} metalness={0.35} />
            </mesh>
          ))}
        </group>

        {/* Whip antenna with glowing neon cyan/lime pennant flag */}
        <group ref={antennaRef} position={[-0.085, 0.135, -0.145]}>
          <mesh position={[0, 0.115, 0]}>
            <cylinderGeometry args={[0.0022, 0.004, 0.23, 6]} />
            <meshStandardMaterial color="#1E242E" roughness={0.5} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.205, -0.028]} rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[0.06, 0.036]} />
            <meshStandardMaterial
              color="#0D253F"
              emissive={trimColor}
              emissiveIntensity={0.95}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>

        {/* Dynamic twin nitro exhaust flames (scaled dynamically by RCCar) */}
        <group ref={nitroFlameRef} position={[0, 0.095, -0.215]} visible={false}>
          {[-0.038, 0.038].map((fx, i) => (
            <mesh key={i} position={[fx, 0, -0.055]} rotation={[-Math.PI / 2, 0, 0]}>
              <coneGeometry args={[0.022, 0.14, 10]} />
              <meshBasicMaterial color="#00F0FF" transparent opacity={0.85} />
            </mesh>
          ))}
        </group>
      </group>

      {/* 4 Oversized chunky off-road wheels */}
      {WHEEL_LAYOUT.map((w, i) => (
        <BuggyWheel
          key={i}
          x={w.x}
          z={w.z}
          front={w.front}
          tireTex={tireTex}
          accentColor={accentColor}
          trimColor={trimColor}
          spinRef={
            spinRefs
              ? (g) => {
                  spinRefs.current[i] = g;
                }
              : undefined
          }
          steerRef={
            steerRefs
              ? (g) => {
                  steerRefs.current[i] = g;
                }
              : undefined
          }
        />
      ))}

      {showUnderglowLight && (
        <pointLight
          position={[0, 0.045, 0.02]}
          color="#00F0FF"
          intensity={1.15}
          distance={2.4}
        />
      )}
    </group>
  );
}
