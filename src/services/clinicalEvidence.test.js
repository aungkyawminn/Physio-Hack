import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLINICAL_REFERENCES,
  EXERCISE_EVIDENCE,
  GAME_EVIDENCE,
  getEvidenceForStage,
  getEvidenceForGame,
  getEvidenceBundleForProtocol,
  getEvidenceBundleForCheckIn,
  getEvidenceBundleForPostDrive,
  getEvidenceLibraryCatalog,
  parseEvidenceRouteFromLocation,
  EVIDENCE_REGION_IDS,
  isValidReferenceUrl,
} from './clinicalEvidence.js';
import { buildStaticEvidenceHtml } from './legalStaticHtml.js';
import { EXERCISE_STAGES, PROTOCOLS } from './physioEngine.js';
import { STIFFNESS_CHECKINS } from './explainerTimeline.js';
import { getPlayableGames } from './gameRoomRegistry.js';
import { MESSAGES } from './i18n.js';

function assertRecordIntegrity(record, label) {
  assert.ok(record, `${label} must resolve to an evidence record`);
  assert.equal(typeof record.therapyBasisKey, 'string');
  assert.equal(typeof record.targetAreaKey, 'string');
  assert.equal(typeof record.shortBenefitKey, 'string');
  assert.equal(typeof record.summaryKey, 'string');
  assert.equal(typeof record.safetyKey, 'string');
  assert.equal(record.benefitKeys.length, 3, `${label} must have exactly 3 scannable benefits`);
  assert.ok(record.references.length >= 2, `${label} must include at least 2 verified external references`);

  const keysToVerify = [
    record.titleKey,
    record.therapyBasisKey,
    record.targetAreaKey,
    record.shortBenefitKey,
    record.summaryKey,
    record.safetyKey,
    ...record.benefitKeys,
  ];
  for (const key of keysToVerify) {
    assert.ok(MESSAGES.en[key], `Missing EN translation for ${key} (${label})`);
    assert.ok(MESSAGES.my[key], `Missing MY translation for ${key} (${label})`);
  }

  for (const refItem of record.references) {
    assert.ok(
      isValidReferenceUrl(refItem.url),
      `Reference URL must be https on trusted clinical domain: ${refItem.url}`
    );
    assert.ok(MESSAGES.en[refItem.evidenceLabelKey], `Missing EN source label ${refItem.evidenceLabelKey}`);
    assert.ok(MESSAGES.my[refItem.evidenceLabelKey], `Missing MY source label ${refItem.evidenceLabelKey}`);
  }
}

test('Every CLINICAL_REFERENCES entry uses a verified HTTPS URL on a trusted medical domain', () => {
  const refs = Object.values(CLINICAL_REFERENCES);
  assert.ok(refs.length >= 15);
  for (const r of refs) {
    assert.ok(isValidReferenceUrl(r.url), `Invalid reference URL: ${r.url}`);
    assert.ok(r.title && r.title.length > 8);
    assert.ok(r.authorsOrOrg && r.authorsOrOrg.length > 2);
  }
  assert.equal(isValidReferenceUrl('http://pubmed.ncbi.nlm.nih.gov/21177034/'), false);
  assert.equal(isValidReferenceUrl('https://random-blog.example.com/stretch'), false);
});

test('100% of EXERCISE_STAGES have complete clinical evidence, mixed sources, and EN/MY copy', () => {
  for (const stage of EXERCISE_STAGES) {
    assert.ok(EXERCISE_EVIDENCE[stage.id], `Missing EXERCISE_EVIDENCE for stage ${stage.id}`);
    const rec = getEvidenceForStage(stage.id);
    assertRecordIntegrity(rec, `stage:${stage.id}`);
    const hasPubmed = rec.references.some((r) => r.sourceType === 'pubmed');
    const hasGuide = rec.references.some((r) => r.sourceType === 'clinical-guide');
    assert.ok(hasPubmed, `Stage ${stage.id} should include at least one PubMed study`);
    assert.ok(hasGuide, `Stage ${stage.id} should include at least one clinical guide`);
  }
});

test('100% of playable GAME_ROOM_CATALOG games have complete clinical evidence and EN/MY copy', () => {
  const playable = getPlayableGames();
  assert.ok(playable.length >= 6);
  for (const game of playable) {
    assert.ok(GAME_EVIDENCE[game.id], `Missing GAME_EVIDENCE for game ${game.id}`);
    const rec = getEvidenceForGame(game.id);
    assertRecordIntegrity(rec, `game:${game.id}`);
    const hasPubmed = rec.references.some((r) => r.sourceType === 'pubmed');
    const hasGuide = rec.references.some((r) => r.sourceType === 'clinical-guide');
    assert.ok(hasPubmed, `Game ${game.id} should include at least one PubMed study`);
    assert.ok(hasGuide, `Game ${game.id} should include at least one clinical guide`);
  }
});

test('100% of STIFFNESS_CHECKINS (including Tight Shoulders) and PROTOCOLS resolve valid bundles', () => {
  for (const checkIn of STIFFNESS_CHECKINS) {
    const bundle = getEvidenceBundleForCheckIn(checkIn.id);
    assert.equal(bundle.initialId, checkIn.initialStageId);
    assert.ok(bundle.primary && bundle.primary.id === checkIn.initialStageId);
    assert.ok(bundle.items.length >= 3, `Check-in ${checkIn.id} should expose full routine stage tabs`);
  }

  for (const protocolId of Object.keys(PROTOCOLS)) {
    const bundle = getEvidenceBundleForProtocol(protocolId);
    assert.ok(bundle.items.length >= 3, `Protocol ${protocolId} must resolve unique evidence tabs`);
    const ids = bundle.items.map((item) => item.id);
    assert.equal(new Set(ids).size, ids.length, `Protocol ${protocolId} tabs must be deduplicated`);
  }

  const postDrive = getEvidenceBundleForPostDrive();
  assert.equal(postDrive.items.length, 3);
  assert.equal(postDrive.initialId, 'shrug-drop');
});

test('getEvidenceLibraryCatalog exposes all exercises, games, valid regions, and sorted verified references', () => {
  const catalog = getEvidenceLibraryCatalog();
  assert.equal(catalog.counts.exercises, Object.keys(EXERCISE_EVIDENCE).length);
  assert.equal(catalog.counts.games, Object.keys(GAME_EVIDENCE).length);
  assert.equal(catalog.counts.totalItems, catalog.counts.exercises + catalog.counts.games);
  assert.equal(catalog.counts.totalReferences, Object.keys(CLINICAL_REFERENCES).length);
  assert.equal(catalog.pubmedReferences.length + catalog.guideReferences.length, catalog.counts.totalReferences);

  for (const item of catalog.allItems) {
    assert.ok(EVIDENCE_REGION_IDS.includes(item.region), `Unexpected region "${item.region}" for ${item.id}`);
    assert.notEqual(item.region, 'all');
  }

  for (let i = 1; i < catalog.pubmedReferences.length; i += 1) {
    assert.ok(
      (catalog.pubmedReferences[i - 1].year || 0) >= (catalog.pubmedReferences[i].year || 0),
      'PubMed references should be sorted newest-first'
    );
  }
});

test('parseEvidenceRouteFromLocation recognizes /evidence aliases and optional item deep links', () => {
  assert.deepEqual(parseEvidenceRouteFromLocation({ pathname: '/evidence', search: '', hash: '' }), {
    isEvidence: true,
    itemId: '',
  });
  assert.deepEqual(parseEvidenceRouteFromLocation({ pathname: '/science/', search: '?item=cervical-tuck', hash: '' }), {
    isEvidence: true,
    itemId: 'cervical-tuck',
  });
  assert.deepEqual(parseEvidenceRouteFromLocation({ pathname: '/', search: '?view=evidence', hash: '#item-zen-bamboo-archery' }), {
    isEvidence: true,
    itemId: 'zen-bamboo-archery',
  });
  assert.deepEqual(parseEvidenceRouteFromLocation({ pathname: '/benefits-sources', search: '?item=nonexistent', hash: '' }), {
    isEvidence: true,
    itemId: '',
  });
  assert.equal(parseEvidenceRouteFromLocation({ pathname: '/privacy', search: '', hash: '' }), null);
  assert.equal(parseEvidenceRouteFromLocation({ pathname: '/', search: '', hash: '' }), null);
});

test('buildStaticEvidenceHtml produces indexable /evidence HTML with SEO tags and PubMed citations', () => {
  const stubIndex =
    '<!doctype html><html><head><title>Old</title>' +
    '<meta name="description" content="Old" />' +
    '<meta property="og:title" content="Old" />' +
    '<meta property="og:description" content="Old" />' +
    '<meta name="twitter:title" content="Old" />' +
    '<meta name="twitter:description" content="Old" />' +
    '</head><body><div id="app"></div></body></html>';
  const html = buildStaticEvidenceHtml(stubIndex);
  assert.ok(html.includes('<title>Physio Hack Science &amp; Sources — Clinical Desk Evidence</title>'));
  assert.ok(html.includes('data-static-evidence="true"'));
  assert.ok(html.includes('https://pubmed.ncbi.nlm.nih.gov/21177034/'));
  assert.ok(html.includes('Clinical Benefits &amp; Verified Sources'));
});

