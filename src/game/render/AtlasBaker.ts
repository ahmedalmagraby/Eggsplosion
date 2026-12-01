import { CanvasSource, Rectangle, Texture, type TextureSource } from 'pixi.js';
import type { BossId } from '../config/bosses.ts';
import type { ChassisId } from '../config/hangar.ts';
import { WEAPONS, WEAPON_IDS } from '../config/weapons.ts';

const INK = '#120E24';

export interface AtlasBundle {
  textures: Record<string, Texture>;
  sources: TextureSource[];
  pageStats: { label: string; width: number; height: number }[];
  destroy: () => void;
}

interface DrawEntry {
  name: string;
  w: number;
  h: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

class ShelfAtlasBuilder {
  private readonly maxPageSize: number;
  private readonly scale: number;
  private readonly padding = 6;
  private readonly entries: DrawEntry[] = [];

  constructor(maxPageSize: number, scale = 2) {
    this.maxPageSize = maxPageSize;
    this.scale = scale;
  }

  add(name: string, logicalW: number, logicalH: number, draw: DrawEntry['draw']): void {
    this.entries.push({ name, w: logicalW, h: logicalH, draw });
  }

  bake(labelPrefix: string): AtlasBundle {
    const textures: Record<string, Texture> = {};
    const sources: TextureSource[] = [];
    const pageStats: { label: string; width: number; height: number }[] = [];

    // Sort tallest first for compact shelf packing
    const sorted = [...this.entries].sort((a, b) => b.h - a.h);
    const pad = this.padding;
    const sc = this.scale;
    const maxDim = this.maxPageSize;

    let idx = 0;
    let pageNum = 0;

    while (idx < sorted.length) {
      pageNum++;
      const placements: { entry: DrawEntry; x: number; y: number; pw: number; ph: number }[] = [];
      let curX = pad;
      let curY = pad;
      let rowH = 0;
      let maxUsedX = 64;
      let maxUsedY = 64;

      while (idx < sorted.length) {
        const entry = sorted[idx]!;
        const pw = Math.ceil(entry.w * sc);
        const ph = Math.ceil(entry.h * sc);

        if (curX + pw + pad > maxDim) {
          curX = pad;
          curY += rowH + pad;
          rowH = 0;
        }
        if (curY + ph + pad > maxDim) {
          if (placements.length === 0) {
            // Single oversized item safeguard
            placements.push({ entry, x: pad, y: pad, pw: Math.min(pw, maxDim - pad * 2), ph: Math.min(ph, maxDim - pad * 2) });
            maxUsedX = Math.max(maxUsedX, pad + pw + pad);
            maxUsedY = Math.max(maxUsedY, pad + ph + pad);
            idx++;
          }
          break;
        }

        placements.push({ entry, x: curX, y: curY, pw, ph });
        maxUsedX = Math.max(maxUsedX, curX + pw + pad);
        maxUsedY = Math.max(maxUsedY, curY + ph + pad);
        curX += pw + pad;
        if (ph > rowH) rowH = ph;
        idx++;
      }

      const canvasW = Math.min(maxDim, nextPow2(Math.max(128, maxUsedX)));
      const canvasH = Math.min(maxDim, nextPow2(Math.max(128, maxUsedY)));

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      for (const p of placements) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(sc, sc);
        p.entry.draw(ctx, p.entry.w, p.entry.h);
        ctx.restore();
      }

      const source = new CanvasSource({
        resource: canvas,
        resolution: sc,
        autoGenerateMipmaps: true,
        scaleMode: 'linear',
      });
      sources.push(source);

      for (const p of placements) {
        textures[p.entry.name] = new Texture({
          source,
          frame: new Rectangle(p.x / sc, p.y / sc, p.entry.w, p.entry.h),
        });
      }

      pageStats.push({ label: `${labelPrefix}_${pageNum}`, width: canvasW, height: canvasH });
    }

    return {
      textures,
      sources,
      pageStats,
      destroy: () => {
        for (const t of Object.values(textures)) {
          t.destroy(false);
        }
        for (const s of sources) {
          const res = s.resource as HTMLCanvasElement | undefined;
          s.destroy();
          if (res && 'width' in res) {
            res.width = 0;
            res.height = 0;
          }
        }
      },
    };
  }
}

function nextPow2(v: number): number {
  let n = 1;
  while (n < v) n <<= 1;
  return n;
}

/**
 * Reusable pure Canvas2D spacecraft drawing helper shared by BOTH AtlasBaker and HangarModal's
 * inline Canvas2D preview (avoids top-layer WebGL overlap and extra WebGL contexts).
 */
export function drawShipPreviewCanvas(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  chassisId: ChassisId,
  primaryCss: string,
  secondaryCss: string,
  cockpitCss: string,
  trailOuterCss: string,
  trailCoreCss: string,
  timeSec: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Animated thruster plumes
  const flicker = 0.88 + Math.sin(timeSec * 36) * 0.14;
  const engines = chassisId === 'brimstone' ? [-14, 0, 14] : [-10, 10];
  for (const ex of engines) {
    ctx.save();
    ctx.translate(ex, 22);
    const len = (chassisId === 'brimstone' ? 24 : 20) * flicker;
    const grad = ctx.createLinearGradient(0, 0, 0, len);
    grad.addColorStop(0, trailCoreCss);
    grad.addColorStop(0.55, trailOuterCss);
    grad.addColorStop(1, 'rgba(34,229,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-5.5, 0);
    ctx.quadraticCurveTo(0, len * 1.25, 5.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Wings
  const wingSpread = chassisId === 'valkyrie' ? 34 : chassisId === 'brimstone' ? 32 : 28;
  ctx.fillStyle = secondaryCss;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';

  for (const dir of [-1, 1]) {
    ctx.beginPath();
    if (chassisId === 'valkyrie') {
      // Swept-forward Valkyrie wings
      ctx.moveTo(dir * 8, -4);
      ctx.lineTo(dir * wingSpread, -12);
      ctx.lineTo(dir * (wingSpread - 4), 14);
      ctx.lineTo(dir * 10, 18);
    } else if (chassisId === 'brimstone') {
      // Heavy armored dual-sponson wings
      ctx.moveTo(dir * 10, -10);
      ctx.lineTo(dir * wingSpread, 2);
      ctx.lineTo(dir * wingSpread, 20);
      ctx.lineTo(dir * 11, 22);
    } else {
      // Sleek Interceptor delta wings
      ctx.moveTo(dir * 9, -6);
      ctx.lineTo(dir * wingSpread, 12);
      ctx.lineTo(dir * (wingSpread - 5), 21);
      ctx.lineTo(dir * 9, 17);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Main Fuselage
  ctx.fillStyle = primaryCss;
  ctx.beginPath();
  if (chassisId === 'brimstone') {
    ctx.moveTo(0, -30);
    ctx.lineTo(14, -14);
    ctx.lineTo(16, 20);
    ctx.lineTo(8, 25);
    ctx.lineTo(-8, 25);
    ctx.lineTo(-16, 20);
    ctx.lineTo(-14, -14);
  } else if (chassisId === 'valkyrie') {
    ctx.moveTo(0, -34);
    ctx.quadraticCurveTo(13, -10, 11, 20);
    ctx.lineTo(0, 24);
    ctx.lineTo(-11, 20);
    ctx.quadraticCurveTo(-13, -10, 0, -34);
  } else {
    ctx.moveTo(0, -32);
    ctx.quadraticCurveTo(14, -12, 13, 18);
    ctx.lineTo(6, 24);
    ctx.lineTo(-6, 24);
    ctx.lineTo(-13, 18);
    ctx.quadraticCurveTo(-14, -12, 0, -32);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cel highlight stripe on left hull
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(-4, -4, 3.5, 13, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Glossy Cockpit Canopy
  ctx.fillStyle = cockpitCss;
  ctx.beginPath();
  ctx.ellipse(0, -7, 6.2, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Canopy Specular Glint
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(-2.2, -11, 1.8, 4.2, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Nose blaster tip
  ctx.fillStyle = '#F7F9FF';
  ctx.fillRect(-2.5, -34, 5, 6);
  ctx.strokeRect(-2.5, -34, 5, 6);

  ctx.restore();
}

export function bakeCoreAtlas(maxTextureSize: number, isMobile: boolean): AtlasBundle {
  const cap = isMobile ? Math.min(2048, maxTextureSize) : Math.min(4096, maxTextureSize);
  const b = new ShelfAtlasBuilder(cap, 2);

  // --- CHICKEN MODULAR CEL-SHADED PARTS (Neutral white fills for GPU tint + #120E24 ink!) ---
  b.add('chicken_body_fill', 64, 68, (ctx) => {
    // Plump pear-shaped chicken body
    const g = ctx.createRadialGradient(26, 26, 4, 32, 36, 26);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.68, '#E6E9F5');
    g.addColorStop(1, '#B8C0D9');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(32, 38, 20, 21, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cute head puff
    ctx.beginPath();
    ctx.arc(32, 22, 14, 0, Math.PI * 2);
    ctx.fill();
    // Soft glossy top specular
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(26, 17, 6, 3.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('chicken_body_ink', 64, 68, (ctx) => {
    // Red comb on crown
    ctx.fillStyle = '#FF3B7F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(23, 12);
    ctx.quadraticCurveTo(25, 2, 30, 8);
    ctx.quadraticCurveTo(33, 1, 37, 9);
    ctx.quadraticCurveTo(42, 4, 41, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Outer cel contour
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(32, 38, 20, 21, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Belly shading arc
    ctx.fillStyle = 'rgba(18,14,36,0.12)';
    ctx.beginPath();
    ctx.ellipse(32, 46, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Independent Flapping Wing (left wing anchored near right side of tile)
  b.add('chicken_wing_fill', 34, 30, (ctx) => {
    const g = ctx.createLinearGradient(0, 4, 30, 26);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(1, '#C7CFE8');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(30, 14);
    ctx.quadraticCurveTo(16, 2, 4, 10);
    ctx.quadraticCurveTo(2, 18, 9, 23);
    ctx.quadraticCurveTo(18, 28, 30, 20);
    ctx.closePath();
    ctx.fill();
  });

  b.add('chicken_wing_ink', 34, 30, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(30, 14);
    ctx.quadraticCurveTo(16, 2, 4, 10);
    ctx.quadraticCurveTo(2, 18, 9, 23);
    ctx.quadraticCurveTo(18, 28, 30, 20);
    ctx.closePath();
    ctx.stroke();
    // Feather notch detail
    ctx.beginPath();
    ctx.moveTo(11, 16);
    ctx.lineTo(19, 16);
    ctx.stroke();
  });

  // Expressive Eye States
  const drawEyes = (mode: 'normal' | 'blink' | 'angry' | 'shock') => {
    b.add(`chicken_eyes_${mode}`, 36, 18, (ctx) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';

      if (mode === 'blink') {
        ctx.beginPath();
        ctx.moveTo(6, 9);
        ctx.quadraticCurveTo(11, 13, 15, 9);
        ctx.moveTo(21, 9);
        ctx.quadraticCurveTo(25, 13, 30, 9);
        ctx.stroke();
        return;
      }

      for (const ex of [11, 25]) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.ellipse(ex, 9, mode === 'shock' ? 6 : 5, mode === 'shock' ? 6.5 : 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex, 9.5, mode === 'shock' ? 2.1 : 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 1.2, 8, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }

      if (mode === 'angry') {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(5, 3);
        ctx.lineTo(16, 7);
        ctx.moveTo(31, 3);
        ctx.lineTo(20, 7);
        ctx.stroke();
      }
    });
  };
  drawEyes('normal');
  drawEyes('blink');
  drawEyes('angry');
  drawEyes('shock');

  // Beak & Dangling Feet
  b.add('chicken_beak', 22, 18, (ctx) => {
    ctx.fillStyle = '#FF9F1C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(11, 3);
    ctx.lineTo(18, 9);
    ctx.lineTo(11, 15);
    ctx.lineTo(4, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  b.add('chicken_feet', 36, 16, (ctx) => {
    ctx.strokeStyle = '#FF8C1A';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    for (const fx of [11, 25]) {
      ctx.beginPath();
      ctx.moveTo(fx, 2);
      ctx.lineTo(fx, 11);
      ctx.moveTo(fx, 10);
      ctx.lineTo(fx - 5, 13);
      ctx.moveTo(fx, 10);
      ctx.lineTo(fx + 5, 13);
      ctx.stroke();
    }
  });

  // Archetype Gear Overlays
  b.add('gear_helmet', 56, 52, (ctx) => {
    ctx.fillStyle = 'rgba(130, 238, 255, 0.24)';
    ctx.strokeStyle = '#9EF7FF';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(28, 26, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(28, 26, 23.5, 0, Math.PI * 2);
    ctx.stroke();

    // Specular visor highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(28, 26, 16.5, -2.5, -1.65);
    ctx.stroke();
  });

  b.add('gear_goggles', 48, 26, (ctx) => {
    ctx.fillStyle = '#573628';
    ctx.fillRect(3, 10, 42, 6);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    for (const gx of [15, 33]) {
      ctx.fillStyle = '#FFC72C';
      ctx.beginPath();
      ctx.arc(gx, 13, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#22E5FF';
      ctx.beginPath();
      ctx.arc(gx, 13, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(gx - 2, 11, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  for (let stage = 0; stage <= 2; stage++) {
    b.add(`gear_armor_${stage}`, 64, 68, (ctx) => {
      // Steel chest harness + visor helmet
      ctx.fillStyle = stage === 2 ? '#6E7A96' : '#A4B5D6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';

      // Helmet dome
      ctx.beginPath();
      ctx.arc(32, 20, 17, Math.PI, 0);
      ctx.lineTo(49, 25);
      ctx.lineTo(15, 25);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Chestplate
      ctx.beginPath();
      ctx.roundRect(15, 35, 34, 21, 8);
      ctx.fill();
      ctx.stroke();

      // Core LED
      ctx.fillStyle = stage === 2 ? '#FF3B7F' : '#22E5FF';
      ctx.beginPath();
      ctx.arc(32, 45, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Progressive comic cracks
      if (stage >= 1) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(21, 36);
        ctx.lineTo(26, 43);
        ctx.lineTo(22, 50);
        ctx.stroke();
      }
      if (stage >= 2) {
        ctx.beginPath();
        ctx.moveTo(43, 37);
        ctx.lineTo(37, 45);
        ctx.lineTo(44, 52);
        ctx.moveTo(26, 12);
        ctx.lineTo(34, 21);
        ctx.stroke();
      }
    });
  }

  b.add('gear_ufo', 84, 56, (ctx) => {
    // Glass upper dome
    ctx.fillStyle = 'rgba(34, 229, 255, 0.28)';
    ctx.strokeStyle = '#9EF7FF';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(42, 26, 22, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Metallic saucer rim
    const g = ctx.createLinearGradient(6, 22, 78, 44);
    g.addColorStop(0, '#B46BFF');
    g.addColorStop(0.5, '#6C3CE8');
    g.addColorStop(1, '#311B6E');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(42, 32, 36, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing UFO rim lights
    for (const lx of [16, 29, 42, 55, 68]) {
      ctx.fillStyle = '#FFC72C';
      ctx.beginPath();
      ctx.arc(lx, 33, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  b.add('gear_cryo', 52, 26, (ctx) => {
    ctx.fillStyle = '#9EF7FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 22);
    ctx.lineTo(15, 6);
    ctx.lineTo(21, 16);
    ctx.lineTo(26, 2);
    ctx.lineTo(31, 16);
    ctx.lineTo(37, 6);
    ctx.lineTo(42, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Distinct Toxic Egg-Bomber Hazmat Visor + Bubbling Twin Canisters
  b.add('gear_toxic', 62, 54, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';

    // Twin side bio-canisters
    for (const cx of [10, 52]) {
      ctx.fillStyle = '#2B365E';
      ctx.beginPath();
      ctx.roundRect(cx - 5, 18, 10, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7EFF66';
      ctx.beginPath();
      ctx.roundRect(cx - 3, 24, 6, 13, 2);
      ctx.fill();
    }

    // Lime-tinted hazmat bubble visor
    ctx.fillStyle = 'rgba(126, 255, 102, 0.24)';
    ctx.strokeStyle = '#7EFF66';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(31, 24, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(31, 24, 21.5, 0, Math.PI * 2);
    ctx.stroke();

    // Hazmat warning collar stripe
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.roundRect(17, 40, 28, 7, 3);
    ctx.fill();
    ctx.stroke();
  });

  // Asteroids & Comets
  b.add('hazard_asteroid', 68, 68, (ctx) => {
    const g = ctx.createRadialGradient(26, 24, 4, 34, 34, 30);
    g.addColorStop(0, '#B4A4BF');
    g.addColorStop(0.65, '#7A6B88');
    g.addColorStop(1, '#4C4159');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(34, 6);
    ctx.lineTo(54, 15);
    ctx.lineTo(62, 35);
    ctx.lineTo(50, 56);
    ctx.lineTo(26, 61);
    ctx.lineTo(9, 46);
    ctx.lineTo(11, 21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Craters
    ctx.fillStyle = 'rgba(18,14,36,0.28)';
    ctx.beginPath();
    ctx.arc(25, 28, 7, 0, Math.PI * 2);
    ctx.arc(44, 39, 5.5, 0, Math.PI * 2);
    ctx.arc(32, 47, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('hazard_comet', 64, 72, (ctx) => {
    // Flame tail glow
    const fg = ctx.createLinearGradient(32, 4, 32, 54);
    fg.addColorStop(0, 'rgba(255,199,44,0)');
    fg.addColorStop(0.5, '#FF6B1A');
    fg.addColorStop(1, '#FF3B7F');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(14, 42);
    ctx.quadraticCurveTo(32, -4, 50, 42);
    ctx.closePath();
    ctx.fill();

    // Molten cosmic egg core
    const g = ctx.createRadialGradient(28, 42, 4, 32, 46, 20);
    g.addColorStop(0, '#FFF0A8');
    g.addColorStop(0.55, '#FF7B2E');
    g.addColorStop(1, '#9E2335');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(32, 46, 17, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // --- MODULAR PLAYER SHIP PARTS (3 Chassis, GPU-tintable!) ---
  const chassisIds: readonly ChassisId[] = ['interceptor', 'valkyrie', 'brimstone'];
  for (const cid of chassisIds) {
    b.add(`ship_${cid}_body_fill`, 46, 72, (ctx) => {
      const g = ctx.createLinearGradient(10, 4, 36, 66);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.7, '#DCE4F8');
      g.addColorStop(1, '#A9B6DB');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (cid === 'brimstone') {
        ctx.moveTo(23, 6);
        ctx.lineTo(37, 22);
        ctx.lineTo(39, 56);
        ctx.lineTo(31, 61);
        ctx.lineTo(15, 61);
        ctx.lineTo(7, 56);
        ctx.lineTo(9, 22);
      } else if (cid === 'valkyrie') {
        ctx.moveTo(23, 2);
        ctx.quadraticCurveTo(36, 26, 34, 56);
        ctx.lineTo(23, 60);
        ctx.lineTo(12, 56);
        ctx.quadraticCurveTo(10, 26, 23, 2);
      } else {
        ctx.moveTo(23, 4);
        ctx.quadraticCurveTo(37, 24, 36, 54);
        ctx.lineTo(29, 60);
        ctx.lineTo(17, 60);
        ctx.lineTo(10, 54);
        ctx.quadraticCurveTo(9, 24, 23, 4);
      }
      ctx.closePath();
      ctx.fill();
    });

    b.add(`ship_${cid}_body_ink`, 46, 72, (ctx) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (cid === 'brimstone') {
        ctx.moveTo(23, 6);
        ctx.lineTo(37, 22);
        ctx.lineTo(39, 56);
        ctx.lineTo(31, 61);
        ctx.lineTo(15, 61);
        ctx.lineTo(7, 56);
        ctx.lineTo(9, 22);
      } else if (cid === 'valkyrie') {
        ctx.moveTo(23, 2);
        ctx.quadraticCurveTo(36, 26, 34, 56);
        ctx.lineTo(23, 60);
        ctx.lineTo(12, 56);
        ctx.quadraticCurveTo(10, 26, 23, 2);
      } else {
        ctx.moveTo(23, 4);
        ctx.quadraticCurveTo(37, 24, 36, 54);
        ctx.lineTo(29, 60);
        ctx.lineTo(17, 60);
        ctx.lineTo(10, 54);
        ctx.quadraticCurveTo(9, 24, 23, 4);
      }
      ctx.closePath();
      ctx.stroke();

      // Specular highlight & nose barrel
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.ellipse(19, 30, 3, 12, -0.1, 0, Math.PI * 2);
      ctx.fill();
    });

    // Left wing (mirror scaleX = -1 for right wing!)
    b.add(`ship_${cid}_wing_fill`, 34, 42, (ctx) => {
      const g = ctx.createLinearGradient(2, 6, 32, 36);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(1, '#B8C4E4');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (cid === 'valkyrie') {
        ctx.moveTo(31, 14);
        ctx.lineTo(4, 5);
        ctx.lineTo(8, 32);
        ctx.lineTo(31, 36);
      } else if (cid === 'brimstone') {
        ctx.moveTo(31, 6);
        ctx.lineTo(4, 18);
        ctx.lineTo(4, 36);
        ctx.lineTo(31, 38);
      } else {
        ctx.moveTo(31, 10);
        ctx.lineTo(5, 28);
        ctx.lineTo(10, 37);
        ctx.lineTo(31, 33);
      }
      ctx.closePath();
      ctx.fill();
    });

    b.add(`ship_${cid}_wing_ink`, 34, 42, (ctx) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (cid === 'valkyrie') {
        ctx.moveTo(31, 14);
        ctx.lineTo(4, 5);
        ctx.lineTo(8, 32);
        ctx.lineTo(31, 36);
      } else if (cid === 'brimstone') {
        ctx.moveTo(31, 6);
        ctx.lineTo(4, 18);
        ctx.lineTo(4, 36);
        ctx.lineTo(31, 38);
      } else {
        ctx.moveTo(31, 10);
        ctx.lineTo(5, 28);
        ctx.lineTo(10, 37);
        ctx.lineTo(31, 33);
      }
      ctx.closePath();
      ctx.stroke();
    });
  }

  b.add('ship_cockpit_fill', 20, 28, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(10, 14, 6.2, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('ship_cockpit_ink', 20, 28, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(10, 14, 6.2, 10.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(7.5, 10, 1.9, 4.4, -0.22, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('ship_weapon_pod', 14, 22, (ctx) => {
    ctx.fillStyle = '#F7F9FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(3, 3, 8, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFC72C';
    ctx.fillRect(5, 4, 4, 4);
  });

  b.add('ship_shield_bubble', 96, 96, (ctx) => {
    const g = ctx.createRadialGradient(48, 48, 22, 48, 48, 44);
    g.addColorStop(0, 'rgba(34,229,255,0.03)');
    g.addColorStop(0.76, 'rgba(34,229,255,0.18)');
    g.addColorStop(0.94, 'rgba(158,247,255,0.75)');
    g.addColorStop(1, 'rgba(34,229,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(48, 48, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(48, 48, 39, -2.4, -1.4);
    ctx.stroke();
  });

  // --- PLAYER & ENEMY PROJECTILES ---
  b.add('bolt_ion', 18, 36, (ctx) => {
    ctx.fillStyle = '#FF4655';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(4, 3, 10, 30, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF5F5';
    ctx.beginPath();
    ctx.roundRect(6.5, 6, 5, 22, 2.5);
    ctx.fill();
  });

  b.add('bolt_neutron', 20, 24, (ctx) => {
    ctx.fillStyle = '#28F08E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(10, 12, 7, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EFFFF6';
    ctx.beginPath();
    ctx.ellipse(10, 10, 3.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('bolt_hyper', 22, 42, (ctx) => {
    ctx.fillStyle = '#9B5CFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(11, 2);
    ctx.lineTo(19, 16);
    ctx.lineTo(15, 39);
    ctx.lineTo(7, 39);
    ctx.lineTo(3, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F7ECFF';
    ctx.beginPath();
    ctx.moveTo(11, 6);
    ctx.lineTo(14.5, 17);
    ctx.lineTo(12.5, 34);
    ctx.lineTo(9.5, 34);
    ctx.lineTo(7.5, 17);
    ctx.closePath();
    ctx.fill();
  });

  b.add('bolt_vulcan', 14, 30, (ctx) => {
    ctx.fillStyle = '#FF9F1C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(3, 2, 8, 26, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF8CC';
    ctx.fillRect(5.5, 5, 3, 18);
  });

  b.add('mega_missile', 28, 52, (ctx) => {
    // Fins
    ctx.fillStyle = '#FF3B7F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(7, 30);
    ctx.lineTo(2, 46);
    ctx.lineTo(11, 42);
    ctx.moveTo(21, 30);
    ctx.lineTo(26, 46);
    ctx.lineTo(17, 42);
    ctx.fill();
    ctx.stroke();

    // Warhead body
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.moveTo(14, 4);
    ctx.quadraticCurveTo(22, 16, 20, 42);
    ctx.lineTo(8, 42);
    ctx.quadraticCurveTo(6, 16, 14, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Red nose cone
    ctx.fillStyle = '#FF3B7F';
    ctx.beginPath();
    ctx.moveTo(14, 4);
    ctx.quadraticCurveTo(19, 10, 19, 16);
    ctx.lineTo(9, 16);
    ctx.quadraticCurveTo(9, 10, 14, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Enemy Projectiles
  b.add('proj_egg', 22, 28, (ctx) => {
    const g = ctx.createRadialGradient(8, 10, 2, 11, 14, 12);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.75, '#F5F0E1');
    g.addColorStop(1, '#D1C7B0');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(11, 15, 7.5, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  b.add('proj_toxic_egg', 24, 30, (ctx) => {
    ctx.fillStyle = '#52EB67';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(12, 16, 8.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D7FF80';
    ctx.beginPath();
    ctx.arc(9, 12, 2.5, 0, Math.PI * 2);
    ctx.arc(15, 19, 2, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('proj_toxic_splat', 18, 18, (ctx) => {
    ctx.fillStyle = '#7EFF66';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(9, 9, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  b.add('proj_cryo_icicle', 18, 32, (ctx) => {
    ctx.fillStyle = '#45D8FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(9, 29);
    ctx.lineTo(15, 10);
    ctx.lineTo(9, 3);
    ctx.lineTo(3, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(9, 24);
    ctx.lineTo(11.5, 11);
    ctx.lineTo(9, 6);
    ctx.closePath();
    ctx.fill();
  });

  b.add('proj_plasma_orb', 24, 24, (ctx) => {
    ctx.fillStyle = '#FF3B7F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(12, 12, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF0F5';
    ctx.beginPath();
    ctx.arc(10, 10, 3.8, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('proj_feather_knife', 18, 32, (ctx) => {
    ctx.fillStyle = '#FFC72C';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(9, 29);
    ctx.quadraticCurveTo(16, 15, 9, 3);
    ctx.quadraticCurveTo(2, 15, 9, 29);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  b.add('proj_homing_rocket', 22, 34, (ctx) => {
    ctx.fillStyle = '#FF5A26';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(11, 31);
    ctx.lineTo(17, 14);
    ctx.lineTo(15, 4);
    ctx.lineTo(7, 4);
    ctx.lineTo(5, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF0A8';
    ctx.beginPath();
    ctx.arc(11, 14, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // --- COLORBLIND-SAFE WEAPON GIFTS (5 Colors + Bold Emblems I/N/P/V/S) ---
  for (const wid of WEAPON_IDS) {
    const wCfg = WEAPONS[wid];
    b.add(`pickup_gift_${wid}`, 38, 40, (ctx) => {
      // Glowing gift crate
      ctx.fillStyle = wCfg.cssColor;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.roundRect(5, 10, 28, 25, 6);
      ctx.fill();
      ctx.stroke();

      // Ribbon bands
      ctx.fillStyle = '#F7F9FF';
      ctx.fillRect(16, 10, 6, 25);
      ctx.fillRect(5, 19, 28, 6);

      // Cute bow top
      ctx.fillStyle = '#FFC72C';
      ctx.beginPath();
      ctx.ellipse(14, 8, 6, 4, -0.35, 0, Math.PI * 2);
      ctx.ellipse(24, 8, 6, 4, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Center high-contrast colorblind emblem badge
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(19, 22, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wCfg.emblem, 19, 22.8);
    });
  }

  // Drumstick, Roast Chicken, Golden Egg, Shield, Extra Life
  b.add('pickup_drumstick', 34, 34, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    // Bone handle
    ctx.fillStyle = '#FFF8EB';
    ctx.beginPath();
    ctx.roundRect(18, 17, 11, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(29, 18, 3.2, 0, Math.PI * 2);
    ctx.arc(28, 22.5, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Crispy golden meat
    ctx.fillStyle = '#D97224';
    ctx.beginPath();
    ctx.ellipse(13, 14, 10, 8, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFA94D';
    ctx.beginPath();
    ctx.ellipse(10, 11, 4.5, 2.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('pickup_roast', 46, 38, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    // Silver platter rim
    ctx.fillStyle = '#DCE4F8';
    ctx.beginPath();
    ctx.ellipse(23, 29, 20, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Golden roast chicken
    ctx.fillStyle = '#D96B1A';
    ctx.beginPath();
    ctx.ellipse(23, 20, 15, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Glossy glaze highlight
    ctx.fillStyle = '#FFB84D';
    ctx.beginPath();
    ctx.ellipse(19, 15, 7, 3.5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    // Cute bone tips
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(36, 15, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  b.add('pickup_golden_egg', 30, 36, (ctx) => {
    const g = ctx.createRadialGradient(11, 13, 2, 15, 19, 14);
    g.addColorStop(0, '#FFF8CC');
    g.addColorStop(0.5, '#FFC72C');
    g.addColorStop(1, '#CC7A00');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(15, 19, 10.5, 13.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(11, 13, 2.6, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('pickup_shield', 34, 34, (ctx) => {
    ctx.fillStyle = '#22E5FF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(17, 4);
    ctx.lineTo(29, 9);
    ctx.lineTo(27, 21);
    ctx.quadraticCurveTo(17, 31, 17, 31);
    ctx.quadraticCurveTo(7, 21, 7, 21);
    ctx.lineTo(5, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E6FBFF';
    ctx.beginPath();
    ctx.arc(17, 15, 5, 0, Math.PI * 2);
    ctx.fill();
  });

  b.add('pickup_life', 34, 34, (ctx) => {
    const g = ctx.createRadialGradient(13, 12, 2, 17, 17, 15);
    g.addColorStop(0, '#9EFFC6');
    g.addColorStop(0.55, '#28F08E');
    g.addColorStop(1, '#12A861');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(17, 29);
    ctx.bezierCurveTo(4, 20, 4, 9, 11, 7);
    ctx.bezierCurveTo(15, 6, 17, 10, 17, 11);
    ctx.bezierCurveTo(17, 10, 19, 6, 23, 7);
    ctx.bezierCurveTo(30, 9, 30, 20, 17, 29);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Crisp white "+1" cross shine inside heart
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(15.5, 13.5, 3, 9);
    ctx.fillRect(12.5, 16.5, 9, 3);
  });

  // Wingman Drones powerup badge
  b.add('pickup_wingman', 36, 36, (ctx) => {
    ctx.fillStyle = '#1B2559';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(18, 18, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Twin mini cyan drones flanking center chevron
    ctx.fillStyle = '#22E5FF';
    for (const dx of [10.5, 25.5]) {
      ctx.beginPath();
      ctx.moveTo(dx, 9);
      ctx.lineTo(dx + 4.5, 22);
      ctx.lineTo(dx, 19.5);
      ctx.lineTo(dx - 4.5, 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.arc(18, 18, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Spicy Hot-Sauce (2x Damage) bottle
  b.add('pickup_hot_sauce', 34, 38, (ctx) => {
    // Bottle neck & green cap
    ctx.fillStyle = '#28F08E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(13, 3, 8, 6, 2);
    ctx.fill();
    ctx.stroke();

    // Bottle glass body
    const g = ctx.createLinearGradient(9, 10, 25, 34);
    g.addColorStop(0, '#FF7A29');
    g.addColorStop(0.45, '#FF2E4D');
    g.addColorStop(1, '#B31237');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(14, 9);
    ctx.lineTo(20, 9);
    ctx.lineTo(22, 14);
    ctx.quadraticCurveTo(26, 17, 25, 28);
    ctx.quadraticCurveTo(25, 34, 17, 34);
    ctx.quadraticCurveTo(9, 34, 9, 28);
    ctx.quadraticCurveTo(8, 17, 12, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden flame label
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.moveTo(17, 17);
    ctx.quadraticCurveTo(22, 22, 20, 27);
    ctx.quadraticCurveTo(17, 30, 14, 27);
    ctx.quadraticCurveTo(12, 22, 17, 17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gloss shine
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(11.5, 17, 2.2, 10);
  });

  // Chrono Hourglass (Bullet-Time Slow-Mo)
  b.add('pickup_chrono', 36, 36, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    // Glass bulbs
    ctx.fillStyle = '#9EF7FF';
    ctx.beginPath();
    ctx.moveTo(10, 7);
    ctx.lineTo(26, 7);
    ctx.lineTo(20, 18);
    ctx.lineTo(26, 29);
    ctx.lineTo(10, 29);
    ctx.lineTo(16, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing golden sand in lower & upper bulb
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.moveTo(13, 28);
    ctx.lineTo(23, 28);
    ctx.lineTo(18, 21);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(13.5, 10);
    ctx.lineTo(22.5, 10);
    ctx.lineTo(18, 15.5);
    ctx.closePath();
    ctx.fill();

    // Top & bottom golden caps
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.roundRect(7, 4, 22, 4.5, 2);
    ctx.roundRect(7, 27.5, 22, 4.5, 2);
    ctx.fill();
    ctx.stroke();
  });

  // Super Magnet (Arena Loot Vacuum)
  b.add('pickup_magnet', 36, 36, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';

    // Horseshoe U-shape red body
    ctx.fillStyle = '#FF3B7F';
    ctx.beginPath();
    ctx.moveTo(8, 8);
    ctx.lineTo(14.5, 8);
    ctx.lineTo(14.5, 20);
    ctx.arc(18, 20, 3.5, Math.PI, 0, true);
    ctx.lineTo(21.5, 8);
    ctx.lineTo(28, 8);
    ctx.lineTo(28, 20);
    ctx.arc(18, 20, 10, 0, Math.PI, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Silver pole tips
    ctx.fillStyle = '#E6F2FF';
    ctx.fillRect(8.5, 8, 5.5, 6);
    ctx.fillRect(22, 8, 5.5, 6);
    ctx.strokeRect(8.5, 8, 5.5, 6);
    ctx.strokeRect(22, 8, 5.5, 6);

    // Electric cyan arc between poles
    ctx.strokeStyle = '#22E5FF';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(13, 5.5);
    ctx.lineTo(18, 3);
    ctx.lineTo(23, 5.5);
    ctx.stroke();
  });

  // EMP Pulse Orb (Instant Egg Clear + Stun)
  b.add('pickup_emp', 36, 36, (ctx) => {
    const g = ctx.createRadialGradient(15, 14, 2, 18, 18, 15);
    g.addColorStop(0, '#E8D9FF');
    g.addColorStop(0.5, '#9B5CFF');
    g.addColorStop(1, '#4C1D95');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(18, 18, 14.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp jagged lightning bolt
    ctx.fillStyle = '#22E5FF';
    ctx.beginPath();
    ctx.moveTo(20, 6.5);
    ctx.lineTo(11, 19);
    ctx.lineTo(17.5, 19);
    ctx.lineTo(15.5, 29.5);
    ctx.lineTo(25, 16.5);
    ctx.lineTo(18.5, 16.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Fever Star (Combo Freeze + 2x Score + Bonus Eggs)
  b.add('pickup_fever_star', 38, 38, (ctx) => {
    const g = ctx.createRadialGradient(16, 15, 2, 19, 19, 16);
    g.addColorStop(0, '#FFF8CC');
    g.addColorStop(0.55, '#FFC72C');
    g.addColorStop(1, '#F97316');
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 16 : 7.5;
      const px = 19 + Math.cos(ang) * r;
      const py = 19 + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glossy center highlight
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(16.5, 15.5, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  // Flanking Wingman Drone miniature turret rendered alongside player ship
  b.add('ship_wingman_drone', 28, 30, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    // Swept mini wings
    ctx.fillStyle = '#22E5FF';
    ctx.beginPath();
    ctx.moveTo(14, 3);
    ctx.lineTo(25, 22);
    ctx.lineTo(19, 25);
    ctx.lineTo(14, 20);
    ctx.lineTo(9, 25);
    ctx.lineTo(3, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Core pod + golden eye
    ctx.fillStyle = '#E6FBFF';
    ctx.beginPath();
    ctx.ellipse(14, 14, 4.2, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFC72C';
    ctx.beginPath();
    ctx.arc(14, 12, 2.2, 0, Math.PI * 2);
    ctx.fill();
  });

  return b.bake('core');
}

export function bakeVfxAtlas(maxTextureSize: number): AtlasBundle {
  const cap = Math.min(1024, maxTextureSize);
  const b = new ShelfAtlasBuilder(cap, 2);

  // Pre-baked soft radial glow halo (ZERO-overhead mobile additive bloom!)
  b.add('vfx_glow_soft', 64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });

  // Expanding shockwave ring
  b.add('vfx_ring', 96, 96, (ctx) => {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(48, 48, 40, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(48, 48, 40, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Fluttering comic poultry feather (tinted per chicken!)
  b.add('vfx_feather', 24, 14, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(2, 7);
    ctx.quadraticCurveTo(11, 1, 22, 6);
    ctx.quadraticCurveTo(14, 13, 2, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Eggshell chunk
  b.add('vfx_shell', 16, 16, (ctx) => {
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(3, 4);
    ctx.lineTo(13, 3);
    ctx.lineTo(11, 13);
    ctx.lineTo(4, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Elongated plasma spark
  b.add('vfx_spark', 28, 12, (ctx) => {
    const g = ctx.createRadialGradient(14, 6, 1, 14, 6, 13);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(14, 6, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Soft cel smoke puff
  b.add('vfx_smoke', 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(14, 14, 2, 16, 16, 14);
    g.addColorStop(0, 'rgba(247,249,255,0.92)');
    g.addColorStop(0.75, 'rgba(180,192,224,0.55)');
    g.addColorStop(1, 'rgba(180,192,224,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(16, 16, 14, 0, Math.PI * 2);
    ctx.fill();
  });

  // Batched jagged electric bolt segment for Voltaic Fryer
  b.add('vfx_lightning_seg', 96, 28, (ctx) => {
    // Outer soft glow
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 14);
    ctx.lineTo(24, 7);
    ctx.lineTo(44, 20);
    ctx.lineTo(66, 8);
    ctx.lineTo(80, 18);
    ctx.lineTo(92, 14);
    ctx.stroke();

    // Crisp hot white core
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.2;
    ctx.stroke();
  });

  // 4-point star flare (strictly for pickup sparkles & explosions)
  b.add('vfx_star', 32, 32, (ctx) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(16, 2);
    ctx.quadraticCurveTo(17, 15, 30, 16);
    ctx.quadraticCurveTo(17, 17, 16, 30);
    ctx.quadraticCurveTo(15, 17, 2, 16);
    ctx.quadraticCurveTo(15, 15, 16, 2);
    ctx.closePath();
    ctx.fill();
  });

  // Soft pinpoint circular star dot for calm, readable space starfield
  b.add('vfx_star_dot', 14, 14, (ctx) => {
    const g = ctx.createRadialGradient(7, 7, 0.4, 7, 7, 6.2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.42, 'rgba(255,255,255,0.68)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 14, 14);
  });

  // Thruster teardrop
  b.add('vfx_thruster', 24, 48, (ctx) => {
    const g = ctx.createLinearGradient(12, 4, 12, 46);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(4, 6);
    ctx.quadraticCurveTo(12, 48, 20, 6);
    ctx.quadraticCurveTo(12, 0, 4, 6);
    ctx.closePath();
    ctx.fill();
  });

  return b.bake('vfx');
}

/**
 * Lazily bakes a dedicated <= 1024x1024 texture atlas for the active Star System's Boss
 * so all 5 mega-bosses never sit in mobile GPU VRAM simultaneously.
 */
export function bakeBossAtlas(bossId: BossId, maxTextureSize: number): AtlasBundle {
  const cap = Math.min(1024, maxTextureSize);
  const b = new ShelfAtlasBuilder(cap, 2);

  // Boss wing (mirrored left/right)
  b.add('boss_wing', 84, 72, (ctx) => {
    const colors: Record<BossId, [string, string]> = {
      mother_clucker: ['#FF6B78', '#D93B4E'],
      yolk_cruiser: ['#3B65B8', '#1F3A73'],
      cyber_rooster: ['#6B7694', '#3D455E'],
      great_eggsplosion: ['#E06BFF', '#7E24C7'],
      emperor_henperor: ['#FFC72C', '#D97214'],
    };
    const [c1, c2] = colors[bossId];
    const g = ctx.createLinearGradient(0, 8, 80, 64);
    g.addColorStop(0, c1);
    g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(78, 30);
    ctx.quadraticCurveTo(42, 2, 8, 18);
    ctx.quadraticCurveTo(4, 42, 24, 56);
    ctx.quadraticCurveTo(50, 64, 78, 48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Trim accent
    ctx.strokeStyle = '#FFC72C';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(22, 28);
    ctx.lineTo(62, 34);
    ctx.stroke();
  });

  // Destructible Sub-Component / Turret / Shell Plate
  b.add('boss_part', 64, 64, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    if (bossId === 'great_eggsplosion') {
      // Curved cosmic eggshell shield plate
      ctx.fillStyle = '#F7F9FF';
      ctx.beginPath();
      ctx.ellipse(32, 32, 24, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#22E5FF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(32, 32, 16, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Heavy Boss Weapon Pod / Claw / Turret
      ctx.fillStyle = bossId === 'yolk_cruiser' ? '#38D6FF' : bossId === 'cyber_rooster' ? '#FF5A26' : '#FFC72C';
      ctx.beginPath();
      ctx.roundRect(10, 10, 44, 42, 12);
      ctx.fill();
      ctx.stroke();
      // Muzzle ring
      ctx.fillStyle = '#161B42';
      ctx.beginPath();
      ctx.arc(32, 46, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FF3B7F';
      ctx.beginPath();
      ctx.arc(32, 46, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Boss Main Body Assembly (172×172 crisp cel art!)
  b.add('boss_core', 172, 172, (ctx) => {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';

    if (bossId === 'great_eggsplosion') {
      // Colossal Cosmic Egg Relic with glowing plasma core runes!
      const g = ctx.createRadialGradient(70, 62, 10, 86, 86, 72);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.5, '#E4C2FF');
      g.addColorStop(1, '#7A2CC9');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(86, 88, 60, 72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing energy fracture & furious phoenix eyes peeking out
      ctx.strokeStyle = '#22E5FF';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(34, 84);
      ctx.lineTo(58, 74);
      ctx.lineTo(86, 92);
      ctx.lineTo(116, 74);
      ctx.lineTo(138, 84);
      ctx.stroke();

      ctx.fillStyle = '#FFC72C';
      ctx.beginPath();
      ctx.ellipse(68, 72, 10, 7, 0.2, 0, Math.PI * 2);
      ctx.ellipse(104, 72, 10, 7, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.stroke();
      return;
    }

    // Heroic / Comical Mega-Fowl / Dreadnought Silhouette for Bosses 1, 2, 3, 5
    const bodyGrad = ctx.createRadialGradient(70, 66, 12, 86, 92, 70);
    if (bossId === 'mother_clucker') {
      bodyGrad.addColorStop(0, '#FF8F99');
      bodyGrad.addColorStop(0.65, '#FF4655');
      bodyGrad.addColorStop(1, '#A61C34');
    } else if (bossId === 'yolk_cruiser') {
      bodyGrad.addColorStop(0, '#7CEBFF');
      bodyGrad.addColorStop(0.6, '#277BC0');
      bodyGrad.addColorStop(1, '#142759');
    } else if (bossId === 'cyber_rooster') {
      bodyGrad.addColorStop(0, '#A5B2D4');
      bodyGrad.addColorStop(0.6, '#576282');
      bodyGrad.addColorStop(1, '#292F45');
    } else {
      // Emperor Hen-peror IX
      bodyGrad.addColorStop(0, '#FFF0A8');
      bodyGrad.addColorStop(0.55, '#FFC72C');
      bodyGrad.addColorStop(1, '#B8560D');
    }

    // Crown / Comb Crest
    ctx.fillStyle = bossId === 'emperor_henperor' ? '#FF3B7F' : '#FFC72C';
    ctx.beginPath();
    ctx.moveTo(54, 42);
    ctx.lineTo(64, 14);
    ctx.lineTo(78, 34);
    ctx.lineTo(86, 8);
    ctx.lineTo(94, 34);
    ctx.lineTo(108, 14);
    ctx.lineTo(118, 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Main Torso
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(86, 96, 62, 58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Battle Harness / Armor Belt
    ctx.fillStyle = bossId === 'cyber_rooster' ? '#FF5A26' : '#3D4C96';
    ctx.beginPath();
    ctx.roundRect(36, 108, 100, 26, 12);
    ctx.fill();
    ctx.stroke();

    // Glowing Energy Reactor Gem
    ctx.fillStyle = '#22E5FF';
    ctx.beginPath();
    ctx.arc(86, 121, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fierce Boss Eyes
    for (const ex of [64, 108]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex, 74, 15, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = bossId === 'cyber_rooster' ? '#FF3B7F' : INK;
      ctx.beginPath();
      ctx.arc(ex, 76, 6.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2.5, 73, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Angry furrowed brows
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(46, 56);
    ctx.lineTo(78, 67);
    ctx.moveTo(126, 56);
    ctx.lineTo(94, 67);
    ctx.stroke();

    // Big Expressive Boss Beak
    ctx.fillStyle = '#FF9F1C';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(86, 82);
    ctx.lineTo(106, 98);
    ctx.lineTo(86, 112);
    ctx.lineTo(66, 98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  // Boss #4 Phase 2 (Shattering Shell) & Phase 3 (Hatched Hyper-Phoenix Chick!)
  if (bossId === 'great_eggsplosion') {
    b.add('boss_core_p2', 172, 172, (ctx) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';
      const g = ctx.createRadialGradient(74, 68, 8, 86, 86, 72);
      g.addColorStop(0, '#FFFFFF');
      g.addColorStop(0.45, '#D4A8FF');
      g.addColorStop(1, '#5A1CA8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(86, 88, 60, 72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Wide glowing cyan-gold fracture chasm
      ctx.fillStyle = '#120E24';
      ctx.beginPath();
      ctx.moveTo(28, 76);
      ctx.lineTo(54, 60);
      ctx.lineTo(86, 72);
      ctx.lineTo(118, 56);
      ctx.lineTo(144, 76);
      ctx.lineTo(124, 102);
      ctx.lineTo(86, 94);
      ctx.lineTo(48, 104);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#22E5FF';
      ctx.lineWidth = 4.5;
      ctx.stroke();

      // Blazing golden eyes peering wider through shattered egg
      ctx.fillStyle = '#FFC72C';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(66, 80, 14, 9, 0.22, 0, Math.PI * 2);
      ctx.ellipse(106, 80, 14, 9, -0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(64, 79, 3.5, 0, Math.PI * 2);
      ctx.arc(104, 79, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    b.add('boss_core_p3', 172, 172, (ctx) => {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';

      // Blazing Hyper-Phoenix Flame Halo Crest
      ctx.fillStyle = '#FF3B7F';
      ctx.beginPath();
      ctx.moveTo(46, 54);
      ctx.lineTo(52, 16);
      ctx.lineTo(72, 38);
      ctx.lineTo(86, 6);
      ctx.lineTo(100, 38);
      ctx.lineTo(120, 16);
      ctx.lineTo(126, 54);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Radiant Golden-Orange Phoenix Chick Body
      const g = ctx.createRadialGradient(74, 72, 10, 86, 94, 66);
      g.addColorStop(0, '#FFF8CC');
      g.addColorStop(0.45, '#FFC72C');
      g.addColorStop(0.85, '#FF6B1A');
      g.addColorStop(1, '#D92662');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(86, 96, 56, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Remaining broken eggshell collar at bottom!
      ctx.fillStyle = '#F7F9FF';
      ctx.beginPath();
      ctx.moveTo(34, 118);
      ctx.lineTo(52, 132);
      ctx.lineTo(68, 118);
      ctx.lineTo(86, 134);
      ctx.lineTo(104, 118);
      ctx.lineTo(120, 132);
      ctx.lineTo(138, 118);
      ctx.quadraticCurveTo(86, 166, 34, 118);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing Cyan Phoenix Eyes
      for (const ex of [66, 106]) {
        ctx.fillStyle = '#22E5FF';
        ctx.beginPath();
        ctx.ellipse(ex, 80, 14, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 2, 78, 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fierce brows + fiery beak
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(48, 62);
      ctx.lineTo(78, 72);
      ctx.moveTo(124, 62);
      ctx.lineTo(94, 72);
      ctx.stroke();

      ctx.fillStyle = '#FFF0A8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(86, 86);
      ctx.lineTo(104, 100);
      ctx.lineTo(86, 114);
      ctx.lineTo(68, 100);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  return b.bake(`boss_${bossId}`);
}
