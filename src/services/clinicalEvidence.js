/**
 * Physio Hack — Centralized Clinical Evidence, Physiotherapy Basis & Verified Reference Registry
 * Pure JavaScript (zero DOM/Vue coupling) for deterministic unit testing and 100% feature coverage.
 *
 * Every external URL in CLINICAL_REFERENCES points to a verified PubMed record or official clinical guide.
 */
import { PROTOCOLS } from './physioEngine.js';
import { STIFFNESS_CHECKINS } from './explainerTimeline.js';

export const TRUSTED_REFERENCE_DOMAINS = Object.freeze([
  'pubmed.ncbi.nlm.nih.gov',
  'www.nhs.uk',
  'www.aao.org',
  'www.choosept.com',
  'www.orthoinfo.org',
  'www.mayoclinic.org',
]);

export const CLINICAL_REFERENCES = Object.freeze({
  andersen2011: Object.freeze({
    id: 'andersen2011',
    title: 'Effectiveness of small daily amounts of progressive resistance training for frequent neck/shoulder pain',
    authorsOrOrg: 'Andersen et al. · PAIN',
    year: 2011,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.rct',
    url: 'https://pubmed.ncbi.nlm.nih.gov/21177034/',
  }),
  chen2018: Object.freeze({
    id: 'chen2018',
    title: 'Workplace-Based Interventions for Neck Pain in Office Workers: Systematic Review and Meta-Analysis',
    authorsOrOrg: 'Chen et al. · Physical Therapy',
    year: 2018,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.metaAnalysis',
    url: 'https://pubmed.ncbi.nlm.nih.gov/29088401/',
  }),
  schory2016: Object.freeze({
    id: 'schory2016',
    title: 'A systematic review of the exercises that produce optimal muscle ratios of the scapular stabilizers',
    authorsOrOrg: 'Schory et al. · Int J Sports Phys Ther',
    year: 2016,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.systematicReview',
    url: 'https://pubmed.ncbi.nlm.nih.gov/27274418/',
  }),
  carrasco2026: Object.freeze({
    id: 'carrasco2026',
    title: 'Impact of therapeutic exercise on craniovertebral angle in forward head posture: systematic review and meta-analysis',
    authorsOrOrg: 'Carrasco-Uribarren et al. · J Manual & Manipulative Therapy',
    year: 2026,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.metaAnalysis',
    url: 'https://pubmed.ncbi.nlm.nih.gov/42281352/',
  }),
  heneghan2020: Object.freeze({
    id: 'heneghan2020',
    title: 'Clinical reasoning framework for thoracic spine exercise prescription: systematic review',
    authorsOrOrg: 'Heneghan et al. · BMJ Open Sport & Exercise Medicine',
    year: 2020,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.systematicReview',
    url: 'https://pubmed.ncbi.nlm.nih.gov/32341799/',
  }),
  laborde2022: Object.freeze({
    id: 'laborde2022',
    title: 'Effects of voluntary slow breathing on heart rate and heart rate variability: systematic review and meta-analysis',
    authorsOrOrg: 'Laborde et al. · Neuroscience & Biobehavioral Reviews',
    year: 2022,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.metaAnalysis',
    url: 'https://pubmed.ncbi.nlm.nih.gov/35623448/',
  }),
  russo2017: Object.freeze({
    id: 'russo2017',
    title: 'The physiological effects of slow breathing in the healthy human',
    authorsOrOrg: 'Russo et al. · Breathe',
    year: 2017,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.clinicalReview',
    url: 'https://pubmed.ncbi.nlm.nih.gov/29209423/',
  }),
  horng2011: Object.freeze({
    id: 'horng2011',
    title: 'The comparative effectiveness of tendon and nerve gliding exercises in patients with carpal tunnel syndrome',
    authorsOrOrg: 'Horng et al. · Arch Phys Med Rehabil',
    year: 2011,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.rct',
    url: 'https://pubmed.ncbi.nlm.nih.gov/21494120/',
  }),
  abdolrazaghi2023: Object.freeze({
    id: 'abdolrazaghi2023',
    title: 'Effectiveness of Tendon and Nerve Gliding Exercises in Mild Idiopathic Carpal Tunnel Syndrome',
    authorsOrOrg: 'Abdolrazaghi et al. · PubMed Clinical Trial',
    year: 2023,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.rct',
    url: 'https://pubmed.ncbi.nlm.nih.gov/33855879/',
  }),
  kim2021: Object.freeze({
    id: 'kim2021',
    title: 'Therapeutic benefits of blinking exercises in dry eye disease',
    authorsOrOrg: 'Kim et al. · Contact Lens & Anterior Eye',
    year: 2021,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.clinicalTrial',
    url: 'https://pubmed.ncbi.nlm.nih.gov/32409236/',
  }),
  talens2023: Object.freeze({
    id: 'talens2023',
    title: 'The effects of breaks on digital eye strain, dry eye and binocular vision: Testing the 20-20-20 rule',
    authorsOrOrg: 'Talens-Estarelles et al. · Contact Lens & Anterior Eye',
    year: 2023,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.clinicalTrial',
    url: 'https://pubmed.ncbi.nlm.nih.gov/35963776/',
  }),
  sheppard2018: Object.freeze({
    id: 'sheppard2018',
    title: 'Digital eye strain: prevalence, measurement and amelioration',
    authorsOrOrg: 'Sheppard & Wolffsohn · BMJ Open Ophthalmology',
    year: 2018,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.clinicalReview',
    url: 'https://pubmed.ncbi.nlm.nih.gov/29963645/',
  }),
  treleaven2005: Object.freeze({
    id: 'treleaven2005',
    title: 'Smooth pursuit neck torsion test and cervico-ocular motor control',
    authorsOrOrg: 'Treleaven et al. · Manual Therapy',
    year: 2005,
    sourceType: 'pubmed',
    evidenceLabelKey: 'evidence.source.clinicalStudy',
    url: 'https://pubmed.ncbi.nlm.nih.gov/16024477/',
  }),
  nhsFlexibility: Object.freeze({
    id: 'nhsFlexibility',
    title: 'Flexibility Exercises & Daily Mobility Guide',
    authorsOrOrg: 'NHS Live Well',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.nhs.uk/live-well/exercise/flexibility-exercises/',
  }),
  nhsBreathing: Object.freeze({
    id: 'nhsBreathing',
    title: 'Breathing Exercises for Stress',
    authorsOrOrg: 'NHS Mental Health Self-Help',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/',
  }),
  aaoComputerUsage: Object.freeze({
    id: 'aaoComputerUsage',
    title: 'Computers, Digital Devices and Eye Strain (20-20-20 & Blink Guidance)',
    authorsOrOrg: 'American Academy of Ophthalmology (AAO)',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.aao.org/eye-health/tips-prevention/computer-usage',
  }),
  chooseptNeck: Object.freeze({
    id: 'chooseptNeck',
    title: 'Physical Therapy Guide to Neck Pain',
    authorsOrOrg: 'APTA ChoosePT',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.choosept.com/symptomsconditions/neck-pain',
  }),
  chooseptCarpal: Object.freeze({
    id: 'chooseptCarpal',
    title: 'Physical Therapy Guide to Carpal Tunnel Syndrome',
    authorsOrOrg: 'APTA ChoosePT',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.choosept.com/symptomsconditions/carpal-tunnel-syndrome',
  }),
  chooseptErgonomics: Object.freeze({
    id: 'chooseptErgonomics',
    title: 'Workplace Wellness and Office Ergonomics',
    authorsOrOrg: 'APTA ChoosePT',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.choosept.com/healthtips/workplace-wellness-and-office-ergonomics',
  }),
  aaosShoulder: Object.freeze({
    id: 'aaosShoulder',
    title: 'Rotator Cuff and Shoulder Conditioning Program',
    authorsOrOrg: 'AAOS OrthoInfo',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.orthoinfo.org/en/recovery/rotator-cuff-and-shoulder-conditioning-program/',
  }),
  aaosSpine: Object.freeze({
    id: 'aaosSpine',
    title: 'Spine Conditioning Program',
    authorsOrOrg: 'AAOS OrthoInfo',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.orthoinfo.org/en/recovery/spine-conditioning-program/',
  }),
  aaosCarpal: Object.freeze({
    id: 'aaosCarpal',
    title: 'Carpal Tunnel Syndrome: Therapeutic Exercise Program',
    authorsOrOrg: 'AAOS OrthoInfo',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.orthoinfo.org/en/diseases--conditions/carpal-tunnel-syndrome-therapeutic-exercises/',
  }),
  mayoErgonomics: Object.freeze({
    id: 'mayoErgonomics',
    title: 'Office Ergonomics: Your How-To Guide',
    authorsOrOrg: 'Mayo Clinic',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.mayoclinic.org/healthy-lifestyle/adult-health/in-depth/office-ergonomics/art-20046169',
  }),
  mayoCarpal: Object.freeze({
    id: 'mayoCarpal',
    title: 'Carpal Tunnel Exercises & Wrist Gliding Guidance',
    authorsOrOrg: 'Mayo Clinic',
    year: null,
    sourceType: 'clinical-guide',
    evidenceLabelKey: 'evidence.source.clinicalGuide',
    url: 'https://www.mayoclinic.org/diseases-conditions/carpal-tunnel-syndrome/expert-answers/carpal-tunnel-exercises/faq-20058125',
  }),
});

function buildRecord({
  id,
  entityType,
  titleKey,
  prefix,
  referenceIds,
}) {
  return Object.freeze({
    id,
    entityType,
    titleKey,
    therapyBasisKey: `${prefix}.basis`,
    targetAreaKey: `${prefix}.target`,
    shortBenefitKey: `${prefix}.shortBenefit`,
    summaryKey: `${prefix}.summary`,
    benefitKeys: Object.freeze([
      `${prefix}.b1`,
      `${prefix}.b2`,
      `${prefix}.b3`,
    ]),
    safetyKey: `${prefix}.safety`,
    references: Object.freeze(
      referenceIds
        .map((refId) => CLINICAL_REFERENCES[refId])
        .filter(Boolean)
    ),
  });
}

export const EXERCISE_EVIDENCE = Object.freeze({
  'shrug-drop': buildRecord({
    id: 'shrug-drop',
    entityType: 'exercise',
    titleKey: 'exercise.shrug-drop.title',
    prefix: 'evidence.stage.shrug-drop',
    referenceIds: ['andersen2011', 'chen2018', 'nhsFlexibility'],
  }),
  'scapular-w': buildRecord({
    id: 'scapular-w',
    entityType: 'exercise',
    titleKey: 'exercise.scapular-w.title',
    prefix: 'evidence.stage.scapular-w',
    referenceIds: ['schory2016', 'chen2018', 'aaosShoulder'],
  }),
  'cervical-tuck': buildRecord({
    id: 'cervical-tuck',
    entityType: 'exercise',
    titleKey: 'exercise.cervical-tuck.title',
    prefix: 'evidence.stage.cervical-tuck',
    referenceIds: ['carrasco2026', 'chooseptNeck', 'aaosSpine'],
  }),
  'thoracic-rotation': buildRecord({
    id: 'thoracic-rotation',
    entityType: 'exercise',
    titleKey: 'exercise.thoracic-rotation.title',
    prefix: 'evidence.stage.thoracic-rotation',
    referenceIds: ['heneghan2020', 'mayoErgonomics', 'chooseptErgonomics'],
  }),
  'vagal-breath': buildRecord({
    id: 'vagal-breath',
    entityType: 'exercise',
    titleKey: 'exercise.vagal-breath.title',
    prefix: 'evidence.stage.vagal-breath',
    referenceIds: ['laborde2022', 'russo2017', 'nhsBreathing'],
  }),
  'finger-bloom': buildRecord({
    id: 'finger-bloom',
    entityType: 'exercise',
    titleKey: 'exercise.finger-bloom.title',
    prefix: 'evidence.stage.finger-bloom',
    referenceIds: ['horng2011', 'aaosCarpal', 'chooseptCarpal'],
  }),
  'wrist-tendon-glide': buildRecord({
    id: 'wrist-tendon-glide',
    entityType: 'exercise',
    titleKey: 'exercise.wrist-tendon-glide.title',
    prefix: 'evidence.stage.wrist-tendon-glide',
    referenceIds: ['abdolrazaghi2023', 'mayoCarpal', 'chooseptCarpal'],
  }),
  'eye-slow-blink': buildRecord({
    id: 'eye-slow-blink',
    entityType: 'exercise',
    titleKey: 'exercise.eye-slow-blink.title',
    prefix: 'evidence.stage.eye-slow-blink',
    referenceIds: ['kim2021', 'sheppard2018', 'aaoComputerUsage'],
  }),
  'eye-smooth-pursuit': buildRecord({
    id: 'eye-smooth-pursuit',
    entityType: 'exercise',
    titleKey: 'exercise.eye-smooth-pursuit.title',
    prefix: 'evidence.stage.eye-smooth-pursuit',
    referenceIds: ['treleaven2005', 'sheppard2018', 'aaoComputerUsage'],
  }),
  'eye-near-far': buildRecord({
    id: 'eye-near-far',
    entityType: 'exercise',
    titleKey: 'exercise.eye-near-far.title',
    prefix: 'evidence.stage.eye-near-far',
    referenceIds: ['talens2023', 'sheppard2018', 'aaoComputerUsage'],
  }),
  'eye-horizon-rest': buildRecord({
    id: 'eye-horizon-rest',
    entityType: 'exercise',
    titleKey: 'exercise.eye-horizon-rest.title',
    prefix: 'evidence.stage.eye-horizon-rest',
    referenceIds: ['talens2023', 'kim2021', 'aaoComputerUsage'],
  }),
});

export const GAME_EVIDENCE = Object.freeze({
  'firefly-catch-bloom': buildRecord({
    id: 'firefly-catch-bloom',
    entityType: 'game',
    titleKey: 'gameroom.game.firefly.title',
    prefix: 'evidence.game.firefly-catch-bloom',
    referenceIds: ['horng2011', 'aaosCarpal', 'mayoCarpal'],
  }),
  'finger-piano-ripple': buildRecord({
    id: 'finger-piano-ripple',
    entityType: 'game',
    titleKey: 'gameroom.game.pianoRipple.title',
    prefix: 'evidence.game.finger-piano-ripple',
    referenceIds: ['horng2011', 'aaosCarpal', 'chooseptCarpal'],
  }),
  'koi-pond-glide': buildRecord({
    id: 'koi-pond-glide',
    entityType: 'game',
    titleKey: 'gameroom.game.koiGlide.title',
    prefix: 'evidence.game.koi-pond-glide',
    referenceIds: ['abdolrazaghi2023', 'mayoCarpal', 'chooseptErgonomics'],
  }),
  'zen-paddle-rally': buildRecord({
    id: 'zen-paddle-rally',
    entityType: 'game',
    titleKey: 'gameroom.game.pingPong.title',
    prefix: 'evidence.game.zen-paddle-rally',
    referenceIds: ['andersen2011', 'mayoErgonomics', 'aaosCarpal'],
  }),
  'sunset-coast-cruise': buildRecord({
    id: 'sunset-coast-cruise',
    entityType: 'game',
    titleKey: 'gameroom.game.coastalDrive.title',
    prefix: 'evidence.game.sunset-coast-cruise',
    referenceIds: ['schory2016', 'chen2018', 'aaosShoulder'],
  }),
  'horizon-lantern-gaze': buildRecord({
    id: 'horizon-lantern-gaze',
    entityType: 'game',
    titleKey: 'gameroom.game.horizonGaze.title',
    prefix: 'evidence.game.horizon-lantern-gaze',
    referenceIds: ['kim2021', 'talens2023', 'treleaven2005', 'aaoComputerUsage'],
  }),
  'zen-bamboo-archery': buildRecord({
    id: 'zen-bamboo-archery',
    entityType: 'game',
    titleKey: 'gameroom.game.bambooArchery.title',
    prefix: 'evidence.game.zen-bamboo-archery',
    referenceIds: ['schory2016', 'andersen2011', 'chen2018', 'aaosShoulder'],
  }),
});

export function getEvidenceForStage(stageId) {
  return EXERCISE_EVIDENCE[stageId] || EXERCISE_EVIDENCE['shrug-drop'];
}

export function getEvidenceForGame(gameId) {
  return GAME_EVIDENCE[gameId] || GAME_EVIDENCE['firefly-catch-bloom'];
}

function uniqueStageIds(stageIds = []) {
  const seen = new Set();
  const out = [];
  for (let i = 0; i < stageIds.length; i += 1) {
    const id = stageIds[i];
    if (id && EXERCISE_EVIDENCE[id] && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/**
 * Resolve a clinical protocol into an ordered bundle of unique stage evidence records.
 */
export function getEvidenceBundleForProtocol(protocolId = 'daily-desk-relief', initialStageId = null) {
  const protocol = PROTOCOLS[protocolId] || PROTOCOLS['daily-desk-relief'];
  const stageIds = uniqueStageIds(protocol.stageIds || []);
  const items = stageIds.map((id) => getEvidenceForStage(id));
  const preferredId = initialStageId && stageIds.includes(initialStageId)
    ? initialStageId
    : stageIds[0] || 'shrug-drop';

  return {
    contextTitleKey: `protocol.${protocol.id}.name`,
    initialId: preferredId,
    items,
  };
}

/**
 * Resolve a Title Screen Stiffness Check-In (e.g. 'shoulders' -> Tight Shoulders)
 * into its primary clinical evidence record plus full routine stage tabs.
 */
export function getEvidenceBundleForCheckIn(checkInId = 'shoulders', equippedProtocolId = 'daily-desk-relief') {
  const checkIn = STIFFNESS_CHECKINS.find((c) => c.id === checkInId) || STIFFNESS_CHECKINS[0];
  const protocolId = checkIn.protocolId || equippedProtocolId || 'daily-desk-relief';
  const protocol = PROTOCOLS[protocolId] || PROTOCOLS['daily-desk-relief'];
  const baseIds = uniqueStageIds([checkIn.initialStageId, ...(protocol.stageIds || [])]);
  const items = baseIds.map((id) => getEvidenceForStage(id));

  return {
    checkInId: checkIn.id,
    contextTitleKey: checkIn.labelKey,
    initialId: checkIn.initialStageId,
    primary: getEvidenceForStage(checkIn.initialStageId),
    items,
  };
}

/**
 * Resolve the 30-second Post-Drive Shoulder Mobility Cooldown steps into their matching clinical stages.
 */
export function getEvidenceBundleForPostDrive() {
  const ids = ['shrug-drop', 'scapular-w', 'wrist-tendon-glide'];
  return {
    contextTitleKey: 'gameroom.postDrive.title',
    initialId: 'shrug-drop',
    items: ids.map((id) => getEvidenceForStage(id)),
  };
}

export const EVIDENCE_REGION_IDS = Object.freeze([
  'all',
  'neck-shoulders',
  'hands-wrists',
  'eyes',
  'breathing',
]);

const EVIDENCE_ITEM_REGION_MAP = Object.freeze({
  'shrug-drop': 'neck-shoulders',
  'scapular-w': 'neck-shoulders',
  'cervical-tuck': 'neck-shoulders',
  'thoracic-rotation': 'neck-shoulders',
  'vagal-breath': 'breathing',
  'finger-bloom': 'hands-wrists',
  'wrist-tendon-glide': 'hands-wrists',
  'eye-slow-blink': 'eyes',
  'eye-smooth-pursuit': 'eyes',
  'eye-near-far': 'eyes',
  'eye-horizon-rest': 'eyes',
  'firefly-catch-bloom': 'hands-wrists',
  'finger-piano-ripple': 'hands-wrists',
  'koi-pond-glide': 'hands-wrists',
  'zen-paddle-rally': 'hands-wrists',
  'sunset-coast-cruise': 'neck-shoulders',
  'horizon-lantern-gaze': 'eyes',
  'zen-bamboo-archery': 'neck-shoulders',
});

export function getRegionForEvidenceId(id) {
  return EVIDENCE_ITEM_REGION_MAP[id] || 'neck-shoulders';
}

/**
 * Full deduplicated library of all guided exercises, recovery games, and verified clinical references
 * powering the public /evidence ("Benefits & Sources") page and static HTML generator.
 */
export function getEvidenceLibraryCatalog() {
  const exercises = Object.values(EXERCISE_EVIDENCE).map((item) => ({
    ...item,
    region: getRegionForEvidenceId(item.id),
  }));
  const games = Object.values(GAME_EVIDENCE).map((item) => ({
    ...item,
    region: getRegionForEvidenceId(item.id),
  }));
  const allItems = [...exercises, ...games];

  const allRefs = Object.values(CLINICAL_REFERENCES);
  const pubmedReferences = allRefs
    .filter((r) => r.sourceType === 'pubmed')
    .sort((a, b) => (b.year || 0) - (a.year || 0));
  const guideReferences = allRefs.filter((r) => r.sourceType !== 'pubmed');

  return {
    exercises,
    games,
    allItems,
    pubmedReferences,
    guideReferences,
    allReferences: [...pubmedReferences, ...guideReferences],
    counts: {
      exercises: exercises.length,
      games: games.length,
      totalItems: allItems.length,
      pubmed: pubmedReferences.length,
      guides: guideReferences.length,
      totalReferences: allRefs.length,
    },
  };
}

/**
 * Recognizes direct /evidence, /science, or /benefits-sources URLs (plus ?view=evidence)
 * and extracts an optional focus item ID from ?item=... or #item-...
 */
export function parseEvidenceRouteFromLocation(locationLike) {
  if (!locationLike) return null;
  const pathname = String(locationLike.pathname || '').replace(/\/+$/, '').toLowerCase();
  let matched =
    pathname === '/evidence' ||
    pathname === '/science' ||
    pathname === '/benefits-sources';

  let itemId = '';
  try {
    const params = new URLSearchParams(String(locationLike.search || ''));
    const viewParam = String(params.get('view') || '').trim().toLowerCase();
    if (!matched && (viewParam === 'evidence' || viewParam === 'science')) {
      matched = true;
    }
    const qItem = String(params.get('item') || '').trim();
    if (qItem && (EXERCISE_EVIDENCE[qItem] || GAME_EVIDENCE[qItem])) {
      itemId = qItem;
    }
  } catch {
    // Ignore malformed query strings
  }

  if (!matched) return null;

  if (!itemId && typeof locationLike.hash === 'string') {
    const rawHash = locationLike.hash.replace(/^#/, '').replace(/^item-/, '').trim();
    if (rawHash && (EXERCISE_EVIDENCE[rawHash] || GAME_EVIDENCE[rawHash])) {
      itemId = rawHash;
    }
  }

  return { isEvidence: true, itemId };
}

/**
 * Pure URL safety validator used in unit tests and defensive rendering.
 */
export function isValidReferenceUrl(url) {
  if (typeof url !== 'string' || !url.startsWith('https://')) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && TRUSTED_REFERENCE_DOMAINS.includes(parsed.hostname);
  } catch {
    return false;
  }
}
