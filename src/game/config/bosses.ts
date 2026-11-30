export type BossId =
  | 'mother_clucker'
  | 'yolk_cruiser'
  | 'cyber_rooster'
  | 'great_eggsplosion'
  | 'emperor_henperor';

export interface BossPartSpec {
  id: string;
  label: string;
  offsetX: number;
  offsetY: number;
  radius: number;
  hp: number;
  destructible: boolean;
  /** If true, destroys or weakens boss shield when broken */
  shieldsCore?: boolean;
}

export interface BossConfig {
  id: BossId;
  systemIndex: number; // 0..4
  name: string;
  title: string;
  baseHp: number;
  radius: number;
  score: number;
  goldenEggs: number;
  portraitPath: string;
  primaryHex: number;
  secondaryHex: number;
  accentHex: number;
  phaseThresholds: readonly [number, number]; // e.g. [0.66, 0.33]
  parts: readonly BossPartSpec[];
}

export const BOSSES: Record<BossId, BossConfig> = {
  mother_clucker: {
    id: 'mother_clucker',
    systemIndex: 0,
    name: 'Mother Clucker',
    title: 'Matriarch of the Solar Coop',
    baseHp: 1450,
    radius: 68,
    score: 12000,
    goldenEggs: 45,
    portraitPath: 'art/boss-1.webp',
    primaryHex: 0xff5a67,
    secondaryHex: 0xffc72c,
    accentHex: 0xfff0a8,
    phaseThresholds: [0.66, 0.33],
    parts: [
      {
        id: 'left_harness',
        label: 'Port Brass Cannon',
        offsetX: -66,
        offsetY: 16,
        radius: 26,
        hp: 340,
        destructible: true,
      },
      {
        id: 'right_harness',
        label: 'Starboard Brass Cannon',
        offsetX: 66,
        offsetY: 16,
        radius: 26,
        hp: 340,
        destructible: true,
      },
    ],
  },
  yolk_cruiser: {
    id: 'yolk_cruiser',
    systemIndex: 1,
    name: "Captain Egg-Beard's Yolk Cruiser",
    title: 'Dreadnought of the Cryo-Yolk Belt',
    baseHp: 2100,
    radius: 74,
    score: 18000,
    goldenEggs: 65,
    portraitPath: 'art/boss-2.webp',
    primaryHex: 0x38d6ff,
    secondaryHex: 0x203b7a,
    accentHex: 0x9ef7ff,
    phaseThresholds: [0.66, 0.33],
    parts: [
      {
        id: 'port_turret',
        label: 'Cryo Wing Turret L',
        offsetX: -82,
        offsetY: 10,
        radius: 28,
        hp: 520,
        destructible: true,
      },
      {
        id: 'starboard_turret',
        label: 'Cryo Wing Turret R',
        offsetX: 82,
        offsetY: 10,
        radius: 28,
        hp: 520,
        destructible: true,
      },
    ],
  },
  cyber_rooster: {
    id: 'cyber_rooster',
    systemIndex: 2,
    name: 'Cyber-Rooster Mk.IV',
    title: 'Apex Mecha of Magma Roost',
    baseHp: 2800,
    radius: 72,
    score: 25000,
    goldenEggs: 90,
    portraitPath: 'art/boss-3.webp',
    primaryHex: 0xff5a26,
    secondaryHex: 0x454e6b,
    accentHex: 0xffc72c,
    phaseThresholds: [0.66, 0.33],
    parts: [
      {
        id: 'left_claw',
        label: 'Plasma Claw L',
        offsetX: -76,
        offsetY: 28,
        radius: 28,
        hp: 650,
        destructible: true,
      },
      {
        id: 'right_claw',
        label: 'Plasma Claw R',
        offsetX: 76,
        offsetY: 28,
        radius: 28,
        hp: 650,
        destructible: true,
      },
    ],
  },
  great_eggsplosion: {
    id: 'great_eggsplosion',
    systemIndex: 3,
    name: 'The Great Egg-Splosion',
    title: 'Ancient Relic of Neon Feather Nebula',
    baseHp: 3500,
    radius: 78,
    score: 34000,
    goldenEggs: 120,
    portraitPath: 'art/boss-4.webp',
    primaryHex: 0xd94cff,
    secondaryHex: 0xf7f9ff,
    accentHex: 0x22e5ff,
    phaseThresholds: [0.66, 0.33],
    parts: [
      {
        id: 'shell_left',
        label: 'Cosmic Shell Plate L',
        offsetX: -54,
        offsetY: -8,
        radius: 32,
        hp: 760,
        destructible: true,
        shieldsCore: true,
      },
      {
        id: 'shell_right',
        label: 'Cosmic Shell Plate R',
        offsetX: 54,
        offsetY: -8,
        radius: 32,
        hp: 760,
        destructible: true,
        shieldsCore: true,
      },
    ],
  },
  emperor_henperor: {
    id: 'emperor_henperor',
    systemIndex: 4,
    name: 'Emperor Hen-peror IX',
    title: 'Sovereign of the Omelette Singularity',
    baseHp: 4600,
    radius: 82,
    score: 50000,
    goldenEggs: 175,
    portraitPath: 'art/boss-5.webp',
    primaryHex: 0xffc72c,
    secondaryHex: 0xff3b7f,
    accentHex: 0x22e5ff,
    phaseThresholds: [0.68, 0.34],
    parts: [
      {
        id: 'throne_emitter_l',
        label: 'Singularity Emitter L',
        offsetX: -88,
        offsetY: 12,
        radius: 30,
        hp: 920,
        destructible: true,
      },
      {
        id: 'throne_emitter_r',
        label: 'Singularity Emitter R',
        offsetX: 88,
        offsetY: 12,
        radius: 30,
        hp: 920,
        destructible: true,
      },
      {
        id: 'royal_crown',
        label: 'Imperial Aegis Crown',
        offsetX: 0,
        offsetY: -68,
        radius: 26,
        hp: 750,
        destructible: true,
      },
    ],
  },
};

export const BOSS_ORDER: readonly BossId[] = [
  'mother_clucker',
  'yolk_cruiser',
  'cyber_rooster',
  'great_eggsplosion',
  'emperor_henperor',
] as const;
