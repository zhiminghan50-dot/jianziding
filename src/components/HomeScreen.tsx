import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  DoorOpen,
  PlusCircle,
  Server,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  PlayerCount,
  RoomConfig,
  TeamVisibility,
  WinMode,
} from '../../shared/types.ts';
import {
  AVATAR_CHOICES,
  getLastRoom,
  getSavedServerUrl,
  isNativeCapacitor,
  saveProfile,
  saveServerUrl,
  type PlayerProfile,
} from '../services/socket.ts';

interface HomeScreenProps {
  profile: PlayerProfile;
  onChangeProfile: (p: PlayerProfile) => void;
  connected: boolean;
  initialRoomCode: string;
  onCreateRoom: (config: RoomConfig, quickSolo: boolean) => Promise<void>;
  onJoinRoom: (roomCode: string) => Promise<void>;
  onOpenRules: () => void;
  onReconnectServer: (url: string) => void;
  errorMsg: string | null;
  loading: boolean;
}

const PLAYER_OPTIONS: { count: PlayerCount; title: string; desc: string }[] = [
  { count: 3, title: '3 人局', desc: '扣三张 · 1打2' },
  { count: 4, title: '4 人经典', desc: '双红A找朋友' },
  { count: 5, title: '5 人局', desc: '双王 2打3' },
  { count: 6, title: '6 人局', desc: '双王 2打4' },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  onChangeProfile,
  connected,
  initialRoomCode,
  onCreateRoom,
  onJoinRoom,
  onOpenRules,
  onReconnectServer,
  errorMsg,
  loading,
}) => {
  const [playerCount, setPlayerCount] = useState<PlayerCount>(4);
  const [winMode, setWinMode] = useState<WinMode>('FIRST_OUT');
  const [teamVisibility, setTeamVisibility] = useState<TeamVisibility>('HIDDEN');
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [activeTab, setActiveTab] = useState<'create' | 'join'>(
    initialRoomCode ? 'join' : 'create'
  );
  const [showServerPanel, setShowServerPanel] = useState(isNativeCapacitor());
  const [serverInput, setServerInput] = useState(getSavedServerUrl());
  const lastRoom = getLastRoom();

  const updateName = (name: string) => {
    const next = { ...profile, name };
    onChangeProfile(next);
    saveProfile(next);
  };

  const updateAvatar = (avatar: string) => {
    const next = { ...profile, avatar };
    onChangeProfile(next);
    saveProfile(next);
  };

  const handleSaveServer = () => {
    saveServerUrl(serverInput);
    onReconnectServer(serverInput);
    setShowServerPanel(false);
  };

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
          maxWidth: 520,
          margin: '0 auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        {/* Top Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/icon-192.png"
              alt="黄骅尖子顶"
              style={{
                width: 48,
                height: 48,
                borderRadius: 12,
                boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
              }}
            />
            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: 22,
                  fontWeight: 900,
                  color: '#ffe28a',
                  letterSpacing: 2,
                  textShadow: '0 2px 6px rgba(0,0,0,0.6)',
                }}
              >
                黄骅尖子顶
              </h1>
              <div
                style={{
                  fontSize: 12,
                  color: '#b7dec7',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>地道打娘娘 · 好友联机版</span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                    fontSize: 11,
                    color: connected ? '#6ee7b7' : '#fca5a5',
                  }}
                >
                  {connected ? <Wifi size={12} /> : <WifiOff size={12} />}
                  {connected ? '已连线' : '连接中'}
                </span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              className="ghost-btn"
              style={{ padding: '7px 11px', fontSize: 12 }}
              onClick={onOpenRules}
            >
              <BookOpen size={14} />
              规则
            </button>
            <button
              className="ghost-btn"
              style={{ padding: '7px 10px' }}
              onClick={() => setShowServerPanel((v) => !v)}
              title="服务器地址配置"
            >
              <Server size={14} />
            </button>
          </div>
        </div>

        {/* Optional Server Address Config (for Capacitor iOS/Android App) */}
        {showServerPanel && (
          <div className="glass-card" style={{ padding: 14 }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 800,
                color: '#ffe28a',
                marginBottom: 6,
              }}
            >
              联机服务器地址（手机原生 App 专用）
            </div>
            <div style={{ fontSize: 12, color: '#bdd7c8', marginBottom: 8 }}>
              填写局域网地址（如 <code>http://192.168.1.8:3000</code>）或云端服务器域名：
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder="http://192.168.1.x:3000"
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
                style={{ padding: '8px 16px', fontSize: 13 }}
                onClick={handleSaveServer}
              >
                连接
              </button>
            </div>
          </div>
        )}

        {/* Reconnect Quick Banner */}
        {lastRoom && (
          <div
            className="glass-card"
            style={{
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              borderColor: 'rgba(255,226,138,0.7)',
            }}
          >
            <div style={{ fontSize: 13 }}>
              检测到上次房间 <b style={{ color: '#ffe28a' }}>{lastRoom}</b>
            </div>
            <button
              className="gold-btn"
              style={{ padding: '6px 14px', fontSize: 13 }}
              disabled={loading}
              onClick={() => void onJoinRoom(lastRoom)}
            >
              一键重连
            </button>
          </div>
        )}

        {/* Player Profile Card */}
        <div className="glass-card" style={{ padding: 14 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginBottom: 10,
            }}
          >
            <div
              className="avatar-ring"
              style={{ width: 46, height: 46, flexShrink: 0 }}
            >
              {profile.avatar}
            </div>
            <div style={{ flex: 1 }}>
              <div
                style={{
                  fontSize: 11,
                  color: '#b7dec7',
                  marginBottom: 4,
                }}
              >
                我的牌桌昵称
              </div>
              <input
                value={profile.name}
                maxLength={12}
                onChange={(e) => updateName(e.target.value)}
                placeholder="输入你的昵称"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,226,138,0.3)',
                  background: 'rgba(0,0,0,0.32)',
                  color: '#fff9e6',
                  fontSize: 14,
                  fontWeight: 700,
                }}
              />
            </div>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(10, minmax(0, 1fr))',
              gap: 4,
            }}
          >
            {AVATAR_CHOICES.map((av) => (
              <button
                key={av}
                onClick={() => updateAvatar(av)}
                style={{
                  width: '100%',
                  aspectRatio: '1 / 1',
                  maxWidth: 36,
                  margin: '0 auto',
                  borderRadius: 999,
                  fontSize: 17,
                  padding: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border:
                    profile.avatar === av
                      ? '2px solid #ffe28a'
                      : '1px solid rgba(255,255,255,0.16)',
                  background:
                    profile.avatar === av
                      ? 'rgba(224,167,59,0.28)'
                      : 'rgba(0,0,0,0.28)',
                  cursor: 'pointer',
                }}
              >
                {av}
              </button>
            ))}
          </div>
        </div>

        {/* Mode Switch Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            background: 'rgba(6, 20, 14, 0.72)',
            padding: 5,
            borderRadius: 16,
            border: '1px solid rgba(255,226,138,0.22)',
          }}
        >
          <button
            onClick={() => setActiveTab('create')}
            style={{
              padding: '10px 8px',
              borderRadius: 12,
              border: 'none',
              fontSize: 14,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background:
                activeTab === 'create'
                  ? 'linear-gradient(180deg, #f8d97c, #c98c24)'
                  : 'transparent',
              color: activeTab === 'create' ? '#361904' : '#c6ddd0',
            }}
          >
            <PlusCircle size={16} />
            创建房间 / 选几人局
          </button>
          <button
            onClick={() => setActiveTab('join')}
            style={{
              padding: '10px 8px',
              borderRadius: 12,
              border: 'none',
              fontSize: 14,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background:
                activeTab === 'join'
                  ? 'linear-gradient(180deg, #f8d97c, #c98c24)'
                  : 'transparent',
              color: activeTab === 'join' ? '#361904' : '#c6ddd0',
            }}
          >
            <DoorOpen size={16} />
            输入房间号加入
          </button>
        </div>

        {errorMsg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 12,
              background: 'rgba(185, 28, 28, 0.85)',
              border: '1px solid #fca5a5',
              fontSize: 13,
              fontWeight: 700,
              color: '#fff',
            }}
          >
            ⚠️ {errorMsg}
          </div>
        )}

        {activeTab === 'create' ? (
          <div
            className="glass-card"
            style={{ padding: 13, display: 'grid', gap: 11 }}
          >
            {/* Player Count */}
            <div>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: '#ffe28a',
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Users size={15} />
                选择几人局
              </div>
              <div
                className="pill-toggle-group"
                style={{ gridTemplateColumns: '1fr 1fr' }}
              >
                {PLAYER_OPTIONS.map((opt) => (
                  <button
                    key={opt.count}
                    className={`pill-choice ${
                      playerCount === opt.count ? 'active' : ''
                    }`}
                    onClick={() => setPlayerCount(opt.count)}
                  >
                    <div style={{ fontSize: 15, fontWeight: 900 }}>
                      {opt.title}
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.82, marginTop: 2 }}>
                      {opt.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Win Mode (Host Choice!) */}
            <div>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 800,
                  color: '#ffe28a',
                  marginBottom: 8,
                }}
              >
                胜负判定规则（房主自选）
              </div>
              <div
                className="pill-toggle-group"
                style={{ gridTemplateColumns: '1fr 1fr' }}
              >
                <button
                  className={`pill-choice ${
                    winMode === 'FIRST_OUT' ? 'active' : ''
                  }`}
                  onClick={() => setWinMode('FIRST_OUT')}
                >
                  <div style={{ fontSize: 14, fontWeight: 900 }}>首出即胜</div>
                  <div style={{ fontSize: 11, opacity: 0.82, marginTop: 2 }}>
                    本队任一人跑完立刻赢
                  </div>
                </button>
                <button
                  className={`pill-choice ${
                    winMode === 'ALL_OUT' ? 'active' : ''
                  }`}
                  onClick={() => setWinMode('ALL_OUT')}
                >
                  <div style={{ fontSize: 14, fontWeight: 900 }}>全员出完</div>
                  <div style={{ fontSize: 11, opacity: 0.82, marginTop: 2 }}>
                    含接风 · 完胜双扣×2
                  </div>
                </button>
              </div>
            </div>

            {/* Team Visibility (for 4-6p) */}
            {playerCount >= 4 && (
              <div>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 800,
                    color: '#ffe28a',
                    marginBottom: 8,
                  }}
                >
                  队友亮明方式
                </div>
                <div
                  className="pill-toggle-group"
                  style={{ gridTemplateColumns: '1fr 1fr' }}
                >
                  <button
                    className={`pill-choice ${
                      teamVisibility === 'HIDDEN' ? 'active' : ''
                    }`}
                    onClick={() => setTeamVisibility('HIDDEN')}
                  >
                    <div style={{ fontSize: 14, fontWeight: 900 }}>
                      暗队找朋友
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.82, marginTop: 2 }}>
                      打出红A/王牌时现身
                    </div>
                  </button>
                  <button
                    className={`pill-choice ${
                      teamVisibility === 'OPEN' ? 'active' : ''
                    }`}
                    onClick={() => setTeamVisibility('OPEN')}
                  >
                    <div style={{ fontSize: 14, fontWeight: 900 }}>明牌组队</div>
                    <div style={{ fontSize: 11, opacity: 0.82, marginTop: 2 }}>
                      开局直接显示队友标志
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Fixed Local Highlights Note */}
            <div
              style={{
                fontSize: 12,
                color: '#c4e0d0',
                background: 'rgba(0,0,0,0.24)',
                borderRadius: 12,
                padding: '9px 12px',
                lineHeight: 1.5,
              }}
            >
              🔥 已内置地道规则：<b>对红五</b>全场通杀 · <b>对红四</b>可启三张炸弹与四张轰 · <b>黑桃 4</b>首出 · 三张即炸、顺子 3 张起连
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'grid', gap: 10 }}>
              <button
                className="gold-btn"
                style={{ width: '100%', padding: '13px 20px', fontSize: 16 }}
                disabled={loading || !connected}
                onClick={() =>
                  void onCreateRoom(
                    { playerCount, winMode, teamVisibility },
                    false
                  )
                }
              >
                <Users size={18} />
                创建好友房（支持邀请 & 缺人补AI）
              </button>

              <button
                className="ghost-btn"
                style={{ width: '100%', padding: '11px 16px' }}
                disabled={loading || !connected}
                onClick={() =>
                  void onCreateRoom(
                    { playerCount, winMode, teamVisibility },
                    true
                  )
                }
              >
                <Bot size={16} />
                单人快速开一局（自动配满 AI 牌友）
              </button>
            </div>
          </div>
        ) : (
          <div
            className="glass-card"
            style={{ padding: 18, display: 'grid', gap: 14 }}
          >
            <div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 800,
                  color: '#ffe28a',
                  marginBottom: 8,
                }}
              >
                输入 6 位数字房间号
              </div>
              <input
                inputMode="numeric"
                maxLength={6}
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="例如：886622"
                style={{
                  width: '100%',
                  padding: '14px 16px',
                  borderRadius: 14,
                  border: '1.5px solid rgba(255,226,138,0.45)',
                  background: 'rgba(0,0,0,0.38)',
                  color: '#ffe89a',
                  fontSize: 26,
                  fontWeight: 900,
                  letterSpacing: 10,
                  textAlign: 'center',
                }}
              />
            </div>

            <button
              className="gold-btn"
              style={{ width: '100%', padding: '13px 20px', fontSize: 16 }}
              disabled={loading || !connected || joinCode.length < 6}
              onClick={() => void onJoinRoom(joinCode)}
            >
              <DoorOpen size={18} />
              进入牌桌房间
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
