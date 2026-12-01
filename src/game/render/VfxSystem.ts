import {
  BitmapText,
  BlurFilter,
  Container,
  Particle,
  ParticleContainer,
  Rectangle,
  Sprite,
  type Texture,
} from 'pixi.js';
import type { VoltaicArcSnapshot } from '../sim/types.ts';

interface SimParticle {
  active: boolean;
  isAdditive: boolean;
  kind: 'feather' | 'spark' | 'smoke' | 'ring' | 'shell' | 'star';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  flutterPhase: number;
  gravity: number;
  drag: number;
  particle: Particle;
}

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  age: number;
  maxAge: number;
  baseScale: number;
  node: BitmapText;
}

const OPAQUE_CAP = 512;
const ADDITIVE_CAP = 512;
const POPUP_CAP = 48;
const ARC_SPRITE_CAP = 32;

/**
 * Dual PixiJS v8 ParticleContainer VFX system (2 draw calls for 1,024 active particles)
 * using O(1) pre-allocated parked recycling, batched Voltaic lightning sprites,
 * pooled BitmapText popups, and Desktop-Ultra separable glow bloom bypassed at 0 particles.
 */
export class VfxSystem {
  readonly container = new Container();

  private readonly opaqueContainer: ParticleContainer;
  private readonly additiveWrapper = new Container();
  private readonly additiveBloomLayer = new Container();
  private readonly additiveContainer: ParticleContainer;
  private readonly lightningLayer = new Container();
  private readonly popupLayer = new Container();

  private readonly opaquePool: SimParticle[] = [];
  private readonly opaqueFree: number[] = [];
  private readonly additivePool: SimParticle[] = [];
  private readonly additiveFree: number[] = [];
  private activeAdditiveCount = 0;

  private readonly popups: FloatingPopup[] = [];
  private readonly arcSprites: Sprite[] = [];

  private textures: Record<string, Texture>;
  private bloomFilter: BlurFilter | null = null;
  private bloomEnabled = false;
  private densityMul = 1.0;

  // Screen flash (Mega-Missile / Boss Defeat)
  private flashSprite: Sprite;
  private flashAlpha = 0;

  constructor(vfxTextures: Record<string, Texture>) {
    this.textures = vfxTextures;

    this.opaqueContainer = new ParticleContainer({
      boundsArea: new Rectangle(-200, -200, 2200, 2000),
      dynamicProperties: {
        position: true,
        rotation: true,
        vertex: true,
        color: true,
        uvs: true,
      },
    });
    this.opaqueContainer.blendMode = 'normal';

    this.additiveContainer = new ParticleContainer({
      boundsArea: new Rectangle(-200, -200, 2200, 2000),
      dynamicProperties: {
        position: true,
        rotation: true,
        vertex: true,
        color: true,
        uvs: true,
      },
    });
    this.additiveContainer.blendMode = 'add';

    this.additiveWrapper.blendMode = 'add';
    this.additiveWrapper.addChild(this.additiveBloomLayer);
    this.additiveWrapper.addChild(this.additiveContainer);

    this.lightningLayer.blendMode = 'add';

    this.container.addChild(this.opaqueContainer);
    this.container.addChild(this.additiveWrapper);
    this.container.addChild(this.lightningLayer);
    this.container.addChild(this.popupLayer);

    this.flashSprite = new Sprite(vfxTextures.vfx_glow_soft!);
    this.flashSprite.anchor.set(0.5);
    this.flashSprite.blendMode = 'add';
    this.flashSprite.alpha = 0;
    this.flashSprite.visible = false;
    this.container.addChild(this.flashSprite);

    this.initParticlePools();
    this.initLightningPool();
    this.initPopupPool();
  }

  private initParticlePools(): void {
    const featherTex = this.textures.vfx_feather!;
    const sparkTex = this.textures.vfx_spark!;

    for (let i = 0; i < OPAQUE_CAP; i++) {
      const p = new Particle({
        texture: featherTex,
        x: 0,
        y: 0,
        anchorX: 0.5,
        anchorY: 0.5,
        scaleX: 0,
        scaleY: 0,
        alpha: 0,
      });
      this.opaqueContainer.addParticle(p);
      this.opaquePool.push({
        active: false,
        isAdditive: false,
        kind: 'feather',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        rot: 0,
        vRot: 0,
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 0,
        flutterPhase: 0,
        gravity: 0,
        drag: 1,
        particle: p,
      });
      this.opaqueFree.push(OPAQUE_CAP - 1 - i);
    }

    for (let i = 0; i < ADDITIVE_CAP; i++) {
      const p = new Particle({
        texture: sparkTex,
        x: 0,
        y: 0,
        anchorX: 0.5,
        anchorY: 0.5,
        scaleX: 0,
        scaleY: 0,
        alpha: 0,
      });
      this.additiveContainer.addParticle(p);
      this.additivePool.push({
        active: false,
        isAdditive: true,
        kind: 'spark',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        rot: 0,
        vRot: 0,
        age: 0,
        maxAge: 1,
        startScale: 1,
        endScale: 0,
        flutterPhase: 0,
        gravity: 0,
        drag: 1,
        particle: p,
      });
      this.additiveFree.push(ADDITIVE_CAP - 1 - i);
    }
  }

  private initLightningPool(): void {
    const tex = this.textures.vfx_lightning_seg!;
    for (let i = 0; i < ARC_SPRITE_CAP; i++) {
      const sp = new Sprite(tex);
      sp.anchor.set(0, 0.5);
      sp.visible = false;
      this.lightningLayer.addChild(sp);
      this.arcSprites.push(sp);
    }
  }

  private initPopupPool(): void {
    for (let i = 0; i < POPUP_CAP; i++) {
      const node = new BitmapText({
        text: '',
        style: {
          fontFamily: 'EggsplosionPopup',
          fontSize: 24,
        },
      });
      node.anchor.set(0.5);
      node.visible = false;
      this.popupLayer.addChild(node);
      this.popups.push({
        active: false,
        x: 0,
        y: 0,
        vy: -56,
        age: 0,
        maxAge: 0.9,
        baseScale: 1,
        node,
      });
    }
  }

  setQuality(tier: 'ultra' | 'balanced' | 'battery'): void {
    this.densityMul = tier === 'ultra' ? 1.0 : tier === 'balanced' ? 0.72 : 0.42;
    this.bloomEnabled = tier === 'ultra';
    if (this.bloomEnabled && !this.bloomFilter) {
      // PixiJS v8 built-in separable 2-pass blur at 0.5x resolution (Desktop Ultra only!)
      this.bloomFilter = new BlurFilter({
        strength: 2.2,
        quality: 2,
        resolution: 0.5,
      });
    }
    if (!this.bloomEnabled) {
      this.additiveWrapper.filters = null;
    }
  }

  updateBounds(worldW: number, worldH: number): void {
    const rect = new Rectangle(-120, -120, worldW + 240, worldH + 240);
    this.opaqueContainer.boundsArea = rect;
    this.additiveContainer.boundsArea = rect;
    this.additiveWrapper.filterArea = rect;
  }

  refreshTextures(vfxTextures: Record<string, Texture>): void {
    this.textures = vfxTextures;
    const featherTex = vfxTextures.vfx_feather!;
    const sparkTex = vfxTextures.vfx_spark!;
    this.opaqueContainer.texture = featherTex;
    this.additiveContainer.texture = sparkTex;
    for (const sp of this.opaquePool) {
      sp.particle.texture = featherTex;
    }
    for (const sp of this.additivePool) {
      sp.particle.texture = sparkTex;
    }
    for (const sp of this.arcSprites) {
      sp.texture = vfxTextures.vfx_lightning_seg!;
    }
    this.flashSprite.texture = vfxTextures.vfx_glow_soft!;

    // Rebind BitmapText pool to freshly installed BitmapFont pages after WebGL context restore
    for (const pop of this.popups) {
      this.popupLayer.removeChild(pop.node);
      pop.node.destroy();
    }
    this.popups.length = 0;
    this.initPopupPool();

    this.clear();
  }

  get activeParticleCount(): number {
    return OPAQUE_CAP - this.opaqueFree.length + this.activeAdditiveCount;
  }

  private spawnParticle(
    isAdditive: boolean,
    kind: SimParticle['kind'],
    texKey: string,
    x: number,
    y: number,
    vx: number,
    vy: number,
    maxAge: number,
    startScale: number,
    endScale: number,
    tint: number,
    gravity = 0,
    drag = 0.96,
    vRot = 0,
  ): void {
    const free = isAdditive ? this.additiveFree : this.opaqueFree;
    const pool = isAdditive ? this.additivePool : this.opaquePool;
    if (free.length === 0) return;
    const idx = free.pop()!;
    const sp = pool[idx]!;
    sp.active = true;
    sp.kind = kind;
    sp.x = x;
    sp.y = y;
    sp.vx = vx;
    sp.vy = vy;
    sp.rot = Math.random() * Math.PI * 2;
    sp.vRot = vRot;
    sp.age = 0;
    sp.maxAge = maxAge;
    sp.startScale = startScale;
    sp.endScale = endScale;
    sp.flutterPhase = Math.random() * Math.PI * 2;
    sp.gravity = gravity;
    sp.drag = drag;

    const p = sp.particle;
    p.texture = this.textures[texKey]!;
    p.x = x;
    p.y = y;
    p.rotation = sp.rot;
    p.scaleX = startScale;
    p.scaleY = startScale;
    p.tint = tint;
    p.alpha = 1;

    if (isAdditive) this.activeAdditiveCount++;
  }

  spawnHitSparks(x: number, y: number, colorHex: number, armored: boolean): void {
    const n = Math.max(2, Math.round((armored ? 6 : 4) * this.densityMul));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 90 + Math.random() * 190;
      this.spawnParticle(
        true,
        'spark',
        'vfx_spark',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        0.22 + Math.random() * 0.14,
        0.55,
        0.05,
        armored ? 0xfff0a8 : colorHex,
        0,
        0.9,
      );
    }
  }

  spawnChickenPop(x: number, y: number, featherTint: number, isHazard: boolean): void {
    // 1. Expanding comic glow ring
    this.spawnParticle(true, 'ring', 'vfx_ring', x, y, 0, 0, 0.34, 0.22, 1.35, isHazard ? 0xff9f1c : 0xffc72c, 0, 1);

    // 2. Fluttering cel-shaded poultry feathers (or rock shards for hazards)
    const count = Math.max(3, Math.round((isHazard ? 8 : 11) * this.densityMul));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.spawnParticle(
        false,
        isHazard ? 'shell' : 'feather',
        isHazard ? 'vfx_shell' : 'vfx_feather',
        x + (Math.random() - 0.5) * 14,
        y + (Math.random() - 0.5) * 14,
        Math.cos(a) * spd,
        Math.sin(a) * spd - 45,
        0.65 + Math.random() * 0.55,
        0.8 + Math.random() * 0.45,
        0.4,
        isHazard ? featherTint : i % 3 === 0 ? 0xffffff : featherTint,
        isHazard ? 260 : 95,
        isHazard ? 0.97 : 0.92,
        (Math.random() - 0.5) * 8,
      );
    }

    // 3. Soft smoke puffs + sparks
    const sparks = Math.max(3, Math.round(7 * this.densityMul));
    for (let i = 0; i < sparks; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 110 + Math.random() * 240;
      this.spawnParticle(
        true,
        'spark',
        'vfx_star',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        0.28 + Math.random() * 0.22,
        0.55,
        0.04,
        i % 2 === 0 ? 0xffc72c : 0xff3b7f,
        0,
        0.92,
        4,
      );
    }
  }

  spawnExplosion(x: number, y: number, scale = 1.0, primaryColor = 0xffc72c): void {
    this.spawnParticle(true, 'ring', 'vfx_ring', x, y, 0, 0, 0.45, 0.35 * scale, 2.8 * scale, primaryColor, 0, 1);
    this.spawnParticle(true, 'spark', 'vfx_glow_soft', x, y, 0, 0, 0.32, 1.8 * scale, 0.2, 0xffffff, 0, 1);

    const n = Math.max(8, Math.round(24 * scale * this.densityMul));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (90 + Math.random() * 340) * Math.min(1.6, scale);
      this.spawnParticle(
        true,
        'spark',
        i % 3 === 0 ? 'vfx_star' : 'vfx_spark',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        0.38 + Math.random() * 0.35,
        0.85 * Math.min(1.5, scale),
        0.05,
        i % 2 === 0 ? primaryColor : 0xff3b7f,
        0,
        0.93,
        (Math.random() - 0.5) * 9,
      );
    }

    const smokes = Math.max(4, Math.round(9 * scale * this.densityMul));
    for (let i = 0; i < smokes; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 120;
      this.spawnParticle(
        false,
        'smoke',
        'vfx_smoke',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        0.55 + Math.random() * 0.4,
        0.75 * scale,
        1.5 * scale,
        0xdce4f8,
        -25,
        0.94,
      );
    }
  }

  spawnMegaMissileFlash(x: number, y: number, worldW: number, worldH: number): void {
    this.flashSprite.x = x;
    this.flashSprite.y = y;
    this.flashSprite.width = Math.max(worldW, worldH) * 2.2;
    this.flashSprite.height = Math.max(worldW, worldH) * 2.2;
    this.flashSprite.tint = 0xfff0a8;
    this.flashSprite.visible = true;
    this.flashAlpha = 0.85;
    this.spawnExplosion(x, y, 2.2, 0xffc72c);
    this.spawnParticle(true, 'ring', 'vfx_ring', x, y, 0, 0, 0.55, 0.5, 9.5, 0x22e5ff, 0, 1);
  }

  spawnEmpShockwave(x: number, y: number, worldW: number, worldH: number): void {
    this.flashSprite.x = x;
    this.flashSprite.y = y;
    this.flashSprite.width = Math.max(worldW, worldH) * 1.9;
    this.flashSprite.height = Math.max(worldW, worldH) * 1.9;
    this.flashSprite.tint = 0xb788ff;
    this.flashSprite.visible = true;
    this.flashAlpha = 0.45;
    this.spawnParticle(true, 'ring', 'vfx_ring', x, y, 0, 0, 0.52, 0.4, 10.5, 0x22e5ff, 0, 1);
    this.spawnParticle(true, 'ring', 'vfx_ring', x, y, 0, 0, 0.62, 0.25, 8.2, 0xb788ff, 0, 1);
    const n = Math.max(12, Math.round(24 * this.densityMul));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const spd = 220 + Math.random() * 340;
      this.spawnParticle(
        true,
        'spark',
        i % 2 === 0 ? 'vfx_spark' : 'vfx_star',
        x,
        y,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        0.48,
        0.85,
        0.08,
        i % 2 === 0 ? 0x22e5ff : 0xc084fc,
        0,
        0.92,
        6,
      );
    }
  }

  spawnOverheatSteam(x: number, y: number): void {
    this.spawnParticle(
      false,
      'smoke',
      'vfx_smoke',
      x + (Math.random() - 0.5) * 14,
      y,
      (Math.random() - 0.5) * 45,
      -70 - Math.random() * 50,
      0.45,
      0.32,
      0.85,
      0xf7f9ff,
      -30,
      0.94,
    );
  }

  spawnPickupSparkle(x: number, y: number, colorHex: number): void {
    this.spawnParticle(true, 'ring', 'vfx_ring', x, y, 0, 0, 0.3, 0.18, 1.1, colorHex, 0, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.spawnParticle(
        true,
        'star',
        'vfx_star',
        x,
        y,
        Math.cos(a) * 120,
        Math.sin(a) * 120,
        0.35,
        0.55,
        0.05,
        colorHex,
        0,
        0.9,
        5,
      );
    }
  }

  spawnFloatingText(x: number, y: number, text: string, colorHex: number, scale = 1): void {
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i]!;
      if (!pop.active) {
        pop.active = true;
        pop.x = x;
        pop.y = y;
        pop.vy = -64;
        pop.age = 0;
        pop.maxAge = 0.92;
        pop.baseScale = scale;
        pop.node.text = text;
        pop.node.tint = colorHex;
        pop.node.x = x;
        pop.node.y = y;
        pop.node.alpha = 1;
        pop.node.scale.set(scale * 0.4);
        pop.node.visible = true;
        return;
      }
    }
  }

  syncVoltaicArcs(arcs: readonly VoltaicArcSnapshot[]): void {
    let used = 0;
    for (let i = 0; i < arcs.length && used < ARC_SPRITE_CAP; i++) {
      const a = arcs[i]!;
      const sp = this.arcSprites[used++]!;
      const dx = a.toX - a.fromX;
      const dy = a.toY - a.fromY;
      const dist = Math.hypot(dx, dy);
      sp.visible = true;
      sp.x = a.fromX;
      sp.y = a.fromY;
      sp.rotation = Math.atan2(dy, dx);
      sp.scale.set(Math.max(0.2, dist / 88), a.isSoloOvercharge ? 1.55 : 1.05);
      sp.tint = a.colorHex;
      sp.alpha = Math.min(1, (a.ttl / Math.max(0.01, a.maxTtl)) * 1.3);
    }
    for (let i = used; i < ARC_SPRITE_CAP; i++) {
      this.arcSprites[i]!.visible = false;
    }
  }

  update(dt: number): void {
    this.stepPool(this.opaquePool, this.opaqueFree, dt, false);
    this.stepPool(this.additivePool, this.additiveFree, dt, true);

    this.opaqueContainer.update();
    this.additiveContainer.update();

    // Bypass bloom filter completely when 0 additive particles are active!
    if (this.bloomEnabled && this.bloomFilter) {
      this.additiveWrapper.filters = this.activeAdditiveCount > 0 ? [this.bloomFilter] : null;
    } else if (this.additiveWrapper.filters) {
      this.additiveWrapper.filters = null;
    }

    // Mega-Missile flash decay
    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.4);
      this.flashSprite.alpha = this.flashAlpha;
      if (this.flashAlpha <= 0.001) this.flashSprite.visible = false;
    }

    // Floating BitmapText popups
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i]!;
      if (!pop.active) continue;
      pop.age += dt;
      if (pop.age >= pop.maxAge) {
        pop.active = false;
        pop.node.visible = false;
        continue;
      }
      const t = pop.age / pop.maxAge;
      pop.y += pop.vy * (1 - t * 0.6) * dt;
      pop.node.x = pop.x;
      pop.node.y = pop.y;
      // Elastic punch-in scale then fade out
      const popScale = t < 0.16 ? 0.5 + (t / 0.16) * 0.65 : t < 0.3 ? 1.15 - ((t - 0.16) / 0.14) * 0.15 : 1.0;
      pop.node.scale.set(pop.baseScale * popScale);
      pop.node.alpha = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
    }
  }

  private stepPool(pool: SimParticle[], free: number[], dt: number, isAdditive: boolean): void {
    const dragPow = dt * 60;
    for (let i = 0; i < pool.length; i++) {
      const sp = pool[i]!;
      if (!sp.active) continue;
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        sp.active = false;
        sp.particle.alpha = 0;
        sp.particle.scaleX = 0;
        sp.particle.scaleY = 0;
        free.push(i);
        if (isAdditive) this.activeAdditiveCount = Math.max(0, this.activeAdditiveCount - 1);
        continue;
      }

      const t = sp.age / sp.maxAge;
      const damp = Math.pow(sp.drag, dragPow);
      sp.vx *= damp;
      sp.vy = sp.vy * damp + sp.gravity * dt;

      // Fluttering side-sway for feathers!
      if (sp.kind === 'feather') {
        sp.x += (sp.vx + Math.sin(sp.age * 9 + sp.flutterPhase) * 38) * dt;
        sp.rot += Math.cos(sp.age * 7 + sp.flutterPhase) * 3.5 * dt;
      } else {
        sp.x += sp.vx * dt;
        sp.rot += sp.vRot * dt;
      }
      sp.y += sp.vy * dt;

      const s = sp.startScale + (sp.endScale - sp.startScale) * t;
      const p = sp.particle;
      p.x = sp.x;
      p.y = sp.y;
      p.rotation = sp.rot;
      p.scaleX = s;
      p.scaleY = sp.kind === 'spark' ? s * 0.65 : s;
      p.alpha = sp.kind === 'ring' ? (1 - t) * (1 - t) : 1 - t * t;
    }
  }

  clear(): void {
    this.opaqueFree.length = 0;
    for (let i = 0; i < OPAQUE_CAP; i++) {
      const sp = this.opaquePool[i]!;
      sp.active = false;
      sp.particle.alpha = 0;
      sp.particle.scaleX = 0;
      sp.particle.scaleY = 0;
      this.opaqueFree.push(OPAQUE_CAP - 1 - i);
    }
    this.additiveFree.length = 0;
    for (let i = 0; i < ADDITIVE_CAP; i++) {
      const sp = this.additivePool[i]!;
      sp.active = false;
      sp.particle.alpha = 0;
      sp.particle.scaleX = 0;
      sp.particle.scaleY = 0;
      this.additiveFree.push(ADDITIVE_CAP - 1 - i);
    }
    this.activeAdditiveCount = 0;
    this.opaqueContainer.update();
    this.additiveContainer.update();
    for (const sp of this.arcSprites) sp.visible = false;
    for (const pop of this.popups) {
      pop.active = false;
      pop.node.visible = false;
    }
    this.flashAlpha = 0;
    this.flashSprite.visible = false;
  }
}
