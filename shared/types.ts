export type Suit = 'S' | 'H' | 'D' | 'C' | 'J';

export type Rank =
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'
  | 'A'
  | '2'
  | '3'
  | 'SJ'
  | 'BJ';

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  value: number;
}

export type PlayerCount = 3 | 4 | 5 | 6;

export type WinMode = 'FIRST_OUT' | 'ALL_OUT';

export type TeamVisibility = 'HIDDEN' | 'OPEN';

export type TotalRoundsOption = 4 | 8 | 12 | 16 | 0;

export interface RoomConfig {
  playerCount: PlayerCount;
  winMode: WinMode;
  teamVisibility: TeamVisibility;
  /** Whether bombs / 红五 / 启炸 / 独打 / 双扣 multiply the score */
  allowDoubling: boolean;
  /** 4, 8, 12, 16 rounds per match; 0 = unlimited */
  totalRounds: TotalRoundsOption;
}

export type PatternType =
  | 'SINGLE'
  | 'PAIR'
  | 'STRAIGHT'
  | 'DOUBLE_STRAIGHT'
  | 'BOMB_3'
  | 'BOMB_4'
  | 'JOKER_PAIR'
  | 'RED_FIVE_PAIR'
  | 'QIZHA';

export interface CardPattern {
  type: PatternType;
  mainValue: number;
  length: number;
  cards: Card[];
  label: string;
}

export type TeamId = 'A' | 'B';

export type GamePhase =
  | 'LOBBY'
  | 'BIDDING'
  | 'CALL_FRIEND'
  | 'PLAYING'
  | 'FINISHED';

export type FXType =
  | 'BOMB_3'
  | 'BOMB_4'
  | 'JOKER_PAIR'
  | 'RED_FIVE_PAIR'
  | 'QIZHA'
  | 'TEAM_REVEAL'
  | 'JIEFENG'
  | 'BAODAN';

export interface FXEvent {
  id: string;
  type: FXType;
  seatIndex: number;
  playerName: string;
  text: string;
  subtext?: string;
  cards?: Card[];
  stolenCards?: Card[];
  fromSeatIndex?: number;
}

export interface ActiveTrick {
  seatIndex: number;
  pattern: CardPattern;
  cards: Card[];
}

export interface SeatActionDisplay {
  type: 'PLAY' | 'PASS' | 'QIZHA' | 'BID' | 'NO_BID' | 'OUT';
  cards?: Card[];
  pattern?: CardPattern;
  text: string;
}

export interface BidState {
  currentBidder: number;
  order: number[];
  bids: Record<number, boolean>;
  bottomCards: Card[];
  landlordSeat: number | null;
}

export interface CallFriendState {
  callerSeat: number;
  markerLabel: string;
  calledCardId: string | null;
  calledCardLabel: string | null;
  isSolo: boolean;
  eligibleCards: Card[];
}

export interface PlayerMatchStats {
  wins: number;
  bombs: number;
  qizhas: number;
  firstOuts: number;
}

export interface SettlementPlayerSummary {
  seatIndex: number;
  name: string;
  avatar: string;
  team: TeamId;
  rank: number | null;
  remainingCards: Card[];
  scoreDelta: number;
  totalScore: number;
  stats: PlayerMatchStats;
}

export interface SettlementSummary {
  winningTeam: TeamId;
  winningTeamName: string;
  reason: string;
  baseScore: number;
  multiplier: number;
  multiplierDetails: string[];
  players: SettlementPlayerSummary[];
  isSolo: boolean;
  teamALabel: string;
  teamBLabel: string;
  roundNumber: number;
  totalRounds: TotalRoundsOption;
  isMatchOver: boolean;
}

export interface ChatMessage {
  id: string;
  seatIndex: number;
  senderName: string;
  text: string;
  timestamp: number;
}

export interface VoiceBroadcastPayload {
  id: string;
  seatIndex: number;
  senderName: string;
  avatar: string;
  durationMs: number;
  /** Standard 12kHz 16-bit mono PCM WAV encoded as base64 for 100% iOS/Android/proxy reliability */
  audioBase64: string;
}

export interface PlayerPublicView {
  seatIndex: number;
  id: string;
  name: string;
  avatar: string;
  isAI: boolean;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  score: number;
  cardCount: number;
  /** Visible only if revealed, OPEN mode, FINISHED, or viewer's own team */
  visibleTeam: TeamId | null;
  teamLabel: string | null;
  finishOrder: number | null;
  lastAction: SeatActionDisplay | null;
  isMarkerRevealed: boolean;
}

export interface RoomPublicState {
  roomCode: string;
  config: RoomConfig;
  phase: GamePhase;
  roundNumber: number;
  seats: (PlayerPublicView | null)[];
  mySeatIndex: number;
  myHand: Card[];
  myTeam: TeamId | null;
  teamALabel: string;
  teamBLabel: string;
  currentTurn: number | null;
  activeTrick: ActiveTrick | null;
  /** True when the current player can press 启炸 (holds ♥4+♦4 and activeTrick is BOMB_3 or BOMB_4 by another player) */
  canQizha: boolean;
  /** True when viewer must lead (no active trick on table) */
  isFreeLead: boolean;
  /** In 3-player mode, shown once landlord grabs bottom cards */
  revealedBottomCards: Card[];
  bidState: {
    currentBidder: number;
    bids: Record<number, boolean>;
    landlordSeat: number | null;
  } | null;
  callFriendState: {
    callerSeat: number;
    markerLabel: string;
    calledCardId: string | null;
    calledCardLabel: string | null;
    isSolo: boolean;
    /** Only provided to the callerSeat during CALL_FRIEND phase */
    eligibleCards?: Card[];
  } | null;
  multiplier: number;
  multiplierNotes: string[];
  finishList: number[];
  firstLeadSeat: number | null;
  lastFX: FXEvent | null;
  settlement: SettlementSummary | null;
  chat: ChatMessage[];
  turnDeadline: number | null;
}

export interface RoomInternalSeat {
  seatIndex: number;
  id: string;
  socketId: string | null;
  name: string;
  avatar: string;
  isAI: boolean;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  score: number;
  stats: PlayerMatchStats;
  hand: Card[];
  team: TeamId | null;
  teamRevealed: boolean;
  finishOrder: number | null;
  lastAction: SeatActionDisplay | null;
}
