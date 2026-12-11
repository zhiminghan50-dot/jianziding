import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { FXType } from '../../shared/types.ts';

class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private voiceEnabled = true;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    return this.getAudioContext();
  }

  getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          // @ts-expect-error webkit prefix for older iOS Safari
          window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  unlock(): void {
    const ctx = this.getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setVoiceEnabled(v: boolean): void {
    this.voiceEnabled = v;
  }

  isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  private async vibrate(style: ImpactStyle): Promise<void> {
    try {
      await Haptics.impact({ style });
    } catch {
      // Non-native browser environment; safely ignore
    }
  }

  private speak(text: string): void {
    if (this.muted || !this.voiceEnabled) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-CN';
      utter.rate = 1.15;
      utter.pitch = 1.05;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }

  playSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.045);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  playCardSnap(): void {
    void this.vibrate(ImpactStyle.Light);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Crisp card slap noise burst + body thump
    const bufferSize = Math.floor(ctx.sampleRate * 0.07);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  playPass(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playFX(type: FXType): void {
    switch (type) {
      case 'BOMB_3':
        void this.vibrate(ImpactStyle.Medium);
        this.synthExplosion(0.32, 130);
        this.speak('炸弹');
        break;
      case 'BOMB_4':
        void this.vibrate(ImpactStyle.Heavy);
        this.synthExplosion(0.5, 95);
        this.speak('四张轰');
        break;
      case 'JOKER_PAIR':
        void this.vibrate(ImpactStyle.Heavy);
        this.synthExplosion(0.55, 85);
        this.synthChord([523.25, 659.25, 783.99, 1046.5], 0.08, 0.35);
        this.speak('双王炸');
        break;
      case 'RED_FIVE_PAIR':
        void this.vibrate(ImpactStyle.Heavy);
        this.synthExplosion(0.6, 75);
        this.synthChord([392, 493.88, 587.33, 783.99, 987.77], 0.06, 0.65);
        this.speak('对红五通杀');
        break;
      case 'QIZHA':
        void this.vibrate(ImpactStyle.Heavy);
        this.synthQizhaSwoosh();
        this.speak('对红四启炸收牌');
        break;
      case 'BAODAN':
        this.synthChord([880, 1174.66], 0.06, 0.2);
        this.speak('报单啦');
        break;
      case 'JIEFENG':
        this.synthChord([523.25, 659.25, 783.99], 0.05, 0.25);
        this.speak('接风');
        break;
      case 'TEAM_REVEAL':
        this.synthChord([440, 554.37, 659.25], 0.05, 0.28);
        break;
    }
  }

  playVictory(isWin: boolean): void {
    if (isWin) {
      this.synthChord([523.25, 659.25, 783.99, 1046.5], 0.1, 0.6);
    } else {
      this.synthChord([392, 349.23, 311.13, 261.63], 0.12, 0.55);
    }
  }

  private synthExplosion(duration: number, startFreq: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Deep sub-bass drop
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + duration);
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);

    // Filtered crackle noise
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(160, now + duration);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  private synthQizhaSwoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.28);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);

    this.synthChord([659.25, 880, 1174.66, 1567.98], 0.055, 0.45);
  }

  private synthChord(freqs: number[], stagger: number, hold: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    freqs.forEach((f, idx) => {
      const start = now + idx * stagger;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + hold);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + hold + 0.02);
    });
  }
}

export const soundManager = new SoundManager();
