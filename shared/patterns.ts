import {
  RANK_DISPLAY,
  STRAIGHT_MAX_VALUE,
  STRAIGHT_MIN_VALUE,
  VALUE_TO_RANK,
  hasRedFourPair,
  hasRedFivePair,
  isExactJokerPair,
  isExactRedFivePair,
  isExactRedFourPair,
  isRedFive,
  sortHandDesc,
} from './deck.ts';
import type { ActiveTrick, Card, CardPattern, PatternType } from './types.ts';

const BOMB_TIER: Partial<Record<PatternType, number>> = {
  BOMB_3: 1,
  BOMB_4: 2,
  JOKER_PAIR: 3,
  RED_FIVE_PAIR: 4,
};

export function isBombPattern(type: PatternType): boolean {
  return type in BOMB_TIER;
}

export function isStealableBomb(pattern: CardPattern | null | undefined): boolean {
  if (!pattern) return false;
  return pattern.type === 'BOMB_3' || pattern.type === 'BOMB_4';
}

export function canTriggerQizha(
  hand: Card[],
  activeTrick: ActiveTrick | null,
  seatIndex: number
): boolean {
  if (!activeTrick) return false;
  if (activeTrick.seatIndex === seatIndex) return false;
  if (!isStealableBomb(activeTrick.pattern)) return false;
  return hasRedFourPair(hand);
}

/**
 * Analyze a set of selected cards into a valid Huanghua Jianzi Ding pattern.
 * - Single: 1 card
 * - Pair: 2 cards of same rank (except 对红五 which is RED_FIVE_PAIR and 双王 which is JOKER_PAIR)
 * - Qizha: 对红四 (♥4 + ♦4) when played against an active 3-bomb or 4-bomb
 * - Straight: >= 3 consecutive single cards from 4..A (excludes 2, 3, Jokers)
 * - Double Straight: >= 3 consecutive pairs (6+ cards) from 4..A (excludes 2, 3, Jokers)
 * - BOMB_3: 3 cards of same rank (even three 5s is only BOMB_3, NOT 对红五)
 * - BOMB_4: 4 cards of same rank
 */
export function analyzePattern(
  rawCards: Card[],
  activeTrick?: ActiveTrick | null,
  seatIndex?: number
): CardPattern | null {
  if (!rawCards || rawCards.length === 0) return null;

  // Ensure no duplicate card IDs
  const seenIds = new Set<string>();
  for (const c of rawCards) {
    if (seenIds.has(c.id)) return null;
    seenIds.add(c.id);
  }

  const cards = sortHandDesc(rawCards);
  const len = cards.length;

  // Check 对红四 启炸 against active BOMB_3 or BOMB_4
  if (
    len === 2 &&
    isExactRedFourPair(cards) &&
    activeTrick &&
    isStealableBomb(activeTrick.pattern) &&
    (seatIndex === undefined || activeTrick.seatIndex !== seatIndex)
  ) {
    return {
      type: 'QIZHA',
      mainValue: 99,
      length: 2,
      cards,
      label: '对红四 · 启炸',
    };
  }

  if (len === 1) {
    const c = cards[0];
    return {
      type: 'SINGLE',
      mainValue: c.value,
      length: 1,
      cards,
      label: `单牌 ${RANK_DISPLAY[c.rank]}`,
    };
  }

  if (len === 2) {
    if (isExactRedFivePair(cards)) {
      return {
        type: 'RED_FIVE_PAIR',
        mainValue: 100,
        length: 2,
        cards,
        label: '对红五 · 通杀',
      };
    }
    if (isExactJokerPair(cards)) {
      return {
        type: 'JOKER_PAIR',
        mainValue: 90,
        length: 2,
        cards,
        label: '双王',
      };
    }
    if (cards[0].value === cards[1].value) {
      return {
        type: 'PAIR',
        mainValue: cards[0].value,
        length: 2,
        cards,
        label: `对 ${RANK_DISPLAY[cards[0].rank]}`,
      };
    }
    return null;
  }

  // Group counts by value
  const countMap = new Map<number, Card[]>();
  for (const c of cards) {
    const arr = countMap.get(c.value) ?? [];
    arr.push(c);
    countMap.set(c.value, arr);
  }

  // 3 of a kind -> BOMB_3
  if (len === 3 && countMap.size === 1) {
    const val = cards[0].value;
    return {
      type: 'BOMB_3',
      mainValue: val,
      length: 3,
      cards,
      label: `炸弹 · 三个${RANK_DISPLAY[cards[0].rank]}`,
    };
  }

  // 4 of a kind -> BOMB_4
  if (len === 4 && countMap.size === 1) {
    const val = cards[0].value;
    return {
      type: 'BOMB_4',
      mainValue: val,
      length: 4,
      cards,
      label: `四张轰 · 四个${RANK_DISPLAY[cards[0].rank]}`,
    };
  }

  const valuesAsc = Array.from(countMap.keys()).sort((a, b) => a - b);
  const allWithinStraightRange = valuesAsc.every(
    (v) => v >= STRAIGHT_MIN_VALUE && v <= STRAIGHT_MAX_VALUE
  );
  const isConsecutive =
    valuesAsc.length > 0 &&
    valuesAsc.every((v, idx) => idx === 0 || v === valuesAsc[idx - 1] + 1);

  // Straight: >= 3 consecutive single cards (4..A)
  if (
    len >= 3 &&
    countMap.size === len &&
    allWithinStraightRange &&
    isConsecutive
  ) {
    const minRank = VALUE_TO_RANK[valuesAsc[0]];
    const maxRank = VALUE_TO_RANK[valuesAsc[valuesAsc.length - 1]];
    return {
      type: 'STRAIGHT',
      mainValue: valuesAsc[valuesAsc.length - 1],
      length: len,
      cards: [...cards].reverse(), // display low -> high for straights
      label: `顺子 ${minRank}～${maxRank}`,
    };
  }

  // Double Straight: >= 3 consecutive pairs (6+ cards, 4..A)
  if (
    len >= 6 &&
    len % 2 === 0 &&
    countMap.size === len / 2 &&
    allWithinStraightRange &&
    isConsecutive &&
    Array.from(countMap.values()).every((group) => group.length === 2)
  ) {
    const minRank = VALUE_TO_RANK[valuesAsc[0]];
    const maxRank = VALUE_TO_RANK[valuesAsc[valuesAsc.length - 1]];
    return {
      type: 'DOUBLE_STRAIGHT',
      mainValue: valuesAsc[valuesAsc.length - 1],
      length: len,
      cards: [...cards].reverse(),
      label: `连对 ${minRank}～${maxRank}`,
    };
  }

  return null;
}

export function canBeat(candidate: CardPattern, target: CardPattern): boolean {
  if (candidate.type === 'QIZHA') {
    return isStealableBomb(target);
  }
  if (target.type === 'RED_FIVE_PAIR') {
    return false;
  }
  if (candidate.type === 'RED_FIVE_PAIR') {
    return true;
  }

  const candTier = BOMB_TIER[candidate.type] ?? 0;
  const targTier = BOMB_TIER[target.type] ?? 0;

  if (candTier > 0) {
    if (targTier === 0) return true;
    if (candTier > targTier) return true;
    if (candTier === targTier) return candidate.mainValue > target.mainValue;
    return false;
  }

  if (targTier > 0) return false;

  return (
    candidate.type === target.type &&
    candidate.length === target.length &&
    candidate.mainValue > target.mainValue
  );
}

/**
 * Helper to pick a non-Red-Five pair from cards of rank 5 when we want a normal pair of 5s.
 */
function pickNormalPairFromGroup(group: Card[]): Card[] | null {
  if (group.length < 2) return null;
  if (group[0].rank !== '5') {
    // Prefer non-red-4 if possible to preserve 对红四, though 4 only has 2 non-red cards
    if (group[0].rank === '4') {
      const nonRed = group.filter((c) => c.suit === 'S' || c.suit === 'C');
      if (nonRed.length >= 2) return [nonRed[0], nonRed[1]];
      if (nonRed.length === 1) {
        const red = group.find((c) => c.suit === 'H' || c.suit === 'D')!;
        return [nonRed[0], red];
      }
    }
    return [group[0], group[1]];
  }
  // For rank 5: avoid returning [H5, D5] as a normal pair
  const black = group.filter((c) => !isRedFive(c));
  const red = group.filter((c) => isRedFive(c));
  if (black.length >= 2) return [black[0], black[1]];
  if (black.length === 1 && red.length >= 1) return [black[0], red[0]];
  // Only H5 and D5 exist -> cannot make a normal pair of 5s (it's RED_FIVE_PAIR)
  return null;
}

/**
 * Pick one card from a value group while trying not to break 对红五 or 对红四 unnecessarily.
 */
function pickSinglePreservingSpecials(group: Card[]): Card {
  if (group[0].rank === '5' && group.length > 1) {
    const black = group.find((c) => !isRedFive(c));
    if (black) return black;
  }
  if (group[0].rank === '4' && group.length > 1) {
    const black = group.find((c) => c.suit === 'S' || c.suit === 'C');
    if (black) return black;
  }
  return group[group.length - 1];
}

/**
 * Generate all legal beating moves for a hand (ordered from weakest normal move -> Qizha -> bombs -> Red-5).
 * When activeTrick is null, returns clean suggested lead moves.
 */
export function findBeatingMoves(
  hand: Card[],
  activeTrick: ActiveTrick | null,
  seatIndex: number
): CardPattern[] {
  const byValue = new Map<number, Card[]>();
  for (const c of sortHandDesc(hand)) {
    const list = byValue.get(c.value) ?? [];
    list.push(c);
    byValue.set(c.value, list);
  }
  const sortedValuesAsc = Array.from(byValue.keys()).sort((a, b) => a - b);

  const results: CardPattern[] = [];

  // Free lead suggestions
  if (!activeTrick) {
    // 1. Check if the whole hand itself is a single valid pattern (instant win!)
    const wholeHand = analyzePattern(hand);
    if (wholeHand) {
      results.push(wholeHand);
    }

    // 2. Straights (prefer longer low straights)
    const straightValues = sortedValuesAsc.filter(
      (v) => v >= STRAIGHT_MIN_VALUE && v <= STRAIGHT_MAX_VALUE
    );
    for (let i = 0; i < straightValues.length; i++) {
      let end = i;
      while (
        end + 1 < straightValues.length &&
        straightValues[end + 1] === straightValues[end] + 1
      ) {
        end++;
        const length = end - i + 1;
        if (length >= 3) {
          const slice = straightValues
            .slice(i, end + 1)
            .map((v) => pickSinglePreservingSpecials(byValue.get(v)!));
          const p = analyzePattern(slice);
          if (p) results.push(p);
        }
      }
    }

    // 3. Double straights
    const pairValues = straightValues.filter((v) => {
      const grp = byValue.get(v)!;
      return grp.length >= 2 && !(v === 5 && grp.length === 2 && hasRedFivePair(grp));
    });
    for (let i = 0; i < pairValues.length; i++) {
      let end = i;
      while (
        end + 1 < pairValues.length &&
        pairValues[end + 1] === pairValues[end] + 1
      ) {
        end++;
        if (end - i + 1 >= 3) {
          const cards: Card[] = [];
          let valid = true;
          for (let k = i; k <= end; k++) {
            const pair = pickNormalPairFromGroup(byValue.get(pairValues[k])!);
            if (!pair) {
              valid = false;
              break;
            }
            cards.push(...pair);
          }
          if (valid) {
            const p = analyzePattern(cards);
            if (p) results.push(p);
          }
        }
      }
    }

    // 4. Pairs (ascending)
    for (const v of sortedValuesAsc) {
      const grp = byValue.get(v)!;
      if (grp.length === 2) {
        const pair = pickNormalPairFromGroup(grp);
        if (pair) {
          const p = analyzePattern(pair);
          if (p && p.type === 'PAIR') results.push(p);
        }
      }
    }

    // 5. Singles (ascending)
    for (const v of sortedValuesAsc) {
      const grp = byValue.get(v)!;
      const single = pickSinglePreservingSpecials(grp);
      const p = analyzePattern([single]);
      if (p) results.push(p);
    }

    // 6. Bombs last
    appendBombs(hand, byValue, sortedValuesAsc, null, results);

    return deduplicateMoves(results);
  }

  const target = activeTrick.pattern;

  // Nothing beats 对红五
  if (target.type === 'RED_FIVE_PAIR') {
    return [];
  }

  // 1. Same-type normal moves
  if (target.type === 'SINGLE') {
    for (const v of sortedValuesAsc) {
      if (v > target.mainValue) {
        const grp = byValue.get(v)!;
        // Prefer cards from non-bomb groups first
        if (grp.length < 3) {
          const p = analyzePattern([pickSinglePreservingSpecials(grp)]);
          if (p) results.push(p);
        }
      }
    }
    // Also allow breaking a 3/4 bomb if needed as fallback
    for (const v of sortedValuesAsc) {
      if (v > target.mainValue) {
        const grp = byValue.get(v)!;
        if (grp.length >= 3) {
          const p = analyzePattern([pickSinglePreservingSpecials(grp)]);
          if (p) results.push(p);
        }
      }
    }
  } else if (target.type === 'PAIR') {
    for (const v of sortedValuesAsc) {
      if (v > target.mainValue) {
        const grp = byValue.get(v)!;
        if (grp.length >= 2) {
          const pair = pickNormalPairFromGroup(grp);
          if (pair) {
            const p = analyzePattern(pair);
            if (p && p.type === 'PAIR' && canBeat(p, target)) {
              results.push(p);
            }
          }
        }
      }
    }
  } else if (target.type === 'STRAIGHT') {
    const needLen = target.length;
    const minMaxVal = target.mainValue + 1;
    for (let high = minMaxVal; high <= STRAIGHT_MAX_VALUE; high++) {
      const low = high - needLen + 1;
      if (low < STRAIGHT_MIN_VALUE) continue;
      let ok = true;
      const cards: Card[] = [];
      for (let v = low; v <= high; v++) {
        const grp = byValue.get(v);
        if (!grp || grp.length === 0) {
          ok = false;
          break;
        }
        cards.push(pickSinglePreservingSpecials(grp));
      }
      if (ok) {
        const p = analyzePattern(cards);
        if (p && canBeat(p, target)) results.push(p);
      }
    }
  } else if (target.type === 'DOUBLE_STRAIGHT') {
    const needPairs = target.length / 2;
    const minMaxVal = target.mainValue + 1;
    for (let high = minMaxVal; high <= STRAIGHT_MAX_VALUE; high++) {
      const low = high - needPairs + 1;
      if (low < STRAIGHT_MIN_VALUE) continue;
      let ok = true;
      const cards: Card[] = [];
      for (let v = low; v <= high; v++) {
        const grp = byValue.get(v);
        if (!grp || grp.length < 2) {
          ok = false;
          break;
        }
        const pair = pickNormalPairFromGroup(grp);
        if (!pair) {
          ok = false;
          break;
        }
        cards.push(...pair);
      }
      if (ok) {
        const p = analyzePattern(cards);
        if (p && canBeat(p, target)) results.push(p);
      }
    }
  }

  // 2. 对红四启炸 (highest priority counter against BOMB_3 or BOMB_4!)
  if (canTriggerQizha(hand, activeTrick, seatIndex)) {
    const h4 = hand.find((c) => c.id === 'H4')!;
    const d4 = hand.find((c) => c.id === 'D4')!;
    const qizha = analyzePattern([h4, d4], activeTrick, seatIndex);
    if (qizha) results.push(qizha);
  }

  // 3. Bombs (BOMB_3 -> BOMB_4 -> JOKER_PAIR -> RED_FIVE_PAIR)
  appendBombs(hand, byValue, sortedValuesAsc, target, results);

  return deduplicateMoves(results);
}

function appendBombs(
  hand: Card[],
  byValue: Map<number, Card[]>,
  sortedValuesAsc: number[],
  target: CardPattern | null,
  out: CardPattern[]
): void {
  // BOMB_3
  for (const v of sortedValuesAsc) {
    const grp = byValue.get(v)!;
    if (grp.length >= 3) {
      const three = grp.slice(0, 3);
      const p = analyzePattern(three);
      if (p && (!target || canBeat(p, target))) {
        out.push(p);
      }
    }
  }

  // BOMB_4
  for (const v of sortedValuesAsc) {
    const grp = byValue.get(v)!;
    if (grp.length === 4) {
      const p = analyzePattern(grp);
      if (p && (!target || canBeat(p, target))) {
        out.push(p);
      }
    }
  }

  // JOKER_PAIR
  const sj = hand.find((c) => c.id === 'SJ');
  const bj = hand.find((c) => c.id === 'BJ');
  if (sj && bj) {
    const p = analyzePattern([bj, sj]);
    if (p && (!target || canBeat(p, target))) {
      out.push(p);
    }
  }

  // RED_FIVE_PAIR
  if (hasRedFivePair(hand)) {
    const h5 = hand.find((c) => c.id === 'H5')!;
    const d5 = hand.find((c) => c.id === 'D5')!;
    const p = analyzePattern([h5, d5]);
    if (p && (!target || canBeat(p, target))) {
      out.push(p);
    }
  }
}

function deduplicateMoves(moves: CardPattern[]): CardPattern[] {
  const seen = new Set<string>();
  const out: CardPattern[] = [];
  for (const m of moves) {
    const key = `${m.type}:${m.cards.map((c) => c.id).sort().join(',')}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push(m);
    }
  }
  return out;
}
