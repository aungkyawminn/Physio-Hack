import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_COASTAL_LEADERBOARD_ENTRIES,
  createEmptyCoastalLeaderboard,
  formatCoastalDistance,
  readCoastalLeaderboard,
  recordCoastalLeaderboardRun,
} from './coastalLeaderboard.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('formatCoastalDistance formats meters and kilometers cleanly', () => {
  assert.equal(formatCoastalDistance(0), '0 m');
  assert.equal(formatCoastalDistance(642), '642 m');
  assert.equal(formatCoastalDistance(1000), '1.00 km');
  assert.equal(formatCoastalDistance(2345), '2.35 km');
  assert.equal(formatCoastalDistance(-50), '0 m');
});

test('readCoastalLeaderboard returns safe empty state on missing or corrupt JSON', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readCoastalLeaderboard('guest', storage), createEmptyCoastalLeaderboard());

  storage.setItem('physiohack.coastal.leaderboard.v1.guest', '{not-valid-json');
  assert.deepEqual(readCoastalLeaderboard('guest', storage), createEmptyCoastalLeaderboard());
});

test('recordCoastalLeaderboardRun saves best distance, best checkpoints, sorts runs, and caps at top 5', () => {
  const storage = createMemoryStorage();

  const r1 = recordCoastalLeaderboardRun(
    'guest',
    { distanceM: 820, checkpointsPassed: 6, score: 1120, orbsCollected: 8, completedAtIso: '2026-11-28T08:00:00Z' },
    storage
  );
  assert.equal(r1.rank, 1);
  assert.equal(r1.isNewBestDistance, true);
  assert.equal(r1.isNewBestCheckpoints, true);
  assert.equal(r1.leaderboard.bestDistanceM, 820);
  assert.equal(r1.leaderboard.bestCheckpoints, 6);

  // Higher distance but fewer checkpoints still updates all-time bestDistanceM
  const r2 = recordCoastalLeaderboardRun(
    'guest',
    { distanceM: 1450, checkpointsPassed: 5, score: 980, orbsCollected: 6, completedAtIso: '2026-11-28T08:05:00Z' },
    storage
  );
  assert.equal(r2.isNewBestDistance, true);
  assert.equal(r2.isNewBestCheckpoints, false);
  assert.equal(r2.leaderboard.bestDistanceM, 1450);
  assert.equal(r2.leaderboard.bestCheckpoints, 6);
  assert.equal(r2.leaderboard.entries[0].checkpoints, 6);
  assert.equal(r2.leaderboard.entries[1].distanceM, 1450);

  // Add 5 more runs to verify sorting & cap at MAX_COASTAL_LEADERBOARD_ENTRIES (5)
  const samples = [
    { distanceM: 2180, checkpointsPassed: 14, score: 2650, completedAtIso: '2026-11-28T08:10:00Z' },
    { distanceM: 1920, checkpointsPassed: 12, score: 2210, completedAtIso: '2026-11-28T08:15:00Z' },
    { distanceM: 1640, checkpointsPassed: 10, score: 1840, completedAtIso: '2026-11-28T08:20:00Z' },
    { distanceM: 400, checkpointsPassed: 2, score: 310, completedAtIso: '2026-11-28T08:25:00Z' },
    { distanceM: 2180, checkpointsPassed: 14, score: 2800, completedAtIso: '2026-11-28T08:30:00Z' },
  ];
  let latest;
  for (const s of samples) {
    latest = recordCoastalLeaderboardRun('guest', s, storage);
  }

  assert.equal(latest.leaderboard.entries.length, MAX_COASTAL_LEADERBOARD_ENTRIES);
  assert.equal(latest.leaderboard.totalRuns, 7);
  assert.equal(latest.leaderboard.bestDistanceM, 2180);
  assert.equal(latest.leaderboard.bestCheckpoints, 14);
  // Top entry has 14 checkpoints, 2180m, higher tie-break score 2800
  assert.equal(latest.leaderboard.entries[0].score, 2800);
  assert.equal(latest.leaderboard.entries[1].score, 2650);

  // Persists cleanly when re-read from storage
  const reloaded = readCoastalLeaderboard('guest', storage);
  assert.equal(reloaded.entries.length, 5);
  assert.equal(reloaded.bestDistanceM, 2180);
  assert.equal(reloaded.bestCheckpoints, 14);
});

test('recordCoastalLeaderboardRun isolates separate users and ignores empty zero runs', () => {
  const storage = createMemoryStorage();
  const emptyRes = recordCoastalLeaderboardRun('user-a', { distanceM: 0, checkpointsPassed: 0, score: 0 }, storage);
  assert.equal(emptyRes.entry, null);
  assert.equal(emptyRes.leaderboard.totalRuns, 0);

  recordCoastalLeaderboardRun('user-a', { distanceM: 1100, checkpointsPassed: 9, score: 1500 }, storage);
  assert.equal(readCoastalLeaderboard('user-a', storage).entries.length, 1);
  assert.equal(readCoastalLeaderboard('user-b', storage).entries.length, 0);
});
