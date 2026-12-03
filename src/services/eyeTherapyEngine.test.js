import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EYE_GUARD_DEFAULT_INTERVAL_MIN,
  EYE_GUARD_REST_DURATION_SEC,
  EYE_GUARD_SNOOZE_MIN,
  parseBlendshapeMap,
  extractRawEyeMetrics,
  buildEyeBaseline,
  createBlinkDetectorState,
  stepBlinkDetector,
  computeInfinityTarget,
  computeGuidedEyeFrame,
  createEyeGuardState,
  setEyeGuardEnabledState,
  startEyeGuardHorizonRest,
  finishEyeGuardHorizonRest,
  snoozeEyeGuardState,
  stepEyeGuardState,
} from './eyeTherapyEngine.js';
import {
  computeEyeZoomCrop,
  describeGazeDirection,
} from './eyeCameraPipRenderer.js';

test('adaptive baseline + hysteresis rewards complete slow blinks (>=180ms) and ignores rushed flutters', () => {
  const baseline = buildEyeBaseline([
    { rawBlinkLeft: 0.16, rawBlinkRight: 0.14, headYawDeg: 1.0, headPitchDeg: -0.5 },
    { rawBlinkLeft: 0.18, rawBlinkRight: 0.16, headYawDeg: 1.2, headPitchDeg: -0.4 },
    { rawBlinkLeft: 0.20, rawBlinkRight: 0.18, headYawDeg: 0.8, headPitchDeg: -0.6 },
  ]);

  const detector = createBlinkDetectorState();

  // 1. Short flutter (~0.06s) should NOT count as a complete therapeutic blink
  stepBlinkDetector(
    detector,
    { rawBlinkLeft: 0.88, rawBlinkRight: 0.86, gazeX: 0, gazeY: 0, headYawDeg: 1, headPitchDeg: 0 },
    baseline,
    0.06
  );
  const afterFlutter = stepBlinkDetector(
    detector,
    { rawBlinkLeft: 0.18, rawBlinkRight: 0.16, gazeX: 0, gazeY: 0, headYawDeg: 1, headPitchDeg: 0 },
    baseline,
    0.05
  );
  assert.equal(afterFlutter.blinkJustCompleted, false);
  assert.equal(afterFlutter.completeBlinks, 0);

  // 2. Slow deliberate eyelid closure (>= 0.22s) then soft reopen counts as 1 complete blink
  for (let i = 0; i < 6; i += 1) {
    stepBlinkDetector(
      detector,
      { rawBlinkLeft: 0.92, rawBlinkRight: 0.90, gazeX: 0, gazeY: 0, headYawDeg: 1, headPitchDeg: 0 },
      baseline,
      0.04
    );
  }
  const afterComplete = stepBlinkDetector(
    detector,
    { rawBlinkLeft: 0.16, rawBlinkRight: 0.16, gazeX: 0, gazeY: 0, headYawDeg: 1, headPitchDeg: 0 },
    baseline,
    0.04
  );
  assert.equal(afterComplete.blinkJustCompleted, true);
  assert.equal(afterComplete.completeBlinks, 1);
  assert.equal(afterComplete.isHeadStill, true);
});

test('palming occlusion rest treats missing face gracefully when allowOcclusionRest is true', () => {
  const detector = createBlinkDetectorState();
  let frame = null;
  for (let i = 0; i < 10; i += 1) {
    frame = stepBlinkDetector(detector, null, null, 0.05, { allowOcclusionRest: true });
  }
  assert.equal(frame.faceDetected, false);
  assert.equal(frame.isRestingCovered, true);
  assert.equal(frame.isEyesClosed, true);
  assert.equal(frame.isHeadStill, true);
});

test('extractRawEyeMetrics parses blendshape categories and detects head stillness violations', () => {
  const bsMap = parseBlendshapeMap([
    {
      categories: [
        { categoryName: 'eyeBlinkLeft', score: 0.8 },
        { categoryName: 'eyeBlinkRight', score: 0.78 },
        { categoryName: 'eyeLookInLeft', score: 0.5 },
        { categoryName: 'eyeLookOutRight', score: 0.5 },
      ],
    },
  ]);
  assert.equal(bsMap.eyeBlinkLeft, 0.8);

  const raw = extractRawEyeMetrics({
    blendshapes: bsMap,
    headYawDeg: 14,
    headPitchDeg: 1,
    source: 'camera',
  });
  assert.ok(raw);
  // Looking screen-right (eyeLookInLeft + eyeLookOutRight high) must be positive (+gazeX) in mirrored selfie view
  assert.ok(raw.gazeX > 0.5, `expected positive gazeX when looking right, got ${raw.gazeX}`);
  const detector = createBlinkDetectorState();
  const stepped = stepBlinkDetector(detector, raw, buildEyeBaseline([]), 0.03);
  assert.equal(stepped.isHeadStill, false);
  assert.ok(stepped.headStillnessPct < 90);
});

test('478-point iris geometry + neutral gaze baseline accurately track left/right/up/down and freeze during blinks', () => {
  const buildFaceWithIris = (rightIrisX, leftIrisX, irisY) => {
    const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    lm[1] = { x: 0.5, y: 0.52, z: 0 };
    lm[10] = { x: 0.5, y: 0.2, z: 0 };
    lm[152] = { x: 0.5, y: 0.8, z: 0 };
    // Subject right eye (image-left): outer=33, inner=133, iris=468
    lm[33] = { x: 0.35, y: 0.42, z: 0 };
    lm[133] = { x: 0.45, y: 0.42, z: 0 };
    lm[468] = { x: rightIrisX, y: irisY, z: 0 };
    // Subject left eye (image-right): inner=362, outer=263, iris=473
    lm[362] = { x: 0.55, y: 0.42, z: 0 };
    lm[263] = { x: 0.65, y: 0.42, z: 0 };
    lm[473] = { x: leftIrisX, y: irisY, z: 0 };
    return lm;
  };

  // Neutral resting gaze with slight camera-above-monitor downward offset (y = 0.425)
  const neutralRaw = extractRawEyeMetrics({
    faceLandmarks: buildFaceWithIris(0.40, 0.60, 0.425),
    source: 'camera',
  });
  const baseline = buildEyeBaseline([neutralRaw, neutralRaw, neutralRaw]);
  assert.ok(baseline.gazeCenterY > 0.2);

  // Looking toward physical RIGHT shifts iris toward smaller raw image X (0.37 & 0.57)
  const lookRightRaw = extractRawEyeMetrics({
    faceLandmarks: buildFaceWithIris(0.37, 0.57, 0.425),
    source: 'camera',
  });
  assert.ok(lookRightRaw.gazeX > 0.7, `expected strong +gazeX looking right, got ${lookRightRaw.gazeX}`);

  // Looking toward physical LEFT shifts iris toward larger raw image X (0.43 & 0.63)
  const lookLeftRaw = extractRawEyeMetrics({
    faceLandmarks: buildFaceWithIris(0.43, 0.63, 0.425),
    source: 'camera',
  });
  assert.ok(lookLeftRaw.gazeX < -0.7, `expected strong -gazeX looking left, got ${lookLeftRaw.gazeX}`);

  // Neutral baseline subtraction re-centers vertical offset near 0
  const detector = createBlinkDetectorState();
  let stepped = null;
  for (let i = 0; i < 15; i += 1) {
    stepped = stepBlinkDetector(detector, lookRightRaw, baseline, 0.04);
  }
  assert.ok(stepped.gazeX > 0.7);
  assert.ok(Math.abs(stepped.gazeY) < 0.08, `expected auto-centered gazeY near 0, got ${stepped.gazeY}`);

  // Closing eyelids for a slow blink freezes gaze instead of dipping vertically
  const prevGazeX = stepped.gazeX;
  const blinkFrame = stepBlinkDetector(
    detector,
    { ...lookRightRaw, rawBlinkLeft: 0.9, rawBlinkRight: 0.9, gazeX: 0, gazeY: 0.9 },
    baseline,
    0.04
  );
  assert.equal(blinkFrame.gazeX, prevGazeX);
});

test('computeInfinityTarget and computeGuidedEyeFrame respect Gentle Pace and safe bounds', () => {
  const normal = computeInfinityTarget(2.1, { gentlePace: false });
  const gentle = computeInfinityTarget(2.1, { gentlePace: true });
  assert.equal(normal.periodSec, 8.5);
  assert.equal(gentle.periodSec, 12.0);
  assert.ok(normal.x >= 0.15 && normal.x <= 0.85);
  assert.ok(normal.y >= 0.25 && normal.y <= 0.75);

  const nearFarFrame = computeGuidedEyeFrame('eye-near-far', 4.5, { gentlePace: false });
  assert.equal(nearFarFrame.phase, 'far');
  assert.equal(nearFarFrame.cueKey, 'exercise.eye-near-far.far');
});

test('20-20-20 Eye Guard state machine is opt-in, uses wall-clock timestamps, supports snooze & rest completion', () => {
  const t0 = 1_700_000_000_000;
  let state = createEyeGuardState({ nowMs: t0 });
  assert.equal(state.enabled, false);

  // Enable opt-in Eye Guard
  state = setEyeGuardEnabledState(state, true, t0);
  assert.equal(state.enabled, true);
  assert.equal(state.nextBreakSec, EYE_GUARD_DEFAULT_INTERVAL_MIN * 60);

  // Advance wall clock by 20 minutes -> prompt fires
  const t20m = t0 + EYE_GUARD_DEFAULT_INTERVAL_MIN * 60 * 1000;
  let res = stepEyeGuardState(state, { nowMs: t20m });
  assert.equal(state.promptActive, true);
  assert.ok(res.events.some((e) => e.type === 'eye-break-due'));

  // Snooze 5 minutes
  state = snoozeEyeGuardState(state, EYE_GUARD_SNOOZE_MIN, t20m);
  assert.equal(state.promptActive, false);
  assert.equal(state.nextBreakSec, EYE_GUARD_SNOOZE_MIN * 60);

  // Start 20s Horizon Rest
  state = startEyeGuardHorizonRest(state, t20m);
  assert.equal(state.horizonRestActive, true);
  assert.equal(state.horizonRestRemainingSec, EYE_GUARD_REST_DURATION_SEC);

  // Advance 20 seconds -> rest finishes automatically and increments daily counter
  const tAfterRest = t20m + EYE_GUARD_REST_DURATION_SEC * 1000;
  res = stepEyeGuardState(state, { nowMs: tAfterRest });
  assert.ok(res.events.some((e) => e.type === 'horizon-rest-complete'));
  assert.equal(state.horizonRestActive, false);
  assert.equal(state.restsCompletedToday, 1);

  // Manual early completion also works cleanly
  state = startEyeGuardHorizonRest(state, tAfterRest + 1000);
  state = finishEyeGuardHorizonRest(state, tAfterRest + 5000);
  assert.equal(state.horizonRestActive, false);
  assert.equal(state.restsCompletedToday, 2);
});

test('Eye Monitor computeEyeZoomCrop frames both eyes closely and describeGazeDirection classifies gaze zones', () => {
  // Missing landmarks falls back cleanly to full-frame cover crop
  const fallbackCrop = computeEyeZoomCrop(null, 640, 480, 16 / 10);
  assert.equal(fallbackCrop.isZoomed, false);
  assert.equal(fallbackCrop.sw, 640);
  assert.equal(fallbackCrop.sh, 400);

  // Valid 478 landmarks zooms tightly around the binocular eye span
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  lm[33] = { x: 0.38, y: 0.42, z: 0 };
  lm[133] = { x: 0.46, y: 0.42, z: 0 };
  lm[362] = { x: 0.54, y: 0.42, z: 0 };
  lm[263] = { x: 0.62, y: 0.42, z: 0 };

  const zoomCrop = computeEyeZoomCrop(lm, 640, 480, 16 / 10);
  assert.equal(zoomCrop.isZoomed, true);
  assert.ok(zoomCrop.sw < 420 && zoomCrop.sw >= 192, `expected zoomed width, got ${zoomCrop.sw}`);
  const cropCenterX = zoomCrop.sx + zoomCrop.sw * 0.5;
  const cropCenterY = zoomCrop.sy + zoomCrop.sh * 0.5;
  assert.ok(Math.abs(cropCenterX - 320) < 4, `expected crop centered on X=320, got ${cropCenterX}`);
  assert.ok(Math.abs(cropCenterY - 201.6) < 4, `expected crop centered on Y=201.6, got ${cropCenterY}`);

  // Semantic gaze direction zones with deadzone
  assert.equal(describeGazeDirection(0.05, -0.08), 'center');
  assert.equal(describeGazeDirection(-0.6, 0.04), 'left');
  assert.equal(describeGazeDirection(0.65, 0.02), 'right');
  assert.equal(describeGazeDirection(0.0, -0.5), 'up');
  assert.equal(describeGazeDirection(0.55, 0.55), 'down-right');
  assert.equal(describeGazeDirection(-0.55, -0.55), 'up-left');
});
