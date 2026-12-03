import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEEDBACK_MESSAGE_MAX,
  buildSanitizedFeedbackInput,
  computeFeedbackKpis,
  buildFeedbackCsv,
  deriveFeedbackAccountTier,
} from './feedback.js';

describe('review & feedback domain helpers', () => {
  it('validates and sanitizes feedback payloads strictly within schema boundaries', () => {
    const res = buildSanitizedFeedbackInput({
      uid: 'user_123',
      email: 'USER@Example.com ',
      displayName: '  Aung  ',
      rating: 5,
      category: 'feature_idea',
      area: 'posture_guardian',
      sourceSurface: 'workspace',
      message: '  Love the full-page Guardian layout! Would love custom break sounds.  ',
      locale: 'my',
      accountTier: 'trial_active',
    });

    assert.equal(res.ok, true);
    assert.equal(res.payload.uid, 'user_123');
    assert.equal(res.payload.email, 'user@example.com');
    assert.equal(res.payload.displayName, 'Aung');
    assert.equal(res.payload.rating, 5);
    assert.equal(res.payload.category, 'feature_idea');
    assert.equal(res.payload.area, 'posture_guardian');
    assert.equal(res.payload.sourceSurface, 'workspace');
    assert.equal(res.payload.locale, 'my');
    assert.equal(res.payload.accountTier, 'trial_active');
  });

  it('rejects missing uid, invalid ratings, or too-short messages and truncates overly long text', () => {
    assert.equal(buildSanitizedFeedbackInput({ uid: '', rating: 5, message: 'Great app!' }).ok, false);
    assert.equal(buildSanitizedFeedbackInput({ uid: 'u1', rating: 0, message: 'Great app!' }).ok, false);
    assert.equal(buildSanitizedFeedbackInput({ uid: 'u1', rating: 6, message: 'Great app!' }).ok, false);
    assert.equal(buildSanitizedFeedbackInput({ uid: 'u1', rating: 4, message: 'ok' }).ok, false);

    const longRes = buildSanitizedFeedbackInput({
      uid: 'u1',
      rating: 4,
      category: 'unknown_cat',
      area: 'unknown_area',
      message: 'a'.repeat(1200),
    });
    assert.equal(longRes.ok, true);
    assert.equal(longRes.payload.message.length, FEEDBACK_MESSAGE_MAX);
    assert.equal(longRes.payload.category, 'praise');
    assert.equal(longRes.payload.area, 'general');
  });

  it('computes accurate Admin feedback KPIs, rating distribution, and top category/area', () => {
    const empty = computeFeedbackKpis([]);
    assert.equal(empty.total, 0);
    assert.equal(empty.avgRating, 0);

    const kpis = computeFeedbackKpis([
      { rating: 5, category: 'praise', area: 'game_room', status: 'new' },
      { rating: 4, category: 'feature_idea', area: 'posture_guardian', status: 'new' },
      { rating: 2, category: 'bug_report', area: 'posture_guardian', status: 'reviewed' },
      { rating: 5, category: 'feature_idea', area: 'insights', status: 'resolved' },
    ]);

    assert.equal(kpis.total, 4);
    assert.equal(kpis.newCount, 2);
    assert.equal(kpis.avgRating, 4);
    assert.equal(kpis.positivePct, 75);
    assert.equal(kpis.ratingDistribution[5], 2);
    assert.equal(kpis.ratingDistribution[4], 1);
    assert.equal(kpis.ratingDistribution[2], 1);
    assert.equal(kpis.topCategory, 'feature_idea');
    assert.equal(kpis.topArea, 'posture_guardian');
  });

  it('exports RFC-4180 CSV and neutralizes spreadsheet formula injection prefixes', () => {
    const csv = buildFeedbackCsv([
      {
        createdAtIso: '2026-12-01T10:00:00Z',
        rating: 5,
        category: 'feature_idea',
        area: 'audio_voice',
        status: 'planned',
        displayName: '=CMD("evil")',
        email: 'a@b.com',
        accountTier: 'pro',
        locale: 'en',
        sourceSurface: 'session_summary',
        message: '+Add gentle rain, "please"',
        adminReply: '@Scheduled for next sprint',
      },
    ]);

    assert.match(csv, /Date,Rating,Category,Area,Status/);
    assert.match(csv, /"'=CMD\(""evil""\)"/);
    assert.match(csv, /"'\+Add gentle rain, ""please"""/);
    assert.match(csv, /'@Scheduled for next sprint/);
  });

  it('derives feedback account tier accurately from proAccess', () => {
    assert.equal(deriveFeedbackAccountTier({ isPermanentPro: true }), 'pro');
    assert.equal(deriveFeedbackAccountTier({ trialActive: true }), 'trial_active');
    assert.equal(deriveFeedbackAccountTier({}), 'free');
  });
});
