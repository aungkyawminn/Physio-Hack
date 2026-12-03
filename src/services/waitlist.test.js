import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isValidEmail,
  sanitizeBillingPreference,
  sanitizeFeatureInterests,
  sanitizeSourceSurface,
  sanitizeWaitlistStatus,
  deriveAccountTierAtSignup,
  buildSanitizedWaitlistInput,
  computeWaitlistKpis,
  buildWaitlistCsv,
} from './waitlist.js';

describe('waitlist helpers & solo monetization catalog alignment', () => {
  it('validates email format and length safely', () => {
    assert.equal(isValidEmail('founder@physiohack.app'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail(''), false);
  });

  it('sanitizes billing preferences, features, source surfaces, and statuses', () => {
    assert.equal(sanitizeBillingPreference('annual'), 'annual');
    assert.equal(sanitizeBillingPreference('monthly'), 'monthly');
    assert.equal(sanitizeBillingPreference('invalid'), 'annual');

    assert.deepEqual(
      sanitizeFeatureInterests([
        'posture_guardian',
        'workstation_audit',
        'recovery_tracks',
        'posture_guardian',
        'evil_injection',
        'clinical_reports',
      ]),
      ['posture_guardian', 'workstation_audit', 'recovery_tracks', 'clinical_reports']
    );

    assert.equal(sanitizeSourceSurface('posture_guardian'), 'posture_guardian');
    assert.equal(sanitizeSourceSurface('biomechanics'), 'biomechanics');
    assert.equal(sanitizeSourceSurface('home_copilot'), 'home_copilot');
    assert.equal(sanitizeSourceSurface('unknown'), 'plans');

    assert.equal(sanitizeWaitlistStatus('invited'), 'invited');
    assert.equal(sanitizeWaitlistStatus('bogus'), 'new');
  });

  it('derives account tier at signup cleanly from proAccess state', () => {
    assert.equal(deriveAccountTierAtSignup({ trialActive: true }), 'trial_active');
    assert.equal(deriveAccountTierAtSignup({ trialExpired: true }), 'trial_expired');
    assert.equal(deriveAccountTierAtSignup({}), 'free');
  });

  it('builds a strictly sanitized waitlist payload and rejects invalid emails', () => {
    const bad = buildSanitizedWaitlistInput({ uid: 'u1', email: 'bad' });
    assert.equal(bad.ok, false);

    const good = buildSanitizedWaitlistInput({
      uid: 'user_123',
      email: '  Alice@Example.COM ',
      displayName: '  Alice  ',
      billingPreference: 'monthly',
      featureInterests: ['posture_guardian', 'pro_protocols', 'unknown'],
      sourceSurface: 'biomechanics',
      accountTierAtSignup: 'trial_expired',
      note: '  Please notify me for launch!  ',
    });

    assert.equal(good.ok, true);
    assert.equal(good.payload.email, 'alice@example.com');
    assert.equal(good.payload.displayName, 'Alice');
    assert.equal(good.payload.planInterest, 'pro_pass');
    assert.equal(good.payload.billingPreference, 'monthly');
    assert.deepEqual(good.payload.featureInterests, ['posture_guardian', 'pro_protocols']);
    assert.equal(good.payload.sourceSurface, 'biomechanics');
    assert.equal(good.payload.accountTierAtSignup, 'trial_expired');
    assert.equal(good.payload.note, 'Please notify me for launch!');
  });

  it('computes accurate Admin KPI metrics from waitlist leads', () => {
    const empty = computeWaitlistKpis([]);
    assert.equal(empty.total, 0);
    assert.equal(empty.topFeatureId, 'none');

    const kpis = computeWaitlistKpis([
      {
        status: 'new',
        billingPreference: 'annual',
        featureInterests: ['posture_guardian', 'clinical_reports'],
      },
      {
        status: 'new',
        billingPreference: 'annual',
        featureInterests: ['posture_guardian'],
      },
      {
        status: 'invited',
        billingPreference: 'monthly',
        featureInterests: ['pro_protocols'],
      },
      {
        status: 'contacted',
        billingPreference: 'undecided',
        featureInterests: ['posture_guardian'],
      },
    ]);

    assert.equal(kpis.total, 4);
    assert.equal(kpis.newCount, 2);
    assert.equal(kpis.annualCount, 2);
    assert.equal(kpis.monthlyCount, 1);
    assert.equal(kpis.annualPct, 50);
    assert.equal(kpis.monthlyPct, 25);
    assert.equal(kpis.topFeatureId, 'posture_guardian');
    assert.equal(kpis.topFeatureCount, 3);
  });

  it('exports RFC-4180 CSV safely escaping commas, quotes, and formula prefixes', () => {
    const csv = buildWaitlistCsv([
      {
        email: 'user@example.com',
        displayName: 'Doe, "Jane"',
        status: 'new',
        billingPreference: 'annual',
        accountTierAtSignup: 'trial_expired',
        sourceSurface: 'plans',
        featureInterests: ['posture_guardian', 'clinical_reports'],
        note: '=HYPERLINK("http://evil")',
        adminNote: 'Follow up soon',
        createdAtIso: '2026-12-01T18:00:00.000Z',
      },
    ]);

    const lines = csv.split('\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[0].startsWith('Email,Name,Status'));
    assert.ok(lines[1].includes('"Doe, ""Jane"""'));
    assert.ok(lines[1].includes("'=HYPERLINK("));
  });

  it('includes Digital Eye Reset as a free core protocol in the built-in catalog', () => {
    const src = readFileSync(new URL('../stores/shopStore.js', import.meta.url), 'utf8');
    const blockMatch = src.match(/id:\s*'digital-eye-reset'[\s\S]*?\}/);
    assert.ok(blockMatch, 'digital-eye-reset must exist in DEFAULT_SHOP_CATALOG');
    assert.match(blockMatch[0], /category:\s*'protocol'/);
    assert.match(blockMatch[0], /priceCoins:\s*0/);
    assert.match(blockMatch[0], /proOnly:\s*false/);
  });
});
