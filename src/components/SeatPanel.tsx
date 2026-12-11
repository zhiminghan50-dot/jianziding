import React from 'react';
import type { PlayerCount, PlayerPublicView } from '../../shared/types.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface SeatPanelProps {
  seat: PlayerPublicView;
  isCurrentTurn: boolean;
  playerCount: PlayerCount;
  positionStyle: React.CSSProperties;
  playBubblePlacement: 'left' | 'right' | 'below';
}

export const SeatPanel: React.FC<SeatPanelProps> = ({
  seat,
  isCurrentTurn,
  playerCount,
  positionStyle,
  playBubblePlacement,
}) => {
  const teamBadgeBg =
    seat.visibleTeam === 'A'
      ? 'linear-gradient(90deg, #b91c1c, #dc2626)'
      : seat.visibleTeam === 'B'
      ? 'linear-gradient(90deg, #1d4ed8, #2563eb)'
      : 'rgba(255,255,255,0.12)';

  const renderLastAction = () => {
    if (!seat.lastAction) return null;
    const act = seat.lastAction;
    if (act.cards && act.cards.length > 0) {
      return (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 3,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {act.cards.map((c, idx) => (
              <PlayingCard
                key={c.id}
                card={c}
                size="tiny"
                playerCount={playerCount}
                style={{ marginLeft: idx === 0 ? 0 : -14, zIndex: idx + 1 }}
              />
            ))}
          </div>
          {act.type === 'QIZHA' && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 900,
                color: '#7ef3ff',
                background: 'rgba(0, 82, 136, 0.88)',
                padding: '1px 7px',
                borderRadius: 999,
                border: '1px solid rgba(126, 243, 255, 0.6)',
              }}
            >
              ⚡ 启炸收牌
            </span>
          )}
          {act.type === 'OUT' && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 900,
                color: '#fff2a6',
                background: 'rgba(168, 85, 16, 0.9)',
                padding: '1px 8px',
                borderRadius: 999,
              }}
            >
              🏆 {act.text}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        style={{
          padding: '4px 10px',
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 800,
          background:
            act.type === 'BID'
              ? 'rgba(224, 167, 59, 0.92)'
              : 'rgba(6, 20, 14, 0.78)',
          color: act.type === 'BID' ? '#2e1603' : '#c6d6cd',
          border: '1px solid rgba(255, 226, 138, 0.25)',
          whiteSpace: 'nowrap',
        }}
      >
        {act.text}
      </div>
    );
  };

  const bubblePosStyle: React.CSSProperties =
    playBubblePlacement === 'left'
      ? { position: 'absolute', right: '108%', top: '50%', transform: 'translateY(-50%)' }
      : playBubblePlacement === 'right'
      ? { position: 'absolute', left: '108%', top: '50%', transform: 'translateY(-50%)' }
      : { marginTop: 4 };

  return (
    <div className="seat-slot" style={positionStyle}>
      <div className={`avatar-ring ${isCurrentTurn ? 'active-turn' : ''}`}>
        <span>{seat.avatar}</span>
        {seat.isAI && (
          <span
            style={{
              position: 'absolute',
              bottom: -4,
              right: -6,
              background: '#0ea5e9',
              color: '#fff',
              fontSize: 9,
              fontWeight: 900,
              padding: '1px 4px',
              borderRadius: 6,
              border: '1px solid #082417',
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
              right: -6,
              background: '#ef4444',
              color: '#fff',
              fontSize: 9,
              fontWeight: 900,
              padding: '1px 4px',
              borderRadius: 6,
            }}
          >
            离线
          </span>
        )}
      </div>

      <div className="seat-card-box">
        <div
          style={{
            fontSize: 11,
            fontWeight: 800,
            color: '#fff6de',
            maxWidth: 82,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {seat.name}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            marginTop: 2,
          }}
        >
          {seat.finishOrder !== null ? (
            <span
              style={{
                fontSize: 10,
                fontWeight: 900,
                color: '#ffe28a',
              }}
            >
              🏆 第{seat.finishOrder}游
            </span>
          ) : (
            <>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 900,
                  color: seat.cardCount <= 2 ? '#ff8b8b' : '#b7e4c7',
                }}
              >
                🂠 {seat.cardCount}
              </span>
              {seat.cardCount === 1 && <span className="baodan-pill">报单</span>}
            </>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            marginTop: 3,
          }}
        >
          <span
            style={{
              fontSize: 9,
              fontWeight: 800,
              padding: '1px 5px',
              borderRadius: 6,
              background: teamBadgeBg,
              color: '#fff',
            }}
          >
            {seat.teamLabel ?? '暗队'}
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              color: seat.score >= 0 ? '#ffe28a' : '#fca5a5',
            }}
          >
            {seat.score >= 0 ? `+${seat.score}` : seat.score}
          </span>
        </div>
      </div>

      {seat.lastAction && <div style={bubblePosStyle}>{renderLastAction()}</div>}
    </div>
  );
};
