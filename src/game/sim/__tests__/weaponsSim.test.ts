import { describe, expect, it } from 'vitest';
import { HEAT_CONSTANTS } from '../../config/constants.ts';
import { WEAPON_IDS } from '../../config/weapons.ts';
import { GameSimulation } from '../simulation.ts';
import type { InputSnapshot } from '../types.ts';

function fireInput(overrides: Partial<InputSnapshot> = {}): InputSnapshot {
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
    smartHeatGuard: false,
    ...overrides,
  };
}

describe('Weapons, Overheat, Smart Heat Guard & Voltaic Chain', () => {
  it('supports all 5 weapons across Lv.1–10 and triggers Max Overdrive on Lv.10 same-weapon gift', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 101,
    });
    const p = sim.state.players[0]!;

    for (const wid of WEAPON_IDS) {
      p.weaponId = wid;
      p.weaponLevel = 10;
      p.heat = 0;
      p.overheated = false;
      p.fireCooldown = 0;
      const res = sim.step(fireInput(), 1 / 60);
      const fired = res.events.some((e) => e.type === 'weapon_fire' || e.type === 'voltaic_zap');
      expect(fired).toBe(true);
    }

    // Same-color Gift at Lv.10 triggers Overdrive (+5000 score & zero-heat burst)
    p.weaponId = 'ion';
    p.weaponLevel = 10;
    const beforeScore = sim.state.score;
    sim.spawnPickup('gift', p.x, p.y, 'ion', 1);
    const res = sim.step(fireInput({ firing: false }), 1 / 60);
    expect(res.events.some((e) => e.type === 'overdrive_trigger')).toBe(true);
    expect(sim.state.score).toBe(beforeScore + 5000);
    expect(p.overdriveFreeTimer).toBeGreaterThan(2);

    // Different-color Gift switches weapon while preserving weaponLevel = 10
    sim.spawnPickup('gift', p.x, p.y, 'neutron', 1);
    sim.step(fireInput({ firing: false }), 1 / 60);
    expect(p.weaponId).toBe('neutron');
    expect(p.weaponLevel).toBe(10);
  });

  it('triggers overheat lockout without Smart Heat Guard and hovers safely WITH Smart Heat Guard', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 202,
    });

    const p = sim.state.players[0]!;
    p.weaponId = 'hyper';
    p.weaponLevel = 8;

    // 1. With Smart Heat Guard ON: continuous firing should NEVER hit overheated lockout!
    for (let i = 0; i < 600; i++) {
      sim.step(fireInput({ smartHeatGuard: true }), 1 / 60);
      expect(p.overheated).toBe(false);
    }
    expect(p.heat).toBeLessThan(HEAT_CONSTANTS.max);

    // 2. With Smart Heat Guard OFF: continuous firing triggers overheat lockout & then recovers
    let lockedOut = false;
    for (let i = 0; i < 600; i++) {
      sim.step(fireInput({ smartHeatGuard: false }), 1 / 60);
      if (p.overheated) {
        lockedOut = true;
        break;
      }
    }
    expect(lockedOut).toBe(true);

    // Recover after lockout duration
    for (let i = 0; i < 120; i++) {
      sim.step(fireInput({ firing: false }), 1 / 60);
    }
    expect(p.overheated).toBe(false);
    expect(p.heat).toBe(0);
  });

  it('applies Voltaic Fryer +45% Solo-Boss Overcharge when locking solo Boss', () => {
    const sim = new GameSimulation(1280, 800);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 303,
    });

    // Jump straight to wave 4 (Boss 1: Mother Clucker)
    const p = sim.state.players[0]!;
    p.weaponId = 'voltaic';
    p.weaponLevel = 5;

    // Clear wave 1 and manually activate boss in fighting state directly ahead of ship
    sim.enemies.clear();
    sim.state.waveState = 'active';
    sim.state.boss.active = true;
    sim.state.boss.state = 'fighting';
    sim.state.boss.x = p.x;
    sim.state.boss.y = p.y - 260;
    sim.state.boss.prevX = p.x;
    sim.state.boss.prevY = p.y - 260;
    sim.state.boss.hp = 1000;
    sim.state.boss.maxHp = 1000;
    sim.state.boss.parts = [];

    const res = sim.step(fireInput(), 1 / 60);
    const zap = res.events.find((e) => e.type === 'voltaic_zap');
    expect(zap).toBeDefined();
    if (zap && zap.type === 'voltaic_zap') {
      expect(zap.soloOvercharge).toBe(true);
    }
    expect(sim.state.boss.hp).toBeLessThan(1000);
    expect(sim.state.voltaicArcs.some((a) => a.isSoloOvercharge)).toBe(true);
  });
});
