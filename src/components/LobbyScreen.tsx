import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Mic,
  Play,
  QrCode,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  PlayerCount,
  RoomConfig,
  RoomPublicState,
  TotalRoundsOption,
  VoiceBroadcastPayload,
} from '../../shared/types.ts';
import { gameSocket } from '../services/socket.ts';
import { voiceIntercom } from '../services/voice.ts';
import { VoiceTalkButton } from './VoiceTalkButton.tsx';

interface LobbyScreenProps {
  state: RoomPublicState;
  onLeave: () => void;
  onOpenRules: () => void;
  onOpenDialect: () => void;
}

const ROUND_CYCLE: TotalRoundsOption[] = [4, 8, 12, 16, 0];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  state,
  onLeave,
  onOpenRules,
  onOpenDialect,
}) => {
  const me = state.seats[state.mySeatIndex];
  const isHost = Boolean(me?.isHost);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showQR, setShowQR] = useState(false);
  const [speakingSeat, setSpeakingSeat] = useState<number | null>(null);
  const [latestVoice, setLatestVoice] = useState<{
    payload: VoiceBroadcastPayload;
    isMine: boolean;
    needsTap: boolean;
  } | null>(null);
  const [serverInfo, setServerInfo] = useState<{
    primaryUrl: string;
    qrDataUrl: string;
    isPublic?: boolean;
  } | null>(null);

  useEffect(() => {
    let clearTimer: number | null = null;
    const offVoice = gameSocket.onVoice((payload) => {
      const isMine = payload.seatIndex === state.mySeatIndex;
      setLatestVoice({ payload, isMine, needsTap: false });
      if (clearTimer !== null) window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(() => {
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
      if (clearTimer !== null) window.clearTimeout(clearTimer);
    };
  }, [state.mySeatIndex]);

  useEffect(() => {
    const base = gameSocket.getServerBaseUrl();
    fetch(`${base}/api/server-info?room=${encodeURIComponent(state.roomCode)}`)
      .then((r) => r.json())
      .then((data) => setServerInfo(data))
      .catch(() => {});
  }, [state.roomCode]);

  const emptyCount = state.seats.filter((s) => s === null).length;

  const copyText = async (text: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setError('请手动记下房间号：' + state.roomCode);
    }
  };

  const handleUpdateConfig = async (patch: Partial<RoomConfig>) => {
    setError(null);
    const res = await gameSocket.updateConfig(patch);
    if (!res.ok && res.error) setError(res.error);
  };

  const handleToggleAI = async (seatIndex: number) => {
    setError(null);
    const res = await gameSocket.toggleAI(seatIndex);
    if (!res.ok && res.error) setError(res.error);
  };

  const handleStart = async (autoFillAI: boolean) => {
    setError(null);
    const res = await gameSocket.startGame(autoFillAI);
    if (!res.ok && res.error) setError(res.error);
  };

  const inviteUrl =
    serverInfo?.primaryUrl ||
    `${window.location.origin}/?room=${state.roomCode}`;

  return (
    <div
      className="ddz-table-bg"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding:
          '8px calc(14px + var(--safe-right)) 10px calc(14px + var(--safe-left))',
      }}
    >
      <div className="ddz-table-arc" />

      {/* ==================== TOP BAR ==================== */}
      <header
        style={{
          position: 'relative',
          zIndex: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="ddz-btn-ghost" onClick={onLeave}>
            <LogOut size={13} />
            离开
          </button>
          <div
            style={{
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(4, 24, 17, 0.85)',
              border: '1.5px solid #ffe28a',
              fontSize: 12.5,
              fontWeight: 900,
              color: '#ffe88e',
              letterSpacing: 1.5,
              whiteSpace: 'nowrap',
            }}
          >
            房号 {state.roomCode}
          </div>
          <button
            className="ddz-btn-ghost"
            onClick={() => void copyText(state.roomCode, 'code')}
          >
            {copiedType === 'code' ? <Check size={12} /> : <Copy size={12} />}
            {copiedType === 'code' ? '已复制' : '复制房号'}
          </button>
          <button
            className="ddz-btn-ghost"
            onClick={() => void copyText(inviteUrl, 'link')}
          >
            {copiedType === 'link' ? <Check size={12} /> : <Copy size={12} />}
            {copiedType === 'link' ? '已复制' : '邀请链接'}
          </button>
          <button className="ddz-btn-ghost" onClick={() => setShowQR(true)}>
            <QrCode size={13} />
            扫码进房
          </button>
        </div>

        {/* Live Editable Host Rules */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {([3, 4, 5, 6] as PlayerCount[]).map((n) => (
            <button
              key={n}
              disabled={!isHost}
              onClick={() => void handleUpdateConfig({ playerCount: n })}
              className="ddz-btn-ghost"
              style={{
                padding: '3px 7px',
                fontSize: 11,
                background:
                  state.config.playerCount === n
                    ? 'rgba(240, 179, 58, 0.36)'
                    : 'rgba(0,0,0,0.3)',
                borderColor:
                  state.config.playerCount === n
                    ? '#ffe88e'
                    : 'rgba(255,255,255,0.18)',
                opacity: !isHost && state.config.playerCount !== n ? 0.38 : 1,
              }}
            >
              {n}人
            </button>
          ))}
          <button
            disabled={!isHost}
            className="ddz-btn-ghost"
            style={{ padding: '3px 8px', fontSize: 11, borderColor: '#ffe88e', color: '#fff3b0' }}
            title={isHost ? '房主点击切换总局数' : '房主设定的总局数'}
            onClick={() => {
              const curIdx = ROUND_CYCLE.indexOf(state.config.totalRounds);
              const next = ROUND_CYCLE[(curIdx + 1) % ROUND_CYCLE.length];
              void handleUpdateConfig({ totalRounds: next });
            }}
          >
            {state.config.totalRounds === 0
              ? '不限局'
              : `共${state.config.totalRounds}局`}
          </button>
          <button
            disabled={!isHost}
            className="ddz-btn-ghost"
            style={{
              padding: '3px 8px',
              fontSize: 11,
              borderColor: state.config.allowDoubling ? '#fb923c' : '#94a3b8',
              color: state.config.allowDoubling ? '#fed7aa' : '#cbd5e1',
            }}
            title={isHost ? '房主点击切换加倍/不加倍' : '房主设定的加倍规则'}
            onClick={() =>
              void handleUpdateConfig({
                allowDoubling: !state.config.allowDoubling,
              })
            }
          >
            {state.config.allowDoubling ? '允许加倍' : '不加倍'}
          </button>
          <button
            disabled={!isHost}
            className="ddz-btn-ghost"
            style={{ padding: '3px 8px', fontSize: 11 }}
            onClick={() =>
              void handleUpdateConfig({
                winMode:
                  state.config.winMode === 'FIRST_OUT'
                    ? 'ALL_OUT'
                    : 'FIRST_OUT',
              })
            }
          >
            {state.config.winMode === 'FIRST_OUT' ? '首出即胜' : '全员出完'}
          </button>
          {state.config.playerCount >= 4 && (
            <button
              disabled={!isHost}
              className="ddz-btn-ghost"
              style={{ padding: '3px 7px', fontSize: 11 }}
              onClick={() =>
                void handleUpdateConfig({
                  teamVisibility:
                    state.config.teamVisibility === 'HIDDEN'
                      ? 'OPEN'
                      : 'HIDDEN',
                })
              }
            >
              {state.config.teamVisibility === 'HIDDEN' ? '暗队' : '明队'}
            </button>
          )}
          <button
            className="ddz-btn-ghost"
            style={{ padding: '3px 7px', fontSize: 11 }}
            onClick={onOpenDialect}
            title="黄骅口音设置"
          >
            <Mic size={11} />
          </button>
          <button
            className="ddz-btn-ghost"
            style={{ padding: '3px 8px', fontSize: 11 }}
            onClick={onOpenRules}
          >
            规则
          </button>
        </div>
      </header>

      {/* ==================== CENTER TABLE SEATS ==================== */}
      <main
        style={{
          position: 'relative',
          zIndex: 15,
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${state.config.playerCount}, minmax(94px, 126px))`,
            gap: 10,
            justifyContent: 'center',
            width: '100%',
            padding: '0 8px',
          }}
        >
          {state.seats.map((seat, idx) => (
            <div
              key={idx}
              style={{
                position: 'relative',
                borderRadius: 16,
                padding: '10px 6px',
                border:
                  speakingSeat === idx
                    ? '2px solid #4ade80'
                    : seat
                    ? '1.5px solid rgba(255, 228, 148, 0.55)'
                    : '1.5px dashed rgba(255, 228, 148, 0.3)',
                background: seat
                  ? 'rgba(7, 34, 24, 0.84)'
                  : 'rgba(0, 0, 0, 0.24)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
              }}
            >
              {speakingSeat === idx && (
                <div className="voice-speaking-badge">
                  <div className="voice-bars mini">
                    <span />
                    <span />
                    <span />
                  </div>
                  <span>语音中</span>
                </div>
              )}
              {seat ? (
                <>
                  <div className="ddz-avatar-frame">
                    {seat.avatar}
                    {seat.isHost && (
                      <Crown
                        size={14}
                        color="#ffe28a"
                        style={{ position: 'absolute', top: -8, right: -5 }}
                      />
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 900,
                      color: '#fff8de',
                      maxWidth: '100%',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {seat.name}
                    {seat.seatIndex === state.mySeatIndex ? '（我）' : ''}
                  </div>
                  <div style={{ fontSize: 10.5, color: '#86efac', fontWeight: 700 }}>
                    {seat.isAI
                      ? '🤖 智能 AI'
                      : seat.isHost
                      ? '👑 房主'
                      : seat.ready
                      ? '✓ 已准备'
                      : '等待准备'}
                  </div>
                  {isHost && seat.isAI && (
                    <button
                      className="ddz-btn-ghost"
                      style={{ padding: '2px 8px', fontSize: 10 }}
                      onClick={() => void handleToggleAI(idx)}
                    >
                      <UserMinus size={11} />
                      移AI
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div
                    className="ddz-avatar-frame"
                    style={{ opacity: 0.35, fontSize: 16 }}
                  >
                    {idx + 1}
                  </div>
                  <div style={{ fontSize: 11, color: '#a5c9b8' }}>空位待入</div>
                  {isHost && (
                    <button
                      className="ddz-btn-ghost"
                      style={{ padding: '3px 8px', fontSize: 10.5 }}
                      onClick={() => void handleToggleAI(idx)}
                    >
                      <UserPlus size={11} />
                      补AI
                    </button>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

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
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 14px',
              borderRadius: 999,
              background: latestVoice.needsTap
                ? 'linear-gradient(90deg, #d97706, #ea580c)'
                : 'rgba(6, 36, 24, 0.92)',
              border: '1.5px solid #4ade80',
              color: '#fff',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <span>{latestVoice.isMine ? '🎙️' : '🔊'}</span>
            <span>
              {latestVoice.isMine
                ? `我的语音 ${(latestVoice.payload.durationMs / 1000).toFixed(1)}"（点此试听）`
                : `${latestVoice.payload.senderName} ${(latestVoice.payload.durationMs / 1000).toFixed(1)}"（点此重听）`}
            </span>
          </button>
        )}

        {error && (
          <div
            style={{
              padding: '5px 14px',
              borderRadius: 999,
              background: 'rgba(185, 28, 28, 0.9)',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            ⚠️ {error}
          </div>
        )}
      </main>

      {/* ==================== BOTTOM START + VOICE BAR ==================== */}
      <footer
        style={{
          position: 'relative',
          zIndex: 20,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
        }}
      >
        <VoiceTalkButton
          onError={(msg) => setError(msg)}
          onSent={() => setError(null)}
        />
        {isHost ? (
          <>
            {emptyCount > 0 && (
              <button
                className="ddz-btn ddz-btn-blue"
                onClick={() => void gameSocket.fillAI()}
              >
                <Bot size={15} />
                一键补满 AI
              </button>
            )}
            <button
              className="ddz-btn ddz-btn-yellow"
              style={{ padding: '9px 28px', fontSize: 16 }}
              onClick={() => void handleStart(emptyCount > 0)}
            >
              <Play size={17} />
              {emptyCount > 0
                ? `缺 ${emptyCount} 人 · 补 AI 直接开局`
                : '立即发牌开局！'}
            </button>
          </>
        ) : (
          <button
            className={`ddz-btn ${me?.ready ? 'ddz-btn-orange' : 'ddz-btn-green'}`}
            style={{ padding: '9px 28px', fontSize: 15 }}
            onClick={() => void gameSocket.toggleReady()}
          >
            {me?.ready ? '已准备 · 等待房主开局...' : '点击准备'}
          </button>
        )}
      </footer>

      {/* ==================== QR MODAL ==================== */}
      {showQR && (
        <div className="ddz-modal-backdrop" onClick={() => setShowQR(false)}>
          <div
            className="glass-panel"
            style={{
              padding: 16,
              textAlign: 'center',
              maxWidth: 340,
              display: 'grid',
              gap: 10,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: 14, fontWeight: 900, color: '#ffe88e' }}>
                扫码直连房间 {state.roomCode}
              </span>
              <button
                className="ddz-btn-ghost"
                style={{ padding: 4 }}
                onClick={() => setShowQR(false)}
              >
                <X size={15} />
              </button>
            </div>
            {serverInfo?.qrDataUrl && (
              <div
                style={{
                  background: '#fff',
                  padding: 10,
                  borderRadius: 12,
                  margin: '0 auto',
                }}
              >
                <img
                  src={serverInfo.qrDataUrl}
                  alt="扫码加入房间"
                  style={{ width: 160, height: 160, display: 'block' }}
                />
              </div>
            )}
            <div
              style={{
                fontSize: 11,
                color: '#d4f0e2',
                wordBreak: 'break-all',
              }}
            >
              {serverInfo?.isPublic ? '微信/相机扫码：' : '同Wi-Fi扫码：'}
              {inviteUrl}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
