import { useState } from 'preact/hooks';
import { ACHIEVEMENTS } from '../../game/config/hangar.ts';
import type { GameController } from '../../game/GameController.ts';
import { activeModal, saveSignal } from '../state.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface LeaderboardModalProps {
  controller: GameController;
}

type BoardTab = 'campaign' | 'endless' | 'achievements';

export function LeaderboardModal({ controller }: LeaderboardModalProps) {
  const open = activeModal.value === 'leaderboard';
  const save = saveSignal.value;
  const [tab, setTab] = useState<BoardTab>('campaign');

  const rows = tab === 'campaign' ? save.campaignScores : save.endlessScores;

  return (
    <ModalDialog
      open={open}
      title="Scores & Trophies"
      closedby="any"
      onClose={() => controller.closeModal()}
    >
      <div class="tab-row" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'campaign'}
          class={`tab-btn ${tab === 'campaign' ? 'active' : ''}`}
          onClick={() => setTab('campaign')}
        >
          Campaign Top 10
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'endless'}
          class={`tab-btn ${tab === 'endless' ? 'active' : ''}`}
          onClick={() => setTab('endless')}
        >
          Endless Top 10
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'achievements'}
          class={`tab-btn ${tab === 'achievements' ? 'active' : ''}`}
          onClick={() => setTab('achievements')}
        >
          Trophies ({save.achievements.length}/{ACHIEVEMENTS.length})
        </button>
      </div>

      {tab !== 'achievements' ? (
        rows.length === 0 ? (
          <p style={{ color: 'var(--muted-star)', textAlign: 'center', padding: '24px 0' }}>
            No flights logged yet — launch a mission to claim the top spot!
          </p>
        ) : (
          <table class="score-table tabular">
            <thead>
              <tr>
                <th>#</th>
                <th>Pilot</th>
                <th>Score</th>
                <th>Wave</th>
                <th>Mode</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.callsign}-${r.score}-${i}`}>
                  <td>{i + 1}</td>
                  <td style={{ fontWeight: 700, color: '#FFC72C' }}>{r.callsign}</td>
                  <td style={{ fontWeight: 700 }}>{r.score.toLocaleString()}</td>
                  <td>W{r.wave}</td>
                  <td style={{ textTransform: 'capitalize' }}>{r.difficulty}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : (
        <div class="achievement-list">
          {ACHIEVEMENTS.map((a) => {
            const done = save.achievements.includes(a.id);
            return (
              <div key={a.id} class={`achievement-item ${done ? '' : 'locked'}`}>
                <span style={{ fontSize: '1.5rem' }}>{a.badge}</span>
                <div>
                  <strong style={{ fontFamily: 'var(--font-display)', fontSize: '0.96rem' }}>
                    {a.title} {done ? '✓' : ''}
                  </strong>
                  <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: 'var(--muted-star)' }}>
                    {a.desc}
                  </p>
                  <span style={{ fontSize: '0.76rem', color: '#FFC72C', fontWeight: 700 }}>
                    Reward: 🥚 {a.rewardEggs}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ModalDialog>
  );
}
