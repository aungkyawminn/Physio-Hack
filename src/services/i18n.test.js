import test from 'node:test';
import assert from 'node:assert/strict';
import { MESSAGES, SUPPORTED_LOCALES, translate } from './i18n.js';

test('English and Burmese dictionaries have 100% key parity and non-empty strings', () => {
  const enKeys = Object.keys(MESSAGES.en);
  const myKeys = Object.keys(MESSAGES.my);

  assert.ok(enKeys.length > 50, 'Expected full set of UI translation keys');
  for (const key of enKeys) {
    assert.ok(key in MESSAGES.my, `Missing Burmese translation for key: ${key}`);
    assert.ok(typeof MESSAGES.my[key] === 'string' && MESSAGES.my[key].trim().length > 0, `Empty Burmese translation for key: ${key}`);
    assert.ok(typeof MESSAGES.en[key] === 'string' && MESSAGES.en[key].trim().length > 0, `Empty English translation for key: ${key}`);
  }
  for (const key of myKeys) {
    assert.ok(key in MESSAGES.en, `Extra Burmese key without English counterpart: ${key}`);
  }
});

test('Interpolation replaces placeholders accurately in both English and Burmese', () => {
  assert.equal(translate('en', 'common.level', { level: 3 }), 'Level 3');
  assert.equal(translate('my', 'common.level', { level: 3 }), 'အဆင့် 3');

  const myMet = translate('my', 'summary.metFormula', { met: 2.05, kg: 70, sec: 120, kcal: '4.8' });
  assert.ok(myMet.includes('2.05'));
  assert.ok(myMet.includes('70'));
  assert.ok(myMet.includes('120'));
  assert.ok(myMet.includes('4.8'));

  const extractPlaceholders = (str) =>
    Array.from(new Set((str.match(/\{[a-zA-Z0-9_]+\}/g) || []))).sort();

  for (const key of Object.keys(MESSAGES.en)) {
    const enVars = extractPlaceholders(MESSAGES.en[key]);
    const myVars = extractPlaceholders(MESSAGES.my[key]);
    assert.deepEqual(
      myVars,
      enVars,
      `Placeholder mismatch for key "${key}": en=${JSON.stringify(enVars)} vs my=${JSON.stringify(myVars)}`
    );
  }
});

test('Unknown locale falls back safely to English', () => {
  assert.equal(translate('fr', 'title.startSession'), 'Start 3-Min Relief');
  assert.equal(translate('en', 'common.coins', { count: 160 }), '160 Sparks');
  assert.equal(translate('my', 'common.coins', { count: 160 }), '160 Sparks');
  assert.equal(translate('en', 'hero.hpLabel'), 'Body Energy');
  assert.equal(translate('my', 'hero.hpLabel'), 'ကိုယ်ခန္ဓာ အားအင်');
  assert.equal(translate('en', 'hero.energyGainShort', { amount: 6 }), '+6 Energy');
  assert.equal(translate('my', 'hero.energyGainShort', { amount: 6 }), '+6 အားအင်');
  assert.equal(translate('en', 'hero.todayGoal', { done: 1, goal: 2 }), 'Today 1/2');
  assert.ok(translate('en', 'title.whatIsMediaPipe').includes('MediaPipe'));
  assert.ok(translate('my', 'title.whatIsMediaPipe').includes('MediaPipe'));
  assert.ok(translate('en', 'privacyModal.mpTitle').includes('MediaPipe'));
  assert.ok(translate('my', 'privacyModal.mpTitle').includes('MediaPipe'));
  assert.equal(SUPPORTED_LOCALES.length, 2);
});

test('All English and Burmese UI copy uses Physio Hack branding and Body Energy terminology with zero legacy RPG or brand terms', () => {
  assert.ok(translate('en', 'explainer.cinemaTitle').includes('Physio Hack'));
  assert.ok(translate('my', 'explainer.cinemaTitle').includes('Physio Hack'));
  assert.equal(translate('en', 'theme.light'), 'Light');
  assert.equal(translate('en', 'theme.dark'), 'Dark');
  assert.equal(translate('en', 'title.handsGameBtn'), 'Hands & Fingers');

  for (const locale of ['en', 'my']) {
    for (const [key, val] of Object.entries(MESSAGES[locale])) {
      assert.equal(
        /deskflow|physio[\s_-]*desk/i.test(val),
        false,
        `Legacy brand name found in ${locale}.${key}: ${val}`
      );
      assert.equal(
        /\bgold\b|ဒင်္ဂါး/i.test(val),
        false,
        `Legacy currency term "Gold" found in ${locale}.${key}: ${val}`
      );
      assert.equal(
        /\bhero\b|\bhp\b|သူရဲကောင်း/i.test(val),
        false,
        `RPG term "Hero/HP" found in ${locale}.${key}: ${val}`
      );
    }
  }
});
