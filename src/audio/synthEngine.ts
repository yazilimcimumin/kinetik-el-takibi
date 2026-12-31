/** Stüdyo Kalitesinde Web Audio API Sentezleyici Motoru (Tel + Ritim + Parçacık) */
import { NOTE_COLORS, NOTE_NAMES, SCALES } from '../config';
import type { DrumKind, InstrumentId, ScaleId } from '../types';

export interface QuantizedPitch {
  midi: number;
  freq: number;
  noteName: string;
  color: string;
}

export interface SynthEventListeners {
  onNote?: (freq: number, midi: number, velocity: number, panX: number) => void;
  onDrum?: (kind: DrumKind, velocity: number, panX: number) => void;
}

export class SynthEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterFilter: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbInput: GainNode | null = null;
  private delayInput: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private mediaDestination: MediaStreamAudioDestinationNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private frequencyData: Uint8Array<ArrayBuffer> = new Uint8Array(new ArrayBuffer(64));

  private instrument: InstrumentId = 'harp';
  private scale: ScaleId = 'hijaz';
  private muted = false;
  private chordEngine = false;
  private lastTuneTickMs = 0;
  private lastChimeMs = 0;
  private listeners: SynthEventListeners = {};

  async ensureUnlocked(): Promise<void> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.ctx = ctx;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 16;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.14;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.muted ? 0 : 0.76;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      this.frequencyData = new Uint8Array(
        new ArrayBuffer(analyser.frequencyBinCount),
      );

      // Stereo convolution hall reverb
      const convolver = ctx.createConvolver();
      convolver.buffer = this.createReverbImpulse(ctx, 2.1, 2.7);
      const reverbInput = ctx.createGain();
      reverbInput.gain.value = 0.34;
      reverbInput.connect(convolver);
      convolver.connect(compressor);

      // Stereo feedback delay
      const delayInput = ctx.createGain();
      delayInput.gain.value = 0.22;
      const delayNode = ctx.createDelay(1.0);
      delayNode.delayTime.value = 0.26;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2200;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.35;

      delayInput.connect(delayNode);
      delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      delayFilter.connect(compressor);

      const masterFilter = ctx.createBiquadFilter();
      masterFilter.type = 'lowpass';
      masterFilter.frequency.value = 14000;
      masterFilter.Q.value = 1.2;

      const mediaDestination = ctx.createMediaStreamDestination();

      compressor.connect(masterFilter);
      masterFilter.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);
      masterGain.connect(mediaDestination);

      // Bir kez oluşturulan beyaz gürültü tamponu (davullar için sıfır gecikme)
      const noiseLen = Math.floor(ctx.sampleRate * 0.4);
      const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.compressor = compressor;
      this.masterFilter = masterFilter;
      this.masterGain = masterGain;
      this.reverbInput = reverbInput;
      this.delayInput = delayInput;
      this.analyser = analyser;
      this.mediaDestination = mediaDestination;
      this.noiseBuffer = noiseBuf;
    }

    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Tarayıcı otomatik oynatma engeli
      }
    }
  }

  private createReverbImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const impulse = ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const envelope = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * envelope;
      }
    }
    return impulse;
  }

  setInstrument(instrument: InstrumentId): void {
    this.instrument = instrument;
  }

  setScale(scale: ScaleId): void {
    this.scale = scale;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.76,
        this.ctx.currentTime,
        0.02,
      );
    }
  }

  getScale(): ScaleId {
    return this.scale;
  }

  getInstrument(): InstrumentId {
    return this.instrument;
  }

  quantizeLengthToPitch(lengthPx: number, referenceMaxPx: number): QuantizedPitch {
    const scaleDef = SCALES[this.scale];
    const minLen = 80;
    const maxLen = Math.max(300, referenceMaxPx * 0.72);
    const clamped = Math.min(maxLen, Math.max(minLen, lengthPx));
    const normalizedShortness = 1 - (clamped - minLen) / (maxLen - minLen);

    const steps: number[] = [];
    for (let oct = 0; oct < 3; oct++) {
      for (const interval of scaleDef.intervals) {
        steps.push(scaleDef.rootMidi + oct * 12 + interval);
      }
    }
    steps.push(scaleDef.rootMidi + 36);

    const idx = Math.min(
      steps.length - 1,
      Math.max(0, Math.round(normalizedShortness * (steps.length - 1))),
    );
    const midi = steps[idx];
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const octave = Math.floor(midi / 12) - 1;
    const noteName = `${NOTE_NAMES[midi % 12]}${octave}`;
    const color = NOTE_COLORS[idx % NOTE_COLORS.length];

    return { midi, freq, noteName, color };
  }

  setChordEngine(enabled: boolean): void {
    this.chordEngine = enabled;
  }

  setEventListeners(listeners: SynthEventListeners): void {
    this.listeners = listeners;
  }

  /** Video kaydedici için canlı ses akışını döndür */
  getAudioStream(): MediaStream | null {
    return this.mediaDestination?.stream ?? null;
  }

  /** İkinci el yüksekliği ile canlı filtre kesim frekansı + reverb kuyruğu modülasyonu (0..1) */
  setModulation(normalized01: number): number {
    const clamped = Math.max(0, Math.min(1, normalized01));
    // Üstel eğri: insan kulağına doğal gelen frekans tepkisi (220 Hz -> 14000 Hz)
    const cutoffHz = 220 * Math.pow(14000 / 220, clamped);
    if (this.ctx && this.masterFilter) {
      this.masterFilter.frequency.setTargetAtTime(cutoffHz, this.ctx.currentTime, 0.03);
    }
    if (this.ctx && this.reverbInput) {
      const rev = 0.16 + (1 - clamped) * 0.56;
      this.reverbInput.gain.setTargetAtTime(rev, this.ctx.currentTime, 0.05);
    }
    return cutoffHz;
  }

  resetModulation(): void {
    if (this.ctx && this.masterFilter) {
      this.masterFilter.frequency.setTargetAtTime(14000, this.ctx.currentTime, 0.08);
    }
    if (this.ctx && this.reverbInput) {
      this.reverbInput.gain.setTargetAtTime(0.34, this.ctx.currentTime, 0.08);
    }
  }

  /** Tel / melodik nota çal (opsiyonel fromLoop ile sonsuz kayıt döngüsünü önler) */
  playPluck(freq: number, velocity: number, panX: number, fromLoop = false): void {
    const approxMidi = Math.round(69 + 12 * Math.log2(Math.max(20, freq) / 440));
    if (!fromLoop) {
      this.listeners.onNote?.(freq, approxMidi, velocity, panX);
    }

    if (this.muted) return;
    if (!this.ctx || !this.compressor || !this.reverbInput || !this.delayInput) {
      void this.ensureUnlocked();
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.triggerSingleVoice(freq, velocity, panX, 0);

    // Beta: Akor Motoru (gama uygun 5'li ve oktav mikro-strum armonileri)
    if (this.chordEngine && !fromLoop) {
      const scaleDef = SCALES[this.scale];
      const thirdInterval = scaleDef.intervals[2] ?? 4;
      const fifthInterval = scaleDef.intervals[4] ?? 7;
      const harm1 = freq * Math.pow(2, thirdInterval / 12);
      const harm2 = freq * Math.pow(2, fifthInterval / 12);
      this.triggerSingleVoice(harm1, velocity * 0.45, Math.max(0.05, panX - 0.08), 0.03);
      this.triggerSingleVoice(harm2, velocity * 0.4, Math.min(0.95, panX + 0.08), 0.062);
    }
  }

  private triggerSingleVoice(
    freq: number,
    velocity: number,
    panX: number,
    delayOffsetSec: number,
  ): void {
    if (!this.ctx || !this.compressor || !this.reverbInput || !this.delayInput) return;
    const now = this.ctx.currentTime + delayOffsetSec;
    const vel = Math.min(1, Math.max(0.14, velocity));

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, (panX - 0.5) * 1.7));

    const voiceGain = this.ctx.createGain();
    panner.connect(this.compressor);
    panner.connect(this.reverbInput);
    panner.connect(this.delayInput);
    voiceGain.connect(panner);

    if (this.instrument === 'harp') {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 1.4;
      filter.frequency.setValueAtTime(540 + vel * 4800, now);
      filter.frequency.exponentialRampToValueAtTime(240 + freq * 1.5, now + 1.3);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2, now);
      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.12 + vel * 0.24, now);
      overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc1.connect(filter);
      osc2.connect(overtoneGain);
      overtoneGain.connect(filter);
      filter.connect(voiceGain);

      const decayTime = 1.05 + vel * 1.6;
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.006);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + decayTime);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + decayTime + 0.04);
      osc2.stop(now + 0.45);
    } else if (this.instrument === 'glass') {
      const carrier = this.ctx.createOscillator();
      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, now);

      const modulator = this.ctx.createOscillator();
      modulator.type = 'sine';
      modulator.frequency.setValueAtTime(freq * 3.001, now);
      const modGain = this.ctx.createGain();
      modGain.gain.setValueAtTime(freq * (0.4 + vel * 1.8), now);
      modGain.gain.exponentialRampToValueAtTime(0.1, now + 0.35 + vel * 0.4);

      modulator.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(voiceGain);

      const decayTime = 1.3 + vel * 1.8;
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.24 * vel, now + 0.004);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + decayTime);

      carrier.start(now);
      modulator.start(now);
      carrier.stop(now + decayTime + 0.04);
      modulator.stop(now + 0.85);
    } else if (this.instrument === 'analog') {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(280 + vel * 3600, now);
      filter.frequency.exponentialRampToValueAtTime(190 + freq, now + 0.72 + vel * 0.7);

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, now);
      osc1.detune.value = -7;

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq, now);
      osc2.detune.value = 7;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(voiceGain);

      const decayTime = 0.85 + vel * 1.35;
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.16 * vel, now + 0.02);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + decayTime);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + decayTime + 0.04);
      osc2.stop(now + decayTime + 0.04);
    } else {
      const bassFreq = freq > 260 ? freq * 0.5 : freq;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(160 + vel * 1100, now);
      filter.frequency.exponentialRampToValueAtTime(95, now + 0.6);

      const sub = this.ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(bassFreq * 0.5, now);

      const body = this.ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.setValueAtTime(bassFreq, now);

      sub.connect(filter);
      body.connect(filter);
      filter.connect(voiceGain);

      const decayTime = 0.68 + vel * 1.1;
      voiceGain.gain.setValueAtTime(0.0001, now);
      voiceGain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.008);
      voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + decayTime);

      sub.start(now);
      body.start(now);
      sub.stop(now + decayTime + 0.04);
      body.stop(now + decayTime + 0.04);
    }
  }

  /** Ritim Modu: Prosedürel TR-808 / 909 / FM Perküsyon */
  playDrum(kind: DrumKind, velocity: number, panX: number, fromLoop = false): void {
    if (!fromLoop) {
      this.listeners.onDrum?.(kind, velocity, panX);
    }
    if (this.muted) return;
    if (!this.ctx || !this.compressor || !this.reverbInput) {
      void this.ensureUnlocked();
      return;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    const vel = Math.min(1, Math.max(0.22, velocity));
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.8, Math.min(0.8, (panX - 0.5) * 1.5));
    panner.connect(this.compressor);

    if (kind === 'kick' || kind === 'sub') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const startF = kind === 'kick' ? 155 : 105;
      const endF = kind === 'kick' ? 42 : 34;
      const dur = kind === 'kick' ? 0.34 : 0.68;

      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(endF, now + (kind === 'kick' ? 0.11 : 0.22));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime((kind === 'kick' ? 0.85 : 0.62) * vel, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(gain);
      gain.connect(panner);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    } else if (kind === 'snare' || kind === 'clap') {
      if (this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = kind === 'snare' ? 1800 : 1250;
        filter.Q.value = kind === 'snare' ? 0.9 : 1.5;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.45 * vel, now + 0.003);
        if (kind === 'clap') {
          gain.gain.linearRampToValueAtTime(0.18 * vel, now + 0.015);
          gain.gain.linearRampToValueAtTime(0.4 * vel, now + 0.025);
        }
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(panner);
        gain.connect(this.reverbInput);
        noise.start(now);
        noise.stop(now + 0.24);
      }

      if (kind === 'snare') {
        const body = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(195, now);
        body.frequency.exponentialRampToValueAtTime(110, now + 0.09);
        bGain.gain.setValueAtTime(0.32 * vel, now);
        bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
        body.connect(bGain);
        bGain.connect(panner);
        body.start(now);
        body.stop(now + 0.16);
      }
    } else if (kind === 'hat') {
      if (this.noiseBuffer) {
        const noise = this.ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6800;
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065 + vel * 0.08);
        noise.connect(hp);
        hp.connect(gain);
        gain.connect(panner);
        noise.start(now);
        noise.stop(now + 0.18);
      }
    } else if (kind === 'tomLow' || kind === 'tomHigh') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const base = kind === 'tomLow' ? 120 : 210;
      osc.frequency.setValueAtTime(base * 1.45, now);
      osc.frequency.exponentialRampToValueAtTime(base, now + 0.14);
      gain.gain.setValueAtTime(0.45 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      osc.connect(gain);
      gain.connect(panner);
      gain.connect(this.reverbInput);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      // FM cyber bell
      const c = this.ctx.createOscillator();
      const m = this.ctx.createOscillator();
      const mGain = this.ctx.createGain();
      const gain = this.ctx.createGain();
      c.frequency.value = 523.25;
      m.frequency.value = 523.25 * 2.41;
      mGain.gain.setValueAtTime(620 * vel, now);
      mGain.gain.exponentialRampToValueAtTime(1, now + 0.32);
      gain.gain.setValueAtTime(0.22 * vel, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
      m.connect(mGain);
      mGain.connect(c.frequency);
      c.connect(gain);
      gain.connect(panner);
      gain.connect(this.reverbInput);
      c.start(now);
      m.start(now);
      c.stop(now + 0.68);
      m.stop(now + 0.4);
    }
  }

  /** Parçacık Modu: Süpernova veya girdap anında yumuşak harmonik parıltı */
  playFieldChime(intensity: number, panX: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastChimeMs < 130) return;
    this.lastChimeMs = nowMs;

    if (this.muted || !this.ctx || !this.reverbInput || this.ctx.state !== 'running') {
      return;
    }

    const scaleDef = SCALES[this.scale];
    const interval = scaleDef.intervals[Math.floor(Math.random() * scaleDef.intervals.length)];
    const midi = scaleDef.rootMidi + 12 + (Math.random() > 0.5 ? 12 : 0) + interval;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const gain = this.ctx.createGain();
    const peak = Math.min(0.11, 0.03 + intensity * 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.85, Math.min(0.85, (panX - 0.5) * 1.6));

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.reverbInput);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  playTuneTick(freq: number, panX: number): void {
    const nowMs = performance.now();
    if (nowMs - this.lastTuneTickMs < 85) return;
    this.lastTuneTickMs = nowMs;

    if (this.muted || !this.ctx || !this.compressor || this.ctx.state !== 'running') {
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = Math.max(-0.8, Math.min(0.8, (panX - 0.5) * 1.6));
    osc.connect(gain);
    gain.connect(panner);
    panner.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  getFrequencyData(): Uint8Array<ArrayBuffer> {
    if (this.analyser && !this.muted) {
      this.analyser.getByteFrequencyData(this.frequencyData);
    } else {
      this.frequencyData.fill(0);
    }
    return this.frequencyData;
  }

  close(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
