import { Application, BitmapFont } from 'pixi.js';
import { COLORS } from '../config/constants.ts';
import type { GameSimulation } from '../sim/simulation.ts';
import type { SimEvent } from '../sim/types.ts';
import { bakeCoreAtlas, bakeVfxAtlas, type AtlasBundle } from './AtlasBaker.ts';
import { GameScene } from './GameScene.ts';
import { NebulaBackdrop, type StarfieldMode } from './NebulaBackdrop.ts';

export type QualitySetting = 'auto' | 'ultra' | 'balanced' | 'battery';
export type ActiveQualityTier = 'ultra' | 'balanced' | 'battery';

export interface RenderTelemetry {
  fps: number;
  emaFrameMs: number;
  qualityTier: ActiveQualityTier;
  dpr: number;
  activeParticles: number;
  atlasPages: { label: string; width: number; height: number }[];
  contextLost: boolean;
}

const POPUP_FONT_NAME = 'EggsplosionPopup';
const POPUP_CHARSET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-×x!.%/: ';

/**
 * PixiJS v8 WebGL2 Renderer Host with:
 * - Font-awaited BitmapFont installation (zero Arial fallback race)
 * - Bounded multi-page AtlasBaker (<= 2048px mobile)
 * - Hysteresis Adaptive Quality Governor (60-frame EMA + 3s boot grace)
 * - Full webglcontextlost / webglcontextrestored recovery
 */
export class GameRenderer {
  readonly app = new Application();
  private canvasRoot: HTMLElement | null = null;
  private coreAtlas: AtlasBundle | null = null;
  private vfxAtlas: AtlasBundle | null = null;
  private backdrop: NebulaBackdrop | null = null;
  private scene: GameScene | null = null;

  private maxTextureSize = 2048;
  private isMobile = false;
  private initialized = false;
  private qualitySetting: QualitySetting = 'auto';
  private activeTier: ActiveQualityTier = 'balanced';
  private contextLost = false;
  private reducedMotion = false;

  // Hysteresis Governor telemetry
  private bootElapsedSec = 0;
  private emaFrameMs = 16.67;
  private highLoadSec = 0;
  private lowLoadSec = 0;

  private onContextLostCb: (() => void) | null = null;
  private onContextRestoredCb: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private onResizeCb: ((w: number, h: number) => void) | null = null;

  async init(
    canvasRoot: HTMLElement,
    initialQuality: QualitySetting,
    callbacks: {
      onResize: (w: number, h: number) => void;
      onContextLost: () => void;
      onContextRestored: () => void;
    },
  ): Promise<void> {
    this.canvasRoot = canvasRoot;
    this.onResizeCb = callbacks.onResize;
    this.onContextLostCb = callbacks.onContextLost;
    this.onContextRestoredCb = callbacks.onContextRestored;

    this.isMobile =
      window.matchMedia('(pointer: coarse)').matches ||
      Math.min(window.innerWidth, window.innerHeight) < 768;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.qualitySetting = initialQuality;
    this.activeTier =
      initialQuality === 'auto' ? (this.isMobile ? 'balanced' : 'ultra') : initialQuality;

    const initialDpr = this.computeTargetDpr(this.activeTier);

    await this.app.init({
      preference: 'webgl',
      resizeTo: canvasRoot,
      resolution: initialDpr,
      autoDensity: true,
      autoStart: false,
      antialias: false,
      backgroundAlpha: 1,
      backgroundColor: COLORS.cosmicVoid,
      powerPreference: 'high-performance',
    });

    this.initialized = true;
    canvasRoot.innerHTML = '';
    canvasRoot.appendChild(this.app.canvas);

    // Query real WebGL MAX_TEXTURE_SIZE
    const gl = (this.app.renderer as unknown as { gl?: WebGL2RenderingContext }).gl;
    if (gl) {
      const queried = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      if (Number.isFinite(queried) && queried >= 1024) {
        this.maxTextureSize = queried;
      }
    }

    // CRITICAL: Await Fredoka Variable font before BitmapFont.install()!
    await this.installPopupBitmapFont();

    // Bake bounded cel-shaded atlases
    this.coreAtlas = bakeCoreAtlas(this.maxTextureSize, this.isMobile);
    this.vfxAtlas = bakeVfxAtlas(this.maxTextureSize);

    const rect = canvasRoot.getBoundingClientRect();
    const viewW = Math.max(240, rect.width || window.innerWidth);
    const viewH = Math.max(320, rect.height || window.innerHeight);

    this.backdrop = new NebulaBackdrop(this.vfxAtlas.textures.vfx_star_dot!, viewW, viewH);
    this.scene = new GameScene(
      this.coreAtlas.textures,
      this.vfxAtlas.textures,
      this.isMobile ? Math.min(2048, this.maxTextureSize) : Math.min(4096, this.maxTextureSize),
    );

    this.app.stage.addChild(this.backdrop.container);
    this.app.stage.addChild(this.scene.worldContainer);

    this.applyQualityTier(this.activeTier);

    // Attach WebGL context recovery listeners
    this.app.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.app.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    // Observe container resize (handles mobile URL bar + orientation cleanly)
    this.resizeObserver = new ResizeObserver(() => {
      this.syncViewportSize();
    });
    this.resizeObserver.observe(canvasRoot);
    this.syncViewportSize();
  }

  private async installPopupBitmapFont(): Promise<void> {
    try {
      if ('fonts' in document) {
        await document.fonts.load('700 40px "Fredoka Variable"');
        await document.fonts.ready;
      }
    } catch {
      // Fallback cleanly if font API unavailable in headless test
    }

    try {
      BitmapFont.uninstall(POPUP_FONT_NAME);
    } catch {
      // Not installed yet
    }

    BitmapFont.install({
      name: POPUP_FONT_NAME,
      style: {
        fontFamily: '"Fredoka Variable", "Plus Jakarta Sans Variable", sans-serif',
        fontSize: 32,
        fontWeight: '700',
        fill: '#FFFFFF',
        stroke: {
          color: '#120E24',
          width: 5,
          join: 'round',
        },
      },
      resolution: 2,
      padding: 4,
      chars: POPUP_CHARSET,
    });
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    this.onContextLostCb?.();
  };

  private handleContextRestored = async (): Promise<void> => {
    // Keep rendering paused (this.contextLost = true) until PixiJS finishes its own GL restore
    // and all atlases/fonts are swapped atomically, preventing null TextureSource.style reads.
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      await this.installPopupBitmapFont();
      const nextCore = bakeCoreAtlas(this.maxTextureSize, this.isMobile);
      const nextVfx = bakeVfxAtlas(this.maxTextureSize);
      const prevCore = this.coreAtlas;
      const prevVfx = this.vfxAtlas;
      this.coreAtlas = nextCore;
      this.vfxAtlas = nextVfx;
      this.backdrop?.rebuildAfterContextRestore(nextVfx.textures.vfx_star_dot!);
      this.scene?.refreshTextures(nextCore.textures, nextVfx.textures);
      prevCore?.destroy();
      prevVfx?.destroy();
      this.applyQualityTier(this.activeTier);
      this.syncViewportSize();
    } catch (err) {
      console.error('[Eggsplosion] WebGL context recovery error:', err);
    } finally {
      this.contextLost = false;
      this.onContextRestoredCb?.();
    }
  };

  private computeTargetDpr(tier: ActiveQualityTier): number {
    const raw = window.devicePixelRatio || 1;
    if (tier === 'battery') return 1;
    if (tier === 'balanced') return Math.min(raw, this.isMobile ? 1.65 : 1.75);
    return Math.min(raw, 2);
  }

  setQualitySetting(setting: QualitySetting): void {
    this.qualitySetting = setting;
    this.highLoadSec = 0;
    this.lowLoadSec = 0;
    const nextTier: ActiveQualityTier =
      setting === 'auto' ? (this.isMobile ? 'balanced' : 'ultra') : setting;
    this.applyQualityTier(nextTier);
  }

  setShakeMultiplier(mul: number): void {
    this.scene?.setShakeMultiplier(mul);
  }

  setStarfieldMode(mode: StarfieldMode): void {
    this.backdrop?.setStarfieldMode(mode);
  }

  setSystemPalette(systemIndex: number): void {
    this.backdrop?.setSystemPalette(systemIndex);
  }

  resetScene(): void {
    this.scene?.resetVisuals();
  }

  private applyQualityTier(tier: ActiveQualityTier): void {
    this.activeTier = tier;
    if (!this.initialized || !this.app.renderer) return;
    const targetDpr = this.computeTargetDpr(tier);
    if (Math.abs(this.app.renderer.resolution - targetDpr) > 0.05 && this.canvasRoot) {
      const rect = this.canvasRoot.getBoundingClientRect();
      this.app.renderer.resolution = targetDpr;
      this.app.renderer.resize(
        Math.max(240, rect.width || window.innerWidth),
        Math.max(320, rect.height || window.innerHeight),
      );
    }

    this.backdrop?.setQualityOctaves(tier === 'ultra' ? 4 : tier === 'balanced' ? 2 : 1);
    this.scene?.vfx.setQuality(tier);
  }

  syncViewportSize(): void {
    if (!this.initialized || !this.app.renderer || !this.canvasRoot) return;
    const rect = this.canvasRoot.getBoundingClientRect();
    const w = Math.max(240, rect.width || window.innerWidth);
    const h = Math.max(320, rect.height || window.innerHeight);
    this.app.renderer.resize(w, h);
    this.backdrop?.resize(w, h);
    this.onResizeCb?.(w, h);
  }

  consumeEvents(events: readonly SimEvent[], worldW: number, worldH: number, shakeReq: number): void {
    this.scene?.consumeEvents(events, worldW, worldH, shakeReq);
  }

  renderFrame(sim: GameSimulation, alpha: number, frameDtSec: number): void {
    if (this.contextLost) return;

    // Hysteresis Adaptive Quality Governor (60-frame EMA + 3s boot warm-up grace)
    const frameMs = frameDtSec * 1000;
    this.emaFrameMs = this.emaFrameMs * 0.967 + frameMs * 0.033;
    this.bootElapsedSec += frameDtSec;

    if (this.qualitySetting === 'auto' && this.bootElapsedSec > 3.0) {
      if (this.emaFrameMs > 20.5) {
        this.highLoadSec += frameDtSec;
        this.lowLoadSec = 0;
        if (this.highLoadSec >= 2.0) {
          this.highLoadSec = 0;
          if (this.activeTier === 'ultra') this.applyQualityTier('balanced');
          else if (this.activeTier === 'balanced') this.applyQualityTier('battery');
        }
      } else if (this.emaFrameMs < 13.8) {
        this.lowLoadSec += frameDtSec;
        this.highLoadSec = 0;
        if (this.lowLoadSec >= 10.0) {
          this.lowLoadSec = 0;
          if (this.activeTier === 'battery') this.applyQualityTier('balanced');
          else if (this.activeTier === 'balanced' && !this.isMobile) this.applyQualityTier('ultra');
        }
      } else {
        this.highLoadSec = Math.max(0, this.highLoadSec - frameDtSec);
        this.lowLoadSec = Math.max(0, this.lowLoadSec - frameDtSec);
      }
    }

    this.backdrop?.update(this.app.renderer, frameDtSec, sim.state.warpFactor, this.reducedMotion);
    this.scene?.sync(sim, alpha, frameDtSec, this.reducedMotion);
    this.app.renderer.render(this.app.stage);
  }

  getTelemetry(): RenderTelemetry {
    const atlasPages = [
      ...(this.coreAtlas?.pageStats ?? []),
      ...(this.vfxAtlas?.pageStats ?? []),
      ...(this.scene?.bossRig.atlasPageStats ?? []),
    ];
    return {
      fps: Math.round(1000 / Math.max(1, this.emaFrameMs)),
      emaFrameMs: Number(this.emaFrameMs.toFixed(2)),
      qualityTier: this.activeTier,
      dpr: Number(this.app.renderer.resolution.toFixed(2)),
      activeParticles: this.scene?.vfx.activeParticleCount ?? 0,
      atlasPages,
      contextLost: this.contextLost,
    };
  }

  get canvasElement(): HTMLCanvasElement {
    return this.app.canvas;
  }

  destroy(): void {
    this.resizeObserver?.disconnect();
    this.app.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.app.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.backdrop?.destroy();
    this.scene?.bossRig.destroy();
    this.coreAtlas?.destroy();
    this.vfxAtlas?.destroy();
    this.app.destroy(true);
  }
}
