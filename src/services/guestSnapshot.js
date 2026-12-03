/**
 * Physio Hack — Guest Snapshot Defaults, Legacy Seed Cleanup & Session Averages
 * Ensures logged-out and fresh Guest sessions never display fabricated demo numbers.
 */
import { calculateLevelFromXp } from './physioEngine.js';

export const DEFAULT_GUEST_OWNED_ITEMS = [
  'nordic-cedar',
  'warm-chimes',
  'daily-desk-relief',
  'hand-finger-relief',
  'digital-eye-reset',
];

export const LEGACY_SEED_SESSION_IDS = new Set(['seed_1', 'seed_2']);

const LEGACY_SEED_TOTALS = {
  xp: 260,
  totalSessions: 2,
  totalEstimatedCalories: 15.0,
  coinBalance: 160,
};

function safeFiniteNumber(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function createDefaultGuestSnapshot() {
  return {
    displayName: 'Guest Desk Worker',
    email: '',
    photoURL: '',
    xp: 0,
    level: 1,
    streak: 0,
    lastSessionDate: '',
    deskReadinessScore: 60,
    totalEstimatedCalories: 0,
    totalSessions: 0,
    coinBalance: 0,
    weightKg: 70,
    sessionDurationMin: 3,
    entitlements: {
      isPro: false,
      unlockedInsights: false,
      ownedItemIds: [...DEFAULT_GUEST_OWNED_ITEMS],
      equippedThemeId: 'nordic-cedar',
      equippedAudioId: 'warm-chimes',
      equippedProtocolId: 'daily-desk-relief',
      proTrialStartedAt: '',
      proTrialExpiresAt: '',
    },
    sessions: [],
  };
}

/**
 * Sanitize a parsed Guest snapshot loaded from localStorage.
 * Strips legacy hardcoded demo sessions (seed_1 / seed_2) and removes their fake
 * totals so existing browsers immediately see clean real stats when logged out.
 */
export function sanitizeGuestSnapshot(parsed) {
  const defaults = createDefaultGuestSnapshot();
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { snapshot: defaults, cleanedLegacySeed: false };
  }

  const rawEnt =
    parsed.entitlements && typeof parsed.entitlements === 'object' && !Array.isArray(parsed.entitlements)
      ? parsed.entitlements
      : {};

  const entitlements = {
    ...defaults.entitlements,
    ...rawEnt,
    ownedItemIds: Array.isArray(rawEnt.ownedItemIds)
      ? rawEnt.ownedItemIds.filter((id) => typeof id === 'string')
      : [...defaults.entitlements.ownedItemIds],
  };

  const weightKg = Math.max(30, Math.min(250, Math.round(safeFiniteNumber(parsed.weightKg, defaults.weightKg))));
  const sessionDurationMin = Math.max(
    1,
    Math.min(10, Math.round(safeFiniteNumber(parsed.sessionDurationMin, defaults.sessionDurationMin)))
  );
  const displayName =
    typeof parsed.displayName === 'string' && parsed.displayName.trim()
      ? parsed.displayName
      : defaults.displayName;

  const rawSessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
  const realSessions = rawSessions.filter((s) => s && !LEGACY_SEED_SESSION_IDS.has(String(s.id || '')));
  const removedSeeds = rawSessions.filter((s) => s && LEGACY_SEED_SESSION_IDS.has(String(s.id || '')));
  const removedSeedCount = removedSeeds.length;

  const rawXp = Math.max(0, Math.round(safeFiniteNumber(parsed.xp, defaults.xp)));
  const rawTotalSessions = Math.max(0, Math.round(safeFiniteNumber(parsed.totalSessions, defaults.totalSessions)));
  const rawCalories = Math.max(0, safeFiniteNumber(parsed.totalEstimatedCalories, defaults.totalEstimatedCalories));
  const rawCoins = Math.max(0, Math.round(safeFiniteNumber(parsed.coinBalance, defaults.coinBalance)));

  const matchesExactLegacySignature =
    rawSessions.length === 0 &&
    rawTotalSessions === LEGACY_SEED_TOTALS.totalSessions &&
    rawXp === LEGACY_SEED_TOTALS.xp &&
    Math.abs(rawCalories - LEGACY_SEED_TOTALS.totalEstimatedCalories) < 0.05;

  const hasStaleZeroSessionNumbers =
    realSessions.length === 0 &&
    rawTotalSessions === 0 &&
    (rawXp > 0 ||
      rawCalories > 0 ||
      rawCoins > 0 ||
      safeFiniteNumber(parsed.deskReadinessScore, defaults.deskReadinessScore) !== defaults.deskReadinessScore);

  // Pure legacy demo data or stale stats with zero real sessions -> reset progression cleanly
  if ((removedSeedCount > 0 && realSessions.length === 0) || matchesExactLegacySignature || hasStaleZeroSessionNumbers) {
    return {
      cleanedLegacySeed: true,
      snapshot: {
        ...defaults,
        displayName,
        weightKg,
        sessionDurationMin,
        entitlements,
      },
    };
  }

  // Real sessions exist alongside legacy seed sessions -> subtract fake seed totals
  if (removedSeedCount > 0 && realSessions.length > 0) {
    const seedCalories = removedSeeds.reduce((sum, s) => sum + (Number(s.estimatedCalories) || 0), 0);
    const seedCoins = removedSeeds.reduce((sum, s) => sum + (Number(s.coinsEarned) || 0), 0);
    const realXp = Math.max(0, rawXp - LEGACY_SEED_TOTALS.xp);
    const realLevel = calculateLevelFromXp(realXp).level;
    const realTotalSessions = Math.max(realSessions.length, rawTotalSessions - removedSeedCount);
    const realCalories = Math.max(0, Math.round((rawCalories - seedCalories) * 10) / 10);
    const realCoins = Math.max(0, rawCoins - seedCoins);

    return {
      cleanedLegacySeed: true,
      snapshot: {
        displayName,
        email: '',
        photoURL: '',
        xp: realXp,
        level: realLevel,
        streak: Math.max(0, Math.round(safeFiniteNumber(parsed.streak, 0))),
        lastSessionDate: typeof parsed.lastSessionDate === 'string' ? parsed.lastSessionDate : '',
        deskReadinessScore: Math.max(
          0,
          Math.min(100, Math.round(safeFiniteNumber(parsed.deskReadinessScore, defaults.deskReadinessScore)))
        ),
        totalEstimatedCalories: realCalories,
        totalSessions: realTotalSessions,
        coinBalance: realCoins,
        weightKg,
        sessionDurationMin,
        entitlements,
        sessions: realSessions,
      },
    };
  }

  return {
    cleanedLegacySeed: false,
    snapshot: {
      displayName,
      email: typeof parsed.email === 'string' ? parsed.email : '',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      xp: rawXp,
      level: Math.max(1, Math.round(safeFiniteNumber(parsed.level, defaults.level))),
      streak: Math.max(0, Math.round(safeFiniteNumber(parsed.streak, defaults.streak))),
      lastSessionDate: typeof parsed.lastSessionDate === 'string' ? parsed.lastSessionDate : defaults.lastSessionDate,
      deskReadinessScore: Math.max(
        0,
        Math.min(100, Math.round(safeFiniteNumber(parsed.deskReadinessScore, defaults.deskReadinessScore)))
      ),
      totalEstimatedCalories: rawCalories,
      totalSessions: rawTotalSessions,
      coinBalance: rawCoins,
      weightKg,
      sessionDurationMin,
      entitlements,
      sessions: realSessions,
    },
  };
}

/**
 * Compute real biomechanical averages across completed sessions.
 * Returns null for metrics with no recorded samples instead of fabricating fallback numbers.
 */
export function computeSessionAverages(sessions) {
  const list = Array.isArray(sessions) ? sessions : [];
  if (list.length === 0) {
    return {
      avgSymmetry: null,
      avgHoldVariance: null,
      avgTensionDropPct: null,
    };
  }

  const symValid = list.filter((s) => s && s.symmetryIndex !== null && s.symmetryIndex !== undefined && Number.isFinite(Number(s.symmetryIndex)));
  const varValid = list.filter((s) => s && s.holdStabilityVariance !== null && s.holdStabilityVariance !== undefined && Number.isFinite(Number(s.holdStabilityVariance)));
  const dropValid = list.filter((s) => s && typeof s.tensionDropPct === 'number' && Number.isFinite(s.tensionDropPct));

  return {
    avgSymmetry: symValid.length
      ? Math.round(symValid.reduce((acc, s) => acc + Number(s.symmetryIndex), 0) / symValid.length)
      : null,
    avgHoldVariance: varValid.length
      ? Math.round(varValid.reduce((acc, s) => acc + Number(s.holdStabilityVariance), 0) / varValid.length)
      : null,
    avgTensionDropPct: dropValid.length
      ? Math.round(dropValid.reduce((acc, s) => acc + s.tensionDropPct, 0) / dropValid.length)
      : null,
  };
}
