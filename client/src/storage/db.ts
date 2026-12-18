import {
  createInitialLocalProgress,
  type ArtworkItem,
  type GameSettings,
  type LocalPlayerProgress,
  type PlayerIdentity,
} from '@royal-puzzle/shared';

const DB_NAME = 'royal_puzzle_db';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_CUSTOM_ART = 'custom_artworks';

const DEFAULT_SETTINGS: GameSettings = {
  musicVolume: 0.35,
  sfxVolume: 0.65,
  muted: false,
  reducedMotion: false,
  animationSpeed: 'classic',
  showTileNumbers: false,
  boardSkin: 'royal_oak',
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_CUSTOM_ART)) {
        db.createObjectStore(STORE_CUSTOM_ART, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem(`rp_${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem(`rp_${key}`, JSON.stringify(value));
  }
}

export async function loadIdentity(): Promise<PlayerIdentity | null> {
  return kvGet<PlayerIdentity>('identity');
}

export async function saveIdentity(identity: PlayerIdentity): Promise<void> {
  await kvSet('identity', identity);
}

export async function loadLocalProgress(): Promise<LocalPlayerProgress> {
  const saved = await kvGet<LocalPlayerProgress>('progress');
  if (!saved) return createInitialLocalProgress();
  const base = createInitialLocalProgress();
  return {
    ...base,
    ...saved,
    quickPlay: { ...base.quickPlay, ...(saved.quickPlay ?? {}) },
    battleLocal: { ...base.battleLocal, ...(saved.battleLocal ?? {}) },
  };
}

export async function saveLocalProgress(progress: LocalPlayerProgress): Promise<void> {
  await kvSet('progress', progress);
}

export async function loadSettings(): Promise<GameSettings> {
  const saved = await kvGet<GameSettings>('settings');
  return saved ? { ...DEFAULT_SETTINGS, ...saved } : { ...DEFAULT_SETTINGS };
}

export async function saveSettings(settings: GameSettings): Promise<void> {
  await kvSet('settings', settings);
}

export async function saveLocalCustomArtwork(art: ArtworkItem): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_ART, 'readwrite');
      tx.objectStore(STORE_CUSTOM_ART).put(art);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback ignored if IndexedDB unavailable
  }
}

export async function loadLocalCustomArtworks(): Promise<ArtworkItem[]> {
  try {
    const db = await openDb();
    return await new Promise<ArtworkItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_CUSTOM_ART, 'readonly');
      const req = tx.objectStore(STORE_CUSTOM_ART).getAll();
      req.onsuccess = () => resolve((req.result as ArtworkItem[]) ?? []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}
