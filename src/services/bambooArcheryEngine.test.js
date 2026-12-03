import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ARCHERY_CALIBRATION_SEC,
  ARCHERY_HOLD_TARGET_SEC,
  buildArcheryBaseline,
  extractArcheryPoseSignal,
  createBambooArcheryEngine,
} from './bambooArcheryEngine.js';

function makePose(overrides = {}) {
  return {
    shoulderMidX: 0.5,
    shoulderMidY: 0.56,
    shoulderWidth: 0.28,
    earShoulderGap: 0.19,
    elbowSpread: 1.15,
    rotationProxy: 0,
    symmetryPct: 95,
    elbowsVisible: true,
    ...overrides,
  };
}

test('buildArcheryBaseline averages neutral posture samples cleanly', () => {
  const base = buildArcheryBaseline([
    makePose({ shoulderMidX: 0.48, elbowSpread: 1.12, earShoulderGap: 0.18 }),
    makePose({ shoulderMidX: 0.52, elbowSpread: 1.18, earShoulderGap: 0.20 }),
  ]);
  assert.equal(base.calibrated, true);
  assert.ok(Math.abs(base.shoulderMidX - 0.5) < 0.001);
  assert.ok(Math.abs(base.elbowSpread - 1.15) < 0.001);
  assert.ok(Math.abs(base.earShoulderGap - 0.19) < 0.001);
});

test('extractArcheryPoseSignal maps scapular W-retraction to bow draw and shoulder lean to aim', () => {
  const base = buildArcheryBaseline([makePose()]);
  const neutralSig = extractArcheryPoseSignal(makePose(), base);
  assert.equal(neutralSig.detected, true);
  assert.ok(neutralSig.drawTarget < 0.05);
  assert.ok(Math.abs(neutralSig.aimOffsetX) < 0.05);

  const openChestSig = extractArcheryPoseSignal(
    makePose({ elbowSpread: 1.49, shoulderMidX: 0.56, earShoulderGap: 0.14 }),
    base
  );
  assert.ok(openChestSig.drawTarget >= 0.9, `expected drawTarget >= 0.9, got ${openChestSig.drawTarget}`);
  assert.ok(openChestSig.aimOffsetX > 0.35, `expected positive aimOffsetX, got ${openChestSig.aimOffsetX}`);
  assert.ok(openChestSig.shrugLevel > 0.7, `expected elevated shrugLevel, got ${openChestSig.shrugLevel}`);
});

test('3-second neutral calibration runs in camera mode and completes automatically', () => {
  const engine = createBambooArcheryEngine({ seed: 42, durationSec: 60 });
  let calDone = false;

  for (let i = 0; i < 160; i += 1) {
    const { events, snapshot } = engine.step(0.02, makePose(), 'camera');
    if (events.some((e) => e.type === 'calibration-done')) calDone = true;
    if (i < 100) {
      assert.equal(snapshot.calibrating, true);
      assert.equal(snapshot.elapsedSec, 0);
    }
  }

  assert.equal(calDone, true);
  const after = engine.getHudSnapshot();
  assert.equal(after.calibrating, false);
  assert.equal(after.calibrationProgress, 1);
  assert.equal(ARCHERY_CALIBRATION_SEC, 3.0);
});

test('anti-jerk velocity guard detects sudden draw yanking and emits slow-cue', () => {
  const engine = createBambooArcheryEngine({ seed: 99, skipCalibrationOnStart: true });
  engine.step(0.05, makePose({ elbowSpread: 1.15 }), 'camera');
  // Sudden 0 -> 1 yank in 50ms (rate = 20/sec >> threshold 3.6/sec)
  const { events, snapshot } = engine.step(0.05, makePose({ elbowSpread: 1.65 }), 'camera');
  assert.ok(events.some((e) => e.type === 'slow-cue'), 'expected slow-cue event on jerky yank');
  assert.equal(snapshot.warningCueKey, 'gameroom.warn.slowDraw');
  assert.ok(snapshot.drawTension < 0.25, 'jerky yank should be damped instead of snapping bow to full draw');
});

test('steady 1.8s isometric hold locks focus and soft release hits target with bullseye + Hero HP heal', () => {
  const engine = createBambooArcheryEngine({
    seed: 123,
    startingHp: 62,
    skipCalibrationOnStart: true,
  });

  // Aim directly at the first active target in simulated mode
  const rs0 = engine.getRenderState();
  const target = rs0.targets.find((t) => t.active);
  assert.ok(target, 'expected at least one active target at start');

  let steadyLocked = false;
  let released = false;
  let hitEvent = null;

  // Hold draw smoothly for 2.8 seconds (exceeds ramp + 1.8s steady hold) while tracking target center
  engine.setSimulatedControls({ drawBow: true, pointerActive: true, pointerX: target.x, pointerY: target.y });
  for (let i = 0; i < 160; i += 1) {
    engine.setSimulatedControls({ pointerActive: true, pointerX: target.x, pointerY: target.y });
    const { events } = engine.step(0.02, null, 'simulated');
    if (events.some((e) => e.type === 'steady-lock')) steadyLocked = true;
  }

  assert.equal(steadyLocked, true, `expected steady-lock after ${ARCHERY_HOLD_TARGET_SEC}s hold`);
  assert.equal(engine.getHudSnapshot().steadyReady, true);

  // Soft release -> arrow flies to target and scores bullseye
  engine.setSimulatedControls({ drawBow: false, pointerActive: true, pointerX: target.x, pointerY: target.y });
  for (let i = 0; i < 60; i += 1) {
    const { events } = engine.step(0.02, null, 'simulated');
    if (events.some((e) => e.type === 'bow-release')) released = true;
    const hit = events.find((e) => e.type === 'target-hit');
    if (hit) hitEvent = hit;
  }

  assert.equal(released, true, 'expected bow-release event on soft release');
  assert.ok(hitEvent, 'expected target-hit event after arrow flight');
  assert.equal(hitEvent.ring, 'bullseye', `expected bullseye when aiming at center, got ${hitEvent.ring}`);
  assert.equal(hitEvent.wasSteady, true);

  const snap = engine.getHudSnapshot();
  assert.ok(snap.score >= 150, `expected score >= 150, got ${snap.score}`);
  assert.equal(snap.targetsHit, 1);
  assert.equal(snap.bullseyes, 1);
  assert.equal(snap.steadyHolds, 1);
  assert.ok(snap.liveHeroHp > 62, 'expected live Hero HP to heal on steady hold & bullseye');
});

test('autogenic shrug-drop rings the overhead Cloud Wind-Bell and awards bonus score', () => {
  const engine = createBambooArcheryEngine({
    seed: 555,
    startingHp: 70,
    skipCalibrationOnStart: true,
  });
  engine.spawnWindBell();

  let windBellEv = null;
  // Shrug shoulders up calmly in webcam mode
  for (let i = 0; i < 15; i += 1) {
    engine.step(0.04, makePose({ earShoulderGap: 0.13 }), 'camera');
  }
  // Melt shoulders down smoothly below neutral and let round run a few seconds
  for (let i = 0; i < 65; i += 1) {
    const { events } = engine.step(0.04, makePose({ earShoulderGap: 0.21 }), 'camera');
    const found = events.find((e) => e.type === 'wind-bell');
    if (found) windBellEv = found;
  }

  assert.ok(windBellEv, 'expected wind-bell event after shrug-up + drop release');
  const snap = engine.getHudSnapshot();
  assert.equal(snap.windBells, 1);
  assert.ok(snap.score >= 120);

  const summary = engine.buildSessionSummary(70);
  assert.equal(summary.gameId, 'zen-bamboo-archery');
  assert.equal(summary.protocolId, 'zen-bamboo-archery');
  assert.equal(summary.windBells, 1);
  assert.equal(summary.standingResetCompleted, true);
  assert.ok(summary.estimatedCalories > 0);
  assert.ok(summary.xpEarned >= 18);
  assert.ok(summary.coinsEarned >= 10);
});
