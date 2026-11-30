import { HUD_RESERVE_PX } from '../config/constants.ts';
import type { ArenaMetrics, SafeInsets } from './types.ts';

export function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes responsive logical arena coordinates for both Mobile Portrait and PC Widescreen,
 * reserving safe-area insets + HUD chrome heights so enemies & pickups are never occluded.
 */
export function computeArenaMetrics(
  viewportWidth: number,
  viewportHeight: number,
  safeInsets: SafeInsets = { top: 0, right: 0, bottom: 0, left: 0 },
): ArenaMetrics {
  const vw = Math.max(240, viewportWidth);
  const vh = Math.max(320, viewportHeight);
  const aspect = vw / vh;
  const isPortrait = aspect < 1.0;

  let worldWidth: number;
  let worldHeight: number;
  let scaleToScreen: number;
  let offsetX: number;
  let offsetY: number;

  if (isPortrait) {
    worldWidth = 640;
    worldHeight = clamp(Math.round(worldWidth / aspect), 900, 1280);
    scaleToScreen = Math.min(vw / worldWidth, vh / worldHeight);
    offsetX = (vw - worldWidth * scaleToScreen) * 0.5;
    offsetY = (vh - worldHeight * scaleToScreen) * 0.5;
  } else {
    worldHeight = 900;
    // Cap gameplay corridor at 1440 (16:10) while full-bleed space shader fills ultrawide monitors
    worldWidth = clamp(Math.round(worldHeight * aspect), 900, 1440);
    scaleToScreen = Math.min(vw / worldWidth, vh / worldHeight);
    offsetX = (vw - worldWidth * scaleToScreen) * 0.5;
    offsetY = (vh - worldHeight * scaleToScreen) * 0.5;
  }

  const hudTopPx = isPortrait ? HUD_RESERVE_PX.topPortrait : HUD_RESERVE_PX.topLandscape;
  const hudBottomPx = isPortrait ? HUD_RESERVE_PX.bottomPortrait : HUD_RESERVE_PX.bottomLandscape;

  const topReserveWorld = (safeInsets.top + hudTopPx) / scaleToScreen;
  const bottomReserveWorld = (safeInsets.bottom + hudBottomPx) / scaleToScreen;
  const leftReserveWorld = Math.max(24, safeInsets.left / scaleToScreen + 24);
  const rightReserveWorld = Math.max(24, safeInsets.right / scaleToScreen + 24);

  const playableLeft = clamp(leftReserveWorld, 22, worldWidth * 0.16);
  const playableRight = clamp(worldWidth - rightReserveWorld, worldWidth * 0.84, worldWidth - 22);
  const playableTop = clamp(topReserveWorld, 56, worldHeight * 0.22);
  const playableBottom = clamp(worldHeight - bottomReserveWorld, worldHeight * 0.76, worldHeight - 44);

  const playableHeight = Math.max(400, playableBottom - playableTop);
  const speedParityMul = Math.sqrt(playableHeight / 780);

  return {
    viewportWidth: vw,
    viewportHeight: vh,
    worldWidth,
    worldHeight,
    playableLeft,
    playableRight,
    playableTop,
    playableBottom,
    layout: isPortrait ? 'portrait' : 'landscape',
    scaleToScreen,
    offsetX,
    offsetY,
    speedParityMul,
  };
}

/**
 * Converts a normalized coordinate (u in [0..1], v in [0..1]) inside the playable box to world space.
 */
export function normToPlayable(
  arena: ArenaMetrics,
  u: number,
  v: number,
  out: { x: number; y: number },
): void {
  out.x = arena.playableLeft + u * (arena.playableRight - arena.playableLeft);
  out.y = arena.playableTop + v * (arena.playableBottom - arena.playableTop);
}

/**
 * Converts client/viewport pixel coordinates to arena world space.
 */
export function screenToWorld(
  arena: ArenaMetrics,
  screenX: number,
  screenY: number,
  out: { x: number; y: number },
): void {
  out.x = (screenX - arena.offsetX) / arena.scaleToScreen;
  out.y = (screenY - arena.offsetY) / arena.scaleToScreen;
}
