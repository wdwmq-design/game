import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic } from 'lucide-react';
import { gestureController } from '../game/gesture/GestureController';
import { resetToCheckpointOrStart } from '../game/RCCar';
import { generateAIChallenge } from '../services/api';
import { useGameStore } from '../store/useGameStore';

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function VoiceDirectorButton() {
  const [supported] = useState(() => getSpeechCtor() !== null);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const toastTimerRef = useRef<number>(0);

  const showToast = (msg: string) => {
    window.clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    return () => {
      window.clearTimeout(toastTimerRef.current);
      try {
        recRef.current?.stop();
      } catch {
        // already stopped
      }
    };
  }, []);

  if (!supported) return null;

  const handleTranscript = async (raw: string) => {
    const transcript = raw.trim();
    if (!transcript) return;
    const lower = transcript.toLowerCase();
    const store = useGameStore.getState();

    showToast(`"${transcript}"`);

    if (lower.includes('start race') || lower.includes('launch')) {
      store.startRace();
      return;
    }
    if (lower.includes('air steer')) {
      store.setControlMode('air_steering');
      return;
    }
    if (lower.includes('gesture')) {
      store.setControlMode('gesture');
      return;
    }
    if (lower.includes('keyboard')) {
      gestureController.stop();
      store.setControlMode('keyboard');
      return;
    }
    if (lower.includes('reset')) {
      resetToCheckpointOrStart();
      return;
    }

    // Creative track / challenge prompt
    setProcessing(true);
    try {
      const res = await generateAIChallenge(transcript, store.sceneData);
      store.setActiveChallenge(res.challenge);
      showToast(`Mission: ${res.challenge.mission_name}`);
    } finally {
      setProcessing(false);
    }
  };

  const toggleListen = () => {
    if (listening) {
      try {
        recRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript ?? '';
      setListening(false);
      void handleTranscript(text);
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };

    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="pointer-events-auto relative inline-flex items-center">
      <button
        type="button"
        onClick={toggleListen}
        disabled={processing}
        title="Voice Race Director"
        className={`relative flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition ${
          listening
            ? 'border-[#00F0FF] bg-[#00F0FF]/18 text-[#00F0FF] shadow-[0_0_14px_rgba(0,240,255,0.45)]'
            : 'border-slate-700 bg-[#0B0D11]/90 text-slate-300 hover:border-[#00F0FF]/60 hover:text-[#00F0FF]'
        }`}
      >
        {listening && (
          <span className="pointer-events-none absolute inset-0 animate-ping rounded-lg border border-[#00F0FF]/55" />
        )}
        {processing ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00F0FF]" />
        ) : (
          <Mic className="h-3.5 w-3.5" />
        )}
        <span>{listening ? 'Listening...' : 'Voice'}</span>
      </button>

      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-lg border border-[#00F0FF]/50 bg-[#141820]/95 px-3.5 py-1.5 text-xs font-semibold text-[#00F0FF] shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
