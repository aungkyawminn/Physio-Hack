/**
 * Physio Hack — Clinical Eye Therapy, Dual-Mode Gaze/Blink Telemetry & 20-20-20 Eye Guard Engine
 * 100% pure JavaScript (zero DOM/Vue dependencies) for deterministic unit testing and 60fps rendering.
 *
 * Clinical foundations:
 * - Complete slow-blink retraining (lid-wiper tear-film spread, >= 180ms soft closure)
 * - Smooth-pursuit oculomotor mobility (capped infinity loop with edge pauses & migraine-safe pace)
 * - Near-far accommodation rock (ciliary muscle flex/relaxation + 20-20-20 distant focus)
 * - Palming-aware dark horizon rest (zero eyeball pressure, safe for contact lenses)
 */

export const EYE_GUARD_DEFAULT_INTERVAL_MIN = 20;
export const EYE_GUARD_REST_DURATION_SEC = 20;
export const EYE_GUARD_SNOOZE_MIN = 5;
export const EYE_BLINK_MIN_HOLD_SEC = 0.18;
export const EYE_HEAD_STILLNESS_MAX_DEG = 7;
export const EYE_DRY_BLINK_LOW_PER_MIN = 8;
export const EYE_DRY_SAMPLE_WINDOW_MS = 15000;
export const EYE_DRY_BURST_INTERVAL_MS = 180000; // 3-minute burst cadence in background
export const EYE_CLINICAL_MET = 1.2;

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/**
 * Convert MediaPipe FaceLandmarker blendshapes array (or plain key-value object)
 * into a flat lookup map of categoryName -> score [0..1].
 */
export function parseBlendshapeMap(blendshapes) {
  if (!blendshapes) return {};
  if (Array.isArray(blendshapes)) {
    const first = blendshapes[0];
    const cats = Array.isArray(first?.categories) ? first.categories : blendshapes;
    const map = {};
    for (let i = 0; i < cats.length; i += 1) {
      const item = cats[i];
      if (item && typeof item.categoryName === 'string') {
        map[item.categoryName] = clamp(item.score, 0, 1);
      }
    }
    return map;
  }
  if (typeof blendshapes === 'object') {
    const map = {};
    Object.keys(blendshapes).forEach((k) => {
      map[k] = clamp(blendshapes[k], 0, 1);
    });
    return map;
  }
  return {};
}

/**
 * Estimate head yaw & pitch degrees cleanly from 468 MediaPipe FaceLandmarks
 * (1=noseTip, 33=leftEyeOuter, 263=rightEyeOuter, 10=forehead, 152=chin).
 */
export function estimateHeadAnglesFromFace(faceLandmarks, { mirrored = true } = {}) {
  if (!Array.isArray(faceLandmarks) || faceLandmarks.length < 264) {
    return { headYawDeg: 0, headPitchDeg: 0 };
  }
  const nose = faceLandmarks[1];
  const leftEyeOuter = faceLandmarks[33];
  const rightEyeOuter = faceLandmarks[263];
  const forehead = faceLandmarks[10];
  const chin = faceLandmarks[152];
  if (!nose || !leftEyeOuter || !rightEyeOuter || !forehead || !chin) {
    return { headYawDeg: 0, headPitchDeg: 0 };
  }

  const eyeMidX = (leftEyeOuter.x + rightEyeOuter.x) * 0.5;
  const eyeMidY = (leftEyeOuter.y + rightEyeOuter.y) * 0.5;
  const eyeSpan = Math.max(0.04, Math.abs(rightEyeOuter.x - leftEyeOuter.x));
  const faceHeight = Math.max(0.06, Math.abs(chin.y - forehead.y));

  // Horizontal nose offset relative to eye midpoint approximates yaw
  const rawYawRatio = (nose.x - eyeMidX) / eyeSpan;
  const yawSign = mirrored ? -1 : 1;
  const headYawDeg = Math.round(clamp(rawYawRatio * 75 * yawSign, -45, 45) * 10) / 10;

  // Vertical nose position relative to eye-chin axis approximates pitch (neutral ~0.22 below eyeMid)
  const rawPitchRatio = (nose.y - eyeMidY) / faceHeight - 0.22;
  const headPitchDeg = Math.round(clamp(rawPitchRatio * 95, -35, 35) * 10) / 10;

  return { headYawDeg, headPitchDeg };
}

/**
 * Estimate screen-space horizontal & vertical eyeball gaze directly from MediaPipe 478-point
 * iris landmarks relative to the eye sockets:
 * - Subject's right eye: corners 33 (outer) & 133 (inner), iris center 468
 * - Subject's left eye:  corners 362 (inner) & 263 (outer), iris center 473
 *
 * Uses corner-midpoint Y (instead of upper/lower lid Y) for vertical reference so eyelid blinking
 * never produces false downward gaze spikes.
 */
export function estimateIrisGazeFromFace(faceLandmarks, { mirrored = true } = {}) {
  if (!Array.isArray(faceLandmarks) || faceLandmarks.length < 474) {
    return null;
  }

  const rOuter = faceLandmarks[33];
  const rInner = faceLandmarks[133];
  const rIris = faceLandmarks[468];
  const lInner = faceLandmarks[362];
  const lOuter = faceLandmarks[263];
  const lIris = faceLandmarks[473];

  if (!rOuter || !rInner || !rIris || !lInner || !lOuter || !lIris) {
    return null;
  }

  const computeEyeOffset = (cornerA, cornerB, iris) => {
    const minX = Math.min(cornerA.x, cornerB.x);
    const maxX = Math.max(cornerA.x, cornerB.x);
    const spanX = maxX - minX;
    if (spanX < 0.008) return null;

    // Horizontal ratio within socket [0..1]:
    // In raw front-camera frame, user looking toward physical RIGHT shifts iris toward smaller image X.
    // So (0.5 - ratioX) is POSITIVE when looking screen-right in mirrored front-facing view.
    const ratioX = (iris.x - minX) / spanX;
    const rawOffsetX = mirrored ? 0.5 - ratioX : ratioX - 0.5;

    // Vertical offset relative to eye corner midpoint normalized by eye width (stable during blinks)
    const cornerMidY = (cornerA.y + cornerB.y) * 0.5;
    const rawOffsetY = (iris.y - cornerMidY) / spanX;

    return { rawOffsetX, rawOffsetY };
  };

  const rightEye = computeEyeOffset(rOuter, rInner, rIris);
  const leftEye = computeEyeOffset(lInner, lOuter, lIris);
  const validEyes = [rightEye, leftEye].filter(Boolean);
  if (validEyes.length === 0) return null;

  const avgX = validEyes.reduce((sum, e) => sum + e.rawOffsetX, 0) / validEyes.length;
  const avgY = validEyes.reduce((sum, e) => sum + e.rawOffsetY, 0) / validEyes.length;

  // Typical desktop monitor eyeball excursion is ~±0.16 horizontally and ~±0.09 vertically
  return {
    gazeX: clamp(avgX * 5.6, -1, 1),
    gazeY: clamp(avgY * 8.2, -1, 1),
  };
}

/**
 * Extract raw eye blink, directional gaze, and head pose metrics from a single FaceLandmarker frame
 * (or simulated frame). Returns null when face is absent/occluded (e.g. palming or looking away).
 */
export function extractRawEyeMetrics(faceSample, { mirrored = true } = {}) {
  if (!faceSample) return null;
  const hasLandmarks = Array.isArray(faceSample.faceLandmarks) && faceSample.faceLandmarks.length >= 264;
  const hasBlendshapes = Boolean(faceSample.blendshapes);
  if (!hasLandmarks && !hasBlendshapes) {
    return null;
  }

  const bs = parseBlendshapeMap(faceSample.blendshapes);
  const rawBlinkLeft = clamp(bs.eyeBlinkLeft ?? 0, 0, 1);
  const rawBlinkRight = clamp(bs.eyeBlinkRight ?? 0, 0, 1);

  // ARKit eyeLook blendshapes are in the user's anatomical frame:
  // Looking toward the RIGHT edge of the monitor turns the anatomical left eye IN (eyeLookInLeft)
  // and anatomical right eye OUT (eyeLookOutRight) -> positive (+gazeX) in mirrored front-facing view.
  const lookRightRaw =
    ((bs.eyeLookInLeft ?? 0) + (bs.eyeLookOutRight ?? 0)) * 0.5 -
    ((bs.eyeLookOutLeft ?? 0) + (bs.eyeLookInRight ?? 0)) * 0.5;
  const bsGazeX = clamp((mirrored ? lookRightRaw : -lookRightRaw) * 2.35, -1, 1);

  const lookDownRaw =
    ((bs.eyeLookDownLeft ?? 0) + (bs.eyeLookDownRight ?? 0)) * 0.5 -
    ((bs.eyeLookUpLeft ?? 0) + (bs.eyeLookUpRight ?? 0)) * 0.5;
  const bsGazeY = clamp(lookDownRaw * 2.2, -1, 1);

  // Fuse 478-point iris-in-socket geometry with ARKit blendshapes when iris landmarks are present
  const irisGaze = hasLandmarks ? estimateIrisGazeFromFace(faceSample.faceLandmarks, { mirrored }) : null;
  let gazeX = bsGazeX;
  let gazeY = bsGazeY;
  if (irisGaze && hasBlendshapes) {
    gazeX = clamp(irisGaze.gazeX * 0.65 + bsGazeX * 0.35, -1, 1);
    gazeY = clamp(irisGaze.gazeY * 0.55 + bsGazeY * 0.45, -1, 1);
  } else if (irisGaze) {
    gazeX = irisGaze.gazeX;
    gazeY = irisGaze.gazeY;
  }

  let headYawDeg = 0;
  let headPitchDeg = 0;
  if (Number.isFinite(Number(faceSample.headYawDeg)) && Number.isFinite(Number(faceSample.headPitchDeg))) {
    headYawDeg = clamp(faceSample.headYawDeg, -45, 45);
    headPitchDeg = clamp(faceSample.headPitchDeg, -35, 35);
  } else if (hasLandmarks) {
    const angles = estimateHeadAnglesFromFace(faceSample.faceLandmarks, { mirrored });
    headYawDeg = angles.headYawDeg;
    headPitchDeg = angles.headPitchDeg;
  }

  return {
    rawBlinkLeft,
    rawBlinkRight,
    gazeX: Math.round(gazeX * 1000) / 1000,
    gazeY: Math.round(gazeY * 1000) / 1000,
    headYawDeg,
    headPitchDeg,
    source: faceSample.source || 'camera',
    isFreshFrame: faceSample.isFreshFrame !== false,
    sampleDtSec: faceSample.sampleDtSec ?? 0.016,
  };
}

/**
 * Build adaptive resting open-eye, neutral-gaze & neutral-head baseline over calibration samples.
 * Ensures users wearing eyeglasses or with cameras mounted above/below screen get centered tracking.
 */
export function buildEyeBaseline(samples = []) {
  const valid = Array.isArray(samples) ? samples.filter(Boolean) : [];
  if (valid.length === 0) {
    return {
      openBlinkLeft: 0.08,
      openBlinkRight: 0.08,
      gazeCenterX: 0,
      gazeCenterY: 0,
      headYawDeg: 0,
      headPitchDeg: 0,
      calibratedSamples: 0,
    };
  }

  // Use lower 40th percentile of blink readings so blinks during calibration don't raise open-eye floor
  const leftSorted = valid.map((s) => s.rawBlinkLeft).sort((a, b) => a - b);
  const rightSorted = valid.map((s) => s.rawBlinkRight).sort((a, b) => a - b);
  const p40Idx = Math.max(0, Math.floor(valid.length * 0.4) - 1);

  // Average neutral gaze from open-eye frames so blinks during calibration don't bias vertical center
  const openGazeFrames = valid.filter(
    (s) => (s.rawBlinkLeft ?? 0) < 0.45 && (s.rawBlinkRight ?? 0) < 0.45 && Number.isFinite(Number(s.gazeX))
  );
  const gazePool = openGazeFrames.length > 0 ? openGazeFrames : valid;
  const avgGazeX = gazePool.reduce((sum, s) => sum + (Number(s.gazeX) || 0), 0) / gazePool.length;
  const avgGazeY = gazePool.reduce((sum, s) => sum + (Number(s.gazeY) || 0), 0) / gazePool.length;

  const avgYaw = valid.reduce((sum, s) => sum + (s.headYawDeg || 0), 0) / valid.length;
  const avgPitch = valid.reduce((sum, s) => sum + (s.headPitchDeg || 0), 0) / valid.length;

  return {
    openBlinkLeft: clamp(leftSorted[p40Idx] ?? 0.08, 0, 0.45),
    openBlinkRight: clamp(rightSorted[p40Idx] ?? 0.08, 0, 0.45),
    gazeCenterX: Math.round(clamp(avgGazeX, -0.55, 0.55) * 1000) / 1000,
    gazeCenterY: Math.round(clamp(avgGazeY, -0.55, 0.55) * 1000) / 1000,
    headYawDeg: Math.round(avgYaw * 10) / 10,
    headPitchDeg: Math.round(avgPitch * 10) / 10,
    calibratedSamples: valid.length,
  };
}

/**
 * Stateful hysteresis blink & head-stillness tracker (zero GC allocations per tick).
 */
export function createBlinkDetectorState() {
  return {
    phase: 'open', // 'open' | 'closing' | 'closed'
    closedHoldSec: 0,
    peakDepth: 0,
    completeBlinks: 0,
    partialBlinks: 0,
    lastBlinkHoldSec: 0,
    smoothedGazeX: 0,
    smoothedGazeY: 0,
    occlusionSec: 0,
  };
}

/**
 * Normalize one frame of raw eye telemetry against the user's adaptive baseline
 * and update complete-blink hysteresis & head stillness scoring.
 */
export function stepBlinkDetector(
  detector,
  rawEye,
  baseline = null,
  dtSec = 0.016,
  { allowOcclusionRest = false } = {}
) {
  const dt = clamp(dtSec, 0.001, 0.25);
  const base = baseline || buildEyeBaseline([]);

  if (!rawEye) {
    detector.occlusionSec += dt;
    return {
      faceDetected: false,
      isRestingCovered: Boolean(allowOcclusionRest && detector.occlusionSec >= 0.25),
      blinkDepthNorm: allowOcclusionRest ? 1 : 0,
      blinkLeftNorm: allowOcclusionRest ? 1 : 0,
      blinkRightNorm: allowOcclusionRest ? 1 : 0,
      isEyesClosed: Boolean(allowOcclusionRest),
      blinkJustCompleted: false,
      blinkWasPartial: false,
      closedHoldSec: detector.closedHoldSec,
      blinkSymmetryPct: 96,
      gazeX: detector.smoothedGazeX,
      gazeY: detector.smoothedGazeY,
      headYawDeltaDeg: 0,
      headPitchDeltaDeg: 0,
      headStillnessPct: 95,
      isHeadStill: true,
      completeBlinks: detector.completeBlinks,
    };
  }

  detector.occlusionSec = 0;

  const leftDenom = Math.max(0.28, 1 - base.openBlinkLeft);
  const rightDenom = Math.max(0.28, 1 - base.openBlinkRight);
  const blinkLeftNorm = clamp((rawEye.rawBlinkLeft - base.openBlinkLeft) / leftDenom, 0, 1);
  const blinkRightNorm = clamp((rawEye.rawBlinkRight - base.openBlinkRight) / rightDenom, 0, 1);
  const blinkDepthNorm = (blinkLeftNorm + blinkRightNorm) * 0.5;

  const blinkDiff = Math.abs(blinkLeftNorm - blinkRightNorm);
  const blinkSymmetryPct = Math.round(clamp((1 - blinkDiff * 0.75) * 100, 55, 100));

  // Subtract calibrated neutral gaze center and freeze gaze while eyelids are closing/blinking
  // so slow blinks never jerk the detection reticle downward.
  const centeredGazeX = clamp((rawEye.gazeX - (base.gazeCenterX || 0)) * 1.15, -1, 1);
  const centeredGazeY = clamp((rawEye.gazeY - (base.gazeCenterY || 0)) * 1.15, -1, 1);
  if (blinkDepthNorm < 0.42) {
    const gazeAlpha = Math.min(1, dt * 11.5);
    detector.smoothedGazeX += (centeredGazeX - detector.smoothedGazeX) * gazeAlpha;
    detector.smoothedGazeY += (centeredGazeY - detector.smoothedGazeY) * gazeAlpha;
  }

  const headYawDeltaDeg = Math.round((rawEye.headYawDeg - base.headYawDeg) * 10) / 10;
  const headPitchDeltaDeg = Math.round((rawEye.headPitchDeg - base.headPitchDeg) * 10) / 10;
  const headDriftDeg = Math.hypot(headYawDeltaDeg, headPitchDeltaDeg);
  const isHeadStill = headDriftDeg <= EYE_HEAD_STILLNESS_MAX_DEG;
  const headStillnessPct = Math.round(
    clamp(100 - Math.max(0, headDriftDeg - 2.2) * 5.2, 35, 100)
  );

  // Hysteresis blink detection:
  // Close threshold >= 0.56, Reopen threshold <= 0.34, Complete therapeutic blink >= 0.18s hold
  let blinkJustCompleted = false;
  let blinkWasPartial = false;

  if (detector.phase === 'open') {
    if (blinkDepthNorm >= 0.56) {
      detector.phase = 'closing';
      detector.closedHoldSec = dt;
      detector.peakDepth = blinkDepthNorm;
    }
  } else if (detector.phase === 'closing' || detector.phase === 'closed') {
    if (blinkDepthNorm >= 0.42) {
      detector.closedHoldSec += dt;
      detector.peakDepth = Math.max(detector.peakDepth, blinkDepthNorm);
      if (detector.closedHoldSec >= EYE_BLINK_MIN_HOLD_SEC && detector.peakDepth >= 0.65) {
        detector.phase = 'closed';
      }
    } else if (blinkDepthNorm <= 0.34) {
      // Eyes reopened: evaluate whether it was a complete therapeutic blink or a rushed partial flutter
      if (detector.closedHoldSec >= EYE_BLINK_MIN_HOLD_SEC && detector.peakDepth >= 0.62) {
        detector.completeBlinks += 1;
        detector.lastBlinkHoldSec = Math.round(detector.closedHoldSec * 100) / 100;
        blinkJustCompleted = true;
      } else if (detector.peakDepth >= 0.56) {
        detector.partialBlinks += 1;
        blinkWasPartial = true;
      }
      detector.phase = 'open';
      detector.closedHoldSec = 0;
      detector.peakDepth = 0;
    }
  }

  return {
    faceDetected: true,
    isRestingCovered: false,
    blinkDepthNorm: Math.round(blinkDepthNorm * 1000) / 1000,
    blinkLeftNorm: Math.round(blinkLeftNorm * 1000) / 1000,
    blinkRightNorm: Math.round(blinkRightNorm * 1000) / 1000,
    isEyesClosed: detector.phase === 'closing' || detector.phase === 'closed',
    blinkJustCompleted,
    blinkWasPartial,
    closedHoldSec: Math.round(detector.closedHoldSec * 100) / 100,
    blinkSymmetryPct,
    gazeX: Math.round(detector.smoothedGazeX * 1000) / 1000,
    gazeY: Math.round(detector.smoothedGazeY * 1000) / 1000,
    headYawDeltaDeg,
    headPitchDeltaDeg,
    headStillnessPct,
    isHeadStill,
    completeBlinks: detector.completeBlinks,
  };
}

/**
 * Smooth Figure-8 / Infinity target coordinate generator with comfortable speed ceiling
 * and gentle ~1s edge pauses so users never trigger motion sickness or oculomotor strain.
 * Normal pace: 8.5s per full infinity loop. Gentle/Migraine-safe pace: 12.0s per loop.
 */
export function computeInfinityTarget(elapsedSec, { gentlePace = false } = {}) {
  const periodSec = gentlePace ? 12.0 : 8.5;
  const rawPhase = (((Number(elapsedSec) || 0) % periodSec) + periodSec) % periodSec;
  const u = rawPhase / periodSec; // 0..1

  // Shape horizontal phase with gentle soft-pause easing near left (u=0.25) and right (u=0.75) extrema
  const theta = u * Math.PI * 2;
  const sinT = Math.sin(theta);
  // Subtle cubic dwell near |sinT| == 1 so the lantern lingers calmly at outer margins (~1s)
  const shapedX = Math.sign(sinT) * (1 - Math.pow(1 - Math.abs(sinT), 1.38));
  const shapedY = Math.sin(theta * 2) * 0.52;

  const x = 0.5 + shapedX * 0.31; // [0.19 .. 0.81] safe margin inside viewport
  const y = 0.5 + shapedY * 0.24; // [0.37 .. 0.63] keeps clear of top HUD & bottom bar
  const edgeHold = Math.abs(shapedX) >= 0.92;
  const edgeSide = shapedX < -0.5 ? 'left' : shapedX > 0.5 ? 'right' : 'center';

  // Build 18-point preview ribbon for visual infinity guide path
  const pathPoints = [];
  const samples = 40;
  for (let i = 0; i <= samples; i += 1) {
    const a = (i / samples) * Math.PI * 2;
    const sx = Math.sign(Math.sin(a)) * (1 - Math.pow(1 - Math.abs(Math.sin(a)), 1.38));
    const sy = Math.sin(a * 2) * 0.52;
    pathPoints.push({
      x: 0.5 + sx * 0.31,
      y: 0.5 + sy * 0.24,
    });
  }

  return {
    x: Math.round(x * 1000) / 1000,
    y: Math.round(y * 1000) / 1000,
    normX: Math.round(shapedX * 1000) / 1000,
    normY: Math.round(shapedY * 1000) / 1000,
    cycleProgress: Math.round(u * 1000) / 1000,
    periodSec,
    edgeHold,
    edgeSide,
    pathPoints,
  };
}

/**
 * First-class Camera-Free Guided Pacer for all 4 Digital Eye Reset stages.
 * Returns phase info, target coordinates, pacing meter (0..1), and suggested audio cue transitions
 * so exercises work seamlessly with closed eyes or distant gaze and never stall without a webcam.
 */
export function computeGuidedEyeFrame(
  stageId,
  stageElapsedSec = 0,
  { gentlePace = false, manualCheckpointActive = false } = {}
) {
  const t = Math.max(0, Number(stageElapsedSec) || 0);

  if (stageId === 'eye-slow-blink') {
    // Cycle: 2.0s Soft Close -> 1.0s Gentle Rest -> 2.5s Wide Relaxed Open (5.5s total; 7.0s gentle)
    const closeDur = gentlePace ? 2.6 : 2.0;
    const openDur = gentlePace ? 4.4 : 3.5;
    const cycleDur = closeDur + openDur;
    const cyclePos = t % cycleDur;
    const isClosing = manualCheckpointActive || cyclePos < closeDur;
    const phase = isClosing ? 'closing' : 'opening';
    const progress = isClosing ? clamp(cyclePos / closeDur, 0, 1) : clamp((cyclePos - closeDur) / openDur, 0, 1);

    return {
      stageId,
      phase, // 'closing' | 'opening'
      cueKey: isClosing ? 'exercise.eye-slow-blink.closing' : 'exercise.eye-slow-blink.opening',
      phaseProgress: progress,
      targetX: 0.5,
      targetY: 0.5,
      cycleDur,
      audioCue: isClosing ? 'eye-close' : 'eye-open-near',
    };
  }

  if (stageId === 'eye-smooth-pursuit') {
    const inf = computeInfinityTarget(t, { gentlePace });
    return {
      stageId,
      phase: inf.edgeHold ? 'edge-pause' : 'tracking',
      cueKey: inf.edgeHold
        ? 'exercise.eye-smooth-pursuit.edgePause'
        : 'exercise.eye-smooth-pursuit.cue',
      phaseProgress: inf.cycleProgress,
      targetX: inf.x,
      targetY: inf.y,
      normX: inf.normX,
      normY: inf.normY,
      cycleDur: inf.periodSec,
      pathPoints: inf.pathPoints,
      audioCue: inf.edgeHold ? 'eye-open-near' : null,
    };
  }

  if (stageId === 'eye-near-far') {
    // 4s Near focus (soft thumb/screen center) -> 6s Far focus (distant window/horizon) = 10s cycle
    const nearDur = gentlePace ? 5.0 : 4.0;
    const farDur = gentlePace ? 7.0 : 6.0;
    const cycleDur = nearDur + farDur;
    const cyclePos = t % cycleDur;
    const isNear = cyclePos < nearDur;
    const phase = isNear ? 'near' : 'far';
    const progress = isNear ? cyclePos / nearDur : (cyclePos - nearDur) / farDur;

    return {
      stageId,
      phase, // 'near' | 'far'
      cueKey: isNear ? 'exercise.eye-near-far.near' : 'exercise.eye-near-far.far',
      phaseProgress: clamp(progress, 0, 1),
      targetX: 0.5,
      targetY: isNear ? 0.53 : 0.44,
      cycleDur,
      audioCue: isNear ? 'eye-open-near' : 'eye-horizon',
    };
  }

  // Default: 'eye-horizon-rest' (20s dark rest / palming)
  const restDur = EYE_GUARD_REST_DURATION_SEC;
  const progress = clamp(t / restDur, 0, 1);
  return {
    stageId: 'eye-horizon-rest',
    phase: progress >= 1 ? 'complete' : 'resting',
    cueKey: 'exercise.eye-horizon-rest.cue',
    phaseProgress: progress,
    remainingSec: Math.max(0, Math.ceil(restDur - t)),
    targetX: 0.5,
    targetY: 0.5,
    cycleDur: restDur,
    audioCue: progress >= 1 ? 'eye-rest-complete' : 'eye-horizon',
  };
}

// ============================================================================
// 20-20-20 Wall-Clock Eye Guard & Low-CPU Burst Dry-Eye State Machine
// ============================================================================

export function formatEyeCountdown(totalSec) {
  const safe = Math.max(0, Math.ceil(Number(totalSec) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createEyeGuardState({
  enabled = false,
  intervalMin = EYE_GUARD_DEFAULT_INTERVAL_MIN,
  nowMs = Date.now(),
  restsCompletedToday = 0,
} = {}) {
  const safeMin = Math.max(1, Math.min(60, Math.round(Number(intervalMin) || EYE_GUARD_DEFAULT_INTERVAL_MIN)));
  const intervalMs = safeMin * 60 * 1000;
  return {
    enabled: Boolean(enabled),
    intervalMin: safeMin,
    targetEndMs: enabled ? nowMs + intervalMs : 0,
    nextBreakSec: safeMin * 60,
    promptActive: false,
    horizonRestActive: false,
    horizonRestEndMs: 0,
    horizonRestRemainingSec: EYE_GUARD_REST_DURATION_SEC,
    restsCompletedToday: Math.max(0, Math.round(Number(restsCompletedToday) || 0)),
    // Burst-sampled camera dry-eye blink tracking
    burstActive: false,
    burstStartMs: 0,
    nextBurstMs: nowMs + 5000,
    burstBlinkCount: 0,
    blinkRatePerMin: null,
    dryEyeAlertActive: false,
    dryEyeCooldownUntilMs: 0,
  };
}

export function setEyeGuardEnabledState(state, enabled, nowMs = Date.now()) {
  const nextEnabled = Boolean(enabled);
  state.enabled = nextEnabled;
  if (nextEnabled) {
    state.targetEndMs = nowMs + state.intervalMin * 60 * 1000;
    state.nextBreakSec = state.intervalMin * 60;
    state.promptActive = false;
    state.nextBurstMs = nowMs + 4000;
    state.burstActive = false;
    state.burstBlinkCount = 0;
  } else {
    state.targetEndMs = 0;
    state.promptActive = false;
    state.horizonRestActive = false;
    state.dryEyeAlertActive = false;
    state.burstActive = false;
  }
  return state;
}

export function startEyeGuardHorizonRest(state, nowMs = Date.now()) {
  state.promptActive = false;
  state.dryEyeAlertActive = false;
  state.horizonRestActive = true;
  state.horizonRestEndMs = nowMs + EYE_GUARD_REST_DURATION_SEC * 1000;
  state.horizonRestRemainingSec = EYE_GUARD_REST_DURATION_SEC;
  return state;
}

export function finishEyeGuardHorizonRest(state, nowMs = Date.now(), { countCompletion = true } = {}) {
  state.horizonRestActive = false;
  state.horizonRestEndMs = 0;
  state.horizonRestRemainingSec = EYE_GUARD_REST_DURATION_SEC;
  state.promptActive = false;
  if (countCompletion) {
    state.restsCompletedToday += 1;
  }
  if (state.enabled) {
    state.targetEndMs = nowMs + state.intervalMin * 60 * 1000;
    state.nextBreakSec = state.intervalMin * 60;
  }
  return state;
}

export function snoozeEyeGuardState(state, snoozeMin = EYE_GUARD_SNOOZE_MIN, nowMs = Date.now()) {
  const safeSnoozeMs = Math.max(60000, Math.round((Number(snoozeMin) || EYE_GUARD_SNOOZE_MIN) * 60000));
  state.promptActive = false;
  state.targetEndMs = nowMs + safeSnoozeMs;
  state.nextBreakSec = Math.ceil(safeSnoozeMs / 1000);
  return state;
}

/**
 * Advance wall-clock 20-20-20 timer & optional low-CPU camera blink burst evaluator.
 * Immune to browser background tab throttling because it diffs against `Date.now()`.
 */
export function stepEyeGuardState(
  state,
  { nowMs = Date.now(), blinkCompleted = false, cameraActive = false, previewOpen = false } = {}
) {
  const events = [];

  // 1. Active 20-second Horizon Rest countdown (wall-clock accurate)
  if (state.horizonRestActive) {
    const remMs = Math.max(0, state.horizonRestEndMs - nowMs);
    state.horizonRestRemainingSec = Math.ceil(remMs / 1000);
    if (remMs <= 0) {
      finishEyeGuardHorizonRest(state, nowMs, { countCompletion: true });
      events.push({ type: 'horizon-rest-complete' });
    }
    return { events, shouldSampleBlinkBurst: false };
  }

  if (!state.enabled) {
    return { events, shouldSampleBlinkBurst: false };
  }

  // 2. 20-minute wall-clock countdown
  if (!state.targetEndMs) {
    state.targetEndMs = nowMs + state.intervalMin * 60 * 1000;
  }
  const remBreakMs = Math.max(0, state.targetEndMs - nowMs);
  state.nextBreakSec = Math.ceil(remBreakMs / 1000);
  if (remBreakMs <= 0 && !state.promptActive) {
    state.promptActive = true;
    events.push({ type: 'eye-break-due' });
  }

  // 3. Low-CPU burst-sampled camera dry-eye blink check
  // Runs for 15 seconds every 3 minutes in background, or continuously when preview is open.
  let shouldSampleBlinkBurst = false;
  if (cameraActive) {
    if (!state.burstActive && (previewOpen || nowMs >= state.nextBurstMs)) {
      state.burstActive = true;
      state.burstStartMs = nowMs;
      state.burstBlinkCount = 0;
    }

    if (state.burstActive) {
      shouldSampleBlinkBurst = true;
      if (blinkCompleted) {
        state.burstBlinkCount += 1;
      }
      const burstElapsedMs = nowMs - state.burstStartMs;
      if (burstElapsedMs >= EYE_DRY_SAMPLE_WINDOW_MS) {
        const estimatedPerMin = Math.round((state.burstBlinkCount / (burstElapsedMs / 60000)));
        state.blinkRatePerMin = estimatedPerMin;
        state.burstActive = false;
        state.nextBurstMs = nowMs + (previewOpen ? 1000 : EYE_DRY_BURST_INTERVAL_MS);
        state.burstBlinkCount = 0;

        if (estimatedPerMin < EYE_DRY_BLINK_LOW_PER_MIN && nowMs >= state.dryEyeCooldownUntilMs) {
          state.dryEyeAlertActive = true;
          state.dryEyeCooldownUntilMs = nowMs + 6 * 60 * 1000;
          events.push({ type: 'dry-eye-low-blink', blinkRatePerMin: estimatedPerMin });
        }
      }
    }
  } else {
    state.burstActive = false;
    state.blinkRatePerMin = null;
  }

  return { events, shouldSampleBlinkBurst };
}
