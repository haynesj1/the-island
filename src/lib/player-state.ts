/** Pure state for the session player. The component feeds it events; it never touches the DOM. */
export type Phase = 'choose' | 'loading' | 'playing' | 'paused' | 'ended' | 'error';
export type EyeMode = 'open' | 'closed';

export interface PlayerState {
  phase: Phase;
  eyes: EyeMode | null;
  /** Set when the sound has not come ('late') or has stopped before its end ('stopped'); cleared when it plays or is retried. */
  trouble?: Trouble;
}

export type Trouble = 'late' | 'stopped';

export type PlayerEvent =
  | { type: 'choose-eyes'; eyes: EyeMode }
  | { type: 'playing' }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'ended' }
  | { type: 'error' }
  | { type: 'late' }
  | { type: 'stopped' }
  | { type: 'retry' }
  | { type: 'restart' };

export const initialState: PlayerState = { phase: 'choose', eyes: null };

export function reduce(state: PlayerState, event: PlayerEvent): PlayerState {
  switch (event.type) {
    case 'choose-eyes':
      return state.phase === 'choose' ? { phase: 'loading', eyes: event.eyes } : state;
    case 'playing':
      return state.phase === 'loading' || state.phase === 'paused' || state.phase === 'ended'
        ? { phase: 'playing', eyes: state.eyes } : state;
    case 'pause':
      return state.phase === 'playing' ? { ...state, phase: 'paused' } : state;
    case 'resume':
      return state.phase === 'paused' ? { ...state, phase: 'loading' } : state;
    case 'ended':
      return state.phase === 'playing' || state.phase === 'paused' ? { ...state, phase: 'ended' } : state;
    case 'error':
      return state.phase === 'choose' ? state : { ...state, phase: 'error' };
    case 'late':
      return state.phase === 'loading' ? { ...state, trouble: 'late' } : state;
    case 'stopped':
      return state.phase === 'playing' || state.phase === 'paused' || state.phase === 'loading' ? { phase: 'paused', eyes: state.eyes, trouble: 'stopped' } : state;
    case 'retry':
      return state.trouble ? { phase: 'loading', eyes: state.eyes } : state;
    case 'restart':
      return initialState;
  }
}

/** Label for the single play/pause control. */
export function toggleLabel(phase: Phase, trouble?: Trouble): string {
  return phase === 'playing' ? 'Pause' : phase === 'loading' && !trouble ? 'Starting…' : 'Play';
}

/** True while the listening screen (the painting that fills the screen) is shown. */
export function isListening(phase: Phase): boolean {
  return phase === 'loading' || phase === 'playing' || phase === 'paused';
}

/** "About 6 minutes left", rounded to the nearest minute; empty until the length of the session is known. */
export function timeLeftLabel(duration: number, current: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '';
  const remaining = Math.max(0, duration - (Number.isFinite(current) ? current : 0));
  if (remaining < 30) return 'Less than a minute left';
  const mins = Math.round(remaining / 60);
  return mins === 1 ? 'About 1 minute left' : `About ${mins} minutes left`;
}

/** The words on the line under the place's name: only "Paused" is added when paused (look file, rule 5); calm words replace the time when the sound is late or has stopped. */
export function statusLine(phase: Phase, left: string, trouble?: Trouble): string {
  if (trouble === 'late') return 'Sound is late. Tap play to try again.';
  if (trouble === 'stopped') return 'Sound stopped. Tap play to carry on.';
  return [phase === 'paused' ? 'Paused' : '', left].filter(Boolean).join(' · ');
}

/** Share of the session played, 0 to 1, for the thin progress line. */
export function progressFraction(duration: number, current: number): number {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(current)) return 0;
  return Math.min(1, Math.max(0, current / duration));
}
