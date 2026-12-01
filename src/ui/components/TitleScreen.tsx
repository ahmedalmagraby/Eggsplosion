import type { GameController } from '../../game/GameController.ts';
import { isTouchDevice, saveSignal } from '../state.ts';

interface TitleScreenProps {
  controller: GameController;
}

export function TitleScreen({ controller }: TitleScreenProps) {
  const save = saveSignal.value;
  const muted = save.settings.muted;
  const touch = isTouchDevice.value;

  return (
    <div class="title-screen">
      <div class="title-topbar">
        <button
          type="button"
          class="btn btn-plate btn-sm"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          onClick={() => controller.updateSettings({ muted: !muted })}
        >
          {muted ? '🔇 Muted' : '🔊 Sound On'}
        </button>

        <div class="egg-wallet-pill tabular" aria-label={`${save.goldenEggs} Golden Eggs`}>
          <span>🥚</span>
          <span>{save.goldenEggs.toLocaleString()}</span>
        </div>
      </div>

      <div class="title-center">
        <div class="title-art-card">
          <img
            src={`${import.meta.env.BASE_URL}art/title-banner.webp`}
            alt="Eggsplosion space interceptor dodging cosmic chickens"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
          <div class="title-logo-overlay">
            <h1 class="game-wordmark">EGGSPLOSION</h1>
            <p class="game-tagline">Galactic Poultry Defense</p>
          </div>
        </div>

        <div class="title-actions">
          <button
            type="button"
            class="btn btn-primary"
            onClick={() => controller.openGalaxyMap()}
          >
            🚀 Play Campaign
          </button>

          <div class="title-subrow">
            <button
              type="button"
              class="btn btn-cyan"
              onClick={() => controller.startEndlessMode()}
            >
              ♾️ Endless
            </button>
            <button
              type="button"
              class="btn btn-plate"
              onClick={() => controller.openModal('hangar')}
            >
              🛸 Hangar
            </button>
          </div>

          <div class="title-subrow">
            <button
              type="button"
              class="btn btn-plate btn-sm"
              onClick={() => controller.openModal('leaderboard')}
            >
              🏆 Scores & Trophies
            </button>
            <button
              type="button"
              class="btn btn-plate btn-sm"
              onClick={() => controller.openModal('settings')}
            >
              ⚙️ Settings
            </button>
          </div>

          <button
            type="button"
            class="btn btn-plate btn-sm"
            onClick={() => controller.openModal('guide')}
          >
            📖 How to Play & Powerups
          </button>
        </div>
      </div>

      <div class="title-footer-hint">
        {touch
          ? 'Touch & drag anywhere to steer & auto-fire • Tap Missile or 2 fingers for Mega-Missile'
          : 'Mouse or WASD to pilot • Left-Click / Space to fire • Right-Click / Shift for Mega-Missile'}
      </div>
    </div>
  );
}
