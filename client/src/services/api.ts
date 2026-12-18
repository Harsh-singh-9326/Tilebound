import {
  CURATED_ARTWORK,
  type ArtworkCategory,
  type ArtworkItem,
  type ChallengeModifier,
  type GridSize,
  type LeaderboardCategory,
  type LeaderboardEntry,
  type PlayerIdentity,
  type ReferralSummary,
} from '@royal-puzzle/shared';

const RAW_API_ORIGIN = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') || '';
const API_BASE = `${RAW_API_ORIGIN}/api`;
const DEFAULT_TIMEOUT_MS = 7000;
const inflightGets = new Map<string, Promise<unknown>>();

async function fetchWithTimeout(url: string, init?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const isGet = !init?.method || init.method.toUpperCase() === 'GET';
  const cacheKey = isGet ? `${url}|${JSON.stringify(init?.headers ?? {})}` : null;

  // Deduplicate simultaneous identical GET requests
  if (cacheKey && inflightGets.has(cacheKey)) {
    return inflightGets.get(cacheKey) as Promise<T>;
  }

  const exec = (async () => {
    let lastError: unknown;
    const maxAttempts = isGet ? 2 : 1; // Safe retry only for idempotent GET requests
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetchWithTimeout(url, init);
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          const err = new Error((errBody as { error?: string }).error ?? `HTTP ${res.status}`);
          if (isGet && res.status >= 500 && attempt + 1 < maxAttempts) {
            await new Promise((r) => setTimeout(r, 250));
            continue;
          }
          throw err;
        }
        return (await res.json()) as T;
      } catch (err) {
        lastError = err;
        if (isGet && attempt + 1 < maxAttempts) {
          await new Promise((r) => setTimeout(r, 250));
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  })();

  if (cacheKey) {
    inflightGets.set(cacheKey, exec);
    exec.finally(() => inflightGets.delete(cacheKey)).catch(() => {});
  }
  return exec;
}

function authHeaders(identity: PlayerIdentity): Record<string, string> {
  return {
    'x-player-id': identity.playerId,
    'x-session-token': identity.sessionToken,
  };
}

export async function checkServerHealth(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    window.clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncAnonymousSession(
  nickname: string,
  avatarId: string,
  existing?: PlayerIdentity | null,
  referralCode?: string | null
): Promise<PlayerIdentity> {
  return fetchJson<PlayerIdentity>(`${API_BASE}/profile/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nickname,
      avatarId,
      playerId: existing?.playerId,
      sessionToken: existing?.sessionToken,
      referralCode: referralCode || undefined,
    }),
  });
}

export async function fetchReferralSummary(
  identity: PlayerIdentity
): Promise<ReferralSummary | null> {
  try {
    return await fetchJson<ReferralSummary>(`${API_BASE}/profile/referrals`, {
      headers: authHeaders(identity),
    });
  } catch {
    return null;
  }
}

export async function claimServerReferralRewards(
  identity: PlayerIdentity
): Promise<{ claimedCount: number; coinsAwarded: number; crownsAwarded: number }> {
  return fetchJson(`${API_BASE}/profile/referrals/claim`, {
    method: 'POST',
    headers: authHeaders(identity),
  });
}

export async function updateServerProfile(
  identity: PlayerIdentity,
  nickname: string,
  avatarId: string
): Promise<void> {
  await fetchJson(`${API_BASE}/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(identity),
    },
    body: JSON.stringify({ nickname, avatarId }),
  });
}

export interface GlobalStatsPayload {
  adventure: {
    highestChapter: number;
    highestLevel: number;
    totalStars: number;
    bestCompletionMs: number | null;
  } | null;
  quickPlay: {
    highestLevel: number;
    highestScore: number;
    bestTimeMs: number | null;
    totalSolved: number;
  } | null;
  battle: {
    duelWins: number;
    duelLosses: number;
    duelStreak: number;
    bestDuelStreak: number;
    bestDuelTimeMs: number | null;
    teamWins: number;
    teamLosses: number;
    teamMatches: number;
    bestTeamCombinedMs: number | null;
  } | null;
}

export async function fetchGlobalPlayerStats(
  identity: PlayerIdentity
): Promise<GlobalStatsPayload | null> {
  try {
    const res = await fetchJson<{ globalStats: GlobalStatsPayload }>(`${API_BASE}/profile/stats`, {
      headers: authHeaders(identity),
    });
    return res.globalStats;
  } catch {
    return null;
  }
}

export async function fetchGalleryItems(): Promise<ArtworkItem[]> {
  try {
    const data = await fetchJson<{ items: ArtworkItem[] }>(`${API_BASE}/gallery`);
    return data.items;
  } catch {
    return CURATED_ARTWORK;
  }
}

export async function uploadArtworkToServer(
  identity: PlayerIdentity,
  file: File,
  title: string,
  category: ArtworkCategory
): Promise<ArtworkItem> {
  const form = new FormData();
  form.append('image', file);
  form.append('title', title);
  form.append('category', category);

  const res = await fetchJson<{ artwork: ArtworkItem }>(`${API_BASE}/gallery/upload`, {
    method: 'POST',
    headers: authHeaders(identity),
    body: form,
  });
  return res.artwork;
}

export async function submitAdventureScore(
  identity: PlayerIdentity,
  payload: {
    runId: string;
    startBoard: number[];
    moveIndices: number[];
    levelId: number;
    elapsedMs: number;
    moves: number;
    hintsUsed: number;
    peeksUsed: number;
    totalStars: number;
  }
): Promise<void> {
  await fetchJson(`${API_BASE}/scores/adventure`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(identity) },
    body: JSON.stringify(payload),
  });
}

export async function submitQuickPlayScore(
  identity: PlayerIdentity,
  payload: {
    runId: string;
    startBoard: number[];
    moveIndices: number[];
    level: number;
    gridSize: GridSize;
    elapsedMs: number;
    moves: number;
    parMoves: number;
    parTimeSec: number;
    modifier: ChallengeModifier;
    hintsUsed: number;
    peeksUsed: number;
  }
): Promise<void> {
  await fetchJson(`${API_BASE}/scores/quickplay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(identity) },
    body: JSON.stringify(payload),
  });
}

export async function submitDailyScore(
  identity: PlayerIdentity,
  payload: {
    runId: string;
    startBoard: number[];
    moveIndices: number[];
    dateKey: string;
    elapsedMs: number;
    moves: number;
    hintsUsed: number;
    peeksUsed: number;
  }
): Promise<void> {
  await fetchJson(`${API_BASE}/scores/daily`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(identity) },
    body: JSON.stringify(payload),
  });
}

export async function fetchLeaderboard(
  category: LeaderboardCategory,
  dateKey?: string
): Promise<LeaderboardEntry[]> {
  const q = dateKey ? `?date=${encodeURIComponent(dateKey)}` : '';
  const data = await fetchJson<{ entries: LeaderboardEntry[] }>(
    `${API_BASE}/leaderboards/${category}${q}`
  );
  return data.entries;
}
