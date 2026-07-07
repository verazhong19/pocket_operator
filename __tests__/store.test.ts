import { quantizeLiveStep, usePoStore } from '../src/engine/store';
import { makeEmptyPattern } from '../src/engine/types';

const initial = usePoStore.getState();

beforeEach(() => {
  usePoStore.setState({
    ...initial,
    patterns: Array.from({ length: 16 }, makeEmptyPattern),
    slotParams: initial.slotParams.map((p) => ({ ...p })),
    activePattern: 0,
    activeSound: 8,
    chain: [],
    lastPad: Array.from({ length: 16 }, () => 0),
    bpm: 120,
    swing: 0.5,
    writeMode: false,
    transport: 'stopped',
  });
});

describe('sequencer store', () => {
  test('toggleStep places and removes the active sound', () => {
    const s = usePoStore.getState();
    s.setLastPad(8, 5);
    s.toggleStep(3);
    let notes = usePoStore.getState().patterns[0].steps[3];
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ sound: 8, pad: 5 });

    usePoStore.getState().toggleStep(3);
    notes = usePoStore.getState().patterns[0].steps[3];
    expect(notes).toHaveLength(0);
  });

  test('different sounds coexist on one step', () => {
    const s = usePoStore.getState();
    s.toggleStep(0);
    s.selectSound(2);
    usePoStore.getState().toggleStep(0);
    const notes = usePoStore.getState().patterns[0].steps[0];
    expect(notes.map((n) => n.sound).sort()).toEqual([2, 8]);
  });

  test('addLiveNote replaces a duplicate sound+pad instead of stacking', () => {
    const s = usePoStore.getState();
    const note = { sound: 8, pad: 2, volume: 0.8, pitch: 0 };
    s.addLiveNote(7, note);
    usePoStore.getState().addLiveNote(7, { ...note, volume: 0.4 });
    const notes = usePoStore.getState().patterns[0].steps[7];
    expect(notes).toHaveLength(1);
    expect(notes[0].volume).toBe(0.4);
  });

  test('pattern chain queues and consumes in order', () => {
    const s = usePoStore.getState();
    s.queuePattern(4);
    usePoStore.getState().queuePattern(9);
    usePoStore.getState().consumeChain();
    expect(usePoStore.getState().activePattern).toBe(4);
    usePoStore.getState().consumeChain();
    expect(usePoStore.getState().activePattern).toBe(9);
    // Empty chain keeps looping the current pattern.
    usePoStore.getState().consumeChain();
    expect(usePoStore.getState().activePattern).toBe(9);
  });

  test('writeKnobLock updates only the target sound on the step', () => {
    const s = usePoStore.getState();
    s.addLiveNote(2, { sound: 8, pad: 0, volume: 0.8, pitch: 0 });
    usePoStore.getState().addLiveNote(2, { sound: 3, pad: 0, volume: 0.8, pitch: 0 });
    usePoStore.getState().writeKnobLock(2, 8, { pitch: 7 });
    const notes = usePoStore.getState().patterns[0].steps[2];
    expect(notes.find((n) => n.sound === 8)?.pitch).toBe(7);
    expect(notes.find((n) => n.sound === 3)?.pitch).toBe(0);
  });

  test('bpm and swing are clamped', () => {
    usePoStore.getState().setBpm(1000);
    expect(usePoStore.getState().bpm).toBe(300);
    usePoStore.getState().setSwing(0.9);
    expect(usePoStore.getState().swing).toBe(0.75);
  });

  test('stopping the transport resets step and FX', () => {
    usePoStore.getState().setActiveFx(3);
    usePoStore.getState().setCurrentStep(9);
    usePoStore.getState().setTransport('stopped');
    const s = usePoStore.getState();
    expect(s.currentStep).toBe(0);
    expect(s.activeFx).toBeNull();
  });

  test('copyPattern deep-copies notes', () => {
    const s = usePoStore.getState();
    s.toggleStep(0);
    usePoStore.getState().copyPattern(0, 1);
    usePoStore.getState().selectPattern(1);
    usePoStore.getState().toggleStep(0); // remove in copy
    expect(usePoStore.getState().patterns[0].steps[0]).toHaveLength(1);
    expect(usePoStore.getState().patterns[1].steps[0]).toHaveLength(0);
  });

  test('live hits quantize to the nearest step', () => {
    expect(quantizeLiveStep(4, 0.2)).toBe(4);
    expect(quantizeLiveStep(4, 0.8)).toBe(5);
    expect(quantizeLiveStep(15, 0.9)).toBe(0);
  });
});
