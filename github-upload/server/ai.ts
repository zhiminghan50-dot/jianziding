import {
  hasRedFivePair,
  hasRedFourPair,
  isRedFive,
  isRedFour,
  sortHandDesc,
} from '../shared/deck.ts';
import {
  findBeatingMoves,
  isBombPattern,
} from '../shared/patterns.ts';
import type { EngineState } from '../shared/engine.ts';
import type { Card, CardPattern } from '../shared/types.ts';

function evaluateHandStrength(hand: Card[]): number {
  let score = 0;
  if (hasRedFivePair(hand)) score += 6;
  if (hasRedFourPair(hand)) score += 3;

  const hasSJ = hand.some((c) => c.id === 'SJ');
  const hasBJ = hand.some((c) => c.id === 'BJ');
  if (hasSJ && hasBJ) score += 5;
  else if (hasBJ) score += 2.5;
  else if (hasSJ) score += 1.5;

  const counts = new Map<number, number>();
  for (const c of hand) {
    counts.set(c.value, (counts.get(c.value) ?? 0) + 1);
    if (c.rank === '3') score += 1.4;
    else if (c.rank === '2') score += 0.9;
    else if (c.rank === 'A') score += 0.5;
  }
  for (const cnt of counts.values()) {
    if (cnt === 4) score += 4.5;
    else if (cnt === 3) score += 2.2;
  }
  return score;
}

export function decideAIBid(hand: Card[]): boolean {
  const strength = evaluateHandStrength(hand);
  return strength >= 6.5;
}

export function decideAICallFriend(
  state: EngineState,
  seatIndex: number
): string | null {
  const seat = state.seats[seatIndex]!;
  const cf = state.callFriendState!;
  const strength = evaluateHandStrength(seat.hand);

  // Only go solo (独打) with an overwhelmingly dominant hand
  if (strength >= 13.5) {
    return null;
  }

  // Prefer calling a high-value non-owned card (K, Q, J, 10)
  if (cf.eligibleCards.length > 0) {
    return cf.eligibleCards[0].id;
  }
  return null;
}

function getBombValues(hand: Card[]): Set<number> {
  const counts = new Map<number, number>();
  for (const c of hand) {
    counts.set(c.value, (counts.get(c.value) ?? 0) + 1);
  }
  const bombs = new Set<number>();
  for (const [val, cnt] of counts.entries()) {
    if (cnt >= 3) bombs.add(val);
  }
  return bombs;
}

function breaksProtectedCombo(move: CardPattern, hand: Card[]): boolean {
  if (isBombPattern(move.type) || move.type === 'QIZHA') return false;
  const bombs = getBombValues(hand);
  const holdRed5 = hasRedFivePair(hand);
  const holdRed4 = hasRedFourPair(hand);

  for (const c of move.cards) {
    if (bombs.has(c.value)) return true;
    if (holdRed5 && isRedFive(c)) return true;
    if (holdRed4 && isRedFour(c)) return true;
  }
  return false;
}

function isKnownTeammate(
  state: EngineState,
  aiSeatIndex: number,
  otherSeatIndex: number
): boolean {
  if (aiSeatIndex === otherSeatIndex) return true;
  const aiSeat = state.seats[aiSeatIndex];
  const other = state.seats[otherSeatIndex];
  if (!aiSeat || !other || !aiSeat.team || !other.team) return false;
  const visible =
    state.config.teamVisibility === 'OPEN' || other.teamRevealed;
  return visible && aiSeat.team === other.team;
}

function getMinOpponentCards(state: EngineState, aiSeatIndex: number): number {
  let minCards = 99;
  for (const s of state.seats) {
    if (!s || s.seatIndex === aiSeatIndex || s.hand.length === 0) continue;
    if (!isKnownTeammate(state, aiSeatIndex, s.seatIndex)) {
      minCards = Math.min(minCards, s.hand.length);
    }
  }
  return minCards;
}

export function decideAIMove(
  state: EngineState,
  seatIndex: number
): string[] | 'PASS' {
  const seat = state.seats[seatIndex]!;
  const hand = sortHandDesc(seat.hand);
  const activeTrick = state.activeTrick;
  const moves = findBeatingMoves(hand, activeTrick, seatIndex);

  if (moves.length === 0) {
    return 'PASS';
  }

  // 1. Always take an immediate winning play (clears hand!)
  const instantWin = moves.find(
    (m) => m.type !== 'QIZHA' && m.cards.length === hand.length
  );
  if (instantWin) {
    return instantWin.cards.map((c) => c.id);
  }

  const minOppCards = getMinOpponentCards(state, seatIndex);

  // 2. Free lead logic
  if (!activeTrick) {
    const cleanMoves = moves.filter(
      (m) => !isBombPattern(m.type) && !breaksProtectedCombo(m, hand)
    );

    // Prefer clearing multi-card non-bomb combos first (double straights, straights, low pairs)
    const multiClean = cleanMoves
      .filter((m) => m.length >= 2)
      .sort((a, b) => {
        // Favor longer straights/double-straights, then lower rank
        if (b.length !== a.length) return b.length - a.length;
        return a.mainValue - b.mainValue;
      });
    if (multiClean.length > 0) {
      return multiClean[0].cards.map((c) => c.id);
    }

    // If an opponent is on 报单 (1 card left), avoid leading a tiny single if we have a stronger single or pair
    const singles = cleanMoves
      .filter((m) => m.type === 'SINGLE')
      .sort((a, b) => a.mainValue - b.mainValue);
    if (singles.length > 0) {
      if (minOppCards === 1 && singles.length > 1) {
        return singles[singles.length - 1].cards.map((c) => c.id);
      }
      return singles[0].cards.map((c) => c.id);
    }

    // Fallback: lowest non-bomb move even if it splits a combo, or weakest bomb
    const nonBombs = moves.filter((m) => !isBombPattern(m.type));
    if (nonBombs.length > 0) {
      return nonBombs[0].cards.map((c) => c.id);
    }
    return moves[0].cards.map((c) => c.id);
  }

  // 3. Following an active trick
  const trickOwner = state.seats[activeTrick.seatIndex]!;
  const ownerIsTeammate = isKnownTeammate(
    state,
    seatIndex,
    activeTrick.seatIndex
  );

  // Check 对红四 启炸! Always steal opponent's bomb!
  const qizhaMove = moves.find((m) => m.type === 'QIZHA');
  if (qizhaMove && !ownerIsTeammate) {
    return qizhaMove.cards.map((c) => c.id);
  }

  // If teammate currently holds the trick, be supportive and avoid crushing them
  if (ownerIsTeammate) {
    const trickPattern = activeTrick.pattern;
    if (
      isBombPattern(trickPattern.type) ||
      trickPattern.mainValue >= 14 ||
      trickOwner.hand.length <= 3
    ) {
      return 'PASS';
    }
    // Only overtake a low teammate lead if we can sprint out soon without bombing
    if (hand.length <= 3) {
      const gentle = moves.find(
        (m) => !isBombPattern(m.type) && !breaksProtectedCombo(m, hand)
      );
      if (gentle) return gentle.cards.map((c) => c.id);
    }
    return 'PASS';
  }

  // Facing an opponent's trick
  const normalClean = moves.filter(
    (m) =>
      !isBombPattern(m.type) &&
      m.type !== 'QIZHA' &&
      !breaksProtectedCombo(m, hand)
  );
  if (normalClean.length > 0) {
    // If opponent is dangerously low on cards, play a firmer beat
    if (minOppCards <= 2 && normalClean.length > 1) {
      return normalClean[normalClean.length - 1].cards.map((c) => c.id);
    }
    return normalClean[0].cards.map((c) => c.id);
  }

  // Normal move that breaks a combo (prefer only if urgent or doesn't break 对红五/对红四)
  const normalAny = moves.filter(
    (m) => !isBombPattern(m.type) && m.type !== 'QIZHA'
  );
  if (normalAny.length > 0 && (minOppCards <= 4 || hand.length <= 5)) {
    return normalAny[0].cards.map((c) => c.id);
  }

  // Consider using a bomb
  const bombs = moves.filter((m) => isBombPattern(m.type));
  if (bombs.length > 0) {
    const oppDangerous =
      minOppCards <= 5 ||
      activeTrick.pattern.length >= 3 ||
      activeTrick.pattern.mainValue >= 15 ||
      isBombPattern(activeTrick.pattern.type);
    const aiCloseToWin = hand.length <= 6;

    if (oppDangerous || aiCloseToWin) {
      // Avoid wasting 对红五 unless urgent or against another bomb / low opponent
      const nonRed5Bombs = bombs.filter((b) => b.type !== 'RED_FIVE_PAIR');
      if (nonRed5Bombs.length > 0) {
        return nonRed5Bombs[0].cards.map((c) => c.id);
      }
      if (
        minOppCards <= 4 ||
        isBombPattern(activeTrick.pattern.type) ||
        hand.length <= 4
      ) {
        return bombs[0].cards.map((c) => c.id);
      }
    }
  }

  return 'PASS';
}
