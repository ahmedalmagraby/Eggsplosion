import { ENEMY_ARCHETYPES, type EnemyArchetype } from '../config/enemies.ts';
import type { FormationKind, WaveDefinition } from '../config/campaigns.ts';
import type { ArenaMetrics, EnemyEntity, SimEvent } from './types.ts';
import type { Pool } from './pool.ts';
import type { SeededRng } from './rng.ts';
import { clamp, lerp } from './arena.ts';

export interface FormationSlot {
  homeX: number;
  homeY: number;
  startX: number;
  startY: number;
  enterDuration: number;
  phaseOffset: number;
}

/**
 * Computes normalized layout-responsive slot positions for any formation pattern
 * so Mobile Portrait (640w) and PC Landscape (900..1440w) keep crisp spacing & fairness.
 */
export function computeFormationSlot(
  formation: FormationKind,
  slotIndex: number,
  total: number,
  arena: ArenaMetrics,
): FormationSlot {
  const playW = arena.playableRight - arena.playableLeft;
  const playH = arena.playableBottom - arena.playableTop;
  const cx = arena.playableLeft + playW * 0.5;
  const topY = arena.playableTop + 34;
  const isPortrait = arena.layout === 'portrait';

  let homeX = cx;
  let homeY = topY + 60;
  let startX = cx;
  let startY = -60;
  let enterDuration = 0.85 + (slotIndex % 6) * 0.08;
  const phaseOffset = slotIndex * 0.42;

  switch (formation) {
    case 'phalanx':
    case 'royal_guard':
    case 'ufo_escort': {
      const cols = isPortrait ? Math.min(6, Math.max(4, Math.ceil(Math.sqrt(total * 1.1)))) : Math.min(9, Math.max(5, Math.ceil(total / 3)));
      const rows = Math.max(1, Math.ceil(total / cols));
      const row = Math.floor(slotIndex / cols);
      const col = slotIndex % cols;
      const itemsInRow = row === rows - 1 ? total - row * cols : cols;
      const spacingX = Math.min(isPortrait ? 86 : 104, (playW - 88) / Math.max(1, cols - 1 || 1));
      const spacingY = Math.min(72, (playH * 0.42) / Math.max(1, rows));
      const rowWidth = (itemsInRow - 1) * spacingX;
      homeX = cx - rowWidth * 0.5 + col * spacingX;
      homeY = topY + 26 + row * spacingY;
      startX = row % 2 === 0 ? arena.playableLeft - 90 - col * 36 : arena.playableRight + 90 + col * 36;
      startY = homeY - 70;
      enterDuration = 0.75 + row * 0.14 + col * 0.04;
      break;
    }

    case 'sine_swoop': {
      const cols = isPortrait ? 5 : 8;
      const row = Math.floor(slotIndex / cols);
      const col = slotIndex % cols;
      const itemsInRow = Math.min(cols, total - row * cols);
      const span = playW * 0.78;
      const u = itemsInRow <= 1 ? 0.5 : col / (itemsInRow - 1);
      homeX = arena.playableLeft + playW * 0.11 + u * span;
      homeY = topY + 42 + row * 68;
      startX = slotIndex % 2 === 0 ? -70 : arena.worldWidth + 70;
      startY = arena.playableTop + 120;
      enterDuration = 0.9 + slotIndex * 0.03;
      break;
    }

    case 'v_wing_dive':
    case 'pincer_dive': {
      const half = Math.ceil(total / 2);
      const isRight = slotIndex >= half;
      const localIdx = isRight ? slotIndex - half : slotIndex;
      const t = half <= 1 ? 0 : localIdx / (half - 1);
      const spreadX = playW * (isPortrait ? 0.4 : 0.42);
      homeX = isRight ? cx + 34 + t * (spreadX - 34) : cx - 34 - t * (spreadX - 34);
      homeY = topY + 34 + (1 - Math.abs(t - 0.5) * 1.1) * (playH * 0.28) + (localIdx % 2) * 38;
      startX = isRight ? arena.worldWidth + 80 : -80;
      startY = topY - 40 + localIdx * 12;
      enterDuration = 0.8 + localIdx * 0.06;
      break;
    }

    case 'orbit_ring': {
      const ring = slotIndex < Math.ceil(total * 0.62) ? 0 : 1;
      const ringCount = ring === 0 ? Math.ceil(total * 0.62) : total - Math.ceil(total * 0.62);
      const ringIdx = ring === 0 ? slotIndex : slotIndex - Math.ceil(total * 0.62);
      const angle = (ringIdx / Math.max(1, ringCount)) * Math.PI * 2;
      const rx = playW * (ring === 0 ? 0.34 : 0.19);
      const ry = playH * (ring === 0 ? 0.18 : 0.1);
      const ringCy = topY + playH * 0.23;
      homeX = cx + Math.cos(angle) * rx;
      homeY = ringCy + Math.sin(angle) * ry;
      startX = cx + Math.cos(angle) * (rx + 280);
      startY = -90;
      enterDuration = 0.95 + ringIdx * 0.03;
      break;
    }

    case 'diagonal_escalator': {
      const lanes = isPortrait ? 3 : 4;
      const lane = slotIndex % lanes;
      const posInLane = Math.floor(slotIndex / lanes);
      const perLane = Math.ceil(total / lanes);
      const u = perLane <= 1 ? 0.5 : posInLane / (perLane - 1);
      homeX = arena.playableLeft + 54 + u * (playW - 108);
      homeY = topY + 28 + lane * 68 + (u - 0.5) * 32;
      startX = lane % 2 === 0 ? -90 - posInLane * 42 : arena.worldWidth + 90 + posInLane * 42;
      startY = homeY - 90;
      enterDuration = 0.85 + posInLane * 0.06;
      break;
    }

    case 'double_helix': {
      const strand = slotIndex % 2;
      const idx = Math.floor(slotIndex / 2);
      const perStrand = Math.ceil(total / 2);
      const u = perStrand <= 1 ? 0.5 : idx / (perStrand - 1);
      homeX = arena.playableLeft + 52 + u * (playW - 104);
      const wave = Math.sin(u * Math.PI * 2 + strand * Math.PI);
      homeY = topY + playH * 0.21 + wave * (playH * 0.12);
      startX = strand === 0 ? -70 : arena.worldWidth + 70;
      startY = homeY;
      enterDuration = 0.8 + idx * 0.05;
      break;
    }

    case 'spiral_vortex': {
      const t = slotIndex / Math.max(1, total - 1);
      const angle = t * Math.PI * 4.5;
      const radiusX = lerp(playW * 0.08, playW * 0.39, t);
      const radiusY = lerp(playH * 0.04, playH * 0.21, t);
      const centerY = topY + playH * 0.24;
      homeX = cx + Math.cos(angle) * radiusX;
      homeY = centerY + Math.sin(angle) * radiusY;
      startX = cx;
      startY = -80;
      enterDuration = 0.75 + t * 0.7;
      break;
    }

    default: {
      homeX = cx;
      homeY = topY + 80;
      startX = cx;
      startY = -80;
    }
  }

  // Strictly guarantee every formation slot stays inside playable margins
  homeX = clamp(homeX, arena.playableLeft + 34, arena.playableRight - 34);
  homeY = clamp(homeY, arena.playableTop + 30, arena.playableBottom - 200);

  return { homeX, homeY, startX, startY, enterDuration, phaseOffset };
}

export function initEnemyEntity(
  e: EnemyEntity,
  id: number,
  archetype: EnemyArchetype,
  x: number,
  y: number,
  hpScale: number,
  fireRateScale: number,
  rng: SeededRng,
): void {
  const cfg = ENEMY_ARCHETYPES[archetype];
  e.id = id;
  e.archetype = archetype;
  e.x = x;
  e.y = y;
  // Critical interpolation invariant: reset prev* on spawn/acquire!
  e.prevX = x;
  e.prevY = y;
  e.vx = 0;
  e.vy = 0;
  e.rot = 0;
  e.prevRot = 0;
  e.radius = cfg.radius;
  e.maxHp = Math.max(6, Math.round(cfg.baseHp * hpScale));
  e.hp = e.maxHp;
  e.score = cfg.score;
  e.slotIndex = 0;
  e.homeX = x;
  e.homeY = y;
  e.startX = x;
  e.startY = y;
  e.enterProgress = 0;
  e.enterDuration = 0.9;
  e.phaseOffset = rng.range(0, Math.PI * 2);
  e.animTime = rng.range(0, 10);
  const invFire = 1 / Math.max(0.3, fireRateScale);
  e.fireTimer = rng.range(cfg.fireCooldownMin * invFire, cfg.fireCooldownMax * invFire);
  e.aiState = 'entering';
  e.stateTimer = 0;
  e.diveTargetX = x;
  e.diveTargetY = y;
  e.hitFlash = 0;
  e.shockTimer = 0;
  e.stunTimer = 0;
  e.wingPhase = rng.range(0, Math.PI * 2);
  e.armorStage = 0;
}

export function spawnWaveFormation(
  wave: WaveDefinition,
  enemies: Pool<EnemyEntity>,
  arena: ArenaMetrics,
  hpScale: number,
  fireRateScale: number,
  nextId: () => number,
  rng: SeededRng,
): { hazardRemaining: number; ufoRemaining: number } {
  if (wave.formation === 'asteroid_drift' || wave.formation === 'comet_storm') {
    return {
      hazardRemaining: wave.count,
      ufoRemaining: wave.ufoEscorts ?? 0,
    };
  }

  for (let i = 0; i < wave.count; i++) {
    const e = enemies.acquire();
    if (!e) break;

    let arch: EnemyArchetype = wave.primaryEnemy;
    if (wave.secondaryEnemy) {
      if (wave.formation === 'phalanx' || wave.formation === 'royal_guard') {
        // Place armored/secondary elites in the front/top rows
        if (i < Math.ceil(wave.count * 0.35)) arch = wave.secondaryEnemy;
      } else if (i % 3 === 0) {
        arch = wave.secondaryEnemy;
      }
    }

    const slot = computeFormationSlot(wave.formation, i, wave.count, arena);
    initEnemyEntity(e, nextId(), arch, slot.startX, slot.startY, hpScale, fireRateScale, rng);
    e.slotIndex = i;
    e.homeX = slot.homeX;
    e.homeY = slot.homeY;
    e.startX = slot.startX;
    e.startY = slot.startY;
    e.enterDuration = slot.enterDuration;
    e.phaseOffset = slot.phaseOffset;
    e.enterProgress = 0;
    e.aiState = 'entering';
  }

  return {
    hazardRemaining: 0,
    ufoRemaining: wave.ufoEscorts ?? 0,
  };
}

export function spawnHazardEntity(
  archetype: EnemyArchetype,
  enemies: Pool<EnemyEntity>,
  arena: ArenaMetrics,
  hpScale: number,
  nextId: () => number,
  rng: SeededRng,
  overrideX?: number,
): EnemyEntity | null {
  const e = enemies.acquire();
  if (!e) return null;

  const isComet = archetype === 'comet';
  const margin = 46;
  const x =
    overrideX !== undefined
      ? clamp(overrideX, arena.playableLeft + margin, arena.playableRight - margin)
      : rng.range(arena.playableLeft + margin, arena.playableRight - margin);
  const y = -48;
  initEnemyEntity(e, nextId(), archetype, x, y, hpScale, 1, rng);
  e.aiState = 'hazard';
  const fallSpeed = (isComet ? rng.range(250, 355) : rng.range(160, 245)) * arena.speedParityMul;
  e.vx = rng.range(-75, 75);
  e.vy = fallSpeed;
  e.rot = rng.range(0, Math.PI * 2);
  e.prevRot = e.rot;
  return e;
}

export function spawnUfoEntity(
  enemies: Pool<EnemyEntity>,
  arena: ArenaMetrics,
  hpScale: number,
  fireRateScale: number,
  nextId: () => number,
  rng: SeededRng,
): EnemyEntity | null {
  const e = enemies.acquire();
  if (!e) return null;
  const fromLeft = rng.chance(0.5);
  const x = fromLeft ? -54 : arena.worldWidth + 54;
  const y = arena.playableTop + rng.range(38, 92);
  initEnemyEntity(e, nextId(), 'ufo', x, y, hpScale, fireRateScale, rng);
  e.aiState = 'sweeping';
  e.vx = (fromLeft ? 1 : -1) * rng.range(135, 175);
  e.vy = 0;
  e.homeY = y;
  return e;
}

export function reprojectFormationOnResize(
  formationKind: FormationKind,
  enemies: Pool<EnemyEntity>,
  oldArena: ArenaMetrics,
  newArena: ArenaMetrics,
): void {
  const activeFormationTotal = Math.max(1, enemies.activeCount);
  const oldPlayW = Math.max(1, oldArena.playableRight - oldArena.playableLeft);
  const oldPlayH = Math.max(1, oldArena.playableBottom - oldArena.playableTop);
  const newPlayW = Math.max(1, newArena.playableRight - newArena.playableLeft);
  const newPlayH = Math.max(1, newArena.playableBottom - newArena.playableTop);

  enemies.forEachActive((e) => {
    if (e.aiState === 'entering' || e.aiState === 'formation') {
      const slot = computeFormationSlot(formationKind, e.slotIndex, activeFormationTotal, newArena);
      e.homeX = slot.homeX;
      e.homeY = slot.homeY;
    }
    const u = clamp((e.x - oldArena.playableLeft) / oldPlayW, 0.04, 0.96);
    const v = clamp((e.y - oldArena.playableTop) / oldPlayH, 0.04, 0.92);
    e.x = newArena.playableLeft + u * newPlayW;
    e.y = newArena.playableTop + v * newPlayH;
    e.prevX = e.x;
    e.prevY = e.y;
    e.prevRot = e.rot;
  });
}

export function updateEnemyMovement(
  e: EnemyEntity,
  formationKind: FormationKind,
  formationTime: number,
  arena: ArenaMetrics,
  playerX: number,
  playerY: number,
  dt: number,
  rng: SeededRng,
  events: SimEvent[],
): boolean {
  // Returns true if entity should be despawned (left screen)
  e.prevX = e.x;
  e.prevY = e.y;
  e.prevRot = e.rot;
  e.animTime += dt;
  if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
  if (e.shockTimer > 0) e.shockTimer = Math.max(0, e.shockTimer - dt);
  if (e.stunTimer > 0) {
    e.stunTimer = Math.max(0, e.stunTimer - dt);
    return false;
  }

  const isDive = e.aiState === 'diving' || e.aiState === 'telegraph';
  e.wingPhase += dt * (isDive ? 18 : 9.5);

  if (e.aiState === 'hazard') {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.rot += (e.vx >= 0 ? 1.8 : -1.8) * dt;
    if (e.x < arena.playableLeft + 24 && e.vx < 0) e.vx = -e.vx;
    if (e.x > arena.playableRight - 24 && e.vx > 0) e.vx = -e.vx;
    return e.y > arena.worldHeight + 90;
  }

  if (e.aiState === 'sweeping') {
    e.x += e.vx * dt;
    e.y = e.homeY + Math.sin(e.animTime * 2.8) * 18;
    if (e.x < arena.playableLeft + 36 && e.vx < 0) {
      e.vx = Math.abs(e.vx);
    } else if (e.x > arena.playableRight - 36 && e.vx > 0) {
      e.vx = -Math.abs(e.vx);
    }
    return false;
  }

  if (e.aiState === 'entering') {
    e.enterProgress += dt / Math.max(0.25, e.enterDuration);
    const t = clamp(e.enterProgress, 0, 1);
    // Smooth cubic ease-out
    const ease = 1 - Math.pow(1 - t, 3);
    e.x = lerp(e.startX, e.homeX, ease);
    e.y = lerp(e.startY, e.homeY, ease);
    if (t >= 1) {
      e.aiState = 'formation';
      e.stateTimer = rng.range(2.2, 5.8);
    }
    return false;
  }

  if (e.aiState === 'telegraph') {
    e.stateTimer -= dt;
    // Shake eagerly while telegraphing dive!
    e.x = e.homeX + Math.sin(e.animTime * 48) * 4;
    if (e.stateTimer <= 0) {
      e.aiState = 'diving';
      const dx = e.diveTargetX - e.x;
      const dy = e.diveTargetY - e.y;
      const len = Math.hypot(dx, dy) || 1;
      const diveSpeed = 420 * arena.speedParityMul;
      e.vx = (dx / len) * diveSpeed;
      e.vy = (dy / len) * diveSpeed;
    }
    return false;
  }

  if (e.aiState === 'diving') {
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.rot = Math.atan2(e.vy, e.vx) - Math.PI * 0.5;
    if (e.y > arena.worldHeight + 70 || e.x < -80 || e.x > arena.worldWidth + 80) {
      // Loop cleanly back in from top to rejoin formation
      e.x = e.homeX;
      e.y = -48;
      e.prevX = e.x;
      e.prevY = e.y;
      e.rot = 0;
      e.prevRot = 0;
      e.startX = e.x;
      e.startY = e.y;
      e.enterProgress = 0;
      e.enterDuration = 0.8;
      e.aiState = 'entering';
    }
    return false;
  }

  // Standard 'formation' choreography
  const playW = arena.playableRight - arena.playableLeft;
  const playH = arena.playableBottom - arena.playableTop;
  const cx = arena.playableLeft + playW * 0.5;
  let targetX = e.homeX;
  let targetY = e.homeY;

  if (formationKind === 'orbit_ring' || formationKind === 'spiral_vortex') {
    const orbitSpeed = formationKind === 'spiral_vortex' ? 0.85 : 0.65;
    const dx = e.homeX - cx;
    const centerY = arena.playableTop + 34 + playH * 0.23;
    const dy = e.homeY - centerY;
    const cos = Math.cos(formationTime * orbitSpeed);
    const sin = Math.sin(formationTime * orbitSpeed);
    targetX = cx + dx * cos - dy * sin * 1.1;
    targetY = centerY + (dx * sin * 0.45 + dy * cos);
  } else if (formationKind === 'sine_swoop' || formationKind === 'double_helix') {
    const ampX = Math.min(48, playW * 0.08);
    const ampY = Math.min(28, playH * 0.045);
    targetX = e.homeX + Math.sin(formationTime * 1.6 + e.phaseOffset) * ampX;
    targetY = e.homeY + Math.cos(formationTime * 2.1 + e.phaseOffset) * ampY;
  } else {
    const sway = Math.min(44, playW * 0.068);
    targetX = e.homeX + Math.sin(formationTime * 1.25) * sway;
    targetY = e.homeY + Math.sin(formationTime * 2.2 + e.phaseOffset) * 10;
  }

  targetX = clamp(targetX, arena.playableLeft + 26, arena.playableRight - 26);
  targetY = clamp(targetY, arena.playableTop + 26, arena.playableBottom - 160);

  const follow = Math.min(1, dt * 8);
  e.x += (targetX - e.x) * follow;
  e.y += (targetY - e.y) * follow;
  e.rot = Math.sin(formationTime * 2.5 + e.phaseOffset) * 0.08;

  // Kamikaze pilots periodically telegraph & dive at player
  if (e.archetype === 'kamikaze') {
    e.stateTimer -= dt;
    if (e.stateTimer <= 0) {
      e.aiState = 'telegraph';
      e.stateTimer = 0.65;
      e.diveTargetX = clamp(playerX, arena.playableLeft + 36, arena.playableRight - 36);
      e.diveTargetY = arena.playableBottom + 90;
      events.push({ type: 'kamikaze_telegraph', x: e.x, y: e.y });
    }
  } else {
    void playerY;
  }

  return false;
}
