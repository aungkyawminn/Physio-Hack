/**
 * Physio Hack — Pure GA4 Event & Parameter Sanitizer
 *
 * Ensures every Google Analytics event strictly satisfies GA4 naming limits,
 * strips PII or user-authored notes, and never transmits camera/pose data.
 */

const BLOCKED_PII_PARAM_KEYS = new Set([
  'email',
  'user_email',
  'displayname',
  'display_name',
  'name',
  'photourl',
  'photo_url',
  'note',
  'adminnote',
  'admin_note',
  'message',
  'token',
  'idtoken',
  'landmarks',
  'video',
]);

/**
 * Validates and normalizes a GA4 event name (letters/digits/underscores, starts with letter, max 40 chars).
 */
export function sanitizeAnalyticsEventName(rawName) {
  if (typeof rawName !== 'string') return '';
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!cleaned || !/^[a-z][a-z0-9_]{0,39}$/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

/**
 * Strips PII keys, normalizes parameter names, caps string values to 100 chars,
 * and caps parameter count to 25 per GA4 event limits.
 */
export function sanitizeAnalyticsParams(rawParams = {}) {
  if (!rawParams || typeof rawParams !== 'object') {
    return {};
  }

  const out = {};
  let count = 0;

  for (const [rawKey, rawVal] of Object.entries(rawParams)) {
    if (count >= 25) break;
    if (rawVal === undefined || rawVal === null) continue;

    const cleanKey = String(rawKey || '')
      .trim()
      .replace(/[^a-zA-Z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);

    if (!cleanKey || !/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(cleanKey)) {
      continue;
    }

    if (BLOCKED_PII_PARAM_KEYS.has(cleanKey.toLowerCase())) {
      continue;
    }

    if (typeof rawVal === 'boolean') {
      out[cleanKey] = rawVal ? 1 : 0;
      count += 1;
    } else if (typeof rawVal === 'number') {
      if (Number.isFinite(rawVal)) {
        out[cleanKey] = Math.round(rawVal * 100) / 100;
        count += 1;
      }
    } else if (typeof rawVal === 'string') {
      const trimmed = rawVal.trim();
      if (!trimmed) continue;
      // Redact accidental email addresses inside string values
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        continue;
      }
      out[cleanKey] = trimmed.slice(0, 100);
      count += 1;
    }
  }

  return out;
}

/**
 * Builds a clean GA4 `page_view` parameter object for SPA screen and public route transitions.
 */
export function buildPageViewPayload({
  view = 'landing',
  locale = 'en',
  title = '',
  origin = '',
  pathname = '/',
  search = '',
} = {}) {
  const safeView = String(view || 'landing')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 40) || 'landing';
  const safeLocale = locale === 'my' ? 'my' : 'en';
  const cleanPath = String(pathname || '/').startsWith('/')
    ? String(pathname || '/')
    : `/${String(pathname || '')}`;
  const virtualPath =
    cleanPath !== '/'
      ? cleanPath
      : safeView === 'landing'
        ? '/'
        : `/${safeView}`;

  const langQuery = safeLocale === 'my' && !String(search || '').includes('lang=') ? '?lang=my' : '';
  const cleanOrigin = String(origin || '').replace(/\/+$/, '');
  const pageLocation = cleanOrigin
    ? `${cleanOrigin}${virtualPath}${langQuery}`
    : `${virtualPath}${langQuery}`;

  return sanitizeAnalyticsParams({
    screen_name: safeView,
    page_path: `${virtualPath}${langQuery}`,
    page_location: pageLocation,
    page_title: title || `Physio Hack — ${safeView}`,
    language: safeLocale,
  });
}
