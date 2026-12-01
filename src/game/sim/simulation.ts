import { BOSSES, BOSS_ORDER, type BossId } from '../config/bosses.ts';
import {
  STAR_SYSTEMS,
  type FormationKind,
  type WaveDefinition,
} from '../config/campaigns.ts';
import {
  COMBO_CONSTANTS,
  DIFFICULTIES,
  HEAT_CONSTANTS,
  MISSILE_CONSTANTS,
  PLAYER_CONSTANTS,
  POOL_CAPS,
  POWERUP_CONSTANTS,
  type DifficultyId,
} from '../config/constants.ts';
import {
  ENEMY_ARCHETYPES,
  type EnemyArchetype,
  type EnemyProjectileKind,
} from '../config/enemies.ts';
import { getChassis } from '../config/hangar.ts';
import { WEAPONS, WEAPON_IDS, type WeaponId } from '../config/weapons.ts';
import { clamp, computeArenaMetrics } from './arena.ts';
import {
  createEmptyBossState,
  hasCoreShieldPart,
  spawnBoss,
  syncBossPartWorldCoords,
  updateBoss,
} from './bossSim.ts';
import { EnemySpatialGrid, sweptSegmentPointDistSq } from './collision.ts';
import {
  reprojectFormationOnResize,
  spawnHazardEntity,
  spawnUfoEntity,
  spawnWaveFormation,
  updateEnemyMovement,
} from './formations.ts';
import { Pool } from './pool.ts';
import { SeededRng } from './rng.ts';
import type {
  ActiveMissile,
  ArenaMetrics,
  EnemyBullet,
  EnemyEntity,
  InputSnapshot,
  PickupEntity,
  PickupKind,
  PlayerBullet,
  PlayerEntity,
  RunConfig,
  SafeInsets,
  SimEvent,
  SimState,
} from './types.ts';
import { updatePlayerWeapon, updateWingmanDrones } from './weaponsSim.ts';

const ENDLESS_FORMATIONS: readonly FormationKind[] = [
  'phalanx',
  'sine_swoop',
  'v_wing_dive',
  'orbit_ring',
  'diagonal_escalator',
  'double_helix',
  'pincer_dive',
  'spiral_vortex',
  'ufo_escort',
  'comet_storm',
  'royal_guard',
] as const;

const ENDLESS_ENEMIES: readonly EnemyArchetype[] = [
  'clucker',
  'chick',
  'armored',
  'kamikaze',
  'toxic',
  'cryo',
] as const;

export interface SimStepResult {
  events: readonly SimEvent[];
  hudDirty: boolean;
}

export class GameSimulation {
  readonly state: SimState;
  readonly playerBullets: Pool<PlayerBullet>;
  readonly enemyBullets: Pool<EnemyBullet>;
  readonly enemies: Pool<EnemyEntity>;
  readonly pickups: Pool<PickupEntity>;
  readonly rng: SeededRng;

  private readonly grid = new EnemySpatialGrid();
  private readonly events: SimEvent[] = [];
  private nextEntityId = 1;
  private currentWaveDef: WaveDefinition | null = null;
  private titleBgSpawnTimer = 0;

  constructor(
    viewportW = 1280,
    viewportH = 800,
    safeInsets: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 },
  ) {
    this.rng = new SeededRng(0x51a7c0de);

    this.playerBullets = new Pool<PlayerBullet>(POOL_CAPS.playerBullets, () => ({
      active: false,
      id: 0,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      prevRot: 0,
      radius: 6,
      damage: 10,
      weaponId: 'ion',
      pierceLeft: 0,
      lastHitEnemyId: -1,
      homingRate: 0,
      age: 0,
      maxAge: 2,
      colorHex: 0xff4655,
      glowHex: 0xff8a7a,
    }));

    this.enemyBullets = new Pool<EnemyBullet>(POOL_CAPS.enemyBullets, () => ({
      active: false,
      id: 0,
      kind: 'egg',
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      prevRot: 0,
      radius: 8,
      age: 0,
      maxAge: 6,
      splitDone: false,
      homingTimer: 0,
    }));

    this.enemies = new Pool<EnemyEntity>(POOL_CAPS.enemies, () => ({
      active: false,
      id: 0,
      archetype: 'clucker',
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      prevRot: 0,
      radius: 22,
      hp: 20,
      maxHp: 20,
      score: 100,
      slotIndex: 0,
      homeX: 0,
      homeY: 0,
      startX: 0,
      startY: 0,
      enterProgress: 0,
      enterDuration: 1,
      phaseOffset: 0,
      animTime: 0,
      fireTimer: 3,
      aiState: 'entering',
      stateTimer: 0,
      diveTargetX: 0,
      diveTargetY: 0,
      hitFlash: 0,
      shockTimer: 0,
      stunTimer: 0,
      wingPhase: 0,
      armorStage: 0,
    }));

    this.pickups = new Pool<PickupEntity>(POOL_CAPS.pickups, () => ({
      active: false,
      id: 0,
      kind: 'drumstick',
      weaponId: 'ion',
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      prevRot: 0,
      age: 0,
      value: 1,
    }));

    const arena = computeArenaMetrics(viewportW, viewportH, safeInsets);

    this.state = {
      mode: 'title_bg',
      difficulty: 'veteran',
      systemIndex: 0,
      waveIndex: 0,
      waveTotal: 5,
      waveTitle: '',
      waveSubtitle: '',
      endlessTier: 1,
      score: 0,
      comboCount: 0,
      comboTimer: 0,
      comboMultiplier: 1,
      maxComboMultiplier: 1,
      goldenEggsEarned: 0,
      killsTotal: 0,
      livesLostInRun: 0,
      runTime: 0,
      simTick: 0,
      paused: false,
      gameOver: false,
      victory: false,
      starsEarned: 0,
      waveState: 'intro',
      waveTimer: 0,
      warpFactor: 0,
      hitstopTimer: 0,
      screenShakeReq: 0,
      arena,
      players: [this.createPlayer(arena, 'interceptor', 'cobalt', 'plasma_blue', 'veteran', 0)],
      activeMissiles: [],
      boss: createEmptyBossState(),
      voltaicArcs: [],
      hazardWarnings: [],
      formationTime: 0,
      formationKind: 'phalanx',
      hazardSpawnTimer: 0,
      hazardRemaining: 0,
      ufoSpawnTimer: 0,
      ufoRemaining: 0,
      enemyHpScale: 1,
      enemyFireScale: 1,
      giftsDroppedThisWave: 0,
      lastTelemetry: {
        activeEnemies: 0,
        activePlayerBullets: 0,
        activeEnemyBullets: 0,
        activePickups: 0,
      },
    };
  }

  private allocId = (): number => {
    this.nextEntityId++;
    return this.nextEntityId;
  };

  private createPlayer(
    arena: ArenaMetrics,
    chassisId: RunConfig['chassisId'],
    skinId: RunConfig['skinId'],
    trailId: RunConfig['trailId'],
    difficulty: DifficultyId,
    systemIndex: number,
  ): PlayerEntity {
    const chassis = getChassis(chassisId);
    const diff = DIFFICULTIES[difficulty];
    const cx = arena.playableLeft + (arena.playableRight - arena.playableLeft) * 0.5;
    const cy = arena.playableBottom - 62;
    const lives = Math.min(PLAYER_CONSTANTS.maxLives, chassis.baseLives + diff.extraLives);

    return {
      id: 1,
      active: true,
      x: cx,
      y: cy,
      prevX: cx,
      prevY: cy,
      vx: 0,
      vy: 0,
      rot: 0,
      prevRot: 0,
      bank: 0,
      radius: PLAYER_CONSTANTS.hitboxRadius,
      lives,
      maxLives: PLAYER_CONSTANTS.maxLives,
      shieldTimer: chassis.startShield ? PLAYER_CONSTANTS.shieldDurationSec : 0,
      wingmanTimer: 0,
      wingmanFireCooldown: 0,
      hotSauceTimer: 0,
      chronoTimer: 0,
      magnetTimer: 0,
      feverStarTimer: 0,
      invulnTimer: 1.5,
      respawnTimer: 0,
      weaponId: 'ion',
      weaponLevel: 1,
      heat: 0,
      overheated: false,
      overheatTimer: 0,
      coolGraceTimer: 0,
      overdriveFreeTimer: 0,
      fireCooldown: 0,
      missiles: chassis.startMissiles,
      maxMissiles: chassis.maxMissiles,
      food: 0,
      foodRequired:
        MISSILE_CONSTANTS.baseFoodRequired + systemIndex * MISSILE_CONSTANTS.foodPerSystemScale,
      recoil: 0,
      hitFlash: 0,
      chassisId,
      skinId,
      trailId,
      coolMul: chassis.coolMul,
      magnetRadius: PLAYER_CONSTANTS.baseMagnetRadius * chassis.magnetMul,
      damageMul: chassis.damageMul,
      weaponsUsedMask: 1,
    };
  }

  resetRun(config: RunConfig): void {
    this.events.length = 0;
    this.playerBullets.clear();
    this.enemyBullets.clear();
    this.enemies.clear();
    this.pickups.clear();
    this.state.activeMissiles.length = 0;
    this.state.voltaicArcs.length = 0;
    this.state.hazardWarnings.length = 0;
    this.state.boss = createEmptyBossState();

    this.rng.reseed(config.seed ?? ((Date.now() & 0xffffffff) ^ 0x9e3779b9));
    this.state.mode = config.mode;
    this.state.difficulty = config.difficulty;
    this.state.systemIndex = clamp(config.systemIndex, 0, STAR_SYSTEMS.length - 1);
    this.state.waveIndex = 0;
    this.state.waveTotal =
      config.mode === 'campaign' ? STAR_SYSTEMS[this.state.systemIndex]!.waves.length : 999;
    this.state.endlessTier = 1;
    this.state.score = 0;
    this.state.comboCount = 0;
    this.state.comboTimer = 0;
    this.state.comboMultiplier = 1;
    this.state.maxComboMultiplier = 1;
    this.state.goldenEggsEarned = 0;
    this.state.killsTotal = 0;
    this.state.livesLostInRun = 0;
    this.state.runTime = 0;
    this.state.simTick = 0;
    this.state.paused = false;
    this.state.gameOver = false;
    this.state.victory = false;
    this.state.starsEarned = 0;
    this.state.hitstopTimer = 0;
    this.state.screenShakeReq = 0;
    this.state.formationTime = 0;
    this.state.warpFactor = config.mode === 'title_bg' ? 0.15 : 0.85;

    this.state.players = [
      this.createPlayer(
        this.state.arena,
        config.chassisId,
        config.skinId,
        config.trailId,
        config.difficulty,
        this.state.systemIndex,
      ),
    ];

    if (config.mode === 'title_bg') {
      // Keep Title Screen showcase ship at crisp 100% opacity without spawn-blink
      this.state.players[0]!.invulnTimer = 0;
      this.state.waveState = 'active';
      this.state.waveTitle = '';
      this.state.waveSubtitle = '';
      this.titleBgSpawnTimer = 0;
      this.populateTitleShowcase();
    } else {
      this.beginWave(0);
    }
  }

  private populateTitleShowcase(): void {
    const wave: WaveDefinition = {
      title: '',
      subtitle: '',
      formation: 'sine_swoop',
      primaryEnemy: 'clucker',
      secondaryEnemy: 'chick',
      count: 10,
      hpScale: 1,
      fireRateScale: 0.1,
    };
    this.state.formationKind = 'sine_swoop';
    spawnWaveFormation(wave, this.enemies, this.state.arena, 1, 0.1, this.allocId, this.rng);
  }

  resizeArena(viewportW: number, viewportH: number, safeInsets: SafeInsets): void {
    const oldArena = this.state.arena;
    const newArena = computeArenaMetrics(viewportW, viewportH, safeInsets);
    this.state.arena = newArena;

    const oldPlayW = Math.max(1, oldArena.playableRight - oldArena.playableLeft);
    const oldPlayH = Math.max(1, oldArena.playableBottom - oldArena.playableTop);
    const newPlayW = Math.max(1, newArena.playableRight - newArena.playableLeft);
    const newPlayH = Math.max(1, newArena.playableBottom - newArena.playableTop);

    const remapX = (x: number): number => {
      const u = clamp((x - oldArena.playableLeft) / oldPlayW, 0.03, 0.97);
      return newArena.playableLeft + u * newPlayW;
    };
    const remapY = (y: number): number => {
      const v = clamp((y - oldArena.playableTop) / oldPlayH, 0.03, 0.97);
      return newArena.playableTop + v * newPlayH;
    };

    // Remap players cleanly with prev* reset
    for (const p of this.state.players) {
      p.x = clamp(remapX(p.x), newArena.playableLeft + 24, newArena.playableRight - 24);
      p.y = clamp(remapY(p.y), newArena.playableTop + 36, newArena.playableBottom - 26);
      p.prevX = p.x;
      p.prevY = p.y;
      p.prevRot = p.rot;
    }

    // Reproject formation slots & clamp active enemies
    reprojectFormationOnResize(
      this.state.formationKind as FormationKind,
      this.enemies,
      oldArena,
      newArena,
    );

    // Clamp Boss inside new arena
    if (this.state.boss.active) {
      const b = this.state.boss;
      b.x = clamp(
        remapX(b.x),
        newArena.playableLeft + b.radius + 16,
        newArena.playableRight - b.radius - 16,
      );
      b.y = clamp(b.y, newArena.playableTop + 56, newArena.playableBottom * 0.45);
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevRot = b.rot;
      syncBossPartWorldCoords(b);
    }

    // Remap active bullets & pickups so nothing strands offscreen
    this.playerBullets.forEachActive((b) => {
      b.x = clamp(remapX(b.x), 0, newArena.worldWidth);
      b.y = clamp(remapY(b.y), 0, newArena.worldHeight);
      b.prevX = b.x;
      b.prevY = b.y;
    });
    this.enemyBullets.forEachActive((b) => {
      b.x = clamp(remapX(b.x), 0, newArena.worldWidth);
      b.y = clamp(remapY(b.y), 0, newArena.worldHeight);
      b.prevX = b.x;
      b.prevY = b.y;
    });
    this.pickups.forEachActive((pk) => {
      pk.x = clamp(remapX(pk.x), newArena.playableLeft + 20, newArena.playableRight - 20);
      pk.y = clamp(remapY(pk.y), newArena.playableTop + 20, newArena.playableBottom - 20);
      pk.prevX = pk.x;
      pk.prevY = pk.y;
    });
    for (const hw of this.state.hazardWarnings) {
      hw.x = clamp(remapX(hw.x), newArena.playableLeft + 46, newArena.playableRight - 46);
    }
  }

  private buildEndlessWave(waveIndex: number): WaveDefinition {
    const tier = Math.floor(waveIndex / 5) + 1;
    this.state.endlessTier = tier;
    const isBoss = waveIndex % 5 === 4;
    if (isBoss) {
      const bossId: BossId = BOSS_ORDER[(tier - 1) % BOSS_ORDER.length]!;
      const bossCfg = BOSSES[bossId];
      return {
        title: `ENDLESS BOSS — TIER ${tier}`,
        subtitle: bossCfg.name,
        formation: 'boss',
        primaryEnemy: 'armored',
        count: 1,
        hpScale: 1 + (tier - 1) * 0.35,
        fireRateScale: 1 + (tier - 1) * 0.14,
        bossId,
      };
    }

    const formation = ENDLESS_FORMATIONS[waveIndex % ENDLESS_FORMATIONS.length]!;
    const primary = ENDLESS_ENEMIES[(waveIndex + tier) % ENDLESS_ENEMIES.length]!;
    const secondary = ENDLESS_ENEMIES[(waveIndex + tier + 2) % ENDLESS_ENEMIES.length]!;
    const isHazard = formation === 'comet_storm';

    return {
      title: `ENDLESS WAVE ${waveIndex + 1}`,
      subtitle: `Intensity Tier ${tier}`,
      formation,
      primaryEnemy: isHazard ? 'comet' : primary,
      secondaryEnemy: isHazard ? 'asteroid' : secondary,
      count: Math.min(34, 18 + tier * 2 + (waveIndex % 5) * 2),
      hpScale: 1 + (tier - 1) * 0.28 + (waveIndex % 5) * 0.08,
      fireRateScale: 1 + (tier - 1) * 0.14,
      ufoEscorts: waveIndex % 2 === 1 ? Math.min(3, tier) : 0,
      hazardDurationSec: 12,
    };
  }

  private beginWave(waveIndex: number): void {
    this.state.waveIndex = waveIndex;
    const diff = DIFFICULTIES[this.state.difficulty];
    let def: WaveDefinition;

    if (this.state.mode === 'campaign') {
      const sys = STAR_SYSTEMS[this.state.systemIndex]!;
      def = sys.waves[waveIndex]!;
    } else {
      def = this.buildEndlessWave(waveIndex);
      this.state.systemIndex = Math.floor(waveIndex / 5) % STAR_SYSTEMS.length;
    }

    this.currentWaveDef = def;
    this.state.waveTitle = def.title;
    this.state.waveSubtitle = def.subtitle;
    this.state.formationKind = def.formation;
    this.state.formationTime = 0;
    this.state.waveState = 'intro';
    this.state.waveTimer = def.formation === 'boss' ? 2.1 : 1.55;
    this.state.warpFactor = 1.0;
    this.state.giftsDroppedThisWave = 0;
    this.state.enemyHpScale = def.hpScale * diff.enemyHpMul;
    this.state.enemyFireScale = def.fireRateScale * diff.fireRateMul;
    this.state.hazardRemaining = 0;
    this.state.ufoRemaining = 0;

    if (this.state.mode === 'endless' && waveIndex >= 9) {
      this.events.push({ type: 'achievement_trigger', id: 'endless_10' });
    }

    this.events.push({
      type: 'wave_start',
      waveNumber: waveIndex + 1,
      title: def.title,
      subtitle: def.subtitle,
      isBoss: def.formation === 'boss',
    });
  }

  private spawnActiveWave(): void {
    const def = this.currentWaveDef;
    if (!def) return;
    this.state.waveState = 'active';
    this.state.waveTimer = 0;

    if (def.formation === 'boss' && def.bossId) {
      spawnBoss(
        this.state.boss,
        def.bossId,
        this.state.arena,
        this.state.enemyHpScale,
        this.events,
      );
      return;
    }

    const res = spawnWaveFormation(
      def,
      this.enemies,
      this.state.arena,
      this.state.enemyHpScale,
      this.state.enemyFireScale,
      this.allocId,
      this.rng,
    );
    this.state.hazardRemaining = res.hazardRemaining;
    this.state.hazardSpawnTimer = 0.25;
    this.state.ufoRemaining = res.ufoRemaining;
    this.state.ufoSpawnTimer = 2.8;
  }

  step(input: InputSnapshot, dt: number): SimStepResult {
    this.events.length = 0;
    this.state.screenShakeReq = 0;

    if (this.state.paused || this.state.gameOver || this.state.victory) {
      return { events: this.events, hudDirty: false };
    }

    this.state.simTick++;
    this.state.runTime += dt;

    // Update Voltaic arc visual decay even during brief hitstop
    for (let i = this.state.voltaicArcs.length - 1; i >= 0; i--) {
      const arc = this.state.voltaicArcs[i]!;
      arc.ttl -= dt;
      if (arc.ttl <= 0) this.state.voltaicArcs.splice(i, 1);
    }

    if (this.state.hitstopTimer > 0) {
      this.state.hitstopTimer = Math.max(0, this.state.hitstopTimer - dt);
      return { events: this.events, hudDirty: false };
    }

    // Calm zero-warp during combat & title; warp streaks appear strictly during wave-intro transitions
    const targetWarp = this.state.waveState === 'intro' ? 0.85 : 0.0;
    this.state.warpFactor += (targetWarp - this.state.warpFactor) * Math.min(1, dt * 4.2);

    if (this.state.mode === 'title_bg') {
      this.stepTitleShowcase(dt);
      return { events: this.events, hudDirty: false };
    }

    const player = this.state.players[0]!;

    // 1. Combo decay (paused while Fever Star is active!)
    if (this.state.comboCount > 0 && player.feverStarTimer <= 0) {
      this.state.comboTimer -= dt;
      if (this.state.comboTimer <= 0) {
        this.state.comboCount = 0;
        this.state.comboMultiplier = 1;
      }
    }

    // 2. Player movement, invuln, shields, powerup timers, weapons & missiles
    this.stepPlayer(player, input, dt);

    // Chrono Hourglass slows enemies, boss attacks, enemy eggs, and hazards to 40% while player stays 100%!
    const enemyDt = player.chronoTimer > 0 ? dt * POWERUP_CONSTANTS.chronoTimeScale : dt;

    // 3. Active Mega-Missiles
    this.stepActiveMissiles(dt);

    // 4. Wave director state machine
    this.stepWaveDirector(dt, enemyDt);

    // 5. Enemies & Boss
    this.stepEnemies(player, enemyDt);
    if (this.state.boss.active) {
      const diff = DIFFICULTIES[this.state.difficulty];
      const bossDone = updateBoss(
        this.state.boss,
        this.state.arena,
        player.x,
        player.y,
        this.enemyBullets,
        this.enemies,
        diff.fireRateMul,
        diff.eggSpeedMul,
        this.allocId,
        enemyDt,
        this.rng,
        this.events,
      );
      if (bossDone) {
        this.onBossFullyCleared();
      }
    }

    // 6. Projectiles & Pickups
    this.stepPlayerBullets(dt);
    this.stepEnemyBullets(player, enemyDt);
    this.stepPickups(player, dt);

    // 7. Collisions (Intrusive 16x12 Grid + Swept Segment Checks)
    this.resolveCollisions(player);

    // 8. Telemetry
    this.state.lastTelemetry.activeEnemies = this.enemies.activeCount;
    this.state.lastTelemetry.activePlayerBullets = this.playerBullets.activeCount;
    this.state.lastTelemetry.activeEnemyBullets = this.enemyBullets.activeCount;
    this.state.lastTelemetry.activePickups = this.pickups.activeCount;

    return { events: this.events, hudDirty: true };
  }

  private stepTitleShowcase(dt: number): void {
    const arena = this.state.arena;
    const p = this.state.players[0]!;
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevRot = p.rot;

    const cx = arena.playableLeft + (arena.playableRight - arena.playableLeft) * 0.5;
    const span = (arena.playableRight - arena.playableLeft) * 0.32;
    const nextX = cx + Math.sin(this.state.runTime * 0.85) * span;
    const nextY = arena.playableBottom - 84 + Math.sin(this.state.runTime * 1.7) * 18;
    p.vx = (nextX - p.x) / Math.max(0.001, dt);
    p.x = nextX;
    p.y = nextY;
    p.bank += (clamp(p.vx / 480, -1, 1) - p.bank) * Math.min(1, dt * 8);

    this.state.formationTime += dt;
    this.enemies.forEachActive((e, idx) => {
      const despawn = updateEnemyMovement(
        e,
        'sine_swoop',
        this.state.formationTime,
        arena,
        p.x,
        p.y,
        dt,
        this.rng,
        this.events,
      );
      if (despawn) this.enemies.releaseByItemIndex(idx);
    });

    this.titleBgSpawnTimer += dt;
    if (this.enemies.activeCount < 6 && this.titleBgSpawnTimer > 2) {
      this.titleBgSpawnTimer = 0;
      this.populateTitleShowcase();
    }
  }

  private stepPlayer(p: PlayerEntity, input: InputSnapshot, dt: number): void {
    p.prevX = p.x;
    p.prevY = p.y;
    p.prevRot = p.rot;

    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.wingmanTimer > 0) p.wingmanTimer = Math.max(0, p.wingmanTimer - dt);
    if (p.hotSauceTimer > 0) p.hotSauceTimer = Math.max(0, p.hotSauceTimer - dt);
    if (p.chronoTimer > 0) p.chronoTimer = Math.max(0, p.chronoTimer - dt);
    if (p.magnetTimer > 0) p.magnetTimer = Math.max(0, p.magnetTimer - dt);
    if (p.feverStarTimer > 0) p.feverStarTimer = Math.max(0, p.feverStarTimer - dt);

    if (p.respawnTimer > 0) {
      p.respawnTimer = Math.max(0, p.respawnTimer - dt);
      if (p.respawnTimer === 0) {
        const arena = this.state.arena;
        p.x = arena.playableLeft + (arena.playableRight - arena.playableLeft) * 0.5;
        p.y = arena.playableBottom - 62;
        p.prevX = p.x;
        p.prevY = p.y;
        p.invulnTimer = PLAYER_CONSTANTS.spawnInvulnSec;
      }
      return;
    }

    const arena = this.state.arena;
    const minX = arena.playableLeft + 24;
    const maxX = arena.playableRight - 24;
    const minY = arena.playableTop + 36;
    const maxY = arena.playableBottom - 26;

    let desiredX = p.x;
    let desiredY = p.y;

    if (Math.abs(input.deltaX) > 1e-4 || Math.abs(input.deltaY) > 1e-4) {
      // Mobile relative touch-drag (direct, crisp, zero jump)
      desiredX = p.x + input.deltaX;
      desiredY = p.y + input.deltaY;
    } else if (input.hasPointerTarget) {
      // Speed-capped PC mouse / optional absolute touch tracking (collision-honest!)
      const dx = input.targetX - p.x;
      const dy = input.targetY - p.y;
      const dist = Math.hypot(dx, dy);
      const maxStep = PLAYER_CONSTANTS.mouseMaxSpeed * dt;
      if (dist <= maxStep) {
        desiredX = input.targetX;
        desiredY = input.targetY;
      } else {
        desiredX = p.x + (dx / dist) * maxStep;
        desiredY = p.y + (dy / dist) * maxStep;
      }
    } else if (Math.abs(input.axisX) > 1e-4 || Math.abs(input.axisY) > 1e-4) {
      const mag = Math.hypot(input.axisX, input.axisY);
      const nx = mag > 1 ? input.axisX / mag : input.axisX;
      const ny = mag > 1 ? input.axisY / mag : input.axisY;
      desiredX = p.x + nx * PLAYER_CONSTANTS.keyboardSpeed * dt;
      desiredY = p.y + ny * PLAYER_CONSTANTS.keyboardSpeed * dt;
    }

    const clampedX = clamp(desiredX, minX, maxX);
    const clampedY = clamp(desiredY, minY, maxY);

    p.vx = (clampedX - p.x) / Math.max(0.001, dt);
    p.vy = (clampedY - p.y) / Math.max(0.001, dt);
    p.x = clampedX;
    p.y = clampedY;

    const targetBank = clamp(p.vx / 620, -1, 1);
    p.bank += (targetBank - p.bank) * Math.min(1, dt * 14);
    p.rot = p.bank * 0.14;

    // Mega-Missile launch
    if (input.launchMissile && p.missiles > 0 && this.state.activeMissiles.length === 0) {
      p.missiles--;
      const cx = arena.playableLeft + (arena.playableRight - arena.playableLeft) * 0.5;
      const cy = arena.playableTop + (arena.playableBottom - arena.playableTop) * 0.42;
      const missile: ActiveMissile = {
        active: true,
        ownerId: p.id,
        x: p.x,
        y: p.y - 20,
        prevX: p.x,
        prevY: p.y - 20,
        startX: p.x,
        startY: p.y - 20,
        targetX: cx,
        targetY: cy,
        progress: 0,
        duration: MISSILE_CONSTANTS.flightSec,
      };
      this.state.activeMissiles.push(missile);
      this.events.push({ type: 'missile_launch', x: p.x, y: p.y - 20 });
    }

    // Weapon fire & overheat (only active during combat waves, or allow test-firing during active/clearing)
    const canFire = this.state.waveState === 'active' || this.state.waveState === 'intro';
    updatePlayerWeapon(
      p,
      canFire ? input : { ...input, firing: false },
      dt,
      this.playerBullets,
      this.enemies,
      this.state.boss,
      this.state.voltaicArcs,
      this.allocId,
      this.rng,
      this.events,
      {
        damageEnemy: (enemyIdx, dmg, hx, hy) => this.damageEnemy(enemyIdx, dmg, hx, hy, p),
        damageBossPart: (partIdx, dmg, hx, hy) => this.damageBossPart(partIdx, dmg, hx, hy),
        damageBossCore: (dmg, hx, hy) => this.damageBossCore(dmg, hx, hy),
      },
    );

    if (canFire) {
      updateWingmanDrones(
        p,
        dt,
        this.playerBullets,
        this.enemies,
        this.state.boss,
        this.allocId,
      );
    }

    if ((p.weaponsUsedMask & 0b11111) === 0b11111) {
      this.events.push({ type: 'achievement_trigger', id: 'weapon_master' });
    }
  }

  private stepActiveMissiles(dt: number): void {
    const player = this.state.players[0]!;
    for (let i = this.state.activeMissiles.length - 1; i >= 0; i--) {
      const m = this.state.activeMissiles[i]!;
      m.prevX = m.x;
      m.prevY = m.y;
      m.progress += dt / m.duration;
      const t = clamp(m.progress, 0, 1);
      const ease = t * t * (3 - 2 * t);
      m.x = m.startX + (m.targetX - m.startX) * ease;
      m.y = m.startY + (m.targetY - m.startY) * ease;

      if (m.progress >= 1) {
        this.detonateMegaMissile(m.targetX, m.targetY, player);
        this.state.activeMissiles.splice(i, 1);
      }
    }
  }

  private detonateMegaMissile(x: number, y: number, player: PlayerEntity): void {
    const bulletsCleared = this.enemyBullets.activeCount;
    this.enemyBullets.clear();

    let kills = 0;
    this.enemies.forEachActive((e, idx) => {
      const wasAlive = e.hp > 0;
      this.damageEnemy(idx, MISSILE_CONSTANTS.enemyDamage, e.x, e.y, player);
      if (wasAlive && !e.active) kills++;
    });

    if (this.state.boss.active && this.state.boss.state === 'fighting') {
      for (let pi = 0; pi < this.state.boss.parts.length; pi++) {
        if (this.state.boss.parts[pi]!.active) {
          this.damageBossPart(pi, MISSILE_CONSTANTS.bossDamage * 0.8, this.state.boss.parts[pi]!.worldX, this.state.boss.parts[pi]!.worldY);
        }
      }
      this.damageBossCore(MISSILE_CONSTANTS.bossDamage, this.state.boss.x, this.state.boss.y);
    }

    this.state.hitstopTimer = 0.08;
    this.state.screenShakeReq = Math.max(this.state.screenShakeReq, 18);

    if (kills >= 10) {
      this.events.push({ type: 'achievement_trigger', id: 'egg_cracker' });
    }

    this.events.push({
      type: 'missile_detonate',
      x,
      y,
      kills,
      bulletsCleared,
    });
  }

  private stepWaveDirector(dt: number, enemyDt: number): void {
    if (this.state.waveState === 'intro') {
      this.state.waveTimer -= dt;
      if (this.state.waveTimer <= 0) {
        this.spawnActiveWave();
      }
      return;
    }

    if (this.state.waveState === 'clearing') {
      this.state.waveTimer -= dt;
      // If all pickups are already collected after brief celebration, don't force an awkward long wait
      if (this.pickups.activeCount === 0 && this.state.waveTimer > 0.75) {
        this.state.waveTimer = Math.min(this.state.waveTimer, 0.75);
      }
      if (this.state.waveTimer <= 0) {
        const nextWave = this.state.waveIndex + 1;
        if (this.state.mode === 'campaign' && nextWave >= this.state.waveTotal) {
          this.triggerSystemVictory();
        } else {
          this.beginWave(nextWave);
        }
      }
      return;
    }

    if (this.state.waveState === 'victory_delay') {
      this.state.waveTimer -= dt;
      // Give players full time to collect every Boss reward; once all pickups are collected, wrap up cleanly
      if (this.pickups.activeCount === 0 && this.state.waveTimer > 0.7) {
        this.state.waveTimer = 0.7;
      }
      if (this.state.waveTimer <= 0) {
        this.triggerSystemVictory();
      }
      return;
    }

    // Active combat: telegraph edge warning triangles before spawning hazards
    for (let i = this.state.hazardWarnings.length - 1; i >= 0; i--) {
      const hw = this.state.hazardWarnings[i]!;
      hw.ttl -= enemyDt;
      if (hw.ttl <= 0) {
        spawnHazardEntity(
          hw.archetype,
          this.enemies,
          this.state.arena,
          this.state.enemyHpScale,
          this.allocId,
          this.rng,
          hw.x,
        );
        this.state.hazardWarnings.splice(i, 1);
      }
    }

    const def = this.currentWaveDef;
    if (this.state.hazardRemaining > 0 && def) {
      this.state.hazardSpawnTimer -= enemyDt;
      if (this.state.hazardSpawnTimer <= 0) {
        const arch =
          def.secondaryEnemy && this.rng.chance(0.35) ? def.secondaryEnemy : def.primaryEnemy;
        const margin = 46;
        const warnX = this.rng.range(
          this.state.arena.playableLeft + margin,
          this.state.arena.playableRight - margin,
        );
        this.state.hazardWarnings.push({
          x: warnX,
          ttl: 0.65,
          maxTtl: 0.65,
          archetype: arch,
        });
        this.state.hazardRemaining--;
        this.state.hazardSpawnTimer = this.rng.range(0.36, 0.72);
      }
    }

    if (this.state.ufoRemaining > 0) {
      this.state.ufoSpawnTimer -= enemyDt;
      if (this.state.ufoSpawnTimer <= 0) {
        spawnUfoEntity(
          this.enemies,
          this.state.arena,
          this.state.enemyHpScale,
          this.state.enemyFireScale,
          this.allocId,
          this.rng,
        );
        this.state.ufoRemaining--;
        this.state.ufoSpawnTimer = 4.2;
      }
    }

    // Check wave completion
    const waveEmpty =
      this.enemies.activeCount === 0 &&
      this.state.hazardRemaining === 0 &&
      this.state.hazardWarnings.length === 0 &&
      this.state.ufoRemaining === 0 &&
      !this.state.boss.active;

    if (waveEmpty) {
      const bonus = Math.round((750 + this.state.waveIndex * 250) * DIFFICULTIES[this.state.difficulty].scoreMul);
      this.state.score += bonus;
      this.state.goldenEggsEarned += 5 + this.state.systemIndex * 2;
      this.events.push({ type: 'wave_clear', waveNumber: this.state.waveIndex + 1, bonus });
      this.state.waveState = 'clearing';
      this.state.waveTimer = 1.35;
    }
  }

  private stepEnemies(player: PlayerEntity, dt: number): void {
    this.state.formationTime += dt;
    const arena = this.state.arena;
    const diff = DIFFICULTIES[this.state.difficulty];
    const formationKind = this.state.formationKind as FormationKind;

    this.enemies.forEachActive((e, idx) => {
      const despawn = updateEnemyMovement(
        e,
        formationKind,
        this.state.formationTime,
        arena,
        player.x,
        player.y,
        dt,
        this.rng,
        this.events,
      );
      if (despawn) {
        this.enemies.releaseByItemIndex(idx);
        return;
      }

      const cfg = ENEMY_ARCHETYPES[e.archetype];
      if (cfg.isHazard || e.aiState === 'entering' || e.stunTimer > 0) return;

      e.fireTimer -= dt * this.state.enemyFireScale;
      if (e.fireTimer <= 0) {
        const invFire = 1 / Math.max(0.3, this.state.enemyFireScale);
        e.fireTimer = this.rng.range(cfg.fireCooldownMin * invFire, cfg.fireCooldownMax * invFire);
        this.fireEnemyProjectile(e, player, cfg.projectileKind, cfg.eggSpeed * diff.eggSpeedMul * arena.speedParityMul);
      }
    });
  }

  private fireEnemyProjectile(
    e: EnemyEntity,
    player: PlayerEntity,
    kind: EnemyProjectileKind,
    speed: number,
  ): void {
    if (e.archetype === 'ufo') {
      // Aimed twin plasma shots!
      const ang = Math.atan2(player.y - e.y, player.x - e.x);
      for (const off of [-0.14, 0.14]) {
        const b = this.enemyBullets.acquire();
        if (!b) break;
        b.id = this.allocId();
        b.kind = 'plasma_orb';
        b.x = e.x;
        b.y = e.y + 18;
        b.prevX = b.x;
        b.prevY = b.y;
        b.vx = Math.cos(ang + off) * speed;
        b.vy = Math.sin(ang + off) * speed;
        b.rot = 0;
        b.prevRot = 0;
        b.radius = 8;
        b.age = 0;
        b.maxAge = 6;
        b.splitDone = false;
        b.homingTimer = 0;
      }
      return;
    }

    const b = this.enemyBullets.acquire();
    if (!b) return;
    b.id = this.allocId();
    b.kind = kind;
    b.x = e.x;
    b.y = e.y + e.radius * 0.7;
    b.prevX = b.x;
    b.prevY = b.y;
    b.vx = this.rng.range(-18, 18);
    b.vy = speed;
    b.rot = 0;
    b.prevRot = 0;
    b.radius = kind === 'cryo_icicle' ? 7 : 8.5;
    b.age = 0;
    b.maxAge = 7;
    b.splitDone = false;
    b.homingTimer = 0;
  }

  private stepPlayerBullets(dt: number): void {
    const arena = this.state.arena;
    this.playerBullets.forEachActive((b, idx) => {
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevRot = b.rot;
      b.age += dt;

      // Gentle convergence homing for Hyper Plasma
      if (b.homingRate > 0) {
        let tx = 0;
        let ty = 0;
        let found = false;
        let bestDistSq = 280 * 280;

        if (this.state.boss.active && this.state.boss.state === 'fighting') {
          const dx = this.state.boss.x - b.x;
          const dy = this.state.boss.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dy < 20 && dSq < bestDistSq) {
            bestDistSq = dSq;
            tx = this.state.boss.x;
            ty = this.state.boss.y;
            found = true;
          }
        }
        const eCount = this.enemies.activeCount;
        const eIndices = this.enemies.activeIndices;
        const eItems = this.enemies.items;
        for (let s = 0; s < eCount; s++) {
          const e = eItems[eIndices[s]!]!;
          if (e.y > b.y + 10) continue;
          const dx = e.x - b.x;
          const dy = e.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            tx = e.x;
            ty = e.y;
            found = true;
          }
        }
        if (found) {
          const desiredAng = Math.atan2(ty - b.y, tx - b.x);
          const curSpeed = Math.hypot(b.vx, b.vy) || 1000;
          const curAng = Math.atan2(b.vy, b.vx);
          let diff = desiredAng - curAng;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const maxTurn = b.homingRate * dt;
          const nextAng = curAng + clamp(diff, -maxTurn, maxTurn);
          b.vx = Math.cos(nextAng) * curSpeed;
          b.vy = Math.sin(nextAng) * curSpeed;
          b.rot = nextAng + Math.PI * 0.5;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (
        b.age >= b.maxAge ||
        b.y < -60 ||
        b.y > arena.worldHeight + 60 ||
        b.x < -60 ||
        b.x > arena.worldWidth + 60
      ) {
        this.playerBullets.releaseByItemIndex(idx);
      }
    });
  }

  private stepEnemyBullets(player: PlayerEntity, dt: number): void {
    const arena = this.state.arena;
    const splitThresholdY = arena.playableTop + (arena.playableBottom - arena.playableTop) * 0.72;

    this.enemyBullets.forEachActive((b, idx) => {
      b.prevX = b.x;
      b.prevY = b.y;
      b.prevRot = b.rot;
      b.age += dt;

      if (b.kind === 'homing_rocket' && b.homingTimer > 0 && player.respawnTimer <= 0) {
        b.homingTimer -= dt;
        const speed = Math.hypot(b.vx, b.vy) || 240;
        const desired = Math.atan2(player.y - b.y, player.x - b.x);
        const cur = Math.atan2(b.vy, b.vx);
        let diff = desired - cur;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const nextAng = cur + clamp(diff, -2.1 * dt, 2.1 * dt);
        b.vx = Math.cos(nextAng) * speed;
        b.vy = Math.sin(nextAng) * speed;
        b.rot = nextAng - Math.PI * 0.5;
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === 'egg' || b.kind === 'toxic_egg') {
        b.rot = Math.sin(b.age * 8) * 0.18;
      }

      // Toxic egg bursts into 4 diagonal splats in the lower arena!
      if (b.kind === 'toxic_egg' && !b.splitDone && b.y >= splitThresholdY) {
        b.splitDone = true;
        const splatSpeed = 230 * arena.speedParityMul;
        const dirs = [
          [-0.7, -0.7],
          [0.7, -0.7],
          [-0.75, 0.65],
          [0.75, 0.65],
        ] as const;
        for (const [dx, dy] of dirs) {
          const s = this.enemyBullets.acquire();
          if (!s) break;
          s.id = this.allocId();
          s.kind = 'toxic_splat';
          s.x = b.x;
          s.y = b.y;
          s.prevX = b.x;
          s.prevY = b.y;
          s.vx = dx * splatSpeed;
          s.vy = dy * splatSpeed;
          s.rot = 0;
          s.prevRot = 0;
          s.radius = 6;
          s.age = 0;
          s.maxAge = 2.6;
          s.splitDone = true;
          s.homingTimer = 0;
        }
        this.enemyBullets.releaseByItemIndex(idx);
        return;
      }

      if (
        b.age >= b.maxAge ||
        b.y < -80 ||
        b.y > arena.worldHeight + 80 ||
        b.x < -80 ||
        b.x > arena.worldWidth + 80
      ) {
        this.enemyBullets.releaseByItemIndex(idx);
      }
    });
  }

  private stepPickups(player: PlayerEntity, dt: number): void {
    const arena = this.state.arena;
    // During post-boss victory loot collection or Super Magnet powerup, smoothly widen magnet across arena
    const victoryVacuum =
      this.state.waveState === 'victory_delay' && this.state.waveTimer < 4.5;
    const superMagnet = player.magnetTimer > 0;
    const effectiveMagnet = victoryVacuum
      ? 1800
      : superMagnet
        ? Math.max(player.magnetRadius, POWERUP_CONSTANTS.magnetBoostRadius)
        : player.magnetRadius;
    const magnetSq = effectiveMagnet * effectiveMagnet;

    this.pickups.forEachActive((pk, idx) => {
      pk.prevX = pk.x;
      pk.prevY = pk.y;
      pk.prevRot = pk.rot;
      pk.age += dt;

      // Gravity + drag (slightly floatier during victory loot collection so rewards stay reachable!)
      const maxFall = (victoryVacuum ? 170 : 255) * arena.speedParityMul;
      pk.vy = Math.min(maxFall, pk.vy + (victoryVacuum ? 150 : 230) * dt);
      pk.vx *= Math.pow(0.28, dt);

      // Magnetic attraction toward active player
      if (player.active && player.respawnTimer <= 0) {
        const dx = player.x - pk.x;
        const dy = player.y - pk.y;
        const dSq = dx * dx + dy * dy;
        if (dSq < magnetSq && dSq > 1) {
          const d = Math.sqrt(dSq);
          const pull = victoryVacuum
            ? 560
            : superMagnet
              ? 480 + (1 - d / effectiveMagnet) * 420
              : (1 - d / effectiveMagnet) * 680;
          pk.vx += (dx / d) * pull * dt * 5;
          pk.vy += (dy / d) * pull * dt * 5;
        }
      }

      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      pk.rot = Math.sin(pk.age * 4.5) * 0.22;

      if (pk.x < arena.playableLeft + 18) {
        pk.x = arena.playableLeft + 18;
        pk.vx = Math.abs(pk.vx) * 0.7;
      } else if (pk.x > arena.playableRight - 18) {
        pk.x = arena.playableRight - 18;
        pk.vx = -Math.abs(pk.vx) * 0.7;
      }

      if (pk.y > arena.worldHeight + 60) {
        this.pickups.releaseByItemIndex(idx);
      }
    });
  }

  private resolveCollisions(player: PlayerEntity): void {
    // 1. Rebuild 16x12 intrusive linked-list spatial grid for enemies only
    this.grid.rebuild(this.enemies, this.state.arena);

    const boss = this.state.boss;
    const bossFight = boss.active && boss.state === 'fighting';

    // 2. Player bullets vs Enemies & Boss (swept segment-vs-circle!)
    this.playerBullets.forEachActive((b, bIdx) => {
      let consumed = false;

      this.grid.querySwept(b.prevX, b.prevY, b.x, b.y, b.radius + 32, (eIdx) => {
        const e = this.enemies.items[eIdx]!;
        if (!e.active || e.id === b.lastHitEnemyId) return false;
        const hitR = e.radius + b.radius;
        const distSq = sweptSegmentPointDistSq(b.prevX, b.prevY, b.x, b.y, e.x, e.y);
        if (distSq <= hitR * hitR) {
          this.damageEnemy(eIdx, b.damage, b.x, b.y, player);
          b.lastHitEnemyId = e.id;
          if (b.pierceLeft > 0) {
            b.pierceLeft--;
            b.damage *= 0.82;
            return false;
          }
          consumed = true;
          return true;
        }
        return false;
      });

      if (consumed) {
        this.playerBullets.releaseByItemIndex(bIdx);
        return;
      }

      if (bossFight) {
        // Check destructible Boss parts first
        for (let pi = 0; pi < boss.parts.length; pi++) {
          const part = boss.parts[pi]!;
          if (!part.active) continue;
          const hitR = part.radius + b.radius;
          const distSq = sweptSegmentPointDistSq(
            b.prevX,
            b.prevY,
            b.x,
            b.y,
            part.worldX,
            part.worldY,
          );
          if (distSq <= hitR * hitR) {
            this.damageBossPart(pi, b.damage, b.x, b.y);
            if (b.pierceLeft > 0) {
              b.pierceLeft--;
            } else {
              this.playerBullets.releaseByItemIndex(bIdx);
              return;
            }
          }
        }

        // Check Boss core
        const coreR = boss.radius + b.radius;
        const distSq = sweptSegmentPointDistSq(b.prevX, b.prevY, b.x, b.y, boss.x, boss.y);
        if (distSq <= coreR * coreR) {
          this.damageBossCore(b.damage, b.x, b.y);
          this.playerBullets.releaseByItemIndex(bIdx);
        }
      }
    });

    // 3. Pickups vs Player
    if (player.active && player.respawnTimer <= 0) {
      const collectR = PLAYER_CONSTANTS.visualRadius + 16;
      const collectRSq = collectR * collectR;
      this.pickups.forEachActive((pk, pkIdx) => {
        const dx = pk.x - player.x;
        const dy = pk.y - player.y;
        if (dx * dx + dy * dy <= collectRSq) {
          this.collectPickup(pk, player);
          this.pickups.releaseByItemIndex(pkIdx);
        }
      });
    }

    // 4. Enemy Bullets & Enemies vs Player (forgiving bullet-hell core r = 14)
    if (player.active && player.respawnTimer <= 0 && player.invulnTimer <= 0) {
      let playerStruck = false;

      this.enemyBullets.forEachActive((eb, ebIdx) => {
        if (playerStruck) return;
        const hitR = player.radius + eb.radius * 0.85;
        const distSq = sweptSegmentPointDistSq(eb.prevX, eb.prevY, eb.x, eb.y, player.x, player.y);
        if (distSq <= hitR * hitR) {
          this.enemyBullets.releaseByItemIndex(ebIdx);
          this.hitPlayer(player);
          playerStruck = true;
        }
      });

      if (!playerStruck) {
        this.enemies.forEachActive((e) => {
          if (playerStruck) return;
          const hitR = player.radius + e.radius * 0.72;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          if (dx * dx + dy * dy <= hitR * hitR) {
            this.hitPlayer(player);
            playerStruck = true;
          }
        });
      }

      if (!playerStruck && bossFight) {
        const hitR = player.radius + boss.radius * 0.78;
        const dx = boss.x - player.x;
        const dy = boss.y - player.y;
        if (dx * dx + dy * dy <= hitR * hitR) {
          this.hitPlayer(player);
        }
      }
    }
  }

  private damageEnemy(
    enemyIdx: number,
    damage: number,
    hitX: number,
    hitY: number,
    player: PlayerEntity,
  ): void {
    const e = this.enemies.items[enemyIdx]!;
    if (!e.active) return;

    const cfg = ENEMY_ARCHETYPES[e.archetype];
    e.hp -= damage;
    e.hitFlash = 0.11;
    e.shockTimer = 0.14;

    if (cfg.armorStages) {
      const ratio = e.hp / Math.max(1, e.maxHp);
      const nextStage = ratio <= 0.35 ? 2 : ratio <= 0.7 ? 1 : 0;
      if (nextStage > e.armorStage) {
        e.armorStage = nextStage;
        this.events.push({ type: 'armor_crack', x: e.x, y: e.y });
      }
    }

    if (e.hp > 0) {
      this.events.push({
        type: 'enemy_hit',
        x: hitX,
        y: hitY,
        armored: Boolean(cfg.armorStages),
        colorHex: cfg.tintHex,
      });
      return;
    }

    // Enemy killed!
    this.registerKillCombo(e.x, e.y);
    const diff = DIFFICULTIES[this.state.difficulty];
    const feverStarMul = player.feverStarTimer > 0 ? POWERUP_CONSTANTS.feverStarScoreMul : 1;
    const pts = Math.round(e.score * this.state.comboMultiplier * feverStarMul * diff.scoreMul);
    this.state.score += pts;
    this.state.killsTotal++;

    if (this.state.killsTotal === 25) {
      this.events.push({ type: 'achievement_trigger', id: 'first_omelette' });
    }

    this.events.push({
      type: 'enemy_kill',
      x: e.x,
      y: e.y,
      archetype: e.archetype,
      score: pts,
      featherTintHex: cfg.featherTintHex,
      isHazard: Boolean(cfg.isHazard),
    });

    this.maybeSpawnDrops(e, player);
    this.enemies.releaseByItemIndex(enemyIdx);
  }

  private damageBossPart(partIdx: number, damage: number, hitX: number, hitY: number): void {
    const boss = this.state.boss;
    const part = boss.parts[partIdx];
    if (!part || !part.active || boss.state !== 'fighting') return;

    part.hp -= damage;
    part.hitFlash = 0.1;
    // Partial damage also bleeds into Boss HP (35%) so destroying parts always feels rewarding!
    boss.hp = Math.max(1, boss.hp - damage * 0.35);

    this.events.push({
      type: 'enemy_hit',
      x: hitX,
      y: hitY,
      armored: true,
      colorHex: 0xffc72c,
    });

    if (part.hp <= 0) {
      part.active = false;
      this.state.score += 2500 * this.state.comboMultiplier;
      this.state.hitstopTimer = 0.045;
      this.state.screenShakeReq = Math.max(this.state.screenShakeReq, 10);
      this.events.push({
        type: 'boss_part_break',
        x: part.worldX,
        y: part.worldY,
        label: part.label,
      });
      // Guaranteed Roast + Weapon Gift drop when breaking a Boss sub-component!
      this.spawnPickup('roast', part.worldX - 18, part.worldY, 'ion', 4);
      this.spawnPickup('gift', part.worldX + 18, part.worldY, this.pickGiftWeapon(this.state.players[0]!), 1);
    }
  }

  private damageBossCore(damage: number, hitX: number, hitY: number): void {
    const boss = this.state.boss;
    if (!boss.active || boss.state !== 'fighting') return;

    const shielded = hasCoreShieldPart(boss);
    const effective = shielded ? damage * 0.6 : damage;
    boss.hp -= effective;
    boss.hitFlash = 0.09;

    this.events.push({
      type: 'enemy_hit',
      x: hitX,
      y: hitY,
      armored: shielded,
      colorHex: shielded ? 0x22e5ff : 0xff3b7f,
    });

    if (boss.hp <= 0) {
      boss.hp = 0;
      boss.state = 'dying';
      boss.stateTimer = 0;
      this.enemyBullets.clear();
      this.state.hitstopTimer = 0.085;
      this.state.screenShakeReq = Math.max(this.state.screenShakeReq, 22);

      const cfg = BOSSES[boss.bossId];
      const bonusScore = Math.round(cfg.score * DIFFICULTIES[this.state.difficulty].scoreMul);
      this.state.score += bonusScore;
      this.state.goldenEggsEarned += cfg.goldenEggs;

      // Shower of celebratory Golden Eggs & Roasts!
      for (let i = 0; i < 6; i++) {
        this.spawnPickup(
          i % 2 === 0 ? 'golden_egg' : 'roast',
          boss.x + this.rng.range(-56, 56),
          boss.y + this.rng.range(-24, 24),
          'ion',
          i % 2 === 0 ? 3 : 4,
        );
      }

      this.events.push({
        type: 'boss_defeat',
        bossId: boss.bossId,
        x: boss.x,
        y: boss.y,
        score: bonusScore,
        goldenEggs: cfg.goldenEggs,
      });

      this.triggerBossAchievements(boss.bossId);
    }
  }

  private triggerBossAchievements(bossId: BossId): void {
    if (bossId === 'mother_clucker') {
      this.events.push({ type: 'achievement_trigger', id: 'mother_down' });
    } else if (bossId === 'yolk_cruiser') {
      this.events.push({ type: 'achievement_trigger', id: 'cryo_cleared' });
    } else if (bossId === 'cyber_rooster') {
      this.events.push({ type: 'achievement_trigger', id: 'magma_cleared' });
    } else if (bossId === 'great_eggsplosion') {
      this.events.push({ type: 'achievement_trigger', id: 'neon_cleared' });
    } else if (bossId === 'emperor_henperor') {
      this.events.push({ type: 'achievement_trigger', id: 'emperor_deposed' });
    }
  }

  private onBossFullyCleared(): void {
    // Clear leftover minions, then give a generous reward-collection window before Victory / next wave!
    this.enemies.clear();
    if (this.state.mode === 'campaign') {
      this.state.waveState = 'victory_delay';
      this.state.waveTimer = 5.5;
    } else {
      this.state.waveState = 'clearing';
      this.state.waveTimer = 4.2;
    }
  }

  private triggerSystemVictory(): void {
    const sys = STAR_SYSTEMS[this.state.systemIndex]!;
    let stars = 1;
    if (this.state.score >= sys.starThresholds[1] || this.state.livesLostInRun <= 1) stars = 2;
    if (this.state.score >= sys.starThresholds[2] && this.state.livesLostInRun === 0) stars = 3;
    else if (this.state.score >= sys.starThresholds[2]) stars = Math.max(stars, 2);
    if (this.state.livesLostInRun === 0) {
      stars = Math.max(stars, 2);
      this.events.push({ type: 'achievement_trigger', id: 'untouchable' });
    }
    if (this.state.score >= sys.starThresholds[1] && this.state.livesLostInRun === 0) {
      stars = 3;
    }

    this.state.starsEarned = stars;
    this.state.victory = true;
    this.events.push({
      type: 'system_clear',
      systemIndex: this.state.systemIndex,
      stars,
      score: this.state.score,
      goldenEggs: this.state.goldenEggsEarned,
    });
  }

  private registerKillCombo(x: number, y: number): void {
    this.state.comboCount++;
    this.state.comboTimer = COMBO_CONSTANTS.decaySec;

    let mult = 1;
    for (let i = COMBO_CONSTANTS.tiers.length - 1; i >= 0; i--) {
      if (this.state.comboCount >= COMBO_CONSTANTS.tiers[i]!) {
        mult = COMBO_CONSTANTS.multipliers[i]!;
        break;
      }
    }

    if (mult > this.state.comboMultiplier) {
      this.state.comboMultiplier = mult;
      if (mult > this.state.maxComboMultiplier) {
        this.state.maxComboMultiplier = mult;
      }
      this.events.push({ type: 'combo_tier_up', multiplier: mult, x, y });
      if (mult >= 8) {
        this.events.push({ type: 'achievement_trigger', id: 'fever_8x' });
      }
    }
  }

  private pickGiftWeapon(player: PlayerEntity): WeaponId {
    // 55% chance to drop current weapon so players reliably climb levels; 45% exciting switch!
    if (this.rng.chance(0.55)) return player.weaponId;
    return this.rng.pick(WEAPON_IDS);
  }

  private pickSpecialPowerup(): PickupKind {
    const r = this.rng.next();
    if (r < 0.2) return 'wingman';
    if (r < 0.4) return 'hot_sauce';
    if (r < 0.56) return 'chrono';
    if (r < 0.73) return 'magnet';
    if (r < 0.87) return 'emp';
    return 'fever_star';
  }

  private maybeSpawnDrops(e: EnemyEntity, player: PlayerEntity): void {
    const cfg = ENEMY_ARCHETYPES[e.archetype];
    const diff = DIFFICULTIES[this.state.difficulty];

    // Supply UFOs always reward an exciting Special Powerup (or rare 1-UP Extra Life!)
    if (e.archetype === 'ufo') {
      const lifeChance = player.lives <= 2 ? 0.45 : player.lives < player.maxLives ? 0.25 : 0;
      const bonusKind = this.rng.chance(lifeChance) ? 'life' : this.pickSpecialPowerup();
      this.spawnPickup(bonusKind, e.x + 14, e.y, 'ion', 1);
    }

    // Fever Star turns defeated enemies into bonus Golden Eggs!
    if (player.feverStarTimer > 0 && !cfg.isHazard && this.rng.chance(0.28)) {
      this.spawnPickup('golden_egg', e.x - 10, e.y, 'ion', 2);
    }

    // Pity Gift guarantee if wave is almost done and 0 gifts dropped
    if (this.state.giftsDroppedThisWave === 0 && this.enemies.activeCount <= 4 && !cfg.isHazard) {
      this.state.giftsDroppedThisWave++;
      this.spawnPickup('gift', e.x, e.y, this.pickGiftWeapon(player), 1);
      return;
    }

    const chance = Math.min(1, cfg.dropChance * diff.dropRateMul);
    if (!this.rng.chance(chance)) return;

    // Rare Extra Life (1-UP Heart) when below max lives
    if (!cfg.isHazard && player.lives < player.maxLives) {
      const rareLifeChance = player.lives <= 2 ? 0.025 : 0.01;
      if (this.rng.chance(rareLifeChance)) {
        this.spawnPickup('life', e.x, e.y, 'ion', 1);
        return;
      }
    }

    // Exciting Tactical Powerup roll (higher on Armored Roosters!)
    const specialChance = e.archetype === 'armored' ? 0.16 : cfg.isHazard ? 0.04 : 0.085;
    if (this.rng.chance(specialChance)) {
      this.spawnPickup(this.pickSpecialPowerup(), e.x, e.y, 'ion', 1);
      return;
    }

    const feverGoldBoost = this.state.comboMultiplier >= 4 ? 0.14 : 0;
    const roll = this.rng.next();
    if (roll < cfg.giftWeight) {
      this.state.giftsDroppedThisWave++;
      this.spawnPickup('gift', e.x, e.y, this.pickGiftWeapon(player), 1);
    } else if (roll < cfg.giftWeight + cfg.shieldWeight) {
      this.spawnPickup('shield', e.x, e.y, 'ion', 1);
    } else if (roll < cfg.giftWeight + cfg.shieldWeight + cfg.roastWeight) {
      this.spawnPickup('roast', e.x, e.y, 'ion', 4);
    } else if (roll < cfg.giftWeight + cfg.shieldWeight + cfg.roastWeight + cfg.goldenEggWeight + feverGoldBoost) {
      this.spawnPickup('golden_egg', e.x, e.y, 'ion', this.state.comboMultiplier >= 8 ? 2 : 1);
    } else {
      this.spawnPickup('drumstick', e.x, e.y, 'ion', 1);
    }
  }

  spawnPickup(
    kind: PickupKind,
    x: number,
    y: number,
    weaponId: WeaponId,
    value: number,
  ): PickupEntity | null {
    const pk = this.pickups.acquire();
    if (!pk) return null;
    pk.id = this.allocId();
    pk.kind = kind;
    pk.weaponId = weaponId;
    pk.x = x;
    pk.y = y;
    pk.prevX = x;
    pk.prevY = y;
    pk.vx = this.rng.range(-58, 58);
    pk.vy = this.rng.range(-125, -60);
    pk.rot = 0;
    pk.prevRot = 0;
    pk.age = 0;
    pk.value = value;
    return pk;
  }

  private collectPickup(pk: PickupEntity, player: PlayerEntity): void {
    switch (pk.kind) {
      case 'gift': {
        const wCfg = WEAPONS[pk.weaponId];
        if (pk.weaponId === player.weaponId) {
          if (player.weaponLevel >= 10) {
            player.overdriveFreeTimer = HEAT_CONSTANTS.overdriveFreeSec;
            player.heat = 0;
            player.overheated = false;
            this.state.score += 5000;
            this.events.push({ type: 'overdrive_trigger', x: player.x, y: player.y - 24 });
            this.events.push({ type: 'achievement_trigger', id: 'max_overdrive' });
          } else {
            player.weaponLevel++;
            this.events.push({
              type: 'weapon_upgrade',
              weaponId: player.weaponId,
              level: player.weaponLevel,
              x: player.x,
              y: player.y - 24,
              switched: false,
            });
          }
        } else {
          player.weaponId = pk.weaponId;
          this.events.push({
            type: 'weapon_upgrade',
            weaponId: player.weaponId,
            level: player.weaponLevel,
            x: player.x,
            y: player.y - 24,
            switched: true,
          });
        }
        this.events.push({
          type: 'pickup_collect',
          kind: 'gift',
          x: pk.x,
          y: pk.y,
          label: `${wCfg.name.toUpperCase()} LV.${player.weaponLevel}`,
          colorHex: wCfg.colorHex,
        });
        break;
      }

      case 'drumstick':
      case 'roast': {
        const pts = pk.kind === 'roast' ? 600 : 180;
        const feverMul = player.feverStarTimer > 0 ? POWERUP_CONSTANTS.feverStarScoreMul : 1;
        this.state.score += pts * this.state.comboMultiplier * feverMul;
        player.food += pk.value;
        let label = pk.kind === 'roast' ? 'ROAST +4!' : '+1';
        while (player.food >= player.foodRequired) {
          player.food -= player.foodRequired;
          if (player.missiles < player.maxMissiles) {
            player.missiles++;
            label = '+1 MEGA MISSILE!';
          } else {
            this.state.score += 1500;
            label = 'MISSILE FULL +1500';
          }
        }
        this.events.push({
          type: 'pickup_collect',
          kind: pk.kind,
          x: pk.x,
          y: pk.y,
          label,
          colorHex: 0xffc72c,
        });
        break;
      }

      case 'golden_egg': {
        const feverMul = player.feverStarTimer > 0 ? POWERUP_CONSTANTS.feverStarScoreMul : 1;
        this.state.goldenEggsEarned += pk.value;
        this.state.score += 350 * pk.value * feverMul;
        this.events.push({
          type: 'pickup_collect',
          kind: 'golden_egg',
          x: pk.x,
          y: pk.y,
          label: `+${pk.value} EGG${pk.value > 1 ? 'S' : ''}`,
          colorHex: 0xffc72c,
        });
        break;
      }

      case 'shield': {
        player.shieldTimer = Math.max(player.shieldTimer, PLAYER_CONSTANTS.shieldDurationSec);
        this.events.push({
          type: 'pickup_collect',
          kind: 'shield',
          x: pk.x,
          y: pk.y,
          label: 'ENERGY SHIELD!',
          colorHex: 0x22e5ff,
        });
        break;
      }

      case 'life': {
        let label = '+1 EXTRA LIFE!';
        if (player.lives < player.maxLives) {
          player.lives++;
        } else {
          this.state.score += 5000;
          player.shieldTimer = Math.max(player.shieldTimer, 8);
          label = 'MAX LIVES! +5000';
        }
        this.events.push({
          type: 'pickup_collect',
          kind: 'life',
          x: pk.x,
          y: pk.y,
          label,
          colorHex: 0x28f08e,
        });
        break;
      }

      case 'wingman': {
        player.wingmanTimer = POWERUP_CONSTANTS.wingmanDurationSec;
        player.wingmanFireCooldown = 0.05;
        this.events.push({
          type: 'pickup_collect',
          kind: 'wingman',
          x: pk.x,
          y: pk.y,
          label: 'WINGMAN DRONES!',
          colorHex: 0x22e5ff,
        });
        break;
      }

      case 'hot_sauce': {
        player.hotSauceTimer = POWERUP_CONSTANTS.hotSauceDurationSec;
        this.events.push({
          type: 'pickup_collect',
          kind: 'hot_sauce',
          x: pk.x,
          y: pk.y,
          label: '2X HOT SAUCE!',
          colorHex: 0xff5722,
        });
        break;
      }

      case 'chrono': {
        player.chronoTimer = POWERUP_CONSTANTS.chronoDurationSec;
        this.events.push({
          type: 'pickup_collect',
          kind: 'chrono',
          x: pk.x,
          y: pk.y,
          label: 'BULLET TIME!',
          colorHex: 0x9ef7ff,
        });
        break;
      }

      case 'magnet': {
        player.magnetTimer = POWERUP_CONSTANTS.magnetDurationSec;
        this.events.push({
          type: 'pickup_collect',
          kind: 'magnet',
          x: pk.x,
          y: pk.y,
          label: 'SUPER MAGNET!',
          colorHex: 0xff3b7f,
        });
        break;
      }

      case 'emp': {
        this.triggerEmpPulse(player, pk.x, pk.y);
        this.events.push({
          type: 'pickup_collect',
          kind: 'emp',
          x: pk.x,
          y: pk.y,
          label: 'EMP SHOCKWAVE!',
          colorHex: 0xb788ff,
        });
        break;
      }

      case 'fever_star': {
        player.feverStarTimer = POWERUP_CONSTANTS.feverStarDurationSec;
        this.state.comboTimer = COMBO_CONSTANTS.decaySec;
        if (this.state.comboMultiplier < 2) {
          this.state.comboMultiplier = 2;
          this.state.comboCount = Math.max(this.state.comboCount, COMBO_CONSTANTS.tiers[1]!);
          if (this.state.maxComboMultiplier < 2) this.state.maxComboMultiplier = 2;
        }
        this.events.push({
          type: 'pickup_collect',
          kind: 'fever_star',
          x: pk.x,
          y: pk.y,
          label: 'FEVER STAR 2X!',
          colorHex: 0xffc72c,
        });
        break;
      }
    }
  }

  private triggerEmpPulse(player: PlayerEntity, originX: number, originY: number): void {
    // 1. Vaporize every active enemy projectile on screen!
    const bulletsCleared = this.enemyBullets.activeCount;
    if (bulletsCleared > 0) {
      this.state.score += bulletsCleared * 25;
      this.enemyBullets.clear();
    }

    // 2. Deal AoE electric damage & stun surviving non-hazard enemies for 2.5s
    const activeIds: number[] = [];
    for (let s = 0; s < this.enemies.activeCount; s++) {
      activeIds.push(this.enemies.activeIndices[s]!);
    }
    let stunnedCount = 0;
    for (let i = 0; i < activeIds.length; i++) {
      const idx = activeIds[i]!;
      const e = this.enemies.items[idx]!;
      if (!e.active) continue;
      this.damageEnemy(idx, POWERUP_CONSTANTS.empEnemyDamage, e.x, e.y, player);
      if (e.active) {
        const cfg = ENEMY_ARCHETYPES[e.archetype];
        if (!cfg.isHazard) {
          e.stunTimer = Math.max(e.stunTimer, POWERUP_CONSTANTS.empStunSec);
          e.shockTimer = Math.max(e.shockTimer, POWERUP_CONSTANTS.empStunSec);
          if (e.aiState === 'telegraph' || e.aiState === 'diving') {
            e.aiState = 'formation';
          }
          stunnedCount++;
        }
      }
    }

    // 3. Zap Boss if fighting
    if (this.state.boss.active && this.state.boss.state === 'fighting') {
      this.damageBossCore(POWERUP_CONSTANTS.empBossDamage, this.state.boss.x, this.state.boss.y);
    }

    this.state.screenShakeReq = Math.max(this.state.screenShakeReq, 11);
    this.events.push({
      type: 'emp_pulse',
      x: originX,
      y: originY,
      bulletsCleared,
      stunnedCount,
    });
  }

  private hitPlayer(player: PlayerEntity): void {
    // Energy shield absorbs 1 full hit cleanly!
    if (player.shieldTimer > 0) {
      player.shieldTimer = 0;
      player.invulnTimer = 1.4;
      player.hitFlash = 0.25;
      this.state.screenShakeReq = Math.max(this.state.screenShakeReq, 8);
      this.events.push({
        type: 'player_hit',
        x: player.x,
        y: player.y,
        shieldAbsorbed: true,
      });
      return;
    }

    // Lose a life, break combo, drop weapon level by 2 (min 1), clear nearby enemy bullets
    player.lives--;
    this.state.livesLostInRun++;
    this.state.comboCount = 0;
    this.state.comboMultiplier = 1;
    player.weaponLevel = Math.max(1, player.weaponLevel - PLAYER_CONSTANTS.deathLevelPenalty);
    player.heat = 0;
    player.overheated = false;
    player.hitFlash = 0.35;
    this.state.screenShakeReq = Math.max(this.state.screenShakeReq, 16);
    this.state.hitstopTimer = 0.06;

    // Clear nearby eggs in 180-unit safety halo so respawns never feel unfair
    const clearSq = 190 * 190;
    this.enemyBullets.forEachActive((eb, idx) => {
      const dx = eb.x - player.x;
      const dy = eb.y - player.y;
      if (dx * dx + dy * dy <= clearSq) {
        this.enemyBullets.releaseByItemIndex(idx);
      }
    });

    this.events.push({
      type: 'player_hit',
      x: player.x,
      y: player.y,
      shieldAbsorbed: false,
    });
    this.events.push({ type: 'player_death', x: player.x, y: player.y });

    if (player.lives <= 0) {
      this.state.gameOver = true;
      this.events.push({
        type: 'game_over',
        score: this.state.score,
        wave: this.state.waveIndex + 1,
        goldenEggs: this.state.goldenEggsEarned,
      });
    } else {
      player.respawnTimer = PLAYER_CONSTANTS.respawnDelaySec;
    }
  }
}
