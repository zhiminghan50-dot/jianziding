import React from 'react';
import type { FXEvent } from '../../shared/types.ts';

interface SeatFXBurstProps {
  fx: FXEvent | null;
}

/**
 * Localized per-seat special effect badge — appears ONLY in front of the player
 * who triggered the bomb / 对红五 / 对红四启炸 / 报单 / 亮队, never blocking other players!
 */
export const SeatFXBurst: React.FC<SeatFXBurstProps> = ({ fx }) => {
  if (!fx) return null;

  const variant =
    fx.type === 'RED_FIVE_PAIR'
      ? 'red5'
      : fx.type === 'QIZHA'
      ? 'qizha'
      : fx.type === 'JOKER_PAIR'
      ? 'joker'
      : fx.type === 'BOMB_4' || fx.type === 'BOMB_3'
      ? 'bomb'
      : 'soft';

  const icon =
    fx.type === 'RED_FIVE_PAIR'
      ? '🔥'
      : fx.type === 'QIZHA'
      ? '⚡'
      : fx.type === 'JOKER_PAIR'
      ? '👑'
      : fx.type === 'BOMB_4'
      ? '💥'
      : fx.type === 'BOMB_3'
      ? '💣'
      : fx.type === 'BAODAN'
      ? '⚠️'
      : '✨';

  return (
    <div key={fx.id} className={`seat-fx-burst ${variant}`}>
      <span className="seat-fx-icon">{icon}</span>
      <div className="seat-fx-text">
        <div className="seat-fx-title">{fx.text}</div>
        {fx.subtext && <div className="seat-fx-sub">{fx.subtext}</div>}
      </div>
    </div>
  );
};
