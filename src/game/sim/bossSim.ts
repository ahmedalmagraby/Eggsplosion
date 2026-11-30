import { BOSSES, type BossId } from '../config/bosses.ts';
import type { EnemyArchetype, EnemyProjectileKind } from '../config/enemies.ts';
import type {
  ArenaMetrics,
  BossState,
  EnemyBullet,
  EnemyEntity,
  SimEvent,
} from './types.ts';
import type { Pool } from './pool.ts';
import type { SeededRng } from './rng.ts';
import { clamp } from './arena.ts';
import { initEnemyEntity } from './formations.ts';

export function createEmptyBossState(): BossState {
  return {
    active: false,
    bossId: 'mother_clucker',
    name: '',
    title: '',
    x: 0,
    y: -140,
    prevX: 0,
    prevY: -140,
    vx: 0,
    vy: 0,
    rot: 0,
    prevRot: 0,
    radius: 70,
    hp: 1,
    maxHp: 1,
    phase: 1,
    state: 'entering',
    stateTimer: 0,
    attackIndex: 0,
    attackTimer: 1.5,
    hitFlash: 0,
    wingPhase: 0,
    enraged: false,
    parts: [],
    beams: [],
  };
}

export function spawnBoss(
  boss: BossState,
  bossId: BossId,
  arena: ArenaMetrics,
  hpScale: number,
  events: SimEvent[],
): void {
  const cfg = BOSSES[bossId];
  const cx = arena.playableLeft + (arena.playableRight - arena.playableLeft) * 0.5;
  boss.active = true;
  boss.bossId = bossId;
  boss.name = cfg.name;
  boss.title = cfg.title;
  boss.x = cx;
  boss.y = -130;
  boss.prevX = cx;
  boss.prevY = -130;
  boss.vx = 0;
  boss.vy = 0;
  boss.rot = 0;
  boss.prevRot = 0;
  boss.radius = cfg.radius;
  boss.maxHp = Math.round(cfg.baseHp * hpScale);
  boss.hp = boss.maxHp;
  boss.phase = 1;
  boss.state = 'entering';
  boss.stateTimer = 0;
  boss.attackIndex = 0;
  boss.attackTimer = 1.1;
  boss.hitFlash = 0;
  boss.wingPhase = 0;
  boss.enraged = false;

  boss.parts = cfg.parts.map((p) => {
    const partHp = Math.round(p.hp * hpScale);
    return {
      id: p.id,
      label: p.label,
      offsetX: p.offsetX,
      offsetY: p.offsetY,
      worldX: cx + p.offsetX,
      worldY: -130 + p.offsetY,
      radius: p.radius,
      hp: partHp,
      maxHp: partHp,
      active: true,
      destructible: p.destructible,
      shieldsCore: Boolean(p.shieldsCore),
      hitFlash: 0,
    };
  });

  boss.beams = [];

  events.push({
    type: 'boss_warning',
    bossId,
    name: cfg.name,
    title: cfg.title,
  });
}

export function syncBossPartWorldCoords(boss: BossState): void {
  for (let i = 0; i < boss.parts.length; i++) {
    const p = boss.parts[i]!;
    p.worldX = boss.x + p.offsetX;
    p.worldY = boss.y + p.offsetY;
  }
}

export function hasCoreShieldPart(boss: BossState): boolean {
  for (let i = 0; i < boss.parts.length; i++) {
    const p = boss.parts[i]!;
    if (p.active && p.shieldsCore) return true;
  }
  return false;
}

export function updateBoss(
  boss: BossState,
  arena: ArenaMetrics,
  playerX: number,
  playerY: number,
  enemyBullets: Pool<EnemyBullet>,
  enemies: Pool<EnemyEntity>,
  fireRateMul: number,
  eggSpeedMul: number,
  nextId: () => number,
  dt: number,
  rng: SeededRng,
  events: SimEvent[],
): boolean {
  // Returns true when boss death animation completes and boss clears
  if (!boss.active) return false;

  boss.prevX = boss.x;
  boss.prevY = boss.y;
  boss.prevRot = boss.rot;
  boss.wingPhase += dt * (boss.phase === 3 ? 13 : boss.phase === 2 ? 9.5 : 7);
  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  for (let i = 0; i < boss.parts.length; i++) {
    const p = boss.parts[i]!;
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
  }

  const playW = arena.playableRight - arena.playableLeft;
  const cx = arena.playableLeft + playW * 0.5;
  const homeY = arena.playableTop + Math.min(138, (arena.playableBottom - arena.playableTop) * 0.22);

  if (boss.state === 'entering') {
    boss.stateTimer += dt;
    const t = clamp(boss.stateTimer / 1.45, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    boss.y = -130 + (homeY - -130) * ease;
    boss.x = cx;
    syncBossPartWorldCoords(boss);
    if (t >= 1) {
      boss.state = 'fighting';
      boss.stateTimer = 0;
    }
    return false;
  }

  if (boss.state === 'dying') {
    boss.stateTimer += dt;
    boss.x += Math.sin(boss.stateTimer * 52) * 3.5;
    boss.rot = Math.sin(boss.stateTimer * 18) * 0.14;
    boss.beams.length = 0;
    syncBossPartWorldCoords(boss);
    if (boss.stateTimer >= 1.6) {
      boss.active = false;
      return true;
    }
    return false;
  }

  // Check Phase Transitions
  const cfg = BOSSES[boss.bossId];
  const hpRatio = boss.hp / Math.max(1, boss.maxHp);
  if (boss.phase === 1 && hpRatio <= cfg.phaseThresholds[0]) {
    boss.phase = 2;
    boss.attackTimer = 0.6;
    events.push({ type: 'boss_phase', phase: 2, x: boss.x, y: boss.y });
  } else if (boss.phase === 2 && hpRatio <= cfg.phaseThresholds[1]) {
    boss.phase = 3;
    boss.enraged = true;
    boss.attackTimer = 0.45;
    events.push({ type: 'boss_phase', phase: 3, x: boss.x, y: boss.y });
  }

  // Smooth boss cruising motion
  boss.stateTimer += dt;
  const cruiseSpeed = boss.phase === 3 ? 1.25 : boss.phase === 2 ? 0.95 : 0.72;
  const swayX = Math.max(40, playW * 0.5 - boss.radius - 58);
  const targetX = cx + Math.sin(boss.stateTimer * cruiseSpeed) * swayX;
  const targetY = homeY + Math.sin(boss.stateTimer * (cruiseSpeed * 1.7)) * 26;
  boss.x += (targetX - boss.x) * Math.min(1, dt * 4.5);
  boss.y += (targetY - boss.y) * Math.min(1, dt * 4.5);
  boss.rot = Math.sin(boss.stateTimer * cruiseSpeed) * 0.06;
  syncBossPartWorldCoords(boss);

  // Update active beams (telegraph -> active sweep)
  for (let bi = boss.beams.length - 1; bi >= 0; bi--) {
    const beam = boss.beams[bi]!;
    beam.originX = boss.x;
    beam.originY = boss.y + 34;
    if (beam.telegraphTimer > 0) {
      beam.telegraphTimer -= dt;
    } else {
      beam.activeTimer -= dt;
      beam.angle += beam.sweepSpeed * dt;
      // Spawn dense beam orbs along active beam line for crisp unified collision & visual trail
      if (Math.floor((beam.activeTimer + dt) * 18) !== Math.floor(beam.activeTimer * 18)) {
        const b = enemyBullets.acquire();
        if (b) {
          const speed = 560 * arena.speedParityMul * eggSpeedMul;
          b.id = nextId();
          b.kind = 'boss_beam_orb';
          b.x = beam.originX;
          b.y = beam.originY;
          b.prevX = b.x;
          b.prevY = b.y;
          b.vx = Math.sin(beam.angle) * speed;
          b.vy = Math.cos(beam.angle) * speed;
          b.rot = -beam.angle;
          b.prevRot = b.rot;
          b.radius = beam.width * 0.45;
          b.age = 0;
          b.maxAge = 3.0;
          b.splitDone = false;
          b.homingTimer = 0;
        }
      }
      if (beam.activeTimer <= 0) {
        boss.beams.splice(bi, 1);
      }
    }
  }

  // Attack cadence
  boss.attackTimer -= dt * fireRateMul;
  if (boss.attackTimer <= 0) {
    executeBossAttack(
      boss,
      arena,
      playerX,
      playerY,
      enemyBullets,
      enemies,
      eggSpeedMul,
      nextId,
      rng,
    );
    boss.attackIndex++;
    const baseCd = boss.phase === 3 ? 1.15 : boss.phase === 2 ? 1.5 : 1.85;
    boss.attackTimer = baseCd;
  }

  return false;
}

function spawnBossShot(
  bullets: Pool<EnemyBullet>,
  nextId: () => number,
  kind: EnemyProjectileKind,
  x: number,
  y: number,
  vx: number,
  vy: number,
  radius: number,
  homingTimer = 0,
): void {
  const b = bullets.acquire();
  if (!b) return;
  b.id = nextId();
  b.kind = kind;
  b.x = x;
  b.y = y;
  b.prevX = x;
  b.prevY = y;
  b.vx = vx;
  b.vy = vy;
  b.rot = Math.atan2(vy, vx) - Math.PI * 0.5;
  b.prevRot = b.rot;
  b.radius = radius;
  b.age = 0;
  b.maxAge = 6.0;
  b.splitDone = false;
  b.homingTimer = homingTimer;
}

function spawnBossMinions(
  enemies: Pool<EnemyEntity>,
  archetype: EnemyArchetype,
  count: number,
  boss: BossState,
  arena: ArenaMetrics,
  nextId: () => number,
  rng: SeededRng,
): void {
  // Keep arena clean — cap reinforcements at 6 active minions
  if (enemies.activeCount >= 6) return;
  for (let i = 0; i < count; i++) {
    const e = enemies.acquire();
    if (!e) break;
    const spread = (i - (count - 1) * 0.5) * 90;
    const tx = clamp(boss.x + spread, arena.playableLeft + 44, arena.playableRight - 44);
    const ty = boss.y + 92;
    initEnemyEntity(e, nextId(), archetype, boss.x, boss.y + 20, 0.75, 0.9, rng);
    e.homeX = tx;
    e.homeY = ty;
    e.startX = boss.x;
    e.startY = boss.y + 20;
    e.enterDuration = 0.6;
    e.aiState = 'entering';
  }
}

function executeBossAttack(
  boss: BossState,
  arena: ArenaMetrics,
  playerX: number,
  playerY: number,
  bullets: Pool<EnemyBullet>,
  enemies: Pool<EnemyEntity>,
  eggSpeedMul: number,
  nextId: () => number,
  rng: SeededRng,
): void {
  const speedMul = arena.speedParityMul * eggSpeedMul;
  const pattern = boss.attackIndex % 3;

  switch (boss.bossId) {
    case 'mother_clucker': {
      if (pattern === 0) {
        // Fan of golden/white eggs
        const n = boss.phase === 3 ? 9 : boss.phase === 2 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const frac = i / (n - 1) - 0.5;
          const ang = Math.PI * 0.5 + frac * 1.05;
          const spd = 250 * speedMul;
          spawnBossShot(bullets, nextId, 'egg', boss.x, boss.y + 42, Math.cos(ang) * spd, Math.sin(ang) * spd, 10);
        }
      } else if (pattern === 1) {
        // Feather knife wing sweep from surviving harness parts
        for (const p of boss.parts) {
          if (!p.active) continue;
          const ang = Math.atan2(playerY - p.worldY, playerX - p.worldX);
          for (let k = -1; k <= 1; k++) {
            const a = ang + k * 0.18;
            const spd = 305 * speedMul;
            spawnBossShot(bullets, nextId, 'feather_knife', p.worldX, p.worldY + 12, Math.cos(a) * spd, Math.sin(a) * spd, 8);
          }
        }
        if (boss.phase >= 2) {
          spawnBossMinions(enemies, 'chick', 2, boss, arena, nextId, rng);
        }
      } else {
        // Radial egg ring burst
        const ring = boss.phase === 3 ? 14 : 10;
        const offset = rng.range(0, 0.5);
        for (let i = 0; i < ring; i++) {
          const a = offset + (i / ring) * Math.PI * 2;
          const spd = 215 * speedMul;
          spawnBossShot(bullets, nextId, 'egg', boss.x, boss.y + 18, Math.cos(a) * spd, Math.sin(a) * spd, 9);
        }
      }
      break;
    }

    case 'yolk_cruiser': {
      if (pattern === 0) {
        // Cryo turret twin volleys
        for (const p of boss.parts) {
          if (!p.active) continue;
          const a = Math.atan2(playerY - p.worldY, playerX - p.worldX);
          const spd = 335 * speedMul;
          spawnBossShot(bullets, nextId, 'cryo_icicle', p.worldX, p.worldY + 18, Math.cos(a) * spd, Math.sin(a) * spd, 9);
          spawnBossShot(bullets, nextId, 'cryo_icicle', p.worldX, p.worldY + 18, Math.cos(a + 0.22) * spd, Math.sin(a + 0.22) * spd, 9);
          spawnBossShot(bullets, nextId, 'cryo_icicle', p.worldX, p.worldY + 18, Math.cos(a - 0.22) * spd, Math.sin(a - 0.22) * spd, 9);
        }
      } else if (pattern === 1 && boss.beams.length === 0) {
        // Telegraphed sweeping Cryo Beam!
        const dir = rng.chance(0.5) ? 1 : -1;
        boss.beams.push({
          active: true,
          telegraphTimer: 0.95,
          activeTimer: boss.phase === 3 ? 1.55 : 1.15,
          originX: boss.x,
          originY: boss.y + 34,
          angle: -dir * 0.65,
          width: 24,
          sweepSpeed: dir * 0.9,
        });
      } else {
        // Plasma orb wave + cryo hens in phase 2+
        const n = boss.phase === 3 ? 11 : 7;
        for (let i = 0; i < n; i++) {
          const a = Math.PI * 0.5 + (i / (n - 1) - 0.5) * 1.3;
          const spd = 275 * speedMul;
          spawnBossShot(bullets, nextId, 'plasma_orb', boss.x, boss.y + 40, Math.cos(a) * spd, Math.sin(a) * spd, 10);
        }
        if (boss.phase >= 2) spawnBossMinions(enemies, 'cryo', 2, boss, arena, nextId, rng);
      }
      break;
    }

    case 'cyber_rooster': {
      if (pattern === 0) {
        // Homing egg-rockets from plasma claws
        for (const p of boss.parts) {
          if (!p.active) continue;
          const spd = 240 * speedMul;
          spawnBossShot(bullets, nextId, 'homing_rocket', p.worldX, p.worldY + 20, (p.offsetX < 0 ? -90 : 90), spd * 0.7, 10, 1.55);
        }
        const n = boss.phase === 3 ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const a = Math.PI * 0.5 + (i / (n - 1) - 0.5) * 0.9;
          const spd = 310 * speedMul;
          spawnBossShot(bullets, nextId, 'feather_knife', boss.x, boss.y + 35, Math.cos(a) * spd, Math.sin(a) * spd, 8);
        }
      } else if (pattern === 1 && boss.beams.length === 0) {
        const dir = playerX >= boss.x ? 1 : -1;
        boss.beams.push({
          active: true,
          telegraphTimer: 0.9,
          activeTimer: 1.35,
          originX: boss.x,
          originY: boss.y + 36,
          angle: -dir * 0.55,
          width: 28,
          sweepSpeed: dir * 0.95,
        });
      } else {
        const n = boss.phase === 3 ? 16 : 12;
        for (let i = 0; i < n; i++) {
          const a = boss.stateTimer + (i / n) * Math.PI * 2;
          const spd = 245 * speedMul;
          spawnBossShot(bullets, nextId, 'plasma_orb', boss.x, boss.y + 20, Math.cos(a) * spd, Math.sin(a) * spd, 9);
        }
      }
      break;
    }

    case 'great_eggsplosion': {
      if (pattern === 0) {
        // Double counter-rotating cosmic rings
        const n = boss.phase === 3 ? 16 : 12;
        for (let i = 0; i < n; i++) {
          const a = boss.stateTimer * 1.4 + (i / n) * Math.PI * 2;
          const spd = (i % 2 === 0 ? 225 : 295) * speedMul;
          spawnBossShot(bullets, nextId, i % 2 === 0 ? 'plasma_orb' : 'toxic_egg', boss.x, boss.y + 20, Math.cos(a) * spd, Math.sin(a) * spd, 10);
        }
      } else if (pattern === 1) {
        // Hatched Hyper-Phoenix Chick fury in phase 3 or aimed bursts earlier
        const volleys = boss.phase === 3 ? 9 : 5;
        const aim = Math.atan2(playerY - boss.y, playerX - boss.x);
        for (let i = 0; i < volleys; i++) {
          const a = aim + (i / (volleys - 1) - 0.5) * 1.1;
          const spd = 335 * speedMul;
          spawnBossShot(bullets, nextId, 'feather_knife', boss.x, boss.y + 30, Math.cos(a) * spd, Math.sin(a) * spd, 9);
        }
        if (boss.phase >= 2) spawnBossMinions(enemies, 'chick', 3, boss, arena, nextId, rng);
      } else if (boss.beams.length === 0) {
        // Twin symmetrical scissor beams!
        boss.beams.push(
          {
            active: true,
            telegraphTimer: 0.95,
            activeTimer: 1.25,
            originX: boss.x,
            originY: boss.y + 30,
            angle: -0.75,
            width: 22,
            sweepSpeed: 0.72,
          },
          {
            active: true,
            telegraphTimer: 0.95,
            activeTimer: 1.25,
            originX: boss.x,
            originY: boss.y + 30,
            angle: 0.75,
            width: 22,
            sweepSpeed: -0.72,
          },
        );
      }
      break;
    }

    case 'emperor_henperor': {
      if (pattern === 0) {
        // Royal gravity ring + homing rockets from throne emitters
        const ring = boss.phase === 3 ? 18 : 14;
        for (let i = 0; i < ring; i++) {
          const a = boss.stateTimer + (i / ring) * Math.PI * 2;
          const spd = 250 * speedMul;
          spawnBossShot(bullets, nextId, 'plasma_orb', boss.x, boss.y + 24, Math.cos(a) * spd, Math.sin(a) * spd, 10);
        }
        for (const p of boss.parts) {
          if (!p.active || p.id === 'royal_crown') continue;
          spawnBossShot(bullets, nextId, 'homing_rocket', p.worldX, p.worldY + 20, 0, 230 * speedMul, 10, 1.7);
        }
      } else if (pattern === 1 && boss.beams.length === 0) {
        // Twin Imperial Singularity Beams
        boss.beams.push(
          {
            active: true,
            telegraphTimer: 0.95,
            activeTimer: 1.4,
            originX: boss.x,
            originY: boss.y + 34,
            angle: -0.82,
            width: 24,
            sweepSpeed: 0.8,
          },
          {
            active: true,
            telegraphTimer: 0.95,
            activeTimer: 1.4,
            originX: boss.x,
            originY: boss.y + 34,
            angle: 0.82,
            width: 24,
            sweepSpeed: -0.8,
          },
        );
        if (boss.phase >= 2) spawnBossMinions(enemies, 'armored', 2, boss, arena, nextId, rng);
      } else {
        // Aimed Imperial Feather Barrage + Toxic Eggs
        const aim = Math.atan2(playerY - boss.y, playerX - boss.x);
        const count = boss.phase === 3 ? 11 : 7;
        for (let i = 0; i < count; i++) {
          const a = aim + (i / (count - 1) - 0.5) * 1.35;
          const spd = 330 * speedMul;
          spawnBossShot(
            bullets,
            nextId,
            i % 3 === 0 ? 'toxic_egg' : 'feather_knife',
            boss.x,
            boss.y + 36,
            Math.cos(a) * spd,
            Math.sin(a) * spd,
            9,
          );
        }
      }
      break;
    }
  }
}
