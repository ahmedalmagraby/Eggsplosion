import { describe, expect, it } from 'vitest';
import { BOSS_ORDER } from '../../config/bosses.ts';
import { sweptSegmentPointDistSq } from '../collision.ts';
import { GameSimulation } from '../simulation.ts';
import type { InputSnapshot } from '../types.ts';

function makeInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
  return {
    hasPointerTarget: false,
    targetX: 0,
    targetY: 0,
    deltaX: 0,
    deltaY: 0,
    axisX: 0,
    axisY: 0,
    firing: true,
    coolHold: false,
    launchMissile: false,
    smartHeatGuard: true,
    ...overrides,
  };
}

describe('Core Simulation, Swept Collisions, Bosses & 10,000-Frame Soak', () => {
  it('prevents fast projectile tunneling via swept segment-vs-circle detection', () => {
    // Bullet jumps straight over (100, 100) from y=60 to y=140 in a single tick
    const distSq = sweptSegmentPointDistSq(100, 60, 100, 140, 100, 100);
    expect(distSq).toBe(0);
    const missDistSq = sweptSegmentPointDistSq(100, 60, 100, 140, 140, 100);
    expect(missDistSq).toBe(1600);
  });

  it('charges Mega-Missile via food drops and clears all enemy bullets on detonation', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 777,
    });
    const p = sim.state.players[0]!;
    const startMissiles = p.missiles;

    // Collect enough roasts to gain +1 Mega-Missile
    for (let i = 0; i < 7; i++) {
      sim.spawnPickup('roast', p.x, p.y, 'ion', 4);
    }
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(p.missiles).toBe(startMissiles + 1);

    // Spawn enemy bullets then launch Mega-Missile
    for (let i = 0; i < 15; i++) {
      const eb = sim.enemyBullets.acquire()!;
      eb.id = 9000 + i;
      eb.kind = 'egg';
      eb.x = 300 + i * 20;
      eb.y = 200;
      eb.prevX = eb.x;
      eb.prevY = eb.y;
      eb.vx = 0;
      eb.vy = 100;
      eb.age = 0;
      eb.maxAge = 5;
    }
    expect(sim.enemyBullets.activeCount).toBe(15);

    let detonated = false;
    for (let i = 0; i < 45; i++) {
      const res = sim.step(makeInput({ firing: false, launchMissile: i === 0 }), 1 / 60);
      if (res.events.some((e) => e.type === 'missile_detonate')) {
        detonated = true;
        break;
      }
    }
    expect(detonated).toBe(true);
    expect(sim.enemyBullets.activeCount).toBe(0);
  });

  it('cycles through all 5 Boss phase transitions cleanly to boss_defeat', () => {
    for (let sysIdx = 0; sysIdx < BOSS_ORDER.length; sysIdx++) {
      const sim = new GameSimulation(1280, 800);
      sim.resetRun({
        mode: 'campaign',
        systemIndex: sysIdx,
        difficulty: 'veteran',
        chassisId: 'brimstone',
        skinId: 'cobalt',
        trailId: 'plasma_blue',
        seed: 500 + sysIdx,
      });

      // Jump directly to the Boss wave (index 4)
      sim.enemies.clear();
      sim.state.waveIndex = 3;
      sim.state.waveState = 'active';
      sim.state.hazardRemaining = 0;
      sim.state.ufoRemaining = 0;

      // Advance until boss spawns and enters fighting state
      let sawWarning = false;
      for (let i = 0; i < 320; i++) {
        const res = sim.step(makeInput({ firing: false }), 1 / 60);
        if (res.events.some((e) => e.type === 'boss_warning')) sawWarning = true;
        if (sim.state.boss.active && sim.state.boss.state === 'fighting') break;
      }
      expect(sawWarning).toBe(true);
      expect(sim.state.boss.bossId).toBe(BOSS_ORDER[sysIdx]);

      // Equip max Lv.10 Hyper Plasma and hold under boss to verify phases 2, 3 & defeat
      const p = sim.state.players[0]!;
      p.weaponId = 'hyper';
      p.weaponLevel = 10;
      p.invulnTimer = 999;

      let sawP2 = false;
      let sawP3 = false;
      let sawDefeat = false;

      for (let i = 0; i < 3600; i++) {
        p.x = sim.state.boss.x;
        p.prevX = p.x;
        const res = sim.step(makeInput({ firing: true, smartHeatGuard: true }), 1 / 60);
        for (const ev of res.events) {
          if (ev.type === 'boss_phase' && ev.phase === 2) sawP2 = true;
          if (ev.type === 'boss_phase' && ev.phase === 3) sawP3 = true;
          if (ev.type === 'boss_defeat') sawDefeat = true;
        }
        if (sawDefeat) break;
      }

      expect(sawP2).toBe(true);
      expect(sawP3).toBe(true);
      expect(sawDefeat).toBe(true);
    }
  });

  it('survives a 10,000-frame Endless Mode soak with zero NaNs and zero pool overflows', () => {
    const sim = new GameSimulation(390, 844);
    sim.resetRun({
      mode: 'endless',
      systemIndex: 0,
      difficulty: 'superstar',
      chassisId: 'valkyrie',
      skinId: 'solar',
      trailId: 'prism_rainbow',
      seed: 1337,
    });

    const p = sim.state.players[0]!;
    p.invulnTimer = 9999;
    p.weaponLevel = 6;

    for (let tick = 0; tick < 10_000; tick++) {
      const sweep = Math.sin(tick * 0.045);
      const res = sim.step(
        makeInput({
          axisX: sweep,
          axisY: Math.cos(tick * 0.03) * 0.4,
          firing: true,
          smartHeatGuard: true,
          launchMissile: tick % 400 === 0,
        }),
        1 / 60,
      );
      void res;

      if (tick % 500 === 0) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
        expect(Number.isFinite(sim.state.score)).toBe(true);
        expect(sim.enemies.activeCount).toBeLessThanOrEqual(sim.enemies.capacity);
        expect(sim.playerBullets.activeCount).toBeLessThanOrEqual(sim.playerBullets.capacity);
        expect(sim.enemyBullets.activeCount).toBeLessThanOrEqual(sim.enemyBullets.capacity);
      }
    }

    expect(sim.state.score).toBeGreaterThan(0);
    expect(sim.state.killsTotal).toBeGreaterThan(20);
  });

  it('telegraphs hazard edge warning triangles before spawning asteroids and keeps title showcase non-blinking', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'title_bg',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 99,
    });
    expect(sim.state.players[0]!.invulnTimer).toBe(0);

    // Jump into System 1 Wave 3 (asteroid_drift) and verify hazardWarnings appear before asteroids spawn
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 99,
    });
    sim.enemies.clear();
    sim.state.waveIndex = 1;
    sim.state.waveState = 'active';
    sim.state.hazardRemaining = 0;
    sim.state.ufoRemaining = 0;

    let sawWarning = false;
    let warnX = 0;
    let sawSpawnedHazard = false;

    for (let i = 0; i < 360; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
      if (!sawWarning && sim.state.hazardWarnings.length > 0) {
        sawWarning = true;
        warnX = sim.state.hazardWarnings[0]!.x;
      }
      if (sawWarning && sim.enemies.activeCount > 0) {
        sim.enemies.forEachActive((e) => {
          if (e.aiState === 'hazard' && Math.abs(e.x - warnX) < 10) {
            sawSpawnedHazard = true;
          }
        });
        if (sawSpawnedHazard) break;
      }
    }

    expect(sawWarning).toBe(true);
    expect(sawSpawnedHazard).toBe(true);
  });

  it('gives time to collect all Boss rewards via Victory Loot Vacuum before firing system_clear', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 404,
    });
    sim.enemies.clear();
    sim.state.waveIndex = 3;
    sim.state.waveState = 'active';
    sim.state.hazardRemaining = 0;
    sim.state.ufoRemaining = 0;

    for (let i = 0; i < 320; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
      if (sim.state.boss.active && sim.state.boss.state === 'fighting') break;
    }

    // Defeat Boss #1 cleanly
    const p = sim.state.players[0]!;
    p.weaponId = 'hyper';
    p.weaponLevel = 10;
    p.invulnTimer = 999;
    sim.state.boss.hp = 10;

    let pickupsCollectedPostBoss = 0;
    let sawVictory = false;
    let bossDied = false;
    let eggsAtBossDeath = 0;

    for (let i = 0; i < 600; i++) {
      p.x = sim.state.boss.active ? sim.state.boss.x : p.x;
      p.prevX = p.x;
      const res = sim.step(makeInput({ firing: !bossDied }), 1 / 60);
      for (const ev of res.events) {
        if (ev.type === 'boss_defeat') {
          bossDied = true;
          eggsAtBossDeath = sim.state.goldenEggsEarned;
        }
        if (bossDied && ev.type === 'pickup_collect') pickupsCollectedPostBoss++;
        if (ev.type === 'system_clear') sawVictory = true;
      }
      if (sawVictory) break;
    }

    expect(bossDied).toBe(true);
    expect(sawVictory).toBe(true);
    // Player collects ALL 6 celebratory boss drops (3 golden eggs + 3 roasts) before end screen opens!
    expect(pickupsCollectedPostBoss).toBeGreaterThanOrEqual(6);
    expect(sim.state.goldenEggsEarned).toBeGreaterThan(eggsAtBossDeath);
  });

  it('activates Wingman Drones, Spicy Hot-Sauce, Chrono Hourglass, Super Magnet, Fever Star, and Extra Life cleanly', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 2026,
    });
    // Advance past intro so enemies are active on screen
    for (let i = 0; i < 120; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
      if (sim.state.waveState === 'active' && sim.enemies.activeCount > 0) break;
    }

    const p = sim.state.players[0]!;
    p.invulnTimer = 999;

    // 1. Extra Life (+1 heart, and at max lives gives +5000 + shield)
    const startLives = p.lives;
    sim.spawnPickup('life', p.x, p.y, 'ion', 1);
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(p.lives).toBe(startLives + 1);

    p.lives = p.maxLives;
    const scoreBeforeMaxLife = sim.state.score;
    sim.spawnPickup('life', p.x, p.y, 'ion', 1);
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(p.lives).toBe(p.maxLives);
    expect(sim.state.score).toBeGreaterThanOrEqual(scoreBeforeMaxLife + 5000);
    expect(p.shieldTimer).toBeGreaterThan(0);

    // 2. Wingman Drones auto-fire twin homing bolts even when player is not pressing fire
    sim.playerBullets.clear();
    sim.spawnPickup('wingman', p.x, p.y, 'ion', 1);
    for (let i = 0; i < 10; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
    }
    expect(p.wingmanTimer).toBeGreaterThan(10);
    expect(sim.playerBullets.activeCount).toBeGreaterThanOrEqual(2);

    // 3. Spicy Hot-Sauce doubles player weapon bullet damage
    sim.playerBullets.clear();
    p.wingmanTimer = 0;
    p.fireCooldown = 0;
    sim.step(makeInput({ firing: true }), 1 / 60);
    const baseDmg = sim.playerBullets.items[sim.playerBullets.activeIndices[0]!]!.damage;

    sim.playerBullets.clear();
    p.fireCooldown = 0;
    sim.spawnPickup('hot_sauce', p.x, p.y, 'ion', 1);
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(p.hotSauceTimer).toBeGreaterThan(9);
    sim.step(makeInput({ firing: true }), 1 / 60);
    const boostedDmg = sim.playerBullets.items[sim.playerBullets.activeIndices[0]!]!.damage;
    expect(boostedDmg).toBeCloseTo(baseDmg * 2, 2);

    // 4. Chrono Hourglass slows enemy projectiles to 40% while player shots stay 100%
    const eb = sim.enemyBullets.acquire()!;
    eb.id = 8801;
    eb.kind = 'egg';
    eb.x = p.x + 200;
    eb.y = 200;
    eb.prevX = eb.x;
    eb.prevY = eb.y;
    eb.vx = 0;
    eb.vy = 240;
    eb.age = 0;
    eb.maxAge = 5;
    eb.splitDone = false;
    eb.homingTimer = 0;

    sim.spawnPickup('chrono', p.x, p.y, 'ion', 1);
    sim.step(makeInput({ firing: false }), 1 / 60);
    const yBefore = eb.y;
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(eb.y - yBefore).toBeCloseTo(240 * (1 / 60) * 0.4, 2);

    // 5. Super Magnet pulls far-away Golden Eggs straight into the ship
    sim.pickups.clear();
    sim.spawnPickup('magnet', p.x, p.y, 'ion', 1);
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(p.magnetTimer).toBeGreaterThan(10);
    const eggsBefore = sim.state.goldenEggsEarned;
    const farEgg = sim.spawnPickup('golden_egg', p.x + 360, p.y - 320, 'ion', 2)!;
    farEgg.vx = 0;
    farEgg.vy = 0;
    for (let i = 0; i < 120; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
      if (sim.state.goldenEggsEarned > eggsBefore) break;
    }
    expect(sim.state.goldenEggsEarned).toBe(eggsBefore + 2);

    // 6. Fever Star boosts combo >= x2 and locks comboTimer against decay
    sim.state.comboCount = 0;
    sim.state.comboMultiplier = 1;
    sim.spawnPickup('fever_star', p.x, p.y, 'ion', 1);
    sim.step(makeInput({ firing: false }), 1 / 60);
    expect(p.feverStarTimer).toBeGreaterThan(9);
    expect(sim.state.comboMultiplier).toBeGreaterThanOrEqual(2);
    const lockedComboTimer = sim.state.comboTimer;
    for (let i = 0; i < 60; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
    }
    expect(sim.state.comboTimer).toBeCloseTo(lockedComboTimer, 4);
  });

  it('EMP Pulse clears all enemy projectiles, stuns surviving enemies, and emits emp_pulse', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'superstar',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 909,
    });
    for (let i = 0; i < 120; i++) {
      sim.step(makeInput({ firing: false }), 1 / 60);
      if (sim.state.waveState === 'active' && sim.enemies.activeCount > 0) break;
    }

    // Ensure at least one enemy has high HP so it survives EMP damage and gets stunned
    const firstEnemyIdx = sim.enemies.activeIndices[0]!;
    const survivor = sim.enemies.items[firstEnemyIdx]!;
    survivor.hp = 500;
    survivor.maxHp = 500;

    // Spawn 10 enemy bullets
    for (let i = 0; i < 10; i++) {
      const eb = sim.enemyBullets.acquire()!;
      eb.id = 9100 + i;
      eb.kind = 'egg';
      eb.x = 320 + i * 30;
      eb.y = 260;
      eb.prevX = eb.x;
      eb.prevY = eb.y;
      eb.vx = 0;
      eb.vy = 120;
      eb.age = 0;
      eb.maxAge = 5;
      eb.splitDone = false;
      eb.homingTimer = 0;
    }
    expect(sim.enemyBullets.activeCount).toBe(10);

    const p = sim.state.players[0]!;
    sim.spawnPickup('emp', p.x, p.y, 'ion', 1);
    const res = sim.step(makeInput({ firing: false }), 1 / 60);

    expect(sim.enemyBullets.activeCount).toBe(0);
    expect(survivor.stunTimer).toBeGreaterThan(2);
    expect(survivor.hp).toBeLessThan(500);
    expect(res.events.some((e) => e.type === 'emp_pulse')).toBe(true);
  });
});
