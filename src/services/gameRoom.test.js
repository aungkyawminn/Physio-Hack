import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_ROOM_CATALOG,
  GAME_ROOM_FILTERS,
  getGameById,
  getPlayableGames,
  filterGameCatalog,
  readGameRoomBests,
  recordGameRoomRun,
  getGameRoomAggregateStats,
} from './gameRoomRegistry.js';
import { GAME_SOUNDTRACKS, getSoundtrackProfile } from './gameRoomAudio.js';
import { extractHandMetrics } from './physioEngine.js';
import { createFireflyGameEngine } from './fireflyGameEngine.js';
import { createPianoRippleEngine } from './pianoRippleEngine.js';
import { createKoiGlideEngine } from './koiGlideEngine.js';
import { createPingPongEngine } from './pingPongEngine.js';
import { createCoastalDriveEngine, computeAirWheelInput } from './coastalDriveEngine.js';
import { MESSAGES } from './i18n.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(k, String(v));
    },
  };
}

function makeMockHand({ cx = 0.5, cy = 0.55, pinchDist = 0.14, tapFinger = null, curl = false, tiltX = 0 } = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  // Wrist (0) & Middle MCP (9) define palmLength = 0.14
  lm[0] = { x: cx, y: cy + 0.07, z: 0 };
  lm[5] = { x: cx - 0.04, y: cy - 0.07, z: 0 };
  lm[9] = { x: cx + tiltX, y: cy - 0.07, z: 0 };
  lm[17] = { x: cx + 0.04, y: cy - 0.06, z: 0 };

  const tipY = curl ? cy - 0.06 : cy - 0.21;
  lm[8] = { x: cx - 0.05, y: tipY, z: 0 };
  lm[12] = { x: cx, y: tipY - 0.01, z: 0 };
  lm[16] = { x: cx + 0.05, y: tipY, z: 0 };
  lm[20] = { x: cx + 0.09, y: tipY + 0.02, z: 0 };

  const tipMap = { index: 8, middle: 12, ring: 16, pinky: 20 };
  if (tapFinger && tipMap[tapFinger]) {
    const target = lm[tipMap[tapFinger]];
    lm[4] = { x: target.x - 0.01, y: target.y, z: 0 };
  } else {
    // Thumb tip positioned relative to index tip by pinchDist
    lm[4] = { x: lm[8].x - pinchDist, y: lm[8].y, z: 0 };
  }
  return lm;
}

test('Game Room catalog registers all 7 playable games with unique adaptive soundtracks', () => {
  assert.equal(GAME_ROOM_CATALOG.length, 7);
  const playable = getPlayableGames();
  assert.equal(playable.length, 7);
  assert.deepEqual(
    playable.map((g) => g.id),
    [
      'firefly-catch-bloom',
      'finger-piano-ripple',
      'koi-pond-glide',
      'zen-paddle-rally',
      'sunset-coast-cruise',
      'horizon-lantern-gaze',
      'zen-bamboo-archery',
    ]
  );

  assert.equal(getGameById('firefly-catch-bloom').soundtrackId, 'firefly-nocturne');
  assert.equal(getGameById('finger-piano-ripple').soundtrackId, 'piano-waltz');
  assert.equal(getGameById('koi-pond-glide').soundtrackId, 'koto-drift');
  assert.equal(getGameById('zen-paddle-rally').soundtrackId, 'bamboo-rally');
  assert.equal(getGameById('sunset-coast-cruise').soundtrackId, 'coastal-cruise');
  assert.equal(getGameById('sunset-coast-cruise').is3D, true);
  assert.equal(getGameById('horizon-lantern-gaze').soundtrackId, 'twilight-horizon');
  assert.equal(getGameById('zen-bamboo-archery').soundtrackId, 'bamboo-grove');

  // Every game must link to a unique soundtrack profile with harmony steps and SVG emblemId
  const trackIds = new Set();
  for (const game of GAME_ROOM_CATALOG) {
    assert.ok(game.emblemId, `Missing emblemId for ${game.id}`);
    assert.ok(game.focusLabelKey, `Missing focusLabelKey for ${game.id}`);
    assert.ok(game.playerLabelKey, `Missing playerLabelKey for ${game.id}`);
    const track = GAME_SOUNDTRACKS[game.soundtrackId];
    assert.ok(track, `Missing soundtrack ${game.soundtrackId}`);
    assert.ok(track.melodySteps.length >= 10, `Expected rich melody for ${game.soundtrackId}`);
    assert.ok(track.harmonySteps.length > 0, `Expected adaptive harmony layer for ${game.soundtrackId}`);
    assert.ok(!trackIds.has(game.soundtrackId), `Duplicate soundtrack ${game.soundtrackId}`);
    trackIds.add(game.soundtrackId);
  }
  assert.equal(getSoundtrackProfile('lobby-lounge').id, 'lobby-lounge');
});

test('filterGameCatalog filters cleanly by focus category and localized search query', () => {
  const tr = (k) => MESSAGES.en[k] || k;
  assert.equal(GAME_ROOM_FILTERS.length, 7);
  assert.equal(filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', translate: tr }).length, 7);

  const shoulders = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'shoulders', translate: tr });
  assert.deepEqual(shoulders.map((g) => g.id), ['zen-bamboo-archery']);

  const eyes = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'eyes', translate: tr });
  assert.deepEqual(eyes.map((g) => g.id), ['horizon-lantern-gaze']);

  const multi = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'multiplayer', translate: tr });
  assert.deepEqual(multi.map((g) => g.id), ['zen-paddle-rally']);

  const agility = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'agility', translate: tr });
  assert.deepEqual(agility.map((g) => g.id), ['finger-piano-ripple']);

  const wrist = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'wrist', translate: tr });
  assert.ok(wrist.some((g) => g.id === 'koi-pond-glide'));
  assert.ok(wrist.some((g) => g.id === 'sunset-coast-cruise'));

  const searchPiano = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', query: 'piano', translate: tr });
  assert.deepEqual(searchPiano.map((g) => g.id), ['finger-piano-ripple']);

  const searchBamboo = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', query: 'marimba', translate: tr });
  assert.deepEqual(searchBamboo.map((g) => g.id), ['zen-paddle-rally']);

  const searchDrive = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', query: 'sunset', translate: tr });
  assert.deepEqual(searchDrive.map((g) => g.id), ['sunset-coast-cruise']);

  const searchHorizon = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', query: 'horizon', translate: tr });
  assert.deepEqual(searchHorizon.map((g) => g.id), ['horizon-lantern-gaze']);

  const searchArchery = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', query: 'archery', translate: tr });
  assert.deepEqual(searchArchery.map((g) => g.id), ['zen-bamboo-archery']);

  const empty = filterGameCatalog(GAME_ROOM_CATALOG, { category: 'all', query: 'nonexistent-xyz', translate: tr });
  assert.equal(empty.length, 0);
});

test('Personal Bests persist per user across multiple games and aggregate cleanly', () => {
  const storage = createMemoryStorage();
  const r1 = recordGameRoomRun(
    'user-123',
    'firefly-catch-bloom',
    { score: 420, bestCombo: 2, firefliesBloomed: 9, lanternsPinched: 1, coinsEarned: 20 },
    storage
  );
  assert.equal(r1.isNewBest, true);
  assert.equal(r1.entry.bestScore, 420);

  const r2 = recordGameRoomRun(
    'user-123',
    'finger-piano-ripple',
    { score: 680, bestCombo: 3, notesPlayed: 11, flourishesCount: 2, coinsEarned: 24 },
    storage
  );
  assert.equal(r2.isNewBest, true);
  assert.equal(r2.entry.bestScore, 680);

  const r3 = recordGameRoomRun(
    'user-123',
    'koi-pond-glide',
    { score: 540, bestCombo: 3, gatesPassed: 6, blossomsCollected: 4, coinsEarned: 22 },
    storage
  );
  assert.equal(r3.isNewBest, true);
  assert.equal(r3.entry.bestScore, 540);

  const loaded = readGameRoomBests('user-123', storage);
  const agg = getGameRoomAggregateStats(loaded);
  assert.equal(agg.totalRounds, 3);
  assert.equal(agg.totalBlooms, 26); // 9 + 11 + 6
  assert.equal(agg.totalSparks, 66);
  assert.equal(agg.highestScore, 680);
});

test('extractHandMetrics detects all 4 thumb-to-finger taps and mirrors front-camera coordinates', () => {
  const open = makeMockHand({ cx: 0.25, cy: 0.5, pinchDist: 0.14, tiltX: 0.05 });
  const ringTap = makeMockHand({ cx: 0.5, cy: 0.5, tapFinger: 'ring' });
  const pinkyTap = makeMockHand({ cx: 0.5, cy: 0.5, tapFinger: 'pinky' });

  const mOpen = extractHandMetrics([open], { mirrored: true });
  const mUnmirrored = extractHandMetrics([open], { mirrored: false });
  const mRing = extractHandMetrics([ringTap], { mirrored: true });
  const mPinky = extractHandMetrics([pinkyTap], { mirrored: true });

  assert.ok(mOpen.pinchStrength < 0.2);
  assert.equal(mOpen.hands[0].activeTapFinger, null);
  assert.equal(mRing.hands[0].activeTapFinger, 'ring');
  assert.ok(mRing.fingerTaps.ring > 0.8);
  assert.equal(mPinky.hands[0].activeTapFinger, 'pinky');
  assert.ok(mPinky.fingerTaps.pinky > 0.8);

  // Front-camera mirroring flips raw X=0.25 -> ~0.75 screen X, and inverts wristTilt sign
  assert.ok(mOpen.hands[0].palmX > 0.7);
  assert.ok(mUnmirrored.hands[0].palmX < 0.35);
  assert.ok(mOpen.wristTilt < 0 && mUnmirrored.wristTilt > 0);
});

test('Firefly engine handles Fist Gather -> Finger Bloom -> Lantern Pinch -> Wrist Wave and reward summary', () => {
  const engine = createFireflyGameEngine({ durationSec: 90, startingHp: 62, seed: 42 });

  const state = engine.getRenderState();
  state.fireflies[0].active = true;
  state.fireflies[0].x = 0.52;
  state.fireflies[0].y = 0.5;
  state.fireflies[1].active = true;
  state.fireflies[1].x = 0.48;
  state.fireflies[1].y = 0.52;
  state.lanterns[0].active = true;
  state.lanterns[0].x = 0.5;
  state.lanterns[0].y = 0.5;

  const fistFrame = {
    symmetryPct: 96,
    hands: [{ palmX: 0.5, palmY: 0.5, curl: 0.85, spread: 0.1, pinch: 0.1, tilt: 0 }],
  };
  const step1 = engine.step(0.03, fistFrame, 'camera');
  assert.ok(step1.events.some((e) => e.type === 'gather'));
  assert.ok(step1.snapshot.orbitingCount >= 2);

  const bloomFrame = {
    symmetryPct: 96,
    hands: [{ palmX: 0.5, palmY: 0.5, curl: 0.1, spread: 0.88, pinch: 0.05, tilt: 0 }],
  };
  const step2 = engine.step(0.03, bloomFrame, 'camera');
  assert.ok(step2.events.some((e) => e.type === 'bloom'));
  assert.ok(step2.snapshot.firefliesBloomed >= 2);

  const pinchFrame = {
    symmetryPct: 96,
    hands: [{
      palmX: 0.5,
      palmY: 0.5,
      thumbTip: { x: 0.5, y: 0.5 },
      indexTip: { x: 0.5, y: 0.5 },
      curl: 0.25,
      spread: 0.3,
      pinch: 0.92,
      tilt: 0,
    }],
  };
  const step3 = engine.step(0.03, pinchFrame, 'camera');
  assert.ok(step3.events.some((e) => e.type === 'pinch'));
  assert.equal(step3.snapshot.lanternsPinched, 1);

  const summary = engine.buildSessionSummary(70);
  assert.equal(summary.protocolId, 'firefly-catch-bloom');
  assert.ok(summary.exercisesCompleted >= 0 && summary.exercisesCompleted <= 50);
  assert.ok(summary.hpHealed >= 6 && summary.endHeroHp <= 100);
});

test('Finger Piano Ripple engine catches 4-finger taps, blooms Harmony Flourish, and builds valid summary', () => {
  const engine = createPianoRippleEngine({ durationSec: 90, startingHp: 64, seed: 77 });
  const state = engine.getRenderState();
  const catchY = state.catchY;

  // Position 4 notes right on the catch ring across lanes 0..3
  for (let lane = 0; lane < 4; lane += 1) {
    state.notes[lane].active = true;
    state.notes[lane].lane = lane;
    state.notes[lane].x = state.lanes[lane].x;
    state.notes[lane].y = catchY;
    state.notes[lane].missed = false;
  }

  let sawFlourish = false;
  const fingers = ['index', 'middle', 'ring', 'pinky'];
  for (let i = 0; i < 4; i += 1) {
    const fingerTaps = { index: 0, middle: 0, ring: 0, pinky: 0, [fingers[i]]: 0.92 };
    const res = engine.step(
      0.03,
      {
        symmetryPct: 95,
        hands: [{ palmX: 0.5, palmY: 0.55, curl: 0.2, spread: 0.4, pinch: 0.1, tilt: 0, fingerTaps }],
      },
      'camera'
    );
    assert.ok(res.events.some((e) => e.type === 'note' && e.isHit), `Expected note hit on lane ${i}`);
    if (res.events.some((e) => e.type === 'flourish')) {
      sawFlourish = true;
    }
    // Release frame between taps
    engine.step(0.03, { symmetryPct: 95, hands: [{ palmX: 0.5, palmY: 0.55, curl: 0.1, spread: 0.4, fingerTaps: { index: 0, middle: 0, ring: 0, pinky: 0 } }] }, 'camera');
  }

  assert.equal(sawFlourish, true, 'Expected 4-finger Harmony Flourish after tapping all 4 fingers');
  const snap = engine.getHudSnapshot(1);
  assert.equal(snap.notesPlayed, 4);
  assert.equal(snap.flourishesCount, 1);
  assert.ok(snap.score >= 500);

  const summary = engine.buildSessionSummary(70);
  assert.equal(summary.protocolId, 'finger-piano-ripple');
  assert.equal(summary.notesPlayed, 4);
  assert.equal(summary.flourishesCount, 1);
  assert.ok(summary.exercisesCompleted >= 0 && summary.exercisesCompleted <= 50);
  assert.ok(summary.hpHealed >= 6 && summary.endHeroHp <= 100);
});

test('Koi Pond Wrist Glide engine steers via wrist tilt, passes Lotus Gates, gathers Blossoms, and builds summary', () => {
  const engine = createKoiGlideEngine({ durationSec: 90, startingHp: 60, seed: 88 });
  const state = engine.getRenderState();

  // Place a Lotus Gate on the right (x=0.72) approaching Koi Y, plus a Golden Blossom nearby
  state.gates[0].active = true;
  state.gates[0].x = 0.72;
  state.gates[0].y = state.koiY - 0.04;
  state.gates[0].state = 'approaching';

  state.blossoms[0].active = true;
  state.blossoms[0].x = 0.78;
  state.blossoms[0].y = state.koiY - 0.02;

  let passedGate = false;
  let gotBlossom = false;

  // Steer smoothly right with wrist tilt + spread fingers for Lotus Aura
  for (let i = 0; i < 24; i += 1) {
    const res = engine.step(
      0.03,
      {
        symmetryPct: 96,
        wristTilt: 0.75,
        hands: [{ palmX: 0.65, palmY: 0.55, curl: 0.15, spread: 0.85, pinch: 0.1, tilt: 0.75 }],
      },
      'camera'
    );
    if (res.events.some((e) => e.type === 'gate')) passedGate = true;
    if (res.events.some((e) => e.type === 'blossom')) gotBlossom = true;
  }

  assert.ok(engine.getRenderState().koiX > 0.65, 'Expected Koi to steer smoothly right with positive wristTilt');
  assert.equal(passedGate, true, 'Expected Koi to pass through right Lotus Gate');
  assert.equal(gotBlossom, true, 'Expected Lotus Aura to collect nearby Golden Blossom');

  const summary = engine.buildSessionSummary(70);
  assert.equal(summary.protocolId, 'koi-pond-glide');
  assert.ok(summary.gatesPassed >= 1);
  assert.ok(summary.blossomsCollected >= 1);
  assert.ok(summary.exercisesCompleted >= 0 && summary.exercisesCompleted <= 50);
  assert.ok(summary.hpHealed >= 6 && summary.endHeroHp <= 100);
});

test('Zen Paddle Rally engine handles Solo rallies with wrist spin, Local 2P split hands, and Online Host/Guest sync', () => {
  // 1. Solo mode: paddle hit with wrist tilt imparts spin and increments rallies & rewards
  const solo = createPingPongEngine({ durationSec: 90, startingHp: 62, mode: 'solo', seed: 101 });
  const rs = solo.getRenderState();
  rs.ball.serving = false;
  rs.ball.x = rs.leftPaddle.x + 0.13;
  rs.ball.y = 0.5;
  rs.ball.vx = -0.45;
  rs.ball.vy = 0;

  let sawHit = false;
  for (let i = 0; i < 16; i += 1) {
    const res = solo.step(
      0.025,
      {
        symmetryPct: 95,
        hands: [{ palmX: 0.3, palmY: 0.51, curl: 0.1, spread: 0.35, tilt: 0.65 }],
      },
      'camera'
    );
    if (res.events.some((e) => e.type === 'paddle-hit' || e.type === 'shield-bounce')) {
      sawHit = true;
    }
  }
  assert.equal(sawHit, true, 'Expected left paddle to bounce incoming ball');
  assert.ok(rs.ball.vx > 0, 'Expected ball to rebound rightward after left paddle hit');
  assert.ok(Math.abs(rs.ball.spin) > 0.2, 'Expected wrist tilt to impart curved spin');

  const summary = solo.buildSessionSummary(70);
  assert.equal(summary.protocolId, 'zen-paddle-rally');
  assert.ok(summary.ralliesCount >= 1);
  assert.ok(summary.hpHealed >= 6 && summary.endHeroHp <= 100);

  // 2. Local 2P split camera: left hand (<0.5) steers left paddle up, right hand (>=0.5) steers right paddle down
  const local2p = createPingPongEngine({ durationSec: 90, mode: 'local2p', seed: 202 });
  for (let i = 0; i < 20; i += 1) {
    local2p.step(
      0.03,
      {
        symmetryPct: 96,
        hands: [
          { palmX: 0.25, palmY: 0.24, curl: 0.1, spread: 0.3, tilt: 0 },
          { palmX: 0.78, palmY: 0.78, curl: 0.1, spread: 0.3, tilt: 0 },
        ],
      },
      'camera'
    );
  }
  const l2s = local2p.getRenderState();
  assert.ok(l2s.leftPaddle.y < 0.32, `Expected left paddle upper court, got ${l2s.leftPaddle.y}`);
  assert.ok(l2s.rightPaddle.y > 0.68, `Expected right paddle lower court, got ${l2s.rightPaddle.y}`);

  // 3. Online Host <-> Guest network state sync
  const host = createPingPongEngine({ durationSec: 90, mode: 'online-host', seed: 303 });
  const guest = createPingPongEngine({ durationSec: 90, mode: 'online-guest', seed: 303 });

  host.applyRemoteGuestInput({ y: 0.28, tilt: -0.4, bloom: true, fist: false });
  for (let i = 0; i < 15; i += 1) {
    host.step(0.03, { hands: [{ palmX: 0.3, palmY: 0.72, curl: 0.1, spread: 0.2, tilt: 0.2 }] }, 'camera');
  }
  const netSnap = host.exportNetworkState();
  assert.ok(netSnap.ry < 0.35, 'Host should reflect remote guest paddle target');

  guest.applyRemoteHostState(netSnap);
  for (let i = 0; i < 12; i += 1) {
    guest.step(0.03, { hands: [] }, 'simulated');
  }
  assert.ok(
    Math.abs(guest.getRenderState().leftPaddle.y - netSnap.ly) < 0.08,
    'Guest should smoothly mirror host left paddle position'
  );
});

test('Sunset Coast Cruise engine handles 2-hand air wheel, 1-hand fallback, checkpoints, orbs, anti-jerkiness, and summary', () => {
  // 1. Two-hand air steering wheel clockwise turn (left hand higher -> smaller Y, right hand lower -> larger Y => steer right +)
  const rightWheel = computeAirWheelInput({
    hands: [
      { palmX: 0.32, palmY: 0.42, spread: 0.55, curl: 0.15, tilt: 0 },
      { palmX: 0.68, palmY: 0.58, spread: 0.55, curl: 0.15, tilt: 0 },
    ],
  });
  assert.equal(rightWheel.steerMode, 'two-hand');
  assert.ok(rightWheel.targetSteer > 0.5, `Expected positive right steer, got ${rightWheel.targetSteer}`);
  assert.equal(rightWheel.wantsBoost, true, 'Open palms should trigger breeze boost');

  // 2. Automatic 1-hand wrist-tilt fallback + soft-fist calm brake
  const oneHandBrake = computeAirWheelInput({
    hands: [{ palmX: 0.5, palmY: 0.5, spread: 0.1, curl: 0.78, tilt: -0.6 }],
  });
  assert.equal(oneHandBrake.steerMode, 'one-hand');
  assert.ok(oneHandBrake.targetSteer < -0.35, `Expected negative left steer from 1-hand tilt, got ${oneHandBrake.targetSteer}`);
  assert.equal(oneHandBrake.wantsBrake, true, 'Soft fist should trigger calm brake');

  // 3. Full driving step: pass Sunbeam Checkpoint Arch & collect Amber Breeze Orb
  const engine = createCoastalDriveEngine({ durationSec: 90, startingHp: 62, seed: 707 });
  const rs = engine.getRenderState();
  rs.checkpoints[0].z = 12;
  rs.checkpoints[0].laneX = 0.0;
  rs.orbs[0].z = 6;
  rs.orbs[0].laneX = 0.0;

  let passedArch = false;
  let gotOrb = false;
  for (let i = 0; i < 32; i += 1) {
    const res = engine.step(
      0.03,
      {
        symmetryPct: 96,
        isFreshFrame: true,
        sampleDtSec: 0.03,
        hands: [
          { palmX: 0.34, palmY: 0.5, spread: 0.52, curl: 0.12, tilt: 0 },
          { palmX: 0.66, palmY: 0.5, spread: 0.52, curl: 0.12, tilt: 0 },
        ],
      },
      'camera'
    );
    if (res.events.some((e) => e.type === 'checkpoint-pass')) passedArch = true;
    if (res.events.some((e) => e.type === 'orb-collect')) gotOrb = true;
  }

  assert.equal(passedArch, true, 'Expected car to pass Sunbeam Checkpoint Arch');
  assert.equal(gotOrb, true, 'Expected car to collect Amber Breeze Orb');

  // 4. Anti-jerkiness slow cue on rapid violent wheel snap
  const jerkStep = engine.step(
    0.03,
    {
      symmetryPct: 90,
      isFreshFrame: true,
      sampleDtSec: 0.03,
      hands: [
        { palmX: 0.34, palmY: 0.25, spread: 0.2, curl: 0.2, tilt: 0 },
        { palmX: 0.66, palmY: 0.78, spread: 0.2, curl: 0.2, tilt: 0 },
      ],
    },
    'camera'
  );
  assert.ok(jerkStep.events.some((e) => e.type === 'slow-cue'), 'Expected gentle slow cue on rapid wheel snap');

  const summary = engine.buildSessionSummary(70);
  assert.equal(summary.protocolId, 'sunset-coast-cruise');
  assert.ok(summary.checkpointsPassed >= 1);
  assert.ok(summary.orbsCollected >= 1);
  assert.ok(summary.distanceM > 15);
  assert.ok(summary.hpHealed >= 6 && summary.endHeroHp <= 100);
});

test('EN and MY i18n dictionaries have 100% parity for all Game Room & 5-game keys', () => {
  const enGameRoomKeys = Object.keys(MESSAGES.en).filter(
    (k) =>
      k.startsWith('gameroom.') ||
      k === 'title.gameRoomBtn' ||
      k === 'protocol.firefly-catch-bloom.name' ||
      k === 'protocol.finger-piano-ripple.name' ||
      k === 'protocol.koi-pond-glide.name' ||
      k === 'protocol.zen-paddle-rally.name' ||
      k === 'protocol.sunset-coast-cruise.name'
  );
  assert.ok(enGameRoomKeys.length >= 155, `Expected >= 155 Game Room i18n keys, got ${enGameRoomKeys.length}`);
  for (const key of enGameRoomKeys) {
    assert.ok(
      typeof MESSAGES.my[key] === 'string' && MESSAGES.my[key].length > 0,
      `Missing Myanmar translation for ${key}`
    );
  }
});
