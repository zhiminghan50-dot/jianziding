import {
  createDeck,
  formatCardLabel,
  getEligibleCallCards,
  isSpadeFour,
  shuffleDeck,
  sortHandDesc,
} from './deck.ts';
import {
  analyzePattern,
  canBeat,
  canTriggerQizha,
} from './patterns.ts';
import type {
  ActiveTrick,
  BidState,
  CallFriendState,
  Card,
  CardPattern,
  FXEvent,
  GamePhase,
  PlayerCount,
  RoomConfig,
  RoomInternalSeat,
  RoomPublicState,
  SettlementSummary,
  TeamId,
} from './types.ts';

let fxCounter = 1;
function nextFxId(): string {
  return `fx_${Date.now()}_${fxCounter++}`;
}

export interface EngineState {
  roomCode: string;
  config: RoomConfig;
  phase: GamePhase;
  roundNumber: number;
  seats: (RoomInternalSeat | null)[];
  currentTurn: number | null;
  activeTrick: ActiveTrick | null;
  passedSinceTrick: Set<number>;
  bidState: BidState | null;
  callFriendState: CallFriendState | null;
  revealedBottomCards: Card[];
  multiplier: number;
  multiplierNotes: string[];
  finishList: number[];
  firstLeadSeat: number | null;
  lastFX: FXEvent | null;
  settlement: SettlementSummary | null;
  isSolo: boolean;
  /** Marker card IDs that trigger team reveal when played */
  markerCardIds: Set<string>;
}

export function getTeamLabels(
  playerCount: PlayerCount,
  isSolo: boolean
): { teamA: string; teamB: string } {
  if (playerCount === 3) {
    return { teamA: '庄家方', teamB: '闲家方' };
  }
  if (playerCount === 4) {
    return isSolo
      ? { teamA: '双红A独打', teamB: '三家联军' }
      : { teamA: '红尖队', teamB: '对抗队' };
  }
  return isSolo
    ? { teamA: '双王独打', teamB: '大众联军' }
    : { teamA: '双王队', teamB: '大众队' };
}

export function createInitialEngineState(
  roomCode: string,
  config: RoomConfig
): EngineState {
  return {
    roomCode,
    config,
    phase: 'LOBBY',
    roundNumber: 0,
    seats: Array.from({ length: config.playerCount }, () => null),
    currentTurn: null,
    activeTrick: null,
    passedSinceTrick: new Set<number>(),
    bidState: null,
    callFriendState: null,
    revealedBottomCards: [],
    multiplier: 1,
    multiplierNotes: ['基础倍数 ×1'],
    finishList: [],
    firstLeadSeat: null,
    lastFX: null,
    settlement: null,
    isSolo: false,
    markerCardIds: new Set<string>(),
  };
}

export function startNewRound(
  state: EngineState,
  rng: () => number = Math.random
): void {
  const n = state.config.playerCount;
  for (let i = 0; i < n; i++) {
    if (!state.seats[i]) {
      throw new Error(`座位 ${i + 1} 为空，无法开局`);
    }
  }

  // If the previous match finished all configured rounds, reset round counter & scores for a fresh match!
  if (
    state.config.totalRounds > 0 &&
    state.roundNumber >= state.config.totalRounds
  ) {
    state.roundNumber = 0;
    for (let i = 0; i < n; i++) {
      const s = state.seats[i]!;
      s.score = 0;
      s.stats = { wins: 0, bombs: 0, qizhas: 0, firstOuts: 0 };
    }
  }

  state.roundNumber += 1;
  state.activeTrick = null;
  state.passedSinceTrick = new Set<number>();
  state.bidState = null;
  state.callFriendState = null;
  state.revealedBottomCards = [];
  state.multiplier = 1;
  state.multiplierNotes = state.config.allowDoubling
    ? ['基础分 10']
    : ['不加倍平打 (固定×1)'];
  state.finishList = [];
  state.firstLeadSeat = null;
  state.lastFX = null;
  state.settlement = null;
  state.isSolo = false;
  state.markerCardIds = new Set<string>();

  for (let i = 0; i < n; i++) {
    const s = state.seats[i]!;
    s.hand = [];
    s.team = null;
    s.teamRevealed = false;
    s.finishOrder = null;
    s.lastAction = null;
    s.ready = false;
  }

  const deck = shuffleDeck(createDeck(n), rng);

  if (n === 3) {
    // 3-player 扣三张: 17 each + 3 bottom cards
    const bottomCards = deck.slice(0, 3);
    const dealCards = deck.slice(3);
    for (let i = 0; i < dealCards.length; i++) {
      state.seats[i % 3]!.hand.push(dealCards[i]);
    }
    for (let i = 0; i < 3; i++) {
      state.seats[i]!.hand = sortHandDesc(state.seats[i]!.hand);
    }

    const startBidder = (state.roundNumber - 1) % 3;
    const order = [0, 1, 2].map((offset) => (startBidder + offset) % 3);
    state.bidState = {
      currentBidder: order[0],
      order,
      bids: {},
      bottomCards: sortHandDesc(bottomCards),
      landlordSeat: null,
    };
    state.phase = 'BIDDING';
    state.currentTurn = order[0];
    return;
  }

  // 4, 5, 6 players: deal entire deck round-robin starting from rotating dealer
  const startSeat = (state.roundNumber - 1) % n;
  for (let i = 0; i < deck.length; i++) {
    state.seats[(startSeat + i) % n]!.hand.push(deck[i]);
  }
  for (let i = 0; i < n; i++) {
    state.seats[i]!.hand = sortHandDesc(state.seats[i]!.hand);
  }

  const spade4Seat = findCardHolder(state, 'S4');
  state.firstLeadSeat = spade4Seat;

  // Determine Team A via marker cards
  const marker1 = n === 4 ? 'HA' : 'BJ';
  const marker2 = n === 4 ? 'DA' : 'SJ';
  state.markerCardIds = new Set([marker1, marker2]);

  const holder1 = findCardHolder(state, marker1);
  const holder2 = findCardHolder(state, marker2);

  if (holder1 === holder2) {
    // Single player holds BOTH marker cards -> enters CALL_FRIEND phase
    const caller = state.seats[holder1]!;
    caller.team = 'A';
    caller.teamRevealed = state.config.teamVisibility === 'OPEN';
    const eligibleCards = getEligibleCallCards(n, caller.hand);

    state.callFriendState = {
      callerSeat: holder1,
      markerLabel: n === 4 ? '双红A' : '双王',
      calledCardId: null,
      calledCardLabel: null,
      isSolo: false,
      eligibleCards,
    };
    state.phase = 'CALL_FRIEND';
    state.currentTurn = holder1;
  } else {
    // Two different players form Team A
    for (let i = 0; i < n; i++) {
      const s = state.seats[i]!;
      s.team = i === holder1 || i === holder2 ? 'A' : 'B';
      s.teamRevealed = state.config.teamVisibility === 'OPEN';
    }
    state.phase = 'PLAYING';
    state.currentTurn = state.firstLeadSeat;
  }
}

export function findCardHolder(state: EngineState, cardId: string): number {
  for (const s of state.seats) {
    if (s && s.hand.some((c) => c.id === cardId)) {
      return s.seatIndex;
    }
  }
  return 0;
}

export function submitBid(
  state: EngineState,
  seatIndex: number,
  wantLandlord: boolean
): void {
  if (state.phase !== 'BIDDING' || !state.bidState) {
    throw new Error('当前不是叫庄阶段');
  }
  if (state.bidState.currentBidder !== seatIndex) {
    throw new Error('还没轮到你叫庄');
  }

  const seat = state.seats[seatIndex]!;
  state.bidState.bids[seatIndex] = wantLandlord;
  seat.lastAction = {
    type: wantLandlord ? 'BID' : 'NO_BID',
    text: wantLandlord ? '拿底牌！' : '不叫',
  };

  if (wantLandlord) {
    finalizeLandlord(state, seatIndex);
    return;
  }

  const nextIndex = state.bidState.order.findIndex(
    (s) => state.bidState!.bids[s] === undefined
  );

  if (nextIndex === -1) {
    // Nobody bid: default first bidder takes landlord so game progresses smoothly
    const fallbackSeat = state.bidState.order[0];
    finalizeLandlord(state, fallbackSeat);
  } else {
    const nextBidder = state.bidState.order[nextIndex];
    state.bidState.currentBidder = nextBidder;
    state.currentTurn = nextBidder;
  }
}

function finalizeLandlord(state: EngineState, landlordSeat: number): void {
  const bid = state.bidState!;
  bid.landlordSeat = landlordSeat;
  state.revealedBottomCards = [...bid.bottomCards];

  const landlord = state.seats[landlordSeat]!;
  landlord.hand = sortHandDesc([...landlord.hand, ...bid.bottomCards]);

  for (const s of state.seats) {
    if (!s) continue;
    s.team = s.seatIndex === landlordSeat ? 'A' : 'B';
    s.teamRevealed = true;
    s.lastAction = null;
  }

  state.isSolo = true;
  state.firstLeadSeat = findCardHolder(state, 'S4');
  state.phase = 'PLAYING';
  state.currentTurn = state.firstLeadSeat;
  state.lastFX = {
    id: nextFxId(),
    type: 'TEAM_REVEAL',
    seatIndex: landlordSeat,
    playerName: landlord.name,
    text: `${landlord.name} 拿底牌坐庄！`,
    subtext: `底牌：${bid.bottomCards.map(formatCardLabel).join(' · ')}`,
    cards: bid.bottomCards,
  };
}

/**
 * Caller picks a card ID to find a teammate, or passes null to play 独打 (solo, 2x score).
 */
export function submitCallFriend(
  state: EngineState,
  seatIndex: number,
  cardId: string | null
): void {
  if (state.phase !== 'CALL_FRIEND' || !state.callFriendState) {
    throw new Error('当前不是找朋友阶段');
  }
  if (state.callFriendState.callerSeat !== seatIndex) {
    throw new Error('只有持双标记牌的玩家才能指定队友');
  }

  const caller = state.seats[seatIndex]!;
  const openTeams = state.config.teamVisibility === 'OPEN';

  if (cardId === null) {
    // 独打!
    state.callFriendState.isSolo = true;
    state.callFriendState.calledCardId = null;
    state.callFriendState.calledCardLabel = null;
    state.isSolo = true;
    addMultiplier(state, 2, '独打 ×2');

    for (const s of state.seats) {
      if (!s) continue;
      s.team = s.seatIndex === seatIndex ? 'A' : 'B';
      s.teamRevealed = true;
    }

    state.lastFX = {
      id: nextFxId(),
      type: 'TEAM_REVEAL',
      seatIndex,
      playerName: caller.name,
      text: `${caller.name} 选择独打！`,
      subtext: state.config.allowDoubling
        ? `${state.callFriendState.markerLabel} 1打${state.config.playerCount - 1} · 倍数 ×2`
        : `${state.callFriendState.markerLabel} 1打${state.config.playerCount - 1} · 不加倍场`,
    };
  } else {
    const validCard = state.callFriendState.eligibleCards.find(
      (c) => c.id === cardId
    );
    if (!validCard) {
      throw new Error('不能指定该牌作为朋友牌');
    }

    const friendSeat = findCardHolder(state, cardId);
    state.callFriendState.calledCardId = validCard.id;
    state.callFriendState.calledCardLabel = formatCardLabel(validCard);
    state.callFriendState.isSolo = false;
    state.markerCardIds.add(validCard.id);

    for (const s of state.seats) {
      if (!s) continue;
      s.team = s.seatIndex === seatIndex || s.seatIndex === friendSeat ? 'A' : 'B';
      s.teamRevealed = openTeams;
    }

    // Caller's own role is obvious once they called, reveal caller
    caller.teamRevealed = true;

    state.lastFX = {
      id: nextFxId(),
      type: 'TEAM_REVEAL',
      seatIndex,
      playerName: caller.name,
      text: `指定 ${formatCardLabel(validCard)} 为队友`,
      subtext: openTeams ? '明牌组队已确定' : '持有该牌者即为暗队友',
    };
  }

  state.phase = 'PLAYING';
  state.currentTurn = state.firstLeadSeat;
}

export function playCards(
  state: EngineState,
  seatIndex: number,
  cardIds: string[]
): void {
  if (state.phase !== 'PLAYING') {
    throw new Error('当前未在对局中');
  }
  if (state.currentTurn !== seatIndex) {
    throw new Error('还没轮到你出牌');
  }
  if (cardIds.length === 0) {
    throw new Error('请先选择要出的牌');
  }

  const seat = state.seats[seatIndex]!;
  const handMap = new Map(seat.hand.map((c) => [c.id, c]));
  const selectedCards: Card[] = [];
  const seen = new Set<string>();

  for (const id of cardIds) {
    if (seen.has(id)) throw new Error('不能重复选择同一张牌');
    const card = handMap.get(id);
    if (!card) throw new Error('手牌中没有选中的牌');
    seen.add(id);
    selectedCards.push(card);
  }

  const pattern = analyzePattern(selectedCards, state.activeTrick, seatIndex);
  if (!pattern) {
    throw new Error('所选牌不符合黄骅尖子顶牌型规则');
  }

  if (state.activeTrick) {
    if (!canBeat(pattern, state.activeTrick.pattern)) {
      throw new Error('出牌不够大，压不住上家');
    }
  }

  // Handle 对红四 · 启炸!
  if (pattern.type === 'QIZHA') {
    if (!state.activeTrick || state.activeTrick.seatIndex === seatIndex) {
      throw new Error('当前无法启炸');
    }
    const targetSeatIndex = state.activeTrick.seatIndex;
    const targetSeat = state.seats[targetSeatIndex]!;
    const stolenCards = [...state.activeTrick.cards];
    const stolenLabel = state.activeTrick.pattern.label;

    // Remove H4 & D4 from player's hand, then absorb stolen bomb cards into hand!
    const removeSet = new Set(cardIds);
    seat.hand = sortHandDesc([
      ...seat.hand.filter((c) => !removeSet.has(c.id)),
      ...stolenCards,
    ]);

    seat.stats.qizhas += 1;
    addMultiplier(state, 2, '对红四启炸 ×2');

    // 对红四 stays on table as a PAIR of 4s; turn passes to NEXT player (下家) who must beat 对4 (e.g. 对5 or higher) or pass!
    const pairOfFoursPattern: CardPattern = {
      type: 'PAIR',
      mainValue: 4,
      length: 2,
      cards: pattern.cards,
      label: '对红四 · 启炸 (对4)',
    };

    state.activeTrick = {
      seatIndex,
      pattern: pairOfFoursPattern,
      cards: pattern.cards,
    };
    state.passedSinceTrick.clear();

    seat.lastAction = {
      type: 'QIZHA',
      cards: pattern.cards,
      pattern: pairOfFoursPattern,
      text: `启炸收牌 (+${stolenCards.length}张)`,
    };

    state.lastFX = {
      id: nextFxId(),
      type: 'QIZHA',
      seatIndex,
      playerName: seat.name,
      text: '对红四 · 启炸！',
      subtext: `收走 ${targetSeat.name} 的 ${stolenLabel}`,
      cards: pattern.cards,
      stolenCards,
      fromSeatIndex: targetSeatIndex,
    };

    const nextActive = findNextActiveSeat(state, seatIndex);
    if (nextActive === null) {
      finishRound(state, seat.team ?? 'A');
      return;
    }
    state.currentTurn = nextActive;
    return;
  }

  // Standard play / bomb / 红五
  const removeSet = new Set(cardIds);
  seat.hand = seat.hand.filter((c) => !removeSet.has(c.id));

  // Clear table's old actions when starting a fresh trick
  if (state.activeTrick === null) {
    for (const s of state.seats) {
      if (s && s.finishOrder === null) {
        s.lastAction = null;
      }
    }
  }

  state.activeTrick = {
    seatIndex,
    pattern,
    cards: pattern.cards,
  };
  state.passedSinceTrick.clear();

  seat.lastAction = {
    type: 'PLAY',
    cards: pattern.cards,
    pattern,
    text: pattern.label,
  };

  // Check marker card team reveal
  let teamRevealFX: FXEvent | null = null;
  if (!seat.teamRevealed && selectedCards.some((c) => state.markerCardIds.has(c.id))) {
    seat.teamRevealed = true;
    const hitCard = selectedCards.find((c) => state.markerCardIds.has(c.id))!;
    const labels = getTeamLabels(state.config.playerCount, state.isSolo);

    // If all Team A members are now revealed, reveal everyone (deduction complete)
    const teamAMembers = state.seats.filter((s) => s && s.team === 'A') as RoomInternalSeat[];
    if (teamAMembers.every((m) => m.teamRevealed)) {
      for (const s of state.seats) {
        if (s) s.teamRevealed = true;
      }
    }

    teamRevealFX = {
      id: nextFxId(),
      type: 'TEAM_REVEAL',
      seatIndex,
      playerName: seat.name,
      text: `${formatCardLabel(hitCard)} 现身！`,
      subtext: `${seat.name} 属于 ${labels.teamA}`,
      cards: [hitCard],
    };
  }

  // Trigger bomb FX & multipliers
  let majorFX: FXEvent | null = null;
  if (pattern.type === 'RED_FIVE_PAIR') {
    seat.stats.bombs += 1;
    addMultiplier(state, 2, '对红五通杀 ×2');
    majorFX = {
      id: nextFxId(),
      type: 'RED_FIVE_PAIR',
      seatIndex,
      playerName: seat.name,
      text: '对红五 · 全场通杀！',
      subtext: `${seat.name} 祭出终极大牌`,
      cards: pattern.cards,
    };
  } else if (pattern.type === 'JOKER_PAIR') {
    seat.stats.bombs += 1;
    addMultiplier(state, 2, '双王 ×2');
    majorFX = {
      id: nextFxId(),
      type: 'JOKER_PAIR',
      seatIndex,
      playerName: seat.name,
      text: '双王炸！',
      subtext: `${seat.name} 甩出大小王`,
      cards: pattern.cards,
    };
  } else if (pattern.type === 'BOMB_4') {
    seat.stats.bombs += 1;
    addMultiplier(state, 2, '四张轰 ×2');
    majorFX = {
      id: nextFxId(),
      type: 'BOMB_4',
      seatIndex,
      playerName: seat.name,
      text: '四张轰！',
      subtext: `${seat.name} 打出 ${pattern.label}`,
      cards: pattern.cards,
    };
  } else if (pattern.type === 'BOMB_3') {
    seat.stats.bombs += 1;
    majorFX = {
      id: nextFxId(),
      type: 'BOMB_3',
      seatIndex,
      playerName: seat.name,
      text: '炸弹！',
      subtext: `${seat.name} 打出 ${pattern.label}`,
      cards: pattern.cards,
    };
  }

  // Check if player just emptied their hand
  if (seat.hand.length === 0) {
    seat.finishOrder = state.finishList.length + 1;
    state.finishList.push(seatIndex);
    seat.teamRevealed = true;

    const finishLabel =
      seat.finishOrder === 1
        ? '头游！'
        : seat.finishOrder === 2
        ? '二游！'
        : seat.finishOrder === 3
        ? '三游！'
        : `第${seat.finishOrder}名出完`;

    seat.lastAction = {
      type: 'OUT',
      cards: pattern.cards,
      pattern,
      text: finishLabel,
    };

    if (majorFX) {
      state.lastFX = majorFX;
    } else if (teamRevealFX) {
      state.lastFX = teamRevealFX;
    }

    // Check victory condition!
    const winTeam = checkWinner(state, seat);
    if (winTeam) {
      finishRound(state, winTeam);
      return;
    }
  } else {
    // Still has cards
    if (majorFX) {
      state.lastFX = majorFX;
    } else if (teamRevealFX) {
      state.lastFX = teamRevealFX;
    } else if (seat.hand.length === 1) {
      state.lastFX = {
        id: nextFxId(),
        type: 'BAODAN',
        seatIndex,
        playerName: seat.name,
        text: `${seat.name} 报单！`,
        subtext: '只剩最后 1 张牌',
      };
    } else {
      state.lastFX = null;
    }
  }

  // Advance turn counter-clockwise to next active player
  const nextActive = findNextActiveSeat(state, seatIndex);
  if (nextActive === null) {
    // Safety fallback if somehow nobody has cards left
    finishRound(state, seat.team ?? 'A');
    return;
  }
  state.currentTurn = nextActive;
}

export function passTurn(state: EngineState, seatIndex: number): void {
  if (state.phase !== 'PLAYING') {
    throw new Error('当前未在对局中');
  }
  if (state.currentTurn !== seatIndex) {
    throw new Error('还没轮到你操作');
  }
  if (!state.activeTrick) {
    throw new Error('当前是你自由领牌，不能不出');
  }

  const seat = state.seats[seatIndex]!;
  seat.lastAction = {
    type: 'PASS',
    text: '不出',
  };
  state.passedSinceTrick.add(seatIndex);
  state.lastFX = null;

  const trickOwnerIdx = state.activeTrick.seatIndex;
  const otherActiveSeats = state.seats.filter(
    (s): s is RoomInternalSeat =>
      s !== null && s.hand.length > 0 && s.seatIndex !== trickOwnerIdx
  );

  // Everyone else active has passed -> trick ends!
  const allOthersPassed = otherActiveSeats.every((s) =>
    state.passedSinceTrick.has(s.seatIndex)
  );

  if (allOthersPassed) {
    const owner = state.seats[trickOwnerIdx]!;
    state.activeTrick = null;
    state.passedSinceTrick.clear();

    for (const s of state.seats) {
      if (s && s.finishOrder === null) {
        s.lastAction = null;
      }
    }

    if (owner.hand.length > 0) {
      state.currentTurn = trickOwnerIdx;
    } else {
      // 接风: pass lead to first active teammate counter-clockwise!
      const teammate = findNextActiveTeammate(state, trickOwnerIdx, owner.team);
      if (teammate !== null) {
        const mateSeat = state.seats[teammate]!;
        state.currentTurn = teammate;
        state.lastFX = {
          id: nextFxId(),
          type: 'JIEFENG',
          seatIndex: teammate,
          playerName: mateSeat.name,
          text: `${mateSeat.name} 接风领牌！`,
          subtext: `接过队友 ${owner.name} 的牌权`,
        };
      } else {
        state.currentTurn = findNextActiveSeat(state, trickOwnerIdx);
      }
    }
    return;
  }

  // Move to next active player who hasn't finished
  state.currentTurn = findNextActiveSeat(state, seatIndex);
}

function findNextActiveSeat(state: EngineState, fromSeat: number): number | null {
  const n = state.config.playerCount;
  for (let step = 1; step <= n; step++) {
    const idx = (fromSeat + step) % n;
    const s = state.seats[idx];
    if (s && s.hand.length > 0) return idx;
  }
  return null;
}

function findNextActiveTeammate(
  state: EngineState,
  fromSeat: number,
  team: TeamId | null
): number | null {
  if (!team) return null;
  const n = state.config.playerCount;
  for (let step = 1; step <= n; step++) {
    const idx = (fromSeat + step) % n;
    const s = state.seats[idx];
    if (s && s.hand.length > 0 && s.team === team) {
      return idx;
    }
  }
  return null;
}

function checkWinner(
  state: EngineState,
  justFinishedSeat: RoomInternalSeat
): TeamId | null {
  const team = justFinishedSeat.team!;
  if (state.config.winMode === 'FIRST_OUT') {
    return team;
  }

  // ALL_OUT: team wins when ALL of its members have finished
  const teamMembers = state.seats.filter(
    (s): s is RoomInternalSeat => s !== null && s.team === team
  );
  if (teamMembers.every((m) => m.hand.length === 0)) {
    return team;
  }
  return null;
}

function addMultiplier(state: EngineState, factor: number, note: string): void {
  if (!state.config.allowDoubling) {
    return;
  }
  state.multiplier = Math.min(32, state.multiplier * factor);
  state.multiplierNotes.push(note);
}

function finishRound(state: EngineState, winningTeam: TeamId): void {
  state.phase = 'FINISHED';
  state.currentTurn = null;

  // Reveal all teams
  for (const s of state.seats) {
    if (s) s.teamRevealed = true;
  }

  const labels = getTeamLabels(state.config.playerCount, state.isSolo);
  const winningTeamName = winningTeam === 'A' ? labels.teamA : labels.teamB;

  const baseScore = 10;
  let reason = '';

  if (state.config.winMode === 'FIRST_OUT') {
    const firstSeat = state.seats[state.finishList[0]]!;
    reason = `${firstSeat.name} 率先出完所有手牌（首出即胜）`;
  } else {
    const winners = state.seats.filter(
      (s): s is RoomInternalSeat => s !== null && s.team === winningTeam
    );
    const losers = state.seats.filter(
      (s): s is RoomInternalSeat => s !== null && s.team !== winningTeam
    );
    const losersFinishedCount = losers.filter((l) => l.hand.length === 0).length;

    if (losersFinishedCount === 0 && winners.length >= 2) {
      addMultiplier(state, 2, '完胜双扣 ×2');
      reason = `${winningTeamName} 全员先出完，对手无一人跑牌（完胜翻倍！）`;
    } else if (state.finishList[0] !== undefined && state.seats[state.finishList[0]]?.team === winningTeam) {
      reason = `${winningTeamName} 拿下头游且全员率先出完`;
    } else {
      reason = `${winningTeamName} 全员率先出完手牌获胜`;
    }
  }

  const winners = state.seats.filter(
    (s): s is RoomInternalSeat => s !== null && s.team === winningTeam
  );
  const losers = state.seats.filter(
    (s): s is RoomInternalSeat => s !== null && s.team !== winningTeam
  );

  // Zero-sum balanced scoring even for asymmetric teams (1v2, 2v3, 2v4, 1v3)
  const unitScore = baseScore * state.multiplier;
  const totalPool = unitScore * losers.length;
  const winnerGain = Math.round(totalPool / Math.max(1, winners.length));

  const playersSummary = (state.seats.filter(Boolean) as RoomInternalSeat[]).map(
    (s) => {
      const isWin = s.team === winningTeam;
      const delta = isWin ? winnerGain : -unitScore;
      s.score += delta;
      if (isWin) s.stats.wins += 1;
      if (s.finishOrder === 1) s.stats.firstOuts += 1;
      return {
        seatIndex: s.seatIndex,
        name: s.name,
        avatar: s.avatar,
        team: s.team ?? 'B',
        rank: s.finishOrder,
        remainingCards: [...s.hand],
        scoreDelta: delta,
        totalScore: s.score,
        stats: { ...s.stats },
      };
    }
  );

  const isMatchOver =
    state.config.totalRounds > 0 &&
    state.roundNumber >= state.config.totalRounds;

  state.settlement = {
    winningTeam,
    winningTeamName,
    reason,
    baseScore,
    multiplier: state.multiplier,
    multiplierDetails: [...state.multiplierNotes],
    players: playersSummary,
    isSolo: state.isSolo,
    teamALabel: labels.teamA,
    teamBLabel: labels.teamB,
    roundNumber: state.roundNumber,
    totalRounds: state.config.totalRounds,
    isMatchOver,
  };
}

/**
 * Produce a viewer-safe public snapshot (hiding other players' hands and hidden teams).
 */
export function buildPublicStateForSeat(
  state: EngineState,
  viewerSeatIndex: number,
  chat: RoomPublicState['chat'],
  turnDeadline: number | null
): RoomPublicState {
  const viewer = state.seats[viewerSeatIndex] ?? null;
  const labels = getTeamLabels(state.config.playerCount, state.isSolo);

  const seats = state.seats.map((s) => {
    if (!s) return null;
    const canSeeTeam =
      state.phase === 'FINISHED' ||
      state.config.teamVisibility === 'OPEN' ||
      s.teamRevealed ||
      s.seatIndex === viewerSeatIndex;

    const visibleTeam = canSeeTeam ? s.team : null;
    const teamLabel =
      visibleTeam === 'A'
        ? labels.teamA
        : visibleTeam === 'B'
        ? labels.teamB
        : null;

    return {
      seatIndex: s.seatIndex,
      id: s.id,
      name: s.name,
      avatar: s.avatar,
      isAI: s.isAI,
      isHost: s.isHost,
      connected: s.connected,
      ready: s.ready,
      score: s.score,
      cardCount: s.hand.length,
      visibleTeam,
      teamLabel,
      finishOrder: s.finishOrder,
      lastAction: s.lastAction,
      isMarkerRevealed: s.teamRevealed,
    };
  });

  const myHand = viewer ? [...viewer.hand] : [];
  const isMyTurn = state.phase === 'PLAYING' && state.currentTurn === viewerSeatIndex;

  return {
    roomCode: state.roomCode,
    config: state.config,
    phase: state.phase,
    roundNumber: state.roundNumber,
    seats,
    mySeatIndex: viewerSeatIndex,
    myHand,
    myTeam: viewer?.team ?? null,
    teamALabel: labels.teamA,
    teamBLabel: labels.teamB,
    currentTurn: state.currentTurn,
    activeTrick: state.activeTrick,
    canQizha:
      isMyTurn && canTriggerQizha(myHand, state.activeTrick, viewerSeatIndex),
    isFreeLead: isMyTurn && state.activeTrick === null,
    revealedBottomCards: state.revealedBottomCards,
    bidState: state.bidState
      ? {
          currentBidder: state.bidState.currentBidder,
          bids: { ...state.bidState.bids },
          landlordSeat: state.bidState.landlordSeat,
        }
      : null,
    callFriendState: state.callFriendState
      ? {
          callerSeat: state.callFriendState.callerSeat,
          markerLabel: state.callFriendState.markerLabel,
          calledCardId: state.callFriendState.calledCardId,
          calledCardLabel: state.callFriendState.calledCardLabel,
          isSolo: state.callFriendState.isSolo,
          eligibleCards:
            state.phase === 'CALL_FRIEND' &&
            state.callFriendState.callerSeat === viewerSeatIndex
              ? state.callFriendState.eligibleCards
              : undefined,
        }
      : null,
    multiplier: state.multiplier,
    multiplierNotes: [...state.multiplierNotes],
    finishList: [...state.finishList],
    firstLeadSeat: state.firstLeadSeat,
    lastFX: state.lastFX,
    settlement: state.settlement,
    chat,
    turnDeadline,
  };
}
