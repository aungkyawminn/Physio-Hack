/**
 * Physio Hack — Pure Firebase Auth Domain & Runtime Config Resolver
 *
 * Configures physiohack.com as the branded Google SSO authDomain (so Google Sign-In
 * displays "to continue to physiohack.com" instead of gen-lang-client-*.firebaseapp.com)
 * while supporting full or partial VITE_FIREBASE_* environment overrides.
 */

export const PHYSIO_HACK_PROVISIONED_PROJECT_ID = 'gen-lang-client-0332673097';
export const PHYSIO_HACK_CUSTOM_AUTH_DOMAIN = 'physiohack.com';
export const PHYSIO_HACK_PROVISIONED_MEASUREMENT_ID = 'G-WNH66DPKTJ';

const PLACEHOLDER_TOKENS = [
  'remixed-project-id',
  'your_auth_domain',
  'your-auth-domain',
  'your_project_id',
  'your-project-id',
  'my_app_url',
];

function cleanEnvString(val) {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/^['"]+|['"]+$/g, '').trim();
}

function isPlaceholderValue(val) {
  if (!val) return true;
  const lower = val.toLowerCase();
  return PLACEHOLDER_TOKENS.some((token) => lower.includes(token));
}

/**
 * Normalizes a Google Analytics 4 Measurement ID (`G-XXXXXXXXXX`), returning '' if empty or invalid.
 */
export function normalizeMeasurementId(rawMeasurementId) {
  const cleaned = cleanEnvString(rawMeasurementId).toUpperCase();
  if (!cleaned || isPlaceholderValue(cleaned)) return '';
  return /^G-[A-Z0-9]{4,20}$/.test(cleaned) ? cleaned : '';
}

/**
 * Builds the official Firebase Web Config endpoint URL used to dynamically discover
 * `measurementId` from `appId` + `apiKey` when not hardcoded in local config.
 */
export function buildFirebaseDynamicWebConfigUrl(appId) {
  const cleanAppId = cleanEnvString(appId);
  if (!cleanAppId || isPlaceholderValue(cleanAppId)) return '';
  return `https://firebase.googleapis.com/v1alpha/projects/-/apps/${encodeURIComponent(cleanAppId)}/webConfig`;
}

/**
 * Strictly validates whether a request pathname belongs to Firebase's OAuth helper namespace
 * (`/__/auth/*` or `/__/firebase/init.json`) so reverse proxies never act as open proxies.
 */
export function isFirebaseAuthProxyPath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/__/')) {
    return false;
  }
  if (pathname.includes('..') || pathname.includes('\\')) {
    return false;
  }
  return (
    pathname === '/__/auth' ||
    pathname.startsWith('/__/auth/') ||
    pathname === '/__/firebase/init.json'
  );
}

/**
 * Normalizes a Firebase authDomain value into a bare hostname (no protocol, path, query, or trailing slash).
 * Falls back cleanly to `<fallbackProjectId>.firebaseapp.com` if rawAuthDomain is empty or malformed.
 */
export function normalizeAuthDomain(rawAuthDomain, fallbackProjectId = '') {
  const cleanProject = cleanEnvString(fallbackProjectId);
  const defaultDomain =
    cleanProject && !isPlaceholderValue(cleanProject) ? `${cleanProject}.firebaseapp.com` : '';

  const raw = cleanEnvString(rawAuthDomain);
  if (!raw || isPlaceholderValue(raw)) {
    return defaultDomain;
  }

  // Strip protocol if someone passed "https://physiohack.com/" instead of "physiohack.com"
  let candidate = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '');
  // Strip any path, query string, or hash fragment (e.g. "/__/auth/handler")
  candidate = candidate.split(/[/?#]/)[0].trim().toLowerCase();
  // Strip trailing dots
  candidate = candidate.replace(/\.+$/, '');

  if (!candidate || /\s/.test(candidate)) {
    return defaultDomain;
  }

  const hostWithoutPort = candidate.split(':')[0];
  const isLocalhost = hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1';
  const isValidHostname =
    isLocalhost ||
    /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(
      hostWithoutPort
    );

  if (!isValidHostname) {
    return defaultDomain;
  }

  return isLocalhost ? candidate : hostWithoutPort;
}

/**
 * Checks whether an authDomain is a custom domain (such as physiohack.com) rather than
 * Firebase's built-in `<project>.firebaseapp.com` or `<project>.web.app` OAuth handler hosts.
 */
export function isCustomFirebaseAuthDomain(authDomain, projectId = '') {
  const domain = cleanEnvString(authDomain).toLowerCase();
  if (!domain) return false;
  if (domain.endsWith('.firebaseapp.com') || domain.endsWith('.web.app')) {
    return false;
  }
  const cleanProject = cleanEnvString(projectId).toLowerCase();
  if (cleanProject && domain === `${cleanProject}.firebaseapp.com`) {
    return false;
  }
  return true;
}

/**
 * Resolves the complete Firebase runtime configuration by merging optional VITE_FIREBASE_*
 * environment overrides on top of firebase-applet-config.json.
 *
 * For the provisioned Physio Hack project (`gen-lang-client-0332673097`), defaults `authDomain`
 * to `physiohack.com` and `measurementId` to the linked GA4 stream (`G-WNH66DPKTJ`).
 */
export function resolveFirebaseRuntimeConfig({ env = {}, applet = null } = {}) {
  const safeEnv = env || {};
  const hasValidApplet = Boolean(
    applet?.apiKey &&
      applet?.projectId &&
      !isPlaceholderValue(String(applet.projectId)) &&
      !isPlaceholderValue(String(applet.apiKey))
  );

  const envApiKey = cleanEnvString(safeEnv.VITE_FIREBASE_API_KEY);
  const envProjectId = cleanEnvString(safeEnv.VITE_FIREBASE_PROJECT_ID);
  const hasFullEnv = Boolean(
    envApiKey &&
      envProjectId &&
      !isPlaceholderValue(envApiKey) &&
      !isPlaceholderValue(envProjectId)
  );

  if (!hasFullEnv && !hasValidApplet) {
    return null;
  }

  const appletProjectId = hasValidApplet ? cleanEnvString(applet.projectId) : '';
  const projectId = (!isPlaceholderValue(envProjectId) && envProjectId) || appletProjectId;
  const sameAsAppletProject = Boolean(hasValidApplet && projectId === appletProjectId);
  const base = sameAsAppletProject ? applet : {};
  const apiKey = (!isPlaceholderValue(envApiKey) && envApiKey) || cleanEnvString(base.apiKey);

  if (!apiKey || !projectId) {
    return null;
  }

  const defaultFirebaseAuthDomain = `${projectId}.firebaseapp.com`;
  const envAuthDomain = cleanEnvString(safeEnv.VITE_FIREBASE_AUTH_DOMAIN);
  const brandedDefaultAuthDomain =
    projectId === PHYSIO_HACK_PROVISIONED_PROJECT_ID
      ? PHYSIO_HACK_CUSTOM_AUTH_DOMAIN
      : cleanEnvString(base.authDomain) || defaultFirebaseAuthDomain;
  const rawPreferredAuthDomain = envAuthDomain || brandedDefaultAuthDomain;
  const authDomain = normalizeAuthDomain(rawPreferredAuthDomain, projectId);

  const envDbId = cleanEnvString(safeEnv.VITE_FIREBASE_DATABASE_ID);
  const firestoreDatabaseId = envDbId || cleanEnvString(base.firestoreDatabaseId) || '(default)';

  const storageBucket =
    cleanEnvString(safeEnv.VITE_FIREBASE_STORAGE_BUCKET) || cleanEnvString(base.storageBucket) || '';
  const messagingSenderId =
    cleanEnvString(safeEnv.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
    cleanEnvString(base.messagingSenderId) ||
    '';
  const appId = cleanEnvString(safeEnv.VITE_FIREBASE_APP_ID) || cleanEnvString(base.appId) || '';
  const envMeasurementId = normalizeMeasurementId(safeEnv.VITE_FIREBASE_MEASUREMENT_ID);
  const baseMeasurementId = normalizeMeasurementId(base.measurementId);
  const measurementId =
    envMeasurementId ||
    baseMeasurementId ||
    (projectId === PHYSIO_HACK_PROVISIONED_PROJECT_ID ? PHYSIO_HACK_PROVISIONED_MEASUREMENT_ID : '');
  const oAuthClientId =
    cleanEnvString(safeEnv.VITE_FIREBASE_OAUTH_CLIENT_ID) || cleanEnvString(base.oAuthClientId) || '';
  const recaptchaSiteKey =
    cleanEnvString(safeEnv.VITE_FIREBASE_APPCHECK_KEY) ||
    cleanEnvString(base.recaptchaSiteKey) ||
    '';

  let source = 'applet-config';
  if (hasFullEnv) {
    source = 'env';
  } else if (envAuthDomain || envDbId || envMeasurementId) {
    source = 'applet-config+env';
  }

  return {
    apiKey,
    authDomain,
    defaultFirebaseAuthDomain,
    isCustomAuthDomain: isCustomFirebaseAuthDomain(authDomain, projectId),
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    measurementId,
    oAuthClientId,
    firestoreDatabaseId,
    recaptchaSiteKey,
    source,
  };
}

/**
 * Formats Firebase Auth sign-in errors into actionable, human-friendly messages
 * with exact domain/project diagnostics when custom domain SSO fails.
 */
export function formatFirebaseAuthDiagnosticError(
  err,
  { hostname = '', projectId = '', authDomain = '' } = {}
) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '');
  const lowerMsg = msg.toLowerCase();
  const cleanHost = cleanEnvString(hostname).toLowerCase();
  const cleanProject = cleanEnvString(projectId);
  const cleanAuthDomain = cleanEnvString(authDomain).toLowerCase();
  const customAuthActive = isCustomFirebaseAuthDomain(cleanAuthDomain, cleanProject);

  if (code.includes('popup-closed-by-user') || lowerMsg.includes('popup-closed')) {
    return 'Sign-in popup was closed before completing.';
  }
  if (code.includes('cancelled-popup-request')) {
    return 'Another sign-in window is already open.';
  }
  if (code.includes('popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }

  if (
    lowerMsg.includes('api_key_http_referrer_blocked') ||
    lowerMsg.includes('requests-from-referer') ||
    code.includes('invalid-api-key')
  ) {
    const hostHint = cleanHost ? `https://${cleanHost}/*` : 'your custom domain';
    return `Google Sign-In API key blocked ${hostHint}. In Google Cloud Console -> Credentials${cleanProject ? ` (${cleanProject})` : ''}, add ${hostHint} (both apex and www) under the Browser API Key Website restrictions.`;
  }

  if (code.includes('unauthorized-domain') || lowerMsg.includes('unauthorized-domain')) {
    const hostLabel = cleanHost || 'this domain';
    const siblingHint =
      cleanHost && !cleanHost.startsWith('www.') && cleanHost.includes('.')
        ? ` (and www.${cleanHost})`
        : cleanHost.startsWith('www.')
          ? ` (and ${cleanHost.slice(4)})`
          : '';
    const projectHint = cleanProject ? ` in Firebase project "${cleanProject}"` : '';
    return `Google Sign-In is not authorized for "${hostLabel}"${projectHint}. Add ${hostLabel}${siblingHint} in Firebase Console -> Authentication -> Settings -> Authorized domains, or continue in Guest mode.`;
  }

  if (
    customAuthActive &&
    (lowerMsg.includes('redirect_uri_mismatch') ||
      code.includes('invalid-auth-event') ||
      code.includes('internal-error') ||
      code.includes('operation-not-supported'))
  ) {
    return `Custom authDomain "${cleanAuthDomain}" needs two live steps: (1) redeploy ${cleanAuthDomain} so https://${cleanAuthDomain}/__/auth/handler proxies Firebase Auth, and (2) add https://${cleanAuthDomain}/__/auth/handler to Google Cloud Console -> Credentials -> OAuth 2.0 Client Authorized redirect URIs.`;
  }

  if (code.includes('network-request-failed')) {
    return 'Network connection interrupted while signing in. Please check your internet connection and try again.';
  }
  if (code.includes('resource-exhausted') || lowerMsg.includes('quota exceeded')) {
    return 'Cloud sync quota was temporarily reached. Your session progress remains saved locally on this device.';
  }

  return msg || 'Unable to sign in with Google right now. Guest mode remains available.';
}
