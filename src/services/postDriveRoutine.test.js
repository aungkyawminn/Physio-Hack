import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POST_DRIVE_ROUTINE_DURATION_SEC,
  POST_DRIVE_MOBILITY_STEPS,
  POST_DRIVE_BONUS_REWARDS,
  getPostDriveRoutineState,
} from './postDriveRoutine.js';

test('POST_DRIVE_MOBILITY_STEPS spans the full 30-second routine contiguously', () => {
  assert.equal(POST_DRIVE_ROUTINE_DURATION_SEC, 30);
  assert.equal(POST_DRIVE_MOBILITY_STEPS.length, 3);
  assert.equal(POST_DRIVE_MOBILITY_STEPS[0].startSec, 0);
  assert.equal(
    POST_DRIVE_MOBILITY_STEPS[POST_DRIVE_MOBILITY_STEPS.length - 1].endSec,
    POST_DRIVE_ROUTINE_DURATION_SEC
  );
  for (let i = 1; i < POST_DRIVE_MOBILITY_STEPS.length; i += 1) {
    assert.equal(
      POST_DRIVE_MOBILITY_STEPS[i].startSec,
      POST_DRIVE_MOBILITY_STEPS[i - 1].endSec
    );
  }
  assert.ok(POST_DRIVE_BONUS_REWARDS.hpBonus > 0);
  assert.ok(POST_DRIVE_BONUS_REWARDS.sparksBonus > 0);
});

test('getPostDriveRoutineState advances cleanly through all 3 steps and clamps at 0 and 30s', () => {
  const start = getPostDriveRoutineState(-5);
  assert.equal(start.elapsedSec, 0);
  assert.equal(start.remainingSec, 30);
  assert.equal(start.activeStepIndex, 0);
  assert.equal(start.activeStep.id, 'shoulder-roll-release');
  assert.equal(start.isComplete, false);
  assert.equal(start.progressPct, 0);

  const mid1 = getPostDriveRoutineState(5.2);
  assert.equal(mid1.activeStepIndex, 0);
  assert.equal(mid1.remainingSec, 25);
  assert.equal(mid1.stepRemainingSec, 5);

  const step2 = getPostDriveRoutineState(14.5);
  assert.equal(step2.activeStepIndex, 1);
  assert.equal(step2.activeStep.id, 'scapular-chest-open');
  assert.equal(step2.remainingSec, 16);
  assert.equal(step2.stepRemainingSec, 6);

  const step3 = getPostDriveRoutineState(25.0);
  assert.equal(step3.activeStepIndex, 2);
  assert.equal(step3.activeStep.id, 'neck-exhale-melt');
  assert.equal(step3.remainingSec, 5);
  assert.equal(step3.isComplete, false);

  const done = getPostDriveRoutineState(42);
  assert.equal(done.elapsedSec, 30);
  assert.equal(done.remainingSec, 0);
  assert.equal(done.progressPct, 100);
  assert.equal(done.stepRemainingSec, 0);
  assert.equal(done.isComplete, true);
});
