/**
 * Physio Hack — Calm Explainer Web Speech Voice Selection & Pacing Helpers
 * Pure JavaScript (zero DOM/Vue dependencies) for deterministic unit testing.
 * Ensures slow, clear narration pace (~0.84x–0.86x) and prevents English fallback
 * voices from misreading Myanmar Unicode text when no Burmese system voice is installed.
 */

export const VOICE_PACE_CONFIG = Object.freeze({
  en: Object.freeze({
    lang: 'en-US',
    rate: 0.86,
    pitch: 0.98,
    volume: 0.9,
  }),
  my: Object.freeze({
    lang: 'my-MM',
    rate: 0.84,
    pitch: 1.0,
    volume: 0.92,
  }),
});

export function getVoicePaceForLocale(locale = 'en') {
  return locale === 'my' ? VOICE_PACE_CONFIG.my : VOICE_PACE_CONFIG.en;
}

function normalizeLang(lang) {
  return String(lang || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
}

function normalizeName(name) {
  return String(name || '')
    .trim()
    .toLowerCase();
}

export function isBurmeseVoice(voice) {
  if (!voice || typeof voice !== 'object') return false;
  const lang = normalizeLang(voice.lang);
  const name = normalizeName(voice.name);
  return (
    lang === 'my' ||
    lang.startsWith('my-') ||
    name.includes('burmese') ||
    name.includes('myanmar')
  );
}

export function isEnglishVoice(voice) {
  if (!voice || typeof voice !== 'object') return false;
  const lang = normalizeLang(voice.lang);
  return lang === 'en' || lang.startsWith('en-');
}

function scoreEnglishVoice(voice) {
  const lang = normalizeLang(voice.lang);
  const name = normalizeName(voice.name);
  let score = 0;
  if (lang === 'en-us') score += 30;
  else if (lang === 'en-gb') score += 24;
  else if (lang.startsWith('en-')) score += 16;

  if (name.includes('natural') || name.includes('neural')) score += 45;
  if (name.includes('google us english') || name.includes('google uk english')) score += 38;
  if (name.includes('samantha') || name.includes('aria') || name.includes('jenny') || name.includes('daniel')) {
    score += 34;
  }
  if (name.includes('enhanced') || name.includes('premium')) score += 25;
  if (voice.localService) score += 6;
  if (voice.default) score += 4;
  return score;
}

function scoreBurmeseVoice(voice) {
  const lang = normalizeLang(voice.lang);
  const name = normalizeName(voice.name);
  let score = 0;
  if (lang === 'my-mm') score += 30;
  else if (lang === 'my' || lang.startsWith('my-')) score += 22;
  if (name.includes('natural') || name.includes('neural')) score += 45;
  if (name.includes('nilar') || name.includes('thiha')) score += 40;
  if (name.includes('google') || name.includes('microsoft')) score += 25;
  if (voice.localService) score += 6;
  return score;
}

/**
 * Select the clearest available browser voice for the active locale.
 * For Burmese ('my'), strictly returns `available: false` when no Myanmar voice is installed
 * rather than letting the browser fall back to an English voice that skips Myanmar script.
 */
export function pickBestVoiceForLocale(voices = [], locale = 'en') {
  const list = Array.isArray(voices) ? voices : [];
  if (locale === 'my') {
    const burmeseVoices = list.filter(isBurmeseVoice);
    if (burmeseVoices.length === 0) {
      return {
        voice: null,
        available: false,
        reason: 'missing_burmese_voice',
      };
    }
    const sorted = [...burmeseVoices].sort((a, b) => scoreBurmeseVoice(b) - scoreBurmeseVoice(a));
    return {
      voice: sorted[0],
      available: true,
      reason: 'matched_burmese',
    };
  }

  const englishVoices = list.filter(isEnglishVoice);
  if (englishVoices.length === 0) {
    return {
      voice: list[0] || null,
      available: list.length > 0,
      reason: list.length > 0 ? 'fallback_default' : 'no_voices_loaded',
    };
  }

  const sorted = [...englishVoices].sort((a, b) => scoreEnglishVoice(b) - scoreEnglishVoice(a));
  return {
    voice: sorted[0],
    available: true,
    reason: 'matched_english',
  };
}
