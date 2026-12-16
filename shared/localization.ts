/**
 * Словарь локализации Cyber-Bang (RU по умолчанию).
 *
 * Архитектура Bilingual (EN/RU):
 * - В коде, enums и серверной логике — только TECH_KEYS (RoleType, CardType, …).
 * - В React UI — ТОЛЬКО строки из этого файла: LOC.CARD_NAMES[CardType.PING].
 * - Никаких русских строк напрямую в JSX.
 */

import {
  CardEffect,
  CardType,
  CharacterId,
  GamePhase,
  RoleType,
  RoomStatus,
  SocketErrorCode,
  TurnPhase,
} from './types/index.js';

/** Локализованная строка с опциональным описанием для tooltip */
export interface LocalizedEntry {
  name: string;
  description?: string;
}

/** Корневой объект локализации — единственный источник русских строк UI */
export const LOC = {
  /** Названия ролей */
  ROLE_NAMES: {
    [RoleType.ADMIN]: 'Системный Администратор',
    [RoleType.DEPUTY]: 'Корпоративный Агент',
    [RoleType.HACKER]: 'Хакер',
    [RoleType.CYBERPUNK]: 'Киберпсих',
  } satisfies Record<RoleType, string>,

  /** Краткие названия карт (для кнопок, руки, лога) */
  CARD_NAMES: {
    [CardType.PING]: 'ПИНГ!',
    [CardType.MISS]: 'ФАЙРВОЛЛ',
    [CardType.STIMULANT]: 'СТИМУЛЯНТ',
    [CardType.SERVER_ROOM]: 'СЕРВЕРНАЯ',
    [CardType.FLAK_TURRET]: 'ЗЕНИТНАЯ ТУРЕЛЬ',
    [CardType.DDOS]: 'DDoS-АТАКА',
    [CardType.DUEL]: 'КИБЕР-ДУЭЛЬ',
    [CardType.VPN]: 'ВПН!',
    [CardType.SOCIAL_ENGINEERING]: 'СОЦ. ИНЖЕНЕРИЯ',
    [CardType.DATA_STREAM]: 'ПОТОК ДАННЫХ',
    [CardType.DEEP_BACKDOOR]: 'ГЛУБОКИЙ БЭКДОР',
    [CardType.BLACK_MARKET]: 'ЧЁРНЫЙ РЫНОК',
    [CardType.PISTOL_EXE]: 'Пистолет.exe',
    [CardType.SHORT_CIRCUIT]: 'Короткое замыкание',
    [CardType.REMOTE_SHELL]: 'Удаленный шелл',
    [CardType.LONG_LINK]: 'Дальняя связь',
    [CardType.VOLCANIC_IMPLANT]: "Имплант 'Вулкан'",
    [CardType.GHOST_PROTOCOL]: "ПРОТОКОЛ 'ПРИЗРАК'",
    [CardType.SNIPER_SCOPE]: 'СНАЙПЕРСКИЙ МОДУЛЬ',
    [CardType.PROXY_SERVER]: 'ПРОКСИ-СЕРВЕР',
    [CardType.QUARANTINE]: 'КАРАНТИН',
    [CardType.LOGIC_BOMB]: 'ЛОГИЧЕСКАЯ БОМБА',
  } satisfies Record<CardType, string>,

  /** Описания карт для tooltip / модальных окон */
  CARD_DESCRIPTIONS: {
    [CardType.PING]: 'Атака на дистанции',
    [CardType.MISS]: 'Отмена попадания',
    [CardType.STIMULANT]: '+1 HP',
    [CardType.SERVER_ROOM]: 'Все +1 HP',
    [CardType.FLAK_TURRET]: 'Все получают урон',
    [CardType.DDOS]: 'Сбрось ПИНГ или получи урон',
    [CardType.DUEL]: 'Поединок до первого сброса ПИНГа',
    [CardType.VPN]: 'Украсть карту на дист. 1',
    [CardType.SOCIAL_ENGINEERING]: 'Заставить сбросить любую карту',
    [CardType.DATA_STREAM]: '+2 карты',
    [CardType.DEEP_BACKDOOR]: '+3 карты',
    [CardType.BLACK_MARKET]: 'Распределение карт',
    [CardType.PISTOL_EXE]: 'Базовое, дист. 1',
    [CardType.SHORT_CIRCUIT]: 'Дист. 2',
    [CardType.REMOTE_SHELL]: 'Дист. 3',
    [CardType.LONG_LINK]: 'Дист. 4',
    [CardType.VOLCANIC_IMPLANT]: 'Бесконечные ПИНГи на дист. 1',
    [CardType.GHOST_PROTOCOL]: '+1 к дистанции до тебя',
    [CardType.SNIPER_SCOPE]: '-1 к дистанции от тебя',
    [CardType.PROXY_SERVER]: 'Проверка на Черви при попадании',
    [CardType.QUARANTINE]: 'Пропуск хода, если не Черви',
    [CardType.LOGIC_BOMB]: 'Взрыв на Пики 2-9',
  } satisfies Record<CardType, string>,

  /** Названия персонажей (новые имена-отсылки) */
  CHARACTER_NAMES: {
    [CharacterId.NET_RUNNER]: 'Кевин «Сниффер»',
    [CharacterId.GLITCH_CODER]: 'Линус «Дебаг»',
    [CharacterId.CORP_LIQUIDATOR]: 'Рик «Стервятник»',
    [CharacterId.BURNER]: 'Блез «Оверклок»',
    [CharacterId.BLACK_HAT]: 'Эллиот «Бэкдор»',
    [CharacterId.AUTO_LOADER]: 'Джонни «Кэш»',
    [CharacterId.REAPER]: 'Ада «Патч»',
    [CharacterId.ROGUE_AI]: 'Алан «Инверт»',
    [CharacterId.SPAM_BOT]: 'Джимми «Флуд»',
    [CharacterId.PATIENT_ZERO]: 'Эдвард «Призрак»',
    [CharacterId.ZERO_COOL]: 'Джон «Вектор»',
    [CharacterId.NULL_ENTITY]: 'Лэйн «Прокси»',
    [CharacterId.CACHE_HIT]: 'Бьёрн «Сборщик»',
    [CharacterId.STREET_RAT]: 'Андерс «Сортировщик»',
  } satisfies Record<CharacterId, string>,

  /** Полные описания способностей персонажей (строго по GAME_RULES.md) */
  CHARACTER_DESCRIPTIONS: {
    [CharacterId.NET_RUNNER]:
      'В фазе набора берёт 1-ю карту либо из колоды, либо с руки любого игрока (вслепую). 2-ю карту всегда берёт из колоды.',
    [CharacterId.GLITCH_CODER]:
      'При любой проверке (Прокси-сервер, Карантин, Логическая бомба) тянет 2 карты и выбирает одну из них. Обе уходят в сброс.',
    [CharacterId.CORP_LIQUIDATOR]:
      'Когда любой соперник погибает, забирает себе в руку ВСЕ его карты (с руки и со стола).',
    [CharacterId.BURNER]:
      'Каждый раз, теряя 1 HP, немедленно берёт 1 карту из колоды.',
    [CharacterId.BLACK_HAT]:
      'Когда теряет HP от карты соперника, тянет 1 карту с его руки (вслепую) за каждую единицу урона. От Логической бомбы не срабатывает.',
    [CharacterId.AUTO_LOADER]:
      'Как только остаётся без карт на руке, немедленно берёт 1 карту из колоды.',
    [CharacterId.REAPER]:
      'Может в любой момент сбросить 2 карты с руки, чтобы восстановить 1 HP (не выше максимального HP).',
    [CharacterId.ROGUE_AI]:
      'Может играть ПИНГ! вместо ФАЙРВОЛЛа и наоборот (если играет ФАЙРВОЛЛ вместо ПИНГ!, лимит 1 выстрел за ход сохраняется).',
    [CharacterId.SPAM_BOT]:
      'Может играть неограниченное количество карт ПИНГ! в свой ход (даже без Импланта «Вулкан»).',
    [CharacterId.PATIENT_ZERO]:
      'Базовая дистанция до него всегда +1 (встроенный Протокол «Призрак»). Суммируется с картой Протокола «Призрак».',
    [CharacterId.ZERO_COOL]:
      'Базовая дистанция от него до всех игроков всегда -1 (встроенный Снайперский модуль). Суммируется с картой Снайперского модуля.',
    [CharacterId.NULL_ENTITY]:
      'Имеет встроенный Прокси-сервер (может делать проверку на Черви при любом попадании). Суммируется с картой Прокси-сервера (два шанса).',
    [CharacterId.CACHE_HIT]:
      'В фазе набора берёт 1-ю карту либо из колоды, либо верхнюю карту из сброса. 2-ю карту всегда берёт из колоды.',
    [CharacterId.STREET_RAT]:
      'В фазе набора берёт 3 карты с верха колоды, оставляет 2 себе, а 1 возвращает на верх колоды лицом вниз.',
  } satisfies Record<CharacterId, string>,

  /** Названия типов эффектов (для логов / отладки UI) */
  EFFECT_NAMES: {
    [CardEffect.DAMAGE]: 'Урон',
    [CardEffect.HEAL]: 'Лечение',
    [CardEffect.DRAW]: 'Взять карты',
    [CardEffect.DISCARD]: 'Сброс',
    [CardEffect.STEAL]: 'Кража',
    [CardEffect.CHECK]: 'Проверка',
    [CardEffect.SKIP_TURN]: 'Пропуск хода',
    [CardEffect.EXPLOSION]: 'Взрыв',
  } satisfies Record<CardEffect, string>,

  /** Фазы хода */
  TURN_PHASE_NAMES: {
    [TurnPhase.START]: 'Проверка',
    [TurnPhase.UPLOAD]: 'Набор',
    [TurnPhase.EXECUTE]: 'Розыгрыш',
    [TurnPhase.PURGE]: 'Сброс',
    [TurnPhase.MARKET]: 'Рынок',
  } satisfies Record<TurnPhase, string>,

  /** Статусы партии */
  GAME_PHASE_NAMES: {
    [GamePhase.LOBBY]: 'Лобби',
    [GamePhase.PLAYING]: 'Игра',
    [GamePhase.FINISHED]: 'Завершена',
  } satisfies Record<GamePhase, string>,

  /** Статусы комнаты */
  ROOM_STATUS_NAMES: {
    [RoomStatus.WAITING]: 'Ожидание',
    [RoomStatus.PLAYING]: 'Идёт игра',
  } satisfies Record<RoomStatus, string>,

  /** Общие строки UI (лобби и навигация — Спринт 1+) */
  UI: {
    APP_TITLE: 'Cyber-Bang',
    LOBBY_TITLE: 'Лобби',
    CREATE_ROOM: 'Создать комнату',
    JOIN_ROOM: 'Войти',
    LEAVE_ROOM: 'Выйти',
    ROOM_NAME: 'Название комнаты',
    NICKNAME: 'Никнейм',
    PLAYERS: 'Игроки',
    NO_ROOMS: 'Комнат пока нет — создай первую!',
    CONNECTING: 'Подключение к серверу…',
    CONNECTED: 'Подключено',
    DISCONNECTED: 'Соединение потеряно',
    ERROR: 'Ошибка',
    IN_ROOM: 'Вы в комнате',
    MAX_PLAYERS: 'Макс. игроков',
    STATUS: 'Статус',
    REFRESH: 'Обновить',
  },

  /** Сообщения об ошибках лобби (ключ = SocketErrorCode) */
  ERRORS: {
    [SocketErrorCode.ROOM_NOT_FOUND]: 'Комната не найдена',
    [SocketErrorCode.ROOM_FULL]: 'Комната заполнена',
    [SocketErrorCode.GAME_ALREADY_STARTED]: 'Игра уже началась',
    [SocketErrorCode.INVALID_NICKNAME]: 'Никнейм: от 2 до 20 символов',
    [SocketErrorCode.INVALID_ROOM_NAME]: 'Название комнаты: от 2 до 32 символов',
    [SocketErrorCode.INVALID_MAX_PLAYERS]: 'Игроков должно быть от 4 до 7',
    [SocketErrorCode.ALREADY_IN_ROOM]: 'Вы уже в комнате',
    [SocketErrorCode.NOT_IN_ROOM]: 'Вы не в комнате',
    [SocketErrorCode.NOT_HOST]: 'Только хост может начать игру',
    [SocketErrorCode.NOT_ENOUGH_PLAYERS]: 'Минимум 4 игрока для старта',
    [SocketErrorCode.INTERNAL_ERROR]: 'Внутренняя ошибка сервера',
    [SocketErrorCode.INVALID_ACTION]: 'Недопустимое действие',
    [SocketErrorCode.RECONNECT_FAILED]: 'Не удалось переподключиться к игре',
  } satisfies Record<SocketErrorCode, string>,
} as const;

export type Localization = typeof LOC;

export function getCardLocalized(cardType: CardType): LocalizedEntry {
  return {
    name: LOC.CARD_NAMES[cardType],
    description: LOC.CARD_DESCRIPTIONS[cardType],
  };
}

export function getCharacterLocalized(characterId: CharacterId): LocalizedEntry {
  return {
    name: LOC.CHARACTER_NAMES[characterId],
    description: LOC.CHARACTER_DESCRIPTIONS[characterId],
  };
}