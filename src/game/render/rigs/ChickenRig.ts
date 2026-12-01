import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ENEMY_ARCHETYPES, type EnemyArchetype } from '../../config/enemies.ts';
import type { EnemyEntity } from '../../sim/types.ts';

/**
 * Articulated cel-shaded multi-part Chicken / Hazard Rig.
 * Independent flapping wings, blinking/angry/shock eyes, dangling feet, gear overlays,
 * progressive armor cracks, and hit squash-and-stretch.
 */
export class ChickenRig {
  readonly container = new Container();

  private readonly feet: Sprite;
  private readonly wingLeft = new Container();
  private readonly wingRight = new Container();
  private readonly wingLeftFill: Sprite;
  private readonly wingLeftInk: Sprite;
  private readonly wingRightFill: Sprite;
  private readonly wingRightInk: Sprite;
  private readonly bodyFill: Sprite;
  private readonly bodyInk: Sprite;
  private readonly eyes: Sprite;
  private readonly beak: Sprite;
  private readonly gear: Sprite;
  private readonly hazardSprite: Sprite;
  private readonly telegraphGfx: Graphics;

  private textures: Record<string, Texture>;
  private currentArchetype: EnemyArchetype | null = null;
  private currentEyeKey = '';
  private currentGearKey = '';

  constructor(textures: Record<string, Texture>) {
    this.textures = textures;

    this.telegraphGfx = new Graphics();
    this.telegraphGfx.visible = false;

    this.feet = new Sprite(textures.chicken_feet!);
    this.feet.anchor.set(0.5, 0);
    this.feet.y = 20;

    // Left wing pivoted at right shoulder
    this.wingLeftFill = new Sprite(textures.chicken_wing_fill!);
    this.wingLeftFill.anchor.set(0.92, 0.5);
    this.wingLeftInk = new Sprite(textures.chicken_wing_ink!);
    this.wingLeftInk.anchor.set(0.92, 0.5);
    this.wingLeft.addChild(this.wingLeftFill, this.wingLeftInk);
    this.wingLeft.position.set(-15, 2);

    // Right wing mirrored around shoulder
    this.wingRightFill = new Sprite(textures.chicken_wing_fill!);
    this.wingRightFill.anchor.set(0.92, 0.5);
    this.wingRightInk = new Sprite(textures.chicken_wing_ink!);
    this.wingRightInk.anchor.set(0.92, 0.5);
    this.wingRight.scale.x = -1;
    this.wingRight.addChild(this.wingRightFill, this.wingRightInk);
    this.wingRight.position.set(15, 2);

    this.bodyFill = new Sprite(textures.chicken_body_fill!);
    this.bodyFill.anchor.set(0.5);
    this.bodyInk = new Sprite(textures.chicken_body_ink!);
    this.bodyInk.anchor.set(0.5);

    this.eyes = new Sprite(textures.chicken_eyes_normal!);
    this.eyes.anchor.set(0.5);
    this.eyes.y = -10;

    this.beak = new Sprite(textures.chicken_beak!);
    this.beak.anchor.set(0.5);
    this.beak.y = -1;

    this.gear = new Sprite(textures.gear_helmet!);
    this.gear.anchor.set(0.5);
    this.gear.visible = false;

    this.hazardSprite = new Sprite(textures.hazard_asteroid!);
    this.hazardSprite.anchor.set(0.5);
    this.hazardSprite.visible = false;

    this.container.addChild(
      this.telegraphGfx,
      this.feet,
      this.wingLeft,
      this.wingRight,
      this.bodyFill,
      this.bodyInk,
      this.eyes,
      this.beak,
      this.gear,
      this.hazardSprite,
    );
    this.container.visible = false;
  }

  refreshTextures(textures: Record<string, Texture>): void {
    this.textures = textures;
    this.currentArchetype = null;
    this.currentEyeKey = '';
    this.currentGearKey = '';
    this.feet.texture = textures.chicken_feet!;
    this.wingLeftFill.texture = textures.chicken_wing_fill!;
    this.wingLeftInk.texture = textures.chicken_wing_ink!;
    this.wingRightFill.texture = textures.chicken_wing_fill!;
    this.wingRightInk.texture = textures.chicken_wing_ink!;
    this.bodyFill.texture = textures.chicken_body_fill!;
    this.bodyInk.texture = textures.chicken_body_ink!;
    this.eyes.texture = textures.chicken_eyes_normal!;
    this.beak.texture = textures.chicken_beak!;
    this.gear.texture = textures.gear_helmet!;
    this.hazardSprite.texture = textures.hazard_asteroid!;
  }

  sync(e: EnemyEntity, x: number, y: number, rot: number): void {
    this.container.visible = true;
    this.container.x = x;
    this.container.y = y;
    this.container.rotation = rot;

    const cfg = ENEMY_ARCHETYPES[e.archetype];
    const isHazard = Boolean(cfg.isHazard);

    if (this.currentArchetype !== e.archetype) {
      this.currentArchetype = e.archetype;
      this.feet.visible = !isHazard && e.archetype !== 'ufo';
      this.wingLeft.visible = !isHazard && e.archetype !== 'ufo';
      this.wingRight.visible = !isHazard && e.archetype !== 'ufo';
      this.bodyFill.visible = !isHazard;
      this.bodyInk.visible = !isHazard;
      this.eyes.visible = !isHazard;
      this.beak.visible = !isHazard;
      this.hazardSprite.visible = isHazard;

      if (isHazard) {
        this.hazardSprite.texture =
          e.archetype === 'comet' ? this.textures.hazard_comet! : this.textures.hazard_asteroid!;
        this.gear.visible = false;
      } else {
        this.bodyFill.tint = cfg.tintHex;
        this.wingLeftFill.tint = cfg.tintHex;
        this.wingRightFill.tint = cfg.tintHex;
      }
    }

    // Hit squash-and-stretch + crisp white hit flash + EMP electric stun shimmer!
    const baseScale = e.archetype === 'chick' ? 0.74 : e.archetype === 'armored' ? 1.12 : 1.0;
    if (e.stunTimer > 0 && !isHazard) {
      this.container.x = x + Math.sin(e.animTime * 68) * 2.6;
    }

    if (e.hitFlash > 0) {
      const k = e.hitFlash / 0.11;
      this.container.scale.set(baseScale * (1 + k * 0.2), baseScale * (1 - k * 0.16));
      if (isHazard) {
        this.hazardSprite.tint = 0xffffff;
      } else {
        this.bodyFill.tint = 0xffffff;
        this.wingLeftFill.tint = 0xffffff;
        this.wingRightFill.tint = 0xffffff;
      }
    } else if (e.stunTimer > 0 && !isHazard) {
      this.container.scale.set(baseScale);
      const stunTint = Math.sin(e.animTime * 34) > 0 ? 0x9ef7ff : 0xc084fc;
      this.bodyFill.tint = stunTint;
      this.wingLeftFill.tint = stunTint;
      this.wingRightFill.tint = stunTint;
    } else {
      this.container.scale.set(baseScale);
      if (isHazard) {
        this.hazardSprite.tint = 0xffffff;
      } else {
        this.bodyFill.tint = cfg.tintHex;
        this.wingLeftFill.tint = cfg.tintHex;
        this.wingRightFill.tint = cfg.tintHex;
      }
    }

    if (isHazard) {
      this.telegraphGfx.visible = false;
      return;
    }

    // Articulated 60FPS Wing Flapping & Spring Feet (frozen stiff when EMP stunned!)
    const flap = e.stunTimer > 0 ? -0.35 : Math.sin(e.wingPhase) * 0.56;
    this.wingLeft.rotation = flap;
    this.wingRight.rotation = -flap;
    this.feet.rotation = e.stunTimer > 0 ? 0 : Math.sin(e.wingPhase * 0.5) * 0.16;

    // Expressive Eye State (shock on stun/hit -> angry on dive/telegraph -> periodic blink -> normal)
    let eyeKey = 'chicken_eyes_normal';
    if (e.stunTimer > 0 || e.shockTimer > 0) {
      eyeKey = 'chicken_eyes_shock';
    } else if (e.aiState === 'telegraph' || e.aiState === 'diving' || e.fireTimer < 0.35) {
      eyeKey = 'chicken_eyes_angry';
    } else if (Math.sin(e.animTime * 1.4 + e.phaseOffset) > 0.96) {
      eyeKey = 'chicken_eyes_blink';
    }
    if (eyeKey !== this.currentEyeKey) {
      this.currentEyeKey = eyeKey;
      this.eyes.texture = this.textures[eyeKey]!;
    }

    // Gear Overlay & Progressive Armor Cracks
    let gearKey = '';
    let gearY = -6;
    if (e.archetype === 'clucker') {
      gearKey = 'gear_helmet';
      gearY = -8;
    } else if (e.archetype === 'toxic') {
      gearKey = 'gear_toxic';
      gearY = -5;
    } else if (e.archetype === 'kamikaze') {
      gearKey = 'gear_goggles';
      gearY = -11;
    } else if (e.archetype === 'armored') {
      gearKey = `gear_armor_${Math.min(2, e.armorStage)}`;
      gearY = 0;
    } else if (e.archetype === 'ufo') {
      gearKey = 'gear_ufo';
      gearY = 12;
    } else if (e.archetype === 'cryo') {
      gearKey = 'gear_cryo';
      gearY = -24;
    }

    if (gearKey) {
      this.gear.visible = true;
      this.gear.y = gearY;
      if (gearKey !== this.currentGearKey) {
        this.currentGearKey = gearKey;
        this.gear.texture = this.textures[gearKey]!;
      }
    } else {
      this.gear.visible = false;
    }

    // Kamikaze Dive Telegraph Sightline
    if (e.aiState === 'telegraph') {
      this.telegraphGfx.visible = true;
      this.telegraphGfx.clear();
      const pulse = 0.55 + Math.sin(e.animTime * 36) * 0.45;
      this.telegraphGfx
        .moveTo(0, 12)
        .lineTo((e.diveTargetX - x) / baseScale, (e.diveTargetY - y) / baseScale)
        .stroke({ width: 2.5, color: 0xff3b7f, alpha: pulse * 0.7 });
      // Warning diamond above head
      this.telegraphGfx
        .circle(0, -40, 9)
        .fill({ color: 0xff3b7f, alpha: pulse })
        .stroke({ width: 2, color: 0xffffff, alpha: pulse });
    } else {
      this.telegraphGfx.visible = false;
    }
  }

  hide(): void {
    this.container.visible = false;
    this.telegraphGfx.visible = false;
  }
}
