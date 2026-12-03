/**
 * Physio Hack — Sunset Coast Cruise Cockpit Steering & Hand-Grip Telemetry
 * Pure JavaScript helpers (zero Vue/DOM coupling) mapping MediaPipe hands and
 * simulated steering controls onto a tactile cockpit steering wheel & hand mirror.
 */

export const WHEEL_MAX_VISUAL_DEG = 68;
export const WHEEL_STEER_DEADZONE = 0.045;
export const WHEEL_TARGET_CENTER = Object.freeze({ x: 0.5, y: 0.56 });
export const WHEEL_TARGET_RADIUS = 0.21;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Apply a calm ergonomic center deadzone and smooth progressive S-curve so driving
 * straight feels rock-steady without wrist tremor wobble while curves feel responsive.
 */
export function shapeSteeringCurve(rawSteer, deadzone = WHEEL_STEER_DEADZONE) {
  const clamped = clamp(Number(rawSteer) || 0, -1, 1);
  const abs = Math.abs(clamped);
  if (abs <= deadzone) return 0;
  const rescaled = (abs - deadzone) / (1 - deadzone);
  const curved = Math.pow(rescaled, 1.15);
  return Math.sign(clamped) * clamp(curved, 0, 1);
}

/**
 * Classify a single hand's grip gesture on the steering wheel.
 */
export function classifyWheelHandGesture(hand) {
  if (!hand) return 'idle';
  const curl = Number(hand.curl) || 0;
  const spread = Number(hand.spread) || 0;
  if (curl >= 0.58) return 'brake';
  if (spread >= 0.44 && curl < 0.44) return 'boost';
  return 'grip';
}

/**
 * Compute visual cockpit wheel rotation, left/right hand grip states, and
 * actionable ergonomic hand-positioning guidance for the cockpit HUD & mirror.
 */
export function computeCockpitSteeringState({
  steerAngle = 0,
  steerMode = 'none',
  inputMode = 'camera',
  speedKmh = 0,
  boostFactor = 0,
  brakeFactor = 0,
  laneX = 0,
  roadHalfWidth = 4.5,
  gear = 1,
  driveState = 'drive',
  transmissionMode = 'auto',
  rpmRatio = 0.22,
  gearLabelKey = 'gameroom.drive.gear1Name',
  handMetrics = null,
} = {}) {
  const safeSteer = clamp(Number(steerAngle) || 0, -1, 1);
  const wheelAngleDeg = Math.round(safeSteer * WHEEL_MAX_VISUAL_DEG * 10) / 10;
  const rad = (wheelAngleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  // Normalized rim grip positions at 9 o'clock (-1, 0) and 3 o'clock (+1, 0) rotated with the wheel
  const leftRim = { x: -cosA, y: -sinA };
  const rightRim = { x: cosA, y: sinA };

  const safeDriveState = driveState === 'neutral' ? 'neutral' : 'drive';
  const pedalState =
    brakeFactor > 0.35
      ? 'brake'
      : safeDriveState === 'neutral'
        ? 'coast'
        : boostFactor > 0.35
          ? 'boost'
          : 'cruise';
  const safeSpeed = Math.max(0, Math.round(Number(speedKmh) || 0));
  const speedRatio = clamp(safeSpeed / 92, 0, 1);
  const laneNorm = clamp((Number(laneX) || 0) / Math.max(1, Number(roadHalfWidth) || 4.5), -1, 1);
  const transmissionFields = {
    gear: clamp(Math.round(Number(gear) || 1), 1, 3),
    driveState: safeDriveState,
    transmissionMode: transmissionMode === 'manual' ? 'manual' : 'auto',
    rpmRatio: Math.round(clamp(Number(rpmRatio) || 0.2, 0.12, 1) * 100) / 100,
    gearLabelKey: gearLabelKey || 'gameroom.drive.gear1Name',
  };

  if (inputMode === 'simulated' || steerMode === 'simulated') {
    const simGesture = pedalState === 'brake' ? 'brake' : pedalState === 'boost' ? 'boost' : 'grip';
    return {
      gripStatus: 'sim',
      wheelAngleDeg,
      steerAngle: safeSteer,
      pedalState,
      speedKmh: safeSpeed,
      speedRatio,
      laneNorm,
      handsCount: 2,
      postureHintKey: '',
      ...transmissionFields,
      leftHand: {
        detected: true,
        onRim: true,
        gesture: simGesture,
        normX: 0.5 + leftRim.x * WHEEL_TARGET_RADIUS,
        normY: 0.56 + leftRim.y * WHEEL_TARGET_RADIUS,
        rimX: leftRim.x,
        rimY: leftRim.y,
      },
      rightHand: {
        detected: true,
        onRim: true,
        gesture: simGesture,
        normX: 0.5 + rightRim.x * WHEEL_TARGET_RADIUS,
        normY: 0.56 + rightRim.y * WHEEL_TARGET_RADIUS,
        rimX: rightRim.x,
        rimY: rightRim.y,
      },
    };
  }

  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];

  if (hands.length >= 2) {
    const sorted = hands
      .slice(0, 2)
      .sort((a, b) => (Number(a.palmX) || 0.5) - (Number(b.palmX) || 0.5));
    const l = sorted[0];
    const r = sorted[1];
    const span = Math.hypot((r.palmX || 0.65) - (l.palmX || 0.35), (r.palmY || 0.5) - (l.palmY || 0.5));
    const avgY = ((Number(l.palmY) || 0.55) + (Number(r.palmY) || 0.55)) * 0.5;

    let postureHintKey = '';
    if (span < 0.14) {
      postureHintKey = 'gameroom.drive.hintWidenHands';
    } else if (avgY > 0.82) {
      postureHintKey = 'gameroom.drive.hintLiftHands';
    } else if (avgY < 0.2) {
      postureHintKey = 'gameroom.drive.hintLowerHands';
    }

    return {
      gripStatus: 'locked-2h',
      wheelAngleDeg,
      steerAngle: safeSteer,
      pedalState,
      speedKmh: safeSpeed,
      speedRatio,
      laneNorm,
      handsCount: hands.length,
      postureHintKey,
      ...transmissionFields,
      leftHand: {
        detected: true,
        onRim: true,
        gesture: classifyWheelHandGesture(l),
        normX: clamp(Number(l.palmX) || 0.32, 0.04, 0.96),
        normY: clamp(Number(l.palmY) || 0.56, 0.04, 0.96),
        rimX: leftRim.x,
        rimY: leftRim.y,
      },
      rightHand: {
        detected: true,
        onRim: true,
        gesture: classifyWheelHandGesture(r),
        normX: clamp(Number(r.palmX) || 0.68, 0.04, 0.96),
        normY: clamp(Number(r.palmY) || 0.56, 0.04, 0.96),
        rimX: rightRim.x,
        rimY: rightRim.y,
      },
    };
  }

  if (hands.length === 1) {
    const h = hands[0];
    const px = clamp(Number(h.palmX) || 0.5, 0.04, 0.96);
    const py = clamp(Number(h.palmY) || 0.56, 0.04, 0.96);
    const isLeftSide = px < 0.5;
    const gesture = classifyWheelHandGesture(h);

    return {
      gripStatus: 'one-hand',
      wheelAngleDeg,
      steerAngle: safeSteer,
      pedalState,
      speedKmh: safeSpeed,
      speedRatio,
      laneNorm,
      handsCount: 1,
      postureHintKey: 'gameroom.drive.hintAddSecondHand',
      ...transmissionFields,
      leftHand: {
        detected: isLeftSide,
        onRim: isLeftSide,
        gesture: isLeftSide ? gesture : 'idle',
        normX: isLeftSide ? px : 0.3,
        normY: isLeftSide ? py : 0.56,
        rimX: leftRim.x,
        rimY: leftRim.y,
      },
      rightHand: {
        detected: !isLeftSide,
        onRim: !isLeftSide,
        gesture: !isLeftSide ? gesture : 'idle',
        normX: !isLeftSide ? px : 0.7,
        normY: !isLeftSide ? py : 0.56,
        rimX: rightRim.x,
        rimY: rightRim.y,
      },
    };
  }

  return {
    gripStatus: 'searching',
    wheelAngleDeg,
    steerAngle: safeSteer,
    pedalState,
    speedKmh: safeSpeed,
    speedRatio,
    laneNorm,
    handsCount: 0,
    postureHintKey: 'gameroom.drive.hintHoldNineThree',
    ...transmissionFields,
    leftHand: {
      detected: false,
      onRim: false,
      gesture: 'idle',
      normX: 0.29,
      normY: 0.56,
      rimX: leftRim.x,
      rimY: leftRim.y,
    },
    rightHand: {
      detected: false,
      onRim: false,
      gesture: 'idle',
      normX: 0.71,
      normY: 0.56,
      rimX: rightRim.x,
      rimY: rightRim.y,
    },
  };
}
