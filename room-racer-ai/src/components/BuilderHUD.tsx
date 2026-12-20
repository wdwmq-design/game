import { useEffect, useMemo, useState } from 'react';
import { Box, Camera, Info, Loader2, Play, Sparkles, Swords, Wand2 } from 'lucide-react';
import { getBestLapTime } from '../game/ghost/GhostSystem';
import { generateAIChallenge } from '../services/api';
import { useGameStore } from '../store/useGameStore';
import { computeDrivableAreaPercent } from '../utils/spatialValidator';
import { ControlModeSwitcher } from './ControlModeSwitcher';
import { VoiceDirectorButton } from './VoiceDirectorButton';

const QUICK_CHIPS = ['Speed Run 45s', 'Tight Slalom', 'Cone Chaos'] as const;
const BUGGY_LIVERIES = [
  { hex: '#2563EB', label: 'Racer Blue' },
  { hex: '#E63946', label: 'Apex Red' },
  { hex: '#7C3AED', label: 'Cyber Violet' },
  { hex: '#1E242E', label: 'Stealth Carbon' },
] as const;

export function BuilderHUD() {
  const phase = useGameStore((s) => s.phase);
  const sceneData = useGameStore((s) => s.sceneData);
  const activeChallenge = useGameStore((s) => s.activeChallenge);
  const uploadedImageUrl = useGameStore((s) => s.uploadedImageUrl);
  const showBounds = useGameStore((s) => s.showBounds);
  const usedFallback = useGameStore((s) => s.usedFallback);
  const toggleShowBounds = useGameStore((s) => s.toggleShowBounds);
  const setActiveChallenge = useGameStore((s) => s.setActiveChallenge);
  const setPhase = useGameStore((s) => s.setPhase);
  const startRace = useGameStore((s) => s.startRace);
  const carColor = useGameStore((s) => s.carColor);
  const setCarColor = useGameStore((s) => s.setCarColor);
  const setMpModalOpen = useGameStore((s) => s.setMpModalOpen);
  const roomCode = useGameStore((s) => s.roomCode);

  const [prompt, setPrompt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [uploadedImageUrl]);

  const drivablePct = useMemo(
    () => computeDrivableAreaPercent(sceneData),
    [sceneData]
  );
  const bestLap = useMemo(
    () => getBestLapTime(sceneData.environment.room_name),
    [sceneData.environment.room_name, phase]
  );

  if (phase !== 'BUILDER') return null;

  const { environment, objects } = sceneData;
  const obstacleCount = objects.filter((o) => o.obstacle).length;

  const handleGenerate = async (customPrompt?: string) => {
    const query = (customPrompt ?? prompt).trim();
    if (!query || generating) return;
    if (customPrompt) setPrompt(customPrompt);
    setGenerating(true);
    try {
      const res = await generateAIChallenge(query, sceneData);
      setActiveChallenge(res.challenge);
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-stretch justify-between p-4">
      {/* Subtle bottom-left orbit hint leaving 70%+ viewport clear */}
      <div className="pointer-events-none self-end rounded-lg border border-slate-700/60 bg-[#141820]/85 px-3 py-1.5 backdrop-blur-md">
        <p className="telemetry-mono text-[10px] text-slate-300">
          DRAG Orbit • SCROLL Zoom • RIGHT-DRAG Pan
        </p>
      </div>

      {/* Right-side dockable workstation panel */}
      <aside className="pointer-events-auto flex w-80 max-w-[340px] flex-col justify-between overflow-y-auto rounded-2xl border border-cyan-400/30 bg-[#141820]/94 p-4 shadow-2xl backdrop-blur-md">
        <div className="space-y-3.5">
          {/* Source Reality PiP */}
          {uploadedImageUrl && !imgErr && (
            <div className="overflow-hidden rounded-xl border border-cyan-400/30 bg-[#0B0D11]">
              <div className="flex items-center justify-between border-b border-slate-800 px-2.5 py-1">
                <span className="telemetry-mono text-[9px] font-bold tracking-[0.2em] text-[#00F0FF] uppercase">
                  Source Reality
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#A3FF12]" />
              </div>
              <img
                src={uploadedImageUrl}
                alt="Source reality"
                onError={() => setImgErr(true)}
                className="block h-28 w-full object-cover"
              />
            </div>
          )}

          {/* Subtle calibrated preset banner */}
          {usedFallback && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FF9F1C]/40 bg-[#FF9F1C]/10 px-2.5 py-2 text-[11px] text-[#FF9F1C]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Calibrated preset mode active — track geometry is BFS-verified.</span>
            </div>
          )}

          {/* Arena Telemetry Stats */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-white">{environment.room_name}</p>
              {bestLap !== null && (
                <span className="telemetry-mono shrink-0 rounded border border-[#00F0FF]/45 bg-[#00F0FF]/10 px-1.5 py-0.5 text-[9px] font-bold text-[#00F0FF]">
                  BEST {bestLap.toFixed(1)}s
                </span>
              )}
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-800 bg-[#0B0D11]/90 px-2.5 py-1.5">
                <p className="telemetry-mono text-[9px] text-slate-400 uppercase">Environment</p>
                <p className="telemetry-mono text-xs font-semibold text-[#00F0FF]">
                  {environment.type === 'outdoor_area' ? 'outdoor_area' : 'indoor_room'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0D11]/90 px-2.5 py-1.5">
                <p className="telemetry-mono text-[9px] text-slate-400 uppercase">Dimensions</p>
                <p className="telemetry-mono text-xs font-semibold text-white">
                  {environment.width}m × {environment.depth}m
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0D11]/90 px-2.5 py-1.5">
                <p className="telemetry-mono text-[9px] text-slate-400 uppercase">Obstacles</p>
                <p className="telemetry-mono text-xs font-semibold text-white">
                  {obstacleCount} ({environment.floor_type})
                </p>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B0D11]/90 px-2.5 py-1.5">
                <p className="telemetry-mono text-[9px] text-slate-400 uppercase">Drivable Area</p>
                <p className="telemetry-mono text-xs font-semibold text-[#A3FF12]">
                  {drivablePct}%
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={toggleShowBounds}
              className={`mt-2 flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                showBounds
                  ? 'border-[#00F0FF] bg-[#00F0FF]/15 text-[#00F0FF]'
                  : 'border-slate-700 bg-[#0B0D11]/80 text-slate-300 hover:border-slate-500'
              }`}
            >
              <span className="flex items-center gap-2">
                <Box className="h-3.5 w-3.5" />
                Show AI Collision Bounds
              </span>
              <span className="telemetry-mono text-[10px]">{showBounds ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {/* Control Mode Switcher + Buggy Paint */}
          <div className="border-t border-slate-700/70 pt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="telemetry-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                Control Mode
              </p>
              <VoiceDirectorButton />
            </div>
            <ControlModeSwitcher compact />

            <div className="mt-2.5 flex items-center justify-between">
              <span className="telemetry-mono text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                Buggy Livery
              </span>
              <div className="flex items-center gap-1.5">
                {BUGGY_LIVERIES.map(({ hex, label }) => (
                  <button
                    key={hex}
                    type="button"
                    title={label}
                    onClick={() => setCarColor(hex)}
                    className={`h-5 w-5 cursor-pointer rounded-md border-2 transition ${
                      carColor === hex
                        ? 'scale-110 border-[#A3FF12] shadow-[0_0_8px_rgba(163,255,18,0.5)]'
                        : 'border-slate-700 opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* AI Race Challenge Generator */}
          <div className="border-t border-slate-700/70 pt-3">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#00F0FF]" />
              <span className="telemetry-mono text-[10px] font-bold tracking-widest text-slate-200 uppercase">
                AI Race Challenge
              </span>
            </div>

            <div className="mt-2 flex gap-1.5">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleGenerate();
                }}
                placeholder="e.g. Hard slalom challenge, 5 checkpoints, 45s"
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0B0D11] px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00F0FF]"
              />
              <button
                type="button"
                disabled={generating || !prompt.trim()}
                onClick={() => void handleGenerate()}
                className="flex cursor-pointer items-center gap-1 rounded-lg bg-[#00F0FF] px-2.5 py-1.5 text-xs font-bold text-[#0B0D11] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {generating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Wand2 className="h-3.5 w-3.5" />
                )}
                Generate
              </button>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={generating}
                  onClick={() => void handleGenerate(chip)}
                  className="cursor-pointer rounded-md border border-slate-700 bg-[#0B0D11]/85 px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-[#00F0FF]/60 hover:text-[#00F0FF] disabled:opacity-50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {activeChallenge && (
              <div className="mt-2.5 rounded-lg border border-slate-800 bg-[#0B0D11]/85 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-bold text-white">
                    {activeChallenge.mission_name}
                  </p>
                  <span className="telemetry-mono shrink-0 text-[10px] font-semibold text-[#A3FF12]">
                    {activeChallenge.checkpoints.length} GATES • {activeChallenge.time_limit}s
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-400">
                  {activeChallenge.instructions}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="mt-4 flex flex-col gap-2 border-t border-slate-700/70 pt-3">
          <button
            type="button"
            onClick={startRace}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A3FF12] px-4 py-2.5 text-xs font-extrabold tracking-wide text-[#0B0D11] shadow-[0_0_20px_rgba(163,255,18,0.32)] transition hover:brightness-110"
          >
            <Play className="h-4 w-4 fill-current" />
            LAUNCH RC RACE
          </button>

          <button
            type="button"
            onClick={() => setMpModalOpen(true)}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FF9F1C]/55 bg-[#0B0D11] px-3 py-2 text-xs font-bold text-[#FF9F1C] transition hover:bg-[#FF9F1C]/10"
          >
            <Swords className="h-3.5 w-3.5" />
            {roomCode ? `ROOM BATTLE (${roomCode})` : 'ROOM BATTLE'}
          </button>

          <button
            type="button"
            onClick={() => setPhase('UPLOAD')}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <Camera className="h-3.5 w-3.5" />
            New Photo
          </button>
        </div>
      </aside>
    </div>
  );
}
