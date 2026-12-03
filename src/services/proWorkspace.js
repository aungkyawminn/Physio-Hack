/**
 * Physio Hack — Pro Workspace Domain Engine
 * Pure JavaScript (zero DOM/Vue dependencies) for deterministic unit testing:
 * 1. 60-Second Webcam Workstation Ergonomic Audit (0-100 deterministic 4-axis score)
 * 2. Multi-Desk Calibration Profiles (max 5 named baselines)
 * 3. Pro Eye Guardian Screen-Distance Creep Detection
 * 4. Personal Hour-of-Day Strain Heatmap & Stiffness-to-Break Correlation
 * 5. 7-Day Targeted Clinical Recovery Tracks
 * 6. Strict Firestore Payload Sanitization matching firebase-blueprint.json & firestore.rules
 */

import { evaluateCameraFraming } from './postureGuardian.js';
import { buildNeutralBaseline, toLocalDateKey } from './physioEngine.js';

export const MAX_DESK_PROFILES = 5;

export const DESK_PROFILE_PRESETS = Object.freeze([
  'monitor',
  'laptop',
  'standing',
  'custom',
]);

export const WORKSTATION_AUDIT_RECOMMENDATIONS = Object.freeze([
  'raise_screen',
  'lower_screen',
  'move_back',
  'move_closer',
  'center_monitor',
  'level_armrests',
  'optimal_setup',
]);

export const CLINICAL_RECOVERY_TRACKS = Object.freeze([
  {
    id: 'tech-neck-7d',
    focusZone: 'neck',
    primaryProtocolId: 'tech-neck-reset',
    matchingProtocols: ['tech-neck-reset', 'daily-desk-relief', 'eye-neck-reset', 'zen-bamboo-archery'],
    dailyMinutes: 3,
    evidenceStageId: 'cervical-tuck',
    days: [
      { day: 1, protocolId: 'tech-neck-reset', stageId: 'cervical-tuck', focusKey: 'tracks.dayFocus.baselineNeck' },
      { day: 2, protocolId: 'daily-desk-relief', stageId: 'scapular-w', focusKey: 'tracks.dayFocus.scapularOpen' },
      { day: 3, protocolId: 'tech-neck-reset', stageId: 'cervical-tuck', focusKey: 'tracks.dayFocus.deepFlexor' },
      { day: 4, protocolId: 'daily-desk-relief', stageId: 'shrug-drop', focusKey: 'tracks.dayFocus.trapMelt' },
      { day: 5, protocolId: 'tech-neck-reset', stageId: 'cervical-tuck', focusKey: 'tracks.dayFocus.cervicalEndurance' },
      { day: 6, protocolId: 'daily-desk-relief', stageId: 'thoracic-rotation', focusKey: 'tracks.dayFocus.thoracicMobility' },
      { day: 7, protocolId: 'tech-neck-reset', stageId: 'cervical-tuck', focusKey: 'tracks.dayFocus.recheckNeck' },
    ],
  },
  {
    id: 'coder-wrist-7d',
    focusZone: 'wrists',
    primaryProtocolId: 'hand-finger-relief',
    matchingProtocols: ['hand-finger-relief', 'gamer-wrist-recovery', 'daily-desk-relief'],
    dailyMinutes: 3,
    evidenceStageId: 'wrist-tendon-glide',
    days: [
      { day: 1, protocolId: 'hand-finger-relief', stageId: 'finger-bloom', focusKey: 'tracks.dayFocus.baselineWrist' },
      { day: 2, protocolId: 'hand-finger-relief', stageId: 'wrist-tendon-glide', focusKey: 'tracks.dayFocus.medianGlide' },
      { day: 3, protocolId: 'gamer-wrist-recovery', stageId: 'finger-bloom', focusKey: 'tracks.dayFocus.flexorRelease' },
      { day: 4, protocolId: 'daily-desk-relief', stageId: 'shrug-drop', focusKey: 'tracks.dayFocus.shoulderUnload' },
      { day: 5, protocolId: 'hand-finger-relief', stageId: 'wrist-tendon-glide', focusKey: 'tracks.dayFocus.carpalFlow' },
      { day: 6, protocolId: 'gamer-wrist-recovery', stageId: 'finger-bloom', focusKey: 'tracks.dayFocus.enduranceHands' },
      { day: 7, protocolId: 'hand-finger-relief', stageId: 'wrist-tendon-glide', focusKey: 'tracks.dayFocus.recheckWrist' },
    ],
  },
  {
    id: 'eye-screen-7d',
    focusZone: 'eyes',
    primaryProtocolId: 'digital-eye-reset',
    matchingProtocols: ['digital-eye-reset', 'eye-neck-reset', 'horizon-lantern-gaze'],
    dailyMinutes: 2,
    evidenceStageId: 'eye-horizon-gaze',
    days: [
      { day: 1, protocolId: 'digital-eye-reset', stageId: 'eye-slow-blink', focusKey: 'tracks.dayFocus.baselineEyes' },
      { day: 2, protocolId: 'digital-eye-reset', stageId: 'eye-horizon-gaze', focusKey: 'tracks.dayFocus.ciliaryRelax' },
      { day: 3, protocolId: 'eye-neck-reset', stageId: 'cervical-tuck', focusKey: 'tracks.dayFocus.eyeNeckPair' },
      { day: 4, protocolId: 'digital-eye-reset', stageId: 'eye-palming-rest', focusKey: 'tracks.dayFocus.darknessReset' },
      { day: 5, protocolId: 'digital-eye-reset', stageId: 'eye-slow-blink', focusKey: 'tracks.dayFocus.tearFilmCadence' },
      { day: 6, protocolId: 'eye-neck-reset', stageId: 'shrug-drop', focusKey: 'tracks.dayFocus.eveningDecompress' },
      { day: 7, protocolId: 'digital-eye-reset', stageId: 'eye-horizon-gaze', focusKey: 'tracks.dayFocus.recheckEyes' },
    ],
  },
]);

export const VALID_TRACK_IDS = Object.freeze(CLINICAL_RECOVERY_TRACKS.map((t) => t.id));

const SAFE_ID_RE = /^[a-zA-Z0-9_-]+$/;

function clamp(val, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.max(min, Math.min(max, num));
}

function round1(val) {
  return Math.round((Number(val) || 0) * 10) / 10;
}

function round4(val) {
  return Math.round((Number(val) || 0) * 10000) / 10000;
}

export function sanitizeDeskProfileId(rawId) {
  const cleaned = String(rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 64);
  if (cleaned && SAFE_ID_RE.test(cleaned)) return cleaned;
  return `desk_${Date.now()}`;
}

export function sanitizeBaselineForProfile(baseline = null) {
  const fallback = buildNeutralBaseline([]);
  const b = baseline && typeof baseline === 'object' ? baseline : fallback;
  return {
    shoulderMidX: round4(clamp(b.shoulderMidX ?? fallback.shoulderMidX, 0.05, 0.95)),
    shoulderMidY: round4(clamp(b.shoulderMidY ?? fallback.shoulderMidY, 0.05, 0.95)),
    shoulderWidth: round4(clamp(b.shoulderWidth ?? fallback.shoulderWidth, 0.08, 0.85)),
    earMidY: round4(clamp(b.earMidY ?? fallback.earMidY, 0.05, 0.85)),
    earWidth: round4(clamp(b.earWidth ?? fallback.earWidth, 0.03, 0.5)),
    earShoulderGap: round4(clamp(b.earShoulderGap ?? fallback.earShoulderGap, 0.04, 0.55)),
    eyeMidY: round4(clamp(b.eyeMidY ?? fallback.eyeMidY, 0.05, 0.8)),
    cameraPitchProxy: round4(clamp(b.cameraPitchProxy ?? fallback.cameraPitchProxy, -0.5, 0.5)),
    headOffsetY: round4(clamp(b.headOffsetY ?? fallback.headOffsetY, 0.05, 0.55)),
    headOffsetX: round4(clamp(b.headOffsetX ?? fallback.headOffsetX, -0.4, 0.4)),
    headForwardZ: round4(clamp(b.headForwardZ ?? fallback.headForwardZ, -0.5, 0.5)),
    elbowSpread: round4(clamp(b.elbowSpread ?? fallback.elbowSpread, 0.4, 2.6)),
  };
}

export function createDeskProfile({
  id = '',
  name = 'Main Desk',
  preset = 'monitor',
  baseline = null,
  lastAuditScore = null,
  nowIso = new Date().toISOString(),
} = {}) {
  const safePreset = DESK_PROFILE_PRESETS.includes(preset) ? preset : 'custom';
  const safeName = String(name || 'Main Desk').trim().slice(0, 40) || 'Main Desk';
  const safeScore =
    lastAuditScore === null || lastAuditScore === undefined || lastAuditScore === ''
      ? null
      : Math.round(clamp(lastAuditScore, 0, 100));

  return {
    id: sanitizeDeskProfileId(id || `desk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`),
    name: safeName,
    preset: safePreset,
    baseline: sanitizeBaselineForProfile(baseline),
    lastAuditScore: safeScore,
    updatedAtIso: String(nowIso || new Date().toISOString()).slice(0, 40),
  };
}

export function sanitizeDeskProfiles(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (let i = 0; i < list.length; i += 1) {
    const raw = list[i];
    if (!raw || typeof raw !== 'object') continue;
    const item = createDeskProfile(raw);
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
    if (out.length >= MAX_DESK_PROFILES) break;
  }
  return out;
}

/**
 * Deterministic 4-axis Workstation Ergonomic Audit scorer (0-100 total, 25 points per axis):
 * 1. Eye-Line & Monitor Height (pitch angle & vertical eye-line band)
 * 2. Viewing Distance (arm's-length shoulder width ratio)
 * 3. Monitor Centering (horizontal shoulder alignment)
 * 4. Shoulder & Head Stack Balance (left/right tilt angle + lateral head stack)
 */
export function evaluateWorkstationAuditFrame(metrics, { framingWarning = '' } = {}) {
  const framing = evaluateCameraFraming(metrics, { framingWarning });
  if (framingWarning || !metrics) {
    return {
      valid: false,
      score: 0,
      grade: 'adjust',
      pitchDeg: 0,
      eyeScore: 0,
      distanceScore: 0,
      centerScore: 0,
      balanceScore: 0,
      checks: {
        eyeLine: 'adjust',
        distance: 'adjust',
        centering: 'adjust',
        balance: 'adjust',
      },
      recommendations: ['center_monitor'],
      framing,
    };
  }

  const shoulderWidth = Math.max(0.06, Number(metrics.shoulderWidth) || 0.28);
  const shoulderMidX = Number.isFinite(Number(metrics.shoulderMidX)) ? Number(metrics.shoulderMidX) : 0.5;
  const eyeMidY = Number.isFinite(Number(metrics.eyeMidY))
    ? Number(metrics.eyeMidY)
    : Number.isFinite(Number(metrics.earMidY))
      ? Number(metrics.earMidY) - 0.02
      : 0.34;
  const headOffsetX = Number.isFinite(Number(metrics.headOffsetX)) ? Number(metrics.headOffsetX) : 0;
  const shoulderTiltDiff = Math.max(0, Number(metrics.shoulderTiltDiff) || 0);
  const shoulderTiltDeg = Math.min(
    45,
    Math.round((Math.atan2(shoulderTiltDiff, shoulderWidth) * 180) / Math.PI)
  );
  const pitchDeg = clamp(framing.pitchDeg, -45, 45);

  const recommendations = [];

  // 1. Eye-line & camera pitch (0..25)
  let eyeScore = 25;
  if (framing.status === 'camera-low' || pitchDeg < -10 || eyeMidY < 0.19) {
    eyeScore = Math.max(6, Math.round(25 - Math.abs(pitchDeg) * 0.9));
    recommendations.push('raise_screen');
  } else if (framing.status === 'camera-high' || pitchDeg > 14 || eyeMidY > 0.45) {
    eyeScore = Math.max(8, Math.round(25 - Math.abs(pitchDeg) * 0.8));
    recommendations.push('lower_screen');
  } else if (Math.abs(pitchDeg) > 6) {
    eyeScore = 21;
  }

  // 2. Viewing distance (0..25) — ideal shoulderWidth 0.20..0.44
  let distanceScore = 25;
  if (shoulderWidth > 0.52) {
    distanceScore = Math.max(6, Math.round(25 - (shoulderWidth - 0.44) * 95));
    recommendations.push('move_back');
  } else if (shoulderWidth < 0.16) {
    distanceScore = Math.max(8, Math.round(25 - (0.2 - shoulderWidth) * 140));
    recommendations.push('move_closer');
  } else if (shoulderWidth > 0.46 || shoulderWidth < 0.19) {
    distanceScore = 20;
  }

  // 3. Horizontal monitor centering (0..25)
  const centerDelta = Math.abs(shoulderMidX - 0.5);
  let centerScore = 25;
  if (centerDelta > 0.14) {
    centerScore = Math.max(6, Math.round(25 - (centerDelta - 0.08) * 110));
    recommendations.push('center_monitor');
  } else if (centerDelta > 0.09) {
    centerScore = 21;
  }

  // 4. Shoulder tilt & head stack balance (0..25)
  const headNormOffset = Math.abs(headOffsetX) / shoulderWidth;
  let balanceScore = 25;
  if (shoulderTiltDeg > 6 || headNormOffset > 0.16) {
    balanceScore = Math.max(7, Math.round(25 - shoulderTiltDeg * 1.3 - headNormOffset * 35));
    recommendations.push('level_armrests');
  } else if (shoulderTiltDeg > 3 || headNormOffset > 0.1) {
    balanceScore = 21;
  }

  const score = Math.round(clamp(eyeScore + distanceScore + centerScore + balanceScore, 0, 100));
  const grade = score >= 85 ? 'optimal' : score >= 68 ? 'good' : 'adjust';

  const uniqueRecs = recommendations
    .filter((r, idx, arr) => WORKSTATION_AUDIT_RECOMMENDATIONS.includes(r) && arr.indexOf(r) === idx)
    .slice(0, 6);
  if (uniqueRecs.length === 0) {
    uniqueRecs.push('optimal_setup');
  }

  return {
    valid: true,
    score,
    grade,
    pitchDeg,
    eyeScore,
    distanceScore,
    centerScore,
    balanceScore,
    shoulderTiltDeg,
    checks: {
      eyeLine: eyeScore >= 20 ? 'optimal' : 'adjust',
      distance: distanceScore >= 20 ? 'optimal' : 'adjust',
      centering: centerScore >= 20 ? 'optimal' : 'adjust',
      balance: balanceScore >= 20 ? 'optimal' : 'adjust',
    },
    recommendations: uniqueRecs,
    framing,
  };
}

/**
 * Average multiple live workstation audit frames into a single deterministic audit result.
 */
export function finalizeWorkstationAudit(samples = [], { framingWarning = '', nowIso = new Date().toISOString() } = {}) {
  const validList = (Array.isArray(samples) ? samples : []).filter((m) => m && typeof m === 'object');
  if (validList.length === 0) {
    const empty = evaluateWorkstationAuditFrame(null, { framingWarning: framingWarning || 'missing' });
    return {
      score: empty.score,
      grade: empty.grade,
      pitchDeg: 0,
      eyeScore: 0,
      distanceScore: 0,
      centerScore: 0,
      balanceScore: 0,
      recommendations: ['center_monitor'],
      auditedAtIso: String(nowIso || new Date().toISOString()).slice(0, 40),
    };
  }

  const avgMetrics = buildNeutralBaseline(validList);
  const avgTilt =
    validList.reduce((acc, s) => acc + Math.max(0, Number(s.shoulderTiltDiff) || 0), 0) / validList.length;
  const evaluated = evaluateWorkstationAuditFrame(
    { ...avgMetrics, shoulderTiltDiff: avgTilt },
    { framingWarning }
  );

  return {
    score: evaluated.score,
    grade: evaluated.grade,
    pitchDeg: evaluated.pitchDeg,
    eyeScore: evaluated.eyeScore,
    distanceScore: evaluated.distanceScore,
    centerScore: evaluated.centerScore,
    balanceScore: evaluated.balanceScore,
    recommendations: evaluated.recommendations,
    auditedAtIso: String(nowIso || new Date().toISOString()).slice(0, 40),
  };
}

export function sanitizeWorkstationAudit(audit) {
  if (!audit || typeof audit !== 'object') return null;
  const score = Math.round(clamp(audit.score, 0, 100));
  const grade = ['optimal', 'good', 'adjust'].includes(audit.grade)
    ? audit.grade
    : score >= 85
      ? 'optimal'
      : score >= 68
        ? 'good'
        : 'adjust';
  const recs = Array.isArray(audit.recommendations)
    ? audit.recommendations
        .filter((r) => WORKSTATION_AUDIT_RECOMMENDATIONS.includes(r))
        .filter((r, idx, arr) => arr.indexOf(r) === idx)
        .slice(0, 6)
    : ['optimal_setup'];

  return {
    score,
    grade,
    pitchDeg: Math.round(clamp(audit.pitchDeg, -45, 45)),
    eyeScore: Math.round(clamp(audit.eyeScore, 0, 25)),
    distanceScore: Math.round(clamp(audit.distanceScore, 0, 25)),
    centerScore: Math.round(clamp(audit.centerScore, 0, 25)),
    balanceScore: Math.round(clamp(audit.balanceScore, 0, 25)),
    recommendations: recs.length > 0 ? recs : ['optimal_setup'],
    auditedAtIso: String(audit.auditedAtIso || new Date().toISOString()).slice(0, 40),
  };
}

/**
 * Pro Eye Guardian — Screen-Distance Creep Evaluator.
 * Compares live apparent shoulder width and ear width against the user's calibrated desk baseline
 * to detect gradual leaning toward the monitor before eye convergence fatigue builds.
 */
export function evaluateScreenDistanceCreep(metrics, baseline) {
  if (!metrics || !baseline) {
    return {
      distanceCreepPct: 0,
      status: 'comfortable',
      zoomRatio: 1,
    };
  }

  const baseShoulderW = Math.max(0.1, Number(baseline.shoulderWidth) || 0.28);
  const liveShoulderW = Math.max(0.08, Number(metrics.shoulderWidth) || baseShoulderW);
  const shoulderZoom = (liveShoulderW - baseShoulderW) / baseShoulderW;

  const baseEarW = Math.max(0.04, Number(baseline.earWidth) || 0.096);
  const liveEarW = Math.max(0.03, Number(metrics.earWidth) || baseEarW);
  const earZoom = (liveEarW - baseEarW) / baseEarW;

  // Blend ear zoom (sensitive to head craning toward screen) & shoulder zoom (whole-body leaning in)
  const combinedZoom = Math.max(0, earZoom * 0.58 + shoulderZoom * 0.42);
  const absTooCloseBoost = liveShoulderW > 0.5 ? (liveShoulderW - 0.5) * 180 : 0;
  const distanceCreepPct = Math.round(clamp((combinedZoom / 0.22) * 100 + absTooCloseBoost, 0, 100));

  let status = 'comfortable';
  if (distanceCreepPct >= 58) {
    status = 'too-close';
  } else if (distanceCreepPct >= 28) {
    status = 'creeping';
  }

  return {
    distanceCreepPct,
    status,
    zoomRatio: round1(1 + combinedZoom),
  };
}

/**
 * Build Personal Hour-of-Day Strain Heatmap ("Your Slump Window") from real Posture Guardian episodes.
 * Buckets hours 8..20 (8a to 8p) and supports filtering by zone ('all' | 'shoulders' | 'neck' | 'lean' | 'distance').
 */
export function buildPersonalStrainHeatmap(episodes = [], { zoneFilter = 'all' } = {}) {
  const HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  const buckets = HOURS.map((hour) => ({
    hour,
    label: hour === 12 ? '12p' : hour > 12 ? `${hour - 12}p` : `${hour}a`,
    total: 0,
    shoulders: 0,
    neck: 0,
    lean: 0,
    distance: 0,
    avgPeakPct: 0,
    _peakSum: 0,
  }));
  const byHour = {};
  buckets.forEach((b) => {
    byHour[b.hour] = b;
  });

  const zoneTotals = { shoulders: 0, neck: 0, lean: 0, distance: 0 };
  const list = Array.isArray(episodes) ? episodes : [];
  let totalMatched = 0;

  for (let i = 0; i < list.length; i += 1) {
    const ep = list[i];
    if (!ep?.timestampIso) continue;
    const zone = Object.prototype.hasOwnProperty.call(zoneTotals, ep.zone) ? ep.zone : 'shoulders';
    if (zoneFilter !== 'all' && zone !== zoneFilter) continue;

    const dt = new Date(ep.timestampIso);
    if (Number.isNaN(dt.getTime())) continue;
    const clampedHour = Math.max(8, Math.min(20, dt.getHours()));
    const bucket = byHour[clampedHour];
    if (!bucket) continue;

    bucket.total += 1;
    bucket[zone] += 1;
    bucket._peakSum += clamp(ep.peakPct ?? 60, 0, 100);
    zoneTotals[zone] += 1;
    totalMatched += 1;
  }

  let peakBucket = null;
  let maxBucketCount = 0;
  buckets.forEach((b) => {
    b.avgPeakPct = b.total > 0 ? Math.round(b._peakSum / b.total) : 0;
    delete b._peakSum;
    if (b.total > maxBucketCount) {
      maxBucketCount = b.total;
      peakBucket = b;
    }
  });

  let topZone = 'none';
  let topZoneCount = 0;
  Object.entries(zoneTotals).forEach(([z, count]) => {
    if (count > topZoneCount) {
      topZoneCount = count;
      topZone = z;
    }
  });

  const normalizedBuckets = buckets.map((b) => ({
    ...b,
    intensity: maxBucketCount > 0 ? Math.round((b.total / maxBucketCount) * 4) : 0, // 0..4 discrete thermal steps
  }));

  return {
    buckets: normalizedBuckets,
    totalMatched,
    maxBucketCount,
    peakHour: peakBucket ? peakBucket.hour : null,
    peakLabel: peakBucket ? peakBucket.label : '',
    peakCount: peakBucket ? peakBucket.total : 0,
    topZone,
    zoneTotals,
  };
}

/**
 * Correlate self-reported stiffness relief (1-5 scale) with daily micro-break cadence (>=2 breaks vs 0-1 breaks).
 */
export function computeStiffnessBreakCorrelation(sessions = [], stiffnessLogs = []) {
  const sessionCountsByDay = {};
  (Array.isArray(sessions) ? sessions : []).forEach((s) => {
    if (!s?.completedAtIso) return;
    const key = toLocalDateKey(new Date(s.completedAtIso).getTime());
    sessionCountsByDay[key] = (sessionCountsByDay[key] || 0) + 1;
  });

  const activeDayReliefs = [];
  const lightDayReliefs = [];
  const allReliefs = [];

  (Array.isArray(stiffnessLogs) ? stiffnessLogs : []).forEach((log) => {
    if (typeof log?.beforeScore !== 'number' || typeof log?.afterScore !== 'number') return;
    const delta = log.beforeScore - log.afterScore;
    allReliefs.push(delta);
    const key = log.timestampIso ? toLocalDateKey(new Date(log.timestampIso).getTime()) : '';
    const count = sessionCountsByDay[key] || 0;
    if (count >= 2) {
      activeDayReliefs.push(delta);
    } else {
      lightDayReliefs.push(delta);
    }
  });

  const avg = (arr) => (arr.length > 0 ? round1(arr.reduce((s, v) => s + v, 0) / arr.length) : 0);

  return {
    totalCheckIns: allReliefs.length,
    avgOverallRelief: avg(allReliefs),
    activeDayCount: activeDayReliefs.length,
    activeDayAvgRelief: avg(activeDayReliefs),
    lightDayCount: lightDayReliefs.length,
    lightDayAvgRelief: avg(lightDayReliefs),
    hasComparison: activeDayReliefs.length > 0 && lightDayReliefs.length > 0,
  };
}

/**
 * 7-Day Targeted Clinical Recovery Tracks helpers.
 */
export function getRecoveryTrackById(trackId) {
  return CLINICAL_RECOVERY_TRACKS.find((t) => t.id === trackId) || null;
}

export function enrollInRecoveryTrack(
  trackId,
  { baselineStiffness = 3, todayKey = toLocalDateKey(Date.now()) } = {}
) {
  const track = getRecoveryTrackById(trackId);
  if (!track) return null;
  const safeStiff = Math.round(clamp(baselineStiffness, 1, 5));
  return {
    trackId: track.id,
    startedDateKey: String(todayKey || toLocalDateKey(Date.now())).slice(0, 32),
    completedDayKeys: [],
    baselineStiffness: safeStiff,
    latestStiffness: safeStiff,
    status: 'active',
  };
}

export function sanitizeActiveTrack(track) {
  if (!track || typeof track !== 'object') return null;
  if (!VALID_TRACK_IDS.includes(track.trackId)) return null;
  const keys = Array.isArray(track.completedDayKeys)
    ? track.completedDayKeys
        .map((k) => String(k || '').trim().slice(0, 32))
        .filter(Boolean)
        .filter((k, idx, arr) => arr.indexOf(k) === idx)
        .slice(0, 7)
    : [];
  const status = keys.length >= 7 || track.status === 'completed' ? 'completed' : 'active';
  return {
    trackId: track.trackId,
    startedDateKey: String(track.startedDateKey || toLocalDateKey(Date.now())).slice(0, 32),
    completedDayKeys: keys,
    baselineStiffness: Math.round(clamp(track.baselineStiffness ?? 3, 1, 5)),
    latestStiffness: Math.round(clamp(track.latestStiffness ?? track.baselineStiffness ?? 3, 1, 5)),
    status,
  };
}

/**
 * Advance today's day in the active 7-day recovery track when the user completes a matching session
 * (or logs a manual day check-in). Deduplicates multiple completions on the same local date.
 */
export function recordTrackSessionCompletion(
  activeTrack,
  { protocolId = '', todayKey = toLocalDateKey(Date.now()), afterStiffness = null, forceAdvance = false } = {}
) {
  const clean = sanitizeActiveTrack(activeTrack);
  if (!clean) {
    return { updatedTrack: null, advanced: false, justCompleted: false };
  }
  const trackDef = getRecoveryTrackById(clean.trackId);
  if (!trackDef) {
    return { updatedTrack: clean, advanced: false, justCompleted: false };
  }

  const matchesProtocol =
    forceAdvance ||
    !protocolId ||
    trackDef.matchingProtocols.includes(protocolId) ||
    trackDef.days.some((d) => d.protocolId === protocolId);

  if (!matchesProtocol) {
    return { updatedTrack: clean, advanced: false, justCompleted: false };
  }

  const safeDayKey = String(todayKey || toLocalDateKey(Date.now())).slice(0, 32);
  const alreadyHasToday = clean.completedDayKeys.includes(safeDayKey);
  const nextKeys =
    alreadyHasToday || clean.completedDayKeys.length >= 7
      ? [...clean.completedDayKeys]
      : [...clean.completedDayKeys, safeDayKey];

  const nextLatestStiffness =
    afterStiffness !== null && afterStiffness !== undefined
      ? Math.round(clamp(afterStiffness, 1, 5))
      : clean.latestStiffness;

  const wasCompleted = clean.status === 'completed';
  const nextStatus = nextKeys.length >= 7 ? 'completed' : 'active';

  return {
    updatedTrack: {
      ...clean,
      completedDayKeys: nextKeys,
      latestStiffness: nextLatestStiffness,
      status: nextStatus,
    },
    advanced: nextKeys.length > clean.completedDayKeys.length,
    justCompleted: !wasCompleted && nextStatus === 'completed',
  };
}

export function summarizeTrackProgress(activeTrack, todayKey = toLocalDateKey(Date.now())) {
  const clean = sanitizeActiveTrack(activeTrack);
  if (!clean) return null;
  const def = getRecoveryTrackById(clean.trackId);
  if (!def) return null;

  const completedDaysCount = clean.completedDayKeys.length;
  const isCompleted = clean.status === 'completed' || completedDaysCount >= 7;
  const todayCompleted = clean.completedDayKeys.includes(todayKey);
  const currentDayNumber = Math.min(7, completedDaysCount + (isCompleted ? 0 : 1));
  const nextDayPlan = def.days[Math.min(def.days.length - 1, Math.max(0, currentDayNumber - 1))];

  return {
    track: def,
    state: clean,
    completedDaysCount,
    totalDays: 7,
    currentDayNumber,
    progressPct: Math.round((completedDaysCount / 7) * 100),
    isCompleted,
    todayCompleted,
    stiffnessDelta: clean.baselineStiffness - clean.latestStiffness,
    nextDayPlan,
  };
}

/**
 * Guarantee strict volumetric & structural compliance with firebase-blueprint.json & firestore.rules
 * before writing `/users/{uid}/proWorkspace/studio`.
 */
export function sanitizeProWorkspaceForCloud(workspace = {}, uid = '') {
  const cleanUid = String(uid || '').trim().slice(0, 128);
  const deskProfiles = sanitizeDeskProfiles(workspace.deskProfiles);
  const rawActiveId = String(workspace.activeDeskProfileId || '').trim().slice(0, 64);
  const activeDeskProfileId = deskProfiles.some((p) => p.id === rawActiveId)
    ? rawActiveId
    : deskProfiles[0]?.id || '';
  const latestAudit = sanitizeWorkstationAudit(workspace.latestAudit);
  const activeTrack = sanitizeActiveTrack(workspace.activeTrack);
  const completedTrackIds = Array.isArray(workspace.completedTrackIds)
    ? workspace.completedTrackIds
        .filter((id) => VALID_TRACK_IDS.includes(id))
        .filter((id, idx, arr) => arr.indexOf(id) === idx)
        .slice(0, 12)
    : [];

  return {
    uid: cleanUid,
    activeDeskProfileId,
    deskProfiles,
    latestAudit,
    activeTrack,
    completedTrackIds,
  };
}
