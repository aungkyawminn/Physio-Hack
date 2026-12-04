/**
 * Static HTML & SEO generator for Physio Hack public routes (/, /evidence, /privacy, /terms, /disclaimer).
 * Used at Vite build time and by server.js so search engine crawlers, AI answer engines,
 * Google Cloud OAuth Consent Screen verifiers, and social link unfurlers (Slack, X, Telegram,
 * Facebook, Viber) receive HTTP 200 with route-specific canonical/hreflang/OG metadata and
 * full semantic HTML even without executing JavaScript, while browsers seamlessly mount Vue on top.
 */

import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  getLegalDocument,
  sanitizeLegalTab,
} from './legalContent.js';
import { getEvidenceLibraryCatalog } from './clinicalEvidence.js';
import { MESSAGES } from './i18n.js';
import {
  CANONICAL_PRODUCTION_ORIGIN,
  SITE_NAME,
  getSeoForView,
  resolveCanonicalUrl,
  resolveHreflangUrls,
  resolvePublicViewFromPathname,
} from './seoManager.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function replaceMetaContent(html, attrName, attrValue, newContent) {
  const escapedContent = escapeHtml(newContent);
  const pattern = new RegExp(
    `(<meta\\b[^>]*\\b${attrName}="${attrValue}"[^>]*\\bcontent=")[^"]*("[^>]*>)`,
    'i'
  );
  if (pattern.test(html)) {
    return html.replace(pattern, `$1${escapedContent}$2`);
  }
  const reversePattern = new RegExp(
    `(<meta\\b[^>]*\\bcontent=")[^"]*("[^>]*\\b${attrName}="${attrValue}"[^>]*>)`,
    'i'
  );
  if (reversePattern.test(html)) {
    return html.replace(reversePattern, `$1${escapedContent}$2`);
  }
  return html;
}

function replaceLinkHref(html, relValue, newHref, hreflang = null) {
  const escapedHref = escapeHtml(newHref);
  if (hreflang) {
    const pattern = new RegExp(
      `(<link\\b[^>]*\\brel="${relValue}"[^>]*\\bhreflang="${hreflang}"[^>]*\\bhref=")[^"]*("[^>]*>)`,
      'i'
    );
    if (pattern.test(html)) {
      return html.replace(pattern, `$1${escapedHref}$2`);
    }
    const altOrderPattern = new RegExp(
      `(<link\\b[^>]*\\bhreflang="${hreflang}"[^>]*\\brel="${relValue}"[^>]*\\bhref=")[^"]*("[^>]*>)`,
      'i'
    );
    if (altOrderPattern.test(html)) {
      return html.replace(altOrderPattern, `$1${escapedHref}$2`);
    }
    return html;
  }

  const canonicalPattern = new RegExp(
    `(<link\\b[^>]*\\brel="${relValue}"[^>]*\\bhref=")[^"]*("[^>]*>)`,
    'i'
  );
  if (canonicalPattern.test(html)) {
    return html.replace(canonicalPattern, `$1${escapedHref}$2`);
  }
  return html;
}

function syncSubpageStructuredData(html, { pathname, canonicalUrl, pageTitle, description, origin }) {
  if (!pathname || pathname === '/') return html;
  const ldRegex = /(<script\s+type="application\/ld\+json">)([\s\S]*?)(<\/script>)/i;
  const match = html.match(ldRegex);
  if (!match) return html;
  try {
    const parsed = JSON.parse(match[2]);
    const cleanOrigin = (origin || CANONICAL_PRODUCTION_ORIGIN).replace(/\/+$/, '');
    const graph = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [parsed];
    const filteredGraph = graph.filter(
      (n) => n && n['@type'] !== 'FAQPage' && n['@type'] !== 'HowTo' && n['@type'] !== 'BreadcrumbList' && n['@type'] !== 'WebPage'
    );
    filteredGraph.push(
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        url: canonicalUrl,
        name: pageTitle,
        description,
        isPartOf: { '@id': `${cleanOrigin}/#website` },
        inLanguage: ['en', 'my'],
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: SITE_NAME,
            item: `${cleanOrigin}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: pageTitle,
            item: canonicalUrl,
          },
        ],
      }
    );
    const updatedJson = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': filteredGraph,
    });
    return html.replace(ldRegex, `$1${updatedJson}$3`);
  } catch {
    return html;
  }
}

export function applySeoToStaticHtml(
  baseIndexHtml,
  seo,
  { pathname = '/', locale = 'en', origin = CANONICAL_PRODUCTION_ORIGIN } = {}
) {
  const langCode = locale === 'my' ? 'my' : 'en';
  const loc = { origin, pathname };
  const canonicalUrl = resolveCanonicalUrl(loc, langCode);
  const hreflangs = resolveHreflangUrls(loc);

  let html = String(baseIndexHtml || '');
  html = html.replace(/<html\b([^>]*)\blang="[^"]*"([^>]*)>/i, `<html$1lang="${langCode}"$2>`);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  html = replaceLinkHref(html, 'canonical', canonicalUrl);
  html = replaceLinkHref(html, 'alternate', hreflangs.en, 'en');
  html = replaceLinkHref(html, 'alternate', hreflangs.my, 'my');
  html = replaceLinkHref(html, 'alternate', hreflangs.xDefault, 'x-default');
  html = replaceMetaContent(html, 'name', 'description', seo.description);
  html = replaceMetaContent(html, 'property', 'og:url', canonicalUrl);
  html = replaceMetaContent(html, 'property', 'og:locale', langCode === 'my' ? 'my_MM' : 'en_US');
  html = replaceMetaContent(html, 'property', 'og:title', seo.title);
  html = replaceMetaContent(html, 'property', 'og:description', seo.description);
  html = replaceMetaContent(html, 'name', 'twitter:url', canonicalUrl);
  html = replaceMetaContent(html, 'name', 'twitter:title', seo.title);
  html = replaceMetaContent(html, 'name', 'twitter:description', seo.description);
  html = syncSubpageStructuredData(html, {
    pathname,
    canonicalUrl,
    pageTitle: seo.title,
    description: seo.description,
    origin,
  });
  return html;
}

export function localizeStaticHtmlForRequest(
  rawHtml,
  { pathname = '/', locale = 'en', origin = CANONICAL_PRODUCTION_ORIGIN } = {}
) {
  const langCode = locale === 'my' ? 'my' : 'en';
  const view = resolvePublicViewFromPathname(pathname);
  const seo = getSeoForView(view, langCode);
  return applySeoToStaticHtml(rawHtml, seo, { pathname, locale: langCode, origin });
}

export function renderStaticLandingMarkup() {
  const catalog = getEvidenceLibraryCatalog();
  const en = MESSAGES.en;

  const exercisesHtml = catalog.exercises
    .map((item) => {
      const title = en[item.titleKey] || item.id;
      const basis = en[item.therapyBasisKey] || '';
      const summary = en[item.summaryKey] || '';
      return (
        `<li style="padding:10px 0;border-bottom:1px solid rgba(16,36,40,0.08);">` +
        `<strong style="color:#102026;">${escapeHtml(title)}</strong>` +
        (basis ? ` <span style="color:#059669;font-size:13px;">(${escapeHtml(basis)})</span>` : '') +
        `<p style="margin:4px 0 0;font-size:14px;color:#30474d;">${escapeHtml(summary)}</p>` +
        `</li>`
      );
    })
    .join('');

  const gamesHtml = catalog.games
    .map((item) => {
      const title = en[item.titleKey] || item.id;
      const basis = en[item.therapyBasisKey] || '';
      const summary = en[item.summaryKey] || '';
      return (
        `<li style="padding:10px 0;border-bottom:1px solid rgba(16,36,40,0.08);">` +
        `<strong style="color:#102026;">${escapeHtml(title)}</strong>` +
        (basis ? ` <span style="color:#059669;font-size:13px;">(${escapeHtml(basis)})</span>` : '') +
        `<p style="margin:4px 0 0;font-size:14px;color:#30474d;">${escapeHtml(summary)}</p>` +
        `</li>`
      );
    })
    .join('');

  return (
    `<div data-static-landing="true" style="max-width:920px;margin:0 auto;padding:36px 24px;font-family:'DM Sans',system-ui,-apple-system,sans-serif;color:#102026;line-height:1.65;">` +
    `<header style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding-bottom:18px;border-bottom:1px solid rgba(16,36,40,0.12);">` +
    `<a href="/" style="display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:18px;color:#102026;text-decoration:none;"><img src="/favicon.svg?v=2" alt="Physio Hack emblem" width="26" height="26" style="display:block;border-radius:6px;" /><span>Physio Hack</span></a>` +
    `<nav aria-label="Primary navigation" style="display:flex;flex-wrap:wrap;gap:16px;font-size:14px;">` +
    `<a href="/evidence" style="color:#059669;font-weight:600;text-decoration:none;">Benefits &amp; Sources</a>` +
    `<a href="/privacy" style="color:#30474d;text-decoration:none;">Privacy Policy</a>` +
    `<a href="/terms" style="color:#30474d;text-decoration:none;">Terms of Use</a>` +
    `<a href="/disclaimer" style="color:#30474d;text-decoration:none;">Wellness Disclaimer</a>` +
    `<a href="/?lang=my" hreflang="my" style="color:#30474d;text-decoration:none;">မြန်မာဘာသာ</a>` +
    `</nav>` +
    `</header>` +
    `<main style="padding-top:28px;">` +
    `<p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#059669;">100% On-Device MediaPipe Webcam &amp; No-Camera Keyboard Relief Studio</p>` +
    `<h1 style="margin:0 0 12px;font-size:34px;line-height:1.15;font-weight:700;">Physio Hack — Webcam Posture, Shoulder, Neck, Hand &amp; Eye Relief Game</h1>` +
    `<p style="margin:0 0 22px;font-size:16px;color:#30474d;">Release stiff shoulders, tech-neck, upper back tension, tired wrists, and digital eye strain in 2 to 5 minutes. Every movement check runs 100% locally in your web browser with zero video recording or uploads, plus Simulated Keyboard &amp; Mouse Mode when you prefer no camera.</p>` +
    `<section style="padding:18px 0;border-top:1px solid rgba(16,36,40,0.12);">` +
    `<h2 style="margin:0 0 10px;font-size:21px;font-weight:700;">Targeted Desk Stiffness Check-In Zones</h2>` +
    `<ul style="margin:0;padding-left:20px;font-size:15px;color:#30474d;">` +
    `<li><strong>Tight Shoulders:</strong> Autogenic inhibition shrug-and-drop holds to quiet upper-trapezius guarding.</li>` +
    `<li><strong>Stiff Neck:</strong> Gentle axial cervical chin tucks and ear-to-shoulder release for forward-head posture.</li>` +
    `<li><strong>Upper &amp; Mid-Back:</strong> Scapular W-retractions and seated thoracic rotation to counteract desk rounding.</li>` +
    `<li><strong>Hands &amp; Wrists:</strong> Tendon glides, finger blooms, and wrist circles for keyboard and mouse fatigue.</li>` +
    `<li><strong>Tired Eyes:</strong> 20-20-20 horizon focus resets, complete slow blinks, and smooth-pursuit eye relief.</li>` +
    `<li><strong>Stress Breathing:</strong> 4-second inhale / 6-second exhale vagal pacing for calm nervous-system recovery.</li>` +
    `</ul>` +
    `</section>` +
    `<section style="padding:18px 0;border-top:1px solid rgba(16,36,40,0.12);">` +
    `<h2 style="margin:0 0 10px;font-size:21px;font-weight:700;">Guided Clinical Physiotherapy Micro-Break Exercises</h2>` +
    `<ul style="list-style:none;margin:0;padding:0;">${exercisesHtml}</ul>` +
    `</section>` +
    `<section style="padding:18px 0;border-top:1px solid rgba(16,36,40,0.12);">` +
    `<h2 style="margin:0 0 10px;font-size:21px;font-weight:700;">7 Free Calm Desk Recovery Games</h2>` +
    `<ul style="list-style:none;margin:0;padding:0;">${gamesHtml}</ul>` +
    `</section>` +
    `<section style="padding:18px 0;border-top:1px solid rgba(16,36,40,0.12);">` +
    `<h2 style="margin:0 0 10px;font-size:21px;font-weight:700;">Frequently Asked Questions</h2>` +
    `<dl style="margin:0;">` +
    `<dt style="font-weight:600;margin-top:10px;">Does Physio Hack record or upload webcam video?</dt>` +
    `<dd style="margin:4px 0 0;color:#30474d;">Never. Pose, hand, and eye landmarks are processed locally inside your browser tab via MediaPipe WebAssembly and discarded immediately each frame.</dd>` +
    `<dt style="font-weight:600;margin-top:12px;">Can I play and stretch without a webcam?</dt>` +
    `<dd style="margin:4px 0 0;color:#30474d;">Yes. Every guided routine and all 7 Game Room titles include Simulated Keyboard &amp; Mouse Mode.</dd>` +
    `<dt style="font-weight:600;margin-top:12px;">Is Physio Hack free?</dt>` +
    `<dd style="margin:4px 0 0;color:#30474d;">Core daily upper-body, hand, and eye relief protocols, 20-20-20 eye rest reminders, and all 7 wellness games are free forever, with an optional 30-day free trial for Pro analytics and co-pilot tools.</dd>` +
    `</dl>` +
    `</section>` +
    `</main>` +
    `<footer style="margin-top:28px;padding-top:16px;border-top:1px solid rgba(16,36,40,0.12);font-size:13px;color:#526970;">` +
    `<p style="margin:0;">Explore <a href="/evidence" style="color:#059669;">Clinical Science &amp; PubMed Sources</a> · <a href="/privacy" style="color:#059669;">Privacy Policy</a> · <a href="/terms" style="color:#059669;">Terms of Use</a> · <a href="/disclaimer" style="color:#059669;">Wellness Disclaimer</a></p>` +
    `</footer>` +
    `</div>`
  );
}

export function buildStaticLandingHtml(baseIndexHtml) {
  const seo = getSeoForView('landing', 'en');
  let html = applySeoToStaticHtml(baseIndexHtml, seo, { pathname: '/', locale: 'en' });
  const staticMarkup = renderStaticLandingMarkup();
  html = html.replace(/<div\s+id="app">\s*<\/div>/i, `<div id="app">${staticMarkup}</div>`);
  return html;
}

export function renderStaticLegalMarkup(tab = 'privacy') {
  const safeTab = sanitizeLegalTab(tab);
  const doc = getLegalDocument(safeTab, 'en');
  const sectionsHtml = doc.sections
    .map(
      (section) =>
        `<section style="padding:20px 0;border-bottom:1px solid rgba(16,36,40,0.12);">` +
        `<h2 style="margin:0 0 8px;font-size:18px;font-weight:600;color:#102026;">${escapeHtml(section.heading)}</h2>` +
        `<p style="margin:0;font-size:15px;line-height:1.75;color:#30474d;">${escapeHtml(section.body)}</p>` +
        `</section>`
    )
    .join('');

  return (
    `<main data-static-legal="${escapeHtml(safeTab)}" style="max-width:780px;margin:0 auto;padding:40px 24px;font-family:'DM Sans',system-ui,-apple-system,sans-serif;color:#102026;line-height:1.65;">` +
    `<header style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding-bottom:20px;border-bottom:1px solid rgba(16,36,40,0.12);">` +
    `<a href="/" style="display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:17px;color:#102026;text-decoration:none;"><img src="/favicon.svg?v=2" alt="" width="24" height="24" style="display:block;border-radius:6px;" /><span>Physio Hack</span></a>` +
    `<nav aria-label="Public documentation" style="display:flex;flex-wrap:wrap;gap:16px;font-size:14px;">` +
    `<a href="/evidence" style="color:#30474d;text-decoration:none;">Benefits &amp; Sources</a>` +
    `<a href="/privacy" style="color:${safeTab === 'privacy' ? '#059669' : '#30474d'};text-decoration:none;">Privacy Policy</a>` +
    `<a href="/terms" style="color:${safeTab === 'terms' ? '#059669' : '#30474d'};text-decoration:none;">Terms of Use</a>` +
    `<a href="/disclaimer" style="color:${safeTab === 'disclaimer' ? '#059669' : '#30474d'};text-decoration:none;">Wellness Disclaimer</a>` +
    `</nav>` +
    `</header>` +
    `<article style="padding-top:28px;">` +
    `<p style="margin:0 0 8px;font-size:12px;color:#526970;">Physio Hack · Effective ${escapeHtml(LEGAL_EFFECTIVE_DATE)} · ${escapeHtml(LEGAL_CONTACT_EMAIL)}</p>` +
    `<h1 style="margin:0 0 12px;font-size:32px;line-height:1.15;font-weight:700;">${escapeHtml(doc.title)}</h1>` +
    `<p style="margin:0 0 24px;font-size:16px;color:#30474d;">${escapeHtml(doc.subtitle)}</p>` +
    sectionsHtml +
    `</article>` +
    `<footer style="margin-top:32px;font-size:13px;color:#526970;">` +
    `<p style="margin:0;">Contact: <a href="mailto:${escapeHtml(LEGAL_CONTACT_EMAIL)}" style="color:#059669;">${escapeHtml(LEGAL_CONTACT_EMAIL)}</a> · <a href="/" style="color:#059669;">Return to Physio Hack</a></p>` +
    `</footer>` +
    `</main>`
  );
}

export function buildStaticLegalHtml(baseIndexHtml, tab = 'privacy') {
  const safeTab = sanitizeLegalTab(tab);
  const seo = getSeoForView(safeTab, 'en');
  let html = applySeoToStaticHtml(baseIndexHtml, seo, { pathname: `/${safeTab}`, locale: 'en' });

  const staticMarkup = renderStaticLegalMarkup(safeTab);
  html = html.replace(/<div\s+id="app">\s*<\/div>/i, `<div id="app">${staticMarkup}</div>`);

  return html;
}

export function renderStaticEvidenceMarkup() {
  const catalog = getEvidenceLibraryCatalog();
  const en = MESSAGES.en;
  const itemsHtml = catalog.allItems
    .map((item) => {
      const title = en[item.titleKey] || item.id;
      const basis = en[item.therapyBasisKey] || '';
      const summary = en[item.summaryKey] || '';
      const benefits = item.benefitKeys
        .map((k) => `<li style="margin:4px 0;">${escapeHtml(en[k] || '')}</li>`)
        .join('');
      return (
        `<section style="padding:20px 0;border-bottom:1px solid rgba(16,36,40,0.12);">` +
        `<p style="margin:0 0 4px;font-size:12px;color:#526970;">${item.entityType === 'game' ? 'Interactive Recovery Game' : 'Guided Exercise'}</p>` +
        `<h2 style="margin:0 0 6px;font-size:19px;font-weight:600;color:#102026;">${escapeHtml(title)}</h2>` +
        `<p style="margin:0 0 8px;font-size:14px;font-weight:600;color:#059669;">${escapeHtml(basis)}</p>` +
        `<p style="margin:0 0 10px;font-size:15px;line-height:1.7;color:#30474d;">${escapeHtml(summary)}</p>` +
        `<ul style="margin:0;padding-left:18px;font-size:14px;color:#30474d;">${benefits}</ul>` +
        `</section>`
      );
    })
    .join('');

  const refsHtml = catalog.allReferences
    .map(
      (refItem) =>
        `<li style="padding:8px 0;border-bottom:1px solid rgba(16,36,40,0.08);">` +
        `<a href="${escapeHtml(refItem.url)}" rel="noopener noreferrer" target="_blank" style="color:#059669;font-weight:600;text-decoration:none;">${escapeHtml(refItem.title)}</a>` +
        `<div style="font-size:12px;color:#526970;">${escapeHtml(refItem.authorsOrOrg)}${refItem.year ? ` · ${escapeHtml(refItem.year)}` : ''}</div>` +
        `</li>`
    )
    .join('');

  return (
    `<main data-static-evidence="true" style="max-width:860px;margin:0 auto;padding:40px 24px;font-family:'DM Sans',system-ui,-apple-system,sans-serif;color:#102026;line-height:1.65;">` +
    `<header style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;padding-bottom:20px;border-bottom:1px solid rgba(16,36,40,0.12);">` +
    `<a href="/" style="display:inline-flex;align-items:center;gap:8px;font-weight:700;font-size:17px;color:#102026;text-decoration:none;"><img src="/favicon.svg?v=2" alt="" width="24" height="24" style="display:block;border-radius:6px;" /><span>Physio Hack</span></a>` +
    `<nav aria-label="Public documentation" style="display:flex;flex-wrap:wrap;gap:16px;font-size:14px;">` +
    `<a href="/evidence" style="color:#059669;font-weight:600;text-decoration:none;">Benefits &amp; Sources</a>` +
    `<a href="/privacy" style="color:#30474d;text-decoration:none;">Privacy Policy</a>` +
    `<a href="/terms" style="color:#30474d;text-decoration:none;">Terms of Use</a>` +
    `<a href="/disclaimer" style="color:#30474d;text-decoration:none;">Wellness Disclaimer</a>` +
    `</nav>` +
    `</header>` +
    `<article style="padding-top:28px;">` +
    `<p style="margin:0 0 8px;font-size:12px;color:#526970;">${catalog.counts.exercises} guided exercises · ${catalog.counts.games} recovery games · ${catalog.counts.totalReferences} verified sources</p>` +
    `<h1 style="margin:0 0 12px;font-size:32px;line-height:1.15;font-weight:700;">${escapeHtml(en['evidence.page.title'])}</h1>` +
    `<p style="margin:0 0 24px;font-size:16px;color:#30474d;">${escapeHtml(en['evidence.page.subtitle'])}</p>` +
    itemsHtml +
    `<section style="padding-top:28px;">` +
    `<h2 style="margin:0 0 12px;font-size:22px;font-weight:700;">Verified Clinical References</h2>` +
    `<ul style="list-style:none;margin:0;padding:0;">${refsHtml}</ul>` +
    `</section>` +
    `</article>` +
    `<footer style="margin-top:32px;font-size:13px;color:#526970;">` +
    `<p style="margin:0;">${escapeHtml(en['evidence.wellnessDisclaimer'])}</p>` +
    `<p style="margin:8px 0 0;"><a href="/" style="color:#059669;">Return to Physio Hack</a></p>` +
    `</footer>` +
    `</main>`
  );
}

export function buildStaticEvidenceHtml(baseIndexHtml) {
  const seo = getSeoForView('evidence', 'en');
  let html = applySeoToStaticHtml(baseIndexHtml, seo, { pathname: '/evidence', locale: 'en' });
  const staticMarkup = renderStaticEvidenceMarkup();
  html = html.replace(/<div\s+id="app">\s*<\/div>/i, `<div id="app">${staticMarkup}</div>`);
  return html;
}
