# Eggsplosion — Galactic Poultry Defense

A modern, cel-shaded, 60FPS+ cosmic arcade shooter inspired by *Chicken Invaders*, built to run smoothly on both **Mobile (portrait touch)** and **PC (widescreen mouse, keyboard & gamepad)** as an offline-first **Web PWA**.

**Live Demo (GitHub Pages):** https://ahmedalmagraby.github.io/Eggsplosion/

---

## Features

- **Vibrant Cosmic Arcade Visuals**: High-DPI cel-shaded multi-part articulated rigs (independent flapping wings, blinking/angry/shock eyes, progressive armor cracks, 2.5D ship banking, evolving weapon pods, flanking Wingman Drones), full-bleed half-resolution GLSL ES 3.0 cosmic nebula shader, calm area-scaled pinpoint starfield (*Calm Drift*, *Static Starfield*, or *Off* in Settings), dual `ParticleContainer` VFX, and custom cel-art title & boss portraits.
- **5 Galactic Star Systems + Endless Arcade**: 25 handcrafted waves across *The Solar Coop*, *Cryo-Yolk Belt*, *Magma Roost*, *Neon Feather Nebula*, and *Omelette Singularity*, culminating in 5 unique multi-phase Bosses (destructible turrets, telegraphed sweeping beams, Phase-3 evolutions, and a post-boss **Victory Loot Vacuum**), plus an infinite scaling **Endless Mode** and 3 Difficulty Tiers.
- **5 Upgradable Color-Coded & Glyph-Coded Weapons (`Lv.1–10` + Max Overdrive)**:
  - **Ion Blaster (`I`)** — Classic twin-to-five rapid plasma streams
  - **Neutron Spread (`N`)** — Wide emerald crowd-control fan
  - **Hyper Plasma (`P`)** — Piercing, gently converging heavy bolts
  - **Voltaic Fryer (`V`)** — Instant-hit `10 Hz` chaining electric arc (`+45%` Solo-Boss Overcharge)
  - **Vulcan Shredder (`S`)** — High-RPM tracer stream
- **Tactical Powerups & Arcade Pickups** *(with live HUD countdown pills & guaranteed Supply UFO drops)*:
  - **🤖 Wingman Drones (`14s`)** — Twin flanking mini-turrets that auto-lock and fire homing plasma bolts at nearby chickens & Bosses
  - **🔥 Spicy Hot-Sauce (`10s`)** — Doubles (`2×`) all weapon & Wingman Drone damage with fiery shot trails
  - **⏱️ Chrono Hourglass (`7s`)** — Slows enemies, Boss attacks, falling eggs, and hazards to `40%` while your ship stays at `100%`
  - **🧲 Super Magnet (`12s`)** — Arena-wide vacuum pulling Golden Eggs, Roasts, Gifts, and powerups straight to your ship
  - **⚡ EMP Pulse (Instant)** — Electric shockwave that vaporizes all enemy eggs on screen, deals AoE damage, and stuns hens for `2.5s`
  - **🌟 Fever Star (`10s`)** — Freezes Combo Fever decay, boosts combo to at least `×2`, doubles points earned, and triggers extra Golden Egg drops
  - **💚 Extra Life `1-UP` (Instant)** — Restores `+1` ship life (up to 6 max; grants `+5,000` pts + `8s` Shield if already at max)
  - **🛡️ Energy Shield (`12s`)**, **Weapon Gifts**, **Drumsticks (`+1`) / Whole Roasts (`+4`)** charging **Egg-Cracker Mega-Missiles**, and **Golden Eggs**
- **In-Game Pilot's Field Guide (`📖 How to Play & Powerups`)**: Accessible from both the Title Screen and Pause Menu with interactive tabs covering **Controls & Basics**, **Weapons**, **Powerups & Pickups** (with cel-shaded SVG icons), and **Bosses & Tips**.
- **Offline Golden Egg Hangar & Meta-Progression**: Unlock 3 balanced ship chassis (*Interceptor MK-I*, *Cryo-Valkyrie*, *Brimstone Heavy*), 6 paint skins, 4 thruster trails, 12 Trophies, 3-star system ratings, and Top-10 local leaderboards — all persisted safely offline.
- **Procedural Web Audio Engine**: Zero-asset Web Audio synthesizer generating formant chicken clucks/squawks, 5 distinct weapon acoustics, distinct powerup chimes, explosions, pause ducking, and a steady `120 BPM` lookahead synth-arcade soundtrack across 4 themes (iOS Safari `"interrupted"`-safe).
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

Append `?debug=1` to the URL (e.g. `http://localhost:5173/?debug=1`) to toggle the live performance telemetry overlay (FPS, frame time EMA, quality tier, DPR, active pools, atlas pages, Service Worker cache status, and quick QA buttons including `QA:Powerups`, `QA:Hazards`, `QA:Boss4P3`, `QA:WebGLLoss`, and `QA:TouchHUD`).

---

## GitHub Pages Deployment

Deployment is automated via [.github/workflows/deploy.yml](.github/workflows/deploy.yml) on every push to `main`:

1. Runs `npm ci`, `npm test`, and `VITE_BASE_PATH=/Eggsplosion/ npm run build`.
2. Publishes `dist/` to GitHub Pages via `actions/upload-pages-artifact` and `actions/deploy-pages`.

> Make sure **Settings → Pages → Source** in your GitHub repository is set to **GitHub Actions**.
