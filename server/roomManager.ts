import type { Server, Socket } from 'socket.io';
import {
  buildPublicStateForSeat,
  createInitialEngineState,
  passTurn,
  playCards,
  startNewRound,
  submitBid,
  submitCallFriend,
  type EngineState,
} from '../shared/engine.ts';
import type {
  ChatMessage,
  PlayerCount,
  RoomConfig,
  RoomInternalSeat,
  TotalRoundsOption,
} from '../shared/types.ts';
import { decideAIBid, decideAICallFriend, decideAIMove } from './ai.ts';

const BOT_PROFILES = [
  { name: '黄骅老炮', avatar: '🦁' },
  { name: '渤海牌王', avatar: '🐯' },
  { name: '港城阿强', avatar: '🦊' },
  { name: '冬枣小哥', avatar: '🐼' },
  { name: '旧城牌圣', avatar: '🦅' },
  { name: '沧州小美', avatar: '🐱' },
];

interface ManagedRoom {
  engine: EngineState;
  chat: ChatMessage[];
  aiTimer: NodeJS.Timeout | null;
  actionSeq: number;
  lastActivity: number;
  turnDeadline: number | null;
}

export class RoomManager {
  private rooms = new Map<string, ManagedRoom>();
  private socketToRoom = new Map<
    string,
    { roomCode: string; seatIndex: number; playerId: string }
  >();
  private io: Server;

  constructor(io: Server) {
    this.io = io;

    // Periodic cleanup of stale rooms (inactive > 45 min with no online humans)
    const cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [code, room] of this.rooms.entries()) {
        const hasOnlineHuman = room.engine.seats.some(
          (s) => s && !s.isAI && s.connected
        );
        if (!hasOnlineHuman && now - room.lastActivity > 45 * 60 * 1000) {
          this.clearTimer(room);
          this.rooms.delete(code);
        }
      }
    }, 5 * 60 * 1000);
    cleanupTimer.unref();
  }

  private generateRoomCode(): string {
    for (let i = 0; i < 100; i++) {
      const code = String(Math.floor(100000 + Math.random() * 900000));
      if (!this.rooms.has(code)) return code;
    }
    return String(Date.now()).slice(-6);
  }

  private clearTimer(room: ManagedRoom): void {
    if (room.aiTimer) {
      clearTimeout(room.aiTimer);
      room.aiTimer = null;
    }
  }

  private makeSeat(
    seatIndex: number,
    id: string,
    socketId: string | null,
    name: string,
    avatar: string,
    isAI: boolean,
    isHost: boolean
  ): RoomInternalSeat {
    return {
      seatIndex,
      id,
      socketId,
      name: name.trim().slice(0, 12) || `玩家${seatIndex + 1}`,
      avatar: avatar || '🀄',
      isAI,
      isHost,
      connected: true,
      ready: isAI || isHost,
      score: 0,
      stats: { wins: 0, bombs: 0, qizhas: 0, firstOuts: 0 },
      hand: [],
      team: null,
      teamRevealed: false,
      finishOrder: null,
      lastAction: null,
    };
  }

  createRoom(
    socket: Socket,
    payload: {
      playerId: string;
      name: string;
      avatar: string;
      config: RoomConfig;
      quickSolo?: boolean;
    }
  ): { ok: true; roomCode: string } | { ok: false; error: string } {
    this.leaveCurrentRoom(socket);

    const allowedRounds: TotalRoundsOption[] = [0, 4, 8, 12, 16];
    const totalRounds = allowedRounds.includes(
      payload.config.totalRounds as TotalRoundsOption
    )
      ? (payload.config.totalRounds as TotalRoundsOption)
      : 8;

    const config: RoomConfig = {
      playerCount: ([3, 4, 5, 6].includes(payload.config.playerCount)
        ? payload.config.playerCount
        : 4) as PlayerCount,
      winMode:
        payload.config.winMode === 'ALL_OUT' ? 'ALL_OUT' : 'FIRST_OUT',
      teamVisibility:
        payload.config.teamVisibility === 'OPEN' ? 'OPEN' : 'HIDDEN',
      allowDoubling: payload.config.allowDoubling !== false,
      totalRounds,
    };

    const roomCode = this.generateRoomCode();
    const engine = createInitialEngineState(roomCode, config);
    engine.seats[0] = this.makeSeat(
      0,
      payload.playerId,
      socket.id,
      payload.name,
      payload.avatar,
      false,
      true
    );

    const room: ManagedRoom = {
      engine,
      chat: [],
      aiTimer: null,
      actionSeq: 0,
      lastActivity: Date.now(),
      turnDeadline: null,
    };

    this.rooms.set(roomCode, room);
    socket.join(roomCode);
    this.socketToRoom.set(socket.id, {
      roomCode,
      seatIndex: 0,
      playerId: payload.playerId,
    });

    if (payload.quickSolo) {
      this.fillAISeatsInternal(room);
      startNewRound(room.engine);
      this.afterStateChange(room);
    } else {
      this.broadcastState(room);
    }

    return { ok: true, roomCode };
  }

  joinRoom(
    socket: Socket,
    payload: {
      roomCode: string;
      playerId: string;
      name: string;
      avatar: string;
    }
  ): { ok: true; roomCode: string } | { ok: false; error: string } {
    const code = (payload.roomCode || '').trim();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: '房间不存在或已解散，请核对 6 位房间号' };
    }

    // Check reconnect to existing seat by playerId
    const existingSeat = room.engine.seats.find(
      (s) => s && !s.isAI && s.id === payload.playerId
    );
    if (existingSeat) {
      this.leaveCurrentRoom(socket, true);
      existingSeat.socketId = socket.id;
      existingSeat.connected = true;
      if (payload.name.trim()) {
        existingSeat.name = payload.name.trim().slice(0, 12);
      }
      if (payload.avatar) {
        existingSeat.avatar = payload.avatar;
      }
      socket.join(code);
      this.socketToRoom.set(socket.id, {
        roomCode: code,
        seatIndex: existingSeat.seatIndex,
        playerId: payload.playerId,
      });
      room.lastActivity = Date.now();
      this.broadcastState(room);
      return { ok: true, roomCode: code };
    }

    if (room.engine.phase !== 'LOBBY') {
      return { ok: false, error: '牌局已经开始，暂时无法中途加入' };
    }

    // Find first empty seat; if none, replace an AI seat so real friends can always join
    let targetIndex = room.engine.seats.findIndex((s) => s === null);
    if (targetIndex === -1) {
      targetIndex = room.engine.seats.findIndex((s) => s !== null && s.isAI);
    }
    if (targetIndex === -1) {
      return { ok: false, error: '房间已满' };
    }

    this.leaveCurrentRoom(socket);

    room.engine.seats[targetIndex] = this.makeSeat(
      targetIndex,
      payload.playerId,
      socket.id,
      payload.name,
      payload.avatar,
      false,
      false
    );
    room.engine.seats[targetIndex]!.ready = true;
    room.lastActivity = Date.now();

    socket.join(code);
    this.socketToRoom.set(socket.id, {
      roomCode: code,
      seatIndex: targetIndex,
      playerId: payload.playerId,
    });

    this.pushSystemChat(room, `${room.engine.seats[targetIndex]!.name} 加入了牌桌`);
    this.broadcastState(room);
    return { ok: true, roomCode: code };
  }

  updateConfig(
    socket: Socket,
    nextConfig: Partial<RoomConfig>
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;
    if (!seat.isHost) return { ok: false, error: '只有房主可以修改规则' };
    if (room.engine.phase !== 'LOBBY') {
      return { ok: false, error: '对局进行中无法修改规则' };
    }

    const prevCount = room.engine.config.playerCount;
    const newCount = (
      nextConfig.playerCount && [3, 4, 5, 6].includes(nextConfig.playerCount)
        ? nextConfig.playerCount
        : prevCount
    ) as PlayerCount;

    if (newCount !== prevCount) {
      const humanSeats = room.engine.seats.filter(
        (s): s is RoomInternalSeat => s !== null && !s.isAI
      );
      if (humanSeats.length > newCount) {
        return {
          ok: false,
          error: `当前已有 ${humanSeats.length} 位真人玩家，无法缩减为 ${newCount} 人局`,
        };
      }
      const newSeats: (RoomInternalSeat | null)[] = Array.from(
        { length: newCount },
        () => null
      );
      humanSeats.forEach((h, idx) => {
        h.seatIndex = idx;
        newSeats[idx] = h;
        if (h.socketId) {
          this.socketToRoom.set(h.socketId, {
            roomCode: room.engine.roomCode,
            seatIndex: idx,
            playerId: h.id,
          });
        }
      });
      room.engine.seats = newSeats;
      room.engine.config.playerCount = newCount;
    }

    if (nextConfig.winMode === 'FIRST_OUT' || nextConfig.winMode === 'ALL_OUT') {
      room.engine.config.winMode = nextConfig.winMode;
    }
    if (
      nextConfig.teamVisibility === 'HIDDEN' ||
      nextConfig.teamVisibility === 'OPEN'
    ) {
      room.engine.config.teamVisibility = nextConfig.teamVisibility;
    }
    if (typeof nextConfig.allowDoubling === 'boolean') {
      room.engine.config.allowDoubling = nextConfig.allowDoubling;
    }
    if (
      nextConfig.totalRounds !== undefined &&
      [0, 4, 8, 12, 16].includes(nextConfig.totalRounds)
    ) {
      room.engine.config.totalRounds = nextConfig.totalRounds;
    }

    room.lastActivity = Date.now();
    this.broadcastState(room);
    return { ok: true };
  }

  toggleAISeat(
    socket: Socket,
    targetSeatIndex: number
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;
    if (!seat.isHost) return { ok: false, error: '只有房主可以增减 AI' };
    if (room.engine.phase !== 'LOBBY') {
      return { ok: false, error: '仅在等待大厅可调整 AI' };
    }
    if (
      targetSeatIndex < 0 ||
      targetSeatIndex >= room.engine.config.playerCount
    ) {
      return { ok: false, error: '座位号无效' };
    }

    const existing = room.engine.seats[targetSeatIndex];
    if (existing && !existing.isAI) {
      return { ok: false, error: '该座位是真人玩家' };
    }

    if (existing && existing.isAI) {
      room.engine.seats[targetSeatIndex] = null;
    } else {
      const profile = this.pickBotProfile(room);
      room.engine.seats[targetSeatIndex] = this.makeSeat(
        targetSeatIndex,
        `ai_${room.engine.roomCode}_${targetSeatIndex}_${Date.now()}`,
        null,
        profile.name,
        profile.avatar,
        true,
        false
      );
    }

    room.lastActivity = Date.now();
    this.broadcastState(room);
    return { ok: true };
  }

  fillAllAI(socket: Socket): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;
    if (!seat.isHost) return { ok: false, error: '只有房主可补 AI' };
    if (room.engine.phase !== 'LOBBY') {
      return { ok: false, error: '当前不在大厅' };
    }

    this.fillAISeatsInternal(room);
    room.lastActivity = Date.now();
    this.broadcastState(room);
    return { ok: true };
  }

  private fillAISeatsInternal(room: ManagedRoom): void {
    for (let i = 0; i < room.engine.config.playerCount; i++) {
      if (!room.engine.seats[i]) {
        const profile = this.pickBotProfile(room);
        room.engine.seats[i] = this.makeSeat(
          i,
          `ai_${room.engine.roomCode}_${i}_${Date.now()}`,
          null,
          profile.name,
          profile.avatar,
          true,
          false
        );
      }
    }
  }

  private pickBotProfile(room: ManagedRoom): { name: string; avatar: string } {
    const used = new Set(
      room.engine.seats.filter(Boolean).map((s) => s!.name)
    );
    const available = BOT_PROFILES.find((p) => !used.has(p.name));
    if (available) return available;
    return {
      name: `AI牌友${Math.floor(Math.random() * 90 + 10)}`,
      avatar: '🤖',
    };
  }

  toggleReady(socket: Socket): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;
    if (room.engine.phase !== 'LOBBY' && room.engine.phase !== 'FINISHED') {
      return { ok: false, error: '对局中无需准备' };
    }
    seat.ready = !seat.ready;
    room.lastActivity = Date.now();
    this.broadcastState(room);
    return { ok: true };
  }

  startGame(
    socket: Socket,
    autoFillAI = false
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;
    if (!seat.isHost) return { ok: false, error: '只有房主可以开始游戏' };
    if (room.engine.phase !== 'LOBBY' && room.engine.phase !== 'FINISHED') {
      return { ok: false, error: '牌局正在进行中' };
    }

    if (autoFillAI) {
      this.fillAISeatsInternal(room);
    }

    const emptySeats = room.engine.seats.filter((s) => s === null).length;
    if (emptySeats > 0) {
      return {
        ok: false,
        error: `还差 ${emptySeats} 位玩家，可邀请好友或点击“补 AI”`,
      };
    }

    try {
      startNewRound(room.engine);
      this.afterStateChange(room);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '开局失败',
      };
    }
  }

  handleBid(
    socket: Socket,
    wantLandlord: boolean
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;

    try {
      submitBid(room.engine, seat.seatIndex, wantLandlord);
      this.afterStateChange(room);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '叫庄失败',
      };
    }
  }

  handleCallFriend(
    socket: Socket,
    cardId: string | null
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;

    try {
      submitCallFriend(room.engine, seat.seatIndex, cardId);
      this.afterStateChange(room);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '指定队友失败',
      };
    }
  }

  handlePlay(
    socket: Socket,
    cardIds: string[]
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;

    try {
      playCards(room.engine, seat.seatIndex, cardIds);
      this.afterStateChange(room);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '出牌失败',
      };
    }
  }

  handlePass(socket: Socket): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };
    const { room, seat } = ctx;

    try {
      passTurn(room.engine, seat.seatIndex);
      this.afterStateChange(room);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : '无法不出',
      };
    }
  }

  handleChat(socket: Socket, text: string): void {
    const ctx = this.getContext(socket);
    if (!ctx) return;
    const clean = (text || '').trim().slice(0, 60);
    if (!clean) return;
    const msg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      seatIndex: ctx.seat.seatIndex,
      senderName: ctx.seat.name,
      text: clean,
      timestamp: Date.now(),
    };
    ctx.room.chat = [...ctx.room.chat.slice(-24), msg];
    ctx.room.lastActivity = Date.now();
    this.broadcastState(ctx.room);
  }

  handleVoice(
    socket: Socket,
    payload: {
      audioBase64?: string;
      audio?: Buffer | Uint8Array | ArrayBuffer;
      durationMs: number;
    }
  ): { ok: boolean; error?: string } {
    const ctx = this.getContext(socket);
    if (!ctx) return { ok: false, error: '未在房间内' };

    let audioBase64 = typeof payload?.audioBase64 === 'string' ? payload.audioBase64 : '';
    if (!audioBase64 && payload?.audio) {
      const buf = Buffer.isBuffer(payload.audio)
        ? payload.audio
        : payload.audio instanceof ArrayBuffer
        ? Buffer.from(payload.audio)
        : Buffer.from(
            payload.audio.buffer,
            payload.audio.byteOffset,
            payload.audio.byteLength
          );
      audioBase64 = buf.toString('base64');
    }

    if (!audioBase64 || audioBase64.length < 120) {
      return { ok: false, error: '录音时间太短或无声音' };
    }
    if (audioBase64.length > 1.6 * 1024 * 1024) {
      return { ok: false, error: '语音太长，请控制在 12 秒以内' };
    }

    const durationMs = Math.max(
      300,
      Math.min(15000, Math.round(Number(payload.durationMs) || 1000))
    );
    ctx.room.lastActivity = Date.now();

    this.io.to(ctx.room.engine.roomCode).emit('room:voice', {
      id: `voice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      seatIndex: ctx.seat.seatIndex,
      senderName: ctx.seat.name,
      avatar: ctx.seat.avatar,
      durationMs,
      audioBase64,
    });

    return { ok: true };
  }

  leaveCurrentRoom(socket: Socket, keepSeatOnReconnect = false): void {
    const mapping = this.socketToRoom.get(socket.id);
    if (!mapping) return;
    this.socketToRoom.delete(socket.id);
    socket.leave(mapping.roomCode);

    const room = this.rooms.get(mapping.roomCode);
    if (!room) return;
    const seat = room.engine.seats[mapping.seatIndex];
    if (!seat) return;

    if (keepSeatOnReconnect) {
      return;
    }

    if (room.engine.phase === 'LOBBY') {
      const wasHost = seat.isHost;
      room.engine.seats[mapping.seatIndex] = null;

      // Transfer host to another human if host left
      const remainingHumans = room.engine.seats.filter(
        (s): s is RoomInternalSeat => s !== null && !s.isAI
      );
      if (remainingHumans.length === 0) {
        this.clearTimer(room);
        this.rooms.delete(mapping.roomCode);
        return;
      }
      if (wasHost) {
        remainingHumans[0].isHost = true;
        remainingHumans[0].ready = true;
      }
      this.pushSystemChat(room, `${seat.name} 离开了房间`);
      this.broadcastState(room);
    } else {
      // Mid-game disconnect/leave: mark disconnected so they can reconnect seamlessly
      seat.connected = false;
      seat.socketId = null;
      this.broadcastState(room);
    }
  }

  handleDisconnect(socket: Socket): void {
    const mapping = this.socketToRoom.get(socket.id);
    if (!mapping) return;
    this.socketToRoom.delete(socket.id);
    const room = this.rooms.get(mapping.roomCode);
    if (!room) return;
    const seat = room.engine.seats[mapping.seatIndex];
    if (!seat) return;

    seat.connected = false;
    seat.socketId = null;
    this.broadcastState(room);
  }

  private getContext(
    socket: Socket
  ): { room: ManagedRoom; seat: RoomInternalSeat } | null {
    const mapping = this.socketToRoom.get(socket.id);
    if (!mapping) return null;
    const room = this.rooms.get(mapping.roomCode);
    if (!room) return null;
    const seat = room.engine.seats[mapping.seatIndex];
    if (!seat) return null;
    return { room, seat };
  }

  private pushSystemChat(room: ManagedRoom, text: string): void {
    room.chat = [
      ...room.chat.slice(-24),
      {
        id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        seatIndex: -1,
        senderName: '牌桌播报',
        text,
        timestamp: Date.now(),
      },
    ];
  }

  private afterStateChange(room: ManagedRoom): void {
    this.clearTimer(room);
    room.actionSeq += 1;
    room.lastActivity = Date.now();
    room.turnDeadline =
      room.engine.phase === 'PLAYING' ||
      room.engine.phase === 'BIDDING' ||
      room.engine.phase === 'CALL_FRIEND'
        ? Date.now() + 30_000
        : null;

    this.broadcastState(room);
    this.scheduleAIIfNeeded(room);
  }

  private scheduleAIIfNeeded(room: ManagedRoom): void {
    const engine = room.engine;
    const actorIndex = engine.currentTurn;
    if (actorIndex === null) return;
    const actor = engine.seats[actorIndex];
    if (!actor || !actor.isAI) return;

    const seq = room.actionSeq;
    const delayMs =
      engine.phase === 'PLAYING'
        ? engine.lastFX &&
          ['BOMB_4', 'JOKER_PAIR', 'RED_FIVE_PAIR', 'QIZHA'].includes(
            engine.lastFX.type
          )
          ? 1450
          : 820
        : 750;

    room.aiTimer = setTimeout(() => {
      if (room.actionSeq !== seq) return;
      try {
        if (engine.phase === 'BIDDING') {
          const want = decideAIBid(actor.hand);
          submitBid(engine, actorIndex, want);
          this.afterStateChange(room);
        } else if (engine.phase === 'CALL_FRIEND') {
          const chosen = decideAICallFriend(engine, actorIndex);
          submitCallFriend(engine, actorIndex, chosen);
          this.afterStateChange(room);
        } else if (engine.phase === 'PLAYING') {
          const decision = decideAIMove(engine, actorIndex);
          if (decision === 'PASS') {
            passTurn(engine, actorIndex);
          } else {
            playCards(engine, actorIndex, decision);
          }
          this.afterStateChange(room);
        }
      } catch (err) {
        console.error('[AI turn error]', err);
      }
    }, delayMs);
  }

  private broadcastState(room: ManagedRoom): void {
    for (const seat of room.engine.seats) {
      if (!seat || seat.isAI || !seat.socketId) continue;
      const publicState = buildPublicStateForSeat(
        room.engine,
        seat.seatIndex,
        room.chat,
        room.turnDeadline
      );
      this.io.to(seat.socketId).emit('room:state', publicState);
    }
  }
}
