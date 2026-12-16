// client/src/components/game/AbilityModal.tsx
import { useState, useEffect } from 'react';
import {
  CardInstance,
  CardRank,
  GameState,
  PendingAbility,
  Suit,
  UseAbilityChoicePayload,
} from '@cyberbang/shared/types';
import { LOC } from '@cyberbang/shared/localization';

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
  if (s === 'HEARTS' || s === 'DIAMONDS' || s === '♥' || s === '♦') return '#ff0000';
  return '#000000';
}

function getGlitchCardBadge(card: CardInstance, context: 'BOMB' | 'QUARANTINE' | 'PROXY') {
  const rankNum = Number(card.rank || 0);
  if (context === 'BOMB') {
    const explodes = card.suit === Suit.SPADES && rankNum >= 2 && rankNum <= 9;
    return explodes
      ? { label: '💥 ВЗРЫВ (-3 HP)', cls: 'bg-red-900/80 text-red-200 border-red-500' }
      : { label: '🛡️ БЕЗОПАСНО (передача)', cls: 'bg-cyan-900/80 text-cyan-200 border-cyan-500' };
  }
  const isHeart = card.suit === Suit.HEARTS;
  if (context === 'QUARANTINE') {
    return isHeart
      ? { label: '💚 СВОБОДА!', cls: 'bg-emerald-900/80 text-emerald-200 border-emerald-500' }
      : { label: '🔒 ПРОПУСК ХОДА', cls: 'bg-amber-900/80 text-amber-200 border-amber-500' };
  }
  return isHeart
    ? { label: '🌐 УСПЕХ (БЛОК)', cls: 'bg-emerald-900/80 text-emerald-200 border-emerald-500' }
    : { label: '❌ НЕУДАЧА', cls: 'bg-red-900/80 text-red-200 border-red-500' };
}

interface AbilityModalProps {
  pendingAbility?: PendingAbility | null;
  gameState: GameState;
  mySocketId: string | null;
  isReaperOpen: boolean;
  onCloseReaper: () => void;
  onSelectChoice: (payload: UseAbilityChoicePayload) => void;
  onConfirmReaperHeal: (cardIds: [string, string]) => void;
}

export function AbilityModal({
  pendingAbility,
  gameState,
  mySocketId,
  isReaperOpen,
  onCloseReaper,
  onSelectChoice,
  onConfirmReaperHeal,
}: AbilityModalProps) {
  const [selectedReaperIds, setSelectedReaperIds] = useState<string[]>([]);

  useEffect(() => {
    if (!isReaperOpen) {
      setSelectedReaperIds([]);
    }
  }, [isReaperOpen]);

  const currentPlayer = gameState.players.find((p) => p.id === mySocketId);
  const myPending =
    pendingAbility && mySocketId && pendingAbility.playerId === mySocketId ? pendingAbility : null;

  if (!myPending && !isReaperOpen) return null;

  // 1) Ада «Патч» (REAPER): сброс 2 карт -> +1 HP
  if (!myPending && isReaperOpen && currentPlayer) {
    const toggleCard = (id: string) => {
      setSelectedReaperIds((prev) => {
        if (prev.includes(id)) return prev.filter((x) => x !== id);
        if (prev.length >= 2) return [prev[1], id];
        return [...prev, id];
      });
    };

    return (
      <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[95] p-4 backdrop-blur-sm">
        <div className="bg-gray-900 border-2 border-emerald-500 p-6 rounded-xl max-w-3xl w-full shadow-[0_0_40px_rgba(16,185,129,0.3)]">
          <h2 className="text-xl font-orbitron text-emerald-400 mb-2 text-center">
            💉 АДА «ПАТЧ» — СБРОС 2 КАРТ ЗА +1 HP
          </h2>
          <p className="text-gray-300 text-xs text-center mb-5">
            Выберите любые 2 карты из руки, чтобы восстановить 1 HP (выбрано: {selectedReaperIds.length}/2)
          </p>

          <div className="flex flex-wrap gap-3 justify-center mb-6 max-h-72 overflow-y-auto py-2">
            {currentPlayer.hand.map((card) => {
              const selected = selectedReaperIds.includes(card.id);
              return (
                <button
                  key={card.id}
                  onClick={() => toggleCard(card.id)}
                  className={`w-20 h-28 bg-white rounded-lg border-2 p-1.5 flex flex-col justify-between transition-all cursor-pointer ${
                    selected
                      ? 'border-emerald-400 scale-105 ring-4 ring-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.7)]'
                      : 'border-gray-400 opacity-85 hover:opacity-100'
                  }`}
                >
                  <div className="text-xs font-black self-start" style={{ color: getSuitColor(card.suit) }}>
                    {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                  </div>
                  <div className="text-[10px] font-bold text-black text-center leading-tight">
                    {LOC.CARD_NAMES[card.type]}
                  </div>
                  <div className="text-xs font-black self-end rotate-180" style={{ color: getSuitColor(card.suit) }}>
                    {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex justify-center gap-3">
            <button
              onClick={onCloseReaper}
              className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm cursor-pointer border border-gray-600"
            >
              Отмена
            </button>
            <button
              disabled={selectedReaperIds.length !== 2}
              onClick={() => {
                if (selectedReaperIds.length === 2) {
                  onConfirmReaperHeal([selectedReaperIds[0], selectedReaperIds[1]]);
                  onCloseReaper();
                }
              }}
              className={`px-5 py-2 rounded-lg text-sm font-bold transition-all ${
                selectedReaperIds.length === 2
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.5)]'
                  : 'bg-gray-800 text-gray-500 cursor-not-allowed'
              }`}
            >
              ВОССТАНОВИТЬ 1 HP
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!myPending) return null;

  // 2) Кевин «Сниффер» (NET_RUNNER): 1-я карта с руки соперника или из колоды
  if (myPending.type === 'UPLOAD_NET_RUNNER') {
    const targets = gameState.players.filter(
      (p) => p.id !== mySocketId && p.isAlive && p.hand.length > 0
    );

    return (
      <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[95] p-4 backdrop-blur-sm">
        <div className="bg-gray-900 border-2 border-cyan-500 p-6 rounded-xl max-w-xl w-full shadow-[0_0_40px_rgba(6,182,212,0.35)]">
          <h2 className="text-xl font-orbitron text-cyan-400 mb-2 text-center">
            🕵️ КЕВИН «СНИФФЕР» — ФАЗА НАБОРА
          </h2>
          <p className="text-gray-300 text-xs text-center mb-5">
            Выберите источник 1-й карты (2-ю карту вы всегда берёте из колоды):
          </p>

          <div className="space-y-2.5 mb-5">
            {targets.map((target) => (
              <button
                key={target.id}
                onClick={() =>
                  onSelectChoice({
                    abilityId: myPending.id,
                    source: 'player',
                    targetPlayerId: target.id,
                  })
                }
                className="w-full p-3 rounded-lg bg-slate-800/90 hover:bg-cyan-950/60 border border-cyan-700/50 hover:border-cyan-400 flex items-center justify-between transition-all cursor-pointer"
              >
                <span className="font-bold text-sm text-white">
                  Вытянуть вслепую у <span className="text-cyan-300">{target.nickname}</span>
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-black/60 text-cyan-300 border border-cyan-800">
                  {target.hand.length} карт(ы)
                </span>
              </button>
            ))}
          </div>

          <button
            onClick={() => onSelectChoice({ abilityId: myPending.id, source: 'deck' })}
            className="w-full py-3 rounded-lg bg-cyber-purple hover:bg-purple-600 text-white font-bold text-sm transition-all cursor-pointer shadow-[0_0_15px_rgba(176,38,255,0.4)]"
          >
            📦 ВЗЯТЬ ОБЕ КАРТЫ ИЗ КОЛОДЫ
          </button>
        </div>
      </div>
    );
  }

  // 3) Бьёрн «Сборщик» (CACHE_HIT): 1-я карта из сброса или из колоды
  if (myPending.type === 'UPLOAD_CACHE_HIT') {
    const topCard = myPending.topDiscardCard;
    return (
      <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[95] p-4 backdrop-blur-sm">
        <div className="bg-gray-900 border-2 border-amber-500 p-6 rounded-xl max-w-md w-full shadow-[0_0_40px_rgba(245,158,11,0.3)] text-center">
          <h2 className="text-xl font-orbitron text-amber-400 mb-2">
            ♻️ БЬЁРН «СБОРЩИК» — ФАЗА НАБОРА
          </h2>
          <p className="text-gray-300 text-xs mb-4">
            Забрать верхнюю карту из сброса (+ 1 из колоды) или взять 2 карты из колоды?
          </p>

          <div className="flex justify-center mb-5">
            <div className="w-24 h-34 bg-white rounded-lg border-2 border-amber-400 p-2 flex flex-col justify-between shadow-xl">
              <div className="text-sm font-black self-start" style={{ color: getSuitColor(topCard.suit) }}>
                {getRankSymbol(topCard.rank)}{getSuitSymbol(topCard.suit)}
              </div>
              <div className="text-xs font-bold text-black text-center leading-tight">
                {LOC.CARD_NAMES[topCard.type]}
              </div>
              <div className="text-sm font-black self-end rotate-180" style={{ color: getSuitColor(topCard.suit) }}>
                {getRankSymbol(topCard.rank)}{getSuitSymbol(topCard.suit)}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => onSelectChoice({ abilityId: myPending.id, source: 'discard' })}
              className="w-full py-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-sm transition-all cursor-pointer"
            >
              ♻️ ЗАБРАТЬ ИЗ СБРОСА + 1 ИЗ КОЛОДЫ
            </button>
            <button
              onClick={() => onSelectChoice({ abilityId: myPending.id, source: 'deck' })}
              className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm border border-slate-600 transition-all cursor-pointer"
            >
              📦 ВЗЯТЬ 2 ИЗ КОЛОДЫ
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4) Андерс «Сортировщик» (STREET_RAT): смотрит 3, возвращает 1 на верх колоды
  if (myPending.type === 'UPLOAD_STREET_RAT') {
    return (
      <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[95] p-4 backdrop-blur-sm">
        <div className="bg-gray-900 border-2 border-indigo-500 p-6 rounded-xl max-w-2xl w-full shadow-[0_0_40px_rgba(99,102,241,0.35)] text-center">
          <h2 className="text-xl font-orbitron text-indigo-400 mb-2">
            🗂️ АНДЕРС «СОРТИРОВЩИК» — ВЫБОР ДОБОРА
          </h2>
          <p className="text-gray-300 text-xs mb-6">
            Нажмите на <span className="text-red-400 font-bold">1 карту, которую вернёте на верх колоды</span>{' '}
            (остальные 2 отправятся к вам в руку):
          </p>

          <div className="flex justify-center gap-4 flex-wrap">
            {myPending.cards.map((card) => (
              <button
                key={card.id}
                onClick={() => onSelectChoice({ abilityId: myPending.id, cardId: card.id })}
                className="w-28 h-40 bg-white rounded-xl border-2 border-indigo-400 hover:border-red-500 hover:scale-105 transition-all p-2.5 flex flex-col justify-between cursor-pointer shadow-lg"
              >
                <div className="text-base font-black self-start" style={{ color: getSuitColor(card.suit) }}>
                  {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                </div>
                <div>
                  <div className="text-xs font-bold text-black leading-tight mb-1">
                    {LOC.CARD_NAMES[card.type]}
                  </div>
                  <div className="text-[9px] font-semibold text-red-600 uppercase">
                    Вернуть в колоду
                  </div>
                </div>
                <div className="text-base font-black self-end rotate-180" style={{ color: getSuitColor(card.suit) }}>
                  {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 5) Линус «Дебаг» (GLITCH_CODER): 2 карты при проверке (Бомба / Карантин / Прокси)
  if (myPending.type === 'CHECK_GLITCH_CODER') {
    const contextLabel =
      myPending.checkContext === 'BOMB'
        ? 'ЛОГИЧЕСКОЙ БОМБЫ'
        : myPending.checkContext === 'QUARANTINE'
        ? 'КАРАНТИНА'
        : 'ПРОКСИ-СЕРВЕРА';

    return (
      <div className="fixed inset-0 bg-black/85 flex items-center justify-center z-[95] p-4 backdrop-blur-sm">
        <div className="bg-gray-900 border-2 border-cyan-400 p-6 rounded-xl max-w-xl w-full shadow-[0_0_40px_rgba(6,182,212,0.4)] text-center">
          <h2 className="text-xl font-orbitron text-cyan-400 mb-2">
            🐞 ЛИНУС «ДЕБАГ» — ПРОВЕРКА {contextLabel}
          </h2>
          <p className="text-gray-300 text-xs mb-6">
            Выберите, какую из двух карт применить как результат проверки (обе уйдут в сброс):
          </p>

          <div className="flex justify-center gap-6 flex-wrap">
            {myPending.cards.map((card) => {
              const badge = getGlitchCardBadge(card, myPending.checkContext);
              return (
                <div key={card.id} className="flex flex-col items-center gap-2">
                  <button
                    onClick={() => onSelectChoice({ abilityId: myPending.id, cardId: card.id })}
                    className="w-28 h-40 bg-white rounded-xl border-2 border-cyan-400 hover:scale-105 hover:shadow-[0_0_25px_rgba(6,182,212,0.7)] transition-all p-2.5 flex flex-col justify-between cursor-pointer"
                  >
                    <div className="text-lg font-black self-start" style={{ color: getSuitColor(card.suit) }}>
                      {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                    </div>
                    <div className="text-3xl" style={{ color: getSuitColor(card.suit) }}>
                      {getSuitSymbol(card.suit)}
                    </div>
                    <div className="text-lg font-black self-end rotate-180" style={{ color: getSuitColor(card.suit) }}>
                      {getRankSymbol(card.rank)}{getSuitSymbol(card.suit)}
                    </div>
                  </button>
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return null;
}