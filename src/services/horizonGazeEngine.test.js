import test from 'node:test';
import assert from 'node:assert/strict';
import { createHorizonGazeEngine } from './horizonGazeEngine.js';

test('Horizon Lantern Gaze rewards slow simulated blink (>=180ms) with ripples, score, and Hero HP heal', () => {
  const engine = createHorizonGazeEngine({ durationSec: 90, startingHp: 60 });

  // Hold Space for 0.24s (complete slow blink)
  engine.setSimulatedControls({ blinkHold: true });
  for (let i = 0; i < 6; i += 1) {
    engine.step(0.04, null, 'simulated');
  }

  // Release Space to complete the slow blink and emit ripple
  engine.setSimulatedControls({ blinkHold: false });
  const { events, snapshot } = engine.step(0.04, null, 'simulated');

  assert.ok(events.some((e) => e.type === 'lantern-ripple'));
  assert.equal(snapshot.completeBlinks, 1);
  assert.equal(snapshot.ripplesCreated, 1);
  assert.ok(snapshot.score >= 140);
  assert.ok(snapshot.liveHeroHp > 60);
  assert.equal(snapshot.combo, 2);
});

test('Horizon Lantern Gaze camera mode handles blinkJustCompleted and warns on excessive head turn', () => {
  const engine = createHorizonGazeEngine({ durationSec: 90, startingHp: 70 });

  // Excessive head turn triggers gentle stillness warning
  const warnStep = engine.step(
    0.05,
    {
      faceDetected: true,
      isHeadStill: false,
      headYawDeltaDeg: 13,
      headStillnessPct: 60,
      blinkDepthNorm: 0.05,
      blinkJustCompleted: false,
      gazeX: 0.2,
      gazeY: 0,
    },
    'camera'
  );
  assert.equal(warnStep.snapshot.warningCueKey, 'gameroom.cue.gazeKeepHeadStill');

  // Calm head + completed camera blink triggers ripple
  const blinkStep = engine.step(
    0.05,
    {
      faceDetected: true,
      isHeadStill: true,
      headYawDeltaDeg: 1,
      headStillnessPct: 98,
      blinkDepthNorm: 0.1,
      blinkJustCompleted: true,
      gazeX: 0,
      gazeY: 0,
    },
    'camera'
  );
  assert.ok(blinkStep.events.some((e) => e.type === 'lantern-ripple'));
  assert.equal(blinkStep.snapshot.completeBlinks, 1);
});

test('Horizon Lantern Gaze toggles Gentle Pace and builds transparent 1.2 MET summary', () => {
  const engine = createHorizonGazeEngine({ durationSec: 90, startingHp: 55, gentlePace: false });
  engine.setGentlePace(true);
  assert.equal(engine.getHudSnapshot().gentlePace, true);

  engine.setSimulatedControls({ blinkHold: true });
  for (let i = 0; i < 20; i += 1) {
    engine.step(0.05, null, 'simulated');
  }
  engine.setSimulatedControls({ blinkHold: false });
  engine.step(0.05, null, 'simulated');

  const summary = engine.buildSessionSummary(70);
  assert.equal(summary.protocolId, 'horizon-lantern-gaze');
  assert.equal(summary.isEyeProtocol, true);
  assert.equal(summary.avgMet, 1.2);
  assert.ok(summary.completeBlinks >= 1);
  assert.ok(summary.ripplesCreated >= 1);
  assert.ok(summary.avgHeadStillnessPct >= 90);
  assert.ok(summary.estimatedCalories >= 0);
});

test('Horizon Lantern Gaze detection circle follows eyeball gaze directly across left and right screen', () => {
  const engine = createHorizonGazeEngine({ durationSec: 90, startingHp: 65 });

  // Look firmly RIGHT (gazeX = +0.85, gazeY = -0.3) -> reticle moves to right side (> 0.78)
  for (let i = 0; i < 20; i += 1) {
    engine.step(
      0.04,
      {
        faceDetected: true,
        isHeadStill: true,
        headYawDeltaDeg: 0,
        headStillnessPct: 99,
        blinkDepthNorm: 0.05,
        blinkJustCompleted: false,
        gazeX: 0.85,
        gazeY: -0.3,
      },
      'camera'
    );
  }
  const rightState = engine.getRenderState();
  assert.ok(rightState.gazeAura.x > 0.78, `expected reticle on right (>0.78), got ${rightState.gazeAura.x}`);
  assert.ok(rightState.gazeAura.y < 0.42, `expected reticle raised (<0.42), got ${rightState.gazeAura.y}`);
  assert.equal(rightState.gazeAura.liveCameraTracking, true);

  // Look firmly LEFT (gazeX = -0.85, gazeY = +0.4) -> reticle moves to left side (< 0.22)
  for (let i = 0; i < 25; i += 1) {
    engine.step(
      0.04,
      {
        faceDetected: true,
        isHeadStill: true,
        headYawDeltaDeg: 0,
        headStillnessPct: 99,
        blinkDepthNorm: 0.05,
        blinkJustCompleted: false,
        gazeX: -0.85,
        gazeY: 0.4,
      },
      'camera'
    );
  }
  const leftState = engine.getRenderState();
  assert.ok(leftState.gazeAura.x < 0.22, `expected reticle on left (<0.22), got ${leftState.gazeAura.x}`);
  assert.ok(leftState.gazeAura.y > 0.54, `expected reticle lowered (>0.54), got ${leftState.gazeAura.y}`);
});
