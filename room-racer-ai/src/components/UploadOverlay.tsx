import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, MapPin, RefreshCw, Sparkles, Swords, Trash2, UploadCloud, Zap } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { FALLBACK_PRESETS, type TrackPreset } from '../utils/fallbackPresets';
import { MAX_FILE_BYTES, MAX_IMAGES } from '../utils/imageCompress';

interface SelectedPhoto {
  file: File;
  previewUrl: string;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_EXT = /\.(jpe?g|png|webp)$/i;

function validateSingleFile(file: File): string | null {
  const typeOk =
    ALLOWED_TYPES.has(file.type.toLowerCase()) ||
    (!file.type && ALLOWED_EXT.test(file.name));
  if (!typeOk) return `"${file.name}" must be JPG, JPEG, PNG, or WEBP.`;
  if (file.size > MAX_FILE_BYTES) return `"${file.name}" exceeds the 15MB limit.`;
  return null;
}

function PresetCard({
  preset,
  onSelect,
}: {
  preset: TrackPreset;
  onSelect: (preset: TrackPreset) => void;
}) {
  const [imgErr, setImgErr] = useState(false);
  const isOutdoor = preset.scene.environment.type === 'outdoor_area';

  return (
    <button
      type="button"
      onClick={() => onSelect(preset)}
      className="group flex cursor-pointer flex-col overflow-hidden rounded-xl border border-slate-700/70 bg-[#0B0D11]/90 text-left transition hover:border-[#00F0FF]/70 hover:shadow-[0_0_20px_rgba(0,240,255,0.16)]"
    >
      <div className="relative h-24 w-full overflow-hidden bg-gradient-to-br from-[#141820] via-[#182232] to-[#0B0D11]">
        {preset.thumbnailUrl && !imgErr ? (
          <img
            src={preset.thumbnailUrl}
            alt={preset.name}
            onError={() => setImgErr(true)}
            className="h-full w-full object-cover opacity-85 transition duration-300 group-hover:scale-105 group-hover:opacity-100"
          />
        ) : (
          <div className="tactical-grid flex h-full w-full items-center justify-center">
            <MapPin className="h-6 w-6 text-cyan-400/50 transition group-hover:text-[#00F0FF]" />
          </div>
        )}
        <span
          className={`telemetry-mono absolute right-2 top-2 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
            isOutdoor
              ? 'bg-[#FF9F1C]/20 text-[#FF9F1C] border border-[#FF9F1C]/40'
              : 'bg-[#00F0FF]/15 text-[#00F0FF] border border-[#00F0FF]/35'
          }`}
        >
          {isOutdoor ? 'Outdoor' : 'Indoor'}
        </span>
      </div>
      <div className="p-2.5">
        <p className="text-xs font-bold text-white group-hover:text-[#00F0FF]">
          {preset.name}
        </p>
        <p className="telemetry-mono mt-0.5 text-[10px] text-slate-400">
          {preset.subtitle}
        </p>
      </div>
    </button>
  );
}

export function UploadOverlay() {
  const phase = useGameStore((s) => s.phase);
  const setPhase = useGameStore((s) => s.setPhase);
  const setUploadedImages = useGameStore((s) => s.setUploadedImages);
  const setPendingScanFiles = useGameStore((s) => s.setPendingScanFiles);
  const loadPreset = useGameStore((s) => s.loadPreset);
  const setMpModalOpen = useGameStore((s) => s.setMpModalOpen);

  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceIndexRef = useRef<number | null>(null);
  const photosRef = useRef<SelectedPhoto[]>([]);
  photosRef.current = photos;

  useEffect(() => {
    return () => {
      photosRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  if (phase !== 'UPLOAD') return null;

  const addFiles = (incoming: FileList | File[]) => {
    const list = Array.from(incoming);
    if (list.length === 0) return;

    const replaceIdx = replaceIndexRef.current;
    replaceIndexRef.current = null;

    if (replaceIdx !== null && list[0]) {
      const err = validateSingleFile(list[0]);
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      setPhotos((prev) =>
        prev.map((item, idx) => {
          if (idx !== replaceIdx) return item;
          URL.revokeObjectURL(item.previewUrl);
          return { file: list[0], previewUrl: URL.createObjectURL(list[0]) };
        })
      );
      return;
    }

    const remaining = MAX_IMAGES - photos.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_IMAGES} angles allowed. Remove or replace an image.`);
      return;
    }

    const valid: SelectedPhoto[] = [];
    for (const file of list.slice(0, remaining)) {
      const err = validateSingleFile(file);
      if (err) {
        setError(err);
        return;
      }
      valid.push({ file, previewUrl: URL.createObjectURL(file) });
    }

    setError(
      list.length > remaining
        ? `Added ${remaining} photo(s); max ${MAX_IMAGES} angles supported.`
        : null
    );
    setPhotos((prev) => [...prev, ...valid]);
  };

  const removePhoto = (index: number) => {
    setError(null);
    setPhotos((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleScanUpload = () => {
    if (photos.length === 0) {
      setError('Upload 1 to 3 room or outdoor photos first, or pick a preloaded track below.');
      return;
    }
    setUploadedImages(photos.map((p) => p.previewUrl));
    setPendingScanFiles(photos.map((p) => p.file));
    setPhase('SCANNING');
  };

  const handleSelectPreset = (preset: TrackPreset) => {
    setPendingScanFiles(null);
    loadPreset(preset.id);
    setPhase('SCANNING');
  };

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#0B0D11]/55 p-4 backdrop-blur-[3px]">
      <div className="w-full max-w-3xl rounded-2xl border border-cyan-400/30 bg-[#141820]/94 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00F0FF]/40 bg-[#00F0FF]/10 px-3 py-1">
            <Sparkles className="h-3.5 w-3.5 text-[#00F0FF]" />
            <span className="telemetry-mono text-[11px] font-bold tracking-[0.22em] text-[#00F0FF] uppercase">
              Room Racer AI
            </span>
          </div>
          <span className="telemetry-mono text-[10px] tracking-widest text-slate-400 uppercase">
            Vision Spatial Twin Engine
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Your Reality. <span className="text-[#00F0FF]">Your Racetrack.</span>
        </h1>
        <p className="mt-1 text-xs text-slate-400">
          Snap 1–3 angles of any bedroom, lounge, or outdoor courtyard to synthesize a drivable 3D RC arena.
        </p>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addFiles(e.dataTransfer.files);
          }}
          onClick={() => {
            if (photos.length < MAX_IMAGES) {
              replaceIndexRef.current = null;
              fileInputRef.current?.click();
            }
          }}
          className={`mt-4 rounded-xl border-2 border-dashed p-4 transition ${
            dragOver
              ? 'border-[#00F0FF] bg-[#00F0FF]/10'
              : 'border-slate-700 bg-[#0B0D11]/80 hover:border-cyan-400/50'
          } ${photos.length < MAX_IMAGES ? 'cursor-pointer' : ''}`}
        >
          {photos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-5 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-400/30 bg-[#141820] text-[#00F0FF]">
                <UploadCloud className="h-5 w-5" />
              </div>
              <p className="mt-2.5 text-sm font-semibold text-white">
                Drop 1–3 room or outdoor photos here, or click to browse
              </p>
              <p className="telemetry-mono mt-1 text-[11px] text-slate-400">
                JPG, JPEG, PNG, WEBP • Max 15MB each • Multi-angle merges into 1 layout
              </p>
            </div>
          ) : (
            <div
              className="grid grid-cols-3 gap-3"
              onClick={(e) => e.stopPropagation()}
            >
              {photos.map((photo, idx) => (
                <div
                  key={photo.previewUrl}
                  className="group relative overflow-hidden rounded-lg border border-cyan-400/35 bg-[#141820]"
                >
                  <img
                    src={photo.previewUrl}
                    alt={`Angle ${idx + 1}`}
                    className="h-24 w-full object-cover"
                  />
                  <span className="telemetry-mono absolute left-1.5 top-1.5 rounded bg-[#0B0D11]/85 px-1.5 py-0.5 text-[9px] font-bold text-[#00F0FF]">
                    ANGLE {idx + 1}
                  </span>
                  <div className="absolute right-1.5 top-1.5 flex gap-1">
                    <button
                      type="button"
                      title="Replace angle"
                      onClick={() => {
                        replaceIndexRef.current = idx;
                        fileInputRef.current?.click();
                      }}
                      className="cursor-pointer rounded bg-[#0B0D11]/85 p-1 text-slate-200 transition hover:text-[#00F0FF]"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      title="Remove angle"
                      onClick={() => removePhoto(idx)}
                      className="cursor-pointer rounded bg-[#0B0D11]/85 p-1 text-slate-200 transition hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}

              {photos.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => {
                    replaceIndexRef.current = null;
                    fileInputRef.current?.click();
                  }}
                  className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-600 bg-[#141820]/60 text-slate-400 transition hover:border-[#00F0FF] hover:text-[#00F0FF]"
                >
                  <ImagePlus className="h-5 w-5" />
                  <span className="mt-1 text-[11px] font-semibold">Add Angle</span>
                </button>
              )}
            </div>
          )}
        </div>

        {error && (
          <p className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
            {error}
          </p>
        )}

        {/* Primary CTA */}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={handleScanUpload}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#00F0FF] px-5 py-3 text-sm font-extrabold tracking-wide text-[#0B0D11] shadow-[0_0_24px_rgba(0,240,255,0.35)] transition hover:brightness-110"
          >
            <Camera className="h-4 w-4" />
            SCAN &amp; GENERATE 3D TRACK
          </button>
          <button
            type="button"
            onClick={() => setMpModalOpen(true)}
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#FF9F1C]/55 bg-[#0B0D11] px-4 py-3 text-xs font-extrabold tracking-wider text-[#FF9F1C] transition hover:bg-[#FF9F1C]/10"
          >
            <Swords className="h-4 w-4" />
            ROOM BATTLE
          </button>
        </div>

        {/* Preloaded Tracks */}
        <div className="mt-5 border-t border-slate-700/70 pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-200 uppercase">
              <Zap className="h-3.5 w-3.5 text-[#A3FF12]" />
              Preloaded Tracks (Instant — 0 API Calls)
            </span>
            <span className="telemetry-mono text-[10px] text-slate-400">
              {FALLBACK_PRESETS.length} CALIBRATED ARENAS
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FALLBACK_PRESETS.map((preset) => (
              <PresetCard
                key={preset.id}
                preset={preset}
                onSelect={handleSelectPreset}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
