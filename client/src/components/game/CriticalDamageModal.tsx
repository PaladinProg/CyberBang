// client/src/components/game/CriticalDamageModal.tsx
import { useEffect, useState, useCallback, useRef } from 'react';
import { useSocket } from '@/hooks/useSocket';
import { useGameStore } from '@/store/useGameStore';
import { useLobbyStore } from '@/store/lobbyStore';
import { CardType, CharacterId } from '@cyberbang/shared/types';

interface CriticalDamageModalProps {
  onClose: () => void;
  onOpenReaper?: () => void;
}

const CRITICAL_TIME = 8; // Время на спасение (сек)

export function CriticalDamageModal({ onClose, onOpenReaper }: CriticalDamageModalProps) {
  const { playCard } = useSocket();
  const gameState = useGameStore((s) => s.gameState);
  const mySocketId = useLobbyStore((s) => s.socketId);

  const [timeLeft, setTimeLeft] = useState(CRITICAL_TIME);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const currentPlayer = gameState?.players.find((p) => p.id === mySocketId);
  const hasStimulant = Boolean(currentPlayer?.hand.some((c) => c.type === CardType.STIMULANT));
  const canUseReaper =
    Boolean(onOpenReaper) &&
    currentPlayer?.characterId === CharacterId.REAPER &&
    (currentPlayer?.hand.length ?? 0) >= 2;

  useEffect(() => {
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          onCloseRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const handleSave = useCallback(() => {
    const stimulantCard = currentPlayer?.hand.find((c) => c.type === CardType.STIMULANT);
    if (stimulantCard) {
      playCard(stimulantCard.id);
      onCloseRef.current();
    }
  }, [currentPlayer, playCard]);

  if (!currentPlayer) return null;

  return (
    <div className="fixed inset-0 bg-black/90 flex items-center justify-center z-[60] animate-in fade-in duration-200">
      <div className="bg-gray-900 border-2 border-red-600 p-8 rounded-xl shadow-[0_0_50px_rgba(220,38,38,0.6)] max-w-md w-full text-center relative overflow-hidden">
        <div
          className="absolute bottom-0 left-0 h-1.5 bg-red-600 transition-all duration-1000 ease-linear"
          style={{ width: `${(timeLeft / CRITICAL_TIME) * 100}%` }}
        />

        <h3 className="text-3xl font-orbitron text-red-500 mb-2 tracking-wider">⚠️ КРИТИЧЕСКИЙ УРОН!</h3>
        <p className="text-gray-300 mb-6 text-lg">
          {canUseReaper
            ? 'Сыграйте СТИМУЛЯНТ или активируйте ПАТЧ (2 карты → +1 HP).'
            : 'Вы при смерти. Сыграйте СТИМУЛЯНТ, чтобы остаться в игре.'}
        </p>

        <div className="mb-8 flex justify-center">
          <div className={`text-5xl font-mono font-bold ${timeLeft <= 3 ? 'text-red-500 animate-pulse' : 'text-white'}`}>
            00:{timeLeft.toString().padStart(2, '0')}
          </div>
        </div>

        <div className="space-y-3">
          <button
            onClick={handleSave}
            disabled={!hasStimulant}
            className={`w-full py-4 rounded-lg font-bold text-xl transition-all transform active:scale-95 ${
              hasStimulant
                ? 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(22,163,74,0.6)] border border-green-400 cursor-pointer'
                : 'bg-gray-800 text-gray-500 cursor-not-allowed border border-gray-700'
            }`}
          >
            {hasStimulant ? '💉 ИСПОЛЬЗОВАТЬ СТИМУЛЯНТ' : '❌ НЕТ СТИМУЛЯНТА'}
          </button>

          {canUseReaper && (
            <button
              onClick={onOpenReaper}
              className="w-full py-3 rounded-lg font-bold text-base bg-emerald-700 hover:bg-emerald-600 text-white border border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.5)] transition-all transform active:scale-95 cursor-pointer"
            >
              🩺 АДА «ПАТЧ»: СБРОСИТЬ 2 КАРТЫ (+1 HP)
            </button>
          )}
        </div>

        {!hasStimulant && !canUseReaper && (
          <p className="text-xs text-red-400 mt-4 opacity-80">У вас нет карты Стимулянт в руке! Вы погибнете...</p>
        )}
      </div>
    </div>
  );
}