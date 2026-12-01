import {
  Container,
  Geometry,
  GlProgram,
  Mesh,
  Particle,
  ParticleContainer,
  Rectangle,
  RenderTexture,
  Shader,
  Sprite,
  type Renderer as PixiRenderer,
  type Texture,
} from 'pixi.js';
import { STAR_SYSTEMS } from '../config/campaigns.ts';

const NEBULA_VERT = `#version 300 es
precision highp float;
in vec2 aPosition;
out vec2 vUv;

void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const NEBULA_FRAG = `#version 300 es
precision mediump float;
in vec2 vUv;
out vec4 finalColor;

uniform float uTime;
uniform float uAspect;
uniform float uOctaves;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p, int oct) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    if (i >= oct) break;
    v += a * noise(p);
    p = rot * p * 2.04 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = vUv;
  vec2 p = vec2((uv.x - 0.5) * uAspect, uv.y - 0.5) * 2.1;
  float t = uTime * 0.07;

  int oct = int(uOctaves + 0.5);
  float q = fbm(p + vec2(0.0, -t * 1.4), oct);
  float n = fbm(p * 1.35 + vec2(q * 1.2, -t * 2.2), oct);

  vec3 col = mix(uColorA, uColorB, smoothstep(0.18, 0.72, n));
  float ridge = smoothstep(0.55, 0.92, n * 0.75 + q * 0.45);
  col = mix(col, uColorC, ridge * 0.65);

  // Deep cosmic vignette around edges
  float vig = smoothstep(1.35, 0.25, length((uv - 0.5) * vec2(1.15, 1.0)));
  col *= (0.58 + 0.42 * vig);

  finalColor = vec4(col, 1.0);
}
`;

export type StarfieldMode = 'calm' | 'static' | 'off';

interface StarData {
  x: number;
  y: number;
  layer: number; // 0 = distant, 1 = mid, 2 = close gentle parallax
  baseSize: number;
  twinklePhase: number;
  particle: Particle;
}

const MAX_STARS = 120;

/**
 * Full-bleed half-resolution (0.4x) GLSL ES 3.0 cosmic nebula rendered via Mesh + RenderTexture,
 * paired with a 3-layer parallax ParticleContainer starfield that stretches into warp streaks.
 */
export class NebulaBackdrop {
  readonly container = new Container();

  private nebulaRt: RenderTexture | null = null;
  private nebulaSprite: Sprite | null = null;
  private nebulaMesh: Mesh<Geometry, Shader> | null = null;
  private nebulaUniforms: {
    uTime: number;
    uAspect: number;
    uOctaves: number;
    uColorA: Float32Array;
    uColorB: Float32Array;
    uColorC: Float32Array;
  } | null = null;

  private starContainer: ParticleContainer;
  private stars: StarData[] = [];
  private viewW = 1280;
  private viewH = 800;
  private visibleStarCount = 100;
  private starfieldMode: StarfieldMode = 'calm';
  private time = 0;
  private octaves = 3;
  private targetA = new Float32Array([0.07, 0.09, 0.24]);
  private targetB = new Float32Array([0.22, 0.14, 0.42]);
  private targetC = new Float32Array([0.85, 0.48, 0.14]);
  private curA = new Float32Array([0.07, 0.09, 0.24]);
  private curB = new Float32Array([0.22, 0.14, 0.42]);
  private curC = new Float32Array([0.85, 0.48, 0.14]);
  private staticDirty = true;

  constructor(starTexture: Texture, viewW: number, viewH: number) {
    this.viewW = Math.max(240, viewW);
    this.viewH = Math.max(320, viewH);

    this.buildNebulaPipeline();

    this.starContainer = new ParticleContainer({
      boundsArea: new Rectangle(0, 0, this.viewW, this.viewH),
      dynamicProperties: {
        position: true,
        rotation: false,
        vertex: true,
        color: true,
        uvs: false,
      },
    });
    this.starContainer.blendMode = 'normal';
    this.container.addChild(this.starContainer);

    this.visibleStarCount = this.computeVisibleStarCount(this.viewW, this.viewH);
    this.initStars(starTexture, MAX_STARS);
  }

  private computeVisibleStarCount(w: number, h: number): number {
    // Area-scaled density: ~42 airy pinpoints on 390x844 mobile vs ~108 on 1440x900 desktop
    const areaCount = Math.round((w * h) / 11500);
    return Math.max(38, Math.min(MAX_STARS, areaCount));
  }

  setStarfieldMode(mode: StarfieldMode): void {
    this.starfieldMode = mode;
    this.starContainer.visible = mode !== 'off';
  }

  private buildNebulaPipeline(): void {
    if (this.nebulaSprite) {
      this.container.removeChild(this.nebulaSprite);
      this.nebulaSprite.destroy(false);
    }
    this.nebulaRt?.destroy(true);
    this.nebulaMesh?.destroy(true);

    const rtW = Math.max(96, Math.round(this.viewW * 0.4));
    const rtH = Math.max(96, Math.round(this.viewH * 0.4));
    this.nebulaRt = RenderTexture.create({ width: rtW, height: rtH, resolution: 1 });

    const geometry = new Geometry({
      attributes: {
        aPosition: [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1],
      },
    });

    const glProgram = new GlProgram({
      vertex: NEBULA_VERT,
      fragment: NEBULA_FRAG,
    });

    const shader = new Shader({
      glProgram,
      resources: {
        nebulaUniforms: {
          uTime: { value: this.time, type: 'f32' },
          uAspect: { value: this.viewW / this.viewH, type: 'f32' },
          uOctaves: { value: this.octaves, type: 'f32' },
          uColorA: { value: this.curA, type: 'vec3<f32>' },
          uColorB: { value: this.curB, type: 'vec3<f32>' },
          uColorC: { value: this.curC, type: 'vec3<f32>' },
        },
      },
    });

    this.nebulaUniforms = shader.resources.nebulaUniforms.uniforms as unknown as NonNullable<
      typeof this.nebulaUniforms
    >;
    this.nebulaMesh = new Mesh({ geometry, shader });

    this.nebulaSprite = new Sprite(this.nebulaRt);
    this.nebulaSprite.width = this.viewW;
    this.nebulaSprite.height = this.viewH;
    this.container.addChildAt(this.nebulaSprite, 0);
    this.staticDirty = true;
  }

  private initStars(tex: Texture, count: number): void {
    this.stars.length = 0;
    // Soft muted cosmic hues so white enemy eggs & bright lasers always pop in foreground
    const palette = [0xd4e0ff, 0xa8ecff, 0xffecc0, 0xd8c0ff];
    for (let i = 0; i < count; i++) {
      const layer = i < count * 0.55 ? 0 : i < count * 0.85 ? 1 : 2;
      // Crisp tiny 1.5px..3px soft pinpoints (using 14px radial dot sprite)
      const baseSize = layer === 0 ? 0.28 : layer === 1 ? 0.38 : 0.5;
      const x = Math.random() * this.viewW;
      const y = Math.random() * this.viewH;
      const visible = i < this.visibleStarCount;
      const p = new Particle({
        texture: tex,
        x,
        y,
        anchorX: 0.5,
        anchorY: 0.5,
        scaleX: visible ? baseSize : 0,
        scaleY: visible ? baseSize : 0,
        tint: palette[i % palette.length]!,
        alpha: visible ? (layer === 0 ? 0.28 : layer === 1 ? 0.44 : 0.62) : 0,
      });
      this.starContainer.addParticle(p);
      this.stars.push({
        x,
        y,
        layer,
        baseSize,
        twinklePhase: Math.random() * Math.PI * 2,
        particle: p,
      });
    }
  }

  setSystemPalette(systemIndex: number): void {
    const sys = STAR_SYSTEMS[Math.max(0, Math.min(STAR_SYSTEMS.length - 1, systemIndex))]!;
    this.targetA.set(sys.nebulaColorA);
    this.targetB.set(sys.nebulaColorB);
    this.targetC.set(sys.nebulaColorC);
    this.staticDirty = true;
  }

  setQualityOctaves(octaves: number): void {
    this.octaves = octaves;
    if (this.nebulaUniforms) {
      this.nebulaUniforms.uOctaves = Math.max(1, octaves);
    }
    this.staticDirty = true;
  }

  resize(viewW: number, viewH: number): void {
    const nw = Math.max(240, viewW);
    const nh = Math.max(320, viewH);
    const scaleX = nw / this.viewW;
    const scaleY = nh / this.viewH;
    this.viewW = nw;
    this.viewH = nh;

    const rtW = Math.max(96, Math.round(nw * 0.4));
    const rtH = Math.max(96, Math.round(nh * 0.4));
    if (!this.nebulaRt || this.nebulaRt.width !== rtW || this.nebulaRt.height !== rtH) {
      // Recreate RenderTexture on resize so PixiJS v8 allocates a fresh WebGL RenderTarget viewport
      this.nebulaRt?.destroy(true);
      this.nebulaRt = RenderTexture.create({ width: rtW, height: rtH, resolution: 1 });
      if (this.nebulaSprite) {
        this.nebulaSprite.texture = this.nebulaRt;
      }
    }
    if (this.nebulaSprite) {
      this.nebulaSprite.width = nw;
      this.nebulaSprite.height = nh;
    }
    if (this.nebulaUniforms) {
      this.nebulaUniforms.uAspect = nw / nh;
    }
    this.starContainer.boundsArea = new Rectangle(0, 0, nw, nh);
    this.visibleStarCount = this.computeVisibleStarCount(nw, nh);
    for (const s of this.stars) {
      s.x *= scaleX;
      s.y *= scaleY;
    }
    this.staticDirty = true;
  }

  rebuildAfterContextRestore(starTexture: Texture): void {
    this.buildNebulaPipeline();
    this.starContainer.texture = starTexture;
    for (const s of this.stars) {
      s.particle.texture = starTexture;
    }
    this.starContainer.update();
  }

  update(renderer: PixiRenderer, dt: number, warpFactor: number, reducedMotion: boolean): void {
    this.time += dt * (1 + warpFactor * 1.8);

    // Smoothly morph system nebula palette
    const blend = Math.min(1, dt * 1.8);
    let paletteMoving = false;
    for (let i = 0; i < 3; i++) {
      const da = this.targetA[i]! - this.curA[i]!;
      const db = this.targetB[i]! - this.curB[i]!;
      const dc = this.targetC[i]! - this.curC[i]!;
      if (Math.abs(da) + Math.abs(db) + Math.abs(dc) > 0.002) {
        paletteMoving = true;
      }
      this.curA[i] = this.curA[i]! + da * blend;
      this.curB[i] = this.curB[i]! + db * blend;
      this.curC[i] = this.curC[i]! + dc * blend;
    }

    // Render half-res nebula to RenderTexture (in Battery Saver octaves <= 1, only re-render on palette/resize change!)
    const shouldRenderNebula = this.octaves > 1 || this.staticDirty || paletteMoving;
    if (shouldRenderNebula && this.nebulaMesh && this.nebulaRt && this.nebulaUniforms) {
      this.nebulaUniforms.uTime = reducedMotion ? 0 : this.time;
      this.nebulaUniforms.uOctaves = Math.max(1, this.octaves);
      renderer.render({
        container: this.nebulaMesh,
        target: this.nebulaRt,
        clear: true,
      });
      this.staticDirty = false;
    }

    // Update calm, area-scaled starfield (warp streaks reserved strictly for wave transitions!)
    if (this.starfieldMode === 'off') return;

    const isStatic = this.starfieldMode === 'static' || reducedMotion;
    const activeWarp = isStatic || warpFactor < 0.06 ? 0 : warpFactor;
    const speedBoost = isStatic ? 0 : 1 + activeWarp * 5.0;
    const stretchY = 1 + activeWarp * 3.4;

    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i]!;
      const p = s.particle;
      if (i >= this.visibleStarCount) {
        p.alpha = 0;
        p.scaleX = 0;
        p.scaleY = 0;
        continue;
      }

      if (!isStatic) {
        // Serene deep-space parallax drift (6 / 14 / 28 px/s — never mimics falling eggs!)
        const baseSpd = s.layer === 0 ? 6 : s.layer === 1 ? 14 : 28;
        s.y += baseSpd * speedBoost * dt;
        if (s.y > this.viewH + 12) {
          s.y = -12;
          s.x = ((i * 97.3 + this.time * 19) % 1) * this.viewW;
          if (s.x < 0) s.x += this.viewW;
        }
      }

      p.x = s.x;
      p.y = s.y;
      p.scaleX = s.baseSize * (1 - activeWarp * 0.18);
      p.scaleY = s.baseSize * stretchY;
      const tw = isStatic ? 1 : 0.86 + Math.sin(this.time * 1.1 + s.twinklePhase) * 0.14;
      const baseAlpha = s.layer === 0 ? 0.28 : s.layer === 1 ? 0.44 : 0.62;
      p.alpha = baseAlpha * tw;
    }
    this.starContainer.update();
  }

  destroy(): void {
    this.nebulaSprite?.destroy(false);
    this.nebulaRt?.destroy(true);
    this.nebulaMesh?.destroy(true);
    this.container.destroy({ children: true });
  }
}
