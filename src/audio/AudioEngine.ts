import {
  AudioBuffer,
  AudioContext,
  AudioManager,
  AudioRecorder,
  BiquadFilterNode,
  GainNode,
} from 'react-native-audio-api';
import { FilterMode } from '../engine/punchFx';
import { usePoStore } from '../engine/store';
import { semitonesToRate } from '../engine/timing';
import { Note, NUM_SLICES, padToSemitones, slotKind } from '../engine/types';
import { FACTORY_SAMPLES } from './factorySamples';

/** Total user sampling memory, PO-33 style: 40 seconds. */
export const SAMPLE_MEMORY_S = 40;
/** Longest single recording take. */
export const MAX_TAKE_S = 16;

interface Slot {
  buffer: AudioBuffer | null;
  /** Seconds of user memory this slot consumes (0 for factory samples). */
  userSeconds: number;
}

/**
 * Playback + sampling engine on top of react-native-audio-api.
 *
 * Graph: note source -> note gain -> punch filter (biquad) -> master -> out.
 * Melodic slots (0-7) repitch one sample chromatically; drum slots (8-15)
 * play one of 16 equal slices of their sample.
 */
export class AudioEngine {
  private ctx: AudioContext;
  private master: GainNode;
  private punchFilter: BiquadFilterNode;
  private slots: Slot[] = Array.from({ length: 16 }, () => ({ buffer: null, userSeconds: 0 }));
  private recorder: AudioRecorder | null = null;
  private recChunks: Float32Array[] = [];
  private recSampleRate = 44100;
  private recStartedAt = 0;
  ready = false;

  constructor() {
    AudioManager.setAudioSessionOptions({
      iosCategory: 'playAndRecord',
      iosMode: 'default',
      iosOptions: ['defaultToSpeaker', 'allowBluetoothA2DP'],
    });
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.9;
    this.punchFilter = this.ctx.createBiquadFilter();
    this.setFilterMode('off');
    this.punchFilter.connect(this.master);
    this.master.connect(this.ctx.destination);
  }

  now(): number {
    return this.ctx.currentTime;
  }

  async loadFactorySamples(): Promise<void> {
    await Promise.all(
      FACTORY_SAMPLES.map(async (mod, i) => {
        const buffer = await this.ctx.decodeAudioData(mod);
        this.slots[i] = { buffer, userSeconds: 0 };
      })
    );
    this.ready = true;
  }

  async resume(): Promise<void> {
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  /** Seconds of the 40 s user-sample memory still free. */
  freeMemorySeconds(): number {
    const used = this.slots.reduce((acc, s) => acc + s.userSeconds, 0);
    return Math.max(0, SAMPLE_MEMORY_S - used);
  }

  slotDuration(sound: number): number {
    return this.slots[sound].buffer?.duration ?? 0;
  }

  /**
   * Play a note through the punch-FX chain.
   * @param when audio-clock time; pass 0 / now() for immediate.
   * @param extraPitch additional semitones (scratch FX, live knob).
   */
  playNote(note: Note, when: number, extraPitch = 0): void {
    const slot = this.slots[note.sound];
    if (!slot.buffer) return;
    const { slotParams } = usePoStore.getState();
    const params = slotParams[note.sound];

    const source = this.ctx.createBufferSource();
    source.buffer = slot.buffer;

    const gain = this.ctx.createGain();
    gain.gain.value = Math.max(0, Math.min(1.2, note.volume));
    source.connect(gain);
    gain.connect(this.punchFilter);

    const dur = slot.buffer.duration;
    const trimStart = params.trimStart * dur;
    const trimmedDur = Math.max(0.01, (params.trimEnd - params.trimStart) * dur);

    if (slotKind(note.sound) === 'melodic') {
      const semis = padToSemitones(note.pad) + note.pitch + params.pitch + extraPitch;
      source.playbackRate.value = semitonesToRate(semis);
      source.start(when, trimStart, trimmedDur);
    } else {
      const sliceDur = trimmedDur / NUM_SLICES;
      const offset = trimStart + note.pad * sliceDur;
      const semis = note.pitch + params.pitch + extraPitch;
      source.playbackRate.value = semitonesToRate(semis);
      source.start(when, offset, sliceDur);
    }
  }

  /** Audition a pad immediately (UI pad press). */
  auditionPad(sound: number, pad: number): void {
    const { slotParams } = usePoStore.getState();
    const p = slotParams[sound];
    this.playNote({ sound, pad, volume: p.volume, pitch: 0 }, this.ctx.currentTime);
  }

  setFilterMode(mode: FilterMode): void {
    const t = this.ctx.currentTime;
    if (mode === 'lowpass') {
      this.punchFilter.type = 'lowpass';
      this.punchFilter.Q.setValueAtTime(4, t);
      this.punchFilter.frequency.setValueAtTime(2000, t);
      this.punchFilter.frequency.exponentialRampToValueAtTime(350, t + 0.4);
    } else if (mode === 'highpass') {
      this.punchFilter.type = 'highpass';
      this.punchFilter.Q.setValueAtTime(4, t);
      this.punchFilter.frequency.setValueAtTime(300, t);
      this.punchFilter.frequency.exponentialRampToValueAtTime(1800, t + 0.4);
    } else {
      this.punchFilter.type = 'lowpass';
      this.punchFilter.Q.setValueAtTime(0.5, t);
      this.punchFilter.frequency.setValueAtTime(18000, t);
    }
  }

  // -------------------------------------------------------------------------
  // Mic sampling
  // -------------------------------------------------------------------------

  async requestMicPermission(): Promise<boolean> {
    const status = await AudioManager.requestRecordingPermissions();
    return status === 'Granted';
  }

  /** Max seconds the next take may last (memory budget). */
  maxTakeSeconds(): number {
    return Math.min(MAX_TAKE_S, this.freeMemorySeconds());
  }

  startSampling(): void {
    this.recChunks = [];
    this.recSampleRate = this.ctx.sampleRate;
    this.recorder = new AudioRecorder();
    this.recorder.onAudioReady(
      { sampleRate: this.ctx.sampleRate, bufferLength: 2048, channelCount: 1 },
      (event) => {
        const data = event.buffer.getChannelData(0);
        // Copy: the event buffer may be reused by the native side.
        this.recChunks.push(new Float32Array(data));
      }
    );
    this.recStartedAt = Date.now();
    void this.recorder.start();
  }

  recordingSeconds(): number {
    if (!this.recorder) return 0;
    return (Date.now() - this.recStartedAt) / 1000;
  }

  /**
   * Stop the mic and commit the take to `slot`. Returns the recorded length
   * in seconds, or 0 if nothing usable was captured.
   */
  async stopSampling(slot: number): Promise<number> {
    const rec = this.recorder;
    this.recorder = null;
    if (!rec) return 0;
    await rec.stop();
    rec.clearOnAudioReady();

    const maxSamples = Math.floor(this.maxTakeSeconds() * this.recSampleRate);
    let total = this.recChunks.reduce((acc, c) => acc + c.length, 0);
    total = Math.min(total, maxSamples);
    if (total < this.recSampleRate * 0.05) return 0; // < 50 ms: discard

    const buffer = this.ctx.createBuffer(1, total, this.recSampleRate);
    const merged = new Float32Array(total);
    let offset = 0;
    for (const chunk of this.recChunks) {
      if (offset >= total) break;
      const n = Math.min(chunk.length, total - offset);
      merged.set(chunk.subarray(0, n), offset);
      offset += n;
    }
    buffer.copyToChannel(merged, 0);

    const seconds = total / this.recSampleRate;
    this.slots[slot] = { buffer, userSeconds: seconds };
    usePoStore.getState().adjustSlotParam(slot, { trimStart: 0, trimEnd: 1 });
    this.recChunks = [];
    return seconds;
  }

  cancelSampling(): void {
    const rec = this.recorder;
    this.recorder = null;
    this.recChunks = [];
    if (rec) {
      void rec.stop();
      rec.clearOnAudioReady();
    }
  }
}
