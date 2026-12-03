/**
 * Physio Hack — 30-Second Post-Drive Shoulder Mobility Routine
 *
 * Pure physiotherapy cooldown logic (zero DOM/Vue coupling) shown in the Game Room
 * right after completing a Sunset Coast Cruise session to lock in upright posture
 * and release chest-height air-steering deltoid & trapezius load.
 */

export const POST_DRIVE_ROUTINE_DURATION_SEC = 30;

export const POST_DRIVE_BONUS_REWARDS = Object.freeze({
  hpBonus: 5,
  sparksBonus: 10,
});

export const POST_DRIVE_MOBILITY_STEPS = Object.freeze([
  {
    id: 'shoulder-roll-release',
    startSec: 0,
    endSec: 10,
    durationSec: 10,
    titleKey: 'gameroom.postDrive.step1Title',
    cueKey: 'gameroom.postDrive.step1Cue',
  },
  {
    id: 'scapular-chest-open',
    startSec: 10,
    endSec: 20,
    durationSec: 10,
    titleKey: 'gameroom.postDrive.step2Title',
    cueKey: 'gameroom.postDrive.step2Cue',
  },
  {
    id: 'neck-exhale-melt',
    startSec: 20,
    endSec: 30,
    durationSec: 10,
    titleKey: 'gameroom.postDrive.step3Title',
    cueKey: 'gameroom.postDrive.step3Cue',
  },
]);

/**
 * Compute deterministic timer, active step, and progress metrics for elapsedSec in [0..30].
 */
export function getPostDriveRoutineState(elapsedSec = 0) {
  const totalSec = POST_DRIVE_ROUTINE_DURATION_SEC;
  const safeElapsed = Math.max(0, Math.min(totalSec, Number(elapsedSec) || 0));
  const remainingSec = Math.max(0, Math.ceil(totalSec - safeElapsed));
  const isComplete = safeElapsed >= totalSec - 0.001;
  const progressPct = Math.round((safeElapsed / totalSec) * 100);

  let activeStepIndex = POST_DRIVE_MOBILITY_STEPS.length - 1;
  for (let i = 0; i < POST_DRIVE_MOBILITY_STEPS.length; i += 1) {
    const step = POST_DRIVE_MOBILITY_STEPS[i];
    if (safeElapsed < step.endSec) {
      activeStepIndex = i;
      break;
    }
  }

  const activeStep = POST_DRIVE_MOBILITY_STEPS[activeStepIndex];
  const stepElapsed = Math.max(0, Math.min(activeStep.durationSec, safeElapsed - activeStep.startSec));
  const stepRemainingSec = isComplete
    ? 0
    : Math.max(1, Math.ceil(activeStep.durationSec - stepElapsed));
  const stepProgressPct = isComplete
    ? 100
    : Math.round((stepElapsed / activeStep.durationSec) * 100);

  return {
    totalSec,
    elapsedSec: safeElapsed,
    remainingSec,
    progressPct,
    isComplete,
    activeStepIndex,
    activeStep,
    stepRemainingSec,
    stepProgressPct,
  };
}
