import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { BossId } from '../../config/bosses.ts';
import type { BossState } from '../../sim/types.ts';
import { bakeBossAtlas, type AtlasBundle } from '../AtlasBaker.ts';

/**
 * Multi-part articulated Boss Rig with lazy per-system Boss atlas loading,
 * independent flapping wings, destructible sub-components, enraged core glow,
 * and telegraphed beam laser sights.
 */
export class BossRig {
  readonly container = new Container();
  readonly beamOverlay = new Graphics();

  private readonly auraGlow: Sprite;
  private readonly wingLeft: Sprite;
  private readonly wingRight: Sprite;
  private readonly coreSprite: Sprite;
  private readonly partSprites: Sprite[] = [];

  private bossAtlas: AtlasBundle | null = null;
  private loadedBossId: BossId | null = null;
  private currentCoreKey = 'boss_core';
  private maxTextureSize: number;

  constructor(vfxTextures: Record<string, Texture>, maxTextureSize: number) {
    this.maxTextureSize = maxTextureSize;

    this.auraGlow = new Sprite(vfxTextures.vfx_glow_soft!);
    this.auraGlow.anchor.set(0.5);
    this.auraGlow.blendMode = 'add';
    this.auraGlow.scale.set(3.8);
    this.auraGlow.alpha = 0.4;

    this.wingLeft = new Sprite();
    this.wingLeft.anchor.set(0.92, 0.5);
    this.wingLeft.position.set(-48, -6);

    this.wingRight = new Sprite();
    this.wingRight.anchor.set(0.92, 0.5);
    this.wingRight.scale.x = -1;
    this.wingRight.position.set(48, -6);

    this.coreSprite = new Sprite();
    this.coreSprite.anchor.set(0.5);

    this.container.addChild(this.auraGlow, this.wingLeft, this.wingRight, this.coreSprite);
    this.container.visible = false;
    this.beamOverlay.visible = false;
  }

  ensureBossAtlas(bossId: BossId): void {
    if (this.loadedBossId === bossId && this.bossAtlas) return;
    this.unloadAtlas();
    this.bossAtlas = bakeBossAtlas(bossId, this.maxTextureSize);
    this.loadedBossId = bossId;

    this.wingLeft.texture = this.bossAtlas.textures.boss_wing!;
    this.wingRight.texture = this.bossAtlas.textures.boss_wing!;
    this.coreSprite.texture = this.bossAtlas.textures.boss_core!;
    this.currentCoreKey = 'boss_core';

    for (const sp of this.partSprites) {
      sp.texture = this.bossAtlas.textures.boss_part!;
    }
  }

  unloadAtlas(): void {
    this.wingLeft.texture = Texture.EMPTY;
    this.wingRight.texture = Texture.EMPTY;
    this.coreSprite.texture = Texture.EMPTY;
    for (const sp of this.partSprites) {
      sp.texture = Texture.EMPTY;
    }
    if (this.bossAtlas) {
      this.bossAtlas.destroy();
      this.bossAtlas = null;
      this.loadedBossId = null;
    }
  }

  get atlasPageStats(): { label: string; width: number; height: number }[] {
    return this.bossAtlas ? this.bossAtlas.pageStats : [];
  }

  rebuildAfterContextRestore(vfxTextures: Record<string, Texture>): void {
    this.auraGlow.texture = vfxTextures.vfx_glow_soft!;
    const prev = this.loadedBossId;
    this.unloadAtlas();
    if (prev) this.ensureBossAtlas(prev);
  }

  sync(boss: BossState, x: number, y: number, rot: number, worldHeight: number): void {
    if (!boss.active) {
      this.container.visible = false;
      this.beamOverlay.visible = false;
      return;
    }

    this.ensureBossAtlas(boss.bossId);
    this.container.visible = true;
    this.container.x = x;
    this.container.y = y;
    this.container.rotation = rot;

    // Boss #4 (The Great Egg-Splosion) evolves visually across Phase 1 -> 2 -> Hatched Phoenix Phase 3!
    if (boss.bossId === 'great_eggsplosion' && this.bossAtlas) {
      const desiredCore =
        boss.phase === 3 ? 'boss_core_p3' : boss.phase === 2 ? 'boss_core_p2' : 'boss_core';
      if (desiredCore !== this.currentCoreKey && this.bossAtlas.textures[desiredCore]) {
        this.currentCoreKey = desiredCore;
        this.coreSprite.texture = this.bossAtlas.textures[desiredCore]!;
      }
      this.wingLeft.tint = boss.phase === 3 ? 0xffc72c : 0xffffff;
      this.wingRight.tint = boss.phase === 3 ? 0xffc72c : 0xffffff;
    } else {
      this.wingLeft.tint = 0xffffff;
      this.wingRight.tint = 0xffffff;
    }

    // Powerful flapping wings (accelerate with Phase 2/3)
    const flap = Math.sin(boss.wingPhase) * 0.42;
    this.wingLeft.rotation = flap;
    this.wingRight.rotation = -flap;

    // Enraged aura glow
    this.auraGlow.tint = boss.phase === 3 ? 0xff3b7f : boss.phase === 2 ? 0xffc72c : 0x22e5ff;
    this.auraGlow.alpha = boss.state === 'dying' ? 0.9 : 0.28 + Math.sin(boss.wingPhase * 0.6) * 0.14;

    // Core hit flash & subtle squash
    if (boss.hitFlash > 0) {
      this.coreSprite.tint = 0xffffff;
      this.coreSprite.scale.set(1.04, 0.96);
    } else if (boss.phase === 3) {
      this.coreSprite.tint = Math.sin(boss.wingPhase * 2) > 0.5 ? 0xffb3c6 : 0xffffff;
      this.coreSprite.scale.set(1);
    } else {
      this.coreSprite.tint = 0xffffff;
      this.coreSprite.scale.set(1);
    }

    // Ensure enough destructible part sprites
    while (this.partSprites.length < boss.parts.length) {
      const sp = new Sprite(this.bossAtlas!.textures.boss_part!);
      sp.anchor.set(0.5);
      this.container.addChild(sp);
      this.partSprites.push(sp);
    }

    for (let i = 0; i < this.partSprites.length; i++) {
      const sp = this.partSprites[i]!;
      const part = boss.parts[i];
      if (!part || !part.active) {
        sp.visible = false;
        continue;
      }
      sp.visible = true;
      sp.x = part.offsetX;
      sp.y = part.offsetY;
      sp.tint = part.hitFlash > 0 ? 0xffffff : 0xf7f9ff;
      sp.scale.set(part.hitFlash > 0 ? 1.12 : 1.0);
    }

    // Render Telegraphed & Active Boss Beams
    if (boss.beams.length > 0) {
      this.beamOverlay.visible = true;
      this.beamOverlay.clear();
      const len = worldHeight + 200;
      for (const beam of boss.beams) {
        const endX = beam.originX + Math.sin(beam.angle) * len;
        const endY = beam.originY + Math.cos(beam.angle) * len;
        if (beam.telegraphTimer > 0) {
          // Crisp pulsing magenta warning laser sightline
          const blink = 0.4 + Math.sin(beam.telegraphTimer * 30) * 0.4;
          this.beamOverlay
            .moveTo(beam.originX, beam.originY)
            .lineTo(endX, endY)
            .stroke({ width: 4, color: 0xff3b7f, alpha: blink });
          this.beamOverlay
            .circle(beam.originX, beam.originY, 16)
            .fill({ color: 0xff3b7f, alpha: blink * 0.8 });
        } else {
          // Full blazing outer + inner beam core
          this.beamOverlay
            .moveTo(beam.originX, beam.originY)
            .lineTo(endX, endY)
            .stroke({ width: beam.width * 1.45, color: 0x22e5ff, alpha: 0.45 });
          this.beamOverlay
            .moveTo(beam.originX, beam.originY)
            .lineTo(endX, endY)
            .stroke({ width: beam.width * 0.65, color: 0xffffff, alpha: 0.95 });
        }
      }
    } else {
      this.beamOverlay.visible = false;
    }
  }

  destroy(): void {
    this.unloadAtlas();
    this.container.destroy({ children: true });
    this.beamOverlay.destroy();
  }
}
