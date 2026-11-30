import { describe, expect, it } from 'vitest';
import { computeArenaMetrics } from '../arena.ts';
import { computeFormationSlot } from '../formations.ts';
import { GameSimulation } from '../simulation.ts';

describe('Adaptive Arena & Orientation Reflow', () => {
  it('computes valid portrait and landscape bounds with safe-area + HUD reserves', () => {
    const portrait = computeArenaMetrics(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    expect(portrait.layout).toBe('portrait');
    expect(portrait.worldWidth).toBe(640);
    expect(portrait.worldHeight).toBeGreaterThanOrEqual(900);
    expect(portrait.worldHeight).toBeLessThanOrEqual(1280);
    expect(portrait.playableTop).toBeGreaterThan(70);
    expect(portrait.playableBottom).toBeLessThan(portrait.worldHeight - 60);

    const desktop = computeArenaMetrics(1920, 1080);
    expect(desktop.layout).toBe('landscape');
    expect(desktop.worldHeight).toBe(900);
    expect(desktop.worldWidth).toBe(1440);

    const ultrawide = computeArenaMetrics(2560, 1080);
    expect(ultrawide.worldWidth).toBe(1440); // tactical corridor capped cleanly
    expect(ultrawide.offsetX).toBeGreaterThan(100);
  });

  it('keeps every reflowed phalanx slot inside playable bounds across mobile & desktop', () => {
    const viewports = [
      [360, 800],
      [390, 844],
      [1440, 900],
      [1920, 1080],
    ] as const;

    for (const [vw, vh] of viewports) {
      const arena = computeArenaMetrics(vw, vh);
      for (let i = 0; i < 24; i++) {
        const slot = computeFormationSlot('phalanx', i, 24, arena);
        expect(slot.homeX).toBeGreaterThanOrEqual(arena.playableLeft);
        expect(slot.homeX).toBeLessThanOrEqual(arena.playableRight);
        expect(slot.homeY).toBeGreaterThanOrEqual(arena.playableTop);
        expect(slot.homeY).toBeLessThanOrEqual(arena.playableBottom);
      }
    }
  });

  it('clamps all active entities & resets prev* cleanly on mid-run landscape->portrait flip', () => {
    const sim = new GameSimulation(1920, 1080);
    sim.resetRun({
      mode: 'campaign',
      systemIndex: 0,
      difficulty: 'veteran',
      chassisId: 'interceptor',
      skinId: 'cobalt',
      trailId: 'plasma_blue',
      seed: 42,
    });

    // Advance past wave intro so chickens & pickups spawn
    const idle = {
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
    };
    for (let i = 0; i < 140; i++) sim.step(idle, 1 / 60);

    // Move player to right edge of 1440-wide landscape arena, then flip to 390x844 portrait
    const p = sim.state.players[0]!;
    p.x = 1380;
    sim.spawnPickup('golden_egg', 1390, 420, 'ion', 1);

    sim.resizeArena(390, 844, { top: 47, right: 0, bottom: 34, left: 0 });
    const a = sim.state.arena;

    expect(a.layout).toBe('portrait');
    expect(p.x).toBeLessThanOrEqual(a.playableRight);
    expect(p.x).toBeGreaterThanOrEqual(a.playableLeft);
    expect(p.prevX).toBe(p.x);
    expect(p.prevY).toBe(p.y);

    sim.enemies.forEachActive((e) => {
      expect(e.x).toBeGreaterThanOrEqual(a.playableLeft);
      expect(e.x).toBeLessThanOrEqual(a.playableRight);
      expect(e.prevX).toBe(e.x);
    });

    sim.pickups.forEachActive((pk) => {
      expect(pk.x).toBeGreaterThanOrEqual(a.playableLeft);
      expect(pk.x).toBeLessThanOrEqual(a.playableRight);
      expect(pk.prevX).toBe(pk.x);
    });
  });
});
