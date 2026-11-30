import { GRID_CELLS, GRID_COLS, GRID_ROWS, POOL_CAPS } from '../config/constants.ts';
import type { ArenaMetrics, EnemyEntity } from './types.ts';
import type { Pool } from './pool.ts';

/**
 * Computes minimum squared distance from point (cx, cy) to segment (x1, y1) -> (x2, y2).
 * Prevents fast projectiles from tunneling past small circular hitboxes.
 */
export function sweptSegmentPointDistSq(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  cx: number,
  cy: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) {
    const px = cx - x1;
    const py = cy - y1;
    return px * px + py * py;
  }
  let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const rx = cx - projX;
  const ry = cy - projY;
  return rx * rx + ry * ry;
}

/**
 * 16x12 flat intrusive linked-list spatial grid storing enemy pool indices.
 * Structurally immune to bucket overflow and allocates zero objects per frame.
 */
export class EnemySpatialGrid {
  readonly cellHead = new Int16Array(GRID_CELLS);
  readonly nextIdx = new Int16Array(POOL_CAPS.enemies);
  private invCellW = 1;
  private invCellH = 1;

  rebuild(enemies: Pool<EnemyEntity>, arena: ArenaMetrics): void {
    this.cellHead.fill(-1);
    const w = Math.max(1, arena.worldWidth);
    const h = Math.max(1, arena.worldHeight);
    this.invCellW = GRID_COLS / w;
    this.invCellH = GRID_ROWS / h;

    const count = enemies.activeCount;
    const indices = enemies.activeIndices;
    const items = enemies.items;

    for (let s = 0; s < count; s++) {
      const idx = indices[s]!;
      const e = items[idx]!;
      let cx = Math.floor(e.x * this.invCellW);
      let cy = Math.floor(e.y * this.invCellH);
      if (cx < 0) cx = 0;
      else if (cx >= GRID_COLS) cx = GRID_COLS - 1;
      if (cy < 0) cy = 0;
      else if (cy >= GRID_ROWS) cy = GRID_ROWS - 1;

      const cell = cy * GRID_COLS + cx;
      this.nextIdx[idx] = this.cellHead[cell]!;
      this.cellHead[cell] = idx;
    }
  }

  /**
   * Queries all enemies in cells overlapping the swept bounding box of a projectile.
   * Stops early when callback returns true.
   */
  querySwept(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    pad: number,
    callback: (enemyIndex: number) => boolean,
  ): void {
    const minX = (x1 < x2 ? x1 : x2) - pad;
    const maxX = (x1 > x2 ? x1 : x2) + pad;
    const minY = (y1 < y2 ? y1 : y2) - pad;
    const maxY = (y1 > y2 ? y1 : y2) + pad;

    let cMinX = Math.floor(minX * this.invCellW);
    let cMaxX = Math.floor(maxX * this.invCellW);
    let cMinY = Math.floor(minY * this.invCellH);
    let cMaxY = Math.floor(maxY * this.invCellH);

    if (cMinX < 0) cMinX = 0;
    if (cMaxX >= GRID_COLS) cMaxX = GRID_COLS - 1;
    if (cMinY < 0) cMinY = 0;
    if (cMaxY >= GRID_ROWS) cMaxY = GRID_ROWS - 1;

    for (let cy = cMinY; cy <= cMaxY; cy++) {
      const rowOff = cy * GRID_COLS;
      for (let cx = cMinX; cx <= cMaxX; cx++) {
        let idx = this.cellHead[rowOff + cx]!;
        while (idx !== -1) {
          if (callback(idx)) return;
          idx = this.nextIdx[idx]!;
        }
      }
    }
  }
}
