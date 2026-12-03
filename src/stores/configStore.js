import { defineStore } from 'pinia';
import {
  DEFAULT_GAME_MECHANICS,
  sanitizeGameMechanicsConfig,
} from '../services/gameConfig.js';
import { fetchGameMechanicsConfig } from '../services/firebase.js';

export const useConfigStore = defineStore('config', {
  state: () => ({
    mechanics: { ...DEFAULT_GAME_MECHANICS },
    source: 'defaults', // 'defaults' | 'firestore'
    loaded: false,
    updatedAtIso: '',
    updatedByEmail: '',
  }),

  actions: {
    async loadLiveConfig() {
      try {
        const remote = await fetchGameMechanicsConfig();
        if (remote?.mechanics) {
          this.mechanics = sanitizeGameMechanicsConfig(remote.mechanics);
          this.source = 'firestore';
          this.updatedAtIso = remote.updatedAtIso || '';
          this.updatedByEmail = remote.updatedByEmail || '';
        }
      } catch {
        // Safely continue with clinical defaults if offline or unconfigured
      } finally {
        this.loaded = true;
      }
    },

    applyPublishedConfig(nextMechanics, updatedByEmail = '', updatedAtIso = '') {
      this.mechanics = sanitizeGameMechanicsConfig(nextMechanics);
      this.source = 'firestore';
      this.updatedByEmail = updatedByEmail;
      this.updatedAtIso = updatedAtIso || new Date().toISOString();
    },
  },
});
