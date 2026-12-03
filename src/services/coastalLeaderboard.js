/**
 * Physio Hack — Sunset Coast Cruise Local High Score Leaderboard
 *
 * Pure JavaScript persistence module (zero Vue/DOM coupling) backed by localStorage.
 * Tracks per-user all-time Best Distance, Best Checkpoints, and Top 5 ranked runs.
 */

const LEADERBOARD_STORAGE_PREFIX = 'physiohack.coastal.leaderboard.v1.';
export const MAX_COASTAL_LEADERBOARD_ENTRIES = 5;

function getLeaderboardStorageKey(uid) {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `${LEADERBOARD_STORAGE_PREFIX}${safeUid}`;
}

export function createEmptyCoastalLeaderboard() {
  return {
    bestDistanceM: 0,
    bestCheckpoints: 0,
    totalRuns: 0,
    entries: [],
  };
}

/**
 * Format meters cleanly for HUD & leaderboard display (`640 m` under 1km, `1.42 km` at/above 1km).
 */
export function formatCoastalDistance(meters) {
  const safeM = Math.max(0, Math.round(Number(meters) || 0));
  if (safeM >= 1000) {
    return `${(safeM / 1000).toFixed(2)} km`;
  }
  return `${safeM} m`;
}

function sanitizeEntry(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const distanceM = Math.max(0, Math.round(Number(raw.distanceM) || 0));
  const checkpoints = Math.max(0, Math.round(Number(raw.checkpoints ?? raw.checkpointsPassed) || 0));
  const score = Math.max(0, Math.round(Number(raw.score) || 0));
  const orbs = Math.max(0, Math.round(Number(raw.orbs ?? raw.orbsCollected) || 0));
  if (distanceM === 0 && checkpoints === 0 && score === 0) return null;

  const completedAtIso =
    typeof raw.completedAtIso === 'string' && raw.completedAtIso.trim()
      ? raw.completedAtIso.trim()
      : new Date().toISOString();

  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? raw.id.trim()
      : `cruise-${completedAtIso}-${fallbackIdx}`;

  return {
    id,
    distanceM,
    checkpoints,
    score,
    orbs,
    completedAtIso,
  };
}

/**
 * Rank runs primarily by checkpoints + distance (highest distance & checkpoints first),
 * using score and recency as deterministic tie-breakers.
 */
export function compareCoastalRuns(a, b) {
  // Primary sort: highest distance covered & checkpoints collected (combined score reflects both,
  // while prioritizing checkpoints + distance directly when equal)
  if ((b.checkpoints || 0) !== (a.checkpoints || 0)) {
    return (b.checkpoints || 0) - (a.checkpoints || 0);
  }
  if ((b.distanceM || 0) !== (a.distanceM || 0)) {
    return (b.distanceM || 0) - (a.distanceM || 0);
  }
  if ((b.score || 0) !== (a.score || 0)) {
    return (b.score || 0) - (a.score || 0);
  }
  return String(b.completedAtIso || '').localeCompare(String(a.completedAtIso || ''));
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Read and sanitize the Sunset Coast Cruise local leaderboard from localStorage (or injected storage).
 */
export function readCoastalLeaderboard(uid = 'guest', storage = undefined) {
  const store = resolveStorage(storage);
  if (!store) return createEmptyCoastalLeaderboard();
  try {
    const raw = store.getItem(getLeaderboardStorageKey(uid));
    if (!raw) return createEmptyCoastalLeaderboard();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return createEmptyCoastalLeaderboard();

    const entries = Array.isArray(parsed.entries)
      ? parsed.entries.map((e, i) => sanitizeEntry(e, i)).filter(Boolean)
      : [];
    entries.sort(compareCoastalRuns);
    const trimmed = entries.slice(0, MAX_COASTAL_LEADERBOARD_ENTRIES);

    const maxEntryDist = trimmed.reduce((acc, e) => Math.max(acc, e.distanceM), 0);
    const maxEntryCheckpoints = trimmed.reduce((acc, e) => Math.max(acc, e.checkpoints), 0);

    return {
      bestDistanceM: Math.max(maxEntryDist, Math.max(0, Math.round(Number(parsed.bestDistanceM) || 0))),
      bestCheckpoints: Math.max(
        maxEntryCheckpoints,
        Math.max(0, Math.round(Number(parsed.bestCheckpoints) || 0))
      ),
      totalRuns: Math.max(trimmed.length, Math.max(0, Math.round(Number(parsed.totalRuns) || 0))),
      entries: trimmed,
    };
  } catch {
    return createEmptyCoastalLeaderboard();
  }
}

/**
 * Record a completed Sunset Coast Cruise session into the local leaderboard.
 * Persists best distance, best checkpoints, and top 5 runs in localStorage.
 */
export function recordCoastalLeaderboardRun(
  uid = 'guest',
  runSummary = {},
  storage = undefined
) {
  const store = resolveStorage(storage);
  const prev = readCoastalLeaderboard(uid, store);
  const completedAtIso = runSummary.completedAtIso || new Date().toISOString();
  const nextEntry = sanitizeEntry(
    {
      id: `cruise-${Date.now()}-${prev.totalRuns + 1}`,
      distanceM: runSummary.distanceM,
      checkpoints: runSummary.checkpointsPassed ?? runSummary.checkpoints,
      score: runSummary.score,
      orbs: runSummary.orbsCollected ?? runSummary.orbs,
      completedAtIso,
    },
    prev.totalRuns + 1
  );

  if (!nextEntry) {
    return {
      leaderboard: prev,
      entry: null,
      rank: -1,
      isNewBestDistance: false,
      isNewBestCheckpoints: false,
    };
  }

  const isNewBestDistance = nextEntry.distanceM > prev.bestDistanceM;
  const isNewBestCheckpoints = nextEntry.checkpoints > prev.bestCheckpoints;

  const merged = [...prev.entries, nextEntry];
  merged.sort(compareCoastalRuns);
  const entries = merged.slice(0, MAX_COASTAL_LEADERBOARD_ENTRIES);
  const rankIdx = entries.findIndex((e) => e.id === nextEntry.id);

  const leaderboard = {
    bestDistanceM: Math.max(prev.bestDistanceM, nextEntry.distanceM),
    bestCheckpoints: Math.max(prev.bestCheckpoints, nextEntry.checkpoints),
    totalRuns: prev.totalRuns + 1,
    entries,
  };

  if (store) {
    try {
      store.setItem(getLeaderboardStorageKey(uid), JSON.stringify(leaderboard));
    } catch {
      // Ignore quota / privacy mode storage errors
    }
  }

  return {
    leaderboard,
    entry: nextEntry,
    rank: rankIdx >= 0 ? rankIdx + 1 : -1,
    isNewBestDistance,
    isNewBestCheckpoints,
  };
}
