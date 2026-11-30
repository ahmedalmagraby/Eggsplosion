# Eggsplosion — Galactic Poultry Defense

A modern, cel-shaded, 60FPS+ cosmic arcade shooter inspired by *Chicken Invaders*, built to run smoothly on both **Mobile (portrait touch)** and **PC (widescreen mouse, keyboard & gamepad)** as an offline-first **Web PWA**.

**Live Demo (GitHub Pages):** https://ahmedalmagraby.github.io/Eggsplosion/

---

## Features

- **Vibrant Cosmic Arcade Visuals**: High-DPI cel-shaded multi-part articulated rigs (independent flapping wings, blinking/angry/shock eyes, progressive armor cracks, 2.5D ship banking, evolving weapon pods), half-resolution GLSL ES 3.0 cosmic nebula shader, warp starfield, dual `ParticleContainer` VFX, and custom cel-art title & boss portraits.
- **5 Galactic Star Systems + Endless Arcade**: 25 handcrafted waves across *The Solar Coop*, *Cryo-Yolk Belt*, *Magma Roost*, *Neon Feather Nebula*, and *Omelette Singularity*, culminating in 5 unique multi-phase Bosses (destructible turrets, telegraphed sweeping beams, and Phase-3 evolutions), plus an infinite scaling **Endless Mode** and 3 Difficulty Tiers.
- **5 Upgradable Color-Coded & Glyph-Coded Weapons (`Lv.1–10` + Max Overdrive)**:
  - **Ion Blaster (`I`)** — Classic twin-to-five rapid plasma streams
  - **Neutron Spread (`N`)** — Wide emerald crowd-control fan
  - **Hyper Plasma (`P`)** — Piercing, gently converging heavy bolts
  - **Voltaic Fryer (`V`)** — Instant-hit `10 Hz` chaining electric arc (`+45%` Solo-Boss Overcharge)
  - **Vulcan Shredder (`S`)** — High-RPM tracer stream
- **Classic Chicken Invaders Combat Loop**: Barrel Overheat & Smart Heat Guard, drumstick/roast drops charging screen-clearing **Egg-Cracker Mega-Missiles**, Combo Fever multiplier (`×1 → ×8`), and collectible energy shields.
- **Offline Golden Egg Hangar & Meta-Progression**: Unlock 3 balanced ship chassis (*Interceptor MK-I*, *Cryo-Valkyrie*, *Brimstone Heavy*), 6 paint skins, 4 thruster trails, 12 Trophies, 3-star system ratings, and Top-10 local leaderboards — all persisted safely offline.
- **Procedural Web Audio Engine**: Zero-asset Web Audio synthesizer generating formant chicken clucks/squawks, 5 distinct weapon acoustics, explosions, pause ducking, and a 4-theme adaptive lookahead synth-arcade soundtrack (iOS Safari `"interrupted"`-safe).
- **Mobile + PC Ergonomics & Offline PWA**: Adaptive full-bleed arena (`portrait` reflow + `landscape` wide rows), relative touch-drag with `1.25×` reach, isolated HUD Missile & `❄️ Cool` controls, auto-pause on tab hide/rotation, WebGL context-loss recovery, and Workbox offline caching.

---

## Controls

| Platform | Move | Fire | Mega-Missile | Pause |
| :--- | :--- | :--- | :--- | :--- |
| **PC (Mouse)** | Move pointer | Left-Click *(or PC Auto-Fire)* | Right-Click | `Esc` / `P` |
| **PC (Keyboard)** | `WASD` / Arrow Keys | `Space` / `Z` | `Shift` / `X` / `E` | `Esc` / `P` |
| **Gamepad** | Left Stick / D-Pad | `A` / `RT` | `B` / `LB` / `RB` / `LT` | `Start` |
| **Mobile Touch** | Relative drag anywhere *(or Absolute +65px in Settings)* | Smart auto-fire while dragging *(hold `❄️ Cool` to vent while dodging)* | Tap `🚀` button or 2-finger tap | Tap `❚❚` |

---

## Tech Stack

- **Renderer**: [PixiJS v8](https://pixijs.com/) (WebGL2 primary, bounded multi-page `CanvasSource` atlases, dual `ParticleContainer`, GLSL ES 3.0 nebula `Mesh`)
- **Simulation**: Pure headless TypeScript (`src/game/sim/`, zero DOM/Pixi dependencies, fixed `60Hz` timestep + sub-frame interpolation, zero-GC object pools, `16×12` intrusive spatial grid, swept segment collision)
- **UI Overlay**: [Preact](https://preactjs.com/) + `@preact/signals` + modern CSS (`<dialog>`, `@starting-style`, `allow-discrete`, `env(safe-area-inset-*)`, offline `@fontsource-variable` fonts)
- **Build, PWA & Tests**: Vite 6, TypeScript (strict), `vite-plugin-pwa` (Workbox), Vitest

---

## Local Development

```bash
npm install
npm run dev      # Start dev server at http://localhost:5173
npm test         # Run deterministic headless Vitest test suite
npm run build    # Strict tsc --noEmit + production PWA build (dist/)
npm run preview  # Preview production PWA bundle locally
```

Append `?debug=1` to the URL (e.g. `http://localhost:5173/?debug=1`) to toggle the live performance telemetry overlay (FPS, frame time EMA, quality tier, DPR, active pools, atlas pages, and Service Worker cache status).

---

## GitHub Pages Deployment

Deployment is automated via [.github/workflows/deploy.yml](.github/workflows/deploy.yml) on every push to `main`:

1. Runs `npm ci`, `npm test`, and `VITE_BASE_PATH=/Eggsplosion/ npm run build`.
2. Publishes `dist/` to GitHub Pages via `actions/upload-pages-artifact` and `actions/deploy-pages`.

> Make sure **Settings → Pages → Source** in your GitHub repository is set to **GitHub Actions**.
