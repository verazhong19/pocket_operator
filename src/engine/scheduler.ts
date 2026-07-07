import {
  engageFx,
  FilterMode,
  filterMode,
  FX_OFF,
  FxRuntime,
  fxSwingOverride,
  remapStep,
  retriggerCount,
  scratchOffset,
  transformNotes,
} from './punchFx';
import { usePoStore } from './store';
import { stepDuration, swingOffset } from './timing';
import { Note, NUM_STEPS, PunchFx } from './types';

/**
 * Minimal surface the scheduler needs from the audio engine — kept as an
 * interface so the scheduling logic is unit-testable with a fake clock.
 */
export interface NotePlayer {
  /** Audio clock, seconds. */
  now(): number;
  playNote(note: Note, when: number, extraPitch: number): void;
  setFilterMode(mode: FilterMode): void;
}

const LOOKAHEAD_S = 0.12;
const TICK_MS = 25;
const START_DELAY_S = 0.06;

/**
 * Lookahead sequencer ("tale of two clocks" pattern): a JS interval wakes up
 * every 25 ms and schedules, on the audio clock, every step that falls within
 * the next 120 ms.
 */
export class Scheduler {
  private timer: ReturnType<typeof setInterval> | null = null;
  /** Unswung grid time of the next step to schedule. */
  private nextStepTime = 0;
  /** Monotonic step counter since transport start. */
  private globalStep = 0;
  private fxRuntime: FxRuntime = FX_OFF;
  private lastSeenFx: PunchFx | null = null;
  /** Audible (swung) time of the most recent scheduled step, for quantizing. */
  private lastAudibleStepTime = 0;
  private lastStepDuration = stepDuration(120);
  private uiTimeouts: ReturnType<typeof setTimeout>[] = [];

  constructor(private player: NotePlayer) {}

  get isRunning(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer) return;
    this.globalStep = 0;
    this.fxRuntime = FX_OFF;
    this.lastSeenFx = null;
    this.nextStepTime = this.player.now() + START_DELAY_S;
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.uiTimeouts.forEach(clearTimeout);
    this.uiTimeouts = [];
    this.player.setFilterMode('off');
  }

  /**
   * Fraction (0..1) of the way through the current step — used to quantize
   * live-recorded pad hits to the nearest step.
   */
  currentStepFraction(): number {
    const elapsed = this.player.now() - this.lastAudibleStepTime;
    if (this.lastStepDuration <= 0) return 0;
    return Math.min(1, Math.max(0, elapsed / this.lastStepDuration));
  }

  private syncFx(): void {
    const fx = usePoStore.getState().activeFx;
    if (fx === this.lastSeenFx) return;
    this.lastSeenFx = fx;
    this.fxRuntime = fx === null ? FX_OFF : engageFx(fx, this.globalStep);
    this.player.setFilterMode(filterMode(this.fxRuntime));
  }

  private tick(): void {
    this.syncFx();
    const horizon = this.player.now() + LOOKAHEAD_S;
    while (this.nextStepTime < horizon) {
      this.scheduleStep();
    }
  }

  private scheduleStep(): void {
    const state = usePoStore.getState();
    const barStep = this.globalStep % NUM_STEPS;

    // Advance the pattern chain at each bar boundary.
    if (barStep === 0 && this.globalStep > 0) {
      state.consumeChain();
    }

    const { patterns, activePattern, bpm } = usePoStore.getState();
    const dur = stepDuration(bpm);
    const swing = fxSwingOverride(this.fxRuntime) ?? usePoStore.getState().swing;
    const audibleTime = this.nextStepTime + swingOffset(barStep, bpm, swing);

    const sourceStep = remapStep(this.fxRuntime, this.globalStep);
    const rawNotes = patterns[activePattern].steps[sourceStep];
    const notes = transformNotes(this.fxRuntime, rawNotes);
    const retrigs = retriggerCount(this.fxRuntime);

    for (const note of notes) {
      for (let r = 0; r < retrigs; r++) {
        const t = audibleTime + (r * dur) / retrigs;
        this.player.playNote(note, t, scratchOffset(this.fxRuntime, t));
      }
    }

    // Flip the UI step indicator when the step becomes audible.
    const delayMs = Math.max(0, (audibleTime - this.player.now()) * 1000);
    const handle = setTimeout(() => {
      usePoStore.getState().setCurrentStep(sourceStep);
      this.uiTimeouts = this.uiTimeouts.filter((h) => h !== handle);
    }, delayMs);
    this.uiTimeouts.push(handle);

    this.lastAudibleStepTime = audibleTime;
    this.lastStepDuration = dur;
    this.nextStepTime += dur;
    this.globalStep += 1;
  }
}
