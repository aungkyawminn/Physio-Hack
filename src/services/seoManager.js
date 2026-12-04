/**
 * Physio Hack — Dynamic SEO, OpenGraph, Twitter Card, Hreflang & Canonical URL Manager
 * Keeps document head metadata synchronized across landing views, sub-studios,
 * and EN/MY locale switches while preserving optimal search snippet lengths.
 */

export const SITE_NAME = 'Physio Hack';
export const CANONICAL_PRODUCTION_ORIGIN = 'https://physiohack.com';
export const DEFAULT_OG_IMAGE_PATH = '/og-image.jpg';

export const SEO_VIEW_METADATA = {
  landing: {
    en: {
      title: 'Physio Hack — Webcam Posture, Shoulder & Eye Relief Game',
      description:
        'Release stiff shoulders, neck, hands, and tired eyes with private webcam micro-breaks, posture coaching, and 7 calm desk games. Start free.',
    },
    my: {
      title: 'Physio Hack — ပခုံး၊ လည်ပင်းနှင့် မျက်စိသက်သာရေး ကင်မရာဂိမ်း',
      description:
        'ပခုံး၊ လည်ပင်း၊ လက်နှင့် မျက်စိညောင်းညာမှုများကို ဘရောက်ဇာအတွင်း ၁၀၀% ကိုယ်ပိုင် ကင်မရာလေ့ကျင့်ခန်းများနှင့် ဂိမ်း ၇ မျိုးဖြင့် အခမဲ့ဖြေလျှော့ပါ။',
    },
  },
  gameroom: {
    en: {
      title: 'Physio Hack Game Room — 7 Calm Webcam Desk Relief Games',
      description:
        'Play 7 free physiotherapy desk games including Zen Bamboo Archery, Koi Pond Glide, and Horizon Lantern Gaze using webcam or keyboard mode.',
    },
    my: {
      title: 'Physio Hack ဂိမ်းခန်း — စားပွဲထိုင် သက်သာရေး ဂိမ်း ၇ မျိုး',
      description:
        'ဝါးလေးပစ် (Zen Bamboo Archery)၊ ကန်ရေပြင်ငါးကစား (Koi Pond Glide) နှင့် ကောင်းကင်မီးပုံး (Horizon Lantern Gaze) အပါအဝင် အခမဲ့ စားပွဲထိုင်သက်သာရေးဂိမ်း ၇ မျိုးကို ကင်မရာ သို့မဟုတ် ကီးဘုတ်ဖြင့် ကစားပါ။',
    },
  },
  guardian: {
    en: {
      title: 'Physio Hack Posture & Eye Guardian — Live Desk Co-Pilot',
      description:
        'Run a 60-second webcam workstation ergonomic audit, detect slouch and screen-distance creep locally, and track 20-20-20 eye rest alerts.',
    },
    my: {
      title: 'Physio Hack ကိုယ်နေဟန်နှင့် မျက်စိစောင့်ကြည့် လက်ထောက်',
      description:
        '၆၀ စက္ကန့် စားပွဲအနေအထား စစ်ဆေးမှု၊ ခါးကုန်းခြင်းနှင့် မျက်နှာပြင်အကွာအဝေး သတိပေးချက်များ၊ 20-20-20 မျက်စိအနားပေးချိန်တို့ကို ဘရောက်ဇာအတွင်း ကိုယ်ပိုင်လုပ်ဆောင်ပါ။',
    },
  },
  insights: {
    en: {
      title: 'Physio Hack Insights — Posture Symmetry & Recovery Data',
      description:
        'Track shoulder symmetry, hold stability, hour-of-day strain heatmaps, and 7-day clinical recovery tracks with printable reports and CSV.',
    },
    my: {
      title: 'Physio Hack ခွဲခြမ်းစိတ်ဖြာမှု — ပခုံးဘယ်ညာညီမျှမှုနှင့် ပြန်လည်သက်သာမှု',
      description:
        'ပခုံးဘယ်ညာညီမျှမှု၊ လှုပ်ရှားမှုတည်ငြိမ်မှု၊ အချိန်အလိုက် တင်းမာမှုဇယားနှင့် ၇ ရက် ပြန်လည်သက်သာရေး အစီအစဉ်များကို အစီရင်ခံစာနှင့် CSV ဖြင့် ကြည့်ရှုပါ။',
    },
  },
  session: {
    en: {
      title: 'Physio Hack Studio — Guided 3-Min Desk Relief Session',
      description:
        'Follow slow, controlled shoulder drops, scapular W-retractions, chin tucks, wrist tendon glides, and 4-6 breathing with live form feedback.',
    },
    my: {
      title: 'Physio Hack စတူဒီယို — ၃ မိနစ် စားပွဲထိုင် သက်သာရေး လေ့ကျင့်ခန်း',
      description:
        'ပခုံးမြှင့်ချခြင်း၊ လည်ပင်းဆွဲဆန့်ခြင်း၊ လက်ကောက်ဝတ်လေ့ကျင့်ခန်းနှင့် ၄-၆ အသက်ရှူနည်းများကို တိုက်ရိုက်ကိုယ်နေဟန် လမ်းညွှန်ဖြင့် လေ့ကျင့်ပါ။',
    },
  },
  privacy: {
    en: {
      title: 'Physio Hack Privacy Policy — 100% On-Device Webcam Relief',
      description:
        'Read how Physio Hack keeps webcam posture tracking 100% local in your browser with zero video uploads and minimal optional cloud sync.',
    },
    my: {
      title: 'Physio Hack ကိုယ်ရေးလုံခြုံမှု မူဝါဒ — ၁၀၀% စက်တွင်း ကင်မရာလုံခြုံမှု',
      description:
        'Physio Hack သည် ကင်မရာဗီဒီယို လုံးဝမပို့ဆောင်ဘဲ ဘရောက်ဇာအတွင်း ၁၀၀% ကိုယ်ပိုင်လုပ်ဆောင်ပုံနှင့် Cloud ဒေတာထိန်းသိမ်းပုံကို ဖတ်ရှုပါ။',
    },
  },
  terms: {
    en: {
      title: 'Physio Hack Terms of Use — Free Routines & 30d Pro Trial',
      description:
        'Review the Physio Hack Terms of Use covering free desk relief routines, 7 wellness games, non-cash Sparks rewards, and the 30-day trial.',
    },
    my: {
      title: 'Physio Hack အသုံးပြုမှု စည်းကမ်းချက်များ — အခမဲ့နှင့် Pro စမ်းသပ်ခွင့်',
      description:
        'Physio Hack အခမဲ့လေ့ကျင့်ခန်းများ၊ ဂိမ်း ၇ မျိုး၊ Sparks ဆုလာဘ်များနှင့် ရက် ၃၀ Pro အခမဲ့စမ်းသပ်အသုံးပြုမှု စည်းကမ်းချက်များကို ဖတ်ရှုပါ။',
    },
  },
  disclaimer: {
    en: {
      title: 'Physio Hack Wellness & Medical Disclaimer — Safety Guide',
      description:
        'Understand the general wellness scope of Physio Hack desk routines, pain-stop safety guidance, and transparent MET calorie estimates.',
    },
    my: {
      title: 'Physio Hack ကျန်းမာရေးဆိုင်ရာ ရှင်းလင်းချက် — ဘေးကင်းရေး လမ်းညွှန်',
      description:
        'Physio Hack အထွေထွေကျန်းမာရေး လေ့ကျင့်ခန်းအတိုင်းအတာ၊ နာကျင်ပါက ရပ်နားရန် လမ်းညွှန်နှင့် ခန့်မှန်းလှုပ်ရှားမှုကယ်လိုရီ (MET) အကြောင်း ဖတ်ရှုပါ။',
    },
  },
  evidence: {
    en: {
      title: 'Physio Hack Science & Sources — Clinical Desk Evidence',
      description:
        'Explore the physiotherapy methods, safety limits, and verified PubMed studies behind Physio Hack desk exercises and 7 calm recovery games.',
    },
    my: {
      title: 'Physio Hack သိပ္ပံအထောက်အထားနှင့် ကိုးကားချက်များ — ကာယကုထုံးအခြေခံ',
      description:
        'Physio Hack စားပွဲထိုင်လေ့ကျင့်ခန်းများနှင့် ပြန်လည်သက်သာရေးဂိမ်း ၇ မျိုး၏ ကာယကုထုံးအခြေခံ၊ ဘေးကင်းရေးနှင့် PubMed သုတေသနများကို ဖတ်ရှုပါ။',
    },
  },
};

function normalizeCanonicalPathname(rawPathname) {
  const raw = typeof rawPathname === 'string' && rawPathname ? rawPathname : '/';
  const prefixed = raw.startsWith('/') ? raw : `/${raw}`;
  if (prefixed === '/') return '/';
  return prefixed.replace(/\/+$/, '') || '/';
}

export function resolvePublicViewFromPathname(pathname = '/') {
  const clean = normalizeCanonicalPathname(pathname).toLowerCase();
  if (clean === '/privacy' || clean === '/privacy-policy') return 'privacy';
  if (clean === '/terms' || clean === '/terms-of-service') return 'terms';
  if (clean === '/disclaimer' || clean === '/wellness-disclaimer') return 'disclaimer';
  if (clean === '/evidence' || clean === '/science' || clean === '/benefits-sources') return 'evidence';
  return 'landing';
}

export function resolveCanonicalUrl(locationLike, locale = 'en') {
  const querySuffix = locale === 'my' ? '?lang=my' : '';
  if (!locationLike || typeof locationLike.origin !== 'string' || !locationLike.origin) {
    return `/${querySuffix}`;
  }
  const origin = locationLike.origin.replace(/\/+$/, '');
  const pathname = normalizeCanonicalPathname(locationLike.pathname);
  return `${origin}${pathname}${querySuffix}`;
}

export function resolveHreflangUrls(locationLike) {
  const enUrl = resolveCanonicalUrl(locationLike, 'en');
  const myUrl = resolveCanonicalUrl(locationLike, 'my');
  return {
    en: enUrl,
    my: myUrl,
    xDefault: enUrl,
  };
}

export function resolveAbsoluteAssetUrl(locationLike, assetPath = DEFAULT_OG_IMAGE_PATH) {
  const normalizedPath = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  if (!locationLike || typeof locationLike.origin !== 'string' || !locationLike.origin) {
    return normalizedPath;
  }
  return `${locationLike.origin.replace(/\/+$/, '')}${normalizedPath}`;
}

export function getSeoForView(view = 'landing', locale = 'en') {
  const viewEntry = SEO_VIEW_METADATA[view] || SEO_VIEW_METADATA.landing;
  return viewEntry[locale] || viewEntry.en;
}

function upsertMetaTag(doc, attrName, attrValue, content) {
  if (!doc || !doc.head) return;
  let el = doc.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = doc.createElement('meta');
    el.setAttribute(attrName, attrValue);
    doc.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonicalLink(doc, href) {
  if (!doc || !doc.head) return;
  let link = doc.head.querySelector('link[rel="canonical"]');
  if (!link) {
    link = doc.createElement('link');
    link.setAttribute('rel', 'canonical');
    doc.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function upsertHreflangLink(doc, hreflang, href) {
  if (!doc || !doc.head) return;
  let link = doc.head.querySelector(`link[rel="alternate"][hreflang="${hreflang}"]`);
  if (!link) {
    link = doc.createElement('link');
    link.setAttribute('rel', 'alternate');
    link.setAttribute('hreflang', hreflang);
    doc.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

function syncStructuredDataUrls(doc, canonicalUrl, rootSiteUrl, ogImageUrl) {
  if (!doc || !doc.head) return;
  const ldScript = doc.head.querySelector('script[type="application/ld+json"]');
  if (!ldScript || !ldScript.textContent) return;
  try {
    const data = JSON.parse(ldScript.textContent);
    const nodes = Array.isArray(data['@graph']) ? data['@graph'] : [data];
    for (const node of nodes) {
      if (!node || typeof node !== 'object') continue;
      if (node['@type'] === 'WebApplication') {
        node.url = canonicalUrl;
        node.image = ogImageUrl;
      } else if (node['@type'] === 'WebSite' || node['@type'] === 'Organization') {
        node.url = rootSiteUrl;
      }
    }
    ldScript.textContent = JSON.stringify(data);
  } catch {
    // Preserve original JSON-LD block if parsing fails
  }
}

export function applySeoMetadata({
  view = 'landing',
  locale = 'en',
  doc = typeof document !== 'undefined' ? document : null,
  loc = typeof window !== 'undefined' ? window.location : null,
} = {}) {
  if (!doc) return null;
  const langCode = locale === 'my' ? 'my' : 'en';
  const { title, description } = getSeoForView(view, langCode);
  const canonicalUrl = resolveCanonicalUrl(loc, langCode);
  const hreflangs = resolveHreflangUrls(loc);
  const rootSiteUrl = resolveCanonicalUrl(
    loc && loc.origin ? { origin: loc.origin, pathname: '/' } : null,
    'en'
  );
  const ogImageUrl = resolveAbsoluteAssetUrl(loc, DEFAULT_OG_IMAGE_PATH);

  doc.title = title;
  if (doc.documentElement) {
    doc.documentElement.setAttribute('lang', langCode);
  }

  upsertCanonicalLink(doc, canonicalUrl);
  upsertHreflangLink(doc, 'en', hreflangs.en);
  upsertHreflangLink(doc, 'my', hreflangs.my);
  upsertHreflangLink(doc, 'x-default', hreflangs.xDefault);
  upsertMetaTag(doc, 'name', 'description', description);
  upsertMetaTag(doc, 'property', 'og:site_name', SITE_NAME);
  upsertMetaTag(doc, 'property', 'og:url', canonicalUrl);
  upsertMetaTag(doc, 'property', 'og:title', title);
  upsertMetaTag(doc, 'property', 'og:description', description);
  upsertMetaTag(doc, 'property', 'og:image', ogImageUrl);
  upsertMetaTag(doc, 'property', 'og:locale', langCode === 'my' ? 'my_MM' : 'en_US');
  upsertMetaTag(doc, 'name', 'twitter:url', canonicalUrl);
  upsertMetaTag(doc, 'name', 'twitter:title', title);
  upsertMetaTag(doc, 'name', 'twitter:description', description);
  upsertMetaTag(doc, 'name', 'twitter:image', ogImageUrl);
  syncStructuredDataUrls(doc, canonicalUrl, rootSiteUrl, ogImageUrl);

  return { title, description, canonicalUrl, hreflangs, ogImageUrl, langCode };
}
