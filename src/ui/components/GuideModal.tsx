import { useState } from 'preact/hooks';
import { BOSSES } from '../../game/config/bosses.ts';
import { STAR_SYSTEMS } from '../../game/config/campaigns.ts';
import { WEAPON_IDS, WEAPONS, type WeaponId } from '../../game/config/weapons.ts';
import type { GameController } from '../../game/GameController.ts';
import { activeModal } from '../state.ts';
import { ModalDialog } from './ModalDialog.tsx';

interface GuideModalProps {
  controller: GameController;
}

type GuideTab = 'basics' | 'weapons' | 'powerups' | 'bosses';

const WEAPON_TIPS: Record<WeaponId, { role: string; tip: string }> = {
  ion: {
    role: 'All-Rounder · Rapid Streams',
    tip: 'Clean cooling curve and reliable center DPS — great for learning Boss patterns.',
  },
  neutron: {
    role: 'Crowd Control · Wide Spread',
    tip: 'Sweeps full-width chicken rows at once; stand closer to shotgun high-HP armored targets.',
  },
  hyper: {
    role: 'Precision · Piercing Homing',
    tip: 'Bolts curve slightly toward targets and pierce multiple hens in vertical formations.',
  },
  voltaic: {
    role: 'Chain Lightning · +45% Solo Boss',
    tip: 'Arcs across nearby chickens automatically, and overcharges +45% when locked onto a solo Boss!',
  },
  vulcan: {
    role: 'Heavy Shredder · High Fire Rate',
    tip: 'Insane bullet density for melting Boss armor — watch your Barrel Heat or pair with Smart Heat Guard.',
  },
};

function PowerupIcon({ id }: { id: string }) {
  switch (id) {
    case 'wingman':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <circle cx="18" cy="18" r="15" fill="#1B2559" stroke="#120E24" stroke-width="2.5" />
          <polygon points="10.5,9 15,22 10.5,19.5 6,22" fill="#22E5FF" stroke="#120E24" stroke-width="2" stroke-linejoin="round" />
          <polygon points="25.5,9 30,22 25.5,19.5 21,22" fill="#22E5FF" stroke="#120E24" stroke-width="2" stroke-linejoin="round" />
          <circle cx="18" cy="18" r="3.2" fill="#FFC72C" stroke="#120E24" stroke-width="1.8" />
        </svg>
      );
    case 'hot_sauce':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <rect x="14" y="2.5" width="8" height="5.5" rx="2" fill="#28F08E" stroke="#120E24" stroke-width="2.2" />
          <path d="M14.5 8 H21.5 L23 13 Q27 16 26 27 Q26 33 18 33 Q10 33 10 27 Q9 16 13 13 Z" fill="#FF3B4D" stroke="#120E24" stroke-width="2.4" stroke-linejoin="round" />
          <path d="M18 16 Q23 21 21 26 Q18 29 15 26 Q13 21 18 16 Z" fill="#FFC72C" stroke="#120E24" stroke-width="1.8" />
        </svg>
      );
    case 'chrono':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <polygon points="10,7 26,7 20,18 26,29 10,29 16,18" fill="#9EF7FF" stroke="#120E24" stroke-width="2.4" stroke-linejoin="round" />
          <polygon points="13,28 23,28 18,21" fill="#FFC72C" />
          <polygon points="13.5,10 22.5,10 18,15.5" fill="#FFC72C" />
          <rect x="7" y="4" width="22" height="4.5" rx="2" fill="#FFC72C" stroke="#120E24" stroke-width="2.2" />
          <rect x="7" y="27.5" width="22" height="4.5" rx="2" fill="#FFC72C" stroke="#120E24" stroke-width="2.2" />
        </svg>
      );
    case 'magnet':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <path d="M8 9 H14.5 V20 A3.5 3.5 0 0 0 21.5 20 V9 H28 V20 A10 10 0 0 1 8 20 Z" fill="#FF3B7F" stroke="#120E24" stroke-width="2.4" stroke-linejoin="round" />
          <rect x="8.5" y="9" width="5.5" height="6" fill="#E6F2FF" stroke="#120E24" stroke-width="2" />
          <rect x="22" y="9" width="5.5" height="6" fill="#E6F2FF" stroke="#120E24" stroke-width="2" />
          <polyline points="12.5,6 18,3 23.5,6" fill="none" stroke="#22E5FF" stroke-width="2.4" stroke-linecap="round" />
        </svg>
      );
    case 'emp':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <circle cx="18" cy="18" r="14.5" fill="#7C3AED" stroke="#120E24" stroke-width="2.5" />
          <polygon points="20,6.5 11,19 17.5,19 15.5,29.5 25,16.5 18.5,16.5" fill="#22E5FF" stroke="#120E24" stroke-width="2" stroke-linejoin="round" />
        </svg>
      );
    case 'fever_star':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <polygon
            points="18,3 22.3,12.2 32.3,13.4 24.9,20.2 26.8,30.2 18,25.2 9.2,30.2 11.1,20.2 3.7,13.4 13.7,12.2"
            fill="#FFC72C"
            stroke="#120E24"
            stroke-width="2.4"
            stroke-linejoin="round"
          />
          <circle cx="16" cy="15" r="2.6" fill="#FFFFFF" />
        </svg>
      );
    case 'life':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <path d="M18 30 C5 21 5 10 12 8 C16 7 18 11 18 12 C18 11 20 7 24 8 C31 10 31 21 18 30 Z" fill="#28F08E" stroke="#120E24" stroke-width="2.4" stroke-linejoin="round" />
          <rect x="16.4" y="14" width="3.2" height="9.5" rx="1" fill="#FFFFFF" />
          <rect x="13.2" y="17.2" width="9.6" height="3.2" rx="1" fill="#FFFFFF" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <path d="M18 4 L30 9 L28 21 Q18 32 18 32 Q8 21 8 21 L6 9 Z" fill="#22E5FF" stroke="#120E24" stroke-width="2.4" stroke-linejoin="round" />
          <circle cx="18" cy="16" r="5" fill="#E6FBFF" />
        </svg>
      );
    case 'gift':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <rect x="6" y="10" width="24" height="20" rx="4" fill="#FF4655" stroke="#120E24" stroke-width="2.4" />
          <rect x="15.5" y="10" width="5" height="20" fill="#FFC72C" stroke="#120E24" stroke-width="1.6" />
          <rect x="6" y="17.5" width="24" height="5" fill="#FFC72C" stroke="#120E24" stroke-width="1.6" />
          <ellipse cx="14" cy="8" rx="4.5" ry="3" fill="#FFC72C" stroke="#120E24" stroke-width="2" />
          <ellipse cx="22" cy="8" rx="4.5" ry="3" fill="#FFC72C" stroke="#120E24" stroke-width="2" />
        </svg>
      );
    case 'roast':
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <ellipse cx="17" cy="20" rx="11.5" ry="8.5" fill="#D97724" stroke="#120E24" stroke-width="2.4" />
          <ellipse cx="14" cy="16.5" rx="5" ry="2.5" fill="#FFB84D" />
          <circle cx="29" cy="16" r="3.4" fill="#FFFFFF" stroke="#120E24" stroke-width="2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 36 36" class="guide-svg-icon" aria-hidden="true">
          <ellipse cx="18" cy="19" rx="10" ry="13" fill="#FFC72C" stroke="#120E24" stroke-width="2.4" />
          <ellipse cx="14.5" cy="14" rx="2.5" ry="4.5" fill="#FFFFFF" transform="rotate(-16 14.5 14)" />
        </svg>
      );
  }
}

const POWERUP_ITEMS = [
  {
    id: 'wingman',
    name: 'Wingman Drones',
    badge: '14s · Auto-Turrets',
    accent: '#22E5FF',
    desc: 'Deploys twin mini drones flanking your wings that auto-lock and fire homing plasma bolts at nearby chickens & Bosses.',
  },
  {
    id: 'hot_sauce',
    name: 'Spicy Hot-Sauce',
    badge: '10s · 2× Damage',
    accent: '#FF5722',
    desc: 'Doubles ALL weapon & Wingman Drone damage with fiery plasma trails — melts Armored Roosters and Boss phases.',
  },
  {
    id: 'chrono',
    name: 'Chrono Hourglass',
    badge: '7s · 40% Slow-Mo',
    accent: '#9EF7FF',
    desc: 'Slows chickens, Boss attacks, falling eggs, and hazards to 40% speed while your ship & weapons stay at 100%.',
  },
  {
    id: 'magnet',
    name: 'Super Magnet',
    badge: '12s · Arena Vacuum',
    accent: '#FF3B7F',
    desc: 'Pulls Golden Eggs, Roasts, Weapon Gifts, and powerups from across the arena straight into your ship.',
  },
  {
    id: 'emp',
    name: 'EMP Pulse',
    badge: 'Instant · Clear + Stun',
    accent: '#B788FF',
    desc: 'Unleashes an electric shockwave that vaporizes every enemy egg on screen, deals AoE damage, and stuns hens for 2.5s.',
  },
  {
    id: 'fever_star',
    name: 'Fever Star',
    badge: '10s · Lock + 2× Score',
    accent: '#FFC72C',
    desc: 'Freezes Combo Fever decay, guarantees at least ×2 combo, doubles points earned, and triggers extra Golden Egg drops!',
  },
  {
    id: 'life',
    name: 'Extra Life (1-UP)',
    badge: 'Instant · +1 Heart',
    accent: '#28F08E',
    desc: 'Restores +1 Ship Life (up to 6 max). Already at max lives? Grants +5,000 bonus points plus an 8s Energy Shield!',
  },
  {
    id: 'shield',
    name: 'Energy Shield',
    badge: '12s · Hit Absorb',
    accent: '#22E5FF',
    desc: 'Surrounds your interceptor in an energy dome that absorbs 1 full hit without losing a life, combo, or weapon level.',
  },
] as const;

const CORE_PICKUP_ITEMS = [
  {
    id: 'gift',
    name: 'Weapon Gift Box',
    badge: 'Lv.1 → 10 + Overdrive',
    accent: '#FF4655',
    desc: 'Matches your weapon to level it up (up to Lv.10!), or switches to that gift’s weapon at your current level. Collecting at Lv.10 triggers zero-heat MAX OVERDRIVE!',
  },
  {
    id: 'roast',
    name: 'Drumsticks (+1) & Roasts (+4)',
    badge: 'Crafts Mega-Missiles',
    accent: '#FFA726',
    desc: 'Fills your Roast Meter to build screen-clearing Egg-Cracker Mega-Missiles and racks up multiplied combo points.',
  },
  {
    id: 'golden_egg',
    name: 'Golden Eggs',
    badge: 'Hangar Currency',
    accent: '#FFC72C',
    desc: 'Saved permanently after every run! Spend Golden Eggs in the Hangar to unlock new Ship Chassis, Paint Skins, and Thruster Trails.',
  },
] as const;

export function GuideModal({ controller }: GuideModalProps) {
  const open = activeModal.value === 'guide';
  const [tab, setTab] = useState<GuideTab>('basics');

  return (
    <ModalDialog
      open={open}
      title="📖 Pilot's Field Guide"
      closedby="any"
      onClose={() => controller.closeModal()}
    >
      <div class="tab-bar" role="tablist" aria-label="Field guide sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'basics'}
          class={`tab-btn ${tab === 'basics' ? 'active' : ''}`}
          onClick={() => setTab('basics')}
        >
          🎮 Controls & Basics
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'weapons'}
          class={`tab-btn ${tab === 'weapons' ? 'active' : ''}`}
          onClick={() => setTab('weapons')}
        >
          🔫 Weapons
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'powerups'}
          class={`tab-btn ${tab === 'powerups' ? 'active' : ''}`}
          onClick={() => setTab('powerups')}
        >
          ✨ Powerups
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'bosses'}
          class={`tab-btn ${tab === 'bosses' ? 'active' : ''}`}
          onClick={() => setTab('bosses')}
        >
          👑 Bosses & Tips
        </button>
      </div>

      {tab === 'basics' && (
        <div class="guide-section">
          <div class="guide-hero-callout">
            <strong>Mission Objective:</strong> Blast through 5 waves per Star System, dodge incoming eggs &amp;
            diving hens, grab glowing Powerups &amp; Weapon Gifts, and topple each Galactic Poultry Boss!
          </div>

          <div class="guide-two-col">
            <div class="guide-card">
              <h4 class="guide-card-title">🖥️ PC / Keyboard &amp; Mouse</h4>
              <ul class="guide-key-list">
                <li>
                  <kbd>Mouse</kbd> or <kbd>WASD</kbd> / <kbd>Arrows</kbd>
                  <span>Pilot ship</span>
                </li>
                <li>
                  <kbd>Left-Click</kbd> or <kbd>Space</kbd>
                  <span>Fire weapons</span>
                </li>
                <li>
                  <kbd>Right-Click</kbd> or <kbd>Shift</kbd>
                  <span>Launch Mega-Missile</span>
                </li>
                <li>
                  <kbd>P</kbd> or <kbd>Esc</kbd>
                  <span>Pause mission</span>
                </li>
              </ul>
            </div>

            <div class="guide-card">
              <h4 class="guide-card-title">📱 Mobile &amp; Touch</h4>
              <ul class="guide-key-list">
                <li>
                  <kbd>Touch &amp; Drag</kbd>
                  <span>Steer smoothly &amp; Auto-Fire</span>
                </li>
                <li>
                  <kbd>🚀 Button</kbd> or <kbd>2-Finger Tap</kbd>
                  <span>Launch Mega-Missile</span>
                </li>
                <li>
                  <kbd>❄️ Cool</kbd>
                  <span>Hold to vent heat while dodging</span>
                </li>
                <li>
                  <kbd>❚❚ Button</kbd>
                  <span>Pause or open Guide</span>
                </li>
              </ul>
            </div>
          </div>

          <div class="guide-mechanics-grid">
            <div class="guide-card">
              <h4 class="guide-card-title">🔥 Barrel Heat &amp; Smart Guard</h4>
              <p class="guide-card-text">
                Sustained fire heats your barrel. Hitting 100% triggers a 1.55s overheat lockout.{' '}
                <strong>Smart Heat Guard</strong> (enabled by default in Settings) gently feathers shots near 91% so you
                never lock up mid-dodge.
              </p>
            </div>
            <div class="guide-card">
              <h4 class="guide-card-title">⚡ Combo Fever (×2 → ×8)</h4>
              <p class="guide-card-text">
                Chain rapid kills before the Fever bar drains to climb up to <strong>×8 Score</strong>. At{' '}
                <strong>×4 Fever+</strong>, your ship glows and chickens drop bonus Golden Eggs!
              </p>
            </div>
            <div class="guide-card">
              <h4 class="guide-card-title">🚀 Mega-Missiles</h4>
              <p class="guide-card-text">
                Collect Drumsticks and Whole Roasts to craft <strong>Egg-Cracker Missiles</strong> — one blast clears
                every egg on screen and deals massive AoE damage to chickens &amp; Bosses.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'weapons' && (
        <div class="guide-section">
          <div class="guide-hero-callout">
            <strong>Upgrade Loop:</strong> Grab a <strong>matching Weapon Gift</strong> to level up (Lv.1 → Lv.10).
            Grabbing a different color switches weapons while keeping your current level! At <strong>Lv.10</strong>,
            another matching gift unleashes <strong>MAX OVERDRIVE</strong> (zero heat + bonus firepower!).
          </div>

          <div class="guide-list-stack">
            {WEAPON_IDS.map((id) => {
              const cfg = WEAPONS[id];
              const meta = WEAPON_TIPS[id];
              return (
                <div class="guide-item-card" key={id}>
                  <span
                    class="guide-weapon-badge"
                    style={{ backgroundColor: cfg.cssColor }}
                    aria-hidden="true"
                  >
                    {cfg.emblem}
                  </span>
                  <div class="guide-item-copy">
                    <div class="guide-item-head">
                      <strong style={{ color: cfg.cssColor }}>{cfg.name}</strong>
                      <span class="guide-pill">{meta.role}</span>
                    </div>
                    <p class="guide-card-text">{cfg.description}</p>
                    <p class="guide-tip-line">💡 {meta.tip}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'powerups' && (
        <div class="guide-section">
          <h4 class="guide-subheading">✨ Tactical Powerups (Drop from Chickens, Armored Hens &amp; Supply UFOs)</h4>
          <div class="guide-powerup-grid">
            {POWERUP_ITEMS.map((item) => (
              <div class="guide-item-card" key={item.id}>
                <div class="guide-icon-frame" style={{ borderColor: item.accent }}>
                  <PowerupIcon id={item.id} />
                </div>
                <div class="guide-item-copy">
                  <div class="guide-item-head">
                    <strong>{item.name}</strong>
                    <span class="guide-pill" style={{ color: item.accent, borderColor: item.accent }}>
                      {item.badge}
                    </span>
                  </div>
                  <p class="guide-card-text">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <h4 class="guide-subheading">🍗 Core Arcade Drops</h4>
          <div class="guide-list-stack">
            {CORE_PICKUP_ITEMS.map((item) => (
              <div class="guide-item-card" key={item.id}>
                <div class="guide-icon-frame" style={{ borderColor: item.accent }}>
                  <PowerupIcon id={item.id} />
                </div>
                <div class="guide-item-copy">
                  <div class="guide-item-head">
                    <strong>{item.name}</strong>
                    <span class="guide-pill" style={{ color: item.accent, borderColor: item.accent }}>
                      {item.badge}
                    </span>
                  </div>
                  <p class="guide-card-text">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'bosses' && (
        <div class="guide-section">
          <h4 class="guide-subheading">🌌 5 Galactic Star Systems</h4>
          <div class="guide-list-stack">
            {STAR_SYSTEMS.map((sys) => (
              <div class="guide-item-card" key={sys.id}>
                <span class="guide-system-num" style={{ color: sys.accentCss }}>
                  S{sys.index + 1}
                </span>
                <div class="guide-item-copy">
                  <div class="guide-item-head">
                    <strong style={{ color: sys.accentCss }}>{sys.name}</strong>
                    <span class="guide-pill">Boss: {BOSSES[sys.bossId].name}</span>
                  </div>
                  <p class="guide-card-text">{sys.subtitle}</p>
                </div>
              </div>
            ))}
          </div>

          <h4 class="guide-subheading">🏆 Pro Pilot Tips</h4>
          <div class="guide-mechanics-grid">
            <div class="guide-card">
              <h4 class="guide-card-title">🛸 Hunt Supply UFOs</h4>
              <p class="guide-card-text">
                Sweeping poultry UFOs always drop a guaranteed <strong>Tactical Powerup</strong> — or a rare{' '}
                <strong>Extra Life (1-UP)</strong> when you’re low on hearts!
              </p>
            </div>
            <div class="guide-card">
              <h4 class="guide-card-title">⚠️ Watch Warning Triangles</h4>
              <p class="guide-card-text">
                Flashing top-edge triangles warn where Cosmic Asteroids and Egg-Comets are about to streak in. Sidestep
                early!
              </p>
            </div>
            <div class="guide-card">
              <h4 class="guide-card-title">⭐ Earning 3 Stars</h4>
              <p class="guide-card-text">
                Break Boss sub-parts for guaranteed Roasts &amp; Gifts, sweep up all Boss loot at victory, and finish
                with <strong>0 lives lost</strong> + high score for a <strong>3★ rating</strong>.
              </p>
            </div>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
