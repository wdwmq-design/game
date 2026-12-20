import { Hand, Keyboard, Navigation } from 'lucide-react';
import { gestureController } from '../game/gesture/GestureController';
import type { ControlMode } from '../game/input/UnifiedInput';
import { useGameStore } from '../store/useGameStore';

const MODES: ReadonlyArray<{
  id: ControlMode;
  label: string;
  shortLabel: string;
  Icon: typeof Keyboard;
}> = [
  { id: 'keyboard', label: 'Keyboard', shortLabel: 'Keys', Icon: Keyboard },
  { id: 'gesture', label: 'GestureDrive', shortLabel: 'Gesture', Icon: Hand },
  { id: 'air_steering', label: 'Air Steer', shortLabel: 'Air', Icon: Navigation },
];

export function ControlModeSwitcher({ compact = false }: { compact?: boolean }) {
  const controlMode = useGameStore((s) => s.controlMode);
  const setControlMode = useGameStore((s) => s.setControlMode);

  const handleSelect = (mode: ControlMode) => {
    if (mode === controlMode) return;
    if (mode === 'keyboard') {
      gestureController.stop();
      setControlMode('keyboard');
      return;
    }
    setControlMode(mode);
  };

  return (
    <div
      className="pointer-events-auto inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-[#0B0D11]/90 p-1"
      role="group"
      aria-label="Control mode"
    >
      {MODES.map(({ id, label, shortLabel, Icon }) => {
        const active = controlMode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => handleSelect(id)}
            className={`flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold transition ${
              active
                ? id === 'keyboard'
                  ? 'bg-[#00F0FF] text-[#0B0D11] shadow-[0_0_10px_rgba(0,240,255,0.35)]'
                  : 'bg-[#A3FF12] text-[#0B0D11] shadow-[0_0_10px_rgba(163,255,18,0.35)]'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
            title={label}
          >
            <Icon className="h-3 w-3 shrink-0" />
            <span>{compact ? shortLabel : label}</span>
          </button>
        );
      })}
    </div>
  );
}
