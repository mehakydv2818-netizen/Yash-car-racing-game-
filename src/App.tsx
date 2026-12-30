import { useCallback, useEffect, useRef, useState } from 'react';
import { YashRacingEngine } from './game/engine';
import {
  CarId,
  ControlInput,
  GameMode,
  HudSnapshot,
  loadSaveData,
  persistSaveData,
  SaveData,
  TimeOfDay,
} from './game/types';
import { GarageMenu } from './components/GarageMenu';
import { RaceHud } from './components/RaceHud';
import { FinishModal } from './components/FinishModal';

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  mode: 'race',
  carId: 'fortuner',
  timeOfDay: 'golden',
  cameraMode: 'chase',
  speedKmh: 0,
  maxSpeedKmh: 225,
  gear: 1,
  rpmRatio: 0.1,
  distanceM: 0,
  targetDistanceM: 5000,
  score: 0,
  coins: 0,
  nearMisses: 0,
  nitro: 75,
  nitroActive: false,
  hp: 3,
  maxHp: 3,
  elapsedSec: 0,
  timeLeftSec: 52,
  position: 1,
  totalRacers: 1,
  steerAngle: 0,
  wrongWay: false,
  bannerText: null,
  bannerTone: 'gold',
  muted: false,
};

interface RunSummary {
  phase: 'finished' | 'crashed';
  mode: GameMode;
  distanceM: number;
  score: number;
  coins: number;
  elapsedSec: number;
  position: number;
  nearMisses: number;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<YashRacingEngine | null>(null);
  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(saveData);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const updateSave = useCallback((updater: (prev: SaveData) => SaveData) => {
    setSaveData((prev) => {
      const next = updater(prev);
      saveRef.current = next;
      persistSaveData(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const initial = saveRef.current;
    const engine = new YashRacingEngine(
      mount,
      {
        onHudUpdate: (snap) => setHud(snap),
        onRunEnd: (result) => {
          setSummary(result);
          updateSave((prev) => {
            const bestTrafficDist =
              result.mode === 'traffic' ? Math.max(prev.bestTrafficDist, result.distanceM) : prev.bestTrafficDist;
            const bestTrafficScore =
              result.mode === 'traffic' ? Math.max(prev.bestTrafficScore, result.score) : prev.bestTrafficScore;
            const bestRaceTime =
              result.mode === 'race' && result.phase === 'finished'
                ? prev.bestRaceTime === null
                  ? result.elapsedSec
                  : Math.min(prev.bestRaceTime, result.elapsedSec)
                : prev.bestRaceTime;
            return {
              ...prev,
              totalCoins: prev.totalCoins + result.coins,
              bestTrafficDist,
              bestTrafficScore,
              bestRaceTime,
            };
          });
        },
        onWebGlLost: () => setWebglLost(true),
      },
      {
        carId: initial.selectedCar,
        paintIdx: initial.selectedPaintIdx[initial.selectedCar] ?? 0,
        mode: initial.selectedMode,
        timeOfDay: initial.selectedTime,
      }
    );

    engineRef.current = engine;

    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (k === 'arrowleft' || k === 'a') engine.setInput({ left: true });
      if (k === 'arrowright' || k === 'd') engine.setInput({ right: true });
      if (k === 'arrowup' || k === 'w') engine.setInput({ gas: true });
      if (k === 'arrowdown' || k === 's') engine.setInput({ brake: true });
      if (k === ' ' || k === 'shift') engine.setInput({ nitro: true });
      if (k === 'h' && !e.repeat) engine.honk();
      if (k === 'c' && !e.repeat) engine.cycleCamera();
      if ((k === 'p' || k === 'escape') && !e.repeat) engine.togglePause();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') engine.setInput({ left: false });
      if (k === 'arrowright' || k === 'd') engine.setInput({ right: false });
      if (k === 'arrowup' || k === 'w') engine.setInput({ gas: false });
      if (k === 'arrowdown' || k === 's') engine.setInput({ brake: false });
      if (k === ' ' || k === 'shift') engine.setInput({ nitro: false });
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      engine.dispose();
      engineRef.current = null;
    };
  }, [updateSave]);

  const handleSelectCar = useCallback(
    (id: CarId) => {
      const paintIdx = saveRef.current.selectedPaintIdx[id] ?? 0;
      updateSave((prev) => ({ ...prev, selectedCar: id }));
      engineRef.current?.setCar(id, paintIdx);
    },
    [updateSave]
  );

  const handleSelectPaint = useCallback(
    (idx: number) => {
      const car = saveRef.current.selectedCar;
      updateSave((prev) => ({
        ...prev,
        selectedPaintIdx: { ...prev.selectedPaintIdx, [car]: idx },
      }));
      engineRef.current?.setCar(car, idx);
    },
    [updateSave]
  );

  const handleSelectMode = useCallback(
    (mode: GameMode) => {
      updateSave((prev) => ({ ...prev, selectedMode: mode }));
      engineRef.current?.setMode(mode);
    },
    [updateSave]
  );

  const handleSelectTime = useCallback(
    (time: TimeOfDay) => {
      updateSave((prev) => ({ ...prev, selectedTime: time }));
      engineRef.current?.setTimeOfDay(time);
    },
    [updateSave]
  );

  const handleStart = useCallback(() => {
    setSummary(null);
    engineRef.current?.startRun();
  }, []);

  const handleReturnMenu = useCallback(() => {
    setSummary(null);
    engineRef.current?.returnToMenu();
  }, []);

  const handleInputChange = useCallback((partial: Partial<ControlInput>) => {
    engineRef.current?.setInput(partial);
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#090d14]">
      {/* Dedicated isolated WebGL canvas mount container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {webglLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#090d14] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-white/15 bg-[#121a28] p-6">
            <h2 className="font-display text-xl font-bold text-white">Graphics Context Lost</h2>
            <p className="mt-2 text-sm text-slate-300">
              Your browser reset the 3D view. Reload the page to continue driving.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 font-display rounded-xl bg-[#b5ff39] px-5 py-2.5 text-sm font-bold text-[#0d1603]"
            >
              Reload
            </button>
          </div>
        </div>
      )}

      {hud.phase === 'menu' && (
        <GarageMenu
          carId={saveData.selectedCar}
          paintIdx={saveData.selectedPaintIdx[saveData.selectedCar] ?? 0}
          mode={saveData.selectedMode}
          timeOfDay={saveData.selectedTime}
          saveData={saveData}
          muted={hud.muted}
          onSelectCar={handleSelectCar}
          onSelectPaint={handleSelectPaint}
          onSelectMode={handleSelectMode}
          onSelectTime={handleSelectTime}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onStart={handleStart}
        />
      )}

      {(hud.phase === 'playing' || hud.phase === 'paused') && (
        <RaceHud
          hud={hud}
          onInputChange={handleInputChange}
          onHonk={() => engineRef.current?.honk()}
          onCycleCamera={() => engineRef.current?.cycleCamera()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onReturnMenu={handleReturnMenu}
        />
      )}

      {summary && (hud.phase === 'finished' || hud.phase === 'crashed') && (
        <FinishModal
          outcome={summary.phase}
          mode={summary.mode}
          distanceM={summary.distanceM}
          score={summary.score}
          coins={summary.coins}
          elapsedSec={summary.elapsedSec}
          position={summary.position}
          nearMisses={summary.nearMisses}
          saveData={saveData}
          onRestart={handleStart}
          onGarage={handleReturnMenu}
        />
      )}
    </main>
  );
}
