import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { gameSocket } from '../services/socket.ts';
import { MAX_VOICE_MS, voiceIntercom } from '../services/voice.ts';

interface VoiceTalkButtonProps {
  onError?: (msg: string) => void;
  onSent?: (durationSec: number) => void;
  compact?: boolean;
}

export const VoiceTalkButton: React.FC<VoiceTalkButtonProps> = ({
  onError,
  onSent,
  compact = false,
}) => {
  const [recording, setRecording] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);

  const activeRef = useRef(false);
  const cancellingRef = useRef(false);
  const startPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const startTimeRef = useRef(0);
  const tickRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
      if (activeRef.current) {
        voiceIntercom.stopRecording(true);
        activeRef.current = false;
      }
    };
  }, []);

  const finishRecording = async (forceCancel: boolean) => {
    if (!activeRef.current) return;
    activeRef.current = false;
    clearTimers();

    const shouldCancel = forceCancel || cancellingRef.current;
    cancellingRef.current = false;
    setRecording(false);
    setCancelling(false);
    setElapsedMs(0);

    const result = voiceIntercom.stopRecording(shouldCancel);
    if (shouldCancel) return;
    if (!result) {
      onError?.('按住时间太短，请按住说话再松开');
      return;
    }
    if (result.silent) {
      onError?.('未检测到麦克风声音，请检查手机麦克风权限或别捂住麦');
      return;
    }

    try {
      const res = await gameSocket.sendVoice(result.audioBase64, result.durationMs);
      if (!res.ok) {
        onError?.(res.error || '语音发送失败');
      } else {
        onSent?.(Math.max(0.5, Math.round(result.durationMs / 100) / 10));
      }
    } catch {
      onError?.('网络波动，语音发送失败');
    }
  };

  const handlePointerDown = async (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (activeRef.current) return;

    startPosRef.current = { x: e.clientX, y: e.clientY };
    cancellingRef.current = false;
    setCancelling(false);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture not supported
    }

    activeRef.current = true;
    startTimeRef.current = Date.now();
    setRecording(true);
    setElapsedMs(0);

    try {
      await voiceIntercom.startRecording();
    } catch (err) {
      activeRef.current = false;
      setRecording(false);
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? '请允许浏览器使用麦克风权限'
          : err instanceof Error
          ? err.message
          : '无法开启麦克风';
      onError?.(msg);
      return;
    }

    // If user already released while waiting for getUserMedia permission prompt
    if (!activeRef.current) {
      voiceIntercom.stopRecording(true);
      return;
    }

    tickRef.current = window.setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);

    maxTimerRef.current = window.setTimeout(() => {
      void finishRecording(false);
    }, MAX_VOICE_MS);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!activeRef.current) return;
    const dist = Math.hypot(
      e.clientX - startPosRef.current.x,
      e.clientY - startPosRef.current.y
    );
    const shouldCancel = dist > 58;
    if (shouldCancel !== cancellingRef.current) {
      cancellingRef.current = shouldCancel;
      setCancelling(shouldCancel);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    void finishRecording(false);
  };

  const handlePointerCancel = () => {
    void finishRecording(true);
  };

  const sec = (elapsedMs / 1000).toFixed(1);

  return (
    <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      {/* Live floating recording indicator right above the mic button */}
      {recording && (
        <div
          className={`voice-recording-hud ${cancelling ? 'cancelling' : ''}`}
        >
          <div className="voice-bars">
            <span />
            <span />
            <span />
            <span />
          </div>
          <div style={{ fontSize: 12, fontWeight: 900, whiteSpace: 'nowrap' }}>
            {cancelling ? '松开手指 · 取消发送' : `正在说话 ${sec}s · 松开发送`}
          </div>
          {!cancelling && (
            <div style={{ fontSize: 10, opacity: 0.82 }}>移开手指可取消</div>
          )}
        </div>
      )}

      <button
        type="button"
        className={`ddz-btn ${
          recording
            ? cancelling
              ? 'ddz-btn-crimson'
              : 'ddz-btn-green'
            : 'ddz-btn-blue'
        }`}
        style={{
          padding: compact ? '6px 11px' : '7px 14px',
          fontSize: compact ? 12 : 13,
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => void handlePointerDown(e)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
      >
        {cancelling ? <MicOff size={14} /> : <Mic size={14} />}
        {recording
          ? cancelling
            ? '松开取消'
            : `说话中 ${sec}s`
          : '按住说话'}
      </button>
    </div>
  );
};
