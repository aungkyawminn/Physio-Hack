/**
 * Physio Hack — Zen Bamboo Archery Pure-JS Simulation Engine
 * 100% decoupled from Vue/DOM so neutral calibration, scapular W-retraction bow draw,
 * anti-jerk guard, 1.8s isometric steady hold, curved cedar arrow flight, concentric
 * washi target scoring, and autogenic shrug-drop Cloud Wind-Bell bonuses are
 * deterministically unit-testable.
 *
 * Clinical Upper-Body Recovery Loop:
 *  - 3-second Neutral Posture Calibration captures personal resting shoulder width,
 *    elbow spread, ear-shoulder gap, and horizontal center (skipped immediately in
 *    Simulated Mode or via explicit skipCalibration()).
 *  - Scapular W-Retraction / Chest Opening -> smoothly bends the laminated bamboo bow.
 *  - Anti-Jerk Velocity Guard -> penalizes sudden yanking with gentle coaching instead
 *    of rewarding twitching.
 *  - 1.8s Isometric Steady Hold -> converges the golden Focus Ring and unlocks
 *    steady-hold clarity (+Hero HP & precision bonus).
 *  - Soft Muscle Release -> looses a cedar arrow along a graceful curved arc.
 *  - Autogenic Shrug-Drop Reset -> rings the overhead golden Cloud Wind-Bell to melt
 *    upper-trapezius tension.
 */
import { calculateEstimatedCalories } from './physioEngine.js';

export const ARCHERY_CALIBRATION_SEC = 3.0;
export const ARCHERY_HOLD_TARGET_SEC = 1.8;

export const BAMBOO_ARCHERY_DEFAULTS = {
  durationSec: 90,
  metValue: 2.1,
  calibrationSec: ARCHERY_CALIBRATION_SEC,
  holdTargetSec: ARCHERY_HOLD_TARGET_SEC,
  drawHoldThreshold: 0.72,
  minReleasePeakTension: 0.52,
  releaseDropThreshold: 0.34,
  jerkDrawRateThreshold: 3.6,
  maxTargets: 6,
  maxArrows: 10,
  maxRipples: 24,
  maxLeaves: 72,
  maxFloaters: 16,
  comboDecaySec: 12.0,
  arrowFlightSec: 0.44,
  windBellIntervalSec: 20.0,
  windBellFirstSpawnSec: 12.0,
  windBellDurationSec: 11.5,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createRng(seed = 7077) {
  let s = (Number(seed) || 7077) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Average neutral shoulder/elbow posture samples into a personal calibration baseline.
 */
export function buildArcheryBaseline(samples = []) {
  if (!Array.isArray(samples) || samples.length === 0) {
    return {
      shoulderMidX: 0.5,
      shoulderMidY: 0.56,
      shoulderWidth: 0.28,
      earShoulderGap: 0.19,
      elbowSpread: 1.15,
      rotationProxy: 0,
      calibrated: false,
    };
  }
  const avg = (key, fallback) => {
    let sum = 0;
    let count = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const val = samples[i]?.[key];
      if (Number.isFinite(val)) {
        sum += val;
        count += 1;
      }
    }
    return count > 0 ? sum / count : fallback;
  };

  return {
    shoulderMidX: clamp(avg('shoulderMidX', 0.5), 0.2, 0.8),
    shoulderMidY: clamp(avg('shoulderMidY', 0.56), 0.2, 0.85),
    shoulderWidth: clamp(avg('shoulderWidth', 0.28), 0.12, 0.65),
    earShoulderGap: clamp(avg('earShoulderGap', 0.19), 0.06, 0.45),
    elbowSpread: clamp(avg('elbowSpread', 1.15), 0.65, 2.1),
    rotationProxy: clamp(avg('rotationProxy', 0), -0.6, 0.6),
    calibrated: true,
  };
}

/**
 * Convert live upper-body PoseMetrics + neutral baseline into normalized archery controls.
 */
export function extractArcheryPoseSignal(poseMetrics, baseline = null) {
  if (!poseMetrics) {
    return {
      detected: false,
      drawTarget: 0,
      aimOffsetX: 0,
      aimOffsetY: 0,
      shrugLevel: 0,
      symmetryPct: 92,
      elbowsVisible: false,
    };
  }

  const base = baseline || buildArcheryBaseline([]);

  // Primary clinical signal: Scapular W-Retraction widens elbowSpread above neutral baseline.
  const elbowDelta = (poseMetrics.elbowSpread ?? base.elbowSpread) - base.elbowSpread;
  const elbowDraw = clamp(elbowDelta / 0.34, 0, 1);

  // Secondary fallback for tight laptop framing: chest opening subtly expands apparent shoulderWidth
  // and lowers shoulder height slightly as scapulae retract down & back.
  const widthDeltaRatio =
    ((poseMetrics.shoulderWidth ?? base.shoulderWidth) - base.shoulderWidth) /
    Math.max(0.12, base.shoulderWidth);
  const widthDraw = clamp(widthDeltaRatio / 0.12, 0, 1);

  const drawTarget = poseMetrics.elbowsVisible
    ? clamp(Math.max(elbowDraw, widthDraw * 0.72), 0, 1)
    : clamp(Math.max(elbowDraw * 0.65, widthDraw), 0, 1);

  // Smooth left/right aim via gentle torso lean or subtle thoracic turn
  const leanX = ((poseMetrics.shoulderMidX ?? base.shoulderMidX) - base.shoulderMidX) / 0.095;
  const rotX = ((poseMetrics.rotationProxy ?? base.rotationProxy) - base.rotationProxy) * 1.45;
  const aimOffsetX = clamp(leanX * 0.72 + rotX * 0.58, -1, 1);

  // Subtle vertical aim adjustment from gentle upright posture lift
  const verticalLift =
    (base.shoulderMidY - (poseMetrics.shoulderMidY ?? base.shoulderMidY)) /
    Math.max(0.08, base.shoulderWidth * 0.35);
  const aimOffsetY = clamp(verticalLift * 0.35, -0.6, 0.6);

  // Shrug-up (+1) and autogenic trapezius melt (-1) via ear-to-shoulder distance change
  const gapDelta = base.earShoulderGap - (poseMetrics.earShoulderGap ?? base.earShoulderGap);
  const shrugLevel = clamp(gapDelta / Math.max(0.045, base.shoulderWidth * 0.21), -1, 1);

  return {
    detected: true,
    drawTarget,
    aimOffsetX,
    aimOffsetY,
    shrugLevel,
    symmetryPct: clamp(Math.round(poseMetrics.symmetryPct ?? 92), 45, 100),
    elbowsVisible: Boolean(poseMetrics.elbowsVisible),
  };
}

// Peaceful curated target lanes across 3 bamboo grove depth planes (0 = near, 1 = mid, 2 = far)
const TARGET_PRESETS = [
  { depth: 0, baseX: 0.30, baseY: 0.42, radius: 0.088, driftAmp: 0.045, driftSpeed: 0.48 },
  { depth: 1, baseX: 0.66, baseY: 0.35, radius: 0.074, driftAmp: 0.062, driftSpeed: 0.54 },
  { depth: 0, baseX: 0.50, baseY: 0.40, radius: 0.086, driftAmp: 0.055, driftSpeed: 0.44 },
  { depth: 2, baseX: 0.38, baseY: 0.30, radius: 0.064, driftAmp: 0.075, driftSpeed: 0.58 },
  { depth: 1, baseX: 0.72, baseY: 0.38, radius: 0.075, driftAmp: 0.052, driftSpeed: 0.50 },
  { depth: 2, baseX: 0.56, baseY: 0.31, radius: 0.066, driftAmp: 0.068, driftSpeed: 0.56 },
];

export function createBambooArcheryEngine({
  durationSec = BAMBOO_ARCHERY_DEFAULTS.durationSec,
  startingHp = 60,
  seed = Date.now(),
  skipCalibrationOnStart = false,
  config = null,
} = {}) {
  const cfg = { ...BAMBOO_ARCHERY_DEFAULTS, ...(config || {}) };
  const rand = createRng(seed);
  const safeDuration = Math.max(15, Math.min(600, Number(durationSec) || BAMBOO_ARCHERY_DEFAULTS.durationSec));
  const safeStartHp = clamp(Math.round(Number(startingHp) ?? 60), 0, 100);

  // Neutral calibration state (3s in camera mode; auto-skipped in simulated mode)
  let calibrating = !skipCalibrationOnStart;
  let calibrationElapsed = 0;
  const calibrationSamples = [];
  let baseline = buildArcheryBaseline([]);

  // Bow & aim state
  let aimX = 0.5;
  let aimY = 0.39;
  let prevAimX = 0.5;
  let prevAimY = 0.39;
  let drawTension = 0; // 0..1 smoothed bow flex
  let prevRawDraw = 0;
  let peakDrawTension = 0;
  let drawState = 'idle'; // 'idle' | 'drawing' | 'holding' | 'releasing'
  let holdElapsedSec = 0;
  let holdProgress = 0; // 0..1 toward steady lock
  let steadyReady = false;
  let focusRing = 0; // 0..1 convergence of aiming reticle
  let stringVibration = 0; // 0..1 damped bowstring vibration after release
  let bowRecoil = 0; // 0..1 soft cedar limb follow-through
  let drawSoundSent = false;
  let releaseCooldown = 0;

  // Autogenic shrug-drop Cloud Wind-Bell state
  let windBell = {
    active: false,
    x: 0.5,
    y: 0.16,
    life: 0,
    maxLife: cfg.windBellDurationSec,
    swayPhase: 0,
    ringFlash: 0,
    shrugCharge: 0, // 0..1 tracks slow shrug-up before drop
    shrugPeakArmed: false,
  };
  let nextWindBellAt = cfg.windBellFirstSpawnSec;

  // Simulated fallback controls (keyboard + mouse + touch buttons)
  const sim = {
    aimLeft: false,
    aimRight: false,
    aimUp: false,
    aimDown: false,
    drawBow: false,
    shrugDrop: false,
    pointerActive: false,
    pointerX: 0.5,
    pointerY: 0.39,
  };
  let simDrawCharge = 0;
  let simShrugTimer = 0;

  // Pooled entities
  const targets = Array.from({ length: cfg.maxTargets }, (_, id) => ({
    id,
    active: false,
    depth: 0,
    baseX: 0.5,
    baseY: 0.38,
    x: 0.5,
    y: 0.38,
    radius: 0.08,
    driftAmp: 0.05,
    driftSpeed: 0.5,
    phase: rand() * Math.PI * 2,
    swayAngle: 0,
    hitFlash: 0,
    fadeOut: 0,
    hitRing: '',
    scale: 1,
    spawnAge: 0,
  }));

  const arrows = Array.from({ length: cfg.maxArrows }, (_, id) => ({
    id,
    active: false,
    startX: 0.5,
    startY: 0.86,
    targetX: 0.5,
    targetY: 0.38,
    x: 0.5,
    y: 0.86,
    prevX: 0.5,
    prevY: 0.86,
    t: 0,
    duration: cfg.arrowFlightSec,
    arcHeight: 0.12,
    wasSteady: false,
    drawPower: 0.8,
    lodged: false,
    lodgeLife: 0,
  }));

  const ripples = Array.from({ length: cfg.maxRipples }, () => ({
    active: false,
    x: 0.5,
    y: 0.4,
    radius: 0.015,
    maxRadius: 0.18,
    life: 0,
    maxLife: 0.85,
    hue: 42,
  }));

  const leaves = Array.from({ length: cfg.maxLeaves }, () => ({
    active: false,
    x: 0.5,
    y: 0.3,
    vx: 0,
    vy: 0,
    rot: 0,
    vRot: 0,
    life: 0,
    maxLife: 1.4,
    size: 6,
    hue: 122,
  }));

  const floaters = Array.from({ length: cfg.maxFloaters }, () => ({
    active: false,
    x: 0.5,
    y: 0.38,
    vy: -0.065,
    life: 0,
    maxLife: 1.25,
    text: '',
    tone: 'emerald', // 'emerald' | 'amber' | 'sky'
  }));

  let arrowCursor = 0;
  let rippleCursor = 0;
  let leafCursor = 0;
  let floaterCursor = 0;
  let presetCursor = 0;

  // Session counters & physiological stats
  let elapsedSec = 0;
  let remainingSec = safeDuration;
  let finished = false;
  let score = 0;
  let combo = 1;
  let bestCombo = 1;
  let comboTimer = 0;
  let circulationWarmth = 22;
  let peakWarmthPct = 22;
  let liveHeroHp = safeStartHp;
  let totalHpHealed = 0;
  let arrowsFired = 0;
  let targetsHit = 0;
  let bullseyes = 0;
  let steadyHolds = 0;
  let windBells = 0;
  let jerkyEvents = 0;
  let calmCooldown = 0;
  let breezeFlash = 0;
  let symmetrySamples = 0;
  let symmetrySum = 0;
  let smoothSamples = 0;
  let smoothSum = 0;
  let lastSymmetryPct = 94;
  let lastPoseDetected = false;
  let lastInputMode = 'camera';

  function emitRipple(x, y, maxRadius, hue) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripples.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 0.014;
    r.maxRadius = maxRadius;
    r.maxLife = 0.85;
    r.life = r.maxLife;
    r.hue = hue;
  }

  function emitLeaves(x, y, count, hue = 124, spreadSpeed = 0.2) {
    for (let i = 0; i < count; i += 1) {
      const l = leaves[leafCursor];
      leafCursor = (leafCursor + 1) % leaves.length;
      const angle = (Math.PI * 2 * i) / Math.max(1, count) + (rand() - 0.5) * 0.6;
      const speed = spreadSpeed * (0.45 + rand() * 0.75);
      l.active = true;
      l.x = x;
      l.y = y;
      l.vx = Math.cos(angle) * speed;
      l.vy = Math.sin(angle) * speed - 0.04;
      l.rot = rand() * Math.PI * 2;
      l.vRot = (rand() - 0.5) * 5.2;
      l.maxLife = 0.95 + rand() * 0.75;
      l.life = l.maxLife;
      l.size = 4.5 + rand() * 5.0;
      l.hue = hue + (rand() - 0.5) * 24;
    }
  }

  function emitFloater(x, y, text, tone = 'emerald') {
    const f = floaters[floaterCursor];
    floaterCursor = (floaterCursor + 1) % floaters.length;
    f.active = true;
    f.x = clamp(x, 0.14, 0.86);
    f.y = clamp(y, 0.14, 0.78);
    f.vy = -0.068;
    f.maxLife = 1.25;
    f.life = f.maxLife;
    f.text = text;
    f.tone = tone;
  }

  function healHero(amount) {
    const delta = Math.max(0, Math.round(amount));
    if (delta <= 0) return 0;
    const before = liveHeroHp;
    liveHeroHp = Math.min(100, liveHeroHp + delta);
    const actual = liveHeroHp - before;
    totalHpHealed += actual;
    return actual;
  }

  function spawnTarget(presetOverride = null) {
    const slot = targets.find((t) => !t.active);
    if (!slot) return null;
    const preset = presetOverride || TARGET_PRESETS[presetCursor % TARGET_PRESETS.length];
    presetCursor += 1;

    // Avoid direct overlap with existing active targets
    let baseX = preset.baseX;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const collides = targets.some(
        (other) => other.active && Math.abs(other.baseX - baseX) < 0.15 && Math.abs(other.baseY - preset.baseY) < 0.11
      );
      if (!collides) break;
      baseX = clamp(0.24 + rand() * 0.52, 0.22, 0.78);
    }

    slot.active = true;
    slot.depth = preset.depth;
    slot.baseX = baseX;
    slot.baseY = preset.baseY;
    slot.x = baseX;
    slot.y = preset.baseY;
    slot.radius = preset.radius;
    slot.driftAmp = preset.driftAmp;
    slot.driftSpeed = preset.driftSpeed;
    slot.phase = rand() * Math.PI * 2;
    slot.swayAngle = 0;
    slot.hitFlash = 0;
    slot.fadeOut = 0;
    slot.hitRing = '';
    slot.scale = 0.2;
    slot.spawnAge = 0;
    return slot;
  }

  function ensureActiveTargets() {
    let activeCount = 0;
    for (let i = 0; i < targets.length; i += 1) {
      if (targets[i].active && targets[i].fadeOut === 0) activeCount += 1;
    }
    while (activeCount < 3) {
      const created = spawnTarget();
      if (!created) break;
      activeCount += 1;
    }
  }

  // Seed initial 3 serene targets across depth planes
  ensureActiveTargets();

  function spawnWindBell() {
    windBell.active = true;
    windBell.x = 0.34 + rand() * 0.32;
    windBell.y = 0.165;
    windBell.maxLife = cfg.windBellDurationSec;
    windBell.life = windBell.maxLife;
    windBell.swayPhase = rand() * Math.PI * 2;
    windBell.ringFlash = 0;
    windBell.shrugCharge = 0;
    windBell.shrugPeakArmed = false;
  }

  function triggerWindBellBonus(events) {
    if (!windBell.active) return;
    windBell.ringFlash = 1.0;
    windBell.life = Math.min(windBell.life, 0.65);
    windBell.shrugCharge = 0;
    windBell.shrugPeakArmed = false;
    windBells += 1;
    breezeFlash = 1.0;

    const pts = Math.round(120 * combo);
    score += pts;
    combo = Math.min(8, combo + 1);
    bestCombo = Math.max(bestCombo, combo);
    comboTimer = cfg.comboDecaySec;
    circulationWarmth = clamp(circulationWarmth + 12, 0, 100);
    const healed = healHero(2);

    emitRipple(windBell.x, windBell.y, 0.24, 46);
    emitLeaves(windBell.x, windBell.y, 18, 128, 0.28);
    emitFloater(windBell.x, windBell.y + 0.05, `+${pts} Breeze`, 'amber');
    if (healed > 0) {
      emitFloater(windBell.x + 0.08, windBell.y + 0.02, `+${healed} Energy`, 'emerald');
    }

    events.push({
      type: 'wind-bell',
      combo,
      scoreDelta: pts,
      hpHealed: healed,
    });
  }

  function launchArrow(events, wasSteady, drawPower) {
    const a = arrows[arrowCursor];
    arrowCursor = (arrowCursor + 1) % arrows.length;

    const startX = clamp(0.5 + (aimX - 0.5) * 0.28, 0.32, 0.68);
    const startY = 0.71;
    a.active = true;
    a.startX = startX;
    a.startY = startY;
    a.targetX = aimX;
    a.targetY = aimY;
    a.x = startX;
    a.y = startY;
    a.prevX = startX;
    a.prevY = startY;
    a.t = 0;
    a.duration = cfg.arrowFlightSec;
    a.arcHeight = 0.09 + (1 - drawPower) * 0.06;
    a.wasSteady = Boolean(wasSteady);
    a.drawPower = clamp(drawPower, 0.4, 1);
    a.lodged = false;
    a.lodgeLife = 0;

    arrowsFired += 1;
    stringVibration = 1.0;
    bowRecoil = 1.0;
    releaseCooldown = 0.34;
    circulationWarmth = clamp(circulationWarmth + (wasSteady ? 7 : 4), 0, 100);

    events.push({
      type: 'bow-release',
      wasSteady: a.wasSteady,
      drawPower: a.drawPower,
    });
  }

  function evaluateArrowImpact(arrow, events) {
    let bestTarget = null;
    let bestDistNorm = Infinity;

    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      if (!t.active || t.fadeOut > 0) continue;
      const dx = arrow.targetX - t.x;
      const dy = arrow.targetY - t.y;
      const dist = Math.hypot(dx, dy);
      const distNorm = dist / Math.max(0.02, t.radius);
      // Generous therapeutic hit envelope, wider when isometric steady-hold completed
      const maxHitNorm = arrow.wasSteady ? 1.24 : 1.12;
      if (distNorm <= maxHitNorm && distNorm < bestDistNorm) {
        bestDistNorm = distNorm;
        bestTarget = t;
      }
    }

    if (!bestTarget) {
      emitRipple(arrow.targetX, arrow.targetY, 0.08, 148);
      emitLeaves(arrow.targetX, arrow.targetY, 4, 132, 0.12);
      events.push({
        type: 'target-hit',
        ring: 'miss',
        combo,
        wasSteady: arrow.wasSteady,
        hpHealed: 0,
      });
      return;
    }

    const bullseyeCutoff = arrow.wasSteady ? 0.50 : 0.38;
    const innerCutoff = arrow.wasSteady ? 0.86 : 0.78;
    let ring = 'outer';
    let basePts = 65;
    let healAmt = 1;
    let rippleHue = 148;
    let leafHue = 130;
    let label = 'Hit';

    if (bestDistNorm <= bullseyeCutoff) {
      ring = 'bullseye';
      basePts = arrow.wasSteady ? 175 : 140;
      healAmt = 2;
      rippleHue = 44;
      leafHue = 46;
      bullseyes += 1;
      label = arrow.wasSteady ? 'Zen Bullseye' : 'Bullseye';
    } else if (bestDistNorm <= innerCutoff) {
      ring = 'inner';
      basePts = arrow.wasSteady ? 115 : 95;
      healAmt = 1;
      rippleHue = 152;
      leafHue = 136;
      label = 'Inner Ring';
    }

    targetsHit += 1;
    bestTarget.hitFlash = 1.0;
    bestTarget.fadeOut = 0.01;
    bestTarget.hitRing = ring;

    const pts = Math.round(basePts * combo);
    score += pts;
    combo = Math.min(8, combo + 1);
    bestCombo = Math.max(bestCombo, combo);
    comboTimer = cfg.comboDecaySec;
    circulationWarmth = clamp(circulationWarmth + (ring === 'bullseye' ? 11 : 7), 0, 100);
    const healed = healHero(healAmt);

    emitRipple(bestTarget.x, bestTarget.y, ring === 'bullseye' ? 0.22 : 0.16, rippleHue);
    emitLeaves(bestTarget.x, bestTarget.y, ring === 'bullseye' ? 16 : 10, leafHue, 0.22);
    emitFloater(bestTarget.x, bestTarget.y - 0.04, `+${pts} ${label}`, ring === 'bullseye' ? 'amber' : 'emerald');
    if (healed > 0) {
      emitFloater(bestTarget.x + 0.07, bestTarget.y - 0.08, `+${healed} Energy`, 'emerald');
    }

    events.push({
      type: 'target-hit',
      ring,
      combo,
      wasSteady: arrow.wasSteady,
      scoreDelta: pts,
      hpHealed: healed,
    });
  }

  function setSimulatedControls(partial = {}) {
    if (!partial || typeof partial !== 'object') return;
    Object.assign(sim, partial);
  }

  function skipCalibration() {
    if (!calibrating) return;
    if (calibrationSamples.length > 0) {
      baseline = buildArcheryBaseline(calibrationSamples);
    }
    calibrating = false;
    calibrationElapsed = cfg.calibrationSec;
  }

  function step(rawDt, poseMetrics = null, inputMode = 'camera') {
    const dt = clamp(Number(rawDt) || 0.016, 0.001, 0.08);
    const events = [];
    lastInputMode = inputMode || 'camera';

    if (finished) {
      return { events, snapshot: getHudSnapshot() };
    }

    // In Simulated Mode, never block play on webcam calibration
    if (lastInputMode === 'simulated' && calibrating) {
      calibrating = false;
      calibrationElapsed = cfg.calibrationSec;
    }

    // 1. 3-second Neutral Posture Calibration phase (webcam mode)
    if (calibrating) {
      lastPoseDetected = Boolean(poseMetrics);
      if (poseMetrics) {
        calibrationSamples.push(poseMetrics);
        calibrationElapsed += dt;
        lastSymmetryPct = clamp(Math.round(poseMetrics.symmetryPct ?? 94), 45, 100);
      } else {
        // Gentle idle progress guard so camera hiccups don't freeze forever if user moves
        calibrationElapsed = Math.max(0, calibrationElapsed);
      }

      if (calibrationElapsed >= cfg.calibrationSec) {
        baseline = buildArcheryBaseline(calibrationSamples);
        calibrating = false;
        events.push({ type: 'calibration-done' });
      }

      // Gently animate target sway behind calibration veil
      for (let i = 0; i < targets.length; i += 1) {
        const t = targets[i];
        if (!t.active) continue;
        t.phase += dt * t.driftSpeed;
        t.scale = Math.min(1, t.scale + dt * 2.5);
        t.x = clamp(t.baseX + Math.sin(t.phase) * t.driftAmp, 0.16, 0.84);
        t.swayAngle = Math.cos(t.phase) * 0.06;
      }

      return { events, snapshot: getHudSnapshot() };
    }

    // 2. Active Round Clock
    elapsedSec += dt;
    remainingSec = Math.max(0, safeDuration - elapsedSec);
    if (remainingSec <= 0) {
      finished = true;
      events.push({ type: 'complete' });
      return { events, snapshot: getHudSnapshot() };
    }

    if (calmCooldown > 0) calmCooldown = Math.max(0, calmCooldown - dt);
    if (releaseCooldown > 0) releaseCooldown = Math.max(0, releaseCooldown - dt);
    if (stringVibration > 0) stringVibration = Math.max(0, stringVibration - dt * 2.8);
    if (bowRecoil > 0) bowRecoil = Math.max(0, bowRecoil - dt * 3.4);
    if (breezeFlash > 0) breezeFlash = Math.max(0, breezeFlash - dt * 1.4);

    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0 && combo > 1) {
        combo = 1;
      }
    }

    // 3. Read Normalized Clinical Input (Webcam PoseLandmarker OR Simulated Keyboard/Mouse)
    let rawDraw = 0;
    let targetAimX = aimX;
    let targetAimY = aimY;
    let shrugSignal = 0;

    if (lastInputMode === 'camera') {
      const sig = extractArcheryPoseSignal(poseMetrics, baseline);
      lastPoseDetected = sig.detected;
      if (sig.detected) {
        rawDraw = sig.drawTarget;
        targetAimX = clamp(0.5 + sig.aimOffsetX * 0.34, 0.16, 0.84);
        targetAimY = clamp(0.37 - sig.aimOffsetY * 0.14, 0.24, 0.52);
        shrugSignal = sig.shrugLevel;
        lastSymmetryPct = sig.symmetryPct;
        symmetrySamples += 1;
        symmetrySum += sig.symmetryPct;
      }
    } else {
      lastPoseDetected = true;
      lastSymmetryPct = 95;
      symmetrySamples += 1;
      symmetrySum += 95;

      // Keyboard / on-screen button aiming
      const steerX = (sim.aimRight ? 1 : 0) - (sim.aimLeft ? 1 : 0);
      const steerY = (sim.aimDown ? 1 : 0) - (sim.aimUp ? 1 : 0);
      if (steerX !== 0 || steerY !== 0) {
        targetAimX = clamp(aimX + steerX * 0.52 * dt, 0.16, 0.84);
        targetAimY = clamp(aimY + steerY * 0.38 * dt, 0.22, 0.54);
        sim.pointerActive = false;
      } else if (sim.pointerActive) {
        targetAimX = clamp(sim.pointerX, 0.16, 0.84);
        targetAimY = clamp(sim.pointerY, 0.22, 0.54);
      }

      // Smooth simulated bow draw: ramps steadily (~0.85s to full) so holding feels natural
      if (sim.drawBow && releaseCooldown <= 0) {
        simDrawCharge = clamp(simDrawCharge + dt * 1.25, 0, 1);
      } else {
        simDrawCharge = clamp(simDrawCharge - dt * 3.8, 0, 1);
      }
      rawDraw = simDrawCharge;

      // Simulated autogenic shrug-drop button ('S')
      if (sim.shrugDrop) {
        simShrugTimer += dt;
        shrugSignal = simShrugTimer < 0.32 ? 0.72 : -0.45;
      } else {
        if (simShrugTimer >= 0.12) {
          shrugSignal = -0.5;
        }
        simShrugTimer = 0;
      }
    }

    // 4. Smooth Aim Glide & Jitter Measurement
    const aimSmoothing = lastInputMode === 'camera' ? Math.min(1, dt * 6.2) : Math.min(1, dt * 11.5);
    prevAimX = aimX;
    prevAimY = aimY;
    aimX += (targetAimX - aimX) * aimSmoothing;
    aimY += (targetAimY - aimY) * aimSmoothing;
    const aimSpeed = Math.hypot(aimX - prevAimX, aimY - prevAimY) / dt;

    // 5. Anti-Jerk Velocity Guard on Bow Draw
    const rawDrawRate = (rawDraw - prevRawDraw) / dt;
    prevRawDraw = rawDraw;
    let drawFollowSpeed = 5.4;

    if (lastInputMode === 'camera' && rawDrawRate > cfg.jerkDrawRateThreshold && rawDraw > 0.32) {
      drawFollowSpeed = 1.4; // Dampen jerky yanking
      if (calmCooldown <= 0) {
        jerkyEvents += 1;
        calmCooldown = 1.65;
        events.push({ type: 'slow-cue' });
      }
    }

    const smoothnessScore = calmCooldown > 0 ? 64 : clamp(100 - Math.max(0, rawDrawRate - 1.6) * 14, 72, 100);
    smoothSamples += 1;
    smoothSum += smoothnessScore;

    // Update smoothed bow tension
    const prevTension = drawTension;
    if (releaseCooldown > 0) {
      drawTension = Math.max(0, drawTension - dt * 4.5);
    } else {
      drawTension += (rawDraw - drawTension) * Math.min(1, dt * drawFollowSpeed);
    }
    drawTension = clamp(drawTension, 0, 1);

    // 6. Bow Draw -> Isometric Steady Hold -> Soft Release FSM
    if (releaseCooldown <= 0 && drawTension >= 0.18) {
      if (drawState === 'idle' || drawState === 'releasing') {
        drawState = 'drawing';
        peakDrawTension = drawTension;
        holdElapsedSec = 0;
        holdProgress = 0;
        steadyReady = false;
        drawSoundSent = false;
      }

      peakDrawTension = Math.max(peakDrawTension, drawTension);

      if (!drawSoundSent && drawTension >= 0.36) {
        drawSoundSent = true;
        events.push({ type: 'bow-draw' });
      }

      // Check for soft release after meaningful draw
      if (
        peakDrawTension >= cfg.minReleasePeakTension &&
        drawTension <= cfg.releaseDropThreshold &&
        drawTension < prevTension
      ) {
        drawState = 'releasing';
        launchArrow(events, steadyReady, peakDrawTension);
        peakDrawTension = 0;
        holdElapsedSec = 0;
        holdProgress = 0;
        steadyReady = false;
        focusRing = 0;
      } else if (drawTension >= cfg.drawHoldThreshold) {
        drawState = 'holding';
        // Reward calm isometric hold; slight slowdown only if waving rapidly
        const steadyRate = aimSpeed < 0.72 && calmCooldown <= 0 ? 1.0 : 0.45;
        holdElapsedSec += dt * steadyRate;
        holdProgress = clamp(holdElapsedSec / cfg.holdTargetSec, 0, 1);
        focusRing = clamp(0.25 + holdProgress * 0.75, 0, 1);
        circulationWarmth = clamp(circulationWarmth + dt * 2.4, 0, 100);

        if (!steadyReady && holdProgress >= 1) {
          steadyReady = true;
          steadyHolds += 1;
          const healed = healHero(1);
          emitRipple(aimX, aimY, 0.12, 46);
          events.push({
            type: 'steady-lock',
            combo,
            hpHealed: healed,
          });
        }
      } else {
        drawState = 'drawing';
        focusRing = clamp(drawTension * 0.42, 0, 0.42);
      }
    } else {
      // Dropped below 0.18: if user had drawn meaningfully, release the arrow cleanly!
      if (peakDrawTension >= cfg.minReleasePeakTension && releaseCooldown <= 0) {
        drawState = 'releasing';
        launchArrow(events, steadyReady, peakDrawTension);
      } else if (releaseCooldown <= 0) {
        drawState = 'idle';
      }
      peakDrawTension = 0;
      holdElapsedSec = 0;
      holdProgress = 0;
      steadyReady = false;
      drawSoundSent = false;
      focusRing = Math.max(0, focusRing - dt * 3.5);
    }

    // 7. Periodic Overhead Cloud Wind-Bell (Autogenic Shrug-Drop Reset)
    if (!windBell.active && elapsedSec >= nextWindBellAt && remainingSec > 6) {
      spawnWindBell();
      nextWindBellAt = elapsedSec + cfg.windBellIntervalSec;
    }

    if (windBell.active) {
      windBell.swayPhase += dt * 1.4;
      windBell.life -= dt;
      if (windBell.ringFlash > 0) {
        windBell.ringFlash = Math.max(0, windBell.ringFlash - dt * 1.8);
      }

      if (windBell.ringFlash === 0) {
        if (shrugSignal >= 0.42) {
          windBell.shrugCharge = clamp(windBell.shrugCharge + dt * 2.4, 0, 1);
          if (windBell.shrugCharge >= 0.45) {
            windBell.shrugPeakArmed = true;
          }
        } else if (windBell.shrugPeakArmed && shrugSignal <= 0.12) {
          triggerWindBellBonus(events);
        } else {
          windBell.shrugCharge = Math.max(0, windBell.shrugCharge - dt * 0.8);
        }
      }

      if (windBell.life <= 0) {
        windBell.active = false;
      }
    }

    // 8. Update Targets
    for (let i = 0; i < targets.length; i += 1) {
      const t = targets[i];
      if (!t.active) continue;
      t.spawnAge += dt;
      t.scale = Math.min(1, t.spawnAge * 2.6);
      t.phase += dt * t.driftSpeed;
      t.x = clamp(t.baseX + Math.sin(t.phase) * t.driftAmp, 0.16, 0.84);
      t.y = t.baseY + Math.sin(t.phase * 0.65) * 0.012;
      t.swayAngle = Math.cos(t.phase) * 0.075;

      if (t.hitFlash > 0) {
        t.hitFlash = Math.max(0, t.hitFlash - dt * 2.5);
      }
      if (t.fadeOut > 0) {
        t.fadeOut += dt * 1.75;
        if (t.fadeOut >= 1) {
          t.active = false;
          t.fadeOut = 0;
        }
      }
    }
    ensureActiveTargets();

    // 9. Update In-Flight Cedar Arrows
    for (let i = 0; i < arrows.length; i += 1) {
      const a = arrows[i];
      if (!a.active) continue;
      if (!a.lodged) {
        a.prevX = a.x;
        a.prevY = a.y;
        a.t += dt / Math.max(0.15, a.duration);
        const u = clamp(a.t, 0, 1);
        a.x = a.startX + (a.targetX - a.startX) * u;
        const linearY = a.startY + (a.targetY - a.startY) * u;
        const arcOffset = Math.sin(u * Math.PI) * a.arcHeight;
        a.y = linearY - arcOffset;

        if (a.t >= 1) {
          a.lodged = true;
          a.lodgeLife = 0.62;
          evaluateArrowImpact(a, events);
        }
      } else {
        a.lodgeLife -= dt;
        if (a.lodgeLife <= 0) {
          a.active = false;
        }
      }
    }

    // 10. Update Ripples, Leaves & Floating Popups
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const p = 1 - r.life / r.maxLife;
      r.radius = 0.014 + p * r.maxRadius;
    }

    for (let i = 0; i < leaves.length; i += 1) {
      const l = leaves[i];
      if (!l.active) continue;
      l.life -= dt;
      if (l.life <= 0) {
        l.active = false;
        continue;
      }
      l.x += l.vx * dt;
      l.y += (l.vy + 0.045) * dt;
      l.vx *= Math.pow(0.28, dt);
      l.rot += l.vRot * dt;
    }

    for (let i = 0; i < floaters.length; i += 1) {
      const f = floaters[i];
      if (!f.active) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        continue;
      }
      f.y += f.vy * dt;
    }

    // Gentle passive warmth settle
    circulationWarmth = clamp(circulationWarmth - dt * 0.45, 18, 100);
    peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

    return { events, snapshot: getHudSnapshot() };
  }

  function getActiveCueKey() {
    if (calibrating) return 'gameroom.archery.calibCue';
    if (calmCooldown > 0) return 'gameroom.warn.slowDraw';
    if (lastInputMode === 'camera' && !lastPoseDetected) return 'gameroom.archery.posePrompt';
    if (windBell.active && windBell.ringFlash === 0) return 'gameroom.cue.archeryWindBell';
    if (steadyReady) return 'gameroom.cue.archeryRelease';
    if (drawState === 'holding') return 'gameroom.cue.archeryHold';
    return 'gameroom.cue.archeryDraw';
  }

  function getHudSnapshot() {
    return {
      score,
      combo,
      bestCombo,
      circulationWarmth: Math.round(circulationWarmth),
      peakWarmthPct,
      remainingSec: Math.ceil(remainingSec),
      elapsedSec: Math.floor(elapsedSec),
      liveHeroHp,
      calibrating,
      calibrationProgress: clamp(calibrationElapsed / Math.max(0.1, cfg.calibrationSec), 0, 1),
      calibrationRemainingSec: Math.ceil(Math.max(0, cfg.calibrationSec - calibrationElapsed)),
      drawTension,
      drawState,
      holdProgress,
      steadyReady,
      targetsHit,
      bullseyes,
      steadyHolds,
      windBells,
      arrowsFired,
      symmetryPct: lastSymmetryPct,
      windBellActive: windBell.active && windBell.ringFlash === 0,
      // Unified multi-game HUD counters
      primaryStatCount: targetsHit,
      secondaryStatCount: bullseyes,
      firefliesBloomed: targetsHit,
      lanternsPinched: bullseyes,
      wavesCount: windBells,
      orbitingCount: 0,
      handsDetected: lastPoseDetected ? 1 : 0,
      finished,
      activeCueKey: getActiveCueKey(),
      warningCueKey: calmCooldown > 0 ? 'gameroom.warn.slowDraw' : '',
    };
  }

  function buildSessionSummary(weightKg = 70) {
    const safeElapsed = Math.max(1, Math.round(elapsedSec));
    const formAccuracy = smoothSamples > 0
      ? clamp(Math.round(smoothSum / smoothSamples), 64, 100)
      : 94;
    const symmetryIndex = symmetrySamples > 0
      ? clamp(Math.round(symmetrySum / symmetrySamples), 58, 100)
      : 94;
    const holdStabilityVariance = clamp(Math.round((100 - formAccuracy) * 0.38), 3, 24);
    const estimatedCalories = calculateEstimatedCalories(cfg.metValue, weightKg, safeElapsed);

    // Clamp exercisesCompleted to 0..50 per Firestore isValidPhysioSession rule
    const exercisesCompleted = clamp(targetsHit + steadyHolds + windBells, 0, 50);

    const baseXp = Math.round(
      32 + targetsHit * 8 + bullseyes * 6 + steadyHolds * 5 + windBells * 10 + Math.min(28, safeElapsed * 0.35)
    );
    const xpEarned = clamp(baseXp, 18, 175);
    const baseCoins = Math.round(
      14 + targetsHit * 3 + bullseyes * 3 + windBells * 5 + Math.floor(peakWarmthPct / 16)
    );
    const coinsEarned = clamp(baseCoins, 10, 80);

    const computedHpHeal = clamp(
      Math.max(totalHpHealed, 7 + Math.min(7, targetsHit) + Math.min(4, steadyHolds)),
      6,
      20
    );
    const finalHp = Math.min(100, safeStartHp + computedHpHeal);

    return {
      gameId: 'zen-bamboo-archery',
      protocolId: 'zen-bamboo-archery',
      durationSec: safeElapsed,
      exercisesCompleted,
      formAccuracy,
      symmetryIndex,
      holdStabilityVariance,
      jerkyEvents,
      estimatedCalories,
      xpEarned,
      coinsEarned,
      standingResetCompleted: windBells > 0,
      inputMode: lastInputMode,
      completedAtIso: new Date().toISOString(),
      score,
      bestCombo,
      targetsHit,
      bullseyes,
      steadyHolds,
      windBells,
      arrowsFired,
      // Aggregate lobby stats compatibility
      firefliesBloomed: targetsHit,
      lanternsPinched: bullseyes,
      wavesCount: windBells,
      peakWarmthPct,
      startHeroHp: safeStartHp,
      endHeroHp: finalHp,
      hpHealed: Math.max(0, finalHp - safeStartHp),
    };
  }

  return {
    step,
    setSimulatedControls,
    skipCalibration,
    spawnTarget,
    spawnWindBell,
    getHudSnapshot,
    buildSessionSummary,
    getRenderState: () => ({
      calibrating,
      calibrationProgress: clamp(calibrationElapsed / Math.max(0.1, cfg.calibrationSec), 0, 1),
      calibrationRemainingSec: Math.ceil(Math.max(0, cfg.calibrationSec - calibrationElapsed)),
      aimX,
      aimY,
      drawTension,
      drawState,
      holdProgress,
      steadyReady,
      focusRing,
      stringVibration,
      bowRecoil,
      breezeFlash,
      symmetryPct: lastSymmetryPct,
      poseDetected: lastPoseDetected,
      targets,
      arrows,
      windBell,
      ripples,
      leaves,
      floaters,
      circulationWarmth,
      combo,
      calmCooldown,
      elapsedSec,
    }),
  };
}
