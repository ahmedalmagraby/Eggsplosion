import { Container, Sprite, type Texture } from 'pixi.js';
import { HEAT_CONSTANTS } from '../../config/constants.ts';
import { getSkin, getTrail, type ChassisId } from '../../config/hangar.ts';
import type { PlayerEntity } from '../../sim/types.ts';

/**
 * Articulated Player Spacecraft Rig:
 * Dynamic 2.5D banking wings, evolving weapon pods (Lv.1->10), layered additive thruster plumes,
 * cherry-red overheat muzzle glow, Combo Fever golden aura, and energy shield dome.
 */
export class ShipRig {
  readonly container = new Container();

  private readonly feverAura: Sprite;
  private readonly thrusterL: Sprite;
  private readonly thrusterC: Sprite;
  private readonly thrusterR: Sprite;
  private readonly wingLeft = new Container();
  private readonly wingRight = new Container();
  private readonly wingLFill: Sprite;
  private readonly wingLInk: Sprite;
  private readonly wingRFill: Sprite;
  private readonly wingRInk: Sprite;
  private readonly podL: Sprite;
  private readonly podR: Sprite;
  private readonly bodyFill: Sprite;
  private readonly bodyInk: Sprite;
  private readonly cockpitFill: Sprite;
  private readonly cockpitInk: Sprite;
  private readonly overheatGlow: Sprite;
  private readonly shieldBubble: Sprite;
  private readonly magnetRing: Sprite;
  private readonly droneL: Sprite;
  private readonly droneR: Sprite;

  private coreTextures: Record<string, Texture>;
  private currentChassis: ChassisId | null = null;
  private animTime = 0;

  constructor(coreTextures: Record<string, Texture>, vfxTextures: Record<string, Texture>) {
    this.coreTextures = coreTextures;

    this.feverAura = new Sprite(vfxTextures.vfx_glow_soft!);
    this.feverAura.anchor.set(0.5);
    this.feverAura.blendMode = 'add';
    this.feverAura.tint = 0xffc72c;
    this.feverAura.alpha = 0;

    this.thrusterL = new Sprite(vfxTextures.vfx_thruster!);
    this.thrusterL.anchor.set(0.5, 0.08);
    this.thrusterL.blendMode = 'add';
    this.thrusterL.position.set(-11, 22);

    this.thrusterC = new Sprite(vfxTextures.vfx_thruster!);
    this.thrusterC.anchor.set(0.5, 0.08);
    this.thrusterC.blendMode = 'add';
    this.thrusterC.position.set(0, 24);

    this.thrusterR = new Sprite(vfxTextures.vfx_thruster!);
    this.thrusterR.anchor.set(0.5, 0.08);
    this.thrusterR.blendMode = 'add';
    this.thrusterR.position.set(11, 22);

    this.wingLFill = new Sprite(coreTextures.ship_interceptor_wing_fill!);
    this.wingLFill.anchor.set(0.95, 0.5);
    this.wingLInk = new Sprite(coreTextures.ship_interceptor_wing_ink!);
    this.wingLInk.anchor.set(0.95, 0.5);
    this.wingLeft.addChild(this.wingLFill, this.wingLInk);
    this.wingLeft.position.set(-8, 6);

    this.wingRFill = new Sprite(coreTextures.ship_interceptor_wing_fill!);
    this.wingRFill.anchor.set(0.95, 0.5);
    this.wingRInk = new Sprite(coreTextures.ship_interceptor_wing_ink!);
    this.wingRInk.anchor.set(0.95, 0.5);
    this.wingRight.scale.x = -1;
    this.wingRight.addChild(this.wingRFill, this.wingRInk);
    this.wingRight.position.set(8, 6);

    this.podL = new Sprite(coreTextures.ship_weapon_pod!);
    this.podL.anchor.set(0.5);
    this.podL.position.set(-20, -2);
    this.podL.visible = false;

    this.podR = new Sprite(coreTextures.ship_weapon_pod!);
    this.podR.anchor.set(0.5);
    this.podR.position.set(20, -2);
    this.podR.visible = false;

    this.bodyFill = new Sprite(coreTextures.ship_interceptor_body_fill!);
    this.bodyFill.anchor.set(0.5);
    this.bodyInk = new Sprite(coreTextures.ship_interceptor_body_ink!);
    this.bodyInk.anchor.set(0.5);

    this.cockpitFill = new Sprite(coreTextures.ship_cockpit_fill!);
    this.cockpitFill.anchor.set(0.5);
    this.cockpitFill.y = -7;
    this.cockpitInk = new Sprite(coreTextures.ship_cockpit_ink!);
    this.cockpitInk.anchor.set(0.5);
    this.cockpitInk.y = -7;

    this.overheatGlow = new Sprite(vfxTextures.vfx_glow_soft!);
    this.overheatGlow.anchor.set(0.5);
    this.overheatGlow.blendMode = 'add';
    this.overheatGlow.position.set(0, -32);
    this.overheatGlow.tint = 0xff3b7f;
    this.overheatGlow.alpha = 0;

    this.shieldBubble = new Sprite(coreTextures.ship_shield_bubble!);
    this.shieldBubble.anchor.set(0.5);
    this.shieldBubble.blendMode = 'add';
    this.shieldBubble.visible = false;

    this.magnetRing = new Sprite(vfxTextures.vfx_ring!);
    this.magnetRing.anchor.set(0.5);
    this.magnetRing.blendMode = 'add';
    this.magnetRing.tint = 0xff3b7f;
    this.magnetRing.visible = false;

    this.droneL = new Sprite(coreTextures.ship_wingman_drone!);
    this.droneL.anchor.set(0.5);
    this.droneL.position.set(-44, 4);
    this.droneL.visible = false;

    this.droneR = new Sprite(coreTextures.ship_wingman_drone!);
    this.droneR.anchor.set(0.5);
    this.droneR.position.set(44, 4);
    this.droneR.visible = false;

    this.container.addChild(
      this.feverAura,
      this.magnetRing,
      this.droneL,
      this.droneR,
      this.thrusterL,
      this.thrusterC,
      this.thrusterR,
      this.wingLeft,
      this.wingRight,
      this.podL,
      this.podR,
      this.bodyFill,
      this.bodyInk,
      this.cockpitFill,
      this.cockpitInk,
      this.overheatGlow,
      this.shieldBubble,
    );
  }

  refreshTextures(coreTextures: Record<string, Texture>, vfxTextures: Record<string, Texture>): void {
    this.coreTextures = coreTextures;
    this.currentChassis = null;
    this.feverAura.texture = vfxTextures.vfx_glow_soft!;
    this.overheatGlow.texture = vfxTextures.vfx_glow_soft!;
    this.magnetRing.texture = vfxTextures.vfx_ring!;
    this.thrusterL.texture = vfxTextures.vfx_thruster!;
    this.thrusterC.texture = vfxTextures.vfx_thruster!;
    this.thrusterR.texture = vfxTextures.vfx_thruster!;
    this.podL.texture = coreTextures.ship_weapon_pod!;
    this.podR.texture = coreTextures.ship_weapon_pod!;
    this.droneL.texture = coreTextures.ship_wingman_drone!;
    this.droneR.texture = coreTextures.ship_wingman_drone!;
    this.bodyFill.texture = coreTextures.ship_interceptor_body_fill!;
    this.bodyInk.texture = coreTextures.ship_interceptor_body_ink!;
    this.wingLFill.texture = coreTextures.ship_interceptor_wing_fill!;
    this.wingLInk.texture = coreTextures.ship_interceptor_wing_ink!;
    this.wingRFill.texture = coreTextures.ship_interceptor_wing_fill!;
    this.wingRInk.texture = coreTextures.ship_interceptor_wing_ink!;
    this.cockpitFill.texture = coreTextures.ship_cockpit_fill!;
    this.cockpitInk.texture = coreTextures.ship_cockpit_ink!;
    this.shieldBubble.texture = coreTextures.ship_shield_bubble!;
  }

  sync(p: PlayerEntity, x: number, y: number, rot: number, comboMult: number, dt: number): void {
    this.animTime += dt;
    if (!p.active || p.respawnTimer > 0) {
      this.container.visible = false;
      return;
    }

    this.container.visible = true;
    this.container.x = x;
    this.container.y = y + p.recoil * 3.5;
    this.container.rotation = rot;

    // Invulnerability blink cadence
    if (p.invulnTimer > 0) {
      this.container.alpha = Math.sin(this.animTime * 34) > 0 ? 1 : 0.35;
    } else {
      this.container.alpha = 1;
    }

    // Chassis geometry swap
    if (this.currentChassis !== p.chassisId) {
      this.currentChassis = p.chassisId;
      this.bodyFill.texture = this.coreTextures[`ship_${p.chassisId}_body_fill`]!;
      this.bodyInk.texture = this.coreTextures[`ship_${p.chassisId}_body_ink`]!;
      const wf = this.coreTextures[`ship_${p.chassisId}_wing_fill`]!;
      const wi = this.coreTextures[`ship_${p.chassisId}_wing_ink`]!;
      this.wingLFill.texture = wf;
      this.wingLInk.texture = wi;
      this.wingRFill.texture = wf;
      this.wingRInk.texture = wi;
      this.thrusterC.visible = p.chassisId === 'brimstone';
    }

    // Skin palette GPU tint
    const skin = getSkin(p.skinId);
    const flash = p.hitFlash > 0;
    this.bodyFill.tint = flash ? 0xffffff : skin.primaryHex;
    this.wingLFill.tint = flash ? 0xffffff : skin.secondaryHex;
    this.wingRFill.tint = flash ? 0xffffff : skin.secondaryHex;
    this.cockpitFill.tint = skin.cockpitHex;

    // Dynamic 2.5D Banking (wing foreshortening + slight sweep)
    const b = p.bank;
    this.wingLeft.scale.x = 1 - Math.max(0, -b) * 0.28 + Math.max(0, b) * 0.08;
    this.wingRight.scale.x = -(1 - Math.max(0, b) * 0.28 + Math.max(0, -b) * 0.08);
    this.wingLeft.rotation = b * 0.12;
    this.wingRight.rotation = b * 0.12;

    // Evolving weapon pods as weapon level rises
    const showPods = p.weaponLevel >= 4;
    this.podL.visible = showPods;
    this.podR.visible = showPods;
    if (showPods) {
      const podScale = p.weaponLevel >= 8 ? 1.2 : 0.95;
      this.podL.scale.set(podScale);
      this.podR.scale.set(podScale);
      this.podL.y = -2 + p.recoil * 3;
      this.podR.y = -2 + p.recoil * 3;
    }

    // Thruster flames reacting to vertical thrust + equipped trail color
    const trail = getTrail(p.trailId);
    let trailTint = trail.outerHex;
    if (trail.rainbow) {
      const hue = (this.animTime * 180) % 360;
      trailTint = hslToHex(hue, 95, 62);
    }
    const thrustBoost = p.vy < -60 ? 1.32 : p.vy > 80 ? 0.72 : 1.0;
    const flicker = (0.85 + Math.sin(this.animTime * 48) * 0.18) * thrustBoost;
    for (const th of [this.thrusterL, this.thrusterC, this.thrusterR]) {
      th.tint = trailTint;
      th.scale.set(0.68, 0.75 * flicker);
    }

    // Overheat cherry-red muzzle glow
    if (p.overheated || p.heat >= HEAT_CONSTANTS.warningThreshold) {
      const heatFrac = p.overheated
        ? 1
        : (p.heat - HEAT_CONSTANTS.warningThreshold) / (100 - HEAT_CONSTANTS.warningThreshold);
      const pulse = 0.65 + Math.sin(this.animTime * 28) * 0.35;
      this.overheatGlow.alpha = heatFrac * pulse;
      this.overheatGlow.scale.set(0.75 + heatFrac * 0.6);
    } else if (p.overdriveFreeTimer > 0) {
      this.overheatGlow.tint = 0xffc72c;
      this.overheatGlow.alpha = 0.85;
      this.overheatGlow.scale.set(1.2);
    } else {
      this.overheatGlow.tint = 0xff3b7f;
      this.overheatGlow.alpha = 0;
    }

    // Combo Fever / Spicy Hot-Sauce / Fever Star aura
    if (p.hotSauceTimer > 0) {
      const pWave = 0.45 + Math.sin(this.animTime * 16) * 0.16;
      this.feverAura.alpha = pWave;
      this.feverAura.scale.set(1.95);
      this.feverAura.tint = 0xff5722;
    } else if (p.feverStarTimer > 0 || comboMult >= 4) {
      const pWave = 0.35 + Math.sin(this.animTime * 10) * 0.15;
      this.feverAura.alpha = p.feverStarTimer > 0 || comboMult >= 8 ? pWave + 0.25 : pWave;
      this.feverAura.scale.set(p.feverStarTimer > 0 || comboMult >= 8 ? 2.15 : 1.65);
      this.feverAura.tint = p.feverStarTimer > 0 || comboMult >= 8 ? 0xffc72c : 0x22e5ff;
    } else {
      this.feverAura.alpha = 0;
    }

    // Super Magnet pulsing attraction ring
    if (p.magnetTimer > 0) {
      this.magnetRing.visible = true;
      const cycle = (this.animTime * 1.4) % 1;
      const warnFade = p.magnetTimer < 2.2 ? (Math.sin(this.animTime * 22) > 0 ? 1 : 0.3) : 1;
      this.magnetRing.scale.set(1.65 - cycle * 0.9);
      this.magnetRing.alpha = (1 - cycle) * 0.55 * warnFade;
    } else {
      this.magnetRing.visible = false;
    }

    // Flanking Wingman Drones
    if (p.wingmanTimer > 0) {
      const bob = Math.sin(this.animTime * 7) * 3.5;
      const warnAlpha = p.wingmanTimer < 2.5 ? (Math.sin(this.animTime * 22) > 0 ? 1 : 0.32) : 1;
      const droneTint = p.hotSauceTimer > 0 ? 0xffa07a : 0xffffff;
      this.droneL.visible = true;
      this.droneR.visible = true;
      this.droneL.position.set(-44, 4 + bob);
      this.droneR.position.set(44, 4 - bob);
      this.droneL.alpha = warnAlpha;
      this.droneR.alpha = warnAlpha;
      this.droneL.tint = droneTint;
      this.droneR.tint = droneTint;
    } else {
      this.droneL.visible = false;
      this.droneR.visible = false;
    }

    // Energy shield dome
    if (p.shieldTimer > 0) {
      this.shieldBubble.visible = true;
      const warnBlink = p.shieldTimer < 2.5 ? (Math.sin(this.animTime * 24) > 0 ? 0.9 : 0.28) : 0.85;
      this.shieldBubble.alpha = warnBlink;
      const pulse = 1 + Math.sin(this.animTime * 6) * 0.04;
      this.shieldBubble.scale.set(pulse);
    } else {
      this.shieldBubble.visible = false;
    }
  }
}

function hslToHex(h: number, s: number, l: number): number {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return (
    (Math.round((r + m) * 255) << 16) |
    (Math.round((g + m) * 255) << 8) |
    Math.round((b + m) * 255)
  );
}
