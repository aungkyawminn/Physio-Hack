/**
 * Physio Hack — Unified Camera & Seat Alignment Evaluation Engine
 * Pure JavaScript module shared across Daily Relief Studio, Posture Guardian,
 * Game Room, and manual setup checks.
 *
 * Clinical Pragmatic Policy:
 * - 'guardian': Strict 4/4 checks green (Framing + Centered/Level + Upright Posture + Eye-Level Angle)
 * - 'exercise' / 'manual': Strict 3/3 body checks green (Framing + Centered/Level + Upright Posture),
 *   while Camera Angle provides live coaching (green when eye-level, amber tip on flat laptops)
 * - 'game': Flexible quick framing check adapted to game sensor (hands / eyes / shoulders);
 *   shows live green/amber guidance without hard-blocking casual play.
 */

import {
  evaluateCameraFraming,
  evaluateCalibrationReadiness,
} from './postureGuardian.js';

export const ALIGNMENT_CONTEXTS = ['exercise', 'game', 'guardian', 'manual'];

export const ALIGNMENT_LEVEL_RANK = {
  none: 0,
  flexible: 1,
  exercise: 2,
  guardian: 3,
};

export function resolveGameSensorType(gameId) {
  const id = String(gameId || '').trim().toLowerCase();
  if (id === 'horizon-lantern-gaze') return 'eyes';
  if (id === 'zen-bamboo-archery') return 'shoulders';
  return 'hands';
}

export function isAlignmentLevelSufficient(currentLevel, targetContext) {
  const rank = ALIGNMENT_LEVEL_RANK[currentLevel] ?? 0;
  if (targetContext === 'game') return rank >= ALIGNMENT_LEVEL_RANK.flexible;
  if (targetContext === 'exercise') return rank >= ALIGNMENT_LEVEL_RANK.exercise;
  if (targetContext === 'guardian') return rank >= ALIGNMENT_LEVEL_RANK.guardian;
  return false;
}

export function extractAlignmentOverlayPose(landmarks) {
  if (!landmarks || landmarks.length < 13) return null;
  const nose = landmarks[0];
  const leftEye = landmarks[2];
  const rightEye = landmarks[5];
  const le = landmarks[7];
  const re = landmarks[8];
  const ls = landmarks[11];
  const rs = landmarks[12];
  if (!nose || !ls || !rs) return null;
  const earMidY = le && re ? (le.y + re.y) / 2 : nose.y + 0.008;
  const eyesValid =
    leftEye &&
    rightEye &&
    Math.abs((leftEye.y + rightEye.y) / 2 - nose.y) < 0.14;
  return {
    noseX: nose.x,
    noseY: nose.y,
    eyeMidY: eyesValid ? (leftEye.y + rightEye.y) / 2 : Math.max(0.05, Math.min(nose.y, earMidY) - 0.018),
    leftShoulderX: ls.x,
    leftShoulderY: ls.y,
    rightShoulderX: rs.x,
    rightShoulderY: rs.y,
  };
}

export function buildSimulatedAlignmentOverlayPose(metrics) {
  if (!metrics) return null;
  const halfW = (metrics.shoulderWidth || 0.28) * 0.5;
  const tiltHalf = (metrics.shoulderTiltDiff || 0) * 0.5;
  const shoulderMidX = metrics.shoulderMidX ?? 0.5;
  const shoulderMidY = metrics.shoulderMidY ?? 0.56;
  const noseX = shoulderMidX + (metrics.headOffsetX || 0);
  const noseY = shoulderMidY - (metrics.headOffsetY || 0.2);
  const eyeMidY = Number.isFinite(metrics.eyeMidY) ? metrics.eyeMidY : Math.max(0.08, noseY - 0.022);
  return {
    noseX,
    noseY,
    eyeMidY,
    leftShoulderX: shoulderMidX - halfW,
    leftShoulderY: shoulderMidY - tiltHalf,
    rightShoulderX: shoulderMidX + halfW,
    rightShoulderY: shoulderMidY + tiltHalf,
  };
}

/**
 * Evaluate real-time webcam & seated posture alignment for a given context.
 * @param {object|null} metrics - Output of extractUpperBodyMetrics or createSimulatedCalibrationMetrics
 * @param {object} options
 * @param {'exercise'|'game'|'guardian'|'manual'} [options.context='exercise']
 * @param {string} [options.framingWarning='']
 * @param {boolean} [options.cameraLive=true]
 * @param {'shoulders'|'hands'|'eyes'} [options.gameSensorType='shoulders']
 * @param {number} [options.shoulderTiltThresholdDeg=6]
 */
export function evaluateUnifiedAlignment(
  metrics,
  {
    context = 'exercise',
    framingWarning = '',
    cameraLive = true,
    gameSensorType = 'shoulders',
    shoulderTiltThresholdDeg = 6,
  } = {}
) {
  const safeContext = ALIGNMENT_CONTEXTS.includes(context) ? context : 'exercise';
  const strictBodyRequired = safeContext !== 'game';
  const strictAngleRequired = safeContext === 'guardian';

  const cameraFraming = evaluateCameraFraming(metrics, { framingWarning });
  const guardianReadiness = evaluateCalibrationReadiness(metrics, {
    framingWarning,
    shoulderTiltThresholdDeg: safeContext === 'guardian' ? 5 : shoulderTiltThresholdDeg,
  });

  if (framingWarning || !metrics) {
    const checks = {
      framingDistance: {
        ok: false,
        required: strictBodyRequired,
        tone: 'amber',
        labelKey: 'align.checkFraming',
        detailKey: 'align.detailNoBody',
      },
      centeredLevel: {
        ok: false,
        required: strictBodyRequired,
        tone: 'amber',
        labelKey: 'align.checkCentered',
        detailKey: 'align.detailCenterWait',
      },
      neutralPosture: {
        ok: false,
        required: strictBodyRequired,
        tone: 'amber',
        labelKey: 'align.checkPosture',
        detailKey: 'align.detailPostureWait',
      },
      cameraAngle: {
        ok: false,
        required: strictAngleRequired,
        tone: 'amber',
        labelKey: 'align.checkAngle',
        detailKey: 'align.detailAngleWait',
      },
    };

    return {
      context: safeContext,
      gameSensorType,
      checks,
      requiredPassed: 0,
      requiredTotal: strictAngleRequired ? 4 : strictBodyRequired ? 3 : 0,
      allPassed: 0,
      allTotal: 4,
      isStrictReady: false,
      isOptimal: false,
      canProceed: safeContext === 'game' ? Boolean(cameraLive) : false,
      shoulderTiltDeg: 0,
      pitchDeg: cameraFraming.pitchDeg || 0,
      cameraFraming,
      promptKey:
        safeContext === 'game'
          ? gameSensorType === 'hands'
            ? 'align.promptGameHands'
            : gameSensorType === 'eyes'
              ? 'align.promptGameEyes'
              : 'align.promptGameShoulders'
          : 'align.promptShowBody',
    };
  }

  const shoulderWidth = Math.max(0.06, Number(metrics.shoulderWidth) || 0.28);
  const shoulderMidX = Number.isFinite(Number(metrics.shoulderMidX)) ? Number(metrics.shoulderMidX) : 0.5;
  const shoulderMidY = Number.isFinite(Number(metrics.shoulderMidY)) ? Number(metrics.shoulderMidY) : 0.56;
  const eyeMidY = Number.isFinite(Number(metrics.eyeMidY))
    ? Number(metrics.eyeMidY)
    : Number.isFinite(Number(metrics.earMidY))
      ? Number(metrics.earMidY) - 0.02
      : 0.34;
  const headOffsetX = Number.isFinite(Number(metrics.headOffsetX)) ? Number(metrics.headOffsetX) : 0;
  const shoulderTiltDeg = guardianReadiness.shoulderTiltDeg;

  // 1. Distance & Framing: head + both shoulders in frame at comfortable arm's length
  const distanceOk = shoulderWidth >= 0.16 && shoulderWidth <= 0.53;
  const verticalVisibleOk = shoulderMidY >= 0.38 && shoulderMidY <= 0.80 && eyeMidY >= 0.10;
  const framingOk = distanceOk && verticalVisibleOk;

  let framingDetailKey = 'align.detailFramingOk';
  if (shoulderWidth > 0.53) framingDetailKey = 'align.detailTooClose';
  else if (shoulderWidth < 0.16) framingDetailKey = 'align.detailTooFar';
  else if (!verticalVisibleOk) framingDetailKey = 'align.detailFrameAdjust';

  // 2. Centered & Level: centered horizontally + shoulders level
  const centerOk = Math.abs(shoulderMidX - 0.5) <= 0.17;
  const tiltOk = shoulderTiltDeg <= (safeContext === 'guardian' ? 5 : shoulderTiltThresholdDeg);
  const centeredLevelOk = centerOk && tiltOk;

  let centeredDetailKey = 'align.detailCenteredOk';
  if (!centerOk) centeredDetailKey = 'align.detailOffCenter';
  else if (!tiltOk) centeredDetailKey = 'align.detailLevelShoulders';

  // 3. Neutral Sitting Posture: upright head stack over shoulders & relaxed shoulder vertical zone
  const headStackOk = Math.abs(headOffsetX) / shoulderWidth <= 0.17;
  const shoulderZoneOk = shoulderMidY >= 0.42 && shoulderMidY <= 0.78;
  const postureOk = headStackOk && shoulderZoneOk;

  let postureDetailKey = 'align.detailPostureOk';
  if (!headStackOk) postureDetailKey = 'align.detailHeadStack';
  else if (!shoulderZoneOk) postureDetailKey = 'align.detailSitUpright';

  // 4. Camera Height / Angle: eye-level pitch & eye-line height
  // Required for Posture Guardian; live coaching tip for Exercises & Games
  const angleOk =
    cameraFraming.status !== 'camera-low' &&
    cameraFraming.status !== 'camera-high' &&
    eyeMidY >= 0.18 &&
    eyeMidY <= 0.45;

  let angleDetailKey = 'align.detailAngleOk';
  if (cameraFraming.status === 'camera-low' || eyeMidY < 0.18) {
    angleDetailKey = 'align.detailAngleLowTip';
  } else if (cameraFraming.status === 'camera-high' || eyeMidY > 0.45) {
    angleDetailKey = 'align.detailAngleHighTip';
  }

  const checks = {
    framingDistance: {
      ok: framingOk,
      required: strictBodyRequired,
      tone: framingOk ? 'emerald' : 'amber',
      labelKey: 'align.checkFraming',
      detailKey: framingDetailKey,
    },
    centeredLevel: {
      ok: centeredLevelOk,
      required: strictBodyRequired,
      tone: centeredLevelOk ? 'emerald' : 'amber',
      labelKey: 'align.checkCentered',
      detailKey: centeredDetailKey,
    },
    neutralPosture: {
      ok: postureOk,
      required: strictBodyRequired,
      tone: postureOk ? 'emerald' : 'amber',
      labelKey: 'align.checkPosture',
      detailKey: postureDetailKey,
    },
    cameraAngle: {
      ok: angleOk,
      required: strictAngleRequired,
      tone: angleOk ? 'emerald' : 'amber',
      labelKey: 'align.checkAngle',
      detailKey: angleDetailKey,
    },
  };

  const bodyPassed =
    (framingOk ? 1 : 0) + (centeredLevelOk ? 1 : 0) + (postureOk ? 1 : 0);
  const allPassed = bodyPassed + (angleOk ? 1 : 0);
  const requiredTotal = strictAngleRequired ? 4 : strictBodyRequired ? 3 : 0;
  const requiredPassed = strictAngleRequired ? allPassed : strictBodyRequired ? bodyPassed : 0;
  const isOptimal = allPassed === 4;
  const isStrictReady = strictAngleRequired ? isOptimal : bodyPassed === 3;
  const canProceed = safeContext === 'game' ? Boolean(cameraLive) : isStrictReady;

  let promptKey = 'align.promptReadyOptimal';
  if (safeContext === 'game') {
    if (bodyPassed === 3) {
      promptKey = 'align.promptGameReady';
    } else if (!framingOk) {
      promptKey = shoulderWidth > 0.53 ? 'align.promptStepBack' : 'align.promptFrameBody';
    } else if (gameSensorType === 'hands') {
      promptKey = 'align.promptGameHands';
    } else if (gameSensorType === 'eyes') {
      promptKey = 'align.promptGameEyes';
    } else {
      promptKey = 'align.promptGameShoulders';
    }
  } else if (!isStrictReady) {
    if (!framingOk) {
      promptKey =
        shoulderWidth > 0.53
          ? 'align.promptStepBack'
          : shoulderWidth < 0.16
            ? 'align.promptMoveCloser'
            : 'align.promptFrameBody';
    } else if (!centeredLevelOk) {
      promptKey = !centerOk ? 'align.promptCenterSelf' : 'align.promptLevelShoulders';
    } else if (!postureOk) {
      promptKey = 'align.promptSitTall';
    } else {
      promptKey =
        cameraFraming.status === 'camera-high'
          ? 'align.promptAngleHigh'
          : 'align.promptAngleLow';
    }
  } else if (!angleOk) {
    promptKey = 'align.promptReadyWithAngleTip';
  }

  return {
    context: safeContext,
    gameSensorType,
    checks,
    requiredPassed,
    requiredTotal,
    allPassed,
    allTotal: 4,
    isStrictReady,
    isOptimal,
    canProceed,
    shoulderTiltDeg,
    pitchDeg: cameraFraming.pitchDeg || 0,
    cameraFraming,
    promptKey,
  };
}
