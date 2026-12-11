import React, { useEffect, useRef, useState } from 'react';
import type { Card, PlayerCount } from '../../shared/types.ts';
import { soundManager } from '../services/sound.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface CardHandProps {
  cards: Card[];
  selectedIds: Set<string>;
  playerCount: PlayerCount;
  onChangeSelected: (next: Set<string>) => void;
}

export const CardHand: React.FC<CardHandProps> = ({
  cards,
  selectedIds,
  playerCount,
  onChangeSelected,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(360);
  const dragStateRef = useRef<{
    active: boolean;
    mode: 'select' | 'deselect';
    visited: Set<string>;
  }>({ active: false, mode: 'select', visited: new Set() });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => setContainerWidth(el.clientWidth || 360);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const endDrag = () => {
      dragStateRef.current.active = false;
      dragStateRef.current.visited.clear();
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, []);

  const applyCardDrag = (cardId: string) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.visited.has(cardId)) return;
    drag.visited.add(cardId);
    const next = new Set(selectedIds);
    if (drag.mode === 'select') {
      next.add(cardId);
    } else {
      next.delete(cardId);
    }
    soundManager.playSelect();
    onChangeSelected(next);
  };

  const handleCardPointerDown = (cardId: string, e: React.PointerEvent) => {
    e.preventDefault();
    const currentlySelected = selectedIds.has(cardId);
    dragStateRef.current = {
      active: true,
      mode: currentlySelected ? 'deselect' : 'select',
      visited: new Set([cardId]),
    };
    const next = new Set(selectedIds);
    if (currentlySelected) next.delete(cardId);
    else next.add(cardId);
    soundManager.playSelect();
    onChangeSelected(next);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragStateRef.current.active) return;
    const target = document.elementFromPoint(e.clientX, e.clientY);
    const cardEl = target?.closest?.('[data-card-id]') as HTMLElement | null;
    const cardId = cardEl?.dataset?.cardId;
    if (cardId) {
      applyCardDrag(cardId);
    }
  };

  // Compute dynamic overlap so all cards fit cleanly without overflowing mobile screens
  const isCompact = containerWidth < 540;
  const cardWidth = isCompact ? 56 : 66;
  const count = cards.length;
  const maxAvailable = Math.max(220, containerWidth - 20);
  const idealStep = isCompact ? 30 : 36;
  const step =
    count <= 1
      ? cardWidth
      : Math.min(idealStep, Math.max(16, (maxAvailable - cardWidth) / (count - 1)));
  const negativeMargin = Math.round(step - cardWidth);

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      style={{
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-end',
        minHeight: isCompact ? 108 : 122,
        padding: '22px 8px 4px',
        touchAction: 'none',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-end' }}>
        {cards.map((card, idx) => (
          <PlayingCard
            key={card.id}
            card={card}
            selected={selectedIds.has(card.id)}
            playerCount={playerCount}
            showBadges
            onPointerDown={(e) => handleCardPointerDown(card.id, e)}
            style={{
              marginLeft: idx === 0 ? 0 : negativeMargin,
              zIndex: idx + 1,
              cursor: 'pointer',
            }}
          />
        ))}
      </div>
    </div>
  );
};
