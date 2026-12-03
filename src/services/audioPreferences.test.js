import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIO_STORAGE_KEY,
  DEFAULT_AUDIO_PREFS,
  clampVolumePct,
  normalizeAudioPrefs,
  computeEffectiveGain,
  readAudioPrefs,
  writeAudioPrefs,
} from './audioPreferences.js';
import { soundEngine } from './soundEngine.js';
import { gameRoomAudio } from './gameRoomAudio.js';
import { MESSAGES } from './i18n.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
  };
}

test('clampVolumePct bounds numbers and falls back safely on invalid values', () => {
  assert.equal(clampVolumePct(-25), 0);
  assert.equal(clampVolumePct(140), 100);
  assert.equal(clampVolumePct(42.6), 43);
  assert.equal(clampVolumePct('not-a-number', 60), 60);
});

test('normalizeAudioPrefs sanitizes partial or malformed payloads', () => {
  const defaults = normalizeAudioPrefs(null);
  assert.deepEqual(defaults, DEFAULT_AUDIO_PREFS);

  const sanitized = normalizeAudioPrefs({
    muted: 1,
    musicMuted: false,
    sfxMuted: true,
    masterVolume: 120,
    musicVolume: -5,
    sfxVolume: 55.4,
  });
  assert.deepEqual(sanitized, {
    muted: true,
    musicMuted: false,
    sfxMuted: true,
    masterVolume: 100,
    musicVolume: 0,
    sfxVolume: 55,
  });
});

test('computeEffectiveGain returns 0 when muted or zeroed and scales monotonically to maxGain', () => {
  assert.equal(
    computeEffectiveGain({ muted: true, masterVolume: 100, channelVolume: 100, maxGain: 0.5 }),
    0
  );
  assert.equal(
    computeEffectiveGain({ channelMuted: true, masterVolume: 100, channelVolume: 100, maxGain: 0.5 }),
    0
  );
  assert.equal(
    computeEffectiveGain({ muted: false, masterVolume: 0, channelVolume: 80, maxGain: 0.5 }),
    0
  );
  const low = computeEffectiveGain({ masterVolume: 40, channelVolume: 50, maxGain: 0.6 });
  const mid = computeEffectiveGain({ masterVolume: 70, channelVolume: 70, maxGain: 0.6 });
  const high = computeEffectiveGain({ masterVolume: 100, channelVolume: 100, maxGain: 0.6 });
  assert.ok(low > 0 && low < mid && mid < high);
  assert.equal(Number(high.toFixed(4)), 0.6);
});

test('readAudioPrefs and writeAudioPrefs round-trip cleanly and survive corrupt JSON', () => {
  const storage = createMemoryStorage();
  assert.deepEqual(readAudioPrefs(storage), DEFAULT_AUDIO_PREFS);

  writeAudioPrefs(
    {
      muted: true,
      musicMuted: false,
      sfxMuted: true,
      masterVolume: 64,
      musicVolume: 40,
      sfxVolume: 85,
    },
    storage
  );
  const loaded = readAudioPrefs(storage);
  assert.deepEqual(loaded, {
    muted: true,
    musicMuted: false,
    sfxMuted: true,
    masterVolume: 64,
    musicVolume: 40,
    sfxVolume: 85,
  });

  storage.setItem(AUDIO_STORAGE_KEY, '{bad-json');
  assert.deepEqual(readAudioPrefs(storage), DEFAULT_AUDIO_PREFS);
});

test('soundEngine and gameRoomAudio honor master mute and volume level controls', () => {
  soundEngine.setMuted(false);
  soundEngine.setMusicMuted(false);
  soundEngine.setSfxMuted(false);
  soundEngine.setMasterVolume(80);
  soundEngine.setMusicVolume(70);
  soundEngine.setSfxVolume(60);
  const ambientNormal = soundEngine.getAmbientTargetGain();
  const sfxNormal = soundEngine.getSfxGainMultiplier();
  assert.ok(ambientNormal > 0);
  assert.ok(sfxNormal > 0);

  soundEngine.setMuted(true);
  assert.equal(soundEngine.getAmbientTargetGain(), 0);
  assert.equal(soundEngine.getSfxGainMultiplier(), 0);
  soundEngine.setMuted(false);

  gameRoomAudio.isPlaying = true;
  gameRoomAudio.isPaused = false;
  gameRoomAudio.setMasterMuted(false);
  gameRoomAudio.setMusicMuted(false);
  gameRoomAudio.setSfxMuted(false);
  gameRoomAudio.setMasterVolume(75);
  gameRoomAudio.setMusicVolume(65);
  gameRoomAudio.setSfxVolume(70);
  assert.equal(gameRoomAudio.isBgmAudible(), true);
  assert.equal(gameRoomAudio.isSfxAudible(), true);

  gameRoomAudio.setMasterMuted(true);
  assert.equal(gameRoomAudio.isBgmAudible(), false);
  assert.equal(gameRoomAudio.isSfxAudible(), false);

  gameRoomAudio.setMasterMuted(false);
  gameRoomAudio.setMusicVolume(0);
  assert.equal(gameRoomAudio.isBgmAudible(), false);
  assert.equal(gameRoomAudio.isSfxAudible(), true);

  // Reset shared singletons cleanly
  gameRoomAudio.isPlaying = false;
  gameRoomAudio.setMusicVolume(DEFAULT_AUDIO_PREFS.musicVolume);
});

test('i18n EN and MY dictionaries have 100% parity for all audio widget keys', () => {
  const enAudioKeys = Object.keys(MESSAGES.en).filter((k) => k.startsWith('audio.'));
  assert.ok(enAudioKeys.length >= 15);
  for (const key of enAudioKeys) {
    assert.ok(
      typeof MESSAGES.my[key] === 'string' && MESSAGES.my[key].length > 0,
      `Missing MY translation for ${key}`
    );
  }
});
