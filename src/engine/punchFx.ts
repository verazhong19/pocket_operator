import { Note, PunchFx } from './types';

/**
 * Pure punch-in FX logic. The scheduler asks two questions each step:
 *  1. Which pattern step should actually sound? (loops & stutters remap it)
 *  2. How should the notes on it be transformed? (unison, octaves, scratch)
 * Filter FX don't touch notes; the audio engine reads `filterMode` instead.
 */

export interface FxRuntime {
  fx: PunchFx | null;
  /** Step counter value when the FX was engaged, for loop windows. */
  engagedAtStep: number;
}

export const FX_OFF: FxRuntime = { fx: null, engagedAtStep: 0 };

export function engageFx(fx: PunchFx, atStep: number): FxRuntime {
  if (fx === PunchFx.Off) return FX_OFF;
  return { fx, engagedAtStep: atStep };
}

/**
 * Remaps the global step counter to the pattern step that should sound.
 * Loop FX freeze playback inside a window starting where they were engaged;
 * stutters are 1-step (or 1/3-bar) loops.
 */
export function remapStep(runtime: FxRuntime, globalStep: number): number {
  const patternStep = globalStep % 16;
  if (runtime.fx === null) return patternStep;
  const since = globalStep - runtime.engagedAtStep;
  const origin = runtime.engagedAtStep % 16;
  switch (runtime.fx) {
    case PunchFx.Loop16:
      return (origin + (since % 16)) % 16;
    case PunchFx.Loop12:
      return (origin + (since % 12)) % 16;
    case PunchFx.Loop4:
      return (origin + (since % 4)) % 16;
    case PunchFx.Loop2:
      return (origin + (since % 2)) % 16;
    case PunchFx.Stutter4:
    case PunchFx.Stutter3:
      return origin;
    default:
      return patternStep;
  }
}

/**
 * Number of retriggers within one step. Stutter 4 chops the held step into
 * 4 hits per beat (straight 16th retrigs); stutter 3 gives a triplet feel.
 */
export function retriggerCount(runtime: FxRuntime): number {
  switch (runtime.fx) {
    case PunchFx.Stutter4:
      return 2; // two hits per 16th = 32nd-note stutter
    case PunchFx.Stutter3:
      return 3; // triplet stutter
    default:
      return 1;
  }
}

/** Note transforms: unison copies and octave shifts. */
export function transformNotes(runtime: FxRuntime, notes: Note[]): Note[] {
  switch (runtime.fx) {
    case PunchFx.Unison:
      return notes.flatMap((n) => [n, { ...n, pitch: n.pitch + 0.3 }, { ...n, pitch: n.pitch + 12 }]);
    case PunchFx.UnisonLow:
      return notes.flatMap((n) => [n, { ...n, pitch: n.pitch - 0.3 }, { ...n, pitch: n.pitch - 12 }]);
    case PunchFx.OctaveUp:
      return notes.map((n) => ({ ...n, pitch: n.pitch + 12 }));
    case PunchFx.OctaveDown:
      return notes.map((n) => ({ ...n, pitch: n.pitch - 12 }));
    default:
      return notes;
  }
}

/**
 * Scratch FX: a periodic pitch wobble applied to notes as they are scheduled.
 * Returns a semitone offset for a note scheduled at `time` (seconds).
 */
export function scratchOffset(runtime: FxRuntime, time: number): number {
  switch (runtime.fx) {
    case PunchFx.Scratch:
      return Math.sin(2 * Math.PI * 2.5 * time) * 7;
    case PunchFx.ScratchFast:
      return Math.sin(2 * Math.PI * 6 * time) * 12;
    default:
      return 0;
  }
}

/** 6/8 quantize replaces the groove with a hard-triplet swing. */
export function fxSwingOverride(runtime: FxRuntime): number | null {
  return runtime.fx === PunchFx.Quantize68 ? 0.667 : null;
}

export type FilterMode = 'off' | 'lowpass' | 'highpass';

export function filterMode(runtime: FxRuntime): FilterMode {
  switch (runtime.fx) {
    case PunchFx.FilterDown:
      return 'lowpass';
    case PunchFx.FilterUp:
      return 'highpass';
    default:
      return 'off';
  }
}
