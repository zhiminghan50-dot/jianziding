import React from 'react';
import type { FXEvent, PlayerCount, PlayerPublicView } from '../../shared/types.ts';
import { PlayingCard } from './PlayingCard.tsx';
import { SeatFXBurst } from './SpecialFXOverlay.tsx';

interface SeatPanelProps {
  seat: PlayerPublicView;
  isCurrentTurn: boolean;
  countdown: number | null;
  playerCount: PlayerCount;
  positionStyle: React.CSSProperties;
  side: 'left' | 'right' | 'top';
  activeFX: FXEvent | null;
  isSpeaking: boolean;
}

export const SeatPanel: React.FC<SeatPanelProps> = ({
  seat,
  isCurrentTurn,
  countdown,
  playerCount,
  positionStyle,
  side,
  activeFX,
  isSpeaking,
}) => {
  const teamBg =
    seat.visibleTeam === 'A'
      ? 'linear-gradient(90deg, #b91c1c, #dc2626)'
      : seat.visibleTeam === 'B'
      ? 'linear-gradient(90deg, #1d4ed8, #2563eb)'
      : 'rgba(255, 255, 255, 0.16)';

  const profileCard = (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: side === 'top' ? 'row' : 'column',
        alignItems: 'center',
        gap: side === 'top' ? 6 : 3,
        background: 'rgba(4, 24, 17, 0.84)',
        border: isSpeaking
          ? '2px solid #4ade80'
          : isCurrentTurn
          ? '1.5px solid #ffe88e'
          : '1px solid rgba(255, 228, 148, 0.28)',
        boxShadow: isSpeaking ? '0 0 18px rgba(74, 222, 128, 0.7)' : undefined,
        borderRadius: 12,
        padding: side === 'top' ? '4px 8px' : '5px 7px',
        backdropFilter: 'blur(4px)',
        minWidth: side === 'top' ? 132 : 76,
      }}
    >
      {isSpeaking && (
        <div className="voice-speaking-badge">
          <div className="voice-bars mini">
            <span />
            <span />
            <span />
          </div>
          <span>语音中</span>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
        <div
          className={`ddz-avatar-frame ${isCurrentTurn ? 'active-turn' : ''}`}
          style={
            side === 'top'
              ? { width: 32, height: 32, fontSize: 17, borderRadius: 9 }
              : undefined
          }
        >
          <span>{seat.avatar}</span>
          {seat.isHost && (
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
          {seat.isAI && (
            <span
              style={{
                position: 'absolute',
                bottom: -4,
                right: -5,
                background: '#0ea5e9',
                color: '#fff',
                fontSize: 8,
                fontWeight: 900,
                padding: '0 3px',
                borderRadius: 4,
                border: '1px solid #041e15',
              }}
            >
              AI
            </span>
          )}
          {!seat.connected && !seat.isAI && (
            <span
              style={{
                position: 'absolute',
                top: -4,
                right: -5,
                background: '#ef4444',
                color: '#fff',
                fontSize: 8,
                fontWeight: 900,
                padding: '0 3px',
                borderRadius: 4,
              }}
            >
              离线
            </span>
          )}
        </div>

        {/* Classic DouDiZhu Card Back Stack + Remaining Count */}
        {seat.finishOrder === null ? (
          <div
            className={`ddz-card-back-stack ${seat.cardCount <= 1 ? 'danger' : ''}`}
            title={`剩余 ${seat.cardCount} 张`}
          >
            {seat.cardCount}
          </div>
        ) : (
          <div
            style={{
              fontSize: 10.5,
              fontWeight: 900,
              color: '#ffe88e',
              background: 'rgba(180, 83, 9, 0.85)',
              padding: '2px 5px',
              borderRadius: 6,
            }}
          >
            🏆{seat.finishOrder}游
          </div>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: side === 'top' ? 'flex-start' : 'center',
          gap: 2,
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: '#fff7de',
            maxWidth: 74,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {seat.name}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span
            style={{
              fontSize: 9,
              fontWeight: 800,
              padding: '1px 5px',
              borderRadius: 5,
              background: teamBg,
              color: '#fff',
            }}
          >
            {seat.teamLabel ?? '暗队'}
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 800,
              color: seat.score >= 0 ? '#ffe88e' : '#fca5a5',
            }}
          >
            {seat.score >= 0 ? `+${seat.score}` : seat.score}
          </span>
        </div>
      </div>
    </div>
  );

  // Played Cards / Pass Stamp / Live Alarm Clock / Localized Seat FX right in front of THIS player!
  const actionZone = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems:
          side === 'left'
            ? 'flex-start'
            : side === 'right'
            ? 'flex-end'
            : 'center',
        gap: 4,
        minWidth: 36,
      }}
    >
      {activeFX && <SeatFXBurst fx={activeFX} />}

      {isCurrentTurn && countdown !== null && (
        <div className={`ddz-clock ${countdown <= 5 ? 'urgent' : ''}`}>
          {countdown}
        </div>
      )}

      {seat.lastAction && !isCurrentTurn && (
        <>
          {seat.lastAction.cards && seat.lastAction.cards.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {seat.lastAction.cards.map((c, idx) => (
                  <PlayingCard
                    key={c.id}
                    card={c}
                    size="small"
                    playerCount={playerCount}
                    style={{
                      marginLeft: idx === 0 ? 0 : -18,
                      zIndex: idx + 1,
                    }}
                  />
                ))}
              </div>
              {seat.lastAction.type === 'QIZHA' && (
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 900,
                    color: '#7ef3ff',
                    background: 'rgba(2, 62, 138, 0.9)',
                    padding: '1px 7px',
                    borderRadius: 999,
                    border: '1px solid #7ef3ff',
                  }}
                >
                  ⚡ 启炸(按对4接)
                </span>
              )}
            </div>
          ) : (
            <div className="pass-stamp">{seat.lastAction.text}</div>
          )}
        </>
      )}
    </div>
  );

  return (
    <div
      className="ddz-seat-wrap"
      style={{
        ...positionStyle,
        flexDirection:
          side === 'top'
            ? 'column'
            : side === 'right'
            ? 'row-reverse'
            : 'row',
      }}
    >
      {profileCard}
      {actionZone}
    </div>
  );
};
