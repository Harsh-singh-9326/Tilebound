import type { GameSettings } from '@royal-puzzle/shared';

/**
 * 16-bit / 8-bit retro chiptune Web Audio API synthesizer.
 * Zero external audio assets required; crisp nostalgic fantasy RPG chimes & music.
 */
class RetroSoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private settings: GameSettings = {
    musicVolume: 0.35,
    sfxVolume: 0.65,
    muted: false,
    reducedMotion: false,
    animationSpeed: 'classic',
    showTileNumbers: false,
    boardSkin: 'royal_oak',
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (settings.muted || settings.musicVolume <= 0.01) {
      this.stopMusic();
    }
  }

  public unlockAndStartMusic(): void {
    this.ensureContext();
    if (!this.settings.muted && this.settings.musicVolume > 0.01) {
      this.startMusic();
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    gainScale: number,
    delaySec = 0,
    slideToFreq?: number
  ): void {
    if (this.settings.muted || this.settings.sfxVolume <= 0.01) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + durationSec);
    }

    const peak = Math.max(0.001, gainScale * this.settings.sfxVolume * 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playTileSlide(): void {
    this.playTone(320, 0.065, 'square', 0.45, 0, 520);
  }

  public playMenuClick(): void {
    this.playTone(640, 0.055, 'triangle', 0.55, 0, 780);
  }

  public playCountdownTick(finalGo = false): void {
    if (finalGo) {
      this.playTone(880, 0.24, 'square', 0.65);
      this.playTone(1174.66, 0.28, 'triangle', 0.55, 0.08);
    } else {
      this.playTone(440, 0.11, 'square', 0.5);
    }
  }

  public playHint(): void {
    this.playTone(587.33, 0.09, 'triangle', 0.55, 0);
    this.playTone(880, 0.14, 'triangle', 0.55, 0.09);
  }

  public playError(): void {
    this.playTone(210, 0.11, 'sawtooth', 0.45, 0, 145);
  }

  public playPuzzleComplete(): void {
    // Classic 16-bit RPG arpeggio
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.36 : 0.12, 'square', 0.5, idx * 0.085);
      this.playTone(n / 2, 0.14, 'triangle', 0.35, idx * 0.085);
    });
  }

  public playVictoryFanfare(): void {
    const seq: [number, number, number][] = [
      [523.25, 0, 0.12],
      [659.25, 0.11, 0.12],
      [783.99, 0.22, 0.12],
      [1046.5, 0.34, 0.22],
      [783.99, 0.56, 0.12],
      [1046.5, 0.68, 0.45],
    ];
    for (const [freq, delay, dur] of seq) {
      this.playTone(freq, dur, 'square', 0.55, delay);
      this.playTone(freq * 0.5, dur, 'triangle', 0.4, delay);
    }
  }

  public playChestOpen(): void {
    const scale = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25, 783.99, 1046.5];
    scale.forEach((f, i) => {
      this.playTone(f, i === scale.length - 1 ? 0.4 : 0.08, 'triangle', 0.6, i * 0.06);
    });
  }

  public playLevelUnlock(): void {
    this.playTone(440, 0.1, 'triangle', 0.55, 0);
    this.playTone(554.37, 0.1, 'triangle', 0.55, 0.1);
    this.playTone(659.25, 0.25, 'square', 0.45, 0.2);
  }

  /** Cozy baroque 16-bit castle harpsichord/lute background loop */
  public startMusic(): void {
    if (this.musicTimer !== null) return;
    if (this.settings.muted || this.settings.musicVolume <= 0.01) return;

    // D minor medieval royal fantasy motif (Hz)
    const melody = [
      293.66, 0, 349.23, 440.0, 523.25, 440.0, 392.0, 349.23,
      329.63, 0, 392.0, 440.0, 349.23, 329.63, 293.66, 0,
      293.66, 349.23, 440.0, 587.33, 523.25, 440.0, 392.0, 440.0,
      329.63, 293.66, 261.63, 293.66, 293.66, 0, 0, 0,
    ];
    const bass = [
      146.83, 0, 0, 0, 174.61, 0, 0, 0,
      164.81, 0, 0, 0, 146.83, 0, 130.81, 0,
      146.83, 0, 0, 0, 196.0, 0, 0, 0,
      164.81, 0, 130.81, 0, 146.83, 0, 0, 0,
    ];

    this.musicTimer = window.setInterval(() => {
      if (this.settings.muted || this.settings.musicVolume <= 0.01) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;

      const idx = this.musicStep % melody.length;
      this.musicStep++;
      const vol = this.settings.musicVolume * 0.075;

      const mFreq = melody[idx];
      if (mFreq > 0) {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(mFreq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      }

      const bFreq = bass[idx];
      if (bFreq > 0) {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bFreq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(vol * 0.8, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.48);
      }
    }, 340);
  }

  public stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new RetroSoundEngine();
