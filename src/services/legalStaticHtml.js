/**
 * Static HTML generator for standalone legal document URLs (/privacy, /terms, /disclaimer).
 * Used at Vite build time so automated verifiers (e.g. Google Cloud OAuth Consent Screen,
 * Search Console, social link unfurlers) receive HTTP 200 with page-specific metadata and
 * full readable policy text even without executing JavaScript, while browsers seamlessly
 * mount the interactive Vue LegalPage on top.
 */

import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  getLegalDocument,
  sanitizeLegalTab,
} from './legalContent.js';
import { getEvidenceLibraryCatalog } from './clinicalEvidence.js';
import { MESSAGES } from './i18n.js';
import { getSeoForView } from './seoManager.js';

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

function applySeoToStaticHtml(baseIndexHtml, seo) {
  let html = String(baseIndexHtml || '');
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  html = replaceMetaContent(html, 'name', 'description', seo.description);
  html = replaceMetaContent(html, 'property', 'og:title', seo.title);
  html = replaceMetaContent(html, 'property', 'og:description', seo.description);
  html = replaceMetaContent(html, 'name', 'twitter:title', seo.title);
  html = replaceMetaContent(html, 'name', 'twitter:description', seo.description);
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
  let html = applySeoToStaticHtml(baseIndexHtml, seo);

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
  let html = applySeoToStaticHtml(baseIndexHtml, seo);
  const staticMarkup = renderStaticEvidenceMarkup();
  html = html.replace(/<div\s+id="app">\s*<\/div>/i, `<div id="app">${staticMarkup}</div>`);
  return html;
}
