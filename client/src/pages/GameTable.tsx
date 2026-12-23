// client/src/pages/GameTable.tsx
import React, { useState, useEffect, useRef } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { useLobbyStore } from '@/store/lobbyStore';
import { useSocket } from '@/hooks/useSocket';
import { LOC } from '@cyberbang/shared/localization';
import {
  GamePhase,
  TurnPhase,
  CardType,
  CharacterId,
  WEAPON_MAX_RANGE,
  Suit,
  CardRank,
  GAME_EVENTS,
  UseAbilityChoicePayload,
} from '@cyberbang/shared/types';
import { motion, AnimatePresence } from 'framer-motion';
import { DefenseModal } from '@/components/game/DefenseModal';
import { CriticalDamageModal } from '@/components/game/CriticalDamageModal';
import { RulebookModal } from '@/components/game/RulebookModal';
import { CyberTooltip } from '@/components/game/CyberTooltip';
import { SocialEngineeringModal } from '@/components/game/SocialEngineeringModal';
import { AbilityModal } from '@/components/game/AbilityModal';

function getRankSymbol(rank?: CardRank): string {
  if (!rank) return '';
  if (rank === 11) return 'J';
  if (rank === 12) return 'Q';
  if (rank === 13) return 'K';
  if (rank === 14) return 'A';
  return rank.toString();
}

function getSuitSymbol(suit?: Suit | string): string {
  if (!suit) return '';
  const s = String(suit).toUpperCase();
  if (s === 'HEARTS' || s === '♥') return '♥';
  if (s === 'DIAMONDS' || s === '♦') return '♦';
  if (s === 'CLUBS' || s === '♣') return '♣';
  if (s === 'SPADES' || s === '♠') return '♠';
  return '';
}

function getSuitColor(suit?: Suit | string): string {
  if (!suit) return '#000000';
  const s = String(suit).toUpperCase();
  if (s === 'HEARTS' || s === 'DIAMONDS' || s === '♥' || s === '♦') {
    return '#ff0000';
  }
  return '#000000';
}

export function GameTable() {
  const gameState = useGameStore((s) => s.gameState);
  const mySocketId = useLobbyStore((s) => s.socketId);
  const { endTurn, playCard, socket } = useSocket();

  const [defenseConfig, setDefenseConfig] = useState<{
    show: boolean;
    requiredCardType?: CardType;
  }>({ show: false });

  const [showCriticalModal, setShowCriticalModal] = useState(false);
  const [showRulebook, setShowRulebook] = useState(false);
  const [isReaperOpen, setIsReaperOpen] = useState(false);
  const [seRequest, setSeRequest] = useState<{ show: boolean; sourceId: string } | null>(null);
  const [tableNotice, setTableNotice] = useState<string | null>(null);

  const [activeCheck, setActiveCheck] = useState<{
    card: any;
    checkType: 'BOMB' | 'QUARANTINE';
    result: 'EXPLOSION' | 'DEFUSED' | 'FREE' | 'JAIL';
  } | null>(null);

  const [activeDuel, setActiveDuel] = useState<{
    attackerId: string;
    defenderId: string;
    isEnding: boolean;
    loserId?: string;
  } | null>(null);

  const checkTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = (text: string, durationMs = 4000) => {
    setTableNotice(text);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setTableNotice(null);
    }, durationMs);
  };

  useEffect(() => {
    if (!socket) return;

    const handleIncomingAttack = (data: { requiredDefense?: CardType }) => {
      setDefenseConfig({ show: true, requiredCardType: data.requiredDefense });
    };

    const handleBarrelDefense = (data: { playerId: string; playerNickname?: string }) => {
      const name = data.playerNickname || 'Игрок';
      showNotice(`🌐 Прокси-сервер спас ${name} (Черви ♥)!`);
    };

    const handleAbilityTriggered = (data: { message: string }) => {
      showNotice(`⚡ ${data.message}`, 4500);
    };

    const handleControlCheckResult = (data: {
      card: any;
      checkType: 'BOMB' | 'QUARANTINE';
      result: 'EXPLOSION' | 'DEFUSED' | 'FREE' | 'JAIL';
    }) => {
      setActiveCheck({
        card: data.card,
        checkType: data.checkType,
        result: data.result,
      });

      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      checkTimerRef.current = setTimeout(() => {
        setActiveCheck(null);
        checkTimerRef.current = null;
      }, 10000);
    };

    const handleCriticalDamage = () => setShowCriticalModal(true);

    const handleSocialEngineeringRequest = (data: { sourceId: string }) => {
      setSeRequest({ show: true, sourceId: data.sourceId });
    };

    const handleSocialEngineeringResolved = () => {
      setSeRequest(null);
    };

    const handleDuelShot = (data: { attackerId: string; defenderId: string }) => {
      setActiveDuel({
        attackerId: data.attackerId,
        defenderId: data.defenderId,
        isEnding: false,
      });

      setTimeout(() => {
        setActiveDuel((prev) => (prev ? { ...prev, attackerId: '', defenderId: '' } : null));
      }, 1000);
    };

    const handleDuelEnd = (data: { loserId: string; winnerId: string; initiatorId: string }) => {
      setActiveDuel({
        attackerId: data.winnerId,
        defenderId: data.loserId,
        isEnding: true,
        loserId: data.loserId,
      });

      setTimeout(() => {
        setActiveDuel(null);
      }, 2000);
    };

    socket.on('criticalDamage', handleCriticalDamage);
    socket.on('incomingAttack', handleIncomingAttack);
    socket.on('barrelDefenseSuccess', handleBarrelDefense);
    socket.on('abilityTriggered', handleAbilityTriggered);
    socket.on('controlCheckResult', handleControlCheckResult);
    socket.on('socialEngineeringRequest', handleSocialEngineeringRequest);
    socket.on('socialEngineeringResolved', handleSocialEngineeringResolved);
    socket.on('duelShot', handleDuelShot);
    socket.on('duelEnd', handleDuelEnd);

    return () => {
      socket.off('incomingAttack', handleIncomingAttack);
      socket.off('barrelDefenseSuccess', handleBarrelDefense);
      socket.off('abilityTriggered', handleAbilityTriggered);
      socket.off('controlCheckResult', handleControlCheckResult);
      socket.off('criticalDamage', handleCriticalDamage);
      socket.off('socialEngineeringRequest', handleSocialEngineeringRequest);
      socket.off('socialEngineeringResolved', handleSocialEngineeringResolved);
      socket.off('duelShot', handleDuelShot);
      socket.off('duelEnd', handleDuelEnd);

      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [socket]);

  useEffect(() => {
    if (!gameState || !mySocketId) return;
    const pendingSE = gameState.pendingSocialEngineering as
      | Record<string, { sourceId: string }>
      | undefined;
    const entry = pendingSE?.[mySocketId];

    if (entry) {
      setSeRequest((prev) =>
        prev?.show && prev.sourceId === entry.sourceId
          ? prev
          : { show: true, sourceId: entry.sourceId }
      );
    } else {
      setSeRequest(null);
    }
  }, [gameState?.pendingSocialEngineering, mySocketId]);

  if (!gameState || gameState.phase !== GamePhase.PLAYING) return null;

  const currentPlayer = gameState.players.find((p) => p.id === mySocketId);
  const activePlayer = gameState.players.find((p) => p.id === gameState.currentTurnPlayerId);

  const isMyTurn = currentPlayer?.id === gameState.currentTurnPlayerId;
  const phaseName = gameState.turnPhase ? LOC.TURN_PHASE_NAMES[gameState.turnPhase] : '';
  const hasPendingAbility = Boolean(gameState.pendingAbility);
  const canPlayCards =
    isMyTurn &&
    gameState.turnPhase === TurnPhase.EXECUTE &&
    !gameState.isDuelActive &&
    !hasPendingAbility;
  const isMarketPhase = gameState.turnPhase === TurnPhase.MARKET;

  const canUseReaperHeal =
    Boolean(currentPlayer) &&
    currentPlayer!.isAlive &&
    currentPlayer!.characterId === CharacterId.REAPER &&
    currentPlayer!.hand.length >= 2 &&
    (currentPlayer!.currentHp < currentPlayer!.maxHp || Boolean(currentPlayer!.isDying));

  const getPlayerPosition = (index: number, total: number) => {
    const angleStep = (2 * Math.PI) / total;
    const startAngle = Math.PI / 2;
    const mySeatIndex = gameState.players.findIndex((p) => p.id === mySocketId);
    const relativeIndex = (index - mySeatIndex + total) % total;
    const angle = startAngle + relativeIndex * angleStep;
    const radiusX = 42;
    const radiusY = 38;
    return {
      x: 50 + radiusX * Math.cos(angle),
      y: 50 + radiusY * Math.sin(angle),
    };
  };

  // Для Алана «Инверта» карта MISS (Файрволл) может бросаться в соперника как атака
  const isTargetedCard = (cardType: CardType): boolean => {
    const baseTargeted = [
      CardType.PING,
      CardType.DUEL,
      CardType.SOCIAL_ENGINEERING,
      CardType.VPN,
      CardType.QUARANTINE,
    ];
    if (currentPlayer?.characterId === CharacterId.ROGUE_AI) {
      baseTargeted.push(CardType.MISS);
    }
    return baseTargeted.includes(cardType);
  };

  const handleDragStart = (e: React.DragEvent, cardId: string, cardType: CardType) => {
    const payload = `${cardId}::${cardType}`;
    e.dataTransfer.setData('text/plain', payload);
    e.dataTransfer.effectAllowed = 'move';
  };

  const parseDragData = (data: string) => {
    if (!data) return null;
    const parts = data.split('::');
    if (parts.length === 2) {
      return { cardId: parts[0], cardType: parts[1] as CardType };
    }
    return null;
  };

  const handleDropOnPlayer = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();

    const rawData = e.dataTransfer.getData('text/plain');
    const data = parseDragData(rawData);

    if (data && isTargetedCard(data.cardType)) {
      playCard(data.cardId, targetId);
    }
  };

  const handleDropOnTable = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const rawData = e.dataTransfer.getData('text/plain');
    const data = parseDragData(rawData);

    if (data && !isTargetedCard(data.cardType)) {
      playCard(data.cardId);
    }
  };

  const lastDiscardedCard =
    gameState.discardPile.length > 0
      ? gameState.discardPile[gameState.discardPile.length - 1]
      : null;

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white flex flex-col overflow-hidden relative">
      {/* ШАПКА */}
      <header className="absolute top-0 left-0 w-full p-4 z-20 flex justify-between items-center pointer-events-none">
        <h1 className="text-2xl font-orbitron text-cyber-purple pointer-events-auto">
          {LOC.UI.APP_TITLE}
        </h1>
        <div className="flex gap-4 items-center pointer-events-auto">
          <button
            type="button"
            onClick={() => setShowRulebook(true)}
            className="w-8 h-8 rounded-full bg-cyan-950/90 hover:bg-cyan-900 border border-cyan-500/70 flex items-center justify-center text-cyan-300 font-black text-sm transition-all hover:scale-110 hover:shadow-[0_0_12px_rgba(6,182,212,0.6)] cursor-pointer shadow-md"
            title="Правила игры (Справочник)"
          >
            ?
          </button>

          <span className="text-sm text-gray-400">Ход:</span>
          <span className={`font-bold ${isMyTurn ? 'text-green-400' : 'text-orange-400'}`}>
            {activePlayer?.nickname || '...'}
          </span>
          {isMyTurn && (
            <span className="px-2 py-1 bg-cyber-purple/20 rounded text-xs border border-cyber-purple">
              {phaseName}
            </span>
          )}
        </div>
      </header>

      {/* Уведомление о событиях способностей / Прокси-сервера */}
      <AnimatePresence>
        {tableNotice && (
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-cyan-950/95 border border-cyan-400 text-cyan-200 text-xs font-bold shadow-[0_0_20px_rgba(6,182,212,0.5)] pointer-events-none"
          >
            {tableNotice}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ИГРОВОЕ ПОЛЕ */}
      <main
        className="flex-1 relative flex items-center justify-center w-full max-w-6xl mx-auto aspect-video mt-16"
        style={{ transform: 'scale(0.9)', transformOrigin: 'center center' }}
      >
        <div className="absolute inset-0 w-full h-full pointer-events-none">
          {gameState.players.map((player, index) => {
            const pos = getPlayerPosition(index, gameState.players.length);
            const isMe = player.id === mySocketId;
            const isActive = player.id === gameState.currentTurnPlayerId;
            const isValidTarget = canPlayCards && player.isAlive && !isMe;

            return (
              <div
                key={player.id}
                onDragOver={(e) => {
                  if (canPlayCards && player.isAlive && !isMe) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }
                }}
                onDrop={(e) => handleDropOnPlayer(e, player.id)}
                className={`absolute transform -translate-x-1/2 -translate-y-1/2 transition-all duration-500 pointer-events-auto
                  ${isActive ? 'z-30 scale-110' : 'z-10'}
                  ${isValidTarget ? 'cursor-crosshair hover:scale-115 hover:border-cyber-purple/50' : ''}
                `}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              >
                <div
                  className={`relative p-3 rounded-lg border backdrop-blur-md min-w-[140px] select-none shadow-lg
                    ${!player.isAlive ? 'opacity-50 grayscale border-red-900/50' : ''}
                    ${isMe ? 'border-green-500 shadow-[0_0_15px_rgba(34,197,94,0.3)]' : 'border-gray-700'}
                    ${isActive ? 'border-cyber-purple shadow-[0_0_20px_rgba(176,38,255,0.5)]' : ''}
                  `}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`font-bold text-sm truncate ${isMe ? 'text-green-400' : 'text-white'}`}>
                      {player.nickname} {isMe && '(Вы)'}
                    </span>
                    <CyberTooltip characterId={player.characterId}>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-900/40 text-blue-200 border border-blue-700/50 cursor-help hover:border-cyan-400 whitespace-nowrap">
                        {LOC.CHARACTER_NAMES[player.characterId!]}
                      </span>
                    </CyberTooltip>
                  </div>

                  {(player.isRoleRevealed || isMe) && player.role && (
                    <div className="mb-2">
                      <span
                        className={`text-[9px] px-1 py-0.5 rounded uppercase tracking-wider ${
                          isMe
                            ? 'bg-gray-800 text-gray-300'
                            : 'bg-yellow-900/40 text-yellow-200 border border-yellow-700/50'
                        }`}
                      >
                        {LOC.ROLE_NAMES[player.role]}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-gray-500">HP:</span>
                    <div className="flex gap-0.5">
                      {Array.from({ length: player.maxHp }).map((_, i) => (
                        <div
                          key={i}
                          className={`w-1.5 h-2.5 rounded-sm ${i < player.currentHp ? 'bg-red-500' : 'bg-gray-800'}`}
                        />
                      ))}
                    </div>
                    <span className="ml-auto text-[10px] font-mono text-gray-400">
                      {player.currentHp}/{player.maxHp}
                    </span>
                  </div>

                  {isActive && player.isAlive && (
                    <div className="absolute -top-1.5 -right-1.5 w-3 h-3 bg-cyber-purple rounded-full animate-pulse shadow-[0_0_8px_rgba(176,38,255,0.8)]" />
                  )}

                  {!player.isAlive && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/60 rounded backdrop-blur-[1px]">
                      <span className="text-red-600 font-black text-lg tracking-widest rotate-[-12deg] border-2 border-red-600 px-2 py-0.5 rounded">
                        МЕРТВ
                      </span>
                    </div>
                  )}

                  {/* ЭКИПИРОВКА */}
                  {player.equipment && player.equipment.length > 0 && (
                    <div className="flex gap-1 mt-2 justify-center min-w-[140px]">
                      {player.equipment.map((eqCard) => {
                        let bgClass = 'bg-gray-800 border-gray-600 text-gray-300';
                        let icon = '';
                        let rangeLabel = '';

                        if (
                          [
                            CardType.SHORT_CIRCUIT,
                            CardType.REMOTE_SHELL,
                            CardType.LONG_LINK,
                            CardType.VOLCANIC_IMPLANT,
                          ].includes(eqCard.type)
                        ) {
                          bgClass =
                            'bg-orange-900/60 border-orange-500 text-orange-200 shadow-[0_0_8px_rgba(249,115,22,0.4)]';
                          rangeLabel = WEAPON_MAX_RANGE[eqCard.type]?.toString() || '';
                          icon =
                            eqCard.type === CardType.REMOTE_SHELL
                              ? '🔫'
                              : eqCard.type === CardType.LONG_LINK
                              ? '⚡'
                              : eqCard.type === CardType.VOLCANIC_IMPLANT
                              ? '🔥'
                              : '🔫';
                        } else if (eqCard.type === CardType.GHOST_PROTOCOL) {
                          bgClass =
                            'bg-blue-900/60 border-blue-500 text-blue-200 shadow-[0_0_8px_rgba(59,130,246,0.4)]';
                          icon = '🛡️';
                        } else if (eqCard.type === CardType.SNIPER_SCOPE) {
                          bgClass =
                            'bg-purple-900/60 border-purple-500 text-purple-200 shadow-[0_0_8px_rgba(168,85,247,0.4)]';
                          icon = '🎯';
                        } else if (eqCard.type === CardType.PROXY_SERVER) {
                          bgClass =
                            'bg-gray-700/60 border-gray-400 text-gray-200 shadow-[0_0_8px_rgba(156,163,175,0.4)]';
                          icon = '🌐';
                        }

                        return (
                          <CyberTooltip key={eqCard.id} cardType={eqCard.type}>
                            <motion.div
                              initial={{ scale: 0, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                              className={`relative w-8 h-10 rounded border flex flex-col items-center justify-center text-[7px] font-bold leading-tight cursor-help hover:brightness-125 ${bgClass}`}
                            >
                              <span className="text-base">{icon}</span>
                              {rangeLabel && (
                                <span className="absolute -top-1 -right-1 w-3 h-3 bg-black border border-orange-500 rounded-full flex items-center justify-center text-[6px] text-white">
                                  {rangeLabel}
                                </span>
                              )}
                            </motion.div>
                          </CyberTooltip>
                        );
                      })}
                    </div>
                  )}

                  {/* КАРТЫ КОНТРОЛЯ */}
                  {player.controlCards && player.controlCards.length > 0 && (
                    <div className="flex gap-1 mt-2 justify-center min-w-[140px]">
                      {player.controlCards.map((controlCard) => {
                        let bgClass =
                          'bg-red-900/60 border-red-500 text-red-200 shadow-[0_0_8px_rgba(239,68,68,0.4)]';
                        let icon = '';

                        if (controlCard.type === CardType.LOGIC_BOMB) {
                          icon = '💣';
                        } else if (controlCard.type === CardType.QUARANTINE) {
                          bgClass =
                            'bg-yellow-900/60 border-yellow-500 text-yellow-200 shadow-[0_0_8px_rgba(234,179,8,0.4)]';
                          icon = '🔒';
                        }

                        return (
                          <CyberTooltip key={controlCard.id} cardType={controlCard.type}>
                            <motion.div
                              initial={{ scale: 0, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                              className={`relative w-8 h-10 rounded border flex flex-col items-center justify-center text-[7px] font-bold leading-tight cursor-help hover:brightness-125 ${bgClass}`}
                            >
                              <span className="text-base">{icon}</span>
                            </motion.div>
                          </CyberTooltip>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* СТОЛ - ЦЕНТРАЛЬНАЯ ОБЛАСТЬ */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-auto z-0">
          <div className="relative w-[60%] h-[60%] flex items-center justify-center">
            {/* Колода */}
            <div className="absolute left-0 top-1/2 -translate-y-1/2 flex flex-col items-center gap-2 pointer-events-none">
              <div className="w-20 h-28 bg-gray-900/50 border-2 border-cyber-purple/50 rounded-lg flex items-center justify-center relative overflow-hidden shadow-[0_0_15px_rgba(176,38,255,0.2)]">
                <div className="absolute inset-0 bg-cyber-purple/10 flex flex-col items-center justify-center p-2">
                  <span className="text-xs text-cyber-purple/60 font-mono tracking-widest uppercase">
                    CYBER
                  </span>
                  <span className="text-xs text-cyber-purple font-mono font-bold tracking-widest uppercase">
                    DECK
                  </span>
                </div>
                <div className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-cyber-purple border border-cyber-purple/30">
                  {gameState.deckCount ?? gameState.deck?.length ?? 0}
                </div>
              </div>
              <span className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">
                Колода
              </span>
            </div>

            {/* Зона Проверки */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-2 pointer-events-none z-30">
              <AnimatePresence mode="wait">
                {activeCheck && (
                  <motion.div
                    key={activeCheck.card.id}
                    initial={{ y: -30, opacity: 0, scale: 0.8, rotateY: 90 }}
                    animate={{ y: 0, opacity: 1, scale: 1, rotateY: 0 }}
                    exit={{ y: 20, opacity: 0, scale: 0.5 }}
                    transition={{ type: 'spring', stiffness: 200, damping: 20 }}
                    className="w-18 h-26 bg-white rounded-lg border-2 border-cyan-400 shadow-[0_0_25px_rgba(6,182,212,0.6)] flex flex-col items-center justify-between p-2 select-none"
                  >
                    <div
                      className="text-lg font-black leading-none self-start"
                      style={{ color: getSuitColor(activeCheck.card.suit) }}
                    >
                      <span>{getRankSymbol(activeCheck.card.rank)}</span>
                      <span className="ml-0.5">{getSuitSymbol(activeCheck.card.suit)}</span>
                    </div>

                    <div
                      className="text-3xl my-1"
                      style={{ color: getSuitColor(activeCheck.card.suit) }}
                    >
                      {getSuitSymbol(activeCheck.card.suit)}
                    </div>

                    <div
                      className="text-lg font-black leading-none self-end rotate-180"
                      style={{ color: getSuitColor(activeCheck.card.suit) }}
                    >
                      <span>{getRankSymbol(activeCheck.card.rank)}</span>
                      <span className="ml-0.5">{getSuitSymbol(activeCheck.card.suit)}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {activeCheck?.result === 'EXPLOSION' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1.1 }}
                  className="text-red-500 font-black text-sm tracking-widest drop-shadow-[0_0_10px_rgba(239,68,68,1)] bg-black/80 px-2 py-0.5 rounded border border-red-500"
                >
                  ВЗРЫВ! -3 HP
                </motion.span>
              )}
              {activeCheck?.result === 'DEFUSED' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1.1 }}
                  className="text-cyan-400 font-black text-xs tracking-wider drop-shadow-[0_0_10px_rgba(6,182,212,0.9)] bg-black/80 px-2 py-0.5 rounded border border-cyan-400"
                >
                  БОМБА НЕ ВЗОРВАЛАСЬ (ПЕРЕДАЧА)
                </motion.span>
              )}
              {activeCheck?.result === 'FREE' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1.1 }}
                  className="text-green-400 font-black text-xs tracking-widest drop-shadow-[0_0_10px_rgba(34,197,94,0.9)] bg-black/80 px-2 py-0.5 rounded border border-green-500"
                >
                  СВОБОДА! (ВЫХОД)
                </motion.span>
              )}
              {activeCheck?.result === 'JAIL' && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1.1 }}
                  className="text-yellow-400 font-black text-xs tracking-wider drop-shadow-[0_0_8px_rgba(234,179,8,0.9)] bg-black/80 px-2 py-0.5 rounded border border-yellow-500"
                >
                  КАРАНТИН (ПРОПУСК ХОДА)
                </motion.span>
              )}
            </div>

            {/* Сброс */}
            <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-center gap-2 pointer-events-none">
              <div className="w-20 h-28 bg-gray-900/60 border-2 border-dashed border-gray-700 rounded-lg flex items-center justify-center relative overflow-hidden shadow-lg">
                {lastDiscardedCard ? (
                  <div className="w-full h-full bg-white rounded flex flex-col items-center justify-between p-1.5 text-black select-none border border-gray-300">
                    <div className="self-start text-xs font-black leading-none">
                      <span>{getRankSymbol(lastDiscardedCard.rank)}</span>
                      <span className="ml-0.5" style={{ color: getSuitColor(lastDiscardedCard.suit) }}>
                        {getSuitSymbol(lastDiscardedCard.suit)}
                      </span>
                    </div>
                    <span className="text-[10px] text-center font-bold leading-tight line-clamp-2">
                      {LOC.CARD_NAMES[lastDiscardedCard.type]}
                    </span>
                    <div className="self-end text-xs font-black leading-none rotate-180">
                      <span>{getRankSymbol(lastDiscardedCard.rank)}</span>
                      <span className="ml-0.5" style={{ color: getSuitColor(lastDiscardedCard.suit) }}>
                        {getSuitSymbol(lastDiscardedCard.suit)}
                      </span>
                    </div>
                    <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 px-1 rounded bg-black/60 text-[8px] font-mono text-gray-300 pointer-events-none">
                      {gameState.discardPile.length}
                    </div>
                  </div>
                ) : (
                  <span className="text-[10px] text-gray-600 font-mono">СБРОС</span>
                )}
              </div>
              <span className="text-[10px] text-gray-500 font-mono uppercase tracking-wider">
                Сброс
              </span>
            </div>

            {/* ЧЁРНЫЙ РЫНОК */}
            {isMarketPhase && gameState.marketCards && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-50 pointer-events-none bg-black/20 backdrop-blur-[2px] rounded-xl">
                <div className="text-cyber-purple font-orbitron text-xl mb-4 animate-pulse tracking-widest bg-black/80 px-6 py-2 rounded-full border border-cyber-purple/50 shadow-[0_0_20px_rgba(176,38,255,0.4)]">
                  ⚡ ЧЁРНЫЙ РЫНОК ⚡
                </div>

                <div className="flex gap-4 p-6 bg-black/60 rounded-2xl border border-yellow-600/40 backdrop-blur-md pointer-events-auto shadow-2xl">
                  {gameState.marketCards.map((card) => {
                    const alivePlayers = gameState.players.filter((p) => p.isAlive);
                    const isMyTurnToPick =
                      gameState.marketPickerIndex !== undefined &&
                      alivePlayers[gameState.marketPickerIndex]?.id === mySocketId;

                    return (
                      <motion.div
                        key={card.id}
                        whileHover={isMyTurnToPick ? { scale: 1.15, y: -15 } : {}}
                        onClick={() => {
                          if (isMyTurnToPick && socket) {
                            socket.emit(GAME_EVENTS.PICK_MARKET_CARD, { cardId: card.id });
                          }
                        }}
                        className={`
                          w-24 h-32 rounded-xl border-2 bg-white relative cursor-pointer select-none transition-all duration-200
                          ${
                            isMyTurnToPick
                              ? 'border-yellow-400 shadow-[0_0_25px_rgba(250,204,21,0.6)] hover:border-yellow-200 hover:shadow-[0_0_35px_rgba(250,204,21,0.8)]'
                              : 'border-gray-600 opacity-70 cursor-not-allowed grayscale scale-95'
                          }
                        `}
                      >
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center">
                          <span className="text-xs font-bold text-black leading-tight line-clamp-2 mb-2">
                            {LOC.CARD_NAMES[card.type]}
                          </span>
                          {card.suit && (
                            <span className="text-2xl" style={{ color: getSuitColor(card.suit) }}>
                              {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                            </span>
                          )}
                        </div>

                        {isMyTurnToPick && (
                          <div className="absolute -top-3 -right-3 w-5 h-5 bg-green-500 rounded-full animate-ping border-2 border-white shadow-lg" />
                        )}
                      </motion.div>
                    );
                  })}
                </div>

                <div className="mt-6 text-sm text-gray-300 font-mono bg-black/60 px-4 py-2 rounded-lg border border-gray-700">
                  {gameState.marketPickerIndex !== undefined &&
                  gameState.players.filter((p) => p.isAlive)[gameState.marketPickerIndex]?.id === mySocketId
                    ? '👉 ВАШ ВЫБОР! Нажмите на карту.'
                    : '⏳ Ожидание выбора другого игрока...'}
                </div>
              </div>
            )}

            {/* Дроп-зона */}
            {!isMarketPhase && (
              <div
                onDragOver={(e) => {
                  if (canPlayCards) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                  }
                }}
                onDrop={handleDropOnTable}
                className="absolute inset-0 z-10 cursor-pointer"
                title="Перетащите сюда общие карты и экипировку"
              />
            )}
          </div>
        </div>

        {/* ОВЕРЛЕЙ КИБЕР-ДУЭЛИ */}
        <AnimatePresence>
          {activeDuel && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-[60] flex items-center justify-center bg-black/70 backdrop-blur-sm pointer-events-none"
            >
              <div className="relative w-full h-full max-w-4xl mx-auto">
                {!activeDuel.isEnding && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-1 bg-red-500 shadow-[0_0_20px_rgba(239,68,68,0.8)] origin-center"
                    style={{ width: '60%' }}
                  />
                )}

                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-center">
                  {activeDuel.isEnding ? (
                    <motion.div
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1.2, opacity: 1 }}
                      className="text-4xl font-orbitron font-black text-red-500 drop-shadow-[0_0_15px_rgba(239,68,68,1)]"
                    >
                      💀 {gameState.players.find((p) => p.id === activeDuel.loserId)?.nickname} ПРОИГРАЛ!
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`${activeDuel.attackerId}-${activeDuel.defenderId}`}
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      exit={{ y: -20, opacity: 0 }}
                      className="text-2xl font-orbitron font-bold text-cyan-400 drop-shadow-[0_0_10px_rgba(6,182,212,0.8)]"
                    >
                      🔫 {gameState.players.find((p) => p.id === activeDuel.attackerId)?.nickname} СТРЕЛЯЕТ!
                    </motion.div>
                  )}
                </div>

                {!activeDuel.isEnding && (
                  <>
                    <div className="absolute left-[20%] top-1/2 -translate-y-1/2 text-cyan-400 font-bold text-xl">
                      {gameState.players.find((p) => p.id === activeDuel.attackerId)?.nickname}
                    </div>
                    <div className="absolute right-[20%] top-1/2 -translate-y-1/2 text-red-400 font-bold text-xl">
                      {gameState.players.find((p) => p.id === activeDuel.defenderId)?.nickname}
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* РУКА ИГРОКА */}
      <footer className="h-56 border-t border-cyber-purple/20 pt-4 flex flex-col relative z-20 bg-gradient-to-t from-[#0a0a0f] to-transparent">
        <div className="flex justify-between items-center mb-2 px-8 gap-3">
          <h3 className="text-sm text-gray-400 font-orbitron">
            ВАША РУКА ({currentPlayer?.hand.length ?? 0} карт)
          </h3>
          <div className="flex items-center gap-3">
            {canUseReaperHeal && (
              <button
                onClick={() => setIsReaperOpen(true)}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold rounded border border-emerald-400 transition-colors shadow-[0_0_10px_rgba(16,185,129,0.5)] cursor-pointer"
              >
                💉 ПАТЧ: 2 карты → +1 HP
              </button>
            )}
            {canPlayCards && (
              <button
                onClick={() => endTurn()}
                className="px-4 py-1 bg-orange-600 hover:bg-orange-500 text-white text-sm font-bold rounded border border-orange-400 transition-colors shadow-[0_0_10px_rgba(234,88,12,0.5)] cursor-pointer"
              >
                ЗАВЕРШИТЬ ХОД
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-4 px-8 items-end justify-center h-full">
          {currentPlayer?.hand.map((card, idx) => (
            <CyberTooltip key={card.id} cardType={card.type}>
              <motion.div
                key={card.id}
                draggable={canPlayCards}
                onDragStart={(e) => handleDragStart(e, card.id, card.type)}
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: canPlayCards ? [0, -5, 0] : 0, opacity: 1 }}
                transition={{ delay: idx * 0.05 }}
                style={{
                  backgroundColor: canPlayCards ? '#ffffff' : '#e5e7eb',
                  borderColor: canPlayCards ? '#9ca3af' : '#374151',
                }}
                className={`
                  relative w-24 h-36 rounded-lg border-2 flex flex-col items-center justify-between p-2 shrink-0 select-none transition-all duration-200 origin-bottom
                  ${
                    canPlayCards
                      ? 'cursor-grab active:cursor-grabbing hover:-translate-y-8 hover:shadow-[0_0_20px_rgba(176,38,255,0.6)] hover:border-cyber-purple z-10'
                      : 'opacity-60 cursor-not-allowed grayscale'
                  }
                `}
              >
                <div className="self-start text-lg font-black leading-none w-full text-left pl-1">
                  <span style={{ color: '#000000' }}>{getRankSymbol(card.rank)}</span>
                  <span className="ml-0.5" style={{ color: getSuitColor(card.suit) }}>
                    {getSuitSymbol(card.suit)}
                  </span>
                </div>

                <div className="flex-1 flex items-center justify-center w-full px-1">
                  <span
                    className="text-xs text-center font-bold leading-tight pointer-events-none"
                    style={{ color: '#000000' }}
                  >
                    {LOC.CARD_NAMES[card.type]}
                  </span>
                </div>

                <div className="self-end text-lg font-black leading-none w-full text-right pr-1 rotate-180">
                  <span style={{ color: '#000000' }}>{getRankSymbol(card.rank)}</span>
                  <span className="ml-0.5" style={{ color: getSuitColor(card.suit) }}>
                    {getSuitSymbol(card.suit)}
                  </span>
                </div>

                {canPlayCards && (
                  <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-cyber-purple/50" />
                )}
              </motion.div>
            </CyberTooltip>
          ))}

          {(!currentPlayer?.hand || currentPlayer.hand.length === 0) && (
            <p className="text-gray-600 italic self-center w-full text-center">Рука пуста</p>
          )}
        </div>
      </footer>

      {defenseConfig.show && (
        <DefenseModal
          onClose={() => setDefenseConfig({ show: false })}
          requiredCardType={defenseConfig.requiredCardType}
        />
      )}
      {showCriticalModal && (
        <CriticalDamageModal
          onClose={() => setShowCriticalModal(false)}
          onOpenReaper={() => setIsReaperOpen(true)}
        />
      )}

      <RulebookModal
        isOpen={showRulebook}
        onClose={() => setShowRulebook(false)}
      />

      {seRequest?.show && currentPlayer && (
        <SocialEngineeringModal
          isOpen={true}
          hand={currentPlayer.hand}
          equipment={currentPlayer.equipment}
          controlCards={currentPlayer.controlCards}
          onDiscard={(cardId, location) => {
            if (socket) {
              socket.emit('discardSocialEngineeringCard', { cardId, location });
              setSeRequest(null);
            }
          }}
          onClose={() => setSeRequest(null)}
        />
      )}

      <AbilityModal
        pendingAbility={gameState.pendingAbility}
        gameState={gameState}
        mySocketId={mySocketId}
        isReaperOpen={isReaperOpen}
        onCloseReaper={() => setIsReaperOpen(false)}
        onSelectChoice={(payload: UseAbilityChoicePayload) => {
          if (socket) {
            socket.emit('useAbilityChoice', payload);
          }
        }}
        onConfirmReaperHeal={(cardIds) => {
          if (socket) {
            socket.emit('activateReaperHeal', { cardIds });
            setShowCriticalModal(false);
          }
        }}
      />
    </div>
  );
}