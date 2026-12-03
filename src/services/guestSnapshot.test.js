import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultGuestSnapshot,
  sanitizeGuestSnapshot,
  computeSessionAverages,
} from './guestSnapshot.js';

test('createDefaultGuestSnapshot returns clean zeroed guest stats with no demo sessions', () => {
  const fresh = createDefaultGuestSnapshot();
  assert.equal(fresh.xp, 0);
  assert.equal(fresh.level, 1);
  assert.equal(fresh.streak, 0);
  assert.equal(fresh.lastSessionDate, '');
  assert.equal(fresh.totalSessions, 0);
  assert.equal(fresh.totalEstimatedCalories, 0);
  assert.equal(fresh.coinBalance, 0);
  assert.deepEqual(fresh.sessions, []);
});

test('sanitizeGuestSnapshot clears legacy seed_1 and seed_2 demo records while keeping settings', () => {
  const legacySaved = {
    displayName: 'Guest Desk Worker',
    xp: 260,
    level: 2,
    streak: 2,
    lastSessionDate: '2026-12-01',
    deskReadinessScore: 86,
    totalEstimatedCalories: 15.0,
    totalSessions: 2,
    coinBalance: 160,
    weightKg: 64,
    sessionDurationMin: 5,
    entitlements: {
      isPro: false,
      unlockedInsights: false,
      equippedThemeId: 'matcha-mist',
    },
    sessions: [
      { id: 'seed_2', estimatedCalories: 7.6, coinsEarned: 86, symmetryIndex: 92 },
      { id: 'seed_1', estimatedCalories: 7.4, coinsEarned: 74, symmetryIndex: 88 },
    ],
  };

  const { snapshot, cleanedLegacySeed } = sanitizeGuestSnapshot(legacySaved);
  assert.equal(cleanedLegacySeed, true);
  assert.equal(snapshot.xp, 0);
  assert.equal(snapshot.level, 1);
  assert.equal(snapshot.streak, 0);
  assert.equal(snapshot.totalSessions, 0);
  assert.equal(snapshot.totalEstimatedCalories, 0);
  assert.equal(snapshot.coinBalance, 0);
  assert.deepEqual(snapshot.sessions, []);
  assert.equal(snapshot.weightKg, 64);
  assert.equal(snapshot.sessionDurationMin, 5);
  assert.equal(snapshot.entitlements.equippedThemeId, 'matcha-mist');
});

test('sanitizeGuestSnapshot preserves real guest sessions while stripping legacy seeds', () => {
  const mixedSaved = {
    xp: 410,
    level: 2,
    streak: 3,
    lastSessionDate: '2026-12-02',
    deskReadinessScore: 92,
    totalEstimatedCalories: 23.2,
    totalSessions: 3,
    coinBalance: 245,
    sessions: [
      { id: 'local_1700000', estimatedCalories: 8.2, coinsEarned: 85, symmetryIndex: 95 },
      { id: 'seed_2', estimatedCalories: 7.6, coinsEarned: 86, symmetryIndex: 92 },
      { id: 'seed_1', estimatedCalories: 7.4, coinsEarned: 74, symmetryIndex: 88 },
    ],
  };

  const { snapshot, cleanedLegacySeed } = sanitizeGuestSnapshot(mixedSaved);
  assert.equal(cleanedLegacySeed, true);
  assert.equal(snapshot.sessions.length, 1);
  assert.equal(snapshot.sessions[0].id, 'local_1700000');
  assert.equal(snapshot.totalSessions, 1);
  assert.equal(snapshot.xp, 150);
  assert.equal(snapshot.totalEstimatedCalories, 8.2);
  assert.equal(snapshot.coinBalance, 85);
});

test('computeSessionAverages returns null for empty sessions and exact averages when data exists', () => {
  assert.deepEqual(computeSessionAverages([]), {
    avgSymmetry: null,
    avgHoldVariance: null,
    avgTensionDropPct: null,
  });

  assert.deepEqual(
    computeSessionAverages([
      { symmetryIndex: 94, holdStabilityVariance: 8, tensionDropPct: 26 },
      { symmetryIndex: 88, holdStabilityVariance: 12, tensionDropPct: 18 },
    ]),
    {
      avgSymmetry: 91,
      avgHoldVariance: 10,
      avgTensionDropPct: 22,
    }
  );
});

test('sanitizeGuestSnapshot resets stale non-zero stats when there are no real sessions', () => {
  const staleZeroSession = {
    xp: 50,
    level: 2,
    streak: 1,
    deskReadinessScore: 86,
    totalEstimatedCalories: 4.5,
    totalSessions: 0,
    coinBalance: 80,
    weightKg: 72,
    sessionDurationMin: 3,
    sessions: [],
  };

  const { snapshot, cleanedLegacySeed } = sanitizeGuestSnapshot(staleZeroSession);
  assert.equal(cleanedLegacySeed, true);
  assert.equal(snapshot.xp, 0);
  assert.equal(snapshot.level, 1);
  assert.equal(snapshot.streak, 0);
  assert.equal(snapshot.deskReadinessScore, 60);
  assert.equal(snapshot.totalEstimatedCalories, 0);
  assert.equal(snapshot.coinBalance, 0);
  assert.equal(snapshot.weightKg, 72);
  assert.equal(snapshot.sessionDurationMin, 3);
});

