import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useGameStore } from '../store/useGameStore';
import { CameraRig } from './CameraRig';
import { GhostCar } from './ghost/GhostSystem';
import { RemoteCar } from './multiplayer/RemoteCar';
import { RaceObjects } from './RaceObjects';
import { RCCar } from './RCCar';
import { RoomBuilder } from './RoomBuilder';

function SceneLightingAndAtmosphere() {
  const environment = useGameStore((s) => s.sceneData.environment);
  const isOutdoor = environment.type === 'outdoor_area';
  const backdrop = isOutdoor ? '#111E36' : '#0E1118';
  const extent = Math.max(environment.width, environment.depth) * 0.72;

  const moodConfig = (() => {
    switch (environment.lighting_mood) {
      case 'warm':
        return {
          ambient: 0.35,
          dirColor: '#FFF1DB',
          dirIntensity: 1.9,
          rimColor: '#7DD3FC',
          hemiSky: '#FDE68A',
          hemiGround: '#3E2B22',
        };
      case 'dim':
        return {
          ambient: 0.28,
          dirColor: '#DBEAFE',
          dirIntensity: 1.35,
          rimColor: '#38BDF8',
          hemiSky: '#94A3B8',
          hemiGround: '#111827',
        };
      case 'outdoor':
        return {
          ambient: 0.42,
          dirColor: '#FFF8E7',
          dirIntensity: 2.1,
          rimColor: '#60A5FA',
          hemiSky: '#7DD3FC',
          hemiGround: '#243422',
        };
      case 'cool':
      default:
        return {
          ambient: 0.34,
          dirColor: '#F0F7FF',
          dirIntensity: 1.85,
          rimColor: '#38BDF8',
          hemiSky: '#BFDBFE',
          hemiGround: '#1E2530',
        };
    }
  })();

  return (
    <>
      <color attach="background" args={[backdrop]} />
      <fog attach="fog" args={[backdrop, isOutdoor ? 32 : 20, isOutdoor ? 92 : 58]} />

      {/* Procedural offline studio IBL cubemap (renders once at 64px) for glossy clearcoat & chrome reflections */}
      <Environment resolution={64} frames={1}>
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#FFFFFF"
          scale={[18, 10, 1]}
          position={[0, 10, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.8}
          color={isOutdoor ? '#FFE4B5' : '#00F0FF'}
          scale={[12, 5, 1]}
          position={[-10, 4, -8]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#FF9F1C"
          scale={[12, 4, 1]}
          position={[10, 3, 8]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={1.1}
          color="#A3FF12"
          scale={8}
          position={[0, 6, 12]}
          target={[0, 0, 0]}
        />
      </Environment>

      <ambientLight intensity={moodConfig.ambient} color="#FFFFFF" />
      <hemisphereLight
        args={[moodConfig.hemiSky, moodConfig.hemiGround, isOutdoor ? 0.85 : 0.65]}
      />
      {/* Key shadow-casting sun/overhead light */}
      <directionalLight
        position={[11, 15, 9]}
        intensity={moodConfig.dirIntensity}
        color={moodConfig.dirColor}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00035}
        shadow-normalBias={0.03}
        shadow-camera-near={1}
        shadow-camera-far={54}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={extent}
        shadow-camera-bottom={-extent}
      />
      {/* Back-left cool rim fill light for 3D depth separation (no extra shadow cost) */}
      <directionalLight
        position={[-10, 8, -9]}
        intensity={0.55}
        color={moodConfig.rimColor}
      />
    </>
  );
}

export function SceneCanvas() {
  const phase = useGameStore((s) => s.phase);

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ fov: 52, near: 0.1, far: 140, position: [9, 8.2, 10.2] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.08,
        }}
      >
        <SceneLightingAndAtmosphere />
        <RoomBuilder />
        <RaceObjects />
        <RCCar />
        <GhostCar />
        <RemoteCar />
        <CameraRig />
        {/* Mounted only in BUILDER so its per-frame update never fights CameraRig */}
        {phase === 'BUILDER' && (
          <OrbitControls
            enableDamping
            dampingFactor={0.07}
            maxPolarAngle={Math.PI / 2 - 0.08}
            minDistance={2.2}
            maxDistance={36}
            target={[0, 0.3, 0]}
          />
        )}
      </Canvas>
    </div>
  );
}
