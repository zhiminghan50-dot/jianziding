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
    <div className="ddz-modal-backdrop">
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: 640,
          maxHeight: '90%',
          padding: '14px 16px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 17, fontWeight: 900, color: '#ffe88e' }}>
            🎉 你同时抓到了 {markerLabel}！请指定队友牌或选择独打
          </div>
          <div style={{ fontSize: 12, color: '#cae2d4', marginTop: 2 }}>
            持有你指定牌的玩家将暗中成为你的队友，或直接选择 1 打 {playerCount - 1}（得分 ×2）
          </div>
        </div>

        <div
          className="scroll-y"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 6,
            padding: '4px 2px',
            flex: 1,
          }}
        >
          {eligibleCards.map((card) => (
            <div
              key={card.id}
              onClick={() => setSelectedId(card.id)}
              style={{
                cursor: 'pointer',
                padding: 2,
                borderRadius: 8,
                outline:
                  selectedId === card.id
                    ? '2.5px solid #ffe88e'
                    : '2px solid transparent',
                transform: selectedId === card.id ? 'scale(1.06)' : 'scale(1)',
                transition: 'transform 0.12s ease',
              }}
            >
              <PlayingCard card={card} size="small" playerCount={playerCount} />
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          <button
            className="ddz-btn ddz-btn-yellow"
            disabled={!selectedCard}
            onClick={() => selectedCard && onSubmit(selectedCard.id)}
          >
            <Users size={15} />
            叫 {selectedCard ? formatCardLabel(selectedCard) : '队友'}
          </button>

          <button
            className="ddz-btn ddz-btn-crimson"
            onClick={() => onSubmit(null)}
          >
            <Flame size={15} />
            霸气独打 (×2)
          </button>
        </div>
      </div>
    </div>
  );
};
