# Pocket Operator — PO-RN «knockoff»

A mobile groovebox inspired by the Teenage Engineering **Pocket Operator PO-33 K.O!**,
built with React Native + Expo. 16 sound slots, a 16-step sequencer, live punch-in
FX, and microphone sampling — a full pocket sampler in your pocket.

> Fan-made homage for personal use; not affiliated with Teenage Engineering.
> All artwork and sounds are original.

## Features

- **16 sound slots** — slots 1–8 are *melodic* (one sample played chromatically
  across the 16 pads), slots 9–16 are *drum kits* (the slot's sample is chopped
  into 16 slices, one per pad), exactly like the PO-33.
- **16-step sequencer, 16 patterns** — step-write while stopped, live-record
  (quantized) while playing, pattern chaining, adjustable tempo and swing.
- **Parameter locks** — knob movements while live-recording are written to the
  current step (pitch and volume per note).
- **16 punch-in FX** — loops (16/12/4/2 steps), unison high/low, octave up/down,
  stutter 4 & triplet stutter, scratch ×2, 6/8 quantize, low-pass and high-pass
  sweeps, FX off.
- **Microphone sampling** — hold-to-record into any slot with a PO-33-style
  **40-second total sample memory**. Melodic slots capture a playable note;
  drum slots are auto-chopped into 16 slices.
- **Factory kit included** — 8 synthesized instruments and 8 sliced drum kits,
  generated offline by `scripts/generate_samples.mjs` (no licensed audio).
- **LCD-style display** — tempo/pattern/sound readouts, a 16-step position bar,
  and a tiny boxer who throws punches on the beat.

## How to play

| Control | Action |
| --- | --- |
| **▶ PLAY** | Start/stop the sequencer |
| **WRITE** (stopped) | Pads become the 16 steps — tap to place/remove the active sound |
| **WRITE** or **● REC** (playing) | Live-record pad presses, quantized to the nearest step |
| hold **SOUND** + pad | Select one of the 16 sound slots |
| hold **PATTERN** + pad | Select pattern (stopped) / chain patterns (playing) |
| hold **FX** + pad | Punch-in effect while the pad is held |
| **BPM** tap | Cycle tempo presets (80/100/120/140/160) |
| hold **BPM** + knobs | Knob A = tempo, knob B = swing |
| hold **BPM** + pad | Quick tempo jump (60–210) |
| **● REC** (stopped) | Sample from the microphone into the active slot |
| **Knob A / B** | Active sound pitch / volume (writes param locks while live-recording) |
| **CLEAR** | Erase the active pattern |

Pads audition the active sound at any time: melodic slots play pads as chromatic
pitches (pad 4 is the root), drum slots play pads as slices.

## Tech stack

- **Expo SDK 57 / React Native 0.86** (TypeScript, strict)
- **[react-native-audio-api](https://github.com/software-mansion/react-native-audio-api)** —
  Web Audio API implementation with sample-accurate scheduling; used for
  playback, the punch-FX filter chain, and raw-PCM mic capture
- **zustand** for state, **react-native-svg** for the LCD and knobs
- Lookahead scheduler (the classic ["tale of two clocks"](https://web.dev/articles/audio-scheduling)
  pattern): a 25 ms JS tick schedules every step falling in the next 120 ms on
  the audio clock, so timing is immune to JS jitter

```
src/
  engine/      pure TS sequencer core (unit-tested)
    types.ts      data model: patterns, steps, notes, slots, punch FX
    timing.ts     step durations, swing, semitone→rate math
    punchFx.ts    FX behaviors: step remapping, retriggers, note transforms
    store.ts      zustand store: patterns, transport, chaining, param locks
    scheduler.ts  lookahead scheduler (audio-engine-agnostic, testable)
  audio/       react-native-audio-api playback + sampling engine
  ui/          LCD screen, knobs, pads, transport, sampling overlay
  controller.ts  PO-33 interaction rules wiring UI → store/engine
scripts/
  generate_samples.mjs  synthesizes the factory kit (npm run generate-samples)
```

## Running it

`react-native-audio-api` is a native module, so the app needs a development
build (it will **not** run inside Expo Go):

```bash
npm install

# local native build (requires Android SDK / Xcode)
npx expo run:android
npx expo run:ios

# or a cloud dev build
npx eas build --profile development --platform android
```

Microphone permission is requested the first time you sample.

## Development

```bash
npm run typecheck          # strict tsc
npm test                   # jest: timing, punch FX, sequencer store
npm run generate-samples   # regenerate assets/samples/*.wav
```
