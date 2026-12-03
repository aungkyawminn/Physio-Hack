import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GAME_MECHANICS,
  OWNER_ADMIN_EMAIL,
  sanitizeGameMechanicsConfig,
  diffGameMechanicsConfig,
  formatAuditSummary,
  isVerifiedOwnerEmail,
} from './gameConfig.js';
import {
  calculateCurrentHeroHp,
  getBreathPhase,
  createPhysioSessionEvaluator,
  buildSessionSummary,
} from './physioEngine.js';

test('sanitizeGameMechanicsConfig clamps out-of-bounds and invalid values strictly within clinical safety limits', () => {
  const clean = sanitizeGameMechanicsConfig({
    dailyBreakGoal: 99,
    hpGraceHours: -5,
    hpDrainPerHour: 999,
    hpFloor: 2,
    xpMultiplier: 10,
    sparksMultiplier: 0.1,
    breathInhaleSec: 0,
    breathExhaleSec: 25,
    shrugHoldSec: 'not-a-number',
    jerkSensitivity: 5,
    guardianDefaultSensitivitySec: 45,
  });

  assert.equal(clean.dailyBreakGoal, 6);
  assert.equal(clean.hpGraceHours, 0);
  assert.equal(clean.hpDrainPerHour, 15);
  assert.equal(clean.hpFloor, 10);
  assert.equal(clean.xpMultiplier, 3.0);
  assert.equal(clean.sparksMultiplier, 0.5);
  assert.equal(clean.breathInhaleSec, 3.0);
  assert.equal(clean.breathExhaleSec, 10.0);
  assert.equal(clean.shrugHoldSec, DEFAULT_GAME_MECHANICS.shrugHoldSec);
  assert.equal(clean.jerkSensitivity, 2.0);
  assert.equal(clean.guardianDefaultSensitivitySec, DEFAULT_GAME_MECHANICS.guardianDefaultSensitivitySec);
});

test('diffGameMechanicsConfig identifies exact deltas and formatAuditSummary bounds output length', () => {
  const draft = {
    ...DEFAULT_GAME_MECHANICS,
    dailyBreakGoal: 3,
    xpMultiplier: 1.5,
  };
  const diffs = diffGameMechanicsConfig(draft, DEFAULT_GAME_MECHANICS);
  assert.equal(diffs.length, 2);
  assert.deepEqual(
    diffs.map((d) => d.key),
    ['dailyBreakGoal', 'xpMultiplier']
  );
  assert.equal(diffs[0].before, 2);
  assert.equal(diffs[0].after, 3);

  const longSummary = formatAuditSummary('mechanics_update', 'x'.repeat(500));
  assert.ok(longSummary.length <= 290);
  assert.ok(longSummary.startsWith('Updated game mechanics:'));
});

test('isVerifiedOwnerEmail strictly requires verified email match', () => {
  assert.equal(isVerifiedOwnerEmail(OWNER_ADMIN_EMAIL, true), true);
  assert.equal(isVerifiedOwnerEmail(OWNER_ADMIN_EMAIL.toUpperCase(), true), true);
  assert.equal(isVerifiedOwnerEmail(OWNER_ADMIN_EMAIL, false), false);
  assert.equal(isVerifiedOwnerEmail('other@example.com', true), false);
});

test('physioEngine functions honor live GameMechanicsConfig overrides', () => {
  const custom = sanitizeGameMechanicsConfig({
    ...DEFAULT_GAME_MECHANICS,
    hpGraceHours: 0,
    hpDrainPerHour: 10,
    hpFloor: 20,
    breathInhaleSec: 5.0,
    breathExhaleSec: 5.0,
    xpMultiplier: 2.0,
    sparksMultiplier: 1.5,
  });

  const now = Date.parse('2026-11-25T16:00:00Z');
  const fourHoursAgo = new Date(now - 4 * 3600000).toISOString();
  const hpState = calculateCurrentHeroHp(100, fourHoursAgo, now, custom);
  assert.equal(hpState.currentHp, 60);
  assert.equal(hpState.drainedHp, 40);

  const breathAt45 = getBreathPhase(4.5, custom);
  assert.equal(breathAt45.phase, 'inhale', 'With 5s inhale override, 4.5s should still be inhale');

  const baseEval = createPhysioSessionEvaluator('daily-desk-relief', 180, 70, DEFAULT_GAME_MECHANICS);
  baseEval.elapsedSec = 120;
  baseEval.score = 400;
  baseEval.exercisesCompleted = 5;
  const baseSummary = buildSessionSummary(baseEval, { weightKg: 70, inputMode: 'simulated' });

  const boostedEval = createPhysioSessionEvaluator('daily-desk-relief', 180, 70, custom);
  boostedEval.elapsedSec = 120;
  boostedEval.score = 400;
  boostedEval.exercisesCompleted = 5;
  const boostedSummary = buildSessionSummary(boostedEval, { weightKg: 70, inputMode: 'simulated' });

  assert.equal(boostedSummary.xpEarned, baseSummary.xpEarned * 2);
  assert.equal(boostedSummary.coinsEarned, Math.round(baseSummary.coinsEarned * 1.5));
});
