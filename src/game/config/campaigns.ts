import type { BossId } from './bosses.ts';
import type { EnemyArchetype } from './enemies.ts';

export type FormationKind =
  | 'phalanx'
  | 'sine_swoop'
  | 'asteroid_drift'
  | 'v_wing_dive'
  | 'orbit_ring'
  | 'ufo_escort'
  | 'diagonal_escalator'
  | 'comet_storm'
  | 'double_helix'
  | 'pincer_dive'
  | 'spiral_vortex'
  | 'royal_guard'
  | 'boss';

export interface WaveDefinition {
  title: string;
  subtitle: string;
  formation: FormationKind;
  primaryEnemy: EnemyArchetype;
  secondaryEnemy?: EnemyArchetype;
  count: number;
  hpScale: number;
  fireRateScale: number;
  ufoEscorts?: number;
  hazardDurationSec?: number;
  bossId?: BossId;
}

export interface StarSystemConfig {
  index: number;
  id: string;
  name: string;
  subtitle: string;
  accentCss: string;
  nebulaColorA: readonly [number, number, number];
  nebulaColorB: readonly [number, number, number];
  nebulaColorC: readonly [number, number, number];
  bossId: BossId;
  starThresholds: readonly [number, number, number];
  waves: readonly WaveDefinition[];
}

export const STAR_SYSTEMS: readonly StarSystemConfig[] = [
  {
    index: 0,
    id: 'solar_coop',
    name: 'The Solar Coop',
    subtitle: 'Outer roost where the invasion hatched',
    accentCss: '#FFC72C',
    nebulaColorA: [0.07, 0.09, 0.24],
    nebulaColorB: [0.22, 0.14, 0.42],
    nebulaColorC: [0.85, 0.48, 0.14],
    bossId: 'mother_clucker',
    starThresholds: [18000, 32000, 50000],
    waves: [
      {
        title: 'First Contact',
        subtitle: 'Classic Space Clucker Phalanx',
        formation: 'phalanx',
        primaryEnemy: 'clucker',
        count: 18,
        hpScale: 0.9,
        fireRateScale: 0.85,
      },
      {
        title: 'Hatchling Wave',
        subtitle: 'Twin Sine Swoopers',
        formation: 'sine_swoop',
        primaryEnemy: 'chick',
        secondaryEnemy: 'clucker',
        count: 20,
        hpScale: 1.0,
        fireRateScale: 0.95,
      },
      {
        title: 'Meteor Belt',
        subtitle: 'Dodge & shatter incoming Cosmic Asteroids',
        formation: 'asteroid_drift',
        primaryEnemy: 'asteroid',
        count: 18,
        hpScale: 0.9,
        fireRateScale: 1.0,
        hazardDurationSec: 12,
      },
      {
        title: 'Rooster Vanguard',
        subtitle: 'Dive-Bomber V-Wing + Armored Lead',
        formation: 'v_wing_dive',
        primaryEnemy: 'kamikaze',
        secondaryEnemy: 'armored',
        count: 18,
        hpScale: 1.0,
        fireRateScale: 1.05,
        ufoEscorts: 1,
      },
      {
        title: 'WARNING: BOSS',
        subtitle: 'Mother Clucker Approaches!',
        formation: 'boss',
        primaryEnemy: 'chick',
        count: 1,
        hpScale: 1.0,
        fireRateScale: 1.0,
        bossId: 'mother_clucker',
      },
    ],
  },
  {
    index: 1,
    id: 'cryo_yolk',
    name: 'Cryo-Yolk Belt',
    subtitle: 'Sub-zero glaciers swarming with frost hens',
    accentCss: '#22E5FF',
    nebulaColorA: [0.05, 0.11, 0.26],
    nebulaColorB: [0.08, 0.34, 0.48],
    nebulaColorC: [0.35, 0.18, 0.56],
    bossId: 'yolk_cruiser',
    starThresholds: [26000, 44000, 68000],
    waves: [
      {
        title: 'Frozen Orbit',
        subtitle: 'Rotating Cryo Egg Ring',
        formation: 'orbit_ring',
        primaryEnemy: 'cryo',
        secondaryEnemy: 'chick',
        count: 20,
        hpScale: 1.15,
        fireRateScale: 1.05,
      },
      {
        title: 'Iron Feather Wall',
        subtitle: 'Armored Roosters & Cryo Line',
        formation: 'phalanx',
        primaryEnemy: 'cryo',
        secondaryEnemy: 'armored',
        count: 22,
        hpScale: 1.2,
        fireRateScale: 1.1,
      },
      {
        title: 'Glacial Crossfire',
        subtitle: 'Diagonal Sweeper Squads',
        formation: 'diagonal_escalator',
        primaryEnemy: 'clucker',
        secondaryEnemy: 'kamikaze',
        count: 22,
        hpScale: 1.2,
        fireRateScale: 1.12,
      },
      {
        title: 'Saucer Escort',
        subtitle: 'Twin UFO Command + Cryo Guard',
        formation: 'ufo_escort',
        primaryEnemy: 'cryo',
        secondaryEnemy: 'armored',
        count: 16,
        hpScale: 1.25,
        fireRateScale: 1.15,
        ufoEscorts: 2,
      },
      {
        title: 'WARNING: BOSS',
        subtitle: "Captain Egg-Beard's Yolk Cruiser!",
        formation: 'boss',
        primaryEnemy: 'cryo',
        count: 1,
        hpScale: 1.0,
        fireRateScale: 1.0,
        bossId: 'yolk_cruiser',
      },
    ],
  },
  {
    index: 2,
    id: 'magma_roost',
    name: 'Magma Roost',
    subtitle: 'Volcanic forge of cybernetic poultry',
    accentCss: '#FF6B2B',
    nebulaColorA: [0.16, 0.06, 0.14],
    nebulaColorB: [0.46, 0.12, 0.16],
    nebulaColorC: [0.92, 0.42, 0.12],
    bossId: 'cyber_rooster',
    starThresholds: [34000, 56000, 84000],
    waves: [
      {
        title: 'Thermal Escalation',
        subtitle: 'Diagonal Toxic Escalators',
        formation: 'diagonal_escalator',
        primaryEnemy: 'toxic',
        secondaryEnemy: 'clucker',
        count: 24,
        hpScale: 1.35,
        fireRateScale: 1.15,
      },
      {
        title: 'Flaming Comet Storm',
        subtitle: 'Shatter Meteoric Egg-Comets',
        formation: 'comet_storm',
        primaryEnemy: 'comet',
        secondaryEnemy: 'asteroid',
        count: 24,
        hpScale: 1.2,
        fireRateScale: 1.1,
        hazardDurationSec: 13,
      },
      {
        title: 'Hazmat Phalanx',
        subtitle: 'Toxic Bombers Behind Steel Shields',
        formation: 'phalanx',
        primaryEnemy: 'toxic',
        secondaryEnemy: 'armored',
        count: 24,
        hpScale: 1.38,
        fireRateScale: 1.2,
        ufoEscorts: 1,
      },
      {
        title: 'Kamikaze Gauntlet',
        subtitle: 'High-Speed Dive Squadron',
        formation: 'pincer_dive',
        primaryEnemy: 'kamikaze',
        secondaryEnemy: 'toxic',
        count: 24,
        hpScale: 1.4,
        fireRateScale: 1.22,
      },
      {
        title: 'WARNING: BOSS',
        subtitle: 'Cyber-Rooster Mk.IV Online!',
        formation: 'boss',
        primaryEnemy: 'kamikaze',
        count: 1,
        hpScale: 1.0,
        fireRateScale: 1.0,
        bossId: 'cyber_rooster',
      },
    ],
  },
  {
    index: 3,
    id: 'neon_feather',
    name: 'Neon Feather Nebula',
    subtitle: 'Ultraviolet vortex concealing the Cosmic Relic',
    accentCss: '#D94CFF',
    nebulaColorA: [0.1, 0.05, 0.24],
    nebulaColorB: [0.42, 0.11, 0.48],
    nebulaColorC: [0.14, 0.62, 0.85],
    bossId: 'great_eggsplosion',
    starThresholds: [44000, 72000, 108000],
    waves: [
      {
        title: 'Double Helix',
        subtitle: 'Interlocking Twin Orbit Streams',
        formation: 'double_helix',
        primaryEnemy: 'cryo',
        secondaryEnemy: 'toxic',
        count: 26,
        hpScale: 1.5,
        fireRateScale: 1.22,
      },
      {
        title: 'Citadel Grid',
        subtitle: 'Heavy Armored Rooster Phalanx',
        formation: 'phalanx',
        primaryEnemy: 'armored',
        secondaryEnemy: 'toxic',
        count: 24,
        hpScale: 1.55,
        fireRateScale: 1.25,
      },
      {
        title: 'Meteor Slalom',
        subtitle: 'High-Velocity Comets & Debris',
        formation: 'comet_storm',
        primaryEnemy: 'comet',
        secondaryEnemy: 'asteroid',
        count: 28,
        hpScale: 1.35,
        fireRateScale: 1.2,
        hazardDurationSec: 13.5,
      },
      {
        title: 'UFO Armada',
        subtitle: 'Triple Saucer Command Wing',
        formation: 'ufo_escort',
        primaryEnemy: 'kamikaze',
        secondaryEnemy: 'armored',
        count: 20,
        hpScale: 1.55,
        fireRateScale: 1.28,
        ufoEscorts: 3,
      },
      {
        title: 'WARNING: BOSS',
        subtitle: 'The Great Egg-Splosion Awakens!',
        formation: 'boss',
        primaryEnemy: 'chick',
        count: 1,
        hpScale: 1.0,
        fireRateScale: 1.0,
        bossId: 'great_eggsplosion',
      },
    ],
  },
  {
    index: 4,
    id: 'omelette_singularity',
    name: 'Omelette Singularity',
    subtitle: 'Imperial throne at the edge of space-time',
    accentCss: '#FF3B7F',
    nebulaColorA: [0.09, 0.05, 0.2],
    nebulaColorB: [0.55, 0.1, 0.34],
    nebulaColorC: [0.95, 0.72, 0.16],
    bossId: 'emperor_henperor',
    starThresholds: [60000, 96000, 145000],
    waves: [
      {
        title: 'Singularity Vortex',
        subtitle: 'Spinning Spiral Formation',
        formation: 'spiral_vortex',
        primaryEnemy: 'cryo',
        secondaryEnemy: 'kamikaze',
        count: 28,
        hpScale: 1.7,
        fireRateScale: 1.3,
      },
      {
        title: 'Imperial Pincer',
        subtitle: 'Dual-Flank Dive Assault',
        formation: 'pincer_dive',
        primaryEnemy: 'kamikaze',
        secondaryEnemy: 'armored',
        count: 26,
        hpScale: 1.72,
        fireRateScale: 1.32,
        ufoEscorts: 2,
      },
      {
        title: 'Chaos Storm',
        subtitle: 'Comets & Toxic Escorts',
        formation: 'comet_storm',
        primaryEnemy: 'comet',
        secondaryEnemy: 'toxic',
        count: 30,
        hpScale: 1.5,
        fireRateScale: 1.3,
        hazardDurationSec: 14,
      },
      {
        title: 'Royal Guard Phalanx',
        subtitle: 'Elite Armored Throne Defenders',
        formation: 'royal_guard',
        primaryEnemy: 'armored',
        secondaryEnemy: 'cryo',
        count: 26,
        hpScale: 1.8,
        fireRateScale: 1.35,
        ufoEscorts: 2,
      },
      {
        title: 'FINAL BOSS',
        subtitle: 'Emperor Hen-peror IX!',
        formation: 'boss',
        primaryEnemy: 'armored',
        count: 1,
        hpScale: 1.0,
        fireRateScale: 1.0,
        bossId: 'emperor_henperor',
      },
    ],
  },
];
