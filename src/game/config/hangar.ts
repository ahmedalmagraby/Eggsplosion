export type ChassisId = 'interceptor' | 'valkyrie' | 'brimstone';
export type SkinId = 'cobalt' | 'solar' | 'magenta' | 'emerald' | 'obsidian' | 'royal';
export type TrailId = 'plasma_blue' | 'solar_flame' | 'prism_rainbow' | 'electric_violet';

export interface ChassisConfig {
  id: ChassisId;
  name: string;
  tagline: string;
  cost: number;
  coolMul: number;
  magnetMul: number;
  damageMul: number;
  startShield: boolean;
  startMissiles: number;
  maxMissiles: number;
  baseLives: number;
  wingSpanScale: number;
}

export interface SkinConfig {
  id: SkinId;
  name: string;
  cost: number;
  primaryHex: number;
  secondaryHex: number;
  cockpitHex: number;
  cssSwatch: string;
}

export interface TrailConfig {
  id: TrailId;
  name: string;
  cost: number;
  coreHex: number;
  outerHex: number;
  rainbow?: boolean;
  cssSwatch: string;
}

export interface AchievementConfig {
  id: string;
  title: string;
  desc: string;
  rewardEggs: number;
  badge: string;
}

export const CHASSIS_LIST: readonly ChassisConfig[] = [
  {
    id: 'interceptor',
    name: 'Interceptor MK-I',
    tagline: 'Balanced agility, crisp cooling & reliable missile rack.',
    cost: 0,
    coolMul: 1.0,
    magnetMul: 1.0,
    damageMul: 1.0,
    startShield: false,
    startMissiles: 1,
    maxMissiles: 5,
    baseLives: 3,
    wingSpanScale: 1.0,
  },
  {
    id: 'valkyrie',
    name: 'Cryo-Valkyrie',
    tagline: '+28% faster cooling & +45% pickup magnet; nimble 4-missile rack.',
    cost: 160,
    coolMul: 1.28,
    magnetMul: 1.45,
    damageMul: 0.98,
    startShield: false,
    startMissiles: 1,
    maxMissiles: 4,
    baseLives: 3,
    wingSpanScale: 1.12,
  },
  {
    id: 'brimstone',
    name: 'Brimstone Heavy',
    tagline: 'Starts shielded + 2 Mega-Missiles & +12% firepower; warmer barrels.',
    cost: 280,
    coolMul: 0.88,
    magnetMul: 1.05,
    damageMul: 1.12,
    startShield: true,
    startMissiles: 2,
    maxMissiles: 6,
    baseLives: 3,
    wingSpanScale: 1.08,
  },
] as const;

export const SKIN_LIST: readonly SkinConfig[] = [
  {
    id: 'cobalt',
    name: 'Cosmic Cobalt',
    cost: 0,
    primaryHex: 0x3b82ff,
    secondaryHex: 0x22e5ff,
    cockpitHex: 0xfff0a8,
    cssSwatch: 'linear-gradient(135deg, #3B82FF, #22E5FF)',
  },
  {
    id: 'solar',
    name: 'Solar Gold',
    cost: 75,
    primaryHex: 0xffc72c,
    secondaryHex: 0xff6b2b,
    cockpitHex: 0x22e5ff,
    cssSwatch: 'linear-gradient(135deg, #FFC72C, #FF6B2B)',
  },
  {
    id: 'magenta',
    name: 'Supernova',
    cost: 100,
    primaryHex: 0xff3b7f,
    secondaryHex: 0xb46bff,
    cockpitHex: 0x9ef7ff,
    cssSwatch: 'linear-gradient(135deg, #FF3B7F, #B46BFF)',
  },
  {
    id: 'emerald',
    name: 'Emerald Ace',
    cost: 100,
    primaryHex: 0x28f08e,
    secondaryHex: 0x22e5ff,
    cockpitHex: 0xffe066,
    cssSwatch: 'linear-gradient(135deg, #28F08E, #22E5FF)',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Ops',
    cost: 150,
    primaryHex: 0x3a4366,
    secondaryHex: 0xff4655,
    cockpitHex: 0x22e5ff,
    cssSwatch: 'linear-gradient(135deg, #3A4366, #FF4655)',
  },
  {
    id: 'royal',
    name: 'Royal Omelette',
    cost: 220,
    primaryHex: 0xf7f9ff,
    secondaryHex: 0xffc72c,
    cockpitHex: 0xff3b7f,
    cssSwatch: 'linear-gradient(135deg, #F7F9FF, #FFC72C)',
  },
] as const;

export const TRAIL_LIST: readonly TrailConfig[] = [
  {
    id: 'plasma_blue',
    name: 'Plasma Cyan',
    cost: 0,
    coreHex: 0xe6fbff,
    outerHex: 0x22e5ff,
    cssSwatch: 'linear-gradient(90deg, #22E5FF, #E6FBFF)',
  },
  {
    id: 'solar_flame',
    name: 'Solar Flare',
    cost: 60,
    coreHex: 0xfff3b0,
    outerHex: 0xff6b1a,
    cssSwatch: 'linear-gradient(90deg, #FF6B1A, #FFF3B0)',
  },
  {
    id: 'electric_violet',
    name: 'Hyper Violet',
    cost: 90,
    coreHex: 0xf0d6ff,
    outerHex: 0x9b5cff,
    cssSwatch: 'linear-gradient(90deg, #9B5CFF, #F0D6FF)',
  },
  {
    id: 'prism_rainbow',
    name: 'Prism Afterburn',
    cost: 180,
    coreHex: 0xffffff,
    outerHex: 0xff3b7f,
    rainbow: true,
    cssSwatch: 'linear-gradient(90deg, #FF3B7F, #FFC72C, #28F08E, #22E5FF)',
  },
] as const;

export const ACHIEVEMENTS: readonly AchievementConfig[] = [
  { id: 'first_omelette', title: 'First Omelette', desc: 'Defeat your first 25 chickens.', rewardEggs: 15, badge: '🍳' },
  { id: 'mother_down', title: 'Coop Liberator', desc: 'Defeat Mother Clucker in The Solar Coop.', rewardEggs: 25, badge: '🏆' },
  { id: 'fever_8x', title: 'Fever Pitch', desc: 'Reach a x8 Combo Fever multiplier.', rewardEggs: 30, badge: '🔥' },
  { id: 'max_overdrive', title: 'Max Overdrive', desc: 'Upgrade any weapon to Level 10 and collect an Overdrive gift.', rewardEggs: 35, badge: '⚡' },
  { id: 'egg_cracker', title: 'Egg-Cracker', desc: 'Launch a Mega-Missile that clears 10+ enemies at once.', rewardEggs: 25, badge: '🚀' },
  { id: 'untouchable', title: 'Untouchable Ace', desc: 'Clear an entire Star System without losing a life.', rewardEggs: 50, badge: '🛡️' },
  { id: 'weapon_master', title: 'Arsenal Collector', desc: 'Fire all 5 weapon types during a single run.', rewardEggs: 30, badge: '🎯' },
  { id: 'cryo_cleared', title: 'Ice Breaker', desc: 'Clear Cryo-Yolk Belt.', rewardEggs: 30, badge: '❄️' },
  { id: 'magma_cleared', title: 'Rooster Melter', desc: 'Clear Magma Roost.', rewardEggs: 40, badge: '🌋' },
  { id: 'neon_cleared', title: 'Relic Cracker', desc: 'Defeat The Great Egg-Splosion.', rewardEggs: 50, badge: '🥚' },
  { id: 'emperor_deposed', title: 'Emperor Deposed', desc: 'Complete all 5 Galactic Campaign Systems.', rewardEggs: 100, badge: '👑' },
  { id: 'endless_10', title: 'Infinite Cluckdown', desc: 'Reach Wave 10 in Endless Arcade Mode.', rewardEggs: 60, badge: '♾️' },
] as const;

export function getChassis(id: ChassisId): ChassisConfig {
  return CHASSIS_LIST.find((c) => c.id === id) ?? CHASSIS_LIST[0]!;
}
export function getSkin(id: SkinId): SkinConfig {
  return SKIN_LIST.find((s) => s.id === id) ?? SKIN_LIST[0]!;
}
export function getTrail(id: TrailId): TrailConfig {
  return TRAIL_LIST.find((t) => t.id === id) ?? TRAIL_LIST[0]!;
}
