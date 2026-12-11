import React, { useEffect, useState } from 'react';
import type { FXEvent, PlayerCount } from '../../shared/types.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface SpecialFXOverlayProps {
  fx: FXEvent | null;
  playerCount: PlayerCount;
}

const MAJOR_TYPES = new Set([
  'BOMB_3',
  'BOMB_4',
  'JOKER_PAIR',
  'RED_FIVE_PAIR',
  'QIZHA',
]);

export const SpecialFXOverlay: React.FC<SpecialFXOverlayProps> = ({
  fx,
  playerCount,
}) => {
  const [visibleFx, setVisibleFx] = useState<FXEvent | null>(null);

  useEffect(() => {
    if (!fx) return;
    setVisibleFx(fx);
    const ms = MAJOR_TYPES.has(fx.type) ? 2150 : 2400;
    const timer = setTimeout(() => {
      setVisibleFx((cur) => (cur?.id === fx.id ? null : cur));
    }, ms);
    return () => clearTimeout(timer);
  }, [fx]);

  if (!visibleFx) return null;

  if (!MAJOR_TYPES.has(visibleFx.type)) {
    return (
      <div key={visibleFx.id} className="fx-banner-soft">
        <div style={{ fontSize: 15, fontWeight: 900, color: '#ffe58f' }}>
          {visibleFx.text}
        </div>
        {visibleFx.subtext && (
          <div style={{ fontSize: 12, color: '#e2f1e8', marginTop: 2 }}>
            {visibleFx.subtext}
          </div>
        )}
      </div>
    );
  }

  const burstClass =
    visibleFx.type === 'RED_FIVE_PAIR'
      ? 'red5'
      : visibleFx.type === 'QIZHA'
      ? 'qizha'
      : visibleFx.type === 'JOKER_PAIR'
      ? 'joker'
      : 'bomb';

  const icon =
    visibleFx.type === 'RED_FIVE_PAIR'
      ? '🔥'
      : visibleFx.type === 'QIZHA'
      ? '⚡'
      : visibleFx.type === 'JOKER_PAIR'
      ? '👑'
      : visibleFx.type === 'BOMB_4'
      ? '💥'
      : '💣';

  return (
    <div key={visibleFx.id} className="fx-overlay">
      <div className={`fx-burst ${burstClass}`}>
        <div style={{ fontSize: 42, marginBottom: 4 }}>{icon}</div>
        <h1 className="fx-title">{visibleFx.text}</h1>
        {visibleFx.subtext && <div className="fx-sub">{visibleFx.subtext}</div>}

        {visibleFx.cards && visibleFx.cards.length > 0 && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 14,
            }}
          >
            <div style={{ display: 'flex' }}>
              {visibleFx.cards.map((c, idx) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  size="small"
                  playerCount={playerCount}
                  style={{ marginLeft: idx === 0 ? 0 : -10, zIndex: idx + 1 }}
                />
              ))}
            </div>
            {visibleFx.type === 'QIZHA' &&
              visibleFx.stolenCards &&
              visibleFx.stolenCards.length > 0 && (
                <>
                  <span
                    style={{
                      fontSize: 22,
                      fontWeight: 900,
                      color: '#fff3a1',
                    }}
                  >
                    ➜ 收走
                  </span>
                  <div style={{ display: 'flex' }}>
                    {visibleFx.stolenCards.map((c, idx) => (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        size="small"
                        playerCount={playerCount}
                        style={{
                          marginLeft: idx === 0 ? 0 : -12,
                          zIndex: idx + 1,
                        }}
                      />
                    ))}
                  </div>
                </>
              )}
          </div>
        )}
      </div>
    </div>
  );
};
