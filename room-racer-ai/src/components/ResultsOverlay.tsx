import { Camera, RotateCcw, Sparkles, Swords, Trophy } from 'lucide-react';
import { loadLeaderboard } from '../game/ghost/GhostSystem';
import { getSocketId } from '../game/multiplayer/socketClient';
import { computeRaceGrade, useGameStore } from '../store/useGameStore';

function getFeedback(finished: boolean, collisions: number, timeRemaining: number, timeLimit: number): string {
  if (!finished) {
    return 'Clock ran out before the finish gate. Trim your apexes and fire Nitro on the straights.';
  }
  const paceRatio = timeLimit > 0 ? timeRemaining / timeLimit : 0;
  if (collisions === 0 && paceRatio >= 0.35) {
    return 'Flawless telemetry. Zero wall contact with blistering sector speed.';
  }
  if (collisions === 0) {
    return 'Surgical clean run with zero impacts. Push earlier on the throttle for an S-rank.';
  }
  if (collisions <= 2 && paceRatio >= 0.25) {
    return 'Strong pace through the course. Shave off those minor scrapes for maximum points.';
  }
  if (collisions >= 5) {
    return 'Heavy furniture contact cost you big points. Ease off the throttle before tight corners.';
  }
  return 'Solid finish! Use handbrake drifts around tight obstacles to protect your clean bonus.';
}

export function ResultsOverlay() {
  const phase = useGameStore((s) => s.phase);
  const sceneData = useGameStore((s) => s.sceneData);
  const activeChallenge = useGameStore((s) => s.activeChallenge);
  const carTelemetry = useGameStore((s) => s.carTelemetry);
  const startRace = useGameStore((s) => s.startRace);
  const setPhase = useGameStore((s) => s.setPhase);
  const resetTelemetry = useGameStore((s) => s.resetTelemetry);
  const mpResults = useGameStore((s) => s.mpResults);
  const roomCode = useGameStore((s) => s.roomCode);

  if (phase !== 'RESULTS') return null;

  const myId = getSocketId();
  const oppResult = mpResults?.results.find((r) => r.socketId !== myId) ?? null;
  const myResult = mpResults?.results.find((r) => r.socketId === myId) ?? null;
  const isWinner = Boolean(mpResults && myId && mpResults.winnerSocketId === myId);
  const deltaSec =
    myResult && oppResult ? myResult.elapsedTime - oppResult.elapsedTime : null;

  const checkpoints = activeChallenge?.checkpoints.length
    ? activeChallenge.checkpoints
    : sceneData.default_checkpoints;
  const totalCheckpoints = checkpoints.length;
  const timeLimit = activeChallenge?.time_limit ?? 60;
  const timeRemaining = Math.max(0, timeLimit - carTelemetry.elapsedTime);
  const finished = carTelemetry.finished;
  const grade = computeRaceGrade(carTelemetry.score, finished);
  const leaderboard = loadLeaderboard(sceneData.environment.room_name);
  const feedback = getFeedback(finished, carTelemetry.collisions, timeRemaining, timeLimit);

  const gradeColor =
    grade === 'S'
      ? 'border-[#A3FF12] bg-[#A3FF12]/15 text-[#A3FF12] shadow-[0_0_24px_rgba(163,255,18,0.3)]'
      : grade === 'A'
        ? 'border-[#00F0FF] bg-[#00F0FF]/15 text-[#00F0FF] shadow-[0_0_20px_rgba(0,240,255,0.28)]'
        : grade === 'B'
          ? 'border-[#FF9F1C] bg-[#FF9F1C]/15 text-[#FF9F1C]'
          : 'border-red-500/60 bg-red-500/15 text-red-400';

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0B0D11]/55 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-cyan-400/35 bg-[#141820]/94 p-6 shadow-2xl">
        {/* Header Banner */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-700/70 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <Trophy
                className={`h-4 w-4 ${finished ? 'text-[#A3FF12]' : 'text-red-400'}`}
              />
              <span
                className={`telemetry-mono text-xs font-bold tracking-[0.22em] uppercase ${
                  finished ? 'text-[#A3FF12]' : 'text-red-400'
                }`}
              >
                {finished ? 'Mission Passed' : 'Time Expired'}
              </span>
            </div>
            <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight text-white">
              {activeChallenge?.mission_name ?? sceneData.environment.room_name}
            </h2>
            <p className="mt-1 text-xs text-slate-400">{sceneData.environment.room_name}</p>
          </div>

          <div
            className={`telemetry-mono flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border-2 text-3xl font-black ${gradeColor}`}
          >
            {grade}
          </div>
        </div>

        {/* Multiplayer Room Battle Result Banner */}
        {roomCode && mpResults && (
          <div
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
              oppResult
                ? isWinner
                  ? 'border-[#A3FF12]/55 bg-[#A3FF12]/12 text-[#A3FF12]'
                  : 'border-[#FF9F1C]/55 bg-[#FF9F1C]/12 text-[#FF9F1C]'
                : 'border-cyan-400/35 bg-[#0B0D11]/85 text-[#00F0FF]'
            }`}
          >
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 shrink-0" />
              <span className="telemetry-mono text-xs font-extrabold tracking-wider uppercase">
                {oppResult
                  ? isWinner
                    ? 'Battle Victory!'
                    : 'Battle Defeat'
                  : 'Waiting for opponent to finish...'}
              </span>
            </div>
            {oppResult && deltaSec !== null && (
              <span className="telemetry-mono text-xs font-bold">
                vs {oppResult.playerName}: {deltaSec <= 0 ? '' : '+'}
                {deltaSec.toFixed(2)}s
              </span>
            )}
          </div>
        )}

        {/* Stats Grid */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-700/60 bg-[#0B0D11]/85 p-3">
            <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
              Time
            </p>
            <p className="telemetry-mono mt-1 text-lg font-bold text-white">
              {carTelemetry.elapsedTime.toFixed(1)}s
            </p>
          </div>

          <div className="rounded-xl border border-slate-700/60 bg-[#0B0D11]/85 p-3">
            <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
              Gates
            </p>
            <p className="telemetry-mono mt-1 text-lg font-bold text-[#A3FF12]">
              {Math.min(carTelemetry.currentCheckpointIndex, totalCheckpoints)}/{totalCheckpoints}
            </p>
          </div>

          <div className="rounded-xl border border-slate-700/60 bg-[#0B0D11]/85 p-3">
            <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
              Hits
            </p>
            <p
              className={`telemetry-mono mt-1 text-lg font-bold ${
                carTelemetry.collisions === 0 ? 'text-[#00F0FF]' : 'text-[#FF9F1C]'
              }`}
            >
              {carTelemetry.collisions}
            </p>
          </div>

          <div className="rounded-xl border border-slate-700/60 bg-[#0B0D11]/85 p-3">
            <p className="telemetry-mono text-[9px] tracking-widest text-slate-400 uppercase">
              Score
            </p>
            <p className="telemetry-mono mt-1 text-lg font-bold text-[#00F0FF]">
              {carTelemetry.score}
            </p>
          </div>
        </div>

        {/* Driver feedback */}
        <p className="mt-4 rounded-lg border border-slate-700/50 bg-[#0B0D11]/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-300">
          {feedback}
        </p>

        {/* Top-5 Local Leaderboard */}
        {leaderboard.length > 0 && (
          <div className="mt-4 rounded-xl border border-slate-700/60 bg-[#0B0D11]/85 p-3">
            <p className="telemetry-mono mb-2 text-[9px] font-bold tracking-[0.2em] text-[#00F0FF] uppercase">
              Track Leaderboard (Top 5)
            </p>
            <div className="space-y-1">
              {leaderboard.map((entry, idx) => (
                <div
                  key={`${entry.date}-${entry.time}-${idx}`}
                  className="telemetry-mono flex items-center justify-between rounded-md bg-[#141820]/80 px-2.5 py-1 text-[11px]"
                >
                  <span className="text-slate-300">
                    <span className="mr-2 font-bold text-[#00F0FF]">#{idx + 1}</span>
                    {entry.time.toFixed(2)}s
                  </span>
                  <span className="text-slate-400">
                    {entry.collisions} hits • {entry.score} pts •{' '}
                    <span className="font-bold text-[#A3FF12]">{entry.grade}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={startRace}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A3FF12] px-4 py-2.5 text-xs font-extrabold text-[#0B0D11] shadow-[0_0_16px_rgba(163,255,18,0.3)] transition hover:brightness-110"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Race Again
          </button>

          <button
            type="button"
            onClick={() => {
              resetTelemetry();
              setPhase('BUILDER');
            }}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-cyan-400/50 bg-[#0B0D11] px-4 py-2.5 text-xs font-bold text-[#00F0FF] transition hover:bg-[#00F0FF]/10"
          >
            <Sparkles className="h-3.5 w-3.5" />
            New AI Challenge
          </button>

          <button
            type="button"
            onClick={() => {
              resetTelemetry();
              setPhase('UPLOAD');
            }}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#0B0D11] px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <Camera className="h-3.5 w-3.5" />
            Scan New Area
          </button>
        </div>
      </div>
    </div>
  );
}
