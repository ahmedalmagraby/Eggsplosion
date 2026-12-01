import type { WeaponId } from '../config/weapons.ts';
import type { PickupKind } from '../sim/types.ts';

const MAX_VOICES = 16;
const WEAPON_GATE_SEC = 0.05;
const CLUCK_GATE_SEC = 0.065;

/**
 * Zero-asset procedural SFX bank with strict voice capping (<= 16 voices),
 * per-weapon trigger gating, safe 0.0001 exponential ramps, and formant chicken squawks.
 */
export class SfxBank {
  private readonly ctx: AudioContext;
  private readonly out: GainNode;
  private readonly whiteNoise: AudioBuffer;
  private readonly pinkNoise: AudioBuffer;

  private _activeVoices = 0;
  private lastWeaponTime = -1;
  private lastCluckTime = -1;
  private lastPingTime = -1;

  constructor(
    ctx: AudioContext,
    out: GainNode,
    whiteNoise: AudioBuffer,
    pinkNoise: AudioBuffer,
  ) {
    this.ctx = ctx;
    this.out = out;
    this.whiteNoise = whiteNoise;
    this.pinkNoise = pinkNoise;
  }

  get activeVoices(): number {
    return this._activeVoices;
  }

  private tryReserveVoice(): boolean {
    if (this._activeVoices >= MAX_VOICES) return false;
    this._activeVoices++;
    return true;
  }

  private releaseVoice = (): void => {
    this._activeVoices = Math.max(0, this._activeVoices - 1);
  };

  private jitter(): number {
    return 0.92 + Math.random() * 0.16;
  }

  private safeRampOut(gain: GainNode, startVal: number, startTime: number, endTime: number): void {
    const safeStart = Math.max(0.0001, startVal);
    gain.gain.setValueAtTime(safeStart, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, Math.max(startTime + 0.015, endTime));
    gain.gain.setValueAtTime(0, Math.max(startTime + 0.02, endTime + 0.005));
  }

  playWeapon(weaponId: WeaponId): void {
    const now = this.ctx.currentTime;
    if (now - this.lastWeaponTime < WEAPON_GATE_SEC) return;
    if (!this.tryReserveVoice()) return;
    this.lastWeaponTime = now;

    const jit = this.jitter();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.out);

    let dur = 0.09;
    switch (weaponId) {
      case 'ion':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(920 * jit, now);
        osc.frequency.exponentialRampToValueAtTime(240 * jit, now + 0.085);
        this.safeRampOut(gain, 0.14, now, now + 0.085);
        dur = 0.095;
        break;
      case 'neutron':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(560 * jit, now);
        osc.frequency.exponentialRampToValueAtTime(165 * jit, now + 0.1);
        this.safeRampOut(gain, 0.2, now, now + 0.1);
        dur = 0.11;
        break;
      case 'hyper':
        osc.type = 'square';
        osc.frequency.setValueAtTime(420 * jit, now);
        osc.frequency.exponentialRampToValueAtTime(105 * jit, now + 0.13);
        this.safeRampOut(gain, 0.15, now, now + 0.13);
        dur = 0.14;
        break;
      case 'voltaic':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(1480 * jit, now);
        osc.frequency.setValueAtTime(980 * jit, now + 0.03);
        osc.frequency.exponentialRampToValueAtTime(520 * jit, now + 0.075);
        this.safeRampOut(gain, 0.12, now, now + 0.075);
        dur = 0.085;
        break;
      case 'vulcan':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340 * jit, now);
        osc.frequency.exponentialRampToValueAtTime(95 * jit, now + 0.055);
        this.safeRampOut(gain, 0.16, now, now + 0.055);
        dur = 0.065;
        break;
    }

    osc.onended = this.releaseVoice;
    osc.start(now);
    osc.stop(now + dur);
  }

  /**
   * Comical Chicken Invaders formant-filtered cluck/squawk!
   */
  playChickenSquawk(): void {
    const now = this.ctx.currentTime;
    if (now - this.lastCluckTime < CLUCK_GATE_SEC) return;
    if (!this.tryReserveVoice()) return;
    this.lastCluckTime = now;

    const jit = this.jitter();
    const osc = this.ctx.createOscillator();
    const formant = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    // Expressive poultry pitch arc: "bawk-AWK!"
    osc.frequency.setValueAtTime(520 * jit, now);
    osc.frequency.exponentialRampToValueAtTime(960 * jit, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(360 * jit, now + 0.16);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(1350 * jit, now);
    formant.Q.value = 3.8;

    this.safeRampOut(gain, 0.28, now, now + 0.165);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(this.out);

    osc.onended = this.releaseVoice;
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playArmorPing(crack = false): void {
    const now = this.ctx.currentTime;
    if (!crack && now - this.lastPingTime < 0.06) return;
    if (!this.tryReserveVoice()) return;
    this.lastPingTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = crack ? 1850 : 1380;
    osc.frequency.setValueAtTime(base * this.jitter(), now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + (crack ? 0.16 : 0.08));
    this.safeRampOut(gain, crack ? 0.24 : 0.12, now, now + (crack ? 0.16 : 0.08));

    osc.connect(gain);
    gain.connect(this.out);
    osc.onended = this.releaseVoice;
    osc.start(now);
    osc.stop(now + (crack ? 0.18 : 0.095));
  }

  playExplosion(scale = 1.0): void {
    const now = this.ctx.currentTime;
    // Sub-bass punch
    if (this.tryReserveVoice()) {
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(135, now);
      sub.frequency.exponentialRampToValueAtTime(26, now + 0.34 * scale);
      this.safeRampOut(subGain, Math.min(0.45, 0.3 * scale), now, now + 0.36 * scale);
      sub.connect(subGain);
      subGain.connect(this.out);
      sub.onended = this.releaseVoice;
      sub.start(now);
      sub.stop(now + 0.38 * scale);
    }

    // Filtered pink noise blast
    if (this.tryReserveVoice()) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkNoise;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1600, now);
      filt.frequency.exponentialRampToValueAtTime(180, now + 0.42 * scale);
      const gain = this.ctx.createGain();
      this.safeRampOut(gain, Math.min(0.38, 0.26 * scale), now, now + 0.42 * scale);

      src.connect(filt);
      filt.connect(gain);
      gain.connect(this.out);
      src.onended = this.releaseVoice;
      src.start(now);
      src.stop(now + 0.45 * scale);
    }
  }

  playPickup(kind: PickupKind): void {
    const now = this.ctx.currentTime;
    if (kind === 'life' || kind === 'fever_star' || kind === 'wingman') {
      // Celebratory 3-note fanfare
      const notes =
        kind === 'life'
          ? [523.25, 659.25, 783.99, 1046.5]
          : kind === 'fever_star'
            ? [587.33, 739.99, 880, 1174.66]
            : [440, 554.37, 659.25];
      for (let i = 0; i < notes.length; i++) {
        if (!this.tryReserveVoice()) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = kind === 'fever_star' ? 'sine' : 'triangle';
        const t0 = now + i * 0.05;
        osc.frequency.setValueAtTime(notes[i]!, t0);
        this.safeRampOut(gain, 0.2, t0, t0 + 0.16);
        osc.connect(gain);
        gain.connect(this.out);
        osc.onended = this.releaseVoice;
        osc.start(t0);
        osc.stop(t0 + 0.18);
      }
      return;
    }

    if (!this.tryReserveVoice()) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === 'chrono') {
      // Time-warp crystalline downward slow-mo sweep
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(290, now + 0.3);
      this.safeRampOut(gain, 0.24, now, now + 0.32);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.34);
      return;
    }

    if (kind === 'hot_sauce') {
      // Fiery turbo power-up swell
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.22);
      this.safeRampOut(gain, 0.2, now, now + 0.24);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.26);
      return;
    }

    if (kind === 'magnet') {
      // Resonant magnetic hum chime
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.exponentialRampToValueAtTime(784, now + 0.18);
      this.safeRampOut(gain, 0.22, now, now + 0.22);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.24);
      return;
    }

    if (kind === 'emp') {
      // Electric EMP discharge pulse
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1240, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.34);
      this.safeRampOut(gain, 0.28, now, now + 0.36);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.38);
      return;
    }

    osc.type = kind === 'golden_egg' || kind === 'shield' ? 'sine' : 'triangle';

    if (kind === 'roast') {
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.06);
      osc.frequency.setValueAtTime(784, now + 0.12);
      this.safeRampOut(gain, 0.24, now, now + 0.24);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      const startF = kind === 'golden_egg' ? 880 : 620;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(startF * 1.45, now + 0.11);
      this.safeRampOut(gain, 0.18, now, now + 0.12);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.13);
    }
  }

  playLevelUp(): void {
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      if (!this.tryReserveVoice()) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(notes[i]!, t0);
      this.safeRampOut(gain, 0.22, t0, t0 + 0.18);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(t0);
      osc.stop(t0 + 0.2);
    }
  }

  playOverheatSteam(): void {
    const now = this.ctx.currentTime;
    if (!this.tryReserveVoice()) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteNoise;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(2400, now);
    filt.Q.value = 1.6;
    const gain = this.ctx.createGain();
    this.safeRampOut(gain, 0.22, now, now + 0.45);

    src.connect(filt);
    filt.connect(gain);
    gain.connect(this.out);
    src.onended = this.releaseVoice;
    src.start(now);
    src.stop(now + 0.48);
  }

  playMissileLaunch(): void {
    const now = this.ctx.currentTime;
    if (!this.tryReserveVoice()) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.35);
    this.safeRampOut(gain, 0.24, now, now + 0.38);
    osc.connect(gain);
    gain.connect(this.out);
    osc.onended = this.releaseVoice;
    osc.start(now);
    osc.stop(now + 0.4);
  }

  playPlayerHit(shieldAbsorbed: boolean): void {
    if (shieldAbsorbed) {
      const now = this.ctx.currentTime;
      if (!this.tryReserveVoice()) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.26);
      this.safeRampOut(gain, 0.28, now, now + 0.28);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      this.playExplosion(1.25);
    }
  }

  playBossWarning(): void {
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      if (!this.tryReserveVoice()) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      const t0 = now + i * 0.38;
      osc.frequency.setValueAtTime(310, t0);
      osc.frequency.linearRampToValueAtTime(490, t0 + 0.16);
      osc.frequency.linearRampToValueAtTime(290, t0 + 0.32);
      this.safeRampOut(gain, 0.24, t0, t0 + 0.34);
      osc.connect(gain);
      gain.connect(this.out);
      osc.onended = this.releaseVoice;
      osc.start(t0);
      osc.stop(t0 + 0.36);
    }
  }

  playUi(confirm: boolean): void {
    const now = this.ctx.currentTime;
    if (!this.tryReserveVoice()) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(confirm ? 660 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(confirm ? 990 : 580, now + 0.065);
    this.safeRampOut(gain, 0.16, now, now + 0.07);
    osc.connect(gain);
    gain.connect(this.out);
    osc.onended = this.releaseVoice;
    osc.start(now);
    osc.stop(now + 0.08);
  }
}
