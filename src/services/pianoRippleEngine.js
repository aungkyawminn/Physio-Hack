/**
 * Physio Hack — Finger Piano Ripple Pure-JS Simulation Engine
 * 100% decoupled from Vue/DOM so every thumb-to-finger tap, ripple hit, 4-finger Harmony Flourish,
 * and circulation reward rule is deterministically unit-testable.
 *
 * Clinical Circulation Loop:
 *  - Thumb-to-Index  (Lane 0 · C5 · [1]) -> fine flexor & thenar opposition activation
 *  - Thumb-to-Middle (Lane 1 · D5 · [2]) -> central palmar tendon glide
 *  - Thumb-to-Ring   (Lane 2 · E5 · [3]) -> ulnar-side ring flexor independence
 *  - Thumb-to-Pinky  (Lane 3 · G5 · [4]) -> full palmar arch stretch & circulation pump
 *  - Completing all 4 fingers in sequence blooms a Harmony Flourish chord + Hero HP recovery.
 */
import { calculateEstimatedCalories } from './physioEngine.js';

export const PIANO_LANES = [
  { index: 0, finger: 'index', noteName: 'C5', keyHint: '1', x: 0.23, hue: 196 },
  { index: 1, finger: 'middle', noteName: 'D5', keyHint: '2', x: 0.41, hue: 162 },
  { index: 2, finger: 'ring', noteName: 'E5', keyHint: '3', x: 0.59, hue: 40 },
  { index: 3, finger: 'pinky', noteName: 'G5', keyHint: '4', x: 0.77, hue: 332 },
];

export const PIANO_RIPPLE_DEFAULTS = {
  durationSec: 90,
  metValue: 1.6,
  maxNotes: 18,
  maxRipples: 28,
  maxSparkles: 72,
  maxFloaters: 16,
  catchY: 0.73,
  spawnY: 0.14,
  noteSpeed: 0.155, // Calm ~3.8s descent from top to catch ring
  perfectWindow: 0.085,
  goodWindow: 0.175,
  tapOnThreshold: 0.58,
  tapOffThreshold: 0.40,
  laneCooldownSec: 0.18,
  comboDecaySec: 8.5,
  jerkVelocityThreshold: 2.45,
};

// Gentle clinical wave sequences that naturally mobilize all 4 fingers evenly
const MELODY_PATTERNS = [
  [0, 1, 2, 3], // Ascending finger walk
  [3, 2, 1, 0], // Descending finger walk
  [0, 2, 1, 3], // Palmar cross-arpeggio
  [0, 1, 3, 2], // Gentle skip walk
  [1, 2, 3, 0], // Ulnar-to-radial sweep
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createRng(seed = 2026) {
  let s = (Number(seed) || 2026) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createPianoRippleEngine({
  durationSec = PIANO_RIPPLE_DEFAULTS.durationSec,
  startingHp = 60,
  seed = Date.now(),
  config = null,
} = {}) {
  const cfg = { ...PIANO_RIPPLE_DEFAULTS, ...(config || {}) };
  const rand = createRng(seed);
  const safeDuration = Math.max(15, Math.min(600, Number(durationSec) || PIANO_RIPPLE_DEFAULTS.durationSec));
  const safeStartHp = clamp(Math.round(Number(startingHp) ?? 60), 0, 100);

  // Pre-allocated pooled entities (zero GC churn inside 60fps loop)
  const notes = Array.from({ length: cfg.maxNotes }, (_, id) => ({
    id,
    active: false,
    lane: 0,
    x: PIANO_LANES[0].x,
    y: cfg.spawnY,
    hue: PIANO_LANES[0].hue,
    noteName: PIANO_LANES[0].noteName,
    phase: rand() * Math.PI * 2,
    missed: false,
  }));

  const ripples = Array.from({ length: cfg.maxRipples }, () => ({
    active: false,
    x: 0.5,
    y: cfg.catchY,
    radius: 0.015,
    maxRadius: 0.2,
    life: 0,
    maxLife: 0.9,
    hue: 196,
    lineWidth: 2.4,
  }));

  const sparkles = Array.from({ length: cfg.maxSparkles }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.8,
    size: 4,
    hue: 196,
  }));

  const floaters = Array.from({ length: cfg.maxFloaters }, () => ({
    active: false,
    x: 0.5,
    y: cfg.catchY - 0.06,
    vy: -0.075,
    life: 0,
    maxLife: 1.15,
    text: '',
    tone: 'sky', // 'sky' | 'amber' | 'emerald'
  }));

  // Visual lane press glow & debounce timers
  const laneGlow = [0, 0, 0, 0];
  const laneCooldown = [0, 0, 0, 0];
  const queuedManualTaps = [];

  // Per-hand hysteresis state + first-frame velocity hygiene
  const handMemory = [
    { hasPrev: false, prevX: 0.35, prevY: 0.55, smoothVel: 0, pressed: [false, false, false, false] },
    { hasPrev: false, prevX: 0.65, prevY: 0.55, smoothVel: 0, pressed: [false, false, false, false] },
  ];

  let rippleCursor = 0;
  let sparkleCursor = 0;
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
  let notesPlayed = 0;
  let perfectTaps = 0;
  let flourishesCount = 0;
  let jerkyEvents = 0;
  let calmCooldown = 0;
  let flourishBannerTimer = 0;
  let patternIdx = 0;
  let patternStep = 0;
  let spawnTimer = 0.55;
  let symmetrySamples = 0;
  let symmetrySum = 0;
  let smoothSamples = 0;
  let smoothSum = 0;
  let lastInputMode = 'camera';

  // Track which of the 4 fingers have completed a hit toward the next Harmony Flourish
  const flourishMask = [false, false, false, false];

  function emitRipple(x, y, maxRadius, hue, lineWidth = 2.4) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripples.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 0.016;
    r.maxRadius = maxRadius;
    r.maxLife = 0.92;
    r.life = r.maxLife;
    r.hue = hue;
    r.lineWidth = lineWidth;
  }

  function emitSparkles(x, y, count, hue) {
    for (let i = 0; i < count; i += 1) {
      const s = sparkles[sparkleCursor];
      sparkleCursor = (sparkleCursor + 1) % sparkles.length;
      const angle = (Math.PI * 2 * i) / count + (rand() - 0.5) * 0.4;
      const speed = 0.09 + rand() * 0.19;
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - 0.04;
      s.maxLife = 0.5 + rand() * 0.42;
      s.life = s.maxLife;
      s.size = 3 + rand() * 3.8;
      s.hue = hue + (rand() - 0.5) * 16;
    }
  }

  function emitFloater(x, y, text, tone = 'sky') {
    const f = floaters[floaterCursor];
    floaterCursor = (floaterCursor + 1) % floaters.length;
    f.active = true;
    f.x = clamp(x, 0.12, 0.88);
    f.y = clamp(y, 0.18, 0.84);
    f.vy = -0.07;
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

  function spawnNote(laneIdx, initialY = cfg.spawnY) {
    const slot = notes.find((n) => !n.active);
    if (!slot) return null;
    const lane = PIANO_LANES[clamp(laneIdx, 0, 3)];
    slot.active = true;
    slot.lane = lane.index;
    slot.x = lane.x;
    slot.y = initialY;
    slot.hue = lane.hue;
    slot.noteName = lane.noteName;
    slot.phase = rand() * Math.PI * 2;
    slot.missed = false;
    return slot;
  }

  function spawnNextPatternNote() {
    const pat = MELODY_PATTERNS[patternIdx % MELODY_PATTERNS.length];
    const laneIdx = pat[patternStep % pat.length];
    spawnNote(laneIdx, cfg.spawnY);
    patternStep += 1;
    if (patternStep >= pat.length) {
      patternStep = 0;
      patternIdx = (patternIdx + 1) % MELODY_PATTERNS.length;
    }
  }

  function countFlourishProgress() {
    let count = 0;
    for (let i = 0; i < 4; i += 1) {
      if (flourishMask[i]) count += 1;
    }
    return count;
  }

  function processLaneTap(laneIdx, events) {
    const idx = clamp(Math.round(laneIdx), 0, 3);
    if (laneCooldown[idx] > 0 || calmCooldown > 0) return;

    const lane = PIANO_LANES[idx];
    laneCooldown[idx] = cfg.laneCooldownSec;
    laneGlow[idx] = 1.0;

    // Find closest active orb in this lane to the catch ring
    let bestNote = null;
    let bestDist = Infinity;
    for (let i = 0; i < notes.length; i += 1) {
      const n = notes[i];
      if (!n.active || n.lane !== idx || n.missed) continue;
      const dist = Math.abs(n.y - cfg.catchY);
      if (dist < bestDist) {
        bestDist = dist;
        bestNote = n;
      }
    }

    if (bestNote && bestDist <= cfg.goodWindow) {
      const isPerfect = bestDist <= cfg.perfectWindow;
      bestNote.active = false;
      notesPlayed += 1;
      if (isPerfect) perfectTaps += 1;

      if (notesPlayed % 3 === 0 && combo < 4) {
        combo = Math.min(4, combo + 1);
      } else if (isPerfect && comboTimer > 0 && combo < 4 && perfectTaps % 2 === 0) {
        combo = Math.min(4, combo + 1);
      }
      bestCombo = Math.max(bestCombo, combo);
      comboTimer = cfg.comboDecaySec;

      const points = (isPerfect ? 95 : 65) * combo;
      score += points;
      circulationWarmth = Math.min(100, circulationWarmth + (isPerfect ? 7.5 : 5.5));
      peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

      const hpGain = notesPlayed % 2 === 1 ? healHero(1) : healHero(2);
      emitRipple(lane.x, cfg.catchY, isPerfect ? 0.22 : 0.16, lane.hue, isPerfect ? 2.8 : 2.2);
      if (isPerfect) {
        emitRipple(lane.x, cfg.catchY, 0.13, 46, 1.8);
      }
      emitSparkles(lane.x, cfg.catchY, isPerfect ? 10 : 6, lane.hue);
      emitFloater(lane.x, cfg.catchY - 0.06, `+${points} · ${lane.noteName}`, isPerfect ? 'emerald' : 'sky');
      events.push({
        type: 'note',
        laneIdx: idx,
        combo,
        isHit: true,
        isPerfect,
        points,
        hpHealed: hpGain,
      });

      // Check 4-finger Harmony Flourish completion
      flourishMask[idx] = true;
      if (flourishMask[0] && flourishMask[1] && flourishMask[2] && flourishMask[3]) {
        flourishMask[0] = false;
        flourishMask[1] = false;
        flourishMask[2] = false;
        flourishMask[3] = false;
        flourishesCount += 1;
        flourishBannerTimer = 1.6;
        combo = Math.min(4, combo + 1);
        bestCombo = Math.max(bestCombo, combo);
        comboTimer = cfg.comboDecaySec;

        const flourishPoints = 150 * combo;
        score += flourishPoints;
        circulationWarmth = Math.min(100, circulationWarmth + 12);
        peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));
        const flourishHp = healHero(3);

        for (let k = 0; k < 4; k += 1) {
          emitRipple(PIANO_LANES[k].x, cfg.catchY, 0.24, 44, 2.5);
          emitSparkles(PIANO_LANES[k].x, cfg.catchY, 6, 44);
        }
        emitFloater(0.5, cfg.catchY - 0.14, `+${flourishPoints} · x${combo}`, 'amber');
        events.push({
          type: 'flourish',
          combo,
          points: flourishPoints,
          hpHealed: flourishHp,
        });
      }
    } else {
      // Gentle musical ripple even between notes so exploring finger taps feels joyful
      score += 12;
      circulationWarmth = Math.min(100, circulationWarmth + 2.2);
      peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));
      emitRipple(lane.x, cfg.catchY, 0.11, lane.hue, 1.8);
      emitSparkles(lane.x, cfg.catchY, 3, lane.hue);
      events.push({
        type: 'note',
        laneIdx: idx,
        combo,
        isHit: false,
        isPerfect: false,
        points: 12,
        hpHealed: 0,
      });
    }
  }

  /**
   * Queue an immediate manual lane tap (used by mouse clicks on water keys or simulated buttons).
   */
  function triggerLane(laneIdx) {
    const safeIdx = clamp(Math.round(laneIdx), 0, 3);
    queuedManualTaps.push(safeIdx);
  }

  // Seed welcoming staggered opening notes so the player immediately has targets gliding down
  spawnNote(0, 0.56);
  spawnNote(1, 0.37);
  spawnNote(2, 0.19);
  patternStep = 3;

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
    if (flourishBannerTimer > 0) flourishBannerTimer = Math.max(0, flourishBannerTimer - dt);

    for (let i = 0; i < 4; i += 1) {
      laneCooldown[i] = Math.max(0, laneCooldown[i] - dt);
      laneGlow[i] = Math.max(0, laneGlow[i] - dt * 2.6);
    }

    circulationWarmth = Math.max(14, circulationWarmth - dt * 1.35);

    // Process queued direct/manual lane clicks first
    while (queuedManualTaps.length > 0) {
      const laneIdx = queuedManualTaps.shift();
      processLaneTap(laneIdx, events);
    }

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

    // Reset hasPrev for hand slots not currently in frame (prevents first-frame velocity spikes)
    for (let slotId = 0; slotId < handMemory.length; slotId += 1) {
      if (!handsBySlot[slotId]) {
        handMemory[slotId].hasPrev = false;
        handMemory[slotId].smoothVel = 0;
        handMemory[slotId].pressed = [false, false, false, false];
      }
    }

    let anyJerky = false;
    for (let slotId = 0; slotId < handsBySlot.length; slotId += 1) {
      const h = handsBySlot[slotId];
      if (!h) continue;
      const mem = handMemory[slotId];
      const palmX = clamp(Number(h.palmX) || 0.5, 0.05, 0.95);
      const palmY = clamp(Number(h.palmY) || 0.55, 0.08, 0.92);
      if (isFreshHandFrame) {
        const rawVelocity = mem.hasPrev
          ? Math.hypot(palmX - mem.prevX, palmY - mem.prevY) / velocityDt
          : 0;
        mem.smoothVel = mem.hasPrev ? mem.smoothVel * 0.4 + rawVelocity * 0.6 : 0;
        mem.hasPrev = true;
        mem.prevX = palmX;
        mem.prevY = palmY;

        const isJerky = mem.smoothVel > cfg.jerkVelocityThreshold;
        smoothSamples += 1;
        smoothSum += isJerky ? 52 : clamp(100 - Math.max(0, mem.smoothVel - 0.85) * 26, 72, 100);
        if (isJerky) anyJerky = true;
      }

      // Ignore curled fist so closing hand does not trigger all 4 lanes simultaneously
      const isFist = (h.curl || 0) >= 0.70;
      const taps = h.fingerTaps || { index: h.pinch || 0, middle: 0, ring: 0, pinky: 0 };
      const values = [taps.index || 0, taps.middle || 0, taps.ring || 0, taps.pinky || 0];

      // Pick strongest active finger if multiple cross threshold simultaneously
      let bestLane = -1;
      let bestVal = cfg.tapOnThreshold;
      if (!isFist) {
        for (let f = 0; f < 4; f += 1) {
          if (values[f] >= bestVal && !mem.pressed[f]) {
            bestVal = values[f];
            bestLane = f;
          }
        }
      }

      if (bestLane >= 0) {
        mem.pressed[bestLane] = true;
        processLaneTap(bestLane, events);
      }

      // Release hysteresis
      for (let f = 0; f < 4; f += 1) {
        if (isFist || values[f] < cfg.tapOffThreshold) {
          mem.pressed[f] = false;
        }
      }
    }

    if (anyJerky && calmCooldown <= 0) {
      jerkyEvents += 1;
      calmCooldown = 1.2;
      events.push({ type: 'jerky' });
    }

    // Update descending raindrop note orbs
    let activeNotes = 0;
    for (let i = 0; i < notes.length; i += 1) {
      const n = notes[i];
      if (!n.active) continue;
      activeNotes += 1;
      n.phase += dt * 3.1;
      n.y += cfg.noteSpeed * dt;

      if (!n.missed && n.y > cfg.catchY + cfg.goodWindow * 0.85) {
        n.missed = true;
      }
      if (n.y > 0.94) {
        n.active = false;
      }
    }

    // Keep serene waltz cadence of approaching note drops
    spawnTimer -= dt;
    if (spawnTimer <= 0 && activeNotes < 7) {
      spawnNextPatternNote();
      // Gently enliven cadence slightly at higher combo while staying calm
      spawnTimer = clamp(1.38 - (combo - 1) * 0.08, 1.08, 1.42);
    }

    // Update pooled ripples, sparkles, and floaters
    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const prog = 1 - r.life / r.maxLife;
      r.radius = 0.016 + (r.maxRadius - 0.016) * prog;
    }

    for (let i = 0; i < sparkles.length; i += 1) {
      const s = sparkles[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.22, dt);
      s.vy *= Math.pow(0.22, dt);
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
    if (flourishBannerTimer > 0) return 'gameroom.cue.pianoFlourish';
    if (notesPlayed === 0) return 'gameroom.cue.pianoTap';
    return 'gameroom.cue.pianoWalk';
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
      notesPlayed,
      flourishesCount,
      perfectTaps,
      // Unified multi-game HUD counters
      primaryStatCount: notesPlayed,
      secondaryStatCount: flourishesCount,
      firefliesBloomed: notesPlayed,
      lanternsPinched: flourishesCount,
      wavesCount: perfectTaps,
      orbitingCount: countFlourishProgress(),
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
    const holdStabilityVariance = clamp(Math.round((100 - formAccuracy) * 0.42), 3, 26);
    const estimatedCalories = calculateEstimatedCalories(cfg.metValue, weightKg, safeElapsed);

    // Clamp exercisesCompleted to 0..50 per Firestore isValidPhysioSession rule
    const exercisesCompleted = clamp(notesPlayed + flourishesCount * 2, 0, 50);

    const baseXp = Math.round(28 + notesPlayed * 3 + flourishesCount * 14 + Math.min(28, safeElapsed * 0.35));
    const xpEarned = clamp(baseXp, 15, 160);
    const baseCoins = Math.round(12 + flourishesCount * 5 + Math.floor(notesPlayed / 2) + Math.floor(peakWarmthPct / 16));
    const coinsEarned = clamp(baseCoins, 8, 70);

    const computedHpHeal = clamp(
      Math.max(totalHpHealed, 6 + Math.min(8, Math.floor(notesPlayed / 2)) + flourishesCount * 2),
      6,
      18
    );
    const finalHp = Math.min(100, safeStartHp + computedHpHeal);

    return {
      gameId: 'finger-piano-ripple',
      protocolId: 'finger-piano-ripple',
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
      notesPlayed,
      flourishesCount,
      perfectTaps,
      // Keep compatible fields for aggregate lobby stats
      firefliesBloomed: notesPlayed,
      lanternsPinched: flourishesCount,
      wavesCount: perfectTaps,
      peakWarmthPct,
      startHeroHp: safeStartHp,
      endHeroHp: finalHp,
      hpHealed: Math.max(0, finalHp - safeStartHp),
    };
  }

  return {
    step,
    triggerLane,
    getHudSnapshot,
    buildSessionSummary,
    getRenderState: () => ({
      lanes: PIANO_LANES,
      catchY: cfg.catchY,
      notes,
      ripples,
      sparkles,
      floaters,
      laneGlow,
      flourishMask,
      flourishBannerTimer,
      circulationWarmth,
      combo,
      calmCooldown,
      elapsedSec,
    }),
  };
}
