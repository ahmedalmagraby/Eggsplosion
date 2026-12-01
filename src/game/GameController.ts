import {
  COMBO_CONSTANTS,
  FIXED_DT,
  HEAT_CONSTANTS,
  MAX_FRAME_DT,
  type DifficultyId,
} from './config/constants.ts';
import type { ChassisId, SkinId, TrailId } from './config/hangar.ts';
import { AudioEngine } from './audio/AudioEngine.ts';
import { InputManager } from './input/InputManager.ts';
import { GameRenderer } from './render/Renderer.ts';
import { GameSimulation } from './sim/simulation.ts';
import type { SafeInsets, SimEvent } from './sim/types.ts';
import { SaveStore, type UserSettings } from './storage/SaveStore.ts';
import {
  achievementToast,
  activeModal,
  contextLostBanner,
  debugModeEnabled,
  debugTelemetry,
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
  runSummary,
  saveSignal,
  screenView,
  waveBanner,
} from '../ui/state.ts';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

/**
 * Runtime Bridge orchestrating the 60Hz fixed-timestep Simulation, PixiJS v8 Renderer,
 * Unified InputManager, Web Audio Engine, Defensive SaveStore, WakeLock & Preact Signals.
 */
export class GameController {
  readonly sim: GameSimulation;
  readonly renderer = new GameRenderer();
  readonly input = new InputManager();
  readonly audio = new AudioEngine();
  readonly save = new SaveStore();

  private rafId: number | null = null;
  private lastTimeMs = 0;
  private accumulator = 0;
  private hudSyncAccum = 0;
  private debugSyncAccum = 0;
  private bannerTimeout: ReturnType<typeof setTimeout> | null = null;
  private toastTimeout: ReturnType<typeof setTimeout> | null = null;
  private wakeLock: WakeLockSentinelLike | null = null;
  private lastLayout: 'portrait' | 'landscape' = 'landscape';
  private started = false;
  private swStatusText = 'checking';

  constructor() {
    this.sim = new GameSimulation(window.innerWidth, window.innerHeight, readSafeInsets());
    saveSignal.value = { ...this.save.getData() };
    isTouchDevice.value = window.matchMedia('(pointer: coarse)').matches;
    debugModeEnabled.value = new URLSearchParams(window.location.search).get('debug') === '1';
  }

  async boot(canvasRoot: HTMLElement): Promise<void> {
    if (this.started) return;
    this.started = true;

    const settings = this.save.getData().settings;

    await this.renderer.init(canvasRoot, settings.quality, {
      onResize: (w, h) => this.handleArenaResize(w, h),
      onContextLost: () => {
        contextLostBanner.value = true;
        if (screenView.value === 'playing' && !this.sim.state.paused) {
          this.pauseGame();
        }
      },
      onContextRestored: () => {
        contextLostBanner.value = false;
      },
    });

    this.applySettingsToSubsystems(settings);

    this.input.attach(canvasRoot);
    this.audio.attachGlobalListeners();

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onWindowBlur);

    this.startTitleShowcase();
    if (debugModeEnabled.value) {
      void this.refreshSwStatus();
    }

    this.lastTimeMs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private async refreshSwStatus(): Promise<void> {
    try {
      if (!('serviceWorker' in navigator)) {
        this.swStatusText = 'unsupported';
        return;
      }
      const reg = await navigator.serviceWorker.getRegistration();
      let cached = 0;
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const k of keys) {
          const c = await caches.open(k);
          cached += (await c.keys()).length;
        }
      }
      const state = reg?.active?.state ?? reg?.installing?.state ?? 'none';
      this.swStatusText = `SW:${state} Cache:${cached}`;
    } catch {
      this.swStatusText = 'SW:err';
    }
  }

  /** ?debug=1 QA helper: jump directly to System 1 Wave 3 Hazard Warning Triangles */
  debugJumpToHazards(): void {
    this.startCampaignSystem(0);
    this.sim.enemies.clear();
    this.sim.state.waveIndex = 1;
    this.sim.state.waveState = 'active';
    this.sim.state.hazardRemaining = 0;
    this.sim.state.ufoRemaining = 0;
  }

  /** ?debug=1 QA helper: jump directly to Boss #4 Phase 3 (Hatched Hyper-Phoenix) with Voltaic + x4 Combo */
  debugJumpToBoss4Phase3(): void {
    this.startCampaignSystem(3);
    const st = this.sim.state;
    this.sim.enemies.clear();
    st.waveIndex = 3;
    st.waveState = 'active';
    st.hazardRemaining = 0;
    st.ufoRemaining = 0;
    const p = st.players[0]!;
    p.weaponId = 'voltaic';
    p.weaponLevel = 8;
    p.invulnTimer = 30;
    // Fast-forward sim ~4 seconds until Boss #4 enters fighting state, then drop into Phase 3!
    const idle = {
      hasPointerTarget: false,
      targetX: 0,
      targetY: 0,
      deltaX: 0,
      deltaY: 0,
      axisX: 0,
      axisY: 0,
      firing: false,
      coolHold: false,
      launchMissile: false,
      smartHeatGuard: true,
    };
    for (let i = 0; i < 360; i++) {
      this.sim.step(idle, FIXED_DT);
      if (st.boss.active && st.boss.state === 'fighting') break;
    }
    if (st.boss.active) {
      st.boss.hp = Math.max(120, Math.round(st.boss.maxHp * 0.26));
      st.comboCount = 22;
      st.comboMultiplier = 4;
      st.comboTimer = 3.2;
      // Step once so Phase 2->3 transition fires cleanly
      this.sim.step({ ...idle, firing: true }, FIXED_DT);
      this.sim.step({ ...idle, firing: true }, FIXED_DT);
    }
    this.pushHudSignals();
  }

  /** ?debug=1 QA helper: trigger real WEBGL_lose_context -> 650ms -> restoreContext() */
  debugTestContextLoss(): void {
    const canvas = this.renderer.canvasElement;
    const gl =
      (this.renderer.app.renderer as unknown as { gl?: WebGL2RenderingContext }).gl ??
      canvas.getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (!ext) return;
    ext.loseContext();
    setTimeout(() => {
      ext.restoreContext();
    }, 650);
  }

  /** ?debug=1 QA helper: toggle emulated touch HUD controls & touch fire test */
  debugToggleTouchHud(): void {
    isTouchDevice.value = !isTouchDevice.value;
  }

  /** ?debug=1 QA helper: drop all 7 tactical powerups in a neat arc above the ship */
  debugSpawnAllPowerups(): void {
    if (screenView.value !== 'playing') {
      this.startCampaignSystem(0);
    }
    const p = this.sim.state.players[0]!;
    const arena = this.sim.state.arena;
    const cx = arena.playableLeft + (arena.playableRight - arena.playableLeft) * 0.5;
    const kinds = ['wingman', 'hot_sauce', 'chrono', 'magnet', 'emp', 'fever_star', 'life'] as const;
    const span = Math.min(420, (arena.playableRight - arena.playableLeft) * 0.72);
    for (let i = 0; i < kinds.length; i++) {
      const u = i / (kinds.length - 1) - 0.5;
      const pk = this.sim.spawnPickup(kinds[i]!, cx + u * span, Math.max(arena.playableTop + 70, p.y - 210), 'ion', 1);
      if (pk) {
        pk.vx = 0;
        pk.vy = 20;
      }
    }
  }

  private onVisibilityChange = (): void => {
    if (document.hidden && screenView.value === 'playing' && !this.sim.state.paused) {
      this.pauseGame();
    }
  };

  private onWindowBlur = (): void => {
    if (screenView.value === 'playing' && !this.sim.state.paused && activeModal.value === null) {
      this.pauseGame();
    }
  };

  private handleArenaResize(w: number, h: number): void {
    const prevLayout = this.lastLayout;
    const nextLayout = w < h ? 'portrait' : 'landscape';
    this.lastLayout = nextLayout;

    // Auto-pause gracefully if a mobile player rotates device mid-combat!
    if (
      prevLayout !== nextLayout &&
      screenView.value === 'playing' &&
      !this.sim.state.paused &&
      !this.sim.state.gameOver &&
      !this.sim.state.victory
    ) {
      this.pauseGame();
    }

    this.sim.resizeArena(w, h, readSafeInsets());
  }

  private applySettingsToSubsystems(s: UserSettings): void {
    this.audio.setVolumes({
      master: s.masterVolume,
      music: s.musicVolume,
      sfx: s.sfxVolume,
      muted: s.muted,
    });
    this.input.setOptions({
      pcAutoFire: s.pcAutoFire,
      smartHeatGuard: s.smartHeatGuard,
      touchMode: s.touchMode,
      touchSensitivity: s.touchSensitivity,
    });
    this.renderer.setQualitySetting(s.quality);
    this.renderer.setShakeMultiplier(s.screenShake);
    this.renderer.setStarfieldMode(s.starfieldMode);
  }

  updateSettings(partial: Partial<UserSettings>): void {
    const updated = this.save.updateSettings(partial);
    saveSignal.value = { ...updated };
    this.applySettingsToSubsystems(updated.settings);
  }

  startTitleShowcase(): void {
    const d = this.save.getData();
    this.releaseWakeLock();
    screenView.value = 'title';
    activeModal.value = null;
    runSummary.value = null;
    waveBanner.value = { visible: false, title: '', subtitle: '', isBoss: false };
    this.input.resetTransient();
    this.renderer.resetScene();
    this.renderer.setSystemPalette(0);
    this.audio.setPausedDucking(false);
    this.audio.setTheme('title');

    this.sim.resetRun({
      mode: 'title_bg',
      systemIndex: 0,
      difficulty: d.settings.difficulty,
      chassisId: d.equippedChassis,
      skinId: d.equippedSkin,
      trailId: d.equippedTrail,
    });
  }

  openGalaxyMap(): void {
    this.audio.playUiClick(false);
    screenView.value = 'galaxy_map';
    activeModal.value = null;
  }

  startCampaignSystem(systemIndex: number, difficulty?: DifficultyId): void {
    const d = this.save.getData();
    const diff = difficulty ?? d.settings.difficulty;
    if (difficulty && difficulty !== d.settings.difficulty) {
      this.updateSettings({ difficulty });
    }
    this.audio.unlock();
    this.audio.playUiClick(true);
    this.audio.setPausedDucking(false);
    this.audio.setTheme('combat');

    screenView.value = 'playing';
    activeModal.value = null;
    runSummary.value = null;
    this.input.resetTransient();
    this.renderer.resetScene();
    this.renderer.setSystemPalette(systemIndex);

    this.sim.resetRun({
      mode: 'campaign',
      systemIndex,
      difficulty: diff,
      chassisId: d.equippedChassis,
      skinId: d.equippedSkin,
      trailId: d.equippedTrail,
    });
    this.pushHudSignals();
    void this.requestWakeLock();
  }

  startEndlessMode(difficulty?: DifficultyId): void {
    const d = this.save.getData();
    const diff = difficulty ?? d.settings.difficulty;
    if (difficulty && difficulty !== d.settings.difficulty) {
      this.updateSettings({ difficulty });
    }
    this.audio.unlock();
    this.audio.playUiClick(true);
    this.audio.setPausedDucking(false);
    this.audio.setTheme('combat');

    screenView.value = 'playing';
    activeModal.value = null;
    runSummary.value = null;
    this.input.resetTransient();
    this.renderer.resetScene();
    this.renderer.setSystemPalette(0);

    this.sim.resetRun({
      mode: 'endless',
      systemIndex: 0,
      difficulty: diff,
      chassisId: d.equippedChassis,
      skinId: d.equippedSkin,
      trailId: d.equippedTrail,
    });
    this.pushHudSignals();
    void this.requestWakeLock();
  }

  restartCurrentRun(): void {
    const st = this.sim.state;
    if (st.mode === 'endless') {
      this.startEndlessMode(st.difficulty);
    } else {
      this.startCampaignSystem(st.systemIndex, st.difficulty);
    }
  }

  pauseGame(): void {
    if (screenView.value !== 'playing') return;
    if (this.sim.state.gameOver || this.sim.state.victory) {
      // Never soft-lock on a finished run: re-open Result modal or return to menu
      if (runSummary.value) {
        activeModal.value = 'result';
      } else {
        this.exitRunResult();
      }
      return;
    }
    this.sim.state.paused = true;
    this.input.resetTransient();
    this.audio.setPausedDucking(true);
    activeModal.value = 'pause';
    this.releaseWakeLock();
  }

  exitRunResult(): void {
    const wasCampaign = this.sim.state.mode === 'campaign';
    this.startTitleShowcase();
    if (wasCampaign) {
      screenView.value = 'galaxy_map';
    }
  }

  resumeGame(): void {
    if (screenView.value !== 'playing') return;
    this.sim.state.paused = false;
    this.audio.setPausedDucking(false);
    this.audio.unlock();
    activeModal.value = null;
    this.lastTimeMs = performance.now();
    this.accumulator = 0;
    void this.requestWakeLock();
  }

  triggerMissileFromHud(): void {
    this.audio.unlock();
    if (this.input.triggerHudMissile()) {
      this.vibrate(25);
    }
  }

  setCoolHoldFromHud(holding: boolean): void {
    this.input.setCoolHold(holding);
    hudCoolHolding.value = holding;
  }

  openModal(modal: 'hangar' | 'leaderboard' | 'settings' | 'guide'): void {
    this.audio.playUiClick(false);
    activeModal.value = modal;
  }

  closeModal(): void {
    this.audio.playUiClick(false);
    if (activeModal.value === 'pause') {
      this.resumeGame();
      return;
    }
    if (activeModal.value === 'result') {
      this.exitRunResult();
      return;
    }
    if (
      (activeModal.value === 'settings' || activeModal.value === 'guide') &&
      screenView.value === 'playing' &&
      this.sim.state.paused
    ) {
      activeModal.value = 'pause';
      return;
    }
    // If the user opened Hangar / Settings / Scores from the post-run Result screen, return cleanly to Result!
    if (
      screenView.value === 'playing' &&
      (this.sim.state.victory || this.sim.state.gameOver) &&
      runSummary.value !== null
    ) {
      activeModal.value = 'result';
      return;
    }
    activeModal.value = null;
  }

  selectChassis(id: ChassisId): boolean {
    const res = this.save.purchaseOrEquipChassis(id);
    if (res.ok) {
      this.audio.playUiClick(true);
      saveSignal.value = { ...this.save.getData() };
      if (this.sim.state.mode === 'title_bg') {
        this.sim.state.players[0]!.chassisId = id;
      }
    }
    return res.ok;
  }

  selectSkin(id: SkinId): boolean {
    const res = this.save.purchaseOrEquipSkin(id);
    if (res.ok) {
      this.audio.playUiClick(true);
      saveSignal.value = { ...this.save.getData() };
      if (this.sim.state.mode === 'title_bg') {
        this.sim.state.players[0]!.skinId = id;
      }
    }
    return res.ok;
  }

  selectTrail(id: TrailId): boolean {
    const res = this.save.purchaseOrEquipTrail(id);
    if (res.ok) {
      this.audio.playUiClick(true);
      saveSignal.value = { ...this.save.getData() };
      if (this.sim.state.mode === 'title_bg') {
        this.sim.state.players[0]!.trailId = id;
      }
    }
    return res.ok;
  }

  submitHighScore(callsignRaw: string): void {
    const summary = runSummary.value;
    if (!summary || summary.submitted) return;
    const callsign = callsignRaw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'ACE';
    this.save.updateSettings({ callsign });
    const mode = summary.mode === 'endless' ? 'endless' : 'campaign';
    this.save.recordHighScore(mode, {
      callsign,
      score: summary.score,
      wave: summary.waveReached,
      systemIndex: summary.systemIndex,
      difficulty: this.sim.state.difficulty,
      chassisId: this.save.getData().equippedChassis,
      dateIso: new Date().toISOString().slice(0, 10),
    });
    saveSignal.value = { ...this.save.getData() };
    runSummary.value = { ...summary, submitted: true };
    this.audio.playUiClick(true);
  }

  resetSaveData(): void {
    const fresh = this.save.resetAll();
    saveSignal.value = { ...fresh };
    this.applySettingsToSubsystems(fresh.settings);
    this.startTitleShowcase();
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.save.getData().settings.haptics) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // Unsupported on iOS Safari
    }
  }

  private async requestWakeLock(): Promise<void> {
    try {
      const wl = (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<WakeLockSentinelLike> } }).wakeLock;
      if (wl && !this.wakeLock) {
        this.wakeLock = await wl.request('screen');
      }
    } catch {
      // Ignore denied wake lock
    }
  }

  private releaseWakeLock(): void {
    if (this.wakeLock) {
      void this.wakeLock.release().catch(() => {});
      this.wakeLock = null;
    }
  }

  private handleSimEvents(events: readonly SimEvent[]): void {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      switch (ev.type) {
        case 'wave_start':
          this.renderer.setSystemPalette(this.sim.state.systemIndex);
          this.showWaveBanner(ev.title, ev.subtitle, ev.isBoss);
          break;
        case 'player_hit':
          this.vibrate(ev.shieldAbsorbed ? 30 : [40, 30, 80]);
          break;
        case 'missile_detonate':
          this.vibrate([35, 25, 65]);
          break;
        case 'emp_pulse':
          this.vibrate([20, 20, 45]);
          break;
        case 'achievement_trigger': {
          const res = this.save.unlockAchievement(ev.id);
          if (res?.unlockedNow) {
            saveSignal.value = { ...this.save.getData() };
            this.showAchievementToast(ev.id, res.badge, res.title, res.rewardEggs);
          }
          break;
        }
        case 'system_clear':
          this.save.addGoldenEggs(ev.goldenEggs);
          this.save.recordSystemClear(ev.systemIndex, ev.stars);
          saveSignal.value = { ...this.save.getData() };
          this.openRunResult(true);
          break;
        case 'game_over':
          this.save.addGoldenEggs(ev.goldenEggs);
          saveSignal.value = { ...this.save.getData() };
          this.openRunResult(false);
          break;
      }
    }
  }

  private showWaveBanner(title: string, subtitle: string, isBoss: boolean): void {
    if (this.bannerTimeout) clearTimeout(this.bannerTimeout);
    waveBanner.value = { visible: true, title, subtitle, isBoss };
    this.bannerTimeout = setTimeout(() => {
      waveBanner.value = { ...waveBanner.value, visible: false };
    }, isBoss ? 2200 : 1650);
  }

  private showAchievementToast(id: string, badge: string, title: string, rewardEggs: number): void {
    if (this.toastTimeout) clearTimeout(this.toastTimeout);
    achievementToast.value = { id, badge, title, rewardEggs };
    this.toastTimeout = setTimeout(() => {
      achievementToast.value = null;
    }, 3400);
  }

  private openRunResult(victory: boolean): void {
    this.releaseWakeLock();
    const st = this.sim.state;
    const mode = st.mode === 'endless' ? 'endless' : 'campaign';
    const board =
      mode === 'endless' ? this.save.getData().endlessScores : this.save.getData().campaignScores;
    const qualifies =
      st.score > 0 && (board.length < 10 || st.score > (board[board.length - 1]?.score ?? 0));

    runSummary.value = {
      victory,
      mode: st.mode,
      systemIndex: st.systemIndex,
      waveReached: st.waveIndex + 1,
      score: st.score,
      starsEarned: st.starsEarned,
      goldenEggsEarned: st.goldenEggsEarned,
      killsTotal: st.killsTotal,
      maxCombo: st.maxComboMultiplier,
      isHighScore: qualifies,
      submitted: false,
    };
    activeModal.value = 'result';
  }

  private pushHudSignals(): void {
    const st = this.sim.state;
    const p = st.players[0]!;
    hudScore.value = st.score;
    hudLives.value = p.lives;
    hudWeaponId.value = p.weaponId;
    hudWeaponLevel.value = p.weaponLevel;
    hudOverdrive.value = p.overdriveFreeTimer > 0;
    hudHeatRatio.value = p.heat / HEAT_CONSTANTS.max;
    hudOverheated.value = p.overheated;
    hudFoodRatio.value = Math.min(1, p.food / Math.max(1, p.foodRequired));
    hudMissiles.value = p.missiles;
    hudComboMult.value = st.comboMultiplier;
    hudComboRatio.value = st.comboCount > 0 ? Math.max(0, st.comboTimer / COMBO_CONSTANTS.decaySec) : 0;
    hudShieldActive.value = p.shieldTimer > 0;
    hudShieldSec.value = p.shieldTimer > 0 ? Math.ceil(p.shieldTimer) : 0;
    hudWingmanSec.value = p.wingmanTimer > 0 ? Math.ceil(p.wingmanTimer) : 0;
    hudHotSauceSec.value = p.hotSauceTimer > 0 ? Math.ceil(p.hotSauceTimer) : 0;
    hudChronoSec.value = p.chronoTimer > 0 ? Math.ceil(p.chronoTimer) : 0;
    hudMagnetSec.value = p.magnetTimer > 0 ? Math.ceil(p.magnetTimer) : 0;
    hudFeverStarSec.value = p.feverStarTimer > 0 ? Math.ceil(p.feverStarTimer) : 0;
    hudGoldenEggsRun.value = st.goldenEggsEarned;
    hudWaveLabel.value =
      st.mode === 'endless'
        ? `WAVE ${st.waveIndex + 1} · T${st.endlessTier}`
        : `WAVE ${st.waveIndex + 1} / ${st.waveTotal}`;

    hudBossActive.value = st.boss.active && st.boss.state !== 'dying';
    hudBossName.value = st.boss.name;
    hudBossHpRatio.value = st.boss.active ? Math.max(0, st.boss.hp / Math.max(1, st.boss.maxHp)) : 0;
  }

  private loop = (nowMs: number): void => {
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = Math.max(0, (nowMs - this.lastTimeMs) / 1000);
    this.lastTimeMs = nowMs;
    const frameDt = Math.min(MAX_FRAME_DT, rawDt);

    // Check Escape / P / Gamepad Start pause trigger
    if (this.input.consumePauseRequest() && screenView.value === 'playing') {
      if (this.sim.state.paused && activeModal.value === 'pause') {
        this.resumeGame();
      } else if (!this.sim.state.paused && activeModal.value === null) {
        this.pauseGame();
      }
    }

    if (!this.sim.state.paused) {
      this.accumulator += frameDt;
      let steps = 0;
      let anyHudDirty = false;

      while (this.accumulator >= FIXED_DT && steps < 4) {
        const snap = this.input.pollSnapshot(this.sim.state.arena, nowMs);
        const res = this.sim.step(snap, FIXED_DT);
        if (res.events.length > 0) {
          this.renderer.consumeEvents(
            res.events,
            this.sim.state.arena.worldWidth,
            this.sim.state.arena.worldHeight,
            this.sim.state.screenShakeReq,
          );
          this.audio.consumeEvents(res.events);
          this.handleSimEvents(res.events);
        }
        if (res.hudDirty) anyHudDirty = true;
        this.accumulator -= FIXED_DT;
        steps++;
      }

      if (steps >= 4) this.accumulator = 0;

      this.hudSyncAccum += frameDt;
      if (anyHudDirty && this.hudSyncAccum >= 0.05) {
        this.hudSyncAccum = 0;
        this.pushHudSignals();
      }
    }

    const alpha = this.sim.state.paused ? 1 : Math.min(1, this.accumulator / FIXED_DT);
    this.renderer.renderFrame(this.sim, alpha, frameDt || FIXED_DT);

    // Optional ?debug=1 Telemetry Overlay (~4Hz)
    if (debugModeEnabled.value) {
      this.debugSyncAccum += frameDt;
      if (this.debugSyncAccum >= 0.25) {
        this.debugSyncAccum = 0;
        void this.refreshSwStatus();
        const rt = this.renderer.getTelemetry();
        const lt = this.sim.state.lastTelemetry;
        const a = this.sim.state.arena;
        debugTelemetry.value = {
          ...rt,
          enemies: lt.activeEnemies,
          playerBullets: lt.activePlayerBullets,
          enemyBullets: lt.activeEnemyBullets,
          pickups: lt.activePickups,
          arenaDesc: `${a.layout} ${Math.round(a.worldWidth)}×${Math.round(a.worldHeight)}`,
          swStatus: this.swStatusText,
        };
      }
    }
  };

  destroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('blur', this.onWindowBlur);
    this.releaseWakeLock();
    this.input.detach();
    this.audio.destroy();
    this.renderer.destroy();
  }
}

function readSafeInsets(): SafeInsets {
  if (typeof window === 'undefined' || typeof getComputedStyle === 'undefined') {
    return { top: 0, right: 0, bottom: 0, left: 0 };
  }
  const s = getComputedStyle(document.documentElement);
  const parse = (prop: string): number => {
    const n = parseFloat(s.getPropertyValue(prop));
    return Number.isFinite(n) ? n : 0;
  };
  return {
    top: parse('--sat'),
    right: parse('--sar'),
    bottom: parse('--sab'),
    left: parse('--sal'),
  };
}
