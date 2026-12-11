import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Delete,
  DoorOpen,
  Edit3,
  Mic,
  Server,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  PlayerCount,
  RoomConfig,
  TeamVisibility,
  TotalRoundsOption,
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
  onOpenDialect: () => void;
  onReconnectServer: (url: string) => void;
  errorMsg: string | null;
  loading: boolean;
}

const MODE_CARDS: {
  count: PlayerCount;
  title: string;
  subtitle: string;
  icon: string;
  theme: 'amber' | 'emerald' | 'royal' | 'crimson';
  ribbon?: string;
}[] = [
  {
    count: 3,
    title: '3人扣三张',
    subtitle: '54张抢底 · 1打2',
    icon: '👑',
    theme: 'amber',
  },
  {
    count: 4,
    title: '4人经典局',
    subtitle: '双红A找朋友 · 2v2',
    icon: '🔥',
    theme: 'emerald',
    ribbon: '热门',
  },
  {
    count: 5,
    title: '5人双王局',
    subtitle: '大小王同队 · 2打3',
    icon: '⚡',
    theme: 'royal',
  },
  {
    count: 6,
    title: '6人双王局',
    subtitle: '大小王同队 · 2打4',
    icon: '🃏',
    theme: 'crimson',
  },
];

const ROUND_OPTIONS: { value: TotalRoundsOption; label: string }[] = [
  { value: 4, label: '4局' },
  { value: 8, label: '8局' },
  { value: 12, label: '12局' },
  { value: 16, label: '16局' },
  { value: 0, label: '不限' },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  onChangeProfile,
  connected,
  initialRoomCode,
  onCreateRoom,
  onJoinRoom,
  onOpenRules,
  onOpenDialect,
  onReconnectServer,
  errorMsg,
  loading,
}) => {
  const [playerCount, setPlayerCount] = useState<PlayerCount>(4);
  const [winMode, setWinMode] = useState<WinMode>('FIRST_OUT');
  const [teamVisibility, setTeamVisibility] = useState<TeamVisibility>('HIDDEN');
  const [allowDoubling, setAllowDoubling] = useState<boolean>(true);
  const [totalRounds, setTotalRounds] = useState<TotalRoundsOption>(8);
  const [joinOpen, setJoinOpen] = useState(Boolean(initialRoomCode));
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [profileOpen, setProfileOpen] = useState(false);
  const [serverOpen, setServerOpen] = useState(
    isNativeCapacitor() && !getSavedServerUrl()
  );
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
    setServerOpen(false);
  };

  const pressDigit = (d: string) => {
    setJoinCode((prev) => (prev.length < 6 ? prev + d : prev));
  };

  return (
    <div
      className="ddz-hall-bg"
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding:
          '8px calc(14px + var(--safe-right)) 10px calc(14px + var(--safe-left))',
      }}
    >
      {/* ==================== TOP HEADER BAR ==================== */}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '4px 10px',
          borderRadius: 14,
          background: 'rgba(4, 22, 16, 0.72)',
          border: '1px solid rgba(255, 226, 138, 0.25)',
        }}
      >
        {/* Left: Profile */}
        <button
          onClick={() => setProfileOpen(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'transparent',
            border: 'none',
            padding: 0,
            cursor: 'pointer',
            color: '#fff',
            textAlign: 'left',
          }}
        >
          <div
            className="ddz-avatar-frame"
            style={{ width: 38, height: 38, fontSize: 20, borderRadius: 10 }}
          >
            {profile.avatar}
          </div>
          <div>
            <div
              style={{
                fontSize: 13.5,
                fontWeight: 900,
                color: '#fff6d6',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              {profile.name}
              <Edit3 size={12} color="#ffe28a" />
            </div>
            <div
              style={{
                fontSize: 10.5,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                color: connected ? '#6ee7b7' : '#fca5a5',
              }}
            >
              {connected ? <Wifi size={11} /> : <WifiOff size={11} />}
              {connected ? '服务器在线' : '连接服务器中...'}
            </div>
          </div>
        </button>

        {/* Center: Crest Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <img
            src="/icon-192.png"
            alt="黄骅尖子顶"
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              border: '1.5px solid #ffe28a',
            }}
          />
          <div>
            <div
              style={{
                fontSize: 18,
                fontWeight: 900,
                letterSpacing: 3,
                color: '#ffe88e',
                textShadow: '0 2px 4px rgba(0,0,0,0.65)',
                lineHeight: 1.1,
              }}
            >
              黄骅尖子顶
            </div>
            <div style={{ fontSize: 10, color: '#b4e4ce', letterSpacing: 1 }}>
              地道打娘娘 · 黄骅口音播报 · v2.3 纯横屏版
            </div>
          </div>
        </div>

        {/* Right: Quick buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {lastRoom && (
            <button
              className="ddz-btn ddz-btn-yellow"
              style={{ padding: '4px 10px', fontSize: 11.5 }}
              disabled={loading || !connected}
              onClick={() => void onJoinRoom(lastRoom)}
            >
              重连 {lastRoom}
            </button>
          )}
          <button
            className="ddz-btn ddz-btn-blue"
            style={{ padding: '5px 12px', fontSize: 12 }}
            onClick={() => setJoinOpen(true)}
          >
            <DoorOpen size={14} />
            输房号加入
          </button>
          <button className="ddz-btn-ghost" onClick={onOpenDialect}>
            <Mic size={13} />
            黄骅口音
          </button>
          <button className="ddz-btn-ghost" onClick={onOpenRules}>
            <BookOpen size={13} />
            规则
          </button>
          <button
            className="ddz-btn-ghost"
            onClick={() => setServerOpen(true)}
            title="服务器配置"
          >
            <Server size={13} />
          </button>
        </div>
      </header>

      {/* Error Toast */}
      {errorMsg && (
        <div
          style={{
            margin: '4px auto 0',
            padding: '4px 16px',
            borderRadius: 999,
            background: 'rgba(185, 28, 28, 0.92)',
            border: '1px solid #fecaca',
            fontSize: 12,
            fontWeight: 800,
            color: '#fff',
          }}
        >
          ⚠️ {errorMsg}
        </div>
      )}

      {/* ==================== CENTER 4 MODE CARDS ==================== */}
      <main
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: 12,
          alignItems: 'stretch',
          padding: '10px 4px',
          maxHeight: 220,
          margin: 'auto 0',
          width: '100%',
        }}
      >
        {MODE_CARDS.map((card) => {
          const active = playerCount === card.count;
          return (
            <button
              key={card.count}
              onClick={() => setPlayerCount(card.count)}
              className={`mode-card ${card.theme} ${active ? 'active' : ''}`}
            >
              {card.ribbon && <span className="mode-ribbon">{card.ribbon}</span>}
              <div
                style={{
                  fontSize: 32,
                  lineHeight: 1,
                  filter: 'drop-shadow(0 3px 6px rgba(0,0,0,0.45))',
                }}
              >
                {card.icon}
              </div>
              <div>
                <div
                  style={{
                    fontSize: 16,
                    fontWeight: 900,
                    color: '#fff',
                    textShadow: '0 2px 4px rgba(0,0,0,0.5)',
                  }}
                >
                  {card.title}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'rgba(255,250,235,0.9)',
                    marginTop: 3,
                    fontWeight: 700,
                  }}
                >
                  {card.subtitle}
                </div>
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 900,
                  padding: '2px 10px',
                  borderRadius: 999,
                  background: active
                    ? '#fff2a1'
                    : 'rgba(0, 0, 0, 0.28)',
                  color: active ? '#4a2000' : '#fff',
                }}
              >
                {active ? '✓ 已选玩法' : '点击选择'}
              </div>
            </button>
          );
        })}
      </main>

      {/* ==================== BOTTOM RULE TOGGLES + CTA BAR ==================== */}
      <footer
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
          padding: '7px 12px',
          borderRadius: 16,
          background: 'linear-gradient(180deg, rgba(11, 44, 32, 0.92), rgba(5, 22, 16, 0.96))',
          border: '1.5px solid rgba(240, 179, 58, 0.42)',
        }}
      >
        {/* Left: Host Room Rule Toggles (Win Mode, Doubling, Total Rounds, Team Visibility) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ fontSize: 11, color: '#ffe28a', fontWeight: 800 }}>
                胜负：
              </span>
              <button
                className="ddz-btn-ghost"
                style={{
                  padding: '3px 8px',
                  fontSize: 11,
                  background:
                    winMode === 'FIRST_OUT'
                      ? 'rgba(240, 179, 58, 0.32)'
                      : 'rgba(0,0,0,0.3)',
                  borderColor:
                    winMode === 'FIRST_OUT'
                      ? '#ffe28a'
                      : 'rgba(255,255,255,0.18)',
                  color: winMode === 'FIRST_OUT' ? '#fff3b0' : '#b7d7c8',
                }}
                onClick={() => setWinMode('FIRST_OUT')}
              >
                首出即胜
              </button>
              <button
                className="ddz-btn-ghost"
                style={{
                  padding: '3px 8px',
                  fontSize: 11,
                  background:
                    winMode === 'ALL_OUT'
                      ? 'rgba(240, 179, 58, 0.32)'
                      : 'rgba(0,0,0,0.3)',
                  borderColor:
                    winMode === 'ALL_OUT'
                      ? '#ffe28a'
                      : 'rgba(255,255,255,0.18)',
                  color: winMode === 'ALL_OUT' ? '#fff3b0' : '#b7d7c8',
                }}
                onClick={() => setWinMode('ALL_OUT')}
              >
                全员出完
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span style={{ fontSize: 11, color: '#ffe28a', fontWeight: 800 }}>
                加倍：
              </span>
              <button
                className="ddz-btn-ghost"
                style={{
                  padding: '3px 8px',
                  fontSize: 11,
                  background: allowDoubling
                    ? 'rgba(240, 179, 58, 0.32)'
                    : 'rgba(0,0,0,0.3)',
                  borderColor: allowDoubling
                    ? '#ffe28a'
                    : 'rgba(255,255,255,0.18)',
                  color: allowDoubling ? '#fff3b0' : '#b7d7c8',
                }}
                onClick={() => setAllowDoubling(true)}
              >
                允许加倍
              </button>
              <button
                className="ddz-btn-ghost"
                style={{
                  padding: '3px 8px',
                  fontSize: 11,
                  background: !allowDoubling
                    ? 'rgba(240, 179, 58, 0.32)'
                    : 'rgba(0,0,0,0.3)',
                  borderColor: !allowDoubling
                    ? '#ffe28a'
                    : 'rgba(255,255,255,0.18)',
                  color: !allowDoubling ? '#fff3b0' : '#b7d7c8',
                }}
                onClick={() => setAllowDoubling(false)}
              >
                不加倍
              </button>
            </div>

            {playerCount >= 4 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                <span style={{ fontSize: 11, color: '#ffe28a', fontWeight: 800 }}>
                  队友：
                </span>
                <button
                  className="ddz-btn-ghost"
                  style={{
                    padding: '3px 7px',
                    fontSize: 11,
                    background:
                      teamVisibility === 'HIDDEN'
                        ? 'rgba(240, 179, 58, 0.32)'
                        : 'rgba(0,0,0,0.3)',
                    borderColor:
                      teamVisibility === 'HIDDEN'
                        ? '#ffe28a'
                        : 'rgba(255,255,255,0.18)',
                    color: teamVisibility === 'HIDDEN' ? '#fff3b0' : '#b7d7c8',
                  }}
                  onClick={() => setTeamVisibility('HIDDEN')}
                >
                  暗队
                </button>
                <button
                  className="ddz-btn-ghost"
                  style={{
                    padding: '3px 7px',
                    fontSize: 11,
                    background:
                      teamVisibility === 'OPEN'
                        ? 'rgba(240, 179, 58, 0.32)'
                        : 'rgba(0,0,0,0.3)',
                    borderColor:
                      teamVisibility === 'OPEN'
                        ? '#ffe28a'
                        : 'rgba(255,255,255,0.18)',
                    color: teamVisibility === 'OPEN' ? '#fff3b0' : '#b7d7c8',
                  }}
                  onClick={() => setTeamVisibility('OPEN')}
                >
                  明队
                </button>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ fontSize: 11, color: '#ffe28a', fontWeight: 800 }}>
              局数：
            </span>
            {ROUND_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                className="ddz-btn-ghost"
                style={{
                  padding: '2.5px 9px',
                  fontSize: 11,
                  background:
                    totalRounds === opt.value
                      ? 'rgba(240, 179, 58, 0.34)'
                      : 'rgba(0,0,0,0.3)',
                  borderColor:
                    totalRounds === opt.value
                      ? '#ffe28a'
                      : 'rgba(255,255,255,0.18)',
                  color: totalRounds === opt.value ? '#fff3b0' : '#b7d7c8',
                }}
                onClick={() => setTotalRounds(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right: Main Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="ddz-btn ddz-btn-green"
            disabled={loading || !connected}
            onClick={() =>
              void onCreateRoom(
                {
                  playerCount,
                  winMode,
                  teamVisibility,
                  allowDoubling,
                  totalRounds,
                },
                false
              )
            }
          >
            <Users size={15} />
            建好友房({playerCount}人)
          </button>

          <button
            className="ddz-btn ddz-btn-yellow"
            disabled={loading || !connected}
            onClick={() =>
              void onCreateRoom(
                {
                  playerCount,
                  winMode,
                  teamVisibility,
                  allowDoubling,
                  totalRounds,
                },
                true
              )
            }
          >
            <Bot size={15} />
            单人开局(AI)
          </button>
        </div>
      </footer>

      {/* ==================== JOIN ROOM KEYPAD MODAL (DOUDIZHU STYLE!) ==================== */}
      {joinOpen && (
        <div className="ddz-modal-backdrop" onClick={() => setJoinOpen(false)}>
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 440,
              padding: '14px 18px',
              display: 'grid',
              gap: 10,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: 16, fontWeight: 900, color: '#ffe88e' }}>
                🚪 输入 6 位好友房间号
              </span>
              <button
                className="ddz-btn-ghost"
                style={{ padding: 5 }}
                onClick={() => setJoinOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            {/* 6 Digit Boxes */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(6, 1fr)',
                gap: 8,
              }}
            >
              {[0, 1, 2, 3, 4, 5].map((idx) => (
                <div
                  key={idx}
                  style={{
                    height: 42,
                    borderRadius: 10,
                    background: 'rgba(0,0,0,0.42)',
                    border:
                      joinCode.length === idx
                        ? '2px solid #ffe88e'
                        : '1.5px solid rgba(255,226,138,0.32)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 22,
                    fontWeight: 900,
                    color: '#fff2a1',
                  }}
                >
                  {joinCode[idx] ?? ''}
                </div>
              ))}
            </div>

            {/* On-Screen Numeric Keypad (works cleanly even when CSS rotated!) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(6, 1fr)',
                gap: 6,
              }}
            >
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'].map((d) => (
                <button
                  key={d}
                  className="ddz-btn-ghost"
                  style={{
                    height: 36,
                    fontSize: 17,
                    fontWeight: 900,
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.1)',
                  }}
                  onClick={() => pressDigit(d)}
                >
                  {d}
                </button>
              ))}
              <button
                className="ddz-btn-ghost"
                style={{
                  height: 36,
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.25)',
                }}
                onClick={() => setJoinCode((p) => p.slice(0, -1))}
              >
                <Delete size={16} />
              </button>
              <button
                className="ddz-btn-ghost"
                style={{ height: 36, borderRadius: 10, fontSize: 12 }}
                onClick={() => setJoinCode('')}
              >
                清空
              </button>
            </div>

            <button
              className="ddz-btn ddz-btn-yellow"
              style={{ width: '100%', padding: '9px 16px', fontSize: 15 }}
              disabled={loading || !connected || joinCode.length < 6}
              onClick={() => void onJoinRoom(joinCode)}
            >
              进入牌桌
            </button>
          </div>
        </div>
      )}

      {/* ==================== PROFILE MODAL ==================== */}
      {profileOpen && (
        <div
          className="ddz-modal-backdrop"
          onClick={() => setProfileOpen(false)}
        >
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 420,
              padding: 16,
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
              <span style={{ fontSize: 15, fontWeight: 900, color: '#ffe88e' }}>
                修改昵称与头像
              </span>
              <button
                className="ddz-btn-ghost"
                style={{ padding: 5 }}
                onClick={() => setProfileOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <input
              value={profile.name}
              maxLength={12}
              onChange={(e) => updateName(e.target.value)}
              placeholder="输入牌桌昵称"
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: 10,
                border: '1.5px solid rgba(255,226,138,0.4)',
                background: 'rgba(0,0,0,0.38)',
                color: '#fff',
                fontSize: 14,
                fontWeight: 700,
              }}
            />
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(10, 1fr)',
                gap: 5,
              }}
            >
              {AVATAR_CHOICES.map((av) => (
                <button
                  key={av}
                  onClick={() => updateAvatar(av)}
                  style={{
                    height: 34,
                    borderRadius: 9,
                    fontSize: 18,
                    border:
                      profile.avatar === av
                        ? '2px solid #ffe88e'
                        : '1px solid rgba(255,255,255,0.16)',
                    background:
                      profile.avatar === av
                        ? 'rgba(240,179,58,0.3)'
                        : 'rgba(0,0,0,0.3)',
                    cursor: 'pointer',
                  }}
                >
                  {av}
                </button>
              ))}
            </div>
            <button
              className="ddz-btn ddz-btn-yellow"
              onClick={() => setProfileOpen(false)}
            >
              保存完成
            </button>
          </div>
        </div>
      )}

      {/* ==================== SERVER CONFIG MODAL ==================== */}
      {serverOpen && (
        <div className="ddz-modal-backdrop" onClick={() => setServerOpen(false)}>
          <div
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: 440,
              padding: 16,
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
                联机服务器地址（原生 App 可切换）
              </span>
              <button
                className="ddz-btn-ghost"
                style={{ padding: 5 }}
                onClick={() => setServerOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
            <input
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder="https://huanghua-jianziding.onrender.com"
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 10,
                border: '1px solid rgba(255,226,138,0.4)',
                background: 'rgba(0,0,0,0.38)',
                color: '#fff',
                fontSize: 13,
              }}
            />
            <button
              className="ddz-btn ddz-btn-yellow"
              onClick={handleSaveServer}
            >
              保存并重新连接
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
