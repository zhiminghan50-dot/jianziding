import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  LogOut,
  Play,
  QrCode,
  UserMinus,
  UserPlus,
} from 'lucide-react';
import type {
  PlayerCount,
  RoomConfig,
  RoomPublicState,
} from '../../shared/types.ts';
import { gameSocket } from '../services/socket.ts';

interface LobbyScreenProps {
  state: RoomPublicState;
  onLeave: () => void;
  onOpenRules: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  state,
  onLeave,
  onOpenRules,
}) => {
  const me = state.seats[state.mySeatIndex];
  const isHost = Boolean(me?.isHost);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showQR, setShowQR] = useState(false);
  const [serverInfo, setServerInfo] = useState<{
    primaryUrl: string;
    qrDataUrl: string;
    lanUrls: string[];
    isPublic?: boolean;
  } | null>(null);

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
      setError('当前浏览器限制复制，请手动记录房间号：' + state.roomCode);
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
      className="felt-backdrop scroll-y"
      style={{
        padding:
          'calc(14px + var(--safe-top)) 14px calc(22px + var(--safe-bottom))',
      }}
    >
      <div
        style={{
          maxWidth: 540,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {/* Top Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <button className="ghost-btn" onClick={onLeave}>
            <LogOut size={15} />
            离开房间
          </button>
          <div style={{ fontSize: 16, fontWeight: 900, color: '#ffe28a' }}>
            黄骅尖子顶 · 等候牌桌
          </div>
          <button
            className="ghost-btn"
            style={{ padding: '7px 12px', fontSize: 12 }}
            onClick={onOpenRules}
          >
            规则
          </button>
        </div>

        {/* Room Code & Invite Card */}
        <div
          className="glass-card"
          style={{
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <div style={{ fontSize: 12, color: '#b7dec7' }}>
            把房间号发给微信/身边好友即可同桌开黑
          </div>
          <div
            style={{
              fontSize: 34,
              fontWeight: 900,
              letterSpacing: 8,
              color: '#ffe89a',
              textShadow: '0 2px 10px rgba(0,0,0,0.6)',
            }}
          >
            {state.roomCode}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            <button
              className="ghost-btn"
              style={{ fontSize: 12, padding: '7px 12px' }}
              onClick={() => void copyText(state.roomCode, 'code')}
            >
              {copiedType === 'code' ? <Check size={14} /> : <Copy size={14} />}
              {copiedType === 'code' ? '已复制房号' : '复制房号'}
            </button>
            <button
              className="ghost-btn"
              style={{ fontSize: 12, padding: '7px 12px' }}
              onClick={() => void copyText(inviteUrl, 'link')}
            >
              {copiedType === 'link' ? <Check size={14} /> : <Copy size={14} />}
              {copiedType === 'link' ? '已复制链接' : '复制邀请链接'}
            </button>
            <button
              className="ghost-btn"
              style={{ fontSize: 12, padding: '7px 12px' }}
              onClick={() => setShowQR((v) => !v)}
            >
              <QrCode size={14} />
              {showQR ? '收起二维码' : '面对面扫码进房'}
            </button>
          </div>

          {showQR && serverInfo?.qrDataUrl && (
            <div
              style={{
                marginTop: 6,
                padding: 12,
                borderRadius: 16,
                background: '#fffdf7',
                textAlign: 'center',
              }}
            >
              <img
                src={serverInfo.qrDataUrl}
                alt="扫码加入房间"
                style={{ width: 170, height: 170, display: 'block', margin: '0 auto' }}
              />
              <div
                style={{
                  marginTop: 6,
                  fontSize: 11,
                  color: '#1b4332',
                  fontWeight: 700,
                  wordBreak: 'break-all',
                }}
              >
                {serverInfo.isPublic ? '微信/相机扫码直连：' : '同 Wi-Fi 手机扫码直连：'}
                {serverInfo.primaryUrl}
              </div>
            </div>
          )}
        </div>

        {/* Live Room Rules (Host Editable) */}
        <div className="glass-card" style={{ padding: 14, display: 'grid', gap: 10 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 800, color: '#ffe28a' }}>
              房间规则 {isHost ? '（房主可随时切换）' : ''}
            </span>
            <span style={{ fontSize: 11, color: '#9cd0b3' }}>
              对红五通杀 · 对红四启三/四炸
            </span>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {([3, 4, 5, 6] as PlayerCount[]).map((n) => (
              <button
                key={n}
                disabled={!isHost}
                onClick={() => void handleUpdateConfig({ playerCount: n })}
                className={`pill-choice ${
                  state.config.playerCount === n ? 'active' : ''
                }`}
                style={{
                  padding: '6px 12px',
                  fontSize: 13,
                  fontWeight: 800,
                  flex: 1,
                  textAlign: 'center',
                  opacity: !isHost && state.config.playerCount !== n ? 0.4 : 1,
                }}
              >
                {n}人局
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              disabled={!isHost}
              onClick={() =>
                void handleUpdateConfig({
                  winMode:
                    state.config.winMode === 'FIRST_OUT'
                      ? 'ALL_OUT'
                      : 'FIRST_OUT',
                })
              }
              className="pill-choice active"
              style={{ padding: '8px 10px', fontSize: 12 }}
            >
              <div style={{ opacity: 0.72 }}>胜负规则</div>
              <div style={{ fontWeight: 900, fontSize: 13, marginTop: 2 }}>
                {state.config.winMode === 'FIRST_OUT'
                  ? '首出即胜'
                  : '全员出完（含接风）'}
              </div>
            </button>

            <button
              disabled={!isHost || state.config.playerCount === 3}
              onClick={() =>
                void handleUpdateConfig({
                  teamVisibility:
                    state.config.teamVisibility === 'HIDDEN'
                      ? 'OPEN'
                      : 'HIDDEN',
                })
              }
              className="pill-choice active"
              style={{ padding: '8px 10px', fontSize: 12 }}
            >
              <div style={{ opacity: 0.72 }}>队伍展示</div>
              <div style={{ fontWeight: 900, fontSize: 13, marginTop: 2 }}>
                {state.config.playerCount === 3
                  ? '扣三张（1打2）'
                  : state.config.teamVisibility === 'HIDDEN'
                  ? '暗队找朋友'
                  : '明牌组队'}
              </div>
            </button>
          </div>
        </div>

        {/* Seats Grid */}
        <div className="glass-card" style={{ padding: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 10,
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 800, color: '#ffe28a' }}>
              牌桌座位（{state.config.playerCount - emptyCount} /{' '}
              {state.config.playerCount}）
            </span>
            {isHost && emptyCount > 0 && (
              <button
                className="ghost-btn"
                style={{ padding: '5px 10px', fontSize: 12 }}
                onClick={() => void gameSocket.fillAI()}
              >
                <Bot size={13} />
                补满 AI
              </button>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))',
              gap: 10,
            }}
          >
            {state.seats.map((seat, idx) => (
              <div
                key={idx}
                style={{
                  borderRadius: 14,
                  padding: 10,
                  border: seat
                    ? '1px solid rgba(255,226,138,0.35)'
                    : '1px dashed rgba(255,226,138,0.25)',
                  background: seat
                    ? 'rgba(13, 45, 30, 0.8)'
                    : 'rgba(0, 0, 0, 0.22)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {seat ? (
                  <>
                    <div className="avatar-ring">
                      {seat.avatar}
                      {seat.isHost && (
                        <Crown
                          size={14}
                          color="#ffe28a"
                          style={{ position: 'absolute', top: -7, right: -4 }}
                        />
                      )}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 800 }}>
                      {seat.name}
                      {seat.seatIndex === state.mySeatIndex ? '（我）' : ''}
                    </div>
                    <div style={{ fontSize: 11, color: '#a7f3d0' }}>
                      {seat.isAI
                        ? '🤖 智能 AI 已就绪'
                        : seat.isHost
                        ? '👑 房主'
                        : seat.ready
                        ? '✅ 已准备'
                        : '⏳ 等待准备'}
                    </div>
                    {isHost && seat.isAI && (
                      <button
                        className="ghost-btn"
                        style={{ padding: '4px 10px', fontSize: 11 }}
                        onClick={() => void handleToggleAI(idx)}
                      >
                        <UserMinus size={12} />
                        移除 AI
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div
                      className="avatar-ring"
                      style={{ opacity: 0.4, fontSize: 16 }}
                    >
                      {idx + 1}
                    </div>
                    <div style={{ fontSize: 12, color: '#9ab9a8' }}>
                      等待好友入座
                    </div>
                    {isHost && (
                      <button
                        className="ghost-btn"
                        style={{ padding: '5px 10px', fontSize: 11 }}
                        onClick={() => void handleToggleAI(idx)}
                      >
                        <UserPlus size={12} />
                        补 AI 牌友
                      </button>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>

        {error && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(185, 28, 28, 0.85)',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            ⚠️ {error}
          </div>
        )}

        {/* Start / Ready Controls */}
        <div style={{ display: 'grid', gap: 10 }}>
          {isHost ? (
            <>
              <button
                className="gold-btn"
                style={{ width: '100%', padding: '14px 20px', fontSize: 16 }}
                onClick={() => void handleStart(emptyCount > 0)}
              >
                <Play size={18} />
                {emptyCount > 0
                  ? `缺 ${emptyCount} 人 · 一键补 AI 直接开局`
                  : '人已齐 · 立即发牌开局！'}
              </button>
            </>
          ) : (
            <button
              className={me?.ready ? 'ghost-btn' : 'gold-btn'}
              style={{ width: '100%', padding: '14px 20px', fontSize: 16 }}
              onClick={() => void gameSocket.toggleReady()}
            >
              {me?.ready ? '已准备 · 等待房主发牌...' : '点击准备'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
