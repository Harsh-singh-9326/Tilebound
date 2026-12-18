import {
  CURATED_ARTWORK,
  type ArtworkCategory,
  type ArtworkItem,
  type ChallengeModifier,
  type GridSize,
  type LeaderboardCategory,
  type LeaderboardEntry,
  type PlayerIdentity,
} from '@royal-puzzle/shared';

const API_BASE = '/api';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error((errBody as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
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
  existing?: PlayerIdentity | null
): Promise<PlayerIdentity> {
  return fetchJson<PlayerIdentity>(`${API_BASE}/profile/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nickname,
      avatarId,
      playerId: existing?.playerId,
      sessionToken: existing?.sessionToken,
    }),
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
