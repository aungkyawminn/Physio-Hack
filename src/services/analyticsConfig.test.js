import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeAnalyticsEventName,
  sanitizeAnalyticsParams,
  buildPageViewPayload,
} from './analyticsConfig.js';

test('sanitizeAnalyticsEventName normalizes valid GA4 event names and rejects invalid prefixes', () => {
  assert.equal(sanitizeAnalyticsEventName('page_view'), 'page_view');
  assert.equal(sanitizeAnalyticsEventName('  Motion-Game Start! '), 'motion_game_start');
  assert.equal(sanitizeAnalyticsEventName('123_invalid_leading_digit'), '');
  assert.equal(sanitizeAnalyticsEventName(''), '');
  assert.equal(sanitizeAnalyticsEventName(null), '');
  assert.equal(sanitizeAnalyticsEventName('a'.repeat(60)).length, 40);
});

test('sanitizeAnalyticsParams strips PII fields, redacts email values, and normalizes primitives', () => {
  const cleaned = sanitizeAnalyticsParams({
    protocol_id: 'daily-desk-relief',
    duration_sec: 180.456,
    is_new_best: true,
    email: 'user@example.com',
    displayName: 'Jane Doe',
    photoURL: 'https://example.com/avatar.jpg',
    note: 'Private personal health note',
    accidental_contact: 'secret@domain.org',
    long_label: 'x'.repeat(140),
    nan_val: Number.NaN,
  });

  assert.equal(cleaned.protocol_id, 'daily-desk-relief');
  assert.equal(cleaned.duration_sec, 180.46);
  assert.equal(cleaned.is_new_best, 1);
  assert.equal(cleaned.long_label.length, 100);
  assert.equal('email' in cleaned, false);
  assert.equal('displayName' in cleaned, false);
  assert.equal('photoURL' in cleaned, false);
  assert.equal('note' in cleaned, false);
  assert.equal('accidental_contact' in cleaned, false);
  assert.equal('nan_val' in cleaned, false);
});

test('buildPageViewPayload maps SPA views and Burmese locale cleanly without leaking query secrets', () => {
  const landing = buildPageViewPayload({
    view: 'landing',
    locale: 'en',
    title: 'Physio Hack — Home',
    origin: 'https://physiohack.com/',
    pathname: '/',
  });
  assert.equal(landing.screen_name, 'landing');
  assert.equal(landing.page_path, '/');
  assert.equal(landing.page_location, 'https://physiohack.com/');
  assert.equal(landing.language, 'en');

  const gameRoomMy = buildPageViewPayload({
    view: 'gameroom',
    locale: 'my',
    title: 'Physio Hack — ဂိမ်းခန်း',
    origin: 'https://physiohack.com',
    pathname: '/',
  });
  assert.equal(gameRoomMy.screen_name, 'gameroom');
  assert.equal(gameRoomMy.page_path, '/gameroom?lang=my');
  assert.equal(gameRoomMy.page_location, 'https://physiohack.com/gameroom?lang=my');
  assert.equal(gameRoomMy.language, 'my');
});
