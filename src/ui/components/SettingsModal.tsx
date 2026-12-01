import { useState } from 'preact/hooks';
import type { GameController } from '../../game/GameController.ts';
import type { StarfieldMode } from '../../game/render/NebulaBackdrop.ts';
import type { QualitySetting } from '../../game/render/Renderer.ts';
import type { TouchMoveMode } from '../../game/input/InputManager.ts';
import { activeModal, saveSignal } from '../state.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface SettingsModalProps {
  controller: GameController;
}

export function SettingsModal({ controller }: SettingsModalProps) {
  const open = activeModal.value === 'settings';
  const s = saveSignal.value.settings;
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <ModalDialog
      open={open}
      title="Settings"
      closedby="any"
      onClose={() => {
        setConfirmReset(false);
        controller.closeModal();
      }}
    >
      <div class="setting-row">
        <label htmlFor="set-master">Master Volume ({Math.round(s.masterVolume * 100)}%)</label>
        <input
          id="set-master"
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={s.masterVolume}
          onInput={(e) =>
            controller.updateSettings({ masterVolume: Number(e.currentTarget.value), muted: false })
          }
        />
      </div>

      <div class="setting-row">
        <label htmlFor="set-music">Music Volume ({Math.round(s.musicVolume * 100)}%)</label>
        <input
          id="set-music"
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={s.musicVolume}
          onInput={(e) => controller.updateSettings({ musicVolume: Number(e.currentTarget.value) })}
        />
      </div>

      <div class="setting-row">
        <label htmlFor="set-sfx">SFX Volume ({Math.round(s.sfxVolume * 100)}%)</label>
        <input
          id="set-sfx"
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={s.sfxVolume}
          onInput={(e) => controller.updateSettings({ sfxVolume: Number(e.currentTarget.value) })}
        />
      </div>

      <div class="setting-row">
        <label htmlFor="set-quality">Graphics Quality</label>
        <select
          id="set-quality"
          value={s.quality}
          style={{
            background: 'var(--cosmic-void)',
            border: '2px solid var(--comic-ink)',
            borderRadius: '10px',
            padding: '6px 10px',
          }}
          onChange={(e) =>
            controller.updateSettings({ quality: e.currentTarget.value as QualitySetting })
          }
        >
          <option value="auto">Auto 60FPS</option>
          <option value="ultra">Ultra (Bloom + 4-Octave Nebula)</option>
          <option value="balanced">Balanced (Mobile 60FPS)</option>
          <option value="battery">Battery Saver (1× DPR)</option>
        </select>
      </div>

      <div class="setting-row">
        <label htmlFor="set-stars">Background Stars</label>
        <select
          id="set-stars"
          value={s.starfieldMode}
          style={{
            background: 'var(--cosmic-void)',
            border: '2px solid var(--comic-ink)',
            borderRadius: '10px',
            padding: '6px 10px',
          }}
          onChange={(e) =>
            controller.updateSettings({ starfieldMode: e.currentTarget.value as StarfieldMode })
          }
        >
          <option value="calm">Calm Drift (Recommended)</option>
          <option value="static">Static Starfield</option>
          <option value="off">Off (Nebula Only)</option>
        </select>
      </div>

      <div class="setting-row">
        <label htmlFor="set-shake">Screen Shake</label>
        <select
          id="set-shake"
          value={String(s.screenShake)}
          style={{
            background: 'var(--cosmic-void)',
            border: '2px solid var(--comic-ink)',
            borderRadius: '10px',
            padding: '6px 10px',
          }}
          onChange={(e) => controller.updateSettings({ screenShake: Number(e.currentTarget.value) })}
        >
          <option value="1">100% Full Impact</option>
          <option value="0.5">50% Mild</option>
          <option value="0">Off</option>
        </select>
      </div>

      <div class="setting-row">
        <label htmlFor="set-heatguard">Smart Heat Guard (Auto-feather at 91%)</label>
        <input
          id="set-heatguard"
          type="checkbox"
          checked={s.smartHeatGuard}
          onChange={(e) => controller.updateSettings({ smartHeatGuard: e.currentTarget.checked })}
        />
      </div>

      <div class="setting-row">
        <label htmlFor="set-pcauto">PC Auto-Fire</label>
        <input
          id="set-pcauto"
          type="checkbox"
          checked={s.pcAutoFire}
          onChange={(e) => controller.updateSettings({ pcAutoFire: e.currentTarget.checked })}
        />
      </div>

      <div class="setting-row">
        <label htmlFor="set-touchmode">Mobile Touch Mode</label>
        <select
          id="set-touchmode"
          value={s.touchMode}
          style={{
            background: 'var(--cosmic-void)',
            border: '2px solid var(--comic-ink)',
            borderRadius: '10px',
            padding: '6px 10px',
          }}
          onChange={(e) =>
            controller.updateSettings({ touchMode: e.currentTarget.value as TouchMoveMode })
          }
        >
          <option value="relative">Relative Drag (Recommended)</option>
          <option value="absolute">Absolute Follow (+65px Offset)</option>
        </select>
      </div>

      <div class="setting-row">
        <label htmlFor="set-sens">
          Touch Reach Sensitivity ({s.touchSensitivity.toFixed(2)}×)
        </label>
        <input
          id="set-sens"
          type="range"
          min="0.8"
          max="1.8"
          step="0.05"
          value={s.touchSensitivity}
          onInput={(e) =>
            controller.updateSettings({ touchSensitivity: Number(e.currentTarget.value) })
          }
        />
      </div>

      <div class="setting-row">
        <label htmlFor="set-haptics">Mobile Haptics</label>
        <input
          id="set-haptics"
          type="checkbox"
          checked={s.haptics}
          onChange={(e) => controller.updateSettings({ haptics: e.currentTarget.checked })}
        />
      </div>

      <div style={{ marginTop: '18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
        {!confirmReset ? (
          <button
            type="button"
            class="btn btn-danger btn-sm"
            onClick={() => setConfirmReset(true)}
          >
            Reset Save Data
          </button>
        ) : (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              class="btn btn-danger btn-sm"
              onClick={() => {
                controller.resetSaveData();
                setConfirmReset(false);
              }}
            >
              Confirm Wipe
            </button>
            <button
              type="button"
              class="btn btn-plate btn-sm"
              autofocus
              onClick={() => setConfirmReset(false)}
            >
              Keep Save
            </button>
          </div>
        )}

        <button type="button" class="btn btn-cyan btn-sm" onClick={() => controller.closeModal()}>
          Done
        </button>
      </div>
    </ModalDialog>
  );
}
