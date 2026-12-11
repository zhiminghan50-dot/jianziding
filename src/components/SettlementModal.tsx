import React from 'react';
import { Crown, LogOut, RotateCcw, Trophy } from 'lucide-react';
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
  const isMatchOver = settlement.isMatchOver;

  // On final match settlement, rank players by cumulative totalScore descending to crown 大赢家!
  const displayedPlayers = isMatchOver
    ? [...settlement.players].sort((a, b) => b.totalScore - a.totalScore)
    : settlement.players;

  const topScore = displayedPlayers[0]?.totalScore ?? 0;

  const roundProgressLabel =
    settlement.totalRounds > 0
      ? `第 ${settlement.roundNumber} / ${settlement.totalRounds} 局`
      : `第 ${settlement.roundNumber} 局`;

  return (
    <div className="ddz-modal-backdrop">
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: 700,
          maxHeight: '92%',
          padding: '14px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          borderColor:
            isMatchOver || iWon ? '#ffe88e' : 'rgba(255,255,255,0.32)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 8,
            borderBottom: '1px solid rgba(255,228,148,0.22)',
            paddingBottom: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 30 }}>
              {isMatchOver ? '👑' : iWon ? '🏆' : '🎴'}
            </span>
            <div>
              <div
                style={{
                  fontSize: 19,
                  fontWeight: 900,
                  color: isMatchOver || iWon ? '#ffe88e' : '#fca5a5',
                  letterSpacing: 1.5,
                }}
              >
                {isMatchOver
                  ? `整场 ${settlement.totalRounds} 局总结算 · 大赢家榜单！`
                  : `${iWon ? '本局大胜！' : '惜败一局'} · ${settlement.winningTeamName} 胜`}
              </div>
              <div style={{ fontSize: 11.5, color: '#cbe6d8' }}>
                {roundProgressLabel} · {settlement.reason}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {settlement.multiplierDetails.map((note, i) => (
              <span
                key={i}
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: 'rgba(240,179,58,0.2)',
                  border: '1px solid rgba(255,226,138,0.45)',
                  color: '#ffe89e',
                }}
              >
                {note}
              </span>
            ))}
            <span
              style={{
                fontSize: 11,
                fontWeight: 900,
                padding: '2px 9px',
                borderRadius: 999,
                background:
                  settlement.multiplier > 1
                    ? 'linear-gradient(90deg, #b91c1c, #dc2626)'
                    : 'rgba(71, 85, 105, 0.75)',
                color: '#fff',
              }}
            >
              ×{settlement.multiplier}倍
            </span>
          </div>
        </div>

        {/* 2-Column Compact Player Breakdown */}
        <div
          className="scroll-y"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: 8,
            flex: 1,
          }}
        >
          {displayedPlayers.map((p, idx) => {
            const teamName =
              p.team === 'A' ? settlement.teamALabel : settlement.teamBLabel;
            const isWin = p.team === settlement.winningTeam;
            const isGrandChampion = isMatchOver && p.totalScore === topScore;
            return (
              <div
                key={p.seatIndex}
                style={{
                  borderRadius: 12,
                  padding: '7px 10px',
                  background: isGrandChampion
                    ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.28), rgba(180, 83, 9, 0.22))'
                    : p.seatIndex === mySeatIndex
                    ? 'rgba(240,179,58,0.16)'
                    : 'rgba(0,0,0,0.28)',
                  border: isGrandChampion
                    ? '1.5px solid #ffe88e'
                    : p.seatIndex === mySeatIndex
                    ? '1px solid rgba(255,226,138,0.6)'
                    : '1px solid rgba(255,255,255,0.1)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {isMatchOver && (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 900,
                          color: idx === 0 ? '#ffe88e' : '#9cc8b3',
                          minWidth: 18,
                        }}
                      >
                        #{idx + 1}
                      </span>
                    )}
                    <span style={{ fontSize: 18 }}>{p.avatar}</span>
                    <div>
                      <div
                        style={{
                          fontSize: 12.5,
                          fontWeight: 900,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        {p.name}
                        {p.seatIndex === mySeatIndex ? '（我）' : ''}
                        {isGrandChampion && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                              fontSize: 9.5,
                              padding: '1px 6px',
                              borderRadius: 999,
                              background: '#ffe88e',
                              color: '#451a03',
                            }}
                          >
                            <Crown size={10} />
                            大赢家
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 1 }}>
                        <span
                          style={{
                            fontSize: 9.5,
                            fontWeight: 800,
                            padding: '1px 5px',
                            borderRadius: 5,
                            background: p.team === 'A' ? '#b91c1c' : '#1d4ed8',
                            color: '#fff',
                          }}
                        >
                          {teamName}
                        </span>
                        {p.rank !== null && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              color: '#ffe28a',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                            }}
                          >
                            <Trophy size={10} />
                            {p.rank === 1 ? '头游' : `第${p.rank}游`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    {isMatchOver ? (
                      <>
                        <div
                          style={{
                            fontSize: 17,
                            fontWeight: 900,
                            color: p.totalScore >= 0 ? '#ffe88e' : '#fca5a5',
                          }}
                        >
                          总分 {p.totalScore >= 0 ? `+${p.totalScore}` : p.totalScore}
                        </div>
                        <div style={{ fontSize: 10, color: '#b4d1c1' }}>
                          本局 {p.scoreDelta >= 0 ? `+${p.scoreDelta}` : p.scoreDelta}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          style={{
                            fontSize: 16,
                            fontWeight: 900,
                            color: isWin ? '#6ee7b7' : '#fca5a5',
                          }}
                        >
                          {p.scoreDelta >= 0 ? `+${p.scoreDelta}` : p.scoreDelta}
                        </div>
                        <div style={{ fontSize: 10, color: '#b4d1c1' }}>
                          累计 {p.totalScore >= 0 ? `+${p.totalScore}` : p.totalScore}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Match summary stats on final round, or remaining cards on regular round */}
                {isMatchOver ? (
                  <div
                    style={{
                      display: 'flex',
                      gap: 10,
                      fontSize: 10.5,
                      color: '#cde8da',
                      paddingTop: 2,
                    }}
                  >
                    <span>胜 {p.stats.wins} 局</span>
                    <span>头游 {p.stats.firstOuts}</span>
                    <span>炸弹/红五 {p.stats.bombs}</span>
                    <span>启炸 {p.stats.qizhas}</span>
                  </div>
                ) : (
                  p.remainingCards.length > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ fontSize: 10, color: '#9ab9a8' }}>
                        余{p.remainingCards.length}:
                      </span>
                      <div style={{ display: 'flex' }}>
                        {p.remainingCards.slice(0, 8).map((c, cIdx) => (
                          <PlayingCard
                            key={c.id}
                            card={c}
                            size="tiny"
                            playerCount={playerCount}
                            style={{
                              marginLeft: cIdx === 0 ? 0 : -11,
                              zIndex: cIdx + 1,
                            }}
                          />
                        ))}
                        {p.remainingCards.length > 8 && (
                          <span style={{ marginLeft: 4, fontSize: 10, color: '#cbd5e1' }}>
                            +{p.remainingCards.length - 8}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                )}
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          <button className="ddz-btn ddz-btn-orange" onClick={onLeave}>
            <LogOut size={14} />
            退出房间
          </button>
          {isHost ? (
            <button className="ddz-btn ddz-btn-yellow" onClick={onNextRound}>
              <RotateCcw size={15} />
              {isMatchOver
                ? `新开一轮（重置再来 ${settlement.totalRounds} 局）`
                : settlement.totalRounds > 0
                ? `进入第 ${settlement.roundNumber + 1}/${settlement.totalRounds} 局！`
                : '再来一局！'}
            </button>
          ) : (
            <span
              style={{
                alignSelf: 'center',
                fontSize: 12.5,
                color: '#ffe28a',
                fontWeight: 800,
              }}
            >
              ⏳ 等待房主开启下一局...
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
