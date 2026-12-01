import { HEAT_CONSTANTS, POWERUP_CONSTANTS } from '../config/constants.ts';
import { WEAPONS, getWeaponLevelSpec, type WeaponId } from '../config/weapons.ts';
import type {
  BossState,
  EnemyEntity,
  InputSnapshot,
  PlayerBullet,
  PlayerEntity,
  SimEvent,
  VoltaicArcSnapshot,
} from './types.ts';
import type { Pool } from './pool.ts';
import type { SeededRng } from './rng.ts';

export interface VoltaicHitCallback {
  damageEnemy: (enemyIndex: number, damage: number, hitX: number, hitY: number) => void;
  damageBossPart: (partIndex: number, damage: number, hitX: number, hitY: number) => void;
  damageBossCore: (damage: number, hitX: number, hitY: number) => void;
}

/**
 * Updates player weapon heat, Smart Heat Guard feathering, cooldowns, and fires
 * projectiles or Voltaic 10Hz electric arcs.
 */
export function updatePlayerWeapon(
  player: PlayerEntity,
  input: InputSnapshot,
  dt: number,
  playerBullets: Pool<PlayerBullet>,
  enemies: Pool<EnemyEntity>,
  boss: BossState,
  voltaicArcs: VoltaicArcSnapshot[],
  nextBulletId: () => number,
  rng: SeededRng,
  events: SimEvent[],
  voltaicCb: VoltaicHitCallback,
): void {
  if (!player.active || player.respawnTimer > 0) return;

  if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);
  if (player.overdriveFreeTimer > 0) player.overdriveFreeTimer = Math.max(0, player.overdriveFreeTimer - dt);
  if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 6);

  // Overheat lockout handling
  if (player.overheated) {
    player.overheatTimer -= dt;
    player.heat = Math.max(0, (player.overheatTimer / HEAT_CONSTANTS.lockoutSec) * HEAT_CONSTANTS.max);
    if (player.overheatTimer <= 0) {
      player.overheated = false;
      player.heat = 0;
    }
    return;
  }

  const wantsFire = input.firing && !input.coolHold;
  const effectiveLevel = player.overdriveFreeTimer > 0 ? 11 : player.weaponLevel;
  const spec = getWeaponLevelSpec(player.weaponId, effectiveLevel);
  const weaponCfg = WEAPONS[player.weaponId];

  // Smart Heat Guard: feather fire pulses around 91% heat so mobile players can keep dodging
  let guardAllowsFire = true;
  if (wantsFire && input.smartHeatGuard && player.overdriveFreeTimer <= 0) {
    if (player.heat >= HEAT_CONSTANTS.guardThreshold) {
      guardAllowsFire = false;
    }
  }

  if (wantsFire && guardAllowsFire && player.fireCooldown <= 0) {
    player.fireCooldown = spec.cooldown;
    player.coolGraceTimer = HEAT_CONSTANTS.coolGraceSec;
    player.recoil = 1;

    // Record weapon used bitmask for "Arsenal Collector" achievement
    const bit = 1 << weaponBitIndex(player.weaponId);
    player.weaponsUsedMask |= bit;

    // Add heat unless inside Overdrive zero-heat burst
    if (player.overdriveFreeTimer <= 0) {
      player.heat = Math.min(HEAT_CONSTANTS.max, player.heat + spec.heat / player.coolMul);
      if (player.heat >= HEAT_CONSTANTS.max) {
        player.overheated = true;
        player.overheatTimer = HEAT_CONSTANTS.lockoutSec;
        events.push({ type: 'overheat_start', x: player.x, y: player.y - 22 });
      }
    }

    if (weaponCfg.isHitscanArc) {
      fireVoltaicArc(player, effectiveLevel, enemies, boss, voltaicArcs, events, voltaicCb);
    } else {
      fireProjectileWeapon(player, effectiveLevel, playerBullets, nextBulletId, rng, events);
    }
  } else {
    // Cooling curve
    if (player.coolGraceTimer > 0) {
      player.coolGraceTimer = Math.max(0, player.coolGraceTimer - dt);
    }
    const coolRate =
      HEAT_CONSTANTS.baseCoolPerSec *
      player.coolMul *
      (player.coolGraceTimer <= 0 ? HEAT_CONSTANTS.fastCoolMul : 0.72);
    player.heat = Math.max(0, player.heat - coolRate * dt);
  }
}

function weaponBitIndex(id: WeaponId): number {
  switch (id) {
    case 'ion':
      return 0;
    case 'neutron':
      return 1;
    case 'hyper':
      return 2;
    case 'voltaic':
      return 3;
    case 'vulcan':
      return 4;
  }
}

function fireProjectileWeapon(
  player: PlayerEntity,
  effectiveLevel: number,
  bullets: Pool<PlayerBullet>,
  nextBulletId: () => number,
  rng: SeededRng,
  events: SimEvent[],
): void {
  const cfg = WEAPONS[player.weaponId];
  const spec = getWeaponLevelSpec(player.weaponId, effectiveLevel);
  const count = spec.streams;
  const totalSpreadRad = (spec.spreadDeg * Math.PI) / 180;
  const jitterRad = ((cfg.jitterDeg ?? 0) * Math.PI) / 180;
  const hotSauceActive = player.hotSauceTimer > 0;
  const dmg = spec.damage * player.damageMul * (hotSauceActive ? POWERUP_CONSTANTS.hotSauceDamageMul : 1);

  for (let i = 0; i < count; i++) {
    const b = bullets.acquire();
    if (!b) break;

    const frac = count <= 1 ? 0 : i / (count - 1) - 0.5;
    let angle = -Math.PI * 0.5 + frac * totalSpreadRad;
    if (jitterRad > 0) {
      angle += rng.range(-jitterRad, jitterRad);
    }

    // Parallel horizontal offset for crisp classic twin/triple Ion & Hyper beams
    const lateralOffset =
      player.weaponId === 'ion' || player.weaponId === 'hyper' || player.weaponId === 'vulcan'
        ? frac * Math.min(34, (count - 1) * 11)
        : frac * 12;

    const sx = player.x + lateralOffset;
    const sy = player.y - 26;

    b.id = nextBulletId();
    b.weaponId = player.weaponId;
    b.x = sx;
    b.y = sy;
    b.prevX = sx;
    b.prevY = sy;
    b.vx = Math.cos(angle) * spec.speed;
    b.vy = Math.sin(angle) * spec.speed;
    b.rot = angle + Math.PI * 0.5;
    b.prevRot = b.rot;
    b.radius = spec.boltRadius;
    b.damage = dmg;
    b.pierceLeft = spec.pierce;
    b.lastHitEnemyId = -1;
    b.homingRate = cfg.homingTurnRate ?? 0;
    b.age = 0;
    b.maxAge = 2.2;
    b.colorHex = hotSauceActive ? 0xff5722 : cfg.colorHex;
    b.glowHex = hotSauceActive ? 0xff5722 : cfg.glowHex;
  }

  events.push({
    type: 'weapon_fire',
    weaponId: player.weaponId,
    x: player.x,
    y: player.y - 24,
    level: effectiveLevel,
  });
}

interface ArcTarget {
  kind: 'enemy' | 'boss_part' | 'boss_core';
  index: number;
  x: number;
  y: number;
}

const visitedEnemyFlags = new Uint8Array(256);

function fireVoltaicArc(
  player: PlayerEntity,
  effectiveLevel: number,
  enemies: Pool<EnemyEntity>,
  boss: BossState,
  voltaicArcs: VoltaicArcSnapshot[],
  events: SimEvent[],
  cb: VoltaicHitCallback,
): void {
  const cfg = WEAPONS.voltaic;
  const spec = getWeaponLevelSpec('voltaic', effectiveLevel);
  const range = cfg.voltaicRange ?? 560;
  const coneRad = cfg.voltaicConeRad ?? 0.42;
  const chainRadius = cfg.voltaicChainRadius ?? 185;
  const chainRadiusSq = chainRadius * chainRadius;
  const soloBonus = cfg.voltaicSoloBonus ?? 1.45;

  const originX = player.x;
  const originY = player.y - 28;
  const hotSauceActive = player.hotSauceTimer > 0;
  const baseDamage =
    spec.damage * player.damageMul * (hotSauceActive ? POWERUP_CONSTANTS.hotSauceDamageMul : 1);

  // 1. Find primary target within forward lock cone
  let primary: ArcTarget | null = null;
  let bestScore = Infinity;

  const eCount = enemies.activeCount;
  const eIndices = enemies.activeIndices;
  const eItems = enemies.items;

  for (let s = 0; s < eCount; s++) {
    const idx = eIndices[s]!;
    const e = eItems[idx]!;
    const dx = e.x - originX;
    const dy = e.y - originY;
    if (dy > 20) continue; // must be ahead of ship
    const dist = Math.hypot(dx, dy);
    if (dist > range) continue;
    const angOff = Math.abs(Math.atan2(dx, -dy));
    if (angOff > coneRad) continue;
    const score = dist + angOff * 220;
    if (score < bestScore) {
      bestScore = score;
      primary = { kind: 'enemy', index: idx, x: e.x, y: e.y };
    }
  }

  // Consider Boss sub-parts & core
  if (boss.active && boss.state === 'fighting') {
    for (let pi = 0; pi < boss.parts.length; pi++) {
      const part = boss.parts[pi]!;
      if (!part.active) continue;
      const dx = part.worldX - originX;
      const dy = part.worldY - originY;
      if (dy > 30) continue;
      const dist = Math.hypot(dx, dy);
      if (dist > range + part.radius) continue;
      const angOff = Math.abs(Math.atan2(dx, -dy));
      if (angOff > coneRad + 0.14) continue;
      const score = dist + angOff * 180;
      if (score < bestScore) {
        bestScore = score;
        primary = { kind: 'boss_part', index: pi, x: part.worldX, y: part.worldY };
      }
    }

    const bdx = boss.x - originX;
    const bdy = boss.y - originY;
    if (bdy <= 40) {
      const dist = Math.hypot(bdx, bdy);
      if (dist <= range + boss.radius) {
        const angOff = Math.abs(Math.atan2(bdx, -bdy));
        if (angOff <= coneRad + 0.2) {
          const score = dist + angOff * 180;
          if (score < bestScore) {
            bestScore = score;
            primary = { kind: 'boss_core', index: 0, x: boss.x, y: boss.y };
          }
        }
      }
    }
  }

  if (!primary) {
    // Idle forward crackling arc into space so player sees active firing feedback
    voltaicArcs.push({
      fromX: originX,
      fromY: originY,
      toX: originX + (Math.sin(player.x * 0.1) * 14),
      toY: originY - 220,
      ttl: 0.085,
      maxTtl: 0.085,
      colorHex: cfg.colorHex,
      isSoloOvercharge: false,
    });
    events.push({ type: 'voltaic_zap', x: originX, y: originY, chains: 0, soloOvercharge: false });
    return;
  }

  // 2. Build chain targets
  visitedEnemyFlags.fill(0);
  const visitedBossParts = new Set<number>();
  let visitedBossCore = false;

  const chain: ArcTarget[] = [primary];
  if (primary.kind === 'enemy') visitedEnemyFlags[primary.index] = 1;
  else if (primary.kind === 'boss_part') visitedBossParts.add(primary.index);
  else visitedBossCore = true;

  let curX = primary.x;
  let curY = primary.y;
  const maxNodes = 1 + spec.chains;

  while (chain.length < maxNodes) {
    let nextTarget: ArcTarget | null = null;
    let bestDistSq = chainRadiusSq;

    for (let s = 0; s < eCount; s++) {
      const idx = eIndices[s]!;
      if (visitedEnemyFlags[idx]) continue;
      const e = eItems[idx]!;
      const dx = e.x - curX;
      const dy = e.y - curY;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        nextTarget = { kind: 'enemy', index: idx, x: e.x, y: e.y };
      }
    }

    if (boss.active && boss.state === 'fighting') {
      for (let pi = 0; pi < boss.parts.length; pi++) {
        const part = boss.parts[pi]!;
        if (!part.active || visitedBossParts.has(pi)) continue;
        const dx = part.worldX - curX;
        const dy = part.worldY - curY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nextTarget = { kind: 'boss_part', index: pi, x: part.worldX, y: part.worldY };
        }
      }
      if (!visitedBossCore) {
        const dx = boss.x - curX;
        const dy = boss.y - curY;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nextTarget = { kind: 'boss_core', index: 0, x: boss.x, y: boss.y };
        }
      }
    }

    if (!nextTarget) break;
    chain.push(nextTarget);
    if (nextTarget.kind === 'enemy') visitedEnemyFlags[nextTarget.index] = 1;
    else if (nextTarget.kind === 'boss_part') visitedBossParts.add(nextTarget.index);
    else visitedBossCore = true;
    curX = nextTarget.x;
    curY = nextTarget.y;
  }

  // Solo-Boss Overcharge: +45% focused arc DPS when locking a solo Boss with zero secondary bounces!
  const isSoloBossOvercharge =
    chain.length === 1 && (primary.kind === 'boss_core' || primary.kind === 'boss_part');

  let prevX = originX;
  let prevY = originY;

  for (let i = 0; i < chain.length; i++) {
    const node = chain[i]!;
    const falloff = i === 0 ? (isSoloBossOvercharge ? soloBonus : 1.0) : Math.max(0.55, 1 - i * 0.1);
    const dmg = baseDamage * falloff;

    voltaicArcs.push({
      fromX: prevX,
      fromY: prevY,
      toX: node.x,
      toY: node.y,
      ttl: 0.095,
      maxTtl: 0.095,
      colorHex: hotSauceActive ? 0xff5722 : isSoloBossOvercharge ? 0xffc72c : cfg.colorHex,
      isSoloOvercharge: isSoloBossOvercharge,
    });

    if (node.kind === 'enemy') {
      cb.damageEnemy(node.index, dmg, node.x, node.y);
    } else if (node.kind === 'boss_part') {
      cb.damageBossPart(node.index, dmg, node.x, node.y);
    } else {
      cb.damageBossCore(dmg, node.x, node.y);
    }

    prevX = node.x;
    prevY = node.y;
  }

  events.push({
    type: 'voltaic_zap',
    x: originX,
    y: originY,
    chains: chain.length,
    soloOvercharge: isSoloBossOvercharge,
  });
}

/**
 * Twin flanking Wingman Drones: automatically track and fire homing cyan energy bolts
 * at nearby enemies or the active Boss while wingmanTimer > 0.
 */
export function updateWingmanDrones(
  player: PlayerEntity,
  dt: number,
  bullets: Pool<PlayerBullet>,
  enemies: Pool<EnemyEntity>,
  boss: BossState,
  nextBulletId: () => number,
): void {
  if (!player.active || player.respawnTimer > 0 || player.wingmanTimer <= 0) return;

  player.wingmanFireCooldown = Math.max(0, player.wingmanFireCooldown - dt);
  if (player.wingmanFireCooldown > 0) return;

  const hasTargets = enemies.activeCount > 0 || (boss.active && boss.state === 'fighting');
  if (!hasTargets) return;

  player.wingmanFireCooldown = POWERUP_CONSTANTS.wingmanFireIntervalSec;
  const hotSauceActive = player.hotSauceTimer > 0;
  const dmg =
    POWERUP_CONSTANTS.wingmanDamage *
    player.damageMul *
    (hotSauceActive ? POWERUP_CONSTANTS.hotSauceDamageMul : 1);
  const boltSpeed = 980;

  const offsets = [-44, 44] as const;
  for (let side = 0; side < offsets.length; side++) {
    const sx = player.x + offsets[side]!;
    const sy = player.y + 4;

    // Pick nearest target ahead of the drone (or boss)
    let tx = sx;
    let ty = sy - 300;
    let bestDistSq = Infinity;

    const eCount = enemies.activeCount;
    const eIndices = enemies.activeIndices;
    const eItems = enemies.items;
    for (let s = 0; s < eCount; s++) {
      const e = eItems[eIndices[s]!]!;
      if (e.y > sy + 60) continue;
      const dx = e.x - sx;
      const dy = e.y - sy;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        tx = e.x;
        ty = e.y;
      }
    }

    if (boss.active && boss.state === 'fighting') {
      const dx = boss.x - sx;
      const dy = boss.y - sy;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        tx = boss.x;
        ty = boss.y;
      }
    }

    const b = bullets.acquire();
    if (!b) break;
    const ang = Math.atan2(ty - sy, tx - sx);
    b.id = nextBulletId();
    b.weaponId = 'hyper';
    b.x = sx;
    b.y = sy;
    b.prevX = sx;
    b.prevY = sy;
    b.vx = Math.cos(ang) * boltSpeed;
    b.vy = Math.sin(ang) * boltSpeed;
    b.rot = ang + Math.PI * 0.5;
    b.prevRot = b.rot;
    b.radius = 6;
    b.damage = dmg;
    b.pierceLeft = 0;
    b.lastHitEnemyId = -1;
    b.homingRate = 2.6;
    b.age = 0;
    b.maxAge = 2.0;
    b.colorHex = hotSauceActive ? 0xff5722 : 0x22e5ff;
    b.glowHex = hotSauceActive ? 0xff5722 : 0x22e5ff;
  }
}
