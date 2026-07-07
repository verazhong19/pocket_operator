import { create } from 'zustand';
import {
  HoldKey,
  makeDefaultSlotParams,
  makeEmptyPattern,
  Note,
  NUM_PATTERNS,
  NUM_SOUNDS,
  Pattern,
  PunchFx,
  SlotParams,
  TransportState,
} from './types';
import { clamp } from './timing';

export interface PoState {
  patterns: Pattern[];
  slotParams: SlotParams[];
  bpm: number;
  swing: number;
  transport: TransportState;
  /** Step currently sounding, for UI (0-15). */
  currentStep: number;
  activePattern: number;
  /** Patterns queued to play after the current one finishes. */
  chain: number[];
  activeSound: number;
  /** Last pad played per sound — the pitch/slice that step-write places. */
  lastPad: number[];
  writeMode: boolean;
  heldKey: HoldKey;
  activeFx: PunchFx | null;
  /** Pads currently pressed, for UI lighting. */
  pressedPads: Set<number>;
  /** Non-null while the mic-sampling screen is up: the target slot. */
  samplingSlot: number | null;

  setBpm: (bpm: number) => void;
  setSwing: (swing: number) => void;
  setTransport: (t: TransportState) => void;
  setCurrentStep: (s: number) => void;
  selectPattern: (p: number) => void;
  queuePattern: (p: number) => void;
  consumeChain: () => void;
  selectSound: (s: number) => void;
  setLastPad: (sound: number, pad: number) => void;
  setWriteMode: (on: boolean) => void;
  setHeldKey: (k: HoldKey) => void;
  setActiveFx: (fx: PunchFx | null) => void;
  padDown: (pad: number) => void;
  padUp: (pad: number) => void;
  toggleStep: (step: number) => void;
  addLiveNote: (step: number, note: Note) => void;
  writeKnobLock: (step: number, sound: number, partial: Partial<Pick<Note, 'volume' | 'pitch'>>) => void;
  adjustSlotParam: (sound: number, partial: Partial<SlotParams>) => void;
  clearPattern: (p: number) => void;
  copyPattern: (from: number, to: number) => void;
  setSamplingSlot: (slot: number | null) => void;
}

export const usePoStore = create<PoState>((set, get) => ({
  patterns: Array.from({ length: NUM_PATTERNS }, makeEmptyPattern),
  slotParams: Array.from({ length: NUM_SOUNDS }, makeDefaultSlotParams),
  bpm: 120,
  swing: 0.5,
  transport: 'stopped',
  currentStep: 0,
  activePattern: 0,
  chain: [],
  activeSound: 8, // start on the classic drum kit
  lastPad: Array.from({ length: NUM_SOUNDS }, () => 0),
  writeMode: false,
  heldKey: null,
  activeFx: null,
  pressedPads: new Set<number>(),
  samplingSlot: null,

  setBpm: (bpm) => set({ bpm: clamp(Math.round(bpm), 40, 300) }),
  setSwing: (swing) => set({ swing: clamp(swing, 0.25, 0.75) }),
  setTransport: (transport) =>
    set(transport === 'stopped' ? { transport, currentStep: 0, activeFx: null } : { transport }),
  setCurrentStep: (currentStep) => set({ currentStep }),

  selectPattern: (p) => set({ activePattern: p, chain: [] }),
  queuePattern: (p) => set((s) => ({ chain: [...s.chain, p] })),
  consumeChain: () =>
    set((s) => {
      if (s.chain.length === 0) return {};
      const [next, ...rest] = s.chain;
      return { activePattern: next, chain: rest };
    }),

  selectSound: (activeSound) => set({ activeSound }),
  setLastPad: (sound, pad) =>
    set((s) => {
      const lastPad = [...s.lastPad];
      lastPad[sound] = pad;
      return { lastPad };
    }),
  setWriteMode: (writeMode) => set({ writeMode }),
  setHeldKey: (heldKey) => set({ heldKey }),
  setActiveFx: (activeFx) => set({ activeFx }),

  padDown: (pad) =>
    set((s) => {
      const pressedPads = new Set(s.pressedPads);
      pressedPads.add(pad);
      return { pressedPads };
    }),
  padUp: (pad) =>
    set((s) => {
      const pressedPads = new Set(s.pressedPads);
      pressedPads.delete(pad);
      return { pressedPads };
    }),

  toggleStep: (step) =>
    set((s) => {
      const { activeSound, activePattern, lastPad, slotParams } = s;
      const patterns = s.patterns.map((p, i) => {
        if (i !== activePattern) return p;
        const steps = p.steps.map((notes, si) => {
          if (si !== step) return notes;
          const existing = notes.filter((n) => n.sound === activeSound);
          if (existing.length > 0) return notes.filter((n) => n.sound !== activeSound);
          const note: Note = {
            sound: activeSound,
            pad: lastPad[activeSound],
            volume: slotParams[activeSound].volume,
            pitch: slotParams[activeSound].pitch,
          };
          return [...notes, note];
        });
        return { steps };
      });
      return { patterns };
    }),

  addLiveNote: (step, note) =>
    set((s) => {
      const patterns = s.patterns.map((p, i) => {
        if (i !== s.activePattern) return p;
        const steps = p.steps.map((notes, si) => {
          if (si !== step) return notes;
          const rest = notes.filter((n) => !(n.sound === note.sound && n.pad === note.pad));
          return [...rest, note];
        });
        return { steps };
      });
      return { patterns };
    }),

  writeKnobLock: (step, sound, partial) =>
    set((s) => {
      const patterns = s.patterns.map((p, i) => {
        if (i !== s.activePattern) return p;
        const steps = p.steps.map((notes, si) => {
          if (si !== step) return notes;
          return notes.map((n) => (n.sound === sound ? { ...n, ...partial } : n));
        });
        return { steps };
      });
      return { patterns };
    }),

  adjustSlotParam: (sound, partial) =>
    set((s) => {
      const slotParams = s.slotParams.map((sp, i) => (i === sound ? { ...sp, ...partial } : sp));
      return { slotParams };
    }),

  clearPattern: (p) =>
    set((s) => ({
      patterns: s.patterns.map((pat, i) => (i === p ? makeEmptyPattern() : pat)),
    })),

  copyPattern: (from, to) =>
    set((s) => ({
      patterns: s.patterns.map((pat, i) =>
        i === to ? { steps: s.patterns[from].steps.map((notes) => notes.map((n) => ({ ...n }))) } : pat
      ),
    })),

  setSamplingSlot: (samplingSlot) => set({ samplingSlot }),
}));

/** Quantize a live hit to the nearest step (round, wrapping to next bar). */
export function quantizeLiveStep(currentStep: number, fractionIntoStep: number): number {
  const target = fractionIntoStep < 0.5 ? currentStep : currentStep + 1;
  return target % 16;
}
