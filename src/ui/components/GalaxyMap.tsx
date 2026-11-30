import { BOSSES } from '../../game/config/bosses.ts';
import { STAR_SYSTEMS } from '../../game/config/campaigns.ts';
import { DIFFICULTIES, type DifficultyId } from '../../game/config/constants.ts';
import type { GameController } from '../../game/GameController.ts';
import { saveSignal } from '../state.ts';

interface GalaxyMapProps {
  controller: GameController;
}

const DIFF_ORDER: readonly DifficultyId[] = ['recruit', 'veteran', 'superstar'];

export function GalaxyMap({ controller }: GalaxyMapProps) {
  const save = saveSignal.value;
  const activeDiff = save.settings.difficulty;

  return (
    <div class="galaxy-screen">
      <div class="galaxy-header">
        <button
          type="button"
          class="btn btn-plate btn-sm"
          onClick={() => controller.startTitleShowcase()}
        >
          ← Back
        </button>

        <h1 class="galaxy-heading">Galactic Star Map</h1>

        <div class="egg-wallet-pill tabular">
          <span>🥚</span>
          <span>{save.goldenEggs.toLocaleString()}</span>
        </div>
      </div>

      <div class="difficulty-bar" role="group" aria-label="Mission difficulty">
        {DIFF_ORDER.map((id) => {
          const cfg = DIFFICULTIES[id];
          return (
            <button
              key={id}
              type="button"
              class={`diff-pill ${activeDiff === id ? 'active' : ''}`}
              title={cfg.subtitle}
              onClick={() => controller.updateSettings({ difficulty: id })}
            >
              {cfg.label} ({Math.round(cfg.scoreMul * 100)}% Score)
            </button>
          );
        })}
      </div>

      <div class="system-grid">
        {STAR_SYSTEMS.map((sys) => {
          const unlocked = sys.index < save.unlockedSystems;
          const stars = save.systemStars[sys.index] ?? 0;
          const boss = BOSSES[sys.bossId];
          const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);

          return (
            <article key={sys.id} class={`system-card ${unlocked ? '' : 'locked'}`}>
              <div class="system-poster" style={{ borderColor: sys.accentCss }}>
                <img
                  src={`${import.meta.env.BASE_URL}${boss.portraitPath}`}
                  alt={`Boss ${boss.name}`}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = 'none';
                  }}
                />
                <span class="system-poster-badge" style={{ color: sys.accentCss }}>
                  System {sys.index + 1}
                </span>
                <span class="system-stars" style={{ color: '#FFC72C' }} aria-label={`${stars} of 3 stars`}>
                  {starStr}
                </span>
              </div>

              <div>
                <h3 style={{ color: sys.accentCss }}>{sys.name}</h3>
                <p>{sys.subtitle}</p>
                <p style={{ marginTop: '4px', color: '#F7F9FF', fontWeight: 600 }}>
                  Boss: {boss.name}
                </p>
              </div>

              <button
                type="button"
                class={`btn ${unlocked ? 'btn-primary' : 'btn-plate'} btn-sm`}
                disabled={!unlocked}
                onClick={() => controller.startCampaignSystem(sys.index, activeDiff)}
              >
                {unlocked ? 'Launch Mission' : `Clear System ${sys.index} to Unlock`}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
