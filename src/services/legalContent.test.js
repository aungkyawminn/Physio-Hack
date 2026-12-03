import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEGAL_TABS,
  LEGAL_DOCUMENTS,
  sanitizeLegalTab,
  parseLegalTabFromLocation,
  clearLocalDeviceData,
  getLegalDocument,
} from './legalContent.js';

test('Legal documents provide complete English and Burmese content for all 3 tabs', () => {
  assert.deepEqual(LEGAL_TABS, ['privacy', 'terms', 'disclaimer']);
  for (const tab of LEGAL_TABS) {
    for (const locale of ['en', 'my']) {
      const doc = getLegalDocument(tab, locale);
      assert.ok(doc.title.length > 3, `Expected title for ${tab}.${locale}`);
      assert.ok(doc.subtitle.length > 10, `Expected subtitle for ${tab}.${locale}`);
      assert.ok(Array.isArray(doc.sections) && doc.sections.length >= 4, `Expected >=4 sections for ${tab}.${locale}`);
      for (const section of doc.sections) {
        assert.ok(section.heading.length > 3);
        assert.ok(section.body.length > 30);
      }
    }
    assert.equal(LEGAL_DOCUMENTS[tab].en.sections.length, LEGAL_DOCUMENTS[tab].my.sections.length);
  }
});

test('parseLegalTabFromLocation resolves clean paths and query parameters accurately', () => {
  assert.equal(parseLegalTabFromLocation({ pathname: '/privacy', search: '' }), 'privacy');
  assert.equal(parseLegalTabFromLocation({ pathname: '/privacy-policy/', search: '' }), 'privacy');
  assert.equal(parseLegalTabFromLocation({ pathname: '/terms', search: '' }), 'terms');
  assert.equal(parseLegalTabFromLocation({ pathname: '/terms-of-service', search: '' }), 'terms');
  assert.equal(parseLegalTabFromLocation({ pathname: '/disclaimer', search: '' }), 'disclaimer');
  assert.equal(parseLegalTabFromLocation({ pathname: '/', search: '?legal=terms' }), 'terms');
  assert.equal(parseLegalTabFromLocation({ pathname: '/', search: '?legal=disclaimer' }), 'disclaimer');
  assert.equal(parseLegalTabFromLocation({ pathname: '/', search: '' }), null);
  assert.equal(sanitizeLegalTab('unknown'), 'privacy');
});

test('clearLocalDeviceData removes only Physio Hack storage keys and preserves unrelated keys', () => {
  const store = new Map([
    ['physio_hack_guest_v1', '{}'],
    ['physio_hack_audio_prefs_v1', '{}'],
    ['physiohack.gameroom.bests.v1.guest', '{}'],
    ['other_site_key', 'keep-me'],
  ]);
  const stubStorage = {
    get length() {
      return store.size;
    },
    key(i) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k) {
      store.delete(k);
    },
  };
  const removed = clearLocalDeviceData(stubStorage);
  assert.equal(removed, 3);
  assert.equal(store.has('other_site_key'), true);
  assert.equal(store.size, 1);
});
