import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../../audio/AudioEngine.ts';

function createMockAudioContext(initialState: string = 'interrupted') {
  let time = 10.0;
  let state = initialState;
  const startedOscs: { startTime: number }[] = [];

  const makeParam = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn((val: number) => {
      if (val <= 0) throw new RangeError('Value must be > 0');
    }),
    linearRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
  });

  const ctx = {
    get state() {
      return state;
    },
    set state(v: string) {
      state = v;
    },
    get currentTime() {
      return time;
    },
    advanceTime(sec: number) {
      time += sec;
    },
    sampleRate: 44100,
    destination: {},
    resume: vi.fn(async () => {
      state = 'running';
    }),
    suspend: vi.fn(async () => {
      state = 'suspended';
    }),
    close: vi.fn(async () => {
      state = 'closed';
    }),
    createDynamicsCompressor: () => ({
      threshold: makeParam(),
      knee: makeParam(),
      ratio: makeParam(),
      attack: makeParam(),
      release: makeParam(),
      connect: vi.fn(),
    }),
    createGain: () => ({
      gain: makeParam(),
      connect: vi.fn(),
    }),
    createBiquadFilter: () => ({
      type: 'lowpass',
      frequency: makeParam(),
      Q: makeParam(),
      connect: vi.fn(),
    }),
    createBuffer: (_ch: number, len: number) => ({
      getChannelData: () => new Float32Array(len),
    }),
    createBufferSource: () => ({
      buffer: null,
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null as null | (() => void),
    }),
    createOscillator: () => ({
      type: 'sine',
      frequency: makeParam(),
      connect: vi.fn(),
      start: vi.fn((t = 0) => startedOscs.push({ startTime: t })),
      stop: vi.fn(),
      onended: null as null | (() => void),
    }),
    startedOscs,
  };
  return ctx;
}

describe('AudioEngine iOS Interrupted Unlock, Voice Cap & Sequencer Clamp', () => {
  it('unlocks from iOS Safari interrupted state and caps concurrent SFX voices at <= 16', async () => {
    const mockCtx = createMockAudioContext('interrupted');
    const engine = new AudioEngine(() => mockCtx as unknown as AudioContext);

    engine.unlock();
    expect(mockCtx.resume).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    expect(mockCtx.state).toBe('running');

    // Blast 40 simultaneous explosion/pickup events -> active voices must NEVER exceed 16
    const flood = Array.from({ length: 40 }, (_, i) => ({
      type: 'pickup_collect' as const,
      kind: 'drumstick' as const,
      x: i,
      y: 0,
      label: '+1',
      colorHex: 0xffc72c,
    }));
    engine.consumeEvents(flood);
    expect(engine.activeVoices).toBeLessThanOrEqual(16);

    engine.destroy();
  });

  it('clamps MusicSequencer nextNoteTime after long background stall to prevent note bursts', async () => {
    const mockCtx = createMockAudioContext('suspended');
    const engine = new AudioEngine(() => mockCtx as unknown as AudioContext);

    engine.unlock();
    await Promise.resolve();

    // Simulate 30 seconds elapsed while OS froze tab
    mockCtx.advanceTime(30);
    engine.unlock();

    // nextNoteTime must be clamped ahead of currentTime (40s), never left at 10s!
    expect(engine.sequencerNextNoteTime).toBeGreaterThanOrEqual(40);
    engine.destroy();
  });
});
