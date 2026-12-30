import { CAR_LIST, CAR_SPECS, CarId, GameMode, MODE_LIST, SaveData, TIME_LIST, TimeOfDay } from '../game/types';
import { Volume2, VolumeX } from 'lucide-react';

interface GarageMenuProps {
  carId: CarId;
  paintIdx: number;
  mode: GameMode;
  timeOfDay: TimeOfDay;
  saveData: SaveData;
  muted: boolean;
  onSelectCar: (id: CarId) => void;
  onSelectPaint: (idx: number) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectTime: (time: TimeOfDay) => void;
  onToggleMute: () => void;
  onStart: () => void;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function GarageMenu({
  carId,
  paintIdx,
  mode,
  timeOfDay,
  saveData,
  muted,
  onSelectCar,
  onSelectPaint,
  onSelectMode,
  onSelectTime,
  onToggleMute,
  onStart,
}: GarageMenuProps) {
  const activeSpec = CAR_SPECS[carId];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6">
      {/* Top minimal bar keeping 3D expressway open */}
      <header className="pointer-events-auto flex items-center justify-between gap-4">
        <div className="flex flex-col">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] whitespace-nowrap">
            Yash Racing 3D
          </h1>
          <div className="flex items-center gap-2 text-xs text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
            <span>{activeSpec.name}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{activeSpec.topSpeedKmh} km/h</span>
            <span aria-hidden="true">·</span>
            <span>{saveData.totalCoins.toLocaleString()} coins</span>
            {saveData.bestRaceTime !== null && (
              <>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline tabular-nums">Best {formatTime(saveData.bestRaceTime)}</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#0b111c]/85 text-white transition-colors hover:bg-[#172235] focus-visible:outline-2 focus-visible:outline-[#b5ff39]"
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </header>

      {/* Bottom compact garage selector dock leaving center 3D hero SUV completely clear */}
      <div className="pointer-events-auto mx-auto w-full max-w-4xl rounded-2xl border border-white/15 bg-[#090e18]/90 p-3.5 sm:p-4 shadow-2xl">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.25fr_1fr_auto] md:items-end">
          {/* SUV + Paint Selection */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
              <span>Apni gaadi chuno</span>
              <div className="flex items-center gap-1.5">
                {activeSpec.paints.map((p, idx) => (
                  <button
                    key={p.name}
                    type="button"
                    title={p.name}
                    aria-label={`${p.name} paint`}
                    onClick={() => onSelectPaint(idx)}
                    className={`h-5 w-5 rounded-full border-2 transition-transform ${
                      paintIdx === idx ? 'scale-110 border-[#b5ff39]' : 'border-white/40 hover:scale-105'
                    }`}
                    style={{ backgroundColor: p.hex }}
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {CAR_LIST.map((car) => {
                const active = car.id === carId;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => onSelectCar(car.id)}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#b5ff39] ${
                      active
                        ? 'border-[#b5ff39] bg-[#1b2919] text-white'
                        : 'border-white/10 bg-[#121a28] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span className="font-display text-sm font-bold leading-tight whitespace-nowrap">{car.name}</span>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap">{car.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode & Atmosphere */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Mode</span>
              <div className="flex items-center gap-1">
                {TIME_LIST.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTime(t.id)}
                    className={`rounded-md px-2 py-0.5 text-[11px] transition-colors whitespace-nowrap ${
                      timeOfDay === t.id
                        ? 'bg-amber-400/20 text-amber-300 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {MODE_LIST.map((m) => {
                const active = m.id === mode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`flex flex-col items-start rounded-xl border px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      active
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-[#121a28] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span className="font-display text-sm font-bold leading-tight whitespace-nowrap">{m.name}</span>
                    <span className="text-[11px] text-slate-400 truncate max-w-full">{m.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Start Action */}
          <button
            type="button"
            onClick={onStart}
            className="font-display flex h-14 min-w-[164px] items-center justify-center rounded-xl bg-[#b5ff39] px-6 text-lg font-bold tracking-wide text-[#0d1603] shadow-[0_4px_0_#598313] transition-transform hover:bg-[#c5ff5e] active:translate-y-0.5 active:shadow-none whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
          >
            Start Driving
          </button>
        </div>

        <p className="mt-2.5 hidden text-[11px] text-slate-400 sm:block">
          Keys: W/↑ Accel · S/↓ Reverse · A/D or ←/→ Steer · Space Nitro · H Horn · C Camera · AI Rivals is an offline lobby demo.
        </p>
      </div>
    </div>
  );
}
