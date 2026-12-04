import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHYSIO_HACK_CUSTOM_AUTH_DOMAIN,
  isFirebaseAuthProxyPath,
  normalizeAuthDomain,
  isCustomFirebaseAuthDomain,
  resolveFirebaseRuntimeConfig,
  formatFirebaseAuthDiagnosticError,
} from './firebaseAuthConfig.js';

const MOCK_APPLET = {
  projectId: 'gen-lang-client-0332673097',
  appId: '1:237465878569:web:7c129bf56a20056d995c38',
  apiKey: 'AIzaSyTestKey12345',
  authDomain: 'gen-lang-client-0332673097.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-f4404869-ebe3-490e-b63c-98461428f3fa',
  storageBucket: 'gen-lang-client-0332673097.firebasestorage.app',
  messagingSenderId: '237465878569',
  oAuthClientId: '237465878569-m3hhnatgi0vcbndlscutojdl41hj2k60.apps.googleusercontent.com',
  recaptchaSiteKey: '',
};

test('isFirebaseAuthProxyPath strictly allows /__/auth/* and /__/firebase/init.json only', () => {
  assert.equal(isFirebaseAuthProxyPath('/__/auth/handler'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/auth/handler.js'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/auth/iframe'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/firebase/init.json'), true);
  assert.equal(isFirebaseAuthProxyPath('/__/auth.evil.com'), false);
  assert.equal(isFirebaseAuthProxyPath('/__/auth/../secret'), false);
  assert.equal(isFirebaseAuthProxyPath('/privacy'), false);
  assert.equal(isFirebaseAuthProxyPath('/'), false);
});

test('normalizeAuthDomain strips protocol, paths, quotes, and falls back when invalid', () => {
  assert.equal(
    normalizeAuthDomain('https://physiohack.com/', 'gen-lang-client-0332673097'),
    'physiohack.com'
  );
  assert.equal(
    normalizeAuthDomain('  "https://PHYSIOHACK.COM/__/auth/handler?foo=1"  ', 'gen-lang-client-0332673097'),
    'physiohack.com'
  );
  assert.equal(
    normalizeAuthDomain('www.physiohack.com:443', 'gen-lang-client-0332673097'),
    'www.physiohack.com'
  );
  assert.equal(
    normalizeAuthDomain('', 'gen-lang-client-0332673097'),
    'gen-lang-client-0332673097.firebaseapp.com'
  );
  assert.equal(
    normalizeAuthDomain('not a valid domain', 'gen-lang-client-0332673097'),
    'gen-lang-client-0332673097.firebaseapp.com'
  );
  assert.equal(
    normalizeAuthDomain('MY_APP_URL', 'gen-lang-client-0332673097'),
    'gen-lang-client-0332673097.firebaseapp.com'
  );
  assert.equal(normalizeAuthDomain('http://localhost:3000/test', 'demo-proj'), 'localhost:3000');
});

test('isCustomFirebaseAuthDomain distinguishes custom domains from firebaseapp.com and web.app', () => {
  assert.equal(
    isCustomFirebaseAuthDomain('gen-lang-client-0332673097.firebaseapp.com', 'gen-lang-client-0332673097'),
    false
  );
  assert.equal(
    isCustomFirebaseAuthDomain('gen-lang-client-0332673097.web.app', 'gen-lang-client-0332673097'),
    false
  );
  assert.equal(
    isCustomFirebaseAuthDomain('physiohack.com', 'gen-lang-client-0332673097'),
    true
  );
});

test('resolveFirebaseRuntimeConfig uses branded physiohack.com authDomain by default and honors explicit VITE_FIREBASE_AUTH_DOMAIN override', () => {
  const baseResolved = resolveFirebaseRuntimeConfig({ env: {}, applet: MOCK_APPLET });
  assert.equal(baseResolved.projectId, 'gen-lang-client-0332673097');
  assert.equal(baseResolved.authDomain, PHYSIO_HACK_CUSTOM_AUTH_DOMAIN);
  assert.equal(baseResolved.authDomain, 'physiohack.com');
  assert.equal(
    baseResolved.defaultFirebaseAuthDomain,
    'gen-lang-client-0332673097.firebaseapp.com'
  );
  assert.equal(baseResolved.isCustomAuthDomain, true);
  assert.equal(baseResolved.source, 'applet-config');
  assert.equal(baseResolved.firestoreDatabaseId, 'ai-studio-f4404869-ebe3-490e-b63c-98461428f3fa');

  // Explicit override back to firebaseapp.com or subdomain works cleanly
  const firebaseAppOverride = resolveFirebaseRuntimeConfig({
    env: { VITE_FIREBASE_AUTH_DOMAIN: 'gen-lang-client-0332673097.firebaseapp.com' },
    applet: MOCK_APPLET,
  });
  assert.equal(firebaseAppOverride.authDomain, 'gen-lang-client-0332673097.firebaseapp.com');
  assert.equal(firebaseAppOverride.isCustomAuthDomain, false);
  assert.equal(firebaseAppOverride.source, 'applet-config+env');
});

test('resolveFirebaseRuntimeConfig supports full custom Firebase project env overrides and rejects unconfigured state', () => {
  const fullEnv = resolveFirebaseRuntimeConfig({
    env: {
      VITE_FIREBASE_API_KEY: 'AIzaCustomProdKey',
      VITE_FIREBASE_PROJECT_ID: 'physiohack-prod',
      VITE_FIREBASE_AUTH_DOMAIN: '',
      VITE_FIREBASE_DATABASE_ID: '(default)',
    },
    applet: MOCK_APPLET,
  });
  assert.equal(fullEnv.projectId, 'physiohack-prod');
  assert.equal(fullEnv.apiKey, 'AIzaCustomProdKey');
  assert.equal(fullEnv.authDomain, 'physiohack-prod.firebaseapp.com');
  assert.equal(fullEnv.isCustomAuthDomain, false);
  assert.equal(fullEnv.source, 'env');

  assert.equal(
    resolveFirebaseRuntimeConfig({
      env: {},
      applet: { projectId: 'remixed-project-id', apiKey: 'dummy' },
    }),
    null
  );
});

test('formatFirebaseAuthDiagnosticError surfaces exact hostname, projectId, and custom authDomain guidance', () => {
  const unauthApex = formatFirebaseAuthDiagnosticError(
    { code: 'auth/unauthorized-domain', message: 'Firebase: Error (auth/unauthorized-domain).' },
    {
      hostname: 'www.physiohack.com',
      projectId: 'gen-lang-client-0332673097',
      authDomain: 'physiohack.com',
    }
  );
  assert.match(unauthApex, /www\.physiohack\.com/);
  assert.match(unauthApex, /physiohack\.com/);
  assert.match(unauthApex, /gen-lang-client-0332673097/);

  const customRedirectErr = formatFirebaseAuthDiagnosticError(
    { code: 'auth/internal-error', message: 'redirect_uri_mismatch' },
    {
      hostname: 'physiohack.com',
      projectId: 'gen-lang-client-0332673097',
      authDomain: 'physiohack.com',
    }
  );
  assert.match(customRedirectErr, /physiohack\.com\/__\/auth\/handler/);
  assert.match(customRedirectErr, /Authorized redirect URIs/);

  const referrerBlocked = formatFirebaseAuthDiagnosticError(
    {
      code: 'auth/requests-from-referer-https://physiohack.com-are-blocked',
      message: 'API_KEY_HTTP_REFERRER_BLOCKED',
    },
    {
      hostname: 'physiohack.com',
      projectId: 'gen-lang-client-0332673097',
      authDomain: 'physiohack.com',
    }
  );
  assert.match(referrerBlocked, /https:\/\/physiohack\.com\/\*/);
  assert.match(referrerBlocked, /gen-lang-client-0332673097/);
});
