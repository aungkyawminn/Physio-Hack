import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LEGAL_TABS, LEGAL_CONTACT_EMAIL } from './legalContent.js';
import {
  buildStaticLandingHtml,
  buildStaticEvidenceHtml,
  buildStaticLegalHtml,
  localizeStaticHtmlForRequest,
  renderStaticLegalMarkup,
} from './legalStaticHtml.js';
import { getSeoForView } from './seoManager.js';

const baseHtml = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');

test('buildStaticLandingHtml injects crawlable semantic landing content into #app while preserving head SEO', () => {
  const html = buildStaticLandingHtml(baseHtml);
  assert.ok(html.includes('data-static-landing="true"'));
  assert.ok(html.includes('rel="canonical" href="https://physiohack.com/"'));
  assert.ok(html.includes('Targeted Desk Stiffness Check-In Zones'));
  assert.ok(html.includes('7 Free Calm Desk Recovery Games'));
  assert.ok(html.includes('href="/evidence"'));
  assert.ok(html.includes('href="/privacy"'));
  assert.ok(html.includes('href="/terms"'));
  assert.ok(html.includes('href="/disclaimer"'));
  assert.ok(html.includes('href="/?lang=my"'));
});

test('buildStaticEvidenceHtml sets route-specific canonical, hreflang, and BreadcrumbList JSON-LD for /evidence', () => {
  const html = buildStaticEvidenceHtml(baseHtml);
  const seo = getSeoForView('evidence', 'en');
  assert.ok(html.includes(`<title>${seo.title.replace(/&/g, '&amp;')}</title>`));
  assert.ok(html.includes('rel="canonical" href="https://physiohack.com/evidence"'));
  assert.ok(html.includes('rel="alternate" hreflang="my" href="https://physiohack.com/evidence?lang=my"'));
  assert.ok(html.includes('property="og:url" content="https://physiohack.com/evidence"'));
  assert.ok(html.includes('data-static-evidence="true"'));
  assert.ok(html.includes('"@type":"BreadcrumbList"'));
});

test('buildStaticLegalHtml generates complete standalone HTML pages with route-specific canonicals for /privacy, /terms, and /disclaimer', () => {
  for (const tab of LEGAL_TABS) {
    const html = buildStaticLegalHtml(baseHtml, tab);
    const seo = getSeoForView(tab, 'en');

    assert.ok(html.includes(`<title>${seo.title.replace(/&/g, '&amp;')}</title>`), `Expected page-specific title for ${tab}`);
    assert.ok(html.includes(`rel="canonical" href="https://physiohack.com/${tab}"`), `Expected route canonical for ${tab}`);
    assert.ok(html.includes(`property="og:url" content="https://physiohack.com/${tab}"`), `Expected route og:url for ${tab}`);
    assert.ok(html.includes(`hreflang="my" href="https://physiohack.com/${tab}?lang=my"`), `Expected MY hreflang for ${tab}`);
    assert.ok(html.includes(`data-static-legal="${tab}"`), `Expected static legal marker for ${tab}`);
    assert.ok(html.includes(LEGAL_CONTACT_EMAIL), `Expected contact email in ${tab}`);
    assert.ok(html.includes('href="/privacy"'), `Expected /privacy link in ${tab}`);
    assert.ok(html.includes('href="/terms"'), `Expected /terms link in ${tab}`);
    assert.ok(html.includes('href="/disclaimer"'), `Expected /disclaimer link in ${tab}`);
    assert.ok(html.includes('type="module"'), `Expected module script preserved in ${tab}`);
  }
});

test('localizeStaticHtmlForRequest rewrites lang, title, description, canonical, and og:locale for ?lang=my social unfurlers', () => {
  const landingHtml = buildStaticLandingHtml(baseHtml);
  const myLanding = localizeStaticHtmlForRequest(landingHtml, { pathname: '/', locale: 'my' });
  const mySeo = getSeoForView('landing', 'my');

  assert.ok(myLanding.includes('<html lang="my">'));
  assert.ok(myLanding.includes(`<title>${mySeo.title}</title>`));
  assert.ok(myLanding.includes('rel="canonical" href="https://physiohack.com/?lang=my"'));
  assert.ok(myLanding.includes('property="og:url" content="https://physiohack.com/?lang=my"'));
  assert.ok(myLanding.includes('property="og:locale" content="my_MM"'));
});

test('renderStaticLegalMarkup includes readable policy headings and body text', () => {
  const privacyMarkup = renderStaticLegalMarkup('privacy');
  assert.ok(privacyMarkup.includes('Privacy Policy'));
  assert.ok(privacyMarkup.includes('Zero Webcam Recording or Video Upload'));

  const termsMarkup = renderStaticLegalMarkup('terms');
  assert.ok(termsMarkup.includes('Terms of Use'));
  assert.ok(termsMarkup.includes('30-Day Pro Free Trial'));
});
