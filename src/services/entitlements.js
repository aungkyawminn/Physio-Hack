/**
 * Physio Hack — Pro Entitlements & One-Time 1-Month (30-Day) Free Trial Engine
 * 100% pure JavaScript (zero DOM/Vue/Firebase dependencies) for deterministic unit testing.
 */

export const PRO_TRIAL_DAYS = 30;
export const PRO_TRIAL_MS = PRO_TRIAL_DAYS * 24 * 60 * 60 * 1000;

/**
 * Safely parse a timestamp value (ISO string, Date, Firestore Timestamp-like, or millis) into epoch ms.
 */
export function parseTimestampMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : 0;
  }
  if (val instanceof Date) {
    const ms = val.getTime();
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof val === 'object') {
    if (typeof val.toMillis === 'function') {
      const ms = val.toMillis();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof val.toDate === 'function') {
      const ms = val.toDate().getTime();
      return Number.isFinite(ms) ? ms : 0;
    }
    if (typeof val.seconds === 'number') {
      return val.seconds * 1000;
    }
  }
  return 0;
}

/**
 * Evaluate effective Pro Pass & Deep Insights access from a user's entitlements object.
 * - Permanent Pro (`entitlements.isPro === true`): granted by Admin or paid plan.
 * - One-Time 1-Month Trial: active only when `proTrialStartedAt` is set and `nowMs < proTrialExpiresAt`.
 * - Once `proTrialStartedAt` has been recorded, `canStartTrial` is permanently `false` unless reset by an Admin.
 */
export function evaluateProAccess(entitlements = {}, nowMs = Date.now()) {
  const ent = entitlements && typeof entitlements === 'object' ? entitlements : {};
  const isPermanentPro = Boolean(ent.isPro);
  const startedMs = parseTimestampMs(ent.proTrialStartedAt);
  const expiresMs = parseTimestampMs(ent.proTrialExpiresAt);

  const trialUsed = startedMs > 0;
  const trialActive = !isPermanentPro && trialUsed && expiresMs > nowMs;
  const trialExpired = !isPermanentPro && trialUsed && expiresMs <= nowMs;

  const remainingMs = trialActive ? Math.max(0, expiresMs - nowMs) : 0;
  const daysRemaining = trialActive
    ? Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)))
    : 0;
  const trialProgressPct = trialActive
    ? Math.max(0, Math.min(100, Math.round((daysRemaining / PRO_TRIAL_DAYS) * 100)))
    : 0;

  let trialStatus = 'available';
  if (isPermanentPro) trialStatus = 'permanent';
  else if (trialActive) trialStatus = 'active';
  else if (trialExpired) trialStatus = 'expired';

  const hasPro = isPermanentPro || trialActive;
  const hasInsights = hasPro || Boolean(ent.unlockedInsights);

  return {
    hasPro,
    hasInsights,
    isPermanentPro,
    trialUsed,
    trialActive,
    trialExpired,
    trialStatus, // 'permanent' | 'active' | 'expired' | 'available'
    daysRemaining,
    trialProgressPct,
    canStartTrial: !isPermanentPro && !trialUsed,
    trialStartedIso: startedMs > 0 ? new Date(startedMs).toISOString() : '',
    trialExpiresIso: expiresMs > 0 ? new Date(expiresMs).toISOString() : '',
  };
}

/**
 * Build initial entitlements for a brand-new user on first login,
 * automatically starting their one-time 30-day Pro Free Trial while keeping
 * permanent `isPro` and `unlockedInsights` strictly false.
 */
export function createFirstLoginTrialEntitlements(seedEntitlements = {}, nowMs = Date.now()) {
  const ent = seedEntitlements && typeof seedEntitlements === 'object' ? seedEntitlements : {};
  const startedMs = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  const expiresMs = startedMs + PRO_TRIAL_MS;
  const owned = Array.isArray(ent.ownedItemIds)
    ? ent.ownedItemIds.filter((id) => typeof id === 'string').slice(0, 50)
    : ['nordic-cedar', 'warm-chimes', 'daily-desk-relief'];

  return {
    startedMs,
    expiresMs,
    entitlements: {
      isPro: false,
      unlockedInsights: false,
      ownedItemIds: owned.length > 0 ? owned : ['nordic-cedar', 'warm-chimes', 'daily-desk-relief'],
      equippedThemeId: typeof ent.equippedThemeId === 'string' && ent.equippedThemeId ? ent.equippedThemeId : 'nordic-cedar',
      equippedAudioId: typeof ent.equippedAudioId === 'string' && ent.equippedAudioId ? ent.equippedAudioId : 'warm-chimes',
      equippedProtocolId: typeof ent.equippedProtocolId === 'string' && ent.equippedProtocolId ? ent.equippedProtocolId : 'daily-desk-relief',
      proTrialStartedAt: new Date(startedMs).toISOString(),
      proTrialExpiresAt: new Date(expiresMs).toISOString(),
    },
  };
}

/**
 * Compute updated entitlements for activating the one-time 30-day Pro Free Trial.
 * Never mutates `isPro` or `unlockedInsights` (those remain admin/paid-only fields).
 */
export function activateOneTimeProTrial(entitlements = {}, nowMs = Date.now()) {
  const ent = entitlements && typeof entitlements === 'object' ? entitlements : {};
  const status = evaluateProAccess(ent, nowMs);

  if (status.isPermanentPro) {
    return {
      ok: false,
      reason: 'already_pro',
      entitlements: { ...ent },
    };
  }
  if (status.trialUsed) {
    return {
      ok: false,
      reason: status.trialActive ? 'trial_active' : 'trial_expired',
      entitlements: { ...ent },
    };
  }

  const startedIso = new Date(nowMs).toISOString();
  const expiresIso = new Date(nowMs + PRO_TRIAL_MS).toISOString();

  return {
    ok: true,
    reason: 'activated',
    startedMs: nowMs,
    expiresMs: nowMs + PRO_TRIAL_MS,
    entitlements: {
      ...ent,
      proTrialStartedAt: startedIso,
      proTrialExpiresAt: expiresIso,
    },
  };
}
