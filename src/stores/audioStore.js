import { defineStore } from 'pinia';
import {
  DEFAULT_AUDIO_PREFS,
  clampVolumePct,
  readAudioPrefs,
  writeAudioPrefs,
} from '../services/audioPreferences.js';
import { soundEngine } from '../services/soundEngine.js';
import { gameRoomAudio } from '../services/gameRoomAudio.js';
import { pianoEngine } from '../services/pianoEngine.js';

export const useAudioStore = defineStore('audio', {
  state: () => ({
    initialized: false,
    muted: DEFAULT_AUDIO_PREFS.muted,
    musicMuted: DEFAULT_AUDIO_PREFS.musicMuted,
    sfxMuted: DEFAULT_AUDIO_PREFS.sfxMuted,
    masterVolume: DEFAULT_AUDIO_PREFS.masterVolume,
    musicVolume: DEFAULT_AUDIO_PREFS.musicVolume,
    sfxVolume: DEFAULT_AUDIO_PREFS.sfxVolume,
    panelOpen: false,
  }),

  getters: {
    isEffectivelyMuted: (state) => state.muted || state.masterVolume <= 0,
    isMusicAudible: (state) =>
      !state.muted && !state.musicMuted && state.masterVolume > 0 && state.musicVolume > 0,
    isSfxAudible: (state) =>
      !state.muted && !state.sfxMuted && state.masterVolume > 0 && state.sfxVolume > 0,
  },

  actions: {
    initAudio() {
      const saved = readAudioPrefs();
      this.muted = saved.muted;
      this.musicMuted = saved.musicMuted;
      this.sfxMuted = saved.sfxMuted;
      this.masterVolume = saved.masterVolume;
      this.musicVolume = saved.musicVolume;
      this.sfxVolume = saved.sfxVolume;
      this.initialized = true;
      this.applyToEngines();
    },

    applyToEngines() {
      soundEngine.setMasterVolume(this.masterVolume);
      soundEngine.setMusicVolume(this.musicVolume);
      soundEngine.setSfxVolume(this.sfxVolume);
      soundEngine.setMusicMuted(this.musicMuted);
      soundEngine.setSfxMuted(this.sfxMuted);
      soundEngine.setMuted(this.muted);

      gameRoomAudio.setMasterVolume(this.masterVolume);
      gameRoomAudio.setMusicVolume(this.musicVolume);
      gameRoomAudio.setSfxVolume(this.sfxVolume);
      gameRoomAudio.setMusicMuted(this.musicMuted);
      gameRoomAudio.setSfxMuted(this.sfxMuted);
      gameRoomAudio.setMasterMuted(this.muted);

      const pianoVol = Math.max(0, Math.min(1, (this.masterVolume / 100) * (this.musicVolume / 100)));
      pianoEngine.setVolume(pianoVol);
      pianoEngine.setMuted(!this.isMusicAudible);
    },

    persistPrefs() {
      writeAudioPrefs({
        muted: this.muted,
        musicMuted: this.musicMuted,
        sfxMuted: this.sfxMuted,
        masterVolume: this.masterVolume,
        musicVolume: this.musicVolume,
        sfxVolume: this.sfxVolume,
      });
    },

    toggleMute() {
      if (this.muted || this.masterVolume <= 0) {
        this.muted = false;
        if (this.masterVolume <= 0) {
          this.masterVolume = DEFAULT_AUDIO_PREFS.masterVolume;
        }
      } else {
        this.muted = true;
      }
      this.applyToEngines();
      this.persistPrefs();
    },

    setMuted(nextMuted) {
      this.muted = Boolean(nextMuted);
      this.applyToEngines();
      this.persistPrefs();
    },

    toggleMusicMute() {
      if (!this.isMusicAudible) {
        this.muted = false;
        this.musicMuted = false;
        if (this.masterVolume <= 0) {
          this.masterVolume = DEFAULT_AUDIO_PREFS.masterVolume;
        }
        if (this.musicVolume <= 0) {
          this.musicVolume = DEFAULT_AUDIO_PREFS.musicVolume;
        }
      } else {
        this.musicMuted = true;
      }
      this.applyToEngines();
      this.persistPrefs();
    },

    toggleSfxMute() {
      if (!this.isSfxAudible) {
        this.muted = false;
        this.sfxMuted = false;
        if (this.masterVolume <= 0) {
          this.masterVolume = DEFAULT_AUDIO_PREFS.masterVolume;
        }
        if (this.sfxVolume <= 0) {
          this.sfxVolume = DEFAULT_AUDIO_PREFS.sfxVolume;
        }
      } else {
        this.sfxMuted = true;
      }
      this.applyToEngines();
      this.persistPrefs();
    },

    setMasterVolume(pct) {
      const clamped = clampVolumePct(pct, this.masterVolume);
      this.masterVolume = clamped;
      if (clamped > 0 && this.muted) {
        this.muted = false;
      }
      this.applyToEngines();
      this.persistPrefs();
    },

    setMusicVolume(pct) {
      const clamped = clampVolumePct(pct, this.musicVolume);
      this.musicVolume = clamped;
      if (clamped > 0 && this.musicMuted) {
        this.musicMuted = false;
      }
      if (clamped > 0 && this.muted) {
        this.muted = false;
      }
      this.applyToEngines();
      this.persistPrefs();
    },

    setSfxVolume(pct) {
      const clamped = clampVolumePct(pct, this.sfxVolume);
      this.sfxVolume = clamped;
      if (clamped > 0 && this.sfxMuted) {
        this.sfxMuted = false;
      }
      if (clamped > 0 && this.muted) {
        this.muted = false;
      }
      this.applyToEngines();
      this.persistPrefs();
    },

    playPreviewChime() {
      if (!this.isSfxAudible) return;
      soundEngine.playTone(392.0, { duration: 0.36, type: 'sine', volume: 0.085 });
    },

    togglePanel() {
      this.panelOpen = !this.panelOpen;
    },

    closePanel() {
      this.panelOpen = false;
    },
  },
});
