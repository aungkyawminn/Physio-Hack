import { defineStore } from 'pinia';
import {
  isFirebaseConfigured,
  isAppCheckActive,
  firebaseConfigSource,
  subscribeToAuth,
  signInWithGoogle,
  signOutUser,
  loadOrCreateUserProfile,
  saveCompletedSessionBatch,
  saveUserSettings,
  saveUserEntitlements,
  startProTrialInCloud,
  fetchRecentSessions,
  testFirestoreConnection,
} from '../services/firebase.js';
import {
  calculateLevelFromXp,
  getReadinessStatus,
  updateReadinessScore,
  calculateCurrentHeroHp,
  computeDailyProgress,
  toLocalDateKey,
} from '../services/physioEngine.js';
import {
  evaluateProAccess,
  activateOneTimeProTrial,
} from '../services/entitlements.js';
import { useConfigStore } from './configStore.js';
import { useAdminStore } from './adminStore.js';
import { useShopStore } from './shopStore.js';
import { useProWorkspaceStore } from './proWorkspaceStore.js';
import { useGuardianStore } from './guardianStore.js';
import { useGameRoomStore } from './gameRoomStore.js';
import { useGameStore } from './gameStore.js';
import { clearLocalDeviceData } from '../services/legalContent.js';
import {
  createDefaultGuestSnapshot,
  sanitizeGuestSnapshot,
  computeSessionAverages,
} from '../services/guestSnapshot.js';

function formatFirebaseAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '');
  if (code.includes('popup-closed-by-user') || msg.includes('popup-closed')) {
    return 'Sign-in popup was closed before completing.';
  }
  if (code.includes('cancelled-popup-request')) {
    return 'Another sign-in window is already open.';
  }
  if (code.includes('popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
  }
  if (code.includes('unauthorized-domain') || msg.includes('unauthorized-domain')) {
    return 'Google Sign-In is not yet authorized for this domain. You can continue in Guest mode, or add this domain in Firebase Auth Authorized Domains.';
  }
  if (code.includes('network-request-failed')) {
    return 'Network connection interrupted while signing in. Please check your internet connection and try again.';
  }
  if (code.includes('resource-exhausted') || msg.toLowerCase().includes('quota exceeded')) {
    return 'Cloud sync quota was temporarily reached. Your session progress remains saved locally on this device.';
  }
  return msg || 'Unable to sign in with Google right now. Guest mode remains available.';
}

const LOCAL_STORAGE_KEY = 'physio_hack_guest_v1';

function getTodayDateKey() {
  return toLocalDateKey(Date.now());
}

function getYesterdayDateKey() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toLocalDateKey(d);
}

function safeFiniteNumber(val, fallback) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function loadGuestSnapshot() {
  const defaults = createDefaultGuestSnapshot();
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const { snapshot, cleanedLegacySeed } = sanitizeGuestSnapshot(parsed);
    if (cleanedLegacySeed) {
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(snapshot));
      } catch {
        // Ignore storage errors
      }
    }
    return snapshot;
  } catch {
    return defaults;
  }
}

export const useUserStore = defineStore('user', {
  state: () => {
    const seed = loadGuestSnapshot();
    return {
      authReady: false,
      isAuthenticated: false,
      uid: null,
      authError: '',
      syncError: '',
      firebaseConfigured: isFirebaseConfigured,
      firebaseConfigSource,
      appCheckActive: isAppCheckActive,
      firestoreConnected: true,

      displayName: seed.displayName,
      email: seed.email,
      photoURL: seed.photoURL,
      xp: seed.xp,
      level: seed.level,
      streak: seed.streak,
      lastSessionDate: seed.lastSessionDate,
      deskReadinessScore: seed.deskReadinessScore,
      totalEstimatedCalories: seed.totalEstimatedCalories,
      totalSessions: seed.totalSessions,
      coinBalance: seed.coinBalance,
      weightKg: seed.weightKg,
      sessionDurationMin: seed.sessionDurationMin,
      entitlements: { ...seed.entitlements },
      sessions: Array.isArray(seed.sessions) ? seed.sessions : [],
    };
  },

  getters: {
    levelInfo(state) {
      return calculateLevelFromXp(state.xp);
    },
    lastSessionIso(state) {
      return state.sessions?.[0]?.completedAtIso || '';
    },
    heroHpState(state) {
      const configStore = useConfigStore();
      const lastIso = state.sessions?.[0]?.completedAtIso || '';
      return calculateCurrentHeroHp(state.deskReadinessScore, lastIso, Date.now(), configStore.mechanics);
    },
    currentHeroHp() {
      return this.heroHpState.currentHp;
    },
    readiness() {
      return getReadinessStatus(this.currentHeroHp);
    },
    dailyProgress(state) {
      const configStore = useConfigStore();
      return computeDailyProgress(state.sessions, Date.now(), configStore.mechanics.dailyBreakGoal);
    },
    proAccess(state) {
      return evaluateProAccess(state.entitlements);
    },
    hasProAccess() {
      return this.proAccess.hasPro;
    },
    hasDeepInsights() {
      return this.proAccess.hasInsights;
    },
    avgSymmetry(state) {
      return computeSessionAverages(state.sessions).avgSymmetry;
    },
    avgHoldVariance(state) {
      return computeSessionAverages(state.sessions).avgHoldVariance;
    },
    weeklyRecoveryRatio(state) {
      const targetWeeklySessions = 10;
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      const count = state.sessions.filter((s) => new Date(s.completedAtIso).getTime() >= weekAgo).length;
      return Math.min(100, Math.round((count / targetWeeklySessions) * 100));
    },
  },

  actions: {
    applyThemeToDom() {
      if (typeof document === 'undefined') return;
      document.documentElement.dataset.theme = this.entitlements.equippedThemeId || 'nordic-cedar';
    },

    applyGuestSnapshot(guest) {
      const safe = guest || createDefaultGuestSnapshot();
      this.displayName = safe.displayName || 'Guest Desk Worker';
      this.email = '';
      this.photoURL = '';
      this.xp = safe.xp;
      this.level = safe.level;
      this.streak = safe.streak;
      this.lastSessionDate = safe.lastSessionDate;
      this.deskReadinessScore = safe.deskReadinessScore;
      this.totalEstimatedCalories = safe.totalEstimatedCalories;
      this.totalSessions = safe.totalSessions;
      this.coinBalance = safe.coinBalance;
      this.weightKg = safe.weightKg;
      this.sessionDurationMin = safe.sessionDurationMin;
      this.entitlements = { ...safe.entitlements };
      this.sessions = Array.isArray(safe.sessions) ? safe.sessions : [];
      this.applyThemeToDom();
    },

    persistGuestLocally() {
      // Never write a signed-in Google account's private profile/history into shared Guest localStorage
      if (this.isAuthenticated) return;
      try {
        localStorage.setItem(
          LOCAL_STORAGE_KEY,
          JSON.stringify({
            displayName: 'Guest Desk Worker',
            email: '',
            photoURL: '',
            xp: this.xp,
            level: this.level,
            streak: this.streak,
            lastSessionDate: this.lastSessionDate,
            deskReadinessScore: this.deskReadinessScore,
            totalEstimatedCalories: this.totalEstimatedCalories,
            totalSessions: this.totalSessions,
            coinBalance: this.coinBalance,
            weightKg: this.weightKg,
            sessionDurationMin: this.sessionDurationMin,
            entitlements: this.entitlements,
            sessions: this.sessions.slice(0, 20),
          })
        );
      } catch {
        // Ignore storage errors
      }
    },

    initAuth() {
      this.applyThemeToDom();
      testFirestoreConnection().then((res) => {
        this.firestoreConnected = res.connected;
      });

      subscribeToAuth(async (firebaseUser) => {
        this.authError = '';
        if (firebaseUser) {
          this.isAuthenticated = true;
          this.uid = firebaseUser.uid;
          this.displayName = firebaseUser.displayName || this.displayName;
          this.email = firebaseUser.email || '';
          this.photoURL = firebaseUser.photoURL || '';

          try {
            const profile = await loadOrCreateUserProfile(firebaseUser, {
              xp: this.xp,
              level: this.level,
              streak: this.streak,
              lastSessionDate: this.lastSessionDate,
              deskReadinessScore: this.deskReadinessScore,
              totalEstimatedCalories: this.totalEstimatedCalories,
              totalSessions: this.totalSessions,
              coinBalance: this.coinBalance,
              weightKg: this.weightKg,
              sessionDurationMin: this.sessionDurationMin,
              entitlements: this.entitlements,
            });
            if (profile) {
              this.xp = Math.max(0, Math.round(safeFiniteNumber(profile.xp, this.xp)));
              this.level = Math.max(1, Math.round(safeFiniteNumber(profile.level, this.level)));
              this.streak = Math.max(0, Math.round(safeFiniteNumber(profile.streak, this.streak)));
              this.lastSessionDate = typeof profile.lastSessionDate === 'string' ? profile.lastSessionDate : this.lastSessionDate;
              this.deskReadinessScore = Math.max(0, Math.min(100, Math.round(safeFiniteNumber(profile.deskReadinessScore, this.deskReadinessScore))));
              this.totalEstimatedCalories = Math.max(0, safeFiniteNumber(profile.totalEstimatedCalories, this.totalEstimatedCalories));
              this.totalSessions = Math.max(0, Math.round(safeFiniteNumber(profile.totalSessions, this.totalSessions)));
              this.coinBalance = Math.max(0, Math.round(safeFiniteNumber(profile.coinBalance, this.coinBalance)));
              this.weightKg = Math.max(30, Math.min(250, Math.round(safeFiniteNumber(profile.weightKg, this.weightKg))));
              this.sessionDurationMin = Math.max(1, Math.min(10, Math.round(safeFiniteNumber(profile.sessionDurationMin, this.sessionDurationMin))));
              if (profile.entitlements && typeof profile.entitlements === 'object') {
                this.entitlements = {
                  ...this.entitlements,
                  ...profile.entitlements,
                  ownedItemIds: Array.isArray(profile.entitlements.ownedItemIds)
                    ? profile.entitlements.ownedItemIds
                    : this.entitlements.ownedItemIds,
                };
              }
              this.applyThemeToDom();

              // Ensure eligible accounts (e.g., pre-existing accounts or admin-reset trials) automatically start their 30-day trial on login
              if (evaluateProAccess(this.entitlements).canStartTrial) {
                await this.startOneTimeProTrial();
              }
            }

            const recent = await fetchRecentSessions(firebaseUser.uid, 14);
            this.sessions = Array.isArray(recent) ? recent : [];
          } catch (err) {
            this.syncError = 'Cloud profile sync encountered an error; continuing with local session cache.';
            console.warn(err);
          }
          try {
            const adminStore = useAdminStore();
            await adminStore.checkAdminAccess(firebaseUser);
          } catch (err) {
            console.warn(err);
          }
          try {
            const shopStore = useShopStore();
            await shopStore.loadOwnWaitlistLead(firebaseUser.uid);
          } catch (err) {
            console.warn(err);
          }
          try {
            const proWorkspaceStore = useProWorkspaceStore();
            await proWorkspaceStore.loadForUser(firebaseUser.uid);
          } catch (err) {
            console.warn(err);
          }
          try {
            useGuardianStore().switchAccountScope(firebaseUser.uid);
          } catch (err) {
            console.warn(err);
          }
          try {
            useGameRoomStore().resetForAccountChange(firebaseUser.uid);
          } catch (err) {
            console.warn(err);
          }
        } else {
          this.isAuthenticated = false;
          this.uid = null;
          this.syncError = '';
          this.applyGuestSnapshot(loadGuestSnapshot());
          useAdminStore().resetAccess();
          useShopStore().clearWaitlistState();
          useProWorkspaceStore().resetToGuest();
          const guardianStore = useGuardianStore();
          guardianStore.stopMonitor();
          guardianStore.dismissAlert();
          guardianStore.switchAccountScope(null);
          useGameRoomStore().resetForAccountChange(null);
          const gameStore = useGameStore();
          if (gameStore.screen === 'gameover') {
            gameStore.returnToTitle();
          }
        }
        this.authReady = true;
      });
    },

    async loginWithGoogle() {
      this.authError = '';
      try {
        const user = await signInWithGoogle();
        return user || null;
      } catch (err) {
        this.authError = formatFirebaseAuthError(err);
        return null;
      }
    },

    clearLocalData() {
      clearLocalDeviceData();
      if (!this.isAuthenticated) {
        this.applyGuestSnapshot(createDefaultGuestSnapshot());
        useProWorkspaceStore().resetToGuest();
        const guardianStore = useGuardianStore();
        guardianStore.stopMonitor();
        guardianStore.dismissAlert();
        guardianStore.switchAccountScope(null);
        useGameRoomStore().resetForAccountChange(null);
      }
    },

    async logout() {
      try {
        await signOutUser();
        this.isAuthenticated = false;
        this.uid = null;
        this.syncError = '';
        this.applyGuestSnapshot(loadGuestSnapshot());
        useAdminStore().resetAccess();
        useShopStore().clearWaitlistState();
        useProWorkspaceStore().resetToGuest();
        const guardianStore = useGuardianStore();
        guardianStore.stopMonitor();
        guardianStore.dismissAlert();
        guardianStore.switchAccountScope(null);
        useGameRoomStore().resetForAccountChange(null);
        const gameStore = useGameStore();
        if (gameStore.screen === 'gameover') {
          gameStore.returnToTitle();
        }
      } catch (err) {
        this.authError = err?.message || 'Sign-out failed.';
      }
    },

    async updateSettings({ weightKg, sessionDurationMin }) {
      const clampedWeight = Math.max(30, Math.min(250, Math.round(Number(weightKg) || 70)));
      const clampedMin = Math.max(1, Math.min(10, Math.round(Number(sessionDurationMin) || 3)));
      this.weightKg = clampedWeight;
      this.sessionDurationMin = clampedMin;
      this.persistGuestLocally();

      if (this.isAuthenticated && this.uid) {
        try {
          await saveUserSettings(this.uid, {
            displayName: this.displayName,
            photoURL: this.photoURL,
            weightKg: clampedWeight,
            sessionDurationMin: clampedMin,
          });
        } catch (err) {
          this.syncError = 'Saved locally; cloud sync will retry next session.';
          console.warn(err);
        }
      }
    },

    async recordCompletedSession(summary) {
      const today = getTodayDateKey();
      const yesterday = getYesterdayDateKey();
      let nextStreak = this.streak;
      if (this.lastSessionDate === yesterday) {
        nextStreak = this.streak + 1;
      } else if (this.lastSessionDate !== today) {
        nextStreak = 1;
      }

      const nextXp = this.xp + summary.xpEarned;
      const nextLevel = calculateLevelFromXp(nextXp).level;
      const hpBaseline = typeof summary.hpBefore === 'number' ? summary.hpBefore : this.currentHeroHp;
      const nextReadiness =
        typeof summary.hpAfter === 'number'
          ? Math.max(0, Math.min(100, Math.round(summary.hpAfter)))
          : updateReadinessScore(hpBaseline, summary);
      const nextCalories = Math.round((this.totalEstimatedCalories + summary.estimatedCalories) * 10) / 10;
      const nextSessionsCount = this.totalSessions + 1;
      const nextCoins = this.coinBalance + summary.coinsEarned;

      this.xp = nextXp;
      this.level = nextLevel;
      this.streak = nextStreak;
      this.lastSessionDate = today;
      this.deskReadinessScore = nextReadiness;
      this.totalEstimatedCalories = nextCalories;
      this.totalSessions = nextSessionsCount;
      this.coinBalance = nextCoins;

      const localEntry = {
        id: `local_${Date.now()}`,
        ...summary,
        completedAtIso: new Date().toISOString(),
      };
      this.sessions = [localEntry, ...this.sessions].slice(0, 20);
      this.persistGuestLocally();

      if (this.isAuthenticated && this.uid) {
        try {
          const saved = await saveCompletedSessionBatch(this.uid, summary, {
            xp: nextXp,
            level: nextLevel,
            streak: nextStreak,
            lastSessionDate: today,
            deskReadinessScore: nextReadiness,
            totalEstimatedCalories: nextCalories,
            totalSessions: nextSessionsCount,
            coinBalance: nextCoins,
          });
          if (saved) {
            const merged = { ...localEntry, ...saved };
            this.sessions = [merged, ...this.sessions.filter((s) => s.id !== localEntry.id)].slice(0, 20);
          }
        } catch (err) {
          this.syncError = 'Session saved locally. Cloud Firestore sync failed.';
          console.warn(err);
        }
      }

      // Auto-advance today's active 7-day clinical recovery track if protocol matches
      try {
        const proWorkspaceStore = useProWorkspaceStore();
        await proWorkspaceStore.logTrackProgress({
          protocolId: summary.protocolId || 'daily-desk-relief',
        });
      } catch (err) {
        console.warn(err);
      }
    },

    async syncEntitlementChange(nextCoins, nextEntitlements) {
      this.coinBalance = nextCoins;
      this.entitlements = { ...nextEntitlements };
      this.applyThemeToDom();
      this.persistGuestLocally();

      if (this.isAuthenticated && this.uid) {
        try {
          await saveUserEntitlements(this.uid, this.coinBalance, this.entitlements);
        } catch (err) {
          this.syncError = 'Entitlement updated locally; Firestore sync failed.';
          console.warn(err);
        }
      }
    },

    async startOneTimeProTrial() {
      const prevEntitlements = { ...this.entitlements };
      const activation = activateOneTimeProTrial(this.entitlements, Date.now());
      if (!activation.ok) {
        return activation;
      }

      this.entitlements = { ...activation.entitlements };
      this.persistGuestLocally();

      if (this.isAuthenticated && this.uid) {
        const ok = await startProTrialInCloud(this.uid, activation.expiresMs);
        if (!ok) {
          this.entitlements = prevEntitlements;
          this.syncError = 'Could not activate Pro trial in cloud. Trial may already have been used.';
          return { ok: false, reason: 'sync_error' };
        }
      }

      return { ok: true, reason: 'activated', expiresMs: activation.expiresMs };
    },

    applyCooldownBonus({ hpBonus = 5, sparksBonus = 10 } = {}) {
      const safeHp = Math.max(0, Math.round(Number(hpBonus) || 0));
      const safeSparks = Math.max(0, Math.round(Number(sparksBonus) || 0));
      this.deskReadinessScore = Math.min(100, this.deskReadinessScore + safeHp);
      this.coinBalance += safeSparks;
      this.persistGuestLocally();
    },
  },
});
