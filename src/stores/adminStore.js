import { defineStore } from 'pinia';
import {
  DEFAULT_GAME_MECHANICS,
  OWNER_ADMIN_EMAIL,
  diffGameMechanicsConfig,
  isVerifiedOwnerEmail,
  sanitizeGameMechanicsConfig,
} from '../services/gameConfig.js';
import {
  checkIsFirestoreAdmin,
  fetchAllUsersForAdmin,
  fetchAdminRoles,
  fetchAdminAuditLogs,
  fetchAllShopCatalogForAdmin,
  saveGameMechanicsConfig,
  adminUpdateUserSupport,
  adminSetRole,
  adminUpsertShopItem,
  fetchWaitlistLeadsForAdmin,
  adminUpdateWaitlistLead,
  fetchUserFeedbackForAdmin,
  adminUpdateUserFeedback,
  adminDeleteUserFeedback,
} from '../services/firebase.js';
import { useConfigStore } from './configStore.js';
import { useShopStore, DEFAULT_SHOP_CATALOG } from './shopStore.js';
import { useUserStore } from './userStore.js';
import { evaluateProAccess } from '../services/entitlements.js';
import { computeWaitlistKpis } from '../services/waitlist.js';
import { computeFeedbackKpis } from '../services/feedback.js';

export const useAdminStore = defineStore('admin', {
  state: () => ({
    isOwnerAdmin: false,
    isFirestoreAdmin: false,
    adminChecked: false,
    consoleOpen: false,
    activeSection: 'overview', // 'overview' | 'mechanics' | 'users' | 'catalog' | 'waitlist' | 'feedback'

    loadingOverview: false,
    loadingUsers: false,
    loadingCatalog: false,
    loadingWaitlist: false,
    loadingFeedback: false,
    saving: false,
    errorMessage: '',
    statusMessage: '',

    users: [],
    adminRoles: [],
    auditLogs: [],
    cloudCatalogMap: {},
    waitlistLeads: [],
    feedbackItems: [],
  }),

  getters: {
    isAdmin(state) {
      return Boolean(state.isOwnerAdmin || state.isFirestoreAdmin);
    },
    adminUidSet(state) {
      return new Set(state.adminRoles.map((r) => r.uid || r.id));
    },
    mergedCatalog(state) {
      return DEFAULT_SHOP_CATALOG.map((base) => {
        const override = state.cloudCatalogMap[base.id];
        if (!override) {
          return {
            ...base,
            isActive: true,
            syncedInCloud: false,
          };
        }
        return {
          ...base,
          name: override.name || base.name,
          priceCoins: typeof override.priceCoins === 'number' ? override.priceCoins : base.priceCoins,
          proOnly: typeof override.proOnly === 'boolean' ? override.proOnly : base.proOnly,
          isActive: override.isActive !== false,
          syncedInCloud: true,
        };
      });
    },
    proUsersCount(state) {
      return state.users.filter((u) => evaluateProAccess(u.entitlements).hasPro).length;
    },
    activeCatalogCount() {
      return this.mergedCatalog.filter((item) => item.isActive !== false).length;
    },
    waitlistKpis(state) {
      return computeWaitlistKpis(state.waitlistLeads);
    },
    feedbackKpis(state) {
      return computeFeedbackKpis(state.feedbackItems);
    },
  },

  actions: {
    resetAccess() {
      this.isOwnerAdmin = false;
      this.isFirestoreAdmin = false;
      this.adminChecked = true;
      this.consoleOpen = false;
      this.users = [];
      this.adminRoles = [];
      this.auditLogs = [];
      this.cloudCatalogMap = {};
      this.waitlistLeads = [];
      this.feedbackItems = [];
      this.errorMessage = '';
      this.statusMessage = '';
    },

    async checkAdminAccess(firebaseUser) {
      if (!firebaseUser) {
        this.resetAccess();
        return false;
      }

      const owner = isVerifiedOwnerEmail(firebaseUser.email, firebaseUser.emailVerified);
      let delegated = false;
      if (!owner && firebaseUser.emailVerified) {
        delegated = await checkIsFirestoreAdmin(firebaseUser.uid);
      }

      this.isOwnerAdmin = owner;
      this.isFirestoreAdmin = delegated;
      this.adminChecked = true;

      if (!owner && !delegated) {
        this.consoleOpen = false;
      }
      return this.isAdmin;
    },

    openConsole(section = 'overview') {
      if (!this.isAdmin) return;
      this.activeSection = section;
      this.consoleOpen = true;
      this.errorMessage = '';
      this.statusMessage = '';
      this.refreshAll();
    },

    closeConsole() {
      this.consoleOpen = false;
      this.errorMessage = '';
      this.statusMessage = '';
    },

    getActor() {
      const userStore = useUserStore();
      return {
        uid: userStore.uid,
        email: userStore.email,
      };
    },

    async refreshAll() {
      if (!this.isAdmin) return;
      this.errorMessage = '';
      await Promise.all([
        this.loadUsersAndRoles(),
        this.loadAuditLogs(),
        this.loadAdminCatalog(),
        this.loadWaitlistLeads(),
        this.loadUserFeedback(),
      ]);
    },

    async loadUsersAndRoles() {
      if (!this.isAdmin) return;
      this.loadingUsers = true;
      try {
        const [users, roles] = await Promise.all([
          fetchAllUsersForAdmin(60),
          fetchAdminRoles(),
        ]);
        this.users = users;
        this.adminRoles = roles;
      } catch (err) {
        this.errorMessage = 'Could not load user directory from Firestore.';
        console.warn(err);
      } finally {
        this.loadingUsers = false;
      }
    },

    async loadAuditLogs() {
      if (!this.isAdmin) return;
      this.loadingOverview = true;
      try {
        this.auditLogs = await fetchAdminAuditLogs(50);
      } catch (err) {
        this.errorMessage = 'Could not load admin audit log.';
        console.warn(err);
      } finally {
        this.loadingOverview = false;
      }
    },

    async loadAdminCatalog() {
      if (!this.isAdmin) return;
      this.loadingCatalog = true;
      try {
        const items = await fetchAllShopCatalogForAdmin();
        const nextMap = {};
        items.forEach((item) => {
          if (item?.id) nextMap[item.id] = item;
        });
        this.cloudCatalogMap = nextMap;
      } catch (err) {
        this.errorMessage = 'Could not load Sparks catalog overrides.';
        console.warn(err);
      } finally {
        this.loadingCatalog = false;
      }
    },

    async loadWaitlistLeads() {
      if (!this.isAdmin) return;
      this.loadingWaitlist = true;
      try {
        this.waitlistLeads = await fetchWaitlistLeadsForAdmin(200);
      } catch (err) {
        this.errorMessage = 'Could not load Pro Pass waitlist leads.';
        console.warn(err);
      } finally {
        this.loadingWaitlist = false;
      }
    },

    async saveWaitlistLeadReview(targetLead, { status, adminNote }) {
      if (!this.isAdmin || !targetLead?.uid) return false;
      const details = `${targetLead.email || targetLead.uid} · Status ${targetLead.status || 'new'}->${status}${adminNote?.trim() ? ` (${adminNote.trim()})` : ''}`;
      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const updated = await adminUpdateWaitlistLead(
          targetLead.uid,
          { status, adminNote },
          this.getActor(),
          details
        );
        if (updated) {
          this.waitlistLeads = this.waitlistLeads.map((item) =>
            item.uid === targetLead.uid
              ? {
                  ...item,
                  status: updated.status,
                  adminNote: updated.adminNote,
                  updatedAtIso: updated.updatedAtIso,
                }
              : item
          );
          this.statusMessage = `Updated waitlist lead for ${targetLead.email || targetLead.displayName}.`;
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to update waitlist lead status.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async loadUserFeedback() {
      if (!this.isAdmin) return;
      this.loadingFeedback = true;
      try {
        this.feedbackItems = await fetchUserFeedbackForAdmin(200);
      } catch (err) {
        this.errorMessage = 'Could not load user feedback from Firestore.';
        console.warn(err);
      } finally {
        this.loadingFeedback = false;
      }
    },

    async saveFeedbackReview(targetItem, { status, adminReply }) {
      if (!this.isAdmin || !targetItem?.id) return false;
      const details = `${targetItem.displayName || targetItem.email || targetItem.uid} (${targetItem.rating}★ ${targetItem.category}) · ${targetItem.status || 'new'}->${status}`;
      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const updated = await adminUpdateUserFeedback(
          targetItem.id,
          { status, adminReply },
          this.getActor(),
          details
        );
        if (updated) {
          this.feedbackItems = this.feedbackItems.map((item) =>
            item.id === targetItem.id
              ? {
                  ...item,
                  status: updated.status,
                  adminReply: updated.adminReply,
                  updatedAtIso: updated.updatedAtIso,
                }
              : item
          );
          this.statusMessage = `Updated feedback from ${targetItem.displayName || targetItem.email}.`;
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to update feedback status.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async deleteFeedbackItem(targetItem) {
      if (!this.isAdmin || !targetItem?.id) return false;
      const details = `Removed feedback (${targetItem.rating}★ ${targetItem.category}) from ${targetItem.displayName || targetItem.uid}`;
      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const ok = await adminDeleteUserFeedback(targetItem.id, this.getActor(), details);
        if (ok) {
          this.feedbackItems = this.feedbackItems.filter((item) => item.id !== targetItem.id);
          this.statusMessage = 'Removed feedback item.';
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to delete feedback item.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async publishMechanics(draftConfig, note = '') {
      if (!this.isAdmin) return false;
      const configStore = useConfigStore();
      const sanitized = sanitizeGameMechanicsConfig(draftConfig);
      const diffs = diffGameMechanicsConfig(sanitized, configStore.mechanics);
      const diffSummary =
        diffs.length > 0
          ? diffs.map((d) => `${d.key} ${d.before}->${d.after}`).join(', ')
          : 'Published mechanics snapshot';
      const fullDetails = note ? `${diffSummary} (${note})` : diffSummary;

      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const res = await saveGameMechanicsConfig(
          sanitized,
          this.getActor(),
          'mechanics_update',
          fullDetails
        );
        if (res) {
          configStore.applyPublishedConfig(res.mechanics, res.updatedByEmail, res.updatedAtIso);
          this.statusMessage = 'Live game mechanics published to Firestore.';
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to publish mechanics config. Verify admin rules and connection.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async resetMechanicsToDefaults() {
      if (!this.isAdmin) return false;
      const configStore = useConfigStore();
      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const res = await saveGameMechanicsConfig(
          DEFAULT_GAME_MECHANICS,
          this.getActor(),
          'mechanics_reset',
          'Restored all 15 clinical defaults'
        );
        if (res) {
          configStore.applyPublishedConfig(res.mechanics, res.updatedByEmail, res.updatedAtIso);
          this.statusMessage = 'Clinical defaults restored and published.';
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to reset mechanics config.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async saveUserSupport(
      targetUser,
      { coinBalance, isPro, unlockedInsights, deskReadinessScore, resetTrial = false },
      reason = ''
    ) {
      if (!this.isAdmin || !targetUser?.uid) return false;
      const userStore = useUserStore();
      const nextEnt = {
        ownedItemIds: ['nordic-cedar', 'warm-chimes', 'daily-desk-relief'],
        equippedThemeId: 'nordic-cedar',
        equippedAudioId: 'warm-chimes',
        equippedProtocolId: 'daily-desk-relief',
        proTrialStartedAt: '',
        proTrialExpiresAt: '',
        ...(targetUser.entitlements || {}),
        isPro: Boolean(isPro),
        unlockedInsights: Boolean(unlockedInsights),
      };
      if (resetTrial) {
        nextEnt.proTrialStartedAt = '';
        nextEnt.proTrialExpiresAt = '';
      }

      const sparksChanged = Number(coinBalance) !== Number(targetUser.coinBalance);
      const actionType =
        sparksChanged && isPro === Boolean(targetUser.entitlements?.isPro) && !resetTrial
          ? 'user_sparks_adjust'
          : 'user_entitlement_update';

      const parts = [
        targetUser.email || targetUser.uid,
        `Sparks ${targetUser.coinBalance}->${coinBalance}`,
        `Pro=${nextEnt.isPro ? 'ON' : 'OFF'}`,
        `HP=${deskReadinessScore}`,
      ];
      if (resetTrial) parts.push('Trial=Reset');
      if (reason.trim()) parts.push(`Note: ${reason.trim()}`);

      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const updated = await adminUpdateUserSupport(
          targetUser.uid,
          { coinBalance, entitlements: nextEnt, deskReadinessScore },
          this.getActor(),
          actionType,
          parts.join(' · ')
        );
        if (updated) {
          // Update local users list immediately
          this.users = this.users.map((u) =>
            u.uid === targetUser.uid
              ? {
                  ...u,
                  coinBalance: updated.coinBalance,
                  entitlements: updated.entitlements,
                  deskReadinessScore: updated.deskReadinessScore,
                  updatedAtIso: new Date().toISOString(),
                }
              : u
          );
          // If admin edited their own profile, sync userStore live too
          if (userStore.uid === targetUser.uid) {
            userStore.coinBalance = updated.coinBalance;
            userStore.entitlements = { ...updated.entitlements };
            userStore.deskReadinessScore = updated.deskReadinessScore;
            userStore.applyThemeToDom();
          }
          this.statusMessage = `Saved changes for ${targetUser.displayName || targetUser.email}.`;
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to update user profile.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async toggleUserAdminRole(targetUser, makeAdmin) {
      if (!this.isOwnerAdmin || !targetUser?.uid) return false;
      if ((targetUser.email || '').toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase()) {
        this.errorMessage = 'Owner admin access cannot be revoked.';
        return false;
      }
      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const ok = await adminSetRole(targetUser, makeAdmin, this.getActor());
        if (ok) {
          this.statusMessage = makeAdmin
            ? `Promoted ${targetUser.email || targetUser.displayName} to Admin.`
            : `Revoked Admin role for ${targetUser.email || targetUser.displayName}.`;
          await Promise.all([this.loadUsersAndRoles(), this.loadAuditLogs()]);
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to update admin role.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async saveCatalogItem(itemDraft) {
      if (!this.isAdmin || !itemDraft?.id) return false;
      const shopStore = useShopStore();
      const details = `${itemDraft.id} (${itemDraft.priceCoins} Sparks, Pro=${itemDraft.proOnly ? 'Yes' : 'No'}, Active=${itemDraft.isActive ? 'Yes' : 'No'})`;

      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const saved = await adminUpsertShopItem(itemDraft, this.getActor(), details);
        if (saved) {
          const nextMap = {
            ...this.cloudCatalogMap,
            [saved.id]: saved,
          };
          // If deactivating an item before core defaults are synced, seed core active items so public filter hides it accurately
          if (saved.isActive === false) {
            const unsynced = this.mergedCatalog.filter((m) => m.id !== saved.id && !nextMap[m.id]);
            for (let i = 0; i < unsynced.length; i += 1) {
              const extra = await adminUpsertShopItem(
                unsynced[i],
                this.getActor(),
                `Auto-seeded active default ${unsynced[i].id}`
              );
              if (extra?.id) nextMap[extra.id] = extra;
            }
          }
          this.cloudCatalogMap = nextMap;
          await shopStore.loadCatalogFromCloud();
          this.statusMessage = `Updated catalog item "${saved.name}".`;
          await this.loadAuditLogs();
          return true;
        }
        return false;
      } catch (err) {
        this.errorMessage = 'Failed to save catalog item.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },

    async syncAllDefaultCatalogToCloud() {
      if (!this.isAdmin) return false;
      const shopStore = useShopStore();
      this.saving = true;
      this.errorMessage = '';
      this.statusMessage = '';
      try {
        const items = this.mergedCatalog;
        for (let i = 0; i < items.length; i += 1) {
          const item = items[i];
          if (!item.syncedInCloud) {
            await adminUpsertShopItem(
              item,
              this.getActor(),
              `Seeded default item ${item.id} (${item.priceCoins} Sparks)`
            );
          }
        }
        await Promise.all([
          this.loadAdminCatalog(),
          shopStore.loadCatalogFromCloud(),
          this.loadAuditLogs(),
        ]);
        this.statusMessage = 'All catalog items synced to Firestore.';
        return true;
      } catch (err) {
        this.errorMessage = 'Failed to sync catalog defaults.';
        console.warn(err);
        return false;
      } finally {
        this.saving = false;
      }
    },
  },
});
