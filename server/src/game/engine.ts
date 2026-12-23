// server/src/game/engine.ts
import crypto from 'node:crypto';
import { Server } from 'socket.io';
import {
  CardType,
  CharacterId,
  GameState,
  PlayerState,
  TurnPhase,
  GamePhase,
  RoleType,
  Suit,
  GAME_EVENTS,
  WEAPON_MAX_RANGE,
  CardInstance,
  PendingAttack,
  UseAbilityChoicePayload,
} from '@cyberbang/shared/types';
import { LOC } from '@cyberbang/shared/localization';

function shuffle<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function getPendingAttacksMap(game: GameState): Map<string, PendingAttack[]> {
  if (!game.pendingAttacks || !(game.pendingAttacks instanceof Map)) {
    game.pendingAttacks = new Map();
  }
  return game.pendingAttacks;
}

function getPendingSEMap(
  game: GameState
): Map<string, { sourceId: string; cardId: string; timestamp: number }> {
  if (!game.pendingSocialEngineering || !(game.pendingSocialEngineering instanceof Map)) {
    game.pendingSocialEngineering = new Map();
  }
  return game.pendingSocialEngineering;
}

function emitAbilityNotice(game: GameState, player: PlayerState, text: string, io?: Server) {
  if (!io || !player.characterId) return;
  io.to(`room:${game.roomId}`).emit('abilityTriggered', {
    playerId: player.id,
    characterId: player.characterId,
    characterName: LOC.CHARACTER_NAMES[player.characterId],
    message: `${LOC.CHARACTER_NAMES[player.characterId]} (${player.nickname}): ${text}`,
  });
}

/** Восстановление колоды из сброса */
export function refillDeck(game: GameState): void {
  if (game.deck.length === 0 && game.discardPile.length > 0) {
    game.deck = shuffle([...game.discardPile]);
    game.discardPile = [];
  }
}

/**
 * Триггер Джонни «Кэш» (AUTO_LOADER): при пустой руке немедленно берёт 1 карту.
 */
export function checkAutoLoader(game: GameState, player: PlayerState, io?: Server): void {
  if (
    game.phase !== GamePhase.PLAYING ||
    !player.isAlive ||
    player.isDying ||
    player.characterId !== CharacterId.AUTO_LOADER ||
    player.hand.length > 0
  ) {
    return;
  }

  refillDeck(game);
  if (game.deck.length > 0) {
    const drawn = game.deck.shift()!;
    player.hand.push(drawn);
    console.log(`[Engine] AUTO_LOADER ${player.nickname} взял карту при пустой руке`);
    emitAbilityNotice(game, player, 'рука пуста — взял 1 карту из колоды', io);
  }
}

/**
 * Постановка отложенной атаки + уведомление цели
 */
function queuePendingAttack(
  game: GameState,
  target: PlayerState,
  sourceId: string,
  requiredDefense: CardType,
  isMassive: boolean,
  cardType: CardType | undefined,
  io?: Server
) {
  const pendingAttacksMap = getPendingAttacksMap(game);
  if (!pendingAttacksMap.has(target.id)) pendingAttacksMap.set(target.id, []);
  pendingAttacksMap.get(target.id)!.push({
    amount: 1,
    sourceId,
    barrelChecked: true,
    requiredDefense,
  });

  if (io) {
    io.to(target.id).emit('incomingAttack', {
      damage: 1,
      sourceId,
      isMassive,
      cardType,
      requiredDefense,
    });

    setTimeout(() => resolvePendingAttack(game, target.id, io), 11000);
  }
}

/**
 * Проверка Прокси-сервера / Лэйн «Прокси» (NULL_ENTITY) против входящего попадания.
 * Возвращает:
 *  - 'BLOCKED': атака отменена (Черви)
 *  - 'PENDING_CHOICE': у Линуса «Дебаг» открыто окно выбора из 2 карт для Прокси
 *  - 'MISSED': проверка не сработала, нужна обычная защита Файрволлом
 */
function tryBarrelDefense(
  game: GameState,
  target: PlayerState,
  sourceId: string,
  isMassive: boolean,
  cardType: CardType | undefined,
  io?: Server
): 'BLOCKED' | 'PENDING_CHOICE' | 'MISSED' {
  const hasInnateProxy = target.characterId === CharacterId.NULL_ENTITY;
  const hasCardProxy = target.equipment.some((e) => e.type === CardType.PROXY_SERVER);

  const chances = (hasInnateProxy ? 1 : 0) + (hasCardProxy ? 1 : 0);
  if (chances === 0) return 'MISSED';

  // Если цель — Линус «Дебаг» (GLITCH_CODER) и у него карта Прокси-сервера (интерактивные 2 карты)
  if (target.characterId === CharacterId.GLITCH_CODER && io && !game.pendingAbility) {
    refillDeck(game);
    const c1 = game.deck.shift();
    refillDeck(game);
    const c2 = game.deck.shift();

    if (c1 && c2) {
      const abilityId = crypto.randomUUID();
      game.pendingAbility = {
        id: abilityId,
        type: 'CHECK_GLITCH_CODER',
        playerId: target.id,
        checkContext: 'PROXY',
        cards: [c1, c2],
        attackSourceId: sourceId,
        isMassive,
      };
      emitAbilityNotice(game, target, '2 карты на выбор для проверки Прокси-сервера', io);
      io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
        gameState: getSafeGameState(game),
      });

      setTimeout(() => {
        if (game.pendingAbility?.id === abilityId) {
          const preferred = c1.suit === Suit.HEARTS ? c1.id : c2.suit === Suit.HEARTS ? c2.id : c1.id;
          handleAbilityChoice(game, target.id, { abilityId, cardId: preferred }, io);
        }
      }, 12000);

      return 'PENDING_CHOICE';
    } else if (c1) {
      game.discardPile.push(c1);
      if (c1.suit === Suit.HEARTS) {
        io.to(`room:${game.roomId}`).emit('barrelDefenseSuccess', {
          playerId: target.id,
          playerNickname: target.nickname,
          cardSuit: c1.suit,
          card: c1,
          attackerId: sourceId,
        });
        return 'BLOCKED';
      }
      return 'MISSED';
    }
  }

  for (let i = 0; i < chances; i++) {
    refillDeck(game);
    const checkCard = game.deck.shift();
    if (!checkCard) break;

    game.discardPile.push(checkCard);

    if (checkCard.suit === Suit.HEARTS) {
      console.log(`[Engine] Прокси ${target.nickname} (попытка ${i + 1}) заблокировал атаку!`);
      if (io) {
        io.to(`room:${game.roomId}`).emit('barrelDefenseSuccess', {
          playerId: target.id,
          playerNickname: target.nickname,
          cardSuit: checkCard.suit,
          card: checkCard,
          attackerId: sourceId,
        });
      }
      return 'BLOCKED';
    }
  }

  return 'MISSED';
}

// ===========================================================================
// ЦИКЛ НАЧАЛА ХОДА: БОМБА -> КАРАНТИН -> ДОБОР (UPLOAD) -> EXECUTE
// ===========================================================================

export function startTurn(game: GameState, io?: Server): boolean {
  if (game.phase !== GamePhase.PLAYING || !game.currentTurnPlayerId) return false;

  const currentPlayer = game.players.find((p) => p.id === game.currentTurnPlayerId);
  if (!currentPlayer || !currentPlayer.isAlive) return false;

  game.turnPhase = TurnPhase.START;
  game.pausedTurnAfterBomb = false;

  if (io) {
    io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
  }

  // Шаг 1: LOGIC_BOMB
  const bombCard = currentPlayer.controlCards.find((c) => c.type === CardType.LOGIC_BOMB);
  if (bombCard) {
    // Линус «Дебаг» тянет 2 карты и выбирает одну
    if (currentPlayer.characterId === CharacterId.GLITCH_CODER && io) {
      refillDeck(game);
      const c1 = game.deck.shift();
      refillDeck(game);
      const c2 = game.deck.shift();

      if (c1 && c2) {
        const abilityId = crypto.randomUUID();
        game.pendingAbility = {
          id: abilityId,
          type: 'CHECK_GLITCH_CODER',
          playerId: currentPlayer.id,
          checkContext: 'BOMB',
          cards: [c1, c2],
          controlCardId: bombCard.id,
        };
        emitAbilityNotice(game, currentPlayer, 'выбирает 1 из 2 карт для проверки Бомбы', io);
        io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
          gameState: getSafeGameState(game),
        });

        setTimeout(() => {
          if (game.pendingAbility?.id === abilityId) {
            const c1Explodes = c1.suit === Suit.SPADES && (c1.rank || 0) >= 2 && (c1.rank || 0) <= 9;
            const preferred = c1Explodes ? c2.id : c1.id;
            handleAbilityChoice(game, currentPlayer.id, { abilityId, cardId: preferred }, io);
          }
        }, 20000);
        return false;
      }
      if (c1) game.deck.unshift(c1);
    }

    refillDeck(game);
    const checkCard = game.deck.shift();
    if (checkCard) {
      const keepRunning = applyBombCheckResult(game, currentPlayer, bombCard, checkCard, io);
      if (!keepRunning) return false;
    }
  }

  return continueAfterBombCheck(game, currentPlayer, io);
}

function applyBombCheckResult(
  game: GameState,
  currentPlayer: PlayerState,
  bombCard: CardInstance,
  checkCard: CardInstance,
  io?: Server
): boolean {
  game.discardPile.push(checkCard);

  const isSpade = checkCard.suit === Suit.SPADES;
  const rank = checkCard.rank || 0;
  const explodes = isSpade && rank >= 2 && rank <= 9;

  currentPlayer.controlCards = currentPlayer.controlCards.filter((c) => c.id !== bombCard.id);

  if (explodes) {
    console.log(`[Engine] Логическая бомба взорвалась на ${currentPlayer.nickname}!`);
    game.discardPile.push(bombCard);

    if (io) {
      io.to(`room:${game.roomId}`).emit('controlCheckResult', {
        card: checkCard,
        checkType: 'BOMB',
        result: 'EXPLOSION',
        playerId: currentPlayer.id,
        playerNickname: currentPlayer.nickname,
      });
      io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
        gameState: getSafeGameState(game),
      });
    }

    applyDamage(game, currentPlayer, 3, null, io);

    if (!currentPlayer.isAlive) {
      if (game.phase === GamePhase.PLAYING) {
        passTurnToNextAlive(game, io);
      }
      return false;
    }

    if (currentPlayer.isDying) {
      game.pausedTurnAfterBomb = true;
      return false;
    }
  } else {
    console.log(`[Engine] Логическая бомба не взорвалась. Передаём соседу.`);
    const currentIndex = game.players.findIndex((p) => p.id === currentPlayer.id);
    let nextIndex = (currentIndex + 1) % game.players.length;
    let attempts = 0;

    while (
      (nextIndex === currentIndex || !game.players[nextIndex].isAlive) &&
      attempts < game.players.length
    ) {
      nextIndex = (nextIndex + 1) % game.players.length;
      attempts++;
    }

    if (attempts < game.players.length) {
      game.players[nextIndex].controlCards.push(bombCard);
    } else {
      game.discardPile.push(bombCard);
    }

    if (io) {
      io.to(`room:${game.roomId}`).emit('controlCheckResult', {
        card: checkCard,
        checkType: 'BOMB',
        result: 'DEFUSED',
        playerId: currentPlayer.id,
        playerNickname: currentPlayer.nickname,
      });
      io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
        gameState: getSafeGameState(game),
      });
    }
  }

  return game.phase === GamePhase.PLAYING;
}

function continueAfterBombCheck(game: GameState, currentPlayer: PlayerState, io?: Server): boolean {
  if (game.phase !== GamePhase.PLAYING || !currentPlayer.isAlive) return false;

  // Шаг 2: QUARANTINE
  const jailCard = currentPlayer.controlCards.find((c) => c.type === CardType.QUARANTINE);
  if (jailCard) {
    if (currentPlayer.characterId === CharacterId.GLITCH_CODER && io) {
      refillDeck(game);
      const c1 = game.deck.shift();
      refillDeck(game);
      const c2 = game.deck.shift();

      if (c1 && c2) {
        const abilityId = crypto.randomUUID();
        game.pendingAbility = {
          id: abilityId,
          type: 'CHECK_GLITCH_CODER',
          playerId: currentPlayer.id,
          checkContext: 'QUARANTINE',
          cards: [c1, c2],
          controlCardId: jailCard.id,
        };
        emitAbilityNotice(game, currentPlayer, 'выбирает 1 из 2 карт для проверки Карантина', io);
        io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
          gameState: getSafeGameState(game),
        });

        setTimeout(() => {
          if (game.pendingAbility?.id === abilityId) {
            const preferred = c1.suit === Suit.HEARTS ? c1.id : c2.suit === Suit.HEARTS ? c2.id : c1.id;
            handleAbilityChoice(game, currentPlayer.id, { abilityId, cardId: preferred }, io);
          }
        }, 20000);
        return false;
      }
      if (c1) game.deck.unshift(c1);
    }

    refillDeck(game);
    const checkCard = game.deck.shift();
    if (checkCard) {
      const freed = applyQuarantineCheckResult(game, currentPlayer, jailCard, checkCard, io);
      if (!freed) return false;
    } else {
      currentPlayer.controlCards = currentPlayer.controlCards.filter((c) => c.id !== jailCard.id);
      game.discardPile.push(jailCard);
    }
  }

  return beginUploadPhase(game, currentPlayer, io);
}

function applyQuarantineCheckResult(
  game: GameState,
  currentPlayer: PlayerState,
  jailCard: CardInstance,
  checkCard: CardInstance,
  io?: Server
): boolean {
  game.discardPile.push(checkCard);
  currentPlayer.controlCards = currentPlayer.controlCards.filter((c) => c.id !== jailCard.id);
  game.discardPile.push(jailCard);

  const freed = checkCard.suit === Suit.HEARTS;

  if (io) {
    io.to(`room:${game.roomId}`).emit('controlCheckResult', {
      card: checkCard,
      checkType: 'QUARANTINE',
      result: freed ? 'FREE' : 'JAIL',
      playerId: currentPlayer.id,
      playerNickname: currentPlayer.nickname,
    });
    io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
  }

  if (!freed) {
    console.log(`[Engine] ${currentPlayer.nickname} пропускает ход в Карантине.`);
    passTurnToNextAlive(game, io);
    return false;
  }

  console.log(`[Engine] ${currentPlayer.nickname} вышел из Карантина (Черви)!`);
  return true;
}

function beginUploadPhase(game: GameState, currentPlayer: PlayerState, io?: Server): boolean {
  if (game.phase !== GamePhase.PLAYING || !currentPlayer.isAlive) return false;

  game.turnPhase = TurnPhase.UPLOAD;

  // 1) Кевин «Сниффер» (NET_RUNNER) — выбор: 1-я карта из руки соперника или из колоды
  if (currentPlayer.characterId === CharacterId.NET_RUNNER && io) {
    const hasTargetWithCards = game.players.some(
      (p) => p.id !== currentPlayer.id && p.isAlive && p.hand.length > 0
    );
    if (hasTargetWithCards) {
      const abilityId = crypto.randomUUID();
      game.pendingAbility = {
        id: abilityId,
        type: 'UPLOAD_NET_RUNNER',
        playerId: currentPlayer.id,
      };
      io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
        gameState: getSafeGameState(game),
      });
      setTimeout(() => {
        if (game.pendingAbility?.id === abilityId) {
          handleAbilityChoice(game, currentPlayer.id, { abilityId, source: 'deck' }, io);
        }
      }, 20000);
      return false;
    }
  }

  // 2) Бьёрн «Сборщик» (CACHE_HIT) — выбор: 1-я карта со сброса или из колоды
  if (currentPlayer.characterId === CharacterId.CACHE_HIT && game.discardPile.length > 0 && io) {
    const topDiscardCard = game.discardPile[game.discardPile.length - 1];
    const abilityId = crypto.randomUUID();
    game.pendingAbility = {
      id: abilityId,
      type: 'UPLOAD_CACHE_HIT',
      playerId: currentPlayer.id,
      topDiscardCard,
    };
    io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
    setTimeout(() => {
      if (game.pendingAbility?.id === abilityId) {
        handleAbilityChoice(game, currentPlayer.id, { abilityId, source: 'deck' }, io);
      }
    }, 20000);
    return false;
  }

  // 3) Андерс «Сортировщик» (STREET_RAT) — тянет 3, 2 оставляет, 1 возвращает на верх колоды
  if (currentPlayer.characterId === CharacterId.STREET_RAT && io) {
    const drawn3: CardInstance[] = [];
    for (let i = 0; i < 3; i++) {
      refillDeck(game);
      if (game.deck.length > 0) drawn3.push(game.deck.shift()!);
    }
    if (drawn3.length === 3) {
      const abilityId = crypto.randomUUID();
      game.pendingAbility = {
        id: abilityId,
        type: 'UPLOAD_STREET_RAT',
        playerId: currentPlayer.id,
        cards: drawn3,
      };
      io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
        gameState: getSafeGameState(game),
      });
      setTimeout(() => {
        if (game.pendingAbility?.id === abilityId) {
          handleAbilityChoice(game, currentPlayer.id, { abilityId, cardId: drawn3[2].id }, io);
        }
      }, 20000);
      return false;
    }
    // Если в игре осталось < 3 карт всего — просто отдаём что есть
    currentPlayer.hand.push(...drawn3);
    return enterExecutePhase(game, currentPlayer, io);
  }

  // Стандартный добор 2 карт
  for (let i = 0; i < 2; i++) {
    refillDeck(game);
    if (game.deck.length > 0) {
      currentPlayer.hand.push(game.deck.shift()!);
    }
  }

  return enterExecutePhase(game, currentPlayer, io);
}

function enterExecutePhase(game: GameState, currentPlayer: PlayerState, io?: Server): boolean {
  game.turnPhase = TurnPhase.EXECUTE;
  currentPlayer.pingsPlayedThisTurn = 0;

  if (io) {
    io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
  }
  return true;
}

// ===========================================================================
// ОБРАБОТЧИКИ ИНТЕРАКТИВНЫХ СПОСОБНОСТЕЙ (UPLOAD, CHECK, REAPER)
// ===========================================================================

export function handleAbilityChoice(
  game: GameState,
  playerId: string,
  payload: UseAbilityChoicePayload,
  io?: Server
): { success: boolean; message?: string } {
  const pending = game.pendingAbility;
  if (!pending || pending.id !== payload.abilityId || pending.playerId !== playerId) {
    return { success: false, message: 'Нет активного выбора способности' };
  }

  const player = game.players.find((p) => p.id === playerId && p.isAlive);
  if (!player) {
    game.pendingAbility = null;
    return { success: false, message: 'Игрок не активен' };
  }

  // 1) Кевин «Сниффер» (UPLOAD)
  if (pending.type === 'UPLOAD_NET_RUNNER') {
    if (payload.source === 'player' && payload.targetPlayerId) {
      const target = game.players.find(
        (p) => p.id === payload.targetPlayerId && p.id !== player.id && p.isAlive && p.hand.length > 0
      );
      if (!target) {
        return { success: false, message: 'У выбранного игрока нет карт в руке' };
      }
      const stolen = target.hand.splice(Math.floor(Math.random() * target.hand.length), 1)[0];
      player.hand.push(stolen);
      emitAbilityNotice(game, player, `вытянул 1-ю карту из руки ${target.nickname}`, io);
      checkAutoLoader(game, target, io);
    } else {
      refillDeck(game);
      if (game.deck.length > 0) player.hand.push(game.deck.shift()!);
    }

    // 2-я карта всегда из колоды
    refillDeck(game);
    if (game.deck.length > 0) player.hand.push(game.deck.shift()!);

    game.pendingAbility = null;
    enterExecutePhase(game, player, io);
    return { success: true };
  }

  // 2) Бьёрн «Сборщик» (UPLOAD)
  if (pending.type === 'UPLOAD_CACHE_HIT') {
    if (payload.source === 'discard' && game.discardPile.length > 0) {
      const taken = game.discardPile.pop()!;
      player.hand.push(taken);
      emitAbilityNotice(game, player, 'забрал верхнюю карту из сброса', io);
    } else {
      refillDeck(game);
      if (game.deck.length > 0) player.hand.push(game.deck.shift()!);
    }

    // 2-я карта всегда из колоды
    refillDeck(game);
    if (game.deck.length > 0) player.hand.push(game.deck.shift()!);

    game.pendingAbility = null;
    enterExecutePhase(game, player, io);
    return { success: true };
  }

  // 3) Андерс «Сортировщик» (UPLOAD)
  if (pending.type === 'UPLOAD_STREET_RAT') {
    const returnIdx = pending.cards.findIndex((c) => c.id === payload.cardId);
    if (returnIdx === -1) {
      return { success: false, message: 'Выберите карту для возврата на верх колоды' };
    }
    const [returned] = pending.cards.splice(returnIdx, 1);
    game.deck.unshift(returned);
    player.hand.push(...pending.cards);
    emitAbilityNotice(game, player, 'взял 2 лучшие карты и вернул 1 на верх колоды', io);

    game.pendingAbility = null;
    enterExecutePhase(game, player, io);
    return { success: true };
  }

  // 4) Линус «Дебаг» (CHECK: Бомба / Карантин / Прокси)
  if (pending.type === 'CHECK_GLITCH_CODER') {
    const chosenIdx = pending.cards.findIndex((c) => c.id === payload.cardId);
    if (chosenIdx === -1) {
      return { success: false, message: 'Выберите карту проверки' };
    }
    const chosenCard = pending.cards[chosenIdx];
    const otherCard = pending.cards[chosenIdx === 0 ? 1 : 0];

    // Обе карты уходят в сброс (выбранная кладётся в apply... или отдельно)
    game.discardPile.push(otherCard);
    game.pendingAbility = null;

    if (pending.checkContext === 'BOMB') {
      const bombCard = player.controlCards.find((c) => c.id === pending.controlCardId);
      if (bombCard) {
        const keepRunning = applyBombCheckResult(game, player, bombCard, chosenCard, io);
        if (!keepRunning) return { success: true };
      } else {
        game.discardPile.push(chosenCard);
      }
      continueAfterBombCheck(game, player, io);
      return { success: true };
    }

    if (pending.checkContext === 'QUARANTINE') {
      const jailCard = player.controlCards.find((c) => c.id === pending.controlCardId);
      if (jailCard) {
        const freed = applyQuarantineCheckResult(game, player, jailCard, chosenCard, io);
        if (!freed) return { success: true };
      } else {
        game.discardPile.push(chosenCard);
      }
      beginUploadPhase(game, player, io);
      return { success: true };
    }

    if (pending.checkContext === 'PROXY') {
      game.discardPile.push(chosenCard);
      if (chosenCard.suit === Suit.HEARTS) {
        if (io) {
          io.to(`room:${game.roomId}`).emit('barrelDefenseSuccess', {
            playerId: player.id,
            playerNickname: player.nickname,
            cardSuit: chosenCard.suit,
            card: chosenCard,
            attackerId: pending.attackSourceId,
          });
        }
      } else {
        queuePendingAttack(
          game,
          player,
          pending.attackSourceId || '',
          CardType.MISS,
          Boolean(pending.isMassive),
          pending.isMassive ? CardType.FLAK_TURRET : CardType.PING,
          io
        );
      }
      if (io) {
        io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
          gameState: getSafeGameState(game),
        });
      }
      return { success: true };
    }
  }

  return { success: false, message: 'Неизвестная способность' };
}

/**
 * Ада «Патч» (REAPER): сброс 2 карт с руки ради +1 HP
 */
export function handleReaperHeal(
  game: GameState,
  playerId: string,
  cardIds: [string, string],
  io?: Server
): { success: boolean; message?: string } {
  if (game.phase !== GamePhase.PLAYING) {
    return { success: false, message: 'Партия завершена' };
  }
  const player = game.players.find((p) => p.id === playerId && p.isAlive);
  if (!player) return { success: false, message: 'Игрок не найден' };
  if (player.characterId !== CharacterId.REAPER) {
    return { success: false, message: 'Эта способность доступна только Аде «Патч»' };
  }
  if (!Array.isArray(cardIds) || cardIds.length !== 2 || cardIds[0] === cardIds[1]) {
    return { success: false, message: 'Выберите 2 разные карты' };
  }
  if (player.currentHp >= player.maxHp && !player.isDying) {
    return { success: false, message: 'Здоровье уже максимальное' };
  }

  const hasBoth = cardIds.every((id) => player.hand.some((c) => c.id === id));
  if (!hasBoth) {
    return { success: false, message: 'Выбранные карты не найдены в руке' };
  }

  for (const id of cardIds) {
    const idx = player.hand.findIndex((c) => c.id === id);
    if (idx !== -1) {
      const [removed] = player.hand.splice(idx, 1);
      game.discardPile.push(removed);
    }
  }

  const wasDying = Boolean(player.isDying);
  if (wasDying) {
    player.currentHp = 1;
    player.isDying = false;

    if (player.pendingDamageReward) {
      const { amount, sourceId } = player.pendingDamageReward;
      player.pendingDamageReward = undefined;
      triggerDamageReaction(game, player, amount, sourceId, io);
    }

    emitAbilityNotice(game, player, 'сбросила 2 карты и спаслась от гибели (+1 HP)', io);
    checkAutoLoader(game, player, io);

    if (game.pausedTurnAfterBomb && game.currentTurnPlayerId === player.id) {
      game.pausedTurnAfterBomb = false;
      continueAfterBombCheck(game, player, io);
      return { success: true };
    }
  } else {
    player.currentHp = Math.min(player.maxHp, player.currentHp + 1);
    emitAbilityNotice(game, player, 'сбросила 2 карты и восстановила 1 HP', io);
    checkAutoLoader(game, player, io);
  }

  if (io) {
    io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
  }
  return { success: true };
}

/** Завершение хода */
/** Завершение хода */
export function endTurn(
  game: GameState,
  io?: Server
): { success: boolean; message?: string } {
  if (game.phase !== GamePhase.PLAYING || !game.currentTurnPlayerId) {
    return { success: false, message: 'Партия не активна' };
  }
  if (game.isDuelActive) {
    return { success: false, message: 'Дождитесь завершения Кибер-дуэли' };
  }
  if (game.turnPhase === TurnPhase.MARKET) {
    return { success: false, message: 'Дождитесь завершения Чёрного рынка' };
  }
  if (game.pendingAbility) {
    return { success: false, message: 'Дождитесь выбора способности персонажа' };
  }
  if (game.players.some((p) => p.isDying)) {
    return { success: false, message: 'Дождитесь реакции игрока в критическом состоянии' };
  }

  const pendingAttacksMap = getPendingAttacksMap(game);
  const hasPendingAttacks = Array.from(pendingAttacksMap.values()).some((list) => list.length > 0);
  if (hasPendingAttacks) {
    return { success: false, message: 'Дождитесь завершения защиты от атаки' };
  }

  const pendingSEMap = getPendingSEMap(game);
  if (pendingSEMap.size > 0) {
    return { success: false, message: 'Дождитесь завершения Социальной инженерии' };
  }

  const currentPlayer = game.players.find((p) => p.id === game.currentTurnPlayerId);
  if (currentPlayer && currentPlayer.isAlive) {
    while (currentPlayer.hand.length > currentPlayer.currentHp) {
      const discarded = currentPlayer.hand.pop();
      if (discarded) game.discardPile.push(discarded);
    }
    checkAutoLoader(game, currentPlayer, io);
  }

  passTurnToNextAlive(game, io);
  return { success: true };
}

export function passTurnToNextAlive(game: GameState, io?: Server): void {
  if (game.phase !== GamePhase.PLAYING) return;

  const currentIndex = game.players.findIndex((p) => p.id === game.currentTurnPlayerId);
  let nextIndex = (currentIndex + 1) % game.players.length;
  let attempts = 0;

  while (!game.players[nextIndex].isAlive && attempts < game.players.length) {
    nextIndex = (nextIndex + 1) % game.players.length;
    attempts++;
  }

  if (attempts >= game.players.length) {
    game.phase = GamePhase.FINISHED;
    return;
  }

  game.currentTurnPlayerId = game.players[nextIndex].id;
  game.turnNumber++;
  game.turnPhase = null;

  startTurn(game, io);
}

/** Общий исполнитель атаки ПИНГ (и для обычного PING, и для MISS у Алана «Инверта») */
function executePingAttack(
  game: GameState,
  player: PlayerState,
  cardIndex: number,
  card: CardInstance,
  targetId?: string,
  io?: Server
): { success: boolean; message?: string } {
  if (game.currentTurnPlayerId !== player.id || game.turnPhase !== TurnPhase.EXECUTE) {
    return { success: false, message: 'Атаковать можно только в свой ход' };
  }

  let maxPings = 1;
  const hasVolcanic = player.equipment.some((e) => e.type === CardType.VOLCANIC_IMPLANT);
  if (hasVolcanic || player.characterId === CharacterId.SPAM_BOT) {
    maxPings = 999;
  }

  if (player.pingsPlayedThisTurn >= maxPings) {
    return { success: false, message: 'Лимит ПИНГов исчерпан' };
  }

  if (!targetId) return { success: false, message: 'Укажите цель для атаки' };

  const target = game.players.find((p) => p.id === targetId);
  if (!target || !target.isAlive) return { success: false, message: 'Цель неактивна' };
  if (target.id === player.id) return { success: false, message: 'Нельзя стрелять в себя' };

  const effectiveDistance = getEffectiveDistance(game.players, player.id, targetId);
  let maxRange = 1;
  const weapon = player.equipment.find((e) =>
    [
      CardType.SHORT_CIRCUIT,
      CardType.REMOTE_SHELL,
      CardType.LONG_LINK,
      CardType.VOLCANIC_IMPLANT,
    ].includes(e.type)
  );
  if (weapon && WEAPON_MAX_RANGE[weapon.type]) {
    maxRange = WEAPON_MAX_RANGE[weapon.type]!;
  }

  if (effectiveDistance > maxRange) {
    return {
      success: false,
      message: `Цель слишком далеко (дистанция ${effectiveDistance}, оружие бьет на ${maxRange})`,
    };
  }

  player.hand.splice(cardIndex, 1);
  game.discardPile.push(card);
  player.pingsPlayedThisTurn++;
  checkAutoLoader(game, player, io);

  const barrelStatus = tryBarrelDefense(game, target, player.id, false, CardType.PING, io);
  if (barrelStatus === 'BLOCKED') {
    return { success: true, message: 'Атака заблокирована Прокси-сервером!' };
  }
  if (barrelStatus === 'PENDING_CHOICE') {
    return { success: true };
  }

  queuePendingAttack(game, target, player.id, CardType.MISS, false, CardType.PING, io);
  return { success: true };
}

/**
 * Валидация и применение действия игрока
 */
export function playCard(
  game: GameState,
  playerId: string,
  cardId: string,
  targetId?: string,
  io?: Server
): { success: boolean; message?: string } {
  if (game.phase !== GamePhase.PLAYING) {
    return { success: false, message: 'Партия уже завершена' };
  }

  const player = game.players.find((p) => p.id === playerId);
  if (!player || !player.isAlive) return { success: false, message: 'Игрок не активен' };

  if (game.pendingAbility && game.pendingAbility.playerId === playerId) {
    return { success: false, message: 'Сначала завершите выбор способности' };
  }

  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) return { success: false, message: 'Карты нет на руке' };

  const card = player.hand[cardIndex];
  const pendingAttacksMap = getPendingAttacksMap(game);
  const isAlanInvert = player.characterId === CharacterId.ROGUE_AI;

  if (game.isDuelActive && card.type !== CardType.STIMULANT) {
    return { success: false, message: 'Дождитесь завершения Кибер-дуэли' };
  }

  // --- Логика PING! (Защита от DDoS / у Алана и от MISS / или выстрел) ---
  if (card.type === CardType.PING) {
    const myPending = pendingAttacksMap.get(playerId);
    if (myPending && myPending.length > 0 && !targetId) {
      const defIdx = myPending.findIndex(
        (a) =>
          a.requiredDefense === CardType.PING ||
          (isAlanInvert && (!a.requiredDefense || a.requiredDefense === CardType.MISS))
      );
      if (defIdx !== -1) {
        myPending.splice(defIdx, 1);
        if (myPending.length === 0) pendingAttacksMap.delete(playerId);

        player.hand.splice(cardIndex, 1);
        game.discardPile.push(card);
        checkAutoLoader(game, player, io);

        if (io) {
          io.to(`room:${game.roomId}`).emit('defenseSuccess', {
            playerId,
            cardType: CardType.PING,
          });
        }
        return { success: true };
      }
    }

    return executePingAttack(game, player, cardIndex, card, targetId, io);
  }

  // --- MISS! (Файрволл — защита / у Алана «Инверта» ещё и как ПИНГ в атаку или от DDoS) ---
  if (card.type === CardType.MISS) {
    if (isAlanInvert && targetId) {
      return executePingAttack(game, player, cardIndex, card, targetId, io);
    }

    const pendingAttacks = pendingAttacksMap.get(playerId);
    if (!pendingAttacks || pendingAttacks.length === 0) {
      return { success: false, message: 'Нет активной атаки для отмены' };
    }

    const missIdx = pendingAttacks.findIndex(
      (a) =>
        !a.requiredDefense ||
        a.requiredDefense === CardType.MISS ||
        (isAlanInvert && a.requiredDefense === CardType.PING)
    );
    if (missIdx === -1) {
      return { success: false, message: 'От этой атаки нельзя защититься Файрволлом' };
    }

    pendingAttacks.splice(missIdx, 1);
    if (pendingAttacks.length === 0) {
      pendingAttacksMap.delete(playerId);
    }

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);

    if (io) {
      io.to(`room:${game.roomId}`).emit('defenseSuccess', {
        playerId,
        cardType: CardType.MISS,
      });
    }
    return { success: true };
  }

  // --- SERVER_ROOM ---
  if (card.type === CardType.SERVER_ROOM) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Серверную комнату можно играть только в свой ход' };
    }

    game.players.forEach((p) => {
      if (p.isAlive && p.currentHp < p.maxHp) {
        p.currentHp += 1;
      }
    });

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);
    return { success: true };
  }

  // --- FLAK_TURRET (Зенитка + проверка Прокси-сервера / Лэйн) ---
  if (card.type === CardType.FLAK_TURRET) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Массовые карты можно играть только в свой ход' };
    }

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);

    game.players.forEach((target) => {
      if (target.id !== playerId && target.isAlive) {
        const barrelStatus = tryBarrelDefense(
          game,
          target,
          playerId,
          true,
          CardType.FLAK_TURRET,
          io
        );
        if (barrelStatus === 'BLOCKED' || barrelStatus === 'PENDING_CHOICE') {
          return;
        }
        queuePendingAttack(game, target, playerId, CardType.MISS, true, CardType.FLAK_TURRET, io);
      }
    });

    return { success: true };
  }

  // --- DDOS ---
  if (card.type === CardType.DDOS) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Массовые карты можно играть только в свой ход' };
    }

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);

    game.players.forEach((target) => {
      if (target.id !== playerId && target.isAlive) {
        queuePendingAttack(game, target, playerId, CardType.PING, true, CardType.DDOS, io);
      }
    });

    return { success: true };
  }

  // --- DUEL ---
  if (card.type === CardType.DUEL) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Дуэль можно начать только в свой ход' };
    }
    if (!targetId) return { success: false, message: 'Укажите цель для дуэли' };

    const target = game.players.find((p) => p.id === targetId);
    if (!target || !target.isAlive) return { success: false, message: 'Цель неактивна' };
    if (target.id === playerId) return { success: false, message: 'Нельзя вызвать на дуэль себя' };

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);

    console.log(`[Engine] ${player.nickname} вызвал ${target.nickname} на Кибер-дуэль!`);
    resolveDuel(game, player.id, target.id, io);
    return { success: true };
  }

  // --- DATA_STREAM ---
  if (card.type === CardType.DATA_STREAM) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Карту можно играть только в свой ход' };
    }
    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    for (let i = 0; i < 2; i++) {
      refillDeck(game);
      if (game.deck.length > 0) player.hand.push(game.deck.shift()!);
    }
    return { success: true };
  }

  // --- DEEP_BACKDOOR ---
  if (card.type === CardType.DEEP_BACKDOOR) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Карту можно играть только в свой ход' };
    }
    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    for (let i = 0; i < 3; i++) {
      refillDeck(game);
      if (game.deck.length > 0) player.hand.push(game.deck.shift()!);
    }
    return { success: true };
  }

  // --- BLACK_MARKET ---
  if (card.type === CardType.BLACK_MARKET) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Чёрный рынок можно открыть только в свой ход' };
    }

    const alivePlayers = game.players.filter((p) => p.isAlive);
    const marketCards: CardInstance[] = [];
    for (let i = 0; i < alivePlayers.length; i++) {
      refillDeck(game);
      if (game.deck.length > 0) {
        marketCards.push(game.deck.shift()!);
      }
    }

    if (marketCards.length === 0) {
      return { success: false, message: 'В колоде нет карт для рынка' };
    }

    const initiatorIndex = alivePlayers.findIndex((p) => p.id === playerId);
    game.marketCards = marketCards;
    game.marketPickerIndex = initiatorIndex;
    game.marketInitiatorId = playerId;
    game.turnPhase = TurnPhase.MARKET;

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);
    return { success: true };
  }

  // --- VPN ---
  if (card.type === CardType.VPN) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Эту карту можно играть только в свой ход' };
    }
    if (!targetId) return { success: false, message: 'Укажите цель для VPN' };
    const target = game.players.find((p) => p.id === targetId);
    if (!target || !target.isAlive) return { success: false, message: 'Цель неактивна' };

    const dist = getEffectiveDistance(game.players, playerId, targetId);
    if (dist > 1) {
      return { success: false, message: `VPN работает только на дистанции 1 (текущая: ${dist})` };
    }

    const stealable: Array<{ loc: 'hand' | 'equipment' | 'control'; id: string }> = [
      ...target.hand.map((c) => ({ loc: 'hand' as const, id: c.id })),
      ...target.equipment.map((c) => ({ loc: 'equipment' as const, id: c.id })),
      ...target.controlCards.map((c) => ({ loc: 'control' as const, id: c.id })),
    ];

    if (stealable.length === 0) {
      return { success: false, message: 'У цели нет карт для кражи' };
    }

    const picked = stealable[Math.floor(Math.random() * stealable.length)];
    let stolenCard: CardInstance | undefined;
    if (picked.loc === 'hand') {
      const idx = target.hand.findIndex((c) => c.id === picked.id);
      if (idx !== -1) stolenCard = target.hand.splice(idx, 1)[0];
    } else if (picked.loc === 'equipment') {
      const idx = target.equipment.findIndex((c) => c.id === picked.id);
      if (idx !== -1) stolenCard = target.equipment.splice(idx, 1)[0];
    } else {
      const idx = target.controlCards.findIndex((c) => c.id === picked.id);
      if (idx !== -1) stolenCard = target.controlCards.splice(idx, 1)[0];
    }

    if (stolenCard) {
      player.hand.push(stolenCard);
    }

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, target, io);
    return { success: true };
  }

  // --- SOCIAL_ENGINEERING ---
  if (card.type === CardType.SOCIAL_ENGINEERING) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Использовать можно только в свой ход' };
    }
    if (!targetId) return { success: false, message: 'Укажите цель' };

    const target = game.players.find((p) => p.id === targetId);
    if (!target || !target.isAlive) return { success: false, message: 'Цель неактивна' };

    const hasCards =
      target.hand.length > 0 ||
      target.equipment.length > 0 ||
      target.controlCards.length > 0;

    if (!hasCards) {
      return { success: false, message: 'У цели нет карт для сброса' };
    }

    const pendingSE = getPendingSEMap(game);
    pendingSE.set(targetId, {
      sourceId: playerId,
      cardId: card.id,
      timestamp: Date.now(),
    });

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);
    checkAutoLoader(game, player, io);

    if (io) {
      io.to(targetId).emit('socialEngineeringRequest', {
        sourceId: playerId,
        timeout: 15000,
      });
    }

    setTimeout(() => {
      resolveSocialEngineering(game, targetId, io);
    }, 15000);

    return { success: true };
  }

  // --- STIMULANT ---
  if (card.type === CardType.STIMULANT) {
    const aliveCount = game.players.filter((p) => p.isAlive).length;
    if (aliveCount <= 2) {
      return { success: false, message: 'Стимулянт не восстанавливает здоровье при 2 игроках' };
    }

    const isCritical = Boolean(player.isDying) || player.currentHp <= 0;
    const isMyTurn = game.currentTurnPlayerId === playerId && game.turnPhase === TurnPhase.EXECUTE;

    if (!isMyTurn && !isCritical) {
      return { success: false, message: 'Стимулянт можно играть только в свой ход или при смерти' };
    }

    player.hand.splice(cardIndex, 1);
    game.discardPile.push(card);

    if (isCritical) {
      player.currentHp = 1;
      player.isDying = false;

      if (player.pendingDamageReward) {
        const { amount, sourceId } = player.pendingDamageReward;
        player.pendingDamageReward = undefined;
        triggerDamageReaction(game, player, amount, sourceId, io);
      }

      if (game.pausedTurnAfterBomb && game.currentTurnPlayerId === player.id) {
        game.pausedTurnAfterBomb = false;
        continueAfterBombCheck(game, player, io);
      }
    } else {
      if (player.currentHp >= player.maxHp) {
        // Возвращаем карту обратно, если HP уже максимум
        player.hand.splice(cardIndex, 0, game.discardPile.pop()!);
        return { success: false, message: 'Здоровье уже максимальное' };
      }
      player.currentHp += 1;
    }

    checkAutoLoader(game, player, io);
    return { success: true };
  }

  // --- ПОСТОЯННЫЕ КАРТЫ ---
  const isPermanent = [
    CardType.SHORT_CIRCUIT,
    CardType.REMOTE_SHELL,
    CardType.LONG_LINK,
    CardType.VOLCANIC_IMPLANT,
    CardType.GHOST_PROTOCOL,
    CardType.SNIPER_SCOPE,
    CardType.PROXY_SERVER,
  ].includes(card.type);

  if (isPermanent) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Постоянные карты можно играть только в свой ход' };
    }

    const isWeapon = [
      CardType.SHORT_CIRCUIT,
      CardType.REMOTE_SHELL,
      CardType.LONG_LINK,
      CardType.VOLCANIC_IMPLANT,
    ].includes(card.type);

    if (isWeapon) {
      const currentWeaponIndex = player.equipment.findIndex((e) =>
        [
          CardType.SHORT_CIRCUIT,
          CardType.REMOTE_SHELL,
          CardType.LONG_LINK,
          CardType.VOLCANIC_IMPLANT,
        ].includes(e.type)
      );
      if (currentWeaponIndex !== -1) {
        const oldWeapon = player.equipment.splice(currentWeaponIndex, 1)[0];
        game.discardPile.push(oldWeapon);
      }
    }

    if (card.type === CardType.GHOST_PROTOCOL && player.equipment.some((e) => e.type === CardType.GHOST_PROTOCOL)) {
      return { success: false, message: 'Протокол «Призрак» уже установлен' };
    }
    if (card.type === CardType.SNIPER_SCOPE && player.equipment.some((e) => e.type === CardType.SNIPER_SCOPE)) {
      return { success: false, message: 'Снайперский модуль уже установлен' };
    }
    if (card.type === CardType.PROXY_SERVER && player.equipment.some((e) => e.type === CardType.PROXY_SERVER)) {
      return { success: false, message: 'Прокси-сервер уже установлен' };
    }

    player.hand.splice(cardIndex, 1);
    player.equipment.push(card);
    checkAutoLoader(game, player, io);
    return { success: true };
  }

  // --- КАРТЫ КОНТРОЛЯ ---
  if (card.type === CardType.LOGIC_BOMB) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Карту контроля можно играть только в свой ход' };
    }
    if (player.controlCards.some((c) => c.type === CardType.LOGIC_BOMB)) {
      return { success: false, message: 'Логическая бомба уже установлена перед вами' };
    }
    player.hand.splice(cardIndex, 1);
    player.controlCards.push(card);
    checkAutoLoader(game, player, io);
    return { success: true };
  }

  if (card.type === CardType.QUARANTINE) {
    if (game.currentTurnPlayerId !== playerId || game.turnPhase !== TurnPhase.EXECUTE) {
      return { success: false, message: 'Карантин можно играть только в свой ход' };
    }
    if (!targetId) return { success: false, message: 'Выберите цель для Карантина' };
    const target = game.players.find((p) => p.id === targetId && p.isAlive);
    if (!target) return { success: false, message: 'Цель не найдена' };
    if (target.id === playerId) return { success: false, message: 'Нельзя посадить в карантин себя' };
    if (target.role === RoleType.ADMIN) return { success: false, message: 'Администратора нельзя изолировать в карантин' };
    if (target.controlCards.some((c) => c.type === CardType.QUARANTINE)) {
      return { success: false, message: 'Игрок уже находится в карантине' };
    }

    player.hand.splice(cardIndex, 1);
    target.controlCards.push(card);
    checkAutoLoader(game, player, io);
    return { success: true };
  }

  return { success: false, message: 'Неподдерживаемая карта для этого действия' };
}

/**
 * Триггеры Блез «Оверклок» (BURNER) и Эллиот «Бэкдор» (BLACK_HAT) при потере HP
 */
function triggerDamageReaction(
  game: GameState,
  target: PlayerState,
  amount: number,
  sourceId: string | null,
  io?: Server
) {
  if (!target.isAlive) return;

  if (target.characterId === CharacterId.BURNER) {
    for (let i = 0; i < amount; i++) {
      refillDeck(game);
      if (game.deck.length > 0) target.hand.push(game.deck.shift()!);
    }
    emitAbilityNotice(game, target, `получил ${amount} карт(ы) за потерю HP`, io);
  }

  if (target.characterId === CharacterId.BLACK_HAT && sourceId && sourceId !== target.id) {
    const attacker = game.players.find((p) => p.id === sourceId && p.isAlive);
    if (attacker && attacker.hand.length > 0) {
      let stolenCount = 0;
      for (let i = 0; i < amount && attacker.hand.length > 0; i++) {
        const stolen = attacker.hand.splice(Math.floor(Math.random() * attacker.hand.length), 1)[0];
        target.hand.push(stolen);
        stolenCount++;
      }
      if (stolenCount > 0) {
        emitAbilityNotice(game, target, `украл ${stolenCount} карт(ы) у ${attacker.nickname}`, io);
        checkAutoLoader(game, attacker, io);
      }
    }
  }
}

/** Нанесение урона */
export function applyDamage(
  game: GameState,
  target: PlayerState,
  amount: number,
  sourceId: string | null,
  io?: Server
) {
  target.currentHp -= amount;

  if (target.currentHp <= 0 && io && !target.isDying) {
    target.isDying = true;
    target.pendingDamageReward = { amount, sourceId };

    io.to(target.id).emit('criticalDamage', {
      currentHp: target.currentHp,
      sourceId,
    });

    setTimeout(() => {
      if (target.isDying && target.currentHp <= 0 && target.isAlive) {
        target.isDying = false;
        target.pendingDamageReward = undefined;
        handleDeath(game, target, sourceId, io);
        if (io) {
          io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
            gameState: getSafeGameState(game),
          });
        }
      }
    }, 8000);
    return;
  }

  if (target.currentHp <= 0 && !target.isDying) {
    handleDeath(game, target, sourceId, io);
    return;
  }

  // Если игрок выжил — сразу срабатывают реакции Блеза / Эллиота
  if (target.currentHp > 0 && target.isAlive) {
    triggerDamageReaction(game, target, amount, sourceId, io);
  }
}

/** Обработка смерти игрока, наград, штрафов и Рик «Стервятника» (CORP_LIQUIDATOR) */
function handleDeath(game: GameState, victim: PlayerState, killerId: string | null, io?: Server) {
  victim.isAlive = false;
  victim.isDying = false;
  victim.isRoleRevealed = true;
  victim.pendingDamageReward = undefined;

  if (game.pendingAbility?.playerId === victim.id) {
    game.pendingAbility = null;
  }

  // Рик «Стервятник» (CORP_LIQUIDATOR): забирает ВСЕ карты погибшего себе в руку
  const vulture = game.players.find(
    (p) => p.isAlive && p.id !== victim.id && p.characterId === CharacterId.CORP_LIQUIDATOR
  );

  if (vulture) {
    const loot = [...victim.hand, ...victim.equipment, ...victim.controlCards];
    if (loot.length > 0) {
      vulture.hand.push(...loot);
      emitAbilityNotice(game, vulture, `забрал ${loot.length} карт погибшего ${victim.nickname}`, io);
    }
  } else {
    victim.hand.forEach((c) => game.discardPile.push(c));
    victim.equipment.forEach((c) => game.discardPile.push(c));
    victim.controlCards.forEach((c) => game.discardPile.push(c));
  }

  victim.hand = [];
  victim.equipment = [];
  victim.controlCards = [];

  getPendingAttacksMap(game).delete(victim.id);
  getPendingSEMap(game).delete(victim.id);

  if (killerId) {
    const killer = game.players.find((p) => p.id === killerId);
    if (killer && killer.isAlive) {
      if (victim.role === RoleType.HACKER) {
        console.log(`[Engine] ${killer.nickname} убил Хакера и получает 3 карты!`);
        for (let i = 0; i < 3; i++) {
          refillDeck(game);
          if (game.deck.length > 0) killer.hand.push(game.deck.shift()!);
        }
      }

      if (killer.role === RoleType.ADMIN && victim.role === RoleType.DEPUTY) {
        console.log(`[Engine] Админ убил своего Агента! Штраф: сброс всех карт.`);
        killer.hand.forEach((c) => game.discardPile.push(c));
        killer.hand = [];
        killer.equipment.forEach((c) => game.discardPile.push(c));
        killer.equipment = [];
        checkAutoLoader(game, killer, io);
      }
    }
  }

  checkWinCondition(game);

  if (io) {
    io.to(`room:${game.roomId}`).emit('playerDied', {
      playerId: victim.id,
      role: victim.role,
    });
  }

  if (game.phase === GamePhase.PLAYING && game.currentTurnPlayerId === victim.id) {
    game.pausedTurnAfterBomb = false;
    passTurnToNextAlive(game, io);
  }
}

function checkWinCondition(game: GameState) {
  const alivePlayers = game.players.filter((p) => p.isAlive);
  const adminAlive = alivePlayers.some((p) => p.role === RoleType.ADMIN);
  const hackersAlive = alivePlayers.some((p) => p.role === RoleType.HACKER);
  const cyberpunkAlive = alivePlayers.some((p) => p.role === RoleType.CYBERPUNK);

  if (!adminAlive) {
    if (alivePlayers.length === 1 && cyberpunkAlive) {
      game.winnerRoles = [RoleType.CYBERPUNK];
      game.phase = GamePhase.FINISHED;
    } else {
      game.winnerRoles = [RoleType.HACKER];
      game.phase = GamePhase.FINISHED;
    }
  } else if (!hackersAlive && !cyberpunkAlive) {
    game.winnerRoles = [RoleType.ADMIN, RoleType.DEPUTY];
    game.phase = GamePhase.FINISHED;
  }
}

function resolvePendingAttack(game: GameState, targetId: string, io?: Server) {
  const pendingMap = getPendingAttacksMap(game);
  const attacks = pendingMap.get(targetId);
  if (!attacks || attacks.length === 0) return;

  const attack = attacks.shift();
  if (!attack || !io) return;

  const target = game.players.find((p) => p.id === targetId);
  if (!target || !target.isAlive) {
    if (attacks.length === 0) pendingMap.delete(targetId);
    return;
  }

  applyDamage(game, target, attack.amount, attack.sourceId, io);
  if (attacks.length === 0) pendingMap.delete(targetId);

  io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
    gameState: getSafeGameState(game),
  });
}

function resolveSocialEngineering(game: GameState, targetId: string, io?: Server) {
  const pendingSE = getPendingSEMap(game);
  const pending = pendingSE.get(targetId);
  if (!pending) return;

  const target = game.players.find((p) => p.id === targetId);
  if (!target || !target.isAlive) {
    pendingSE.delete(targetId);
    if (io) io.to(targetId).emit('socialEngineeringResolved', { timedOut: true });
    return;
  }

  const allCards = [
    ...target.hand.map((c) => ({ card: c, location: 'hand' as const })),
    ...target.equipment.map((c) => ({ card: c, location: 'equipment' as const })),
    ...target.controlCards.map((c) => ({ card: c, location: 'control' as const })),
  ];

  if (allCards.length > 0) {
    const randomChoice = allCards[Math.floor(Math.random() * allCards.length)];
    discardCardFromLocation(game, target, randomChoice.location, randomChoice.card.id);
    checkAutoLoader(game, target, io);
  }

  pendingSE.delete(targetId);

  if (io) {
    io.to(targetId).emit('socialEngineeringResolved', { timedOut: true });
    io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
  }
}

function discardCardFromLocation(
  game: GameState,
  player: PlayerState,
  location: 'hand' | 'equipment' | 'control',
  cardId: string
) {
  let card: CardInstance | undefined;
  if (location === 'hand') {
    const idx = player.hand.findIndex((c) => c.id === cardId);
    if (idx !== -1) card = player.hand.splice(idx, 1)[0];
  } else if (location === 'equipment') {
    const idx = player.equipment.findIndex((c) => c.id === cardId);
    if (idx !== -1) card = player.equipment.splice(idx, 1)[0];
  } else if (location === 'control') {
    const idx = player.controlCards.findIndex((c) => c.id === cardId);
    if (idx !== -1) card = player.controlCards.splice(idx, 1)[0];
  }

  if (card) {
    game.discardPile.push(card);
  }
}

/** Расчет дистанции (включая Эдварда «Призрака» +1 и Джона «Вектора» -1) */
export function getEffectiveDistance(
  players: PlayerState[],
  fromId: string,
  toId: string
): number {
  if (fromId === toId) return 0;

  const alivePlayers = players
    .filter((p) => p.isAlive)
    .sort((a, b) => a.seatIndex - b.seatIndex);

  const fromIndex = alivePlayers.findIndex((p) => p.id === fromId);
  const toIndex = alivePlayers.findIndex((p) => p.id === toId);
  if (fromIndex === -1 || toIndex === -1) return 999;

  const totalAlive = alivePlayers.length;
  const clockwise = (toIndex - fromIndex + totalAlive) % totalAlive;
  const counterClockwise = (fromIndex - toIndex + totalAlive) % totalAlive;
  let dist = Math.min(clockwise, counterClockwise);

  const attacker = players.find((p) => p.id === fromId);
  const target = players.find((p) => p.id === toId);

  if (target?.equipment.some((e) => e.type === CardType.GHOST_PROTOCOL)) {
    dist += 1;
  }
  if (target?.characterId === CharacterId.PATIENT_ZERO) {
    dist += 1;
  }

  if (attacker?.equipment.some((e) => e.type === CardType.SNIPER_SCOPE)) {
    dist = Math.max(1, dist - 1);
  }
  if (attacker?.characterId === CharacterId.ZERO_COOL) {
    dist = Math.max(1, dist - 1);
  }

  return dist;
}

export function getSafeGameState(game: GameState) {
  const pendingAttacksObj =
    game.pendingAttacks instanceof Map
      ? Object.fromEntries(game.pendingAttacks)
      : game.pendingAttacks || {};

  const pendingSEObj =
    game.pendingSocialEngineering instanceof Map
      ? Object.fromEntries(game.pendingSocialEngineering)
      : game.pendingSocialEngineering || {};

  return {
    ...game,
    deckCount: game.deck.length,
    pendingAttacks: pendingAttacksObj,
    pendingSocialEngineering: pendingSEObj,
  };
}

export function endMarketPhase(game: GameState, io?: Server, roomId?: string) {
  console.log('[Engine] Чёрный рынок закрыт');

  game.marketCards = [];
  game.marketPickerIndex = undefined;

  const initiator = game.players.find((p) => p.id === game.marketInitiatorId);
  game.marketInitiatorId = undefined;

  if (initiator && initiator.isAlive) {
    game.currentTurnPlayerId = initiator.id;
    game.turnPhase = TurnPhase.EXECUTE;
  } else {
    passTurnToNextAlive(game, io);
    return;
  }

  if (io && roomId) {
    io.to(`room:${roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
      gameState: getSafeGameState(game),
    });
  }
}

function resolveDuel(
  game: GameState,
  initiatorId: string,
  targetId: string,
  io?: Server
) {
  const initiator = game.players.find((p) => p.id === initiatorId);
  const target = game.players.find((p) => p.id === targetId);

  if (!initiator || !target || !initiator.isAlive || !target.isAlive) return;

  game.isDuelActive = true;

  let currentAttacker = initiator;
  let currentDefender = target;
  let step = 0;
  const MAX_STEPS = 20;

  function finalizeDuel() {
    game.isDuelActive = false;
    if (io) {
      io.to(`room:${game.roomId}`).emit(GAME_EVENTS.GAME_STATE_UPDATE, {
        gameState: getSafeGameState(game),
      });
    }
  }

  function nextDuelStep() {
    step++;
    if (step > MAX_STEPS) {
      applyDamage(game, currentAttacker, 1, initiatorId, io);
      finalizeDuel();
      return;
    }

    if (!currentAttacker.isAlive || !currentDefender.isAlive) {
      finalizeDuel();
      return;
    }

    let shotIndex = currentAttacker.hand.findIndex((c) => c.type === CardType.PING);
    if (shotIndex === -1 && currentAttacker.characterId === CharacterId.ROGUE_AI) {
      shotIndex = currentAttacker.hand.findIndex((c) => c.type === CardType.MISS);
    }

    if (shotIndex !== -1) {
      const shotCard = currentAttacker.hand.splice(shotIndex, 1)[0];
      game.discardPile.push(shotCard);
      checkAutoLoader(game, currentAttacker, io);

      if (io) {
        io.to(`room:${game.roomId}`).emit('duelShot', {
          attackerId: currentAttacker.id,
          defenderId: currentDefender.id,
          step,
        });
      }

      [currentAttacker, currentDefender] = [currentDefender, currentAttacker];
      setTimeout(nextDuelStep, 1200);
    } else {
      if (io) {
        io.to(`room:${game.roomId}`).emit('duelEnd', {
          loserId: currentAttacker.id,
          winnerId: currentDefender.id,
          initiatorId,
        });
      }

      setTimeout(() => {
        applyDamage(game, currentAttacker, 1, initiatorId, io);
        finalizeDuel();
      }, 800);
    }
  }

  nextDuelStep();
}