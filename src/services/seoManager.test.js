import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CANONICAL_PRODUCTION_ORIGIN,
  SEO_VIEW_METADATA,
  SITE_NAME,
  resolveCanonicalUrl,
  resolveHreflangUrls,
  resolveAbsoluteAssetUrl,
  resolvePublicViewFromPathname,
  applySeoMetadata,
} from './seoManager.js';
import { resolveLocaleFromSearch } from '../stores/localeStore.js';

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

test('resolveCanonicalUrl, resolveHreflangUrls, and resolveAbsoluteAssetUrl build clean EN/MY URLs', () => {
  const loc = {
    origin: 'https://physiohack.example.app/',
    pathname: '/studio/',
    search: '?autostart=gameroom',
    hash: '#top',
  };
  assert.equal(resolveCanonicalUrl(loc), 'https://physiohack.example.app/studio');
  assert.equal(resolveCanonicalUrl(loc, 'my'), 'https://physiohack.example.app/studio?lang=my');
  assert.deepEqual(resolveHreflangUrls(loc), {
    en: 'https://physiohack.example.app/studio',
    my: 'https://physiohack.example.app/studio?lang=my',
    xDefault: 'https://physiohack.example.app/studio',
  });
  assert.equal(
    resolveAbsoluteAssetUrl(loc, '/og-image.jpg'),
    'https://physiohack.example.app/og-image.jpg'
  );
  assert.equal(resolveCanonicalUrl(null), '/');
  assert.equal(resolveCanonicalUrl(null, 'my'), '/?lang=my');
  assert.equal(resolveAbsoluteAssetUrl(null, 'og-image.jpg'), '/og-image.jpg');
});

test('resolvePublicViewFromPathname and resolveLocaleFromSearch parse routes and ?lang= query params', () => {
  assert.equal(resolvePublicViewFromPathname('/'), 'landing');
  assert.equal(resolvePublicViewFromPathname('/evidence'), 'evidence');
  assert.equal(resolvePublicViewFromPathname('/science/'), 'evidence');
  assert.equal(resolvePublicViewFromPathname('/privacy'), 'privacy');
  assert.equal(resolvePublicViewFromPathname('/terms'), 'terms');
  assert.equal(resolvePublicViewFromPathname('/disclaimer'), 'disclaimer');

  assert.equal(resolveLocaleFromSearch('?lang=my'), 'my');
  assert.equal(resolveLocaleFromSearch('?foo=1&lang=MM'), 'my');
  assert.equal(resolveLocaleFromSearch('?lang=en'), 'en');
  assert.equal(resolveLocaleFromSearch('?autostart=gameroom'), null);
  assert.equal(resolveLocaleFromSearch(''), null);
});

test('applySeoMetadata updates document title, canonical, hreflang, OG/Twitter tags, lang, and JSON-LD', () => {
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
    '@graph': [
      { '@type': 'Organization', name: 'Physio Hack', url: 'https://physiohack.com/' },
      { '@type': 'WebSite', name: 'Physio Hack', url: 'https://physiohack.com/' },
      { '@type': 'WebApplication', name: 'Physio Hack', image: '/og-image.jpg' },
    ],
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
        const hreflangMatch = /^link\[rel="alternate"\]\[hreflang="([^"]+)"\]$/.exec(selector);
        if (hreflangMatch) {
          return (
            headChildren.find(
              (c) =>
                c.tagName === 'LINK' &&
                c.attrs.rel === 'alternate' &&
                c.attrs.hreflang === hreflangMatch[1]
            ) || null
          );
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
    stubDoc.head.querySelector('link[rel="alternate"][hreflang="en"]').getAttribute('href'),
    'https://physiohack.app/'
  );
  assert.equal(
    stubDoc.head.querySelector('link[rel="alternate"][hreflang="my"]').getAttribute('href'),
    'https://physiohack.app/?lang=my'
  );
  assert.equal(
    stubDoc.head.querySelector('meta[property="og:image"]').getAttribute('content'),
    'https://physiohack.app/og-image.jpg'
  );
  assert.equal(
    stubDoc.head.querySelector('meta[name="twitter:url"]').getAttribute('content'),
    'https://physiohack.app/'
  );
  const parsedLd = JSON.parse(ldScript.textContent);
  const webAppNode = parsedLd['@graph'].find((n) => n['@type'] === 'WebApplication');
  assert.equal(webAppNode.url, 'https://physiohack.app/');
  assert.equal(webAppNode.image, 'https://physiohack.app/og-image.jpg');

  const myResult = applySeoMetadata({
    view: 'landing',
    locale: 'my',
    doc: stubDoc,
    loc: { origin: 'https://physiohack.com', pathname: '/evidence' },
  });
  assert.equal(htmlEl.getAttribute('lang'), 'my');
  assert.equal(myResult.canonicalUrl, 'https://physiohack.com/evidence?lang=my');
  assert.equal(
    stubDoc.head.querySelector('meta[property="og:locale"]').getAttribute('content'),
    'my_MM'
  );
});

test('index.html, robots.txt, sitemap.xml, and site.webmanifest contain complete production SEO metadata', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const metadata = JSON.parse(readFileSync(new URL('../../metadata.json', import.meta.url), 'utf8'));

  assert.ok(html.includes(metadata.description), 'index.html description must stay synced with metadata.json');
  assert.ok(html.includes('rel="canonical" href="https://physiohack.com/"'));
  assert.ok(html.includes('rel="alternate" hreflang="en" href="https://physiohack.com/"'));
  assert.ok(html.includes('rel="alternate" hreflang="my" href="https://physiohack.com/?lang=my"'));
  assert.ok(html.includes('rel="alternate" hreflang="x-default" href="https://physiohack.com/"'));
  assert.ok(html.includes('rel="manifest" href="/site.webmanifest"'));
  assert.ok(html.includes('property="og:url" content="https://physiohack.com/"'));
  assert.ok(html.includes('property="og:image" content="https://physiohack.com/og-image.jpg"'));
  assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(html.includes('name="twitter:url" content="https://physiohack.com/"'));
  assert.ok(html.includes('name="twitter:image" content="https://physiohack.com/og-image.jpg"'));

  const ldMatch = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(ldMatch, 'Expected application/ld+json script block in index.html');
  const parsed = JSON.parse(ldMatch[1]);
  assert.equal(parsed['@context'], 'https://schema.org');
  const types = parsed['@graph'].map((n) => n['@type']);
  assert.ok(types.includes('Organization'));
  assert.ok(types.includes('WebSite'));
  assert.ok(types.includes('WebApplication'));
  assert.ok(types.includes('HowTo'));
  assert.ok(types.includes('FAQPage'));

  const robots = readFileSync(new URL('../../public/robots.txt', import.meta.url), 'utf8');
  assert.ok(robots.includes(`Sitemap: ${CANONICAL_PRODUCTION_ORIGIN}/sitemap.xml`));
  assert.ok(robots.includes('Disallow: /__/'));

  const sitemap = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf8');
  for (const route of ['/', '/evidence', '/privacy', '/terms', '/disclaimer']) {
    assert.ok(
      sitemap.includes(`<loc>${CANONICAL_PRODUCTION_ORIGIN}${route}</loc>`),
      `sitemap.xml must include absolute <loc> for ${route}`
    );
  }
  assert.ok(sitemap.includes('hreflang="my"'));
  assert.ok(sitemap.includes('hreflang="x-default"'));

  const manifest = JSON.parse(readFileSync(new URL('../../public/site.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.short_name, SITE_NAME);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2);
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
