export type CarId = 'fortuner' | 'scorpio' | 'gwagon';
export type GameMode = 'race' | 'online' | 'traffic';
export type TimeOfDay = 'golden' | 'dusk' | 'night';
export type CameraMode = 'chase' | 'close' | 'hood';
export type GamePhase = 'menu' | 'playing' | 'paused' | 'finished' | 'crashed';

export interface CarPaint {
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export interface CarSpec {
  id: CarId;
  name: string;
  subtitle: string;
  plate: string;
  topSpeedKmh: number;
  accelRate: number;
  handling: number;
  braking: number;
  paints: CarPaint[];
}

export const CAR_SPECS: Record<CarId, CarSpec> = {
  fortuner: {
    id: 'fortuner',
    name: 'Fortuner',
    subtitle: 'Power SUV',
    plate: 'HR 26 YASH',
    topSpeedKmh: 225,
    accelRate: 1.0,
    handling: 1.02,
    braking: 1.05,
    paints: [
      { name: 'Pearl White', hex: '#e6eaee', metalness: 0.35, roughness: 0.24 },
      { name: 'Attitude Black', hex: '#14181f', metalness: 0.65, roughness: 0.2 },
      { name: 'Avant Bronze', hex: '#7a6352', metalness: 0.55, roughness: 0.28 },
    ],
  },
  scorpio: {
    id: 'scorpio',
    name: 'Scorpio',
    subtitle: 'Desi SUV',
    plate: 'UP 16 YASH',
    topSpeedKmh: 215,
    accelRate: 1.08,
    handling: 0.96,
    braking: 1.0,
    paints: [
      { name: 'Napoli Black', hex: '#181c24', metalness: 0.6, roughness: 0.22 },
      { name: 'Everest White', hex: '#e9ecef', metalness: 0.28, roughness: 0.26 },
      { name: 'Rage Red', hex: '#a81c24', metalness: 0.5, roughness: 0.24 },
    ],
  },
  gwagon: {
    id: 'gwagon',
    name: 'G-Wagon',
    subtitle: 'Luxury 4×4',
    plate: 'DL 01 YASH',
    topSpeedKmh: 245,
    accelRate: 1.15,
    handling: 1.08,
    braking: 1.12,
    paints: [
      { name: 'Obsidian', hex: '#12151a', metalness: 0.72, roughness: 0.18 },
      { name: 'Polar Silver', hex: '#c2c9d1', metalness: 0.78, roughness: 0.2 },
      { name: 'Olive Matte', hex: '#3e4a38', metalness: 0.22, roughness: 0.48 },
    ],
  },
};

export const CAR_LIST: CarSpec[] = [CAR_SPECS.fortuner, CAR_SPECS.scorpio, CAR_SPECS.gwagon];

export interface ModeSpec {
  id: GameMode;
  name: string;
  subtitle: string;
}

export const MODE_LIST: ModeSpec[] = [
  { id: 'race', name: 'Race', subtitle: '5 km checkpoint' },
  { id: 'online', name: 'AI Rivals', subtitle: '4-SUV lobby demo' },
  { id: 'traffic', name: 'Traffic', subtitle: 'Endless highway' },
];

export interface TimeOfDaySpec {
  id: TimeOfDay;
  name: string;
}

export const TIME_LIST: TimeOfDaySpec[] = [
  { id: 'golden', name: 'Golden Hour' },
  { id: 'dusk', name: 'Dusk' },
  { id: 'night', name: 'Night' },
];

export interface ControlInput {
  left: boolean;
  right: boolean;
  gas: boolean;
  brake: boolean;
  nitro: boolean;
  wheelSteer: number | null; // -1 to 1 when actively dragging steering wheel
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameMode;
  carId: CarId;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  speedKmh: number;
  maxSpeedKmh: number;
  gear: number;
  rpmRatio: number; // 0 to 1
  distanceM: number;
  targetDistanceM: number;
  score: number;
  coins: number;
  nearMisses: number;
  nitro: number; // 0 to 100
  nitroActive: boolean;
  hp: number; // 0 to 3
  maxHp: number;
  elapsedSec: number;
  timeLeftSec: number;
  position: number; // 1 to 4
  totalRacers: number;
  steerAngle: number; // -1 to 1
  wrongWay: boolean;
  bannerText: string | null;
  bannerTone: 'gold' | 'lime' | 'red' | 'cyan';
  muted: boolean;
}

export interface SaveData {
  totalCoins: number;
  bestTrafficDist: number;
  bestTrafficScore: number;
  bestRaceTime: number | null;
  selectedCar: CarId;
  selectedPaintIdx: Record<CarId, number>;
  selectedMode: GameMode;
  selectedTime: TimeOfDay;
}

const SAVE_KEY = 'yash_racing_3d_save_v1';

export const DEFAULT_SAVE: SaveData = {
  totalCoins: 0,
  bestTrafficDist: 0,
  bestTrafficScore: 0,
  bestRaceTime: null,
  selectedCar: 'fortuner',
  selectedPaintIdx: {
    fortuner: 0,
    scorpio: 0,
    gwagon: 0,
  },
  selectedMode: 'race',
  selectedTime: 'golden',
};

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, selectedPaintIdx: { ...DEFAULT_SAVE.selectedPaintIdx } };
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      totalCoins: typeof parsed.totalCoins === 'number' ? parsed.totalCoins : 0,
      bestTrafficDist: typeof parsed.bestTrafficDist === 'number' ? parsed.bestTrafficDist : 0,
      bestTrafficScore: typeof parsed.bestTrafficScore === 'number' ? parsed.bestTrafficScore : 0,
      bestRaceTime: typeof parsed.bestRaceTime === 'number' ? parsed.bestRaceTime : null,
      selectedCar: parsed.selectedCar && parsed.selectedCar in CAR_SPECS ? parsed.selectedCar : 'fortuner',
      selectedPaintIdx: {
        fortuner: parsed.selectedPaintIdx?.fortuner ?? 0,
        scorpio: parsed.selectedPaintIdx?.scorpio ?? 0,
        gwagon: parsed.selectedPaintIdx?.gwagon ?? 0,
      },
      selectedMode: parsed.selectedMode === 'online' || parsed.selectedMode === 'traffic' ? parsed.selectedMode : 'race',
      selectedTime: parsed.selectedTime === 'dusk' || parsed.selectedTime === 'night' ? parsed.selectedTime : 'golden',
    };
  } catch {
    return { ...DEFAULT_SAVE, selectedPaintIdx: { ...DEFAULT_SAVE.selectedPaintIdx } };
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}
