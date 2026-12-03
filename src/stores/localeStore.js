import { defineStore } from 'pinia';
import { translate } from '../services/i18n.js';

const LOCALE_STORAGE_KEY = 'physio_hack_locale_v1';

function readInitialLocale() {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'en' || saved === 'my') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'en';
}

export const useLocaleStore = defineStore('locale', {
  state: () => ({
    locale: readInitialLocale(),
  }),

  actions: {
    applyHtmlLang() {
      if (typeof document !== 'undefined') {
        document.documentElement.lang = this.locale;
      }
    },

    initLocale() {
      this.applyHtmlLang();
    },

    setLocale(nextLocale) {
      const safe = nextLocale === 'my' ? 'my' : 'en';
      this.locale = safe;
      this.applyHtmlLang();
      try {
        localStorage.setItem(LOCALE_STORAGE_KEY, safe);
      } catch {
        // Ignore storage write errors
      }
    },

    t(key, params) {
      return translate(this.locale, key, params);
    },
  },
});
