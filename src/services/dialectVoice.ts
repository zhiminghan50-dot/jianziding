import type { CardPattern, Rank } from '../../shared/types.ts';
import { soundManager } from './sound.ts';
import { voiceIntercom } from './voice.ts';

const CUSTOM_CLIPS_STORAGE_KEY = 'jzd_huanghua_custom_clips_v1';

export interface DialectClipSpec {
  key: string;
  label: string;
  sampleText: string;
  category: 'core' | 'pairs' | 'singles';
}

export const DIALECT_RECORD_PRESETS: DialectClipSpec[] = [
  { key: 'pair_4', label: '对四', sampleText: '对儿四！', category: 'core' },
  { key: 'pair_5', label: '对五', sampleText: '对儿五！', category: 'core' },
  { key: 'pair_A', label: '对尖(A)', sampleText: '对儿尖！', category: 'core' },
  { key: 'pair_2', label: '对二', sampleText: '对儿二！', category: 'core' },
  { key: 'pair_3', label: '对三', sampleText: '对儿三！', category: 'core' },
  { key: 'red_five', label: '对红五', sampleText: '对儿红五！通杀咧！', category: 'core' },
  { key: 'qizha', label: '对红四启炸', sampleText: '对儿红四！启走咧！', category: 'core' },
  { key: 'bomb_3', label: '三张炸弹', sampleText: '炸咧！', category: 'core' },
  { key: 'bomb_4', label: '四张轰', sampleText: '四张轰！炸翻天！', category: 'core' },
  { key: 'joker_pair', label: '双王', sampleText: '双王炸咧！', category: 'core' },
  { key: 'straight', label: '顺子', sampleText: '顺子儿！', category: 'core' },
  { key: 'double_straight', label: '连对', sampleText: '连对儿！', category: 'core' },
  { key: 'pass', label: '不出/过', sampleText: '要不起，过咧！', category: 'core' },
  { key: 'baodan', label: '报单', sampleText: '报单咧，就剩一张！', category: 'core' },
];

const HUANGHUA_RANK_SINGLE: Record<Rank, string> = {
  '4': '单四',
  '5': '单五',
  '6': '单六',
  '7': '单七',
  '8': '单八',
  '9': '单九',
  '10': '单十',
  J: '钩儿',
  Q: '圈儿',
  K: '老K',
  A: '尖儿',
  '2': '单二',
  '3': '单三',
  SJ: '小王',
  BJ: '大王',
};

const HUANGHUA_RANK_PAIR: Record<Rank, string> = {
  '4': '对儿四',
  '5': '对儿五',
  '6': '对儿六',
  '7': '对儿七',
  '8': '对儿八',
  '9': '对儿九',
  '10': '对儿十',
  J: '对儿钩',
  Q: '对儿圈',
  K: '对儿老K',
  A: '对儿尖',
  '2': '对儿二',
  '3': '对儿三',
  SJ: '双王',
  BJ: '双王',
};

const HUANGHUA_RANK_BOMB: Record<Rank, string> = {
  '4': '四',
  '5': '五',
  '6': '六',
  '7': '七',
  '8': '八',
  '9': '九',
  '10': '十',
  J: '钩',
  Q: '圈',
  K: 'K',
  A: '尖',
  '2': '二',
  '3': '三',
  SJ: '王',
  BJ: '王',
};

const PASS_PHRASES = ['要不起！', '过咧！', '不要！', '管不上，过！'];

class DialectVoiceManager {
  private customClips: Record<string, string> = {};
  private clipPlayer: HTMLAudioElement | null = null;
  private passIdx = 0;

  constructor() {
    this.loadClips();
  }

  private loadClips(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(CUSTOM_CLIPS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.customClips = parsed;
        }
      }
    } catch {
      this.customClips = {};
    }
  }

  private persistClips(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(
        CUSTOM_CLIPS_STORAGE_KEY,
        JSON.stringify(this.customClips)
      );
    } catch {
      // storage quota full
    }
  }

  hasCustomClip(key: string): boolean {
    return Boolean(this.customClips[key]);
  }

  getRecordedCount(): number {
    return Object.keys(this.customClips).length;
  }

  saveCustomClip(key: string, audioBase64: string): void {
    this.customClips[key] = audioBase64;
    this.persistClips();
  }

  deleteCustomClip(key: string): void {
    delete this.customClips[key];
    this.persistClips();
  }

  clearAllCustomClips(): void {
    this.customClips = {};
    this.persistClips();
  }

  playClipByKey(key: string, fallbackText?: string): void {
    if (soundManager.isMuted() || !soundManager.isVoiceEnabled()) return;

    const customBase64 = this.customClips[key];
    if (customBase64) {
      this.playBase64Wav(customBase64);
      return;
    }

    if (fallbackText) {
      this.speakHuanghuaPhrase(fallbackText);
    }
  }

  announcePattern(pattern: CardPattern): void {
    if (soundManager.isMuted() || !soundManager.isVoiceEnabled()) return;
    const rank = pattern.cards[0]?.rank;

    switch (pattern.type) {
      case 'SINGLE': {
        const key = `single_${rank}`;
        const phrase = rank ? HUANGHUA_RANK_SINGLE[rank] : pattern.label;
        this.playClipByKey(key, phrase);
        break;
      }
      case 'PAIR': {
        // Note: 对红四 after Qizha has label containing '启炸'
        if (pattern.label.includes('启炸')) {
          this.playClipByKey('qizha', '对儿红四！启走咧！');
          return;
        }
        const key = `pair_${rank}`;
        const phrase = rank ? HUANGHUA_RANK_PAIR[rank] : pattern.label;
        this.playClipByKey(key, phrase);
        break;
      }
      case 'STRAIGHT':
        this.playClipByKey('straight', '顺子儿！');
        break;
      case 'DOUBLE_STRAIGHT':
        this.playClipByKey('double_straight', '连对儿！');
        break;
      case 'BOMB_3':
        this.playClipByKey(
          'bomb_3',
          `炸咧！三个${rank ? HUANGHUA_RANK_BOMB[rank] : ''}`
        );
        break;
      case 'BOMB_4':
        this.playClipByKey(
          'bomb_4',
          `四张轰！四个${rank ? HUANGHUA_RANK_BOMB[rank] : ''}`
        );
        break;
      case 'JOKER_PAIR':
        this.playClipByKey('joker_pair', '双王炸咧！');
        break;
      case 'RED_FIVE_PAIR':
        this.playClipByKey('red_five', '对儿红五！通杀咧！');
        break;
      case 'QIZHA':
        this.playClipByKey('qizha', '对儿红四！启走咧！');
        break;
    }
  }

  announcePass(): void {
    const phrase = PASS_PHRASES[this.passIdx % PASS_PHRASES.length];
    this.passIdx += 1;
    this.playClipByKey('pass', phrase);
  }

  announceBaodan(): void {
    this.playClipByKey('baodan', '报单咧！就剩一张！');
  }

  announceJiefeng(): void {
    this.playClipByKey('jiefeng', '接风领牌咧！');
  }

  previewKey(key: string, sampleText: string): void {
    voiceIntercom.unlockPlayback();
    const customBase64 = this.customClips[key];
    if (customBase64) {
      this.playBase64Wav(customBase64);
    } else {
      this.speakHuanghuaPhrase(sampleText);
    }
  }

  private playBase64Wav(audioBase64: string): void {
    try {
      if (!this.clipPlayer) {
        this.clipPlayer = new Audio();
        // @ts-expect-error playsInline on iOS Safari
        this.clipPlayer.playsInline = true;
      }
      const el = this.clipPlayer;
      el.pause();
      el.currentTime = 0;
      el.volume = 1.0;
      el.src = `data:audio/wav;base64,${audioBase64}`;
      el.play().catch(() => {});
    } catch {
      // ignore
    }
  }

  private pickNorthernChineseVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return null;
    }
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    // Prefer northern Mandarin / regional Hebei-adjacent voices (Shandong / Liaoning / Dongbei) if installed on iOS/macOS
    const preferredPatterns = [
      /shandong|liaoning|dongbei|hebei|tianjin|beijing/i,
      /山东|东北|辽宁|天津|北京/i,
      /tingting|yunjian|yunxi|xiaoxiao|sinji/i,
    ];
    const zhVoices = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('zh')
    );

    for (const pat of preferredPatterns) {
      const hit = zhVoices.find(
        (v) => pat.test(v.name) || pat.test(v.voiceURI)
      );
      if (hit) return hit;
    }
    return (
      zhVoices.find((v) => v.lang.toLowerCase() === 'zh-cn') ??
      zhVoices[0] ??
      null
    );
  }

  private speakHuanghuaPhrase(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const voice = this.pickNorthernChineseVoice();
      if (voice) utter.voice = voice;
      utter.lang = voice?.lang || 'zh-CN';
      // Punchy northern card-table cadence
      utter.rate = 1.14;
      utter.pitch = 0.96;
      utter.volume = 0.92;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore
    }
  }
}

export const dialectVoice = new DialectVoiceManager();
