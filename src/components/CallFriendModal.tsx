import React, { useState } from 'react';
import { Flame, Users } from 'lucide-react';
import { formatCardLabel } from '../../shared/deck.ts';
import type { Card, PlayerCount } from '../../shared/types.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface CallFriendModalProps {
  markerLabel: string;
  playerCount: PlayerCount;
  eligibleCards: Card[];
  onSubmit: (cardId: string | null) => void;
}

export const CallFriendModal: React.FC<CallFriendModalProps> = ({
  markerLabel,
  playerCount,
  eligibleCards,
  onSubmit,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(
    eligibleCards[0]?.id ?? null
  );

  const selectedCard = eligibleCards.find((c) => c.id === selectedId) ?? null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 70,
        background: 'rgba(0,0,0,0.72)',
        backdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 14,
      }}
    >
      <div
        className="glass-card scroll-y"
        style={{
          width: '100%',
          maxWidth: 500,
          maxHeight: '86vh',
          padding: 18,
          display: 'grid',
          gap: 14,
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 20, fontWeight: 900, color: '#ffe28a' }}>
            🎉 你同时抓到了 {markerLabel}！
          </div>
          <div style={{ fontSize: 13, color: '#cae2d4', marginTop: 4 }}>
            请指定一张普通牌作为队友（持有该牌者即为你的朋友），或者霸气选择独打 1 打{' '}
            {playerCount - 1}（得分 ×2）
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 8,
            maxHeight: '42vh',
            overflowY: 'auto',
            padding: '6px 2px',
          }}
        >
          {eligibleCards.map((card) => (
            <div
              key={card.id}
              onClick={() => setSelectedId(card.id)}
              style={{
                cursor: 'pointer',
                padding: 2,
                borderRadius: 9,
                outline:
                  selectedId === card.id
                    ? '2.5px solid #ffe28a'
                    : '2px solid transparent',
                transform: selectedId === card.id ? 'scale(1.06)' : 'scale(1)',
                transition: 'transform 0.12s ease',
              }}
            >
              <PlayingCard card={card} size="small" playerCount={playerCount} />
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
          }}
        >
          <button
            className="gold-btn"
            disabled={!selectedCard}
            onClick={() => selectedCard && onSubmit(selectedCard.id)}
          >
            <Users size={16} />
            叫 {selectedCard ? formatCardLabel(selectedCard) : '队友'}
          </button>

          <button className="crimson-btn" onClick={() => onSubmit(null)}>
            <Flame size={16} />
            霸气独打 (×2)
          </button>
        </div>
      </div>
    </div>
  );
};
