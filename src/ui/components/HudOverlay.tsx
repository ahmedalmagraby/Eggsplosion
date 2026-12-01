import { WEAPONS } from '../../game/config/weapons.ts';
import type { GameController } from '../../game/GameController.ts';
import {
  hudBossActive,
  hudBossHpRatio,
  hudBossName,
  hudChronoSec,
  hudComboMult,
  hudComboRatio,
  hudCoolHolding,
  hudFeverStarSec,
  hudFoodRatio,
  hudGoldenEggsRun,
  hudHeatRatio,
  hudHotSauceSec,
  hudLives,
  hudMagnetSec,
  hudMissiles,
  hudOverdrive,
  hudOverheated,
  hudScore,
  hudShieldActive,
  hudShieldSec,
  hudWaveLabel,
  hudWeaponId,
  hudWeaponLevel,
  hudWingmanSec,
  isTouchDevice,
} from '../state.ts';

interface HudOverlayProps {
  controller: GameController;
}

/**
 * Composite-only Combat HUD:
 * Binds Preact signals directly to leaf text and GPU-composited transform: scaleX() meters.
 * All interactive buttons carry data-hud-control and stopPropagation() so mobile steering
 * never conflicts with tapping Missile, Cool-Vent, or Pause.
 */
export function HudOverlay({ controller }: HudOverlayProps) {
  const lives = hudLives.value;
  const score = hudScore.value;
  const combo = hudComboMult.value;
  const comboRatio = Math.max(0, Math.min(1, hudComboRatio.value));
  const wCfg = WEAPONS[hudWeaponId.value];
  const wLvl = hudWeaponLevel.value;
  const overdrive = hudOverdrive.value;
  const heatRatio = Math.max(0, Math.min(1, hudHeatRatio.value));
  const overheated = hudOverheated.value;
  const foodRatio = Math.max(0, Math.min(1, hudFoodRatio.value));
  const missiles = hudMissiles.value;
  const shield = hudShieldActive.value;
  const shieldSec = hudShieldSec.value;
  const wingmanSec = hudWingmanSec.value;
  const hotSauceSec = hudHotSauceSec.value;
  const chronoSec = hudChronoSec.value;
  const magnetSec = hudMagnetSec.value;
  const feverStarSec = hudFeverStarSec.value;
  const bossActive = hudBossActive.value;
  const bossHp = Math.max(0, Math.min(1, hudBossHpRatio.value));
  const coolHolding = hudCoolHolding.value;
  const touch = isTouchDevice.value;

  const hearts = '♥'.repeat(Math.max(0, Math.min(6, lives)));
  const hasActiveBuffs =
    shieldSec > 0 ||
    wingmanSec > 0 ||
    hotSauceSec > 0 ||
    chronoSec > 0 ||
    magnetSec > 0 ||
    feverStarSec > 0;

  return (
    <div class="hud-layer">
      <div class="hud-top">
        <div class="hud-top-row">
          <div class="hud-cluster">
            <span class="hud-lives" aria-label={`${lives} lives`}>
              {hearts || '☠'}
            </span>
            {shield && <span title="Energy Shield Active">🛡️</span>}
            <span class="hud-score tabular">{score.toLocaleString()}</span>
            {combo > 1 && (
              <span class="hud-combo-wrap">
                <span class={`hud-combo-badge tabular ${combo >= 4 ? 'fever' : ''}`}>
                  ×{combo}
                </span>
                <span class="combo-decay-track" aria-hidden="true">
                  <span
                    class="combo-decay-fill"
                    style={{ transform: `scaleX(${comboRatio})` }}
                  />
                </span>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div class="hud-cluster">
              <span class="hud-wave-tag tabular">{hudWaveLabel.value}</span>
              <span class="tabular" style={{ fontSize: '0.82rem', color: '#FFC72C', fontWeight: 700 }}>
                🥚 {hudGoldenEggsRun.value}
              </span>
            </div>

            <button
              type="button"
              class="hud-pause-btn"
              data-hud-control="true"
              aria-label="Pause mission"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                controller.pauseGame();
              }}
            >
              ❚❚
            </button>
          </div>
        </div>

        {hasActiveBuffs && (
          <div class="hud-buffs-row" aria-label="Active powerups">
            {wingmanSec > 0 && (
              <span class={`hud-buff-pill cyan tabular ${wingmanSec <= 3 ? 'expiring' : ''}`}>
                🤖 {wingmanSec}s
              </span>
            )}
            {hotSauceSec > 0 && (
              <span class={`hud-buff-pill hot tabular ${hotSauceSec <= 3 ? 'expiring' : ''}`}>
                🔥 2× {hotSauceSec}s
              </span>
            )}
            {chronoSec > 0 && (
              <span class={`hud-buff-pill chrono tabular ${chronoSec <= 3 ? 'expiring' : ''}`}>
                ⏱️ {chronoSec}s
              </span>
            )}
            {magnetSec > 0 && (
              <span class={`hud-buff-pill magnet tabular ${magnetSec <= 3 ? 'expiring' : ''}`}>
                🧲 {magnetSec}s
              </span>
            )}
            {feverStarSec > 0 && (
              <span class={`hud-buff-pill fever tabular ${feverStarSec <= 3 ? 'expiring' : ''}`}>
                🌟 2× {feverStarSec}s
              </span>
            )}
            {shieldSec > 0 && (
              <span class={`hud-buff-pill cyan tabular ${shieldSec <= 3 ? 'expiring' : ''}`}>
                🛡️ {shieldSec}s
              </span>
            )}
          </div>
        )}

        {bossActive && (
          <div class="hud-boss-bar-wrap">
            <div class="hud-boss-name">{hudBossName.value}</div>
            <div class="meter-track">
              <div
                class="meter-fill boss"
                style={{ transform: `scaleX(${bossHp})` }}
              />
            </div>
          </div>
        )}
      </div>

      <div class="hud-bottom">
        <div class="hud-meters-box">
          <div class="hud-weapon-line">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <span class="weapon-emblem-dot" style={{ backgroundColor: wCfg.cssColor }}>
                {wCfg.emblem}
              </span>
              <span>{wCfg.name}</span>
            </span>
            <span class="tabular" style={{ color: overdrive ? '#FFC72C' : wCfg.cssColor }}>
              {overdrive ? 'MAX!' : `Lv.${wLvl}`}
            </span>
          </div>

          <div>
            <div class="hud-meter-label">
              <span>{overheated ? 'OVERHEATED!' : 'Barrel Heat'}</span>
              <span class="tabular">{Math.round(heatRatio * 100)}%</span>
            </div>
            <div class="meter-track">
              <div
                class={`meter-fill heat ${overheated ? 'overheated' : ''}`}
                style={{ transform: `scaleX(${heatRatio})` }}
              />
            </div>
          </div>

          <div>
            <div class="hud-meter-label">
              <span>Roast → Missile</span>
              <span class="tabular">{Math.round(foodRatio * 100)}%</span>
            </div>
            <div class="meter-track">
              <div
                class="meter-fill food"
                style={{ transform: `scaleX(${foodRatio})` }}
              />
            </div>
          </div>
        </div>

        <div class="hud-right-controls">
          {touch && (
            <button
              type="button"
              class={`hud-cool-btn ${coolHolding ? 'holding' : ''}`}
              data-hud-control="true"
              aria-label="Hold to vent weapon heat while dodging"
              onPointerDown={(e) => {
                e.stopPropagation();
                controller.setCoolHoldFromHud(true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                controller.setCoolHoldFromHud(false);
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                controller.setCoolHoldFromHud(false);
              }}
              onPointerLeave={() => controller.setCoolHoldFromHud(false)}
            >
              ❄️ Cool
            </button>
          )}

          <button
            type="button"
            class="hud-missile-btn"
            data-hud-control="true"
            disabled={missiles <= 0}
            aria-label={`Launch Mega-Missile (${missiles} remaining)`}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (missiles > 0) controller.triggerMissileFromHud();
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span>🚀</span>
            <span class="tabular" style={{ fontSize: '0.86rem' }}>
              ×{missiles}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
