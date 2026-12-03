import { defineStore } from 'pinia';

const STORAGE_KEY = 'physio_hack_color_mode_v1';

export const useThemeStore = defineStore('theme', {
  state: () => ({
    mode: 'light', // 'light' | 'dark' — defaults to Light Mode
  }),

  getters: {
    isDark: (state) => state.mode === 'dark',
    isLight: (state) => state.mode === 'light',
  },

  actions: {
    applyToDocument() {
      if (typeof document === 'undefined') return;
      const root = document.documentElement;
      const dark = this.mode === 'dark';
      root.classList.toggle('dark', dark);
      root.dataset.colorMode = this.mode;
      root.style.colorScheme = dark ? 'dark' : 'light';
    },

    initTheme() {
      let nextMode = 'light';
      if (typeof window !== 'undefined') {
        const params = new URLSearchParams(window.location.search);
        const queryTheme = params.get('theme');
        if (queryTheme === 'dark' || queryTheme === 'light') {
          nextMode = queryTheme;
        } else {
          try {
            const saved = window.localStorage.getItem(STORAGE_KEY);
            if (saved === 'dark' || saved === 'light') {
              nextMode = saved;
            }
          } catch {
            nextMode = 'light';
          }
        }
      }
      this.mode = nextMode;
      this.applyToDocument();
    },

    setMode(nextMode) {
      const normalized = nextMode === 'dark' ? 'dark' : 'light';
      this.mode = normalized;
      this.applyToDocument();
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(STORAGE_KEY, normalized);
        }
      } catch {
        // Ignore storage errors in restricted iframes
      }
    },

    toggleMode() {
      this.setMode(this.mode === 'dark' ? 'light' : 'dark');
    },
  },
});
