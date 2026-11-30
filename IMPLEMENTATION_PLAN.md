# Eggsplosion — Implementation Plan

## Goal Description

Build **Eggsplosion**, a modern, vibrant, 60FPS arcade space-shooter inspired by *Chicken Invaders* that runs natively on both **Mobile (portrait touch)** and **PC (widescreen mouse/keyboard/gamepad)** as an offline-first **Web PWA**.

### Locked Design Decisions (From Discovery Interview)
| Axis | Agreed Direction |
| :--- | :--- |
| **Platform & Renderer** | Web PWA (`TypeScript` + `Vite` + `PixiJS v8` GPU-accelerated 2D, WebGL2 primary) |
| **Visual Aesthetic** | **Vibrant Cosmic Arcade** — Modern cel-shaded sci-fi cartoon with crisp `#120E24` ink outlines, glossy specular highlights, deep shader nebulae, and glowing weapons |
| **Art & Animation Pipeline** | **Hybrid** — High-DPI cel-shaded multi-part articulated rigs baked into bounded multi-page GPU atlases + half-res WebGL nebula shader + framed cel-art cards for title & boss banners |
| **Viewport & Layout** | **Adaptive Full-Bleed Arena** — 100% edge-to-edge cosmic canvas (`100dvh`); portrait reflowed formations on Mobile and classic wide rows on PC with HUD-reserve margins & consistent hitbox/speed fairness |
| **Controls** | **Dual-Control + Smart Mobile Auto-Fire** — PC: speed-capped crisp mouse follow (LMB fire, RMB missile) + WASD/Arrows + Gamepad; Mobile: relative touch-drag anywhere (`1.25×` reach), Smart Heat Guard auto-fire (plus optional cool toggle), isolated HUD Missile button + two-finger tap |
| **Game Modes** | **Galactic Campaign** (5 Star Systems × 5 handcrafted waves + 5 unique multi-phase Bosses) + **Endless Arcade Mode** |
| **Core Combat** | **Faithful Modernized Chicken Invaders** — 5 color-coded (and colorblind-glyph-coded) upgradable weapons (Lv.1–10 + Max Overdrive), Overheat gauge, drumstick/roast drops charging Mega-Missiles, Combo Fever multiplier, and collectible shields |
| **Meta-Progression** | **Rich Offline-First Local Save** — Campaign unlocks, 3-star ratings, Campaign & Endless High Scores, 12 Achievements, and Golden Egg Hangar (3 balanced ship chassis, 6 cosmetic skins, 4 thruster trails) |
| **Audio** | **Full Procedural Web Audio Engine** — Formant-synthesized comical chicken clucks/squawks, 5 weapon signatures, layered explosions, adaptive dynamic soundtrack, pause ducking, iOS `"interrupted"`-safe unlock |
| **Player Scope** | **Single-Player Focused** with multi-player-ready entity array (`players: PlayerEntity[]`) for future local co-op |
| **UI Overlay Stack** | **Lightweight Preact + Signals + Modern CSS** over the full-bleed PixiJS canvas (composite-only HUD updates + in-canvas combat VFX/text) |

---

## System Architecture

### Core Technical Architecture (Battle-Tested 60FPS Mobile & PC)

1. **Fixed-Timestep Simulation, Interpolation & Collision Honesty**:
   - `FIXED_DT = 1 / 60`, `MAX_FRAME_DT = 0.05s`, `(prevX, prevY, prevRot)` reset cleanly on `Pool.acquire()`, spawns, wraps, and resizes.
   - Swept segment-vs-circle `(prevX, prevY) -> (x, y)` collision checks for fast projectiles + speed-capped (`2400 units/sec`) PC mouse tracking.
   - `16 × 12` intrusive linked-list spatial grid (`Int16Array`) containing enemies & asteroids only (zero bucket overflow, zero GC).
   - Zero-GC fixed-capacity `Pool<T>` instances (`512` player bullets, `512` enemy bullets, `128` enemies, `128` pickups, `1024` particles, `64` floating texts).

2. **Adaptive Full-Bleed Arena, HUD Reserves & Orientation Parity**:
   - `#canvas-root` fixed `100dvh` with `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`.
   - Landscape (`worldHeight = 900`, `worldWidth = clamp(900 * aspect, 900, 1440)`); Portrait (`worldWidth = 640`, `worldHeight = clamp(640 / aspect, 900, 1280)`).
   - `playableTop`/`playableBottom` reserve `safe-area-inset-* + hudReservePx`; mid-run resize auto-pauses and proportionally clamps all active entities.

3. **Mobile-First PixiJS v8 GPU Pipeline & VRAM Budget**:
   - WebGL2 primary (`antialias: false`, `backgroundAlpha: 1`, `resizeTo: canvasRoot`).
   - Multi-page bounded `AtlasBaker` (`<= 2048×2048` mobile / `4096` desktop), `autoGenerateMipmaps: true`, immediate Canvas2D release, GPU-tinted cel fills + `#120E24` ink contours, and lazy per-system Boss atlases.
   - Dual v8 `ParticleContainer`s (`opaque` + `additive`) with explicit `boundsArea`, `dynamicProperties.vertex = true`, `$O(1)` parked particle recycling.
   - Half-res (`0.4×`) `RenderTexture` GLSL ES 3.0 nebula `Mesh` + 3-layer warp starfield + Hysteresis Quality Governor + full `webglcontextlost`/`webglcontextrestored` recovery + font-awaited `BitmapFont.install()`.

4. **Mobile & PC Controls**:
   - Mobile relative touch-drag (`1.25×` reach, `setPointerCapture`), default-ON **Smart Heat Guard** (`92%` feathering so you can dodge while cooling), optional Absolute Follow mode, `data-hud-control` isolation, `250ms` Mega-Missile debounce, Wake Lock & auto-pause.
   - PC mouse (`window` tracking) + WASD/Arrows + Gamepad (`0.15` deadzone, analog triggers) with `>2px` dual-input arbitration.

5. **Preact + Native `<dialog>` & Modern Web Standards**:
   - Persistent-mount ref-driven `<dialog>` (`showModal()`/`close()`), typed `closedby="any"` + Safari pointer-bounds fallback + unified `cancel`/`data-closing` exit fallback, `overscroll-behavior: contain`, `@starting-style` + `allow-discrete`, reduced-motion compliance, inline Canvas2D live ship preview inside `HangarModal`, and composite-only `HudOverlay`.

6. **Procedural Web Audio Engine**:
   - iOS `"interrupted"`-safe unlock, voice-capped (`<= 16`) formant clucks/weapons/impacts, pre-baked noise buffers, pause ducking (`25%`), and clamped lookahead 4-theme adaptive soundtrack.

---

## Phased Delivery Roadmap
- **Phase 1**: Project Scaffold, PWA Config, Locked Schemas & Core Headless Simulation
- **Phase 2**: Playable Vertical Slice — PixiJS v8 Renderer, Articulated Rigs & System 1 + Boss 1
- **Phase 3**: Full Galactic Campaign Expansion (Systems 2–5, Bosses 2–5 & Endless Mode)
- **Phase 4**: Procedural Web Audio Engine & Tactile Polish
- **Phase 5**: Unified Cross-Platform Input, Defensive Persistence & Preact UI Overlay
- **Phase 6**: Illustrated Key Art Cards, PWA Icons & Cross-Device 60FPS Verification
