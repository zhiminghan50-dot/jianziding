import type { VoiceBroadcastPayload } from '../../shared/types.ts';
import { soundManager } from './sound.ts';

const TARGET_SAMPLE_RATE = 12000; // 12kHz mono 16-bit PCM WAV (~24KB/sec, crisp speech, 100% iOS & Android compatible!)
export const MAX_VOICE_MS = 12000;

function downsampleFloat32(
  chunks: Float32Array[],
  inputSampleRate: number,
  targetRate: number
): Int16Array {
  let totalLength = 0;
  for (const c of chunks) totalLength += c.length;

  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  if (targetRate >= inputSampleRate) {
    const out = new Int16Array(merged.length);
    for (let i = 0; i < merged.length; i++) {
      const s = Math.max(-1, Math.min(1, merged[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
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
    const sample = count > 0 ? sum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    pos = nextPos;
  }

  return result;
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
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
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private recording = false;
  private startTime = 0;
  private inputSampleRate = 48000;

  private playbackQueue: {
    payload: VoiceBroadcastPayload;
    onStart: (p: VoiceBroadcastPayload) => void;
    onEnd: (p: VoiceBroadcastPayload) => void;
  }[] = [];
  private isPlaying = false;

  async startRecording(): Promise<void> {
    if (this.recording) return;
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      throw new Error('当前浏览器不支持麦克风录音，请使用 HTTPS 打开或用系统浏览器');
    }

    soundManager.unlock();
    const ctx = soundManager.getAudioContext();
    if (!ctx) {
      throw new Error('音频引擎初始化失败');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });

    this.stream = stream;
    this.chunks = [];
    this.inputSampleRate = ctx.sampleRate || 48000;
    this.startTime = Date.now();
    this.recording = true;

    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);

    // Connect through a zero-gain node so ScriptProcessor fires on Safari without echoing mic audio
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (ev) => {
      if (!this.recording) return;
      const input = ev.inputBuffer.getChannelData(0);
      this.chunks.push(new Float32Array(input));
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);

    this.sourceNode = source;
    this.processorNode = processor;
  }

  stopRecording(cancel = false): { audio: ArrayBuffer; durationMs: number } | null {
    if (!this.recording) return null;
    this.recording = false;

    const durationMs = Date.now() - this.startTime;

    try {
      this.processorNode?.disconnect();
      this.sourceNode?.disconnect();
      this.stream?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore cleanup errors
    }

    this.processorNode = null;
    this.sourceNode = null;
    this.stream = null;

    const captured = this.chunks;
    this.chunks = [];

    if (cancel || durationMs < 280 || captured.length === 0) {
      return null;
    }

    const pcm = downsampleFloat32(
      captured,
      this.inputSampleRate,
      TARGET_SAMPLE_RATE
    );
    const wav = encodeWav(pcm, TARGET_SAMPLE_RATE);
    return { audio: wav, durationMs };
  }

  enqueuePlayback(
    payload: VoiceBroadcastPayload,
    onStart: (p: VoiceBroadcastPayload) => void,
    onEnd: (p: VoiceBroadcastPayload) => void
  ): void {
    this.playbackQueue.push({ payload, onStart, onEnd });
    if (!this.isPlaying) {
      void this.drainQueue();
    }
  }

  private async drainQueue(): Promise<void> {
    if (this.isPlaying) return;
    this.isPlaying = true;

    while (this.playbackQueue.length > 0) {
      const item = this.playbackQueue.shift()!;
      item.onStart(item.payload);
      try {
        await this.playOne(item.payload);
      } catch {
        // ignore decode/playback failure silently
      } finally {
        item.onEnd(item.payload);
      }
    }

    this.isPlaying = false;
  }

  private toArrayBuffer(raw: ArrayBuffer | Uint8Array): ArrayBuffer {
    if (raw instanceof ArrayBuffer) {
      return raw.slice(0);
    }
    const copy = new Uint8Array(raw.byteLength);
    copy.set(raw);
    return copy.buffer;
  }

  private playOne(payload: VoiceBroadcastPayload): Promise<void> {
    if (soundManager.isMuted()) {
      return new Promise((resolve) =>
        setTimeout(resolve, Math.min(payload.durationMs, 1500))
      );
    }

    const arrayBuf = this.toArrayBuffer(payload.audio);
    const ctx = soundManager.getAudioContext();

    if (ctx) {
      return new Promise((resolve) => {
        ctx
          .decodeAudioData(arrayBuf.slice(0))
          .then((audioBuffer) => {
            const src = ctx.createBufferSource();
            src.buffer = audioBuffer;
            // Boost slight gain so phone speakers sound loud and clear
            const gain = ctx.createGain();
            gain.gain.value = 1.35;
            src.connect(gain);
            gain.connect(ctx.destination);
            src.onended = () => resolve();
            src.start(0);
          })
          .catch(() => {
            // Fallback to HTML5 Audio element
            this.playWithHtmlAudio(arrayBuf).finally(resolve);
          });
      });
    }

    return this.playWithHtmlAudio(arrayBuf);
  }

  private playWithHtmlAudio(arrayBuf: ArrayBuffer): Promise<void> {
    return new Promise((resolve) => {
      const blob = new Blob([arrayBuf], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      const done = () => {
        URL.revokeObjectURL(url);
        resolve();
      };
      audio.onended = done;
      audio.onerror = done;
      audio.play().catch(done);
    });
  }
}

export const voiceIntercom = new VoiceIntercomService();
