export type WeaponId = 'ion' | 'neutron' | 'hyper' | 'voltaic' | 'vulcan';

export const WEAPON_IDS: readonly WeaponId[] = [
  'ion',
  'neutron',
  'hyper',
  'voltaic',
  'vulcan',
] as const;

export interface WeaponLevelSpec {
  level: number;
  streams: number;
  spreadDeg: number;
  damage: number;
  cooldown: number;
  heat: number;
  speed: number;
  boltRadius: number;
  pierce: number;
  chains: number;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  emblem: string;
  colorHex: number;
  cssColor: string;
  glowHex: number;
  description: string;
  isHitscanArc?: boolean;
  voltaicConeRad?: number;
  voltaicRange?: number;
  voltaicChainRadius?: number;
  voltaicSoloBonus?: number;
  homingTurnRate?: number;
  jitterDeg?: number;
  levels: readonly WeaponLevelSpec[];
}

function makeLevels(
  builder: (lvl: number) => Omit<WeaponLevelSpec, 'level'>,
): WeaponLevelSpec[] {
  const arr: WeaponLevelSpec[] = [];
  for (let lvl = 1; lvl <= 11; lvl++) {
    arr.push({ level: lvl, ...builder(lvl) });
  }
  return arr;
}

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  ion: {
    id: 'ion',
    name: 'Ion Blaster',
    emblem: 'I',
    colorHex: 0xff4655,
    cssColor: '#FF4655',
    glowHex: 0xff8a7a,
    description: 'Balanced twin-to-five rapid plasma streams with crisp cooling.',
    levels: makeLevels((l) => {
      const streams = l <= 1 ? 1 : l <= 3 ? 2 : l <= 5 ? 3 : l <= 8 ? 4 : l <= 10 ? 5 : 6;
      return {
        streams,
        spreadDeg: streams <= 2 ? 0 : Math.min(22, (streams - 1) * 5.2),
        damage: 11 + l * 1.9 + (l === 11 ? 5 : 0),
        cooldown: Math.max(0.115, 0.17 - l * 0.0045),
        heat: 4.0 + l * 0.22,
        speed: 1020 + l * 18,
        boltRadius: 7 + (l >= 6 ? 1.5 : 0),
        pierce: 0,
        chains: 0,
      };
    }),
  },
  neutron: {
    id: 'neutron',
    name: 'Neutron Spread',
    emblem: 'N',
    colorHex: 0x28f08e,
    cssColor: '#28F08E',
    glowHex: 0x88ffd0,
    description: 'Wide emerald energy fan built to clear full chicken phalanxes.',
    levels: makeLevels((l) => {
      const streams = Math.min(9, 2 + Math.floor((l * 7) / 10));
      return {
        streams,
        spreadDeg: Math.min(48, 12 + streams * 4.4),
        damage: 8.5 + l * 1.45 + (l === 11 ? 4 : 0),
        cooldown: Math.max(0.145, 0.21 - l * 0.005),
        heat: 4.8 + l * 0.28,
        speed: 920 + l * 14,
        boltRadius: 6.5,
        pierce: 0,
        chains: 0,
      };
    }),
  },
  hyper: {
    id: 'hyper',
    name: 'Hyper Plasma',
    emblem: 'P',
    colorHex: 0x9b5cff,
    cssColor: '#9B5CFF',
    glowHex: 0xd4a8ff,
    description: 'High-velocity piercing violet bolts with gentle convergence that shred armor & bosses.',
    homingTurnRate: 1.5,
    levels: makeLevels((l) => {
      const streams = l <= 2 ? 1 : l <= 5 ? 2 : l <= 9 ? 3 : 4;
      return {
        streams,
        spreadDeg: streams <= 1 ? 0 : 7 + streams * 2.5,
        damage: 18 + l * 3.4 + (l === 11 ? 8 : 0),
        cooldown: Math.max(0.165, 0.24 - l * 0.006),
        heat: 6.2 + l * 0.34,
        speed: 1240 + l * 22,
        boltRadius: 8.5,
        pierce: l >= 7 ? 2 : 1,
        chains: 0,
      };
    }),
  },
  voltaic: {
    id: 'voltaic',
    name: 'Voltaic Fryer',
    emblem: 'V',
    colorHex: 0x22e5ff,
    cssColor: '#22E5FF',
    glowHex: 0xa6f7ff,
    description: 'Instant-hit 10Hz electric arcs chaining across nearby chickens (+45% solo-boss focus).',
    isHitscanArc: true,
    voltaicConeRad: (24 * Math.PI) / 180,
    voltaicRange: 560,
    voltaicChainRadius: 185,
    voltaicSoloBonus: 1.45,
    levels: makeLevels((l) => ({
      streams: 1,
      spreadDeg: 0,
      damage: 11.5 + l * 2.5 + (l === 11 ? 7 : 0),
      cooldown: 0.1, // crisp 10Hz discrete pulses
      heat: 3.4 + l * 0.17,
      speed: 0,
      boltRadius: 0,
      pierce: 0,
      chains: Math.min(6, 1 + Math.floor((l + 1) / 2)),
    })),
  },
  vulcan: {
    id: 'vulcan',
    name: 'Vulcan Shredder',
    emblem: 'S',
    colorHex: 0xff9f1c,
    cssColor: '#FF9F1C',
    glowHex: 0xffe082,
    description: 'Ultra-high RPM amber tracer stream — devastating short bursts with rapid venting.',
    jitterDeg: 5.5,
    levels: makeLevels((l) => {
      const streams = l <= 2 ? 1 : l <= 6 ? 2 : l <= 9 ? 3 : 4;
      return {
        streams,
        spreadDeg: streams <= 1 ? 0 : 4.5 + streams * 2.2,
        damage: 6.4 + l * 1.1 + (l === 11 ? 3 : 0),
        cooldown: Math.max(0.062, 0.092 - l * 0.0025),
        heat: 2.3 + l * 0.11,
        speed: 1160 + l * 16,
        boltRadius: 5.5,
        pierce: 0,
        chains: 0,
      };
    }),
  },
};

export function getWeaponLevelSpec(weaponId: WeaponId, level: number): WeaponLevelSpec {
  const cfg = WEAPONS[weaponId];
  const clamped = Math.max(1, Math.min(cfg.levels.length, Math.round(level)));
  return cfg.levels[clamped - 1]!;
}
