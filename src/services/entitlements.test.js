import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRO_TRIAL_DAYS,
  PRO_TRIAL_MS,
  evaluateProAccess,
  activateOneTimeProTrial,
  createFirstLoginTrialEntitlements,
} from './entitlements.js';

test('evaluateProAccess starts in available state for fresh free users', () => {
  const now = Date.parse('2026-11-01T10:00:00.000Z');
  const status = evaluateProAccess({ isPro: false, unlockedInsights: false }, now);

  assert.equal(status.hasPro, false);
  assert.equal(status.hasInsights, false);
  assert.equal(status.canStartTrial, true);
  assert.equal(status.trialStatus, 'available');
  assert.equal(status.daysRemaining, 0);
  assert.equal(status.trialProgressPct, 0);
});

test('createFirstLoginTrialEntitlements automatically triggers 30-day Pro trial on first login without spoofing permanent isPro', () => {
  const firstLoginMs = Date.parse('2026-11-25T12:00:00.000Z');
  const created = createFirstLoginTrialEntitlements(
    { isPro: true, unlockedInsights: true, equippedThemeId: 'kyoto-moss' },
    firstLoginMs
  );

  // Permanent admin flags are strictly false on first-login creation
  assert.equal(created.entitlements.isPro, false);
  assert.equal(created.entitlements.unlockedInsights, false);
  assert.equal(created.entitlements.equippedThemeId, 'kyoto-moss');

  // Effective status immediately grants Pro access for 30 days
  const dayOne = evaluateProAccess(created.entitlements, firstLoginMs + 5000);
  assert.equal(dayOne.hasPro, true);
  assert.equal(dayOne.hasInsights, true);
  assert.equal(dayOne.trialActive, true);
  assert.equal(dayOne.daysRemaining, 30);
  assert.equal(dayOne.trialProgressPct, 100);
  assert.equal(dayOne.canStartTrial, false);

  // Day 15 remaining -> 50% progress
  const halfway = evaluateProAccess(created.entitlements, firstLoginMs + 15 * 24 * 60 * 60 * 1000);
  assert.equal(halfway.hasPro, true);
  assert.equal(halfway.daysRemaining, 15);
  assert.equal(halfway.trialProgressPct, 50);

  // Automatically expires after 30 days
  const after30d = evaluateProAccess(created.entitlements, firstLoginMs + PRO_TRIAL_MS + 1000);
  assert.equal(after30d.hasPro, false);
  assert.equal(after30d.trialExpired, true);
  assert.equal(after30d.daysRemaining, 0);
  assert.equal(after30d.trialProgressPct, 0);
});

test('activateOneTimeProTrial grants 30 days of Pro without altering permanent isPro flag', () => {
  const start = Date.parse('2026-11-01T10:00:00.000Z');
  const res = activateOneTimeProTrial({ isPro: false, unlockedInsights: false }, start);

  assert.equal(res.ok, true);
  assert.equal(res.entitlements.isPro, false);
  assert.equal(res.entitlements.unlockedInsights, false);
  assert.ok(res.entitlements.proTrialStartedAt);
  assert.ok(res.entitlements.proTrialExpiresAt);

  // Immediately active with 30 days left
  const activeStatus = evaluateProAccess(res.entitlements, start + 1000);
  assert.equal(activeStatus.hasPro, true);
  assert.equal(activeStatus.hasInsights, true);
  assert.equal(activeStatus.trialActive, true);
  assert.equal(activeStatus.trialStatus, 'active');
  assert.equal(activeStatus.daysRemaining, PRO_TRIAL_DAYS);
  assert.equal(activeStatus.canStartTrial, false);

  // Mid-trial (10 days elapsed -> 20 days left)
  const midStatus = evaluateProAccess(res.entitlements, start + 10 * 24 * 60 * 60 * 1000);
  assert.equal(midStatus.hasPro, true);
  assert.equal(midStatus.daysRemaining, 20);

  // Expired after 30 days + 1 second -> automatically locked and cannot restart
  const expiredNow = start + PRO_TRIAL_MS + 1000;
  const expiredStatus = evaluateProAccess(res.entitlements, expiredNow);
  assert.equal(expiredStatus.hasPro, false);
  assert.equal(expiredStatus.hasInsights, false);
  assert.equal(expiredStatus.trialExpired, true);
  assert.equal(expiredStatus.trialStatus, 'expired');
  assert.equal(expiredStatus.canStartTrial, false);
  assert.equal(expiredStatus.daysRemaining, 0);

  // Attempting to re-activate after expiry is strictly rejected
  const retry = activateOneTimeProTrial(res.entitlements, expiredNow);
  assert.equal(retry.ok, false);
  assert.equal(retry.reason, 'trial_expired');
});

test('permanent admin-granted isPro takes precedence over expired trial', () => {
  const start = Date.parse('2026-09-01T10:00:00.000Z');
  const expiredTrial = activateOneTimeProTrial({ isPro: false }, start).entitlements;
  const now = Date.parse('2026-11-25T10:00:00.000Z');

  const status = evaluateProAccess({ ...expiredTrial, isPro: true }, now);
  assert.equal(status.hasPro, true);
  assert.equal(status.isPermanentPro, true);
  assert.equal(status.trialStatus, 'permanent');
  assert.equal(status.canStartTrial, false);
});
