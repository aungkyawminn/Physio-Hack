import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHEEL_MAX_VISUAL_DEG,
  shapeSteeringCurve,
  classifyWheelHandGesture,
  computeCockpitSteeringState,
} from './coastalSteeringHud.js';

test('shapeSteeringCurve stabilizes center deadzone and preserves full turn range', () => {
  assert.equal(shapeSteeringCurve(0), 0);
  assert.equal(shapeSteeringCurve(0.03), 0);
  assert.equal(shapeSteeringCurve(-0.04), 0);
  assert.equal(shapeSteeringCurve(1), 1);
  assert.equal(shapeSteeringCurve(-1), -1);

  const midRight = shapeSteeringCurve(0.5);
  assert.ok(midRight > 0.35 && midRight < 0.5, `Expected progressive curve at 0.5, got ${midRight}`);
  assert.equal(shapeSteeringCurve(-0.5), -midRight);
});

test('classifyWheelHandGesture distinguishes grip, open-palm boost, and soft-fist brake', () => {
  assert.equal(classifyWheelHandGesture({ curl: 0.2, spread: 0.25 }), 'grip');
  assert.equal(classifyWheelHandGesture({ curl: 0.12, spread: 0.6 }), 'boost');
  assert.equal(classifyWheelHandGesture({ curl: 0.72, spread: 0.08 }), 'brake');
  assert.equal(classifyWheelHandGesture(null), 'idle');
});

test('computeCockpitSteeringState maps 2-hand lock, 1-hand fallback, searching, and sim states accurately', () => {
  const twoHand = computeCockpitSteeringState({
    steerAngle: 0.5,
    steerMode: 'two-hand',
    inputMode: 'camera',
    speedKmh: 76,
    boostFactor: 0.8,
    handMetrics: {
      hands: [
        { palmX: 0.28, palmY: 0.48, curl: 0.1, spread: 0.62 },
        { palmX: 0.72, palmY: 0.62, curl: 0.12, spread: 0.58 },
      ],
    },
  });
  assert.equal(twoHand.gripStatus, 'locked-2h');
  assert.equal(twoHand.wheelAngleDeg, Math.round(0.5 * WHEEL_MAX_VISUAL_DEG * 10) / 10);
  assert.equal(twoHand.pedalState, 'boost');
  assert.equal(twoHand.leftHand.detected, true);
  assert.equal(twoHand.rightHand.detected, true);
  assert.equal(twoHand.leftHand.gesture, 'boost');
  assert.equal(twoHand.postureHintKey, '');

  const closeHands = computeCockpitSteeringState({
    steerAngle: 0,
    steerMode: 'two-hand',
    inputMode: 'camera',
    handMetrics: {
      hands: [
        { palmX: 0.46, palmY: 0.55, curl: 0.2, spread: 0.2 },
        { palmX: 0.54, palmY: 0.55, curl: 0.2, spread: 0.2 },
      ],
    },
  });
  assert.equal(closeHands.postureHintKey, 'gameroom.drive.hintWidenHands');

  const oneHand = computeCockpitSteeringState({
    steerAngle: -0.4,
    steerMode: 'one-hand',
    inputMode: 'camera',
    handMetrics: {
      hands: [{ palmX: 0.34, palmY: 0.52, curl: 0.7, spread: 0.1 }],
    },
  });
  assert.equal(oneHand.gripStatus, 'one-hand');
  assert.equal(oneHand.leftHand.detected, true);
  assert.equal(oneHand.leftHand.gesture, 'brake');
  assert.equal(oneHand.rightHand.detected, false);

  const searching = computeCockpitSteeringState({
    steerAngle: 0,
    steerMode: 'none',
    inputMode: 'camera',
    handMetrics: null,
  });
  assert.equal(searching.gripStatus, 'searching');
  assert.equal(searching.postureHintKey, 'gameroom.drive.hintHoldNineThree');

  const sim = computeCockpitSteeringState({
    steerAngle: -0.8,
    steerMode: 'simulated',
    inputMode: 'simulated',
    brakeFactor: 0.9,
  });
  assert.equal(sim.gripStatus, 'sim');
  assert.equal(sim.leftHand.detected, true);
  assert.equal(sim.rightHand.detected, true);
  assert.equal(sim.pedalState, 'brake');
  assert.equal(sim.gear, 1);
  assert.equal(sim.transmissionMode, 'auto');
});

test('Sunset Coast Cruise launches from standstill and auto-accelerates through Gears 1 -> 2 -> 3', async () => {
  const { createCoastalDriveEngine } = await import('./coastalDriveEngine.js');
  const engine = createCoastalDriveEngine({ durationSec: 90, startingHp: 70, seed: 707 });

  const initial = engine.getHudSnapshot();
  assert.ok(initial.speedKmh <= 12, `Should start at gentle Gear 1 pull-away (<= 12 km/h), got ${initial.speedKmh}`);
  assert.equal(initial.gear, 1);
  assert.equal(initial.transmissionMode, 'auto');

  const shifts = [];
  // Cruise for ~1.5s in Auto mode -> should shift G1 -> G2 around ~60 km/h
  for (let i = 0; i < 50; i += 1) {
    const { events } = engine.step(0.03, null, 'simulated');
    shifts.push(...events.filter((e) => e.type === 'gear-shift'));
  }
  const cruising = engine.getHudSnapshot();
  assert.equal(cruising.gear, 2, `Expected Auto mode to upshift to Gear 2, got ${cruising.gear}`);
  assert.ok(cruising.speedKmh >= 52 && cruising.speedKmh <= 66, `Expected ~60 km/h cruise, got ${cruising.speedKmh}`);
  assert.ok(shifts.some((s) => s.gear === 2 && s.direction === 'up'), 'Should emit gear-shift up event to Gear 2');

  // Hold Breeze Boost -> should upshift cleanly to Gear 3 (~80 km/h)
  engine.setSimulatedControls({ boost: true });
  for (let i = 0; i < 40; i += 1) {
    const { events } = engine.step(0.03, null, 'simulated');
    shifts.push(...events.filter((e) => e.type === 'gear-shift'));
  }
  const boosting = engine.getHudSnapshot();
  assert.equal(boosting.gear, 3, `Expected Auto boost to upshift to Gear 3, got ${boosting.gear}`);
  assert.ok(boosting.speedKmh >= 74, `Expected >= 74 km/h in Gear 3 boost, got ${boosting.speedKmh}`);
  assert.ok(shifts.some((s) => s.gear === 3 && s.direction === 'up'), 'Should emit gear-shift up event to Gear 3');
});

test('Manual 3-gear mode holds distinct gear speeds (G1 < G2 < G3) and responds to webcam bloom/fist shifts', async () => {
  const { createCoastalDriveEngine } = await import('./coastalDriveEngine.js');
  const engine = createCoastalDriveEngine({ durationSec: 90, startingHp: 70, seed: 707 });

  engine.setGear(1);
  for (let i = 0; i < 60; i += 1) engine.step(0.03, null, 'simulated');
  const g1Speed = engine.getHudSnapshot().speedKmh;

  engine.shiftGearUp();
  for (let i = 0; i < 60; i += 1) engine.step(0.03, null, 'simulated');
  const g2Speed = engine.getHudSnapshot().speedKmh;

  engine.shiftGearUp();
  for (let i = 0; i < 60; i += 1) engine.step(0.03, null, 'simulated');
  const g3Speed = engine.getHudSnapshot().speedKmh;

  assert.ok(g1Speed < g2Speed && g2Speed < g3Speed, `Expected G1 (${g1Speed}) < G2 (${g2Speed}) < G3 (${g3Speed})`);
  assert.equal(engine.getHudSnapshot().gear, 3);
  assert.equal(engine.getHudSnapshot().transmissionMode, 'manual');

  // Webcam Soft-Fist held >= 0.24s in Manual mode should cleanly downshift Gear 3 -> Gear 2
  const fistFrame = {
    isFreshFrame: true,
    sampleDtSec: 0.03,
    symmetryPct: 95,
    hands: [
      { palmX: 0.34, palmY: 0.55, spread: 0.1, curl: 0.78, tilt: 0 },
      { palmX: 0.66, palmY: 0.55, spread: 0.1, curl: 0.78, tilt: 0 },
    ],
  };
  let downshifted = false;
  for (let i = 0; i < 15; i += 1) {
    const { events } = engine.step(0.03, fistFrame, 'camera');
    if (events.some((e) => e.type === 'gear-shift' && e.direction === 'down' && e.gear === 2)) {
      downshifted = true;
    }
  }
  assert.equal(downshifted, true, 'Held Soft-Fist in Manual camera mode should downshift from Gear 3 to Gear 2');
});

test('Virtual Gear Shift toggles Drive <-> Neutral with smooth coasting glide, idle RPM, and re-engagement', async () => {
  const { createCoastalDriveEngine } = await import('./coastalDriveEngine.js');
  const engine = createCoastalDriveEngine({ durationSec: 90, startingHp: 70, seed: 707 });

  // Accelerate cleanly in Drive mode to Gear 2 cruise speed
  for (let i = 0; i < 65; i += 1) engine.step(0.03, null, 'simulated');
  const beforeNeutral = engine.getHudSnapshot();
  assert.equal(beforeNeutral.driveState, 'drive');
  assert.ok(beforeNeutral.speedKmh >= 50, `Expected cruise speed >= 50 km/h before Neutral, got ${beforeNeutral.speedKmh}`);

  // Shift into Neutral -> should emit gear-shift event, coast smoothly downward, and drop RPM to calm idle
  engine.toggleDriveState();
  const shiftEvents = [];
  for (let i = 0; i < 90; i += 1) {
    const { events } = engine.step(0.03, null, 'simulated');
    shiftEvents.push(...events.filter((e) => e.type === 'gear-shift'));
  }
  const coasting = engine.getHudSnapshot();
  assert.equal(coasting.driveState, 'neutral');
  assert.ok(
    coasting.speedKmh < beforeNeutral.speedKmh - 15,
    `Expected Neutral coasting to glide speed down significantly (${beforeNeutral.speedKmh} -> ${coasting.speedKmh})`
  );
  assert.ok(coasting.rpmRatio <= 0.22, `Expected calm idle RPM <= 0.22 in Neutral, got ${coasting.rpmRatio}`);
  assert.equal(coasting.activeCueKey, 'gameroom.drive.cueNeutral');
  assert.ok(
    shiftEvents.some((e) => e.driveState === 'neutral'),
    'Expected gear-shift event when shifting into Neutral'
  );

  // Verify cockpit HUD helper maps Neutral state to coast pedal state
  const neutralHud = computeCockpitSteeringState({
    inputMode: 'simulated',
    speedKmh: coasting.speedKmh,
    driveState: coasting.driveState,
    rpmRatio: coasting.rpmRatio,
  });
  assert.equal(neutralHud.driveState, 'neutral');
  assert.equal(neutralHud.pedalState, 'coast');

  // Toggle back into Drive -> car smoothly re-accelerates
  engine.toggleDriveState();
  for (let i = 0; i < 75; i += 1) engine.step(0.03, null, 'simulated');
  const reengaged = engine.getHudSnapshot();
  assert.equal(reengaged.driveState, 'drive');
  assert.ok(
    reengaged.speedKmh > coasting.speedKmh + 12,
    `Expected re-engaging Drive to accelerate cleanly (${coasting.speedKmh} -> ${reengaged.speedKmh})`
  );
});

