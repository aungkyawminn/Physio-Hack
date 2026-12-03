/**
 * Physio Hack — Zen Paddle Rally (Multiplayer Hand Ping Pong) Pure-JS Simulation Engine
 * 100% decoupled from Vue/DOM so Solo Bot, Local 2-Player, and Online Room sync are
 * deterministically unit-testable.
 *
 * Clinical Circulation & Wrist-Flow Loop:
 *  - Open-Palm Vertical Glide -> steers paddle up/down through serene shoulder/elbow/wrist elevation.
 *  - Gentle Wrist Tilt -> imparts curved bamboo topspin/backspin arcs across the pond court.
 *  - Wide Finger Bloom (Zen Shield) -> opens finger extensors & widens paddle aura for forgiving catches.
 *  - Soft-Fist Cushion / Calm Serve -> gently launches a resting serve or absorbs fast return energy.
 *  - Anti-Jerkiness Guard -> rewards smooth, rhythmic rallies over frantic wrist snaps.
 */
import { calculateEstimatedCalories } from './physioEngine.js';

export const PING_PONG_DEFAULTS = {
  durationSec: 90,
  metValue: 1.9,
  leftPaddleX: 0.095,
  rightPaddleX: 0.905,
  courtTop: 0.14,
  courtBottom: 0.86,
  paddleHalfHeight: 0.092,
  shieldBonusHalfHeight: 0.048,
  ballRadius: 0.017,
  baseBallSpeed: 0.42,
  maxBallSpeed: 0.68,
  serveDelaySec: 0.85,
  bloomSpreadThreshold: 0.54,
  fistCurlThreshold: 0.58,
  jerkPalmVelocityThreshold: 2.55,
  maxTrailPoints: 18,
  maxRipples: 24,
  maxPetals: 56,
  maxFloaters: 16,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createRng(seed = 4049) {
  let s = (Number(seed) || 4049) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createPingPongEngine({
  durationSec = PING_PONG_DEFAULTS.durationSec,
  startingHp = 60,
  mode = 'solo', // 'solo' | 'local2p' | 'online-host' | 'online-guest'
  seed = Date.now(),
  config = null,
} = {}) {
  const cfg = { ...PING_PONG_DEFAULTS, ...(config || {}) };
  const rand = createRng(seed);
  const safeDuration = Math.max(15, Math.min(600, Number(durationSec) || PING_PONG_DEFAULTS.durationSec));
  const safeStartHp = clamp(Math.round(Number(startingHp) ?? 60), 0, 100);
  let activeMode = ['solo', 'local2p', 'online-host', 'online-guest'].includes(mode) ? mode : 'solo';

  // Left (Player 1 / Host) and Right (Bot / Player 2 / Online Guest) paddles
  const leftPaddle = {
    x: cfg.leftPaddleX,
    y: 0.5,
    targetY: 0.5,
    vy: 0,
    tilt: 0,
    aura: 0,
    fistCushion: 0,
    hitFlash: 0,
  };

  const rightPaddle = {
    x: cfg.rightPaddleX,
    y: 0.5,
    targetY: 0.5,
    vy: 0,
    tilt: 0,
    aura: 0,
    fistCushion: 0,
    hitFlash: 0,
  };

  // Calm rhythmic ball
  const ball = {
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    spin: 0, // -1..1 curved Magnus drift
    speed: cfg.baseBallSpeed,
    serving: true,
    serveDir: 1, // +1 toward right, -1 toward left
    serveTimer: 0.55,
    lastHitBy: null, // 'left' | 'right'
  };

  // Remote network target caches for online play
  const remoteGuestInput = {
    y: 0.5,
    tilt: 0,
    bloom: false,
    fist: false,
    hasSignal: false,
  };

  const remoteHostState = {
    received: false,
    ballX: 0.5,
    ballY: 0.5,
    ballVx: 0,
    ballVy: 0,
    ballSpin: 0,
    serving: true,
    leftY: 0.5,
    leftTilt: 0,
    leftAura: 0,
    rightY: 0.5,
    score: 0,
    playerScore: 0,
    opponentScore: 0,
    rallyStreak: 0,
    bestRally: 1,
    ralliesCount: 0,
    remainingSec: safeDuration,
  };

  // Pre-allocated visual pools (zero GC inside RAF)
  const trail = Array.from({ length: cfg.maxTrailPoints }, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    life: 0,
    maxLife: 0.34,
    spin: 0,
  }));

  const ripples = Array.from({ length: cfg.maxRipples }, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    radius: 0.014,
    maxRadius: 0.16,
    life: 0,
    maxLife: 0.72,
    hue: 162,
  }));

  const petals = Array.from({ length: cfg.maxPetals }, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.75,
    size: 4.2,
    hue: 24,
  }));

  const floaters = Array.from({ length: cfg.maxFloaters }, () => ({
    active: false,
    x: 0.5,
    y: 0.5,
    vy: -0.06,
    life: 0,
    maxLife: 1.0,
    text: '',
    tone: 'emerald',
  }));

  const handMemory = [
    { hasPrev: false, prevX: 0.3, prevY: 0.5, smoothVel: 0 },
    { hasPrev: false, prevX: 0.7, prevY: 0.5, smoothVel: 0 },
  ];

  let trailCursor = 0;
  let trailEmitTimer = 0;
  let rippleCursor = 0;
  let petalCursor = 0;
  let floaterCursor = 0;

  let elapsedSec = 0;
  let remainingSec = safeDuration;
  let finished = false;
  let score = 0;
  let playerScore = 0; // Left side points
  let opponentScore = 0; // Right side points
  let rallyStreak = 0;
  let bestRally = 1;
  let ralliesCount = 0;
  let spinReturns = 0;
  let shieldCatches = 0;
  let circulationWarmth = 20;
  let peakWarmthPct = 20;
  let liveHeroHp = safeStartHp;
  let hpHealedAccum = 0;
  let hpRewardBudget = 0;
  let calmCooldown = 0;
  let jerkyEvents = 0;
  let symmetrySamples = 0;
  let symmetrySum = 0;
  let smoothSamples = 0;
  let smoothSum = 0;
  let handsDetected = 0;
  let lastInputMode = 'camera';
  let botAimOffset = 0;
  let botOffsetTimer = 1.6;
  let hitstopTimer = 0;

  // Simulated dual-player keyboard state (passed optionally by stage)
  const simState = {
    leftUp: false,
    leftDown: false,
    rightUp: false,
    rightDown: false,
    spinLeft: false,
    spinRight: false,
    bloom: false,
    fist: false,
    pointerY: null,
  };

  function emitRipple(x, y, maxRadius = 0.14, hue = 162) {
    const r = ripples[rippleCursor];
    rippleCursor = (rippleCursor + 1) % ripples.length;
    r.active = true;
    r.x = x;
    r.y = y;
    r.radius = 0.012;
    r.maxRadius = maxRadius;
    r.life = 0;
    r.maxLife = 0.68;
    r.hue = hue;
  }

  function emitPetals(x, y, count = 8, hue = 22) {
    for (let i = 0; i < count; i += 1) {
      const p = petals[petalCursor];
      petalCursor = (petalCursor + 1) % petals.length;
      const angle = rand() * Math.PI * 2;
      const spd = 0.06 + rand() * 0.16;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd;
      p.life = 0;
      p.maxLife = 0.5 + rand() * 0.35;
      p.size = 3.2 + rand() * 3.0;
      p.hue = hue + (rand() - 0.5) * 18;
    }
  }

  function emitFloater(x, y, text, tone = 'emerald') {
    const f = floaters[floaterCursor];
    floaterCursor = (floaterCursor + 1) % floaters.length;
    f.active = true;
    f.x = clamp(x, 0.14, 0.86);
    f.y = clamp(y, 0.18, 0.82);
    f.vy = -0.065;
    f.life = 0;
    f.maxLife = 1.05;
    f.text = text;
    f.tone = tone;
  }

  function emitTrailPoint(x, y, spin) {
    const t = trail[trailCursor];
    trailCursor = (trailCursor + 1) % trail.length;
    t.active = true;
    t.x = x;
    t.y = y;
    t.life = 0;
    t.maxLife = 0.32;
    t.spin = spin;
  }

  function grantHeroHeal(amount) {
    const safeAmt = Math.max(0, amount);
    hpRewardBudget += safeAmt;
    let healedNow = 0;
    while (hpRewardBudget >= 1 && liveHeroHp < 100) {
      hpRewardBudget -= 1;
      liveHeroHp += 1;
      hpHealedAccum += 1;
      healedNow += 1;
    }
    return healedNow;
  }

  function resetBallForServe(nextDir = 1) {
    ball.x = 0.5;
    ball.y = 0.5;
    ball.vx = 0;
    ball.vy = 0;
    ball.spin = 0;
    ball.speed = cfg.baseBallSpeed;
    ball.serving = true;
    ball.serveDir = nextDir >= 0 ? 1 : -1;
    ball.serveTimer = cfg.serveDelaySec;
    ball.lastHitBy = null;
    rallyStreak = 0;
  }

  function launchServe() {
    const angle = (rand() - 0.5) * 0.42; // calm gentle serve angle
    ball.speed = cfg.baseBallSpeed;
    ball.vx = Math.cos(angle) * ball.speed * ball.serveDir;
    ball.vy = Math.sin(angle) * ball.speed;
    ball.spin = 0;
    ball.serving = false;
    ball.serveTimer = 0;
    emitRipple(0.5, 0.5, 0.14, 38);
  }

  function setMode(nextMode) {
    if (['solo', 'local2p', 'online-host', 'online-guest'].includes(nextMode)) {
      activeMode = nextMode;
    }
  }

  function setSimulatedControls(partial = {}) {
    if ('leftUp' in partial) simState.leftUp = Boolean(partial.leftUp);
    if ('leftDown' in partial) simState.leftDown = Boolean(partial.leftDown);
    if ('rightUp' in partial) simState.rightUp = Boolean(partial.rightUp);
    if ('rightDown' in partial) simState.rightDown = Boolean(partial.rightDown);
    if ('spinLeft' in partial) simState.spinLeft = Boolean(partial.spinLeft);
    if ('spinRight' in partial) simState.spinRight = Boolean(partial.spinRight);
    if ('bloom' in partial) simState.bloom = Boolean(partial.bloom);
    if ('fist' in partial) simState.fist = Boolean(partial.fist);
    if ('pointerY' in partial) {
      simState.pointerY = typeof partial.pointerY === 'number' ? clamp(partial.pointerY, cfg.courtTop, cfg.courtBottom) : null;
    }
  }

  function applyRemoteGuestInput(input) {
    if (!input || typeof input !== 'object') return;
    if (Number.isFinite(Number(input.y))) {
      remoteGuestInput.y = clamp(Number(input.y), cfg.courtTop + 0.04, cfg.courtBottom - 0.04);
    }
    if (Number.isFinite(Number(input.tilt))) {
      remoteGuestInput.tilt = clamp(Number(input.tilt), -1, 1);
    }
    remoteGuestInput.bloom = Boolean(input.bloom);
    remoteGuestInput.fist = Boolean(input.fist);
    remoteGuestInput.hasSignal = true;
  }

  function applyRemoteHostState(snap) {
    if (!snap || typeof snap !== 'object') return;
    remoteHostState.received = true;
    if (Number.isFinite(Number(snap.bx))) remoteHostState.ballX = clamp(Number(snap.bx), 0, 1);
    if (Number.isFinite(Number(snap.by))) remoteHostState.ballY = clamp(Number(snap.by), 0, 1);
    if (Number.isFinite(Number(snap.bvx))) remoteHostState.ballVx = Number(snap.bvx);
    if (Number.isFinite(Number(snap.bvy))) remoteHostState.ballVy = Number(snap.bvy);
    if (Number.isFinite(Number(snap.bsp))) remoteHostState.ballSpin = clamp(Number(snap.bsp), -1, 1);
    remoteHostState.serving = Boolean(snap.srv);
    if (Number.isFinite(Number(snap.ly))) remoteHostState.leftY = clamp(Number(snap.ly), cfg.courtTop, cfg.courtBottom);
    if (Number.isFinite(Number(snap.lt))) remoteHostState.leftTilt = clamp(Number(snap.lt), -1, 1);
    if (Number.isFinite(Number(snap.la))) remoteHostState.leftAura = clamp(Number(snap.la), 0, 1);
    if (Number.isFinite(Number(snap.ry))) remoteHostState.rightY = clamp(Number(snap.ry), cfg.courtTop, cfg.courtBottom);
    if (Number.isFinite(Number(snap.sc))) remoteHostState.score = Math.max(0, Math.round(Number(snap.sc)));
    if (Number.isFinite(Number(snap.ps))) remoteHostState.playerScore = Math.max(0, Math.round(Number(snap.ps)));
    if (Number.isFinite(Number(snap.os))) remoteHostState.opponentScore = Math.max(0, Math.round(Number(snap.os)));
    if (Number.isFinite(Number(snap.rs))) remoteHostState.rallyStreak = Math.max(0, Math.round(Number(snap.rs)));
    if (Number.isFinite(Number(snap.br))) remoteHostState.bestRally = Math.max(1, Math.round(Number(snap.br)));
    if (Number.isFinite(Number(snap.rc))) remoteHostState.ralliesCount = Math.max(0, Math.round(Number(snap.rc)));
    if (Number.isFinite(Number(snap.rem))) remoteHostState.remainingSec = clamp(Number(snap.rem), 0, safeDuration);
  }

  function exportNetworkState() {
    return {
      bx: Math.round(ball.x * 1000) / 1000,
      by: Math.round(ball.y * 1000) / 1000,
      bvx: Math.round(ball.vx * 1000) / 1000,
      bvy: Math.round(ball.vy * 1000) / 1000,
      bsp: Math.round(ball.spin * 100) / 100,
      srv: ball.serving ? 1 : 0,
      ly: Math.round(leftPaddle.y * 1000) / 1000,
      lt: Math.round(leftPaddle.tilt * 100) / 100,
      la: Math.round(leftPaddle.aura * 100) / 100,
      ry: Math.round(rightPaddle.y * 1000) / 1000,
      sc: Math.round(score),
      ps: playerScore,
      os: opponentScore,
      rs: rallyStreak,
      br: bestRally,
      rc: ralliesCount,
      rem: Math.round(remainingSec * 10) / 10,
    };
  }

  function getLocalGuestInputSnapshot() {
    return {
      y: Math.round(rightPaddle.targetY * 1000) / 1000,
      tilt: Math.round(rightPaddle.tilt * 100) / 100,
      bloom: rightPaddle.aura > 0.45,
      fist: rightPaddle.fistCushion > 0.45,
    };
  }

  function pickCueKey() {
    if (calmCooldown > 0) return 'gameroom.cue.slowDown';
    if (lastInputMode === 'camera' && handsDetected === 0) return 'gameroom.cue.raiseHands';
    if (activeMode === 'local2p') return 'gameroom.cue.ppLocal2p';
    if (activeMode === 'online-host' || activeMode === 'online-guest') return 'gameroom.cue.ppOnline';
    if (rallyStreak >= 4) return 'gameroom.cue.ppFlow';
    if (ball.serving) return 'gameroom.cue.ppServe';
    return 'gameroom.cue.ppGlide';
  }

  function getHudSnapshot(overrideHandsCount = null) {
    const comboDisplay = Math.max(1, Math.min(8, 1 + Math.floor(rallyStreak / 2)));
    const bestComboDisplay = Math.max(1, Math.min(8, 1 + Math.floor(bestRally / 2)));
    return {
      score: Math.round(score),
      combo: comboDisplay,
      bestCombo: bestComboDisplay,
      circulationWarmth: Math.round(circulationWarmth),
      remainingSec: Math.ceil(remainingSec),
      liveHeroHp: Math.round(liveHeroHp),
      ralliesCount,
      rallyStreak,
      bestRally,
      playerScore,
      opponentScore,
      spinReturns,
      shieldCatches,
      primaryStatCount: ralliesCount,
      secondaryStatCount: playerScore,
      handsDetected: overrideHandsCount ?? handsDetected,
      activeCueKey: pickCueKey(),
      warningCueKey: calmCooldown > 0 ? 'gameroom.cue.slowDown' : '',
    };
  }

  function resolvePaddleCollision(paddle, side, events) {
    const halfH = cfg.paddleHalfHeight + paddle.aura * cfg.shieldBonusHalfHeight;
    const withinY = Math.abs(ball.y - paddle.y) <= halfH + cfg.ballRadius;
    if (!withinY) return false;

    const hitLeft = side === 'left' && ball.vx < 0 && ball.x - cfg.ballRadius <= paddle.x + 0.015 && ball.x >= paddle.x - 0.035;
    const hitRight = side === 'right' && ball.vx > 0 && ball.x + cfg.ballRadius >= paddle.x - 0.015 && ball.x <= paddle.x + 0.035;
    if (!hitLeft && !hitRight) return false;

    const relOffset = clamp((ball.y - paddle.y) / Math.max(0.04, halfH), -1, 1);
    const usedShield = Math.abs(ball.y - paddle.y) > cfg.paddleHalfHeight * 0.92 && paddle.aura > 0.35;
    const cushioned = paddle.fistCushion > 0.4;

    // Gentle speed ramp keeps rallies meditative and wrist-safe
    const rallyScale = Math.min(cfg.maxBallSpeed, cfg.baseBallSpeed + rallyStreak * 0.016);
    const nextSpeed = cushioned ? Math.max(cfg.baseBallSpeed * 0.9, rallyScale * 0.86) : rallyScale;
    const bounceAngle = clamp(relOffset * 0.68 + paddle.tilt * 0.24, -0.82, 0.82);

    const outDir = side === 'left' ? 1 : -1;
    ball.speed = nextSpeed;
    ball.vx = Math.cos(bounceAngle) * nextSpeed * outDir;
    ball.vy = Math.sin(bounceAngle) * nextSpeed;
    ball.spin = clamp(paddle.tilt * 0.85 + clamp(paddle.vy * 0.3, -0.35, 0.35), -1, 1);
    ball.x = side === 'left' ? paddle.x + 0.018 + cfg.ballRadius : paddle.x - 0.018 - cfg.ballRadius;
    ball.lastHitBy = side;

    paddle.hitFlash = 1.0;
    hitstopTimer = 0.028;

    rallyStreak += 1;
    ralliesCount += 1;
    if (rallyStreak > bestRally) bestRally = rallyStreak;

    const spinApplied = Math.abs(ball.spin) >= 0.3;
    if (spinApplied) spinReturns += 1;
    if (usedShield) shieldCatches += 1;

    const rallyBonus = 30 + Math.min(90, rallyStreak * 10) + (spinApplied ? 20 : 0) + (usedShield ? 15 : 0);
    score += rallyBonus;
    circulationWarmth = Math.min(100, circulationWarmth + (spinApplied ? 4.8 : 3.4));
    if (circulationWarmth > peakWarmthPct) peakWarmthPct = circulationWarmth;

    const hpHealed = grantHeroHeal(rallyStreak % 2 === 0 ? 1 : 0.65);

    emitRipple(paddle.x, ball.y, usedShield ? 0.18 : 0.13, usedShield ? 42 : side === 'left' ? 162 : 18);
    emitPetals(paddle.x, ball.y, usedShield ? 11 : 7, side === 'left' ? 158 : 22);
    emitFloater(
      paddle.x + (side === 'left' ? 0.055 : -0.055),
      ball.y - 0.03,
      usedShield ? `Zen Shield +${rallyBonus}` : spinApplied ? `Spin +${rallyBonus}` : `Rally ${rallyStreak}`,
      usedShield ? 'amber' : 'emerald'
    );

    events.push({
      type: usedShield ? 'shield-bounce' : 'paddle-hit',
      side,
      spin: ball.spin,
      rallyStreak,
      hpHealed,
    });
    return true;
  }

  function extractHandForPaddle(h, paddle, dt, mem, isFreshHandFrame, velocityDt) {
    if (!h) {
      if (mem) {
        mem.hasPrev = false;
        mem.smoothVel = 0;
      }
      return { jerky: false, active: false };
    }

    const px = clamp(Number(h.palmX) || 0.5, 0.06, 0.94);
    const py = clamp(Number(h.palmY) || 0.5, cfg.courtTop, cfg.courtBottom);
    let jerky = false;

    if (mem && isFreshHandFrame) {
      const rawVel = mem.hasPrev ? Math.hypot(px - mem.prevX, py - mem.prevY) / velocityDt : 0;
      mem.smoothVel = mem.hasPrev ? mem.smoothVel * 0.4 + rawVel * 0.6 : 0;
      mem.hasPrev = true;
      mem.prevX = px;
      mem.prevY = py;
      if (mem.smoothVel > cfg.jerkPalmVelocityThreshold) {
        jerky = true;
      }
      smoothSamples += 1;
      smoothSum += jerky ? 52 : clamp(100 - Math.max(0, mem.smoothVel - 0.95) * 22, 74, 100);
    }

    // Remap comfortable vertical hand range [0.20..0.82] smoothly across the court
    const mappedY = clamp(
      cfg.courtTop + ((py - 0.2) / 0.62) * (cfg.courtBottom - cfg.courtTop),
      cfg.courtTop + cfg.paddleHalfHeight * 0.6,
      cfg.courtBottom - cfg.paddleHalfHeight * 0.6
    );
    paddle.targetY = mappedY;

    const targetTilt = clamp(Number(h.tilt) || 0, -1, 1);
    paddle.tilt += (targetTilt - paddle.tilt) * Math.min(1, dt * 9);

    const wantsShield = (h.spread || 0) >= cfg.bloomSpreadThreshold && (h.curl || 0) < 0.48;
    const wantsFist = (h.curl || 0) >= cfg.fistCurlThreshold;
    paddle.aura += ((wantsShield ? 1 : 0) - paddle.aura) * Math.min(1, dt * 8);
    paddle.fistCushion += ((wantsFist ? 1 : 0) - paddle.fistCushion) * Math.min(1, dt * 9);

    return { jerky, active: true, wantsFist };
  }

  function step(dtSec, handMetrics, inputMode = 'camera') {
    const dt = clamp(Number(dtSec) || 0.016, 0.001, 0.05);
    lastInputMode = inputMode === 'simulated' ? 'simulated' : 'camera';

    if (finished) {
      return { events: [], snapshot: getHudSnapshot() };
    }

    const events = [];
    elapsedSec += dt;

    // Guest client mirrors host timer when connected, else ticks locally
    if (activeMode === 'online-guest' && remoteHostState.received) {
      remainingSec = remoteHostState.remainingSec;
    } else {
      remainingSec = Math.max(0, safeDuration - elapsedSec);
    }

    if (remainingSec <= 0) {
      finished = true;
      events.push({ type: 'complete' });
    }

    if (calmCooldown > 0) calmCooldown = Math.max(0, calmCooldown - dt);
    circulationWarmth = Math.max(16, circulationWarmth - dt * 1.1);

    const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands.slice(0, 2) : [];
    handsDetected = hands.length;
    const isFreshHandFrame = handMetrics?.isFreshFrame !== false;
    const velocityDt = clamp(Number(handMetrics?.sampleDtSec) || dt, 0.016, 0.25);

    if (handMetrics && isFreshHandFrame && Number.isFinite(handMetrics.symmetryPct)) {
      symmetrySamples += 1;
      symmetrySum += handMetrics.symmetryPct;
    }

    let anyJerky = false;
    let serveGestureTriggered = false;

    // 1. Resolve player inputs for Solo, Local 2P, Online Host, and Online Guest
    if (lastInputMode === 'camera') {
      if (activeMode === 'local2p') {
        // Split mirrored webcam down the center: palmX < 0.5 controls Left Paddle, palmX >= 0.5 controls Right Paddle
        let leftHand = null;
        let rightHand = null;
        for (let i = 0; i < hands.length; i += 1) {
          const h = hands[i];
          if ((h.palmX ?? 0.5) < 0.5) {
            if (!leftHand || h.palmX < leftHand.palmX) leftHand = h;
          } else {
            if (!rightHand || h.palmX > rightHand.palmX) rightHand = h;
          }
        }
        const resL = extractHandForPaddle(leftHand, leftPaddle, dt, handMemory[0], isFreshHandFrame, velocityDt);
        const resR = extractHandForPaddle(rightHand, rightPaddle, dt, handMemory[1], isFreshHandFrame, velocityDt);
        if (resL.jerky || resR.jerky) anyJerky = true;
        if (resL.wantsFist || resR.wantsFist) serveGestureTriggered = true;
      } else if (activeMode === 'online-guest') {
        // Guest controls the RIGHT paddle with their hand
        const primaryHand = hands[0] || null;
        const resR = extractHandForPaddle(primaryHand, rightPaddle, dt, handMemory[0], isFreshHandFrame, velocityDt);
        if (resR.jerky) anyJerky = true;
        if (resR.wantsFist) serveGestureTriggered = true;
      } else {
        // Solo or Online Host controls the LEFT paddle with primary hand (or average of both hands)
        const primaryHand = hands[0] || null;
        const resL = extractHandForPaddle(primaryHand, leftPaddle, dt, handMemory[0], isFreshHandFrame, velocityDt);
        if (resL.jerky) anyJerky = true;
        if (resL.wantsFist) serveGestureTriggered = true;
      }
    } else {
      // Simulated Mode: keyboard + pointer vertical glide
      const moveSpeed = 0.72;
      const targetPaddle = activeMode === 'online-guest' ? rightPaddle : leftPaddle;

      if (simState.leftUp) targetPaddle.targetY -= moveSpeed * dt;
      if (simState.leftDown) targetPaddle.targetY += moveSpeed * dt;
      if (simState.pointerY !== null && !simState.leftUp && !simState.leftDown) {
        targetPaddle.targetY = simState.pointerY;
      }
      targetPaddle.targetY = clamp(
        targetPaddle.targetY,
        cfg.courtTop + cfg.paddleHalfHeight * 0.6,
        cfg.courtBottom - cfg.paddleHalfHeight * 0.6
      );

      const spinTarget = (simState.spinRight ? 0.85 : 0) - (simState.spinLeft ? 0.85 : 0);
      targetPaddle.tilt += (spinTarget - targetPaddle.tilt) * Math.min(1, dt * 10);
      targetPaddle.aura += ((simState.bloom ? 1 : 0) - targetPaddle.aura) * Math.min(1, dt * 8);
      targetPaddle.fistCushion += ((simState.fist ? 1 : 0) - targetPaddle.fistCushion) * Math.min(1, dt * 10);
      if (simState.fist) serveGestureTriggered = true;

      if (activeMode === 'local2p') {
        if (simState.rightUp) rightPaddle.targetY -= moveSpeed * dt;
        if (simState.rightDown) rightPaddle.targetY += moveSpeed * dt;
        rightPaddle.targetY = clamp(
          rightPaddle.targetY,
          cfg.courtTop + cfg.paddleHalfHeight * 0.6,
          cfg.courtBottom - cfg.paddleHalfHeight * 0.6
        );
      }

      if (simState.leftUp || simState.leftDown || simState.rightUp || simState.rightDown || simState.bloom) {
        circulationWarmth = Math.min(100, circulationWarmth + dt * 3.8);
        smoothSamples += 1;
        smoothSum += 95;
      }
    }

    if (anyJerky && calmCooldown <= 0) {
      jerkyEvents += 1;
      calmCooldown = 1.15;
      events.push({ type: 'jerky' });
    }

    // 2. Drive opponent paddle (Calm Bot AI in Solo, Remote Guest input in Online Host, Remote Host state in Online Guest)
    if (activeMode === 'solo') {
      botOffsetTimer -= dt;
      if (botOffsetTimer <= 0) {
        botOffsetTimer = 1.4 + rand() * 1.4;
        // Gentle imperfect offset so players can enjoyably win points with spin & angles
        botAimOffset = (rand() - 0.5) * 0.085;
      }
      const trackingY = ball.vx > 0 ? ball.y + botAimOffset : 0.5 + Math.sin(elapsedSec * 1.1) * 0.08;
      const botMaxSpeed = 0.36 + Math.min(0.16, rallyStreak * 0.012);
      const diff = clamp(trackingY, cfg.courtTop + 0.07, cfg.courtBottom - 0.07) - rightPaddle.y;
      rightPaddle.targetY = rightPaddle.y + clamp(diff, -botMaxSpeed * dt * 2.2, botMaxSpeed * dt * 2.2);
      rightPaddle.tilt += (clamp(diff * 2.5, -0.5, 0.5) - rightPaddle.tilt) * Math.min(1, dt * 5);
      rightPaddle.aura *= Math.max(0, 1 - dt * 4);
    } else if (activeMode === 'online-host' && remoteGuestInput.hasSignal) {
      rightPaddle.targetY = remoteGuestInput.y;
      rightPaddle.tilt += (remoteGuestInput.tilt - rightPaddle.tilt) * Math.min(1, dt * 10);
      rightPaddle.aura += ((remoteGuestInput.bloom ? 1 : 0) - rightPaddle.aura) * Math.min(1, dt * 8);
      rightPaddle.fistCushion += ((remoteGuestInput.fist ? 1 : 0) - rightPaddle.fistCushion) * Math.min(1, dt * 8);
    }

    // Smoothly interpolate paddles
    const prevLeftY = leftPaddle.y;
    const prevRightY = rightPaddle.y;
    const response = calmCooldown > 0 ? 5.0 : 10.5;
    leftPaddle.y += (leftPaddle.targetY - leftPaddle.y) * Math.min(1, dt * response);
    rightPaddle.y += (rightPaddle.targetY - rightPaddle.y) * Math.min(1, dt * response);
    leftPaddle.vy = (leftPaddle.y - prevLeftY) / dt;
    rightPaddle.vy = (rightPaddle.y - prevRightY) / dt;

    leftPaddle.hitFlash = Math.max(0, leftPaddle.hitFlash - dt * 3.8);
    rightPaddle.hitFlash = Math.max(0, rightPaddle.hitFlash - dt * 3.8);

    if (Math.abs(leftPaddle.vy) > 0.06 || Math.abs(rightPaddle.vy) > 0.06) {
      circulationWarmth = Math.min(100, circulationWarmth + dt * 3.2);
      if (circulationWarmth > peakWarmthPct) peakWarmthPct = circulationWarmth;
    }

    // 3. Ball Simulation (Authoritative on Solo, Local 2P, and Online Host; interpolated on Online Guest)
    if (activeMode === 'online-guest') {
      if (remoteHostState.received) {
        leftPaddle.y += (remoteHostState.leftY - leftPaddle.y) * Math.min(1, dt * 14);
        leftPaddle.tilt = remoteHostState.leftTilt;
        leftPaddle.aura = remoteHostState.leftAura;

        const prevRallies = ralliesCount;
        const prevP = playerScore;
        const prevO = opponentScore;
        ball.x += (remoteHostState.ballX - ball.x) * Math.min(1, dt * 18);
        ball.y += (remoteHostState.ballY - ball.y) * Math.min(1, dt * 18);
        ball.vx = remoteHostState.ballVx;
        ball.vy = remoteHostState.ballVy;
        ball.spin = remoteHostState.ballSpin;
        ball.serving = remoteHostState.serving;
        score = remoteHostState.score;
        playerScore = remoteHostState.playerScore;
        opponentScore = remoteHostState.opponentScore;
        rallyStreak = remoteHostState.rallyStreak;
        bestRally = remoteHostState.bestRally;
        ralliesCount = remoteHostState.ralliesCount;

        if (ralliesCount > prevRallies) {
          emitRipple(ball.x, ball.y, 0.14, 162);
          emitPetals(ball.x, ball.y, 7, 24);
          const hpHealed = grantHeroHeal(1);
          events.push({ type: 'paddle-hit', side: ball.x > 0.5 ? 'right' : 'left', spin: ball.spin, rallyStreak, hpHealed });
        }
        if (playerScore !== prevP || opponentScore !== prevO) {
          events.push({ type: 'point', scorer: opponentScore > prevO ? 'right' : 'left', isPlayerPoint: opponentScore > prevO });
        }
      }
    } else {
      // Authoritative physics step with brief calming hitstop on paddle contact
      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - dt);
      } else if (ball.serving) {
        ball.serveTimer -= dt;
        if (ball.serveTimer <= 0 || (serveGestureTriggered && ball.serveTimer < cfg.serveDelaySec * 0.65)) {
          launchServe();
          events.push({ type: 'serve' });
        }
      } else {
        // Apply smooth wrist-spin Magnus curve to vertical velocity
        ball.vy += ball.spin * 0.34 * dt;
        ball.spin *= Math.max(0, 1 - dt * 0.45);
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        // Top & bottom pond rail bounce
        if (ball.y - cfg.ballRadius <= cfg.courtTop) {
          ball.y = cfg.courtTop + cfg.ballRadius;
          ball.vy = Math.abs(ball.vy);
          emitRipple(ball.x, cfg.courtTop, 0.09, 185);
        } else if (ball.y + cfg.ballRadius >= cfg.courtBottom) {
          ball.y = cfg.courtBottom - cfg.ballRadius;
          ball.vy = -Math.abs(ball.vy);
          emitRipple(ball.x, cfg.courtBottom, 0.09, 185);
        }

        // Paddle collisions
        resolvePaddleCollision(leftPaddle, 'left', events);
        resolvePaddleCollision(rightPaddle, 'right', events);

        // Point resolution when ball glides past left/right edge
        if (ball.x < 0.025) {
          opponentScore += 1;
          score += 25; // Even missed balls gently credit circulation participation
          emitRipple(0.05, ball.y, 0.16, 18);
          emitFloater(0.24, ball.y, activeMode === 'solo' ? 'Calm Reset' : 'Right Point +1', 'amber');
          events.push({ type: 'point', scorer: 'right', isPlayerPoint: false });
          resetBallForServe(1);
        } else if (ball.x > 0.975) {
          playerScore += 1;
          score += 120;
          const hpHealed = grantHeroHeal(2);
          emitRipple(0.95, ball.y, 0.2, 152);
          emitPetals(0.92, ball.y, 14, 42);
          emitFloater(0.76, ball.y, 'Point +120', 'emerald');
          events.push({ type: 'point', scorer: 'left', isPlayerPoint: true, hpHealed });
          resetBallForServe(-1);
        }
      }
    }

    // 4. Advance ambient ball trail, ripples, petals & floating score cues
    if (!ball.serving) {
      trailEmitTimer -= dt;
      if (trailEmitTimer <= 0) {
        trailEmitTimer = 0.022;
        emitTrailPoint(ball.x, ball.y, ball.spin);
      }
    }

    for (let i = 0; i < trail.length; i += 1) {
      const t = trail[i];
      if (!t.active) continue;
      t.life += dt;
      if (t.life >= t.maxLife) t.active = false;
    }

    for (let i = 0; i < ripples.length; i += 1) {
      const r = ripples[i];
      if (!r.active) continue;
      r.life += dt;
      const p = r.life / r.maxLife;
      r.radius = 0.012 + (r.maxRadius - 0.012) * (1 - Math.pow(1 - Math.min(1, p), 2));
      if (r.life >= r.maxLife) r.active = false;
    }

    for (let i = 0; i < petals.length; i += 1) {
      const p = petals[i];
      if (!p.active) continue;
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      if (p.life >= p.maxLife) p.active = false;
    }

    for (let i = 0; i < floaters.length; i += 1) {
      const f = floaters[i];
      if (!f.active) continue;
      f.life += dt;
      f.y += f.vy * dt;
      if (f.life >= f.maxLife) f.active = false;
    }

    return {
      events,
      snapshot: getHudSnapshot(),
    };
  }

  function buildSessionSummary(weightKg = 70) {
    const duration = Math.max(5, Math.round(elapsedSec));
    const avgSmooth = smoothSamples > 0 ? smoothSum / smoothSamples : 92;
    const avgSym = symmetrySamples > 0 ? symmetrySum / symmetrySamples : 93;
    const formAccuracy = Math.round(clamp(avgSmooth - jerkyEvents * 3, 68, 99));
    const symmetryIndex = Math.round(clamp(avgSym, 72, 99));
    const holdStabilityVariance = Math.round(clamp(16 - formAccuracy * 0.1 + jerkyEvents * 1.4, 3, 25));

    const totalActions = ralliesCount + playerScore + shieldCatches;
    const exercisesCompleted = Math.min(50, Math.max(1, Math.round(totalActions / 2)));

    const estimatedCalories = calculateEstimatedCalories({
      metValue: cfg.metValue,
      weightKg: Number(weightKg) || 70,
      durationSec: duration,
    });

    const hpHealed = Math.max(6, Math.min(28, hpHealedAccum + Math.round(ralliesCount * 0.45) + 6));
    const xpEarned = Math.min(10000, Math.max(40, Math.round(45 + ralliesCount * 8 + playerScore * 18 + bestRally * 6)));
    const coinsEarned = Math.min(10000, Math.max(12, Math.round(12 + Math.floor(score / 75) + playerScore * 2)));
    const endHeroHp = Math.min(100, safeStartHp + hpHealed);
    const bestCombo = Math.max(1, Math.min(8, 1 + Math.floor(bestRally / 2)));

    return {
      protocolId: 'zen-paddle-rally',
      gameId: 'zen-paddle-rally',
      playMode: activeMode,
      durationSec: duration,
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
      score: Math.round(score),
      bestCombo,
      bestRally,
      ralliesCount,
      playerScore,
      opponentScore,
      pointsScored: playerScore,
      spinReturns,
      shieldCatches,
      peakWarmthPct: Math.round(peakWarmthPct),
      hpHealed,
      endHeroHp,
    };
  }

  function getRenderState() {
    return {
      mode: activeMode,
      courtTop: cfg.courtTop,
      courtBottom: cfg.courtBottom,
      paddleHalfHeight: cfg.paddleHalfHeight,
      shieldBonusHalfHeight: cfg.shieldBonusHalfHeight,
      ballRadius: cfg.ballRadius,
      leftPaddle,
      rightPaddle,
      ball,
      trail,
      ripples,
      petals,
      floaters,
      rallyStreak,
      bestRally,
      playerScore,
      opponentScore,
      circulationWarmth,
      elapsedSec,
      calmCooldown,
    };
  }

  return {
    step,
    setMode,
    setSimulatedControls,
    applyRemoteGuestInput,
    applyRemoteHostState,
    exportNetworkState,
    getLocalGuestInputSnapshot,
    getHudSnapshot,
    getRenderState,
    buildSessionSummary,
  };
}
