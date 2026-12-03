/**
 * Physio Hack — Pure Live Game Mechanics Configuration, Clinical Safety Bounds & Audit Helpers
 * Zero DOM/Vue dependencies for deterministic unit testing and Firestore schema synchronicity.
 */

export const OWNER_ADMIN_EMAIL = 'aungkyawminn.aya@gmail.com';

export const DEFAULT_GAME_MECHANICS = Object.freeze({
  dailyBreakGoal: 2,
  hpGraceHours: 1,
  hpDrainPerHour: 3,
  hpOvernightDrainPerHour: 0.5,
  hpFloor: 35,
  hpHealPerRep: 6,
  hpHealStageBonus: 4,
  hpHealStandingBonus: 8,
  xpMultiplier: 1.0,
  sparksMultiplier: 1.0,
  breathInhaleSec: 4.0,
  breathExhaleSec: 6.0,
  shrugHoldSec: 2.0,
  jerkSensitivity: 1.0,
  guardianDefaultSensitivitySec: 10,
});

export const GAME_MECHANICS_SCHEMA = [
  {
    key: 'dailyBreakGoal',
    group: 'rewards',
    min: 1,
    max: 6,
    step: 1,
    integer: true,
    unit: 'breaks/day',
  },
  {
    key: 'xpMultiplier',
    group: 'rewards',
    min: 0.5,
    max: 3.0,
    step: 0.1,
    integer: false,
    unit: 'x',
  },
  {
    key: 'sparksMultiplier',
    group: 'rewards',
    min: 0.5,
    max: 3.0,
    step: 0.1,
    integer: false,
    unit: 'x',
  },
  {
    key: 'hpGraceHours',
    group: 'hp',
    min: 0,
    max: 4,
    step: 0.5,
    integer: false,
    unit: 'hr',
  },
  {
    key: 'hpDrainPerHour',
    group: 'hp',
    min: 0,
    max: 15,
    step: 0.5,
    integer: false,
    unit: 'HP/hr',
  },
  {
    key: 'hpOvernightDrainPerHour',
    group: 'hp',
    min: 0,
    max: 5,
    step: 0.25,
    integer: false,
    unit: 'HP/hr',
  },
  {
    key: 'hpFloor',
    group: 'hp',
    min: 10,
    max: 60,
    step: 5,
    integer: true,
    unit: 'HP',
  },
  {
    key: 'hpHealPerRep',
    group: 'hp',
    min: 1,
    max: 20,
    step: 1,
    integer: true,
    unit: 'HP',
  },
  {
    key: 'hpHealStageBonus',
    group: 'hp',
    min: 0,
    max: 20,
    step: 1,
    integer: true,
    unit: 'HP',
  },
  {
    key: 'hpHealStandingBonus',
    group: 'hp',
    min: 0,
    max: 25,
    step: 1,
    integer: true,
    unit: 'HP',
  },
  {
    key: 'breathInhaleSec',
    group: 'clinical',
    min: 3.0,
    max: 6.0,
    step: 0.5,
    integer: false,
    unit: 's',
  },
  {
    key: 'breathExhaleSec',
    group: 'clinical',
    min: 4.0,
    max: 10.0,
    step: 0.5,
    integer: false,
    unit: 's',
  },
  {
    key: 'shrugHoldSec',
    group: 'clinical',
    min: 1.0,
    max: 4.0,
    step: 0.2,
    integer: false,
    unit: 's',
  },
  {
    key: 'jerkSensitivity',
    group: 'clinical',
    min: 0.5,
    max: 2.0,
    step: 0.1,
    integer: false,
    unit: 'x',
  },
  {
    key: 'guardianDefaultSensitivitySec',
    group: 'guardian',
    enumValues: [10, 60, 180],
    integer: true,
    unit: 's',
  },
];

function clampField(value, spec, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  if (Array.isArray(spec.enumValues)) {
    return spec.enumValues.includes(num) ? num : fallback;
  }
  const clamped = Math.max(spec.min, Math.min(spec.max, num));
  if (spec.integer) return Math.round(clamped);
  return Math.round(clamped * 100) / 100;
}

/**
 * Merge and strictly clamp any partial or untrusted mechanics config over clinical defaults.
 * Guarantees every numeric value stays inside Firestore rules & physiotherapy safety bounds.
 */
export function sanitizeGameMechanicsConfig(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const result = {};
  for (let i = 0; i < GAME_MECHANICS_SCHEMA.length; i += 1) {
    const spec = GAME_MECHANICS_SCHEMA[i];
    result[spec.key] = clampField(src[spec.key], spec, DEFAULT_GAME_MECHANICS[spec.key]);
  }
  return result;
}

/**
 * Compute deterministic field-by-field diff between a draft config and a baseline config.
 */
export function diffGameMechanicsConfig(draft = {}, baseline = DEFAULT_GAME_MECHANICS) {
  const cleanDraft = sanitizeGameMechanicsConfig(draft);
  const cleanBase = sanitizeGameMechanicsConfig(baseline);
  const changes = [];
  for (let i = 0; i < GAME_MECHANICS_SCHEMA.length; i += 1) {
    const spec = GAME_MECHANICS_SCHEMA[i];
    const before = cleanBase[spec.key];
    const after = cleanDraft[spec.key];
    if (before !== after) {
      changes.push({
        key: spec.key,
        before,
        after,
        unit: spec.unit || '',
      });
    }
  }
  return changes;
}

/**
 * Build a concise, bounded (<= 300 chars) plain-language audit log summary.
 */
export function formatAuditSummary(actionType, details = '') {
  const prefixMap = {
    mechanics_update: 'Updated game mechanics',
    mechanics_reset: 'Reset game mechanics to clinical defaults',
    user_entitlement_update: 'Updated member entitlements',
    user_sparks_adjust: 'Adjusted member Sparks balance',
    catalog_update: 'Updated Sparks catalog item',
    admin_role_change: 'Updated admin role assignment',
    waitlist_update: 'Updated Pro Pass waitlist lead',
    feedback_update: 'Reviewed user feedback',
  };
  const prefix = prefixMap[actionType] || 'Admin action';
  const cleanDetails = String(details || '').trim();
  const full = cleanDetails ? `${prefix}: ${cleanDetails}` : prefix;
  return full.slice(0, 290);
}

/**
 * Check whether an authenticated user matches the verified Owner Admin email.
 */
export function isVerifiedOwnerEmail(email, emailVerified = false) {
  return Boolean(
    emailVerified &&
      typeof email === 'string' &&
      email.trim().toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase()
  );
}
