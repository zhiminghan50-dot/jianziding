import React, { useEffect, useState } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { RoomConfig, RoomPublicState } from '../shared/types.ts';
import { DialectStudioModal } from './components/DialectStudioModal.tsx';
import { HomeScreen } from './components/HomeScreen.tsx';
import { LobbyScreen } from './components/LobbyScreen.tsx';
import { RulesModal } from './components/RulesModal.tsx';
import { TableScreen } from './components/TableScreen.tsx';
import {
  gameSocket,
  loadProfile,
  saveLastRoom,
  type PlayerProfile,
} from './services/socket.ts';
import { voiceIntercom } from './services/voice.ts';

function readRoomParamFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') || '').replace(/\D/g, '').slice(0, 6);
  } catch {
    return '';
  }
}

export const App: React.FC = () => {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomPublicState | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [dialectOpen, setDialectOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [initialRoomCode] = useState<string>(() => readRoomParamFromUrl());
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 844,
    h: typeof window !== 'undefined' ? window.innerHeight : 390,
  }));

  useEffect(() => {
    const syncViewport = () => {
      const vv = window.visualViewport;
      const w = Math.round(vv?.width || window.innerWidth);
      const h = Math.round(vv?.height || window.innerHeight);
      setViewport({ w, h });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  useEffect(() => {
    StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    StatusBar.setBackgroundColor({ color: '#051e15' }).catch(() => {});
    // Request native screen orientation lock where supported (Android Chrome / PWA)
    try {
      // @ts-expect-error ScreenOrientation.lock is optional in browsers
      window.screen?.orientation?.lock?.('landscape')?.catch?.(() => {});
    } catch {
      // fallback CSS rotation handles portrait phones automatically
    }

    const unlockOnce = () => voiceIntercom.unlockPlayback();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });

    gameSocket.connect();
    setConnected(gameSocket.isConnected());

    const offConn = gameSocket.onConnectionChange(setConnected);
    const offState = gameSocket.onState((next) => {
      setRoomState(next);
      saveLastRoom(next.roomCode);
      setErrorMsg(null);
    });

    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
      offConn();
      offState();
    };
  }, []);

  const handleCreateRoom = async (config: RoomConfig, quickSolo: boolean) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await gameSocket.createRoom({
        name: profile.name || '黄骅牌友',
        avatar: profile.avatar,
        config,
        quickSolo,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
      } else {
        saveLastRoom(res.roomCode);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '创建房间失败');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (roomCode: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await gameSocket.joinRoom({
        roomCode,
        name: profile.name || '黄骅牌友',
        avatar: profile.avatar,
      });
      if (!res.ok) {
        setErrorMsg(res.error);
        if (res.error.includes('不存在')) {
          saveLastRoom(null);
        }
      } else {
        saveLastRoom(res.roomCode);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '加入房间失败');
    } finally {
      setLoading(false);
    }
  };

  const handleLeave = () => {
    gameSocket.leaveRoom();
    setRoomState(null);
  };

  const handleReconnectServer = (url: string) => {
    gameSocket.connect(url);
  };

  // Strictly landscape-only everywhere: whenever screen height > width, force 90deg landscape stage!
  const forceRotatePortrait = viewport.h > viewport.w;
  const stageStyle: React.CSSProperties = forceRotatePortrait
    ? {
        position: 'fixed',
        width: viewport.h,
        height: viewport.w,
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%) rotate(90deg)',
        transformOrigin: 'center center',
      }
    : {
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        transform: 'none',
      };

  return (
    <div
      className={`landscape-stage ${forceRotatePortrait ? 'is-rotated' : ''}`}
      style={stageStyle}
    >
      {!roomState ? (
        <HomeScreen
          profile={profile}
          onChangeProfile={setProfile}
          connected={connected}
          initialRoomCode={initialRoomCode}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onOpenRules={() => setRulesOpen(true)}
          onOpenDialect={() => setDialectOpen(true)}
          onReconnectServer={handleReconnectServer}
          errorMsg={errorMsg}
          loading={loading}
        />
      ) : roomState.phase === 'LOBBY' ? (
        <LobbyScreen
          state={roomState}
          onLeave={handleLeave}
          onOpenRules={() => setRulesOpen(true)}
          onOpenDialect={() => setDialectOpen(true)}
        />
      ) : (
        <TableScreen
          state={roomState}
          onLeave={handleLeave}
          onOpenRules={() => setRulesOpen(true)}
          onOpenDialect={() => setDialectOpen(true)}
        />
      )}

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
      <DialectStudioModal
        open={dialectOpen}
        onClose={() => setDialectOpen(false)}
      />
    </div>
  );
};
