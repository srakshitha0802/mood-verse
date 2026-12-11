export type SoundLayerId = "rain" | "ocean" | "alpha" | "chimes";

export interface SoundLevels {
  rain: number;
  ocean: number;
  alpha: number;
  chimes: number;
}

class SoundscapeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private layerGains: Record<SoundLayerId, GainNode | null> = {
    rain: null,
    ocean: null,
    alpha: null,
    chimes: null,
  };
  private chimeTimer: number | null = null;
  private running = false;
  private levels: SoundLevels = {
    rain: 0.45,
    ocean: 0.35,
    alpha: 0.25,
    chimes: 0.2,
  };
  private masterVolume = 0.75;
  private listeners = new Set<() => void>();

  private emit(): void {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore listener errors
      }
    });
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private createNoiseBuffer(ctx: AudioContext, type: "pink" | "brown"): AudioBuffer {
    const bufferSize = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
      if (type === "pink") {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 1.8;
        }
      }
    }
    return buffer;
  }

  private ensureInitialized() {
    if (this.ctx) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.masterGain = master;

    // 1. Rain layer: Bandpassed pink noise with subtle high sheen
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = this.createNoiseBuffer(ctx, "pink");
    rainSource.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.55;

    const rainHighShelf = ctx.createBiquadFilter();
    rainHighShelf.type = "lowpass";
    rainHighShelf.frequency.value = 3400;

    const rainGain = ctx.createGain();
    rainGain.gain.value = this.levels.rain * 0.7;

    rainSource.connect(rainFilter);
    rainFilter.connect(rainHighShelf);
    rainHighShelf.connect(rainGain);
    rainGain.connect(master);
    rainSource.start();
    this.layerGains.rain = rainGain;

    // 2. Ocean Waves layer: Brown noise modulated by a slow 0.11Hz wave swell LFO
    const oceanSource = ctx.createBufferSource();
    oceanSource.buffer = this.createNoiseBuffer(ctx, "brown");
    oceanSource.loop = true;

    const oceanFilter = ctx.createBiquadFilter();
    oceanFilter.type = "lowpass";
    oceanFilter.frequency.value = 460;

    const oceanWaveGain = ctx.createGain();
    oceanWaveGain.gain.value = 0.55;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.11; // ~9 second natural rolling tide
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.36;
    lfo.connect(lfoDepth);
    lfoDepth.connect(oceanWaveGain.gain);

    // Filter frequency modulation for surf crest
    const lfoFilterDepth = ctx.createGain();
    lfoFilterDepth.gain.value = 240;
    lfo.connect(lfoFilterDepth);
    lfoFilterDepth.connect(oceanFilter.frequency);

    const oceanGain = ctx.createGain();
    oceanGain.gain.value = this.levels.ocean * 0.85;

    oceanSource.connect(oceanFilter);
    oceanFilter.connect(oceanWaveGain);
    oceanWaveGain.connect(oceanGain);
    oceanGain.connect(master);
    oceanSource.start();
    lfo.start();
    this.layerGains.ocean = oceanGain;

    // 3. Soft Binaural Alpha Waves (200Hz Left / 210Hz Right => 10Hz Alpha calm)
    const leftOsc = ctx.createOscillator();
    leftOsc.type = "sine";
    leftOsc.frequency.value = 200;

    const rightOsc = ctx.createOscillator();
    rightOsc.type = "sine";
    rightOsc.frequency.value = 210;

    const merger = ctx.createChannelMerger(2);
    const alphaPadFilter = ctx.createBiquadFilter();
    alphaPadFilter.type = "lowpass";
    alphaPadFilter.frequency.value = 420;

    const alphaGain = ctx.createGain();
    alphaGain.gain.value = this.levels.alpha * 0.24;

    leftOsc.connect(merger, 0, 0);
    rightOsc.connect(merger, 0, 1);
    merger.connect(alphaPadFilter);
    alphaPadFilter.connect(alphaGain);
    alphaGain.connect(master);
    leftOsc.start();
    rightOsc.start();
    this.layerGains.alpha = alphaGain;

    // 4. Gentle Wind Chimes bus
    const chimesGain = ctx.createGain();
    chimesGain.gain.value = this.levels.chimes * 0.65;
    chimesGain.connect(master);
    this.layerGains.chimes = chimesGain;
  }

  private scheduleChime() {
    if (!this.running || !this.ctx || !this.layerGains.chimes) return;

    if (this.levels.chimes > 0.02 && this.ctx.state === "running") {
      const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];
      const freq = notes[Math.floor(Math.random() * notes.length)];
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      const panner = this.ctx.createStereoPanner();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now);
      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * 2.01, now);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.value = 0.14;

      panner.pan.value = Math.random() * 1.4 - 0.7;

      env.gain.setValueAtTime(0.0001, now);
      env.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(panner);
      panner.connect(this.layerGains.chimes);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + 3.5);
      overtone.stop(now + 3.5);
    }

    const nextDelay = 1800 + Math.random() * 2800;
    this.chimeTimer = window.setTimeout(() => this.scheduleChime(), nextDelay);
  }

  public async start(): Promise<void> {
    this.ensureInitialized();
    if (!this.ctx || !this.masterGain) return;
    if (this.ctx.state === "suspended") {
      await this.ctx.resume();
    }
    this.running = true;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(this.masterVolume, now, 0.25);

    if (this.chimeTimer === null) {
      this.scheduleChime();
    }
    this.emit();
  }

  public stop(): void {
    this.running = false;
    if (this.chimeTimer !== null) {
      window.clearTimeout(this.chimeTimer);
      this.chimeTimer = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.18);
    }
    this.emit();
  }

  public isRunning(): boolean {
    return this.running;
  }

  public setLayerVolume(layer: SoundLayerId, value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.levels[layer] = clamped;
    const gainNode = this.layerGains[layer];
    if (gainNode && this.ctx) {
      const scale =
        layer === "alpha" ? 0.24 : layer === "ocean" ? 0.85 : layer === "rain" ? 0.7 : 0.65;
      gainNode.gain.setTargetAtTime(clamped * scale, this.ctx.currentTime, 0.08);
    }
    this.emit();
  }

  public applyPreset(preset: SoundLevels): void {
    (["rain", "ocean", "alpha", "chimes"] as SoundLayerId[]).forEach((layer) => {
      this.setLayerVolume(layer, preset[layer]);
    });
  }

  public setMasterVolume(value: number): void {
    this.masterVolume = Math.max(0, Math.min(1, value));
    if (this.ctx && this.masterGain && this.running) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.08);
    }
    this.emit();
  }

  public getLevels(): SoundLevels {
    return { ...this.levels };
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }
}

export const soundscapeEngine = new SoundscapeEngine();

// Shared lightweight one-shot synthesizer for mini-games & breathing cues
let fxCtx: AudioContext | null = null;

function getFxContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!fxCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    fxCtx = new AudioCtx();
  }
  if (fxCtx.state === "suspended") {
    fxCtx.resume().catch(() => {});
  }
  return fxCtx;
}

export function playSoftChime(frequency = 523.25, duration = 0.9, volume = 0.14): void {
  const ctx = getFxContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const gain = ctx.createGain();
  const harmonicGain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, now);
  harmonic.type = "triangle";
  harmonic.frequency.setValueAtTime(frequency * 1.5, now);
  harmonicGain.gain.value = 0.15;

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  harmonic.connect(harmonicGain);
  harmonicGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  harmonic.start(now);
  osc.stop(now + duration + 0.05);
  harmonic.stop(now + duration + 0.05);
}

export function playGentleDullThud(): void {
  const ctx = getFxContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);

  gain.gain.setValueAtTime(0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}
