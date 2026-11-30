import { describe, expect, it } from 'vitest';
import { computeArenaMetrics } from '../arena.ts';
import { InputManager } from '../../input/InputManager.ts';

describe('InputManager Cross-Platform Ergonomics', () => {
  it('applies 1.25x relative touch-drag delta without initial pointerdown teleport jump', () => {
    const input = new InputManager();
    const arena = computeArenaMetrics(390, 844);

    // Initial touch down must produce zero delta jump
    input.handlePointerDown(1, 'touch', 0, 120, 600, undefined, 100);
    const snap0 = input.pollSnapshot(arena, 100);
    expect(snap0.deltaX).toBe(0);
    expect(snap0.deltaY).toBe(0);
    expect(snap0.hasPointerTarget).toBe(false);
    expect(snap0.firing).toBe(true);

    // Drag right by 100 CSS px -> scales by 1.25 / arena.scaleToScreen
    input.handlePointerMove(1, 'touch', 220, 580);
    const snap1 = input.pollSnapshot(arena, 116);
    expect(snap1.deltaX).toBeCloseTo((100 * 1.25) / arena.scaleToScreen, 3);
    expect(snap1.deltaY).toBeCloseTo((-20 * 1.25) / arena.scaleToScreen, 3);
  });

  it('debounces Mega-Missile within 250ms across HUD button & two-finger tap', () => {
    const input = new InputManager();
    const arena = computeArenaMetrics(390, 844);

    // Finger 1 steering
    input.handlePointerDown(1, 'touch', 0, 150, 600, undefined, 500);
    // Dedicated HUD missile fires at t = 550ms
    expect(input.triggerHudMissile(550)).toBe(true);
    // Second canvas touch 40ms later is debounced (prevents double-fire!)
    input.handlePointerDown(2, 'touch', 0, 300, 650, undefined, 590);

    const s1 = input.pollSnapshot(arena, 590);
    expect(s1.launchMissile).toBe(true);

    // Subsequent poll immediately has launchMissile === false
    const s2 = input.pollSnapshot(arena, 620);
    expect(s2.launchMissile).toBe(false);

    // After 250ms window passes, missile triggers cleanly again
    expect(input.triggerHudMissile(850)).toBe(true);
  });

  it('arbitrates PC dual-input with >2.5px mouse deadband so keyboard is not overridden by jitter', () => {
    const input = new InputManager();
    const arena = computeArenaMetrics(1440, 900);

    input.handlePointerMove(0, 'mouse', 500, 500);
    expect(input.getActiveMode()).toBe('mouse');

    // Switch to keyboard WASD
    input.handleKeyDown('KeyD', false, 100);
    expect(input.getActiveMode()).toBe('keyboard');

    // Tiny 1.5px desk vibration must NOT hijack mode back to mouse
    input.handlePointerMove(0, 'mouse', 501, 501);
    expect(input.getActiveMode()).toBe('keyboard');

    // Deliberate 12px mouse move switches cleanly back to mouse
    input.handlePointerMove(0, 'mouse', 515, 500);
    expect(input.getActiveMode()).toBe('mouse');
    const snap = input.pollSnapshot(arena, 120);
    expect(snap.hasPointerTarget).toBe(true);
  });
});
