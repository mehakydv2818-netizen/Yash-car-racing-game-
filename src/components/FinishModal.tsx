import { GameMode, SaveData } from '../game/types';

interface FinishModalProps {
  outcome: 'finished' | 'crashed';
  mode: GameMode;
  distanceM: number;
  score: number;
  coins: number;
  elapsedSec: number;
  position: number;
  nearMisses: number;
  saveData: SaveData;
  onRestart: () => void;
  onGarage: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const ms = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${ms}`;
}

export function FinishModal({
  outcome,
  mode,
  distanceM,
  score,
  coins,
  elapsedSec,
  position,
  nearMisses,
  saveData,
  onRestart,
  onGarage,
}: FinishModalProps) {
  const won = outcome === 'finished';
  const headline = won
    ? mode === 'online'
      ? `Finished #${position} of 4`
      : 'Finish Line!'
    : mode === 'race'
    ? 'Time Up'
    : 'Run Ended';

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-[#06090f]/70 p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/20 bg-[#0b111c] p-6 shadow-2xl">
        <p className="text-xs font-medium text-amber-300">
          {mode === 'race' ? 'Checkpoint Race' : mode === 'online' ? 'AI Rivals Lobby' : 'Endless Traffic'}
        </p>
        <h2 className="font-display mt-1 text-3xl font-bold text-white">{headline}</h2>

        <div className="mt-5 grid grid-cols-2 gap-4 border-y border-white/10 py-4 text-sm">
          <div>
            <p className="text-xs text-slate-400">Distance</p>
            <p className="font-display text-xl font-bold tabular-nums text-white">{distanceM.toLocaleString()} m</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{mode === 'traffic' ? 'Score' : 'Time'}</p>
            <p className="font-display text-xl font-bold tabular-nums text-[#b5ff39]">
              {mode === 'traffic' ? score.toLocaleString() : formatTime(elapsedSec)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Coins earned</p>
            <p className="font-display text-xl font-bold tabular-nums text-amber-300">+{coins}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Near misses</p>
            <p className="font-display text-xl font-bold tabular-nums text-white">{nearMisses}</p>
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-400 tabular-nums">
          Total bank: {saveData.totalCoins.toLocaleString()} coins
          {saveData.bestTrafficDist > 0 && ` · Best traffic: ${saveData.bestTrafficDist.toLocaleString()} m`}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onGarage}
            className="font-display rounded-xl border border-white/20 bg-[#141c2b] py-3 text-sm font-bold text-white hover:bg-[#1d283d]"
          >
            Garage
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="font-display rounded-xl bg-[#b5ff39] py-3 text-sm font-bold text-[#0d1603] hover:bg-[#c5ff5e]"
          >
            Drive Again
          </button>
        </div>
      </div>
    </div>
  );
}
