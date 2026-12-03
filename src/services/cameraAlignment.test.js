import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateUnifiedAlignment,
  isAlignmentLevelSufficient,
  resolveGameSensorType,
} from './cameraAlignment.js';
import { createSimulatedCalibrationMetrics } from './postureGuardian.js';

test('Exercise mode enforces strict 3 body checks while coaching low laptop angle without hard-blocking', () => {
  const optimal = evaluateUnifiedAlignment(createSimulatedCalibrationMetrics('optimal', 0), {
    context: 'exercise',
  });
  assert.equal(optimal.isStrictReady, true);
  assert.equal(optimal.isOptimal, true);
  assert.equal(optimal.canProceed, true);
  assert.equal(optimal.allPassed, 4);

  // Flat laptop angle (body centered, upright, framed, but camera pitch low)
  const flatLaptop = evaluateUnifiedAlignment(
    {
      shoulderMidX: 0.5,
      shoulderMidY: 0.54,
      shoulderWidth: 0.28,
      shoulderTiltDiff: 0.004,
      earMidY: 0.28,
      eyeMidY: 0.15,
      cameraPitchProxy: -0.17,
      headOffsetX: 0,
    },
    { context: 'exercise' }
  );
  assert.equal(flatLaptop.checks.framingDistance.ok, true);
  assert.equal(flatLaptop.checks.centeredLevel.ok, true);
  assert.equal(flatLaptop.checks.neutralPosture.ok, true);
  assert.equal(flatLaptop.checks.cameraAngle.ok, false);
  assert.equal(flatLaptop.checks.cameraAngle.required, false);
  assert.equal(flatLaptop.isStrictReady, true);
  assert.equal(flatLaptop.canProceed, true);
  assert.equal(flatLaptop.promptKey, 'align.promptReadyWithAngleTip');

  // Tilted / slouched posture MUST block Exercise mode
  const tilted = evaluateUnifiedAlignment(createSimulatedCalibrationMetrics('tilted', 0), {
    context: 'exercise',
  });
  assert.equal(tilted.checks.centeredLevel.ok, false);
  assert.equal(tilted.isStrictReady, false);
  assert.equal(tilted.canProceed, false);

  // Too close MUST block Exercise mode
  const tooClose = evaluateUnifiedAlignment(createSimulatedCalibrationMetrics('too-close', 0), {
    context: 'exercise',
  });
  assert.equal(tooClose.checks.framingDistance.ok, false);
  assert.equal(tooClose.canProceed, false);

  // No body visible MUST block Exercise mode
  const missing = evaluateUnifiedAlignment(null, { context: 'exercise' });
  assert.equal(missing.canProceed, false);
  assert.equal(missing.requiredPassed, 0);
});

test('Guardian mode requires all 4 checks green including eye-level camera angle', () => {
  const lowCam = evaluateUnifiedAlignment(createSimulatedCalibrationMetrics('cam-low', 0), {
    context: 'guardian',
  });
  assert.equal(lowCam.checks.cameraAngle.required, true);
  assert.equal(lowCam.checks.cameraAngle.ok, false);
  assert.equal(lowCam.canProceed, false);

  const optimal = evaluateUnifiedAlignment(createSimulatedCalibrationMetrics('optimal', 0), {
    context: 'guardian',
  });
  assert.equal(optimal.canProceed, true);
  assert.equal(optimal.allPassed, 4);
});

test('Game mode stays flexible while adapting sensor hints for hands, eyes, and shoulders', () => {
  assert.equal(resolveGameSensorType('horizon-lantern-gaze'), 'eyes');
  assert.equal(resolveGameSensorType('zen-bamboo-archery'), 'shoulders');
  assert.equal(resolveGameSensorType('firefly-catch-bloom'), 'hands');
  assert.equal(resolveGameSensorType('sunset-coast-cruise'), 'hands');

  const flexibleGame = evaluateUnifiedAlignment(createSimulatedCalibrationMetrics('tilted', 0), {
    context: 'game',
    gameSensorType: 'hands',
    cameraLive: true,
  });
  assert.equal(flexibleGame.canProceed, true);
  assert.equal(flexibleGame.requiredTotal, 0);
  assert.equal(flexibleGame.promptKey, 'align.promptGameHands');
});

test('Alignment level hierarchy reuses higher verification across lower-strictness features', () => {
  assert.equal(isAlignmentLevelSufficient('none', 'game'), false);
  assert.equal(isAlignmentLevelSufficient('flexible', 'game'), true);
  assert.equal(isAlignmentLevelSufficient('flexible', 'exercise'), false);
  assert.equal(isAlignmentLevelSufficient('exercise', 'game'), true);
  assert.equal(isAlignmentLevelSufficient('exercise', 'exercise'), true);
  assert.equal(isAlignmentLevelSufficient('exercise', 'guardian'), false);
  assert.equal(isAlignmentLevelSufficient('guardian', 'guardian'), true);
  assert.equal(isAlignmentLevelSufficient('guardian', 'exercise'), true);
  assert.equal(isAlignmentLevelSufficient('guardian', 'game'), true);
});
