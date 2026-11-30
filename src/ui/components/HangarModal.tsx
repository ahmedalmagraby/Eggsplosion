import { useEffect, useRef, useState } from 'preact/hooks';
import {
  CHASSIS_LIST,
  SKIN_LIST,
  TRAIL_LIST,
  getChassis,
  getSkin,
  getTrail,
} from '../../game/config/hangar.ts';
import type { GameController } from '../../game/GameController.ts';
import { drawShipPreviewCanvas } from '../../game/render/AtlasBaker.ts';
import { activeModal, saveSignal } from '../state.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface HangarModalProps {
  controller: GameController;
}

type HangarTab = 'chassis' | 'skins' | 'trails';

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/**
 * Golden Egg Hangar modal featuring a live inline Canvas2D spacecraft preview
 * (avoids top-layer WebGL occlusion and second WebGL context overhead on mobile).
 */
export function HangarModal({ controller }: HangarModalProps) {
  const open = activeModal.value === 'hangar';
  const save = saveSignal.value;
  const [tab, setTab] = useState<HangarTab>('chassis');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const start = performance.now();

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const size = 170;
      if (canvas.width !== size * dpr) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cur = saveSignal.value;
      const skin = getSkin(cur.equippedSkin);
      const trail = getTrail(cur.equippedTrail);
      const t = (now - start) / 1000;
      const bobY = Math.sin(t * 2.8) * 5;
      const trailOuter = trail.rainbow
        ? `hsl(${Math.round((t * 150) % 360)} 95% 60%)`
        : hexToCss(trail.outerHex);

      drawShipPreviewCanvas(
        ctx,
        size / 2,
        size / 2 + bobY,
        1.85,
        cur.equippedChassis,
        hexToCss(skin.primaryHex),
        hexToCss(skin.secondaryHex),
        hexToCss(skin.cockpitHex),
        trailOuter,
        hexToCss(trail.coreHex),
        t,
      );
      ctx.restore();
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  const equippedChassis = getChassis(save.equippedChassis);

  return (
    <ModalDialog
      open={open}
      title="Golden Egg Hangar"
      closedby="any"
      onClose={() => controller.closeModal()}
    >
      <div class="hangar-layout">
        <div class="hangar-preview-box">
          <canvas
            ref={canvasRef}
            class="hangar-preview-canvas"
            aria-label={`Live preview of ${equippedChassis.name}`}
          />
          <strong style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem' }}>
            {equippedChassis.name}
          </strong>
          <div class="egg-wallet-pill tabular">
            <span>🥚</span>
            <span>{save.goldenEggs.toLocaleString()} Eggs</span>
          </div>
        </div>

        <div>
          <div class="tab-row" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'chassis'}
              class={`tab-btn ${tab === 'chassis' ? 'active' : ''}`}
              onClick={() => setTab('chassis')}
            >
              Ship Chassis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'skins'}
              class={`tab-btn ${tab === 'skins' ? 'active' : ''}`}
              onClick={() => setTab('skins')}
            >
              Paint Skins
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'trails'}
              class={`tab-btn ${tab === 'trails' ? 'active' : ''}`}
              onClick={() => setTab('trails')}
            >
              Thruster Trails
            </button>
          </div>

          {tab === 'chassis' && (
            <div class="shop-grid">
              {CHASSIS_LIST.map((c) => {
                const owned = save.unlockedChassis.includes(c.id);
                const equipped = save.equippedChassis === c.id;
                const canAfford = save.goldenEggs >= c.cost;
                return (
                  <div key={c.id} class={`shop-card ${equipped ? 'equipped' : ''}`}>
                    <div>
                      <strong style={{ fontFamily: 'var(--font-display)' }}>{c.name}</strong>
                      <p style={{ margin: '5px 0 0', fontSize: '0.82rem', color: 'var(--muted-star)' }}>
                        {c.tagline}
                      </p>
                    </div>
                    <button
                      type="button"
                      class={`btn btn-sm ${equipped ? 'btn-cyan' : owned ? 'btn-plate' : 'btn-primary'}`}
                      disabled={!owned && !canAfford}
                      onClick={() => controller.selectChassis(c.id)}
                    >
                      {equipped ? 'Equipped' : owned ? 'Equip' : `🥚 ${c.cost}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'skins' && (
            <div class="shop-grid">
              {SKIN_LIST.map((s) => {
                const owned = save.unlockedSkins.includes(s.id);
                const equipped = save.equippedSkin === s.id;
                const canAfford = save.goldenEggs >= s.cost;
                return (
                  <div key={s.id} class={`shop-card ${equipped ? 'equipped' : ''}`}>
                    <div class="swatch-bar" style={{ background: s.cssSwatch }} />
                    <strong style={{ fontFamily: 'var(--font-display)' }}>{s.name}</strong>
                    <button
                      type="button"
                      class={`btn btn-sm ${equipped ? 'btn-cyan' : owned ? 'btn-plate' : 'btn-primary'}`}
                      disabled={!owned && !canAfford}
                      onClick={() => controller.selectSkin(s.id)}
                    >
                      {equipped ? 'Equipped' : owned ? 'Equip' : `🥚 ${s.cost}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'trails' && (
            <div class="shop-grid">
              {TRAIL_LIST.map((t) => {
                const owned = save.unlockedTrails.includes(t.id);
                const equipped = save.equippedTrail === t.id;
                const canAfford = save.goldenEggs >= t.cost;
                return (
                  <div key={t.id} class={`shop-card ${equipped ? 'equipped' : ''}`}>
                    <div class="swatch-bar" style={{ background: t.cssSwatch }} />
                    <strong style={{ fontFamily: 'var(--font-display)' }}>{t.name}</strong>
                    <button
                      type="button"
                      class={`btn btn-sm ${equipped ? 'btn-cyan' : owned ? 'btn-plate' : 'btn-primary'}`}
                      disabled={!owned && !canAfford}
                      onClick={() => controller.selectTrail(t.id)}
                    >
                      {equipped ? 'Equipped' : owned ? 'Equip' : `🥚 ${t.cost}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
