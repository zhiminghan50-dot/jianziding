import React, { useState } from 'react';
import { Mic, Play, Trash2, X } from 'lucide-react';
import {
  DIALECT_RECORD_PRESETS,
  dialectVoice,
} from '../services/dialectVoice.ts';
import { voiceIntercom } from '../services/voice.ts';

interface DialectStudioModalProps {
  open: boolean;
  onClose: () => void;
}

export const DialectStudioModal: React.FC<DialectStudioModalProps> = ({
  open,
  onClose,
}) => {
  const [recordingKey, setRecordingKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [, setVersion] = useState(0);

  if (!open) return null;

  const refresh = () => setVersion((v) => v + 1);

  const handleStartRec = async (
    key: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.preventDefault();
    if (recordingKey) return;
    setStatusMsg(null);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setRecordingKey(key);
    try {
      await voiceIntercom.startRecording();
    } catch (err) {
      setRecordingKey(null);
      setStatusMsg(
        err instanceof Error ? err.message : '无法打开麦克风，请允许权限'
      );
    }
  };

  const handleStopRec = (key: string) => {
    if (recordingKey !== key) return;
    setRecordingKey(null);
    const res = voiceIntercom.stopRecording(false);
    if (!res) {
      setStatusMsg('按住时间太短，请按住说完再松手');
      return;
    }
    if (res.silent) {
      setStatusMsg('未检测到声音，请对着麦克风再试一次');
      return;
    }
    dialectVoice.saveCustomClip(key, res.audioBase64);
    setStatusMsg('✅ 黄骅原声已保存，出牌时将自动使用你的口音播报！');
    refresh();
    dialectVoice.previewKey(key, '');
  };

  return (
    <div className="ddz-modal-backdrop" onClick={onClose}>
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: 680,
          maxHeight: '92%',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 228, 148, 0.22)',
            paddingBottom: 8,
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#ffe88e' }}>
              🎙️ 黄骅口音出牌播报设置
            </div>
            <div style={{ fontSize: 11, color: '#bfe5d2', marginTop: 2 }}>
              默认采用黄骅打牌顺口溜播报（如「对儿四」「尖儿」「炸咧」「启走咧」）；按住下方按钮可录自己的 100% 真人黄骅口音！
            </div>
          </div>
          <button
            className="ddz-btn-ghost"
            style={{ padding: 5 }}
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {statusMsg && (
          <div
            style={{
              padding: '5px 12px',
              borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.22)',
              border: '1px solid rgba(110, 231, 183, 0.5)',
              fontSize: 11.5,
              fontWeight: 800,
              color: '#d1fae5',
            }}
          >
            {statusMsg}
          </div>
        )}

        <div
          className="scroll-y"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
            gap: 8,
            flex: 1,
            paddingRight: 2,
          }}
        >
          {DIALECT_RECORD_PRESETS.map((item) => {
            const hasCustom = dialectVoice.hasCustomClip(item.key);
            const isRec = recordingKey === item.key;
            return (
              <div
                key={item.key}
                style={{
                  borderRadius: 12,
                  padding: '8px 10px',
                  background: hasCustom
                    ? 'rgba(16, 185, 129, 0.16)'
                    : 'rgba(0, 0, 0, 0.28)',
                  border: hasCustom
                    ? '1px solid rgba(110, 231, 183, 0.5)'
                    : '1px solid rgba(255, 228, 148, 0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 900, color: '#fff7d6' }}>
                    {item.label}
                  </span>
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      color: hasCustom ? '#6ee7b7' : '#9cc8b3',
                    }}
                  >
                    {hasCustom ? '已录原声' : item.sampleText}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="ddz-btn-ghost"
                    style={{ padding: '4px 8px', fontSize: 11 }}
                    onClick={() =>
                      dialectVoice.previewKey(item.key, item.sampleText)
                    }
                  >
                    <Play size={11} />
                    试听
                  </button>

                  <button
                    type="button"
                    className={`ddz-btn ${
                      isRec ? 'ddz-btn-crimson' : 'ddz-btn-blue'
                    }`}
                    style={{
                      flex: 1,
                      padding: '4px 8px',
                      fontSize: 11,
                      touchAction: 'none',
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    onPointerDown={(e) => void handleStartRec(item.key, e)}
                    onPointerUp={() => handleStopRec(item.key)}
                    onPointerCancel={() => handleStopRec(item.key)}
                  >
                    <Mic size={11} />
                    {isRec ? '松开保存...' : hasCustom ? '重录黄骅话' : '按住录原声'}
                  </button>

                  {hasCustom && (
                    <button
                      type="button"
                      className="ddz-btn-ghost"
                      style={{ padding: '4px 6px' }}
                      title="恢复默认播报"
                      onClick={() => {
                        dialectVoice.deleteCustomClip(item.key);
                        refresh();
                      }}
                    >
                      <Trash2 size={11} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: 11, color: '#a8d5be' }}>
            已录制 {dialectVoice.getRecordedCount()} / {DIALECT_RECORD_PRESETS.length} 条真人黄骅原声
          </span>
          <button className="ddz-btn ddz-btn-yellow" onClick={onClose}>
            完成返回
          </button>
        </div>
      </div>
    </div>
  );
};
