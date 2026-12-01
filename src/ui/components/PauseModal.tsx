import type { GameController } from '../../game/GameController.ts';
import { activeModal } from '../state.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface PauseModalProps {
  controller: GameController;
}

export function PauseModal({ controller }: PauseModalProps) {
  const open = activeModal.value === 'pause';

  return (
    <ModalDialog
      open={open}
      title="Mission Paused"
      closedby="closerequest"
      onClose={() => controller.resumeGame()}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '320px', margin: '8px auto' }}>
        <button
          type="button"
          class="btn btn-primary"
          autofocus
          onClick={() => controller.resumeGame()}
        >
          ▶ Resume Flight
        </button>
        <button
          type="button"
          class="btn btn-cyan"
          onClick={() => controller.restartCurrentRun()}
        >
          ↻ Restart Mission
        </button>
        <button
          type="button"
          class="btn btn-plate"
          onClick={() => controller.openModal('guide')}
        >
          📖 How to Play & Powerups
        </button>
        <button
          type="button"
          class="btn btn-plate"
          onClick={() => controller.openModal('settings')}
        >
          ⚙️ Settings
        </button>
        <button
          type="button"
          class="btn btn-danger"
          onClick={() => controller.startTitleShowcase()}
        >
          Quit to Title
        </button>
      </div>
    </ModalDialog>
  );
}
