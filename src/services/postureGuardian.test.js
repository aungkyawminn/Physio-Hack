import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCameraFraming,
  evaluateCalibrationReadiness,
  createSimulatedCalibrationMetrics,
  evaluateGuardianSample,
  createGuardianMonitorState,
  stepGuardianMonitor,
  createSimulatedGuardianMetrics,
  summarizeGuardianHistory,
  buildClinicalCsv,
  calculateB2BEstimate,
  computeGuardianOverlayFeedback,
} from './postureGuardian.js';
import { buildNeutralBaseline, computeTensionDropIndex, PROTOCOLS } from './physioEngine.js';

const BASELINE = buildNeutralBaseline([]);

test('Posture Guardian accurately differentiates aligned, shoulder creep, forward-head drift, and asymmetric lean', () => {
  const aligned = evaluateGuardianSample(createSimulatedGuardianMetrics(BASELINE, 'aligned', 0), BASELINE);
  assert.equal(aligned.severity, 'aligned');
  assert.equal(aligned.dominantZone, 'aligned');

  const shoulders = evaluateGuardianSample(createSimulatedGuardianMetrics(BASELINE, 'shoulders', 0), BASELINE);
  assert.equal(shoulders.dominantZone, 'shoulders');
  assert.equal(shoulders.severity, 'strain');
  assert.ok(shoulders.shoulderCreepPct >= 60);
  assert.equal(shoulders.recommendedRescue.stageId, 'shrug-drop');

  const neck = evaluateGuardianSample(createSimulatedGuardianMetrics(BASELINE, 'neck', 0), BASELINE);
  assert.equal(neck.dominantZone, 'neck');
  assert.equal(neck.severity, 'strain');
  assert.ok(neck.forwardHeadPct >= 60);
  assert.equal(neck.recommendedRescue.stageId, 'cervical-tuck');

  const lean = evaluateGuardianSample(createSimulatedGuardianMetrics(BASELINE, 'lean', 0), BASELINE);
  assert.equal(lean.dominantZone, 'lean');
  assert.equal(lean.severity, 'strain');
  assert.ok(lean.asymmetricLeanPct >= 60);
  assert.equal(lean.recommendedRescue.stageId, 'thoracic-rotation');
});

test('Posture Guardian triggers whisper alert only after sustained strain crosses sensitivity and clears on alignment', () => {
  const state = createGuardianMonitorState();
  const neckSample = evaluateGuardianSample(createSimulatedGuardianMetrics(BASELINE, 'neck', 0), BASELINE);

  let triggered = null;
  // Step 10 seconds at 1s increments with sensitivitySec = 10s
  for (let i = 0; i < 16; i += 1) {
    const out = stepGuardianMonitor(state, neckSample, 1.0, 10, 1700000000000 + i * 1000);
    if (out.triggeredAlert) {
      triggered = out.triggeredAlert;
    }
  }
  assert.ok(triggered, 'Expected Guardian alert after sustained forward-head strain');
  assert.equal(triggered.zone, 'neck');
  assert.equal(state.alertActive, true);
  assert.equal(state.episodesCount, 1);

  // Recovering to neutral posture clears alert
  const alignedSample = evaluateGuardianSample(createSimulatedGuardianMetrics(BASELINE, 'aligned', 0), BASELINE);
  for (let i = 0; i < 12; i += 1) {
    stepGuardianMonitor(state, alignedSample, 1.0, 10, 1700000030000 + i * 1000);
  }
  assert.equal(state.alertActive, false);
});

test('Clinical CSV export and Guardian history summary format accurately', () => {
  const episodes = [
    { zone: 'neck', peakPct: 78, durationSec: 12, timestampIso: '2026-11-25T10:00:00Z', recommendedRescue: { protocolId: 'tech-neck-reset' } },
    { zone: 'neck', peakPct: 72, durationSec: 11, timestampIso: '2026-11-25T14:00:00Z', recommendedRescue: { protocolId: 'tech-neck-reset' } },
    { zone: 'shoulders', peakPct: 68, durationSec: 10, timestampIso: '2026-11-25T15:30:00Z', recommendedRescue: { protocolId: 'daily-desk-relief' } },
  ];
  const stiffnessLogs = [
    { beforeScore: 4, afterScore: 2, reliefDelta: 2 },
    { beforeScore: 5, afterScore: 2, reliefDelta: 3 },
  ];
  const summary = summarizeGuardianHistory(episodes, stiffnessLogs);
  assert.equal(summary.totalEpisodes, 3);
  assert.equal(summary.topZone, 'neck');
  assert.equal(summary.avgReliefPoints, 2.5);

  const csv = buildClinicalCsv({
    memberName: 'Alex, Senior Dev',
    sessions: [
      {
        completedAtIso: '2026-11-25T15:45:00Z',
        protocolId: 'gamer-wrist-recovery',
        inputMode: 'camera',
        durationSec: 180,
        exercisesCompleted: 8,
        formAccuracy: 94,
        symmetryIndex: 96,
        holdStabilityVariance: 8,
        tensionDropPct: 28,
        estimatedCalories: 7.4,
        standingResetCompleted: true,
      },
    ],
    guardianEpisodes: episodes,
    stiffnessLogs,
    avgSymmetry: 96,
    avgHoldVariance: 8,
    avgTensionDropPct: 28,
  });

  assert.ok(csv.includes('"Alex, Senior Dev"'), 'Should RFC-4180 quote commas in member name');
  assert.ok(csv.includes('gamer-wrist-recovery'));
  assert.ok(csv.includes('Posture Guardian Strain Log'));
});

test('Before-vs-After Tension Drop Index and all 8 protocols + B2B seat pricing validate cleanly', () => {
  assert.equal(Object.keys(PROTOCOLS).length, 8);
  assert.ok(PROTOCOLS['digital-eye-reset'].stageIds.includes('eye-slow-blink'));
  assert.ok(PROTOCOLS['gamer-wrist-recovery'].stageIds.includes('finger-bloom'));
  assert.ok(PROTOCOLS['eye-neck-reset'].stageIds.includes('cervical-tuck'));
  assert.ok(PROTOCOLS['lower-back-reset'].stageIds.includes('thoracic-rotation'));

  const drop = computeTensionDropIndex({
    earlyShoulderLift: 0.04,
    lateShoulderLift: -0.02,
    avgSmoothness: 94,
    symmetryIndex: 95,
    exercisesCompleted: 5,
    durationSec: 180,
  });
  assert.ok(drop.tensionDropPct >= 24 && drop.tensionDropPct <= 44);
  assert.equal(drop.releaseLevel, 'deep');

  const annualTeam = calculateB2BEstimate(50, 'annual');
  assert.equal(annualTeam.perSeatMonthly, 3.5);
  assert.equal(annualTeam.monthlyTotal, 175);
  assert.equal(annualTeam.annualSavings, 600);
});

test('Clinical CSV export neutralizes spreadsheet formula injection prefixes in text fields', () => {
  const csv = buildClinicalCsv({
    memberName: '=HYPERLINK("https://example.test","Click")',
    sessions: [
      {
        completedAtIso: '2026-11-25T16:00:00Z',
        protocolId: '+custom-protocol',
        inputMode: 'simulated',
        durationSec: 180,
        exercisesCompleted: 4,
        formAccuracy: 90,
        symmetryIndex: 92,
        holdStabilityVariance: 9,
        tensionDropPct: 24,
        estimatedCalories: 6.5,
        standingResetCompleted: false,
      },
    ],
    avgSymmetry: 92,
    avgHoldVariance: 9,
    avgTensionDropPct: 24,
  });

  assert.ok(
    csv.includes('Member,"\'=HYPERLINK(""https://example.test"",""Click"")"'),
    'Member name starting with = should be prefixed with a single quote'
  );
  assert.ok(
    csv.includes(",'+custom-protocol,"),
    'Text cell starting with + should be prefixed with a single quote'
  );
  assert.ok(
    csv.includes('Average True Tension Drop (%),24'),
    'Numeric values should remain unprefixed numbers'
  );
});

test('computeGuardianOverlayFeedback derives accurate correction cues, vectors, mirrored geometry, and tilt angles', () => {
  const samplePose = {
    noseX: 0.5,
    noseY: 0.34,
    leftEarX: 0.45,
    leftEarY: 0.35,
    rightEarX: 0.55,
    rightEarY: 0.35,
    leftShoulderX: 0.36,
    leftShoulderY: 0.5,
    rightShoulderX: 0.64,
    rightShoulderY: 0.58,
  };

  // 1. Calibrating state highlights Step 2 and mirrors X coordinates for webcam
  const cal = computeGuardianOverlayFeedback({
    active: false,
    calibrating: true,
    calibrationPct: 65,
    mode: 'camera',
    livePose: samplePose,
    baseline: BASELINE,
  });
  assert.equal(cal.guidePhase, 'calibrating');
  assert.equal(cal.activeStepIndex, 1);
  assert.equal(cal.cue.key, 'guardian.cueCalibrating');
  assert.equal(cal.cue.vectorType, 'anchor');
  assert.equal(cal.geometry.lsX, 64, 'Webcam mode should mirror leftShoulderX (1 - 0.36 = 0.64 -> 64)');
  assert.ok(cal.shoulderTiltDeg >= 5, 'Uneven shoulder Y should report measurable tilt degrees');

  // 2. Active shoulder creep returns drop-shoulders vector & rose strain cue
  const creep = computeGuardianOverlayFeedback({
    active: true,
    mode: 'simulated',
    severity: 'strain',
    dominantZone: 'shoulders',
    strainScore: 76,
    livePose: samplePose,
    baseline: BASELINE,
  });
  assert.equal(creep.guidePhase, 'correcting');
  assert.equal(creep.activeStepIndex, 2);
  assert.equal(creep.cue.key, 'guardian.cueShoulders');
  assert.equal(creep.cue.vectorType, 'drop-shoulders');
  assert.equal(creep.cue.tone, 'rose');
  assert.equal(creep.alignmentScore, 24);

  // 3. Forward-head drift returns retract-chin vector
  const neck = computeGuardianOverlayFeedback({
    active: true,
    mode: 'simulated',
    severity: 'mild',
    dominantZone: 'neck',
    strainScore: 40,
    livePose: samplePose,
    baseline: BASELINE,
  });
  assert.equal(neck.cue.key, 'guardian.cueNeck');
  assert.equal(neck.cue.vectorType, 'retract-chin');
  assert.equal(neck.cue.tone, 'amber');
  assert.equal(neck.alignmentScore, 60);

  // 4. Framing warning overrides to Step 1 framing prompt
  const framing = computeGuardianOverlayFeedback({
    active: true,
    mode: 'camera',
    framingWarning: 'Move back slightly so both shoulders are visible.',
    livePose: samplePose,
    baseline: BASELINE,
  });
  assert.equal(framing.guidePhase, 'framing');
  assert.equal(framing.activeStepIndex, 0);
  assert.equal(framing.cue.vectorType, 'frame');

  // 5. Aligned state reports emerald locked posture
  const aligned = computeGuardianOverlayFeedback({
    active: true,
    mode: 'simulated',
    severity: 'aligned',
    dominantZone: 'aligned',
    strainScore: 4,
    livePose: samplePose,
    baseline: BASELINE,
  });
  assert.equal(aligned.guidePhase, 'aligned');
  assert.equal(aligned.cue.key, 'guardian.cueAligned');
  assert.equal(aligned.alignmentScore, 96);
  assert.equal(aligned.cameraFraming.status, 'optimal');
});

test('evaluateCameraFraming detects low laptop camera, high webcam, distance limits, and optimal eye-level framing', () => {
  const optimal = evaluateCameraFraming({
    shoulderWidth: 0.28,
    shoulderMidX: 0.5,
    shoulderMidY: 0.56,
    eyeMidY: 0.34,
    cameraPitchProxy: -0.02,
  });
  assert.equal(optimal.status, 'optimal');
  assert.equal(optimal.tone, 'emerald');

  const camLow = evaluateCameraFraming({
    shoulderWidth: 0.28,
    shoulderMidX: 0.5,
    shoulderMidY: 0.44,
    eyeMidY: 0.14,
    cameraPitchProxy: -0.18,
  });
  assert.equal(camLow.status, 'camera-low');
  assert.equal(camLow.labelKey, 'guardian.camStatusLow');
  assert.equal(camLow.tone, 'amber');

  const camHigh = evaluateCameraFraming({
    shoulderWidth: 0.28,
    shoulderMidX: 0.5,
    shoulderMidY: 0.82,
    eyeMidY: 0.55,
    cameraPitchProxy: 0.22,
  });
  assert.equal(camHigh.status, 'camera-high');
  assert.equal(camHigh.labelKey, 'guardian.camStatusHigh');

  const tooClose = evaluateCameraFraming({ shoulderWidth: 0.62, shoulderMidX: 0.5, shoulderMidY: 0.56 });
  assert.equal(tooClose.status, 'too-close');

  const tooFar = evaluateCameraFraming({ shoulderWidth: 0.11, shoulderMidX: 0.5, shoulderMidY: 0.56 });
  assert.equal(tooFar.status, 'too-far');

  const offCenter = evaluateCameraFraming({ shoulderWidth: 0.28, shoulderMidX: 0.75, shoulderMidY: 0.56, eyeMidY: 0.34, cameraPitchProxy: 0 });
  assert.equal(offCenter.status, 'off-center');
});

test('Shoulder creep resists laptop screen tilt while forward-head drift detects ear-width zoom regardless of camera pitch', () => {
  // 1. Simulated laptop lid tilt: whole body shifts UP in frame (-0.045 Y), but ear-to-shoulder gap is unchanged!
  const lidTilted = {
    shoulderMidX: BASELINE.shoulderMidX,
    shoulderMidY: BASELINE.shoulderMidY - 0.045,
    shoulderWidth: BASELINE.shoulderWidth,
    shoulderTiltDiff: 0.002,
    earMidY: BASELINE.earMidY - 0.045,
    earWidth: BASELINE.earWidth,
    earShoulderGap: BASELINE.earShoulderGap, // Gap unchanged -> NOT a real trapezius shrug
    headOffsetY: BASELINE.headOffsetY,
    headOffsetX: 0,
    headForwardZ: BASELINE.headForwardZ,
  };
  const tiltEval = evaluateGuardianSample(lidTilted, BASELINE);
  assert.ok(
    tiltEval.shoulderCreepPct <= 22,
    `Expected laptop lid tilt to avoid false shoulder creep alert, got ${tiltEval.shoulderCreepPct}%`
  );
  assert.equal(tiltEval.severity, 'aligned');

  // 2. Real trapezius shrug: shoulders lift AND ear-to-shoulder gap shrinks
  const realShrug = {
    ...lidTilted,
    earMidY: BASELINE.earMidY,
    earShoulderGap: BASELINE.earShoulderGap - 0.036,
  };
  const shrugEval = evaluateGuardianSample(realShrug, BASELINE);
  assert.ok(
    shrugEval.shoulderCreepPct >= 75,
    `Expected genuine shoulder shrug to score >= 75%, got ${shrugEval.shoulderCreepPct}%`
  );
  assert.equal(shrugEval.dominantZone, 'shoulders');

  // 3. Low-camera forward-head crane: vertical headOffsetY doesn't drop (masked by low lens pitch),
  //    but apparent inter-ear width grows 20% as user cranes closer to screen!
  const lowCamForwardCrane = {
    shoulderMidX: BASELINE.shoulderMidX,
    shoulderMidY: BASELINE.shoulderMidY,
    shoulderWidth: BASELINE.shoulderWidth,
    shoulderTiltDiff: 0.002,
    earMidY: BASELINE.earMidY,
    earWidth: BASELINE.earWidth * 1.2,
    earShoulderGap: BASELINE.earShoulderGap,
    headOffsetY: BASELINE.headOffsetY, // Masked vertically by upward camera angle
    headOffsetX: 0,
    headForwardZ: BASELINE.headForwardZ - 0.025,
  };
  const craneEval = evaluateGuardianSample(lowCamForwardCrane, BASELINE);
  assert.ok(
    craneEval.forwardHeadPct >= 65,
    `Expected angle-independent ear-width zoom to catch forward-head drift (>= 65%), got ${craneEval.forwardHeadPct}%`
  );
  assert.equal(craneEval.dominantZone, 'neck');
});

test('evaluateCalibrationReadiness unlocks Ready status ONLY for optimal, eye-level, balanced posture', () => {
  // 1. Optimal eye-level balanced posture -> Ready (all 3 checks true)
  const optimalReady = evaluateCalibrationReadiness(createSimulatedCalibrationMetrics('optimal', 0));
  assert.equal(optimalReady.isReady, true);
  assert.equal(optimalReady.status, 'ready');
  assert.equal(optimalReady.passedCount, 3);
  assert.equal(optimalReady.checks.eyesAligned, true);
  assert.equal(optimalReady.checks.shouldersFramed, true);
  assert.equal(optimalReady.checks.shouldersBalanced, true);
  assert.equal(optimalReady.promptKey, 'guardian.calPromptReady');

  // 2. Low laptop camera (eyes too high / steep upward pitch) -> NOT Ready
  const camLow = evaluateCalibrationReadiness(createSimulatedCalibrationMetrics('cam-low', 0));
  assert.equal(camLow.isReady, false);
  assert.equal(camLow.status, 'aligning');
  assert.equal(camLow.checks.eyesAligned, false);
  assert.equal(camLow.promptKey, 'guardian.calPromptEyesLow');

  // 3. Uneven tilted shoulders (~11 deg) -> NOT Ready
  const tilted = evaluateCalibrationReadiness(createSimulatedCalibrationMetrics('tilted', 0));
  assert.equal(tilted.isReady, false);
  assert.equal(tilted.checks.shouldersBalanced, false);
  assert.ok(tilted.shoulderTiltDeg >= 9);
  assert.equal(tilted.promptKey, 'guardian.calPromptLevelShoulders');

  // 4. Too close to laptop lens -> NOT Ready
  const tooClose = evaluateCalibrationReadiness(createSimulatedCalibrationMetrics('too-close', 0));
  assert.equal(tooClose.isReady, false);
  assert.equal(tooClose.checks.shouldersFramed, false);
  assert.equal(tooClose.promptKey, 'guardian.calPromptTooClose');

  // 5. Missing visibility / framing warning -> NOT Ready
  const noVis = evaluateCalibrationReadiness(createSimulatedCalibrationMetrics('optimal', 0), {
    framingWarning: 'Step back slightly',
  });
  assert.equal(noVis.isReady, false);
  assert.equal(noVis.passedCount, 0);
});



