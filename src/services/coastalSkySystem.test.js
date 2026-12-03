import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SKY_MODES,
  normalizeHour,
  getLocalDecimalHour,
  parseSkyHourOverride,
  classifySkyPhase,
  formatClockTime,
  getNextSkyMode,
  shortestHourDelta,
  computeCoastalSkyState,
} from './coastalSkySystem.js';

test('normalizeHour wraps negative and overflow hours into [0, 24)', () => {
  assert.equal(normalizeHour(0), 0);
  assert.equal(normalizeHour(24), 0);
  assert.equal(normalizeHour(-1.5), 22.5);
  assert.equal(normalizeHour(26.25), 2.25);
});

test('getLocalDecimalHour converts Date hours, minutes, and seconds cleanly', () => {
  const sample = new Date(2026, 5, 15, 19, 30, 0);
  assert.ok(Math.abs(getLocalDecimalHour(sample) - 19.5) < 0.001);
});

test('parseSkyHourOverride parses valid ?skyHour query values and ignores invalid ones', () => {
  assert.equal(parseSkyHourOverride('?autostart=drive&skyHour=21.5'), 21.5);
  assert.equal(parseSkyHourOverride('?skyHour=0'), 0);
  assert.equal(parseSkyHourOverride('?skyHour=25'), 1);
  assert.equal(parseSkyHourOverride('?autostart=drive'), null);
  assert.equal(parseSkyHourOverride('?skyHour=abc'), null);
  assert.equal(parseSkyHourOverride(''), null);
});

test('classifySkyPhase covers all 6 coastal phases accurately', () => {
  assert.equal(classifySkyPhase(2.0), 'night');
  assert.equal(classifySkyPhase(6.2), 'dawn');
  assert.equal(classifySkyPhase(9.5), 'morning');
  assert.equal(classifySkyPhase(13.0), 'day');
  assert.equal(classifySkyPhase(18.2), 'sunset');
  assert.equal(classifySkyPhase(19.7), 'evening');
  assert.equal(classifySkyPhase(22.5), 'night');
});

test('computeCoastalSkyState wraps smoothly across midnight (23.98 -> 0.02) without sudden jump', () => {
  const late = computeCoastalSkyState(23.98);
  const early = computeCoastalSkyState(0.02);
  for (let c = 0; c < 3; c += 1) {
    assert.ok(Math.abs(late.zenithColor[c] - early.zenithColor[c]) < 0.02);
    assert.ok(Math.abs(late.horizonColor[c] - early.horizonColor[c]) < 0.02);
    assert.ok(Math.abs(late.fogColor[c] - early.fogColor[c]) < 0.02);
  }
  assert.ok(Math.abs(late.starOpacity - early.starOpacity) < 0.02);
  assert.ok(Math.abs(late.headlightStrength - early.headlightStrength) < 0.02);
});

test('midday vs evening vs night lighting, stars, moon, and headlights behave realistically', () => {
  const midday = computeCoastalSkyState(13.0);
  const sunset = computeCoastalSkyState(18.3);
  const evening = computeCoastalSkyState(19.65);
  const night = computeCoastalSkyState(22.0);

  // Midday: bright sun, no stars, no moon, headlights off
  assert.equal(midday.phaseId, 'day');
  assert.equal(midday.headlightStrength, 0);
  assert.equal(midday.starOpacity, 0);
  assert.equal(midday.moonOpacity, 0);
  assert.ok(midday.sunDiskOpacity > 0.8);
  assert.ok(midday.keyLightIntensity > 2.2);

  // Sunset: low warm sun, golden horizon, headlights warming up
  assert.equal(sunset.phaseId, 'sunset');
  assert.ok(sunset.sunDiskOpacity > 0.9);
  assert.ok(sunset.horizonColor[0] > sunset.horizonColor[2], 'sunset horizon should be warmer red/gold than blue');
  assert.ok(sunset.headlightStrength > 0.2 && sunset.headlightStrength < 0.6);

  // Evening dusk: headlights engaged, stars & moon emerging
  assert.equal(evening.phaseId, 'evening');
  assert.ok(evening.headlightStrength > 0.8);
  assert.ok(evening.starOpacity > 0.45);
  assert.ok(evening.moonOpacity > 0.5);

  // Deep night: full headlights, vivid stars & moon, sun hidden, boosted checkpoint glow
  assert.equal(night.phaseId, 'night');
  assert.ok(night.headlightStrength >= 0.95);
  assert.ok(night.starOpacity >= 0.9);
  assert.ok(night.moonOpacity >= 0.9);
  assert.equal(night.sunDiskOpacity, 0);
  assert.ok(night.archEmissiveBoost > midday.archEmissiveBoost);
  assert.ok(night.exposure >= 0.95 && night.exposure <= 1.15);
});

test('formatClockTime, shortestHourDelta, and getNextSkyMode behave predictably', () => {
  assert.equal(formatClockTime(0), '12:00 AM');
  assert.equal(formatClockTime(13.5), '1:30 PM');
  assert.equal(formatClockTime(19.75), '7:45 PM');
  assert.ok(Math.abs(shortestHourDelta(23, 1) - 2) < 0.001);
  assert.ok(Math.abs(shortestHourDelta(1, 23) + 2) < 0.001);
  assert.equal(getNextSkyMode('auto').id, SKY_MODES[1].id);
  assert.equal(getNextSkyMode(SKY_MODES[SKY_MODES.length - 1].id).id, 'auto');
});
