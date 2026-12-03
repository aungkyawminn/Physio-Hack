/**
 * Physio Hack — Pure Clinical Physiotherapy & Biomechanics Engine
 * Zero DOM/Vue dependencies so all rules and math are deterministically unit-testable.
 */
import { trimmedMean } from './motionFilter.js';
import { computeGuidedEyeFrame, EYE_CLINICAL_MET } from './eyeTherapyEngine.js';

export const EXERCISE_STAGES = [
  {
    id: 'shrug-drop',
    title: 'Autogenic Shrug & Drop',
    cue: 'Slowly lift both shoulders toward ears, hold 2s, then melt them down past neutral.',
    shortKeyHint: 'Hold W to lift · Release to drop below neutral',
    metValue: 2.1,
    targetReps: 3,
    clinicalFocus: 'Upper trapezius autogenic inhibition & tension release',
  },
  {
    id: 'scapular-w',
    title: 'Scapular W-Retraction',
    cue: 'Draw elbows gently back and open your chest to expand the calm aura and gather floating orbs.',
    shortKeyHint: 'Hold E to open chest & retract shoulder blades',
    metValue: 2.4,
    targetReps: 4,
    clinicalFocus: 'Rhomboid & middle trapezius activation, pectoral opening',
  },
  {
    id: 'cervical-tuck',
    title: 'Cervical Chin Tuck',
    cue: 'Glide your head gently back over your spine (no tilt) to steady the focus ring.',
    shortKeyHint: 'Hold C to align head back into neutral reticle',
    metValue: 1.8,
    targetReps: 3,
    clinicalFocus: 'Deep cervical flexor endurance & forward-head correction',
  },
  {
    id: 'thoracic-rotation',
    title: 'Thoracic Mobility Gates',
    cue: 'Turn your upper torso unhurriedly left and right to steer the light through calm gates.',
    shortKeyHint: 'Hold A / D to rotate torso gently left or right',
    metValue: 2.3,
    targetReps: 4,
    clinicalFocus: 'Mid-back thoracic rotation & ribcage decompression',
  },
  {
    id: 'vagal-breath',
    title: '4-6 Parasympathetic Pacing',
    cue: 'Follow the gentle wave: 4s soft inhale, 6s long exhale with relaxed, quiet shoulders.',
    shortKeyHint: 'Hold Space on inhale (4s) · Release on exhale (6s)',
    metValue: 1.6,
    targetReps: 2,
    clinicalFocus: 'Vagal tone activation & autonomic stress downshift',
  },
  {
    id: 'finger-bloom',
    title: 'Soft Fist & Finger Bloom',
    cue: 'Gently curl all fingers into a soft fist for 1.2s, then slowly fan them wide open to melt typing tightness.',
    shortKeyHint: 'Hold F for Soft Fist · Hold G to Bloom Fingers Wide',
    metValue: 1.5,
    targetReps: 4,
    isHandStage: true,
    clinicalFocus: 'Flexor digitorum autogenic release & carpal tunnel decompression',
  },
  {
    id: 'wrist-tendon-glide',
    title: 'Wrist Wave & Tendon Glide',
    cue: 'Keep forearms calm and glide both wrists slowly left and right through each glowing arc.',
    shortKeyHint: 'Hold A / D to glide wrists slowly left or right',
    metValue: 1.5,
    targetReps: 4,
    isHandStage: true,
    clinicalFocus: 'Radial-ulnar wrist mobility & mouse-hand tendon decompression',
  },
  {
    id: 'eye-slow-blink',
    title: 'Complete Blink Hydration',
    cue: 'Close eyelids gently until lashes meet for 2 seconds, then open soft and relaxed.',
    shortKeyHint: 'Follow the warm pulse · Press Space or tap to confirm',
    metValue: EYE_CLINICAL_MET,
    targetReps: 5,
    isEyeStage: true,
    supportsClosedEyes: true,
    clinicalFocus: 'Tear-film lipid spread & digital dry-eye relief',
  },
  {
    id: 'eye-smooth-pursuit',
    title: 'Smooth Horizon Glide',
    cue: 'Keep your chin steady and let your eyes softly follow the amber lantern along the infinity path.',
    shortKeyHint: 'Keep head still · Eyes trace the glowing lantern',
    metValue: EYE_CLINICAL_MET,
    targetReps: 4,
    isEyeStage: true,
    supportsClosedEyes: false,
    clinicalFocus: 'Smooth-pursuit oculomotor mobility & cervical-visual dissociation',
  },
  {
    id: 'eye-near-far',
    title: 'Near-to-Far Focus Shift',
    cue: 'Focus softly on the close ember for 4s, then shift gaze to a distant point 20 ft (6 m) away for 6s.',
    shortKeyHint: 'Listen for the low chime to shift gaze far · Space to confirm',
    metValue: EYE_CLINICAL_MET,
    targetReps: 4,
    isEyeStage: true,
    supportsClosedEyes: true,
    clinicalFocus: 'Ciliary accommodation relaxation & convergence fatigue relief',
  },
  {
    id: 'eye-horizon-rest',
    title: '20-Second Horizon & Palm Rest',
    cue: 'Rest gaze 20 ft away or cup warm palms lightly over closed eyes with zero pressure on eyelids.',
    shortKeyHint: 'Relax eyes until the warm completion chime sounds',
    metValue: EYE_CLINICAL_MET,
    targetReps: 1,
    isEyeStage: true,
    supportsClosedEyes: true,
    clinicalFocus: 'Visual dark adaptation, eyelid relaxation & parasympathetic downshift',
  },
];

export const PROTOCOLS = {
  'daily-desk-relief': {
    id: 'daily-desk-relief',
    name: 'Daily Desk Relief',
    description: 'Balanced 5-stage shoulder, neck, thoracic, and vagal breath reset.',
    stageIds: ['shrug-drop', 'scapular-w', 'cervical-tuck', 'thoracic-rotation', 'vagal-breath'],
    isFree: true,
  },
  'hand-finger-relief': {
    id: 'hand-finger-relief',
    name: 'Hands & Fingers Relief',
    description: 'Free carpal, wrist, and finger-flexor tension release for typing & mouse fatigue.',
    stageIds: ['finger-bloom', 'wrist-tendon-glide', 'vagal-breath'],
    isFree: true,
  },
  'digital-eye-reset': {
    id: 'digital-eye-reset',
    name: 'Digital Eye Reset',
    description: 'Free 4-stage tear-film blink hydration, smooth pursuit, near-far accommodation, and 20s horizon rest.',
    stageIds: ['eye-slow-blink', 'eye-smooth-pursuit', 'eye-near-far', 'eye-horizon-rest'],
    isFree: true,
    isEyeProtocol: true,
  },
  'tech-neck-reset': {
    id: 'tech-neck-reset',
    name: 'Tech-Neck Deep Reset',
    description: 'Extra focus on cervical chin tucks, scapular retraction, and trapezius drop.',
    stageIds: ['shrug-drop', 'cervical-tuck', 'scapular-w', 'cervical-tuck', 'vagal-breath'],
    isFree: false,
  },
  'vagal-downshift': {
    id: 'vagal-downshift',
    name: 'Evening Vagal Downshift',
    description: 'Extended autogenic shoulder release paired with rhythmic 4-6 breathing.',
    stageIds: ['shrug-drop', 'vagal-breath', 'thoracic-rotation', 'vagal-breath'],
    isFree: false,
  },
  'gamer-wrist-recovery': {
    id: 'gamer-wrist-recovery',
    name: 'Coder & Gamer Wrist Recovery',
    description: 'Intensive carpal decompression, finger bloom, wrist tendon glide, and shoulder drop.',
    stageIds: ['finger-bloom', 'wrist-tendon-glide', 'shrug-drop', 'finger-bloom', 'vagal-breath'],
    isFree: false,
  },
  'eye-neck-reset': {
    id: 'eye-neck-reset',
    name: 'Screen Eye & Neck Decompression',
    description: 'Integrated complete blinks, cervical chin tucks, smooth eye pursuit, shoulder drops, and 20s horizon rest.',
    stageIds: ['eye-slow-blink', 'cervical-tuck', 'eye-smooth-pursuit', 'shrug-drop', 'eye-horizon-rest'],
    isFree: false,
  },
  'lower-back-reset': {
    id: 'lower-back-reset',
    name: 'Lower-Back & Hip Decompression',
    description: 'Alternating thoracic spine rotations, scapular opening, and vagal exhale release.',
    stageIds: ['thoracic-rotation', 'shrug-drop', 'scapular-w', 'thoracic-rotation', 'vagal-breath'],
    isFree: false,
  },
};

export const BREATH_INHALE_SEC = 4.0;
export const BREATH_EXHALE_SEC = 6.0;
export const BREATH_CYCLE_SEC = BREATH_INHALE_SEC + BREATH_EXHALE_SEC;

/**
 * Transparent MET-based estimated movement calorie calculation:
 * Estimated kcal = MET * weightKg * (durationSeconds / 3600)
 */
export function calculateEstimatedCalories(metValue, weightKg, durationSec) {
  const safeMet = Math.max(1.0, Math.min(6.0, Number(metValue) || 2.0));
  const safeWeight = Math.max(30, Math.min(250, Number(weightKg) || 70));
  const safeDuration = Math.max(0, Number(durationSec) || 0);
  const durationHours = safeDuration / 3600;
  const kcal = safeMet * safeWeight * durationHours;
  return Math.round(kcal * 10) / 10;
}

/**
 * Compute Level & XP progress from cumulative XP.
 * Gentle desk-worker friendly progression curve.
 */
export function calculateLevelFromXp(xp) {
  const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  let remaining = safeXp;
  let needed = 200;

  while (remaining >= needed && level < 999) {
    remaining -= needed;
    level += 1;
    needed = Math.round(200 + (level - 1) * 75);
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: needed,
    progressPct: Math.min(100, Math.round((remaining / needed) * 100)),
  };
}

export const DAILY_BREAK_GOAL = 2;
export const HP_GRACE_HOURS = 1;
export const HP_DRAIN_PER_HOUR = 3;
export const HP_WORKDAY_HOURS = 8;
export const HP_OVERNIGHT_DRAIN_PER_HOUR = 0.5;
export const HP_FLOOR = 35;
export const HP_HEAL_PER_REP = 6;
export const HP_HEAL_STAGE_BONUS = 4;
export const HP_HEAL_STANDING_BONUS = 8;

/**
 * Format a Date, timestamp, or ISO string into the user's local YYYY-MM-DD calendar key.
 */
export function toLocalDateKey(input = Date.now()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Compute live Hero HP (0-100) after realistic desk-sitting drain since the last completed break.
 * Stays full for a 1-hour grace window, drains 3 HP/hr across an 8h workday, then 0.5 HP/hr overnight (floor 35 HP).
 */
export function calculateCurrentHeroHp(storedHp, lastSessionIso, nowMs = Date.now(), config = null) {
  const safeStored = Math.max(0, Math.min(100, Math.round(Number(storedHp) ?? 60)));
  if (!lastSessionIso) {
    return {
      currentHp: safeStored,
      storedHp: safeStored,
      drainedHp: 0,
      hoursSinceLast: 0,
    };
  }
  const lastMs = new Date(lastSessionIso).getTime();
  if (!Number.isFinite(lastMs)) {
    return {
      currentHp: safeStored,
      storedHp: safeStored,
      drainedHp: 0,
      hoursSinceLast: 0,
    };
  }

  const graceHours = Number.isFinite(Number(config?.hpGraceHours)) ? Number(config.hpGraceHours) : HP_GRACE_HOURS;
  const drainPerHour = Number.isFinite(Number(config?.hpDrainPerHour)) ? Number(config.hpDrainPerHour) : HP_DRAIN_PER_HOUR;
  const overnightDrain = Number.isFinite(Number(config?.hpOvernightDrainPerHour))
    ? Number(config.hpOvernightDrainPerHour)
    : HP_OVERNIGHT_DRAIN_PER_HOUR;
  const configuredFloor = Number.isFinite(Number(config?.hpFloor)) ? Number(config.hpFloor) : HP_FLOOR;

  const hoursSinceLast = Math.max(0, (nowMs - lastMs) / 3600000);
  const drainableHours = Math.max(0, hoursSinceLast - graceHours);
  const workdayHrs = Math.min(HP_WORKDAY_HOURS, drainableHours);
  const overnightHrs = Math.max(0, drainableHours - HP_WORKDAY_HOURS);
  const rawDrain = Math.floor(workdayHrs * drainPerHour + overnightHrs * overnightDrain);
  const floor = Math.min(safeStored, configuredFloor);
  const currentHp = Math.max(floor, Math.min(100, safeStored - rawDrain));

  return {
    currentHp,
    storedHp: safeStored,
    drainedHp: Math.max(0, safeStored - currentHp),
    hoursSinceLast: Math.round(hoursSinceLast * 10) / 10,
  };
}

/**
 * Compute daily micro-break progress (e.g. 1 / 2 breaks completed today).
 */
export function computeDailyProgress(sessions = [], nowMs = Date.now(), dailyGoal = DAILY_BREAK_GOAL) {
  const safeGoal = Math.max(1, Math.round(Number(dailyGoal) || DAILY_BREAK_GOAL));
  const todayKey = toLocalDateKey(nowMs);
  const list = Array.isArray(sessions) ? sessions : [];
  let completedToday = 0;
  for (let i = 0; i < list.length; i += 1) {
    const iso = list[i]?.completedAtIso;
    if (iso && toLocalDateKey(iso) === todayKey) {
      completedToday += 1;
    }
  }
  return {
    completedToday,
    dailyGoal: safeGoal,
    remainingToday: Math.max(0, safeGoal - completedToday),
    goalMet: completedToday >= safeGoal,
    progressPct: Math.min(100, Math.round((completedToday / safeGoal) * 100)),
  };
}

/**
 * Derive Hero HP status label and guidance from a 0-100 score.
 */
export function getReadinessStatus(score) {
  const safe = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));
  if (safe >= 75) {
    return {
      score: safe,
      label: 'Balanced / Ready',
      tone: 'emerald',
      summary: 'Upper trapezius tension is low and posture alignment is steady.',
    };
  }
  if (safe >= 45) {
    return {
      score: safe,
      label: 'Recovering',
      tone: 'amber',
      summary: 'Moderate desk stiffness detected. One calm micro-break restores balance.',
    };
  }
  return {
    score: safe,
    label: 'Stressed / Tense',
    tone: 'rose',
    summary: 'Elevated neck and shoulder tension. Start a slow shrug-drop reset.',
  };
}

/**
 * Compute new Hero HP (0-100) after a completed session.
 */
export function updateReadinessScore(currentScore, { formAccuracy, symmetryIndex, jerkyEvents, standingResetCompleted }) {
  const base = Math.max(0, Math.min(100, Number(currentScore) || 50));
  const qualityGain = ((formAccuracy || 70) * 0.18) + ((symmetryIndex || 80) * 0.12);
  const jerkyPenalty = Math.min(12, (jerkyEvents || 0) * 2.5);
  const standingBonus = standingResetCompleted ? 6 : 0;
  const next = base + Math.max(4, qualityGain - jerkyPenalty) + standingBonus;
  return Math.max(0, Math.min(100, Math.round(next)));
}

/**
 * Extract upper-body biomechanical measurements from 33 MediaPipe PoseLandmarks
 * (or simulated equivalents with identical normalized [0..1] coordinates).
 * Landmark indices: 0=nose, 7=leftEar, 8=rightEar, 11=leftShoulder, 12=rightShoulder,
 * 13=leftElbow, 14=rightElbow, 15=leftWrist, 16=rightWrist.
 */
export function extractUpperBodyMetrics(
  landmarks,
  { mirrored = false, aspectRatio = 1, isFreshFrame = true, sampleDtSec = null } = {}
) {
  if (!landmarks || landmarks.length < 17) {
    return null;
  }

  const ax = Math.max(0.5, Math.min(3.0, Number(aspectRatio) || 1));
  const isVisible = (pt, minVis = 0.35) => Boolean(pt) && (pt.visibility ?? 1) >= minVis;

  const nose = landmarks[0];
  const rawLeftEar = landmarks[7];
  const rawRightEar = landmarks[8];
  const leftEar = isVisible(rawLeftEar, 0.35) ? rawLeftEar : nose;
  const rightEar = isVisible(rawRightEar, 0.35) ? rawRightEar : nose;
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftElbow = landmarks[13];
  const rightElbow = landmarks[14];

  if (!nose || !leftShoulder || !rightShoulder) {
    return null;
  }

  const shoulderMidX = (leftShoulder.x + rightShoulder.x) / 2;
  const shoulderMidY = (leftShoulder.y + rightShoulder.y) / 2;
  const shoulderWidth = Math.max(0.06, Math.hypot(rightShoulder.x - leftShoulder.x, rightShoulder.y - leftShoulder.y));
  const physicalShoulderWidth = Math.max(
    0.06,
    Math.hypot((rightShoulder.x - leftShoulder.x) * ax, rightShoulder.y - leftShoulder.y)
  );
  const shoulderTiltDiff = Math.abs(leftShoulder.y - rightShoulder.y);
  const symmetryRatio = Math.max(0, 1 - (shoulderTiltDiff / physicalShoulderWidth) * 3.2);
  const symmetryPct = Math.round(Math.max(0, Math.min(100, symmetryRatio * 100)));

  const leftEye = landmarks[2];
  const rightEye = landmarks[5];
  const earMidY = (leftEar.y + rightEar.y) / 2;
  const earWidth = Math.max(
    0.03,
    Math.hypot(rightEar.x - leftEar.x, rightEar.y - leftEar.y)
  );
  const earShoulderGap = Math.max(0.02, shoulderMidY - earMidY);
  const eyesValid =
    isVisible(leftEye, 0.35) &&
    isVisible(rightEye, 0.35) &&
    Math.abs((leftEye.y + rightEye.y) / 2 - nose.y) < 0.14;
  const eyeMidY = eyesValid
    ? (leftEye.y + rightEye.y) / 2
    : Math.max(0.05, Math.min(nose.y, earMidY) - 0.018);
  const cameraPitchProxy = (nose.y - earMidY) / shoulderWidth;
  const headOffsetY = shoulderMidY - nose.y;
  const headOffsetX = nose.x - shoulderMidX;
  const headForwardZ = ((nose.z || 0) - ((leftShoulder.z || 0) + (rightShoulder.z || 0)) / 2);

  // Scapular retraction / chest open: require visible elbows so off-screen arms don't corrupt elbowSpread
  const elbowsVisible = isVisible(leftElbow, 0.35) && isVisible(rightElbow, 0.35);
  const elbowSpread = elbowsVisible
    ? Math.hypot(rightElbow.x - leftElbow.x, rightElbow.y - leftElbow.y) / shoulderWidth
    : 1.0;

  // Thoracic rotation proxy: horizontal z-depth differential & nose offset.
  // For a front-facing webcam (mirrored on screen), turning toward your LEFT moves
  // anatomical leftShoulder backward (z more positive) and nose toward higher raw x,
  // so negate the raw proxy to match screen-space left (-1) / right (+1).
  const shoulderZDiff = (leftShoulder.z || 0) - (rightShoulder.z || 0);
  const rawRotation = shoulderZDiff * 3.0 + headOffsetX * 2.2;
  const rotationProxy = Math.max(-1, Math.min(1, mirrored ? -rawRotation : rawRotation));

  return {
    nose,
    leftShoulder,
    rightShoulder,
    leftElbow,
    rightElbow,
    elbowsVisible,
    shoulderMidX,
    shoulderMidY,
    shoulderWidth,
    shoulderTiltDiff,
    symmetryPct,
    earMidY,
    earWidth,
    earShoulderGap,
    eyeMidY,
    cameraPitchProxy,
    headOffsetY,
    headOffsetX,
    headForwardZ,
    elbowSpread,
    rotationProxy,
    isFreshFrame,
    sampleDtSec,
  };
}

/**
 * Extract finger curl, finger bloom spread, and radial/ulnar wrist tilt from
 * 1 or 2 MediaPipe HandLandmarks arrays (21 points per hand: 0=wrist, 4/8/12/16/20=fingertips,
 * 5/9/13/17=MCP knuckles). Works identically with real HandLandmarker or simulated hands.
 */
export function extractHandMetrics(
  handLandmarksList,
  { mirrored = false, aspectRatio = 1, isFreshFrame = true, sampleDtSec = null, slotIds = null } = {}
) {
  if (!Array.isArray(handLandmarksList) || handLandmarksList.length === 0) {
    return null;
  }

  const ax = Math.max(0.5, Math.min(3.0, Number(aspectRatio) || 1));
  const dist3D = (a, b, zWeight = 0.45) => {
    const dx = (b.x - a.x) * ax;
    const dy = b.y - a.y;
    const dz = ((b.z ?? 0) - (a.z ?? 0)) * ax * zWeight;
    return Math.hypot(dx, dy, dz);
  };

  const perHand = [];
  for (let h = 0; h < handLandmarksList.length; h += 1) {
    const lm = handLandmarksList[h];
    if (!lm || lm.length < 21) continue;
    const wrist = lm[0];
    const indexMcp = lm[5];
    const middleMcp = lm[9];
    const pinkyMcp = lm[17];
    if (!wrist || !middleMcp) continue;

    const palmLength = Math.max(0.03, dist3D(wrist, middleMcp));
    const palmSpan = indexMcp && pinkyMcp
      ? dist3D(indexMcp, pinkyMcp)
      : palmLength * 0.7;
    // Anchor scale against forward/backward palm pitch foreshortening
    const palmScale = Math.max(0.03, palmLength, palmSpan * 1.15);

    const tipIndices = [4, 8, 12, 16, 20];
    let avgTipDist = 0;
    for (let i = 0; i < tipIndices.length; i += 1) {
      const tip = lm[tipIndices[i]];
      avgTipDist += dist3D(wrist, tip) / palmScale;
    }
    avgTipDist /= tipIndices.length;

    // Pairwise fingertip fan width normalized by palmScale
    const fanPairs = [
      [4, 8],
      [8, 12],
      [12, 16],
      [16, 20],
    ];
    let avgFanGap = 0;
    for (let i = 0; i < fanPairs.length; i += 1) {
      const a = lm[fanPairs[i][0]];
      const b = lm[fanPairs[i][1]];
      avgFanGap += dist3D(a, b) / palmScale;
    }
    avgFanGap /= fanPairs.length;

    // Distance-based curl + PIP/MCP finger-joint fold blending (resilient when fingers angle toward webcam)
    const distCurl = Math.max(0, Math.min(1, (1.68 - avgTipDist) / 0.65));
    const palmVecX = (middleMcp.x - wrist.x) * ax;
    const palmVecY = middleMcp.y - wrist.y;
    const fingerTriples = [
      [5, 6, 8],
      [9, 10, 12],
      [13, 14, 16],
      [17, 18, 20],
    ];
    let foldSum = 0;
    let foldCount = 0;
    for (let i = 0; i < fingerTriples.length; i += 1) {
      const mcp = lm[fingerTriples[i][0]];
      const pip = lm[fingerTriples[i][1]];
      const tip = lm[fingerTriples[i][2]];
      if (!mcp || !pip || !tip) continue;
      // Ensure PIP joint extends forward from MCP along the palm axis (skips minimal mock fixtures)
      const pipDot = (pip.x - mcp.x) * ax * palmVecX + (pip.y - mcp.y) * palmVecY;
      if (pipDot > 0) {
        const pipToMcp = dist3D(mcp, pip);
        if (pipToMcp > palmScale * 0.1) {
          const tipToMcp = dist3D(mcp, tip);
          const ratio = tipToMcp / pipToMcp;
          foldSum += Math.max(0, Math.min(1, (1.95 - ratio) / 1.15));
          foldCount += 1;
        }
      }
    }
    const curl = foldCount === 4
      ? Math.max(0, Math.min(1, distCurl * 0.72 + (foldSum / 4) * 0.28))
      : distCurl;

    // Spread = 1 when fingers are extended & fanned open (avgTipDist >= 1.85 and avgFanGap >= 0.45)
    const extensionFactor = Math.max(0, Math.min(1, (avgTipDist - 1.38) / 0.58));
    const fanFactor = Math.max(0, Math.min(1, (avgFanGap - 0.24) / 0.32));
    const spread = Math.max(0, Math.min(1, extensionFactor * 0.62 + fanFactor * 0.38));

    // Thumb-to-finger proximity for all 4 fingers normalized by palmScale (0 = apart, 1 = touching)
    const thumbTip = lm[4];
    const indexTip = lm[8];
    const middleTip = lm[12];
    const ringTip = lm[16];
    const pinkyTip = lm[20];
    const calcTapDetail = (tip, reachBonus = 0) => {
      if (!thumbTip || !tip) return { score: 0, dist: Infinity };
      const dist = dist3D(thumbTip, tip) / palmScale;
      // 1.0 when tips touch (<= 0.28 + reachBonus), 0.0 when apart (>= 0.85 + reachBonus)
      const score = Math.max(0, Math.min(1, (0.85 + reachBonus - dist) / 0.57));
      return { score, dist };
    };
    const tapIndexDet = calcTapDetail(indexTip, 0);
    const tapMiddleDet = calcTapDetail(middleTip, 0);
    const tapRingDet = calcTapDetail(ringTip, 0.035);
    const tapPinkyDet = calcTapDetail(pinkyTip, 0.055);
    const tapIndex = tapIndexDet.score;
    const tapMiddle = tapMiddleDet.score;
    const tapRing = tapRingDet.score;
    const tapPinky = tapPinkyDet.score;
    const pinch = Math.max(tapIndex, tapMiddle);

    const fingerTapScores = [
      { id: 'index', val: tapIndex, dist: tapIndexDet.dist },
      { id: 'middle', val: tapMiddle, dist: tapMiddleDet.dist },
      { id: 'ring', val: tapRing, dist: tapRingDet.dist },
      { id: 'pinky', val: tapPinky, dist: tapPinkyDet.dist },
    ];
    let strongestTap = { id: null, val: 0, dist: Infinity };
    for (let i = 0; i < fingerTapScores.length; i += 1) {
      const cand = fingerTapScores[i];
      if (cand.dist < strongestTap.dist) {
        strongestTap = cand;
      }
    }
    const activeTapFinger = strongestTap.val >= 0.62 && curl < 0.72 ? strongestTap.id : null;

    // Aspect-corrected radial / ulnar wrist tilt from wrist -> middle MCP angle (-1 left .. +1 right).
    // Multiplying horizontal delta by aspectRatio restores true physical wrist tilt on 16:9 webcams.
    const dx = (mirrored ? -1 : 1) * (middleMcp.x - wrist.x) * ax;
    const dy = Math.max(0.02, wrist.y - middleMcp.y);
    const tilt = Math.max(-1, Math.min(1, Math.atan2(dx, dy) / 0.65));

    // Screen-space mirrored coordinates (0..1) so interactive canvas games map directly to preview
    const toScreenX = (rawX) => (mirrored ? 1 - rawX : rawX);
    const palmX = toScreenX((wrist.x + middleMcp.x) * 0.5);
    const palmY = (wrist.y + middleMcp.y) * 0.5;
    const screenLandmarks = lm.map((pt) => ({
      x: toScreenX(pt.x),
      y: pt.y,
      z: pt.z ?? 0,
    }));

    perHand.push({
      slotId: Array.isArray(slotIds) && Number.isInteger(slotIds[h]) ? slotIds[h] : h,
      curl: Math.round(curl * 1000) / 1000,
      spread: Math.round(spread * 1000) / 1000,
      pinch: Math.round(pinch * 1000) / 1000,
      fingerTaps: {
        index: Math.round(tapIndex * 1000) / 1000,
        middle: Math.round(tapMiddle * 1000) / 1000,
        ring: Math.round(tapRing * 1000) / 1000,
        pinky: Math.round(tapPinky * 1000) / 1000,
      },
      activeTapFinger,
      tilt: Math.round(tilt * 1000) / 1000,
      palmLength,
      palmSpan,
      palmX: Math.round(palmX * 1000) / 1000,
      palmY: Math.round(palmY * 1000) / 1000,
      thumbTip: screenLandmarks[4],
      indexTip: screenLandmarks[8],
      middleTip: screenLandmarks[12],
      ringTip: screenLandmarks[16],
      pinkyTip: screenLandmarks[20],
      wrist: screenLandmarks[0],
      landmarks: screenLandmarks,
    });
  }

  if (perHand.length === 0) return null;

  const avgCurl = perHand.reduce((s, x) => s + x.curl, 0) / perHand.length;
  const avgSpread = perHand.reduce((s, x) => s + x.spread, 0) / perHand.length;
  const avgTilt = perHand.reduce((s, x) => s + x.tilt, 0) / perHand.length;
  const maxPinch = perHand.reduce((m, x) => Math.max(m, x.pinch), 0);
  const maxFingerTaps = {
    index: perHand.reduce((m, x) => Math.max(m, x.fingerTaps.index), 0),
    middle: perHand.reduce((m, x) => Math.max(m, x.fingerTaps.middle), 0),
    ring: perHand.reduce((m, x) => Math.max(m, x.fingerTaps.ring), 0),
    pinky: perHand.reduce((m, x) => Math.max(m, x.fingerTaps.pinky), 0),
  };

  let symmetryPct = 95;
  if (perHand.length >= 2) {
    const diff = Math.abs(perHand[0].spread - perHand[1].spread) + Math.abs(perHand[0].curl - perHand[1].curl);
    symmetryPct = Math.round(Math.max(55, Math.min(100, (1 - diff * 0.45) * 100)));
  }

  return {
    handsDetected: perHand.length,
    fingerCurl: Math.round(avgCurl * 1000) / 1000,
    fingerSpread: Math.round(avgSpread * 1000) / 1000,
    pinchStrength: Math.round(maxPinch * 1000) / 1000,
    fingerTaps: maxFingerTaps,
    wristTilt: Math.round(avgTilt * 1000) / 1000,
    symmetryPct,
    hands: perHand,
    isFreshFrame,
    sampleDtSec,
  };
}

/**
 * Aggregate calibration samples collected over 3 seconds into an outlier-resistant neutral baseline.
 * Uses a 15% trimmed mean when >= 6 samples are present so settling movements or single-frame spikes
 * never skew the user's posture baseline.
 */
export function buildNeutralBaseline(samples) {
  if (!samples || samples.length === 0) {
    return {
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
  }

  const normalized = samples.map((s) => {
    const earMidY = Number.isFinite(s.earMidY) ? s.earMidY : s.shoulderMidY - s.headOffsetY + 0.008;
    const earShoulderGap = Number.isFinite(s.earShoulderGap)
      ? s.earShoulderGap
      : Math.max(0.04, s.shoulderMidY - earMidY);
    return {
      shoulderMidX: s.shoulderMidX,
      shoulderMidY: s.shoulderMidY,
      shoulderWidth: s.shoulderWidth,
      earMidY,
      earWidth: Number.isFinite(s.earWidth) ? s.earWidth : 0.096,
      earShoulderGap,
      eyeMidY: Number.isFinite(s.eyeMidY) ? s.eyeMidY : Math.max(0.05, earMidY - 0.022),
      cameraPitchProxy: Number.isFinite(s.cameraPitchProxy) ? s.cameraPitchProxy : -0.02,
      headOffsetY: s.headOffsetY,
      headOffsetX: s.headOffsetX,
      headForwardZ: s.headForwardZ,
      elbowSpread: s.elbowSpread,
    };
  });

  const avgField = (key) => trimmedMean(normalized.map((s) => s[key]), 0.15);

  return {
    shoulderMidX: avgField('shoulderMidX'),
    shoulderMidY: avgField('shoulderMidY'),
    shoulderWidth: Math.max(0.08, avgField('shoulderWidth')),
    earMidY: avgField('earMidY'),
    earWidth: Math.max(0.03, avgField('earWidth')),
    earShoulderGap: Math.max(0.04, avgField('earShoulderGap')),
    eyeMidY: avgField('eyeMidY'),
    cameraPitchProxy: avgField('cameraPitchProxy'),
    headOffsetY: avgField('headOffsetY'),
    headOffsetX: avgField('headOffsetX'),
    headForwardZ: avgField('headForwardZ'),
    elbowSpread: avgField('elbowSpread'),
  };
}

/**
 * Evaluate Parasympathetic 4s Inhale / 6s Exhale wave state at elapsedTimeSec.
 */
export function getBreathPhase(elapsedSec, config = null) {
  const inhaleSec = Math.max(3.0, Math.min(6.0, Number(config?.breathInhaleSec) || BREATH_INHALE_SEC));
  const exhaleSec = Math.max(4.0, Math.min(10.0, Number(config?.breathExhaleSec) || BREATH_EXHALE_SEC));
  const cycleSec = inhaleSec + exhaleSec;
  const cyclePos = ((elapsedSec % cycleSec) + cycleSec) % cycleSec;
  if (cyclePos < inhaleSec) {
    const progress = cyclePos / inhaleSec;
    return {
      phase: 'inhale',
      label: 'Inhale slowly',
      remainingSec: Math.max(0.1, inhaleSec - cyclePos),
      progress,
      waveHeight: Math.sin(progress * Math.PI * 0.5),
    };
  }
  const exhaleElapsed = cyclePos - inhaleSec;
  const progress = exhaleElapsed / exhaleSec;
  return {
    phase: 'exhale',
    label: 'Exhale & soften shoulders',
    remainingSec: Math.max(0.1, exhaleSec - exhaleElapsed),
    progress,
    waveHeight: Math.cos(progress * Math.PI * 0.5),
  };
}

/**
 * Evaluate movement smoothness / jerkiness from shoulder velocity.
 * Rewards slow, controlled motion (<= 0.35 normalized units/sec) and gently penalizes
 * frantic flailing (> 0.68 normalized units/sec, scaled by optional jerkSensitivity).
 */
export function evaluateVelocityControl(prevMetrics, currMetrics, dtSec, config = null) {
  if (!prevMetrics || !currMetrics || dtSec <= 0.0001) {
    return { velocity: 0, isJerky: false, smoothnessScore: 100 };
  }
  const dy = Math.abs(currMetrics.shoulderMidY - prevMetrics.shoulderMidY);
  const dx = Math.abs(currMetrics.shoulderMidX - prevMetrics.shoulderMidX);
  const dHead = Math.abs(currMetrics.headOffsetX - prevMetrics.headOffsetX);
  const velocity = (dy * 1.4 + dx + dHead * 0.7) / dtSec;

  const sensitivity = Math.max(0.5, Math.min(2.0, Number(config?.jerkSensitivity) || 1.0));
  const jerkThreshold = 0.68 / sensitivity;
  const isJerky = velocity > jerkThreshold;
  const smoothnessScore = isJerky
    ? Math.max(25, Math.round(100 - (velocity - jerkThreshold) * 90))
    : Math.min(100, Math.round(100 - Math.max(0, velocity - 0.32) * 45));

  return {
    velocity: Math.round(velocity * 100) / 100,
    isJerky,
    smoothnessScore,
  };
}

/**
 * Create a mutable physiotherapy session evaluator instance that runs inside the
 * 60fps canvas loop without allocating GC pressure on every frame.
 */
export function createPhysioSessionEvaluator(
  protocolId = 'daily-desk-relief',
  totalDurationSec = 180,
  startingHp = 60,
  mechanicsConfig = null
) {
  const protocol = PROTOCOLS[protocolId] || PROTOCOLS['daily-desk-relief'];
  const stageList = protocol.stageIds
    .map((id) => EXERCISE_STAGES.find((s) => s.id === id))
    .filter(Boolean);
  const safeStartHp = Math.max(0, Math.min(100, Math.round(Number(startingHp) ?? 60)));

  return {
    protocolId: protocol.id,
    isEyeProtocol: Boolean(protocol.isEyeProtocol),
    mechanics: mechanicsConfig ? { ...mechanicsConfig } : null,
    stages: stageList,
    stageIndex: 0,
    elapsedSec: 0,
    totalDurationSec: Math.max(30, totalDurationSec),
    startHp: safeStartHp,
    liveHp: safeStartHp,
    score: 0,
    combo: 1,
    exercisesCompleted: 0,
    stageRepsDone: 0,
    // Sub-state for Shrug & Drop
    shrugPhase: 'idle', // 'idle' | 'charging' | 'holding' | 'releasing'
    shrugCharge: 0, // 0..1
    shrugHoldSec: 0,
    shrugReleaseSec: 0,
    // Sub-state for Scapular W
    auraRadius: 0, // 0..1
    scapularHoldSec: 0,
    // Sub-state for Cervical Chin Tuck
    tuckFocus: 0, // 0..1
    tuckHoldSec: 0,
    // Sub-state for Thoracic Rotation
    rotationTargetSide: -1, // -1 left, +1 right
    rotationHoldSec: 0,
    // Sub-state for Vagal Breath
    breathCycleAccum: 0,
    breathAlignSec: 0,
    // Sub-state for Hands & Fingers Relief (Soft Fist -> Finger Bloom + Wrist Tendon Glide)
    handPhase: 'idle', // 'idle' | 'clenching' | 'holding' | 'blooming'
    handCharge: 0,
    handHoldSec: 0,
    handBloomSec: 0,
    wristTargetSide: -1, // -1 left, +1 right
    wristHoldSec: 0,
    prevHandMetrics: null,
    // Sub-state for Digital Eye Reset clinical stages
    eyeStageElapsedSec: 0,
    eyePhase: 'idle',
    eyeLastAudioCue: null,
    eyeCompleteBlinks: 0,
    eyeHeadStillnessSum: 0,
    eyeHeadStillnessSamples: 0,
    eyeGentlePace: Boolean(mechanicsConfig?.eyeGentlePace),
    eyeCheckpointCooldownSec: 0,
    eyeTargetX: 0.5,
    eyeTargetY: 0.48,
    eyeRestRemainingSec: 20,
    eyeGuidedFrame: null,
    // Biomechanical telemetry accumulators
    symmetrySum: 0,
    symmetrySamples: 0,
    smoothnessSum: 0,
    smoothnessSamples: 0,
    holdErrorSqSum: 0,
    holdSamples: 0,
    jerkyEvents: 0,
    jerkyCooldownSec: 0,
    lastWarningText: '',
    lastWarningTimer: 0,
    prevMetrics: null,
    lastPoseVel: { velocity: 0, isJerky: false, smoothnessScore: 100 },
    lastHandVel: { velocity: 0, isJerky: false, smoothnessScore: 100 },
    standingResetCompleted: false,
    // Before-vs-After True Tension-Drop telemetry (early vs late relaxed shoulder drop)
    earlyShoulderLiftSum: 0,
    earlyShoulderLiftSamples: 0,
    lateShoulderLiftSum: 0,
    lateShoulderLiftSamples: 0,
  };
}

/**
 * Heal live Hero HP inside an active session evaluator and return actual HP gained.
 */
export function healSessionHeroHp(state, amount) {
  if (!state) return 0;
  const prev = Math.max(0, Math.min(100, Math.round(Number(state.liveHp) ?? 60)));
  const next = Math.max(0, Math.min(100, prev + Math.max(0, Math.round(Number(amount) || 0))));
  state.liveHp = next;
  return next - prev;
}

/**
 * Step the physiotherapy evaluator forward by clamped dtSec.
 * Returns discrete events (for sound/particles) and current HUD readout.
 */
export function stepPhysioSession(
  state,
  metrics,
  baseline,
  dtSec,
  simBreathInhale = false,
  handMetrics = null,
  eyeMetrics = null,
  eyeOptions = null
) {
  const dt = Math.min(Math.max(dtSec, 0), 0.05);
  state.elapsedSec += dt;

  const events = [];
  const activeStage = state.stages[state.stageIndex] || state.stages[0];

  if (state.jerkyCooldownSec > 0) {
    state.jerkyCooldownSec = Math.max(0, state.jerkyCooldownSec - dt);
  }
  if (state.eyeCheckpointCooldownSec > 0) {
    state.eyeCheckpointCooldownSec = Math.max(0, state.eyeCheckpointCooldownSec - dt);
  }
  if (state.lastWarningTimer > 0) {
    state.lastWarningTimer = Math.max(0, state.lastWarningTimer - dt);
    if (state.lastWarningTimer === 0) {
      state.lastWarningText = '';
    }
  }

  const mech = state.mechanics || null;
  const repHpHeal = Number.isFinite(Number(mech?.hpHealPerRep)) ? Number(mech.hpHealPerRep) : HP_HEAL_PER_REP;
  const stageHpBonus = Number.isFinite(Number(mech?.hpHealStageBonus))
    ? Number(mech.hpHealStageBonus)
    : HP_HEAL_STAGE_BONUS;
  const shrugHoldTargetSec = Math.max(0.75, Math.min(3.5, (Number(mech?.shrugHoldSec) || 2.0) * 0.75));
  const breath = getBreathPhase(state.elapsedSec, mech);
  const isHandStage = Boolean(activeStage?.isHandStage);
  const isEyeStage = Boolean(activeStage?.isEyeStage);

  // Dedicated Digital Eye Reset stage evaluation (works 100% seamlessly with or without webcam)
  if (isEyeStage) {
    if (typeof eyeOptions?.gentlePace === 'boolean') {
      state.eyeGentlePace = eyeOptions.gentlePace;
    }
    state.eyeStageElapsedSec += dt;
    const guided = computeGuidedEyeFrame(activeStage.id, state.eyeStageElapsedSec, state.eyeGentlePace);
    state.eyeGuidedFrame = guided;
    state.eyePhase = guided.phase;
    state.eyeTargetX = guided.targetX;
    state.eyeTargetY = guided.targetY;
    if (typeof guided.remainingSec === 'number') {
      state.eyeRestRemainingSec = guided.remainingSec;
    }

    if (guided.audioCue && guided.audioCue !== state.eyeLastAudioCue) {
      state.eyeLastAudioCue = guided.audioCue;
      events.push({ type: guided.audioCue });
    }

    // Track head stillness telemetry whenever face tracking is active and eyes are not palm-covered
    const hasLiveEye = Boolean(eyeMetrics && !eyeMetrics.isRestingCovered);
    let isAligned = true;
    if (hasLiveEye) {
      const stillnessPct = Math.max(0, Math.min(100, Math.round(Number(eyeMetrics.headStillnessPct) ?? 96)));
      state.eyeHeadStillnessSum += stillnessPct;
      state.eyeHeadStillnessSamples += 1;
      state.symmetrySum += stillnessPct;
      state.symmetrySamples += 1;
      state.smoothnessSum += stillnessPct;
      state.smoothnessSamples += 1;
      if (!activeStage.supportsClosedEyes && eyeMetrics.headStill === false) {
        isAligned = false;
        if (!state.lastWarningText) {
          state.lastWarningText = 'eye.keepHeadStill';
          state.lastWarningTimer = 1.6;
        }
      }
    } else {
      state.eyeHeadStillnessSum += 96;
      state.eyeHeadStillnessSamples += 1;
      state.symmetrySum += 96;
      state.symmetrySamples += 1;
      state.smoothnessSum += 96;
      state.smoothnessSamples += 1;
    }

    const manualConfirm =
      Boolean(eyeOptions?.manualCheckpointPulse) && state.eyeCheckpointCooldownSec <= 0;
    if (manualConfirm) {
      state.eyeCheckpointCooldownSec = 0.7;
    }

    const awardEyeRep = (points = 125, countBlink = false) => {
      state.stageRepsDone += 1;
      state.exercisesCompleted += 1;
      if (countBlink) state.eyeCompleteBlinks += 1;
      state.score += Math.round(points * state.combo);
      state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
      const hpHeal = healSessionHeroHp(state, repHpHeal);
      events.push({ type: 'rep-complete', stage: activeStage.id, points, hpHeal });
    };

    if (activeStage.id === 'eye-slow-blink') {
      const cameraBlink = Boolean(eyeMetrics?.blinkCompletedThisFrame);
      const guidedCycleDone = guided.cycleCount > state.stageRepsDone;
      if (cameraBlink || manualConfirm || guidedCycleDone) {
        awardEyeRep(125, true);
      }
    } else if (activeStage.id === 'eye-smooth-pursuit') {
      const guidedCycleDone = guided.cycleCount > state.stageRepsDone;
      if (guidedCycleDone || manualConfirm) {
        awardEyeRep(130, false);
      }
    } else if (activeStage.id === 'eye-near-far') {
      const guidedCycleDone = guided.cycleCount > state.stageRepsDone;
      if (guidedCycleDone || manualConfirm) {
        awardEyeRep(125, false);
      }
    } else if (activeStage.id === 'eye-horizon-rest') {
      const doneByTimer = Boolean(guided.completed);
      const doneByConfirm = manualConfirm && state.eyeStageElapsedSec >= 4.0;
      if (doneByTimer || doneByConfirm) {
        state.stageRepsDone = activeStage.targetReps;
        state.exercisesCompleted += 1;
        state.score += Math.round(150 * state.combo);
        state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
        const hpHeal = healSessionHeroHp(state, repHpHeal);
        events.push({ type: 'eye-rest-complete' });
        events.push({ type: 'rep-complete', stage: activeStage.id, points: 150, hpHeal });
      }
    }

    const holdMeter = Math.max(0, Math.min(1, Number(guided.progress) || 0));

    // Stage completion check
    if (state.stageRepsDone >= activeStage.targetReps) {
      state.stageRepsDone = 0;
      state.eyeStageElapsedSec = 0;
      state.eyeLastAudioCue = null;
      state.eyeRestRemainingSec = 20;
      state.stageIndex += 1;
      const stageHpHeal = healSessionHeroHp(state, stageHpBonus);
      events.push({ type: 'stage-complete', completedStageId: activeStage.id, hpHeal: stageHpHeal });
      if (state.stageIndex >= state.stages.length) {
        return {
          activeStage,
          breath,
          stageProgress: 1,
          holdMeter: 1,
          isAligned: true,
          events,
          sessionDone: true,
          eyeGuidedFrame: guided,
        };
      }
    }

    const stageProgress = Math.min(1, state.stageRepsDone / Math.max(1, activeStage.targetReps));
    const sessionDone = state.elapsedSec >= state.totalDurationSec;

    return {
      activeStage: state.stages[state.stageIndex] || activeStage,
      breath,
      stageProgress,
      holdMeter,
      isAligned,
      events,
      sessionDone,
      eyeGuidedFrame: guided,
    };
  }

  if (!isHandStage && (!metrics || !baseline)) {
    return {
      activeStage,
      breath,
      stageProgress: 0,
      holdMeter: 0,
      isAligned: false,
      events,
      sessionDone: state.elapsedSec >= state.totalDurationSec,
    };
  }

  if (isHandStage && !handMetrics) {
    return {
      activeStage,
      breath,
      stageProgress: Math.min(1, state.stageRepsDone / Math.max(1, activeStage.targetReps)),
      holdMeter: 0,
      isAligned: false,
      events,
      sessionDone: state.elapsedSec >= state.totalDurationSec,
    };
  }

  // Velocity / jerkiness analysis using actual inter-camera-frame sampleDtSec on fresh frames
  // (prevents 60Hz RAF / 30Hz webcam aliasing from doubling apparent velocity).
  let vel;
  if (isHandStage && handMetrics) {
    const isFreshHand = handMetrics.isFreshFrame !== false;
    if (isFreshHand) {
      const prevH = state.prevHandMetrics;
      const effectiveDt = Math.max(0.016, Math.min(0.25, Number(handMetrics.sampleDtSec) || dt));
      if (prevH && effectiveDt > 0.0001) {
        const rawHandVel =
          (Math.abs(handMetrics.fingerCurl - prevH.fingerCurl) +
            Math.abs(handMetrics.fingerSpread - prevH.fingerSpread) +
            Math.abs(handMetrics.wristTilt - prevH.wristTilt)) /
          effectiveDt;
        const handVel = state.lastHandVel.velocity * 0.35 + rawHandVel * 0.65;
        const sensitivity = Math.max(0.5, Math.min(2.0, Number(mech?.jerkSensitivity) || 1.0));
        const handJerkThreshold = 5.8 / sensitivity;
        const isJerky = handVel > handJerkThreshold;
        const smoothnessScore = isJerky
          ? Math.max(30, Math.round(100 - (handVel - handJerkThreshold) * 14))
          : Math.min(100, Math.round(100 - Math.max(0, handVel - 3.6) * 10));
        vel = { velocity: Math.round(handVel * 100) / 100, isJerky, smoothnessScore };
      } else {
        vel = { velocity: 0, isJerky: false, smoothnessScore: 100 };
      }
      state.prevHandMetrics = handMetrics;
      state.lastHandVel = vel;
      state.symmetrySum += handMetrics.symmetryPct;
      state.symmetrySamples += 1;
      state.smoothnessSum += vel.smoothnessScore;
      state.smoothnessSamples += 1;
    } else {
      vel = state.lastHandVel;
    }
  } else {
    const isFreshPose = metrics.isFreshFrame !== false;
    if (isFreshPose) {
      const effectiveDt = Math.max(0.016, Math.min(0.25, Number(metrics.sampleDtSec) || dt));
      const rawVel = evaluateVelocityControl(state.prevMetrics, metrics, effectiveDt, mech);
      const blendedVelocity = state.lastPoseVel.velocity * 0.3 + rawVel.velocity * 0.7;
      const sensitivity = Math.max(0.5, Math.min(2.0, Number(mech?.jerkSensitivity) || 1.0));
      const jerkThreshold = 0.68 / sensitivity;
      const isJerky = blendedVelocity > jerkThreshold;
      const smoothnessScore = isJerky
        ? Math.max(25, Math.round(100 - (blendedVelocity - jerkThreshold) * 90))
        : Math.min(100, Math.round(100 - Math.max(0, blendedVelocity - 0.32) * 45));
      vel = {
        velocity: Math.round(blendedVelocity * 100) / 100,
        isJerky,
        smoothnessScore,
      };
      state.prevMetrics = metrics;
      state.lastPoseVel = vel;
      state.symmetrySum += metrics.symmetryPct;
      state.symmetrySamples += 1;
      state.smoothnessSum += vel.smoothnessScore;
      state.smoothnessSamples += 1;
    } else {
      vel = state.lastPoseVel;
    }
  }

  if (vel.isJerky && state.jerkyCooldownSec <= 0) {
    state.jerkyEvents += 1;
    state.jerkyCooldownSec = 1.4;
    state.combo = 1;
    state.lastWarningText = 'Ease pace · Smooth, unhurried motion scores higher';
    state.lastWarningTimer = 2.0;
    events.push({ type: 'jerky', intensity: Math.min(1, vel.velocity) });
  }

  // Normalized biomechanical signals relative to neutral baseline
  // Remember canvas Y increases downward: lower Y = raised shoulders, higher Y = dropped shoulders
  const shoulderLiftNorm =
    metrics && baseline ? (baseline.shoulderMidY - metrics.shoulderMidY) / baseline.shoulderWidth : 0;
  // Capture early-session (first 20s) vs late-session (>= 45s or final 40%) relaxed shoulder resting tone
  if (metrics && baseline && !vel.isJerky && shoulderLiftNorm < 0.05) {
    if (state.elapsedSec <= Math.min(20, state.totalDurationSec * 0.25)) {
      state.earlyShoulderLiftSum += shoulderLiftNorm;
      state.earlyShoulderLiftSamples += 1;
    } else if (state.elapsedSec >= Math.min(40, state.totalDurationSec * 0.55)) {
      state.lateShoulderLiftSum += shoulderLiftNorm;
      state.lateShoulderLiftSamples += 1;
    }
  }
  const elbowOpenNorm = metrics && baseline ? metrics.elbowSpread - baseline.elbowSpread : 0;
  const chinTuckNorm =
    metrics && baseline ? (metrics.headOffsetY - baseline.headOffsetY) / baseline.shoulderWidth : 0;
  const headCentered =
    metrics && baseline
      ? Math.abs(metrics.headOffsetX - baseline.headOffsetX) < baseline.shoulderWidth * 0.35
      : true;
  const rotationNorm = metrics ? metrics.rotationProxy : 0;

  let holdMeter = 0;
  let isAligned = false;

  if (activeStage.id === 'shrug-drop') {
    // Stage 1: Autogenic Inhibition — lift slowly (> 0.08), hold 1.6s, drop gently (< -0.025) & rest 1.2s
    if (state.shrugPhase === 'idle' || state.shrugPhase === 'charging') {
      if (shoulderLiftNorm > 0.075 && !vel.isJerky) {
        state.shrugPhase = 'charging';
        state.shrugCharge = Math.min(1, state.shrugCharge + dt * 0.65);
        isAligned = true;
        if (state.shrugCharge >= 1) {
          state.shrugPhase = 'holding';
          state.shrugHoldSec = 0;
          events.push({ type: 'charge-full' });
        }
      } else {
        state.shrugCharge = Math.max(0, state.shrugCharge - dt * 0.35);
      }
      holdMeter = state.shrugCharge;
    } else if (state.shrugPhase === 'holding') {
      if (shoulderLiftNorm > 0.065) {
        state.shrugHoldSec += dt;
        isAligned = true;
        state.holdErrorSqSum += Math.pow(Math.max(0, 0.12 - shoulderLiftNorm), 2);
        state.holdSamples += 1;
        if (state.shrugHoldSec >= shrugHoldTargetSec) {
          state.shrugPhase = 'releasing';
          state.shrugReleaseSec = 0;
          events.push({ type: 'prompt-release' });
        }
      } else {
        state.shrugHoldSec = Math.max(0, state.shrugHoldSec - dt * 0.4);
      }
      holdMeter = Math.min(1, state.shrugHoldSec / shrugHoldTargetSec);
    } else if (state.shrugPhase === 'releasing') {
      // Reward full muscle release BELOW or smoothly back at baseline
      if (shoulderLiftNorm <= -0.015 && !vel.isJerky) {
        state.shrugReleaseSec += dt;
        isAligned = true;
        if (state.shrugReleaseSec >= 1.1) {
          state.stageRepsDone += 1;
          state.exercisesCompleted += 1;
          state.score += Math.round(120 * state.combo);
          state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
          state.shrugPhase = 'idle';
          state.shrugCharge = 0;
          state.shrugHoldSec = 0;
          state.shrugReleaseSec = 0;
          const hpHeal = healSessionHeroHp(state, repHpHeal);
          events.push({ type: 'rep-complete', stage: 'shrug-drop', points: 120, hpHeal });
        }
      }
      holdMeter = Math.min(1, state.shrugReleaseSec / 1.1);
    }
  } else if (activeStage.id === 'scapular-w') {
    // Stage 2: Scapular Retraction ("W" / Chest Open)
    const isRetracted = elbowOpenNorm > 0.14 && !vel.isJerky;
    if (isRetracted) {
      state.auraRadius = Math.min(1, state.auraRadius + dt * 0.8);
      state.scapularHoldSec += dt;
      isAligned = true;
      state.holdErrorSqSum += Math.pow(Math.max(0, 0.25 - elbowOpenNorm), 2);
      state.holdSamples += 1;
      if (state.scapularHoldSec >= 2.2) {
        state.stageRepsDone += 1;
        state.exercisesCompleted += 1;
        state.score += Math.round(135 * state.combo);
        state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
        state.scapularHoldSec = 0;
        const hpHeal = healSessionHeroHp(state, repHpHeal);
        events.push({ type: 'rep-complete', stage: 'scapular-w', points: 135, hpHeal });
      }
    } else {
      state.auraRadius = Math.max(0, state.auraRadius - dt * 0.45);
      state.scapularHoldSec = Math.max(0, state.scapularHoldSec - dt * 0.25);
    }
    holdMeter = Math.min(1, state.scapularHoldSec / 2.2);
  } else if (activeStage.id === 'cervical-tuck') {
    // Stage 3: Cervical Retraction (Chin Tuck / Head Alignment)
    const isTucked = (chinTuckNorm > 0.045 || metrics.headForwardZ > baseline.headForwardZ + 0.02) && headCentered && !vel.isJerky;
    if (isTucked) {
      state.tuckFocus = Math.min(1, state.tuckFocus + dt * 0.75);
      state.tuckHoldSec += dt;
      isAligned = true;
      state.holdErrorSqSum += Math.pow(Math.abs(metrics.headOffsetX - baseline.headOffsetX), 2);
      state.holdSamples += 1;
      if (state.tuckHoldSec >= 2.4) {
        state.stageRepsDone += 1;
        state.exercisesCompleted += 1;
        state.score += Math.round(130 * state.combo);
        state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
        state.tuckHoldSec = 0;
        const hpHeal = healSessionHeroHp(state, repHpHeal);
        events.push({ type: 'rep-complete', stage: 'cervical-tuck', points: 130, hpHeal });
      }
    } else {
      state.tuckFocus = Math.max(0, state.tuckFocus - dt * 0.4);
      state.tuckHoldSec = Math.max(0, state.tuckHoldSec - dt * 0.25);
    }
    holdMeter = Math.min(1, state.tuckHoldSec / 2.4);
  } else if (activeStage.id === 'thoracic-rotation') {
    // Stage 4: Gentle Thoracic Rotation through wide left/right gates
    const inTargetGate =
      state.rotationTargetSide < 0 ? rotationNorm < -0.22 : rotationNorm > 0.22;
    if (inTargetGate && !vel.isJerky) {
      state.rotationHoldSec += dt;
      isAligned = true;
      if (state.rotationHoldSec >= 1.8) {
        state.stageRepsDone += 1;
        state.exercisesCompleted += 1;
        state.score += Math.round(125 * state.combo);
        state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
        state.rotationHoldSec = 0;
        state.rotationTargetSide *= -1;
        const hpHeal = healSessionHeroHp(state, repHpHeal);
        events.push({ type: 'rep-complete', stage: 'thoracic-rotation', points: 125, hpHeal });
      }
    } else {
      state.rotationHoldSec = Math.max(0, state.rotationHoldSec - dt * 0.3);
    }
    holdMeter = Math.min(1, state.rotationHoldSec / 1.8);
  } else if (activeStage.id === 'vagal-breath') {
    // Stage 5: Parasympathetic Breath Pacing (4s Inhale / 6s Exhale)
    // Calm shoulders + smooth breathing alignment (or Space hold on inhale / release on exhale in Sim Mode)
    const calmShoulders = !vel.isJerky && Math.abs(shoulderLiftNorm) < 0.14;
    const breathMatched =
      breath.phase === 'inhale'
        ? calmShoulders && (simBreathInhale || shoulderLiftNorm > -0.04)
        : calmShoulders && (!simBreathInhale || shoulderLiftNorm <= 0.03);

    if (breathMatched) {
      state.breathAlignSec += dt;
      isAligned = true;
      if (state.breathAlignSec >= 4.5) {
        state.stageRepsDone += 1;
        state.exercisesCompleted += 1;
        state.score += Math.round(140 * state.combo);
        state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
        state.breathAlignSec = 0;
        const hpHeal = healSessionHeroHp(state, repHpHeal);
        events.push({ type: 'rep-complete', stage: 'vagal-breath', points: 140, hpHeal });
      }
    }
    holdMeter = Math.min(1, state.breathAlignSec / 4.5);
  } else if (activeStage.id === 'finger-bloom' && handMetrics) {
    // Hand Stage 1: Autogenic Soft Fist -> Wide Finger Bloom release
    if (state.handPhase === 'idle' || state.handPhase === 'clenching') {
      if (handMetrics.fingerCurl >= 0.56 && !vel.isJerky) {
        state.handPhase = 'clenching';
        state.handCharge = Math.min(1, state.handCharge + dt * 1.15);
        isAligned = true;
        if (state.handCharge >= 1) {
          state.handPhase = 'holding';
          state.handHoldSec = 0;
          events.push({ type: 'charge-full' });
        }
      } else {
        state.handCharge = Math.max(0, state.handCharge - dt * 0.45);
      }
      holdMeter = state.handCharge;
    } else if (state.handPhase === 'holding') {
      if (handMetrics.fingerCurl >= 0.52) {
        state.handHoldSec += dt;
        isAligned = true;
        state.holdErrorSqSum += Math.pow(Math.max(0, 0.72 - handMetrics.fingerCurl), 2);
        state.holdSamples += 1;
        if (state.handHoldSec >= 1.1) {
          state.handPhase = 'blooming';
          state.handBloomSec = 0;
          events.push({ type: 'prompt-release' });
        }
      } else {
        state.handHoldSec = Math.max(0, state.handHoldSec - dt * 0.4);
      }
      holdMeter = Math.min(1, state.handHoldSec / 1.1);
    } else if (state.handPhase === 'blooming') {
      if (handMetrics.fingerSpread >= 0.62 && !vel.isJerky) {
        state.handBloomSec += dt;
        isAligned = true;
        if (state.handBloomSec >= 1.2) {
          state.stageRepsDone += 1;
          state.exercisesCompleted += 1;
          state.score += Math.round(130 * state.combo);
          state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
          state.handPhase = 'idle';
          state.handCharge = 0;
          state.handHoldSec = 0;
          state.handBloomSec = 0;
          const hpHeal = healSessionHeroHp(state, repHpHeal);
          events.push({ type: 'rep-complete', stage: 'finger-bloom', points: 130, hpHeal });
        }
      } else {
        state.handBloomSec = Math.max(0, state.handBloomSec - dt * 0.35);
      }
      holdMeter = Math.min(1, state.handBloomSec / 1.2);
    }
  } else if (activeStage.id === 'wrist-tendon-glide' && handMetrics) {
    // Hand Stage 2: Alternating slow radial/ulnar wrist wave through calm left/right arcs
    const inTargetArc =
      state.wristTargetSide < 0 ? handMetrics.wristTilt < -0.32 : handMetrics.wristTilt > 0.32;
    if (inTargetArc && !vel.isJerky) {
      state.wristHoldSec += dt;
      isAligned = true;
      state.holdErrorSqSum += Math.pow(Math.max(0, 0.52 - Math.abs(handMetrics.wristTilt)), 2);
      state.holdSamples += 1;
      if (state.wristHoldSec >= 1.5) {
        state.stageRepsDone += 1;
        state.exercisesCompleted += 1;
        state.score += Math.round(125 * state.combo);
        state.combo = Math.min(4, +(state.combo + 0.25).toFixed(2));
        state.wristHoldSec = 0;
        state.wristTargetSide *= -1;
        const hpHeal = healSessionHeroHp(state, repHpHeal);
        events.push({ type: 'rep-complete', stage: 'wrist-tendon-glide', points: 125, hpHeal });
      }
    } else {
      state.wristHoldSec = Math.max(0, state.wristHoldSec - dt * 0.32);
    }
    holdMeter = Math.min(1, state.wristHoldSec / 1.5);
  }

  // Advance to next stage when targetReps reached
  if (state.stageRepsDone >= activeStage.targetReps) {
    state.stageRepsDone = 0;
    state.eyeStageElapsedSec = 0;
    state.eyeLastAudioCue = null;
    state.stageIndex += 1;
    const stageHpHeal = healSessionHeroHp(state, stageHpBonus);
    events.push({ type: 'stage-complete', completedStageId: activeStage.id, hpHeal: stageHpHeal });
    if (state.stageIndex >= state.stages.length) {
      // Loop smoothly if timer still has remaining time, or finish if close to end
      if (state.elapsedSec >= state.totalDurationSec * 0.72) {
        return {
          activeStage,
          breath,
          stageProgress: 1,
          holdMeter: 1,
          isAligned,
          events,
          sessionDone: true,
        };
      }
      state.stageIndex = 0;
    }
  }

  const stageProgress = Math.min(1, state.stageRepsDone / Math.max(1, activeStage.targetReps));
  const sessionDone = state.elapsedSec >= state.totalDurationSec;

  return {
    activeStage: state.stages[state.stageIndex] || activeStage,
    breath,
    stageProgress,
    holdMeter,
    isAligned,
    events,
    sessionDone,
  };
}

/**
 * Compute Before-vs-After True Tension-Drop Index from pre/post shoulder drop delta,
 * neuromuscular smoothness, and completed release reps.
 */
export function computeTensionDropIndex({
  earlyShoulderLift = 0,
  lateShoulderLift = 0,
  avgSmoothness = 90,
  symmetryIndex = 92,
  exercisesCompleted = 0,
  durationSec = 60,
} = {}) {
  // Positive dropDelta means shoulders settled LOWER (more relaxed) at the end than at the start
  const dropDelta = (Number(earlyShoulderLift) || 0) - (Number(lateShoulderLift) || 0);
  const postureReleasePoints = Math.max(0, Math.min(18, dropDelta * 260));
  const repFactor = Math.min(1, (Number(exercisesCompleted) || 0) / 4);
  const timeFactor = Math.min(1, (Number(durationSec) || 0) / 90);
  const effortGate = Math.max(repFactor, timeFactor * 0.65);

  const stillnessScore = Math.max(
    45,
    Math.min(100, Math.round((Number(avgSmoothness) || 90) * 0.65 + (Number(symmetryIndex) || 92) * 0.35))
  );

  const baseRelease = effortGate * (10 + (stillnessScore - 60) * 0.35);
  const tensionDropPct =
    exercisesCompleted <= 0 && durationSec < 15
      ? 0
      : Math.max(4, Math.min(44, Math.round(baseRelease + postureReleasePoints)));

  const releaseLevel =
    tensionDropPct >= 24 ? 'deep' : tensionDropPct >= 14 ? 'moderate' : 'gentle';

  return {
    tensionDropPct,
    stillnessScore,
    releaseLevel,
  };
}

/**
 * Compile final immutable session summary snapshot for display and batched Firestore persistence.
 */
export function buildSessionSummary(state, { weightKg = 70, inputMode = 'camera', standingResetCompleted = false } = {}) {
  const durationSec = Math.max(5, Math.round(state.elapsedSec));
  const symmetryIndex =
    state.symmetrySamples > 0
      ? Math.round(state.symmetrySum / state.symmetrySamples)
      : 92;

  const avgSmoothness =
    state.smoothnessSamples > 0
      ? Math.round(state.smoothnessSum / state.smoothnessSamples)
      : 90;

  const formAccuracy = Math.max(
    40,
    Math.min(100, Math.round(avgSmoothness * 0.6 + symmetryIndex * 0.4 - Math.min(15, state.jerkyEvents * 2)))
  );

  // Lower variance is better; express as 0-100 stability score (higher = steadier holds)
  const rmsError =
    state.holdSamples > 0
      ? Math.sqrt(state.holdErrorSqSum / state.holdSamples)
      : 0.04;
  const holdStabilityVariance = Math.max(4, Math.min(48, Math.round(rmsError * 180)));

  // Before-vs-After True Tension Drop calculation
  const earlyAvg =
    state.earlyShoulderLiftSamples > 0
      ? state.earlyShoulderLiftSum / state.earlyShoulderLiftSamples
      : 0;
  const lateAvg =
    state.lateShoulderLiftSamples > 0
      ? state.lateShoulderLiftSum / state.lateShoulderLiftSamples
      : earlyAvg - (state.exercisesCompleted > 0 ? 0.025 : 0);
  const tensionDrop = computeTensionDropIndex({
    earlyShoulderLift: earlyAvg,
    lateShoulderLift: lateAvg,
    avgSmoothness,
    symmetryIndex,
    exercisesCompleted: state.exercisesCompleted,
    durationSec,
  });

  // Weighted average MET: restorative seated eye therapy uses honest 1.2 MET
  const avgMet = state.isEyeProtocol
    ? EYE_CLINICAL_MET
    : standingResetCompleted
      ? 2.25
      : 2.05;
  const estimatedCalories = calculateEstimatedCalories(avgMet, weightKg, durationSec);
  const avgHeadStillnessPct =
    state.eyeHeadStillnessSamples > 0
      ? Math.round(state.eyeHeadStillnessSum / state.eyeHeadStillnessSamples)
      : 96;

  const mech = state.mechanics || null;
  const xpMult = Math.max(0.5, Math.min(3.0, Number(mech?.xpMultiplier) || 1.0));
  const sparksMult = Math.max(0.5, Math.min(3.0, Number(mech?.sparksMultiplier) || 1.0));
  const bonusStandingXp = standingResetCompleted ? 45 : 0;
  const baseXp = Math.max(35, Math.round(state.score * 0.22 + state.exercisesCompleted * 18 + bonusStandingXp));
  const xpEarned = Math.max(20, Math.round(baseXp * xpMult));
  const baseCoins = Math.max(20, Math.round(baseXp * 0.45 + (standingResetCompleted ? 20 : 0)));
  const coinsEarned = Math.max(10, Math.round(baseCoins * sparksMult));

  const hpBefore = Math.max(0, Math.min(100, Math.round(Number(state.startHp) ?? 60)));
  const liveHpClamped = Math.max(hpBefore, Math.min(100, Math.round(Number(state.liveHp) ?? hpBefore)));
  const hasFullEffort =
    state.exercisesCompleted >= 2 || state.elapsedSec >= 45 || standingResetCompleted;
  const hasBriefEffort = state.exercisesCompleted >= 1 || state.elapsedSec >= 15;

  let hpAfter = liveHpClamped;
  if (hasFullEffort) {
    const formulaHpAfter = updateReadinessScore(hpBefore, {
      formAccuracy,
      symmetryIndex,
      jerkyEvents: state.jerkyEvents,
      standingResetCompleted,
    });
    hpAfter = Math.max(liveHpClamped, formulaHpAfter);
  } else if (hasBriefEffort) {
    hpAfter = Math.min(100, Math.max(liveHpClamped, hpBefore + 4));
  }
  const hpHealed = Math.max(0, hpAfter - hpBefore);

  return {
    protocolId: state.protocolId,
    isEyeProtocol: Boolean(state.isEyeProtocol),
    completeBlinks: state.eyeCompleteBlinks || 0,
    avgHeadStillnessPct,
    durationSec,
    exercisesCompleted: state.exercisesCompleted,
    formAccuracy,
    symmetryIndex,
    holdStabilityVariance,
    tensionDropPct: tensionDrop.tensionDropPct,
    stillnessScore: tensionDrop.stillnessScore,
    releaseLevel: tensionDrop.releaseLevel,
    jerkyEvents: state.jerkyEvents,
    estimatedCalories,
    avgMet,
    weightKg,
    score: Math.round(state.score),
    xpEarned,
    coinsEarned,
    hpBefore,
    hpAfter,
    hpHealed,
    standingResetCompleted,
    inputMode,
  };
}
