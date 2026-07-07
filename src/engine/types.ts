export const NUM_SOUNDS = 16;
export const NUM_STEPS = 16;
export const NUM_PATTERNS = 16;
export const NUM_SLICES = 16;

/** Slots 1-8 play one sample chromatically; slots 9-16 are 16-slice drum kits. */
export type SlotKind = 'melodic' | 'drum';

export function slotKind(sound: number): SlotKind {
  return sound < 8 ? 'melodic' : 'drum';
}

/**
 * A note placed on a step (or played live).
 * - For melodic slots, `pad` is a chromatic degree: pad 0 = root - 3 semitones,
 *   pad 3 = root, up to pad 15 (one octave + a fourth range).
 * - For drum slots, `pad` selects the slice.
 */
export interface Note {
  sound: number;
  pad: number;
  /** 0..1 gain, param-lockable per step. */
  volume: number;
  /** Extra semitone offset from knob tweaks, param-lockable per step. */
  pitch: number;
}

/** A step holds zero or more notes (different sounds can share a step). */
export type Step = Note[];

export interface Pattern {
  steps: Step[];
}

/** Per-slot playback settings (knob defaults + sample trim). */
export interface SlotParams {
  volume: number;
  pitch: number;
  /** Sample trim, as fractions of the buffer. */
  trimStart: number;
  trimEnd: number;
}

export type TransportState = 'stopped' | 'playing';

export type HoldKey = 'sound' | 'pattern' | 'bpm' | 'fx' | 'record' | null;

/** Punch-in FX, mapped to the 16 pads while FX is held. */
export enum PunchFx {
  Loop16 = 0,
  Loop12 = 1,
  Loop4 = 2,
  Loop2 = 3,
  Unison = 4,
  UnisonLow = 5,
  OctaveUp = 6,
  OctaveDown = 7,
  Stutter4 = 8,
  Stutter3 = 9,
  Scratch = 10,
  ScratchFast = 11,
  Quantize68 = 12,
  FilterDown = 13,
  FilterUp = 14,
  Off = 15,
}

export const PUNCH_FX_NAMES: Record<PunchFx, string> = {
  [PunchFx.Loop16]: 'LOOP 16',
  [PunchFx.Loop12]: 'LOOP 12',
  [PunchFx.Loop4]: 'LOOP 4',
  [PunchFx.Loop2]: 'LOOP 2',
  [PunchFx.Unison]: 'UNISON',
  [PunchFx.UnisonLow]: 'UNISON LO',
  [PunchFx.OctaveUp]: 'OCT UP',
  [PunchFx.OctaveDown]: 'OCT DOWN',
  [PunchFx.Stutter4]: 'STUTTER 4',
  [PunchFx.Stutter3]: 'STUTTER 3',
  [PunchFx.Scratch]: 'SCRATCH',
  [PunchFx.ScratchFast]: 'SCRATCH+',
  [PunchFx.Quantize68]: '6/8 QUANT',
  [PunchFx.FilterDown]: 'LOW PASS',
  [PunchFx.FilterUp]: 'HIGH PASS',
  [PunchFx.Off]: 'FX OFF',
};

export function makeEmptyPattern(): Pattern {
  return { steps: Array.from({ length: NUM_STEPS }, () => [] as Step) };
}

export function makeDefaultSlotParams(): SlotParams {
  return { volume: 0.85, pitch: 0, trimStart: 0, trimEnd: 1 };
}

/** Melodic pads span root-3 .. root+12 semitones; pad 3 is the root note. */
export const MELODIC_ROOT_PAD = 3;

export function padToSemitones(pad: number): number {
  return pad - MELODIC_ROOT_PAD;
}
