import { useRef } from 'react';
import { Camera, Home, Pause, Play, Volume2, VolumeX, Zap } from 'lucide-react';
import { ControlInput, HudSnapshot } from '../game/types';

interface RaceHudProps {
  hud: HudSnapshot;
  onInputChange: (partial: Partial<ControlInput>) => void;
  onHonk: () => void;
  onCycleCamera: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onReturnMenu: () => void;
}

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function RaceHud({
  hud,
  onInputChange,
  onHonk,
  onCycleCamera,
  onToggleMute,
  onTogglePause,
  onReturnMenu,
}: RaceHudProps) {
  const wheelDragOrigin = useRef<number | null>(null);

  const bindHold = (key: 'left' | 'right' | 'gas' | 'brake' | 'nitro') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onInputChange({ [key]: true });
    },
    onPointerUp: () => onInputChange({ [key]: false }),
    onPointerCancel: () => onInputChange({ [key]: false }),
    onLostPointerCapture: () => onInputChange({ [key]: false }),
  });

  const handleWheelDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    wheelDragOrigin.current = e.clientX;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleWheelMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (wheelDragOrigin.current === null) return;
    const delta = (e.clientX - wheelDragOrigin.current) / 56;
    const clamped = Math.max(-1, Math.min(1, delta));
    onInputChange({ wheelSteer: clamped });
  };

  const handleWheelUp = () => {
    wheelDragOrigin.current = null;
    onInputChange({ wheelSteer: null });
  };

  const bannerColors =
    hud.bannerTone === 'lime'
      ? 'border-[#b5ff39] text-[#d9ff8f]'
      : hud.bannerTone === 'red'
      ? 'border-red-400 text-red-200'
      : hud.bannerTone === 'cyan'
      ? 'border-sky-400 text-sky-200'
      : 'border-amber-400 text-amber-200';

  const progressPct =
    hud.targetDistanceM > 0 ? Math.min(100, (hud.distanceM / hud.targetDistanceM) * 100) : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar: Race Stats + Speedometer + Action Buttons */}
      <div className="flex items-start justify-between gap-2">
        {/* Left: Mode, Distance/Progress, Coins, Shield/Timer */}
        <div className="flex flex-col gap-1.5 rounded-xl border border-white/15 bg-[#090e18]/85 px-3.5 py-2.5 text-white shadow-lg">
          <div className="flex items-center gap-2 text-xs text-slate-300 whitespace-nowrap">
            <span className="font-display font-bold tracking-wide text-amber-300">
              {hud.mode === 'race' ? 'Race' : hud.mode === 'online' ? 'AI Rivals' : 'Traffic'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-semibold text-white">
              {hud.targetDistanceM > 0
                ? `${(hud.distanceM / 1000).toFixed(2)} / ${(hud.targetDistanceM / 1000).toFixed(1)} km`
                : `${hud.distanceM.toLocaleString()} m`}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs tabular-nums">
            {hud.mode === 'online' && (
              <span className="font-display text-sm font-bold text-[#b5ff39]">
                Pos {hud.position}/{hud.totalRacers}
              </span>
            )}
            {hud.mode === 'race' && (
              <span
                className={`font-display text-sm font-bold ${
                  hud.timeLeftSec < 12 ? 'text-red-400' : 'text-[#b5ff39]'
                }`}
              >
                {formatTimer(hud.timeLeftSec)}
              </span>
            )}
            {hud.mode === 'traffic' && (
              <div className="flex items-center gap-1" aria-label={`Shield ${hud.hp} of ${hud.maxHp}`}>
                {Array.from({ length: hud.maxHp }).map((_, i) => (
                  <span
                    key={i}
                    className={`h-2.5 w-5 rounded-sm ${i < hud.hp ? 'bg-[#b5ff39]' : 'bg-white/20'}`}
                  />
                ))}
              </div>
            )}
            <span className="text-amber-300 font-semibold">{hud.coins} coins</span>
            <span className="hidden sm:inline text-slate-300">Score {hud.score.toLocaleString()}</span>
          </div>

          {hud.targetDistanceM > 0 && (
            <div className="mt-0.5 h-1.5 w-40 sm:w-48 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-[#b5ff39] transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          )}
        </div>

        {/* Center: Subtle ephemeral event banner */}
        {hud.bannerText && (
          <div
            className={`hidden md:block rounded-lg border bg-[#090e18]/88 px-4 py-1.5 font-display text-sm font-bold tracking-wide shadow-lg whitespace-nowrap ${bannerColors}`}
          >
            {hud.bannerText}
          </div>
        )}

        {/* Right: Speedometer + Gear + Compact Control Icons */}
        <div className="flex items-start gap-2">
          <div className="rounded-xl border border-white/15 bg-[#090e18]/85 px-3.5 py-2 text-right shadow-lg">
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="font-display text-3xl sm:text-4xl font-bold leading-none tabular-nums text-[#b5ff39]">
                {hud.speedKmh}
              </span>
              <span className="font-display text-xs font-semibold text-slate-300">KM/H</span>
            </div>
            <div className="mt-1 flex items-center justify-end gap-2">
              <span className="font-display text-[11px] font-bold text-slate-300">G{hud.gear}</span>
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full transition-all duration-75"
                  style={{
                    width: `${Math.round(hud.rpmRatio * 100)}%`,
                    backgroundColor: hud.nitroActive ? '#38bdf8' : hud.rpmRatio > 0.85 ? '#ef4444' : '#f59e0b',
                  }}
                />
              </div>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onCycleCamera}
                aria-label="Switch camera view"
                title="Camera (C)"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#090e18]/85 text-white hover:bg-[#172235]"
              >
                <Camera className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={hud.muted ? 'Unmute' : 'Mute'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#090e18]/85 text-white hover:bg-[#172235]"
              >
                {hud.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onTogglePause}
                aria-label={hud.phase === 'paused' ? 'Resume' : 'Pause'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#090e18]/85 text-white hover:bg-[#172235]"
              >
                {hud.phase === 'paused' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={onReturnMenu}
                aria-label="Return to menu"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#090e18]/85 text-white hover:bg-[#172235]"
              >
                <Home className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile event banner */}
      {hud.bannerText && (
        <div className="flex justify-center md:hidden">
          <div className={`rounded-lg border bg-[#090e18]/88 px-3.5 py-1 font-display text-xs font-bold shadow-lg ${bannerColors}`}>
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* Paused overlay */}
      {hud.phase === 'paused' && (
        <div className="pointer-events-auto mx-auto flex flex-col items-center gap-3 rounded-2xl border border-white/20 bg-[#090e18]/92 px-8 py-6 shadow-2xl">
          <h2 className="font-display text-2xl font-bold text-white">Paused</h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onTogglePause}
              className="font-display rounded-xl bg-[#b5ff39] px-5 py-2.5 text-sm font-bold text-[#0d1603] hover:bg-[#c5ff5e]"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={onReturnMenu}
              className="font-display rounded-xl border border-white/20 bg-[#141c2b] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1e2a3f]"
            >
              Garage
            </button>
          </div>
        </div>
      )}

      {/* Bottom Controls: Left Arrows + Steering Wheel | Right Horn, Nitro, Reverse & Accel */}
      <div className="flex items-end justify-between gap-2 pb-1">
        {/* Steering cluster */}
        <div className="pointer-events-auto flex items-end gap-2">
          <button
            type="button"
            aria-label="Steer left"
            className="flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full border-2 border-white/40 bg-[#090e18]/80 text-xl font-bold text-white active:scale-95 active:bg-sky-600/80 touch-none"
            {...bindHold('left')}
          >
            ◀
          </button>

          {/* Interactive Draggable Steering Wheel */}
          <div
            role="slider"
            aria-label="Steering wheel"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round(hud.steerAngle * 100)}
            onPointerDown={handleWheelDown}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            onLostPointerCapture={handleWheelUp}
            className="hidden sm:flex h-24 w-24 cursor-grab items-center justify-center rounded-full border-[8px] border-slate-200 bg-[#121a28]/80 shadow-xl active:cursor-grabbing touch-none"
            style={{ transform: `rotate(${hud.steerAngle * 75}deg)` }}
          >
            <div className="relative flex h-full w-full items-center justify-center">
              <div className="absolute top-0 h-1/2 w-2 bg-slate-200" />
              <div className="absolute h-2 w-full bg-slate-200" />
              <div className="z-10 flex h-8 w-8 items-center justify-center rounded-full border border-amber-400 bg-[#090e18] font-display text-[9px] font-bold text-amber-300">
                YASH
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Steer right"
            className="flex h-13 w-13 sm:h-14 sm:w-14 items-center justify-center rounded-full border-2 border-white/40 bg-[#090e18]/80 text-xl font-bold text-white active:scale-95 active:bg-sky-600/80 touch-none"
            {...bindHold('right')}
          >
            ▶
          </button>
        </div>

        {/* Pedals & utility cluster */}
        <div className="pointer-events-auto flex items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                onHonk();
              }}
              className="font-display flex h-10 items-center justify-center rounded-lg border border-amber-400/60 bg-[#1d170b]/85 px-3 text-xs font-bold text-amber-300 active:scale-95 touch-none"
            >
              HORN
            </button>
            <button
              type="button"
              className={`font-display relative flex h-11 min-w-[78px] items-center justify-center gap-1 overflow-hidden rounded-xl border px-3 text-xs font-bold active:scale-95 touch-none ${
                hud.nitroActive
                  ? 'border-sky-300 bg-sky-500 text-slate-950'
                  : 'border-sky-400/70 bg-[#0a1829]/85 text-sky-200'
              }`}
              {...bindHold('nitro')}
            >
              <div
                className="absolute inset-y-0 left-0 bg-sky-400/25 pointer-events-none"
                style={{ width: `${hud.nitro}%` }}
              />
              <Zap className="relative h-3.5 w-3.5" />
              <span className="relative">NITRO</span>
            </button>
          </div>

          <button
            type="button"
            className="font-display flex h-[86px] w-[62px] sm:w-[70px] flex-col items-center justify-center rounded-xl border-2 border-amber-400/80 bg-[#2a1911]/88 text-[11px] font-bold text-amber-200 active:scale-95 touch-none"
            {...bindHold('brake')}
          >
            <span>BRAKE</span>
            <span className="text-[10px] opacity-80">REV</span>
          </button>

          <button
            type="button"
            className="font-display flex h-[96px] w-[68px] sm:w-[76px] flex-col items-center justify-center rounded-xl border-2 border-[#b5ff39] bg-[#142612]/90 text-xs font-bold text-[#d9ff8f] active:scale-95 touch-none"
            {...bindHold('gas')}
          >
            <span>ACCEL</span>
            <span className="text-sm leading-none">▲</span>
          </button>
        </div>
      </div>
    </div>
  );
}
