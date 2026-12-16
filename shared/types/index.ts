/**
 * Общие типы Cyber-Bang.
 * В коде — только английские TECH_KEYS (enums). Русский UI — через @cyberbang/shared/localization.
 */

// ─── Enums: роли, карты, персонажи, эффекты ───────────────────────────────

export enum RoleType {
  ADMIN = 'ADMIN',
  DEPUTY = 'DEPUTY',
  HACKER = 'HACKER',
  CYBERPUNK = 'CYBERPUNK',
}

export enum CardType {
  PING = 'PING',
  MISS = 'MISS',
  STIMULANT = 'STIMULANT',
  SERVER_ROOM = 'SERVER_ROOM',
  FLAK_TURRET = 'FLAK_TURRET',
  DDOS = 'DDOS',
  DUEL = 'DUEL',
  VPN = 'VPN',
  SOCIAL_ENGINEERING = 'SOCIAL_ENGINEERING',
  DATA_STREAM = 'DATA_STREAM',
  DEEP_BACKDOOR = 'DEEP_BACKDOOR',
  BLACK_MARKET = 'BLACK_MARKET',
  PISTOL_EXE = 'PISTOL_EXE',
  SHORT_CIRCUIT = 'SHORT_CIRCUIT',
  REMOTE_SHELL = 'REMOTE_SHELL',
  LONG_LINK = 'LONG_LINK',
  VOLCANIC_IMPLANT = 'VOLCANIC_IMPLANT',
  GHOST_PROTOCOL = 'GHOST_PROTOCOL',
  SNIPER_SCOPE = 'SNIPER_SCOPE',
  PROXY_SERVER = 'PROXY_SERVER',
  QUARANTINE = 'QUARANTINE',
  LOGIC_BOMB = 'LOGIC_BOMB',
}

export enum CharacterId {
  /** Кевин «Сниффер» (Кевин Митник / Jesse Jones) */
  NET_RUNNER = 'NET_RUNNER',
  /** Линус «Дебаг» (Линус Торвальдс / Lucky Luke) */
  GLITCH_CODER = 'GLITCH_CODER',
  /** Рик «Стервятник» (Рик Декард / Vulture Sam) */
  CORP_LIQUIDATOR = 'CORP_LIQUIDATOR',
  /** Блез «Оверклок» (Блез Паскаль / Bart Cassidy) */
  BURNER = 'BURNER',
  /** Эллиот «Бэкдор» (Эллиот Алдерсон / El Gringo) */
  BLACK_HAT = 'BLACK_HAT',
  /** Джонни «Кэш» (Джонни Мнемоник / Suzy Lafayette) */
  AUTO_LOADER = 'AUTO_LOADER',
  /** Ада «Патч» (Ада Лавлейс / Sid Ketchum) */
  REAPER = 'REAPER',
  /** Алан «Инверт» (Алан Тьюринг / Calamity Janet) */
  ROGUE_AI = 'ROGUE_AI',
  /** Джимми «Флуд» (Джимми Нейтрон / Willy the Kid) */
  SPAM_BOT = 'SPAM_BOT',
  /** Эдвард «Призрак» (Эдвард Сноуден / Paul Regret) */
  PATIENT_ZERO = 'PATIENT_ZERO',
  /** Джон «Вектор» (Джон фон Нейман / Rose Doolan) */
  ZERO_COOL = 'ZERO_COOL',
  /** Лэйн «Прокси» (Лэйн Ивакура / Jourdonnais) */
  NULL_ENTITY = 'NULL_ENTITY',
  /** Бьёрн «Сборщик» (Бьёрн Страуструп / Pedro Ramirez) */
  CACHE_HIT = 'CACHE_HIT',
  /** Андерс «Сортировщик» (Андерс Хейлсберг / Kit Carlson) */
  STREET_RAT = 'STREET_RAT',
}

export enum CardEffect {
  DAMAGE = 'DAMAGE',
  HEAL = 'HEAL',
  DRAW = 'DRAW',
  DISCARD = 'DISCARD',
  STEAL = 'STEAL',
  CHECK = 'CHECK',
  SKIP_TURN = 'SKIP_TURN',
  EXPLOSION = 'EXPLOSION',
}

export enum Suit {
  HEARTS = 'HEARTS',
  DIAMONDS = 'DIAMONDS',
  CLUBS = 'CLUBS',
  SPADES = 'SPADES',
}

export enum CardCategory {
  INSTANT = 'INSTANT',
  PERMANENT = 'PERMANENT',
  WEAPON = 'WEAPON',
  CONTROL = 'CONTROL',
}

export enum GamePhase {
  LOBBY = 'LOBBY',
  PLAYING = 'PLAYING',
  FINISHED = 'FINISHED',
}

export enum TurnPhase {
  START = 'START',
  UPLOAD = 'UPLOAD',
  EXECUTE = 'EXECUTE',
  PURGE = 'PURGE',
  MARKET = 'MARKET',
}

export enum RoomStatus {
  WAITING = 'WAITING',
  PLAYING = 'PLAYING',
}

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 7;

export const ROLE_DISTRIBUTION: Readonly<
  Record<number, Readonly<Partial<Record<RoleType, number>>>>
> = {
  4: { [RoleType.ADMIN]: 1, [RoleType.CYBERPUNK]: 1, [RoleType.HACKER]: 2 },
  5: {
    [RoleType.ADMIN]: 1,
    [RoleType.DEPUTY]: 1,
    [RoleType.CYBERPUNK]: 1,
    [RoleType.HACKER]: 2,
  },
  6: {
    [RoleType.ADMIN]: 1,
    [RoleType.DEPUTY]: 1,
    [RoleType.CYBERPUNK]: 1,
    [RoleType.HACKER]: 3,
  },
  7: {
    [RoleType.ADMIN]: 1,
    [RoleType.DEPUTY]: 2,
    [RoleType.CYBERPUNK]: 1,
    [RoleType.HACKER]: 3,
  },
} as const;

export const WEAPON_MAX_RANGE: Readonly<Partial<Record<CardType, number>>> = {
  [CardType.PISTOL_EXE]: 1,
  [CardType.SHORT_CIRCUIT]: 2,
  [CardType.REMOTE_SHELL]: 3,
  [CardType.LONG_LINK]: 4,
  [CardType.VOLCANIC_IMPLANT]: 1,
} as const;

export const CHARACTER_HP: Readonly<Record<CharacterId, number>> = {
  [CharacterId.NET_RUNNER]: 4,
  [CharacterId.GLITCH_CODER]: 4,
  [CharacterId.CORP_LIQUIDATOR]: 4,
  [CharacterId.BURNER]: 4,
  [CharacterId.BLACK_HAT]: 3,
  [CharacterId.AUTO_LOADER]: 4,
  [CharacterId.REAPER]: 4,
  [CharacterId.ROGUE_AI]: 4,
  [CharacterId.SPAM_BOT]: 4,
  [CharacterId.PATIENT_ZERO]: 3,
  [CharacterId.ZERO_COOL]: 4,
  [CharacterId.NULL_ENTITY]: 4,
  [CharacterId.CACHE_HIT]: 4,
  [CharacterId.STREET_RAT]: 4,
} as const;

export const GAME_EVENTS = {
  START_GAME: 'startGame',
  GAME_STARTED: 'gameStarted',
  GAME_STATE_UPDATE: 'gameStateUpdate',
  REQUEST_STATE: 'requestState',
  PICK_MARKET_CARD: 'pickMarketCard',
} as const;

export interface StartGamePayload {
  roomId: string;
}

export interface GameStartedPayload {
  gameState: GameState;
}

export interface PickMarketCardPayload {
  cardId: string;
}

// ─── Карты ─────────────────────────────────────────────────────────────────

export type CardRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface CardInstance {
  id: string;
  type: CardType;
  suit?: Suit;
  rank?: CardRank;
}

// ─── Интерактивные способности персонажей ──────────────────────────────────

export type PendingAbility =
  | {
      id: string;
      type: 'UPLOAD_NET_RUNNER';
      playerId: string;
    }
  | {
      id: string;
      type: 'UPLOAD_CACHE_HIT';
      playerId: string;
      topDiscardCard: CardInstance;
    }
  | {
      id: string;
      type: 'UPLOAD_STREET_RAT';
      playerId: string;
      cards: CardInstance[];
    }
  | {
      id: string;
      type: 'CHECK_GLITCH_CODER';
      playerId: string;
      checkContext: 'BOMB' | 'QUARANTINE' | 'PROXY';
      cards: [CardInstance, CardInstance];
      controlCardId?: string;
      attackSourceId?: string;
      isMassive?: boolean;
    };

export interface UseAbilityChoicePayload {
  abilityId: string;
  source?: 'deck' | 'player' | 'discard';
  targetPlayerId?: string;
  cardId?: string;
}

export interface ReaperHealPayload {
  cardIds: [string, string];
}

// ─── Игрок ─────────────────────────────────────────────────────────────────

export interface PlayerState {
  id: string;
  nickname: string;
  seatIndex: number;
  characterId: CharacterId | null;
  role: RoleType | null;
  isRoleRevealed: boolean;
  currentHp: number;
  maxHp: number;
  hand: CardInstance[];
  equipment: CardInstance[];
  controlCards: CardInstance[];
  isAlive: boolean;
  isConnected: boolean;
  pingsPlayedThisTurn: number;
  isDying?: boolean;
  pendingDamageReward?: {
    amount: number;
    sourceId: string | null;
  };
}

// ─── Игра и комната ────────────────────────────────────────────────────────

export interface PendingAttack {
  amount: number;
  sourceId: string;
  requiredDefense?: CardType;
  barrelChecked?: boolean;
}

export interface GameState {
  roomId: string;
  phase: GamePhase;
  turnPhase: TurnPhase | null;
  currentTurnPlayerId: string | null;
  players: PlayerState[];
  deck: CardInstance[];
  deckCount?: number;
  discardPile: CardInstance[];
  turnNumber: number;
  winnerRoles: RoleType[] | null;
  marketCards?: CardInstance[];
  marketPickerIndex?: number;
  marketInitiatorId?: string;
  isDuelActive?: boolean;
  pausedTurnAfterBomb?: boolean;
  pendingAbility?: PendingAbility | null;
  pendingAttacks?: Map<string, PendingAttack[]> | Record<string, PendingAttack[]>;
  pendingSocialEngineering?:
    | Map<string, { sourceId: string; cardId: string; timestamp: number }>
    | Record<string, { sourceId: string; cardId: string; timestamp: number }>;
}

export interface RoomState {
  id: string;
  name: string;
  hostId: string;
  maxPlayers: number;
  status: RoomStatus;
  playerIds: string[];
  game: GameState | null;
  createdAt: number;
}

export interface RoomSummary {
  id: string;
  name: string;
  hostId: string;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
}

export interface CreateRoomPayload {
  roomName: string;
  nickname: string;
  maxPlayers?: number;
}

export interface JoinRoomPayload {
  roomId: string;
  nickname: string;
}

export interface LeaveRoomPayload {
  roomId: string;
}

export interface RoomUpdatePayload {
  rooms: RoomSummary[];
  yourRoomId?: string | null;
}

export interface SocketErrorPayload {
  code: SocketErrorCode;
  message: string;
}

export enum SocketErrorCode {
  ROOM_NOT_FOUND = 'ROOM_NOT_FOUND',
  ROOM_FULL = 'ROOM_FULL',
  GAME_ALREADY_STARTED = 'GAME_ALREADY_STARTED',
  INVALID_NICKNAME = 'INVALID_NICKNAME',
  INVALID_ROOM_NAME = 'INVALID_ROOM_NAME',
  INVALID_MAX_PLAYERS = 'INVALID_MAX_PLAYERS',
  ALREADY_IN_ROOM = 'ALREADY_IN_ROOM',
  NOT_IN_ROOM = 'NOT_IN_ROOM',
  NOT_HOST = 'NOT_HOST',
  NOT_ENOUGH_PLAYERS = 'NOT_ENOUGH_PLAYERS',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  INVALID_ACTION = 'INVALID_ACTION',
  RECONNECT_FAILED = 'RECONNECT_FAILED',
}

export const SOCKET_EVENTS = {
  CREATE_ROOM: 'createRoom',
  JOIN_ROOM: 'joinRoom',
  LEAVE_ROOM: 'leaveRoom',
  ROOM_UPDATE: 'roomUpdate',
  SOCKET_ERROR: 'socketError',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export type { CardInstance as Card };

export interface PlayCardPayload {
  cardId: string;
  targetId?: string;
}