import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { EnemyProjectileKind } from '../config/enemies.ts';
import { WEAPONS } from '../config/weapons.ts';
import { lerp } from '../sim/arena.ts';
import type { GameSimulation } from '../sim/simulation.ts';
import type { PickupKind, SimEvent } from '../sim/types.ts';
import { BossRig } from './rigs/BossRig.ts';
import { ChickenRig } from './rigs/ChickenRig.ts';
import { ShipRig } from './rigs/ShipRig.ts';
import { VfxSystem } from './VfxSystem.ts';

function enemyProjTextureKey(kind: EnemyProjectileKind): string {
  switch (kind) {
    case 'toxic_egg':
      return 'proj_toxic_egg';
    case 'toxic_splat':
      return 'proj_toxic_splat';
    case 'cryo_icicle':
      return 'proj_cryo_icicle';
    case 'plasma_orb':
    case 'boss_beam_orb':
      return 'proj_plasma_orb';
    case 'feather_knife':
      return 'proj_feather_knife';
    case 'homing_rocket':
      return 'proj_homing_rocket';
    default:
      return 'proj_egg';
  }
}

function pickupTextureKey(kind: PickupKind, weaponId: string): string {
  switch (kind) {
    case 'gift':
      return `pickup_gift_${weaponId}`;
    case 'drumstick':
      return 'pickup_drumstick';
    case 'roast':
      return 'pickup_roast';
    case 'golden_egg':
      return 'pickup_golden_egg';
    case 'shield':
      return 'pickup_shield';
    case 'life':
      return 'pickup_life';
    case 'wingman':
      return 'pickup_wingman';
    case 'hot_sauce':
      return 'pickup_hot_sauce';
    case 'chrono':
      return 'pickup_chrono';
    case 'magnet':
      return 'pickup_magnet';
    case 'emp':
      return 'pickup_emp';
    case 'fever_star':
      return 'pickup_fever_star';
  }
}

function pickupGlowColor(kind: PickupKind, weaponId: keyof typeof WEAPONS): number {
  switch (kind) {
    case 'gift':
      return WEAPONS[weaponId].colorHex;
    case 'shield':
    case 'wingman':
      return 0x22e5ff;
    case 'life':
      return 0x28f08e;
    case 'hot_sauce':
      return 0xff5722;
    case 'chrono':
      return 0x9ef7ff;
    case 'magnet':
      return 0xff3b7f;
    case 'emp':
      return 0xb788ff;
    default:
      return 0xffc72c;
  }
}

/**
 * Maps pure SimState + sub-frame interpolation alpha -> PixiJS v8 display hierarchy.
 */
export class GameScene {
  readonly worldContainer = new Container();
  readonly vfx: VfxSystem;
  readonly bossRig: BossRig;

  private readonly corridorFrame = new Graphics();
  private readonly chronoOverlay = new Graphics();
  private readonly hazardWarningGfx = new Graphics();
  private readonly pickupGlowLayer = new Container();
  private readonly pickupLayer = new Container();
  private readonly bulletGlowLayer = new Container();
  private readonly playerBulletLayer = new Container();
  private readonly enemyLayer = new Container();
  private readonly enemyBulletLayer = new Container();
  private readonly missileLayer = new Container();

  private readonly shipRig: ShipRig;
  private readonly chickenRigs: ChickenRig[] = [];
  private readonly playerBulletSprites: Sprite[] = [];
  private readonly playerBulletGlows: Sprite[] = [];
  private readonly enemyBulletSprites: Sprite[] = [];
  private readonly pickupSprites: Sprite[] = [];
  private readonly pickupGlows: Sprite[] = [];
  private readonly missileSprites: Sprite[] = [];

  private coreTextures: Record<string, Texture>;
  private vfxTextures: Record<string, Texture>;
  private shakeIntensity = 0;
  private shakeMultiplier = 1.0;
  private steamAccum = 0;
  private bossDamageAccum = 0;

  constructor(
    coreTextures: Record<string, Texture>,
    vfxTextures: Record<string, Texture>,
    maxTextureSize: number,
  ) {
    this.coreTextures = coreTextures;
    this.vfxTextures = vfxTextures;

    this.pickupGlowLayer.blendMode = 'add';
    this.bulletGlowLayer.blendMode = 'add';

    this.shipRig = new ShipRig(coreTextures, vfxTextures);
    this.bossRig = new BossRig(vfxTextures, maxTextureSize);
    this.vfx = new VfxSystem(vfxTextures);

    this.worldContainer.addChild(
      this.corridorFrame,
      this.chronoOverlay,
      this.hazardWarningGfx,
      this.pickupGlowLayer,
      this.pickupLayer,
      this.bulletGlowLayer,
      this.playerBulletLayer,
      this.enemyLayer,
      this.bossRig.beamOverlay,
      this.bossRig.container,
      this.missileLayer,
      this.shipRig.container,
      this.enemyBulletLayer,
      this.vfx.container,
    );

    // Pre-allocate initial sprite pools to keep hot combat frames GC-free
    this.growChickenRigs(40);
    this.growPlayerBullets(96);
    this.growEnemyBullets(96);
    this.growPickups(32);
    this.growMissiles(4);
  }

  private growChickenRigs(target: number): void {
    while (this.chickenRigs.length < target) {
      const rig = new ChickenRig(this.coreTextures);
      this.enemyLayer.addChild(rig.container);
      this.chickenRigs.push(rig);
    }
  }

  private growPlayerBullets(target: number): void {
    const glowTex = this.vfxTextures.vfx_glow_soft!;
    const defaultBolt = this.coreTextures.bolt_ion!;
    while (this.playerBulletSprites.length < target) {
      const sp = new Sprite(defaultBolt);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.playerBulletLayer.addChild(sp);
      this.playerBulletSprites.push(sp);

      const gl = new Sprite(glowTex);
      gl.anchor.set(0.5);
      gl.visible = false;
      this.bulletGlowLayer.addChild(gl);
      this.playerBulletGlows.push(gl);
    }
  }

  private growEnemyBullets(target: number): void {
    const defaultEgg = this.coreTextures.proj_egg!;
    while (this.enemyBulletSprites.length < target) {
      const sp = new Sprite(defaultEgg);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.enemyBulletLayer.addChild(sp);
      this.enemyBulletSprites.push(sp);
    }
  }

  private growPickups(target: number): void {
    const glowTex = this.vfxTextures.vfx_glow_soft!;
    const defaultTex = this.coreTextures.pickup_drumstick!;
    while (this.pickupSprites.length < target) {
      const sp = new Sprite(defaultTex);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.pickupLayer.addChild(sp);
      this.pickupSprites.push(sp);

      const gl = new Sprite(glowTex);
      gl.anchor.set(0.5);
      gl.visible = false;
      this.pickupGlowLayer.addChild(gl);
      this.pickupGlows.push(gl);
    }
  }

  private growMissiles(target: number): void {
    const tex = this.coreTextures.mega_missile!;
    while (this.missileSprites.length < target) {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5);
      sp.visible = false;
      this.missileLayer.addChild(sp);
      this.missileSprites.push(sp);
    }
  }

  setShakeMultiplier(mul: number): void {
    this.shakeMultiplier = mul;
  }

  refreshTextures(coreTextures: Record<string, Texture>, vfxTextures: Record<string, Texture>): void {
    this.coreTextures = coreTextures;
    this.vfxTextures = vfxTextures;
    this.shipRig.refreshTextures(coreTextures, vfxTextures);
    this.bossRig.rebuildAfterContextRestore(vfxTextures);
    this.vfx.refreshTextures(vfxTextures);
    for (const r of this.chickenRigs) r.refreshTextures(coreTextures);
    for (const sp of this.playerBulletSprites) sp.texture = coreTextures.bolt_ion!;
    for (const sp of this.enemyBulletSprites) sp.texture = coreTextures.proj_egg!;
    for (const sp of this.pickupSprites) sp.texture = coreTextures.pickup_drumstick!;
    for (const g of this.playerBulletGlows) g.texture = vfxTextures.vfx_glow_soft!;
    for (const g of this.pickupGlows) g.texture = vfxTextures.vfx_glow_soft!;
    for (const m of this.missileSprites) m.texture = coreTextures.mega_missile!;
  }

  consumeEvents(events: readonly SimEvent[], worldW: number, worldH: number, shakeReq: number): void {
    if (shakeReq > 0) {
      this.shakeIntensity = Math.max(this.shakeIntensity, shakeReq);
    }

    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      switch (ev.type) {
        case 'enemy_hit':
          this.vfx.spawnHitSparks(ev.x, ev.y, ev.colorHex, ev.armored);
          break;
        case 'armor_crack':
          this.vfx.spawnExplosion(ev.x, ev.y, 0.55, 0x22e5ff);
          this.vfx.spawnFloatingText(ev.x, ev.y - 16, 'CRACK!', 0x9ef7ff, 0.8);
          break;
        case 'enemy_kill':
          this.vfx.spawnChickenPop(ev.x, ev.y, ev.featherTintHex, ev.isHazard);
          if (ev.score >= 300) {
            this.vfx.spawnFloatingText(ev.x, ev.y - 10, `+${ev.score}`, 0xffc72c, 0.82);
          }
          break;
        case 'pickup_collect':
          this.vfx.spawnPickupSparkle(ev.x, ev.y, ev.colorHex);
          if (ev.label !== '+1') {
            this.vfx.spawnFloatingText(ev.x, ev.y - 16, ev.label, ev.colorHex, 0.92);
          }
          break;
        case 'overdrive_trigger':
          this.vfx.spawnExplosion(ev.x, ev.y, 1.3, 0xffc72c);
          this.vfx.spawnFloatingText(ev.x, ev.y - 26, 'MAX OVERDRIVE!', 0xffc72c, 1.2);
          break;
        case 'overheat_start':
          this.vfx.spawnFloatingText(ev.x, ev.y - 26, 'OVERHEAT!', 0xff3b7f, 0.95);
          break;
        case 'combo_tier_up':
          this.vfx.spawnFloatingText(
            ev.x,
            ev.y - 24,
            ev.multiplier >= 8 ? 'x8 FEVER!' : `x${ev.multiplier} COMBO!`,
            ev.multiplier >= 8 ? 0xffc72c : 0x22e5ff,
            1.15,
          );
          break;
        case 'player_hit':
          this.vfx.spawnExplosion(ev.x, ev.y, ev.shieldAbsorbed ? 0.9 : 1.4, ev.shieldAbsorbed ? 0x22e5ff : 0xff3b7f);
          if (ev.shieldAbsorbed) {
            this.vfx.spawnFloatingText(ev.x, ev.y - 22, 'SHIELD BLOCK!', 0x22e5ff, 0.95);
          }
          break;
        case 'missile_detonate':
          this.vfx.spawnMegaMissileFlash(ev.x, ev.y, worldW, worldH);
          this.vfx.spawnFloatingText(ev.x, ev.y + 18, 'EGG-CRACKER!', 0xffc72c, 1.35);
          break;
        case 'emp_pulse':
          this.vfx.spawnEmpShockwave(ev.x, ev.y, worldW, worldH);
          break;
        case 'boss_part_break':
          this.vfx.spawnExplosion(ev.x, ev.y, 1.4, 0xffc72c);
          this.vfx.spawnFloatingText(ev.x, ev.y - 16, 'PART DESTROYED!', 0xffc72c, 1.05);
          break;
        case 'boss_phase':
          this.vfx.spawnExplosion(ev.x, ev.y, 1.6, 0xff3b7f);
          this.vfx.spawnFloatingText(ev.x, ev.y - 30, `PHASE ${ev.phase}!`, 0xff3b7f, 1.25);
          break;
        case 'boss_defeat':
          this.vfx.spawnMegaMissileFlash(ev.x, ev.y, worldW, worldH);
          this.vfx.spawnExplosion(ev.x - 42, ev.y + 18, 1.8, 0xffc72c);
          this.vfx.spawnExplosion(ev.x + 42, ev.y - 12, 1.8, 0xff3b7f);
          this.vfx.spawnFloatingText(ev.x, ev.y, `+${ev.score}`, 0xffc72c, 1.45);
          break;
        case 'wave_clear':
          this.vfx.spawnFloatingText(worldW * 0.5, worldH * 0.28, `WAVE CLEAR +${ev.bonus}`, 0x28f08e, 1.15);
          break;
      }
    }
  }

  sync(sim: GameSimulation, alpha: number, dt: number, reducedMotion: boolean): void {
    const state = sim.state;
    const arena = state.arena;

    // Update world transform + subtle camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.1) {
      if (!reducedMotion && this.shakeMultiplier > 0) {
        const mag = this.shakeIntensity * this.shakeMultiplier;
        shakeX = (Math.random() - 0.5) * 2 * mag;
        shakeY = (Math.random() - 0.5) * 2 * mag;
      }
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 42);
    } else {
      this.shakeIntensity = 0;
    }

    this.worldContainer.scale.set(arena.scaleToScreen);
    this.worldContainer.x = arena.offsetX + shakeX;
    this.worldContainer.y = arena.offsetY + shakeY;

    // Subtle corridor edge guides on ultrawide monitors
    this.corridorFrame.clear();
    if (arena.offsetX > 18) {
      this.corridorFrame
        .moveTo(0, 0)
        .lineTo(0, arena.worldHeight)
        .moveTo(arena.worldWidth, 0)
        .lineTo(arena.worldWidth, arena.worldHeight)
        .stroke({ width: 2, color: 0x3d4c96, alpha: 0.32 });
    }

    // Pulsing edge warning triangles before Cosmic Asteroids & Egg-Comets enter
    this.hazardWarningGfx.clear();
    if (state.hazardWarnings.length > 0) {
      const warnY = arena.playableTop + 16;
      for (const hw of state.hazardWarnings) {
        const pulse = 0.55 + Math.sin(hw.ttl * 34) * 0.45;
        const fillCol = hw.archetype === 'comet' ? 0xff3b7f : 0xffc72c;
        this.hazardWarningGfx
          .moveTo(hw.x, warnY + 14)
          .lineTo(hw.x - 13, warnY - 8)
          .lineTo(hw.x + 13, warnY - 8)
          .closePath()
          .fill({ color: fillCol, alpha: pulse * 0.92 })
          .stroke({ width: 2.5, color: 0x120e24, alpha: pulse });
        // Crisp exclamation tick inside triangle
        this.hazardWarningGfx
          .moveTo(hw.x, warnY - 4)
          .lineTo(hw.x, warnY + 4)
          .stroke({ width: 2.4, color: 0x120e24, alpha: pulse });
      }
    }

    // 1. Player Ship Rig + Chrono Hourglass Bullet-Time arena frame tint
    const player = state.players[0]!;
    this.chronoOverlay.clear();
    if (player.chronoTimer > 0) {
      const chronoAlpha =
        player.chronoTimer < 1.8
          ? (0.06 + Math.abs(Math.sin(state.runTime * 16)) * 0.08)
          : 0.09;
      this.chronoOverlay
        .rect(0, 0, arena.worldWidth, arena.worldHeight)
        .fill({ color: 0x22e5ff, alpha: chronoAlpha })
        .rect(3, 3, arena.worldWidth - 6, arena.worldHeight - 6)
        .stroke({ width: 6, color: 0x9ef7ff, alpha: chronoAlpha * 3.8 });
    }

    const px = lerp(player.prevX, player.x, alpha);
    const py = lerp(player.prevY, player.y, alpha);
    const prot = lerp(player.prevRot, player.rot, alpha);
    this.shipRig.sync(player, px, py, prot, state.comboMultiplier, dt);

    // Overheat steam puffs when barrel is glowing hot!
    if ((player.overheated || player.heat > 80) && player.active && player.respawnTimer <= 0) {
      this.steamAccum += dt;
      if (this.steamAccum >= 0.08) {
        this.steamAccum = 0;
        this.vfx.spawnOverheatSteam(px, py - 28);
      }
    }

    // 2. Articulated Enemies
    const eCount = sim.enemies.activeCount;
    if (eCount > this.chickenRigs.length) this.growChickenRigs(eCount + 16);
    for (let s = 0; s < eCount; s++) {
      const idx = sim.enemies.activeIndices[s]!;
      const e = sim.enemies.items[idx]!;
      const rig = this.chickenRigs[s]!;
      rig.sync(
        e,
        lerp(e.prevX, e.x, alpha),
        lerp(e.prevY, e.y, alpha),
        lerp(e.prevRot, e.rot, alpha),
      );
    }
    for (let s = eCount; s < this.chickenRigs.length; s++) {
      this.chickenRigs[s]!.hide();
    }

    // 3. Boss Rig + Beams + Phase 2/3 Damage Smoke & Sparks
    const boss = state.boss;
    const bx = lerp(boss.prevX, boss.x, alpha);
    const by = lerp(boss.prevY, boss.y, alpha);
    this.bossRig.sync(
      boss,
      bx,
      by,
      lerp(boss.prevRot, boss.rot, alpha),
      arena.worldHeight,
    );

    if (boss.active && (boss.phase >= 2 || boss.state === 'dying')) {
      this.bossDamageAccum += dt;
      const interval = boss.state === 'dying' ? 0.06 : boss.phase === 3 ? 0.085 : 0.17;
      if (this.bossDamageAccum >= interval) {
        this.bossDamageAccum = 0;
        const ox = bx + (Math.random() - 0.5) * boss.radius * 1.4;
        const oy = by + (Math.random() - 0.5) * boss.radius * 0.9;
        if (boss.state === 'dying') {
          this.vfx.spawnExplosion(ox, oy, 0.75, Math.random() > 0.5 ? 0xffc72c : 0xff3b7f);
        } else {
          this.vfx.spawnOverheatSteam(ox, oy);
          this.vfx.spawnHitSparks(ox, oy, boss.phase === 3 ? 0xff3b7f : 0xffc72c, true);
        }
      }
    } else {
      this.bossDamageAccum = 0;
    }

    // 4. Player Bullets + Zero-Overhead Additive Glow Halos
    const pbCount = sim.playerBullets.activeCount;
    if (pbCount > this.playerBulletSprites.length) this.growPlayerBullets(pbCount + 48);
    for (let s = 0; s < pbCount; s++) {
      const idx = sim.playerBullets.activeIndices[s]!;
      const b = sim.playerBullets.items[idx]!;
      const sp = this.playerBulletSprites[s]!;
      const gl = this.playerBulletGlows[s]!;
      const bx = lerp(b.prevX, b.x, alpha);
      const by = lerp(b.prevY, b.y, alpha);
      const brot = lerp(b.prevRot, b.rot, alpha);

      sp.visible = true;
      sp.texture = this.coreTextures[`bolt_${b.weaponId}`] ?? this.coreTextures.bolt_ion!;
      sp.x = bx;
      sp.y = by;
      sp.rotation = brot;
      sp.tint = b.colorHex === 0xff5722 ? 0xffaa77 : 0xffffff;

      gl.visible = true;
      gl.x = bx;
      gl.y = by;
      gl.tint = b.glowHex;
      gl.alpha = b.colorHex === 0xff5722 ? 0.68 : 0.52;
      gl.scale.set(b.colorHex === 0xff5722 ? 0.84 : 0.68, b.colorHex === 0xff5722 ? 1.15 : 0.95);
    }
    for (let s = pbCount; s < this.playerBulletSprites.length; s++) {
      this.playerBulletSprites[s]!.visible = false;
      this.playerBulletGlows[s]!.visible = false;
    }

    // 5. Enemy Projectiles
    const ebCount = sim.enemyBullets.activeCount;
    if (ebCount > this.enemyBulletSprites.length) this.growEnemyBullets(ebCount + 48);
    for (let s = 0; s < ebCount; s++) {
      const idx = sim.enemyBullets.activeIndices[s]!;
      const b = sim.enemyBullets.items[idx]!;
      const sp = this.enemyBulletSprites[s]!;
      sp.visible = true;
      sp.texture = this.coreTextures[enemyProjTextureKey(b.kind)]!;
      sp.x = lerp(b.prevX, b.x, alpha);
      sp.y = lerp(b.prevY, b.y, alpha);
      sp.rotation = lerp(b.prevRot, b.rot, alpha);
      sp.scale.set(b.kind === 'boss_beam_orb' ? 1.25 : 1.0);
    }
    for (let s = ebCount; s < this.enemyBulletSprites.length; s++) {
      this.enemyBulletSprites[s]!.visible = false;
    }

    // 6. Pickups + Additive Aura Halos
    const pkCount = sim.pickups.activeCount;
    if (pkCount > this.pickupSprites.length) this.growPickups(pkCount + 16);
    for (let s = 0; s < pkCount; s++) {
      const idx = sim.pickups.activeIndices[s]!;
      const pk = sim.pickups.items[idx]!;
      const sp = this.pickupSprites[s]!;
      const gl = this.pickupGlows[s]!;
      const x = lerp(pk.prevX, pk.x, alpha);
      const y = lerp(pk.prevY, pk.y, alpha);
      const rot = lerp(pk.prevRot, pk.rot, alpha);

      sp.visible = true;
      sp.texture = this.coreTextures[pickupTextureKey(pk.kind, pk.weaponId)]!;
      sp.x = x;
      sp.y = y;
      sp.rotation = rot;
      const bob = 1 + Math.sin(pk.age * 7) * 0.08;
      sp.scale.set(bob);

      gl.visible = true;
      gl.x = x;
      gl.y = y;
      gl.tint = pickupGlowColor(pk.kind, pk.weaponId);
      gl.alpha = 0.45 + Math.sin(pk.age * 8) * 0.15;
      gl.scale.set(
        pk.kind === 'drumstick' || pk.kind === 'golden_egg' ? 0.78 : 1.08,
      );
    }
    for (let s = pkCount; s < this.pickupSprites.length; s++) {
      this.pickupSprites[s]!.visible = false;
      this.pickupGlows[s]!.visible = false;
    }

    // 7. Active Mega-Missiles
    const mCount = state.activeMissiles.length;
    if (mCount > this.missileSprites.length) this.growMissiles(mCount + 2);
    for (let i = 0; i < mCount; i++) {
      const m = state.activeMissiles[i]!;
      const sp = this.missileSprites[i]!;
      sp.visible = true;
      sp.x = lerp(m.prevX, m.x, alpha);
      sp.y = lerp(m.prevY, m.y, alpha);
      const dx = m.targetX - m.startX;
      const dy = m.targetY - m.startY;
      sp.rotation = Math.atan2(dy, dx) + Math.PI * 0.5;
      sp.scale.set(1 + m.progress * 0.35);
    }
    for (let i = mCount; i < this.missileSprites.length; i++) {
      this.missileSprites[i]!.visible = false;
    }

    // 8. Batched Voltaic Lightning & Particles
    this.vfx.updateBounds(arena.worldWidth, arena.worldHeight);
    this.vfx.syncVoltaicArcs(state.voltaicArcs);
    this.vfx.update(dt);
  }

  resetVisuals(): void {
    this.vfx.clear();
    this.shakeIntensity = 0;
  }
}
