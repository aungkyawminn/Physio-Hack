/**
 * Physio Hack — Firebase Google Analytics (GA4) Service
 *
 * Automatically resolves or dynamically fetches `measurementId` from Firebase Web Config,
 * initializes `firebase/analytics` safely across browsers/iframes, strips PII via
 * `analyticsConfig.js`, and tracks SPA views, relief sessions, motion games, and sign-ins.
 */
import {
  getAnalytics,
  isSupported,
  logEvent,
  setUserId,
  setUserProperties,
} from 'firebase/analytics';
import { app, firebaseRuntimeConfig } from './firebase.js';
import {
  buildFirebaseDynamicWebConfigUrl,
  normalizeMeasurementId,
} from './firebaseAuthConfig.js';
import {
  sanitizeAnalyticsEventName,
  sanitizeAnalyticsParams,
  buildPageViewPayload,
} from './analyticsConfig.js';

let analyticsInstance = null;
let initPromise = null;
let resolvedMeasurementId = firebaseRuntimeConfig?.measurementId || '';
const pendingQueue = [];
const MAX_PENDING_EVENTS = 20;
let lastPageSignature = '';

/**
 * Fetches `measurementId` directly from Firebase's public Web Config endpoint
 * (`/v1alpha/projects/-/apps/{appId}/webConfig`) when not already present in local config.
 */
async function fetchDynamicMeasurementIdIfNeeded() {
  if (resolvedMeasurementId) {
    return resolvedMeasurementId;
  }
  const appId = firebaseRuntimeConfig?.appId || '';
  const apiKey = firebaseRuntimeConfig?.apiKey || '';
  const url = buildFirebaseDynamicWebConfigUrl(appId);
  if (!url || !apiKey || typeof fetch !== 'function') {
    return '';
  }

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!res.ok) return '';
    const json = await res.json();
    const fetched = normalizeMeasurementId(json?.measurementId);
    if (fetched) {
      resolvedMeasurementId = fetched;
    }
    return resolvedMeasurementId;
  } catch {
    return '';
  }
}

function flushPendingEvents() {
  if (!analyticsInstance) {
    pendingQueue.length = 0;
    return;
  }
  while (pendingQueue.length > 0) {
    const item = pendingQueue.shift();
    try {
      logEvent(analyticsInstance, item.eventName, item.params);
    } catch {
      // Ignore non-fatal analytics transport errors
    }
  }
}

/**
 * Initializes Firebase Google Analytics once in supported browser environments.
 */
export function initAnalytics() {
  if (typeof window === 'undefined' || !app) {
    return Promise.resolve({ enabled: false, measurementId: '' });
  }
  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      const supported = await isSupported();
      if (!supported) {
        pendingQueue.length = 0;
        return { enabled: false, measurementId: resolvedMeasurementId };
      }

      const measurementId = await fetchDynamicMeasurementIdIfNeeded();
      analyticsInstance = getAnalytics(app);

      if (typeof window !== 'undefined') {
        window.__PHYSIO_HACK_ANALYTICS__ = Object.freeze({
          enabled: true,
          measurementId: measurementId || app.options?.measurementId || '',
        });
      }

      flushPendingEvents();
      return {
        enabled: true,
        measurementId: measurementId || app.options?.measurementId || '',
      };
    } catch {
      analyticsInstance = null;
      pendingQueue.length = 0;
      return { enabled: false, measurementId: '' };
    }
  })();

  return initPromise;
}

/**
 * Logs a sanitized GA4 event, queuing early startup events until `initAnalytics()` settles.
 */
export function trackAnalyticsEvent(rawEventName, rawParams = {}) {
  if (typeof window === 'undefined' || !app) return;
  const eventName = sanitizeAnalyticsEventName(rawEventName);
  if (!eventName) return;
  const params = sanitizeAnalyticsParams(rawParams);

  if (analyticsInstance) {
    try {
      logEvent(analyticsInstance, eventName, params);
    } catch {
      // Ignore blocked ad-blocker / third-party network errors
    }
    return;
  }

  if (pendingQueue.length < MAX_PENDING_EVENTS) {
    pendingQueue.push({ eventName, params });
  }
  initAnalytics();
}

/**
 * Tracks SPA screen & public route changes with deduplication against rapid double-fires.
 */
export function trackScreenView({ view = 'landing', locale = 'en' } = {}) {
  if (typeof window === 'undefined') return;
  const payload = buildPageViewPayload({
    view,
    locale,
    title: typeof document !== 'undefined' ? document.title : '',
    origin: window.location?.origin || '',
    pathname: window.location?.pathname || '/',
    search: window.location?.search || '',
  });

  const signature = `${payload.screen_name}|${payload.page_path}|${payload.language}`;
  if (signature === lastPageSignature) {
    return;
  }
  lastPageSignature = signature;
  trackAnalyticsEvent('page_view', payload);
}

/**
 * Associates non-PII account state (`uid`, tier, locale, theme) with Google Analytics.
 */
export function syncAnalyticsUser(uid, { hasPro = false, locale = 'en', themeId = '' } = {}) {
  if (typeof window === 'undefined' || !app) return;
  initAnalytics().then(() => {
    if (!analyticsInstance) return;
    try {
      setUserId(analyticsInstance, uid ? String(uid).slice(0, 128) : null);
      setUserProperties(
        analyticsInstance,
        sanitizeAnalyticsParams({
          account_tier: uid ? (hasPro ? 'pro' : 'free') : 'guest',
          app_locale: locale === 'my' ? 'my' : 'en',
          equipped_theme: themeId || 'nordic-cedar',
        })
      );
    } catch {
      // Ignore restricted storage errors
    }
  });
}

export function trackAuthEvent(action, { isNewUser = false } = {}) {
  if (action === 'login') {
    trackAnalyticsEvent(isNewUser ? 'sign_up' : 'login', { method: 'google' });
  } else if (action === 'logout') {
    trackAnalyticsEvent('logout', { method: 'google' });
  }
}

export function trackSessionStart({ protocolId, stageId, inputMode, durationMin } = {}) {
  trackAnalyticsEvent('physio_session_start', {
    protocol_id: protocolId || 'daily-desk-relief',
    initial_stage_id: stageId || 'default',
    input_mode: inputMode === 'simulated' ? 'simulated' : 'camera',
    duration_min: Number(durationMin) || 3,
  });
}

export function trackSessionComplete(summary = {}) {
  trackAnalyticsEvent('physio_session_complete', {
    protocol_id: summary.protocolId || 'daily-desk-relief',
    duration_sec: Number(summary.durationSec) || 0,
    exercises_completed: Number(summary.exercisesCompleted) || 0,
    form_accuracy: Number(summary.formAccuracy) || 0,
    symmetry_index: Number(summary.symmetryIndex) || 0,
    xp_earned: Number(summary.xpEarned) || 0,
    input_mode: summary.inputMode === 'simulated' ? 'simulated' : 'camera',
  });
}

export function trackGameStart({ gameId, inputMode, playMode = 'solo' } = {}) {
  trackAnalyticsEvent('motion_game_start', {
    game_id: gameId || 'unknown',
    input_mode: inputMode === 'simulated' ? 'simulated' : 'camera',
    play_mode: playMode || 'solo',
  });
}

export function trackGameComplete({ gameId, score = 0, isNewBest = false, inputMode = 'camera' } = {}) {
  trackAnalyticsEvent('motion_game_complete', {
    game_id: gameId || 'unknown',
    score: Number(score) || 0,
    is_new_best: Boolean(isNewBest),
    input_mode: inputMode === 'simulated' ? 'simulated' : 'camera',
  });
}
