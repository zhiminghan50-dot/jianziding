import React from 'react';
import {
  RANK_DISPLAY,
  SUIT_SYMBOL,
  isRedAce,
  isRedFive,
  isRedFour,
  isRedSuit,
  isSpadeFour,
} from '../../shared/deck.ts';
import type { Card, PlayerCount } from '../../shared/types.ts';

interface PlayingCardProps {
  card: Card;
  size?: 'normal' | 'small' | 'tiny';
  selected?: boolean;
  playerCount?: PlayerCount;
  showBadges?: boolean;
  style?: React.CSSProperties;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerEnter?: (e: React.PointerEvent) => void;
  onClick?: () => void;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  size = 'normal',
  selected = false,
  playerCount = 4,
  showBadges = false,
  style,
  onPointerDown,
  onPointerEnter,
  onClick,
}) => {
  const isRed =
    card.suit === 'J' ? card.rank === 'BJ' : isRedSuit(card.suit);

  const red5 = isRedFive(card);
  const red4 = isRedFour(card);
  const isMarker =
    (playerCount === 4 && isRedAce(card)) ||
    (playerCount !== 4 && card.suit === 'J');
  const spade4 = isSpadeFour(card);

  const classes = [
    'pcard',
    size !== 'normal' ? size : '',
    isRed ? 'red' : '',
    selected ? 'selected' : '',
    showBadges && red5 ? 'special-red5' : '',
    showBadges && red4 ? 'special-red4' : '',
    showBadges && isMarker ? 'special-marker' : '',
  ]
    .filter(Boolean)
    .join(' ');

  let badgeText = '';
  let badgeClass = '';
  if (showBadges) {
    if (red5) {
      badgeText = '红五';
      badgeClass = 'red5';
    } else if (red4) {
      badgeText = '启炸';
      badgeClass = 'red4';
    } else if (playerCount === 4 && isRedAce(card)) {
      badgeText = '红尖';
      badgeClass = 'marker';
    } else if (playerCount >= 5 && card.suit === 'J') {
      badgeText = '王队';
      badgeClass = 'marker';
    } else if (spade4) {
      badgeText = '首';
      badgeClass = 'spade4';
    }
  }

  return (
    <div
      className={classes}
      style={style}
      data-card-id={card.id}
      onPointerDown={onPointerDown}
      onPointerEnter={onPointerEnter}
      onClick={onClick}
    >
      {badgeText && (
        <span className={`pcard-badge ${badgeClass}`}>{badgeText}</span>
      )}

      {card.suit === 'J' ? (
        <>
          <div className="pcard-corner">
            <span className="pcard-joker-label">
              {RANK_DISPLAY[card.rank]}
            </span>
          </div>
          <div className="pcard-center">
            <span className="pcard-big-suit">
              {card.rank === 'BJ' ? '👑' : '🃏'}
            </span>
          </div>
        </>
      ) : (
        <>
          <div className="pcard-corner">
            <span className="pcard-rank">{card.rank}</span>
            <span className="pcard-suit">{SUIT_SYMBOL[card.suit]}</span>
          </div>
          <div className="pcard-center">
            <span className="pcard-big-suit">{SUIT_SYMBOL[card.suit]}</span>
          </div>
        </>
      )}
    </div>
  );
};
