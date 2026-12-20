import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Flag, LogOut, Pause, Play, Swords, Timer, Zap } from 'lucide-react';
import { opponentCarRef } from '../game/multiplayer/socketClient';
import { carRef } from '../game/RCCar';
import { useGameStore } from '../store/useGameStore';
import { ControlModeSwitcher } from './ControlModeSwitcher';
import { VoiceDirectorButton } from './VoiceDirectorButton';

function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let rafId = 0;
    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const state = useGameStore.getState();
          const { sceneData, activeChallenge, carTelemetry } = state;
          const { width: rw, depth: rd } = sceneData.environment;
          const cw = canvas.width;
          const ch = canvas.height;
          const pad = 12;
          const scale = Math.min((cw - pad * 2) / rw, (ch - pad * 2) / rd);
          const ox = cw / 2;
          const oy = ch / 2;
          const toX = (x: number) => ox + x * scale;
          const toY = (z: number) => oy + z * scale;

          ctx.clearRect(0, 0, cw, ch);

          // Floor backdrop
          ctx.fillStyle = '#0B0D11';
          ctx.fillRect(toX(-rw / 2), toY(-rd / 2), rw * scale, rd * scale);

          // Subtle grid
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.08)';
          ctx.lineWidth = 1;
          for (let gx = Math.ceil(-rw / 2); gx <= Math.floor(rw / 2); gx += 2) {
            ctx.beginPath();
            ctx.moveTo(toX(gx), toY(-rd / 2));
            ctx.lineTo(toX(gx), toY(rd / 2));
            ctx.stroke();
          }
          for (let gz = Math.ceil(-rd / 2); gz <= Math.floor(rd / 2); gz += 2) {
            ctx.beginPath();
            ctx.moveTo(toX(-rw / 2), toY(gz));
            ctx.lineTo(toX(rw / 2), toY(gz));
            ctx.stroke();
          }

          // Room boundary
          ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(toX(-rw / 2), toY(-rd / 2), rw * scale, rd * scale);

          // Obstacles (OBB rotated matching Three.js Y rotation: +rotY maps +Z toward +X)
          for (const obj of sceneData.objects) {
            ctx.save();
            ctx.translate(toX(obj.position.x), toY(obj.position.z));
            ctx.rotate(-obj.rotation_y);
            ctx.fillStyle = obj.obstacle
              ? 'rgba(148, 163, 184, 0.35)'
              : 'rgba(59, 130, 246, 0.18)';
            ctx.strokeStyle = obj.obstacle
              ? 'rgba(203, 213, 225, 0.55)'
              : 'rgba(59, 130, 246, 0.35)';
            ctx.lineWidth = 1;
            const ow = obj.width * scale;
            const od = obj.depth * scale;
            ctx.fillRect(-ow / 2, -od / 2, ow, od);
            ctx.strokeRect(-ow / 2, -od / 2, ow, od);
            ctx.restore();
          }

          // Bonus cones
          for (const b of activeChallenge?.bonus_obstacles ?? []) {
            ctx.beginPath();
            ctx.arc(toX(b.x), toY(b.z), Math.max(2.5, b.radius * scale), 0, Math.PI * 2);
            ctx.fillStyle = '#FF9F1C';
            ctx.fill();
          }

          // Checkpoints
          const cps = activeChallenge?.checkpoints.length
            ? activeChallenge.checkpoints
            : sceneData.default_checkpoints;
          const activeIdx = carTelemetry.currentCheckpointIndex;
          const pulse = 1 + Math.sin(performance.now() * 0.008) * 0.28;

          cps.forEach((cp, i) => {
            const cx = toX(cp.x);
            const cy = toY(cp.z);
            const isCleared = i < activeIdx;
            const isActive = i === activeIdx;
            const isFinish = i === cps.length - 1;

            if (isActive) {
              ctx.beginPath();
              ctx.arc(cx, cy, 6.5 * pulse, 0, Math.PI * 2);
              ctx.strokeStyle = isFinish ? '#00F0FF' : '#A3FF12';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            }

            ctx.beginPath();
            ctx.arc(cx, cy, isActive ? 4.2 : 3, 0, Math.PI * 2);
            ctx.fillStyle = isCleared
              ? 'rgba(34, 197, 94, 0.55)'
              : isActive
                ? isFinish
                  ? '#00F0FF'
                  : '#A3FF12'
                : 'rgba(0, 240, 255, 0.4)';
            ctx.fill();
          });

          // Live RC car arrow (heading 0 faces +Z -> screen +Y)
          const car = carRef.current;
          ctx.save();
          ctx.translate(toX(car.x), toY(car.z));
          ctx.rotate(-car.heading);
          ctx.beginPath();
          ctx.moveTo(0, 7);
          ctx.lineTo(-4.5, -5);
          ctx.lineTo(0, -2.5);
          ctx.lineTo(4.5, -5);
          ctx.closePath();
          ctx.fillStyle = '#00F0FF';
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="rounded-xl border border-cyan-400/30 bg-[#141820]/88 p-2 shadow-xl backdrop-blur-md">
      <div className="mb-1 flex items-center justify-between px-1">
        <span className="telemetry-mono text-[9px] tracking-[0.2em] text-cyan-300/80 uppercase">
          Tactical Radar
        </span>
        <span className="h-1.5 w-1.5 rounded-full bg-[#A3FF12]" />
      </div>
      <canvas ref={canvasRef} width={176} height={132} className="block rounded-lg" />
    </div>
  );
}

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped % 1) * 10);
  return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
}

export function RacingHUD() {
  const phase = useGameStore((s) => s.phase);
  const sceneData = useGameStore((s) => s.sceneData);
  const activeChallenge = useGameStore((s) => s.activeChallenge);
  const uploadedImageUrl = useGameStore((s) => s.uploadedImageUrl);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const isPaused = useGameStore((s) => s.isPaused);
  const carTelemetry = useGameStore((s) => s.carTelemetry);
  const togglePaused = useGameStore((s) => s.togglePaused);
  const setPhase = useGameStore((s) => s.setPhase);
  const setPaused = useGameStore((s) => s.setPaused);
  const roomCode = useGameStore((s) => s.roomCode);

  const [imgFailed, setImgFailed] = useState(false);
  const [oppChip, setOppChip] = useState<{ name: string; checkpointIdx: number; color: string } | null>(null);

  useEffect(() => {
    setImgFailed(false);
  }, [uploadedImageUrl]);

  useEffect(() => {
    if (!roomCode) {
      setOppChip(null);
      return;
    }
    const id = window.setInterval(() => {
      const o = opponentCarRef.current;
      if (o.active) {
        setOppChip({ name: o.name || 'Opponent', checkpointIdx: o.checkpointIdx, color: o.carColor });
      } else {
        setOppChip(null);
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [roomCode]);

  if (phase !== 'RACING') return null;

  const checkpoints = activeChallenge?.checkpoints.length
    ? activeChallenge.checkpoints
    : sceneData.default_checkpoints;
  const totalCheckpoints = checkpoints.length;
  const timeLimit = activeChallenge?.time_limit ?? 60;
  const timeRemaining = Math.max(0, timeLimit - carTelemetry.elapsedTime);
  const isCritical = timeRemaining <= 10;
  const isWarning = !isCritical && timeRemaining <= 18;
  const difficulty = activeChallenge?.difficulty ?? 'medium';

  const diffStyle =
    difficulty === 'easy'
      ? 'border-[#A3FF12]/40 bg-[#A3FF12]/10 text-[#A3FF12]'
      : difficulty === 'hard'
        ? 'border-red-500/40 bg-red-500/15 text-red-400'
        : 'border-[#FF9F1C]/40 bg-[#FF9F1C]/15 text-[#FF9F1C]';

  const rpmPct = Math.min(100, (carTelemetry.speedKmh / 39) * 100);
  const nitroPct = Math.max(0, Math.min(100, carTelemetry.nitroEnergy));

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* TOP ROW */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Mission + Source Reality PiP */}
        <div className="flex flex-col gap-2">
          <div className="rounded-xl border border-cyan-400/25 bg-[#141820]/88 px-3.5 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-2">
              <p className="text-xs font-bold tracking-wider text-white uppercase">
                {activeChallenge?.mission_name ?? sceneData.environment.room_name}
              </p>
              <span
                className={`telemetry-mono rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${diffStyle}`}
              >
                {difficulty}
              </span>
            </div>
            <p className="mt-0.5 text-[10px] text-slate-400">
              {sceneData.environment.room_name} • CAM {cameraMode.toUpperCase()}
            </p>
          </div>

          {uploadedImageUrl && !imgFailed && (
            <div className="w-40 overflow-hidden rounded-lg border border-cyan-400/30 bg-[#141820]/90 shadow-lg backdrop-blur-md">
              <div className="flex items-center justify-between border-b border-slate-700/60 px-2 py-1">
                <span className="telemetry-mono text-[8px] font-semibold tracking-[0.18em] text-[#00F0FF] uppercase">
                  Source Reality
                </span>
                <span className="h-1.5 w-1.5 rounded-full bg-[#00F0FF]" />
              </div>
              <img
                src={uploadedImageUrl}
                alt="Source reality"
                onError={() => setImgFailed(true)}
                className="block h-20 w-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Top-Center: Timer, Checkpoints, Collisions */}
        <div className="flex items-center gap-3 rounded-xl border border-slate-700/70 bg-[#141820]/90 px-4 py-2 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-2 pr-3 border-r border-slate-700/70">
            <Timer
              className={`h-4 w-4 ${
                isCritical
                  ? 'animate-pulse text-red-400'
                  : isWarning
                    ? 'text-[#FF9F1C]'
                    : 'text-[#00F0FF]'
              }`}
            />
            <div>
              <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
                Time
              </p>
              <p
                className={`telemetry-mono text-lg leading-none font-bold ${
                  isCritical
                    ? 'text-red-400'
                    : isWarning
                      ? 'text-[#FF9F1C]'
                      : 'text-white'
                }`}
              >
                {formatTimer(timeRemaining)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 pr-3 border-r border-slate-700/70">
            <Flag className="h-4 w-4 text-[#A3FF12]" />
            <div>
              <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
                Gates
              </p>
              <p className="telemetry-mono text-lg leading-none font-bold text-[#A3FF12]">
                {Math.min(carTelemetry.currentCheckpointIndex, totalCheckpoints)} / {totalCheckpoints}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AlertTriangle
              className={`h-4 w-4 ${
                carTelemetry.collisions > 0 ? 'text-[#FF9F1C]' : 'text-slate-500'
              }`}
            />
            <div>
              <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
                Hits
              </p>
              <p className="telemetry-mono text-lg leading-none font-bold text-slate-200">
                {carTelemetry.collisions}
              </p>
            </div>
          </div>

          {oppChip && (
            <div className="flex items-center gap-2 border-l border-slate-700/70 pl-3">
              <Swords className="h-3.5 w-3.5 text-[#FF9F1C]" />
              <div>
                <p className="telemetry-mono flex items-center gap-1 text-[9px] tracking-wider text-[#FF9F1C] uppercase">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: oppChip.color }}
                  />
                  {oppChip.name}
                </p>
                <p className="telemetry-mono text-sm leading-none font-bold text-white">
                  {Math.min(oppChip.checkpointIdx, totalCheckpoints)}/{totalCheckpoints}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right controls */}
        <div className="pointer-events-auto flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={togglePaused}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141820]/90 px-3 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-400/50 hover:text-white"
            >
              {isPaused ? <Play className="h-3.5 w-3.5 text-[#A3FF12]" /> : <Pause className="h-3.5 w-3.5 text-[#00F0FF]" />}
              {isPaused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(false);
                setPhase('BUILDER');
              }}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141820]/90 px-3 py-2 text-xs font-semibold text-slate-300 backdrop-blur-md transition hover:border-red-400/50 hover:text-red-300"
            >
              <LogOut className="h-3.5 w-3.5" />
              Builder
            </button>
          </div>
          <div className="flex items-center gap-2">
            <VoiceDirectorButton />
            <ControlModeSwitcher compact />
          </div>
        </div>
      </div>

      {/* BOTTOM ROW */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Live 2D Minimap */}
        <Minimap />

        {/* Bottom-Right: Speedometer + RPM + Nitro + Legend */}
        <div className="flex flex-col items-end gap-2">
          <div className="w-64 rounded-xl border border-cyan-400/30 bg-[#141820]/90 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-baseline justify-between">
              <span className="telemetry-mono text-4xl leading-none font-extrabold text-[#00F0FF]">
                {Math.round(carTelemetry.speedKmh).toString().padStart(2, '0')}
              </span>
              <span className="telemetry-mono text-[10px] font-semibold tracking-[0.2em] text-slate-400 uppercase">
                KM/H
              </span>
            </div>

            {/* RPM bar */}
            <div className="mt-2.5">
              <div className="mb-1 flex justify-between">
                <span className="telemetry-mono text-[9px] text-slate-400 uppercase">RPM</span>
                <span className="telemetry-mono text-[9px] text-slate-400">
                  {Math.round(rpmPct)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B0D11]">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${rpmPct}%`,
                    background:
                      rpmPct > 82
                        ? 'linear-gradient(90deg, #00F0FF 0%, #A3FF12 60%, #FF9F1C 100%)'
                        : 'linear-gradient(90deg, #00F0FF 0%, #A3FF12 100%)',
                  }}
                />
              </div>
            </div>

            {/* Nitro bar */}
            <div className="mt-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="telemetry-mono flex items-center gap-1 text-[9px] text-[#00F0FF] uppercase">
                  <Zap className="h-2.5 w-2.5" /> Nitro
                </span>
                <span className="telemetry-mono text-[9px] text-cyan-200">
                  {Math.round(nitroPct)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0B0D11]">
                <div
                  className="h-full rounded-full bg-[#00F0FF] shadow-[0_0_8px_rgba(0,240,255,0.6)] transition-[width] duration-75"
                  style={{ width: `${nitroPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="telemetry-mono rounded-lg border border-slate-700/60 bg-[#0B0D11]/85 px-2.5 py-1 text-[10px] text-slate-400 backdrop-blur-md">
            WASD Drive | SPACE Brake | SHIFT Nitro | R Reset | C Cam
          </div>
        </div>
      </div>

      {/* Pause Overlay */}
      {isPaused && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#0B0D11]/55 backdrop-blur-sm">
          <div className="rounded-2xl border border-cyan-400/35 bg-[#141820]/95 px-8 py-6 text-center shadow-2xl">
            <p className="telemetry-mono text-xs tracking-[0.28em] text-[#00F0FF] uppercase">
              Paused
            </p>
            <h2 className="mt-1 text-xl font-bold text-white">Race Suspended</h2>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={togglePaused}
                className="cursor-pointer rounded-lg bg-[#A3FF12] px-5 py-2 text-xs font-bold text-[#0B0D11] transition hover:brightness-110"
              >
                Resume Race
              </button>
              <button
                type="button"
                onClick={() => {
                  setPaused(false);
                  setPhase('BUILDER');
                }}
                className="cursor-pointer rounded-lg border border-slate-600 bg-[#0B0D11] px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-400"
              >
                Exit to Builder
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
