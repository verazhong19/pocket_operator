import {
  engageFx,
  filterMode,
  FX_OFF,
  fxSwingOverride,
  remapStep,
  retriggerCount,
  transformNotes,
} from '../src/engine/punchFx';
import { Note, PunchFx } from '../src/engine/types';

const note = (over: Partial<Note> = {}): Note => ({ sound: 0, pad: 3, volume: 0.8, pitch: 0, ...over });

describe('punch FX', () => {
  test('no FX passes steps through', () => {
    expect(remapStep(FX_OFF, 0)).toBe(0);
    expect(remapStep(FX_OFF, 21)).toBe(5);
  });

  test('the Off pad clears the effect', () => {
    expect(engageFx(PunchFx.Off, 7)).toEqual(FX_OFF);
  });

  test('loop 4 freezes a 4-step window from the engage point', () => {
    const fx = engageFx(PunchFx.Loop4, 20); // engaged at pattern step 4
    expect(remapStep(fx, 20)).toBe(4);
    expect(remapStep(fx, 21)).toBe(5);
    expect(remapStep(fx, 23)).toBe(7);
    expect(remapStep(fx, 24)).toBe(4); // wraps back
    expect(remapStep(fx, 27)).toBe(7);
  });

  test('loop 2 alternates two steps', () => {
    const fx = engageFx(PunchFx.Loop2, 10);
    expect(remapStep(fx, 10)).toBe(10);
    expect(remapStep(fx, 11)).toBe(11);
    expect(remapStep(fx, 12)).toBe(10);
  });

  test('loop 12 wraps within the 16-step pattern', () => {
    const fx = engageFx(PunchFx.Loop12, 8);
    expect(remapStep(fx, 8 + 11)).toBe((8 + 11) % 16);
    expect(remapStep(fx, 8 + 12)).toBe(8);
  });

  test('stutters hold one step and retrigger', () => {
    const fx4 = engageFx(PunchFx.Stutter4, 33);
    expect(remapStep(fx4, 37)).toBe(1);
    expect(retriggerCount(fx4)).toBe(2);
    expect(retriggerCount(engageFx(PunchFx.Stutter3, 0))).toBe(3);
    expect(retriggerCount(FX_OFF)).toBe(1);
  });

  test('octave FX shift pitch, unison adds voices', () => {
    const notes = [note()];
    expect(transformNotes(engageFx(PunchFx.OctaveUp, 0), notes)[0].pitch).toBe(12);
    expect(transformNotes(engageFx(PunchFx.OctaveDown, 0), notes)[0].pitch).toBe(-12);
    expect(transformNotes(engageFx(PunchFx.Unison, 0), notes)).toHaveLength(3);
    const low = transformNotes(engageFx(PunchFx.UnisonLow, 0), notes);
    expect(low[2].pitch).toBe(-12);
    expect(transformNotes(FX_OFF, notes)).toEqual(notes);
  });

  test('6/8 quantize overrides swing, filters map to modes', () => {
    expect(fxSwingOverride(engageFx(PunchFx.Quantize68, 0))).toBeCloseTo(0.667);
    expect(fxSwingOverride(FX_OFF)).toBeNull();
    expect(filterMode(engageFx(PunchFx.FilterDown, 0))).toBe('lowpass');
    expect(filterMode(engageFx(PunchFx.FilterUp, 0))).toBe('highpass');
    expect(filterMode(FX_OFF)).toBe('off');
  });
});
