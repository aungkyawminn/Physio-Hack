import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SEO_VIEW_METADATA,
  SITE_NAME,
  resolveCanonicalUrl,
  resolveAbsoluteAssetUrl,
  applySeoMetadata,
} from './seoManager.js';

test('All English SEO titles and descriptions satisfy optimal length and brand guidelines', () => {
  for (const [view, locales] of Object.entries(SEO_VIEW_METADATA)) {
    const { title, description } = locales.en;
    assert.ok(title.includes(SITE_NAME), `${view} title must include "${SITE_NAME}"`);
    assert.ok(
      title.length >= 30 && title.length <= 60,
      `${view} English title length (${title.length}) must be between 30 and 60 chars: "${title}"`
    );
    assert.ok(
      description.length >= 120 && description.length <= 160,
      `${view} English description length (${description.length}) must be between 120 and 160 chars: "${description}"`
    );
    assert.ok(locales.my.title.includes(SITE_NAME), `${view} Burmese title must include "${SITE_NAME}"`);
    assert.ok(locales.my.description.length > 40, `${view} Burmese description must be non-empty`);
  }
});

test('resolveCanonicalUrl and resolveAbsoluteAssetUrl strip query/hash and build absolute URLs', () => {
  const loc = {
    origin: 'https://physiohack.example.app/',
    pathname: '/studio',
    search: '?autostart=gameroom',
    hash: '#top',
  };
  assert.equal(resolveCanonicalUrl(loc), 'https://physiohack.example.app/studio');
  assert.equal(
    resolveAbsoluteAssetUrl(loc, '/og-image.jpg'),
    'https://physiohack.example.app/og-image.jpg'
  );
  assert.equal(resolveCanonicalUrl(null), '/');
  assert.equal(resolveAbsoluteAssetUrl(null, 'og-image.jpg'), '/og-image.jpg');
});

test('applySeoMetadata updates document title, canonical link, OG/Twitter tags, lang, and JSON-LD', () => {
  const headChildren = [];
  const makeEl = (tag) => {
    const attrs = {};
    return {
      tagName: tag.toUpperCase(),
      attrs,
      textContent: '',
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
      getAttribute(k) {
        return attrs[k];
      },
    };
  };
  const ldScript = makeEl('script');
  ldScript.setAttribute('type', 'application/ld+json');
  ldScript.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'WebApplication', name: 'Physio Hack', image: '/og-image.jpg' }],
  });
  headChildren.push(ldScript);

  const htmlEl = makeEl('html');
  const stubDoc = {
    title: '',
    documentElement: htmlEl,
    createElement: makeEl,
    head: {
      appendChild(el) {
        headChildren.push(el);
      },
      querySelector(selector) {
        if (selector === 'link[rel="canonical"]') {
          return headChildren.find((c) => c.tagName === 'LINK' && c.attrs.rel === 'canonical') || null;
        }
        if (selector === 'script[type="application/ld+json"]') {
          return headChildren.find((c) => c.tagName === 'SCRIPT' && c.attrs.type === 'application/ld+json') || null;
        }
        const m = /^meta\[([^=]+)="([^"]+)"\]$/.exec(selector);
        if (m) {
          return headChildren.find((c) => c.tagName === 'META' && c.attrs[m[1]] === m[2]) || null;
        }
        return null;
      },
    },
  };

  const result = applySeoMetadata({
    view: 'gameroom',
    locale: 'en',
    doc: stubDoc,
    loc: { origin: 'https://physiohack.app', pathname: '/' },
  });

  assert.equal(stubDoc.title, result.title);
  assert.equal(htmlEl.getAttribute('lang'), 'en');
  assert.equal(stubDoc.head.querySelector('link[rel="canonical"]').getAttribute('href'), 'https://physiohack.app/');
  assert.equal(
    stubDoc.head.querySelector('meta[property="og:image"]').getAttribute('content'),
    'https://physiohack.app/og-image.jpg'
  );
  const parsedLd = JSON.parse(ldScript.textContent);
  assert.equal(parsedLd['@graph'][0].url, 'https://physiohack.app/');
  assert.equal(parsedLd['@graph'][0].image, 'https://physiohack.app/og-image.jpg');
});

test('index.html embeds valid Schema.org JSON-LD, OpenGraph, Twitter Card, favicon, and robots tags', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes('rel="icon"'));
  assert.ok(html.includes('property="og:site_name"'));
  assert.ok(html.includes('property="og:image"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes('name="twitter:title"'));
  assert.ok(html.includes('name="twitter:description"'));
  assert.ok(html.includes('name="robots"'));

  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'Expected application/ld+json script block in index.html');
  const parsed = JSON.parse(ldMatch[1]);
  assert.equal(parsed['@context'], 'https://schema.org');
  const types = parsed['@graph'].map((n) => n['@type']);
  assert.ok(types.includes('WebApplication'));
  assert.ok(types.includes('FAQPage'));
});

test('public/favicon.svg and BrandMark.vue share identical canonical Physio Hack geometry', () => {
  const faviconSvg = readFileSync(new URL('../../public/favicon.svg', import.meta.url), 'utf8');
  const brandMarkVue = readFileSync(new URL('../components/ui/BrandMark.vue', import.meta.url), 'utf8');
  const shoulderWavePath = 'M12 41 C20 33, 27 33, 32 37 C37 33, 44 33, 52 41';
  const leafPath = 'M32 28 C38 22, 46 22, 48 27 C43 31, 37 31, 32 28 Z';

  assert.ok(faviconSvg.includes(shoulderWavePath), 'favicon.svg must contain canonical shoulder wave path');
  assert.ok(brandMarkVue.includes(shoulderWavePath), 'BrandMark.vue must contain canonical shoulder wave path');
  assert.ok(faviconSvg.includes(leafPath), 'favicon.svg must contain canonical leaf path');
  assert.ok(brandMarkVue.includes(leafPath), 'BrandMark.vue must contain canonical leaf path');
});

