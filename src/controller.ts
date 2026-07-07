import { AudioEngine } from './audio/AudioEngine';
import { Scheduler } from './engine/scheduler';
import { usePoStore } from './engine/store';
import { clamp } from './engine/timing';
import { Note, PunchFx } from './engine/types';

const BPM_PRESETS = [80, 100, 120, 140, 160];

/**
 * Wires UI intents to the store, audio engine and scheduler, implementing
 * the PO-33 interaction rules:
 *
 * - hold SOUND + pad ......... select sound slot
 * - hold PATTERN + pad ....... select pattern (stopped) / chain patterns (playing)
 * - hold FX + pad ............ punch-in effect while held
 * - WRITE (stopped) + pad .... toggle active sound on that step
 * - WRITE (playing) + pad .... live-record, quantized to nearest step
 * - RECORD (stopped) ......... open mic sampling for the active slot
 * - RECORD (playing) ......... toggle live-record (write) mode
 * - knobs .................... sound pitch/volume; BPM held: tempo/swing;
 *                              while live-recording they write param locks
 */
export class PocketOperatorController {
  readonly engine: AudioEngine;
  readonly scheduler: Scheduler;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.engine = new AudioEngine();
    this.scheduler = new Scheduler(this.engine);
  }

  init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.engine.loadFactorySamples();
    }
    return this.initPromise;
  }

  togglePlay(): void {
    const s = usePoStore.getState();
    if (s.transport === 'playing') {
      this.scheduler.stop();
      s.setTransport('stopped');
    } else {
      void this.engine.resume();
      s.setTransport('playing');
      this.scheduler.start();
    }
  }

  padDown(pad: number): void {
    const s = usePoStore.getState();
    s.padDown(pad);

    switch (s.heldKey) {
      case 'sound':
        s.selectSound(pad);
        this.engine.auditionPad(pad, s.lastPad[pad]);
        return;
      case 'pattern':
        if (s.transport === 'playing') s.queuePattern(pad);
        else s.selectPattern(pad);
        return;
      case 'fx':
        s.setActiveFx(pad as PunchFx);
        return;
      case 'bpm':
        s.setBpm(60 + pad * 10); // pads give quick tempo jumps: 60..210
        return;
    }

    if (s.writeMode && s.transport === 'stopped') {
      s.toggleStep(pad);
      this.engine.auditionPad(s.activeSound, s.lastPad[s.activeSound]);
      return;
    }

    // Performance: audition the pad, and capture it when live-recording.
    s.setLastPad(s.activeSound, pad);
    this.engine.auditionPad(s.activeSound, pad);

    if (s.writeMode && s.transport === 'playing') {
      const fraction = this.scheduler.currentStepFraction();
      const step = (s.currentStep + (fraction < 0.5 ? 0 : 1)) % 16;
      const params = s.slotParams[s.activeSound];
      const note: Note = {
        sound: s.activeSound,
        pad,
        volume: params.volume,
        pitch: params.pitch,
      };
      s.addLiveNote(step, note);
    }
  }

  padUp(pad: number): void {
    const s = usePoStore.getState();
    s.padUp(pad);
    // Punch-in FX are momentary: releasing the pad releases the effect.
    if (s.heldKey === 'fx' && s.activeFx === pad) {
      s.setActiveFx(null);
    }
  }

  holdKeyDown(key: 'sound' | 'pattern' | 'bpm' | 'fx'): void {
    usePoStore.getState().setHeldKey(key);
  }

  holdKeyUp(key: 'sound' | 'pattern' | 'bpm' | 'fx'): void {
    const s = usePoStore.getState();
    if (s.heldKey === key) s.setHeldKey(null);
    if (key === 'fx' && s.activeFx !== null) s.setActiveFx(null);
  }

  /** Tap on BPM (not hold): cycle tempo presets. */
  cycleBpmPreset(): void {
    const s = usePoStore.getState();
    const next = BPM_PRESETS.find((b) => b > s.bpm) ?? BPM_PRESETS[0];
    s.setBpm(next);
  }

  toggleWrite(): void {
    const s = usePoStore.getState();
    s.setWriteMode(!s.writeMode);
  }

  recordPressed(): void {
    const s = usePoStore.getState();
    if (s.transport === 'playing') {
      s.setWriteMode(!s.writeMode); // live-record toggle
    } else {
      s.setSamplingSlot(s.activeSound);
    }
  }

  /**
   * Knob A. Default: active sound pitch (semitones). BPM held: tempo.
   * While live-recording, writes a pitch lock on the current step.
   */
  knobA(delta: number): void {
    const s = usePoStore.getState();
    if (s.heldKey === 'bpm') {
      s.setBpm(s.bpm + delta * 60);
      return;
    }
    const pitch = clamp(s.slotParams[s.activeSound].pitch + delta * 24, -24, 24);
    s.adjustSlotParam(s.activeSound, { pitch });
    if (s.writeMode && s.transport === 'playing') {
      s.writeKnobLock(s.currentStep, s.activeSound, { pitch });
    }
  }

  /** Knob B. Default: active sound volume. BPM held: swing. */
  knobB(delta: number): void {
    const s = usePoStore.getState();
    if (s.heldKey === 'bpm') {
      s.setSwing(s.swing + delta * 0.5);
      return;
    }
    const volume = clamp(s.slotParams[s.activeSound].volume + delta, 0, 1);
    s.adjustSlotParam(s.activeSound, { volume });
    if (s.writeMode && s.transport === 'playing') {
      s.writeKnobLock(s.currentStep, s.activeSound, { volume });
    }
  }

  clearActivePattern(): void {
    const s = usePoStore.getState();
    s.clearPattern(s.activePattern);
  }

  // --- Mic sampling (driven by the sampling overlay) ---

  async startMicRecording(): Promise<boolean> {
    const ok = await this.engine.requestMicPermission();
    if (!ok) return false;
    await this.engine.resume();
    this.engine.startSampling();
    return true;
  }

  async stopMicRecording(): Promise<number> {
    const s = usePoStore.getState();
    const slot = s.samplingSlot ?? s.activeSound;
    const seconds = await this.engine.stopSampling(slot);
    s.setSamplingSlot(null);
    return seconds;
  }

  cancelMicRecording(): void {
    this.engine.cancelSampling();
    usePoStore.getState().setSamplingSlot(null);
  }
}

let instance: PocketOperatorController | null = null;

export function getController(): PocketOperatorController {
  if (!instance) instance = new PocketOperatorController();
  return instance;
}
