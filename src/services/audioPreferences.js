/**
 * Physio Hack — Pure Audio Preferences & Gain Math
 * Decoupled from DOM/Web Audio so it can be deterministically unit-tested.
 */

export const AUDIO_STORAGE_KEY = 'physio_hack_audio_prefs_v1';

export const DEFAULT_AUDIO_PREFS = Object.freeze({
  muted: false,
  musicMuted: false,
  sfxMuted: false,
  masterVolume: 75,
  musicVolume: 68,
  sfxVolume: 75,
});

export function clampVolumePct(value, fallback = 75) {
  const num = Number(value);
  if (!Number.isFinite(num)) return Math.max(0, Math.min(100, Math.round(fallback)));
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function normalizeAudioPrefs(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUDIO_PREFS };
  }
  return {
    muted: Boolean(raw.muted),
    musicMuted: Boolean(raw.musicMuted),
    sfxMuted: Boolean(raw.sfxMuted),
    masterVolume: clampVolumePct(raw.masterVolume, DEFAULT_AUDIO_PREFS.masterVolume),
    musicVolume: clampVolumePct(raw.musicVolume, DEFAULT_AUDIO_PREFS.musicVolume),
    sfxVolume: clampVolumePct(raw.sfxVolume, DEFAULT_AUDIO_PREFS.sfxVolume),
  };
}

/**
 * Computes a smooth perceptual linear gain for Web Audio GainNodes.
 * Uses a mild power curve (x^1.35) so lower slider positions feel natural.
 */
export function computeEffectiveGain({
  muted = false,
  channelMuted = false,
  masterVolume = 75,
  channelVolume = 75,
  maxGain = 1,
} = {}) {
  if (muted || channelMuted) return 0;
  const masterNorm = clampVolumePct(masterVolume, 0) / 100;
  const channelNorm = clampVolumePct(channelVolume, 0) / 100;
  const combined = masterNorm * channelNorm;
  if (combined <= 0) return 0;
  const perceptual = Math.pow(combined, 1.35);
  return Math.max(0, Math.min(maxGain, perceptual * maxGain));
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function readAudioPrefs(storage = null) {
  const store = resolveStorage(storage);
  if (!store) return { ...DEFAULT_AUDIO_PREFS };
  try {
    const raw = store.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    return normalizeAudioPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
  }
}

export function writeAudioPrefs(prefs, storage = null) {
  const normalized = normalizeAudioPrefs(prefs);
  const store = resolveStorage(storage);
  if (!store) return normalized;
  try {
    store.setItem(AUDIO_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignore storage quota or private browsing errors
  }
  return normalized;
}
