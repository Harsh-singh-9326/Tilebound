import type { GameSettings } from '@royal-puzzle/shared';

/**
 * Studio-quality 16-bit SNES Fantasy RPG Web Audio Synthesizer.
 * Features a warm master compressor + stereo echo/reverb bus, tactile wooden tile-slide
 * friction + marimba clicks, golden alignment chimes, royal harp glissandos,
 * treasure-chest coin cascades, and a lush multi-voice medieval castle soundtrack.
 */
class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private echoSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;
  private comboCount = 0;
  private lastSlideAt = 0;

  private settings: GameSettings = {
    musicVolume: 0.4,
    sfxVolume: 0.72,
    muted: false,
    reducedMotion: false,
    animationSpeed: 'classic',
    showTileNumbers: false,
    boardSkin: 'royal_oak',
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      const ctx = new AC();
      this.ctx = ctx;

      // Master bus with gentle dynamics compressor (warm, balanced, zero clipping)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;

      const master = ctx.createGain();
      master.gain.value = this.settings.muted ? 0 : 0.92;
      master.connect(comp);
      comp.connect(ctx.destination);
      this.masterGain = master;

      // Dedicated SFX & Music sub-buses
      const sfxBus = ctx.createGain();
      sfxBus.gain.value = this.settings.sfxVolume;
      sfxBus.connect(master);
      this.sfxBus = sfxBus;

      const musicBus = ctx.createGain();
      musicBus.gain.value = this.settings.musicVolume;
      // Warm gentle low-pass on music so 16-bit voices feel cozy and velvety
      const musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = 3400;
      musicBus.connect(musicFilter);
      musicFilter.connect(master);
      this.musicBus = musicBus;

      // Lush castle-hall stereo echo/reverb feedback bus
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.24;
      const fb = ctx.createGain();
      fb.gain.value = 0.28;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1900;
      const wet = ctx.createGain();
      wet.gain.value = 0.34;

      const echoSend = ctx.createGain();
      echoSend.gain.value = 1.0;
      echoSend.connect(delay);
      delay.connect(damp);
      damp.connect(fb);
      fb.connect(delay);
      damp.connect(wet);
      wet.connect(master);
      this.echoSend = echoSend;

      // Pre-generate crisp noise buffer for realistic wood/stone tile-slide whoosh
      const len = Math.floor(ctx.sampleRate * 0.18);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      let b0 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.82 * b0 + 0.18 * white; // Warm pink-ish friction texture
        ch[i] = b0 * 2.2;
      }
      this.noiseBuffer = buf;
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (this.ctx && this.masterGain && this.sfxBus && this.musicBus) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.setTargetAtTime(settings.muted ? 0 : 0.92, now, 0.03);
      this.sfxBus.gain.setTargetAtTime(settings.sfxVolume, now, 0.03);
      this.musicBus.gain.setTargetAtTime(settings.musicVolume, now, 0.04);
    }
    if (settings.muted || settings.musicVolume <= 0.01) {
      this.stopMusic();
    } else if (this.ctx && this.ctx.state === 'running') {
      this.startMusic();
    }
  }

  public unlockAndStartMusic(): void {
    this.ensureContext();
    if (!this.settings.muted && this.settings.musicVolume > 0.01) {
      this.startMusic();
    }
  }

  /** Plays a warm sculpted voice routed through SFX or Music bus (+ optional hall echo) */
  private playVoice(opts: {
    freq: number;
    endFreq?: number;
    duration: number;
    type: OscillatorType;
    gain: number;
    delay?: number;
    attack?: number;
    bus: 'sfx' | 'music';
    echo?: number;
    filterFreq?: number;
  }): void {
    if (this.settings.muted) return;
    if (opts.bus === 'sfx' && this.settings.sfxVolume <= 0.01) return;
    if (opts.bus === 'music' && this.settings.musicVolume <= 0.01) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus || !this.musicBus || !this.echoSend) return;

    const start = ctx.currentTime + (opts.delay ?? 0);
    const attack = opts.attack ?? 0.008;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.freq, start);
    if (opts.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(opts.endFreq, start + opts.duration);
    }

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(opts.gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + opts.duration);

    let tail: AudioNode = env;
    if (opts.filterFreq) {
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(opts.filterFreq, start);
      osc.connect(filt);
      filt.connect(env);
    } else {
      osc.connect(env);
    }

    const dest = opts.bus === 'sfx' ? this.sfxBus : this.musicBus;
    tail.connect(dest);

    if (opts.echo && opts.echo > 0) {
      const send = ctx.createGain();
      send.gain.value = opts.echo * (opts.bus === 'sfx' ? this.settings.sfxVolume : this.settings.musicVolume);
      tail.connect(send);
      send.connect(this.echoSend);
    }

    osc.start(start);
    osc.stop(start + opts.duration + 0.03);
  }

  /** Crisp tactile wooden/stone sliding tile sound (friction whoosh + carved wood marimba tap) */
  public playTileSlide(): void {
    if (this.settings.muted || this.settings.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const nowMs = performance.now();
    if (nowMs - this.lastSlideAt < 650) {
      this.comboCount = Math.min(8, this.comboCount + 1);
    } else {
      this.comboCount = 0;
    }
    this.lastSlideAt = nowMs;

    // 1. Short filtered wooden friction swoosh (35ms)
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100 + this.comboCount * 45, ctx.currentTime);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.linearRampToValueAtTime(0.22, ctx.currentTime + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.045);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxBus);
      src.start(ctx.currentTime);
      src.stop(ctx.currentTime + 0.055);
    }

    // 2. Crisp carved oak tile snap click with subtle organic pitch rise
    const baseFreq = 310 * Math.pow(1.028, this.comboCount) * (0.98 + Math.random() * 0.04);
    this.playVoice({
      freq: baseFreq,
      endFreq: baseFreq * 1.42,
      duration: 0.068,
      type: 'triangle',
      gain: 0.24,
      attack: 0.003,
      bus: 'sfx',
      echo: 0.14,
      filterFreq: 2200,
    });
    this.playVoice({
      freq: baseFreq * 2,
      duration: 0.032,
      type: 'sine',
      gain: 0.1,
      attack: 0.002,
      bus: 'sfx',
    });
  }

  /** Soft golden crystalline chime when a tile locks into its correct position */
  public playTileSnap(): void {
    this.playVoice({
      freq: 880,
      duration: 0.16,
      type: 'sine',
      gain: 0.12,
      attack: 0.004,
      bus: 'sfx',
      echo: 0.35,
    });
    this.playVoice({
      freq: 1318.5,
      duration: 0.22,
      type: 'triangle',
      gain: 0.09,
      delay: 0.03,
      attack: 0.004,
      bus: 'sfx',
      echo: 0.4,
    });
  }

  /** Warm retro brass/wood UI button pluck */
  public playMenuClick(): void {
    this.playVoice({
      freq: 523.25,
      endFreq: 698.46,
      duration: 0.055,
      type: 'triangle',
      gain: 0.16,
      attack: 0.003,
      bus: 'sfx',
      echo: 0.12,
    });
  }

  /** Resonant royal bell countdown (3, 2, 1) + triumphant horn chord on GO! */
  public playCountdownTick(finalGo = false): void {
    if (finalGo) {
      for (const [f, d] of [
        [587.33, 0],
        [880.0, 0.04],
        [1174.66, 0.08],
      ] as [number, number][]) {
        this.playVoice({
          freq: f,
          duration: 0.42,
          type: 'triangle',
          gain: 0.22,
          delay: d,
          bus: 'sfx',
          echo: 0.45,
          filterFreq: 2800,
        });
      }
      this.playVoice({
        freq: 293.66,
        duration: 0.45,
        type: 'sawtooth',
        gain: 0.1,
        bus: 'sfx',
        filterFreq: 1100,
      });
    } else {
      this.playVoice({
        freq: 440,
        duration: 0.16,
        type: 'triangle',
        gain: 0.18,
        bus: 'sfx',
        echo: 0.3,
      });
      this.playVoice({
        freq: 220,
        duration: 0.18,
        type: 'sine',
        gain: 0.14,
        bus: 'sfx',
      });
    }
  }

  /** Shimmering enchanted harp glissando for Hints */
  public playHint(): void {
    const harp = [587.33, 739.99, 880.0, 1174.66];
    harp.forEach((f, i) => {
      this.playVoice({
        freq: f,
        duration: 0.26,
        type: 'triangle',
        gain: 0.14,
        delay: i * 0.048,
        attack: 0.004,
        bus: 'sfx',
        echo: 0.5,
      });
    });
  }

  /** Soft muted wooden thud for invalid moves / time expired */
  public playError(): void {
    this.playVoice({
      freq: 185,
      endFreq: 118,
      duration: 0.14,
      type: 'triangle',
      gain: 0.2,
      attack: 0.004,
      bus: 'sfx',
      filterFreq: 700,
    });
  }

  /** Lush 16-bit RPG puzzle-solved harp & bell chord */
  public playPuzzleComplete(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      this.playVoice({
        freq: f,
        duration: idx === notes.length - 1 ? 0.65 : 0.24,
        type: 'triangle',
        gain: 0.18,
        delay: idx * 0.072,
        bus: 'sfx',
        echo: 0.55,
      });
      if (idx % 2 === 0) {
        this.playVoice({
          freq: f / 2,
          duration: 0.36,
          type: 'sine',
          gain: 0.12,
          delay: idx * 0.072,
          bus: 'sfx',
        });
      }
    });
  }

  /** Classic SNES royal victory fanfare */
  public playVictoryFanfare(): void {
    const seq: [number, number, number][] = [
      [523.25, 0.0, 0.14],
      [659.25, 0.12, 0.14],
      [783.99, 0.24, 0.14],
      [1046.5, 0.38, 0.26],
      [783.99, 0.64, 0.14],
      [1046.5, 0.78, 0.75],
    ];
    for (const [freq, delay, dur] of seq) {
      this.playVoice({
        freq,
        duration: dur,
        type: 'triangle',
        gain: 0.21,
        delay,
        bus: 'sfx',
        echo: 0.5,
      });
      this.playVoice({
        freq: freq * 0.5,
        duration: dur,
        type: 'sawtooth',
        gain: 0.07,
        delay,
        bus: 'sfx',
        filterFreq: 1200,
      });
    }
    // Warm final royal major triad pad
    for (const padFreq of [261.63, 329.63, 392.0, 523.25]) {
      this.playVoice({
        freq: padFreq,
        duration: 0.9,
        type: 'sine',
        gain: 0.08,
        delay: 0.78,
        attack: 0.04,
        bus: 'sfx',
        echo: 0.45,
      });
    }
  }

  /** RPG Treasure Chest opening flourish + glittering gold coin cascade */
  public playChestOpen(): void {
    const rise = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 1046.5];
    rise.forEach((f, i) => {
      this.playVoice({
        freq: f,
        duration: i === rise.length - 1 ? 0.55 : 0.14,
        type: 'triangle',
        gain: 0.17,
        delay: i * 0.055,
        bus: 'sfx',
        echo: 0.48,
      });
    });
    // Coin sparkles
    [1760, 2093, 2349.3, 2637].forEach((f, i) => {
      this.playVoice({
        freq: f,
        duration: 0.18,
        type: 'sine',
        gain: 0.08,
        delay: 0.48 + i * 0.06,
        bus: 'sfx',
        echo: 0.5,
      });
    });
  }

  /** Magical stronghold unlocked chime */
  public playLevelUnlock(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      this.playVoice({
        freq: f,
        duration: i === notes.length - 1 ? 0.48 : 0.16,
        type: 'triangle',
        gain: 0.16,
        delay: i * 0.085,
        bus: 'sfx',
        echo: 0.45,
      });
    });
  }

  /**
   * Lush 3-voice 16-bit SNES Royal Castle Soundtrack (D Dorian medieval fantasy):
   * - Voice 1: Expressive flute/ocarina melody
   * - Voice 2: Plucked golden harp arpeggio accompaniment
   * - Voice 3: Warm lute/cello bassline
   */
  public startMusic(): void {
    if (this.musicTimer !== null) return;
    if (this.settings.muted || this.settings.musicVolume <= 0.01) return;

    // 64-step royal fantasy theme (Hz; 0 = rest)
    const melody = [
      // Phrase A (Dm -> C -> Bb -> A)
      587.33, 0, 659.25, 698.46, 880.0, 0, 783.99, 698.46,
      659.25, 0, 587.33, 523.25, 587.33, 0, 0, 0,
      698.46, 0, 783.99, 880.0, 1046.5, 0, 880.0, 783.99,
      659.25, 0, 698.46, 659.25, 587.33, 0, 0, 0,
      // Phrase B (F -> C -> Gm -> A -> Dm)
      880.0, 0, 783.99, 698.46, 659.25, 0, 523.25, 659.25,
      587.33, 0, 698.46, 783.99, 659.25, 0, 440.0, 0,
      587.33, 659.25, 698.46, 880.0, 783.99, 698.46, 659.25, 587.33,
      523.25, 0, 587.33, 0, 587.33, 0, 0, 0,
    ];

    const harp = [
      293.66, 349.23, 440.0, 349.23, 293.66, 349.23, 440.0, 349.23,
      261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23,
      349.23, 440.0, 523.25, 440.0, 392.0, 466.16, 587.33, 466.16,
      329.63, 440.0, 523.25, 440.0, 293.66, 349.23, 440.0, 349.23,
      349.23, 440.0, 523.25, 440.0, 261.63, 329.63, 392.0, 329.63,
      392.0, 466.16, 587.33, 466.16, 329.63, 440.0, 554.37, 440.0,
      293.66, 349.23, 440.0, 523.25, 392.0, 466.16, 587.33, 466.16,
      261.63, 329.63, 440.0, 329.63, 293.66, 349.23, 440.0, 0,
    ];

    const bass = [
      146.83, 0, 0, 0, 146.83, 0, 0, 0,
      130.81, 0, 0, 0, 146.83, 0, 0, 0,
      174.61, 0, 0, 0, 196.0, 0, 0, 0,
      164.81, 0, 110.0, 0, 146.83, 0, 0, 0,
      174.61, 0, 0, 0, 130.81, 0, 0, 0,
      196.0, 0, 0, 0, 110.0, 0, 0, 0,
      146.83, 0, 0, 0, 196.0, 0, 0, 0,
      130.81, 0, 110.0, 0, 146.83, 0, 0, 0,
    ];

    this.musicTimer = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0.01 || document.hidden) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;

      const idx = this.musicStep % melody.length;
      this.musicStep++;

      const mFreq = melody[idx];
      if (mFreq > 0) {
        this.playVoice({
          freq: mFreq,
          duration: 0.42,
          type: 'triangle',
          gain: 0.095,
          attack: 0.02,
          bus: 'music',
          echo: 0.42,
          filterFreq: 2400,
        });
      }

      const hFreq = harp[idx];
      if (hFreq > 0) {
        this.playVoice({
          freq: hFreq,
          duration: 0.28,
          type: 'sine',
          gain: 0.055,
          attack: 0.006,
          bus: 'music',
          echo: 0.35,
        });
      }

      const bFreq = bass[idx];
      if (bFreq > 0) {
        this.playVoice({
          freq: bFreq,
          duration: 0.68,
          type: 'sine',
          gain: 0.11,
          attack: 0.025,
          bus: 'music',
        });
      }
    }, 280);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new RetroSoundEngine();
