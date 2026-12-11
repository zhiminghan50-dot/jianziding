import type { VoiceBroadcastPayload } from '../../shared/types.ts';
import { soundManager } from './sound.ts';

const TARGET_SAMPLE_RATE = 12000; // 12kHz mono 16-bit PCM WAV (~24KB/sec, crisp speech, 100% iOS & Android compatible)
export const MAX_VOICE_MS = 12000;

// Tiny valid 1-sample silent WAV used to unlock HTMLAudioElement media channel on iOS Safari
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function downsampleAndNormalize(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetRate: number
): { samples: Int16Array; peak: number } {
  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;

  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  let peak = 0;
  for (let i = 0; i < merged.length; i++) {
    const a = Math.abs(merged[i]);
    if (a > peak) peak = a;
  }

  // Gentle speech auto-gain so quiet phone mics play loud & clear on friend's speakers
  const gain = peak > 0.002 ? Math.min(3.2, 0.85 / peak) : 1;

  if (targetRate >= inputSampleRate) {
    const out = new Int16Array(merged.length);
    for (let i = 0; i < merged.length; i++) {
      const s = Math.max(-1, Math.min(1, merged[i] * gain));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return { samples: out, peak };
  }

  const ratio = inputSampleRate / targetRate;
  const newLength = Math.max(1, Math.floor(merged.length / ratio));
  const result = new Int16Array(newLength);

  let pos = 0;
  for (let i = 0; i < newLength; i++) {
    const nextPos = Math.min(merged.length, Math.round((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = pos; j < nextPos; j++) {
      sum += merged[j];
      count++;
    }
    const sample = count > 0 ? (sum / count) * gain : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    pos = nextPos;
  }

  return { samples: result, peak };
}

function encodeWav(samples: Int16Array, sampleRate: number): ArrayBuffer {
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let ptr = 44;
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(ptr, samples[i], true);
    ptr += 2;
  }

  return buffer;
}

class VoiceIntercomService {
  private stream: MediaStream | null = null;
  private recordCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private recording = false;
  private startTime = 0;
  private inputSampleRate = 48000;

  private audioEl: HTMLAudioElement | null = null;
  private unlockedEl = false;

  private playbackQueue: {
    payload: VoiceBroadcastPayload;
    onStart: (p: VoiceBroadcastPayload) => void;
    onEnd: (p: VoiceBroadcastPayload, blocked: boolean) => void;
  }[] = [];
  private isPlaying = false;

  /**
   * Call during any user gesture (tap / pointerdown) so iOS Safari unlocks BOTH
   * Web Audio AND the HTML5 Media <audio> channel (which plays even when iPhone silent switch is ON!).
   */
  unlockPlayback(): void {
    soundManager.unlock();
    if (typeof window === 'undefined') return;
    if (!this.audioEl) {
      const el = new Audio();
      // @ts-expect-error playsInline helps on iOS Safari
      el.playsInline = true;
      el.preload = 'auto';
      this.audioEl = el;
    }
    if (!this.unlockedEl && !this.isPlaying) {
      this.unlockedEl = true;
      const el = this.audioEl;
      el.muted = true;
      el.src = SILENT_WAV_DATA_URI;
      el.play()
        .then(() => {
          el.pause();
          el.muted = false;
          el.volume = 1;
        })
        .catch(() => {
          this.unlockedEl = false;
          el.muted = false;
        });
    }
  }

  async startRecording(): Promise<void> {
    if (this.recording) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error('当前环境不支持麦克风，请用 Safari/系统浏览器打开 HTTPS 链接');
    }

    this.unlockPlayback();

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    // Use a dedicated recording AudioContext so stopping mic never leaves the playback AudioContext interrupted on iOS!
    const AudioCtx =
      window.AudioContext ||
      // @ts-expect-error webkit prefix on iOS Safari
      window.webkitAudioContext;
    const recCtx: AudioContext = new AudioCtx();
    if (recCtx.state !== 'running') {
      await recCtx.resume();
    }

    this.stream = stream;
    this.recordCtx = recCtx;
    this.chunks = [];
    this.inputSampleRate = recCtx.sampleRate || 48000;
    this.startTime = Date.now();
    this.recording = true;

    const source = recCtx.createMediaStreamSource(stream);
    const processor = recCtx.createScriptProcessor(4096, 1, 1);

    const silentGain = recCtx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      if (!this.recording) return;
      const input = ev.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(input));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(recCtx.destination);

    this.sourceNode = source;
    this.processorNode = processor;
  }

  stopRecording(
    cancel = false
  ):
    | { audioBase64: string; durationMs: number; silent: boolean }
    | null {
    if (!this.recording) return null;
    this.recording = false;

    const durationMs = Date.now() - this.startTime;

    try {
      this.processorNode?.disconnect();
      this.sourceNode?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
      void this.recordCtx?.close();
    } catch {
      // ignore cleanup errors
    }

    this.processorNode = null;
    this.sourceNode = null;
    this.stream = null;
    this.recordCtx = null;

    const captured = this.chunks;
    this.chunks = [];

    if (cancel || durationMs < 280 || captured.length === 0) {
      return null;
    }

    const { samples, peak } = downsampleAndNormalize(
      captured,
      this.inputSampleRate,
      TARGET_SAMPLE_RATE
    );
    const wav = encodeWav(samples, TARGET_SAMPLE_RATE);
    return {
      audioBase64: arrayBufferToBase64(wav),
      durationMs,
      silent: peak < 0.0002,
    };
  }

  enqueuePlayback(
    payload: VoiceBroadcastPayload,
    onStart: (p: VoiceBroadcastPayload) => void,
    onEnd: (p: VoiceBroadcastPayload, blocked: boolean) => void
  ): void {
    this.playbackQueue.push({ payload, onStart, onEnd });
    if (!this.isPlaying) {
      void this.drainQueue();
    }
  }

  /** Play immediately on direct user click (e.g. "点此试听" / "点此重听") */
  async playNow(
    payload: VoiceBroadcastPayload,
    onStart?: () => void,
    onEnd?: () => void
  ): Promise<boolean> {
    this.unlockPlayback();
    onStart?.();
    const ok = await this.playOne(payload);
    onEnd?.();
    return ok;
  }

  private async drainQueue(): Promise<void> {
    if (this.isPlaying) return;
    this.isPlaying = true;

    while (this.playbackQueue.length > 0) {
      const item = this.playbackQueue.shift()!;
      item.onStart(item.payload);
      let ok = true;
      try {
        ok = await this.playOne(item.payload);
      } catch {
        ok = false;
      } finally {
        item.onEnd(item.payload, !ok);
      }
    }

    this.isPlaying = false;
  }

  private async playOne(payload: VoiceBroadcastPayload): Promise<boolean> {
    if (soundManager.isMuted()) {
      await new Promise((r) => setTimeout(r, Math.min(payload.durationMs, 1500)));
      return true;
    }

    // 1. Primary path: HTML5 Media <audio> element (plays loud on iPhone even when side Silent switch is ON!)
    const mediaOk = await this.playWithHtmlAudio(payload.audioBase64);
    if (mediaOk) return true;

    // 2. Secondary fallback: Web Audio API AudioContext
    return this.playWithWebAudio(payload.audioBase64);
  }

  private playWithHtmlAudio(audioBase64: string): Promise<boolean> {
    return new Promise((resolve) => {
      try {
        if (!this.audioEl) {
          this.audioEl = new Audio();
        }
        const el = this.audioEl;
        el.muted = false;
        el.volume = 1.0;

        let settled = false;
        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          el.onended = null;
          el.onerror = null;
          resolve(ok);
        };

        el.onended = () => finish(true);
        el.onerror = () => finish(false);
        el.src = `data:audio/wav;base64,${audioBase64}`;
        const playPromise = el.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise.catch(() => finish(false));
        }
      } catch {
        resolve(false);
      }
    });
  }

  private async playWithWebAudio(audioBase64: string): Promise<boolean> {
    const ctx = soundManager.getAudioContext();
    if (!ctx) return false;
    try {
      if (ctx.state !== 'running') {
        await ctx.resume();
      }
      const arr = base64ToArrayBuffer(audioBase64);
      const audioBuffer = await ctx.decodeAudioData(arr.slice(0));
      return await new Promise<boolean>((resolve) => {
        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        const gain = ctx.createGain();
        gain.gain.value = 1.4;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.onended = () => resolve(true);
        src.start(0);
      });
    } catch {
      return false;
    }
  }
}

export const voiceIntercom = new VoiceIntercomService();
