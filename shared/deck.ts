import type { Card, PlayerCount, Rank, Suit } from './types.ts';

export const RANK_ORDER: Rank[] = [
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
  '2',
  '3',
  'SJ',
  'BJ',
];

export const RANK_VALUE: Record<Rank, number> = {
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
  '2': 15,
  '3': 16,
  SJ: 17,
  BJ: 18,
};

export const VALUE_TO_RANK: Record<number, Rank> = Object.fromEntries(
  Object.entries(RANK_VALUE).map(([k, v]) => [v, k as Rank])
) as Record<number, Rank>;

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
  J: '★',
};

export const SUIT_NAME: Record<Suit, string> = {
  S: '黑桃',
  H: '红桃',
  D: '方块',
  C: '梅花',
  J: '',
};

export const SUIT_SORT_WEIGHT: Record<Suit, number> = {
  J: 5,
  H: 4,
  D: 3,
  S: 2,
  C: 1,
};

export const RANK_DISPLAY: Record<Rank, string> = {
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'J',
  Q: 'Q',
  K: 'K',
  A: 'A',
  '2': '2',
  '3': '3',
  SJ: '小王',
  BJ: '大王',
};

export const STANDARD_SUITS: Suit[] = ['H', 'D', 'S', 'C'];
export const STANDARD_RANKS: Rank[] = [
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
  '2',
  '3',
];

/** Ranks allowed in straights and double straights (4..A; excludes 2, 3, Jokers) */
export const STRAIGHT_MIN_VALUE = 4;
export const STRAIGHT_MAX_VALUE = 14; // A

export function makeCard(suit: Suit, rank: Rank): Card {
  const id = suit === 'J' ? rank : `${suit}${rank}`;
  return {
    id,
    suit,
    rank,
    value: RANK_VALUE[rank],
  };
}

export function createDeck(playerCount: PlayerCount): Card[] {
  const deck: Card[] = [];
  for (const rank of STANDARD_RANKS) {
    for (const suit of STANDARD_SUITS) {
      deck.push(makeCard(suit, rank));
    }
  }
  // 4-player classic removes double jokers (52 cards); 3, 5, 6 players use full 54 cards
  if (playerCount !== 4) {
    deck.push(makeCard('J', 'SJ'));
    deck.push(makeCard('J', 'BJ'));
  }
  return deck;
}

export function shuffleDeck(cards: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'H' || suit === 'D';
}

export function isRedFive(card: Card): boolean {
  return card.rank === '5' && isRedSuit(card.suit);
}

export function isRedFour(card: Card): boolean {
  return card.rank === '4' && isRedSuit(card.suit);
}

export function isRedAce(card: Card): boolean {
  return card.rank === 'A' && isRedSuit(card.suit);
}

export function isSpadeFour(card: Card): boolean {
  return card.id === 'S4';
}

export function isJoker(card: Card): boolean {
  return card.rank === 'SJ' || card.rank === 'BJ';
}

export function hasRedFivePair(cards: Card[]): boolean {
  const hasH5 = cards.some((c) => c.id === 'H5');
  const hasD5 = cards.some((c) => c.id === 'D5');
  return hasH5 && hasD5;
}

export function hasRedFourPair(cards: Card[]): boolean {
  const hasH4 = cards.some((c) => c.id === 'H4');
  const hasD4 = cards.some((c) => c.id === 'D4');
  return hasH4 && hasD4;
}

export function isExactRedFivePair(cards: Card[]): boolean {
  return cards.length === 2 && hasRedFivePair(cards);
}

export function isExactRedFourPair(cards: Card[]): boolean {
  return cards.length === 2 && hasRedFourPair(cards);
}

export function isExactJokerPair(cards: Card[]): boolean {
  return (
    cards.length === 2 &&
    cards.some((c) => c.id === 'SJ') &&
    cards.some((c) => c.id === 'BJ')
  );
}

export function formatCardLabel(card: Card): string {
  if (card.suit === 'J') {
    return RANK_DISPLAY[card.rank];
  }
  return `${SUIT_NAME[card.suit]}${card.rank}`;
}

export function formatCardShort(card: Card): string {
  if (card.suit === 'J') {
    return card.rank === 'BJ' ? '大王' : '小王';
  }
  return `${SUIT_SYMBOL[card.suit]}${card.rank}`;
}

/**
 * Sort hand left-to-right from highest to lowest for intuitive poker display,
 * bubbling 对红五 together if both red 5s are held? Keeping natural rank order
 * (BJ > SJ > 3 > 2 > A > K > ... > 5 > 4) with red suits placed first within the same rank
 * keeps red 5s adjacent and red 4s adjacent automatically!
 */
export function sortHandDesc(cards: Card[]): Card[] {
  return [...cards].sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    return SUIT_SORT_WEIGHT[b.suit] - SUIT_SORT_WEIGHT[a.suit];
  });
}

/**
 * Cards eligible to be called as a teammate card when a single player holds both marker cards
 * (both Red Aces in 4p, or both Jokers in 5p/6p).
 * Excludes ♥4, ♦4, ♥5, ♦5, all A, 2, 3, Jokers, and cards already in the caller's hand.
 */
export function getEligibleCallCards(
  playerCount: PlayerCount,
  callerHand: Card[]
): Card[] {
  const heldIds = new Set(callerHand.map((c) => c.id));
  const forbiddenRanks = new Set<Rank>(['A', '2', '3', 'SJ', 'BJ']);
  const deck = createDeck(playerCount);
  const eligible = deck.filter((card) => {
    if (heldIds.has(card.id)) return false;
    if (forbiddenRanks.has(card.rank)) return false;
    if (isRedFour(card) || isRedFive(card)) return false;
    return true;
  });
  return sortHandDesc(eligible);
}
