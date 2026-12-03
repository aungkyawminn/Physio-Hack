/**
 * Physio Hack — Modular Firebase v10+ Service (Auth, Firestore, App Check)
 * Supports provisioned firebase-applet-config.json AND VITE_FIREBASE_* environment overrides.
 */
import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import appletConfig from '../../firebase-applet-config.json';
import { sanitizeGameMechanicsConfig, formatAuditSummary } from './gameConfig.js';
import { createFirstLoginTrialEntitlements } from './entitlements.js';
import { buildSanitizedWaitlistInput, sanitizeWaitlistStatus } from './waitlist.js';
import { sanitizeProWorkspaceForCloud } from './proWorkspace.js';
import {
  buildSanitizedFeedbackInput,
  sanitizeFeedbackStatus,
  FEEDBACK_ADMIN_REPLY_MAX,
} from './feedback.js';

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
};

function resolveFirebaseConfig() {
  const env = import.meta.env || {};
  const envConfigured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);
  if (envConfigured) {
    return {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || `${env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
      appId: env.VITE_FIREBASE_APP_ID || '',
      firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID || '(default)',
      recaptchaSiteKey: env.VITE_FIREBASE_APPCHECK_KEY || '',
      source: 'env',
    };
  }

  if (appletConfig?.apiKey && appletConfig?.projectId && appletConfig.projectId !== 'remixed-project-id') {
    return {
      ...appletConfig,
      recaptchaSiteKey: env.VITE_FIREBASE_APPCHECK_KEY || appletConfig.recaptchaSiteKey || '',
      source: 'applet-config',
    };
  }

  return null;
}

const resolvedConfig = resolveFirebaseConfig();

export const isFirebaseConfigured = Boolean(resolvedConfig);
export const firebaseConfigSource = resolvedConfig?.source || 'unconfigured';
export let isAppCheckActive = false;

let app = null;
let auth = null;
let db = null;
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(resolvedConfig);
    auth = getAuth(app);
    db = resolvedConfig.firestoreDatabaseId
      ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
      : getFirestore(app);

    // Initialize Firebase App Check cleanly when a reCAPTCHA v3 site key is provided
    if (typeof window !== 'undefined' && resolvedConfig.recaptchaSiteKey) {
      try {
        if (import.meta.env?.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN) {
          window.FIREBASE_APPCHECK_DEBUG_TOKEN =
            import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN === 'true'
              ? true
              : import.meta.env.VITE_FIREBASE_APPCHECK_DEBUG_TOKEN;
        }
        initializeAppCheck(app, {
          provider: new ReCaptchaV3Provider(resolvedConfig.recaptchaSiteKey),
          isTokenAutoRefreshEnabled: true,
        });
        isAppCheckActive = true;
      } catch (err) {
        console.warn('Firebase App Check skipped:', err?.message || err);
      }
    }
  } catch (err) {
    console.warn('Firebase initialization fallback to local Guest mode:', err?.message || err);
    app = null;
    auth = null;
    db = null;
  }
}

export { app, auth, db };

/**
 * Structured Firestore error handler providing auth context and operation path.
 */
export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified ?? null,
      isAnonymous: auth?.currentUser?.isAnonymous ?? null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo:
        auth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Validate Firestore connectivity on app startup.
 */
export async function testFirestoreConnection() {
  if (!db) return { connected: false, reason: 'Firebase unconfigured' };
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { connected: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('the client is offline')) {
      console.error('Please check your Firebase configuration (client offline).');
      return { connected: false, reason: 'client-offline' };
    }
    // Permission denied on /test/connection still proves live network reachability to Firestore
    return { connected: true };
  }
}

export function subscribeToAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle() {
  if (!auth) {
    throw new Error('Firebase is not configured. Configure firebase-applet-config.json or VITE_FIREBASE_* keys.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutUser() {
  if (!auth) return;
  await signOut(auth);
}

function sanitizeString(val, maxLen) {
  return String(val || '').slice(0, maxLen);
}

function toFirestoreTimestampOrNull(val) {
  if (!val) return null;
  if (val instanceof Timestamp) return val;
  if (typeof val === 'object' && typeof val.toMillis === 'function') {
    return Timestamp.fromMillis(val.toMillis());
  }
  const ms = typeof val === 'number' ? val : Date.parse(String(val));
  return Number.isFinite(ms) && ms > 0 ? Timestamp.fromMillis(ms) : null;
}

function normalizeEntitlementsFromCloud(ent = {}) {
  const startedIso = ent?.proTrialStartedAt?.toDate
    ? ent.proTrialStartedAt.toDate().toISOString()
    : typeof ent?.proTrialStartedAt === 'string'
      ? ent.proTrialStartedAt
      : '';
  const expiresIso = ent?.proTrialExpiresAt?.toDate
    ? ent.proTrialExpiresAt.toDate().toISOString()
    : typeof ent?.proTrialExpiresAt === 'string'
      ? ent.proTrialExpiresAt
      : '';
  return {
    isPro: Boolean(ent.isPro),
    unlockedInsights: Boolean(ent.unlockedInsights),
    ownedItemIds: Array.isArray(ent.ownedItemIds)
      ? ent.ownedItemIds
      : ['nordic-cedar', 'warm-chimes', 'daily-desk-relief'],
    equippedThemeId: ent.equippedThemeId || 'nordic-cedar',
    equippedAudioId: ent.equippedAudioId || 'warm-chimes',
    equippedProtocolId: ent.equippedProtocolId || 'daily-desk-relief',
    proTrialStartedAt: startedIso,
    proTrialExpiresAt: expiresIso,
  };
}

function sanitizeEntitlements(ent = {}, { forceFreeNewAccount = false } = {}) {
  const owned = Array.isArray(ent.ownedItemIds)
    ? ent.ownedItemIds.filter((id) => typeof id === 'string').slice(0, 50).map((id) => id.slice(0, 64))
    : ['nordic-cedar', 'warm-chimes', 'daily-desk-relief'];

  return {
    isPro: forceFreeNewAccount ? false : Boolean(ent.isPro),
    unlockedInsights: forceFreeNewAccount ? false : Boolean(ent.unlockedInsights),
    ownedItemIds: owned,
    equippedThemeId: sanitizeString(ent.equippedThemeId || 'nordic-cedar', 64),
    equippedAudioId: sanitizeString(ent.equippedAudioId || 'warm-chimes', 64),
    equippedProtocolId: sanitizeString(ent.equippedProtocolId || 'daily-desk-relief', 64),
    proTrialStartedAt: forceFreeNewAccount ? null : toFirestoreTimestampOrNull(ent.proTrialStartedAt),
    proTrialExpiresAt: forceFreeNewAccount ? null : toFirestoreTimestampOrNull(ent.proTrialExpiresAt),
  };
}

/**
 * Load existing user profile from Firestore or create one cleanly merging any Guest progress.
 */
export async function loadOrCreateUserProfile(firebaseUser, guestSeed = {}) {
  if (!db || !firebaseUser?.uid) return null;
  const uid = firebaseUser.uid;
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ...data,
        entitlements: normalizeEntitlementsFromCloud(data.entitlements),
      };
    }

    // Automatically initialize a server-verified one-time 30-day Pro Free Trial upon first login
    const firstLoginTrial = createFirstLoginTrialEntitlements(guestSeed.entitlements, Date.now());
    const cloudEntitlements = {
      ...sanitizeEntitlements(firstLoginTrial.entitlements, { forceFreeNewAccount: true }),
      proTrialStartedAt: serverTimestamp(),
      proTrialExpiresAt: Timestamp.fromMillis(firstLoginTrial.expiresMs),
    };

    const initialDoc = {
      uid: sanitizeString(uid, 128),
      displayName: sanitizeString(firebaseUser.displayName || 'Physio Hack Member', 100),
      email: sanitizeString(firebaseUser.email || '', 150),
      photoURL: sanitizeString(firebaseUser.photoURL || '', 500),
      xp: Math.max(0, Math.round(Number(guestSeed.xp) || 0)),
      level: Math.max(1, Math.round(Number(guestSeed.level) || 1)),
      streak: Math.max(0, Math.round(Number(guestSeed.streak) || 0)),
      lastSessionDate: sanitizeString(guestSeed.lastSessionDate || '', 32),
      deskReadinessScore: Math.max(0, Math.min(100, Math.round(Number(guestSeed.deskReadinessScore) || 60))),
      totalEstimatedCalories: Math.max(0, Number(guestSeed.totalEstimatedCalories) || 0),
      totalSessions: Math.max(0, Math.round(Number(guestSeed.totalSessions) || 0)),
      coinBalance: Math.max(
        0,
        Math.round(Number.isFinite(Number(guestSeed.coinBalance)) ? Number(guestSeed.coinBalance) : 0)
      ),
      weightKg: Math.max(30, Math.min(250, Math.round(Number(guestSeed.weightKg) || 70))),
      sessionDurationMin: Math.max(1, Math.min(15, Math.round(Number(guestSeed.sessionDurationMin) || 3))),
      entitlements: cloudEntitlements,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, initialDoc);
    return {
      ...initialDoc,
      entitlements: firstLoginTrial.entitlements,
      isNewUser: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
    return null;
  }
}

/**
 * Batch-write a completed session summary + user progression update in ONE atomic Firestore commit.
 * Never called per-frame; called strictly once at session completion.
 */
export async function saveCompletedSessionBatch(uid, sessionSummary, nextProfileStats) {
  if (!db || !uid) return null;
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const sessionPath = `users/${uid}/sessions/${sessionId}`;

  const sessionPayload = {
    userId: sanitizeString(uid, 128),
    protocolId: sanitizeString(sessionSummary.protocolId || 'daily-desk-relief', 64),
    durationSec: Math.max(1, Math.min(3600, Math.round(Number(sessionSummary.durationSec) || 60))),
    exercisesCompleted: Math.max(0, Math.min(50, Math.round(Number(sessionSummary.exercisesCompleted) || 0))),
    formAccuracy: Math.max(0, Math.min(100, Math.round(Number(sessionSummary.formAccuracy) || 0))),
    symmetryIndex: Math.max(0, Math.min(100, Math.round(Number(sessionSummary.symmetryIndex) || 0))),
    holdStabilityVariance: Math.max(0, Math.min(100, Math.round(Number(sessionSummary.holdStabilityVariance) || 12))),
    jerkyEvents: Math.max(0, Math.min(500, Math.round(Number(sessionSummary.jerkyEvents) || 0))),
    estimatedCalories: Math.max(0, Math.min(500, Number(sessionSummary.estimatedCalories) || 0)),
    xpEarned: Math.max(0, Math.min(10000, Math.round(Number(sessionSummary.xpEarned) || 0))),
    coinsEarned: Math.max(0, Math.min(10000, Math.round(Number(sessionSummary.coinsEarned) || 0))),
    standingResetCompleted: Boolean(sessionSummary.standingResetCompleted),
    inputMode: sessionSummary.inputMode === 'camera' ? 'camera' : 'simulated',
    completedAt: serverTimestamp(),
  };

  const userUpdate = {
    xp: Math.max(0, Math.round(Number(nextProfileStats.xp) || 0)),
    level: Math.max(1, Math.round(Number(nextProfileStats.level) || 1)),
    streak: Math.max(0, Math.round(Number(nextProfileStats.streak) || 0)),
    lastSessionDate: sanitizeString(nextProfileStats.lastSessionDate || '', 32),
    deskReadinessScore: Math.max(0, Math.min(100, Math.round(Number(nextProfileStats.deskReadinessScore) || 60))),
    totalEstimatedCalories: Math.max(0, Math.round((Number(nextProfileStats.totalEstimatedCalories) || 0) * 10) / 10),
    totalSessions: Math.max(0, Math.round(Number(nextProfileStats.totalSessions) || 0)),
    coinBalance: Math.max(0, Math.round(Number(nextProfileStats.coinBalance) || 0)),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'sessions', sessionId), sessionPayload);
    batch.update(doc(db, 'users', uid), userUpdate);
    await batch.commit();
    return { id: sessionId, ...sessionPayload, completedAtIso: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, sessionPath);
    return null;
  }
}

export async function saveUserSettings(uid, { displayName, photoURL, weightKg, sessionDurationMin }) {
  if (!db || !uid) return;
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: sanitizeString(displayName || 'Physio Hack Member', 100),
      photoURL: sanitizeString(photoURL || '', 500),
      weightKg: Math.max(30, Math.min(250, Math.round(Number(weightKg) || 70))),
      sessionDurationMin: Math.max(1, Math.min(15, Math.round(Number(sessionDurationMin) || 3))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export async function saveUserEntitlements(uid, coinBalance, entitlements) {
  if (!db || !uid) return;
  const userPath = `users/${uid}`;
  const owned = Array.isArray(entitlements?.ownedItemIds)
    ? entitlements.ownedItemIds.filter((id) => typeof id === 'string').slice(0, 50).map((id) => id.slice(0, 64))
    : ['nordic-cedar', 'warm-chimes', 'daily-desk-relief'];

  try {
    // Dot-notation preserves isPro, unlockedInsights, and one-time trial timestamps untouched in Firestore
    await updateDoc(doc(db, 'users', uid), {
      coinBalance: Math.max(0, Math.round(Number(coinBalance) || 0)),
      'entitlements.ownedItemIds': owned,
      'entitlements.equippedThemeId': sanitizeString(entitlements?.equippedThemeId || 'nordic-cedar', 64),
      'entitlements.equippedAudioId': sanitizeString(entitlements?.equippedAudioId || 'warm-chimes', 64),
      'entitlements.equippedProtocolId': sanitizeString(entitlements?.equippedProtocolId || 'daily-desk-relief', 64),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * Activate a user's one-time 30-day Pro Free Trial using Firestore serverTimestamp()
 * so Firestore Rules strictly enforce a single activation bounded to 30 days.
 */
export async function startProTrialInCloud(uid, expiresMs) {
  if (!db || !uid) return false;
  const userPath = `users/${uid}`;
  const safeExpiresMs = Number.isFinite(Number(expiresMs))
    ? Number(expiresMs)
    : Date.now() + 30 * 24 * 60 * 60 * 1000;
  try {
    await updateDoc(doc(db, 'users', uid), {
      'entitlements.proTrialStartedAt': serverTimestamp(),
      'entitlements.proTrialExpiresAt': Timestamp.fromMillis(safeExpiresMs),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
    return false;
  }
}

export async function fetchRecentSessions(uid, maxItems = 14) {
  if (!db || !uid) return [];
  const sessionsPath = `users/${uid}/sessions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'sessions'),
      where('userId', '==', uid),
      orderBy('completedAt', 'desc'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const completedAtIso = data.completedAt?.toDate
        ? data.completedAt.toDate().toISOString()
        : new Date().toISOString();
      return {
        id: d.id,
        ...data,
        completedAtIso,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, sessionsPath);
    return [];
  }
}

export async function fetchShopCatalog() {
  if (!db) return [];
  try {
    const q = query(collection(db, 'shopItems'), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    // Public catalog falls back cleanly to local built-in definitions if collection is not seeded yet
    return [];
  }
}

/**
 * Fetch live remotely configurable game mechanics document once on startup.
 * Falls back cleanly to null (caller merges over DEFAULT_GAME_MECHANICS) if not yet published.
 */
export async function fetchGameMechanicsConfig() {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'gameMechanics'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      mechanics: sanitizeGameMechanicsConfig(data),
      updatedByEmail: sanitizeString(data.updatedByEmail || '', 150),
      updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : '',
    };
  } catch {
    return null;
  }
}

/**
 * Check whether the authenticated UID has an entry in the split /admins collection.
 */
export async function checkIsFirestoreAdmin(uid) {
  if (!db || !uid) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

function buildAuditDoc(actor, actionType, targetId, details) {
  return {
    actorUid: sanitizeString(actor?.uid || '', 128),
    actorEmail: sanitizeString(actor?.email || '', 150),
    actionType,
    targetId: sanitizeString(targetId || 'system', 128),
    summary: formatAuditSummary(actionType, details),
    createdAt: serverTimestamp(),
  };
}

/**
 * Publish bounded Game Mechanics config + immutable Audit Log entry in one atomic batch.
 */
export async function saveGameMechanicsConfig(rawConfig, actor, actionType = 'mechanics_update', details = '') {
  if (!db || !actor?.uid) {
    throw new Error('Admin authentication required to publish live configuration.');
  }
  const clean = sanitizeGameMechanicsConfig(rawConfig);
  const configPath = 'appConfig/gameMechanics';
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const payload = {
    ...clean,
    updatedByEmail: sanitizeString(actor.email || '', 150),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'appConfig', 'gameMechanics'), payload);
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, actionType, 'gameMechanics', details)
    );
    await batch.commit();
    return {
      mechanics: clean,
      updatedByEmail: payload.updatedByEmail,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, configPath);
    return null;
  }
}

/**
 * Admin-only: List registered users ordered by most recent update.
 */
export async function fetchAllUsersForAdmin(maxItems = 50) {
  if (!db) return [];
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), orderBy('updatedAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        entitlements: normalizeEntitlementsFromCloud(data.entitlements),
        updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : '',
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Admin-only: List all entries in /admins role registry.
 */
export async function fetchAdminRoles() {
  if (!db) return [];
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Admin-only: Update a user's Sparks balance, entitlements (Pro Pass / Deep Insights), and Hero HP
 * atomically with an immutable audit log entry.
 */
export async function adminUpdateUserSupport(
  targetUid,
  { coinBalance, entitlements, deskReadinessScore },
  actor,
  actionType = 'user_entitlement_update',
  details = ''
) {
  if (!db || !targetUid || !actor?.uid) {
    throw new Error('Valid target user and admin session required.');
  }
  const userPath = `users/${targetUid}`;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const updatePayload = {
    coinBalance: Math.max(0, Math.min(10000000, Math.round(Number(coinBalance) || 0))),
    entitlements: sanitizeEntitlements(entitlements),
    deskReadinessScore: Math.max(0, Math.min(100, Math.round(Number(deskReadinessScore) || 60))),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', targetUid), updatePayload);
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, actionType, targetUid, details)
    );
    await batch.commit();
    return {
      ...updatePayload,
      entitlements: normalizeEntitlementsFromCloud(updatePayload.entitlements),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
    return null;
  }
}

/**
 * Owner-Admin only: Promote or revoke a user's entry in /admins/{targetUid} + log audit entry.
 */
export async function adminSetRole(targetUser, makeAdmin, actor) {
  if (!db || !targetUser?.uid || !actor?.uid) {
    throw new Error('Owner admin session and valid target user required.');
  }
  const rolePath = `admins/${targetUser.uid}`;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const batch = writeBatch(db);
    if (makeAdmin) {
      batch.set(doc(db, 'admins', targetUser.uid), {
        uid: sanitizeString(targetUser.uid, 128),
        email: sanitizeString(targetUser.email || '', 150),
        displayName: sanitizeString(targetUser.displayName || 'Admin User', 100),
        grantedByUid: sanitizeString(actor.uid, 128),
        grantedByEmail: sanitizeString(actor.email || '', 150),
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(doc(db, 'admins', targetUser.uid));
    }
    const label = `${makeAdmin ? 'Granted' : 'Revoked'} admin access for ${targetUser.email || targetUser.uid}`;
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, 'admin_role_change', targetUser.uid, label)
    );
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, makeAdmin ? OperationType.CREATE : OperationType.DELETE, rolePath);
    return false;
  }
}

/**
 * Admin-only: Fetch all catalog items (including inactive items) from /shopItems.
 */
export async function fetchAllShopCatalogForAdmin() {
  if (!db) return [];
  const path = 'shopItems';
  try {
    const snap = await getDocs(query(collection(db, 'shopItems'), limit(60)));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Admin-only: Create or update a Sparks catalog item + record audit entry atomically.
 */
export async function adminUpsertShopItem(item, actor, details = '') {
  if (!db || !item?.id || !actor?.uid) {
    throw new Error('Valid catalog item and admin session required.');
  }
  const cleanId = sanitizeString(item.id, 64);
  const itemPath = `shopItems/${cleanId}`;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const payload = {
    id: cleanId,
    name: sanitizeString(item.name || cleanId, 80),
    category: ['theme', 'audio', 'protocol', 'pass'].includes(item.category) ? item.category : 'protocol',
    priceCoins: Math.max(0, Math.min(50000, Math.round(Number(item.priceCoins) || 0))),
    proOnly: Boolean(item.proOnly),
    isActive: item.isActive !== false,
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'shopItems', cleanId), payload);
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, 'catalog_update', cleanId, details)
    );
    await batch.commit();
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, itemPath);
    return null;
  }
}

/**
 * Admin-only: Fetch chronological operational audit logs.
 */
export async function fetchAdminAuditLogs(maxItems = 50) {
  if (!db) return [];
  const path = 'adminAuditLogs';
  try {
    const q = query(collection(db, 'adminAuditLogs'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

function normalizeWaitlistLeadDoc(id, data = {}) {
  return {
    id,
    ...data,
    featureInterests: Array.isArray(data.featureInterests) ? data.featureInterests : [],
    createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
    updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : '',
  };
}

/**
 * Fetch the signed-in user's own Pro Pass waitlist signup, if any.
 */
export async function fetchOwnWaitlistLead(uid) {
  if (!db || !uid) return null;
  try {
    const snap = await getDoc(doc(db, 'waitlistLeads', uid));
    if (!snap.exists()) return null;
    return normalizeWaitlistLeadDoc(snap.id, snap.data());
  } catch {
    return null;
  }
}

/**
 * Create or update the signed-in user's Pro Pass waitlist entry at /waitlistLeads/{uid}.
 */
export async function upsertOwnWaitlistLead(input) {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }
  const validated = buildSanitizedWaitlistInput(input);
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  const clean = validated.payload;
  const leadPath = `waitlistLeads/${clean.uid}`;
  const leadRef = doc(db, 'waitlistLeads', clean.uid);

  try {
    const snap = await getDoc(leadRef);
    const nowIso = new Date().toISOString();
    if (snap.exists()) {
      const existingData = snap.data();
      await updateDoc(leadRef, {
        displayName: clean.displayName,
        billingPreference: clean.billingPreference,
        featureInterests: clean.featureInterests,
        note: clean.note,
        updatedAt: serverTimestamp(),
      });
      return normalizeWaitlistLeadDoc(clean.uid, {
        ...existingData,
        displayName: clean.displayName,
        billingPreference: clean.billingPreference,
        featureInterests: clean.featureInterests,
        note: clean.note,
        updatedAtIso: nowIso,
      });
    }

    const createPayload = {
      ...clean,
      status: 'new',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(leadRef, createPayload);
    return {
      id: clean.uid,
      ...clean,
      status: 'new',
      adminNote: '',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, leadPath);
    return null;
  }
}

/**
 * Admin-only: List Pro Pass waitlist signups ordered newest first.
 */
export async function fetchWaitlistLeadsForAdmin(maxItems = 200) {
  if (!db) return [];
  const path = 'waitlistLeads';
  try {
    const q = query(collection(db, 'waitlistLeads'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeWaitlistLeadDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Admin-only: Update a waitlist lead's outreach status & internal note atomically with an audit log entry.
 */
export async function adminUpdateWaitlistLead(targetUid, { status, adminNote }, actor, details = '') {
  if (!db || !targetUid || !actor?.uid) {
    throw new Error('Valid waitlist lead and admin session required.');
  }
  const cleanStatus = sanitizeWaitlistStatus(status);
  const cleanAdminNote = sanitizeString(String(adminNote || '').trim(), 240);
  const leadPath = `waitlistLeads/${targetUid}`;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'waitlistLeads', targetUid), {
      status: cleanStatus,
      adminNote: cleanAdminNote,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, 'waitlist_update', targetUid, details || `Status=${cleanStatus}`)
    );
    await batch.commit();
    return {
      status: cleanStatus,
      adminNote: cleanAdminNote,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, leadPath);
    return null;
  }
}

/**
 * Fetch the signed-in user's Pro Workspace (Multi-Desk profiles, latest Workstation Audit, 7-Day Track).
 * Single direct document read at /users/{uid}/proWorkspace/studio (zero collection listing).
 */
export async function fetchProWorkspace(uid) {
  if (!db || !uid) return null;
  const workspacePath = `users/${uid}/proWorkspace/studio`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'proWorkspace', 'studio'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      ...sanitizeProWorkspaceForCloud(data, uid),
      updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, workspacePath);
    return null;
  }
}

/**
 * Save the signed-in user's Pro Workspace document at /users/{uid}/proWorkspace/studio.
 * Never called per-frame; called strictly on explicit profile, audit, or track mutations.
 */
export async function saveProWorkspace(uid, workspace) {
  if (!db || !uid) return null;
  const workspacePath = `users/${uid}/proWorkspace/studio`;
  const clean = sanitizeProWorkspaceForCloud(workspace, uid);
  const payload = {
    ...clean,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'proWorkspace', 'studio'), payload);
    return {
      ...clean,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, workspacePath);
    return null;
  }
}

function normalizeUserFeedbackDoc(id, data = {}) {
  return {
    id,
    ...data,
    rating: Number(data.rating) || 5,
    status: data.status || 'new',
    adminReply: data.adminReply || '',
    createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : '',
    updatedAtIso: data.updatedAt?.toDate ? data.updatedAt.toDate().toISOString() : '',
  };
}

/**
 * Create a new verified user review or feedback entry at /userFeedback/{feedbackId}.
 */
export async function submitUserFeedback(input) {
  if (!db) {
    throw new Error('Firebase is not configured.');
  }
  const validated = buildSanitizedFeedbackInput(input);
  if (!validated.ok) {
    throw new Error(validated.error);
  }
  const clean = validated.payload;
  const feedbackId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const feedbackPath = `userFeedback/${feedbackId}`;
  const nowIso = new Date().toISOString();

  const createPayload = {
    id: feedbackId,
    ...clean,
    status: 'new',
    adminReply: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'userFeedback', feedbackId), createPayload);
    return {
      id: feedbackId,
      ...clean,
      status: 'new',
      adminReply: '',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, feedbackPath);
    return null;
  }
}

/**
 * Fetch the signed-in user's own submitted feedback and any team replies.
 * Uses single-field where('uid', '==', uid) and sorts client-side to avoid requiring composite indexes.
 */
export async function fetchOwnUserFeedback(uid, maxItems = 30) {
  if (!db || !uid) return [];
  const path = 'userFeedback';
  try {
    const q = query(
      collection(db, 'userFeedback'),
      where('uid', '==', uid),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => normalizeUserFeedbackDoc(d.id, d.data()))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Admin-only: List user reviews & feedback ordered newest first.
 */
export async function fetchUserFeedbackForAdmin(maxItems = 200) {
  if (!db) return [];
  const path = 'userFeedback';
  try {
    const q = query(collection(db, 'userFeedback'), orderBy('createdAt', 'desc'), limit(maxItems));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeUserFeedbackDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Admin-only: Triage feedback status and save optional team reply atomically with an audit log entry.
 */
export async function adminUpdateUserFeedback(feedbackId, { status, adminReply }, actor, details = '') {
  if (!db || !feedbackId || !actor?.uid) {
    throw new Error('Valid feedback item and admin session required.');
  }
  const cleanStatus = sanitizeFeedbackStatus(status);
  const cleanReply = sanitizeString(String(adminReply || '').trim(), FEEDBACK_ADMIN_REPLY_MAX);
  const feedbackPath = `userFeedback/${feedbackId}`;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'userFeedback', feedbackId), {
      status: cleanStatus,
      adminReply: cleanReply,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, 'feedback_update', feedbackId, details || `Status=${cleanStatus}`)
    );
    await batch.commit();
    return {
      status: cleanStatus,
      adminReply: cleanReply,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, feedbackPath);
    return null;
  }
}

/**
 * Admin-only: Remove a feedback entry (e.g. spam cleanup) atomically with an audit log entry.
 */
export async function adminDeleteUserFeedback(feedbackId, actor, details = '') {
  if (!db || !feedbackId || !actor?.uid) {
    throw new Error('Valid feedback item and admin session required.');
  }
  const feedbackPath = `userFeedback/${feedbackId}`;
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'userFeedback', feedbackId));
    batch.set(
      doc(db, 'adminAuditLogs', logId),
      buildAuditDoc(actor, 'feedback_update', feedbackId, details || 'Removed feedback entry')
    );
    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, feedbackPath);
    return false;
  }
}



