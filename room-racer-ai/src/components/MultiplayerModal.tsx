import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, LogOut, Play, Swords, Users, X } from 'lucide-react';
import {
  createRoom,
  getSocketId,
  joinRoom,
  leaveRoom,
  onOpponentLeft,
  onRaceCountdown,
  onRaceResult,
  onRoomError,
  onRoomReady,
  triggerRaceStart,
  type RoomPlayer,
} from '../game/multiplayer/socketClient';
import { useGameStore } from '../store/useGameStore';

const CAR_SWATCHES = ['#00F0FF', '#A3FF12', '#FF9F1C'] as const;

export function MultiplayerModal() {
  const mpModalOpen = useGameStore((s) => s.mpModalOpen);
  const roomCode = useGameStore((s) => s.roomCode);
  const isHost = useGameStore((s) => s.isHost);
  const mpCountdownStartAt = useGameStore((s) => s.mpCountdownStartAt);
  const mpToast = useGameStore((s) => s.mpToast);
  const setMpModalOpen = useGameStore((s) => s.setMpModalOpen);

  const [tab, setTab] = useState<'create' | 'join'>('create');
  const [playerName, setPlayerName] = useState('Racer');
  const [selectedColor, setSelectedColor] = useState<string>(CAR_SWATCHES[0]);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [countdownLabel, setCountdownLabel] = useState<string | null>(null);

  // Persistent socket event bindings (live across all phases)
  useEffect(() => {
    const offReady = onRoomReady((payload) => {
      const store = useGameStore.getState();
      if (payload.sceneData) store.setSceneData(payload.sceneData, false);
      if (payload.challenge) store.setActiveChallenge(payload.challenge);
      const me = payload.players.find((p) => p.socketId === getSocketId());
      store.setMpRoom(payload.roomCode, Boolean(me?.isHost));
      store.setMpResults(null);
      setPlayers(payload.players);
      setError(null);
    });

    const offCountdown = onRaceCountdown(({ startAt }) => {
      const store = useGameStore.getState();
      store.setMpResults(null);
      store.setMpModalOpen(false);
      store.setMpCountdownStartAt(startAt);
    });

    const offResult = onRaceResult((payload) => {
      useGameStore.getState().setMpResults(payload);
    });

    const offLeft = onOpponentLeft(() => {
      const store = useGameStore.getState();
      setPlayers((prev) => prev.filter((p) => p.socketId === getSocketId()));
      store.setMpToast('Opponent left the room battle.');
      window.setTimeout(() => {
        if (useGameStore.getState().mpToast === 'Opponent left the room battle.') {
          useGameStore.getState().setMpToast(null);
        }
      }, 4200);
    });

    const offError = onRoomError(({ message }) => {
      setError(message);
      setBusy(false);
    });

    return () => {
      offReady();
      offCountdown();
      offResult();
      offLeft();
      offError();
    };
  }, []);

  // Synchronized 3 - 2 - 1 - GO! countdown driven by server startAt
  useEffect(() => {
    if (!mpCountdownStartAt) {
      setCountdownLabel(null);
      return;
    }

    let launched = false;
    const tick = () => {
      const remainingMs = mpCountdownStartAt - Date.now();
      if (remainingMs > 2200) {
        setCountdownLabel('3');
      } else if (remainingMs > 1200) {
        setCountdownLabel('2');
      } else if (remainingMs > 250) {
        setCountdownLabel('1');
      } else if (remainingMs > -450) {
        setCountdownLabel('GO!');
        if (!launched) {
          launched = true;
          useGameStore.getState().startRace();
        }
      } else {
        setCountdownLabel(null);
        useGameStore.getState().setMpCountdownStartAt(null);
      }
    };

    tick();
    const id = window.setInterval(tick, 80);
    return () => window.clearInterval(id);
  }, [mpCountdownStartAt]);

  const handleCreate = async () => {
    setError(null);
    setBusy(true);
    try {
      const store = useGameStore.getState();
      store.setCarColor(selectedColor);
      const { roomCode: code } = await createRoom({
        sceneData: store.sceneData,
        challenge: store.activeChallenge,
        playerName: playerName.trim() || 'Player 1',
        carColor: selectedColor,
      });
      store.setMpRoom(code, true);
      setPlayers([
        {
          socketId: getSocketId() ?? 'host',
          playerName: playerName.trim() || 'Player 1',
          carColor: selectedColor,
          isHost: true,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 6) {
      setError('Enter a valid 6-character room code.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const store = useGameStore.getState();
      store.setCarColor(selectedColor);
      await joinRoom({
        roomCode: code,
        playerName: playerName.trim() || 'Player 2',
        carColor: selectedColor,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard blocked in some browsers
    }
  };

  const handleLeave = () => {
    leaveRoom();
    setPlayers([]);
    setError(null);
    useGameStore.getState().clearMpSession();
  };

  const opponentReady = players.length >= 2;

  return (
    <>
      {/* Non-blocking opponent disconnected toast */}
      {mpToast && (
        <div className="pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-lg border border-[#FF9F1C]/60 bg-[#141820]/95 px-4 py-2 text-xs font-semibold text-[#FF9F1C] shadow-xl backdrop-blur-md">
          {mpToast}
        </div>
      )}

      {/* Synchronized full-screen countdown */}
      {countdownLabel && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#0B0D11]/35 backdrop-blur-[2px]">
          <div
            className={`telemetry-mono text-8xl font-black tracking-tight drop-shadow-[0_0_32px_rgba(0,240,255,0.65)] ${
              countdownLabel === 'GO!' ? 'text-[#A3FF12]' : 'text-[#00F0FF]'
            }`}
          >
            {countdownLabel}
          </div>
        </div>
      )}

      {/* Lobby Modal */}
      {mpModalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B0D11]/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#00F0FF]/45 bg-[#141820]/96 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-700/70 pb-3">
              <div className="flex items-center gap-2">
                <Swords className="h-4 w-4 text-[#00F0FF]" />
                <span className="telemetry-mono text-xs font-bold tracking-[0.2em] text-white uppercase">
                  Room Battle • 2P
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMpModalOpen(false)}
                className="cursor-pointer rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!roomCode ? (
              <div className="mt-4 space-y-4">
                {/* Tabs */}
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-700/70 bg-[#0B0D11] p-1">
                  {(['create', 'join'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setTab(t);
                        setError(null);
                      }}
                      className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition ${
                        tab === t
                          ? 'bg-[#00F0FF] text-[#0B0D11]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {t === 'create' ? 'Create Room' : 'Join Room'}
                    </button>
                  ))}
                </div>

                {/* Player Name */}
                <div>
                  <label className="telemetry-mono mb-1 block text-[10px] tracking-widest text-slate-400 uppercase">
                    Driver Name
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter callsign"
                    className="w-full rounded-lg border border-slate-700 bg-[#0B0D11] px-3 py-2 text-xs text-white outline-none focus:border-[#00F0FF]"
                  />
                </div>

                {/* 3-swatch Car Color Picker */}
                <div>
                  <label className="telemetry-mono mb-1.5 block text-[10px] tracking-widest text-slate-400 uppercase">
                    Chassis Color
                  </label>
                  <div className="flex items-center gap-2.5">
                    {CAR_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setSelectedColor(hex)}
                        className={`h-8 w-8 cursor-pointer rounded-lg border-2 transition ${
                          selectedColor === hex
                            ? 'scale-110 border-white shadow-[0_0_12px_rgba(255,255,255,0.45)]'
                            : 'border-slate-700 opacity-75 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Select color ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                {/* Join Code Input */}
                {tab === 'join' && (
                  <div>
                    <label className="telemetry-mono mb-1 block text-[10px] tracking-widest text-slate-400 uppercase">
                      6-Character Room Code
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABC123"
                      className="telemetry-mono w-full rounded-lg border border-slate-700 bg-[#0B0D11] px-3 py-2 text-center text-lg font-bold tracking-[0.35em] text-[#00F0FF] uppercase outline-none focus:border-[#00F0FF]"
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-lg border border-[#FF9F1C]/45 bg-[#FF9F1C]/10 px-3 py-2 text-xs text-[#FF9F1C]">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void (tab === 'create' ? handleCreate() : handleJoin())}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00F0FF] py-2.5 text-xs font-extrabold tracking-wide text-[#0B0D11] transition hover:brightness-110 disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {tab === 'create' ? 'Create Private Room' : 'Join Battle'}
                </button>
              </div>
            ) : (
              /* Active Lobby State */
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-cyan-400/35 bg-[#0B0D11] p-4 text-center">
                  <p className="telemetry-mono text-[10px] tracking-[0.22em] text-slate-400 uppercase">
                    Room Code
                  </p>
                  <p className="telemetry-mono mt-1 text-3xl font-black tracking-[0.3em] text-[#00F0FF]">
                    {roomCode}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-[#141820] px-3 py-1 text-[11px] font-semibold text-slate-200 transition hover:border-[#00F0FF] hover:text-[#00F0FF]"
                  >
                    {copied ? <Check className="h-3 w-3 text-[#A3FF12]" /> : <Copy className="h-3 w-3" />}
                    {copied ? 'Copied!' : 'Copy Code'}
                  </button>
                </div>

                {/* Players */}
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-widest text-slate-400 uppercase">
                    <Users className="h-3.5 w-3.5" />
                    Grid ({players.length}/2)
                  </div>
                  {players.map((p) => (
                    <div
                      key={p.socketId}
                      className="flex items-center justify-between rounded-lg border border-slate-700/70 bg-[#0B0D11]/85 px-3 py-2"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: p.carColor }}
                        />
                        <span className="text-xs font-bold text-white">{p.playerName}</span>
                      </div>
                      <span className="telemetry-mono text-[9px] font-semibold text-slate-400 uppercase">
                        {p.isHost ? 'Host' : 'Challenger'}
                      </span>
                    </div>
                  ))}
                  {!opponentReady && (
                    <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-[#0B0D11]/50 py-2.5 text-xs text-slate-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00F0FF]" />
                      Waiting for Opponent...
                    </div>
                  )}
                </div>

                {error && (
                  <p className="rounded-lg border border-[#FF9F1C]/45 bg-[#FF9F1C]/10 px-3 py-2 text-xs text-[#FF9F1C]">
                    {error}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  {isHost && opponentReady && (
                    <button
                      type="button"
                      onClick={() => triggerRaceStart(roomCode)}
                      className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#A3FF12] py-2.5 text-xs font-extrabold tracking-wide text-[#0B0D11] shadow-[0_0_18px_rgba(163,255,18,0.3)] transition hover:brightness-110"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      START RACE
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleLeave}
                    className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-[#0B0D11] px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:border-red-400/50 hover:text-red-300 ${
                      !(isHost && opponentReady) ? 'w-full' : ''
                    }`}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Leave
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
