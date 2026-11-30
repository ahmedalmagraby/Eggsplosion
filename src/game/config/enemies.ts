export type EnemyArchetype =
  | 'clucker'
  | 'chick'
  | 'armored'
  | 'kamikaze'
  | 'toxic'
  | 'ufo'
  | 'cryo'
  | 'asteroid'
  | 'comet';

export type EnemyProjectileKind =
  | 'egg'
  | 'toxic_egg'
  | 'toxic_splat'
  | 'cryo_icicle'
  | 'plasma_orb'
  | 'feather_knife'
  | 'boss_beam_orb'
  | 'homing_rocket';

export interface EnemyArchetypeConfig {
  id: EnemyArchetype;
  name: string;
  baseHp: number;
  radius: number;
  score: number;
  tintHex: number;
  accentHex: number;
  featherTintHex: number;
  fireCooldownMin: number;
  fireCooldownMax: number;
  eggSpeed: number;
  projectileKind: EnemyProjectileKind;
  dropChance: number;
  giftWeight: number;
  roastWeight: number;
  goldenEggWeight: number;
  shieldWeight: number;
  isHazard?: boolean;
  armorStages?: number;
}

export const ENEMY_ARCHETYPES: Record<EnemyArchetype, EnemyArchetypeConfig> = {
  clucker: {
    id: 'clucker',
    name: 'Space Clucker',
    baseHp: 22,
    radius: 23,
    score: 150,
    tintHex: 0xff5a67,
    accentHex: 0xffe48f,
    featherTintHex: 0xff808b,
    fireCooldownMin: 3.0,
    fireCooldownMax: 6.2,
    eggSpeed: 235,
    projectileKind: 'egg',
    dropChance: 0.42,
    giftWeight: 0.14,
    roastWeight: 0.04,
    goldenEggWeight: 0.18,
    shieldWeight: 0.03,
  },
  chick: {
    id: 'chick',
    name: 'Cadet Chick',
    baseHp: 12,
    radius: 17,
    score: 100,
    tintHex: 0xffdc4e,
    accentHex: 0xff9f1c,
    featherTintHex: 0xffe875,
    fireCooldownMin: 4.0,
    fireCooldownMax: 7.5,
    eggSpeed: 220,
    projectileKind: 'egg',
    dropChance: 0.34,
    giftWeight: 0.11,
    roastWeight: 0.02,
    goldenEggWeight: 0.14,
    shieldWeight: 0.02,
  },
  armored: {
    id: 'armored',
    name: 'Armored Rooster',
    baseHp: 78,
    radius: 26,
    score: 360,
    tintHex: 0x8ea3c9,
    accentHex: 0x22e5ff,
    featherTintHex: 0xb9cce8,
    fireCooldownMin: 2.8,
    fireCooldownMax: 5.4,
    eggSpeed: 255,
    projectileKind: 'egg',
    dropChance: 0.68,
    giftWeight: 0.2,
    roastWeight: 0.18,
    goldenEggWeight: 0.24,
    shieldWeight: 0.06,
    armorStages: 2,
  },
  kamikaze: {
    id: 'kamikaze',
    name: 'Kamikaze Pilot',
    baseHp: 30,
    radius: 22,
    score: 280,
    tintHex: 0xff7b2e,
    accentHex: 0xfff0a8,
    featherTintHex: 0xff9f52,
    fireCooldownMin: 4.5,
    fireCooldownMax: 8.0,
    eggSpeed: 270,
    projectileKind: 'egg',
    dropChance: 0.48,
    giftWeight: 0.16,
    roastWeight: 0.08,
    goldenEggWeight: 0.22,
    shieldWeight: 0.04,
  },
  toxic: {
    id: 'toxic',
    name: 'Toxic Egg-Bomber',
    baseHp: 40,
    radius: 24,
    score: 300,
    tintHex: 0x52eb67,
    accentHex: 0xd0ff6b,
    featherTintHex: 0x7eff8c,
    fireCooldownMin: 2.9,
    fireCooldownMax: 5.5,
    eggSpeed: 215,
    projectileKind: 'toxic_egg',
    dropChance: 0.52,
    giftWeight: 0.16,
    roastWeight: 0.1,
    goldenEggWeight: 0.22,
    shieldWeight: 0.04,
  },
  ufo: {
    id: 'ufo',
    name: 'UFO Saucer Hen',
    baseHp: 115,
    radius: 30,
    score: 650,
    tintHex: 0xb46bff,
    accentHex: 0x22e5ff,
    featherTintHex: 0xd39eff,
    fireCooldownMin: 1.5,
    fireCooldownMax: 2.4,
    eggSpeed: 315,
    projectileKind: 'plasma_orb',
    dropChance: 1.0, // Guaranteed juicy drop!
    giftWeight: 0.55,
    roastWeight: 0.35,
    goldenEggWeight: 0.1,
    shieldWeight: 0.12,
  },
  cryo: {
    id: 'cryo',
    name: 'Cryo Hen',
    baseHp: 46,
    radius: 24,
    score: 320,
    tintHex: 0x45d8ff,
    accentHex: 0xe6fbff,
    featherTintHex: 0x8ce8ff,
    fireCooldownMin: 2.6,
    fireCooldownMax: 4.8,
    eggSpeed: 335,
    projectileKind: 'cryo_icicle',
    dropChance: 0.55,
    giftWeight: 0.18,
    roastWeight: 0.12,
    goldenEggWeight: 0.22,
    shieldWeight: 0.06,
  },
  asteroid: {
    id: 'asteroid',
    name: 'Cosmic Asteroid',
    baseHp: 56,
    radius: 28,
    score: 180,
    tintHex: 0x8c7b96,
    accentHex: 0xb4a4bf,
    featherTintHex: 0x9b8ca6,
    fireCooldownMin: 999,
    fireCooldownMax: 999,
    eggSpeed: 0,
    projectileKind: 'egg',
    dropChance: 0.26,
    giftWeight: 0.12,
    roastWeight: 0.0,
    goldenEggWeight: 0.35,
    shieldWeight: 0.05,
    isHazard: true,
  },
  comet: {
    id: 'comet',
    name: 'Flaming Egg-Comet',
    baseHp: 38,
    radius: 24,
    score: 240,
    tintHex: 0xff6230,
    accentHex: 0xffe46b,
    featherTintHex: 0xff9248,
    fireCooldownMin: 999,
    fireCooldownMax: 999,
    eggSpeed: 0,
    projectileKind: 'egg',
    dropChance: 0.34,
    giftWeight: 0.16,
    roastWeight: 0.04,
    goldenEggWeight: 0.32,
    shieldWeight: 0.06,
    isHazard: true,
  },
};
