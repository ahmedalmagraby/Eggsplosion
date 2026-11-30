export type MusicTheme = 'title' | 'combat' | 'boss' | 'victory';

interface PatternData {
  bpm: number;
  bass: readonly number[];
  lead: readonly number[];
}

const PATTERNS: Record<MusicTheme, PatternData> = {
  title: {
    bpm: 116,
    bass: [130.81, 0, 130.81, 164.81, 174.61, 0, 196.0, 164.81, 146.83, 0, 146.83, 174.61, 196.0, 0, 196.0, 164.81],
    lead: [523.25, 0, 659.25, 783.99, 0, 659.25, 587.33, 0, 523.25, 659.25, 783.99, 880.0, 783.99, 0, 659.25, 0],
  },
  combat: {
    bpm: 134,
    bass: [110.0, 110.0, 220.0, 110.0, 130.81, 130.81, 261.63, 130.81, 146.83, 146.83, 293.66, 146.83, 164.81, 164.81, 196.0, 164.81],
    lead: [440.0, 523.25, 659.25, 523.25, 783.99, 0, 659.25, 587.33, 523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 523.25],
  },
  boss: {
    bpm: 148,
    bass: [98.0, 98.0, 116.54, 98.0, 130.81, 98.0, 146.83, 138.59, 98.0, 98.0, 116.54, 130.81, 146.83, 130.81, 116.54, 103.83],
    lead: [392.0, 466.16, 587.33, 554.37, 587.33, 0, 466.16, 392.0, 622.25, 587.33, 466.16, 523.25, 587.33, 698.46, 783.99, 587.33],
  },
  victory: {
    bpm: 124,
    bass: [130.81, 0, 196.0, 0, 174.61, 0, 196.0, 0, 220.0, 0, 196.0, 0, 261.63, 0, 196.0, 0],
    lead: [523.25, 659.25, 783.99, 1046.5, 0, 880.0, 783.99, 0, 659.25, 783.99, 880.0, 1046.5, 1318.5, 0, 1046.5, 0],
  },
};

/**
 * Lookahead procedural space-arcade music sequencer (25ms tick, 100ms lookahead).
 * Clamps nextNoteTime on resume so tab backgrounding never fires bursts of missed notes.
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

  setTheme(theme: MusicTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.stepIdx = 0;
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
      // Defensive secondary clamp against OS timer stalls
      this.nextNoteTime = now + 0.05;
    }
    const pat = PATTERNS[this.theme];
    const stepDur = 60 / pat.bpm / 4; // 16th-note pulse

    let scheduled = 0;
    while (this.nextNoteTime < now + 0.1 && scheduled < 8) {
      this.scheduleStep(this.stepIdx, this.nextNoteTime, stepDur, pat);
      this.nextNoteTime += stepDur;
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
      filt.frequency.setValueAtTime(this.theme === 'boss' ? 760 : 520, time);
      g.gain.setValueAtTime(0.11, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 0.9);
      g.gain.setValueAtTime(0, time + dur * 0.95);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.out);
      osc.start(time);
      osc.stop(time + dur);
    }

    const leadFreq = pat.lead[step] ?? 0;
    if (leadFreq > 0) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = this.theme === 'boss' ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(leadFreq, time);
      g.gain.setValueAtTime(0.075, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur * 1.35);
      g.gain.setValueAtTime(0, time + dur * 1.4);
      osc.connect(g);
      g.connect(this.out);
      osc.start(time);
      osc.stop(time + dur * 1.45);
    }

    // Driving arcade kick on quarter beats & crisp hi-hat on off-beats
    if (step % 4 === 0) {
      const kick = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(130, time);
      kick.frequency.exponentialRampToValueAtTime(38, time + 0.09);
      g.gain.setValueAtTime(0.15, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.1);
      g.gain.setValueAtTime(0, time + 0.11);
      kick.connect(g);
      g.connect(this.out);
      kick.start(time);
      kick.stop(time + 0.115);
    } else if (step % 2 === 1 && this.theme !== 'title') {
      const hat = this.ctx.createBufferSource();
      hat.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6200, time);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.032, time);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.035);
      g.gain.setValueAtTime(0, time + 0.04);
      hat.connect(hp);
      hp.connect(g);
      g.connect(this.out);
      hat.start(time);
      hat.stop(time + 0.045);
    }
  }
}
