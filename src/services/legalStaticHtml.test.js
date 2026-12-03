import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEGAL_TABS, LEGAL_CONTACT_EMAIL } from './legalContent.js';
import { buildStaticLegalHtml, renderStaticLegalMarkup } from './legalStaticHtml.js';
import { getSeoForView } from './seoManager.js';

const baseHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

test('buildStaticLegalHtml generates complete standalone HTML pages for /privacy, /terms, and /disclaimer', () => {
  for (const tab of LEGAL_TABS) {
    const html = buildStaticLegalHtml(baseHtml, tab);
    const seo = getSeoForView(tab, 'en');

    assert.ok(html.includes(`<title>${seo.title.replace(/&/g, '&amp;')}</title>`), `Expected page-specific title for ${tab}`);
    assert.ok(html.includes(`data-static-legal="${tab}"`), `Expected static legal marker for ${tab}`);
    assert.ok(html.includes(LEGAL_CONTACT_EMAIL), `Expected contact email in ${tab}`);
    assert.ok(html.includes('href="/privacy"'), `Expected /privacy link in ${tab}`);
    assert.ok(html.includes('href="/terms"'), `Expected /terms link in ${tab}`);
    assert.ok(html.includes('href="/disclaimer"'), `Expected /disclaimer link in ${tab}`);
    assert.ok(html.includes('type="module"'), `Expected module script preserved in ${tab}`);
  }
});

test('renderStaticLegalMarkup includes readable policy headings and body text', () => {
  const privacyMarkup = renderStaticLegalMarkup('privacy');
  assert.ok(privacyMarkup.includes('Privacy Policy'));
  assert.ok(privacyMarkup.includes('Zero Webcam Recording or Video Upload'));

  const termsMarkup = renderStaticLegalMarkup('terms');
  assert.ok(termsMarkup.includes('Terms of Use'));
  assert.ok(termsMarkup.includes('30-Day Pro Free Trial'));
});
