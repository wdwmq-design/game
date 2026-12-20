export type ControlMode = 'keyboard' | 'gesture' | 'air_steering';

export type UnifiedControlState = {
  /** -1 (reverse) .. +1 (forward) */
  throttle: number;
  /** -1 (left) .. +1 (right) */
  steer: number;
  brake: boolean;
  nitro: boolean;
  emergencyStop: boolean;
};

const createNeutral = (): UnifiedControlState => ({
  throttle: 0,
  steer: 0,
  brake: false,
  nitro: false,
  emergencyStop: false,
});

/** Read by physics every frame. Mutated in place: never triggers React renders. */
export const activeControlInput: UnifiedControlState = createNeutral();

/** Raw keyboard state, written by key listeners. */
export const keyboardInput: UnifiedControlState = createNeutral();

/** Written by gesture / air-steering sources (later phases). */
export const remoteInput: UnifiedControlState = createNeutral();

export function resetControlState(target: UnifiedControlState): void {
  target.throttle = 0;
  target.steer = 0;
  target.brake = false;
  target.nitro = false;
  target.emergencyStop = false;
}

export function resetControlInput(): void {
  resetControlState(activeControlInput);
  resetControlState(keyboardInput);
  resetControlState(remoteInput);
}

/**
 * Merges sources into `activeControlInput`.
 * keyboard mode -> keyboard only.
 * other modes   -> remote analog axes, but keyboard brake / emergency stop always win.
 */
export function mergeKeyboardOverrides(mode: ControlMode): UnifiedControlState {
  const out = activeControlInput;
  if (mode === 'keyboard') {
    out.throttle = keyboardInput.throttle;
    out.steer = keyboardInput.steer;
    out.brake = keyboardInput.brake;
    out.nitro = keyboardInput.nitro;
    out.emergencyStop = keyboardInput.emergencyStop;
  } else {
    out.throttle = remoteInput.throttle;
    out.steer = remoteInput.steer;
    out.brake = remoteInput.brake || keyboardInput.brake;
    out.nitro = remoteInput.nitro;
    out.emergencyStop = remoteInput.emergencyStop || keyboardInput.emergencyStop;
  }
  return out;
}
