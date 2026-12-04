import { defineStore } from 'pinia';
import { translate } from '../services/i18n.js';

const LOCALE_STORAGE_KEY = 'physio_hack_locale_v1';

export function resolveLocaleFromSearch(searchString = '') {
  if (typeof searchString !== 'string' || !searchString) return null;
  try {
    const params = new URLSearchParams(searchString);
    const lang = (params.get('lang') || '').trim().toLowerCase();
    if (lang === 'my' || lang === 'mm') return 'my';
    if (lang === 'en') return 'en';
  } catch {
    // Ignore malformed query strings
  }
  return null;
}

function readInitialLocale() {
  if (typeof window === 'undefined') return 'en';
  const queryLocale = resolveLocaleFromSearch(window.location?.search || '');
  if (queryLocale) return queryLocale;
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
      const queryLocale =
        typeof window !== 'undefined' ? resolveLocaleFromSearch(window.location?.search || '') : null;
      if (queryLocale && queryLocale !== this.locale) {
        this.locale = queryLocale;
      }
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
