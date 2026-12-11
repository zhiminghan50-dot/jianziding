import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Lightbulb,
  LogOut,
  MessageCircle,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { analyzePattern, canBeat, findBeatingMoves } from '../../shared/patterns.ts';
import type { PlayerCount, RoomPublicState } from '../../shared/types.ts';
import { gameSocket } from '../services/socket.ts';
import { soundManager } from '../services/sound.ts';
import { CallFriendModal } from './CallFriendModal.tsx';
import { CardHand } from './CardHand.tsx';
import { PlayingCard } from './PlayingCard.tsx';
import { SeatPanel } from './SeatPanel.tsx';
import { SettlementModal } from './SettlementModal.tsx';
import { SpecialFXOverlay } from './SpecialFXOverlay.tsx';

interface TableScreenProps {
  state: RoomPublicState;
  onLeave: () => void;
  onOpenRules: () => void;
}

const QUICK_CHATS = [
  '快点儿吧，我等得花儿都谢了！',
  '队友给力，配合漂亮！',
  '小心我的对红四启炸！',
  '对红五在手，天下我有！',
  '这牌顶得太狠了！',
  '再来一局，决战到天亮！',
];

interface SeatSlotSpec {
  style: React.CSSProperties;
  bubble: 'left' | 'right' | 'below';
}

function getOpponentSlots(playerCount: PlayerCount): SeatSlotSpec[] {
  switch (playerCount) {
    case 3:
      return [
        { style: { right: 12, top: '22%' }, bubble: 'left' },
        { style: { left: 12, top: '22%' }, bubble: 'right' },
      ];
    case 4:
      return [
        { style: { right: 10, top: '31%' }, bubble: 'left' },
        {
          style: { left: '50%', top: 54, transform: 'translateX(-50%)' },
          bubble: 'below',
        },
        { style: { left: 10, top: '31%' }, bubble: 'right' },
      ];
    case 5:
      return [
        { style: { right: 8, top: '38%' }, bubble: 'left' },
        { style: { right: '14%', top: 54 }, bubble: 'below' },
        { style: { left: '14%', top: 54 }, bubble: 'below' },
        { style: { left: 8, top: '38%' }, bubble: 'right' },
      ];
    case 6:
      return [
        { style: { right: 8, top: '42%' }, bubble: 'left' },
        { style: { right: 8, top: '14%' }, bubble: 'left' },
        {
          style: { left: '50%', top: 52, transform: 'translateX(-50%)' },
          bubble: 'below',
        },
        { style: { left: 8, top: '14%' }, bubble: 'right' },
        { style: { left: 8, top: '42%' }, bubble: 'right' },
      ];
  }
}

export const TableScreen: React.FC<TableScreenProps> = ({
  state,
  onLeave,
  onOpenRules,
}) => {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [hintIndex, setHintIndex] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [muted, setMuted] = useState(soundManager.isMuted());
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [shakeClass, setShakeClass] = useState('');

  const lastFxIdRef = useRef<string | null>(null);
  const lastPhaseRef = useRef(state.phase);
  const lastTrickKeyRef = useRef<string>('');

  const me = state.seats[state.mySeatIndex];
  const isMyTurn =
    state.phase === 'PLAYING' && state.currentTurn === state.mySeatIndex;
  const isMyBid =
    state.phase === 'BIDDING' &&
    state.bidState?.currentBidder === state.mySeatIndex;

  // Keep selectedIds pruned to cards still in hand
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

  // Reset hint cursor when trick or turn changes
  useEffect(() => {
    setHintIndex(0);
  }, [state.currentTurn, state.activeTrick?.seatIndex, state.activeTrick?.pattern.label]);

  // Play card snap when activeTrick updates
  useEffect(() => {
    const key = state.activeTrick
      ? `${state.activeTrick.seatIndex}:${state.activeTrick.cards.map((c) => c.id).join(',')}`
      : '';
    if (key && key !== lastTrickKeyRef.current) {
      lastTrickKeyRef.current = key;
      soundManager.playCardSnap();
    } else if (!key) {
      lastTrickKeyRef.current = '';
    }
  }, [state.activeTrick]);

  // Trigger FX sound & table shake
  useEffect(() => {
    const fx = state.lastFX;
    if (!fx || fx.id === lastFxIdRef.current) return;
    lastFxIdRef.current = fx.id;
    soundManager.playFX(fx.type);

    if (
      fx.type === 'RED_FIVE_PAIR' ||
      fx.type === 'BOMB_4' ||
      fx.type === 'JOKER_PAIR' ||
      fx.type === 'QIZHA'
    ) {
      setShakeClass('table-shake-lg');
      const t = setTimeout(() => setShakeClass(''), 680);
      return () => clearTimeout(t);
    }
    if (fx.type === 'BOMB_3') {
      setShakeClass('table-shake-sm');
      const t = setTimeout(() => setShakeClass(''), 440);
      return () => clearTimeout(t);
    }
  }, [state.lastFX]);

  // Trigger victory/defeat sound
  useEffect(() => {
    if (lastPhaseRef.current !== 'FINISHED' && state.phase === 'FINISHED' && state.settlement) {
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

  // Compute legal beating moves for hints & "要不起" indicator
  const availableMoves = useMemo(() => {
    if (!isMyTurn) return [];
    return findBeatingMoves(state.myHand, state.activeTrick, state.mySeatIndex);
  }, [isMyTurn, state.myHand, state.activeTrick, state.mySeatIndex]);

  // Analyze currently selected cards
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

  const handlePlay = async (overrideIds?: string[]) => {
    const ids = overrideIds ?? Array.from(selectedIds);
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
    const res = await gameSocket.play(['H4', 'D4']);
    if (!res.ok) {
      showToast(res.error || '无法启炸');
    } else {
      setSelectedIds(new Set());
    }
  };

  const handlePass = async () => {
    soundManager.playPass();
    const res = await gameSocket.pass();
    if (!res.ok) {
      showToast(res.error || '当前不能不出');
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleHint = () => {
    if (availableMoves.length === 0) {
      showToast('没有能压过上家的牌，请点击“不出”');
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

  // Counter-clockwise opponent order relative to viewer
  const n = state.config.playerCount;
  const opponentSlots = getOpponentSlots(n);
  const opponents = useMemo(() => {
    const list: { seat: NonNullable<RoomPublicState['seats'][number]>; slot: SeatSlotSpec }[] = [];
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

  const activeTrickOwner =
    state.activeTrick !== null ? state.seats[state.activeTrick.seatIndex] : null;
  const latestChat = state.chat[state.chat.length - 1];

  return (
    <div
      className={`felt-backdrop ${shakeClass}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'var(--safe-bottom)',
      }}
    >
      <div className="felt-oval-ring" />
      <div className="felt-watermark">
        <h2>黄骅 · 尖子顶</h2>
        <p>对红五通杀 · 对红四启炸</p>
      </div>

      {/* ==================== TOP BAR ==================== */}
      <header
        style={{
          position: 'relative',
          zIndex: 25,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: 'linear-gradient(180deg, rgba(5,18,12,0.86) 0%, rgba(5,18,12,0) 100%)',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <button
            className="ghost-btn"
            style={{ padding: '6px 10px', fontSize: 12 }}
            onClick={onLeave}
          >
            <LogOut size={14} />
          </button>
          <div
            style={{
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(6,24,16,0.8)',
              border: '1px solid rgba(255,226,138,0.32)',
              fontSize: 11.5,
              fontWeight: 800,
              color: '#ffe8a3',
            }}
          >
            房 {state.roomCode} · 第{state.roundNumber}局
          </div>
          <div
            style={{
              padding: '4px 9px',
              borderRadius: 999,
              background: 'rgba(0,0,0,0.35)',
              fontSize: 11,
              color: '#cde7d7',
              fontWeight: 700,
            }}
          >
            {state.config.winMode === 'FIRST_OUT' ? '首出即胜' : '全员出完'}
          </div>
          {state.multiplier > 1 && (
            <div
              style={{
                padding: '4px 9px',
                borderRadius: 999,
                background: 'linear-gradient(90deg, #b91c1c, #ea580c)',
                fontSize: 11.5,
                fontWeight: 900,
                color: '#fff6d6',
              }}
            >
              ×{state.multiplier}倍
            </div>
          )}
        </div>

        {/* Right Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="ghost-btn"
            style={{ padding: '6px 9px' }}
            onClick={() => setChatOpen((v) => !v)}
            title="快捷语音/聊天"
          >
            <MessageCircle size={15} />
          </button>
          <button
            className="ghost-btn"
            style={{ padding: '6px 9px' }}
            onClick={toggleMute}
            title={muted ? '开启音效' : '静音'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
          <button
            className="ghost-btn"
            style={{ padding: '6px 9px' }}
            onClick={onOpenRules}
            title="规则说明"
          >
            <BookOpen size={15} />
          </button>
        </div>
      </header>

      {/* ==================== TABLE CENTER & OPPONENTS ==================== */}
      <div style={{ position: 'relative', flex: 1, width: '100%' }}>
        {/* Status Sub-badges (Bottom Cards in 3p / Called Friend Card in 4-6p) */}
        <div
          style={{
            position: 'absolute',
            top: 2,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            display: 'flex',
            gap: 8,
            alignItems: 'center',
          }}
        >
          {state.config.playerCount === 3 &&
            state.revealedBottomCards.length > 0 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 12,
                  background: 'rgba(6, 24, 16, 0.84)',
                  border: '1px solid rgba(255,226,138,0.35)',
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 800, color: '#ffe28a' }}>
                  底牌
                </span>
                <div style={{ display: 'flex', gap: 3 }}>
                  {state.revealedBottomCards.map((c) => (
                    <PlayingCard key={c.id} card={c} size="tiny" playerCount={3} />
                  ))}
                </div>
              </div>
            )}

          {state.callFriendState?.calledCardLabel && (
            <div
              style={{
                padding: '4px 12px',
                borderRadius: 999,
                background: 'rgba(139, 30, 30, 0.88)',
                border: '1px solid #ffe28a',
                fontSize: 12,
                fontWeight: 800,
                color: '#fff6d1',
              }}
            >
              🔍 寻找队友：{state.callFriendState.calledCardLabel}
            </div>
          )}
        </div>

        {/* Opponents around the felt */}
        {opponents.map(({ seat, slot }) => (
          <SeatPanel
            key={seat.seatIndex}
            seat={seat}
            isCurrentTurn={state.currentTurn === seat.seatIndex}
            playerCount={n}
            positionStyle={slot.style}
            playBubblePlacement={slot.bubble}
          />
        ))}

        {/* Center Active Trick Showcase */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -44%)',
            zIndex: 15,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            maxWidth: '72%',
          }}
        >
          {state.phase === 'BIDDING' && (
            <div
              className="glass-card"
              style={{ padding: '12px 20px', textAlign: 'center' }}
            >
              <div style={{ fontSize: 15, fontWeight: 900, color: '#ffe28a' }}>
                🃏 扣三张 · 叫庄阶段
              </div>
              <div style={{ fontSize: 12.5, color: '#d7ebe0', marginTop: 4 }}>
                {isMyBid
                  ? '轮到你决定是否拿底牌坐庄（1打2）'
                  : `等待 ${state.seats[state.bidState?.currentBidder ?? 0]?.name} 叫庄...`}
              </div>
            </div>
          )}

          {state.phase === 'CALL_FRIEND' &&
            state.callFriendState &&
            state.callFriendState.callerSeat !== state.mySeatIndex && (
              <div
                className="glass-card"
                style={{ padding: '12px 20px', textAlign: 'center' }}
              >
                <div style={{ fontSize: 15, fontWeight: 900, color: '#ffe28a' }}>
                  🎯 双标记牌找朋友中...
                </div>
                <div style={{ fontSize: 12.5, color: '#d7ebe0', marginTop: 4 }}>
                  等待 {state.seats[state.callFriendState.callerSeat]?.name}{' '}
                  选择队友牌或独打
                </div>
              </div>
            )}

          {state.phase === 'PLAYING' && state.activeTrick && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 800,
                  color: '#ffe69a',
                  background: 'rgba(6,24,16,0.78)',
                  padding: '3px 12px',
                  borderRadius: 999,
                  border: '1px solid rgba(255,226,138,0.32)',
                }}
              >
                {activeTrickOwner?.name}：{state.activeTrick.pattern.label}
              </div>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {state.activeTrick.cards.map((card, idx) => (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    size="small"
                    playerCount={n}
                    style={{
                      marginLeft: idx === 0 ? 0 : -14,
                      zIndex: idx + 1,
                    }}
                  />
                ))}
              </div>
              {state.canQizha && (
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 900,
                    color: '#7ef3ff',
                    background: 'rgba(2, 62, 138, 0.9)',
                    padding: '4px 12px',
                    borderRadius: 999,
                    border: '1px solid #7ef3ff',
                  }}
                >
                  ⚡ 你手握对红四，可点击下方【启炸收牌】抢走这副炸弹！
                </div>
              )}
            </div>
          )}

          {state.phase === 'PLAYING' && !state.activeTrick && (
            <div
              style={{
                padding: '6px 16px',
                borderRadius: 999,
                background: 'rgba(6, 24, 16, 0.7)',
                border: '1px solid rgba(255, 226, 138, 0.3)',
                fontSize: 13,
                fontWeight: 800,
                color: isMyTurn ? '#ffe484' : '#cde4d6',
              }}
            >
              {isMyTurn
                ? '✨ 轮到你自由领牌（任意合法牌型）'
                : `等待 ${state.seats[state.currentTurn ?? 0]?.name} 领牌...`}
            </div>
          )}
        </div>

        {/* Latest Chat Bubble */}
        {latestChat && Date.now() - latestChat.timestamp < 7000 && (
          <div
            style={{
              position: 'absolute',
              bottom: 8,
              left: 12,
              zIndex: 24,
              maxWidth: 260,
              padding: '6px 12px',
              borderRadius: 12,
              background: 'rgba(6, 22, 15, 0.88)',
              border: '1px solid rgba(255,226,138,0.35)',
              fontSize: 12,
              color: '#fff6de',
            }}
          >
            <b style={{ color: '#ffe28a' }}>{latestChat.senderName}：</b>
            {latestChat.text}
          </div>
        )}
      </div>

      {/* ==================== BOTTOM PLAYER ACTION & HAND ==================== */}
      <footer
        style={{
          position: 'relative',
          zIndex: 30,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          padding: '0 8px 8px',
          background:
            'linear-gradient(0deg, rgba(4, 17, 11, 0.92) 0%, rgba(4, 17, 11, 0.55) 75%, transparent 100%)',
        }}
      >
        {/* Toast feedback */}
        {toast && (
          <div
            style={{
              padding: '6px 16px',
              borderRadius: 999,
              background: 'rgba(185, 28, 28, 0.92)',
              border: '1px solid #fecaca',
              fontSize: 12.5,
              fontWeight: 800,
              color: '#fff',
            }}
          >
            {toast}
          </div>
        )}

        {/* 3-Player Bidding Controls */}
        {isMyBid && (
          <div style={{ display: 'flex', gap: 12, marginBottom: 4 }}>
            <button
              className="ghost-btn"
              onClick={() => void gameSocket.bid(false)}
            >
              不叫
            </button>
            <button
              className="gold-btn"
              onClick={() => void gameSocket.bid(true)}
            >
              👑 叫庄拿底牌 (1打2)
            </button>
          </div>
        )}

        {/* Playing Controls */}
        {isMyTurn && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {!state.isFreeLead && (
              <button
                className={
                  availableMoves.length === 0 ? 'crimson-btn' : 'ghost-btn'
                }
                onClick={() => void handlePass()}
              >
                {availableMoves.length === 0 ? '要不起 · 不出' : '不出'}
              </button>
            )}

            <button className="ghost-btn" onClick={handleHint}>
              <Lightbulb size={15} />
              提示
            </button>

            {selectedIds.size > 0 && (
              <button
                className="ghost-btn"
                onClick={() => setSelectedIds(new Set())}
              >
                <RotateCcw size={14} />
                重选
              </button>
            )}

            {state.canQizha && (
              <button
                className="qizha-btn"
                onClick={() => void handleQuickQizha()}
              >
                <Zap size={16} />
                对红四·启炸收牌
              </button>
            )}

            <button
              className="gold-btn"
              disabled={!canPlaySelected}
              onClick={() => void handlePlay()}
            >
              {selectedPattern && canPlaySelected
                ? `出牌 · ${selectedPattern.label}`
                : '出牌'}
            </button>
          </div>
        )}

        {/* Wait indicator when not my turn */}
        {state.phase === 'PLAYING' && !isMyTurn && (
          <div
            style={{
              fontSize: 12.5,
              color: '#b7dcc6',
              fontWeight: 700,
              minHeight: 24,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {me?.finishOrder !== null && me?.finishOrder !== undefined ? (
              <span style={{ color: '#ffe484', fontWeight: 900 }}>
                🏆 你已第 {me.finishOrder} 游出完，观战队友冲刺中...
              </span>
            ) : (
              <span>
                ⏳ 轮到 {state.seats[state.currentTurn ?? 0]?.name} 思考出牌...
              </span>
            )}
          </div>
        )}

        {/* My Hand */}
        {state.myHand.length > 0 && (
          <CardHand
            cards={state.myHand}
            selectedIds={selectedIds}
            playerCount={n}
            onChangeSelected={setSelectedIds}
          />
        )}

        {/* My Profile Strip */}
        {me && (
          <div
            style={{
              width: '100%',
              maxWidth: 580,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '5px 12px',
              borderRadius: 14,
              background: 'rgba(6, 24, 16, 0.85)',
              border: isMyTurn
                ? '1.5px solid #ffe28a'
                : '1px solid rgba(255,226,138,0.24)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                className={`avatar-ring ${isMyTurn ? 'active-turn' : ''}`}
                style={{ width: 34, height: 34, fontSize: 17 }}
              >
                {me.avatar}
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 900, color: '#fff8e1' }}>
                  {me.name}（我）
                </div>
                <div style={{ fontSize: 11, color: '#a8d5bc' }}>
                  剩余 {me.cardCount} 张 · 累计{' '}
                  <b style={{ color: me.score >= 0 ? '#ffe28a' : '#fca5a5' }}>
                    {me.score >= 0 ? `+${me.score}` : me.score}
                  </b>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 900,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background:
                    state.myTeam === 'A'
                      ? 'linear-gradient(90deg, #b91c1c, #dc2626)'
                      : state.myTeam === 'B'
                      ? 'linear-gradient(90deg, #1d4ed8, #2563eb)'
                      : 'rgba(255,255,255,0.14)',
                  color: '#fff',
                }}
              >
                我的阵营：{myTeamName}
              </span>
            </div>
          </div>
        )}
      </footer>

      {/* ==================== QUICK CHAT DRAWER ==================== */}
      {chatOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 65,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            padding: 12,
          }}
          onClick={() => setChatOpen(false)}
        >
          <div
            className="glass-card"
            style={{ width: '100%', maxWidth: 460, padding: 14, display: 'grid', gap: 10 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ fontSize: 13, fontWeight: 800, color: '#ffe28a' }}>
              💬 牌桌快捷喊话
            </div>
            <div style={{ display: 'grid', gap: 6 }}>
              {QUICK_CHATS.map((phrase) => (
                <button
                  key={phrase}
                  className="pill-choice"
                  style={{ padding: '8px 12px', fontSize: 13 }}
                  onClick={() => handleSendChat(phrase)}
                >
                  {phrase}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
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
                  padding: '9px 12px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,226,138,0.35)',
                  background: 'rgba(0,0,0,0.35)',
                  color: '#fff',
                  fontSize: 13,
                }}
              />
              <button
                className="gold-btn"
                style={{ padding: '8px 14px' }}
                onClick={() => handleSendChat(chatInput)}
              >
                <Send size={15} />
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

      {/* ==================== SPECIAL VFX OVERLAY ==================== */}
      <SpecialFXOverlay fx={state.lastFX} playerCount={n} />
    </div>
  );
};
