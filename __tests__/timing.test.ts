import { semitonesToRate, stepDuration, stepTime, swingOffset } from '../src/engine/timing';

describe('timing', () => {
  test('step duration is a 16th note', () => {
    expect(stepDuration(120)).toBeCloseTo(0.125);
    expect(stepDuration(60)).toBeCloseTo(0.25);
  });

  test('50% swing is straight', () => {
    for (let i = 0; i < 16; i++) {
      expect(swingOffset(i, 120, 0.5)).toBeCloseTo(0);
    }
  });

  test('swing only delays off-beat 16ths', () => {
    expect(swingOffset(0, 120, 0.66)).toBe(0);
    expect(swingOffset(2, 120, 0.66)).toBe(0);
    expect(swingOffset(1, 120, 0.66)).toBeGreaterThan(0);
    expect(swingOffset(3, 120, 0.66)).toBeCloseTo(swingOffset(1, 120, 0.66));
  });

  test('75% swing pushes off-beats half a step late', () => {
    expect(swingOffset(1, 120, 0.75)).toBeCloseTo(0.5 * stepDuration(120));
  });

  test('stepTime combines grid and swing', () => {
    const t0 = 10;
    expect(stepTime(t0, 0, 120, 0.6)).toBeCloseTo(10);
    expect(stepTime(t0, 4, 120, 0.5)).toBeCloseTo(10.5);
    expect(stepTime(t0, 1, 120, 0.75)).toBeCloseTo(10.125 + 0.0625);
  });

  test('semitone playback rates', () => {
    expect(semitonesToRate(0)).toBe(1);
    expect(semitonesToRate(12)).toBeCloseTo(2);
    expect(semitonesToRate(-12)).toBeCloseTo(0.5);
    expect(semitonesToRate(7)).toBeCloseTo(1.4983, 3);
  });
});
