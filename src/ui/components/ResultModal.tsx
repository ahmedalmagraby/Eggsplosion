import { useState } from 'preact/hooks';
import { STAR_SYSTEMS } from '../../game/config/campaigns.ts';
import type { GameController } from '../../game/GameController.ts';
import { activeModal, runSummary, saveSignal } from '../state.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface ResultModalProps {
  controller: GameController;
}

export function ResultModal({ controller }: ResultModalProps) {
  const open = activeModal.value === 'result';
  const summary = runSummary.value;
  const [callsign, setCallsign] = useState(saveSignal.value.settings.callsign || 'ACE');

  const hasNextSystem = Boolean(
    summary &&
      summary.victory &&
      summary.mode === 'campaign' &&
      summary.systemIndex + 1 < STAR_SYSTEMS.length,
  );

  return (
    <ModalDialog
      open={open && Boolean(summary)}
      title={summary?.victory ? 'System Liberated!' : 'Mission Ended'}
      closedby="closerequest"
      onClose={() => controller.exitRunResult()}
    >
      {summary && (
        <>
          {summary.victory && (
            <div style={{ textAlign: 'center', fontSize: '2.2rem', color: '#FFC72C', letterSpacing: '6px' }}>
              {'★'.repeat(summary.starsEarned) + '☆'.repeat(3 - summary.starsEarned)}
            </div>
          )}

          <div class="result-stats-grid tabular">
            <div class="stat-tile">
              <span>Final Score</span>
              <strong>{summary.score.toLocaleString()}</strong>
            </div>
            <div class="stat-tile">
              <span>Golden Eggs Earned</span>
              <strong>🥚 +{summary.goldenEggsEarned}</strong>
            </div>
            <div class="stat-tile">
              <span>Chickens Defeated</span>
              <strong>{summary.killsTotal}</strong>
            </div>
            <div class="stat-tile">
              <span>Peak Fever Combo</span>
              <strong>×{summary.maxCombo}</strong>
            </div>
          </div>

          {summary.isHighScore && !summary.submitted && (
            <form
              class="callsign-form"
              onSubmit={(e) => {
                e.preventDefault();
                controller.submitHighScore(callsign);
              }}
            >
              <label htmlFor="pilot-callsign" style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                New High Score! Pilot Tag:
              </label>
              <input
                id="pilot-callsign"
                class="callsign-input"
                maxLength={3}
                value={callsign}
                onInput={(e) => setCallsign(e.currentTarget.value.toUpperCase())}
              />
              <button type="submit" class="btn btn-primary btn-sm">
                Save Score
              </button>
            </form>
          )}

          {summary.submitted && (
            <p style={{ color: 'var(--emerald-neon)', fontWeight: 700, textAlign: 'center' }}>
              ✓ Score saved to local Hall of Fame!
            </p>
          )}

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center', marginTop: '14px' }}>
            {hasNextSystem && (
              <button
                type="button"
                class="btn btn-primary"
                autofocus
                onClick={() => controller.startCampaignSystem(summary.systemIndex + 1)}
              >
                Next Star System →
              </button>
            )}
            <button
              type="button"
              class={`btn ${hasNextSystem ? 'btn-cyan' : 'btn-primary'}`}
              onClick={() => controller.restartCurrentRun()}
            >
              Play Again
            </button>
            <button
              type="button"
              class="btn btn-plate"
              onClick={() => controller.openModal('hangar')}
            >
              🛸 Hangar
            </button>
            <button
              type="button"
              class="btn btn-plate"
              onClick={() => controller.exitRunResult()}
            >
              {summary.mode === 'campaign' ? 'Star Map' : 'Title Screen'}
            </button>
          </div>
        </>
      )}
    </ModalDialog>
  );
}
