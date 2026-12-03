import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOneEuroFilter,
  createLandmarkSmoother,
  stabilizeHandSlots,
  trimmedMean,
} from './motionFilter.js';
import {
  extractUpperBodyMetrics,
  extractHandMetrics,
  buildNeutralBaseline,
  createPhysioSessionEvaluator,
  stepPhysioSession,
} from './physioEngine.js';
import { createFireflyGameEngine } from './fireflyGameEngine.js';
import { createKoiGlideEngine } from './koiGlideEngine.js';

function makeHandAt(cx, cy, { tiltRad = 0, aspectRatio = 1, curl = 0, zTilt = 0 } = {}) {
  const cosA = Math.cos(tiltRad);
  const sinA = Math.sin(tiltRad);
  const palmH = 0.15;
  // Convert physical offsets (px-proportional) into normalized coordinates for the given aspect ratio
  const toPt = (px, py, pz = 0) => ({
    x: cx + (px * cosA - py * sinA) / aspectRatio,
    y: cy + (px * sinA + py * cosA),
    z: pz / aspectRatio,
  });

  const lm = new Array(21);
  lm[0] = toPt(0, 0, 0);
  const ext = Math.max(0.2, 1 - curl * 0.78);
  lm[1] = toPt(-0.035, -0.03, 0);
  lm[2] = toPt(-0.06, -0.065, 0);
  lm[3] = toPt(-0.08 * (1 - curl * 0.4), -0.1 * (1 - curl * 0.4), 0);
  lm[4] = toPt(-0.1 * (1 - curl * 0.45), -0.14 * (1 - curl * 0.45), zTilt * 0.04);

  const specs = [
    { base: 5, x: -0.042, len: 0.14 },
    { base: 9, x: 0, len: 0.155 },
    { base: 13, x: 0.025, len: 0.142 },
    { base: 17, x: 0.048, len: 0.115 },
  ];
  specs.forEach((f) => {
    lm[f.base] = toPt(f.x, -palmH, 0);
    lm[f.base + 1] = toPt(f.x, -palmH - f.len * 0.42 * (0.65 + ext * 0.35), zTilt * 0.04);
    lm[f.base + 2] = toPt(f.x, -palmH - f.len * 0.74 * ext, zTilt * 0.07);
    lm[f.base + 3] = toPt(f.x, -palmH - f.len * 1.04 * ext, zTilt * 0.1);
  });
  return lm;
}

test('One-Euro Filter strongly suppresses stationary jitter while tracking deliberate motion with low lag', () => {
  const filter = createOneEuroFilter({ minCutoff: 1.5, beta: 4.5, dCutoff: 1.0 });
  const dt = 1 / 30;
  let rawJitterSum = 0;
  let filteredJitterSum = 0;

  // 30 frames of +/-0.015 high-frequency jitter around 0.50
  for (let i = 0; i < 30; i += 1) {
    const raw = 0.5 + (i % 2 === 0 ? 0.015 : -0.015);
    const smooth = filter.filter(raw, dt);
    if (i >= 4) {
      rawJitterSum += Math.abs(raw - 0.5);
      filteredJitterSum += Math.abs(smooth - 0.5);
    }
  }
  assert.ok(
    filteredJitterSum < rawJitterSum * 0.4,
    `Expected >60% jitter reduction, raw=${rawJitterSum.toFixed(4)}, filtered=${filteredJitterSum.toFixed(4)}`
  );

  // Now perform a deliberate smooth ramp from 0.50 -> 0.75 over 15 frames (0.5s)
  let lastFiltered = 0.5;
  for (let i = 1; i <= 15; i += 1) {
    const target = 0.5 + (0.25 * i) / 15;
    lastFiltered = filter.filter(target, dt);
  }
  assert.ok(
    Math.abs(lastFiltered - 0.75) < 0.045,
    `Expected responsive tracking near 0.75, got ${lastFiltered.toFixed(4)}`
  );
});

test('createLandmarkSmoother preserves visibility metadata and reinitializes cleanly after long gaps', () => {
  const smoother = createLandmarkSmoother({ numLandmarks: 3, minCutoff: 1.4, beta: 0.08 });
  const f1 = smoother.filter(
    [
      { x: 0.5, y: 0.5, z: -0.05, visibility: 0.92 },
      { x: 0.3, y: 0.6, z: 0.0, visibility: 0.12 },
      { x: 0.7, y: 0.6, z: 0.0, visibility: 0.88 },
    ],
    1 / 30
  );
  assert.equal(f1[1].visibility, 0.12);
  assert.equal(f1[2].visibility, 0.88);

  // After a >0.5s occlusion gap, smoother snaps cleanly without dragging from stale coordinates
  const f2 = smoother.filter(
    [
      { x: 0.8, y: 0.4, z: 0.0, visibility: 0.95 },
      { x: 0.6, y: 0.5, z: 0.0, visibility: 0.95 },
      { x: 0.9, y: 0.5, z: 0.0, visibility: 0.95 },
    ],
    0.8
  );
  assert.equal(f2[0].x, 0.8);
  assert.equal(f2[0].y, 0.4);
});

test('stabilizeHandSlots keeps persistent hand identity when MediaPipe swaps array indices or drops one hand', () => {
  const leftScreenHand = makeHandAt(0.75, 0.55); // raw x=0.75 -> mirrored screenX=0.25 (slot 0)
  const rightScreenHand = makeHandAt(0.25, 0.55); // raw x=0.25 -> mirrored screenX=0.75 (slot 1)

  const frame1 = stabilizeHandSlots(
    [rightScreenHand, leftScreenHand],
    [[{ categoryName: 'Right' }], [{ categoryName: 'Left' }]],
    null,
    { mirrored: true }
  );
  assert.deepEqual(
    frame1.slotAssignments.map((s) => s.slotId),
    [0, 1]
  );
  // Slot 0 should be leftScreenHand (raw cx=0.75), Slot 1 rightScreenHand (raw cx=0.25)
  assert.ok(frame1.orderedHands[0][0].x > 0.7);
  assert.ok(frame1.orderedHands[1][0].x < 0.3);

  // Frame 2: MediaPipe flips input order AND hands shift slightly
  const leftMoved = makeHandAt(0.73, 0.54);
  const rightMoved = makeHandAt(0.27, 0.56);
  const frame2 = stabilizeHandSlots(
    [leftMoved, rightMoved],
    [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]],
    frame1.nextPrevSlots,
    { mirrored: true }
  );
  assert.deepEqual(
    frame2.slotAssignments.map((s) => s.slotId),
    [0, 1]
  );
  assert.ok(frame2.orderedHands[0][0].x > 0.7, 'Slot 0 must stay locked to the left-screen hand');
  assert.ok(frame2.orderedHands[1][0].x < 0.3, 'Slot 1 must stay locked to the right-screen hand');

  // Frame 3: Left-screen hand leaves frame; right-screen hand remains and MUST stay pinned to slotId 1
  const frame3 = stabilizeHandSlots(
    [rightMoved],
    [[{ categoryName: 'Right' }]],
    frame2.nextPrevSlots,
    { mirrored: true }
  );
  assert.equal(frame3.slotAssignments.length, 1);
  assert.equal(frame3.slotAssignments[0].slotId, 1);
});

test('16:9 aspect-ratio correction recovers true physical wrist tilt and accurate curl/spread', () => {
  // Real 30-degree tilt (0.523 rad) on a 16:9 webcam
  const aspect = 16 / 9;
  const hand16x9 = makeHandAt(0.5, 0.65, { tiltRad: -0.523, aspectRatio: aspect, curl: 0 });
  const uncorrected = extractHandMetrics([hand16x9], { mirrored: true, aspectRatio: 1 });
  const corrected = extractHandMetrics([hand16x9], { mirrored: true, aspectRatio: aspect });

  // Expected physical tilt = 0.523 / 0.65 ~= 0.805
  assert.ok(
    corrected.wristTilt > 0.72 && corrected.wristTilt < 0.88,
    `Expected accurate ~0.80 tilt with 16:9 correction, got ${corrected.wristTilt}`
  );
  assert.ok(
    corrected.wristTilt > uncorrected.wristTilt + 0.2,
    `Expected 16:9 correction (${corrected.wristTilt}) to fix underestimated raw tilt (${uncorrected.wristTilt})`
  );

  // Soft fist detection stays strong even on 16:9 frames with slight forward Z depth
  const fist16x9 = makeHandAt(0.5, 0.65, { aspectRatio: aspect, curl: 0.95, zTilt: -0.4 });
  const fistMetrics = extractHandMetrics([fist16x9], { mirrored: true, aspectRatio: aspect });
  assert.ok(fistMetrics.fingerCurl > 0.65, `Expected strong fist curl, got ${fistMetrics.fingerCurl}`);
});

test('buildNeutralBaseline trimmed mean rejects transient calibration spikes', () => {
  assert.equal(trimmedMean([1, 2, 3]), 2);

  const steady = {
    shoulderMidX: 0.5,
    shoulderMidY: 0.56,
    shoulderWidth: 0.28,
    earMidY: 0.37,
    earWidth: 0.095,
    earShoulderGap: 0.19,
    eyeMidY: 0.34,
    cameraPitchProxy: -0.02,
    headOffsetY: 0.2,
    headOffsetX: 0,
    headForwardZ: -0.05,
    elbowSpread: 1.15,
  };
  const spikeHigh = { ...steady, shoulderMidY: 0.25, headOffsetX: 0.35 };
  const spikeLow = { ...steady, shoulderMidY: 0.85, headOffsetX: -0.35 };
  const samples = [spikeHigh, steady, steady, steady, steady, steady, steady, steady, spikeLow];

  const baseline = buildNeutralBaseline(samples);
  assert.ok(
    Math.abs(baseline.shoulderMidY - 0.56) < 0.001,
    `Expected trimmed baseline shoulderMidY ~0.56, got ${baseline.shoulderMidY}`
  );
  assert.ok(
    Math.abs(baseline.headOffsetX) < 0.001,
    `Expected trimmed baseline headOffsetX ~0, got ${baseline.headOffsetX}`
  );
});

test('extractUpperBodyMetrics gates out off-screen low-visibility elbows cleanly', () => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  lm[0] = { x: 0.5, y: 0.36, z: -0.04, visibility: 0.99 };
  lm[7] = { x: 0.45, y: 0.36, z: 0, visibility: 0.95 };
  lm[8] = { x: 0.55, y: 0.36, z: 0, visibility: 0.95 };
  lm[11] = { x: 0.36, y: 0.56, z: 0, visibility: 0.99 };
  lm[12] = { x: 0.64, y: 0.56, z: 0, visibility: 0.99 };
  // Elbows guessed wildly off-screen with low visibility
  lm[13] = { x: 0.02, y: 0.99, z: 0, visibility: 0.1 };
  lm[14] = { x: 0.98, y: 0.99, z: 0, visibility: 0.12 };

  const metrics = extractUpperBodyMetrics(lm, { mirrored: true, aspectRatio: 16 / 9 });
  assert.equal(metrics.elbowsVisible, false);
  assert.equal(metrics.elbowSpread, 1.0);
});

test('Fresh-frame sampleDtSec prevents 30fps webcam / 60Hz RAF aliasing from causing false jerkiness', () => {
  const firefly = createFireflyGameEngine({ durationSec: 60, startingHp: 70, seed: 11 });
  const koi = createKoiGlideEngine({ durationSec: 60, startingHp: 70, seed: 12 });

  // Move palm steadily at 1.4 norm-units/sec (below 2.05/2.3 jerk threshold).
  // At 30fps camera (sampleDtSec = 0.0333s), displacement per fresh frame = 0.0466.
  // Without sampleDtSec, dividing 0.0466 by a 60Hz RAF dt (0.0166s) would spike velocity to 2.8 (false jerky!).
  let palmX = 0.25;
  let fireflyJerks = 0;
  let koiJerks = 0;

  for (let tick = 0; tick < 20; tick += 1) {
    const isFresh = tick % 2 === 0;
    if (isFresh && tick > 0) {
      palmX += 0.046;
    }
    const frame = {
      symmetryPct: 95,
      wristTilt: 0.2,
      isFreshFrame: isFresh,
      sampleDtSec: 0.0333,
      hands: [{ slotId: 0, palmX, palmY: 0.55, curl: 0.15, spread: 0.5, pinch: 0.1, tilt: 0.2 }],
    };
    const rF = firefly.step(0.0166, frame, 'camera');
    const rK = koi.step(0.0166, frame, 'camera');
    if (rF.events.some((e) => e.type === 'jerky')) fireflyJerks += 1;
    if (rK.events.some((e) => e.type === 'jerky')) koiJerks += 1;
  }

  assert.equal(fireflyJerks, 0, 'Smooth 30fps glide on 60Hz RAF must not trigger false Firefly jerkiness');
  assert.equal(koiJerks, 0, 'Smooth 30fps glide on 60Hz RAF must not trigger false Koi jerkiness');

  // Verify physioEngine also avoids false jerkiness on 30fps pose updates over 60Hz RAF
  const session = createPhysioSessionEvaluator('daily-desk-relief', 120, 65);
  const baseline = buildNeutralBaseline([]);
  let shoulderY = 0.56;
  let poseJerks = 0;
  for (let tick = 0; tick < 16; tick += 1) {
    const isFresh = tick % 2 === 0;
    if (isFresh && tick > 0) {
      shoulderY -= 0.01; // 0.30/s * 1.4 = 0.42 velocity (smooth, below 0.68 threshold; would be 0.84 if divided by 0.016s!)
    }
    const poseFrame = {
      shoulderMidX: 0.5,
      shoulderMidY: shoulderY,
      shoulderWidth: 0.28,
      symmetryPct: 96,
      headOffsetY: 0.2,
      headOffsetX: 0,
      headForwardZ: -0.05,
      elbowSpread: 1.15,
      rotationProxy: 0,
      isFreshFrame: isFresh,
      sampleDtSec: 0.0333,
    };
    const res = stepPhysioSession(session, poseFrame, baseline, 0.0166);
    if (res.events.some((e) => e.type === 'jerky')) poseJerks += 1;
  }
  assert.equal(poseJerks, 0, 'Smooth 30fps shoulder lift on 60Hz RAF must not trigger false Pose jerkiness');
});
