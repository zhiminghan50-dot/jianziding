import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck, makeCard, sortHandDesc } from '../shared/deck.ts';
import { analyzePattern, canBeat, findBeatingMoves } from '../shared/patterns.ts';
import {
  createInitialEngineState,
  passTurn,
  playCards,
  startNewRound,
  submitBid,
  submitCallFriend,
} from '../shared/engine.ts';
import type { PlayerCount, RoomConfig, RoomInternalSeat } from '../shared/types.ts';

function makeSeats(n: PlayerCount): RoomInternalSeat[] {
  return Array.from({ length: n }, (_, i) => ({
    seatIndex: i,
    id: `p${i}`,
    socketId: null,
    name: `玩家${i + 1}`,
    avatar: '🀄',
    isAI: i > 0,
    isHost: i === 0,
    connected: true,
    ready: true,
    score: 0,
    stats: { wins: 0, bombs: 0, qizhas: 0, firstOuts: 0 },
    hand: [],
    team: null,
    teamRevealed: false,
    finishOrder: null,
    lastAction: null,
  }));
}

test('Deck creation matches player counts (52 for 4p, 54 for 3/5/6p)', () => {
  assert.equal(createDeck(3).length, 54);
  assert.equal(createDeck(4).length, 52);
  assert.equal(createDeck(5).length, 54);
  assert.equal(createDeck(6).length, 54);
});

test('Pattern recognition & hierarchy: 3 > 2 > A > ... > 4, straights 3+, no 2/3/Jokers', () => {
  // Single comparison: 3 beats 2, 2 beats A, BJ beats SJ beats 3
  const single3 = analyzePattern([makeCard('S', '3')])!;
  const single2 = analyzePattern([makeCard('H', '2')])!;
  const singleA = analyzePattern([makeCard('D', 'A')])!;
  const singleSJ = analyzePattern([makeCard('J', 'SJ')])!;
  const singleBJ = analyzePattern([makeCard('J', 'BJ')])!;

  assert.equal(canBeat(single3, single2), true);
  assert.equal(canBeat(single2, singleA), true);
  assert.equal(canBeat(singleSJ, single3), true);
  assert.equal(canBeat(singleBJ, singleSJ), true);
  assert.equal(canBeat(single2, single3), false);

  // Straight: 3 cards valid (4-5-6), excludes 2 and 3
  const s456 = analyzePattern([makeCard('S', '4'), makeCard('H', '5'), makeCard('C', '6')]);
  assert.equal(s456?.type, 'STRAIGHT');
  const sQKA = analyzePattern([makeCard('S', 'Q'), makeCard('H', 'K'), makeCard('C', 'A')]);
  assert.equal(sQKA?.type, 'STRAIGHT');
  assert.equal(canBeat(sQKA!, s456!), true);

  // Straight with 2 or 3 is invalid
  const sKA2 = analyzePattern([makeCard('S', 'K'), makeCard('H', 'A'), makeCard('C', '2')]);
  assert.equal(sKA2, null);

  // Double straight: 3 pairs (6 cards) valid, excludes 2 and 3
  const ds = analyzePattern([
    makeCard('S', '6'),
    makeCard('C', '6'),
    makeCard('S', '7'),
    makeCard('C', '7'),
    makeCard('S', '8'),
    makeCard('C', '8'),
  ]);
  assert.equal(ds?.type, 'DOUBLE_STRAIGHT');

  // No 三带一 or 三带二
  const threePlusOne = analyzePattern([
    makeCard('S', '7'),
    makeCard('H', '7'),
    makeCard('D', '7'),
    makeCard('C', '9'),
  ]);
  assert.equal(threePlusOne, null);
});

test('Bombs, 对红五通杀, and three-5s is only BOMB_3', () => {
  const b3_6 = analyzePattern([makeCard('S', '6'), makeCard('H', '6'), makeCard('D', '6')])!;
  const b3_5 = analyzePattern([makeCard('H', '5'), makeCard('D', '5'), makeCard('S', '5')])!;
  const b4_4 = analyzePattern([
    makeCard('S', '4'),
    makeCard('H', '4'),
    makeCard('D', '4'),
    makeCard('C', '4'),
  ])!;
  const b4_3 = analyzePattern([
    makeCard('S', '3'),
    makeCard('H', '3'),
    makeCard('D', '3'),
    makeCard('C', '3'),
  ])!;
  const jokers = analyzePattern([makeCard('J', 'SJ'), makeCard('J', 'BJ')])!;
  const redFive = analyzePattern([makeCard('H', '5'), makeCard('D', '5')])!;

  // Three 5s (even with ♥5 + ♦5) is ONLY BOMB_3
  assert.equal(b3_5.type, 'BOMB_3');
  assert.equal(canBeat(b3_6, b3_5), true);

  // Four 4s beats any 3-bomb, Four 3s beats Four 4s
  assert.equal(canBeat(b4_4, b3_6), true);
  assert.equal(canBeat(b4_3, b4_4), true);

  // Double Joker beats Four 3s
  assert.equal(canBeat(jokers, b4_3), true);

  // 对红五 beats Double Joker and Four 3s, and NOTHING beats 对红五
  assert.equal(redFive.type, 'RED_FIVE_PAIR');
  assert.equal(canBeat(redFive, jokers), true);
  assert.equal(canBeat(redFive, b4_3), true);
  assert.equal(canBeat(jokers, redFive), false);
  assert.equal(canBeat(b4_3, redFive), false);
});

test('对红四启炸 steals BOMB_3/BOMB_4, stays on table as 对4, and advances turn to next player (对5 or higher)', () => {
  const config: RoomConfig = {
    playerCount: 4,
    winMode: 'FIRST_OUT',
    teamVisibility: 'OPEN',
    allowDoubling: true,
    totalRounds: 8,
  };
  const state = createInitialEngineState('123456', config);
  state.seats = makeSeats(4);
  state.phase = 'PLAYING';
  state.currentTurn = 0;

  // Seat 0 has a 4-bomb of 8s + extra card
  state.seats[0]!.team = 'A';
  state.seats[0]!.hand = sortHandDesc([
    makeCard('S', '8'),
    makeCard('H', '8'),
    makeCard('D', '8'),
    makeCard('C', '8'),
    makeCard('S', 'K'),
  ]);
  // Seat 1 has 对红四 + extra card
  state.seats[1]!.team = 'B';
  state.seats[1]!.hand = sortHandDesc([
    makeCard('H', '4'),
    makeCard('D', '4'),
    makeCard('C', '9'),
  ]);
  // Seat 2 (下家) has 对5 + extra card
  state.seats[2]!.team = 'A';
  state.seats[2]!.hand = sortHandDesc([
    makeCard('S', '5'),
    makeCard('C', '5'),
    makeCard('S', '10'),
  ]);
  state.seats[3]!.team = 'B';
  state.seats[3]!.hand = [makeCard('S', 'J')];

  // Seat 0 plays BOMB_4 (four 8s)
  playCards(state, 0, ['S8', 'H8', 'D8', 'C8']);
  assert.equal(state.activeTrick?.pattern.type, 'BOMB_4');
  assert.equal(state.currentTurn, 1);

  // Seat 1 uses 对红四 to 启炸 the 4-bomb!
  playCards(state, 1, ['H4', 'D4']);
  assert.equal(state.lastFX?.type, 'QIZHA');
  assert.equal(state.seats[1]!.hand.length, 5); // C9 + 4 stolen 8s
  assert.equal(state.seats[1]!.hand.filter((c) => c.rank === '8').length, 4);

  // 对红四 stays on table as a PAIR of 4s, and turn advances to Seat 2 (下家)!
  assert.equal(state.activeTrick?.seatIndex, 1);
  assert.equal(state.activeTrick?.pattern.type, 'PAIR');
  assert.equal(state.activeTrick?.pattern.mainValue, 4);
  assert.equal(state.currentTurn, 2);

  // Seat 2 (下家) beats it cleanly with 对5!
  playCards(state, 2, ['S5', 'C5']);
  assert.equal(state.activeTrick?.seatIndex, 2);
  assert.equal(state.activeTrick?.pattern.type, 'PAIR');
  assert.equal(state.activeTrick?.pattern.mainValue, 5);
  assert.equal(state.currentTurn, 3);
});

test('3-player 扣三张 bidding, dealing, and FIRST_OUT vs ALL_OUT win modes', () => {
  const config: RoomConfig = {
    playerCount: 3,
    winMode: 'FIRST_OUT',
    teamVisibility: 'HIDDEN',
    allowDoubling: true,
    totalRounds: 4,
  };
  const state = createInitialEngineState('333333', config);
  state.seats = makeSeats(3);
  startNewRound(state);

  assert.equal(state.phase, 'BIDDING');
  assert.equal(state.bidState?.bottomCards.length, 3);
  const firstBidder = state.bidState!.currentBidder;
  submitBid(state, firstBidder, true);

  assert.equal(state.phase, 'PLAYING');
  assert.equal(state.seats[firstBidder]!.hand.length, 20);
  assert.equal(state.seats[firstBidder]!.team, 'A');
  // Holder of S4 leads first
  assert.equal(
    state.seats[state.currentTurn!]!.hand.some((c) => c.id === 'S4'),
    true
  );
});

test('ALL_OUT win mode with 接风 (Catch Wind) passes lead to teammate when finishing player wins trick', () => {
  const config: RoomConfig = {
    playerCount: 4,
    winMode: 'ALL_OUT',
    teamVisibility: 'OPEN',
    allowDoubling: true,
    totalRounds: 8,
  };
  const state = createInitialEngineState('444444', config);
  state.seats = makeSeats(4);
  state.phase = 'PLAYING';
  state.currentTurn = 0;

  // Team A = seats 0 & 2, Team B = seats 1 & 3
  state.seats[0]!.team = 'A';
  state.seats[0]!.hand = [makeCard('H', '5'), makeCard('D', '5')]; // 对红五 as last 2 cards!
  state.seats[1]!.team = 'B';
  state.seats[1]!.hand = [makeCard('S', '6'), makeCard('C', '7')];
  state.seats[2]!.team = 'A';
  state.seats[2]!.hand = [makeCard('S', '9'), makeCard('C', '10')];
  state.seats[3]!.team = 'B';
  state.seats[3]!.hand = [makeCard('S', 'J'), makeCard('C', 'Q')];

  // Seat 0 plays 对红五 and finishes (头游), but ALL_OUT continues because Seat 2 still has cards!
  playCards(state, 0, ['H5', 'D5']);
  assert.equal(state.phase, 'PLAYING');
  assert.equal(state.seats[0]!.finishOrder, 1);
  assert.equal(state.currentTurn, 1);

  // Seats 1, 2, 3 all pass -> 接风 gives lead to Seat 0's teammate (Seat 2)!
  passTurn(state, 1);
  passTurn(state, 2);
  passTurn(state, 3);

  assert.equal(state.activeTrick, null);
  assert.equal(state.currentTurn, 2);
  assert.equal(state.lastFX?.type, 'JIEFENG');

  // Seat 2 empties hand -> Team A ALL finished -> Team A wins with 完胜双扣!
  playCards(state, 2, ['S9']);
  passTurn(state, 3);
  passTurn(state, 1);
  playCards(state, 2, ['C10']);

  assert.equal(state.phase, 'FINISHED');
  assert.equal(state.settlement?.winningTeam, 'A');
});

test('5-player & 6-player dealing and dual-joker CALL_FRIEND flow', () => {
  for (const n of [5, 6] as PlayerCount[]) {
    const config: RoomConfig = {
      playerCount: n,
      winMode: 'FIRST_OUT',
      teamVisibility: 'HIDDEN',
      allowDoubling: true,
      totalRounds: 8,
    };
    const state = createInitialEngineState(`00000${n}`, config);
    state.seats = makeSeats(n);
    startNewRound(state);

    const totalCards = state.seats.reduce((acc, s) => acc + (s?.hand.length ?? 0), 0);
    assert.equal(totalCards, 54);

    if (state.phase === 'CALL_FRIEND') {
      const caller = state.callFriendState!.callerSeat;
      const pick = state.callFriendState!.eligibleCards[0];
      submitCallFriend(state, caller, pick.id);
      assert.equal(state.phase, 'PLAYING');
    } else {
      assert.equal(state.phase, 'PLAYING');
    }
  }
});

test('allowDoubling=false locks multiplier at x1 and totalRounds marks isMatchOver on final round', () => {
  const config: RoomConfig = {
    playerCount: 4,
    winMode: 'FIRST_OUT',
    teamVisibility: 'OPEN',
    allowDoubling: false,
    totalRounds: 4,
  };
  const state = createInitialEngineState('999999', config);
  state.seats = makeSeats(4);
  state.roundNumber = 4; // Simulating final 4th round of a 4-round match
  state.phase = 'PLAYING';
  state.currentTurn = 0;

  state.seats[0]!.team = 'A';
  state.seats[0]!.hand = [makeCard('H', '5'), makeCard('D', '5')];
  state.seats[1]!.team = 'B';
  state.seats[1]!.hand = [makeCard('S', '6')];
  state.seats[2]!.team = 'A';
  state.seats[2]!.hand = [makeCard('S', '7')];
  state.seats[3]!.team = 'B';
  state.seats[3]!.hand = [makeCard('S', '8')];

  playCards(state, 0, ['H5', 'D5']);
  assert.equal(state.phase, 'FINISHED');
  assert.equal(state.multiplier, 1); // Doubling disabled -> stays x1 even on 对红五!
  assert.equal(state.settlement?.isMatchOver, true);
  assert.equal(state.settlement?.roundNumber, 4);
  assert.equal(state.settlement?.totalRounds, 4);
});

test('findBeatingMoves never returns 对红五 as a normal pair of 5s', () => {
  const hand = [
    makeCard('H', '5'),
    makeCard('D', '5'),
    makeCard('S', '5'),
  ];
  const target = analyzePattern([makeCard('S', '4'), makeCard('C', '4')])!;
  const moves = findBeatingMoves(hand, { seatIndex: 0, pattern: target, cards: target.cards }, 1);
  const normalPair5 = moves.find((m) => m.type === 'PAIR');
  assert.ok(normalPair5);
  assert.equal(
    normalPair5!.cards.some((c) => c.id === 'S5'),
    true
  );
});
