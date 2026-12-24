// Save/load. IndexedDB first (bigger, async, survives better on mobile), localStorage as a
// fallback, and a backup copy of the previous good save. All access is wrapped: private
// browsing or blocked storage must never crash the game.

import type { SurvivalSave } from '../gameplay/Survival';
import type { StructureSave } from '../gameplay/Structures';
import type { JournalSave } from '../gameplay/Journal';
import type { StorySave } from '../gameplay/Story';
import type { ModeId } from '../config/GameModes';
import type { View } from '../camera/CameraRig';
import { SECTOR } from '../world/WorldData';

// v1: positions in Wreck Coast coordinates (the game's local frame).
// v2: positions in world coordinates, so a save means the same place however many sectors exist.
export const SAVE_VERSION = 2;
const V1_BACKUP = 'slot1-v1';
const ORIGIN = SECTOR.worldOrigin; // where the game's (0, 0), the middle of Wreck Coast, sits in the world

/** Game coordinates (Wreck Coast local) to world coordinates, and back. */
export const toWorld = (x: number, z: number): { x: number; z: number } => ({ x: x + ORIGIN.x, z: z + ORIGIN.z });
export const toLocal = (x: number, z: number): { x: number; z: number } => ({ x: x - ORIGIN.x, z: z - ORIGIN.z });

/** Bring any known save up to the current version (a no-op for v2). Never mutates its input. */
export function migrate(d: SaveData): SaveData {
  if (d.version >= 2) return d;
  const p = toWorld(d.player.x, d.player.z);
  return {
    ...d,
    version: 2,
    player: { ...d.player, x: p.x, z: p.z },
    structures: (d.structures || []).map((st) => ({ ...st, ...toWorld(st.x, st.z) })),
  };
}
const DB = 'island-beyond-survival';
const STORE = 'saves';
const LS_KEY = 'ibs_save_slot1';

export interface SaveData {
  version: number;
  savedAt: number;
  mode: ModeId;
  clock: number; // game-clock seconds since the save began (drives resource respawns)
  day: number;
  hour: number;
  player: { x: number; y: number; z: number; yaw: number; camYaw: number; camPitch: number; view: View; stamina: number };
  survival: SurvivalSave;
  inventory: Record<string, number>;
  resources: Record<string, number>;
  structures: StructureSave[];
  stats: { collected: number; crafted: number; built: number };
  /** Added after v2 shipped, so optional: a save without it loads with an empty journal and Roll (no version bump). */
  journal?: JournalSave;
  /** Which story lines have been said, and chapters finished. Optional like `journal`: a save without it starts with none said (no version bump). */
  story?: StorySave;
  /** The parts of the map filled in so far (gameplay/Explored.ts); optional for the same reason. */
  explored?: string;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (e) { reject(e); }
  });
}

async function idbGet(key: string): Promise<SaveData | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const r = tx.objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result as SaveData | undefined);
    r.onerror = () => reject(r.error);
  });
}

async function idbPut(key: string, value: SaveData): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

function valid(d: unknown): d is SaveData {
  const s = d as SaveData;
  return !!s && typeof s === 'object' && (s.version === 1 || s.version === SAVE_VERSION) && !!s.player && isFinite(s.player.x) && isFinite(s.player.z);
}

export class SaveSystem {
  lastWhere = 'none';

  async save(data: SaveData): Promise<string> {
    let where = 'none';
    try {
      const prev = await idbGet('slot1').catch(() => undefined);
      if (valid(prev)) await idbPut('slot1-backup', prev);
      await idbPut('slot1', data);
      where = 'indexeddb';
    } catch { /* fall through */ }
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(data));
      if (where === 'none') where = 'localstorage';
    } catch { /* storage may be blocked */ }
    this.lastWhere = where;
    return where;
  }

  async load(): Promise<SaveData | null> {
    const candidates: unknown[] = [];
    try { candidates.push(await idbGet('slot1')); } catch { /* ignore */ }
    try { const s = localStorage.getItem(LS_KEY); if (s) candidates.push(JSON.parse(s)); } catch { /* ignore */ }
    try { candidates.push(await idbGet('slot1-backup')); } catch { /* ignore */ }
    const good = candidates.filter(valid) as SaveData[];
    if (!good.length) return null;
    good.sort((a, b) => b.savedAt - a.savedAt);
    const best = good[0];
    // an old save is converted in memory (the next save writes v2) and the original is kept once, untouched
    if (best.version < SAVE_VERSION) {
      try { if (!(await idbGet(V1_BACKUP))) await idbPut(V1_BACKUP, best); } catch { /* ignore */ }
    }
    return migrate(best);
  }

  async clear(): Promise<void> {
    try { await idbDelete('slot1'); await idbDelete('slot1-backup'); await idbDelete(V1_BACKUP); } catch { /* ignore */ }
    try { localStorage.removeItem(LS_KEY); } catch { /* ignore */ }
  }
}

/** Small settings blob (graphics, controls) — separate from the world save. */
export interface Settings { quality: string | null; lookSensitivity: number; invertY: boolean; showStats: boolean; audio: number; /** last camera view, so New Game starts in it */ view: View }
const SETTINGS_KEY = 'ibs_settings';
export function loadSettings(): Settings {
  const d: Settings = { quality: null, lookSensitivity: 1, invertY: false, showStats: false, audio: 0.7, view: 'third' };
  try { return { ...d, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return d; }
}
export function saveSettings(s: Settings): void {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}
