import { useEffect, useRef, useState } from 'react';
import { CameraOff, Crosshair, VideoOff } from 'lucide-react';
import {
  gestureController,
  type GestureHudStatus,
} from '../game/gesture/GestureController';
import { useGameStore } from '../store/useGameStore';

function getGestureBadgeStyle(label: string): string {
  switch (label) {
    case 'ACCEL':
    case 'AUTO DRIVE':
      return 'border-[#A3FF12]/50 bg-[#A3FF12]/15 text-[#A3FF12]';
    case 'NITRO':
      return 'border-[#00F0FF]/55 bg-[#00F0FF]/15 text-[#00F0FF]';
    case 'BRAKE':
    case 'STOP':
      return 'border-[#FF9F1C]/55 bg-[#FF9F1C]/15 text-[#FF9F1C]';
    default:
      return 'border-slate-600/60 bg-[#0B0D11]/80 text-slate-300';
  }
}

function getStatusMeta(status: GestureHudStatus['webcamStatus']): {
  dot: string;
  label: string;
} {
  switch (status) {
    case 'active':
      return { dot: 'bg-[#A3FF12] shadow-[0_0_8px_#A3FF12]', label: 'LIVE' };
    case 'requesting_camera':
      return { dot: 'animate-pulse bg-[#00F0FF]', label: 'CAMERA...' };
    case 'loading_model':
      return { dot: 'animate-pulse bg-[#00F0FF]', label: 'MODEL...' };
    case 'denied':
      return { dot: 'bg-[#FF9F1C]', label: 'DENIED' };
    case 'no_camera':
      return { dot: 'bg-[#FF9F1C]', label: 'NO CAM' };
    case 'error':
      return { dot: 'bg-[#FF9F1C]', label: 'ERROR' };
    case 'off':
    default:
      return { dot: 'bg-slate-500', label: 'OFF' };
  }
}

export function GestureHUD() {
  const phase = useGameStore((s) => s.phase);
  const controlMode = useGameStore((s) => s.controlMode);
  const setControlMode = useGameStore((s) => s.setControlMode);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const startedRef = useRef(false);
  const [status, setStatus] = useState<GestureHudStatus>(() =>
    gestureController.getStatus()
  );
  const [calibrated, setCalibrated] = useState(false);

  useEffect(() => {
    return gestureController.subscribe(setStatus);
  }, []);

  useEffect(() => {
    if (controlMode === 'keyboard') {
      startedRef.current = false;
      gestureController.stop();
      return;
    }

    if (!startedRef.current && videoRef.current) {
      startedRef.current = true;
      void gestureController.start(videoRef.current, controlMode);
    } else if (startedRef.current) {
      gestureController.setMode(controlMode);
    }
  }, [controlMode]);

  useEffect(() => {
    return () => {
      startedRef.current = false;
      gestureController.stop();
    };
  }, []);

  if (controlMode === 'keyboard') return null;

  const isVisiblePhase = phase === 'BUILDER' || phase === 'RACING';
  if (!isVisiblePhase) return null;

  const statusMeta = getStatusMeta(status.webcamStatus);
  const isError =
    status.webcamStatus === 'denied' ||
    status.webcamStatus === 'no_camera' ||
    status.webcamStatus === 'error';
  const isLoading =
    status.webcamStatus === 'requesting_camera' ||
    status.webcamStatus === 'loading_model';

  // Clamp steering (-1..1) to gauge percent (0..100%)
  const steerClamped = Math.max(-1, Math.min(1, status.steeringValue));
  const steerPct = Math.abs(steerClamped) * 50;
  const steerLeft = steerClamped < 0 ? 50 - steerPct : 50;

  const positionClass =
    phase === 'RACING' ? 'right-4 top-28' : 'left-4 top-4';

  const handleCalibrate = () => {
    if (gestureController.calibrateNeutral()) {
      setCalibrated(true);
      window.setTimeout(() => setCalibrated(false), 900);
    }
  };

  const handleDisable = () => {
    startedRef.current = false;
    gestureController.stop();
    setControlMode('keyboard');
  };

  return (
    <div
      className={`pointer-events-auto fixed z-30 w-[204px] rounded-xl border border-[#00F0FF]/55 bg-[#141820]/94 p-2.5 shadow-[0_0_24px_rgba(0,240,255,0.14)] backdrop-blur-md ${positionClass}`}
    >
      {/* Header */}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
          <span className="telemetry-mono text-[9px] font-bold tracking-[0.18em] text-[#00F0FF] uppercase">
            {controlMode === 'air_steering' ? 'Air Steer' : 'GestureDrive'}
          </span>
        </div>
        <span className="telemetry-mono text-[9px] font-semibold text-slate-400">
          {statusMeta.label}
        </span>
      </div>

      {/* Mirrored 180x135 webcam preview */}
      <div className="relative h-[135px] w-[180px] overflow-hidden rounded-lg border border-slate-700/80 bg-[#0B0D11]">
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          width={180}
          height={135}
          className={`h-[135px] w-[180px] -scale-x-100 object-cover ${
            status.webcamStatus === 'off' ? 'hidden' : 'block'
          }`}
        />

        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#0B0D11]/75">
            <span className="telemetry-mono animate-pulse text-[10px] text-[#00F0FF]">
              {status.webcamStatus === 'requesting_camera'
                ? 'Awaiting camera...'
                : 'Loading hand AI...'}
            </span>
          </div>
        )}

        {isError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#0B0D11]/92 px-3 text-center">
            <VideoOff className="h-5 w-5 text-[#FF9F1C]" />
            <p className="text-[10px] leading-snug text-[#FF9F1C]">
              {status.webcamStatus === 'denied'
                ? 'Camera permission denied. Allow access or switch to Keyboard.'
                : status.webcamStatus === 'no_camera'
                  ? 'No webcam detected on this device.'
                  : 'Hand tracking unavailable. Check connection.'}
            </p>
          </div>
        )}

        {/* Gesture badge */}
        {!isError && (
          <span
            className={`telemetry-mono absolute bottom-1.5 left-1.5 rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider uppercase backdrop-blur-sm ${getGestureBadgeStyle(status.gestureLabel)}`}
          >
            {status.gestureLabel}
          </span>
        )}
      </div>

      {/* Horizontal analog steering bar gauge (-1 to +1) */}
      <div className="mt-2">
        <div className="mb-1 flex items-center justify-between">
          <span className="telemetry-mono text-[9px] text-slate-400">L -1</span>
          <span className="telemetry-mono text-[9px] font-semibold text-slate-200">
            STR {steerClamped >= 0 ? '+' : ''}
            {steerClamped.toFixed(2)}
          </span>
          <span className="telemetry-mono text-[9px] text-slate-400">+1 R</span>
        </div>
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-[#0B0D11]">
          <div
            className="h-full rounded-full bg-[#00F0FF] shadow-[0_0_8px_rgba(0,240,255,0.65)] transition-[left,width] duration-75"
            style={{ left: `${steerLeft}%`, width: `${steerPct}%`, position: 'absolute' }}
          />
          <span className="absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 bg-white/75" />
        </div>
      </div>

      {/* Actions */}
      <div className="mt-2.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={handleCalibrate}
          disabled={status.webcamStatus !== 'active'}
          className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/45 bg-[#0B0D11] px-2 py-1 text-[10px] font-semibold text-[#00F0FF] transition hover:bg-[#00F0FF]/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Crosshair className="h-3 w-3" />
          {calibrated ? 'Saved' : 'Calibrate'}
        </button>
        <button
          type="button"
          onClick={handleDisable}
          className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-700 bg-[#0B0D11] px-2 py-1 text-[10px] font-semibold text-slate-300 transition hover:border-[#FF9F1C]/60 hover:text-[#FF9F1C]"
        >
          <CameraOff className="h-3 w-3" />
          Disable
        </button>
      </div>
    </div>
  );
}
