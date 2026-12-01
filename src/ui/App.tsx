import type { GameController } from '../game/GameController.ts';
import { GalaxyMap } from './components/GalaxyMap.tsx';
import { GuideModal } from './components/GuideModal.tsx';
import { HangarModal } from './components/HangarModal.tsx';
import { HudOverlay } from './components/HudOverlay.tsx';
import { LeaderboardModal } from './components/LeaderboardModal.tsx';
import { PauseModal } from './components/PauseModal.tsx';
import { ResultModal } from './components/ResultModal.tsx';
import { SettingsModal } from './components/SettingsModal.tsx';
import { TitleScreen } from './components/TitleScreen.tsx';
import {
  achievementToast,
  contextLostBanner,
  debugModeEnabled,
  debugTelemetry,
  screenView,
  waveBanner,
} from './state.ts';

interface AppProps {
  controller: GameController;
}

export function App({ controller }: AppProps) {
  const view = screenView.value;
  const banner = waveBanner.value;
  const toast = achievementToast.value;
  const ctxLost = contextLostBanner.value;
  const dbg = debugModeEnabled.value ? debugTelemetry.value : null;

  return (
    <>
      {view === 'title' && <TitleScreen controller={controller} />}
      {view === 'galaxy_map' && <GalaxyMap controller={controller} />}
      {view === 'playing' && <HudOverlay controller={controller} />}

      {view === 'playing' && banner.visible && (
        <div class={`wave-banner ${banner.isBoss ? 'boss' : ''}`} role="status" aria-live="polite">
          <h2>{banner.title}</h2>
          <p>{banner.subtitle}</p>
        </div>
      )}

      {toast && (
        <div class="achievement-toast" role="status" aria-live="polite">
          <span style={{ fontSize: '1.5rem' }}>{toast.badge}</span>
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: '#FFC72C' }}>
              Trophy Unlocked: {toast.title}
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--plasma-cyan)', fontWeight: 700 }}>
              +🥚 {toast.rewardEggs} Golden Eggs
            </div>
          </div>
        </div>
      )}

      {ctxLost && (
        <div class="context-lost-banner" role="alert">
          Graphics context interrupted — restoring WebGL renderer...
        </div>
      )}

      {dbg && (
        <aside class="debug-overlay tabular" aria-label="Performance telemetry">
          <div>
            FPS: {dbg.fps} ({dbg.emaFrameMs}ms) | Tier: {dbg.qualityTier} | DPR: {dbg.dpr}
          </div>
          <div>
            Arena: {dbg.arenaDesc} | Particles: {dbg.activeParticles} | {dbg.swStatus}
          </div>
          <div>
            E:{dbg.enemies} PB:{dbg.playerBullets} EB:{dbg.enemyBullets} PK:{dbg.pickups}
          </div>
          <div>
            Atlases: {dbg.atlasPages.map((p) => `${p.label}(${p.width}x${p.height})`).join(', ')}
          </div>
          <div class="debug-qa-row" data-hud-control="true">
            <button type="button" onClick={() => controller.debugJumpToHazards()}>
              QA:Hazards
            </button>
            <button type="button" onClick={() => controller.debugJumpToBoss4Phase3()}>
              QA:Boss4P3
            </button>
            <button type="button" onClick={() => controller.debugSpawnAllPowerups()}>
              QA:Powerups
            </button>
            <button type="button" onClick={() => controller.debugTestContextLoss()}>
              QA:WebGLLoss
            </button>
            <button type="button" onClick={() => controller.debugToggleTouchHud()}>
              QA:TouchHUD
            </button>
          </div>
        </aside>
      )}

      <HangarModal controller={controller} />
      <LeaderboardModal controller={controller} />
      <SettingsModal controller={controller} />
      <GuideModal controller={controller} />
      <PauseModal controller={controller} />
      <ResultModal controller={controller} />
    </>
  );
}
