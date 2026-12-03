/**
 * Physio Hack — Review & Feedback Domain Helpers
 * Pure JavaScript utilities for payload validation, sanitization, KPI analytics,
 * local guest draft persistence, and RFC-4180 CSV export.
 */

export const FEEDBACK_CATEGORIES = Object.freeze([
  'praise',
  'feature_idea',
  'bug_report',
  'usability',
  'clinical_content',
]);

export const FEEDBACK_AREAS = Object.freeze([
  'exercises',
  'game_room',
  'posture_guardian',
  'insights',
  'audio_voice',
  'general',
]);

export const FEEDBACK_SOURCE_SURFACES = Object.freeze([
  'header',
  'session_summary',
  'workspace',
  'footer',
]);

export const FEEDBACK_STATUSES = Object.freeze([
  'new',
  'reviewed',
  'planned',
  'resolved',
]);

export const FEEDBACK_ACCOUNT_TIERS = Object.freeze([
  'free',
  'trial_active',
  'pro',
]);

export const FEEDBACK_MESSAGE_MIN = 4;
export const FEEDBACK_MESSAGE_MAX = 800;
export const FEEDBACK_ADMIN_REPLY_MAX = 300;
export const LOCAL_FEEDBACK_DRAFT_KEY = 'physio_hack_feedback_draft_v1';

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function sanitizeFeedbackRating(value) {
  const num = Math.round(Number(value));
  if (!Number.isFinite(num)) return 5;
  return Math.max(1, Math.min(5, num));
}

export function sanitizeFeedbackCategory(value) {
  return FEEDBACK_CATEGORIES.includes(value) ? value : 'praise';
}

export function sanitizeFeedbackArea(value) {
  return FEEDBACK_AREAS.includes(value) ? value : 'general';
}

export function sanitizeFeedbackSource(value) {
  return FEEDBACK_SOURCE_SURFACES.includes(value) ? value : 'header';
}

export function sanitizeFeedbackStatus(value) {
  return FEEDBACK_STATUSES.includes(value) ? value : 'new';
}

export function deriveFeedbackAccountTier(proAccess = {}) {
  if (proAccess?.isPermanentPro) return 'pro';
  if (proAccess?.trialActive) return 'trial_active';
  return 'free';
}

/**
 * Validate and strictly sanitize a user review/feedback submission before writing to Firestore.
 */
export function buildSanitizedFeedbackInput({
  uid,
  email = '',
  displayName = '',
  rating = 5,
  category = 'praise',
  area = 'general',
  sourceSurface = 'header',
  message = '',
  locale = 'en',
  accountTier = 'free',
} = {}) {
  const cleanUid = String(uid || '').trim().slice(0, 128);
  if (!cleanUid || !/^[a-zA-Z0-9_-]+$/.test(cleanUid)) {
    return { ok: false, error: 'Signed-in account is required to submit feedback.' };
  }

  const rawRating = Math.round(Number(rating));
  if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
    return { ok: false, error: 'Please choose a star rating from 1 to 5.' };
  }

  const cleanMessage = String(message || '').trim().slice(0, FEEDBACK_MESSAGE_MAX);
  if (cleanMessage.length < FEEDBACK_MESSAGE_MIN) {
    return {
      ok: false,
      error: `Please enter at least ${FEEDBACK_MESSAGE_MIN} characters so we can understand your feedback.`,
    };
  }

  const rawEmail = String(email || '').trim().toLowerCase().slice(0, 150);
  const cleanEmail = SIMPLE_EMAIL_RE.test(rawEmail) ? rawEmail : '';

  return {
    ok: true,
    payload: {
      uid: cleanUid,
      email: cleanEmail,
      displayName: String(displayName || 'Physio Hack Member').trim().slice(0, 100) || 'Physio Hack Member',
      rating: rawRating,
      category: sanitizeFeedbackCategory(category),
      area: sanitizeFeedbackArea(area),
      sourceSurface: sanitizeFeedbackSource(sourceSurface),
      message: cleanMessage,
      locale: locale === 'my' ? 'my' : 'en',
      accountTier: FEEDBACK_ACCOUNT_TIERS.includes(accountTier) ? accountTier : 'free',
    },
  };
}

/**
 * Compute aggregate review & feedback KPIs for the Admin Console.
 */
export function computeFeedbackKpis(items = []) {
  const list = Array.isArray(items) ? items : [];
  const total = list.length;
  const ratingDistribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  if (total === 0) {
    return {
      total: 0,
      newCount: 0,
      avgRating: 0,
      positivePct: 0,
      ratingDistribution,
      topCategory: 'none',
      topCategoryCount: 0,
      topArea: 'none',
      topAreaCount: 0,
    };
  }

  let newCount = 0;
  let ratingSum = 0;
  let positiveCount = 0;
  const categoryCounts = {};
  const areaCounts = {};

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i] || {};
    if ((item.status || 'new') === 'new') newCount += 1;

    const r = sanitizeFeedbackRating(item.rating);
    ratingSum += r;
    ratingDistribution[r] = (ratingDistribution[r] || 0) + 1;
    if (r >= 4) positiveCount += 1;

    const cat = sanitizeFeedbackCategory(item.category);
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

    const area = sanitizeFeedbackArea(item.area);
    areaCounts[area] = (areaCounts[area] || 0) + 1;
  }

  let topCategory = 'none';
  let topCategoryCount = 0;
  Object.keys(categoryCounts).forEach((k) => {
    if (categoryCounts[k] > topCategoryCount) {
      topCategoryCount = categoryCounts[k];
      topCategory = k;
    }
  });

  let topArea = 'none';
  let topAreaCount = 0;
  Object.keys(areaCounts).forEach((k) => {
    if (areaCounts[k] > topAreaCount) {
      topAreaCount = areaCounts[k];
      topArea = k;
    }
  });

  return {
    total,
    newCount,
    avgRating: Math.round((ratingSum / total) * 10) / 10,
    positivePct: Math.round((positiveCount / total) * 100),
    ratingDistribution,
    topCategory,
    topCategoryCount,
    topArea,
    topAreaCount,
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Build a clean RFC-4180 CSV export of user feedback & reviews with formula-injection protection.
 */
export function buildFeedbackCsv(items = []) {
  const headers = [
    'Date',
    'Rating',
    'Category',
    'Area',
    'Status',
    'Member Name',
    'Email',
    'Account Tier',
    'Locale',
    'Source',
    'Message',
    'Team Reply',
  ];

  const rows = [headers.map(escapeCsvCell).join(',')];
  const list = Array.isArray(items) ? items : [];

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i] || {};
    const cols = [
      item.createdAtIso || '',
      sanitizeFeedbackRating(item.rating),
      item.category || 'praise',
      item.area || 'general',
      item.status || 'new',
      item.displayName || '',
      item.email || '',
      item.accountTier || 'free',
      item.locale || 'en',
      item.sourceSurface || 'header',
      item.message || '',
      item.adminReply || '',
    ];
    rows.push(cols.map(escapeCsvCell).join(','));
  }

  return rows.join('\n');
}

export function loadLocalFeedbackDraft() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LOCAL_FEEDBACK_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      rating: sanitizeFeedbackRating(parsed.rating),
      category: sanitizeFeedbackCategory(parsed.category),
      area: sanitizeFeedbackArea(parsed.area),
      message: String(parsed.message || '').slice(0, FEEDBACK_MESSAGE_MAX),
    };
  } catch {
    return null;
  }
}

export function saveLocalFeedbackDraft(draft) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const payload = {
      rating: sanitizeFeedbackRating(draft?.rating),
      category: sanitizeFeedbackCategory(draft?.category),
      area: sanitizeFeedbackArea(draft?.area),
      message: String(draft?.message || '').slice(0, FEEDBACK_MESSAGE_MAX),
    };
    window.localStorage.setItem(LOCAL_FEEDBACK_DRAFT_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalFeedbackDraft() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(LOCAL_FEEDBACK_DRAFT_KEY);
  } catch {
    // Ignore storage errors
  }
}
