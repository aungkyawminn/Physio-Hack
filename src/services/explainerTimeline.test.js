import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXPLAINER_DURATION_SEC,
  EXPLAINER_CHAPTERS,
  STIFFNESS_CHECKINS,
  LANDING_MECHANISMS,
  getChapterAtTime,
  getExplainerFrameState,
  formatExplainerTime,
  getCheckInRecommendation,
  getMoveIndexForCheckIn,
  getQuickResetState,
  wrapExplainerLoopTime,
} from './explainerTimeline.js';
import { MESSAGES } from './i18n.js';
import { getVoicePaceForLocale, pickBestVoiceForLocale } from './explainerVoice.js';

test('30-second explainer chapters cover 0..30s contiguously with full EN and MY translations', () => {
  assert.equal(EXPLAINER_DURATION_SEC, 30);
  assert.equal(EXPLAINER_CHAPTERS.length, 6);
  assert.equal(EXPLAINER_CHAPTERS[0].startSec, 0);
  assert.equal(EXPLAINER_CHAPTERS[EXPLAINER_CHAPTERS.length - 1].endSec, 30);

  for (let i = 0; i < EXPLAINER_CHAPTERS.length; i += 1) {
    const ch = EXPLAINER_CHAPTERS[i];
    assert.equal(ch.endSec - ch.startSec, 5, `Chapter ${ch.id} should be 5 seconds`);
    if (i > 0) {
      assert.equal(ch.startSec, EXPLAINER_CHAPTERS[i - 1].endSec);
    }
    for (const key of [ch.shortKey, ch.kickerKey, ch.titleKey, ch.captionKey, ch.voiceKey]) {
      assert.ok(MESSAGES.en[key], `Missing EN key: ${key}`);
      assert.ok(MESSAGES.my[key], `Missing MY key: ${key}`);
    }
  }
});

test('getExplainerFrameState clamps timestamps and derives smooth tension reduction across 30s', () => {
  const start = getExplainerFrameState(-5);
  const physio = getExplainerFrameState(7);
  const fullBody = getExplainerFrameState(12);
  const gameRoom = getExplainerFrameState(17);
  const privacy = getExplainerFrameState(22);
  const end = getExplainerFrameState(99);

  assert.equal(start.elapsedSec, 0);
  assert.equal(start.chapter.id, 'problem-strain');
  assert.equal(start.chapter.phase, 'problem');

  assert.equal(physio.chapter.id, 'solution-physio');
  assert.equal(physio.chapter.phase, 'solution');

  assert.equal(fullBody.chapter.id, 'solution-fullbody');
  assert.equal(fullBody.chapter.phase, 'solution');

  assert.equal(gameRoom.chapter.id, 'product-gameroom');
  assert.equal(gameRoom.chapter.phase, 'product');

  assert.equal(privacy.chapter.id, 'product-privacy');
  assert.equal(privacy.chapter.phase, 'product');

  assert.equal(end.elapsedSec, 30);
  assert.equal(end.chapter.id, 'product-value');
  assert.equal(end.chapter.phase, 'product');

  assert.ok(start.tensionLevel > end.tensionLevel);
  assert.equal(getChapterAtTime(16).id, 'product-gameroom');
  assert.equal(formatExplainerTime(7), '0:07');
  assert.equal(formatExplainerTime(30), '0:30');
  assert.equal(wrapExplainerLoopTime(0), 0);
  assert.equal(wrapExplainerLoopTime(30), 0);
  assert.ok(Math.abs(wrapExplainerLoopTime(31.5) - 1.5) < 1e-6);
  assert.equal(wrapExplainerLoopTime(-4), 0);
});

test('Stiffness check-in and 7 landing mechanisms resolve valid stages and bilingual keys', () => {
  assert.equal(STIFFNESS_CHECKINS.length, 6);
  assert.equal(LANDING_MECHANISMS.length, 7);

  const neckRec = getCheckInRecommendation('neck');
  assert.equal(neckRec.initialStageId, 'cervical-tuck');
  const handsRec = getCheckInRecommendation('hands');
  assert.equal(handsRec.initialStageId, 'finger-bloom');
  assert.equal(handsRec.protocolId, 'hand-finger-relief');
  const eyesRec = getCheckInRecommendation('eyes');
  assert.equal(eyesRec.initialStageId, 'eye-slow-blink');
  assert.equal(eyesRec.protocolId, 'digital-eye-reset');
  assert.equal(getCheckInRecommendation('unknown'), null);

  assert.equal(LANDING_MECHANISMS[getMoveIndexForCheckIn('shoulders')].stageId, 'shrug-drop');
  assert.equal(LANDING_MECHANISMS[getMoveIndexForCheckIn('neck')].stageId, 'cervical-tuck');
  assert.equal(LANDING_MECHANISMS[getMoveIndexForCheckIn('hands')].stageId, 'finger-bloom');
  assert.equal(getMoveIndexForCheckIn('unknown'), 0);

  STIFFNESS_CHECKINS.forEach((item) => {
    assert.ok(MESSAGES.en[item.labelKey], `Missing EN key: ${item.labelKey}`);
    assert.ok(MESSAGES.my[item.labelKey], `Missing MY key: ${item.labelKey}`);
    assert.ok(MESSAGES.en[item.moveShortKey], `Missing EN key: ${item.moveShortKey}`);
    assert.ok(MESSAGES.my[item.moveShortKey], `Missing MY key: ${item.moveShortKey}`);
    assert.ok(MESSAGES.en[item.recommendationKey], `Missing EN key: ${item.recommendationKey}`);
    assert.ok(MESSAGES.my[item.recommendationKey], `Missing MY key: ${item.recommendationKey}`);
  });

  LANDING_MECHANISMS.forEach((m) => {
    for (const key of [m.shortKey, m.titleKey, m.benefitKey, m.howKey, m.controlKey]) {
      assert.ok(MESSAGES.en[key], `Missing EN key: ${key}`);
      assert.ok(MESSAGES.my[key], `Missing MY key: ${key}`);
    }
  });
});

test('10-second Quick Reset transitions cleanly from 4s inhale to 6s exhale and completion', () => {
  const s1 = getQuickResetState(1.5);
  assert.equal(s1.phase, 'inhale');
  assert.equal(s1.isComplete, false);

  const s2 = getQuickResetState(6.2);
  assert.equal(s2.phase, 'exhale');
  assert.equal(s2.isComplete, false);

  const s3 = getQuickResetState(10);
  assert.equal(s3.phase, 'complete');
  assert.equal(s3.isComplete, true);
  assert.equal(s3.remainingSec, 0);
});

test('explainerVoice enforces calm clear speaking pace and never falls back to English for Burmese', () => {
  const enPace = getVoicePaceForLocale('en');
  const myPace = getVoicePaceForLocale('my');
  assert.ok(enPace.rate >= 0.8 && enPace.rate <= 0.9, 'English voice rate should be calm and unhurried');
  assert.ok(myPace.rate >= 0.8 && myPace.rate <= 0.9, 'Burmese voice rate should be calm and unhurried');

  const englishOnlyVoices = [
    { name: 'Generic en-GB', lang: 'en-GB', localService: true },
    { name: 'Samantha', lang: 'en-US', localService: true },
    { name: 'Google US English', lang: 'en-US', localService: false },
  ];

  const myMissing = pickBestVoiceForLocale(englishOnlyVoices, 'my');
  assert.equal(myMissing.available, false);
  assert.equal(myMissing.voice, null);
  assert.equal(myMissing.reason, 'missing_burmese_voice');

  const enPicked = pickBestVoiceForLocale(englishOnlyVoices, 'en');
  assert.equal(enPicked.available, true);
  assert.equal(enPicked.voice.lang, 'en-US');

  const withBurmese = [
    ...englishOnlyVoices,
    { name: 'Microsoft Nilar Online (Natural) - Burmese (Myanmar)', lang: 'my-MM', localService: false },
  ];
  const myPicked = pickBestVoiceForLocale(withBurmese, 'my');
  assert.equal(myPicked.available, true);
  assert.equal(myPicked.voice.lang, 'my-MM');
});
