import type { BossId } from '../config/bosses.ts';
import type { DifficultyId } from '../config/constants.ts';
import type { EnemyArchetype, EnemyProjectileKind } from '../config/enemies.ts';
import type { ChassisId, SkinId, TrailId } from '../config/hangar.ts';
import type { WeaponId } from '../config/weapons.ts';

export interface SafeInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ArenaMetrics {
  viewportWidth: number;
  viewportHeight: number;
  worldWidth: number;
  worldHeight: number;
  playableLeft: number;
  playableRight: number;
  playableTop: number;
  playableBottom: number;
  layout: 'portrait' | 'landscape';
  scaleToScreen: number;
  offsetX: number;
  offsetY: number;
  /** Gentle scaling factor sqrt(playableHeight / 900) for orientation speed parity */
  speedParityMul: number;
}

export interface InputSnapshot {
  hasPointerTarget: boolean;
  targetX: number;
  targetY: number;
  /** Relative delta movement in world units (used by mobile relative touch-drag) */
  deltaX: number;
  deltaY: number;
  /** Normalized directional axis (-1..1) from Keyboard / Gamepad */
  axisX: number;
  axisY: number;
  firing: boolean;
  /** Optional explicit cool-vent pause while steering on mobile */
  coolHold: boolean;
  launchMissile: boolean;
  smartHeatGuard: boolean;
}

export interface PlayerEntity {
  id: number;
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  prevRot: number;
  bank: number; // -1..1 visual roll
  radius: number;
  lives: number;
  maxLives: number;
  shieldTimer: number;
  wingmanTimer: number;
  wingmanFireCooldown: number;
  hotSauceTimer: number;
  chronoTimer: number;
  magnetTimer: number;
  feverStarTimer: number;
  invulnTimer: number;
  respawnTimer: number;
  weaponId: WeaponId;
  weaponLevel: number; // 1..10 (11 = overdrive burst)
  heat: number; // 0..100
  overheated: boolean;
  overheatTimer: number;
  coolGraceTimer: number;
  overdriveFreeTimer: number;
  fireCooldown: number;
  missiles: number;
  maxMissiles: number;
  food: number;
  foodRequired: number;
  recoil: number;
  hitFlash: number;
  chassisId: ChassisId;
  skinId: SkinId;
  trailId: TrailId;
  coolMul: number;
  magnetRadius: number;
  damageMul: number;
  weaponsUsedMask: number;
}

export interface PlayerBullet {
  active: boolean;
  id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  prevRot: number;
  radius: number;
  damage: number;
  weaponId: WeaponId;
  pierceLeft: number;
  lastHitEnemyId: number;
  homingRate: number;
  age: number;
  maxAge: number;
  colorHex: number;
  glowHex: number;
}

export type EnemyAIState =
  | 'entering'
  | 'formation'
  | 'telegraph'
  | 'diving'
  | 'sweeping'
  | 'hazard';

export interface EnemyEntity {
  active: boolean;
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  prevRot: number;
  radius: number;
  hp: number;
  maxHp: number;
  score: number;
  slotIndex: number;
  homeX: number;
  homeY: number;
  startX: number;
  startY: number;
  enterProgress: number;
  enterDuration: number;
  phaseOffset: number;
  animTime: number;
  fireTimer: number;
  aiState: EnemyAIState;
  stateTimer: number;
  diveTargetX: number;
  diveTargetY: number;
  hitFlash: number;
  shockTimer: number;
  stunTimer: number;
  wingPhase: number;
  armorStage: number; // 0 = intact, 1 = cracked, 2 = heavy crack
}

export interface EnemyBullet {
  active: boolean;
  id: number;
  kind: EnemyProjectileKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  prevRot: number;
  radius: number;
  age: number;
  maxAge: number;
  splitDone: boolean;
  homingTimer: number;
}

export type PickupKind =
  | 'gift'
  | 'drumstick'
  | 'roast'
  | 'golden_egg'
  | 'shield'
  | 'life'
  | 'wingman'
  | 'hot_sauce'
  | 'chrono'
  | 'magnet'
  | 'emp'
  | 'fever_star';

export interface PickupEntity {
  active: boolean;
  id: number;
  kind: PickupKind;
  weaponId: WeaponId;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  prevRot: number;
  age: number;
  value: number;
}

export interface ActiveMissile {
  active: boolean;
  ownerId: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  duration: number;
}

export interface BossPartState {
  id: string;
  label: string;
  offsetX: number;
  offsetY: number;
  worldX: number;
  worldY: number;
  radius: number;
  hp: number;
  maxHp: number;
  active: boolean;
  destructible: boolean;
  shieldsCore: boolean;
  hitFlash: number;
}

export interface BossBeamState {
  active: boolean;
  telegraphTimer: number;
  activeTimer: number;
  originX: number;
  originY: number;
  angle: number;
  width: number;
  sweepSpeed: number;
}

export interface BossState {
  active: boolean;
  bossId: BossId;
  name: string;
  title: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  rot: number;
  prevRot: number;
  radius: number;
  hp: number;
  maxHp: number;
  phase: 1 | 2 | 3;
  state: 'entering' | 'fighting' | 'dying';
  stateTimer: number;
  attackIndex: number;
  attackTimer: number;
  hitFlash: number;
  wingPhase: number;
  enraged: boolean;
  parts: BossPartState[];
  beams: BossBeamState[];
}

export interface VoltaicArcSnapshot {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  ttl: number;
  maxTtl: number;
  colorHex: number;
  isSoloOvercharge: boolean;
}

export interface HazardWarning {
  x: number;
  ttl: number;
  maxTtl: number;
  archetype: EnemyArchetype;
}

export type GameMode = 'title_bg' | 'campaign' | 'endless';

export interface RunConfig {
  mode: GameMode;
  systemIndex: number;
  difficulty: DifficultyId;
  chassisId: ChassisId;
  skinId: SkinId;
  trailId: TrailId;
  seed?: number;
}

export type SimEvent =
  | { type: 'weapon_fire'; weaponId: WeaponId; x: number; y: number; level: number }
  | { type: 'voltaic_zap'; x: number; y: number; chains: number; soloOvercharge: boolean }
  | { type: 'enemy_hit'; x: number; y: number; armored: boolean; colorHex: number }
  | {
      type: 'enemy_kill';
      x: number;
      y: number;
      archetype: EnemyArchetype;
      score: number;
      featherTintHex: number;
      isHazard: boolean;
    }
  | { type: 'armor_crack'; x: number; y: number }
  | { type: 'player_hit'; x: number; y: number; shieldAbsorbed: boolean }
  | { type: 'player_death'; x: number; y: number }
  | { type: 'pickup_collect'; kind: PickupKind; x: number; y: number; label: string; colorHex: number }
  | { type: 'weapon_upgrade'; weaponId: WeaponId; level: number; x: number; y: number; switched: boolean }
  | { type: 'overdrive_trigger'; x: number; y: number }
  | { type: 'overheat_start'; x: number; y: number }
  | { type: 'missile_launch'; x: number; y: number }
  | { type: 'missile_detonate'; x: number; y: number; kills: number; bulletsCleared: number }
  | { type: 'emp_pulse'; x: number; y: number; bulletsCleared: number; stunnedCount: number }
  | { type: 'wave_start'; waveNumber: number; title: string; subtitle: string; isBoss: boolean }
  | { type: 'wave_clear'; waveNumber: number; bonus: number }
  | { type: 'boss_warning'; bossId: BossId; name: string; title: string }
  | { type: 'boss_phase'; phase: 2 | 3; x: number; y: number }
  | { type: 'boss_part_break'; x: number; y: number; label: string }
  | { type: 'boss_defeat'; bossId: BossId; x: number; y: number; score: number; goldenEggs: number }
  | { type: 'system_clear'; systemIndex: number; stars: number; score: number; goldenEggs: number }
  | { type: 'game_over'; score: number; wave: number; goldenEggs: number }
  | { type: 'combo_tier_up'; multiplier: number; x: number; y: number }
  | { type: 'kamikaze_telegraph'; x: number; y: number }
  | { type: 'achievement_trigger'; id: string };

export interface SimState {
  mode: GameMode;
  difficulty: DifficultyId;
  systemIndex: number;
  waveIndex: number; // 0-based inside system or endless count
  waveTotal: number;
  waveTitle: string;
  waveSubtitle: string;
  endlessTier: number;
  score: number;
  comboCount: number;
  comboTimer: number;
  comboMultiplier: number;
  maxComboMultiplier: number;
  goldenEggsEarned: number;
  killsTotal: number;
  livesLostInRun: number;
  runTime: number;
  simTick: number;
  paused: boolean;
  gameOver: boolean;
  victory: boolean;
  starsEarned: number;
  waveState: 'intro' | 'active' | 'clearing' | 'victory_delay';
  waveTimer: number;
  warpFactor: number; // 0 = normal cruise, 1 = hyper warp streaks
  hitstopTimer: number;
  screenShakeReq: number;
  arena: ArenaMetrics;
  players: PlayerEntity[];
  activeMissiles: ActiveMissile[];
  boss: BossState;
  voltaicArcs: VoltaicArcSnapshot[];
  hazardWarnings: HazardWarning[];
  /** Formation choreography state */
  formationTime: number;
  formationKind: string;
  hazardSpawnTimer: number;
  hazardRemaining: number;
  ufoSpawnTimer: number;
  ufoRemaining: number;
  enemyHpScale: number;
  enemyFireScale: number;
  giftsDroppedThisWave: number;
  lastTelemetry: {
    activeEnemies: number;
    activePlayerBullets: number;
    activeEnemyBullets: number;
    activePickups: number;
  };
}
