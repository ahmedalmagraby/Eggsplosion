import type { DifficultyId } from '../config/constants.ts';
import {
  ACHIEVEMENTS,
  CHASSIS_LIST,
  SKIN_LIST,
  TRAIL_LIST,
  type ChassisId,
  type SkinId,
  type TrailId,
} from '../config/hangar.ts';
import type { TouchMoveMode } from '../input/InputManager.ts';
import type { StarfieldMode } from '../render/NebulaBackdrop.ts';
import type { QualitySetting } from '../render/Renderer.ts';

export const SAVE_STORAGE_KEY = 'eggsplosion_save_v1';

export interface LeaderboardEntry {
  callsign: string;
  score: number;
  wave: number;
  systemIndex: number;
  difficulty: DifficultyId;
  chassisId: ChassisId;
  dateIso: string;
}

export interface UserSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  muted: boolean;
  quality: QualitySetting;
  starfieldMode: StarfieldMode;
  screenShake: number; // 0, 0.5, 1.0
  pcAutoFire: boolean;
  smartHeatGuard: boolean;
  touchMode: TouchMoveMode;
  touchSensitivity: number;
  haptics: boolean;
  difficulty: DifficultyId;
  callsign: string;
}

export interface SaveData {
  version: 1;
  unlockedSystems: number; // 1..5
  systemStars: [number, number, number, number, number];
  goldenEggs: number;
  unlockedChassis: ChassisId[];
  unlockedSkins: SkinId[];
  unlockedTrails: TrailId[];
  equippedChassis: ChassisId;
  equippedSkin: SkinId;
  equippedTrail: TrailId;
  campaignScores: LeaderboardEntry[];
  endlessScores: LeaderboardEntry[];
  achievements: string[];
  settings: UserSettings;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createDefaultSave(): SaveData {
  return {
    version: 1,
    unlockedSystems: 1,
    systemStars: [0, 0, 0, 0, 0],
    goldenEggs: 0,
    unlockedChassis: ['interceptor'],
    unlockedSkins: ['cobalt'],
    unlockedTrails: ['plasma_blue'],
    equippedChassis: 'interceptor',
    equippedSkin: 'cobalt',
    equippedTrail: 'plasma_blue',
    campaignScores: [],
    endlessScores: [],
    achievements: [],
    settings: {
      masterVolume: 0.85,
      musicVolume: 0.65,
      sfxVolume: 0.9,
      muted: false,
      quality: 'auto',
      starfieldMode: 'calm',
      screenShake: 1,
      pcAutoFire: false,
      smartHeatGuard: true,
      touchMode: 'relative',
      touchSensitivity: 1.25,
      haptics: true,
      difficulty: 'veteran',
      callsign: 'ACE',
    },
  };
}

const VALID_CHASSIS = new Set<string>(CHASSIS_LIST.map((c) => c.id));
const VALID_SKINS = new Set<string>(SKIN_LIST.map((s) => s.id));
const VALID_TRAILS = new Set<string>(TRAIL_LIST.map((t) => t.id));
const VALID_ACHIEVEMENTS = new Set<string>(ACHIEVEMENTS.map((a) => a.id));
const VALID_QUALITIES = new Set<string>(['auto', 'ultra', 'balanced', 'battery']);
const VALID_STARFIELDS = new Set<string>(['calm', 'static', 'off']);
const VALID_DIFFS = new Set<string>(['recruit', 'veteran', 'superstar']);

function numIn(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return v < min ? min : v > max ? max : v;
}

function sanitizeLeaderboard(raw: unknown): LeaderboardEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: LeaderboardEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const score = numIn(obj.score, 0, 999_999_999, -1);
    if (score < 0) continue;
    const callsign =
      typeof obj.callsign === 'string'
        ? obj.callsign.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'ACE'
        : 'ACE';
    out.push({
      callsign,
      score: Math.round(score),
      wave: Math.round(numIn(obj.wave, 1, 9999, 1)),
      systemIndex: Math.round(numIn(obj.systemIndex, 0, 4, 0)),
      difficulty: VALID_DIFFS.has(String(obj.difficulty))
        ? (obj.difficulty as DifficultyId)
        : 'veteran',
      chassisId: VALID_CHASSIS.has(String(obj.chassisId))
        ? (obj.chassisId as ChassisId)
        : 'interceptor',
      dateIso: typeof obj.dateIso === 'string' ? obj.dateIso.slice(0, 24) : '',
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 10);
}

/**
 * Sanitizes parsed JSON field-by-field so partial corruption never wipes intact unlocks or stars.
 */
export function sanitizeSaveData(raw: unknown): SaveData {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Record<string, unknown>;

  const stars: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  if (Array.isArray(r.systemStars)) {
    for (let i = 0; i < 5; i++) {
      stars[i] = Math.round(numIn(r.systemStars[i], 0, 3, 0));
    }
  }

  const filterList = <T extends string>(arr: unknown, valid: Set<string>, mustInclude: T): T[] => {
    const set = new Set<T>([mustInclude]);
    if (Array.isArray(arr)) {
      for (const x of arr) {
        if (typeof x === 'string' && valid.has(x)) set.add(x as T);
      }
    }
    return [...set];
  };

  const unlockedChassis = filterList<ChassisId>(r.unlockedChassis, VALID_CHASSIS, 'interceptor');
  const unlockedSkins = filterList<SkinId>(r.unlockedSkins, VALID_SKINS, 'cobalt');
  const unlockedTrails = filterList<TrailId>(r.unlockedTrails, VALID_TRAILS, 'plasma_blue');

  const equippedChassis = unlockedChassis.includes(r.equippedChassis as ChassisId)
    ? (r.equippedChassis as ChassisId)
    : 'interceptor';
  const equippedSkin = unlockedSkins.includes(r.equippedSkin as SkinId)
    ? (r.equippedSkin as SkinId)
    : 'cobalt';
  const equippedTrail = unlockedTrails.includes(r.equippedTrail as TrailId)
    ? (r.equippedTrail as TrailId)
    : 'plasma_blue';

  const achSet = new Set<string>();
  if (Array.isArray(r.achievements)) {
    for (const a of r.achievements) {
      if (typeof a === 'string' && VALID_ACHIEVEMENTS.has(a)) achSet.add(a);
    }
  }

  const rs = (r.settings && typeof r.settings === 'object' ? r.settings : {}) as Record<
    string,
    unknown
  >;

  return {
    version: 1,
    unlockedSystems: Math.round(numIn(r.unlockedSystems, 1, 5, 1)),
    systemStars: stars,
    goldenEggs: Math.round(numIn(r.goldenEggs, 0, 9_999_999, 0)),
    unlockedChassis,
    unlockedSkins,
    unlockedTrails,
    equippedChassis,
    equippedSkin,
    equippedTrail,
    campaignScores: sanitizeLeaderboard(r.campaignScores),
    endlessScores: sanitizeLeaderboard(r.endlessScores),
    achievements: [...achSet],
    settings: {
      masterVolume: numIn(rs.masterVolume, 0, 1, def.settings.masterVolume),
      musicVolume: numIn(rs.musicVolume, 0, 1, def.settings.musicVolume),
      sfxVolume: numIn(rs.sfxVolume, 0, 1, def.settings.sfxVolume),
      muted: typeof rs.muted === 'boolean' ? rs.muted : def.settings.muted,
      quality: VALID_QUALITIES.has(String(rs.quality))
        ? (rs.quality as QualitySetting)
        : def.settings.quality,
      starfieldMode: VALID_STARFIELDS.has(String(rs.starfieldMode))
        ? (rs.starfieldMode as StarfieldMode)
        : def.settings.starfieldMode,
      screenShake: numIn(rs.screenShake, 0, 1, def.settings.screenShake),
      pcAutoFire: typeof rs.pcAutoFire === 'boolean' ? rs.pcAutoFire : def.settings.pcAutoFire,
      smartHeatGuard:
        typeof rs.smartHeatGuard === 'boolean' ? rs.smartHeatGuard : def.settings.smartHeatGuard,
      touchMode: rs.touchMode === 'absolute' ? 'absolute' : 'relative',
      touchSensitivity: numIn(rs.touchSensitivity, 0.7, 2.0, def.settings.touchSensitivity),
      haptics: typeof rs.haptics === 'boolean' ? rs.haptics : def.settings.haptics,
      difficulty: VALID_DIFFS.has(String(rs.difficulty))
        ? (rs.difficulty as DifficultyId)
        : def.settings.difficulty,
      callsign:
        typeof rs.callsign === 'string'
          ? rs.callsign.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'ACE'
          : 'ACE',
    },
  };
}

/**
 * Defensive offline SaveStore with Safari Private Mode / QuotaExceededError memory fallback.
 */
export class SaveStore {
  private data: SaveData;
  private storage: StorageLike | null;
  private memoryOnly = false;

  constructor(storage?: StorageLike | null) {
    if (storage !== undefined) {
      this.storage = storage;
    } else {
      try {
        this.storage = typeof window !== 'undefined' ? window.localStorage : null;
      } catch {
        this.storage = null;
        this.memoryOnly = true;
      }
    }
    this.data = this.load();
  }

  get isMemoryFallback(): boolean {
    return this.memoryOnly;
  }

  getData(): SaveData {
    return this.data;
  }

  private load(): SaveData {
    if (!this.storage) return createDefaultSave();
    try {
      const raw = this.storage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed: unknown = JSON.parse(raw);
      return sanitizeSaveData(parsed);
    } catch {
      return createDefaultSave();
    }
  }

  persist(): void {
    if (!this.storage) {
      this.memoryOnly = true;
      return;
    }
    try {
      this.storage.setItem(SAVE_STORAGE_KEY, JSON.stringify(this.data));
      this.memoryOnly = false;
    } catch {
      // Safari Private Mode or QuotaExceededError: stay live in memory cleanly!
      this.memoryOnly = true;
    }
  }

  updateSettings(partial: Partial<UserSettings>): SaveData {
    this.data = {
      ...this.data,
      settings: { ...this.data.settings, ...partial },
    };
    this.persist();
    return this.data;
  }

  addGoldenEggs(amount: number): void {
    if (amount <= 0) return;
    this.data.goldenEggs += Math.round(amount);
    this.persist();
  }

  recordSystemClear(systemIndex: number, stars: number): void {
    const idx = Math.max(0, Math.min(4, systemIndex));
    if (stars > this.data.systemStars[idx]!) {
      this.data.systemStars[idx] = stars;
    }
    if (idx + 2 > this.data.unlockedSystems) {
      this.data.unlockedSystems = Math.min(5, idx + 2);
    }
    this.persist();
  }

  recordHighScore(mode: 'campaign' | 'endless', entry: LeaderboardEntry): boolean {
    const list = mode === 'campaign' ? this.data.campaignScores : this.data.endlessScores;
    const next = [...list, entry].sort((a, b) => b.score - a.score).slice(0, 10);
    const madeBoard = next.includes(entry);
    if (mode === 'campaign') this.data.campaignScores = next;
    else this.data.endlessScores = next;
    this.persist();
    return madeBoard;
  }

  /** Idempotently unlocks an achievement and awards its Golden Eggs bonus. */
  unlockAchievement(id: string): { unlockedNow: boolean; rewardEggs: number; title: string; badge: string } | null {
    const cfg = ACHIEVEMENTS.find((a) => a.id === id);
    if (!cfg) return null;
    if (this.data.achievements.includes(id)) {
      return { unlockedNow: false, rewardEggs: 0, title: cfg.title, badge: cfg.badge };
    }
    this.data.achievements.push(id);
    this.data.goldenEggs += cfg.rewardEggs;
    this.persist();
    return { unlockedNow: true, rewardEggs: cfg.rewardEggs, title: cfg.title, badge: cfg.badge };
  }

  purchaseOrEquipChassis(id: ChassisId): { ok: boolean; bought: boolean } {
    const cfg = CHASSIS_LIST.find((c) => c.id === id);
    if (!cfg) return { ok: false, bought: false };
    if (this.data.unlockedChassis.includes(id)) {
      this.data.equippedChassis = id;
      this.persist();
      return { ok: true, bought: false };
    }
    if (this.data.goldenEggs < cfg.cost) return { ok: false, bought: false };
    this.data.goldenEggs -= cfg.cost;
    this.data.unlockedChassis.push(id);
    this.data.equippedChassis = id;
    this.persist();
    return { ok: true, bought: true };
  }

  purchaseOrEquipSkin(id: SkinId): { ok: boolean; bought: boolean } {
    const cfg = SKIN_LIST.find((s) => s.id === id);
    if (!cfg) return { ok: false, bought: false };
    if (this.data.unlockedSkins.includes(id)) {
      this.data.equippedSkin = id;
      this.persist();
      return { ok: true, bought: false };
    }
    if (this.data.goldenEggs < cfg.cost) return { ok: false, bought: false };
    this.data.goldenEggs -= cfg.cost;
    this.data.unlockedSkins.push(id);
    this.data.equippedSkin = id;
    this.persist();
    return { ok: true, bought: true };
  }

  purchaseOrEquipTrail(id: TrailId): { ok: boolean; bought: boolean } {
    const cfg = TRAIL_LIST.find((t) => t.id === id);
    if (!cfg) return { ok: false, bought: false };
    if (this.data.unlockedTrails.includes(id)) {
      this.data.equippedTrail = id;
      this.persist();
      return { ok: true, bought: false };
    }
    if (this.data.goldenEggs < cfg.cost) return { ok: false, bought: false };
    this.data.goldenEggs -= cfg.cost;
    this.data.unlockedTrails.push(id);
    this.data.equippedTrail = id;
    this.persist();
    return { ok: true, bought: true };
  }

  resetAll(): SaveData {
    this.data = createDefaultSave();
    try {
      this.storage?.removeItem(SAVE_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    this.persist();
    return this.data;
  }
}
