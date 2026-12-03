/**
 * Physio Hack — Horizon Lantern Gaze Engine (Game Room 2D Eye Sanctuary Mini-Game)
 * Pure JavaScript (zero DOM/Vue coupling) for deterministic 60fps play & unit testing.
 *
 * Clinical oculomotor & slow-blink goals:
 * - Smooth visual pursuit along a slow, capped infinity horizon arc (with migraine-safe Gentle Pace)
 * - Slow, complete therapeutic blinks (>= 180ms hold) emit golden water ripples that collect lotus orbs
 * - Head stillness reinforcement (eyes track the lantern while neck stays calm & neutral)
 */

import {
  EYE_BLINK_MIN_HOLD_SEC,
  EYE_CLINICAL_MET,
  computeInfinityTarget,
} from './eyeTherapyEngine.js';

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

const ORB_ANCHORS = [
  { x: 0.24, y: 0.44, phase: 0.2 },
  { x: 0.36, y: 0.37, phase: 1.4 },
  { x: 0.50, y: 0.48, phase: 2.3 },
  { x: 0.64, y: 0.38, phase: 3.5 },
  { x: 0.76, y: 0.45, phase: 4.4 },
  { x: 0.50, y: 0.57, phase: 5.2 },
];

export function createHorizonGazeEngine({
  durationSec = 90,
  startingHp = 60,
  gentlePace = false,
} = {}) {
  const safeDuration = Math.max(15, Number(durationSec) || 90);
  const initialHp = clamp(Math.round(Number(startingHp) || 60), 0, 100);

  let elapsedSec = 0;
  let remainingSec = safeDuration;
  let isCompleted = false;
  let isGentlePace = Boolean(gentlePace);
  let lastInputMode = 'simulated';

  // Lantern trajectory state
  let pathClockSec = 0;
  let lanternX = 0.5;
  let lanternY = 0.47;
  let lanternEdgeHold = false;
  let pathPoints = computeInfinityTarget(0, { gentlePace: isGentlePace }).pathPoints.map((p) => ({
    x: p.x,
    y: clamp(p.y - 0.03, 0.32, 0.58),
  }));

  // Gaze aura cursor state (0..1 normalized viewport)
  let gazeAuraX = 0.5;
  let gazeAuraY = 0.47;
  let gazeFocusProgress = 0;
  let gazeHarmonyTimer = 0;

  // Head stillness & blink tracking
  let faceDetected = false;
  let headStill = true;
  let headYawDeltaDeg = 0;
  let headStillnessPct = 98;
  let stillnessSum = 0;
  let stillnessSamples = 0;
  let headWarningTimer = 0;

  // Simulated controls (keyboard / pointer / touch fallback)
  const sim = {
    left: false,
    right: false,
    up: false,
    down: false,
    blinkHold: false,
    pointerX: null,
    pointerY: null,
  };
  let simBlinkHoldSec = 0;
  let simBlinkFiredWhileHeld = false;
  let blinkVisualDepth = 0;

  // Progression & scoring
  let score = 0;
  let combo = 1;
  let bestCombo = 1;
  let liveHeroHp = initialHp;
  let hpHealedTotal = 0;
  let visualCalmPct = 72;
  let peakWarmthPct = 72;
  let ripplesCreated = 0;
  let completeBlinks = 0;
  let orbsCollected = 0;
  let activeCueKey = 'gameroom.cue.gazeTrack';
  let warningCueKey = '';
  let cueOverrideTimer = 0;

  // Pooled lotus mist orbs & expanding water ripples
  const orbs = ORB_ANCHORS.map((a, idx) => ({
    id: idx + 1,
    baseX: a.x,
    baseY: a.y,
    x: a.x,
    y: a.y,
    phase: a.phase,
    active: true,
    respawnSec: 0,
    glow: 0.8,
  }));

  const ripples = [];
  const sparkles = [];

  function healHero(amount) {
    if (amount <= 0) return 0;
    const prev = liveHeroHp;
    liveHeroHp = clamp(liveHeroHp + amount, 0, 100);
    const delta = liveHeroHp - prev;
    hpHealedTotal += delta;
    return delta;
  }

  function triggerSlowBlinkRipple(events) {
    completeBlinks += 1;
    ripplesCreated += 1;

    // Head stillness rewards higher calm combo (up to x4)
    if (headStill) {
      combo = Math.min(4, combo + 1);
      bestCombo = Math.max(bestCombo, combo);
    }

    ripples.push({
      x: lanternX,
      y: lanternY,
      radius: 0.025,
      maxRadius: 0.34,
      alpha: 0.95,
      combo,
    });

    // Collect lotus mist orbs near the lantern (or nearest active orb within generous reach)
    let harvestedNow = 0;
    let nearestOrb = null;
    let nearestDist = Infinity;

    for (let i = 0; i < orbs.length; i += 1) {
      const orb = orbs[i];
      if (!orb.active) continue;
      const dist = Math.hypot(orb.x - lanternX, orb.y - lanternY);
      if (dist < nearestDist) {
        nearestDist = dist;
        nearestOrb = orb;
      }
      if (dist <= 0.28) {
        orb.active = false;
        orb.respawnSec = 5.2;
        harvestedNow += 1;
        orbsCollected += 1;
        sparkles.push({
          x: orb.x,
          y: orb.y,
          life: 1,
          vx: (lanternX - orb.x) * 0.4,
          vy: -0.06,
        });
      }
    }

    // Guarantee gentle positive reinforcement if an orb is reasonably close
    if (harvestedNow === 0 && nearestOrb && nearestDist <= 0.42) {
      nearestOrb.active = false;
      nearestOrb.respawnSec = 5.0;
      harvestedNow = 1;
      orbsCollected += 1;
      sparkles.push({
        x: nearestOrb.x,
        y: nearestOrb.y,
        life: 1,
        vx: (lanternX - nearestOrb.x) * 0.4,
        vy: -0.06,
      });
    }

    const basePts = 140 * combo;
    const orbPts = harvestedNow * 65 * combo;
    score += basePts + orbPts;

    const hpGain = healHero(2 + Math.min(2, harvestedNow));
    visualCalmPct = clamp(Math.round(visualCalmPct + 6 + harvestedNow * 2), 20, 100);
    peakWarmthPct = Math.max(peakWarmthPct, visualCalmPct);

    activeCueKey = harvestedNow > 0 ? 'gameroom.cue.gazeHarmony' : 'gameroom.cue.gazeBlinkRipple';
    cueOverrideTimer = 2.4;

    events.push({
      type: 'lantern-ripple',
      combo,
      orbsHarvested: harvestedNow,
      hpHealed: hpGain,
    });

    if (harvestedNow > 0) {
      events.push({
        type: 'gaze-harmony',
        combo,
        orbsHarvested: harvestedNow,
        hpHealed: 0,
      });
    }
  }

  function setSimulatedControls(partial = {}) {
    if (typeof partial.left === 'boolean') sim.left = partial.left;
    if (typeof partial.right === 'boolean') sim.right = partial.right;
    if (typeof partial.up === 'boolean') sim.up = partial.up;
    if (typeof partial.down === 'boolean') sim.down = partial.down;
    if (typeof partial.blinkHold === 'boolean') sim.blinkHold = partial.blinkHold;
    if (partial.pointerX === null || typeof partial.pointerX === 'number') {
      sim.pointerX = partial.pointerX;
    }
    if (partial.pointerY === null || typeof partial.pointerY === 'number') {
      sim.pointerY = partial.pointerY;
    }
  }

  function setGentlePace(enabled) {
    isGentlePace = Boolean(enabled);
    pathPoints = computeInfinityTarget(pathClockSec, { gentlePace: isGentlePace }).pathPoints.map(
      (p) => ({
        x: p.x,
        y: clamp(p.y - 0.03, 0.32, 0.58),
      })
    );
  }

  function step(dtSec = 0.016, eyeMetrics = null, inputMode = 'simulated') {
    const dt = clamp(dtSec, 0.001, 0.1);
    const events = [];
    lastInputMode = inputMode === 'camera' ? 'camera' : 'simulated';

    if (isCompleted) {
      return { events, snapshot: getHudSnapshot() };
    }

    elapsedSec += dt;
    remainingSec = Math.max(0, safeDuration - elapsedSec);
    pathClockSec += dt;

    // 1. Advance amber paper lantern along slow infinity horizon arc
    const target = computeInfinityTarget(pathClockSec, { gentlePace: isGentlePace });
    lanternX = target.x;
    lanternY = clamp(target.y - 0.03, 0.32, 0.58);
    lanternEdgeHold = target.edgeHold;

    // 2. Update floating lotus mist orbs
    for (let i = 0; i < orbs.length; i += 1) {
      const orb = orbs[i];
      if (!orb.active) {
        orb.respawnSec -= dt;
        if (orb.respawnSec <= 0) {
          orb.active = true;
          orb.respawnSec = 0;
        }
      } else {
        orb.x = orb.baseX + Math.sin(elapsedSec * 0.65 + orb.phase) * 0.022;
        orb.y = orb.baseY + Math.cos(elapsedSec * 0.85 + orb.phase) * 0.018;
        orb.glow = 0.72 + Math.sin(elapsedSec * 2.1 + orb.phase) * 0.22;
      }
    }

    // 3. Process camera eye telemetry OR calm simulated controls
    if (lastInputMode === 'camera' && eyeMetrics && eyeMetrics.faceDetected) {
      faceDetected = true;
      headStill = eyeMetrics.isHeadStill !== false;
      headYawDeltaDeg = eyeMetrics.headYawDeltaDeg || 0;
      headStillnessPct = clamp(Math.round(eyeMetrics.headStillnessPct ?? 95), 35, 100);
      stillnessSum += headStillnessPct;
      stillnessSamples += 1;

      blinkVisualDepth = clamp(eyeMetrics.blinkDepthNorm ?? 0, 0, 1);

      // Drive the gaze detection reticle directly from real eyeball tracking (zero fake lantern pull)
      const camTargetX = clamp(0.5 + (eyeMetrics.gazeX || 0) * 0.42, 0.10, 0.90);
      const camTargetY = clamp(0.47 + (eyeMetrics.gazeY || 0) * 0.30, 0.18, 0.74);
      gazeAuraX += (camTargetX - gazeAuraX) * Math.min(1, dt * 11.5);
      gazeAuraY += (camTargetY - gazeAuraY) * Math.min(1, dt * 11.5);

      if (!headStill) {
        headWarningTimer = 1.6;
        warningCueKey = 'gameroom.cue.gazeKeepHeadStill';
        combo = Math.max(1, combo);
      }

      if (eyeMetrics.blinkJustCompleted) {
        triggerSlowBlinkRipple(events);
      }
    } else {
      // Simulated / Keyboard / Pointer calm mode
      faceDetected = false;
      headStill = true;
      headYawDeltaDeg = 0;
      headStillnessPct = 98;
      stillnessSum += headStillnessPct;
      stillnessSamples += 1;

      const moveX = (sim.right ? 1 : 0) - (sim.left ? 1 : 0);
      const moveY = (sim.down ? 1 : 0) - (sim.up ? 1 : 0);

      if (moveX !== 0 || moveY !== 0) {
        gazeAuraX = clamp(gazeAuraX + moveX * dt * 0.42, 0.15, 0.85);
        gazeAuraY = clamp(gazeAuraY + moveY * dt * 0.32, 0.26, 0.64);
      } else if (typeof sim.pointerX === 'number' && typeof sim.pointerY === 'number') {
        gazeAuraX += (clamp(sim.pointerX, 0.15, 0.85) - gazeAuraX) * Math.min(1, dt * 7);
        gazeAuraY += (clamp(sim.pointerY, 0.26, 0.64) - gazeAuraY) * Math.min(1, dt * 7);
      } else {
        // Gentle automatic lantern following when player relaxes hands and just uses Space for slow blinks
        gazeAuraX += (lanternX - gazeAuraX) * Math.min(1, dt * 3.8);
        gazeAuraY += (lanternY - gazeAuraY) * Math.min(1, dt * 3.8);
      }

      // Hold Space / click-hold >= 180ms simulates a complete slow therapeutic blink
      if (sim.blinkHold) {
        simBlinkHoldSec += dt;
        blinkVisualDepth = clamp(simBlinkHoldSec / 0.28, 0.18, 1);
        if (!simBlinkFiredWhileHeld && simBlinkHoldSec >= 0.72) {
          simBlinkFiredWhileHeld = true;
          triggerSlowBlinkRipple(events);
        }
      } else {
        if (simBlinkHoldSec >= EYE_BLINK_MIN_HOLD_SEC && !simBlinkFiredWhileHeld) {
          triggerSlowBlinkRipple(events);
        }
        simBlinkHoldSec = 0;
        simBlinkFiredWhileHeld = false;
        blinkVisualDepth = Math.max(0, blinkVisualDepth - dt * 4.5);
      }
    }

    // 4. Smooth visual pursuit focus aura rewards staying calmly aligned with the drifting lantern
    const distToLantern = Math.hypot(gazeAuraX - lanternX, gazeAuraY - lanternY);
    if (distToLantern <= 0.18 && headStill) {
      gazeFocusProgress = clamp(gazeFocusProgress + dt * 0.55, 0, 1);
      gazeHarmonyTimer += dt;
      if (gazeHarmonyTimer >= 3.2) {
        gazeHarmonyTimer = 0;
        score += 35 * combo;
        const hpTick = healHero(1);
        visualCalmPct = clamp(Math.round(visualCalmPct + 2), 20, 100);
        peakWarmthPct = Math.max(peakWarmthPct, visualCalmPct);
        if (hpTick > 0) {
          events.push({
            type: 'gaze-harmony',
            combo,
            orbsHarvested: 0,
            hpHealed: hpTick,
          });
        }
      }
    } else {
      gazeFocusProgress = Math.max(0, gazeFocusProgress - dt * 0.25);
    }

    // 5. Update expanding golden ripples & lotus sparkles
    for (let i = ripples.length - 1; i >= 0; i -= 1) {
      const r = ripples[i];
      r.radius += dt * 0.24;
      r.alpha = clamp(1 - r.radius / r.maxRadius, 0, 1);
      if (r.radius >= r.maxRadius || r.alpha <= 0.01) {
        ripples.splice(i, 1);
      }
    }

    for (let i = sparkles.length - 1; i >= 0; i -= 1) {
      const sp = sparkles[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt * 1.1;
      if (sp.life <= 0) {
        sparkles.splice(i, 1);
      }
    }

    // 6. Cue & warning timers
    if (headWarningTimer > 0) {
      headWarningTimer = Math.max(0, headWarningTimer - dt);
      if (headWarningTimer === 0) warningCueKey = '';
    }

    if (cueOverrideTimer > 0) {
      cueOverrideTimer = Math.max(0, cueOverrideTimer - dt);
    } else if (lanternEdgeHold) {
      activeCueKey = 'gameroom.cue.gazeBlinkRipple';
    } else {
      activeCueKey = 'gameroom.cue.gazeTrack';
    }

    // 7. Complete round cleanly when timer reaches 0
    if (remainingSec <= 0 && !isCompleted) {
      isCompleted = true;
      events.push({ type: 'complete' });
    }

    return {
      events,
      snapshot: getHudSnapshot(),
    };
  }

  function getAverageStillness() {
    if (stillnessSamples === 0) return headStillnessPct;
    return Math.round(stillnessSum / stillnessSamples);
  }

  function getHudSnapshot() {
    return {
      score,
      combo,
      bestCombo,
      circulationWarmth: getAverageStillness(),
      remainingSec: Math.ceil(remainingSec),
      liveHeroHp,
      primaryStatCount: ripplesCreated,
      secondaryStatCount: completeBlinks,
      ripplesCreated,
      completeBlinks,
      orbsCollected,
      avgHeadStillnessPct: getAverageStillness(),
      gentlePace: isGentlePace,
      handsDetected: faceDetected ? 1 : 0,
      activeCueKey,
      warningCueKey,
    };
  }

  function getRenderState() {
    return {
      elapsedSec,
      lantern: {
        x: lanternX,
        y: lanternY,
        edgeHold: lanternEdgeHold,
      },
      gazeAura: {
        x: gazeAuraX,
        y: gazeAuraY,
        focusProgress: gazeFocusProgress,
        lockedOnLantern: Math.hypot(gazeAuraX - lanternX, gazeAuraY - lanternY) <= 0.18,
        liveCameraTracking: lastInputMode === 'camera' && faceDetected,
      },
      blinkDepth: blinkVisualDepth,
      headStill,
      headYawDeltaDeg,
      headStillnessPct: getAverageStillness(),
      gentlePace: isGentlePace,
      pathPoints,
      orbs,
      ripples,
      sparkles,
      score,
      combo,
    };
  }

  function buildSessionSummary(weightKg = 70) {
    const safeWeight = clamp(Number(weightKg) || 70, 35, 160);
    const activeSec = Math.max(5, Math.round(elapsedSec));
    const hours = activeSec / 3600;
    const estimatedCalories = Math.round(EYE_CLINICAL_MET * safeWeight * hours * 100) / 100;
    const avgHeadStillnessPct = getAverageStillness();
    const xpEarned = Math.max(25, Math.round(score / 22 + completeBlinks * 6 + activeSec * 0.5));
    const coinsEarned = Math.max(12, Math.round(score / 45 + orbsCollected * 2 + 8));

    return {
      protocolId: 'horizon-lantern-gaze',
      isEyeProtocol: true,
      avgMet: EYE_CLINICAL_MET,
      score,
      bestCombo,
      peakWarmthPct: Math.max(peakWarmthPct, avgHeadStillnessPct),
      ripplesCreated,
      completeBlinks,
      orbsCollected,
      avgHeadStillnessPct,
      durationSec: activeSec,
      exercisesCompleted: Math.max(1, ripplesCreated + orbsCollected),
      formAccuracy: avgHeadStillnessPct,
      symmetryIndex: 96,
      holdStabilityVariance: 0.04,
      estimatedCalories,
      xpEarned,
      coinsEarned,
      hpBefore: initialHp,
      hpAfter: liveHeroHp,
      hpHealed: hpHealedTotal,
      inputMode: lastInputMode,
      completedAtIso: new Date().toISOString(),
    };
  }

  return {
    step,
    setSimulatedControls,
    setGentlePace,
    getHudSnapshot,
    getRenderState,
    buildSessionSummary,
  };
}
