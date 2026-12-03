/**
 * Physio Hack — Pro Workspace Pinia Store
 * Hybrid persistence: Cloud Firestore (/users/{uid}/proWorkspace/studio) when signed in,
 * automatic localStorage fallback for guests, with zero per-frame writes.
 */
import { defineStore } from 'pinia';
import {
  MAX_DESK_PROFILES,
  createDeskProfile,
  enrollInRecoveryTrack,
  recordTrackSessionCompletion,
  sanitizeActiveTrack,
  sanitizeDeskProfiles,
  sanitizeProWorkspaceForCloud,
  sanitizeWorkstationAudit,
  summarizeTrackProgress,
} from '../services/proWorkspace.js';
import { buildNeutralBaseline, toLocalDateKey } from '../services/physioEngine.js';
import { fetchProWorkspace, saveProWorkspace } from '../services/firebase.js';
import { useUserStore } from './userStore.js';

const LOCAL_STORAGE_KEY = 'physio_hack_pro_workspace_v1';

function createDefaultDeskProfile() {
  return createDeskProfile({
    id: 'desk_home_default',
    name: 'Home Monitor',
    preset: 'monitor',
    baseline: buildNeutralBaseline([]),
    lastAuditScore: null,
  });
}

function loadLocalWorkspace() {
  const fallbackProfile = createDefaultDeskProfile();
  const fallback = {
    activeDeskProfileId: fallbackProfile.id,
    deskProfiles: [fallbackProfile],
    latestAudit: null,
    activeTrack: null,
    completedTrackIds: [],
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const profiles = sanitizeDeskProfiles(parsed.deskProfiles);
    const safeProfiles = profiles.length > 0 ? profiles : [fallbackProfile];
    const activeId = safeProfiles.some((p) => p.id === parsed.activeDeskProfileId)
      ? parsed.activeDeskProfileId
      : safeProfiles[0].id;
    return {
      activeDeskProfileId: activeId,
      deskProfiles: safeProfiles,
      latestAudit: sanitizeWorkstationAudit(parsed.latestAudit),
      activeTrack: sanitizeActiveTrack(parsed.activeTrack),
      completedTrackIds: Array.isArray(parsed.completedTrackIds) ? parsed.completedTrackIds.slice(0, 12) : [],
    };
  } catch {
    return fallback;
  }
}

export const useProWorkspaceStore = defineStore('proWorkspace', {
  state: () => {
    const seed = loadLocalWorkspace();
    return {
      activeDeskProfileId: seed.activeDeskProfileId,
      deskProfiles: seed.deskProfiles,
      latestAudit: seed.latestAudit,
      activeTrack: seed.activeTrack,
      completedTrackIds: seed.completedTrackIds,
      syncing: false,
      syncError: '',
      lastSyncedAtIso: '',
    };
  },

  getters: {
    activeDeskProfile(state) {
      return (
        state.deskProfiles.find((p) => p.id === state.activeDeskProfileId) ||
        state.deskProfiles[0] ||
        null
      );
    },
    canAddMoreProfiles(state) {
      return state.deskProfiles.length < MAX_DESK_PROFILES;
    },
    trackSummary(state) {
      return summarizeTrackProgress(state.activeTrack, toLocalDateKey(Date.now()));
    },
  },

  actions: {
    persistLocally() {
      if (typeof window === 'undefined') return;
      const userStore = useUserStore();
      // Keep guest localStorage clean from signed-in private cloud data
      if (userStore.isAuthenticated) return;
      try {
        window.localStorage.setItem(
          LOCAL_STORAGE_KEY,
          JSON.stringify({
            activeDeskProfileId: this.activeDeskProfileId,
            deskProfiles: this.deskProfiles,
            latestAudit: this.latestAudit,
            activeTrack: this.activeTrack,
            completedTrackIds: this.completedTrackIds,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    },

    async syncToCloudIfSignedIn() {
      const userStore = useUserStore();
      this.persistLocally();
      if (!userStore.isAuthenticated || !userStore.uid) {
        return true;
      }
      this.syncing = true;
      this.syncError = '';
      try {
        const saved = await saveProWorkspace(userStore.uid, {
          activeDeskProfileId: this.activeDeskProfileId,
          deskProfiles: this.deskProfiles,
          latestAudit: this.latestAudit,
          activeTrack: this.activeTrack,
          completedTrackIds: this.completedTrackIds,
        });
        if (saved) {
          this.lastSyncedAtIso = saved.updatedAtIso || new Date().toISOString();
          return true;
        }
        return false;
      } catch (err) {
        this.syncError = 'Saved locally; cloud sync will retry.';
        console.warn(err);
        return false;
      } finally {
        this.syncing = false;
      }
    },

    async loadForUser(uid) {
      if (!uid) {
        this.resetToGuest();
        return;
      }
      this.syncing = true;
      this.syncError = '';
      try {
        const remote = await fetchProWorkspace(uid);
        if (remote) {
          const profiles =
            remote.deskProfiles.length > 0 ? remote.deskProfiles : [createDefaultDeskProfile()];
          this.deskProfiles = profiles;
          this.activeDeskProfileId = profiles.some((p) => p.id === remote.activeDeskProfileId)
            ? remote.activeDeskProfileId
            : profiles[0].id;
          this.latestAudit = remote.latestAudit;
          this.activeTrack = remote.activeTrack;
          this.completedTrackIds = remote.completedTrackIds;
          this.lastSyncedAtIso = remote.updatedAtIso || '';
        } else {
          // First time for this signed-in account: push guest workspace if user already created one
          const hasGuestData =
            Boolean(this.latestAudit) ||
            Boolean(this.activeTrack) ||
            this.deskProfiles.length > 1;
          if (hasGuestData) {
            const clean = sanitizeProWorkspaceForCloud(
              {
                activeDeskProfileId: this.activeDeskProfileId,
                deskProfiles: this.deskProfiles,
                latestAudit: this.latestAudit,
                activeTrack: this.activeTrack,
                completedTrackIds: this.completedTrackIds,
              },
              uid
            );
            const saved = await saveProWorkspace(uid, clean);
            if (saved) {
              this.lastSyncedAtIso = saved.updatedAtIso || '';
            }
          }
        }
      } catch (err) {
        console.warn('ProWorkspace load fallback:', err);
      } finally {
        this.syncing = false;
      }
    },

    resetToGuest() {
      const local = loadLocalWorkspace();
      this.activeDeskProfileId = local.activeDeskProfileId;
      this.deskProfiles = local.deskProfiles;
      this.latestAudit = local.latestAudit;
      this.activeTrack = local.activeTrack;
      this.completedTrackIds = local.completedTrackIds;
      this.syncing = false;
      this.syncError = '';
      this.lastSyncedAtIso = '';
    },

    async saveAuditResult(audit) {
      const clean = sanitizeWorkstationAudit(audit);
      if (!clean) return null;
      this.latestAudit = clean;

      // Also stamp the active desk profile's latest audit score
      const activeIdx = this.deskProfiles.findIndex((p) => p.id === this.activeDeskProfileId);
      if (activeIdx >= 0) {
        const updated = [...this.deskProfiles];
        updated[activeIdx] = {
          ...updated[activeIdx],
          lastAuditScore: clean.score,
          updatedAtIso: clean.auditedAtIso,
        };
        this.deskProfiles = updated;
      }

      await this.syncToCloudIfSignedIn();
      return clean;
    },

    async saveDeskProfile({ id = '', name = 'Main Desk', preset = 'monitor', baseline = null, lastAuditScore = null } = {}) {
      const profile = createDeskProfile({
        id,
        name,
        preset,
        baseline,
        lastAuditScore: lastAuditScore ?? this.latestAudit?.score ?? null,
      });

      const existingIdx = this.deskProfiles.findIndex((p) => p.id === profile.id);
      if (existingIdx >= 0) {
        const next = [...this.deskProfiles];
        next[existingIdx] = profile;
        this.deskProfiles = next;
      } else {
        if (this.deskProfiles.length >= MAX_DESK_PROFILES) {
          return { ok: false, reason: 'max_profiles' };
        }
        this.deskProfiles = [...this.deskProfiles, profile];
      }

      this.activeDeskProfileId = profile.id;
      await this.syncToCloudIfSignedIn();
      return { ok: true, profile };
    },

    async selectDeskProfile(profileId) {
      const match = this.deskProfiles.find((p) => p.id === profileId);
      if (!match) return null;
      this.activeDeskProfileId = match.id;
      await this.syncToCloudIfSignedIn();
      return match;
    },

    async deleteDeskProfile(profileId) {
      if (this.deskProfiles.length <= 1) {
        return false;
      }
      const next = this.deskProfiles.filter((p) => p.id !== profileId);
      if (next.length === this.deskProfiles.length) return false;
      this.deskProfiles = next;
      if (this.activeDeskProfileId === profileId) {
        this.activeDeskProfileId = next[0].id;
      }
      await this.syncToCloudIfSignedIn();
      return true;
    },

    async enrollTrack(trackId, baselineStiffness = 3) {
      const enrolled = enrollInRecoveryTrack(trackId, {
        baselineStiffness,
        todayKey: toLocalDateKey(Date.now()),
      });
      if (!enrolled) return null;
      this.activeTrack = enrolled;
      await this.syncToCloudIfSignedIn();
      return enrolled;
    },

    async logTrackProgress({ protocolId = '', afterStiffness = null, forceAdvance = false } = {}) {
      if (!this.activeTrack) return { advanced: false, justCompleted: false };
      const res = recordTrackSessionCompletion(this.activeTrack, {
        protocolId,
        todayKey: toLocalDateKey(Date.now()),
        afterStiffness,
        forceAdvance,
      });
      if (!res.updatedTrack) return { advanced: false, justCompleted: false };

      const changed =
        res.advanced ||
        res.justCompleted ||
        res.updatedTrack.latestStiffness !== this.activeTrack.latestStiffness;
      if (!changed) return { advanced: false, justCompleted: false };

      this.activeTrack = res.updatedTrack;
      if (res.justCompleted && !this.completedTrackIds.includes(res.updatedTrack.trackId)) {
        this.completedTrackIds = [...this.completedTrackIds, res.updatedTrack.trackId].slice(-12);
      }
      await this.syncToCloudIfSignedIn();
      return { advanced: res.advanced, justCompleted: res.justCompleted };
    },

    async updateTrackStiffness(rating) {
      if (!this.activeTrack) return;
      const safe = Math.max(1, Math.min(5, Math.round(Number(rating) || 3)));
      this.activeTrack = {
        ...this.activeTrack,
        latestStiffness: safe,
      };
      await this.syncToCloudIfSignedIn();
    },

    async clearActiveTrack() {
      this.activeTrack = null;
      await this.syncToCloudIfSignedIn();
    },
  },
});
