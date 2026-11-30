import { MISSILE_CONSTANTS } from '../config/constants.ts';
import { screenToWorld } from '../sim/arena.ts';
import type { ArenaMetrics, InputSnapshot } from '../sim/types.ts';

export type TouchMoveMode = 'relative' | 'absolute';
export type ActiveInputMode = 'mouse' | 'keyboard' | 'gamepad' | 'touch';

export interface InputOptions {
  pcAutoFire: boolean;
  smartHeatGuard: boolean;
  touchMode: TouchMoveMode;
  touchSensitivity: number; // default 1.25
  touchAbsoluteOffsetPx: number; // default 65
}

const MOUSE_DEADBAND_PX = 2.5;
const GAMEPAD_DEADZONE = 0.15;

/**
 * Unified cross-platform InputManager:
 * - Mobile: relative touch-drag (1.25x reach, zero jump on pointerdown, setPointerCapture)
 *   + optional Absolute Follow (+65px offset), HUD button exclusion (data-hud-control),
 *   two-finger missile tap with 250ms debounce, and Cool-Vent hold toggle.
 * - PC: window-bound mouse tracking (smooth edge clamping), WASD/Arrows, Space/LMB fire,
 *   RMB/Shift/X/E missile, Gamepad (stick + analog triggers), >2px dual-input arbitration.
 */
export class InputManager {
  private canvasRoot: HTMLElement | null = null;
  private options: InputOptions = {
    pcAutoFire: false,
    smartHeatGuard: true,
    touchMode: 'relative',
    touchSensitivity: 1.25,
    touchAbsoluteOffsetPx: 65,
  };

  private activeMode: ActiveInputMode = 'mouse';
  private isTouchHardware = false;

  // Pointer / Touch state
  private primaryTouchId: number | null = null;
  private lastTouchClientX = 0;
  private lastTouchClientY = 0;
  private pendingDeltaPxX = 0;
  private pendingDeltaPxY = 0;
  private activeCanvasTouchIds = new Set<number>();

  // Mouse state
  private mouseClientX = 0;
  private mouseClientY = 0;
  private lastMouseClientX = 0;
  private lastMouseClientY = 0;
  private hasMousePos = false;
  private mouseDownLeft = false;

  // Keyboard state
  private keys = new Set<string>();

  // Missile / Pause / Cool-Vent state
  private missileQueued = false;
  private lastMissileMs = -1000;
  private coolHold = false;
  private pauseRequested = false;
  private prevGamepadStart = false;
  private prevGamepadMissile = false;
  private readonly worldScratch = { x: 0, y: 0 };

  setOptions(partial: Partial<InputOptions>): void {
    this.options = { ...this.options, ...partial };
  }

  getActiveMode(): ActiveInputMode {
    return this.activeMode;
  }

  attach(canvasRoot: HTMLElement): void {
    this.canvasRoot = canvasRoot;
    this.isTouchHardware =
      typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

    canvasRoot.addEventListener('pointerdown', this.onCanvasPointerDown);
    window.addEventListener('pointermove', this.onWindowPointerMove);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointercancel', this.onWindowPointerUp);
    canvasRoot.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
  }

  detach(): void {
    if (this.canvasRoot) {
      this.canvasRoot.removeEventListener('pointerdown', this.onCanvasPointerDown);
      this.canvasRoot.removeEventListener('contextmenu', this.onContextMenu);
    }
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    window.removeEventListener('pointercancel', this.onWindowPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    this.canvasRoot = null;
    this.resetTransient();
  }

  resetTransient(): void {
    this.primaryTouchId = null;
    this.activeCanvasTouchIds.clear();
    this.pendingDeltaPxX = 0;
    this.pendingDeltaPxY = 0;
    this.mouseDownLeft = false;
    this.keys.clear();
    this.missileQueued = false;
    this.coolHold = false;
    this.pauseRequested = false;
  }

  private isInsideHudControl(target: EventTarget | null): boolean {
    if (!target || typeof (target as HTMLElement).closest !== 'function') return false;
    return Boolean((target as HTMLElement).closest('[data-hud-control]'));
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWindowBlur = (): void => {
    this.mouseDownLeft = false;
    this.keys.clear();
    this.primaryTouchId = null;
    this.activeCanvasTouchIds.clear();
    this.coolHold = false;
  };

  private onCanvasPointerDown = (e: PointerEvent): void => {
    if (this.isInsideHudControl(e.target)) return;
    this.handlePointerDown(e.pointerId, e.pointerType, e.button, e.clientX, e.clientY, () => {
      try {
        this.canvasRoot?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
    });
  };

  private onWindowPointerMove = (e: PointerEvent): void => {
    this.handlePointerMove(e.pointerId, e.pointerType, e.clientX, e.clientY);
  };

  private onWindowPointerUp = (e: PointerEvent): void => {
    this.handlePointerUp(e.pointerId, e.pointerType, e.button);
  };

  /** Public testable handler */
  handlePointerDown(
    pointerId: number,
    pointerType: string,
    button: number,
    clientX: number,
    clientY: number,
    captureFn?: () => void,
    nowMs = performance.now(),
  ): void {
    if (pointerType === 'touch' || pointerType === 'pen') {
      this.activeMode = 'touch';
      this.isTouchHardware = true;
      this.activeCanvasTouchIds.add(pointerId);

      if (this.primaryTouchId === null) {
        this.primaryTouchId = pointerId;
        this.lastTouchClientX = clientX;
        this.lastTouchClientY = clientY;
        captureFn?.();
      } else if (this.activeCanvasTouchIds.size === 2) {
        // Second finger tap on canvas (excluding HUD buttons!) triggers Mega-Missile
        this.queueMissileDebounced(nowMs);
      }
      return;
    }

    // Desktop mouse
    this.mouseClientX = clientX;
    this.mouseClientY = clientY;
    this.lastMouseClientX = clientX;
    this.lastMouseClientY = clientY;
    this.hasMousePos = true;
    this.activeMode = 'mouse';

    if (button === 0) {
      this.mouseDownLeft = true;
    } else if (button === 2) {
      this.queueMissileDebounced(nowMs);
    }
  }

  handlePointerMove(
    pointerId: number,
    pointerType: string,
    clientX: number,
    clientY: number,
  ): void {
    if (pointerType === 'touch' || pointerType === 'pen') {
      if (pointerId === this.primaryTouchId) {
        this.pendingDeltaPxX += clientX - this.lastTouchClientX;
        this.pendingDeltaPxY += clientY - this.lastTouchClientY;
        this.lastTouchClientX = clientX;
        this.lastTouchClientY = clientY;
      }
      return;
    }

    // Mouse > 2.5px deadband arbitration so slight desk vibration never fights WASD/Gamepad
    const dx = clientX - this.lastMouseClientX;
    const dy = clientY - this.lastMouseClientY;
    if (!this.hasMousePos || dx * dx + dy * dy >= MOUSE_DEADBAND_PX * MOUSE_DEADBAND_PX) {
      this.activeMode = 'mouse';
      this.lastMouseClientX = clientX;
      this.lastMouseClientY = clientY;
    }
    this.mouseClientX = clientX;
    this.mouseClientY = clientY;
    this.hasMousePos = true;
  }

  handlePointerUp(pointerId: number, pointerType: string, button: number): void {
    if (pointerType === 'touch' || pointerType === 'pen') {
      this.activeCanvasTouchIds.delete(pointerId);
      if (pointerId === this.primaryTouchId) {
        this.primaryTouchId = null;
      }
      return;
    }
    if (button === 0) this.mouseDownLeft = false;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    // Do not hijack typing inside dialog text inputs (e.g. callsign entry)
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    this.handleKeyDown(e.code, e.repeat, performance.now());
    if (
      e.code === 'Space' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.handleKeyUp(e.code);
  };

  handleKeyDown(code: string, repeat: boolean, nowMs = performance.now()): void {
    this.keys.add(code);
    if (
      code === 'KeyW' ||
      code === 'KeyA' ||
      code === 'KeyS' ||
      code === 'KeyD' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      this.activeMode = 'keyboard';
    }
    if (!repeat && (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyX' || code === 'KeyE')) {
      this.queueMissileDebounced(nowMs);
    }
    if (!repeat && (code === 'KeyP' || code === 'Escape')) {
      this.pauseRequested = true;
    }
  }

  handleKeyUp(code: string): void {
    this.keys.delete(code);
  }

  /** Called exclusively by the dedicated HUD Mega-Missile button */
  triggerHudMissile(nowMs = performance.now()): boolean {
    return this.queueMissileDebounced(nowMs);
  }

  setCoolHold(holding: boolean): void {
    this.coolHold = holding;
  }

  consumePauseRequest(): boolean {
    const req = this.pauseRequested;
    this.pauseRequested = false;
    return req;
  }

  private queueMissileDebounced(nowMs: number): boolean {
    if (nowMs - this.lastMissileMs < MISSILE_CONSTANTS.debounceMs) return false;
    this.lastMissileMs = nowMs;
    this.missileQueued = true;
    return true;
  }

  /**
   * Produces a clean per-tick InputSnapshot in world coordinates and clears consumed deltas.
   */
  pollSnapshot(arena: ArenaMetrics, nowMs = performance.now()): InputSnapshot {
    let axisX = 0;
    let axisY = 0;
    let keyFire = this.keys.has('Space') || this.keys.has('KeyZ');

    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) axisX -= 1;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) axisX += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) axisY -= 1;
    if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) axisY += 1;

    // Poll standard Gamepad API (stick + D-pad + analog triggers buttons[6]/[7])
    let padFire = false;
    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      const pads = navigator.getGamepads();
      for (const pad of pads) {
        if (!pad) continue;
        const lx = Math.abs(pad.axes[0] ?? 0) > GAMEPAD_DEADZONE ? (pad.axes[0] ?? 0) : 0;
        const ly = Math.abs(pad.axes[1] ?? 0) > GAMEPAD_DEADZONE ? (pad.axes[1] ?? 0) : 0;
        const dpadX = (pad.buttons[15]?.pressed ? 1 : 0) - (pad.buttons[14]?.pressed ? 1 : 0);
        const dpadY = (pad.buttons[13]?.pressed ? 1 : 0) - (pad.buttons[12]?.pressed ? 1 : 0);
        const gx = lx !== 0 ? lx : dpadX;
        const gy = ly !== 0 ? ly : dpadY;
        if (Math.abs(gx) > 0 || Math.abs(gy) > 0) {
          this.activeMode = 'gamepad';
          axisX = gx;
          axisY = gy;
        }
        const firePressed =
          Boolean(pad.buttons[0]?.pressed) ||
          (pad.buttons[7]?.value ?? 0) > 0.25 ||
          Boolean(pad.buttons[2]?.pressed);
        if (firePressed) {
          padFire = true;
          this.activeMode = 'gamepad';
        }
        const missilePressed =
          Boolean(pad.buttons[1]?.pressed) ||
          Boolean(pad.buttons[4]?.pressed) ||
          Boolean(pad.buttons[5]?.pressed) ||
          (pad.buttons[6]?.value ?? 0) > 0.3;
        if (missilePressed && !this.prevGamepadMissile) {
          this.queueMissileDebounced(nowMs);
        }
        this.prevGamepadMissile = missilePressed;

        const startPressed = Boolean(pad.buttons[9]?.pressed);
        if (startPressed && !this.prevGamepadStart) {
          this.pauseRequested = true;
        }
        this.prevGamepadStart = startPressed;
        break;
      }
    }

    let hasPointerTarget = false;
    let targetX = 0;
    let targetY = 0;
    let deltaX = 0;
    let deltaY = 0;
    let firing = false;

    const rect = this.canvasRoot?.getBoundingClientRect();
    const originX = rect?.left ?? 0;
    const originY = rect?.top ?? 0;

    if (this.activeMode === 'touch') {
      const touchActive = this.primaryTouchId !== null;
      if (touchActive) {
        if (this.options.touchMode === 'absolute') {
          screenToWorld(
            arena,
            this.lastTouchClientX - originX,
            this.lastTouchClientY - originY - this.options.touchAbsoluteOffsetPx,
            this.worldScratch,
          );
          hasPointerTarget = true;
          targetX = this.worldScratch.x;
          targetY = this.worldScratch.y;
        } else {
          // Pure relative touch-drag with configurable reach multiplier (default 1.25x)
          const invScale = this.options.touchSensitivity / Math.max(0.1, arena.scaleToScreen);
          deltaX = this.pendingDeltaPxX * invScale;
          deltaY = this.pendingDeltaPxY * invScale;
        }
        firing = true; // Smart auto-fire while dragging (Smart Heat Guard prevents lockouts!)
      }
    } else if (this.activeMode === 'mouse') {
      if (this.hasMousePos) {
        screenToWorld(
          arena,
          this.mouseClientX - originX,
          this.mouseClientY - originY,
          this.worldScratch,
        );
        hasPointerTarget = true;
        targetX = this.worldScratch.x;
        targetY = this.worldScratch.y;
      }
      firing = this.mouseDownLeft || keyFire || this.options.pcAutoFire;
    } else {
      // Keyboard or Gamepad
      firing = keyFire || padFire || this.options.pcAutoFire;
    }

    this.pendingDeltaPxX = 0;
    this.pendingDeltaPxY = 0;

    const launchMissile = this.missileQueued;
    this.missileQueued = false;

    return {
      hasPointerTarget,
      targetX,
      targetY,
      deltaX,
      deltaY,
      axisX,
      axisY,
      firing,
      coolHold: this.coolHold,
      launchMissile,
      smartHeatGuard: this.isTouchHardware ? this.options.smartHeatGuard : this.options.pcAutoFire && this.options.smartHeatGuard,
    };
  }
}
