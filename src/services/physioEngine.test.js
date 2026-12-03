import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_BREAK_GOAL,
  HP_FLOOR,
  HP_HEAL_PER_REP,
  HP_HEAL_STANDING_BONUS,
  calculateEstimatedCalories,
  calculateLevelFromXp,
  getReadinessStatus,
  updateReadinessScore,
  calculateCurrentHeroHp,
  computeDailyProgress,
  healSessionHeroHp,
  PROTOCOLS,
  extractUpperBodyMetrics,
  extractHandMetrics,
  buildNeutralBaseline,
  getBreathPhase,
  evaluateVelocityControl,
  createPhysioSessionEvaluator,
  stepPhysioSession,
  buildSessionSummary,
} from './physioEngine.js';

function makeLandmarks({
  leftShoulderY = 0.56,
  rightShoulderY = 0.56,
  shoulderHalfW = 0.14,
  noseY = 0.36,
  noseX = 0.5,
  noseZ = -0.05,
  elbowSpreadFactor = 1.15,
  leftShoulderZ = 0,
  rightShoulderZ = 0,
} = {}) {
  const arr = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  arr[0] = { x: noseX, y: noseY, z: noseZ, visibility: 0.99 };
  arr[7] = { x: noseX - 0.05, y: noseY, z: 0, visibility: 0.98 };
  arr[8] = { x: noseX + 0.05, y: noseY, z: 0, visibility: 0.98 };
  arr[11] = { x: 0.5 - shoulderHalfW, y: leftShoulderY, z: leftShoulderZ, visibility: 0.99 };
  arr[12] = { x: 0.5 + shoulderHalfW, y: rightShoulderY, z: rightShoulderZ, visibility: 0.99 };
  const elbowHalf = shoulderHalfW * elbowSpreadFactor;
  arr[13] = { x: 0.5 - elbowHalf, y: leftShoulderY + 0.18, z: 0, visibility: 0.98 };
  arr[14] = { x: 0.5 + elbowHalf, y: rightShoulderY + 0.18, z: 0, visibility: 0.98 };
  arr[15] = { x: 0.5 - elbowHalf * 0.95, y: leftShoulderY + 0.04, z: 0, visibility: 0.97 };
  arr[16] = { x: 0.5 + elbowHalf * 0.95, y: rightShoulderY + 0.04, z: 0, visibility: 0.97 };
  return arr;
}

test('MET calorie formula computes transparent estimated movement burn', () => {
  // 2.0 MET * 70 kg * (180s / 3600) = 7.0 kcal
  assert.equal(calculateEstimatedCalories(2.0, 70, 180), 7.0);
  // 2.4 MET * 80 kg * (300s / 3600) = 16.0 kcal
  assert.equal(calculateEstimatedCalories(2.4, 80, 300), 16.0);
  assert.equal(calculateEstimatedCalories(2.0, 70, 0), 0);
});

test('XP level curve increments smoothly', () => {
  const lvl1 = calculateLevelFromXp(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.progressPct, 0);

  const lvl2 = calculateLevelFromXp(200);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.currentLevelXp, 0);

  const lvl3 = calculateLevelFromXp(475);
  assert.equal(lvl3.level, 3);
});

test('Readiness status thresholds and updates behave accurately', () => {
  assert.equal(getReadinessStatus(30).label, 'Stressed / Tense');
  assert.equal(getReadinessStatus(60).label, 'Recovering');
  assert.equal(getReadinessStatus(85).label, 'Balanced / Ready');

  const upgraded = updateReadinessScore(42, {
    formAccuracy: 92,
    symmetryIndex: 94,
    jerkyEvents: 0,
    standingResetCompleted: true,
  });
  assert.ok(upgraded > 65, `Expected readiness upgrade > 65, got ${upgraded}`);
});

test('4s inhale / 6s exhale parasympathetic breath pacing transitions accurately', () => {
  const inhaleMid = getBreathPhase(2.0);
  assert.equal(inhaleMid.phase, 'inhale');
  assert.ok(inhaleMid.progress > 0.45 && inhaleMid.progress < 0.55);

  const exhaleStart = getBreathPhase(4.5);
  assert.equal(exhaleStart.phase, 'exhale');

  const secondCycleInhale = getBreathPhase(11.0);
  assert.equal(secondCycleInhale.phase, 'inhale');
});

test('Velocity control rewards smooth motion and penalizes jerky flailing', () => {
  const neutral = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.56, rightShoulderY: 0.56 }));
  const gentleLift = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.555, rightShoulderY: 0.555 }));
  const smoothResult = evaluateVelocityControl(neutral, gentleLift, 0.05);
  assert.equal(smoothResult.isJerky, false);
  assert.ok(smoothResult.smoothnessScore >= 90);

  const franticJump = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.42, rightShoulderY: 0.42 }));
  const jerkyResult = evaluateVelocityControl(neutral, franticJump, 0.05);
  assert.equal(jerkyResult.isJerky, true);
  assert.ok(jerkyResult.smoothnessScore < 60);
});

test('Autogenic Shrug & Drop completes a full rep when shoulders rise, hold, and release below baseline', () => {
  const baseline = buildNeutralBaseline([extractUpperBodyMetrics(makeLandmarks())]);
  const session = createPhysioSessionEvaluator('daily-desk-relief', 180);

  // Smoothly raise shoulders over 2.0s to charge
  const lifted = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.51, rightShoulderY: 0.51 }));
  for (let i = 0; i < 45; i++) {
    stepPhysioSession(session, lifted, baseline, 0.04);
  }
  assert.equal(session.shrugPhase, 'holding');

  // Hold elevated for 1.6s
  for (let i = 0; i < 42; i++) {
    stepPhysioSession(session, lifted, baseline, 0.04);
  }
  assert.equal(session.shrugPhase, 'releasing');

  // Gently drop shoulders below baseline for 1.2s
  const dropped = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.58, rightShoulderY: 0.58 }));
  let repCompleted = false;
  for (let i = 0; i < 36; i++) {
    const res = stepPhysioSession(session, dropped, baseline, 0.04);
    if (res.events.some((e) => e.type === 'rep-complete')) {
      repCompleted = true;
    }
  }
  assert.equal(repCompleted, true);
  assert.equal(session.exercisesCompleted, 1);
  assert.ok(session.score >= 120);
});

test('Session summary compiles valid bounded metrics, standing bonus, and Hero HP delta', () => {
  const session = createPhysioSessionEvaluator('daily-desk-relief', 120, 55);
  session.elapsedSec = 120;
  session.score = 450;
  session.exercisesCompleted = 5;
  session.symmetrySum = 940;
  session.symmetrySamples = 10;
  session.smoothnessSum = 920;
  session.smoothnessSamples = 10;
  healSessionHeroHp(session, HP_HEAL_PER_REP * 3 + HP_HEAL_STANDING_BONUS);

  const summary = buildSessionSummary(session, {
    weightKg: 75,
    inputMode: 'simulated',
    standingResetCompleted: true,
  });

  assert.equal(summary.symmetryIndex, 94);
  assert.ok(summary.estimatedCalories > 0);
  assert.ok(summary.xpEarned > 100);
  assert.ok(summary.coinsEarned > 40);
  assert.equal(summary.standingResetCompleted, true);
  assert.equal(summary.hpBefore, 55);
  assert.ok(summary.hpAfter > 55 && summary.hpAfter <= 100);
  assert.equal(summary.hpHealed, summary.hpAfter - summary.hpBefore);
});

test('Hero HP drains realistically over sitting hours and respects grace window and floor', () => {
  const now = new Date('2026-11-24T16:00:00Z').getTime();

  // Within 1h grace window -> zero drain
  const fresh = calculateCurrentHeroHp(90, new Date(now - 30 * 60 * 1000).toISOString(), now);
  assert.equal(fresh.currentHp, 90);
  assert.equal(fresh.drainedHp, 0);

  // 5 hours after session -> 4 active workday hours * 3 HP/hr = 12 HP drained
  const afternoon = calculateCurrentHeroHp(90, new Date(now - 5 * 3600 * 1000).toISOString(), now);
  assert.equal(afternoon.drainedHp, 12);
  assert.equal(afternoon.currentHp, 78);

  // 24 hours after session -> 8 workday hrs (24 HP) + 15 overnight hrs (7.5 -> 8 HP) = 31-32 HP drained
  const nextDay = calculateCurrentHeroHp(86, new Date(now - 24 * 3600 * 1000).toISOString(), now);
  assert.ok(nextDay.currentHp >= 50 && nextDay.currentHp <= 58, `Expected ~55 HP, got ${nextDay.currentHp}`);

  // Very stale session respects HP_FLOOR (never hits 0)
  const stale = calculateCurrentHeroHp(80, new Date(now - 240 * 3600 * 1000).toISOString(), now);
  assert.equal(stale.currentHp, HP_FLOOR);
});

test('Daily break progress accurately counts local-day sessions toward 2/day goal', () => {
  const now = new Date(2026, 10, 24, 15, 0, 0).getTime();
  const yesterdayIso = new Date(2026, 10, 23, 15, 0, 0).toISOString();
  const todayMorningIso = new Date(2026, 10, 24, 10, 30, 0).toISOString();
  const todayAfternoonIso = new Date(2026, 10, 24, 14, 15, 0).toISOString();

  const noneToday = computeDailyProgress([{ completedAtIso: yesterdayIso }], now);
  assert.equal(noneToday.completedToday, 0);
  assert.equal(noneToday.dailyGoal, DAILY_BREAK_GOAL);
  assert.equal(noneToday.goalMet, false);

  const oneToday = computeDailyProgress(
    [{ completedAtIso: todayMorningIso }, { completedAtIso: yesterdayIso }],
    now
  );
  assert.equal(oneToday.completedToday, 1);
  assert.equal(oneToday.remainingToday, 1);
  assert.equal(oneToday.goalMet, false);

  const goalMet = computeDailyProgress(
    [
      { completedAtIso: todayAfternoonIso },
      { completedAtIso: todayMorningIso },
      { completedAtIso: yesterdayIso },
    ],
    now
  );
  assert.equal(goalMet.completedToday, 2);
  assert.equal(goalMet.remainingToday, 0);
  assert.equal(goalMet.goalMet, true);
});

test('Live Hero HP heals on completed rep and clamps at 100 HP', () => {
  const baseline = buildNeutralBaseline([extractUpperBodyMetrics(makeLandmarks())]);
  const session = createPhysioSessionEvaluator('daily-desk-relief', 180, 60);
  assert.equal(session.liveHp, 60);

  const lifted = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.51, rightShoulderY: 0.51 }));
  for (let i = 0; i < 45; i++) stepPhysioSession(session, lifted, baseline, 0.04);
  for (let i = 0; i < 42; i++) stepPhysioSession(session, lifted, baseline, 0.04);

  const dropped = extractUpperBodyMetrics(makeLandmarks({ leftShoulderY: 0.58, rightShoulderY: 0.58 }));
  let healEvent = null;
  for (let i = 0; i < 36; i++) {
    const res = stepPhysioSession(session, dropped, baseline, 0.04);
    const ev = res.events.find((e) => e.type === 'rep-complete');
    if (ev) healEvent = ev;
  }

  assert.ok(healEvent && healEvent.hpHeal === HP_HEAL_PER_REP);
  assert.equal(session.liveHp, 60 + HP_HEAL_PER_REP);

  // Clamp check
  healSessionHeroHp(session, 100);
  assert.equal(session.liveHp, 100);

  // Anti-farm check: immediate 5s exit with 0 reps heals 0 HP
  const quickExit = createPhysioSessionEvaluator('daily-desk-relief', 180, 55);
  quickExit.elapsedSec = 5;
  const quickSummary = buildSessionSummary(quickExit, { inputMode: 'simulated' });
  assert.equal(quickSummary.hpBefore, 55);
  assert.equal(quickSummary.hpAfter, 55);
  assert.equal(quickSummary.hpHealed, 0);
});

function makeHandLandmarks({ centerX = 0.35, centerY = 0.62, curl = 0, spread = 0.5, wristTilt = 0 } = {}) {
  const tiltRad = wristTilt * 0.55;
  const cosA = Math.cos(tiltRad);
  const sinA = Math.sin(tiltRad);
  const rot = (lx, ly) => ({
    x: centerX + lx * cosA - ly * sinA,
    y: centerY + lx * sinA + ly * cosA,
    z: 0,
  });
  const pts = new Array(21);
  const palmH = 0.145;
  pts[0] = rot(0, 0); // wrist
  const ext = Math.max(0.18, 1 - curl * 0.78 + spread * 0.12);
  // Thumb (1..4)
  pts[1] = rot(-0.036, -0.028);
  pts[2] = rot(-0.064, -0.062);
  pts[3] = rot((-0.085 - spread * 0.035) * (1 - curl * 0.4), -0.1 * (1 - curl * 0.4));
  pts[4] = rot((-0.105 - spread * 0.05) * (1 - curl * 0.45), -0.14 * (1 - curl * 0.45));

  const specs = [
    { base: 5, x: -0.044, splay: -0.045, len: 0.138 },
    { base: 9, x: -0.014, splay: -0.012, len: 0.154 },
    { base: 13, x: 0.015, splay: 0.016, len: 0.142 },
    { base: 17, x: 0.044, splay: 0.048, len: 0.115 },
  ];
  specs.forEach((f) => {
    const fanOff = f.splay * (0.35 + spread * 1.45) * (1 - curl * 0.8);
    pts[f.base] = rot(f.x, -palmH);
    pts[f.base + 1] = rot(f.x + fanOff * 0.35, -palmH - f.len * 0.4 * ext);
    pts[f.base + 2] = rot(f.x + fanOff * 0.7, -palmH - f.len * 0.72 * ext);
    pts[f.base + 3] = rot(f.x + fanOff * 1.05, -palmH - f.len * 1.04 * ext);
  });
  return pts;
}

test('Hand & Fingers Relief protocol extracts metrics and completes Soft Fist -> Finger Bloom and Wrist Wave reps', () => {
  assert.equal(PROTOCOLS['hand-finger-relief'].isFree, true);
  assert.deepEqual(PROTOCOLS['hand-finger-relief'].stageIds, [
    'finger-bloom',
    'wrist-tendon-glide',
    'vagal-breath',
  ]);

  const fistHands = [
    makeHandLandmarks({ centerX: 0.34, curl: 0.95, spread: 0.1 }),
    makeHandLandmarks({ centerX: 0.66, curl: 0.95, spread: 0.1 }),
  ];
  const bloomHands = [
    makeHandLandmarks({ centerX: 0.34, curl: 0.0, spread: 1.0 }),
    makeHandLandmarks({ centerX: 0.66, curl: 0.0, spread: 1.0 }),
  ];
  const fistMetrics = extractHandMetrics(fistHands);
  const bloomMetrics = extractHandMetrics(bloomHands);
  assert.ok(fistMetrics && bloomMetrics);
  assert.ok(fistMetrics.fingerCurl > 0.6, `Expected high fist curl, got ${fistMetrics.fingerCurl}`);
  assert.ok(bloomMetrics.fingerSpread > 0.65, `Expected wide finger bloom, got ${bloomMetrics.fingerSpread}`);

  // Step through finger-bloom stage
  const baseline = buildNeutralBaseline([extractUpperBodyMetrics(makeLandmarks())]);
  const body = extractUpperBodyMetrics(makeLandmarks());
  const session = createPhysioSessionEvaluator('hand-finger-relief', 180, 62);
  assert.equal(session.stages[0].id, 'finger-bloom');

  // Charge soft fist + hold 1.1s
  for (let i = 0; i < 65; i++) {
    stepPhysioSession(session, body, baseline, 0.04, false, fistMetrics);
  }
  assert.equal(session.handPhase, 'blooming');

  // Fan all 5 fingers wide for 1.2s -> rep completes & heals +6 HP
  let bloomRep = null;
  for (let i = 0; i < 40; i++) {
    const res = stepPhysioSession(session, body, baseline, 0.04, false, bloomMetrics);
    const ev = res.events.find((e) => e.type === 'rep-complete' && e.stage === 'finger-bloom');
    if (ev) bloomRep = ev;
  }
  assert.ok(bloomRep, 'Expected finger-bloom rep completion');
  assert.equal(bloomRep.hpHeal, HP_HEAL_PER_REP);
  assert.equal(session.liveHp, 62 + HP_HEAL_PER_REP);

  // Advance to wrist-tendon-glide stage and wave left
  session.stageIndex = 1;
  session.stageRepsDone = 0;
  const waveLeftMetrics = extractHandMetrics([
    makeHandLandmarks({ centerX: 0.34, curl: 0.1, spread: 0.6, wristTilt: -0.95 }),
    makeHandLandmarks({ centerX: 0.66, curl: 0.1, spread: 0.6, wristTilt: -0.95 }),
  ]);
  assert.ok(waveLeftMetrics.wristTilt < -0.35, `Expected negative wrist tilt, got ${waveLeftMetrics.wristTilt}`);

  let wristRep = null;
  for (let i = 0; i < 45; i++) {
    const res = stepPhysioSession(session, body, baseline, 0.04, false, waveLeftMetrics);
    const ev = res.events.find((e) => e.type === 'rep-complete' && e.stage === 'wrist-tendon-glide');
    if (ev) wristRep = ev;
  }
  assert.ok(wristRep, 'Expected wrist-tendon-glide rep completion');
  assert.equal(session.wristTargetSide, 1);
});

test('Front-camera mirrored mode maps user LEFT/RIGHT accurately for Wrist Wave and Thoracic Rotation', () => {
  // On a front-facing webcam (mirrored on screen), waving your hand to YOUR LEFT
  // moves middleMcp to a LARGER raw camera X than wrist (raw wristTilt > 0).
  const rawCamWaveLeft = [
    makeHandLandmarks({ centerX: 0.65, curl: 0.1, spread: 0.6, wristTilt: 0.9 }),
  ];
  const rawCamWaveRight = [
    makeHandLandmarks({ centerX: 0.35, curl: 0.1, spread: 0.6, wristTilt: -0.9 }),
  ];

  const leftHandMetrics = extractHandMetrics(rawCamWaveLeft, { mirrored: true });
  const rightHandMetrics = extractHandMetrics(rawCamWaveRight, { mirrored: true });
  assert.ok(
    leftHandMetrics.wristTilt < -0.35,
    `Expected front-camera LEFT wave to yield negative wristTilt, got ${leftHandMetrics.wristTilt}`
  );
  assert.ok(
    rightHandMetrics.wristTilt > 0.35,
    `Expected front-camera RIGHT wave to yield positive wristTilt, got ${rightHandMetrics.wristTilt}`
  );

  // Turning your chest to YOUR LEFT on a front-facing webcam pushes anatomical leftShoulder (11)
  // backward (z more positive) and nose toward higher raw camera X.
  const rawCamTurnLeft = makeLandmarks({ noseX: 0.545, leftShoulderZ: 0.14, rightShoulderZ: -0.14 });
  const rawCamTurnRight = makeLandmarks({ noseX: 0.455, leftShoulderZ: -0.14, rightShoulderZ: 0.14 });
  const leftTurnMetrics = extractUpperBodyMetrics(rawCamTurnLeft, { mirrored: true });
  const rightTurnMetrics = extractUpperBodyMetrics(rawCamTurnRight, { mirrored: true });

  assert.ok(
    leftTurnMetrics.rotationProxy < -0.25,
    `Expected front-camera LEFT thoracic turn to yield negative rotationProxy, got ${leftTurnMetrics.rotationProxy}`
  );
  assert.ok(
    rightTurnMetrics.rotationProxy > 0.25,
    `Expected front-camera RIGHT thoracic turn to yield positive rotationProxy, got ${rightTurnMetrics.rotationProxy}`
  );
});

