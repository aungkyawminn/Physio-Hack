/**
 * Physio Hack — Firefly Catch & Bloom Pure-JS Simulation Engine
 * 100% decoupled from Vue/DOM so every gesture, combo, breeze, and reward rule is deterministically unit-testable.
 *
 * Clinical Circulation Loop:
 *  - Soft Fist Gather  -> flexors pump venous blood while pulling drifting fireflies into palm vortex
 *  - Wide Finger Bloom -> extensors open & decompress carpal tunnel while bursting gathered fireflies into music
 *  - Thumb Pinch       -> fine-motor opposition captures drifting Amber Lanterns for rising combos (1x -> 4x) & Sparks
 *  - Gentle Wrist Wave -> radial/ulnar tendon glide sweeps silky wind ribbons to herd swarms toward palms
 */
import { calculateEstimatedCalories } from './physioEngine.js';

export const FIREFLY_DEFAULTS = {
  durationSec: 90,
  metValue: 1.8,
  maxFireflies: 22,
  maxLanterns: 3,
  maxPetals: 90,
  maxRibbons: 14,
  maxRipples: 18,
  maxFloaters: 16,
  fistThreshold: 0.56,
  bloomThreshold: 0.54,
  pinchThreshold: 0.66,
  waveThreshold: 0.24,
  gatherRadius: 0.34,
  directBloomRadius: 0.19,
  pinchRadius: 0.18,
  comboDecaySec: 7.5,
  jerkVelocityThreshold: 2.35,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createRng(seed = 1337) {
  let s = (Number(seed) || 1337) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createFireflyGameEngine({
  durationSec = FIREFLY_DEFAULTS.durationSec,
  startingHp = 60,
  seed = Date.now(),
  config = null,
} = {}) {
  const cfg = { ...FIREFLY_DEFAULTS, ...(config || {}) };
  const rand = createRng(seed);
  const safeDuration = Math.max(15, Math.min(600, Number(durationSec) || FIREFLY_DEFAULTS.durationSec));
  const safeStartHp = clamp(Math.round(Number(startingHp) ?? 60), 0, 100);

  // Pre-allocated pooled entities (zero GC churn inside 60fps loop)
  const fireflies = Array.from({ length: cfg.maxFireflies }, (_, id) => ({
    id,
    active: false,
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    phase: rand() * Math.PI * 2,
    size: 0.008,
    hue: 158, // emerald-mint
    state: 'drifting', // 'drifting' | 'orbiting'
    orbitHandIdx: -1,
    orbitAngle: 0,
    orbitRadius: 0.06,
    glow: 0.6,
  }));

  const lanterns = Array.from({ length: cfg.maxLanterns }, (_, id) => ({
    id,
    active: false,
    x: 0.5,
    y: 0.35,
    vx: 0,
    vy: 0,
    phase: rand() * Math.PI * 2,
    ttl: 0,
    maxTtl: 12,
    highlight: 0,
  }));

  const petals = Array.from({ length: cfg.maxPetals }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.9,
    size: 5,
    hue: 155,
  }));

  const ribbons = Array.from({ length: cfg.maxRibbons }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1.0,
    length: 0.14,
  }));

  const ripples = Array.from({ length: cfg.maxRipples }, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    radius: 0.02,
    maxRadius: 0.22,
    life: 0,
    maxLife: 0.85,
    hue: 158,
  }));

  const floaters = Array.from({ length: cfg.maxFloaters }, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    vy: -0.08,
    life: 0,
    maxLife: 1.15,
    text: '',
    tone: 'emerald', // 'emerald' | 'amber'
  }));

  let petalCursor = 0;
  let ribbonCursor = 0;
  let rippleCursor = 0;
  let floaterCursor = 0;

  // Per-hand tracking memory for edge detection & smooth velocity check
  const handMemory = [
    { hasPrev: false, prevX: 0.3, prevY: 0.55, smoothVel: 0, wasFist: false, wasPinch: false, gatherCooldown: 0, bloomCooldown: 0, pinchCooldown: 0, waveCooldown: 0, gatheredCount: 0 },
    { hasPrev: false, prevX: 0.7, prevY: 0.55, smoothVel: 0, wasFist: false, wasPinch: false, gatherCooldown: 0, bloomCooldown: 0, pinchCooldown: 0, waveCooldown: 0, gatheredCount: 0 },
  ];

  // Live state
  let elapsedSec = 0;
  let remainingSec = safeDuration;
  let finished = false;
  let score = 0;
  let combo = 1;
  let bestCombo = 1;
  let comboTimer = 0;
  let circulationWarmth = 18; // Starts gently warm so pond feels alive
  let peakWarmthPct = 18;
  let liveHeroHp = safeStartHp;
  let totalHpHealed = 0;
  let firefliesBloomed = 0;
  let bloomCycles = 0;
  let lanternsPinched = 0;
  let wavesCount = 0;
  let jerkyEvents = 0;
  let calmCooldown = 0;
  let windForceX = 0;
  let lanternSpawnTimer = 2.6;
  let fireflySpawnTimer = 0.2;
  let symmetrySamples = 0;
  let symmetrySum = 0;
  let smoothSamples = 0;
  let smoothSum = 0;
  let lastInputMode = 'camera';

  function spawnFirefly(nearEdge = false) {
    const slot = fireflies.find((f) => !f.active);
    if (!slot) return null;
    slot.active = true;
    slot.state = 'drifting';
    slot.orbitHandIdx = -1;
    slot.phase = rand() * Math.PI * 2;
    slot.size = 0.0065 + rand() * 0.0055;
    slot.hue = 148 + Math.round(rand() * 28); // emerald to mint-gold
    slot.glow = 0.7 + rand() * 0.3;

    if (nearEdge) {
      const fromLeft = rand() < 0.5;
      slot.x = fromLeft ? 0.06 + rand() * 0.12 : 0.82 + rand() * 0.12;
      slot.y = 0.18 + rand() * 0.62;
      slot.vx = (fromLeft ? 1 : -1) * (0.04 + rand() * 0.04);
      slot.vy = (rand() - 0.5) * 0.03;
    } else {
      slot.x = 0.14 + rand() * 0.72;
      slot.y = 0.18 + rand() * 0.58;
      slot.vx = (rand() - 0.5) * 0.05;
      slot.vy = (rand() - 0.5) * 0.04;
    }
    return slot;
  }

  function spawnLantern() {
    const slot = lanterns.find((l) => !l.active);
    if (!slot) return null;
    slot.active = true;
    slot.x = 0.2 + rand() * 0.6;
    slot.y = 0.24 + rand() * 0.44;
    slot.vx = (rand() - 0.5) * 0.035;
    slot.vy = (rand() - 0.5) * 0.022;
    slot.phase = rand() * Math.PI * 2;
    slot.maxTtl = 14;
    slot.ttl = slot.maxTtl;
    slot.highlight = 0;
    return slot;
  }

  function emitPetals(x, y, count, hue) {
    for (let i = 0; i < count; i += 1) {
      const p = petals[petalCursor];
      petalCursor = (petalCursor + 1) % petals.length;
      const angle = (Math.PI * 2 * i) / count + (rand() - 0.5) * 0.35;
      const speed = 0.12 + rand() * 0.22;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.maxLife = 0.55 + rand() * 0.45;
      p.life = p.maxLife;
      p.size = 3.5 + rand() * 4.5;
      p.hue = hue + (rand() - 0.5) * 18;
    }
  }

  function emitRipple(x, y, maxRadius, hue) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripples.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 0.015;
    r.maxRadius = maxRadius;
    r.maxLife = 0.85;
    r.life = r.maxLife;
    r.hue = hue;
  }

  function emitRibbon(dirX) {
    const r = ribbons[ribbonCursor];
    ribbonCursor = (ribbonCursor + 1) % ribbons.length;
    r.active = true;
    r.x = dirX > 0 ? 0.08 + rand() * 0.3 : 0.62 + rand() * 0.3;
    r.y = 0.2 + rand() * 0.58;
    r.vx = dirX * (0.42 + rand() * 0.25);
    r.vy = (rand() - 0.5) * 0.05;
    r.length = 0.11 + rand() * 0.1;
    r.maxLife = 0.75 + rand() * 0.35;
    r.life = r.maxLife;
  }

  function emitFloater(x, y, text, tone = 'emerald') {
    const f = floaters[floaterCursor];
    floaterCursor = (floaterCursor + 1) % floaters.length;
    f.active = true;
    f.x = clamp(x, 0.12, 0.88);
    f.y = clamp(y, 0.16, 0.84);
    f.vy = -0.075;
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

  // Seed initial calm firefly field & 1 welcoming Amber Lantern
  for (let i = 0; i < 12; i += 1) {
    spawnFirefly(false);
  }
  spawnLantern();

  /**
   * Step the simulation by dtSec (clamped <= 0.05s) given the latest mirrored handMetrics frame.
   * Returns discrete audio/UI events triggered during this tick.
   */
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

    // Combo gentle decay
    if (comboTimer > 0) {
      comboTimer = Math.max(0, comboTimer - dt);
      if (comboTimer === 0 && combo > 1) {
        combo = Math.max(1, combo - 1);
        if (combo > 1) comboTimer = cfg.comboDecaySec * 0.6;
      }
    }

    if (calmCooldown > 0) {
      calmCooldown = Math.max(0, calmCooldown - dt);
    }

    // Natural gentle warmth decay toward comfortable resting floor
    circulationWarmth = Math.max(12, circulationWarmth - dt * 1.45);
    windForceX *= Math.pow(0.18, dt);

    const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands.slice(0, 2) : [];
    const isFreshHandFrame = handMetrics?.isFreshFrame !== false;
    const velocityDt = clamp(Number(handMetrics?.sampleDtSec) || dt, 0.016, 0.25);

    if (handMetrics && isFreshHandFrame && Number.isFinite(handMetrics.symmetryPct)) {
      symmetrySamples += 1;
      symmetrySum += handMetrics.symmetryPct;
    }

    let anyJerky = false;
    let totalOrbiting = 0;

    // Map incoming hands by persistent slotId (0 or 1) so one hand leaving frame never shifts the other hand's memory
    const handsBySlot = [null, null];
    for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
      const h = hands[hIdx];
      let slotId = Number.isInteger(h?.slotId) && h.slotId >= 0 && h.slotId < 2 ? h.slotId : hIdx;
      if (handsBySlot[slotId]) {
        slotId = slotId === 0 ? 1 : 0;
      }
      handsBySlot[slotId] = h;
    }

    // Reset hasPrev for any hand slot not currently detected so re-entry never triggers false jerkiness
    for (let slotId = 0; slotId < handMemory.length; slotId += 1) {
      if (!handsBySlot[slotId]) {
        handMemory[slotId].hasPrev = false;
        handMemory[slotId].smoothVel = 0;
      }
    }

    // 1. Evaluate each detected hand's velocity, fist gather, finger bloom, pinch, and wrist wave
    for (let slotId = 0; slotId < handsBySlot.length; slotId += 1) {
      const h = handsBySlot[slotId];
      if (!h) continue;
      const mem = handMemory[slotId];
      mem.gatherCooldown = Math.max(0, mem.gatherCooldown - dt);
      mem.bloomCooldown = Math.max(0, mem.bloomCooldown - dt);
      mem.pinchCooldown = Math.max(0, mem.pinchCooldown - dt);
      mem.waveCooldown = Math.max(0, mem.waveCooldown - dt);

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
        smoothSum += isJerky ? 48 : clamp(100 - Math.max(0, mem.smoothVel - 0.8) * 28, 70, 100);
        if (isJerky) {
          anyJerky = true;
        }
      }

      const isFist = h.curl >= cfg.fistThreshold;
      const isBloom = h.spread >= cfg.bloomThreshold && h.curl < 0.44;
      const isPinch = h.pinch >= cfg.pinchThreshold && !isFist;
      const tiltMag = Math.abs(h.tilt || 0);

      // Count fireflies currently orbiting this hand slot
      let orbitingThisHand = 0;
      for (let i = 0; i < fireflies.length; i += 1) {
        const f = fireflies[i];
        if (f.active && f.state === 'orbiting' && f.orbitHandIdx === slotId) {
          orbitingThisHand += 1;
        }
      }
      mem.gatheredCount = orbitingThisHand;

      // A. SOFT FIST GATHER: draw nearby fireflies into swirling palm vortex
      if (isFist && calmCooldown <= 0) {
        let pulledNow = 0;
        for (let i = 0; i < fireflies.length; i += 1) {
          const f = fireflies[i];
          if (!f.active || f.state === 'orbiting') continue;
          const dist = Math.hypot(f.x - palmX, f.y - palmY);
          if (dist <= cfg.gatherRadius) {
            f.state = 'orbiting';
            f.orbitHandIdx = slotId;
            f.orbitAngle = Math.atan2(f.y - palmY, f.x - palmX);
            f.orbitRadius = clamp(dist * 0.42, 0.035, 0.085);
            orbitingThisHand += 1;
            pulledNow += 1;
          }
        }
        circulationWarmth = Math.min(100, circulationWarmth + dt * 6.5);
        if ((pulledNow > 0 || !mem.wasFist) && mem.gatherCooldown <= 0 && orbitingThisHand > 0) {
          mem.gatherCooldown = 0.55;
          emitRipple(palmX, palmY, 0.14, 152);
          events.push({ type: 'gather', count: orbitingThisHand });
        }
      }

      // B. WIDE FINGER BLOOM: burst all gathered fireflies (+ very close drifters) into music & petal rings
      if (isBloom && mem.bloomCooldown <= 0 && calmCooldown <= 0) {
        let burstCount = 0;
        for (let i = 0; i < fireflies.length; i += 1) {
          const f = fireflies[i];
          if (!f.active) continue;
          const dist = Math.hypot(f.x - palmX, f.y - palmY);
          const shouldBurst =
            (f.state === 'orbiting' && f.orbitHandIdx === slotId) ||
            (f.state === 'drifting' && dist <= cfg.directBloomRadius);
          if (shouldBurst) {
            emitPetals(f.x, f.y, 7, f.hue);
            f.active = false;
            f.state = 'drifting';
            f.orbitHandIdx = -1;
            burstCount += 1;
          }
        }

        if (burstCount > 0) {
          mem.bloomCooldown = 0.65;
          bloomCycles += 1;
          firefliesBloomed += burstCount;
          if (burstCount >= 3 && combo < 4) {
            combo = Math.min(4, combo + 1);
          } else if (comboTimer > 0 && combo < 4 && bloomCycles % 2 === 0) {
            combo = Math.min(4, combo + 1);
          }
          bestCombo = Math.max(bestCombo, combo);
          comboTimer = cfg.comboDecaySec;

          const points = burstCount * 25 * combo + (burstCount >= 3 ? 35 : 0);
          score += points;
          circulationWarmth = Math.min(100, circulationWarmth + 6 + burstCount * 2.4);
          peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

          const hpGain = bloomCycles % 2 === 1 ? healHero(2) : healHero(1);
          emitRipple(palmX, palmY, 0.24, 158);
          emitFloater(palmX, palmY - 0.05, `+${points}`, 'emerald');
          events.push({ type: 'bloom', count: burstCount, combo, points, hpHealed: hpGain });
        }
      }

      // If fist releases without blooming, gently release orbiting fireflies back to slow drift
      if (!isFist && !isBloom && orbitingThisHand > 0) {
        for (let i = 0; i < fireflies.length; i += 1) {
          const f = fireflies[i];
          if (f.active && f.state === 'orbiting' && f.orbitHandIdx === hIdx) {
            f.state = 'drifting';
            f.orbitHandIdx = -1;
            f.vx = (rand() - 0.5) * 0.05;
            f.vy = (rand() - 0.5) * 0.04;
          }
        }
      }

      // C. THUMB-TO-FINGER PINCH: catch drifting Amber Lanterns for high combo & Sparks
      const pinchX = h.thumbTip && h.indexTip ? (h.thumbTip.x + h.indexTip.x) * 0.5 : palmX;
      const pinchY = h.thumbTip && h.indexTip ? (h.thumbTip.y + h.indexTip.y) * 0.5 : palmY;
      if (isPinch && mem.pinchCooldown <= 0 && calmCooldown <= 0) {
        let nearest = null;
        let nearestDist = cfg.pinchRadius;
        for (let i = 0; i < lanterns.length; i += 1) {
          const l = lanterns[i];
          if (!l.active) continue;
          const d = Math.min(
            Math.hypot(l.x - pinchX, l.y - pinchY),
            Math.hypot(l.x - palmX, l.y - palmY)
          );
          if (d <= nearestDist) {
            nearest = l;
            nearestDist = d;
          }
        }
        // In simulated mode with keyboard [P], allow forgiving pinch of the closest lantern on screen
        if (!nearest && lastInputMode === 'simulated' && !mem.wasPinch) {
          let simBest = null;
          let simBestDist = 0.42;
          for (let i = 0; i < lanterns.length; i += 1) {
            const l = lanterns[i];
            if (!l.active) continue;
            const d = Math.hypot(l.x - palmX, l.y - palmY);
            if (d <= simBestDist) {
              simBest = l;
              simBestDist = d;
            }
          }
          nearest = simBest;
        }

        if (nearest) {
          mem.pinchCooldown = 0.55;
          nearest.active = false;
          lanternsPinched += 1;
          combo = Math.min(4, combo + 1);
          bestCombo = Math.max(bestCombo, combo);
          comboTimer = cfg.comboDecaySec;

          const points = 120 * combo;
          score += points;
          circulationWarmth = Math.min(100, circulationWarmth + 11);
          peakWarmthPct = Math.max(peakWarmthPct, Math.round(circulationWarmth));

          const hpGain = healHero(3);
          emitPetals(nearest.x, nearest.y, 14, 42);
          emitRipple(nearest.x, nearest.y, 0.28, 42);
          emitFloater(nearest.x, nearest.y - 0.04, `+${points} · x${combo}`, 'amber');
          events.push({ type: 'pinch', combo, points, hpHealed: hpGain });
        }
      }

      // D. GENTLE WRIST WAVE: sweep directional wind ribbons & herd fireflies across the pond
      if (tiltMag >= cfg.waveThreshold && calmCooldown <= 0) {
        const dir = h.tilt > 0 ? 1 : -1;
        windForceX = clamp(windForceX + dir * tiltMag * dt * 2.4, -0.75, 0.75);
        circulationWarmth = Math.min(100, circulationWarmth + dt * 4.5);
        if (mem.waveCooldown <= 0) {
          mem.waveCooldown = 0.85;
          wavesCount += 1;
          emitRibbon(dir);
          emitRibbon(dir);
          events.push({ type: 'wave', dir });
          // Gentle wave occasionally coaxes a fresh Amber Lantern into view
          const activeLanternCount = lanterns.filter((l) => l.active).length;
          if (activeLanternCount < 2 && rand() < 0.45) {
            spawnLantern();
          }
        }
      }

      mem.wasFist = isFist;
      mem.wasPinch = isPinch;
      totalOrbiting += orbitingThisHand;
    }

    // Gentle anti-jerkiness cue (never harsh, never game over)
    if (anyJerky && calmCooldown <= 0) {
      jerkyEvents += 1;
      calmCooldown = 1.25;
      events.push({ type: 'jerky' });
    }

    // 2. Update active fireflies (gentle drift, wind herding, or palm vortex orbit)
    let activeFireflyCount = 0;
    for (let i = 0; i < fireflies.length; i += 1) {
      const f = fireflies[i];
      if (!f.active) continue;
      activeFireflyCount += 1;
      f.phase += dt * 2.6;

      if (f.state === 'orbiting' && handsBySlot[f.orbitHandIdx]) {
        const host = handsBySlot[f.orbitHandIdx];
        f.orbitAngle += dt * 3.4;
        const targetX = host.palmX + Math.cos(f.orbitAngle) * f.orbitRadius;
        const targetY = host.palmY + Math.sin(f.orbitAngle) * f.orbitRadius;
        f.x += (targetX - f.x) * Math.min(1, dt * 10);
        f.y += (targetY - f.y) * Math.min(1, dt * 10);
        f.glow = 1.0;
      } else {
        f.state = 'drifting';
        f.orbitHandIdx = -1;
        // Soft sinusoidal float + wind herding + subtle attraction toward center playfield
        const centerPullX = (0.5 - f.x) * 0.08;
        const centerPullY = (0.48 - f.y) * 0.07;
        f.vx += (Math.cos(f.phase * 0.7) * 0.04 + windForceX * 0.55 + centerPullX) * dt;
        f.vy += (Math.sin(f.phase * 0.9) * 0.035 + centerPullY) * dt;
        f.vx *= Math.pow(0.45, dt);
        f.vy *= Math.pow(0.45, dt);
        f.x = clamp(f.x + f.vx * dt, 0.05, 0.95);
        f.y = clamp(f.y + f.vy * dt, 0.12, 0.88);
        f.glow = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(f.phase * 1.4));
      }
    }

    // Keep pond serenely populated with fireflies
    fireflySpawnTimer -= dt;
    if (fireflySpawnTimer <= 0 && activeFireflyCount < 16) {
      spawnFirefly(true);
      fireflySpawnTimer = activeFireflyCount < 9 ? 0.35 : 0.85;
    }

    // 3. Update drifting Amber Lanterns
    let activeLanternCount = 0;
    for (let i = 0; i < lanterns.length; i += 1) {
      const l = lanterns[i];
      if (!l.active) continue;
      activeLanternCount += 1;
      l.phase += dt * 2.0;
      l.ttl -= dt;
      if (l.ttl <= 0) {
        l.active = false;
        continue;
      }
      l.x = clamp(l.x + (l.vx + windForceX * 0.25) * dt, 0.12, 0.88);
      l.y = clamp(l.y + (l.vy + Math.sin(l.phase) * 0.014) * dt, 0.18, 0.76);
      if (l.x <= 0.13 || l.x >= 0.87) l.vx *= -1;
      if (l.y <= 0.19 || l.y >= 0.75) l.vy *= -1;

      // Highlight lantern when a player's pinch hand is close
      let nearFactor = 0;
      for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
        const d = Math.hypot(l.x - hands[hIdx].palmX, l.y - hands[hIdx].palmY);
        nearFactor = Math.max(nearFactor, clamp(1 - d / (cfg.pinchRadius * 1.45), 0, 1));
      }
      l.highlight = nearFactor;
    }

    lanternSpawnTimer -= dt;
    if (lanternSpawnTimer <= 0 && activeLanternCount < 2) {
      spawnLantern();
      lanternSpawnTimer = 5.4;
    }

    // 4. Update pooled petals, breeze ribbons, water ripples, and floating score wisps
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
      p.vx *= Math.pow(0.18, dt);
      p.vy *= Math.pow(0.18, dt);
    }

    for (let i = 0; i < ribbons.length; i += 1) {
      const r = ribbons[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      r.x += r.vx * dt;
      r.y += r.vy * dt;
    }

    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = 0.015 + (r.maxRadius - 0.015) * progress;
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
      snapshot: getHudSnapshot(hands.length, totalOrbiting),
    };
  }

  function getActiveCueKey(handsCount = 0, orbitingCount = 0) {
    if (calmCooldown > 0) return 'gameroom.cue.slowDown';
    if (handsCount === 0 && lastInputMode === 'camera') return 'gameroom.cue.raiseHands';
    if (orbitingCount > 0) return 'gameroom.cue.bloomNow';
    const hasLantern = lanterns.some((l) => l.active);
    if (hasLantern && bloomCycles > 0 && lanternsPinched < Math.ceil(bloomCycles / 2)) {
      return 'gameroom.cue.pinchLantern';
    }
    if (bloomCycles === 0) return 'gameroom.cue.gatherFist';
    return 'gameroom.cue.flowGuide';
  }

  function getHudSnapshot(handsDetected = 0, orbitingCount = 0) {
    return {
      score,
      combo,
      bestCombo,
      circulationWarmth: Math.round(circulationWarmth),
      peakWarmthPct,
      remainingSec: Math.ceil(remainingSec),
      elapsedSec: Math.floor(elapsedSec),
      liveHeroHp,
      firefliesBloomed,
      lanternsPinched,
      wavesCount,
      bloomCycles,
      orbitingCount,
      handsDetected,
      finished,
      activeCueKey: getActiveCueKey(handsDetected, orbitingCount),
      warningCueKey: calmCooldown > 0 ? 'gameroom.cue.slowDown' : '',
    };
  }

  /**
   * Build a Firestore-compliant Physio Hack session summary (saved once on round completion).
   */
  function buildSessionSummary(weightKg = 70) {
    const safeElapsed = Math.max(1, Math.round(elapsedSec));
    const formAccuracy = smoothSamples > 0
      ? clamp(Math.round(smoothSum / smoothSamples), 60, 100)
      : 92;
    const symmetryIndex = symmetrySamples > 0
      ? clamp(Math.round(symmetrySum / symmetrySamples), 55, 100)
      : 94;
    const holdStabilityVariance = clamp(Math.round((100 - formAccuracy) * 0.45), 3, 28);
    const estimatedCalories = calculateEstimatedCalories(cfg.metValue, weightKg, safeElapsed);

    // Clamp exercisesCompleted to 0..50 per Firestore isValidPhysioSession rule
    const exercisesCompleted = clamp(bloomCycles + lanternsPinched, 0, 50);

    // Generous restorative rewards scaled by engagement & circulation flow
    const baseXp = Math.round(28 + bloomCycles * 4 + lanternsPinched * 9 + Math.min(30, safeElapsed * 0.35));
    const xpEarned = clamp(baseXp, 15, 160);
    const baseCoins = Math.round(12 + lanternsPinched * 4 + Math.floor(firefliesBloomed / 3) + Math.floor(peakWarmthPct / 15));
    const coinsEarned = clamp(baseCoins, 8, 70);

    // Guarantee gentle Hero HP recovery (+6..+18) for completing a circulation flow
    const computedHpHeal = clamp(
      Math.max(totalHpHealed, 6 + Math.min(8, bloomCycles) + lanternsPinched * 2),
      6,
      18
    );
    const finalHp = Math.min(100, safeStartHp + computedHpHeal);

    return {
      gameId: 'firefly-catch-bloom',
      protocolId: 'firefly-catch-bloom',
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
      // Firefly mastery & Hero HP display metrics
      score,
      bestCombo,
      firefliesBloomed,
      lanternsPinched,
      wavesCount,
      bloomCycles,
      peakWarmthPct,
      startHeroHp: safeStartHp,
      endHeroHp: finalHp,
      hpHealed: Math.max(0, finalHp - safeStartHp),
    };
  }

  return {
    step,
    getHudSnapshot,
    buildSessionSummary,
    spawnLantern,
    getRenderState: () => ({
      fireflies,
      lanterns,
      petals,
      ribbons,
      ripples,
      floaters,
      circulationWarmth,
      combo,
      calmCooldown,
      windForceX,
      elapsedSec,
    }),
  };
}
