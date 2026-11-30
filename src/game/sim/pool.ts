export interface Poolable {
  active: boolean;
}

/**
 * Fixed-capacity zero-GC object pool with O(1) acquire and swap-remove release.
 */
export class Pool<T extends Poolable> {
  readonly items: T[];
  readonly activeIndices: Int32Array;
  private slotOfItem: Int32Array;
  private _activeCount = 0;
  private _highWaterMark = 0;

  constructor(capacity: number, factory: (index: number) => T) {
    this.items = new Array<T>(capacity);
    this.activeIndices = new Int32Array(capacity);
    this.slotOfItem = new Int32Array(capacity);
    this.slotOfItem.fill(-1);
    for (let i = 0; i < capacity; i++) {
      const item = factory(i);
      item.active = false;
      this.items[i] = item;
    }
  }

  get capacity(): number {
    return this.items.length;
  }

  get activeCount(): number {
    return this._activeCount;
  }

  get highWaterMark(): number {
    return this._highWaterMark;
  }

  /**
   * Acquires an inactive slot in O(1) amortized (or scans free tail), returning null only if full.
   * For deterministic O(1) allocation, uses a compact free stack.
   */
  private freeStack: Int32Array | null = null;
  private freeTop = 0;

  private ensureFreeStack(): Int32Array {
    if (!this.freeStack) {
      const cap = this.items.length;
      this.freeStack = new Int32Array(cap);
      for (let i = 0; i < cap; i++) {
        this.freeStack[i] = cap - 1 - i;
      }
      this.freeTop = cap;
    }
    return this.freeStack;
  }

  acquire(): T | null {
    const stack = this.ensureFreeStack();
    if (this.freeTop <= 0) return null;
    this.freeTop--;
    const idx = stack[this.freeTop]!;
    const item = this.items[idx]!;
    item.active = true;
    const slot = this._activeCount;
    this.activeIndices[slot] = idx;
    this.slotOfItem[idx] = slot;
    this._activeCount++;
    if (this._activeCount > this._highWaterMark) {
      this._highWaterMark = this._activeCount;
    }
    return item;
  }

  releaseByItemIndex(idx: number): void {
    const slot = this.slotOfItem[idx];
    if (slot === undefined || slot < 0) return;
    const item = this.items[idx]!;
    item.active = false;
    this.slotOfItem[idx] = -1;

    const lastSlot = this._activeCount - 1;
    if (slot !== lastSlot) {
      const movedIdx = this.activeIndices[lastSlot]!;
      this.activeIndices[slot] = movedIdx;
      this.slotOfItem[movedIdx] = slot;
    }
    this._activeCount--;

    const stack = this.ensureFreeStack();
    stack[this.freeTop] = idx;
    this.freeTop++;
  }

  releaseSlot(slot: number): void {
    if (slot < 0 || slot >= this._activeCount) return;
    const idx = this.activeIndices[slot]!;
    this.releaseByItemIndex(idx);
  }

  clear(): void {
    const cap = this.items.length;
    const stack = this.ensureFreeStack();
    for (let i = 0; i < cap; i++) {
      this.items[i]!.active = false;
      this.slotOfItem[i] = -1;
      stack[i] = cap - 1 - i;
    }
    this.freeTop = cap;
    this._activeCount = 0;
  }

  /** Iterate backwards safely when releasing inside loop */
  forEachActive(fn: (item: T, itemIndex: number, slot: number) => void): void {
    for (let s = this._activeCount - 1; s >= 0; s--) {
      const idx = this.activeIndices[s]!;
      fn(this.items[idx]!, idx, s);
    }
  }
}
