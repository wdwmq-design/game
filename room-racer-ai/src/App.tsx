import { BuilderHUD } from './components/BuilderHUD';
import { GestureHUD } from './components/GestureHUD';
import { MultiplayerModal } from './components/MultiplayerModal';
import { RacingHUD } from './components/RacingHUD';
import { ResultsOverlay } from './components/ResultsOverlay';
import { ScannerOverlay } from './components/ScannerOverlay';
import { UploadOverlay } from './components/UploadOverlay';
import { SceneCanvas } from './game/SceneCanvas';
import { useGameStore } from './store/useGameStore';

export default function App() {
  const phase = useGameStore((s) => s.phase);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0B0D11] text-slate-100">
      <SceneCanvas />

      {phase === 'UPLOAD' && <UploadOverlay />}
      {phase === 'SCANNING' && <ScannerOverlay />}
      {phase === 'BUILDER' && <BuilderHUD />}
      {phase === 'RACING' && <RacingHUD />}
      {phase === 'RESULTS' && <ResultsOverlay />}
      <GestureHUD />
      <MultiplayerModal />
    </div>
  );
}
