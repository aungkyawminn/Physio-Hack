/**
 * Physio Hack — Pro Pass Waitlist Domain Helpers
 * Pure JavaScript utilities for payload sanitization, KPI aggregation, and RFC-4180 CSV export.
 */

export const WAITLIST_BILLING_PREFERENCES = Object.freeze(['annual', 'monthly', 'undecided']);

export const WAITLIST_FEATURE_OPTIONS = Object.freeze([
  'posture_guardian',
  'workstation_audit',
  'recovery_tracks',
  'clinical_reports',
  'pro_protocols',
  'studio_audio',
]);

export const WAITLIST_SOURCE_SURFACES = Object.freeze([
  'plans',
  'posture_guardian',
  'biomechanics',
  'home_copilot',
]);

export const WAITLIST_STATUSES = Object.freeze([
  'new',
  'contacted',
  'invited',
  'archived',
]);

export const WAITLIST_ACCOUNT_TIERS = Object.freeze([
  'free',
  'trial_active',
  'trial_expired',
]);

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  const clean = String(value || '').trim();
  return clean.length >= 3 && clean.length <= 150 && SIMPLE_EMAIL_RE.test(clean);
}

export function sanitizeBillingPreference(value) {
  return WAITLIST_BILLING_PREFERENCES.includes(value) ? value : 'annual';
}

export function sanitizeFeatureInterests(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const result = [];
  for (let i = 0; i < list.length; i += 1) {
    const id = String(list[i] || '').trim();
    if (WAITLIST_FEATURE_OPTIONS.includes(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
    if (result.length >= 6) break;
  }
  return result;
}

export function sanitizeSourceSurface(value) {
  return WAITLIST_SOURCE_SURFACES.includes(value) ? value : 'plans';
}

export function sanitizeWaitlistStatus(value) {
  return WAITLIST_STATUSES.includes(value) ? value : 'new';
}

export function deriveAccountTierAtSignup(proAccess = {}) {
  if (proAccess?.trialActive) return 'trial_active';
  if (proAccess?.trialExpired) return 'trial_expired';
  return 'free';
}

/**
 * Sanitize and validate a waitlist submission payload before saving to Firestore.
 */
export function buildSanitizedWaitlistInput({
  uid,
  email,
  displayName,
  billingPreference = 'annual',
  featureInterests = [],
  sourceSurface = 'plans',
  accountTierAtSignup = 'free',
  note = '',
} = {}) {
  const cleanUid = String(uid || '').trim().slice(0, 128);
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 150);
  if (!cleanUid || !isValidEmail(cleanEmail)) {
    return { ok: false, error: 'Valid verified account email is required.' };
  }

  return {
    ok: true,
    payload: {
      uid: cleanUid,
      email: cleanEmail,
      displayName: String(displayName || 'Physio Hack Member').trim().slice(0, 100),
      planInterest: 'pro_pass',
      billingPreference: sanitizeBillingPreference(billingPreference),
      featureInterests: sanitizeFeatureInterests(featureInterests),
      sourceSurface: sanitizeSourceSurface(sourceSurface),
      accountTierAtSignup: WAITLIST_ACCOUNT_TIERS.includes(accountTierAtSignup)
        ? accountTierAtSignup
        : 'free',
      note: String(note || '').trim().slice(0, 240),
    },
  };
}

/**
 * Compute aggregate Admin KPIs from waitlist leads.
 */
export function computeWaitlistKpis(leads = []) {
  const list = Array.isArray(leads) ? leads : [];
  const total = list.length;
  if (total === 0) {
    return {
      total: 0,
      newCount: 0,
      annualCount: 0,
      monthlyCount: 0,
      undecidedCount: 0,
      annualPct: 0,
      monthlyPct: 0,
      topFeatureId: 'none',
      topFeatureCount: 0,
    };
  }

  let newCount = 0;
  let annualCount = 0;
  let monthlyCount = 0;
  let undecidedCount = 0;
  const featureCounts = {};

  for (let i = 0; i < list.length; i += 1) {
    const lead = list[i] || {};
    if ((lead.status || 'new') === 'new') newCount += 1;
    if (lead.billingPreference === 'annual') annualCount += 1;
    else if (lead.billingPreference === 'monthly') monthlyCount += 1;
    else undecidedCount += 1;

    const features = Array.isArray(lead.featureInterests) ? lead.featureInterests : [];
    for (let j = 0; j < features.length; j += 1) {
      const feat = features[j];
      if (WAITLIST_FEATURE_OPTIONS.includes(feat)) {
        featureCounts[feat] = (featureCounts[feat] || 0) + 1;
      }
    }
  }

  let topFeatureId = 'none';
  let topFeatureCount = 0;
  Object.keys(featureCounts).forEach((key) => {
    if (featureCounts[key] > topFeatureCount) {
      topFeatureCount = featureCounts[key];
      topFeatureId = key;
    }
  });

  return {
    total,
    newCount,
    annualCount,
    monthlyCount,
    undecidedCount,
    annualPct: Math.round((annualCount / total) * 100),
    monthlyPct: Math.round((monthlyCount / total) * 100),
    topFeatureId,
    topFeatureCount,
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  // Neutralize spreadsheet formula injection (=, +, -, @) while keeping clean RFC-4180 quoting
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Build a clean RFC-4180 CSV export of waitlist leads for launch outreach.
 */
export function buildWaitlistCsv(leads = []) {
  const headers = [
    'Email',
    'Name',
    'Status',
    'Billing Preference',
    'Account Tier',
    'Source Surface',
    'Feature Interests',
    'User Note',
    'Admin Note',
    'Created At',
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];
  const list = Array.isArray(leads) ? leads : [];
  for (let i = 0; i < list.length; i += 1) {
    const lead = list[i] || {};
    const cols = [
      lead.email || '',
      lead.displayName || '',
      lead.status || 'new',
      lead.billingPreference || 'annual',
      lead.accountTierAtSignup || 'free',
      lead.sourceSurface || 'plans',
      Array.isArray(lead.featureInterests) ? lead.featureInterests.join('; ') : '',
      lead.note || '',
      lead.adminNote || '',
      lead.createdAtIso || '',
    ];
    rows.push(cols.map(escapeCsvCell).join(','));
  }

  return rows.join('\n');
}
