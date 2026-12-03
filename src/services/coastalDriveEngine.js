/**
 * Physio Hack — Sunset Coast Cruise (3D Hand-Steered Coastal Driving Engine)
 * Pure JavaScript simulation (zero Three.js / DOM coupling) for deterministic testing and 60fps play.
 *
 * Clinical Physiotherapy Mechanics:
 * 1. Two-Hand Air Steering Wheel: Hold both hands at chest height and rotate smoothly like a wheel
 *    to open rounded shoulders, activate scapular stabilizers, and mobilize forearm pronation/supination.
 * 2. Automatic 1-Hand Wrist-Tilt Fallback: If one hand rests out of frame, single-hand wrist tilt
 *    takes over smoothly with zero jarring snap.
 * 3. Open-Palm Breeze Cruise (Finger Bloom): Spread fingers wide to stretch keyboard flexors and
 *    glide into golden breeze speed.
 * 4. Soft-Fist Calm Brake: Gentle soft fist slows smoothly into scenic coastal curves.
 * 5. Anti-Jerkiness Guard: Rewards smooth, controlled arcs with Flow Combo, Circulation Warmth,
 *    and live Hero HP healing — zero harsh crashes or stressful fail states.
 */

import { calculateEstimatedCalories } from './physioEngine.js';
import { shapeSteeringCurve } from './coastalSteeringHud.js';

export const COASTAL_GEARS = Object.freeze([
  Object.freeze({ gear: 1, id: 'scenic', labelKey: 'gameroom.drive.gear1Name', targetMps: 17.5, minMps: 0, maxMps: 19.5 }),
  Object.freeze({ gear: 2, id: 'cruise', labelKey: 'gameroom.drive.gear2Name', targetMps: 25.0, minMps: 15.5, maxMps: 28.0 }),
  Object.freeze({ gear: 3, id: 'breeze', labelKey: 'gameroom.drive.gear3Name', targetMps: 33.5, minMps: 24.0, maxMps: 36.5 }),
]);

export const COASTAL_DRIVE_CONFIG = {
  durationSec: 90,
  roadHalfWidth: 4.5, // playable asphalt half-width in meters
  shoulderLimit: 5.1, // gentle sandy cushion boundary
  baseSpeedMps: 25.0, // calm scenic coastal cruise (~60 km/h feel, Gear 2)
  boostSpeedMps: 34.0, // open-palm golden breeze overdrive (~82 km/h, Gear 3)
  brakeSpeedMps: 14.5, // soft-fist calm curve ease (~35 km/h, Gear 1)
  launchStartSpeedMps: 4.5, // smooth rolling pull-away (~11 km/h) on drive start into Gear 1 -> 2 -> 3
  neutralCoastMinMps: 4.2, // calm rolling glide floor (~10 km/h) when coasting in Neutral
  neutralCoastDrag: 0.34, // smooth aerodynamic coasting deceleration factor in Neutral
  manualGestureHoldSec: 0.24, // deliberate bloom/fist hold in Manual mode to shift gears
  manualShiftCooldownSec: 0.72, // calm debounce between gesture gear shifts
  checkpointSpacingM: 64,
  orbSpacingM: 18,
  checkpointHalfWidth: 2.35,
  orbCaptureRadius: 1.55,
  bloomSpreadThreshold: 0.44,
  fistCurlThreshold: 0.58,
  jerkSteerVelocityThreshold: 4.4, // rad/sec equivalent on steering wheel
  metValue: 1.9, // Two-hand chest-height air steering + shoulder opening
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function createSeededRandom(seed = 707) {
  let s = (Number(seed) || 707) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Smooth low-frequency coastal highway centerline X(z) in world meters.
 * Continuous C2 curve so the 3D ribbon, camera, checkpoints, and scenery align seamlessly.
 */
export function roadCenterAt(z) {
  return Math.sin(z * 0.011) * 9.5 + Math.sin(z * 0.0047 + 1.1) * 14.0;
}

/**
 * Derivative dX/dZ of the coastal highway centerline for tangent heading & camera look-ahead.
 */
export function roadSlopeAt(z) {
  return Math.cos(z * 0.011) * 9.5 * 0.011 + Math.cos(z * 0.0047 + 1.1) * 14.0 * 0.0047;
}

/**
 * Compute steering input [-1..1] from MediaPipe hand metrics.
 * Prefers Two-Hand Air Steering Wheel when >= 2 hands are visible; falls back smoothly to 1-hand tilt.
 */
export function computeAirWheelInput(handMetrics, cfg = COASTAL_DRIVE_CONFIG) {
  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];
  if (hands.length === 0) {
    return {
      hasInput: false,
      steerMode: 'none',
      targetSteer: 0,
      wantsBoost: false,
      wantsBrake: false,
      wheelSpreadDist: 0,
      handsCount: 0,
    };
  }

  let wantsBoost = false;
  let wantsBrake = false;
  for (let i = 0; i < hands.length; i += 1) {
    const h = hands[i];
    if ((h.spread || 0) >= cfg.bloomSpreadThreshold && (h.curl || 0) < 0.44) {
      wantsBoost = true;
    }
    if ((h.curl || 0) >= cfg.fistCurlThreshold) {
      wantsBrake = true;
    }
  }
  if (wantsBrake) wantsBoost = false;

  if (hands.length >= 2) {
    // Sort hands left-to-right in mirrored screen space (left palm has smaller palmX)
    const sorted = hands
      .slice(0, 2)
      .sort((a, b) => (Number(a.palmX) || 0.5) - (Number(b.palmX) || 0.5));
    const left = sorted[0];
    const right = sorted[1];
    const dx = Math.max(0.06, (Number(right.palmX) || 0.65) - (Number(left.palmX) || 0.35));
    const dy = (Number(right.palmY) || 0.5) - (Number(left.palmY) || 0.5);
    // Clockwise wheel turn: left hand rises (smaller Y), right hand lowers (larger Y) => dy > 0 => steer right (+1)
    const rawAngle = Math.atan2(dy, dx);
    const normalizedSteer = shapeSteeringCurve(clamp(rawAngle / 0.52, -1, 1));

    return {
      hasInput: true,
      steerMode: 'two-hand',
      targetSteer: normalizedSteer,
      wantsBoost,
      wantsBrake,
      wheelSpreadDist: Math.hypot(dx, dy),
      handsCount: hands.length,
    };
  }

  // Automatic 1-hand wrist-tilt fallback
  const single = hands[0];
  const tiltSteer = shapeSteeringCurve(clamp((Number(single.tilt) || 0) * 1.15, -1, 1));
  return {
    hasInput: true,
    steerMode: 'one-hand',
    targetSteer: tiltSteer,
    wantsBoost,
    wantsBrake,
    wheelSpreadDist: 0,
    handsCount: 1,
  };
}

export function createCoastalDriveEngine({
  durationSec = COASTAL_DRIVE_CONFIG.durationSec,
  startingHp = 60,
  seed = 707,
} = {}) {
  const cfg = COASTAL_DRIVE_CONFIG;
  const rand = createSeededRandom(seed);
  const safeDuration = Math.max(20, Number(durationSec) || cfg.durationSec);
  const safeStartHp = clamp(Math.round(Number(startingHp) ?? 60), 0, 100);

  // Pooled Sunbeam Checkpoint Arches (6 ahead of the car at all times)
  const checkpoints = Array.from({ length: 6 }, (_, i) => ({
    id: i,
    z: 54 + i * cfg.checkpointSpacingM,
    laneX: 0,
    passed: false,
    passAnim: 0,
    hue: 38,
  }));

  // Pooled Amber Breeze Orbs (18 orbs forming smooth steering arcs between checkpoints)
  const orbs = Array.from({ length: 18 }, (_, i) => ({
    id: i,
    z: 24 + i * cfg.orbSpacingM,
    laneX: 0,
    collected: false,
    collectAnim: 0,
  }));

  function pickCheckpointLane(index) {
    const pattern = [0, 2.0, -2.1, 1.8, -1.9, 0.2, 2.2, -2.0];
    const base = pattern[index % pattern.length];
    return clamp(base + (rand() - 0.5) * 0.65, -2.6, 2.6);
  }

  let nextCheckpointSeq = 0;
  let nextOrbSeq = 0;

  for (let i = 0; i < checkpoints.length; i += 1) {
    checkpoints[i].laneX = pickCheckpointLane(nextCheckpointSeq);
    nextCheckpointSeq += 1;
  }

  function assignOrbPosition(orb, zPos) {
    orb.z = zPos;
    orb.collected = false;
    orb.collectAnim = 0;
    // Arrange orbs in graceful sinusoidal lines across the asphalt lanes
    orb.laneX = clamp(Math.sin(nextOrbSeq * 0.52) * 2.55, -2.85, 2.85);
    nextOrbSeq += 1;
  }

  for (let i = 0; i < orbs.length; i += 1) {
    assignOrbPosition(orbs[i], 24 + i * cfg.orbSpacingM);
  }

  // Runtime state
  let elapsedSec = 0;
  let remainingSec = safeDuration;
  let finished = false;
  let distanceM = 0;
  let laneX = 0; // lateral offset from road centerline [-shoulderLimit..+shoulderLimit]
  let laneVel = 0;
  let steerAngle = 0; // smoothed steering [-1..1]
  let rawTargetSteer = 0;
  let prevSampleSteer = 0;
  let hasPrevSampleSteer = false;
  let smoothSteerVel = 0;
  let speedMps = cfg.launchStartSpeedMps; // Start from gentle roll-off and smoothly auto-accelerate
  let driveState = 'drive'; // 'drive' (engine engaged) | 'neutral' (coasting glide)
  let transmissionMode = 'auto'; // 'auto' | 'manual'
  let currentGear = 1; // 1 | 2 | 3
  let rpmRatio = 0.16; // 0.12..0.98 visual tachometer needle
  let shiftRpmDip = 0; // brief RPM drop right after upshift for tactile feel
  let manualUpHoldSec = 0;
  let manualDownHoldSec = 0;
  let manualShiftCooldown = 0;
  let boostFactor = 0; // 0..1
  let brakeFactor = 0; // 0..1
  let steerMode = 'none'; // 'two-hand' | 'one-hand' | 'simulated' | 'none'
  let handsDetected = 0;
  let lastInputMode = 'camera';

  let score = 0;
  let combo = 1;
  let bestCombo = 1;
  let comboTimer = 0;
  let checkpointsPassed = 0;
  let orbsCollected = 0;
  let twoHandSec = 0;
  let boostSec = 0;
  let circulationWarmth = 20;
  let peakWarmthPct = 20;
  let liveHeroHp = safeStartHp;
  let hpHealedAccum = 0;
  let hpRewardBudget = 0;
  let calmCooldown = 0;
  let shoulderNudgeCooldown = 0;
  let jerkyEvents = 0;
  let smoothSamples = 0;
  let smoothSum = 0;
  let symmetrySamples = 0;
  let symmetrySum = 0;
  let checkpointFlash = 0;
  const pendingEvents = [];

  // Simulated keyboard/pointer controls (updated by GameRoomStage)
  const simInput = {
    left: false,
    right: false,
    boost: false,
    brake: false,
    pointerSteer: null, // optional [-1..1]
  };

  function grantHeroHeal(amount) {
    const safeAmt = Math.max(0, amount);
    hpRewardBudget += safeAmt;
    let healed = 0;
    while (hpRewardBudget >= 1 && liveHeroHp < 100) {
      hpRewardBudget -= 1;
      liveHeroHp += 1;
      hpHealedAccum += 1;
      healed += 1;
    }
    return healed;
  }

  function setSimulatedControls(partial = {}) {
    if (partial.left !== undefined) simInput.left = Boolean(partial.left);
    if (partial.right !== undefined) simInput.right = Boolean(partial.right);
    if (partial.boost !== undefined) simInput.boost = Boolean(partial.boost);
    if (partial.brake !== undefined) simInput.brake = Boolean(partial.brake);
    if (partial.pointerSteer !== undefined) {
      simInput.pointerSteer =
        partial.pointerSteer === null ? null : clamp(Number(partial.pointerSteer) || 0, -1, 1);
    }
  }

  function applyGearChange(nextGear, { emitEvent = true } = {}) {
    const clampedGear = clamp(Math.round(Number(nextGear) || 1), 1, 3);
    if (clampedGear === currentGear) return false;
    const direction = clampedGear > currentGear ? 'up' : 'down';
    currentGear = clampedGear;
    shiftRpmDip = direction === 'up' ? 0.24 : -0.12;
    if (emitEvent) {
      pendingEvents.push({
        type: 'gear-shift',
        gear: currentGear,
        direction,
        transmissionMode,
      });
    }
    return true;
  }

  function setDriveState(nextState) {
    const target = nextState === 'neutral' ? 'neutral' : 'drive';
    if (target === driveState) return driveState;
    driveState = target;
    manualUpHoldSec = 0;
    manualDownHoldSec = 0;
    if (driveState === 'drive') {
      // Match active gear cleanly to current coasting speed when re-engaging Drive
      const matched = speedMps >= 27.5 ? 3 : speedMps >= 17.5 ? 2 : 1;
      if (transmissionMode === 'auto') currentGear = matched;
      shiftRpmDip = -0.14;
      pendingEvents.push({
        type: 'gear-shift',
        gear: currentGear,
        direction: 'up',
        transmissionMode,
        driveState: 'drive',
      });
    } else {
      shiftRpmDip = 0.28;
      pendingEvents.push({
        type: 'gear-shift',
        gear: 0,
        direction: 'down',
        transmissionMode,
        driveState: 'neutral',
      });
    }
    return driveState;
  }

  function toggleDriveState() {
    return setDriveState(driveState === 'drive' ? 'neutral' : 'drive');
  }

  function setTransmissionMode(mode) {
    const nextMode = mode === 'manual' ? 'manual' : 'auto';
    if (driveState !== 'drive') {
      setDriveState('drive');
    }
    if (nextMode === transmissionMode) return transmissionMode;
    transmissionMode = nextMode;
    manualUpHoldSec = 0;
    manualDownHoldSec = 0;
    manualShiftCooldown = 0;
    // When entering Manual while cruising, snap gear cleanly to current speed band
    if (transmissionMode === 'manual') {
      const inferred = speedMps >= 28.5 ? 3 : speedMps >= 19.0 ? 2 : 1;
      currentGear = inferred;
    }
    return transmissionMode;
  }

  function setGear(gearNum) {
    if (driveState !== 'drive') {
      driveState = 'drive';
    }
    transmissionMode = 'manual';
    applyGearChange(gearNum, { emitEvent: true });
    return currentGear;
  }

  function shiftGearUp() {
    if (driveState !== 'drive') {
      setDriveState('drive');
    }
    if (transmissionMode !== 'manual') {
      transmissionMode = 'manual';
    }
    return applyGearChange(currentGear + 1, { emitEvent: true });
  }

  function shiftGearDown() {
    if (driveState !== 'drive') {
      setDriveState('drive');
    }
    if (transmissionMode !== 'manual') {
      transmissionMode = 'manual';
    }
    return applyGearChange(currentGear - 1, { emitEvent: true });
  }

  function pickCueKey() {
    if (calmCooldown > 0) return 'gameroom.cue.slowDown';
    if (lastInputMode === 'camera' && handsDetected === 0) return 'gameroom.cue.raiseHands';
    if (driveState === 'neutral') return 'gameroom.drive.cueNeutral';
    if (transmissionMode === 'manual') {
      if (currentGear === 3) return 'gameroom.drive.cueGear3';
      if (currentGear === 1) return 'gameroom.drive.cueGear1';
      return 'gameroom.drive.cueGear2';
    }
    if (brakeFactor > 0.45) return 'gameroom.cue.driveBrake';
    if (boostFactor > 0.45) return 'gameroom.cue.driveBoost';
    if (steerMode === 'two-hand') return 'gameroom.cue.driveTwoHand';
    if (steerMode === 'one-hand') return 'gameroom.cue.driveOneHand';
    return 'gameroom.cue.driveSteer';
  }

  function getHudSnapshot(overrideHandsCount = null) {
    const activeProfile = COASTAL_GEARS[currentGear - 1] || COASTAL_GEARS[1];
    return {
      score: Math.round(score),
      combo,
      bestCombo,
      circulationWarmth: Math.round(circulationWarmth),
      remainingSec: Math.ceil(remainingSec),
      liveHeroHp: Math.round(liveHeroHp),
      checkpointsPassed,
      orbsCollected,
      primaryStatCount: checkpointsPassed,
      secondaryStatCount: orbsCollected,
      steerAngle: Math.round(steerAngle * 100) / 100,
      steerMode,
      speedKmh: Math.round(speedMps * 2.4),
      distanceM: Math.round(distanceM),
      laneX: Math.round(laneX * 100) / 100,
      boostFactor: Math.round(boostFactor * 100) / 100,
      brakeFactor: Math.round(brakeFactor * 100) / 100,
      gear: currentGear,
      driveState,
      transmissionMode,
      rpmRatio: Math.round(rpmRatio * 100) / 100,
      gearLabelKey: driveState === 'neutral' ? 'gameroom.drive.pedalCoast' : activeProfile.labelKey,
      targetSpeedKmh: Math.round(activeProfile.targetMps * 2.4),
      handsDetected: overrideHandsCount ?? handsDetected,
      activeCueKey: pickCueKey(),
      warningCueKey: calmCooldown > 0 ? 'gameroom.cue.slowDown' : '',
    };
  }

  function step(dtSec, handMetrics, inputMode = 'camera') {
    const dt = clamp(Number(dtSec) || 0.016, 0.001, 0.05);
    lastInputMode = inputMode === 'simulated' ? 'simulated' : 'camera';

    if (finished) {
      return { events: [], snapshot: getHudSnapshot() };
    }

    const events = [];
    elapsedSec += dt;
    remainingSec = Math.max(0, safeDuration - elapsedSec);
    if (remainingSec <= 0) {
      finished = true;
      events.push({ type: 'complete' });
    }

    if (calmCooldown > 0) calmCooldown = Math.max(0, calmCooldown - dt);
    if (shoulderNudgeCooldown > 0) shoulderNudgeCooldown = Math.max(0, shoulderNudgeCooldown - dt);
    if (checkpointFlash > 0) checkpointFlash = Math.max(0, checkpointFlash - dt * 2.4);

    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt);
      if (comboTimer === 0 && combo > 1) {
        combo = Math.max(1, combo - 1);
      }
    }

    const isFreshHandFrame = handMetrics?.isFreshFrame !== false;
    const velocityDt = clamp(Number(handMetrics?.sampleDtSec) || dt, 0.012, 0.25);

    let wantsBoost = false;
    let wantsBrake = false;
    let targetSteer = 0;

    if (lastInputMode === 'simulated') {
      steerMode = 'simulated';
      handsDetected = 2;
      if (simInput.left && !simInput.right) targetSteer = -0.82;
      else if (simInput.right && !simInput.left) targetSteer = 0.82;
      else if (simInput.pointerSteer !== null) targetSteer = simInput.pointerSteer;
      else targetSteer = 0;

      wantsBoost = simInput.boost && !simInput.brake;
      wantsBrake = simInput.brake;
      smoothSamples += 1;
      smoothSum += 94;
      symmetrySamples += 1;
      symmetrySum += 96;
    } else {
      const wheel = computeAirWheelInput(handMetrics, cfg);
      handsDetected = wheel.handsCount;
      steerMode = wheel.steerMode;
      targetSteer = wheel.targetSteer;
      wantsBoost = wheel.wantsBoost;
      wantsBrake = wheel.wantsBrake;

      if (wheel.hasInput) {
        if (wheel.steerMode === 'two-hand') {
          twoHandSec += dt;
        }
        if (typeof handMetrics?.symmetryPct === 'number') {
          symmetrySamples += 1;
          symmetrySum += clamp(handMetrics.symmetryPct, 55, 100);
        }
        if (isFreshHandFrame) {
          const steerVel = hasPrevSampleSteer
            ? Math.abs(targetSteer - prevSampleSteer) / velocityDt
            : 0;
          smoothSteerVel = hasPrevSampleSteer ? smoothSteerVel * 0.45 + steerVel * 0.55 : 0;
          hasPrevSampleSteer = true;
          prevSampleSteer = targetSteer;

          const jerky = smoothSteerVel > cfg.jerkSteerVelocityThreshold;
          if (jerky && calmCooldown <= 0) {
            jerkyEvents += 1;
            calmCooldown = 1.6;
            events.push({ type: 'slow-cue' });
          }
          smoothSamples += 1;
          smoothSum += jerky ? 56 : clamp(100 - Math.max(0, smoothSteerVel - 1.5) * 16, 76, 100);
        }
      } else {
        hasPrevSampleSteer = false;
        smoothSteerVel = 0;
      }
    }

    rawTargetSteer = targetSteer;

    if (pendingEvents.length > 0) {
      events.push(...pendingEvents.splice(0, pendingEvents.length));
    }

    if (manualShiftCooldown > 0) manualShiftCooldown = Math.max(0, manualShiftCooldown - dt);
    if (Math.abs(shiftRpmDip) > 0.005) {
      shiftRpmDip *= Math.max(0, 1 - dt * 5.2);
    } else {
      shiftRpmDip = 0;
    }

    // Smooth steering wheel damping (rewards deliberate chest-height arcs)
    const steerResponsiveness = calmCooldown > 0 ? 4.5 : 8.5;
    steerAngle += (targetSteer - steerAngle) * Math.min(1, dt * steerResponsiveness);

    // Transmission & Speed Modulation (Drive Acceleration vs Neutral Coasting + 3-Gear Auto/Manual)
    const prevBoost = boostFactor;
    let targetSpeed = cfg.baseSpeedMps;
    let effectiveBoost = false;
    let effectiveBrake = false;

    if (driveState === 'neutral') {
      // Neutral Coasting: engine disengages so momentum glides smoothly downward with gentle drag
      effectiveBoost = false;
      effectiveBrake = wantsBrake;
      const coastFloor = cfg.neutralCoastMinMps;
      const coastRate = wantsBrake ? 2.4 : cfg.neutralCoastDrag;
      if (speedMps > coastFloor) {
        speedMps += (coastFloor - speedMps) * Math.min(1, dt * coastRate);
      } else {
        speedMps += (coastFloor - speedMps) * Math.min(1, dt * 1.4);
      }
      boostFactor += (0 - boostFactor) * Math.min(1, dt * 4.5);
      brakeFactor += ((wantsBrake ? 1 : 0) - brakeFactor) * Math.min(1, dt * 5.2);
      // Engine drops cleanly to calm idle RPM while coasting
      rpmRatio += (0.14 - rpmRatio) * Math.min(1, dt * 6.5);
    } else {
      if (transmissionMode === 'manual') {
        // In Manual mode (camera), Open-Palm Bloom shifts Up and Soft-Fist shifts Down cleanly
        if (lastInputMode === 'camera') {
          if (wantsBoost && manualShiftCooldown <= 0) {
            manualUpHoldSec += dt;
            manualDownHoldSec = 0;
            if (manualUpHoldSec >= cfg.manualGestureHoldSec) {
              manualUpHoldSec = 0;
              if (applyGearChange(currentGear + 1, { emitEvent: false })) {
                manualShiftCooldown = cfg.manualShiftCooldownSec;
                events.push({
                  type: 'gear-shift',
                  gear: currentGear,
                  direction: 'up',
                  transmissionMode: 'manual',
                });
              }
            }
          } else if (wantsBrake && manualShiftCooldown <= 0) {
            manualDownHoldSec += dt;
            manualUpHoldSec = 0;
            if (manualDownHoldSec >= cfg.manualGestureHoldSec) {
              manualDownHoldSec = 0;
              if (applyGearChange(currentGear - 1, { emitEvent: false })) {
                manualShiftCooldown = cfg.manualShiftCooldownSec;
                events.push({
                  type: 'gear-shift',
                  gear: currentGear,
                  direction: 'down',
                  transmissionMode: 'manual',
                });
              }
            }
          } else {
            manualUpHoldSec = Math.max(0, manualUpHoldSec - dt * 2.5);
            manualDownHoldSec = Math.max(0, manualDownHoldSec - dt * 2.5);
          }
        }

        const gearProfile = COASTAL_GEARS[currentGear - 1] || COASTAL_GEARS[1];
        targetSpeed = gearProfile.targetMps + (currentGear === 3 ? Math.min(2.2, (combo - 1) * 0.4) : 0);
        effectiveBoost = currentGear === 3;
        effectiveBrake = currentGear === 1 && speedMps > gearProfile.targetMps + 1.5;
      } else {
        // Auto-Cruise mode: smooth launch acceleration with automatic 1 -> 2 -> 3 shifting
        effectiveBoost = wantsBoost;
        effectiveBrake = wantsBrake;
        targetSpeed = wantsBrake
          ? cfg.brakeSpeedMps
          : wantsBoost
            ? cfg.boostSpeedMps
            : cfg.baseSpeedMps + Math.min(5.0, (combo - 1) * 0.9);
      }

      boostFactor += ((effectiveBoost ? 1 : 0) - boostFactor) * Math.min(1, dt * 4.2);
      brakeFactor += ((effectiveBrake ? 1 : 0) - brakeFactor) * Math.min(1, dt * 5.2);

      if (effectiveBoost && prevBoost < 0.35 && boostFactor >= 0.35) {
        events.push({ type: 'breeze-boost' });
      }
      if (boostFactor > 0.45) {
        boostSec += dt;
      }

      // Crisp launch off standstill, gentle gliding transitions once rolling
      const accelRate =
        targetSpeed > speedMps
          ? speedMps < 14
            ? 3.7
            : 2.8
          : 3.4;
      speedMps += (targetSpeed - speedMps) * Math.min(1, dt * accelRate);

      // Automatic transmission shift thresholds with hysteresis so gears never chatter
      if (transmissionMode === 'auto') {
        let desiredAutoGear = currentGear;
        if (currentGear === 1 && speedMps >= 16.5 && !wantsBrake) {
          desiredAutoGear = 2;
        } else if (currentGear === 2 && (speedMps >= 27.6 || (wantsBoost && speedMps >= 25.5))) {
          desiredAutoGear = 3;
        } else if (currentGear === 3 && speedMps <= 25.0 && !wantsBoost) {
          desiredAutoGear = 2;
        } else if (currentGear === 2 && speedMps <= 15.8 && wantsBrake) {
          desiredAutoGear = 1;
        }

        if (desiredAutoGear !== currentGear) {
          const direction = desiredAutoGear > currentGear ? 'up' : 'down';
          currentGear = desiredAutoGear;
          shiftRpmDip = direction === 'up' ? 0.24 : -0.12;
          events.push({
            type: 'gear-shift',
            gear: currentGear,
            direction,
            transmissionMode: 'auto',
          });
        }
      }

      // Realistic tachometer RPM within active gear band
      const activeGearInfo = COASTAL_GEARS[currentGear - 1] || COASTAL_GEARS[1];
      const bandSpan = Math.max(6, activeGearInfo.maxMps - activeGearInfo.minMps);
      const rawRpm = 0.2 + ((speedMps - activeGearInfo.minMps) / bandSpan) * 0.72 - shiftRpmDip;
      const targetRpm = clamp(rawRpm, 0.14, 0.98);
      rpmRatio += (targetRpm - rpmRatio) * Math.min(1, dt * 8.5);
    }

    // Advance along scenic coastal highway
    const prevZ = distanceM;
    distanceM += speedMps * dt;

    // Lateral car steering relative to road centerline
    // Subtle natural curve pull adds realistic scenic road feel without punishing the driver
    const curveSlope = roadSlopeAt(distanceM);
    const targetLaneVel = steerAngle * 6.8 - curveSlope * 0.55;
    laneVel += (targetLaneVel - laneVel) * Math.min(1, dt * 7.5);
    laneX += laneVel * dt;

    // Gentle sandy shoulder cushion (no harsh crashes or fail states)
    if (Math.abs(laneX) > cfg.roadHalfWidth) {
      const sign = Math.sign(laneX);
      const excess = Math.abs(laneX) - cfg.roadHalfWidth;
      laneX -= sign * excess * Math.min(1, dt * 5.5);
      laneX = clamp(laneX, -cfg.shoulderLimit, cfg.shoulderLimit);
      if (excess > 0.25 && shoulderNudgeCooldown <= 0) {
        shoulderNudgeCooldown = 1.4;
        events.push({ type: 'shoulder-nudge', side: sign < 0 ? 'left' : 'right' });
      }
    }

    // Gentle passive warmth rise during smooth active steering
    const activeEngagement =
      Math.abs(steerAngle) > 0.08 || boostFactor > 0.3 || steerMode === 'two-hand';
    if (activeEngagement && calmCooldown <= 0) {
      const rate = steerMode === 'two-hand' ? 2.1 : 1.35;
      circulationWarmth = Math.min(100, circulationWarmth + dt * rate);
      if (circulationWarmth > peakWarmthPct) peakWarmthPct = circulationWarmth;
    } else {
      circulationWarmth = Math.max(16, circulationWarmth - dt * 0.7);
    }

    // Check Sunbeam Checkpoint Arches
    let maxCheckpointZ = distanceM;
    for (let i = 0; i < checkpoints.length; i += 1) {
      if (checkpoints[i].z > maxCheckpointZ) maxCheckpointZ = checkpoints[i].z;
    }

    for (let i = 0; i < checkpoints.length; i += 1) {
      const cp = checkpoints[i];
      if (cp.passed) {
        cp.passAnim = Math.min(1, cp.passAnim + dt * 2.5);
      }
      // Crossed checkpoint Z plane
      if (!cp.passed && prevZ <= cp.z && distanceM >= cp.z - 1.2) {
        const lateralErr = Math.abs(laneX - cp.laneX);
        if (lateralErr <= cfg.checkpointHalfWidth) {
          cp.passed = true;
          cp.passAnim = 0.05;
          checkpointsPassed += 1;
          combo = Math.min(8, combo + 1);
          if (combo > bestCombo) bestCombo = combo;
          comboTimer = 8.5;

          const centeredBonus = lateralErr <= 0.95 ? 35 : 0;
          const twoHandBonus = steerMode === 'two-hand' ? 20 : 0;
          const gained = 95 + combo * 25 + centeredBonus + twoHandBonus;
          score += gained;
          circulationWarmth = Math.min(100, circulationWarmth + 5.8);
          if (circulationWarmth > peakWarmthPct) peakWarmthPct = circulationWarmth;
          checkpointFlash = 1;

          const hpHealed = grantHeroHeal(1.25);
          events.push({
            type: 'checkpoint-pass',
            combo,
            gained,
            centered: centeredBonus > 0,
            hpHealed,
          });
        }
      }

      // Recycle checkpoint once cleanly behind chase camera
      if (cp.z < distanceM - 22) {
        maxCheckpointZ = Math.max(maxCheckpointZ + cfg.checkpointSpacingM, distanceM + cfg.checkpointSpacingM * 3);
        cp.z = maxCheckpointZ;
        cp.laneX = pickCheckpointLane(nextCheckpointSeq);
        cp.passed = false;
        cp.passAnim = 0;
        nextCheckpointSeq += 1;
      }
    }

    // Check Amber Breeze Orbs
    let maxOrbZ = distanceM;
    for (let i = 0; i < orbs.length; i += 1) {
      if (orbs[i].z > maxOrbZ) maxOrbZ = orbs[i].z;
    }

    for (let i = 0; i < orbs.length; i += 1) {
      const orb = orbs[i];
      if (orb.collected) {
        orb.collectAnim = Math.min(1, orb.collectAnim + dt * 3.5);
      } else {
        const dz = Math.abs(orb.z - distanceM);
        const dx = Math.abs(orb.laneX - laneX);
        if (dz <= 2.3 && dx <= cfg.orbCaptureRadius) {
          orb.collected = true;
          orb.collectAnim = 0.05;
          orbsCollected += 1;
          comboTimer = Math.max(comboTimer, 6.5);
          const gained = 40 + combo * 10 + (boostFactor > 0.45 ? 12 : 0);
          score += gained;
          circulationWarmth = Math.min(100, circulationWarmth + 2.4);
          if (circulationWarmth > peakWarmthPct) peakWarmthPct = circulationWarmth;
          const hpHealed = grantHeroHeal(0.45);
          events.push({ type: 'orb-collect', combo, gained, hpHealed });
        }
      }

      if (orb.z < distanceM - 16) {
        maxOrbZ = Math.max(maxOrbZ + cfg.orbSpacingM, distanceM + cfg.orbSpacingM * 5);
        assignOrbPosition(orb, maxOrbZ);
      }
    }

    // Gentle distance drip score for calm cruising
    score += dt * (4 + (boostFactor > 0.45 ? 3 : 0));

    return { events, snapshot: getHudSnapshot() };
  }

  function getRenderState() {
    return {
      elapsedSec,
      remainingSec,
      distanceM,
      laneX,
      laneVel,
      steerAngle,
      rawTargetSteer,
      steerMode,
      speedMps,
      gear: currentGear,
      driveState,
      transmissionMode,
      rpmRatio,
      boostFactor,
      brakeFactor,
      combo,
      circulationWarmth,
      checkpointFlash,
      roadHalfWidth: cfg.roadHalfWidth,
      checkpoints,
      orbs,
    };
  }

  function buildSessionSummary(userWeightKg = 70) {
    const actualDurationSec = Math.max(5, Math.round(elapsedSec));
    const estimatedCalories = calculateEstimatedCalories(cfg.metValue, userWeightKg, actualDurationSec);
    const smoothnessAvg =
      smoothSamples > 0 ? Math.round(smoothSum / smoothSamples) : 92;
    const symmetryIndex =
      symmetrySamples > 0 ? Math.round(symmetrySum / symmetrySamples) : 95;
    const formAccuracy = clamp(Math.round(smoothnessAvg * 0.8 + symmetryIndex * 0.2), 70, 100);

    // Guarantee gentle minimum Hero HP restoration for completing a calm driving break
    const minRecoveryHp = Math.min(100 - safeStartHp, Math.max(6, Math.round(actualDurationSec / 8)));
    const hpHealed = Math.max(hpHealedAccum, minRecoveryHp);
    const endHeroHp = clamp(safeStartHp + hpHealed, 0, 100);

    const roundedScore = Math.round(score);
    const xpEarned = clamp(
      Math.round(40 + checkpointsPassed * 14 + orbsCollected * 4 + bestCombo * 8 + actualDurationSec * 0.45),
      25,
      420
    );
    const coinsEarned = clamp(
      Math.round(12 + checkpointsPassed * 4 + orbsCollected * 1.5 + bestCombo * 2),
      8,
      120
    );

    return {
      protocolId: 'sunset-coast-cruise',
      durationSec: actualDurationSec,
      exercisesCompleted: clamp(checkpointsPassed + Math.floor(orbsCollected / 2), 1, 50),
      score: roundedScore,
      bestCombo,
      peakWarmthPct: Math.round(peakWarmthPct),
      checkpointsPassed,
      orbsCollected,
      distanceM: Math.round(distanceM),
      twoHandSec: Math.round(twoHandSec),
      boostSec: Math.round(boostSec),
      formAccuracy,
      symmetryIndex,
      estimatedCalories,
      xpEarned,
      coinsEarned,
      startHeroHp: safeStartHp,
      endHeroHp,
      hpHealed,
      jerkyEvents,
      completedAtIso: new Date().toISOString(),
    };
  }

  return {
    step,
    setSimulatedControls,
    setDriveState,
    toggleDriveState,
    setTransmissionMode,
    setGear,
    shiftGearUp,
    shiftGearDown,
    getRenderState,
    getHudSnapshot,
    buildSessionSummary,
    isFinished: () => finished,
  };
}
