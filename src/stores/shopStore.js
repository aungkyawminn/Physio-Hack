import { defineStore } from 'pinia';
import { useUserStore } from './userStore.js';
import { useLocaleStore } from './localeStore.js';
import { soundEngine } from '../services/soundEngine.js';
import {
  fetchShopCatalog,
  fetchOwnWaitlistLead,
  upsertOwnWaitlistLead,
} from '../services/firebase.js';
import { deriveAccountTierAtSignup } from '../services/waitlist.js';

export const DEFAULT_SHOP_CATALOG = [
  {
    id: 'nordic-cedar',
    name: 'Nordic Cedar Studio',
    category: 'theme',
    priceCoins: 0,
    proOnly: false,
    description: 'Calm mineral slate canvas with warm eucalyptus sage highlights.',
    swatch: '#34D399',
  },
  {
    id: 'kyoto-moss',
    name: 'Kyoto Moss Pavilion',
    category: 'theme',
    priceCoins: 120,
    proOnly: false,
    description: 'Deep cypress forest greens inspired by quiet morning rain gardens.',
    swatch: '#4ADE80',
  },
  {
    id: 'twilight-fjord',
    name: 'Twilight Fjord Mist',
    category: 'theme',
    priceCoins: 200,
    proOnly: false,
    description: 'Cool evening slate-blue palette tuned for late-day eye comfort.',
    swatch: '#38BDF8',
  },
  {
    id: 'warm-chimes',
    name: 'Warm Sine Chimes',
    category: 'audio',
    priceCoins: 0,
    proOnly: false,
    description: 'Soft pentatonic sine chimes with subtle breath warmth.',
    swatch: '#34D399',
  },
  {
    id: 'kyoto-rain',
    name: 'Temple Bowl & Mist',
    category: 'audio',
    priceCoins: 140,
    proOnly: false,
    description: 'Resonant low-pass harmonic fifths for slow trapezius drop.',
    swatch: '#4ADE80',
  },
  {
    id: 'fjord-drone',
    name: 'Deep Fjord Drone',
    category: 'audio',
    priceCoins: 220,
    proOnly: true,
    description: 'Grounding low-frequency ambient pad designed for vagal breath pacing.',
    swatch: '#38BDF8',
  },
  {
    id: 'daily-desk-relief',
    name: 'Daily Desk Relief',
    category: 'protocol',
    priceCoins: 0,
    proOnly: false,
    description: 'Core 5-stage routine: shrug-drop, scapular W, chin tuck, thoracic & 4-6 breath.',
    swatch: '#34D399',
  },
  {
    id: 'hand-finger-relief',
    name: 'Hands & Fingers Relief',
    category: 'protocol',
    priceCoins: 0,
    proOnly: false,
    description: 'Free carpal, wrist wave, and finger bloom routine for typing and mouse fatigue.',
    swatch: '#10B981',
  },
  {
    id: 'digital-eye-reset',
    name: 'Digital Eye Reset',
    category: 'protocol',
    priceCoins: 0,
    proOnly: false,
    description: 'Free 20-20-20 eye therapy: slow tear-film blinks, palming, and horizon gaze with live Eye Monitor.',
    swatch: '#0EA5E9',
  },
  {
    id: 'tech-neck-reset',
    name: 'Tech-Neck Deep Reset',
    category: 'protocol',
    priceCoins: 150,
    proOnly: false,
    description: 'Targeted cervical retraction and pectoral opening cycle for heavy screen days.',
    swatch: '#F59E0B',
  },
  {
    id: 'vagal-downshift',
    name: 'Evening Vagal Downshift',
    category: 'protocol',
    priceCoins: 0,
    proOnly: true,
    description: 'Extended autogenic shoulder release and parasympathetic 4-6 breathing.',
    swatch: '#38BDF8',
  },
  {
    id: 'gamer-wrist-recovery',
    name: 'Coder & Gamer Wrist Recovery',
    category: 'protocol',
    priceCoins: 140,
    proOnly: false,
    description: 'Intensive carpal decompression, finger bloom, wrist tendon glide, and shoulder drop.',
    swatch: '#10B981',
  },
  {
    id: 'lower-back-reset',
    name: 'Lower-Back & Hip Decompression',
    category: 'protocol',
    priceCoins: 180,
    proOnly: false,
    description: 'Alternating thoracic spine rotations, scapular opening, and vagal exhale release.',
    swatch: '#F59E0B',
  },
  {
    id: 'eye-neck-reset',
    name: 'Screen Eye & Neck Decompression',
    category: 'protocol',
    priceCoins: 0,
    proOnly: true,
    description: 'Slow cervical retraction, trapezius melt, and chest opening for deep screen-fatigue relief.',
    swatch: '#0EA5E9',
  },
];

export const useShopStore = defineStore('shop', {
  state: () => ({
    catalog: DEFAULT_SHOP_CATALOG,
    catalogLoaded: false,
    statusMessageKey: '',
    statusMessageParams: {},
    statusTone: 'success',
    waitlistLead: null,
    waitlistLoading: false,
    waitlistSaving: false,
    waitlistError: '',
  }),

  getters: {
    statusMessage(state) {
      if (!state.statusMessageKey) return '';
      const localeStore = useLocaleStore();
      return localeStore.t(state.statusMessageKey, state.statusMessageParams);
    },
  },

  actions: {
    clearStatus() {
      this.statusMessageKey = '';
      this.statusMessageParams = {};
      this.statusTone = 'success';
    },

    async loadCatalogFromCloud() {
      try {
        const cloudItems = await fetchShopCatalog();
        if (!Array.isArray(cloudItems) || cloudItems.length === 0) {
          this.catalog = DEFAULT_SHOP_CATALOG;
          this.catalogLoaded = true;
          return;
        }

        const cloudById = {};
        cloudItems.forEach((docItem) => {
          if (docItem?.id) cloudById[docItem.id] = docItem;
        });

        const baseById = {};
        DEFAULT_SHOP_CATALOG.forEach((base) => {
          baseById[base.id] = base;
        });

        const hasSeededCore =
          Boolean(cloudById['nordic-cedar']) &&
          Boolean(cloudById['warm-chimes']) &&
          Boolean(cloudById['daily-desk-relief']);

        if (hasSeededCore) {
          // Full cloud catalog is authoritative for active visibility, preserving local swatches
          const orderedIds = DEFAULT_SHOP_CATALOG.map((b) => b.id).filter((id) => Boolean(cloudById[id]));
          const extraIds = cloudItems.map((c) => c.id).filter((id) => !baseById[id]);
          this.catalog = [...orderedIds, ...extraIds].map((id) => {
            const base = baseById[id] || {};
            const remote = cloudById[id];
            return {
              ...base,
              ...remote,
              priceCoins: typeof remote.priceCoins === 'number' ? remote.priceCoins : base.priceCoins ?? 0,
              proOnly: typeof remote.proOnly === 'boolean' ? remote.proOnly : Boolean(base.proOnly),
              swatch: base.swatch || '#34D399',
            };
          });
        } else {
          // Partial cloud overrides: overlay updated pricing/Pro flags onto defaults
          this.catalog = DEFAULT_SHOP_CATALOG.map((base) => {
            const remote = cloudById[base.id];
            if (!remote) return base;
            return {
              ...base,
              name: remote.name || base.name,
              priceCoins: typeof remote.priceCoins === 'number' ? remote.priceCoins : base.priceCoins,
              proOnly: typeof remote.proOnly === 'boolean' ? remote.proOnly : base.proOnly,
            };
          });
        }
      } catch {
        this.catalog = DEFAULT_SHOP_CATALOG;
      } finally {
        this.catalogLoaded = true;
      }
    },

    getLocalizedName(item) {
      const localeStore = useLocaleStore();
      const prefix = item.category === 'protocol' ? 'protocol' : 'item';
      return localeStore.t(`${prefix}.${item.id}.name`);
    },

    getLocalizedDescription(item) {
      const localeStore = useLocaleStore();
      const prefix = item.category === 'protocol' ? 'protocol' : 'item';
      return localeStore.t(`${prefix}.${item.id}.desc`);
    },

    isOwned(item) {
      const userStore = useUserStore();
      if (item.priceCoins === 0 && !item.proOnly) return true;
      if (item.proOnly && userStore.hasProAccess) return true;
      return userStore.entitlements.ownedItemIds.includes(item.id);
    },

    isEquipped(item) {
      const userStore = useUserStore();
      if (item.category === 'theme') return userStore.entitlements.equippedThemeId === item.id;
      if (item.category === 'audio') return userStore.entitlements.equippedAudioId === item.id;
      if (item.category === 'protocol') return userStore.entitlements.equippedProtocolId === item.id;
      return false;
    },

    async purchaseOrEquip(item) {
      const userStore = useUserStore();
      const itemName = this.getLocalizedName(item);
      this.statusMessageKey = '';
      this.statusMessageParams = {};

      if (item.proOnly && !userStore.hasProAccess) {
        this.statusTone = 'error';
        this.statusMessageKey = 'shop.msgNeedPro';
        this.statusMessageParams = { name: itemName };
        return false;
      }

      const owned = this.isOwned(item);
      let nextCoins = userStore.coinBalance;
      const nextOwned = [...userStore.entitlements.ownedItemIds];

      if (!owned) {
        if (userStore.coinBalance < item.priceCoins) {
          this.statusTone = 'error';
          this.statusMessageKey = 'shop.msgNeedCoins';
          this.statusMessageParams = { diff: item.priceCoins - userStore.coinBalance };
          return false;
        }
        nextCoins -= item.priceCoins;
        if (!nextOwned.includes(item.id)) {
          nextOwned.push(item.id);
        }
      }

      const nextEnt = {
        ...userStore.entitlements,
        ownedItemIds: nextOwned,
      };

      if (item.category === 'theme') {
        nextEnt.equippedThemeId = item.id;
      } else if (item.category === 'audio') {
        nextEnt.equippedAudioId = item.id;
        soundEngine.setSoundscape(item.id);
      } else if (item.category === 'protocol') {
        nextEnt.equippedProtocolId = item.id;
      }

      await userStore.syncEntitlementChange(nextCoins, nextEnt);
      this.statusTone = 'success';
      this.statusMessageKey = owned ? 'shop.msgEquipped' : 'shop.msgUnlocked';
      this.statusMessageParams = { name: itemName };
      return true;
    },

    async startFreeTrial() {
      const userStore = useUserStore();
      this.statusMessageKey = '';
      this.statusMessageParams = {};
      this.statusTone = 'success';
      const res = await userStore.startOneTimeProTrial();
      if (res.ok) {
        this.statusTone = 'success';
        this.statusMessageKey = 'shop.msgTrialStarted';
        this.statusMessageParams = { days: 30 };
        return true;
      }
      if (res.reason === 'trial_active') {
        this.statusTone = 'success';
        this.statusMessageKey = 'shop.msgTrialActive';
        this.statusMessageParams = { days: userStore.proAccess.daysRemaining };
      } else if (res.reason === 'already_pro') {
        this.statusTone = 'success';
        this.statusMessageKey = 'shop.msgProAlready';
      } else if (res.reason === 'sync_error') {
        this.statusTone = 'error';
        this.statusMessageKey = 'shop.msgTrialSyncError';
      } else {
        this.statusTone = 'error';
        this.statusMessageKey = 'shop.msgTrialExpired';
      }
      return false;
    },

    clearWaitlistState() {
      this.waitlistLead = null;
      this.waitlistLoading = false;
      this.waitlistSaving = false;
      this.waitlistError = '';
    },

    async loadOwnWaitlistLead(uid) {
      if (!uid) {
        this.waitlistLead = null;
        return null;
      }
      this.waitlistLoading = true;
      try {
        const lead = await fetchOwnWaitlistLead(uid);
        this.waitlistLead = lead;
        return lead;
      } catch {
        return null;
      } finally {
        this.waitlistLoading = false;
      }
    },

    async submitWaitlistLead({
      billingPreference = 'annual',
      featureInterests = [],
      sourceSurface = 'plans',
      note = '',
    } = {}) {
      const userStore = useUserStore();
      this.waitlistError = '';

      if (!userStore.firebaseConfigured) {
        this.waitlistError = 'Cloud Firestore is not configured in this environment.';
        return { ok: false, reason: 'unconfigured' };
      }

      this.waitlistSaving = true;
      try {
        let uid = userStore.uid;
        let email = userStore.email;
        let displayName = userStore.displayName;

        if (!userStore.isAuthenticated || !uid || !email) {
          const signedInUser = await userStore.loginWithGoogle();
          if (!signedInUser?.uid || !signedInUser?.email) {
            this.waitlistError =
              userStore.authError || 'Sign in with Google to reserve your Founding Pro waitlist spot.';
            return { ok: false, reason: 'auth_cancelled' };
          }
          uid = signedInUser.uid;
          email = signedInUser.email;
          displayName = signedInUser.displayName || displayName || 'Physio Hack Member';
        }

        const isUpdate = Boolean(this.waitlistLead);
        const saved = await upsertOwnWaitlistLead({
          uid,
          email,
          displayName,
          billingPreference,
          featureInterests,
          sourceSurface,
          accountTierAtSignup: deriveAccountTierAtSignup(userStore.proAccess),
          note,
        });

        if (saved) {
          this.waitlistLead = saved;
          this.statusTone = 'success';
          this.statusMessageKey = isUpdate ? 'waitlist.msgUpdated' : 'waitlist.msgJoined';
          this.statusMessageParams = {};
          soundEngine.playRepComplete(2);
          return { ok: true, lead: saved, updated: isUpdate };
        }

        this.waitlistError = 'Could not save your waitlist request. Please try again.';
        return { ok: false, reason: 'save_failed' };
      } catch (err) {
        this.waitlistError = err?.message?.includes('permission')
          ? 'Please verify your Google account email and try again.'
          : 'Could not save your waitlist request right now. Please try again.';
        console.warn(err);
        return { ok: false, reason: 'error' };
      } finally {
        this.waitlistSaving = false;
      }
    },
  },
});
