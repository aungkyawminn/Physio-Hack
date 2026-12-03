/**
 * Physio Hack — Live Posture Guardian, Clinical Report Export & B2B Strain Radar Engine
 * 100% pure JavaScript (zero DOM/Vue dependencies) for deterministic unit testing.
 */

export const GUARDIAN_SENSITIVITY_OPTIONS = [
  { sec: 10, id: '10s' },
  { sec: 60, id: '1m' },
  { sec: 180, id: '3m' },
];

export const GUARDIAN_RESCUE_MAP = {
  shoulders: {
    zone: 'shoulders',
    protocolId: 'daily-desk-relief',
    stageId: 'shrug-drop',
  },
  neck: {
    zone: 'neck',
    protocolId: 'tech-neck-reset',
    stageId: 'cervical-tuck',
  },
  lean: {
    zone: 'lean',
    protocolId: 'lower-back-reset',
    stageId: 'thoracic-rotation',
  },
  distance: {
    zone: 'distance',
    protocolId: 'digital-eye-reset',
    stageId: 'eye-horizon-gaze',
  },
  aligned: {
    zone: 'aligned',
    protocolId: 'daily-desk-relief',
    stageId: 'shrug-drop',
  },
};

export const B2B_PLANS = {
  proMonthlyUsd: 4.99,
  proAnnualUsd: 39,
  teamSeatAnnualMonthlyUsd: 3.5,
  teamSeatMonthlyUsd: 4.5,
};

export const TEAM_RESET_PRESETS = [
  { id: '1030-1530', slots: ['10:30 AM', '3:30 PM'], days: 'Mon–Fri' },
  { id: '1100-1600', slots: ['11:00 AM', '4:00 PM'], days: 'Mon–Fri' },
  { id: '1400-1700', slots: ['2:00 PM', '5:00 PM'], days: 'Mon–Fri' },
];


/**
 * Evaluate webcam angle, eye-level placement, distance, and centering from upper-body metrics
 * (or overlay pose coordinates). Helps users spot low laptop cameras (looking up at chin),
 * high external webcams (looking down), or too-close/too-far framing before or during monitoring.
 */
export function evaluateCameraFraming(metrics, { framingWarning = '' } = {}) {
  if (framingWarning) {
    return {
      status: 'visibility',
      tone: 'amber',
      labelKey: 'guardian.camStatusAdjust',
      hintKey: 'guardian.camHintVisibility',
      pitchDeg: 0,
    };
  }
  if (!metrics) {
    return {
      status: 'optimal',
      tone: 'emerald',
      labelKey: 'guardian.camStatusOptimal',
      hintKey: 'guardian.camHintOptimal',
      pitchDeg: 0,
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

  let pitchProxy = Number(metrics.cameraPitchProxy);
  if (!Number.isFinite(pitchProxy)) {
    const noseY = Number(metrics.nose?.y ?? metrics.noseY);
    const earMidY = Number(metrics.earMidY);
    pitchProxy = Number.isFinite(noseY) && Number.isFinite(earMidY) ? (noseY - earMidY) / shoulderWidth : -0.02;
  }

  // Approximate camera pitch angle in degrees (negative = camera looking up / too low, positive = looking down / too high)
  const pitchDeg = Math.round(Math.max(-35, Math.min(35, pitchProxy * 110)));

  if (shoulderWidth > 0.54) {
    return {
      status: 'too-close',
      tone: 'amber',
      labelKey: 'guardian.camStatusTooClose',
      hintKey: 'guardian.camHintTooClose',
      pitchDeg,
    };
  }
  if (shoulderWidth < 0.15) {
    return {
      status: 'too-far',
      tone: 'amber',
      labelKey: 'guardian.camStatusTooFar',
      hintKey: 'guardian.camHintTooFar',
      pitchDeg,
    };
  }
  if (pitchProxy < -0.11 || eyeMidY < 0.16) {
    return {
      status: 'camera-low',
      tone: 'amber',
      labelKey: 'guardian.camStatusLow',
      hintKey: 'guardian.camHintLow',
      pitchDeg,
    };
  }
  if (pitchProxy > 0.16 || shoulderMidY > 0.79) {
    return {
      status: 'camera-high',
      tone: 'amber',
      labelKey: 'guardian.camStatusHigh',
      hintKey: 'guardian.camHintHigh',
      pitchDeg,
    };
  }
  if (Math.abs(shoulderMidX - 0.5) > 0.19) {
    return {
      status: 'off-center',
      tone: 'amber',
      labelKey: 'guardian.camStatusOffCenter',
      hintKey: 'guardian.camHintOffCenter',
      pitchDeg,
    };
  }

  return {
    status: 'optimal',
    tone: 'emerald',
    labelKey: 'guardian.camStatusOptimal',
    hintKey: 'guardian.camHintOptimal',
    pitchDeg,
  };
}

/**
 * Evaluate pre-start Posture Calibration readiness against the on-screen Eye & Shoulder wireframe.
 * Returns `isReady: true` ONLY when the camera perceives optimal eye-level framing, well-framed
 * shoulders, and balanced level posture relative to the laptop.
 */
export function evaluateCalibrationReadiness(
  metrics,
  { framingWarning = '', shoulderTiltThresholdDeg = 5 } = {}
) {
  const cameraFraming = evaluateCameraFraming(metrics, { framingWarning });

  if (framingWarning || !metrics) {
    return {
      isReady: false,
      status: 'aligning',
      checks: {
        eyesAligned: false,
        shouldersFramed: false,
        shouldersBalanced: false,
      },
      passedCount: 0,
      shoulderTiltDeg: 0,
      cameraFraming,
      promptKey: 'guardian.calPromptVisibility',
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
  const shoulderTiltDiff = Math.max(0, Number(metrics.shoulderTiltDiff) || 0);
  const shoulderTiltDeg = Math.min(
    45,
    Math.round((Math.atan2(shoulderTiltDiff, shoulderWidth) * 180) / Math.PI)
  );

  // 1. Eyes aligned inside wireframe eye-line band & camera pitch not steep
  const eyeBandOk = eyeMidY >= 0.2 && eyeMidY <= 0.44;
  const pitchOk =
    cameraFraming.status !== 'camera-low' && cameraFraming.status !== 'camera-high';
  const eyesAligned = eyeBandOk && pitchOk;

  // 2. Shoulders comfortably framed at arm's length and centered in wireframe
  const distanceOk = shoulderWidth >= 0.17 && shoulderWidth <= 0.52;
  const centerOk = Math.abs(shoulderMidX - 0.5) <= 0.16;
  const shoulderHeightOk = shoulderMidY >= 0.44 && shoulderMidY <= 0.76;
  const shouldersFramed = distanceOk && centerOk && shoulderHeightOk;

  // 3. Level shoulders & upright centered head stack
  const tiltOk = shoulderTiltDeg <= shoulderTiltThresholdDeg;
  const headStackOk = Math.abs(headOffsetX) / shoulderWidth <= 0.16;
  const shouldersBalanced = tiltOk && headStackOk;

  const passedCount =
    (eyesAligned ? 1 : 0) + (shouldersFramed ? 1 : 0) + (shouldersBalanced ? 1 : 0);
  const isReady = eyesAligned && shouldersFramed && shouldersBalanced;

  let promptKey = 'guardian.calPromptReady';
  if (!isReady) {
    if (cameraFraming.status === 'too-close') {
      promptKey = 'guardian.calPromptTooClose';
    } else if (cameraFraming.status === 'too-far') {
      promptKey = 'guardian.calPromptTooFar';
    } else if (!eyesAligned) {
      promptKey =
        cameraFraming.status === 'camera-high' || eyeMidY > 0.44
          ? 'guardian.calPromptEyesHigh'
          : 'guardian.calPromptEyesLow';
    } else if (!shouldersFramed) {
      promptKey = 'guardian.calPromptCenterShoulders';
    } else {
      promptKey = 'guardian.calPromptLevelShoulders';
    }
  }

  return {
    isReady,
    status: isReady ? 'ready' : 'aligning',
    checks: {
      eyesAligned,
      shouldersFramed,
      shouldersBalanced,
    },
    passedCount,
    shoulderTiltDeg,
    cameraFraming,
    promptKey,
  };
}

/**
 * Deterministic laptop-position presets for testing & previewing the Posture Calibration
 * wireframe overlay even without an active webcam.
 */
export function createSimulatedCalibrationMetrics(preset = 'optimal', wavePhase = 0) {
  const wobble = Math.sin(wavePhase) * 0.0025;

  if (preset === 'cam-low') {
    return {
      shoulderMidX: 0.5 + wobble,
      shoulderMidY: 0.46 + wobble,
      shoulderWidth: 0.28,
      shoulderTiltDiff: 0.004,
      earMidY: 0.24,
      earWidth: 0.096,
      earShoulderGap: 0.22,
      eyeMidY: 0.145 + wobble,
      cameraPitchProxy: -0.17,
      headOffsetY: 0.27,
      headOffsetX: 0,
      headForwardZ: -0.04,
      elbowSpread: 1.15,
    };
  }
  if (preset === 'tilted') {
    return {
      shoulderMidX: 0.52 + wobble,
      shoulderMidY: 0.57,
      shoulderWidth: 0.28,
      shoulderTiltDiff: 0.056, // ~11 degrees uneven shoulder tilt
      earMidY: 0.365,
      earWidth: 0.096,
      earShoulderGap: 0.205,
      eyeMidY: 0.335,
      cameraPitchProxy: -0.02,
      headOffsetY: 0.205,
      headOffsetX: 0.028,
      headForwardZ: -0.05,
      elbowSpread: 1.15,
    };
  }
  if (preset === 'too-close') {
    return {
      shoulderMidX: 0.5 + wobble,
      shoulderMidY: 0.64,
      shoulderWidth: 0.58, // Too close to lens
      shoulderTiltDiff: 0.006,
      earMidY: 0.36,
      earWidth: 0.145,
      earShoulderGap: 0.28,
      eyeMidY: 0.32,
      cameraPitchProxy: -0.01,
      headOffsetY: 0.28,
      headOffsetX: 0,
      headForwardZ: -0.11,
      elbowSpread: 1.15,
    };
  }

  // 'optimal': eyes cleanly inside the eye-line wireframe band, shoulders centered & level
  return {
    shoulderMidX: 0.5 + wobble * 0.4,
    shoulderMidY: 0.58 + wobble * 0.4,
    shoulderWidth: 0.3,
    shoulderTiltDiff: 0.003, // ~1 degree level
    earMidY: 0.362 + wobble * 0.4,
    earWidth: 0.096,
    earShoulderGap: 0.218,
    eyeMidY: 0.338 + wobble * 0.4,
    cameraPitchProxy: -0.02,
    headOffsetY: 0.22 + wobble * 0.4,
    headOffsetX: 0,
    headForwardZ: -0.05,
    elbowSpread: 1.15,
  };
}

/**
 * Evaluate a single live pose metrics frame against the user's calibrated 3s neutral baseline.
 * Detects 3 silent desk-strain patterns with camera-angle resilience:
 * 1. Shoulder Creep (tilt-resistant: prioritizes true ear-to-shoulder gap shortening over raw Y shift)
 * 2. Forward-Head Drift (angle-independent: blends apparent inter-ear width zoom with vertical drop & Z)
 * 3. Asymmetric Lean (crooked shoulder tilt or lateral trunk sway)
 */
export function evaluateGuardianSample(metrics, baseline) {
  if (!metrics || !baseline) {
    return {
      shoulderCreepPct: 0,
      forwardHeadPct: 0,
      asymmetricLeanPct: 0,
      strainScore: 0,
      dominantZone: 'aligned',
      severity: 'aligned',
      recommendedRescue: GUARDIAN_RESCUE_MAP.aligned,
    };
  }

  const refWidth = Math.max(0.08, baseline.shoulderWidth || 0.28);

  // 1. Tilt-resistant Shoulder Creep:
  // True upper-trapezius shrugging shortens the vertical gap between ears and shoulders,
  // whereas nudging a laptop lid shifts head and shoulders together without shrinking that gap.
  const rawLiftNorm = (baseline.shoulderMidY - metrics.shoulderMidY) / refWidth;
  const hasEarGap =
    Number.isFinite(Number(metrics.earShoulderGap)) &&
    Number.isFinite(Number(baseline.earShoulderGap));

  let effectiveLiftNorm = rawLiftNorm;
  if (hasEarGap) {
    const gapShrinkNorm = (baseline.earShoulderGap - metrics.earShoulderGap) / refWidth;
    if (gapShrinkNorm <= 0.015) {
      // Likely laptop-lid tilt or chair shift rather than real trapezius shrugging
      effectiveLiftNorm = Math.max(0, gapShrinkNorm) + Math.min(0.025, Math.max(0, rawLiftNorm) * 0.18);
    } else {
      effectiveLiftNorm = gapShrinkNorm * 0.8 + Math.max(0, rawLiftNorm) * 0.2;
    }
  }
  const shoulderCreepPct = Math.round(Math.max(0, Math.min(100, (effectiveLiftNorm / 0.14) * 100)));

  // 2. Angle-independent Forward-Head Drift:
  // Combines vertical head drop, MediaPipe Z protrusion, and apparent inter-ear width zoom
  // (head grows wider on camera when craning toward the screen regardless of high/low webcam pitch).
  const headDropNorm = (baseline.headOffsetY - metrics.headOffsetY) / refWidth;
  const forwardZDelta = (baseline.headForwardZ || -0.05) - (metrics.headForwardZ || -0.05);
  const baseEarW = Number(baseline.earWidth);
  const liveEarW = Number(metrics.earWidth);
  const earZoomRatio =
    Number.isFinite(baseEarW) && baseEarW > 0.03 && Number.isFinite(liveEarW) && liveEarW > 0.03
      ? Math.max(0, (liveEarW - baseEarW) / baseEarW)
      : 0;
  const headCombined =
    Math.max(0, headDropNorm * 0.72) +
    Math.max(0, forwardZDelta * 1.45) +
    earZoomRatio * 0.65;
  const forwardHeadPct = Math.round(Math.max(0, Math.min(100, (headCombined / 0.16) * 100)));

  // 3. Asymmetric lean: shoulder tilt differential + lateral trunk sway off neutral center
  const tiltNorm = (metrics.shoulderTiltDiff || 0) / refWidth;
  const swayNorm = Math.abs((metrics.shoulderMidX || 0.5) - (baseline.shoulderMidX || 0.5)) / refWidth;
  const leanCombined = tiltNorm * 1.15 + swayNorm * 0.75;
  const asymmetricLeanPct = Math.round(Math.max(0, Math.min(100, (leanCombined / 0.18) * 100)));

  const scores = [
    { zone: 'shoulders', pct: shoulderCreepPct },
    { zone: 'neck', pct: forwardHeadPct },
    { zone: 'lean', pct: asymmetricLeanPct },
  ];
  scores.sort((a, b) => b.pct - a.pct);

  const top = scores[0];
  const strainScore = top.pct;

  let severity = 'aligned';
  let dominantZone = 'aligned';
  if (strainScore >= 58) {
    severity = 'strain';
    dominantZone = top.zone;
  } else if (strainScore >= 32) {
    severity = 'mild';
    dominantZone = top.zone;
  }

  return {
    shoulderCreepPct,
    forwardHeadPct,
    asymmetricLeanPct,
    strainScore,
    dominantZone,
    severity,
    recommendedRescue: GUARDIAN_RESCUE_MAP[dominantZone] || GUARDIAN_RESCUE_MAP.aligned,
  };
}

/**
 * Create mutable Live Posture Guardian state machine for low-CPU (~1.5 FPS) background tracking.
 */
export function createGuardianMonitorState() {
  return {
    emaShoulderCreep: 0,
    emaForwardHead: 0,
    emaAsymmetricLean: 0,
    sustainedStrainSec: 0,
    cooldownSec: 0,
    activeZone: 'aligned',
    activeSeverity: 'aligned',
    alertActive: false,
    alertZone: null,
    alertRescue: null,
    episodesCount: 0,
  };
}

/**
 * Advance Posture Guardian state machine by dtSec (typically ~0.65s per low-CPU sample).
 * Triggers a calm whisper alert only after sustained strain crosses sensitivitySec.
 */
export function stepGuardianMonitor(state, sample, dtSec = 0.65, sensitivitySec = 60, nowMs = Date.now()) {
  const dt = Math.max(0.05, Math.min(5, Number(dtSec) || 0.65));
  const thresholdSec = Math.max(5, Number(sensitivitySec) || 60);
  const alpha = Math.min(0.65, dt * 0.65);

  state.emaShoulderCreep = Math.round(
    state.emaShoulderCreep * (1 - alpha) + (sample?.shoulderCreepPct || 0) * alpha
  );
  state.emaForwardHead = Math.round(
    state.emaForwardHead * (1 - alpha) + (sample?.forwardHeadPct || 0) * alpha
  );
  state.emaAsymmetricLean = Math.round(
    state.emaAsymmetricLean * (1 - alpha) + (sample?.asymmetricLeanPct || 0) * alpha
  );

  if (state.cooldownSec > 0) {
    state.cooldownSec = Math.max(0, state.cooldownSec - dt);
  }

  const ranked = [
    { zone: 'shoulders', pct: state.emaShoulderCreep },
    { zone: 'neck', pct: state.emaForwardHead },
    { zone: 'lean', pct: state.emaAsymmetricLean },
  ].sort((a, b) => b.pct - a.pct);

  const top = ranked[0];
  let severity = 'aligned';
  let dominantZone = 'aligned';
  if (top.pct >= 52) {
    severity = 'strain';
    dominantZone = top.zone;
  } else if (top.pct >= 28) {
    severity = 'mild';
    dominantZone = top.zone;
  }

  state.activeZone = dominantZone;
  state.activeSeverity = severity;

  let triggeredAlert = null;
  let newEpisode = null;

  if (severity === 'strain') {
    state.sustainedStrainSec = Math.min(thresholdSec * 2, state.sustainedStrainSec + dt);
    if (state.sustainedStrainSec >= thresholdSec && state.cooldownSec <= 0) {
      const rescue = GUARDIAN_RESCUE_MAP[dominantZone] || GUARDIAN_RESCUE_MAP.shoulders;
      state.alertActive = true;
      state.alertZone = dominantZone;
      state.alertRescue = rescue;
      state.cooldownSec = Math.max(25, Math.min(180, thresholdSec * 1.5));
      state.episodesCount += 1;

      newEpisode = {
        id: `grd_${nowMs}_${state.episodesCount}`,
        zone: dominantZone,
        peakPct: top.pct,
        durationSec: Math.round(state.sustainedStrainSec),
        timestampIso: new Date(nowMs).toISOString(),
        recommendedRescue: rescue,
      };
      triggeredAlert = newEpisode;
    }
  } else if (severity === 'mild') {
    state.sustainedStrainSec = Math.max(0, state.sustainedStrainSec - dt * 0.35);
  } else {
    state.sustainedStrainSec = Math.max(0, state.sustainedStrainSec - dt * 2.5);
    if (state.sustainedStrainSec <= 0 && state.alertActive) {
      // User self-corrected posture cleanly; clear active strain banner
      state.alertActive = false;
      state.alertZone = null;
      state.alertRescue = null;
    }
  }

  return {
    shoulderCreepPct: state.emaShoulderCreep,
    forwardHeadPct: state.emaForwardHead,
    asymmetricLeanPct: state.emaAsymmetricLean,
    strainScore: top.pct,
    dominantZone,
    severity,
    sustainedStrainSec: Math.round(state.sustainedStrainSec * 10) / 10,
    progressToAlertPct: Math.min(100, Math.round((state.sustainedStrainSec / thresholdSec) * 100)),
    alertActive: state.alertActive,
    alertZone: state.alertZone,
    alertRescue: state.alertRescue,
    triggeredAlert,
    newEpisode,
  };
}

/**
 * Generate realistic simulated upper-body metrics relative to baseline so users can
 * test Live Posture Guardian without an active webcam.
 */
export function createSimulatedGuardianMetrics(baseline, driftMode = 'aligned', wavePhase = 0) {
  const b = baseline || {
    shoulderMidX: 0.5,
    shoulderMidY: 0.56,
    shoulderWidth: 0.28,
    earMidY: 0.368,
    earWidth: 0.096,
    earShoulderGap: 0.192,
    eyeMidY: 0.34,
    cameraPitchProxy: -0.02,
    headOffsetY: 0.2,
    headOffsetX: 0,
    headForwardZ: -0.05,
    elbowSpread: 1.15,
  };
  const baseEarMidY = Number.isFinite(b.earMidY) ? b.earMidY : b.shoulderMidY - b.headOffsetY + 0.008;
  const baseEarWidth = Number.isFinite(b.earWidth) ? b.earWidth : 0.096;
  const baseEyeMidY = Number.isFinite(b.eyeMidY) ? b.eyeMidY : Math.max(0.18, baseEarMidY - 0.024);
  const baseGap = Number.isFinite(b.earShoulderGap) ? b.earShoulderGap : Math.max(0.05, b.shoulderMidY - baseEarMidY);
  const basePitch = Number.isFinite(b.cameraPitchProxy) ? b.cameraPitchProxy : -0.02;
  const wobble = Math.sin(wavePhase) * 0.003;

  if (driftMode === 'shoulders') {
    const lift = b.shoulderWidth * 0.115;
    const shoulderMidY = b.shoulderMidY - lift + wobble;
    return {
      shoulderMidX: b.shoulderMidX + wobble,
      shoulderMidY,
      shoulderWidth: b.shoulderWidth,
      shoulderTiltDiff: 0.005,
      earMidY: baseEarMidY,
      earWidth: baseEarWidth,
      earShoulderGap: Math.max(0.04, baseGap - lift + wobble),
      eyeMidY: baseEyeMidY,
      cameraPitchProxy: basePitch,
      headOffsetY: b.headOffsetY - b.shoulderWidth * 0.02,
      headOffsetX: b.headOffsetX,
      headForwardZ: b.headForwardZ,
    };
  }
  if (driftMode === 'neck') {
    return {
      shoulderMidX: b.shoulderMidX + wobble,
      shoulderMidY: b.shoulderMidY - b.shoulderWidth * 0.015,
      shoulderWidth: b.shoulderWidth,
      shoulderTiltDiff: 0.004,
      earMidY: baseEarMidY + b.shoulderWidth * 0.03,
      earWidth: baseEarWidth * 1.14,
      earShoulderGap: Math.max(0.04, baseGap - b.shoulderWidth * 0.015),
      eyeMidY: baseEyeMidY + b.shoulderWidth * 0.03,
      cameraPitchProxy: basePitch + 0.02,
      headOffsetY: b.headOffsetY - b.shoulderWidth * 0.09 + wobble,
      headOffsetX: b.headOffsetX,
      headForwardZ: b.headForwardZ - 0.04,
    };
  }
  if (driftMode === 'lean') {
    return {
      shoulderMidX: b.shoulderMidX + b.shoulderWidth * 0.14 + wobble,
      shoulderMidY: b.shoulderMidY,
      shoulderWidth: b.shoulderWidth,
      shoulderTiltDiff: b.shoulderWidth * 0.115,
      earMidY: baseEarMidY,
      earWidth: baseEarWidth,
      earShoulderGap: baseGap,
      eyeMidY: baseEyeMidY,
      cameraPitchProxy: basePitch,
      headOffsetY: b.headOffsetY - b.shoulderWidth * 0.02,
      headOffsetX: b.headOffsetX + 0.03,
      headForwardZ: b.headForwardZ,
    };
  }

  if (driftMode === 'distance') {
    return {
      shoulderMidX: b.shoulderMidX + wobble,
      shoulderMidY: b.shoulderMidY + b.shoulderWidth * 0.02,
      shoulderWidth: b.shoulderWidth * 1.32,
      shoulderTiltDiff: 0.005,
      earMidY: baseEarMidY + b.shoulderWidth * 0.015,
      earWidth: baseEarWidth * 1.28,
      earShoulderGap: baseGap,
      eyeMidY: baseEyeMidY + b.shoulderWidth * 0.015,
      cameraPitchProxy: basePitch,
      headOffsetY: b.headOffsetY - b.shoulderWidth * 0.02,
      headOffsetX: b.headOffsetX,
      headForwardZ: b.headForwardZ - 0.06,
    };
  }

  return {
    shoulderMidX: b.shoulderMidX + wobble * 0.5,
    shoulderMidY: b.shoulderMidY + wobble * 0.5,
    shoulderWidth: b.shoulderWidth,
    shoulderTiltDiff: 0.003,
    earMidY: baseEarMidY + wobble * 0.5,
    earWidth: baseEarWidth,
    earShoulderGap: baseGap,
    eyeMidY: baseEyeMidY + wobble * 0.5,
    cameraPitchProxy: basePitch,
    headOffsetY: b.headOffsetY + wobble * 0.5,
    headOffsetX: b.headOffsetX,
    headForwardZ: b.headForwardZ,
  };
}

/**
 * Aggregate Posture Guardian strain episodes & self-reported stiffness check-ins for Clinical Report.
 */
export function summarizeGuardianHistory(episodes = [], stiffnessLogs = []) {
  const epList = Array.isArray(episodes) ? episodes : [];
  const counts = { shoulders: 0, neck: 0, lean: 0, distance: 0 };
  for (let i = 0; i < epList.length; i += 1) {
    const z = epList[i]?.zone;
    if (z && Object.prototype.hasOwnProperty.call(counts, z)) {
      counts[z] += 1;
    }
  }

  let topZone = 'none';
  let topCount = 0;
  Object.entries(counts).forEach(([zone, count]) => {
    if (count > topCount) {
      topZone = zone;
      topCount = count;
    }
  });

  const logs = Array.isArray(stiffnessLogs) ? stiffnessLogs : [];
  const validLogs = logs.filter(
    (l) => typeof l?.beforeScore === 'number' && typeof l?.afterScore === 'number'
  );
  const avgReliefPoints =
    validLogs.length > 0
      ? Math.round(
          (validLogs.reduce((sum, l) => sum + (l.beforeScore - l.afterScore), 0) / validLogs.length) * 10
        ) / 10
      : 0;

  return {
    totalEpisodes: epList.length,
    counts,
    topZone,
    topCount,
    stiffnessCheckIns: validLogs.length,
    avgReliefPoints,
  };
}

function escapeCsvCell(value) {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula triggers on text fields while keeping numeric values intact
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

/**
 * Build a clean RFC-4180 CSV clinical posture export suitable for physiotherapists,
 * ergonomic coaches, or personal spreadsheets.
 */
export function buildClinicalCsv({
  memberName = 'Physio Hack Member',
  sessions = [],
  guardianEpisodes = [],
  stiffnessLogs = [],
  avgSymmetry = 0,
  avgHoldVariance = 0,
  avgTensionDropPct = 0,
  eyeRestsCompletedToday = 0,
  latestAudit = null,
  activeTrack = null,
} = {}) {
  const rows = [];
  const guardianSummary = summarizeGuardianHistory(guardianEpisodes, stiffnessLogs);
  const eyeSessionsCount = (Array.isArray(sessions) ? sessions : []).filter(
    (s) =>
      s?.protocolId === 'digital-eye-reset' ||
      s?.protocolId === 'horizon-lantern-gaze' ||
      s?.protocolId === 'eye-neck-reset'
  ).length;

  rows.push(['Physio Hack — Clinical Posture & Recovery Export']);
  rows.push(['Member', memberName]);
  rows.push(['Generated At (UTC)', new Date().toISOString()]);
  rows.push(['Total Sessions', sessions.length]);
  rows.push(['Eye Health Sessions Completed', eyeSessionsCount]);
  rows.push(['20-20-20 Horizon Rests Today', Math.max(0, Math.round(Number(eyeRestsCompletedToday) || 0))]);
  rows.push(['Average L/R Symmetry (%)', avgSymmetry]);
  rows.push(['Average Hold Stability Variance (+/- %)', avgHoldVariance]);
  rows.push(['Average True Tension Drop (%)', avgTensionDropPct]);
  rows.push(['Posture Guardian Strain Episodes', guardianSummary.totalEpisodes]);
  rows.push(['Top Posture Strain Trigger', guardianSummary.topZone]);
  rows.push(['Average Self-Reported Stiffness Relief (1-5 scale)', guardianSummary.avgReliefPoints]);
  if (latestAudit && typeof latestAudit.score === 'number') {
    rows.push(['Latest Workstation Setup Score (/100)', latestAudit.score]);
    rows.push(['Workstation Camera Pitch (deg)', latestAudit.pitchDeg ?? 0]);
    rows.push([
      'Workstation Audit Findings',
      Array.isArray(latestAudit.recommendations) ? latestAudit.recommendations.join('; ') : '',
    ]);
  }
  if (activeTrack && activeTrack.trackId) {
    rows.push(['Active 7-Day Recovery Track', activeTrack.trackId]);
    rows.push([
      '7-Day Track Progress',
      `${Array.isArray(activeTrack.completedDayKeys) ? activeTrack.completedDayKeys.length : 0}/7 days (${activeTrack.status || 'active'})`,
    ]);
    rows.push([
      '7-Day Track Stiffness Shift (Day 1 -> Latest)',
      `${activeTrack.baselineStiffness ?? 3} -> ${activeTrack.latestStiffness ?? 3}`,
    ]);
  }
  rows.push([]);
  rows.push([
    'Session Date',
    'Protocol',
    'Input Mode',
    'Duration (sec)',
    'Exercises Completed',
    'Form Accuracy (%)',
    'L/R Symmetry (%)',
    'Hold Variance (+/- %)',
    'Tension Drop (%)',
    'Estimated Burn (kcal)',
    'Standing Reset',
  ]);

  (Array.isArray(sessions) ? sessions : []).forEach((s) => {
    rows.push([
      s.completedAtIso || '',
      s.protocolId || 'daily-desk-relief',
      s.inputMode || 'simulated',
      s.durationSec ?? 0,
      s.exercisesCompleted ?? 0,
      s.formAccuracy ?? 0,
      s.symmetryIndex ?? 0,
      s.holdStabilityVariance ?? 0,
      typeof s.tensionDropPct === 'number' ? s.tensionDropPct : '',
      Number(s.estimatedCalories || 0).toFixed(1),
      s.standingResetCompleted ? 'Yes' : 'No',
    ]);
  });

  if (guardianEpisodes.length > 0) {
    rows.push([]);
    rows.push(['Posture Guardian Strain Log']);
    rows.push(['Timestamp', 'Strain Zone', 'Peak Strain (%)', 'Sustained Duration (sec)', 'Recommended Protocol']);
    guardianEpisodes.slice(0, 30).forEach((ep) => {
      rows.push([
        ep.timestampIso || '',
        ep.zone || '',
        ep.peakPct ?? 0,
        ep.durationSec ?? 0,
        ep.recommendedRescue?.protocolId || 'daily-desk-relief',
      ]);
    });
  }

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}

/**
 * Calculate B2B team pricing with volume-friendly annual savings.
 */
export function calculateB2BEstimate(seats = 25, billing = 'annual') {
  const safeSeats = Math.max(10, Math.min(500, Math.round(Number(seats) || 25)));
  const isAnnual = billing !== 'monthly';
  const perSeatMonthly = isAnnual ? B2B_PLANS.teamSeatAnnualMonthlyUsd : B2B_PLANS.teamSeatMonthlyUsd;
  const monthlyTotal = Math.round(safeSeats * perSeatMonthly * 100) / 100;
  const annualTotal = Math.round(monthlyTotal * 12 * 100) / 100;
  const annualSavings = isAnnual
    ? Math.round(safeSeats * (B2B_PLANS.teamSeatMonthlyUsd - B2B_PLANS.teamSeatAnnualMonthlyUsd) * 12)
    : 0;

  return {
    seats: safeSeats,
    billing: isAnnual ? 'annual' : 'monthly',
    perSeatMonthly,
    monthlyTotal,
    annualTotal,
    annualSavings,
  };
}

/**
 * Compute real-time Live Camera Overlay geometry, directional correction vectors,
 * alignment score, shoulder tilt degrees, and active instructional step for Posture Guardian.
 * 100% pure JavaScript (zero DOM/Vue dependencies) for deterministic unit testing.
 */
export function computeGuardianOverlayFeedback({
  active = false,
  calibrating = false,
  calibrationPct = 0,
  mode = 'simulated',
  severity = 'aligned',
  dominantZone = 'aligned',
  strainScore = 0,
  framingWarning = '',
  cameraFraming = null,
  livePose = null,
  baseline = null,
} = {}) {
  const isMirrored = mode === 'camera' || calibrating;
  const clamp01 = (v, fallback) => {
    const num = Number(v);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0.05, Math.min(0.95, num));
  };
  const mapX = (nx, fallback = 0.5) => {
    const c = clamp01(nx, fallback);
    return Math.round((isMirrored ? 1 - c : c) * 1000) / 10;
  };
  const mapY = (ny, fallback = 0.5) => {
    const c = clamp01(ny, fallback);
    return Math.round(c * 56.25 * 10) / 10;
  };

  const baseMidYNorm = clamp01(baseline?.shoulderMidY, 0.56);
  const baseHeadOffsetNorm = Math.max(0.1, Math.min(0.35, Number(baseline?.headOffsetY) || 0.2));
  const baseY = mapY(baseMidYNorm, 0.56);
  const targetHeadY = mapY(Math.max(0.12, baseMidYNorm - baseHeadOffsetNorm), 0.36);

  const hasPose = Boolean(livePose && Number.isFinite(Number(livePose.leftShoulderX)));
  const lsX = hasPose ? mapX(livePose.leftShoulderX, 0.36) : 36;
  const lsY = hasPose ? mapY(livePose.leftShoulderY, baseMidYNorm) : baseY;
  const rsX = hasPose ? mapX(livePose.rightShoulderX, 0.64) : 64;
  const rsY = hasPose ? mapY(livePose.rightShoulderY, baseMidYNorm) : baseY;
  const noseX = hasPose ? mapX(livePose.noseX, 0.5) : 50;
  const noseY = hasPose ? mapY(livePose.noseY, baseMidYNorm - baseHeadOffsetNorm) : targetHeadY;
  const leX = hasPose ? mapX(livePose.leftEarX, 0.45) : noseX - 4.8;
  const leY = hasPose ? mapY(livePose.leftEarY, (livePose.noseY ?? 0.36) + 0.008) : noseY + 0.5;
  const reX = hasPose ? mapX(livePose.rightEarX, 0.55) : noseX + 4.8;
  const reY = hasPose ? mapY(livePose.rightEarY, (livePose.noseY ?? 0.36) + 0.008) : noseY + 0.5;
  const midX = Math.round(((lsX + rsX) / 2) * 10) / 10;
  const midY = Math.round(((lsY + rsY) / 2) * 10) / 10;

  // Derive camera angle/framing state from provided cameraFraming or livePose coordinates
  let resolvedFraming = cameraFraming;
  if (!resolvedFraming) {
    if (hasPose) {
      const rawShoulderWidth = Math.max(
        0.06,
        Math.hypot(
          Number(livePose.rightShoulderX) - Number(livePose.leftShoulderX),
          Number(livePose.rightShoulderY) - Number(livePose.leftShoulderY)
        )
      );
      const rawEarMidY =
        (Number(livePose.leftEarY ?? (livePose.noseY + 0.008)) +
          Number(livePose.rightEarY ?? (livePose.noseY + 0.008))) /
        2;
      resolvedFraming = evaluateCameraFraming(
        {
          shoulderWidth: rawShoulderWidth,
          shoulderMidX: (Number(livePose.leftShoulderX) + Number(livePose.rightShoulderX)) / 2,
          shoulderMidY: (Number(livePose.leftShoulderY) + Number(livePose.rightShoulderY)) / 2,
          noseY: Number(livePose.noseY),
          earMidY: rawEarMidY,
          eyeMidY: Number.isFinite(Number(livePose.eyeMidY))
            ? Number(livePose.eyeMidY)
            : Math.min(Number(livePose.noseY), rawEarMidY) - 0.018,
        },
        { framingWarning }
      );
    } else {
      resolvedFraming = evaluateCameraFraming(null, { framingWarning });
    }
  }

  // Real-time shoulder tilt angle in degrees (positive = visual right side lower than left)
  const dx = Math.max(1, Math.abs(rsX - lsX));
  const dy = Math.abs(rsY - lsY);
  const shoulderTiltDeg = Math.min(45, Math.round((Math.atan2(dy, dx) * 180) / Math.PI));

  // Higher shoulder side in visual SVG coordinates (smaller Y = higher on screen)
  const higherShoulderSide = lsY <= rsY ? 'left' : 'right';

  const safeStrain = Math.max(0, Math.min(100, Math.round(Number(strainScore) || 0)));
  const alignmentScore = active ? Math.max(0, 100 - safeStrain) : 100;

  let guidePhase = 'ready';
  let activeStepIndex = 0;
  let cueKey = 'guardian.cueReady';
  let cueTone = 'neutral';
  let vectorType = 'none';
  let strokeColor = '#10B981';

  const hasAngleIssue = resolvedFraming.status !== 'optimal' && resolvedFraming.status !== 'visibility';

  if (calibrating) {
    guidePhase = 'calibrating';
    activeStepIndex = 1;
    cueKey = hasAngleIssue ? resolvedFraming.hintKey : 'guardian.cueCalibrating';
    cueTone = hasAngleIssue ? 'amber' : 'emerald';
    vectorType = 'anchor';
    strokeColor = hasAngleIssue ? '#F59E0B' : '#34D399';
  } else if (framingWarning) {
    guidePhase = 'framing';
    activeStepIndex = 0;
    cueKey = 'guardian.cueFraming';
    cueTone = 'amber';
    vectorType = 'frame';
    strokeColor = '#F59E0B';
  } else if (!active) {
    guidePhase = 'ready';
    activeStepIndex = 0;
    cueKey = 'guardian.cueReady';
    cueTone = 'neutral';
    vectorType = 'none';
    strokeColor = '#10B981';
  } else if (severity === 'strain' || severity === 'mild') {
    guidePhase = 'correcting';
    activeStepIndex = 2;
    cueTone = severity === 'strain' ? 'rose' : 'amber';
    strokeColor = severity === 'strain' ? '#F43F5E' : '#F59E0B';

    if (dominantZone === 'shoulders') {
      cueKey = 'guardian.cueShoulders';
      vectorType = 'drop-shoulders';
    } else if (dominantZone === 'neck') {
      cueKey = 'guardian.cueNeck';
      vectorType = 'retract-chin';
    } else {
      cueKey = 'guardian.cueLean';
      vectorType = 'level-shoulders';
    }
  } else if (hasAngleIssue) {
    guidePhase = 'aligned';
    activeStepIndex = 2;
    cueKey = resolvedFraming.hintKey;
    cueTone = 'amber';
    vectorType = 'aligned';
    strokeColor = '#10B981';
  } else {
    guidePhase = 'aligned';
    activeStepIndex = 2;
    cueKey = 'guardian.cueAligned';
    cueTone = 'emerald';
    vectorType = 'aligned';
    strokeColor = '#10B981';
  }

  return {
    guidePhase,
    activeStepIndex,
    calibrationPct: Math.max(0, Math.min(100, Math.round(Number(calibrationPct) || 0))),
    alignmentScore,
    shoulderTiltDeg,
    higherShoulderSide,
    strokeColor,
    cameraFraming: resolvedFraming,
    cue: {
      key: cueKey,
      tone: cueTone,
      vectorType,
    },
    geometry: {
      hasPose,
      baseY,
      targetHeadY,
      noseX,
      noseY,
      leX,
      leY,
      reX,
      reY,
      lsX,
      lsY,
      rsX,
      rsY,
      midX,
      midY,
    },
  };
}

