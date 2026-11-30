import { describe, expect, it } from 'vitest';
import { SAVE_STORAGE_KEY, SaveStore, type StorageLike } from '../../storage/SaveStore.ts';

function makeMemoryStorage(throwOnSet = false): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (throwOnSet) throw new DOMException('QuotaExceededError');
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('Defensive SaveStore Persistence', () => {
  it('sanitizes partial corrupt JSON field-by-field without wiping valid unlocks', () => {
    const storage = makeMemoryStorage();
    storage.setItem(
      SAVE_STORAGE_KEY,
      JSON.stringify({
        unlockedSystems: 4,
        systemStars: [3, 2, 'BAD', 99, -2],
        goldenEggs: 250,
        unlockedChassis: ['interceptor', 'valkyrie', 'invalid_ship'],
        equippedChassis: 'valkyrie',
        settings: {
          masterVolume: 'loud',
          quality: 'nonexistent',
          difficulty: 'superstar',
        },
      }),
    );

    const store = new SaveStore(storage);
    const d = store.getData();

    expect(d.unlockedSystems).toBe(4);
    expect(d.systemStars).toEqual([3, 2, 0, 3, 0]);
    expect(d.goldenEggs).toBe(250);
    expect(d.unlockedChassis).toEqual(['interceptor', 'valkyrie']);
    expect(d.equippedChassis).toBe('valkyrie');
    expect(d.settings.masterVolume).toBe(0.85); // fallback default
    expect(d.settings.quality).toBe('auto'); // fallback default
    expect(d.settings.difficulty).toBe('superstar'); // intact value kept!
  });

  it('falls back gracefully to in-memory mode on QuotaExceededError', () => {
    const store = new SaveStore(makeMemoryStorage(true));
    store.addGoldenEggs(500);
    expect(store.isMemoryFallback).toBe(true);
    expect(store.getData().goldenEggs).toBe(500);
  });

  it('guards Hangar purchases, enforces Top-10 sorting, and makes achievements idempotent', () => {
    const store = new SaveStore(makeMemoryStorage());
    // Cannot afford Valkyrie (160) at 0 eggs
    expect(store.purchaseOrEquipChassis('valkyrie').ok).toBe(false);

    store.addGoldenEggs(200);
    const buy = store.purchaseOrEquipChassis('valkyrie');
    expect(buy).toEqual({ ok: true, bought: true });
    expect(store.getData().goldenEggs).toBe(40);

    // Re-equipping owned chassis costs 0 eggs
    const reEquip = store.purchaseOrEquipChassis('valkyrie');
    expect(reEquip).toEqual({ ok: true, bought: false });
    expect(store.getData().goldenEggs).toBe(40);

    // Idempotent achievement unlock awards Golden Eggs exactly once
    const first = store.unlockAchievement('first_omelette');
    const second = store.unlockAchievement('first_omelette');
    expect(first?.unlockedNow).toBe(true);
    expect(second?.unlockedNow).toBe(false);
    expect(store.getData().goldenEggs).toBe(40 + (first?.rewardEggs ?? 0));

    // Top-10 Leaderboard sorting
    for (let i = 1; i <= 12; i++) {
      store.recordHighScore('endless', {
        callsign: `P${i}`,
        score: i * 1000,
        wave: i,
        systemIndex: 0,
        difficulty: 'veteran',
        chassisId: 'valkyrie',
        dateIso: '2026-11-30',
      });
    }
    const board = store.getData().endlessScores;
    expect(board.length).toBe(10);
    expect(board[0]?.score).toBe(12000);
    expect(board[9]?.score).toBe(3000);
  });
});
