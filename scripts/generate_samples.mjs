#!/usr/bin/env node
/**
 * Synthesizes the bundled factory sample kit for the app.
 *
 * Melodic slots (1-8): single-note instrument samples, played chromatically
 * across the 16 pads at runtime.
 *
 * Drum slots (9-16): "sliced kits" — one WAV containing 16 equal-length
 * slices, one drum hit per slice, exactly like sampling a drum kit into a
 * PO-33 drum slot. Pad N plays slice N.
 *
 * Output: assets/samples/*.wav (mono, 16-bit PCM, 44.1 kHz)
 *
 * Usage: node scripts/generate_samples.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100;
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'samples');
mkdirSync(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// WAV writing
// ---------------------------------------------------------------------------

function writeWav(name, samples) {
  const n = samples.length;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  const path = join(OUT_DIR, name);
  writeFileSync(path, buf);
  console.log(`wrote ${name} (${(buf.length / 1024).toFixed(0)} KB, ${(n / SR).toFixed(2)}s)`);
}

// ---------------------------------------------------------------------------
// DSP helpers
// ---------------------------------------------------------------------------

// Deterministic PRNG so the kit is reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seconds(t) {
  return Math.round(t * SR);
}

function envExp(i, decaySamples) {
  return Math.exp(-i / decaySamples);
}

// Simple one-pole lowpass, cutoff in Hz.
function onePoleLP(samples, cutoff) {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
  let y = 0;
  const out = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    y += a * (samples[i] - y);
    out[i] = y;
  }
  return out;
}

function onePoleHP(samples, cutoff) {
  const lp = onePoleLP(samples, cutoff);
  const out = new Float64Array(samples.length);
  for (let i = 0; i < samples.length; i++) out[i] = samples[i] - lp[i];
  return out;
}

function normalize(samples, peak = 0.92) {
  let max = 1e-9;
  for (const s of samples) max = Math.max(max, Math.abs(s));
  const g = peak / max;
  return samples.map((s) => s * g);
}

function fadeEdges(samples, ms = 3) {
  const n = seconds(ms / 1000);
  const out = Float64Array.from(samples);
  for (let i = 0; i < n && i < out.length; i++) {
    const g = i / n;
    out[i] *= g;
    out[out.length - 1 - i] *= g;
  }
  return out;
}

function finish(samples) {
  return Array.from(fadeEdges(normalize(samples)));
}

// ---------------------------------------------------------------------------
// Melodic instruments (all sampled at C3 = 130.81 Hz root)
// ---------------------------------------------------------------------------

const ROOT = 130.81;

function karplusStrong(freq, dur, damp = 0.996, brightness = 0.5, seed = 1) {
  const rnd = mulberry32(seed);
  const n = seconds(dur);
  const period = Math.round(SR / freq);
  const delay = new Float64Array(period);
  for (let i = 0; i < period; i++) delay[i] = rnd() * 2 - 1;
  const out = new Float64Array(n);
  let idx = 0;
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const cur = delay[idx];
    const next = damp * ((1 - brightness) * cur + brightness * 0.5 * (cur + prev));
    out[i] = cur;
    delay[idx] = next;
    prev = cur;
    idx = (idx + 1) % period;
  }
  return out;
}

function saw(phase) {
  return 2 * (phase - Math.floor(phase + 0.5));
}

function melodicBass() {
  // Deep saw bass with a closing filter.
  const dur = 1.2;
  const n = seconds(dur);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const p = ROOT * 0.5 * t;
    out[i] = (saw(p) * 0.7 + saw(p * 1.005) * 0.3) * envExp(i, seconds(0.5));
  }
  return finish(onePoleLP(out, 900));
}

function melodicPluck() {
  return finish(karplusStrong(ROOT, 1.4, 0.9965, 0.5, 42));
}

function melodicLead() {
  // Square lead with slight vibrato.
  const dur = 1.0;
  const n = seconds(dur);
  const out = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const vib = 1 + 0.006 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t * 3);
    phase += (ROOT * 2 * vib) / SR;
    const sq = Math.sign(Math.sin(2 * Math.PI * phase)) * 0.8;
    out[i] = sq * envExp(i, seconds(0.45));
  }
  return finish(onePoleLP(out, 3200));
}

function melodicChord() {
  // Minor 7th stab from detuned saws.
  const dur = 1.1;
  const n = seconds(dur);
  const out = new Float64Array(n);
  const ratios = [1, 1.1892, 1.4983, 1.7818]; // root, minor 3rd, 5th, minor 7th
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const r of ratios) {
      s += saw(ROOT * r * t) + 0.5 * saw(ROOT * r * 1.004 * t);
    }
    out[i] = (s / 6) * envExp(i, seconds(0.35));
  }
  return finish(onePoleLP(out, 2200));
}

function melodicBell() {
  // 2-op FM bell.
  const dur = 1.8;
  const n = seconds(dur);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const modEnv = envExp(i, seconds(0.5));
    const mod = Math.sin(2 * Math.PI * ROOT * 3.5 * t) * 4 * modEnv;
    out[i] = Math.sin(2 * Math.PI * ROOT * 2 * t + mod) * envExp(i, seconds(0.7));
  }
  return finish(out);
}

function melodicOrgan() {
  const dur = 1.2;
  const n = seconds(dur);
  const out = new Float64Array(n);
  const partials = [
    [1, 0.6],
    [2, 0.4],
    [3, 0.25],
    [4, 0.2],
    [6, 0.1],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const [h, a] of partials) s += a * Math.sin(2 * Math.PI * ROOT * h * t);
    const attack = Math.min(1, t / 0.01);
    const release = Math.min(1, (dur - t) / 0.15);
    out[i] = s * attack * release * 0.6;
  }
  return finish(out);
}

function melodicAcid() {
  // Saw with a resonant-ish sweeping filter feel (LP sweep + feedback sine).
  const dur = 1.0;
  const n = seconds(dur);
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    raw[i] = saw(ROOT * t) * envExp(i, seconds(0.55));
  }
  const out = new Float64Array(n);
  let y = 0;
  let y2 = 0;
  for (let i = 0; i < n; i++) {
    const cutoff = 300 + 2600 * envExp(i, seconds(0.22));
    const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR);
    const q = 1.15; // feedback for resonance
    y += a * (raw[i] - y + q * (y - y2));
    y2 += a * (y - y2);
    out[i] = y2 * 1.4;
  }
  return finish(out);
}

function melodicPad() {
  const dur = 2.2;
  const n = seconds(dur);
  const out = new Float64Array(n);
  const voices = [1, 1.003, 0.997, 2, 2.005];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const v of voices) s += saw(ROOT * v * t);
    const attack = Math.min(1, t / 0.4);
    const release = Math.min(1, (dur - t) / 0.8);
    out[i] = (s / voices.length) * attack * release;
  }
  return finish(onePoleLP(out, 1400));
}

// ---------------------------------------------------------------------------
// Drum hit synthesis
// ---------------------------------------------------------------------------

function kick({ pitch = 55, decay = 0.28, click = 0.5, punch = 3 }) {
  const n = seconds(0.35);
  const out = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const freq = pitch * (1 + punch * envExp(i, seconds(0.03)));
    phase += freq / SR;
    let s = Math.sin(2 * Math.PI * phase) * envExp(i, seconds(decay));
    if (i < seconds(0.004)) s += click * (1 - i / seconds(0.004)) * (mulberry32(i)() * 2 - 1);
    out[i] = s;
  }
  return out;
}

function snare({ tone = 190, noiseAmt = 0.8, decay = 0.16, seed = 7 }) {
  const rnd = mulberry32(seed);
  const n = seconds(0.3);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const body = Math.sin(2 * Math.PI * tone * t) * envExp(i, seconds(0.08));
    const noise = (rnd() * 2 - 1) * envExp(i, seconds(decay));
    out[i] = body * (1 - noiseAmt) + noise * noiseAmt;
  }
  return onePoleHP(out, 400);
}

function hat({ decay = 0.05, cutoff = 6000, seed = 11 }) {
  const rnd = mulberry32(seed);
  const n = seconds(Math.max(0.25, decay * 4));
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = (rnd() * 2 - 1) * envExp(i, seconds(decay));
  }
  return onePoleHP(out, cutoff);
}

function clap({ seed = 23, decay = 0.14 }) {
  const rnd = mulberry32(seed);
  const n = seconds(0.3);
  const out = new Float64Array(n);
  const bursts = [0, 0.012, 0.024, 0.038];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let e = 0;
    for (const b of bursts) {
      if (t >= b) e = Math.max(e, Math.exp(-(t - b) / (t < 0.05 ? 0.008 : decay)));
    }
    out[i] = (rnd() * 2 - 1) * e;
  }
  return onePoleHP(onePoleLP(out, 4500), 700);
}

function tom({ pitch = 120, decay = 0.25, seed = 5 }) {
  const rnd = mulberry32(seed);
  const n = seconds(0.35);
  const out = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const freq = pitch * (1 + 0.8 * envExp(i, seconds(0.05)));
    phase += freq / SR;
    out[i] =
      Math.sin(2 * Math.PI * phase) * envExp(i, seconds(decay)) +
      (rnd() * 2 - 1) * 0.08 * envExp(i, seconds(0.02));
  }
  return out;
}

function rim({ seed = 9 }) {
  const rnd = mulberry32(seed);
  const n = seconds(0.12);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] =
      Math.sin(2 * Math.PI * 830 * t) * envExp(i, seconds(0.012)) * 0.8 +
      Math.sin(2 * Math.PI * 1900 * t) * envExp(i, seconds(0.006)) * 0.5 +
      (rnd() * 2 - 1) * 0.15 * envExp(i, seconds(0.004));
  }
  return out;
}

function cowbell({ pitch = 540 }) {
  const n = seconds(0.3);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const s =
      Math.sign(Math.sin(2 * Math.PI * pitch * t)) * 0.5 +
      Math.sign(Math.sin(2 * Math.PI * pitch * 1.48 * t)) * 0.5;
    out[i] = s * envExp(i, seconds(0.09));
  }
  return onePoleLP(onePoleHP(out, 400), 5000);
}

function cymbal({ decay = 0.5, seed = 31 }) {
  const rnd = mulberry32(seed);
  const n = seconds(Math.min(0.35, decay * 1.5) + 0.1);
  const out = new Float64Array(n);
  const tones = [3113, 4231, 5533, 6817];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = (rnd() * 2 - 1) * 0.7;
    for (const f of tones) s += Math.sign(Math.sin(2 * Math.PI * f * t)) * 0.1;
    out[i] = s * envExp(i, seconds(decay));
  }
  return onePoleHP(out, 5000);
}

function zap({ from = 2200, to = 60, dur = 0.18 }) {
  const n = seconds(dur + 0.05);
  const out = new Float64Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const k = Math.min(1, t / dur);
    const freq = from * Math.pow(to / from, k);
    phase += freq / SR;
    out[i] = Math.sin(2 * Math.PI * phase) * envExp(i, seconds(dur * 0.8));
  }
  return out;
}

function blip({ pitch = 880, dur = 0.09 }) {
  const n = seconds(dur + 0.03);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = Math.sign(Math.sin(2 * Math.PI * pitch * t)) * envExp(i, seconds(dur / 2)) * 0.7;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Sliced drum kits: 16 hits, each in an equal slice.
// ---------------------------------------------------------------------------

const SLICE_DUR = 0.35;

function buildKit(hits) {
  const sliceLen = seconds(SLICE_DUR);
  const out = new Float64Array(sliceLen * 16);
  hits.forEach((hit, slot) => {
    const s = fadeEdges(normalize(hit, 0.9), 2);
    const base = slot * sliceLen;
    for (let i = 0; i < Math.min(s.length, sliceLen); i++) out[base + i] = s[i];
  });
  return Array.from(out);
}

function kitClassic(p = 0) {
  // p: variation parameter 0..1 used to derive sibling kits.
  const k = 1 + p * 0.4;
  return buildKit([
    kick({ pitch: 55 * k, decay: 0.3, click: 0.5 }),
    kick({ pitch: 48 * k, decay: 0.4, click: 0.2, punch: 2 }),
    snare({ tone: 190 * k, noiseAmt: 0.75, decay: 0.16 }),
    snare({ tone: 165 * k, noiseAmt: 0.85, decay: 0.22, seed: 17 }),
    clap({ seed: 23 }),
    rim({ seed: 9 }),
    hat({ decay: 0.04, cutoff: 6500 }),
    hat({ decay: 0.09, cutoff: 6000, seed: 13 }),
    hat({ decay: 0.28, cutoff: 5500, seed: 19 }),
    tom({ pitch: 170 * k, decay: 0.22 }),
    tom({ pitch: 120 * k, decay: 0.26, seed: 6 }),
    tom({ pitch: 85 * k, decay: 0.3, seed: 8 }),
    cowbell({ pitch: 540 * k }),
    cymbal({ decay: 0.45 }),
    zap({ from: 2200 * k, to: 60 }),
    blip({ pitch: 880 * k }),
  ]);
}

function kitElectro(p = 0) {
  const k = 1 + p * 0.3;
  return buildKit([
    kick({ pitch: 45 * k, decay: 0.5, click: 0.1, punch: 1.5 }),
    kick({ pitch: 60 * k, decay: 0.18, click: 0.8, punch: 5 }),
    snare({ tone: 240 * k, noiseAmt: 0.6, decay: 0.12, seed: 27 }),
    clap({ seed: 41, decay: 0.2 }),
    rim({ seed: 33 }),
    zap({ from: 900 * k, to: 200, dur: 0.08 }),
    hat({ decay: 0.03, cutoff: 8000, seed: 37 }),
    hat({ decay: 0.07, cutoff: 7500, seed: 43 }),
    hat({ decay: 0.35, cutoff: 7000, seed: 47 }),
    tom({ pitch: 200 * k, decay: 0.15, seed: 51 }),
    tom({ pitch: 140 * k, decay: 0.2, seed: 53 }),
    zap({ from: 3200 * k, to: 40, dur: 0.3 }),
    cowbell({ pitch: 620 * k }),
    cymbal({ decay: 0.6, seed: 57 }),
    blip({ pitch: 1320 * k, dur: 0.05 }),
    blip({ pitch: 440 * k, dur: 0.14 }),
  ]);
}

function kitPercussion(p = 0) {
  const k = 1 + p * 0.5;
  return buildKit([
    tom({ pitch: 220 * k, decay: 0.12, seed: 61 }),
    tom({ pitch: 180 * k, decay: 0.14, seed: 63 }),
    tom({ pitch: 150 * k, decay: 0.18, seed: 67 }),
    tom({ pitch: 110 * k, decay: 0.22, seed: 71 }),
    rim({ seed: 73 }),
    rim({ seed: 79 }),
    cowbell({ pitch: 480 * k }),
    cowbell({ pitch: 700 * k }),
    clap({ seed: 83, decay: 0.1 }),
    hat({ decay: 0.05, cutoff: 9000, seed: 89 }),
    hat({ decay: 0.15, cutoff: 4500, seed: 97 }),
    blip({ pitch: 1760 * k, dur: 0.04 }),
    zap({ from: 600 * k, to: 300, dur: 0.06 }),
    kick({ pitch: 70 * k, decay: 0.15, click: 0.3 }),
    snare({ tone: 300 * k, noiseAmt: 0.5, decay: 0.09, seed: 101 }),
    cymbal({ decay: 0.3, seed: 103 }),
  ]);
}

function kitGlitch(p = 0) {
  const k = 1 + p * 0.6;
  return buildKit([
    zap({ from: 4000 * k, to: 30, dur: 0.25 }),
    zap({ from: 100 * k, to: 3000, dur: 0.12 }),
    blip({ pitch: 660 * k, dur: 0.03 }),
    blip({ pitch: 990 * k, dur: 0.03 }),
    blip({ pitch: 1485 * k, dur: 0.03 }),
    blip({ pitch: 2227 * k, dur: 0.03 }),
    hat({ decay: 0.02, cutoff: 10000, seed: 107 }),
    snare({ tone: 400 * k, noiseAmt: 0.95, decay: 0.05, seed: 109 }),
    kick({ pitch: 38 * k, decay: 0.6, click: 0, punch: 1 }),
    zap({ from: 1500 * k, to: 1500, dur: 0.05 }),
    rim({ seed: 113 }),
    cymbal({ decay: 0.2, seed: 127 }),
    zap({ from: 250 * k, to: 2500, dur: 0.3 }),
    blip({ pitch: 550 * k, dur: 0.2 }),
    clap({ seed: 131, decay: 0.05 }),
    kick({ pitch: 90 * k, decay: 0.1, click: 1 }),
  ]);
}

// ---------------------------------------------------------------------------
// Generate everything
// ---------------------------------------------------------------------------

writeWav('melodic_01_bass.wav', melodicBass());
writeWav('melodic_02_pluck.wav', melodicPluck());
writeWav('melodic_03_lead.wav', melodicLead());
writeWav('melodic_04_chord.wav', melodicChord());
writeWav('melodic_05_bell.wav', melodicBell());
writeWav('melodic_06_organ.wav', melodicOrgan());
writeWav('melodic_07_acid.wav', melodicAcid());
writeWav('melodic_08_pad.wav', melodicPad());

writeWav('kit_09_classic.wav', kitClassic(0));
writeWav('kit_10_electro.wav', kitElectro(0));
writeWav('kit_11_percussion.wav', kitPercussion(0));
writeWav('kit_12_glitch.wav', kitGlitch(0));
writeWav('kit_13_classic_alt.wav', kitClassic(0.7));
writeWav('kit_14_electro_alt.wav', kitElectro(0.8));
writeWav('kit_15_percussion_alt.wav', kitPercussion(0.9));
writeWav('kit_16_glitch_alt.wav', kitGlitch(1));

console.log('done.');
