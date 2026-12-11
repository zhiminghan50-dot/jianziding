import { io, type Socket } from 'socket.io-client';
import type {
  RoomConfig,
  RoomPublicState,
  VoiceBroadcastPayload,
} from '../../shared/types.ts';

const PLAYER_ID_KEY = 'jzd_player_id';
const PROFILE_KEY = 'jzd_profile';
const SERVER_URL_KEY = 'jzd_server_url';
const LAST_ROOM_KEY = 'jzd_last_room';

export interface PlayerProfile {
  name: string;
  avatar: string;
}

export const AVATAR_CHOICES = ['🦁', '🐯', '🦊', '🐼', '🦅', '🐲', '🐱', '🤠', '😎', '🀄'];

export function getOrCreatePlayerId(): string {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.name === 'string') {
        return {
          name: parsed.name.slice(0, 12) || '黄骅牌友',
          avatar: parsed.avatar || '🦁',
        };
      }
    }
  } catch {
    // ignore
  }
  return { name: '黄骅牌友', avatar: '🦁' };
}

export function saveProfile(profile: PlayerProfile): void {
  localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export function isNativeCapacitor(): boolean {
  return (
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'ionic:' ||
      // @ts-expect-error Capacitor global on native runtime
      Boolean(window.Capacitor?.isNativePlatform?.()))
  );
}

const DEFAULT_NATIVE_SERVER_URL = (
  import.meta.env.VITE_DEFAULT_SERVER_URL || ''
)
  .trim()
  .replace(/\/+$/, '');

export function getSavedServerUrl(): string {
  const saved = localStorage.getItem(SERVER_URL_KEY);
  if (saved) return saved;
  if (isNativeCapacitor()) {
    return DEFAULT_NATIVE_SERVER_URL;
  }
  return window.location.origin;
}

export function saveServerUrl(url: string): void {
  const trimmed = url.trim().replace(/\/+$/, '');
  if (trimmed) {
    localStorage.setItem(SERVER_URL_KEY, trimmed);
  } else {
    localStorage.removeItem(SERVER_URL_KEY);
  }
}

export function saveLastRoom(code: string | null): void {
  if (code) {
    localStorage.setItem(LAST_ROOM_KEY, code);
  } else {
    localStorage.removeItem(LAST_ROOM_KEY);
  }
}

export function getLastRoom(): string | null {
  return localStorage.getItem(LAST_ROOM_KEY);
}

class GameSocketClient {
  private socket: Socket | null = null;
  private currentUrl = '';
  private stateListeners = new Set<(state: RoomPublicState) => void>();
  private connListeners = new Set<(connected: boolean) => void>();
  private voiceListeners = new Set<(payload: VoiceBroadcastPayload) => void>();

  connect(serverUrl?: string): Socket {
    const targetUrl = (serverUrl ?? getSavedServerUrl()) || window.location.origin;
    if (this.socket && this.currentUrl === targetUrl) {
      if (!this.socket.connected) this.socket.connect();
      return this.socket;
    }

    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
    }

    this.currentUrl = targetUrl;
    const s = io(targetUrl, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 800,
      reconnectionAttempts: Infinity,
    });

    s.on('connect', () => {
      this.connListeners.forEach((fn) => fn(true));
    });
    s.on('disconnect', () => {
      this.connListeners.forEach((fn) => fn(false));
    });
    s.on('room:state', (state: RoomPublicState) => {
      this.stateListeners.forEach((fn) => fn(state));
    });
    s.on('room:voice', (payload: VoiceBroadcastPayload) => {
      this.voiceListeners.forEach((fn) => fn(payload));
    });

    this.socket = s;
    return s;
  }

  getServerBaseUrl(): string {
    return this.currentUrl || getSavedServerUrl() || window.location.origin;
  }

  isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  onState(fn: (state: RoomPublicState) => void): () => void {
    this.stateListeners.add(fn);
    return () => this.stateListeners.delete(fn);
  }

  onConnectionChange(fn: (connected: boolean) => void): () => void {
    this.connListeners.add(fn);
    return () => this.connListeners.delete(fn);
  }

  onVoice(fn: (payload: VoiceBroadcastPayload) => void): () => void {
    this.voiceListeners.add(fn);
    return () => this.voiceListeners.delete(fn);
  }

  private emitAck<TRes>(event: string, payload?: unknown): Promise<TRes> {
    const sock = this.connect();
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('服务器连接超时，请检查网络或服务器地址'));
      }, 6000);
      sock.emit(event, payload, (res: TRes) => {
        clearTimeout(timeout);
        resolve(res);
      });
    });
  }

  createRoom(params: {
    name: string;
    avatar: string;
    config: RoomConfig;
    quickSolo?: boolean;
  }): Promise<{ ok: true; roomCode: string } | { ok: false; error: string }> {
    return this.emitAck('room:create', {
      playerId: getOrCreatePlayerId(),
      ...params,
    });
  }

  joinRoom(params: {
    roomCode: string;
    name: string;
    avatar: string;
  }): Promise<{ ok: true; roomCode: string } | { ok: false; error: string }> {
    return this.emitAck('room:join', {
      playerId: getOrCreatePlayerId(),
      ...params,
    });
  }

  updateConfig(
    config: Partial<RoomConfig>
  ): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('room:updateConfig', config);
  }

  toggleAI(seatIndex: number): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('room:toggleAI', { seatIndex });
  }

  fillAI(): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('room:fillAI', {});
  }

  toggleReady(): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('room:ready', {});
  }

  startGame(autoFillAI = false): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('room:start', { autoFillAI });
  }

  bid(want: boolean): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('game:bid', { want });
  }

  callFriend(cardId: string | null): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('game:callFriend', { cardId });
  }

  play(cardIds: string[]): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('game:play', { cardIds });
  }

  pass(): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('game:pass', {});
  }

  sendChat(text: string): void {
    this.connect().emit('room:chat', { text });
  }

  sendVoice(
    audioBase64: string,
    durationMs: number
  ): Promise<{ ok: boolean; error?: string }> {
    return this.emitAck('room:voice', { audioBase64, durationMs });
  }

  leaveRoom(): void {
    saveLastRoom(null);
    this.socket?.emit('room:leave');
  }
}

export const gameSocket = new GameSocketClient();
