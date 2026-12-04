/**
 * Physio Hack — Bilingual Legal Documents (Privacy Policy, Terms of Use, Wellness Disclaimer)
 * Plus clean route parsing (/privacy, /terms, /disclaimer) and local device data cleanup helpers.
 */

export const LEGAL_TABS = ['privacy', 'terms', 'disclaimer'];
export const LEGAL_EFFECTIVE_DATE = '2026-12-01';
export const LEGAL_CONTACT_EMAIL = 'aungkyawminn.aya@gmail.com';

const LOCAL_STORAGE_KEY_PREFIXES = ['physio_hack_', 'physiohack.'];

export function sanitizeLegalTab(rawTab) {
  const normalized = String(rawTab || '').trim().toLowerCase();
  if (LEGAL_TABS.includes(normalized)) return normalized;
  if (normalized === 'privacy-policy') return 'privacy';
  if (normalized === 'terms-of-service' || normalized === 'tos') return 'terms';
  if (normalized === 'medical' || normalized === 'wellness') return 'disclaimer';
  return 'privacy';
}

export function parseLegalTabFromLocation(locationLike) {
  if (!locationLike) return null;
  const pathname = String(locationLike.pathname || '').replace(/\/+$/, '').toLowerCase();
  if (pathname === '/privacy' || pathname === '/privacy-policy') return 'privacy';
  if (pathname === '/terms' || pathname === '/terms-of-service') return 'terms';
  if (pathname === '/disclaimer' || pathname === '/wellness-disclaimer') return 'disclaimer';

  try {
    const params = new URLSearchParams(String(locationLike.search || ''));
    const q = params.get('legal');
    if (q) return sanitizeLegalTab(q);
  } catch {
    // Ignore malformed query strings
  }
  return null;
}

export function clearLocalDeviceData(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage || typeof storage.length !== 'number') return 0;
  try {
    const keysToRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && LOCAL_STORAGE_KEY_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      storage.removeItem(k);
    }
    return keysToRemove.length;
  } catch {
    return 0;
  }
}

export const LEGAL_DOCUMENTS = {
  privacy: {
    en: {
      title: 'Privacy Policy',
      subtitle: '100% on-device webcam processing with transparent, minimal cloud sync.',
      sections: [
        {
          heading: '1. Zero Webcam Recording or Video Upload',
          body: 'When you enable your webcam for posture, hand, or eye relief exercises, all MediaPipe computer vision analysis runs 100% locally inside your browser memory. Physio Hack never records, captures, stores, or uploads any video frames or photos to any server.',
        },
        {
          heading: '2. Guest Mode & Local Browser Storage',
          body: 'You can use Physio Hack without creating an account. In Guest Mode, your Body Energy, streaks, preferences, Game Room personal bests, and local drafts stay strictly in your browser storage on your device. You can erase all local device data at any time from Settings.',
        },
        {
          heading: '3. Optional Google Sign-In & Cloud Firestore',
          body: 'If you choose to sign in with Google, we store your basic Google profile (display name, email address, and profile avatar URL) along with numeric wellness progress (session summaries, XP, streaks, Sparks, desk ergonomic profiles, and Pro trial dates) in Google Cloud Firestore so your progress syncs across devices.',
        },
        {
          heading: '4. Feedback, Pro Waitlist & Online 2P Rooms',
          body: 'If you voluntarily submit a review, bug report, or Pro billing waitlist request, we save your note and contact email in Firestore solely to respond and improve Physio Hack. Ephemeral 4-character multiplayer room codes store temporary WebRTC signaling data for peer-to-peer Zen Paddle Rally matches.',
        },
        {
          heading: '5. Aggregated Analytics, Zero Ad Trackers & Your Rights',
          body: 'Physio Hack uses Firebase Google Analytics solely for aggregated, non-personally-identifiable page and feature usage metrics (never webcam frames, pose landmarks, emails, or personal notes). We do not sell your personal data or embed third-party ad networks. To request export or permanent deletion of your signed-in cloud account and records, email us anytime at aungkyawminn.aya@gmail.com.',
        },
      ],
    },
    my: {
      title: 'ကိုယ်ရေးလုံခြုံမှု မူဝါဒ',
      subtitle: 'ကင်မရာတိုင်းတာမှု ၁၀၀% စက်တွင်း၌သာ လုပ်ဆောင်ပြီး ပွင့်လင်းမြင်သာသော Cloud သိမ်းဆည်းမှု။',
      sections: [
        {
          heading: '၁။ ကင်မရာဗီဒီယို လုံးဝမရိုက်ကူးခြင်းနှင့် ဆာဗာသို့ မပို့ဆောင်ခြင်း',
          body: 'ကိုယ်နေဟန်၊ လက် သို့မဟုတ် မျက်စိလေ့ကျင့်ခန်းများအတွက် ကင်မရာဖွင့်အသုံးပြုသည့်အခါ MediaPipe လှုပ်ရှားမှုတိုင်းတာခြင်းအားလုံးကို သင့်ဘရောက်ဇာအတွင်း၌သာ ၁၀၀% လုပ်ဆောင်ပါသည်။ Physio Hack သည် ဗီဒီယို သို့မဟုတ် ဓာတ်ပုံများကို မည်သည့်ဆာဗာသို့မျှ လုံးဝမရိုက်ကူး၊ မသိမ်းဆည်း၊ မပို့ဆောင်ပါ။',
        },
        {
          heading: '၂။ ဧည့်သည်စနစ် (Guest Mode) နှင့် စက်တွင်းသိမ်းဆည်းမှု',
          body: 'အကောင့်မဖွင့်ဘဲ Physio Hack ကို အသုံးပြုနိုင်ပါသည်။ ဧည့်သည်စနစ်တွင် ကိုယ်ခန္ဓာ အားအင်၊ ဆက်တိုက်လေ့ကျင့်ရက်၊ ဆက်တင်များနှင့် ဂိမ်းခန်းအမှတ်များကို သင့်စက်၏ဘရောက်ဇာအတွင်း၌သာ သိမ်းဆည်းထားပြီး ဆက်တင်မှတစ်ဆင့် အချိန်မရွေး ဖျက်ပစ်နိုင်ပါသည်။',
        },
        {
          heading: '၃။ Google ဖြင့်ဝင်ရောက်ခြင်းနှင့် Cloud Firestore',
          body: 'Google ဖြင့် ဝင်ရောက်အသုံးပြုရန် ရွေးချယ်ပါက သင့်တိုးတက်မှုများကို စက်များအကြား ချိတ်ဆက်သိမ်းဆည်းနိုင်ရန် အမည်၊ အီးမေးလ်၊ ပရိုဖိုင်ပုံနှင့် လေ့ကျင့်ခန်းအနှစ်ချုပ်များ (XP၊ ဆက်တိုက်လေ့ကျင့်ရက်၊ Sparks၊ စားပွဲအနေအထား ပရိုဖိုင်များနှင့် Pro စမ်းသပ်ရက်) ကို Cloud Firestore တွင် သိမ်းဆည်းပါသည်။',
        },
        {
          heading: '၄။ အကြံပြုချက်၊ Pro အသိပေးစာရင်းနှင့် အွန်လိုင်း ၂ ဦး ဂိမ်းခန်း',
          body: 'အကြံပြုချက်၊ ပြဿနာသတင်းပို့ချက် သို့မဟုတ် Pro အသိပေးစာရင်း ပေးပို့သည့်အခါ ဝန်ဆောင်မှုတိုးတက်စေရန်နှင့် ပြန်လည်ဆက်သွယ်ရန်အတွက်သာ Firestore တွင် သိမ်းဆည်းပါသည်။ Zen Paddle Rally အွန်လိုင်း ၂ ဦးကစားခန်းကုဒ်များသည် စက်ချင်းတိုက်ရိုက် (WebRTC) ချိတ်ဆက်မှုအတွက် ယာယီသာ အသုံးပြုပါသည်။',
        },
        {
          heading: '၅။ အချုပ်အသုံးပြုမှုမှတ်တမ်း၊ ကြော်ငြာခြေရာခံမှုမရှိခြင်းနှင့် သင့်အခွင့်အရေး',
          body: 'Physio Hack သည် စာမျက်နှာနှင့် လုပ်ဆောင်ချက် အသုံးပြုမှုအချုပ်ကို သိရှိရန်အတွက်သာ Firebase Google Analytics ကို အသုံးပြုပြီး ကင်မရာပုံရိပ်၊ ကိုယ်နေဟန်အချက်အလက် သို့မဟုတ် ကိုယ်ရေးမှတ်စုများကို လုံးဝမပေးပို့ပါ။ ကိုယ်ရေးအချက်အလက် ရောင်းချခြင်း သို့မဟုတ် ပြင်ပကြော်ငြာခြေရာခံစနစ်များ လုံးဝမပါဝင်ပါ။ Cloud အကောင့်ဒေတာ ထုတ်ယူလိုပါက သို့မဟုတ် အပြီးတိုင်ဖျက်လိုပါက aungkyawminn.aya@gmail.com သို့ အချိန်မရွေး ဆက်သွယ်နိုင်ပါသည်။',
        },
      ],
    },
  },
  terms: {
    en: {
      title: 'Terms of Use',
      subtitle: 'Clear, fair rules for using Physio Hack free routines, games, and Pro trial tools.',
      sections: [
        {
          heading: '1. Acceptance & Intended Use',
          body: 'By accessing or using Physio Hack, you agree to these Terms of Use. Physio Hack is designed for personal, non-commercial desk ergonomics, gentle stretching, eye-rest reminders, and calm interactive micro-break games.',
        },
        {
          heading: '2. Free Core & 30-Day Pro Free Trial',
          body: 'Core daily relief routines, Hands & Fingers relief, Digital Eye Reset, 20-20-20 Eye Guard, and all 7 Game Room games are free. Eligible accounts may activate a one-time 30-day Pro Free Trial for advanced tools (Posture Guardian, Workstation Audit, Strain Heatmap, and 7-Day Tracks) with no automatic charges.',
        },
        {
          heading: '3. Sparks In-App Rewards',
          body: 'Sparks earned from completed breaks are closed-loop wellness tokens used solely to unlock visual themes, soundscapes, and protocols inside Physio Hack. Sparks have no monetary value, cannot be bought or sold for cash, and are non-transferable.',
        },
        {
          heading: '4. Acceptable Conduct',
          body: 'You agree not to attempt to bypass security rules, abuse shared online room codes, submit abusive content in feedback forms, or interfere with service availability.',
        },
        {
          heading: '5. Availability & Updates',
          body: 'We continually improve Physio Hack and may update features, routines, or these terms over time. The service is provided "as is" without warranties of uninterrupted availability. Questions may be sent to aungkyawminn.aya@gmail.com.',
        },
      ],
    },
    my: {
      title: 'အသုံးပြုမှု စည်းကမ်းချက်များ',
      subtitle: 'Physio Hack အခမဲ့လေ့ကျင့်ခန်းများ၊ ဂိမ်းများနှင့် Pro စမ်းသပ်အသုံးပြုမှုအတွက် ရှင်းလင်းမျှတသော စည်းကမ်းချက်များ။',
      sections: [
        {
          heading: '၁။ လက်ခံသဘောတူညီမှုနှင့် ရည်ရွယ်ချက်',
          body: 'Physio Hack ကို ဝင်ရောက်အသုံးပြုခြင်းဖြင့် ဤစည်းကမ်းချက်များကို သဘောတူပါသည်။ Physio Hack သည် ကိုယ်ပိုင်စားပွဲထိုင် သက်သာရေး၊ ညင်သာသော အကြောလျှော့ခြင်း၊ မျက်စိအနားပေးသတိပေးချက်နှင့် ငြိမ်းချမ်းသော အနားယူဂိမ်းငယ်များအတွက် ရည်ရွယ်ထားပါသည်။',
        },
        {
          heading: '၂။ အခမဲ့အခြေခံဝန်ဆောင်မှုနှင့် ရက် ၃၀ Pro အခမဲ့စမ်းသပ်ခွင့်',
          body: 'နေ့စဉ်အခြေခံ သက်သာရေးလေ့ကျင့်ခန်းများ၊ လက်နှင့်လက်ချောင်းလေ့ကျင့်ခန်း၊ မျက်စိအနားပေးမှု (20-20-20) နှင့် ဂိမ်းခန်းရှိ ဂိမ်း ၇ မျိုးလုံးကို အခမဲ့အသုံးပြုနိုင်ပါသည်။ သတ်မှတ်ချက်ပြည့်မီသော အကောင့်များသည် အလိုအလျောက်ငွေဖြတ်ခြင်းမရှိဘဲ အဆင့်မြင့်ကိရိယာများအတွက် ရက် ၃၀ Pro အခမဲ့စမ်းသပ်ခွင့်ကို တစ်ကြိမ်ဖွင့်နိုင်ပါသည်။',
        },
        {
          heading: '၃။ Sparks အက်ပ်တွင်း ဆုလာဘ်များ',
          body: 'လေ့ကျင့်ခန်းပြီးမြောက်မှုမှ ရရှိသော Sparks များသည် Physio Hack အတွင်း အရောင်အပြင်အဆင်၊ နောက်ခံအသံနှင့် အထူးလေ့ကျင့်စဉ်များ ဖွင့်ရန်အတွက်သာဖြစ်ပြီး ငွေကြေးတန်ဖိုးမရှိသလို ငွေဖြင့်ဝယ်ယူရောင်းချခြင်း သို့မဟုတ် လွှဲပြောင်းခြင်း မပြုလုပ်နိုင်ပါ။',
        },
        {
          heading: '၄။ သင့်တင့်သော အသုံးပြုမှု',
          body: 'လုံခြုံရေးစည်းမျဉ်းများကို ချိုးဖောက်ရန်ကြိုးစားခြင်း၊ အွန်လိုင်းဂိမ်းခန်းကုဒ်များကို အလွဲသုံးစားပြုခြင်း၊ အကြံပြုချက်ပုံစံတွင် မသင့်လျော်သောအကြောင်းအရာ ပေးပို့ခြင်း သို့မဟုတ် ဝန်ဆောင်မှုလည်ပတ်မှုကို နှောင့်ယှက်ခြင်း မပြုလုပ်ရန် သဘောတူပါသည်။',
        },
        {
          heading: '၅။ ဝန်ဆောင်မှု ရရှိနိုင်မှုနှင့် မွမ်းမံပြင်ဆင်ချက်များ',
          body: 'Physio Hack ကို စဉ်ဆက်မပြတ် မြှင့်တင်နေပြီး လုပ်ဆောင်ချက်များ၊ လေ့ကျင့်ခန်းများ သို့မဟုတ် ဤစည်းကမ်းချက်များကို အချိန်အလိုက် မွမ်းမံနိုင်ပါသည်။ မေးမြန်းလိုပါက aungkyawminn.aya@gmail.com သို့ ဆက်သွယ်နိုင်ပါသည်။',
        },
      ],
    },
  },
  disclaimer: {
    en: {
      title: 'Wellness & Medical Disclaimer',
      subtitle: 'Evidence-informed gentle desk movement — not medical diagnosis or treatment.',
      sections: [
        {
          heading: '1. General Wellness Scope Only',
          body: 'Physio Hack translates established ergonomic, physiotherapy, and ocular rest principles into gentle micro-breaks for healthy desk workers. It is not a medical device, clinical diagnosis, prescription, or substitute for personalized care from a licensed physical therapist, physician, or optometrist.',
        },
        {
          heading: '2. Stop Immediately If You Feel Pain',
          body: 'Movements should feel gentle, slow, and comfortable—never forced. Stop any stretch or game immediately if you experience sharp pain, numbness, tingling, radiating discomfort, eye pain, or dizziness, and consult a qualified healthcare professional.',
        },
        {
          heading: '3. Estimated Movement Burn Transparency',
          body: 'Calorie figures shown in Physio Hack are labeled as Estimated Movement Burn calculated from standard MET (Metabolic Equivalent of Task) formulas using your configured body weight and session duration. They are approximate wellness estimates rather than clinical metabolic measurements.',
        },
        {
          heading: '4. Posture & Eye Prompts Are Advisory',
          body: 'Posture Guardian alerts, Workstation Audit scores, and 20-20-20 Eye Guard reminders depend on lighting, camera angle, and seated framing. Treat them as supportive ergonomic reminders rather than medical assessments.',
        },
      ],
    },
    my: {
      title: 'ကျန်းမာရေးဆိုင်ရာ ရှင်းလင်းချက်',
      subtitle: 'သိပ္ပံအထောက်အထားအခြေခံ စားပွဲထိုင်လှုပ်ရှားမှု လမ်းညွှန်သာဖြစ်ပြီး ဆေးကုသမှုကို အစားမထိုးပါ။',
      sections: [
        {
          heading: '၁။ အထွေထွေ ကျန်းမာရေးအတွက်သာ',
          body: 'Physio Hack သည် ကာယကုထုံး၊ ကိုယ်နေဟန်နှင့် မျက်စိအနားယူနည်းလမ်းများကို အခြေခံထားသော နေ့စဉ်စားပွဲထိုင် သက်သာရေးလမ်းညွှန်ဖြစ်ပါသည်။ ဆေးဘက်ဆိုင်ရာကိရိယာ၊ ရောဂါရှာဖွေမှု သို့မဟုတ် ဆရာဝန်/ကာယကုထုံးပညာရှင်၏ ကုသမှုကို အစားမထိုးနိုင်ပါ။',
        },
        {
          heading: '၂။ နာကျင်မှုခံစားရပါက ချက်ချင်းရပ်နားပါ',
          body: 'လှုပ်ရှားမှုအားလုံးသည် ဖြည်းညင်းပြီး သက်သောင့်သက်သာရှိရပါမည် — အတင်းအကျပ် မလုပ်ပါနှင့်။ စူးရှသောနာကျင်မှု၊ ထုံကျင်မှု၊ ကျဉ်တက်မှု၊ မူးဝေမှု သို့မဟုတ် မျက်စိနာကျင်မှု ခံစားရပါက ချက်ချင်းရပ်နားပြီး ကျွမ်းကျင်ဆရာဝန်နှင့် တိုင်ပင်ပါ။',
        },
        {
          heading: '၃။ ခန့်မှန်းလှုပ်ရှားမှုကယ်လိုရီ ပွင့်လင်းမြင်သာမှု',
          body: 'Physio Hack တွင် ဖော်ပြထားသော ကယ်လိုရီကိန်းဂဏန်းများသည် သင့်ကိုယ်အလေးချိန်နှင့် လေ့ကျင့်ချိန်အပေါ်အခြေခံသည့် ခန့်မှန်းလှုပ်ရှားမှုကယ်လိုရီ (MET တွက်ချက်မှု) သာဖြစ်ပြီး ဆေးဘက်ဆိုင်ရာ ဇီဝဖြစ်စဉ်တိုင်းတာမှု မဟုတ်ပါ။',
        },
        {
          heading: '၄။ ကိုယ်နေဟန်နှင့် မျက်စိသတိပေးချက်များ',
          body: 'ကိုယ်နေဟန်စောင့်ကြည့်စနစ် (Posture Guardian) သတိပေးချက်များ၊ စားပွဲအနေအထား စစ်ဆေးမှုအမှတ်များနှင့် 20-20-20 မျက်စိအနားပေးသတိပေးချက်များသည် အလင်းရောင်၊ ကင်မရာထောင့်နှင့် ထိုင်ပုံအပေါ် မူတည်နိုင်သဖြင့် နေ့စဉ်အကူအညီသတိပေးချက်အဖြစ်သာ အသုံးပြုပါ။',
        },
      ],
    },
  },
};

export function getLegalDocument(tab = 'privacy', locale = 'en') {
  const safeTab = sanitizeLegalTab(tab);
  const entry = LEGAL_DOCUMENTS[safeTab] || LEGAL_DOCUMENTS.privacy;
  return entry[locale] || entry.en;
}
