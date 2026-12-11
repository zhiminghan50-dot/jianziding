import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Lightbulb,
  LogOut,
  MessageCircle,
  Mic,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { analyzePattern, canBeat, findBeatingMoves } from '../../shared/patterns.ts';
import type {
  FXEvent,
  PlayerCount,
  RoomPublicState,
  VoiceBroadcastPayload,
} from '../../shared/types.ts';
import { dialectVoice } from '../services/dialectVoice.ts';
import { gameSocket } from '../services/socket.ts';
import { soundManager } from '../services/sound.ts';
import { voiceIntercom } from '../services/voice.ts';
import { CallFriendModal } from './CallFriendModal.tsx';
import { CardHand } from './CardHand.tsx';
import { PlayingCard } from './PlayingCard.tsx';
import { SeatPanel } from './SeatPanel.tsx';
import { SettlementModal } from './SettlementModal.tsx';
import { SeatFXBurst } from './SpecialFXOverlay.tsx';
import { VoiceTalkButton } from './VoiceTalkButton.tsx';

interface TableScreenProps {
  state: RoomPublicState;
  onLeave: () => void;
  onOpenRules: () => void;
  onOpenDialect: () => void;
}

const QUICK_CHATS = [
  '快点儿吧，我等得花儿都谢了！',
  '队友给力，配合漂亮！',
  '小心我的对红四启炸！',
  '对红五在手，天下我有！',
  '这牌顶得太狠了！',
  '再来一局，决战到天亮！',
];

interface OpponentSlotSpec {
  style: React.CSSProperties;
  side: 'left' | 'right' | 'top';
}

function getLandscapeOpponentSlots(playerCount: PlayerCount): OpponentSlotSpec[] {
  switch (playerCount) {
    case 3:
      return [
        { style: { right: 14, top: '20%' }, side: 'right' },
        { style: { left: 14, top: '20%' }, side: 'left' },
      ];
    case 4:
      return [
        { style: { right: 12, top: '34%' }, side: 'right' },
        {
          style: { left: '50%', top: 4, transform: 'translateX(-50%)' },
          side: 'top',
        },
        { style: { left: 12, top: '34%' }, side: 'left' },
      ];
    case 5:
      return [
        { style: { right: 10, top: '42%' }, side: 'right' },
        { style: { right: '20%', top: 4 }, side: 'top' },
        { style: { left: '20%', top: 4 }, side: 'top' },
        { style: { left: 10, top: '42%' }, side: 'left' },
      ];
    case 6:
      return [
        { style: { right: 10, top: '52%' }, side: 'right' },
        { style: { right: 10, top: '8%' }, side: 'right' },
        {
          style: { left: '50%', top: 4, transform: 'translateX(-50%)' },
          side: 'top',
        },
        { style: { left: 10, top: '8%' }, side: 'left' },
        { style: { left: 10, top: '52%' }, side: 'left' },
      ];
  }
}

export const TableScreen: React.FC<TableScreenProps> = ({
  state,
  onLeave,
  onOpenRules,
  onOpenDialect,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hintIndex, setHintIndex] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(soundManager.isMuted());
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [shakeClass, setShakeClass] = useState('');
  const [countdown, setCountdown] = useState<number | null>(null);
  const [liveFX, setLiveFX] = useState<FXEvent | null>(null);
  const [speakingSeat, setSpeakingSeat] = useState<number | null>(null);
  const [latestVoice, setLatestVoice] = useState<{
    payload: VoiceBroadcastPayload;
    isMine: boolean;
    needsTap: boolean;
  } | null>(null);

  const lastFxIdRef = useRef<string | null>(null);
  const lastPhaseRef = useRef(state.phase);
  const lastTrickKeyRef = useRef<string>('');
  const prevPassSigRef = useRef<string>('');

  const me = state.seats[state.mySeatIndex];
  const isMyTurn =
    state.phase === 'PLAYING' && state.currentTurn === state.mySeatIndex;
  const isMyBid =
    state.phase === 'BIDDING' &&
    state.bidState?.currentBidder === state.mySeatIndex;

  // Room-wide voice listener: plays all incoming voices (skipping own echo) + shows tap-to-replay pill!
  useEffect(() => {
    let clearVoiceTimer: number | null = null;
    const offVoice = gameSocket.onVoice((payload) => {
      const isMine = payload.seatIndex === state.mySeatIndex;
      setLatestVoice({ payload, isMine, needsTap: false });
      if (clearVoiceTimer !== null) window.clearTimeout(clearVoiceTimer);
      clearVoiceTimer = window.setTimeout(() => {
        setLatestVoice((cur) => (cur?.payload.id === payload.id ? null : cur));
      }, 20000);

      if (isMine) {
        setSpeakingSeat(payload.seatIndex);
        window.setTimeout(() => {
          setSpeakingSeat((cur) => (cur === payload.seatIndex ? null : cur));
        }, Math.min(payload.durationMs, 2200));
        return;
      }

      voiceIntercom.enqueuePlayback(
        payload,
        (p) => setSpeakingSeat(p.seatIndex),
        (p, blocked) => {
          setSpeakingSeat((cur) => (cur === p.seatIndex ? null : cur));
          if (blocked) {
            setLatestVoice((cur) =>
              cur?.payload.id === p.id ? { ...cur, needsTap: true } : cur
            );
          }
        }
      );
    });
    return () => {
      offVoice();
      if (clearVoiceTimer !== null) window.clearTimeout(clearVoiceTimer);
    };
  }, [state.mySeatIndex]);

  // Live countdown ticker
  useEffect(() => {
    if (!state.turnDeadline || state.phase === 'FINISHED') {
      setCountdown(null);
      return;
    }
    const update = () => {
      const rem = Math.max(
        0,
        Math.ceil((state.turnDeadline! - Date.now()) / 1000)
      );
      setCountdown(rem);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [state.turnDeadline, state.phase, state.currentTurn]);

  useEffect(() => {
    const handSet = new Set(state.myHand.map((c) => c.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (handSet.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [state.myHand]);

  useEffect(() => {
    setHintIndex(0);
  }, [state.currentTurn, state.activeTrick?.seatIndex, state.activeTrick?.pattern.label]);

  // Play card snap + Huanghua dialect callout for EVERY play (单牌 / 对四 / 顺子 / 炸弹 / 对红五 / 启炸!)
  useEffect(() => {
    const key = state.activeTrick
      ? `${state.roundNumber}:${state.activeTrick.seatIndex}:${state.activeTrick.cards.map((c) => c.id).join(',')}`
      : '';
    if (key && key !== lastTrickKeyRef.current) {
      lastTrickKeyRef.current = key;
      soundManager.playCardSnap();
      if (state.activeTrick) {
        dialectVoice.announcePattern(state.activeTrick.pattern);
      }
    } else if (!key) {
      lastTrickKeyRef.current = '';
    }
  }, [state.activeTrick, state.roundNumber]);

  // Announce pass ("要不起!" / "过咧!") whenever another player newly passes
  useEffect(() => {
    if (state.phase !== 'PLAYING') {
      prevPassSigRef.current = '';
      return;
    }
    const passSeats = state.seats
      .filter((s) => s && s.lastAction?.type === 'PASS')
      .map((s) => s!.seatIndex);
    const sig = `${state.roundNumber}:${passSeats.join(',')}`;
    if (passSeats.length > 0 && sig !== prevPassSigRef.current) {
      const prevList = prevPassSigRef.current.split(':')[1]?.split(',').filter(Boolean) ?? [];
      const hasNewPass = passSeats.some((idx) => !prevList.includes(String(idx)));
      if (hasNewPass) {
        dialectVoice.announcePass();
      }
    }
    prevPassSigRef.current = sig;
  }, [state.seats, state.phase, state.roundNumber]);

  // Trigger localized per-seat FX & sound (only shake subtly when YOU play a major bomb)
  useEffect(() => {
    const fx = state.lastFX;
    if (!fx || fx.id === lastFxIdRef.current) return;
    lastFxIdRef.current = fx.id;

    soundManager.playFX(fx.type);
    if (fx.type === 'BAODAN') {
      dialectVoice.announceBaodan();
    } else if (fx.type === 'JIEFENG') {
      dialectVoice.announceJiefeng();
    }
    setLiveFX(fx);

    const clearFxTimer = setTimeout(() => {
      setLiveFX((cur) => (cur?.id === fx.id ? null : cur));
    }, 2200);

    let shakeTimer: ReturnType<typeof setTimeout> | null = null;
    if (fx.seatIndex === state.mySeatIndex) {
      if (
        fx.type === 'RED_FIVE_PAIR' ||
        fx.type === 'BOMB_4' ||
        fx.type === 'JOKER_PAIR' ||
        fx.type === 'QIZHA'
      ) {
        setShakeClass('table-shake-sm');
        shakeTimer = setTimeout(() => setShakeClass(''), 440);
      }
    }

    return () => {
      clearTimeout(clearFxTimer);
      if (shakeTimer) clearTimeout(shakeTimer);
    };
  }, [state.lastFX, state.mySeatIndex]);

  useEffect(() => {
    if (
      lastPhaseRef.current !== 'FINISHED' &&
      state.phase === 'FINISHED' &&
      state.settlement
    ) {
      soundManager.playVictory(state.myTeam === state.settlement.winningTeam);
    }
    lastPhaseRef.current = state.phase;
  }, [state.phase, state.settlement, state.myTeam]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2200);
  };

  const availableMoves = useMemo(() => {
    if (!isMyTurn) return [];
    return findBeatingMoves(state.myHand, state.activeTrick, state.mySeatIndex);
  }, [isMyTurn, state.myHand, state.activeTrick, state.mySeatIndex]);

  const selectedCards = useMemo(
    () => state.myHand.filter((c) => selectedIds.has(c.id)),
    [state.myHand, selectedIds]
  );

  const selectedPattern = useMemo(() => {
    if (selectedCards.length === 0) return null;
    return analyzePattern(selectedCards, state.activeTrick, state.mySeatIndex);
  }, [selectedCards, state.activeTrick, state.mySeatIndex]);

  const canPlaySelected = useMemo(() => {
    if (!isMyTurn || !selectedPattern) return false;
    if (!state.activeTrick) return true;
    return canBeat(selectedPattern, state.activeTrick.pattern);
  }, [isMyTurn, selectedPattern, state.activeTrick]);

  const handlePlay = async () => {
    soundManager.unlock();
    const ids = Array.from(selectedIds);
    if (ids.length === 0) {
      showToast('请先点击或滑动选择要出的牌');
      return;
    }
    const res = await gameSocket.play(ids);
    if (!res.ok) {
      showToast(res.error || '当前牌型无法压制上家');
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleQuickQizha = async () => {
    soundManager.unlock();
    const res = await gameSocket.play(['H4', 'D4']);
    if (!res.ok) {
      showToast(res.error || '无法启炸');
    } else {
      setSelectedIds(new Set());
    }
  };

  const handlePass = async () => {
    soundManager.unlock();
    soundManager.playPass();
    const res = await gameSocket.pass();
    if (!res.ok) {
      showToast(res.error || '当前不能不出');
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleHint = () => {
    soundManager.unlock();
    if (availableMoves.length === 0) {
      showToast('没有能压过上家的牌，请点“不出”');
      return;
    }
    const pick = availableMoves[hintIndex % availableMoves.length];
    setHintIndex((i) => i + 1);
    soundManager.playSelect();
    setSelectedIds(new Set(pick.cards.map((c) => c.id)));
  };

  const toggleMute = () => {
    const next = !muted;
    soundManager.setMuted(next);
    setMuted(next);
  };

  const handleSendChat = (text: string) => {
    const t = text.trim();
    if (!t) return;
    gameSocket.sendChat(t);
    setChatInput('');
    setChatOpen(false);
  };

  const n = state.config.playerCount;
  const opponentSlots = getLandscapeOpponentSlots(n);
  const opponents = useMemo(() => {
    const list: {
      seat: NonNullable<RoomPublicState['seats'][number]>;
      slot: OpponentSlotSpec;
    }[] = [];
    for (let rel = 1; rel < n; rel++) {
      const idx = (state.mySeatIndex + rel) % n;
      const seat = state.seats[idx];
      if (seat) {
        list.push({ seat, slot: opponentSlots[rel - 1] });
      }
    }
    return list;
  }, [n, state.mySeatIndex, state.seats, opponentSlots]);

  const myTeamName =
    state.myTeam === 'A'
      ? state.teamALabel
      : state.myTeam === 'B'
      ? state.teamBLabel
      : '待定';

  const latestChat = state.chat[state.chat.length - 1];
  const myFX =
    liveFX && liveFX.seatIndex === state.mySeatIndex ? liveFX : null;

  return (
    <div
      className={`ddz-table-bg ${shakeClass}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
    >
      <div className="ddz-table-arc" />
      <div className="ddz-watermark">
        <h2>黄骅 · 尖子顶</h2>
        <p>对红五通杀 · 对红四启炸</p>
      </div>

      {/* ==================== SLIM DOUDIZHU TOP BAR ==================== */}
      <header
        style={{
          position: 'relative',
          zIndex: 28,
          height: 36,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 12px',
          background:
            'linear-gradient(180deg, rgba(4, 20, 14, 0.88) 0%, rgba(4, 20, 14, 0.28) 100%)',
          borderBottom: '1px solid rgba(255, 228, 148, 0.16)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="ddz-btn-ghost"
            style={{ padding: '4px 8px' }}
            onClick={onLeave}
          >
            <LogOut size={13} />
          </button>
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 900,
              color: '#ffe88e',
              background: 'rgba(0,0,0,0.35)',
              padding: '3px 9px',
              borderRadius: 999,
              border: '1px solid rgba(255,228,148,0.28)',
              whiteSpace: 'nowrap',
            }}
          >
            房 {state.roomCode} · 第{state.roundNumber}
            {state.config.totalRounds > 0 ? `/${state.config.totalRounds}` : ''}局
          </span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: '#c7e9d8',
              background: 'rgba(0,0,0,0.28)',
              padding: '2px 8px',
              borderRadius: 999,
              whiteSpace: 'nowrap',
            }}
          >
            {state.config.winMode === 'FIRST_OUT' ? '首出即胜' : '全员出完'}
          </span>
        </div>

        {/* Center: Bottom-Card Tray / Called Friend / Multiplier */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {state.config.playerCount === 3 &&
            state.revealedBottomCards.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 8px',
                  borderRadius: 10,
                  background: 'rgba(3, 18, 12, 0.85)',
                  border: '1px solid rgba(255, 226, 138, 0.4)',
                }}
              >
                <span style={{ fontSize: 10, color: '#ffe88e', fontWeight: 800 }}>
                  底牌
                </span>
                {state.revealedBottomCards.map((c) => (
                  <PlayingCard key={c.id} card={c} size="tiny" playerCount={3} />
                ))}
              </div>
            )}

          {state.callFriendState?.calledCardLabel && (
            <span
              style={{
                padding: '2px 10px',
                borderRadius: 999,
                background: 'rgba(153, 27, 27, 0.9)',
                border: '1px solid #ffe88e',
                fontSize: 11,
                fontWeight: 900,
                color: '#fff6d1',
              }}
            >
              🔍 找队友：{state.callFriendState.calledCardLabel}
            </span>
          )}

          <span
            style={{
              padding: '2px 10px',
              borderRadius: 999,
              background: !state.config.allowDoubling
                ? 'rgba(71, 85, 105, 0.72)'
                : state.multiplier > 1
                ? 'linear-gradient(90deg, #b91c1c, #ea580c)'
                : 'rgba(0,0,0,0.34)',
              border: '1px solid rgba(255, 226, 138, 0.4)',
              fontSize: 11.5,
              fontWeight: 900,
              color: '#fff4c2',
              whiteSpace: 'nowrap',
            }}
          >
            {state.config.allowDoubling
              ? `加倍 ×${state.multiplier}`
              : '不加倍场'}
          </span>
        </div>

        {/* Right: Chat / Dialect / Sound / Rules */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            className="ddz-btn-ghost"
            style={{ padding: '4px 7px' }}
            onClick={() => setChatOpen((v) => !v)}
            title="快捷喊话"
          >
            <MessageCircle size={13} />
          </button>
          <button
            className="ddz-btn-ghost"
            style={{ padding: '4px 7px' }}
            onClick={onOpenDialect}
            title="黄骅口音播报设置"
          >
            <Mic size={13} />
          </button>
          <button
            className="ddz-btn-ghost"
            style={{ padding: '4px 7px' }}
            onClick={toggleMute}
            title={muted ? '开启声音' : '静音'}
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
          <button
            className="ddz-btn-ghost"
            style={{ padding: '4px 8px' }}
            onClick={onOpenRules}
          >
            <BookOpen size={13} />
            规则
          </button>
        </div>
      </header>

      {/* ==================== MIDDLE WIDESCREEN ARENA ==================== */}
      <div style={{ position: 'relative', flex: 1, width: '100%' }}>
        {/* All Opponent Seats — each seat renders ONLY its own localized FX & voice wave! */}
        {opponents.map(({ seat, slot }) => (
          <SeatPanel
            key={seat.seatIndex}
            seat={seat}
            isCurrentTurn={
              (state.phase === 'PLAYING' && state.currentTurn === seat.seatIndex) ||
              (state.phase === 'BIDDING' &&
                state.bidState?.currentBidder === seat.seatIndex)
            }
            countdown={countdown}
            playerCount={n}
            positionStyle={slot.style}
            side={slot.side}
            activeFX={liveFX && liveFX.seatIndex === seat.seatIndex ? liveFX : null}
            isSpeaking={speakingSeat === seat.seatIndex}
          />
        ))}

        {/* My Own Play Area & Action Bar */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: 8,
            transform: 'translateX(-50%)',
            zIndex: 20,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 5,
            width: '100%',
            pointerEvents: 'none',
          }}
        >
          {/* Localized FX ONLY when I myself triggered it */}
          {myFX && <SeatFXBurst fx={myFX} />}

          {/* Toast feedback */}
          {toast && (
            <div
              style={{
                padding: '4px 14px',
                borderRadius: 999,
                background: 'rgba(185, 28, 28, 0.94)',
                border: '1px solid #fecaca',
                fontSize: 12,
                fontWeight: 800,
                color: '#fff',
              }}
            >
              {toast}
            </div>
          )}

          {/* Qizha Alert */}
          {state.canQizha && (
            <div
              style={{
                fontSize: 12,
                fontWeight: 900,
                color: '#7ef3ff',
                background: 'rgba(2, 62, 138, 0.92)',
                padding: '4px 14px',
                borderRadius: 999,
                border: '1.5px solid #7ef3ff',
                boxShadow: '0 0 16px rgba(0, 226, 255, 0.6)',
              }}
            >
              ⚡ 发现炸弹！点【对红四·启炸】收走炸弹，对红四留桌由下家接对5或更大
            </div>
          )}

          {/* My own last played cards / pass stamp */}
          {!isMyTurn && me?.lastAction && state.phase === 'PLAYING' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
              }}
            >
              {me.lastAction.cards && me.lastAction.cards.length > 0 ? (
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  {me.lastAction.cards.map((c, idx) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      size="small"
                      playerCount={n}
                      style={{ marginLeft: idx === 0 ? 0 : -16, zIndex: idx + 1 }}
                    />
                  ))}
                </div>
              ) : (
                <div className="pass-stamp">{me.lastAction.text}</div>
              )}
              {me.lastAction.type === 'QIZHA' && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 900,
                    color: '#7ef3ff',
                    background: 'rgba(2, 62, 138, 0.9)',
                    padding: '1px 8px',
                    borderRadius: 999,
                    border: '1px solid #7ef3ff',
                  }}
                >
                  ⚡ 启炸(按对4等下家接)
                </span>
              )}
            </div>
          )}

          {state.phase === 'BIDDING' && !isMyBid && (
            <div className="pass-stamp" style={{ fontSize: 13, letterSpacing: 1 }}>
              等待 {state.seats[state.bidState?.currentBidder ?? 0]?.name} 叫庄拿底牌...
            </div>
          )}

          {state.phase === 'CALL_FRIEND' &&
            state.callFriendState &&
            state.callFriendState.callerSeat !== state.mySeatIndex && (
              <div className="pass-stamp" style={{ fontSize: 13, letterSpacing: 1 }}>
                等待 {state.seats[state.callFriendState.callerSeat]?.name} 指定队友或独打...
              </div>
            )}

          {isMyBid && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                pointerEvents: 'auto',
              }}
            >
              <button
                className="ddz-btn ddz-btn-orange"
                onClick={() => void gameSocket.bid(false)}
              >
                不叫
              </button>
              {countdown !== null && (
                <div className={`ddz-clock ${countdown <= 5 ? 'urgent' : ''}`}>
                  {countdown}
                </div>
              )}
              <button
                className="ddz-btn ddz-btn-yellow"
                onClick={() => void gameSocket.bid(true)}
              >
                👑 叫庄拿底牌 (1打2)
              </button>
            </div>
          )}

          {isMyTurn && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                pointerEvents: 'auto',
              }}
            >
              {!state.isFreeLead && (
                <button
                  className={
                    availableMoves.length === 0
                      ? 'ddz-btn ddz-btn-crimson'
                      : 'ddz-btn ddz-btn-orange'
                  }
                  onClick={() => void handlePass()}
                >
                  {availableMoves.length === 0 ? '要不起' : '不出'}
                </button>
              )}

              <button className="ddz-btn ddz-btn-blue" onClick={handleHint}>
                <Lightbulb size={14} />
                提示
              </button>

              {countdown !== null && (
                <div className={`ddz-clock ${countdown <= 5 ? 'urgent' : ''}`}>
                  {countdown}
                </div>
              )}

              {state.canQizha && (
                <button
                  className="ddz-btn ddz-btn-qizha"
                  onClick={() => void handleQuickQizha()}
                >
                  <Zap size={15} />
                  对红四·启炸
                </button>
              )}

              <button
                className="ddz-btn ddz-btn-yellow"
                disabled={!canPlaySelected}
                onClick={() => void handlePlay()}
              >
                {selectedPattern && canPlaySelected
                  ? `出牌 · ${selectedPattern.label}`
                  : '出牌'}
              </button>

              {selectedIds.size > 0 && (
                <button
                  className="ddz-btn-ghost"
                  onClick={() => setSelectedIds(new Set())}
                >
                  <RotateCcw size={12} />
                  重选
                </button>
              )}
            </div>
          )}
        </div>

        {/* Latest Voice Replay / Self-Test Pill */}
        {latestVoice && (
          <button
            type="button"
            onClick={() => {
              setLatestVoice((cur) => (cur ? { ...cur, needsTap: false } : null));
              void voiceIntercom.playNow(
                latestVoice.payload,
                () => setSpeakingSeat(latestVoice.payload.seatIndex),
                () =>
                  setSpeakingSeat((cur) =>
                    cur === latestVoice.payload.seatIndex ? null : cur
                  )
              );
            }}
            style={{
              position: 'absolute',
              bottom: 6,
              right: 12,
              zIndex: 26,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 12px',
              borderRadius: 999,
              background: latestVoice.needsTap
                ? 'linear-gradient(90deg, #d97706, #ea580c)'
                : 'rgba(6, 36, 24, 0.92)',
              border: latestVoice.needsTap
                ? '1.5px solid #fef08a'
                : '1.5px solid #4ade80',
              color: '#fff',
              fontSize: 11.5,
              fontWeight: 800,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
            }}
          >
            <span>{latestVoice.isMine ? '🎙️' : '🔊'}</span>
            <span>
              {latestVoice.isMine
                ? `我的语音 ${(latestVoice.payload.durationMs / 1000).toFixed(1)}"（点此试听）`
                : latestVoice.needsTap
                ? `点此收听 ${latestVoice.payload.senderName} 的语音`
                : `${latestVoice.payload.senderName} ${(latestVoice.payload.durationMs / 1000).toFixed(1)}"（点此重听）`}
            </span>
          </button>
        )}

        {/* Latest Chat Bubble */}
        {latestChat && Date.now() - latestChat.timestamp < 6500 && (
          <div
            style={{
              position: 'absolute',
              bottom: 6,
              left: 12,
              zIndex: 25,
              maxWidth: 240,
              padding: '4px 10px',
              borderRadius: 10,
              background: 'rgba(4, 24, 17, 0.9)',
              border: '1px solid rgba(255, 228, 148, 0.4)',
              fontSize: 11.5,
              color: '#fff7de',
            }}
          >
            <b style={{ color: '#ffe88e' }}>{latestChat.senderName}：</b>
            {latestChat.text}
          </div>
        )}
      </div>

      {/* ==================== BOTTOM HAND + MY PROFILE + PUSH-TO-TALK MIC ==================== */}
      <footer
        style={{
          position: 'relative',
          zIndex: 30,
          display: 'flex',
          alignItems: 'flex-end',
          gap: 8,
          padding: '0 10px 6px',
          background:
            'linear-gradient(0deg, rgba(3, 16, 11, 0.92) 0%, rgba(3, 16, 11, 0.45) 70%, transparent 100%)',
        }}
      >
        {/* Bottom-Left: My Compact Avatar & Team Badge */}
        {me && (
          <div
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              padding: '5px 9px',
              borderRadius: 12,
              background: 'rgba(4, 24, 17, 0.88)',
              border:
                speakingSeat === state.mySeatIndex
                  ? '2px solid #4ade80'
                  : isMyTurn
                  ? '1.5px solid #ffe88e'
                  : '1px solid rgba(255, 228, 148, 0.3)',
              flexShrink: 0,
              marginBottom: 4,
            }}
          >
            {speakingSeat === state.mySeatIndex && (
              <div className="voice-speaking-badge">
                <div className="voice-bars mini">
                  <span />
                  <span />
                  <span />
                </div>
                <span>已发语音</span>
              </div>
            )}
            <div
              className={`ddz-avatar-frame ${isMyTurn ? 'active-turn' : ''}`}
              style={{ width: 38, height: 38, fontSize: 20, borderRadius: 10 }}
            >
              {me.avatar}
              {me.isHost && (
                <span
                  title="房主"
                  style={{
                    position: 'absolute',
                    top: -7,
                    left: -5,
                    fontSize: 12,
                    lineHeight: 1,
                  }}
                >
                  👑
                </span>
              )}
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 900, color: '#fff8de' }}>
                {me.name}
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  marginTop: 2,
                }}
              >
                <span
                  style={{
                    fontSize: 9.5,
                    fontWeight: 900,
                    padding: '1px 6px',
                    borderRadius: 5,
                    background:
                      state.myTeam === 'A'
                        ? 'linear-gradient(90deg, #b91c1c, #dc2626)'
                        : state.myTeam === 'B'
                        ? 'linear-gradient(90deg, #1d4ed8, #2563eb)'
                        : 'rgba(255,255,255,0.14)',
                    color: '#fff',
                  }}
                >
                  {myTeamName}
                </span>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 800,
                    color: me.score >= 0 ? '#ffe88e' : '#fca5a5',
                  }}
                >
                  {me.score >= 0 ? `+${me.score}` : me.score}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Widescreen Fanned Card Hand */}
        {state.myHand.length > 0 ? (
          <CardHand
            cards={state.myHand}
            selectedIds={selectedIds}
            playerCount={n}
            onChangeSelected={setSelectedIds}
          />
        ) : (
          <div
            style={{
              flex: 1,
              textAlign: 'center',
              padding: '22px 0',
              fontSize: 14,
              fontWeight: 900,
              color: '#ffe88e',
            }}
          >
            🏆 你已第 {me?.finishOrder ?? 1} 游出完，观战队友冲刺中...
          </div>
        )}

        {/* Bottom-Right: Push-to-Talk Room Voice Button */}
        <div style={{ flexShrink: 0, marginBottom: 6 }}>
          <VoiceTalkButton
            compact
            onError={showToast}
            onSent={(sec) => showToast(`🎙️ 已发送 ${sec}秒 全房语音`)}
          />
        </div>
      </footer>

      {/* ==================== QUICK CHAT MODAL ==================== */}
      {chatOpen && (
        <div className="ddz-modal-backdrop" onClick={() => setChatOpen(false)}>
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 460,
              padding: 14,
              display: 'grid',
              gap: 8,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 13.5, fontWeight: 900, color: '#ffe88e' }}>
              💬 牌桌快捷喊话
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
              }}
            >
              {QUICK_CHATS.map((phrase) => (
                <button
                  key={phrase}
                  className="ddz-btn-ghost"
                  style={{
                    justifyContent: 'flex-start',
                    padding: '6px 10px',
                    borderRadius: 10,
                    fontSize: 11.5,
                    whiteSpace: 'normal',
                    textAlign: 'left',
                  }}
                  onClick={() => handleSendChat(phrase)}
                >
                  {phrase}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                value={chatInput}
                maxLength={50}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSendChat(chatInput);
                }}
                placeholder="输入自定义消息..."
                style={{
                  flex: 1,
                  padding: '7px 10px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,226,138,0.35)',
                  background: 'rgba(0,0,0,0.35)',
                  color: '#fff',
                  fontSize: 12.5,
                }}
              />
              <button
                className="ddz-btn ddz-btn-yellow"
                style={{ padding: '6px 14px' }}
                onClick={() => handleSendChat(chatInput)}
              >
                <Send size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== CALL FRIEND MODAL ==================== */}
      {state.phase === 'CALL_FRIEND' &&
        state.callFriendState &&
        state.callFriendState.callerSeat === state.mySeatIndex &&
        state.callFriendState.eligibleCards && (
          <CallFriendModal
            markerLabel={state.callFriendState.markerLabel}
            playerCount={n}
            eligibleCards={state.callFriendState.eligibleCards}
            onSubmit={(cardId) => void gameSocket.callFriend(cardId)}
          />
        )}

      {/* ==================== SETTLEMENT MODAL ==================== */}
      {state.phase === 'FINISHED' && state.settlement && (
        <SettlementModal
          settlement={state.settlement}
          myTeam={state.myTeam}
          mySeatIndex={state.mySeatIndex}
          isHost={Boolean(me?.isHost)}
          playerCount={n}
          onNextRound={() => void gameSocket.startGame(false)}
          onLeave={onLeave}
        />
      )}
    </div>
  );
};
