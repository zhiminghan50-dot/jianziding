import React from 'react';
import { LogOut, RotateCcw, Trophy } from 'lucide-react';
import type { PlayerCount, SettlementSummary, TeamId } from '../../shared/types.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface SettlementModalProps {
  settlement: SettlementSummary;
  myTeam: TeamId | null;
  mySeatIndex: number;
  isHost: boolean;
  playerCount: PlayerCount;
  onNextRound: () => void;
  onLeave: () => void;
}

export const SettlementModal: React.FC<SettlementModalProps> = ({
  settlement,
  myTeam,
  mySeatIndex,
  isHost,
  playerCount,
  onNextRound,
  onLeave,
}) => {
  const iWon = myTeam === settlement.winningTeam;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 75,
        background: 'rgba(0,0,0,0.74)',
        backdropFilter: 'blur(6px)',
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
          maxWidth: 540,
          maxHeight: '88vh',
          padding: 20,
          display: 'grid',
          gap: 14,
          borderColor: iWon ? '#ffe28a' : 'rgba(255,255,255,0.28)',
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 38, marginBottom: 2 }}>
            {iWon ? '🏆' : '🎴'}
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: 26,
              fontWeight: 900,
              color: iWon ? '#ffe484' : '#fca5a5',
              letterSpacing: 3,
            }}
          >
            {iWon ? '本局大胜！' : '惜败一局'}
          </h2>
          <div
            style={{
              marginTop: 4,
              fontSize: 14,
              fontWeight: 800,
              color: '#fff6de',
            }}
          >
            {settlement.winningTeamName} 获胜
          </div>
          <div style={{ marginTop: 2, fontSize: 12.5, color: '#bed9ca' }}>
            {settlement.reason}
          </div>
        </div>

        {/* Multiplier Breakdown */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 6,
            justifyContent: 'center',
          }}
        >
          {settlement.multiplierDetails.map((note, i) => (
            <span
              key={i}
              style={{
                fontSize: 11.5,
                fontWeight: 800,
                padding: '3px 10px',
                borderRadius: 999,
                background: 'rgba(224,167,59,0.2)',
                border: '1px solid rgba(255,226,138,0.45)',
                color: '#ffe599',
              }}
            >
              {note}
            </span>
          ))}
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 900,
              padding: '3px 10px',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #b91c1c, #dc2626)',
              color: '#fff',
            }}
          >
            总倍数 ×{settlement.multiplier}
          </span>
        </div>

        {/* Players Breakdown */}
        <div style={{ display: 'grid', gap: 8 }}>
          {settlement.players.map((p) => {
            const teamName =
              p.team === 'A' ? settlement.teamALabel : settlement.teamBLabel;
            const isWin = p.team === settlement.winningTeam;
            return (
              <div
                key={p.seatIndex}
                style={{
                  borderRadius: 14,
                  padding: '10px 12px',
                  background:
                    p.seatIndex === mySeatIndex
                      ? 'rgba(224,167,59,0.16)'
                      : 'rgba(0,0,0,0.28)',
                  border:
                    p.seatIndex === mySeatIndex
                      ? '1px solid rgba(255,226,138,0.55)'
                      : '1px solid rgba(255,255,255,0.1)',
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
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 20 }}>{p.avatar}</span>
                    <div>
                      <div
                        style={{
                          fontSize: 13.5,
                          fontWeight: 800,
                          color: '#fff',
                        }}
                      >
                        {p.name}
                        {p.seatIndex === mySeatIndex ? '（我）' : ''}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          marginTop: 2,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: 6,
                            background:
                              p.team === 'A' ? '#b91c1c' : '#1d4ed8',
                            color: '#fff',
                          }}
                        >
                          {teamName}
                        </span>
                        {p.rank !== null && (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 800,
                              color: '#ffe28a',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                            }}
                          >
                            <Trophy size={11} />
                            {p.rank === 1 ? '头游' : `第${p.rank}游`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div
                      style={{
                        fontSize: 17,
                        fontWeight: 900,
                        color: isWin ? '#6ee7b7' : '#fca5a5',
                      }}
                    >
                      {p.scoreDelta >= 0 ? `+${p.scoreDelta}` : p.scoreDelta}
                    </div>
                    <div style={{ fontSize: 11, color: '#b4d1c1' }}>
                      累计 {p.totalScore >= 0 ? `+${p.totalScore}` : p.totalScore}
                    </div>
                  </div>
                </div>

                {p.remainingCards.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ fontSize: 11, color: '#9ab9a8', marginRight: 2 }}>
                      余牌({p.remainingCards.length}):
                    </span>
                    <div style={{ display: 'flex' }}>
                      {p.remainingCards.slice(0, 10).map((c, idx) => (
                        <PlayingCard
                          key={c.id}
                          card={c}
                          size="tiny"
                          playerCount={playerCount}
                          style={{
                            marginLeft: idx === 0 ? 0 : -15,
                            zIndex: idx + 1,
                          }}
                        />
                      ))}
                      {p.remainingCards.length > 10 && (
                        <span
                          style={{
                            marginLeft: 6,
                            fontSize: 11,
                            color: '#cbd5e1',
                            alignSelf: 'center',
                          }}
                        >
                          +{p.remainingCards.length - 10}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isHost ? '1fr 2fr' : '1fr',
            gap: 10,
          }}
        >
          <button className="ghost-btn" onClick={onLeave}>
            <LogOut size={15} />
            退出房间
          </button>
          {isHost ? (
            <button className="gold-btn" onClick={onNextRound}>
              <RotateCcw size={16} />
              再来一局！
            </button>
          ) : (
            <div
              style={{
                textAlign: 'center',
                fontSize: 13,
                color: '#ffe28a',
                fontWeight: 700,
                padding: '6px 0',
              }}
            >
              ⏳ 等待房主点击开启下一局...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
