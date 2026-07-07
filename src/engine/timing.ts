/** Pure timing math for the sequencer. All times are in seconds. */

/** Duration of one 16th-note step. */
export function stepDuration(bpm: number): number {
  return 60 / bpm / 4;
}

/**
 * Swing offset for a step. PO-style swing is 25%..75% where 50% is straight:
 * off-beat 16ths (odd steps) are pushed later (or earlier) by up to half a
 * step.
 */
export function swingOffset(stepIndex: number, bpm: number, swing: number): number {
  if (stepIndex % 2 === 0) return 0;
  // Off-beat position within the 2-step pair is `swing * 2 * stepDur`;
  // subtract the straight position (1 step) to get the offset.
  return (swing - 0.5) * 2 * stepDuration(bpm);
}

/** Absolute time a step should sound, given the bar's start time. */
export function stepTime(
  barStartTime: number,
  stepIndex: number,
  bpm: number,
  swing: number
): number {
  return barStartTime + stepIndex * stepDuration(bpm) + swingOffset(stepIndex, bpm, swing);
}

/** Playback-rate multiplier for a semitone offset. */
export function semitonesToRate(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}
