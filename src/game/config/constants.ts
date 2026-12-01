export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

export const POOL_CAPS = {
  playerBullets: 512,
  enemyBullets: 512,
  enemies: 128,
  pickups: 128,
  particles: 1024,
  floatingTexts: 64,
} as const;

export const GRID_COLS = 16;
export const GRID_ROWS = 12;
export const GRID_CELLS = GRID_COLS * GRID_ROWS;

export const PLAYER_CONSTANTS = {
  hitboxRadius: 14,
  visualRadius: 28,
  baseMagnetRadius: 88,
  keyboardSpeed: 640,
  mouseMaxSpeed: 2400,
  spawnInvulnSec: 2.6,
  respawnDelaySec: 0.75,
  shieldDurationSec: 12,
  baseLives: 3,
  maxLives: 6,
  deathLevelPenalty: 2,
} as const;

export const HEAT_CONSTANTS = {
  max: 100,
  guardThreshold: 91,
  warningThreshold: 74,
  lockoutSec: 1.55,
  baseCoolPerSec: 54,
  coolGraceSec: 0.2,
  fastCoolMul: 1.45,
  overdriveFreeSec: 3.2,
} as const;

export const COMBO_CONSTANTS = {
  decaySec: 3.6,
  tiers: [0, 6, 16, 30] as readonly number[],
  multipliers: [1, 2, 4, 8] as readonly number[],
} as const;

export const POWERUP_CONSTANTS = {
  wingmanDurationSec: 14,
  wingmanFireIntervalSec: 0.28,
  wingmanDamage: 16,
  hotSauceDurationSec: 10,
  hotSauceDamageMul: 2.0,
  chronoDurationSec: 7,
  chronoTimeScale: 0.4,
  magnetDurationSec: 12,
  magnetBoostRadius: 1100,
  empStunSec: 2.5,
  empEnemyDamage: 48,
  empBossDamage: 110,
  feverStarDurationSec: 10,
  feverStarScoreMul: 2,
} as const;

export const MISSILE_CONSTANTS = {
  baseFoodRequired: 25,
  foodPerSystemScale: 3,
  maxMissilesDefault: 5,
  flightSec: 0.42,
  blastRadius: 1200,
  bossDamage: 320,
  enemyDamage: 480,
  debounceMs: 250,
} as const;

export const HUD_RESERVE_PX = {
  topPortrait: 70,
  bottomPortrait: 86,
  topLandscape: 56,
  bottomLandscape: 52,
} as const;

export type DifficultyId = 'recruit' | 'veteran' | 'superstar';

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  enemyHpMul: number;
  eggSpeedMul: number;
  fireRateMul: number;
  dropRateMul: number;
  scoreMul: number;
  extraLives: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  recruit: {
    id: 'recruit',
    label: 'Recruit',
    subtitle: 'Relaxed egg speed & generous drops',
    enemyHpMul: 0.85,
    eggSpeedMul: 0.78,
    fireRateMul: 0.75,
    dropRateMul: 1.25,
    scoreMul: 0.85,
    extraLives: 1,
  },
  veteran: {
    id: 'veteran',
    label: 'Veteran',
    subtitle: 'Classic balanced Chicken Invaders arcade',
    enemyHpMul: 1.0,
    eggSpeedMul: 1.0,
    fireRateMul: 1.0,
    dropRateMul: 1.0,
    scoreMul: 1.0,
    extraLives: 0,
  },
  superstar: {
    id: 'superstar',
    label: 'Superstar',
    subtitle: 'Relentless barrages & 1.5× score multiplier',
    enemyHpMul: 1.25,
    eggSpeedMul: 1.22,
    fireRateMul: 1.32,
    dropRateMul: 0.9,
    scoreMul: 1.5,
    extraLives: 0,
  },
};

export const COLORS = {
  cosmicVoid: 0x0b0d24,
  stellarPlate: 0x161b42,
  celRim: 0x3d4c96,
  yolkGold: 0xffc72c,
  plasmaCyan: 0x22e5ff,
  novaMagenta: 0xff3b7f,
  eggshellWhite: 0xf7f9ff,
  comicInk: 0x120e24,
  emeraldNeon: 0x28f08e,
  crimsonIon: 0xff4655,
  cobaltHyper: 0x9b5cff,
  amberVulcan: 0xff9f1c,
} as const;
