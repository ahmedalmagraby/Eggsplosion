export type MusicTheme = 'title' | 'combat' | 'boss' | 'victory';

interface PatternData {
  bass: readonly number[];
  lead: readonly number[];
}

/**
 * Constant steady 120 BPM cosmic-arcade tempo across all game states (never speeds up
 * or climbs into shrill high frequencies during waves or boss fights).
 */
const CONSTANT_BPM = 120;
const STEP_DUR_SEC = 60 / CONSTANT_BPM / 4; // 0.125s per 16th-note step

const PATTERNS: Record<MusicTheme, PatternData> = {
  title: {
    bass: [130.81, 0, 130.81, 0, 146.83, 0, 164.81, 0, 174.61, 0, 164.81, 0, 146.83, 0, 130.81, 0],
    lead: [329.63, 0, 392.0, 0, 440.0, 0, 392.0, 0, 349.23, 0, 329.63, 0, 293.66, 0, 329.63, 0],
  },
  combat: {
    bass: [130.81, 0, 130.81, 146.83, 164.81, 0, 164.81, 146.83, 174.61, 0, 174.61, 164.81, 146.83, 0, 196.0, 164.81],
    lead: [329.63, 0, 392.0, 329.63, 440.0, 0, 392.0, 0, 349.23, 0, 392.0, 349.23, 329.63, 0, 293.66, 0],
  },
  boss: {
    bass: [110.0, 0, 110.0, 130.81, 146.83, 0, 130.81, 110.0, 130.81, 0, 146.83, 130.81, 110.0, 0, 146.83, 130.81],
    lead: [329.63, 0, 349.23, 329.63, 392.0, 0, 349.23, 0, 329.63, 0, 293.66, 329.63, 349.23, 0, 329.63, 0],
  },
  victory: {
    bass: [130.81, 0, 164.81, 0, 174.61, 0, 196.0, 0, 174.61, 0, 164.81, 0, 146.83, 0, 130.81, 0],
    lead: [392.0, 0, 440.0, 0, 523.25, 0, 440.0, 0, 392.0, 0, 349.23, 0, 329.63, 0, 392.0, 0],
  },
};

/**
 * Lookahead procedural space-arcade music sequencer (25ms tick, 100ms lookahead)
 * running at a smooth, constant 120 BPM with warm mid-register tones.
 */
export class MusicSequencer {
  private readonly ctx: AudioContext;
  private readonly out: GainNode;
  private readonly noiseBuf: AudioBuffer;

  private theme: MusicTheme = 'title';
  private timerId: ReturnType<typeof setInterval> | null = null;
  private stepIdx = 0;
  private nextNoteTime = 0;
  private running = false;

  constructor(ctx: AudioContext, out: GainNode, noiseBuf: AudioBuffer) {
    this.ctx = ctx;
    this.out = out;
    this.noiseBuf = noiseBuf;
  }

  get debugNextNoteTime(): number {
    return this.nextNoteTime;
  }

  get bpm(): number {
    return CONSTANT_BPM;
  }

  setTheme(theme: MusicTheme): void {
    if (this.theme === theme) return;
    // Keep stepIdx continuous so transitions stay seamlessly locked to the same steady pulse!
    this.theme = theme;
  }

  resumeClamped(): void {
    const now = this.ctx.currentTime;
    // CRITICAL: Clamp stale nextNoteTime after tab-hide / iOS audio interruption!
    if (!this.running || this.nextNoteTime < now - 0.05) {
      this.nextNoteTime = now + 0.05;
    }
    this.running = true;
    if (this.timerId === null) {
      this.timerId = setInterval(() => this.tick(), 25);
    }
  }

  pause(): void {
    this.running = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  stop(): void {
    this.pause();
    this.stepIdx = 0;
  }

  /** Exposed for unit tests to verify clamped scheduling */
  tick(): void {
    if (!this.running || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.05;
    }
    const pat = PATTERNS[this.theme];

    let scheduled = 0;
    while (this.nextNoteTime < now + 0.1 && scheduled < 8) {
      this.scheduleStep(this.stepIdx, this.nextNoteTime, STEP_DUR_SEC, pat);
      this.nextNoteTime += STEP_DUR_SEC;
      this.stepIdx = (this.stepIdx + 1) % 16;
      scheduled++;
    }
  }

  private scheduleStep(step: number, time: number, dur: number, pat: PatternData): void {
    const bassFreq = pat.bass[step] ?? 0;
    if (bassFreq > 0) {
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassFreq, time);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(420, time);
      g.gain.setValueAtTime(0.095, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 1.4);
      g.gain.setValueAtTime(0, time + dur * 1.45);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.out);
      osc.start(time);
      osc.stop(time + dur * 1.5);
    }

    const leadFreq = pat.lead[step] ?? 0;
    if (leadFreq > 0) {
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(leadFreq, time);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(1400, time);
      g.gain.setValueAtTime(0.068, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 1.55);
      g.gain.setValueAtTime(0, time + dur * 1.6);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.out);
      osc.start(time);
      osc.stop(time + dur * 1.65);
    }

    // Soft steady kick on beats 1/5/9/13 & gentle brushed off-beat hat
    if (step % 4 === 0) {
      const kick = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(112, time);
      kick.frequency.exponentialRampToValueAtTime(40, time + 0.085);
      g.gain.setValueAtTime(0.11, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);
      g.gain.setValueAtTime(0, time + 0.105);
      kick.connect(g);
      g.connect(this.out);
      kick.start(time);
      kick.stop(time + 0.11);
    } else if (step % 4 === 2 && this.theme !== 'title') {
      const hat = this.ctx.createBufferSource();
      hat.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5200, time);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.018, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.03);
      g.gain.setValueAtTime(0, time + 0.035);
      hat.connect(hp);
      hp.connect(g);
      g.connect(this.out);
      hat.start(time);
      hat.stop(time + 0.04);
    }
  }
}
