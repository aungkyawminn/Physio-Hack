/**
 * Physio Hack — Koi Pond Wrist Glide Pure-JS Simulation Engine
 * 100% decoupled from Vue/DOM so every mirrored wrist glide, Lotus Gate pass, Blossom gather,
 * and circulation reward rule is deterministically unit-testable.
 *
 * Clinical Circulation Loop:
 *  - Smooth Radial / Ulnar Wrist Wave (front-camera mirrored) -> steers an articulated Koi fish
 *    through gentle alternating Left -> Center -> Right -> Center Lotus Gates (figure-8 tendon glide).
 *  - Wide Finger Spread (Lotus Aura) -> opens finger extensors & expands the Koi's golden aura
 *    to gather drifting Golden Blossoms with extra reach.
 *  - Anti-Jerkiness Guard -> gently cues smooth slow sweeps instead of snapped wrist flicks.
 */
import { calculateEstimatedCalories } from './physioEngine.js';

export const KOI_GLIDE_DEFAULTS = {
  durationSec: 90,
  metValue: 1.7,
  koiY: 0.69,
  maxGates: 8,
  maxBlossoms: 14,
  maxRipples: 24,
  maxPetals: 64,
  maxFloaters: 16,
  spineSegments: 10,
  gateSpeed: 0.145,
  gateHalfWidth: 0.115,
  blossomRadius: 0.095,
  auraBlossomRadius: 0.185,
  auraSpreadThreshold: 0.54,
  comboDecaySec: 9.0,
  jerkTiltRateThreshold: 6.8,
  jerkPalmVelocityThreshold: 2.5,
};

// Alternating figure-8 gate pattern encouraging full smooth radial <-> ulnar wrist excursions
const GATE_PATTERN_X = [0.28, 0.50, 0.72, 0.50, 0.25, 0.52, 0.75, 0.48];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createRng(seed = 3033) {
  let s = (Number(seed) || 3033) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createKoiGlideEngine({
  durationSec = KOI_GLIDE_DEFAULTS.durationSec,
  startingHp = 60,
  seed = Date.now(),
  config = null,
} = {}) {
  const cfg = { ...KOI_GLIDE_DEFAULTS, ...(config || {}) };
  const rand = createRng(seed);
  const safeDuration = Math.max(15, Math.min(600, Number(durationSec) || KOI_GLIDE_DEFAULTS.durationSec));
  const safeStartHp = clamp(Math.round(Number(startingHp) ?? 60), 0, 100);

  // Articulated Koi state
  let koiX = 0.5;
  const koiY = cfg.koiY;
  let koiVx = 0;
  let koiHeading = 0; // slight turn angle in radians
  let bloomAura = 0; // 0..1 expanded lotus aura from wide finger spread
  let swimPhase = 0;
  let smoothedTilt = 0;
  let hasPrevTilt = false;

  const spine = Array.from({ length: cfg.spineSegments }, (_, i) => ({
    x: 0.5,
    y: koiY + i * 0.0135,
  }));

  // Pre-allocated pooled entities
  const gates = Array.from({ length: cfg.maxGates }, (_, id) => ({
    id,
    active: false,
    x: 0.5,
    y: 0.1,
    halfWidth: cfg.gateHalfWidth,
    state: 'approaching', // 'approaching' | 'passed' | 'missed'
    bloomFlash: 0,
    phase: rand() * Math.PI * 2,
  }));

  const blossoms = Array.from({ length: cfg.maxBlossoms }, (_, id) => ({
    id,
    active: false,
    x: 0.5,
    y: 0.15,
    phase: rand() * Math.PI * 2,
    size: 0.016,
  }));

  const ripples = Array.from({ length: cfg.maxRipples }, () => ({
    active: false,
    x: 0.5,
    y: koiY,
    radius: 0.014,
    maxRadius: 0.2,
    life: 0,
    maxLife: 0.9,
    hue: 38,
  }));

  const petals = Array.from({ length: cfg.maxPetals }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.85,
    size: 4.5,
    hue: 38,
  }));

  const floaters = Array.from({ length: cfg.maxFloaters }, () => ({
    active: false,
    x: 0.5,
    y: koiY - 0.05,
    vy: -0.07,
    life: 0,
    maxLife: 1.15,
    text: '',
    tone: 'amber', // 'amber' | 'emerald'
  }));

  const handMemory = [
    { hasPrev: false, prevX: 0.35, prevY: 0.55, smoothVel: 0 },
    { hasPrev: false, prevX: 0.65, prevY: 0.55, smoothVel: 0 },
  ];

  let rippleCursor = 0;
  let petalCursor = 0;
  let floaterCursor = 0;

  let elapsedSec = 0;
  let remainingSec = safeDuration;
  let finished = false;
  let score = 0;
  let combo = 1;
  let bestCombo = 1;
  let comboTimer = 0;
  let circulationWarmth = 20;
  let peakWarmthPct = 20;
  let liveHeroHp = safeStartHp;
  let totalHpHealed = 0;
  let gatesPassed = 0;
  let blossomsCollected = 0;
  let auraBlooms = 0;
  let wasAuraActive = false;
  let jerkyEvents = 0;
  let calmCooldown = 0;
  let gatePatternCursor = 0;
  let gateSpawnTimer = 1.9;
  let wakeTimer = 0;
  let symmetrySamples = 0;
  let symmetrySum = 0;
  let smoothSamples = 0;
  let smoothSum = 0;
  let lastInputMode = 'camera';

  function emitRipple(x, y, maxRadius, hue) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripples.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 0.014;
    r.maxRadius = maxRadius;
    r.maxLife = 0.9;
    r.life = r.maxLife;
    r.hue = hue;
  }

  function emitPetals(x, y, count, hue) {
    for (let i = 0; i < count; i += 1) {
      const p = petals[petalCursor];
      petalCursor = (petalCursor + 1) % petals.length;
      const angle = (Math.PI * 2 * i) / count + (rand() - 0.5) * 0.4;
      const speed = 0.10 + rand() * 0.18;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.maxLife = 0.55 + rand() * 0.4;
      p.life = p.maxLife;
      p.size = 3.5 + rand() * 4;
      p.hue = hue + (rand() - 0.5) * 18;
    }
  }

  function emitFloater(x, y, text, tone = 'amber') {
    const f = floaters[floaterCursor];
    floaterCursor = (floaterCursor + 1) % floaters.length;
    f.active = true;
    f.x = clamp(x, 0.14, 0.86);
    f.y = clamp(y, 0.18, 0.84);
    f.vy = -0.072;
    f.maxLife = 1.1;
    f.life = f.maxLife;
    f.text = text;
    f.tone = tone;
  }

  function healHero(amount) {
    if (amount <= 0) return 0;
    const prev = liveHeroHp;
    liveHeroHp = Math.min(100, liveHeroHp + amount);
    const healed = liveHeroHp - prev;
    totalHpHealed += healed;
    return healed;
  }

  function spawnBlossom(x, y) {
    const slot = blossoms.find((b) => !b.active);
    if (!slot) return null;
    slot.active = true;
    slot.x = clamp(x, 0.16, 0.84);
    slot.y = y;
    slot.phase = rand() * Math.PI * 2;
    slot.size = 0.015 + rand() * 0.004;
    return slot;
  }

  function spawnGate(xOverride = null, yOverride = 0.08) {
    const slot = gates.find((g) => !g.active);
    if (!slot) return null;
    const prevX = GATE_PATTERN_X[(gatePatternCursor + GATE_PATTERN_X.length - 1) % GATE_PATTERN_X.length];
    const targetX = xOverride !== null ? clamp(xOverride, 0.22, 0.78) : GATE_PATTERN_X[gatePatternCursor % GATE_PATTERN_X.length];
    gatePatternCursor += 1;

    slot.active = true;
    slot.x = targetX;
    slot.y = yOverride;
    slot.halfWidth = cfg.gateHalfWidth;
    slot.state = 'approaching';
    slot.bloomFlash = 0;
    slot.phase = rand() * Math.PI * 2;

    // Place a welcoming Golden Blossom along the curve leading into this gate
    const midX = (prevX + targetX) * 0.5 + (rand() - 0.5) * 0.06;
    spawnBlossom(midX, yOverride + 0.11);
    return slot;
  }

  // Seed opening serene gates (center welcoming gate first, then smooth left/right curve)
  spawnGate(0.50, 0.42);
  spawnGate(0.30, 0.16);
  gatePatternCursor = 2;

  function step(rawDtSec, handMetrics = null, inputMode = 'camera') {
    const dt = clamp(Number(rawDtSec) || 0.016, 0.001, 0.05);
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

    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt);
      if (comboTimer === 0 && combo > 1) {
        combo = Math.max(1, combo - 1);
        if (combo > 1) comboTimer = cfg.comboDecaySec * 0.6;
      }
    }

    if (calmCooldown > 0) calmCooldown = Math.max(0, calmCooldown - dt);
    circulationWarmth = Math.max(15, circulationWarmth - dt * 1.25);

    const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands.slice(0, 2) : [];
    const isFreshHandFrame = handMetrics?.isFreshFrame !== false;
    const velocityDt = clamp(Number(handMetrics?.sampleDtSec) || dt, 0.016, 0.25);

    if (handMetrics && isFreshHandFrame && Number.isFinite(handMetrics.symmetryPct)) {
      symmetrySamples += 1;
      symmetrySum += handMetrics.symmetryPct;
    }

    const handsBySlot = [null, null];
    for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
      const h = hands[hIdx];
      let slotId = Number.isInteger(h?.slotId) && h.slotId >= 0 && h.slotId < 2 ? h.slotId : hIdx;
      if (handsBySlot[slotId]) {
        slotId = slotId === 0 ? 1 : 0;
      }
      handsBySlot[slotId] = h;
    }

    // Reset hasPrev for hand slots out of frame
    for (let slotId = 0; slotId < handMemory.length; slotId += 1) {
      if (!handsBySlot[slotId]) {
        handMemory[slotId].hasPrev = false;
        handMemory[slotId].smoothVel = 0;
      }
    }

    let anyJerky = false;
    let rawTilt = 0;
    let avgPalmX = 0.5;
    let auraRequested = false;

    if (hands.length > 0) {
      let tiltSum = 0;
      let palmXSum = 0;
      for (let slotId = 0; slotId < handsBySlot.length; slotId += 1) {
        const h = handsBySlot[slotId];
        if (!h) continue;
        const mem = handMemory[slotId];
        const px = clamp(Number(h.palmX) || 0.5, 0.08, 0.92);
        const py = clamp(Number(h.palmY) || 0.55, 0.1, 0.9);
        if (isFreshHandFrame) {
          const rawVel = mem.hasPrev ? Math.hypot(px - mem.prevX, py - mem.prevY) / velocityDt : 0;
          mem.smoothVel = mem.hasPrev ? mem.smoothVel * 0.4 + rawVel * 0.6 : 0;
          mem.hasPrev = true;
          mem.prevX = px;
          mem.prevY = py;

          if (mem.smoothVel > cfg.jerkPalmVelocityThreshold) {
            anyJerky = true;
          }
          smoothSamples += 1;
          smoothSum += mem.smoothVel > cfg.jerkPalmVelocityThreshold ? 50 : clamp(100 - Math.max(0, mem.smoothVel - 0.9) * 24, 74, 100);
        }

        tiltSum += clamp(Number(h.tilt) || 0, -1, 1);
        palmXSum += px;

        if ((h.spread || 0) >= cfg.auraSpreadThreshold && (h.curl || 0) < 0.48) {
          auraRequested = true;
        }
      }
      rawTilt = tiltSum / hands.length;
      avgPalmX = palmXSum / hands.length;
    } else if (handMetrics && Number.isFinite(handMetrics.wristTilt)) {
      rawTilt = clamp(handMetrics.wristTilt, -1, 1);
    }

    // Check rapid wrist snap rate on fresh camera frames only (skip keyboard step transitions in Simulated Mode)
    if (isFreshHandFrame) {
      const tiltRate = hasPrevTilt ? Math.abs(rawTilt - smoothedTilt) / velocityDt : 0;
      hasPrevTilt = hands.length > 0;
      if (lastInputMode === 'camera' && tiltRate > cfg.jerkTiltRateThreshold && hands.length > 0) {
        anyJerky = true;
      }
    }

    smoothedTilt += (rawTilt - smoothedTilt) * Math.min(1, dt * 8);

    if (anyJerky && calmCooldown <= 0) {
      jerkyEvents += 1;
      calmCooldown = 1.2;
      events.push({ type: 'jerky' });
    }

    // 1. Steer Koi smoothly using front-camera-mirrored wrist tilt + gentle palm position
    let desiredX = 0.5 + smoothedTilt * 0.36;
    if (Math.abs(smoothedTilt) < 0.14 && hands.length > 0) {
      // Allow gentle palm lateral steering when wrist is upright (also enables pointer glide in Sim Mode)
      desiredX = 0.5 + (avgPalmX - 0.5) * 0.95 + smoothedTilt * 0.36;
    } else if (hands.length > 0) {
      // Blend wrist tilt primarily with soft palm bias
      desiredX = 0.5 + smoothedTilt * 0.34 + (avgPalmX - 0.5) * 0.28;
    }
    desiredX = clamp(desiredX, 0.14, 0.86);

    const prevKoiX = koiX;
    const steerResponsiveness = calmCooldown > 0 ? 3.2 : 5.4;
    koiX += (desiredX - koiX) * Math.min(1, dt * steerResponsiveness);
    koiVx = (koiX - prevKoiX) / dt;
    koiHeading = clamp(koiVx * 0.55, -0.52, 0.52);

    // Warmth gently rises during active, smooth wrist gliding
    if (Math.abs(smoothedTilt) >= 0.18 || Math.abs(koiVx) >= 0.08) {
      circulationWarmth = Math.min(100, circulationWarmth + dt * 4.4);
    }

    // Lotus Aura (Wide Finger Spread)
    const targetAura = auraRequested && calmCooldown <= 0 ? 1 : 0;
    bloomAura += (targetAura - bloomAura) * Math.min(1, dt * 7);
    if (auraRequested && !wasAuraActive && calmCooldown <= 0) {
      auraBlooms += 1;
      circulationWarmth = Math.min(100, circulationWarmth + 4.5);
      emitRipple(koiX, koiY, 0.19, 162);
    }
    wasAuraActive = auraRequested;

    // Update articulated 10-segment Koi spine for fluid swimming curve
    swimPhase += dt * (4.2 + Math.min(3.5, Math.abs(koiVx) * 4.2));
    spine[0].x = koiX;
    spine[0].y = koiY;
    for (let i = 1; i < spine.length; i += 1) {
      const prev = spine[i - 1];
      const seg = spine[i];
      const sway = Math.sin(swimPhase - i * 0.65) * 0.0022 * i;
      const targetSegX = prev.x + sway;
      seg.x += (targetSegX - seg.x) * Math.min(1, dt * 16);
      seg.y = koiY + i * 0.0135;
    }

    // Soft periodic swim wake ripple
    wakeTimer -= dt;
    if (wakeTimer <= 0) {
      wakeTimer = 0.55;
      emitRipple(spine[spine.length - 1].x, spine[spine.length - 1].y, 0.09, 174);
    }

    // 2. Advance & check Lotus Gates
    let activeGates = 0;
    for (let i = 0; i < gates.length; i += 1) {
      const g = gates[i];
      if (!g.active) continue;
      activeGates += 1;
      g.phase += dt * 2.2;
      g.y += cfg.gateSpeed * dt;
      if (g.bloomFlash > 0) g.bloomFlash = Math.max(0, g.bloomFlash - dt * 1.8);

      if (g.state === 'approaching' && g.y >= koiY - 0.025) {
        const dx = Math.abs(koiX - g.x);
        const passRadius = g.halfWidth + 0.038 + bloomAura * 0.025;
        if (dx <= passRadius) {
          g.state = 'passed';
          g.bloomFlash = 1.0;
          gatesPassed += 1;
          combo = Math.min(4, combo + 1);
          bestCombo = Math.max(bestCombo, combo);
          comboTimer = cfg.comboDecaySec;

          const centeredBonus = dx <= g.halfWidth * 0.45 ? 30 : 0;
          const points = 110 * combo + centeredBonus;
          score += points;
          circulationWarmth = Math.min(100, circulationWarmth + 9.5);
          peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

          const hpGain = healHero(2);
          emitRipple(g.x, koiY, 0.25, 42);
          emitPetals(g.x, koiY, 12, 42);
          emitFloater(g.x, koiY - 0.07, `+${points} · x${combo}`, 'amber');
          events.push({ type: 'gate', combo, points, hpHealed: hpGain });
        } else if (g.y >= koiY + 0.045) {
          g.state = 'missed';
          if (combo > 1) combo = Math.max(1, combo - 1);
        }
      }

      if (g.y > 0.96) {
        g.active = false;
      }
    }

    gateSpawnTimer -= dt;
    if (gateSpawnTimer <= 0 && activeGates < 4) {
      spawnGate(null, 0.07);
      gateSpawnTimer = 2.45;
    }

    // 3. Advance & collect drifting Golden Lotus Blossoms
    const collectRadius = cfg.blossomRadius + bloomAura * (cfg.auraBlossomRadius - cfg.blossomRadius);
    for (let i = 0; i < blossoms.length; i += 1) {
      const b = blossoms[i];
      if (!b.active) continue;
      b.phase += dt * 2.8;
      b.y += cfg.gateSpeed * 0.94 * dt;
      b.x = clamp(b.x + Math.sin(b.phase) * 0.012 * dt, 0.12, 0.88);

      const dist = Math.hypot(b.x - koiX, b.y - koiY);
      if (dist <= collectRadius) {
        b.active = false;
        blossomsCollected += 1;
        comboTimer = Math.max(comboTimer, cfg.comboDecaySec * 0.85);
        const points = 45 * combo;
        score += points;
        circulationWarmth = Math.min(100, circulationWarmth + 5.5);
        peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

        const hpGain = blossomsCollected % 2 === 1 ? healHero(1) : 0;
        emitRipple(b.x, b.y, 0.14, 158);
        emitPetals(b.x, b.y, 7, 340);
        emitFloater(b.x, b.y - 0.04, `+${points}`, 'emerald');
        events.push({ type: 'blossom', combo, points, hpHealed: hpGain });
        continue;
      }

      if (b.y > 0.96) {
        b.active = false;
      }
    }

    // 4. Update pooled ripples, petals, floaters
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      r.radius = 0.014 + (r.maxRadius - 0.014) * prog;
    }

    for (let i = 0; i < petals.length; i += 1) {
      const p = petals[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.pow(0.2, dt);
      p.vy *= Math.pow(0.2, dt);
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

    peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

    return {
      events,
      snapshot: getHudSnapshot(hands.length),
    };
  }

  function getActiveCueKey(handsCount = 0) {
    if (calmCooldown > 0) return 'gameroom.cue.slowDown';
    if (handsCount === 0 && lastInputMode === 'camera') return 'gameroom.cue.raiseHands';
    if (gatesPassed === 0) return 'gameroom.cue.koiSteer';
    if (auraBlooms === 0 && gatesPassed >= 2) return 'gameroom.cue.koiAuraHint';
    return 'gameroom.cue.koiFlow';
  }

  function getHudSnapshot(handsDetected = 0) {
    return {
      score,
      combo,
      bestCombo,
      circulationWarmth: Math.round(circulationWarmth),
      peakWarmthPct,
      remainingSec: Math.ceil(remainingSec),
      elapsedSec: Math.floor(elapsedSec),
      liveHeroHp,
      gatesPassed,
      blossomsCollected,
      auraBlooms,
      // Unified multi-game HUD counters
      primaryStatCount: gatesPassed,
      secondaryStatCount: blossomsCollected,
      firefliesBloomed: gatesPassed,
      lanternsPinched: blossomsCollected,
      wavesCount: auraBlooms,
      orbitingCount: 0,
      handsDetected,
      finished,
      activeCueKey: getActiveCueKey(handsDetected),
      warningCueKey: calmCooldown > 0 ? 'gameroom.cue.slowDown' : '',
    };
  }

  function buildSessionSummary(weightKg = 70) {
    const safeElapsed = Math.max(1, Math.round(elapsedSec));
    const formAccuracy = smoothSamples > 0
      ? clamp(Math.round(smoothSum / smoothSamples), 62, 100)
      : 94;
    const symmetryIndex = symmetrySamples > 0
      ? clamp(Math.round(symmetrySum / symmetrySamples), 58, 100)
      : 94;
    const holdStabilityVariance = clamp(Math.round((100 - formAccuracy) * 0.4), 3, 26);
    const estimatedCalories = calculateEstimatedCalories(cfg.metValue, weightKg, safeElapsed);

    // Clamp exercisesCompleted to 0..50 per Firestore isValidPhysioSession rule
    const exercisesCompleted = clamp(gatesPassed + Math.floor(blossomsCollected / 2), 0, 50);

    const baseXp = Math.round(28 + gatesPassed * 7 + blossomsCollected * 4 + Math.min(28, safeElapsed * 0.35));
    const xpEarned = clamp(baseXp, 15, 160);
    const baseCoins = Math.round(12 + gatesPassed * 3 + blossomsCollected * 2 + Math.floor(peakWarmthPct / 16));
    const coinsEarned = clamp(baseCoins, 8, 70);

    const computedHpHeal = clamp(
      Math.max(totalHpHealed, 6 + Math.min(8, gatesPassed) + Math.floor(blossomsCollected / 2)),
      6,
      18
    );
    const finalHp = Math.min(100, safeStartHp + computedHpHeal);

    return {
      gameId: 'koi-pond-glide',
      protocolId: 'koi-pond-glide',
      durationSec: safeElapsed,
      exercisesCompleted,
      formAccuracy,
      symmetryIndex,
      holdStabilityVariance,
      jerkyEvents,
      estimatedCalories,
      xpEarned,
      coinsEarned,
      standingResetCompleted: false,
      inputMode: lastInputMode,
      completedAtIso: new Date().toISOString(),
      score,
      bestCombo,
      gatesPassed,
      blossomsCollected,
      auraBlooms,
      // Keep compatible fields for aggregate lobby stats
      firefliesBloomed: gatesPassed,
      lanternsPinched: blossomsCollected,
      wavesCount: auraBlooms,
      peakWarmthPct,
      startHeroHp: safeStartHp,
      endHeroHp: finalHp,
      hpHealed: Math.max(0, finalHp - safeStartHp),
    };
  }

  return {
    step,
    spawnGate,
    getHudSnapshot,
    buildSessionSummary,
    getRenderState: () => ({
      koiX,
      koiY,
      koiHeading,
      bloomAura,
      smoothedTilt,
      spine,
      gates,
      blossoms,
      ripples,
      petals,
      floaters,
      circulationWarmth,
      combo,
      calmCooldown,
      elapsedSec,
    }),
  };
}
