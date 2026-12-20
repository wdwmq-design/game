import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Loader2, ScanLine } from 'lucide-react';
import { analyzeEnvironmentImages } from '../services/api';
import { useGameStore } from '../store/useGameStore';
import type { SceneObject } from '../types/schemas';

const SCAN_STEPS = [
  'Compressing optical feed',
  'Vision spatial extraction',
  'Running BFS clearance check',
  'Synthesizing 3D digital twin',
] as const;

export function ScannerOverlay() {
  const phase = useGameStore((s) => s.phase);
  const uploadedImageUrls = useGameStore((s) => s.uploadedImageUrls);
  const pendingScanFiles = useGameStore((s) => s.pendingScanFiles);
  const sceneData = useGameStore((s) => s.sceneData);

  const [stepIndex, setStepIndex] = useState(0);
  const [detectedObjects, setDetectedObjects] = useState<SceneObject[]>([]);
  const [statusNote, setStatusNote] = useState<string>('Initializing vision pipeline...');
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [uploadedImageUrls]);

  useEffect(() => {
    if (phase !== 'SCANNING') return;

    let cancelled = false;
    setStepIndex(0);
    setDetectedObjects([]);
    setStatusNote(
      pendingScanFiles
        ? `Processing ${pendingScanFiles.length} optical angle(s)...`
        : 'Loading calibrated preset telemetry...'
    );

    const timers: number[] = [];

    if (!pendingScanFiles) {
      // Preset fast-scan animation (~1.2s)
      timers.push(window.setTimeout(() => !cancelled && setStepIndex(1), 260));
      timers.push(window.setTimeout(() => !cancelled && setStepIndex(2), 540));
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          setStepIndex(3);
          setDetectedObjects(useGameStore.getState().sceneData.objects);
          setStatusNote('Digital twin calibrated. Entering Builder...');
        }, 840)
      );
      timers.push(
        window.setTimeout(() => {
          if (cancelled) return;
          useGameStore.getState().setPhase('BUILDER');
        }, 1250)
      );

      return () => {
        cancelled = true;
        timers.forEach((id) => window.clearTimeout(id));
      };
    }

    // Real AI / Cache upload scan
    timers.push(window.setTimeout(() => !cancelled && setStepIndex((s) => Math.max(s, 1)), 320));
    timers.push(window.setTimeout(() => !cancelled && setStepIndex((s) => Math.max(s, 2)), 750));

    void (async () => {
      const result = await analyzeEnvironmentImages(pendingScanFiles);
      if (cancelled) return;

      const store = useGameStore.getState();
      if (result.thumbnails.length > 0) {
        store.setUploadedImages(result.thumbnails);
      }
      store.setSceneData(result.sceneData, result.usedFallback);
      store.setActiveChallenge(
        result.challenge ?? {
          mission_name: `${result.sceneData.environment.room_name} Sprint`,
          difficulty: 'medium',
          time_limit: 55,
          checkpoints: result.sceneData.default_checkpoints,
          instructions: 'Clear all checkpoints cleanly before the timer expires.',
        }
      );
      store.setPendingScanFiles(null);

      setStepIndex(3);
      setDetectedObjects(result.sceneData.objects);
      setStatusNote(
        result.fromCache
          ? 'Hash cache hit — restored validated 3D digital twin.'
          : result.usedFallback
            ? 'Vision API offline — calibrated fallback arena loaded.'
            : 'Spatial twin synthesized & BFS-verified.'
      );

      timers.push(
        window.setTimeout(() => {
          if (!cancelled) useGameStore.getState().setPhase('BUILDER');
        }, 700)
      );
    })();

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [phase, pendingScanFiles]);

  if (phase !== 'SCANNING') return null;

  const primaryImg = uploadedImageUrls[0] ?? null;

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#0B0D11]/72 p-4 backdrop-blur-sm">
      <div className="grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl border border-cyan-400/35 bg-[#141820]/95 shadow-[0_24px_80px_rgba(0,0,0,0.8)] md:grid-cols-2">
        {/* Left: Optical feed with sweeping cyan scanline & reticle corners */}
        <div className="relative flex min-h-72 flex-col justify-between overflow-hidden border-b border-slate-700/70 bg-[#0B0D11] p-4 md:border-b-0 md:border-r">
          <div className="relative z-10 flex items-center justify-between">
            <span className="telemetry-mono flex items-center gap-1.5 rounded bg-[#141820]/90 px-2 py-1 text-[10px] font-bold tracking-widest text-[#00F0FF] uppercase">
              <ScanLine className="h-3.5 w-3.5" />
              Optical Feed
            </span>
            <span className="telemetry-mono rounded bg-[#141820]/90 px-2 py-1 text-[10px] text-slate-300">
              {uploadedImageUrls.length || 1} ANGLE{(uploadedImageUrls.length || 1) > 1 ? 'S' : ''}
            </span>
          </div>

          <div className="relative my-3 flex-1 overflow-hidden rounded-xl border border-cyan-400/30 bg-[#0B0D11]">
            {primaryImg && !imgErr ? (
              <img
                src={primaryImg}
                alt="Scanning environment"
                onError={() => setImgErr(true)}
                className="h-64 w-full object-cover opacity-85"
              />
            ) : (
              <div className="tactical-grid flex h-64 w-full items-center justify-center">
                <p className="telemetry-mono text-xs tracking-widest text-cyan-300/70 uppercase">
                  {sceneData.environment.room_name}
                </p>
              </div>
            )}

            {/* Sweeping neon cyan laser scanline */}
            <div className="animate-scanline pointer-events-none absolute inset-x-0 top-0 h-1 bg-[#00F0FF] shadow-[0_0_18px_4px_rgba(0,240,255,0.85)]" />

            {/* Corner reticle brackets */}
            <span className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 border-l-2 border-t-2 border-[#00F0FF]" />
            <span className="pointer-events-none absolute right-2.5 top-2.5 h-4 w-4 border-r-2 border-t-2 border-[#00F0FF]" />
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 h-4 w-4 border-b-2 border-l-2 border-[#00F0FF]" />
            <span className="pointer-events-none absolute bottom-2.5 right-2.5 h-4 w-4 border-b-2 border-r-2 border-[#00F0FF]" />
          </div>

          {uploadedImageUrls.length > 1 && (
            <div className="flex gap-2">
              {uploadedImageUrls.map((url, i) => (
                <img
                  key={i}
                  src={url}
                  alt={`Angle ${i + 1}`}
                  className="h-12 w-16 rounded border border-cyan-400/30 object-cover opacity-80"
                />
              ))}
            </div>
          )}
        </div>

        {/* Right: Technical terminal readout */}
        <div className="flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center gap-2 border-b border-slate-700/70 pb-3">
              <Cpu className="h-4 w-4 text-[#00F0FF]" />
              <span className="telemetry-mono text-xs font-bold tracking-[0.2em] text-white uppercase">
                Spatial Synthesis Terminal
              </span>
            </div>

            <div className="mt-4 space-y-2.5">
              {SCAN_STEPS.map((label, idx) => {
                const done = idx < stepIndex || (idx === 3 && detectedObjects.length > 0);
                const active = idx === stepIndex && !done;
                return (
                  <div
                    key={label}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 transition ${
                      done
                        ? 'border-[#A3FF12]/35 bg-[#A3FF12]/8 text-[#A3FF12]'
                        : active
                          ? 'border-[#00F0FF]/50 bg-[#00F0FF]/10 text-[#00F0FF]'
                          : 'border-slate-800 bg-[#0B0D11]/60 text-slate-500'
                    }`}
                  >
                    <span className="telemetry-mono text-xs font-medium">{label}</span>
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : active ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                    ) : (
                      <span className="telemetry-mono text-[10px]">WAIT</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Detected object chips + color swatches */}
            <div className="mt-4">
              <p className="telemetry-mono mb-2 text-[10px] tracking-widest text-slate-400 uppercase">
                Detected Objects ({detectedObjects.length})
              </p>
              <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                {detectedObjects.length === 0 ? (
                  <span className="telemetry-mono text-[11px] text-slate-500">
                    Awaiting bounding boxes...
                  </span>
                ) : (
                  detectedObjects.map((obj) => (
                    <span
                      key={obj.id}
                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0B0D11] px-2 py-1 text-[11px] text-slate-200"
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm border border-white/20"
                        style={{ backgroundColor: obj.color }}
                      />
                      {obj.label}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          <p className="telemetry-mono mt-4 rounded-lg border border-slate-700/60 bg-[#0B0D11]/85 px-3 py-2 text-[11px] text-cyan-200">
            &gt; {statusNote}
          </p>
        </div>
      </div>
    </div>
  );
}
