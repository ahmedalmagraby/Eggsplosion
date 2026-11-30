import type { SimEvent } from '../sim/types.ts';
import { MusicSequencer, type MusicTheme } from './MusicSequencer.ts';
import { SfxBank } from './SfxBank.ts';

export interface AudioVolumes {
  master: number; // 0..1
  music: number; // 0..1
  sfx: number; // 0..1
  muted: boolean;
}

export type AudioContextFactory = () => AudioContext;

/**
 * Procedural Web Audio Engine with:
 * - Permanent passive iOS Safari unlock handling both 'suspended' & 'interrupted' states
 * - Shared pre-allocated white/pink noise buffers (zero GC)
 * - Master DynamicsCompressorNode + independent Music/SFX buses + smooth 25% pause ducking
 * - Visibility suspend/resume with MusicSequencer lookahead clamping
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;

  private sfxBank: SfxBank | null = null;
  private sequencer: MusicSequencer | null = null;

  private volumes: AudioVolumes = {
    master: 0.85,
    music: 0.65,
    sfx: 0.9,
    muted: false,
  };
  private currentTheme: MusicTheme = 'title';
  private pausedDuck = false;
  private gestureAttached = false;
  private readonly contextFactory: AudioContextFactory;

  constructor(contextFactory?: AudioContextFactory) {
    this.contextFactory =
      contextFactory ??
      (() => {
        const Ctor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        return new Ctor();
      });
  }

  attachGlobalListeners(): void {
    if (this.gestureAttached || typeof window === 'undefined') return;
    this.gestureAttached = true;
    window.addEventListener('pointerdown', this.handleUserGesture, { passive: true });
    window.addEventListener('touchend', this.handleUserGesture, { passive: true });
    window.addEventListener('keydown', this.handleUserGesture, { passive: true });
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  detachGlobalListeners(): void {
    if (!this.gestureAttached || typeof window === 'undefined') return;
    this.gestureAttached = false;
    window.removeEventListener('pointerdown', this.handleUserGesture);
    window.removeEventListener('touchend', this.handleUserGesture);
    window.removeEventListener('keydown', this.handleUserGesture);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleUserGesture = (): void => {
    this.unlock();
  };

  private handleVisibilityChange = (): void => {
    if (!this.ctx) return;
    if (document.hidden) {
      this.sequencer?.pause();
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } else {
      // Attempt immediate resume; iOS 'interrupted' falls back cleanly to next user gesture
      this.unlock();
    }
  };

  ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const ctx = this.contextFactory();
      this.ctx = ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.14;

      const master = ctx.createGain();
      const music = ctx.createGain();
      const sfx = ctx.createGain();

      music.connect(master);
      sfx.connect(master);
      master.connect(comp);
      comp.connect(ctx.destination);

      this.masterGain = master;
      this.musicGain = music;
      this.sfxGain = sfx;

      this.whiteNoise = this.bakeNoiseBuffer(ctx, false);
      this.pinkNoise = this.bakeNoiseBuffer(ctx, true);

      this.sfxBank = new SfxBank(ctx, sfx, this.whiteNoise, this.pinkNoise);
      this.sequencer = new MusicSequencer(ctx, music, this.whiteNoise);
      this.sequencer.setTheme(this.currentTheme);

      this.applyVolumesImmediate();
      return ctx;
    } catch {
      return null;
    }
  }

  private bakeNoiseBuffer(ctx: AudioContext, pink: boolean): AudioBuffer {
    const length = Math.max(4096, Math.floor(ctx.sampleRate * 1.2));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.8));
      } else {
        data[i] = white;
      }
    }
    return buf;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const st = ctx.state as string;
    if (st === 'suspended' || st === 'interrupted') {
      void ctx
        .resume()
        .then(() => {
          this.sequencer?.resumeClamped();
        })
        .catch(() => {});
    } else if (st === 'running') {
      this.sequencer?.resumeClamped();
    }
  }

  setVolumes(partial: Partial<AudioVolumes>): void {
    this.volumes = { ...this.volumes, ...partial };
    this.applyVolumesImmediate();
  }

  getVolumes(): AudioVolumes {
    return { ...this.volumes };
  }

  setPausedDucking(paused: boolean): void {
    this.pausedDuck = paused;
    this.applyVolumesImmediate();
  }

  private applyVolumesImmediate(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const masterVal = this.volumes.muted ? 0.0001 : Math.max(0.0001, this.volumes.master);
    const duck = this.pausedDuck ? 0.25 : 1.0;
    const musicVal = Math.max(0.0001, this.volumes.music * duck);
    const sfxVal = Math.max(0.0001, this.volumes.sfx);

    this.masterGain.gain.setTargetAtTime(this.volumes.muted ? 0 : masterVal, now, 0.03);
    this.musicGain.gain.setTargetAtTime(musicVal, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(sfxVal, now, 0.03);
  }

  setTheme(theme: MusicTheme): void {
    this.currentTheme = theme;
    this.sequencer?.setTheme(theme);
  }

  playUiClick(confirm = false): void {
    if (this.volumes.muted) return;
    this.unlock();
    this.sfxBank?.playUi(confirm);
  }

  consumeEvents(events: readonly SimEvent[]): void {
    if (this.volumes.muted || !this.sfxBank || !this.ctx || this.ctx.state !== 'running') return;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      switch (ev.type) {
        case 'weapon_fire':
          this.sfxBank.playWeapon(ev.weaponId);
          break;
        case 'voltaic_zap':
          this.sfxBank.playWeapon('voltaic');
          break;
        case 'enemy_hit':
          if (ev.armored) this.sfxBank.playArmorPing();
          break;
        case 'armor_crack':
          this.sfxBank.playArmorPing(true);
          break;
        case 'enemy_kill':
          if (ev.isHazard) this.sfxBank.playExplosion(0.55);
          else this.sfxBank.playChickenSquawk();
          break;
        case 'pickup_collect':
          this.sfxBank.playPickup(ev.kind);
          break;
        case 'weapon_upgrade':
        case 'overdrive_trigger':
          this.sfxBank.playLevelUp();
          break;
        case 'overheat_start':
          this.sfxBank.playOverheatSteam();
          break;
        case 'missile_launch':
          this.sfxBank.playMissileLaunch();
          break;
        case 'missile_detonate':
          this.sfxBank.playExplosion(1.4);
          break;
        case 'player_hit':
          this.sfxBank.playPlayerHit(ev.shieldAbsorbed);
          break;
        case 'boss_warning':
          this.sfxBank.playBossWarning();
          this.setTheme('boss');
          break;
        case 'boss_part_break':
        case 'boss_phase':
          this.sfxBank.playExplosion(1.0);
          break;
        case 'boss_defeat':
          this.sfxBank.playExplosion(1.6);
          this.setTheme('victory');
          break;
        case 'wave_start':
          if (!ev.isBoss) this.setTheme('combat');
          break;
      }
    }
  }

  get activeVoices(): number {
    return this.sfxBank?.activeVoices ?? 0;
  }

  get sequencerNextNoteTime(): number {
    return this.sequencer?.debugNextNoteTime ?? 0;
  }

  destroy(): void {
    this.detachGlobalListeners();
    this.sequencer?.stop();
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
  }
}
