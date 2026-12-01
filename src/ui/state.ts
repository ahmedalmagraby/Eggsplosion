import { signal } from '@preact/signals';
import type { WeaponId } from '../game/config/weapons.ts';
import type { RenderTelemetry } from '../game/render/Renderer.ts';
import type { GameMode } from '../game/sim/types.ts';
import { createDefaultSave, type SaveData } from '../game/storage/SaveStore.ts';

export type ScreenView = 'title' | 'galaxy_map' | 'playing';
export type ActiveModal =
  | null
  | 'hangar'
  | 'leaderboard'
  | 'settings'
  | 'guide'
  | 'pause'
  | 'result';

export interface WaveBannerInfo {
  visible: boolean;
  title: string;
  subtitle: string;
  isBoss: boolean;
}

export interface AchievementToast {
  id: string;
  badge: string;
  title: string;
  rewardEggs: number;
}

export interface RunSummary {
  victory: boolean;
  mode: GameMode;
  systemIndex: number;
  waveReached: number;
  score: number;
  starsEarned: number;
  goldenEggsEarned: number;
  killsTotal: number;
  maxCombo: number;
  isHighScore: boolean;
  submitted: boolean;
}

// Navigation & Save signals
export const screenView = signal<ScreenView>('title');
export const activeModal = signal<ActiveModal>(null);
export const saveSignal = signal<SaveData>(createDefaultSave());
export const isTouchDevice = signal<boolean>(false);
export const contextLostBanner = signal<boolean>(false);
export const debugModeEnabled = signal<boolean>(false);

// Leaf-bound composite-only combat HUD signals (zero DOM layout thrash!)
export const hudScore = signal<number>(0);
export const hudLives = signal<number>(3);
export const hudWeaponId = signal<WeaponId>('ion');
export const hudWeaponLevel = signal<number>(1);
export const hudOverdrive = signal<boolean>(false);
export const hudHeatRatio = signal<number>(0); // 0..1
export const hudOverheated = signal<boolean>(false);
export const hudFoodRatio = signal<number>(0); // 0..1
export const hudMissiles = signal<number>(1);
export const hudComboMult = signal<number>(1);
export const hudComboRatio = signal<number>(0);
export const hudShieldActive = signal<boolean>(false);
export const hudShieldSec = signal<number>(0);
export const hudWingmanSec = signal<number>(0);
export const hudHotSauceSec = signal<number>(0);
export const hudChronoSec = signal<number>(0);
export const hudMagnetSec = signal<number>(0);
export const hudFeverStarSec = signal<number>(0);
export const hudWaveLabel = signal<string>('WAVE 1 / 5');
export const hudGoldenEggsRun = signal<number>(0);
export const hudBossActive = signal<boolean>(false);
export const hudBossName = signal<string>('');
export const hudBossHpRatio = signal<number>(1);
export const hudCoolHolding = signal<boolean>(false);

export const waveBanner = signal<WaveBannerInfo>({
  visible: false,
  title: '',
  subtitle: '',
  isBoss: false,
});

export const achievementToast = signal<AchievementToast | null>(null);
export const runSummary = signal<RunSummary | null>(null);
export const debugTelemetry = signal<
  (RenderTelemetry & {
    enemies: number;
    playerBullets: number;
    enemyBullets: number;
    pickups: number;
    arenaDesc: string;
    swStatus: string;
  }) | null
>(null);
