/**
 * Physio Hack — Real-Time Day-to-Night Coastal Sky & Atmosphere System
 *
 * Pure, deterministic 24-hour celestial & lighting interpolation engine (zero DOM / Three.js imports)
 * that maps the user's real-time local clock (or an optional preview hour) into smooth
 * coastal sky colors, sun/moon arcs, starfield opacity, ocean shimmer, and evening car headlights.
 */

export const SKY_MODES = Object.freeze([
  { id: 'auto', fixedHour: null, i18nKey: 'gameroom.sky.auto' },
  { id: 'morning', fixedHour: 9.5, i18nKey: 'gameroom.sky.morning' },
  { id: 'midday', fixedHour: 13.0, i18nKey: 'gameroom.sky.day' },
  { id: 'sunset', fixedHour: 18.3, i18nKey: 'gameroom.sky.sunset' },
  { id: 'evening', fixedHour: 19.7, i18nKey: 'gameroom.sky.evening' },
  { id: 'night', fixedHour: 22.0, i18nKey: 'gameroom.sky.night' },
]);

/**
 * Convert a 6-digit hex string (e.g. '#f7bc7e') to normalized [r, g, b] in 0..1.
 */
export function hexToRgbNorm(hex) {
  const clean = String(hex || '#000000').replace('#', '').trim();
  const parsed = Number.parseInt(clean, 16);
  if (!Number.isFinite(parsed)) return [0, 0, 0];
  return [
    ((parsed >> 16) & 255) / 255,
    ((parsed >> 8) & 255) / 255,
    (parsed & 255) / 255,
  ];
}

function rgbNormToHex(rgb) {
  const r = Math.round(clamp01(rgb[0]) * 255);
  const g = Math.round(clamp01(rgb[1]) * 255);
  const b = Math.round(clamp01(rgb[2]) * 255);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(a, b, t) {
  return [
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
  ];
}

function smoothStepT(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

/**
 * Cyclic 24-hour coastal atmosphere keyframes (calibrated for Three.js ACESFilmic + SRGB).
 * Evening & night stops preserve calm coastal readability (deep indigo + silver moonlight +
 * warm headlight beams) rather than pitch-black darkness.
 */
const SKY_KEYFRAMES = [
  {
    hour: 0.0, // Midnight — calm starlit ocean night
    zenith: hexToRgbNorm('#070d20'),
    midSky: hexToRgbNorm('#101c39'),
    horizon: hexToRgbNorm('#1f3254'),
    groundGlow: hexToRgbNorm('#15243c'),
    fog: hexToRgbNorm('#1d2e4c'),
    fogDensity: 0.0052,
    cloudColor: hexToRgbNorm('#364d75'),
    cloudOpacity: 0.22,
    sunElevationDeg: -42,
    sunAzimuthX: -0.45,
    sunDiskOpacity: 0,
    sunColor: hexToRgbNorm('#ffcf87'),
    sunGlowStrength: 0,
    moonElevationDeg: 16.5,
    moonAzimuthX: -0.15,
    moonOpacity: 0.98,
    starOpacity: 0.96,
    keyLightColor: hexToRgbNorm('#9bc4ff'),
    keyLightIntensity: 0.74,
    hemiSkyColor: hexToRgbNorm('#2c477d'),
    hemiGroundColor: hexToRgbNorm('#162336'),
    hemiIntensity: 0.48,
    envIntensity: 0.36,
    exposure: 1.0,
    oceanColor: hexToRgbNorm('#091f33'),
    shimmerColor: hexToRgbNorm('#b8d9ff'),
    shimmerOpacity: 0.56,
    headlightStrength: 1.0,
    archEmissiveBoost: 1.9,
    terrainTint: [0.46, 0.54, 0.72],
  },
  {
    hour: 5.0, // Pre-Dawn Indigo Blue Hour
    zenith: hexToRgbNorm('#121a3d'),
    midSky: hexToRgbNorm('#2e2f5f'),
    horizon: hexToRgbNorm('#735073'),
    groundGlow: hexToRgbNorm('#3e3252'),
    fog: hexToRgbNorm('#5b4666'),
    fogDensity: 0.0056,
    cloudColor: hexToRgbNorm('#9e748d'),
    cloudOpacity: 0.3,
    sunElevationDeg: -8,
    sunAzimuthX: 0.24,
    sunDiskOpacity: 0.06,
    sunColor: hexToRgbNorm('#ffb88c'),
    sunGlowStrength: 0.24,
    moonElevationDeg: 14,
    moonAzimuthX: -0.48,
    moonOpacity: 0.48,
    starOpacity: 0.42,
    keyLightColor: hexToRgbNorm('#c2b2eb'),
    keyLightIntensity: 1.08,
    hemiSkyColor: hexToRgbNorm('#5d64a6'),
    hemiGroundColor: hexToRgbNorm('#463854'),
    hemiIntensity: 0.72,
    envIntensity: 0.56,
    exposure: 1.05,
    oceanColor: hexToRgbNorm('#123a57'),
    shimmerColor: hexToRgbNorm('#e6a9b8'),
    shimmerOpacity: 0.28,
    headlightStrength: 0.78,
    archEmissiveBoost: 1.58,
    terrainTint: [0.7, 0.67, 0.8],
  },
  {
    hour: 6.4, // Coastal Dawn / Sunrise
    zenith: hexToRgbNorm('#2c558f'),
    midSky: hexToRgbNorm('#d67f7c'),
    horizon: hexToRgbNorm('#fcc58d'),
    groundGlow: hexToRgbNorm('#ebb48c'),
    fog: hexToRgbNorm('#f2ba8d'),
    fogDensity: 0.0054,
    cloudColor: hexToRgbNorm('#ffe0bd'),
    cloudOpacity: 0.34,
    sunElevationDeg: 9,
    sunAzimuthX: 0.28,
    sunDiskOpacity: 0.94,
    sunColor: hexToRgbNorm('#ffe09e'),
    sunGlowStrength: 0.82,
    moonElevationDeg: -8,
    moonAzimuthX: -0.58,
    moonOpacity: 0.02,
    starOpacity: 0.0,
    keyLightColor: hexToRgbNorm('#ffd39e'),
    keyLightIntensity: 1.9,
    hemiSkyColor: hexToRgbNorm('#b8c8ff'),
    hemiGroundColor: hexToRgbNorm('#d99f71'),
    hemiIntensity: 0.88,
    envIntensity: 0.84,
    exposure: 1.07,
    oceanColor: hexToRgbNorm('#186e82'),
    shimmerColor: hexToRgbNorm('#fde49c'),
    shimmerOpacity: 0.4,
    headlightStrength: 0.22,
    archEmissiveBoost: 1.24,
    terrainTint: [0.98, 0.94, 0.9],
  },
  {
    hour: 9.5, // Bright Coastal Morning
    zenith: hexToRgbNorm('#1d6db8'),
    midSky: hexToRgbNorm('#5ba9e6'),
    horizon: hexToRgbNorm('#c5e8f8'),
    groundGlow: hexToRgbNorm('#d8edf5'),
    fog: hexToRgbNorm('#bedff0'),
    fogDensity: 0.0044,
    cloudColor: hexToRgbNorm('#ffffff'),
    cloudOpacity: 0.36,
    sunElevationDeg: 36,
    sunAzimuthX: 0.16,
    sunDiskOpacity: 0.9,
    sunColor: hexToRgbNorm('#fff6d6'),
    sunGlowStrength: 0.56,
    moonElevationDeg: -34,
    moonAzimuthX: -0.35,
    moonOpacity: 0.0,
    starOpacity: 0.0,
    keyLightColor: hexToRgbNorm('#fff4de'),
    keyLightIntensity: 2.32,
    hemiSkyColor: hexToRgbNorm('#bae6fd'),
    hemiGroundColor: hexToRgbNorm('#e5cba6'),
    hemiIntensity: 1.04,
    envIntensity: 1.0,
    exposure: 1.03,
    oceanColor: hexToRgbNorm('#0e85a1'),
    shimmerColor: hexToRgbNorm('#fff7d6'),
    shimmerOpacity: 0.26,
    headlightStrength: 0.0,
    archEmissiveBoost: 1.0,
    terrainTint: [1.06, 1.03, 0.98],
  },
  {
    hour: 13.2, // Radiant Coastal Midday
    zenith: hexToRgbNorm('#125ba8'),
    midSky: hexToRgbNorm('#499be0'),
    horizon: hexToRgbNorm('#bfe4f5'),
    groundGlow: hexToRgbNorm('#d6ebf4'),
    fog: hexToRgbNorm('#b8dced'),
    fogDensity: 0.0041,
    cloudColor: hexToRgbNorm('#ffffff'),
    cloudOpacity: 0.34,
    sunElevationDeg: 58,
    sunAzimuthX: -0.06,
    sunDiskOpacity: 0.85,
    sunColor: hexToRgbNorm('#fffbe8'),
    sunGlowStrength: 0.45,
    moonElevationDeg: -56,
    moonAzimuthX: 0.05,
    moonOpacity: 0.0,
    starOpacity: 0.0,
    keyLightColor: hexToRgbNorm('#fffaf0'),
    keyLightIntensity: 2.45,
    hemiSkyColor: hexToRgbNorm('#c9ecff'),
    hemiGroundColor: hexToRgbNorm('#ebd2ac'),
    hemiIntensity: 1.1,
    envIntensity: 1.05,
    exposure: 1.01,
    oceanColor: hexToRgbNorm('#0c7d9b'),
    shimmerColor: hexToRgbNorm('#ffffff'),
    shimmerOpacity: 0.22,
    headlightStrength: 0.0,
    archEmissiveBoost: 0.96,
    terrainTint: [1.08, 1.05, 1.0],
  },
  {
    hour: 16.6, // Late Afternoon Coastal Glow
    zenith: hexToRgbNorm('#1d5a9e'),
    midSky: hexToRgbNorm('#79a7cf'),
    horizon: hexToRgbNorm('#f4d0a4'),
    groundGlow: hexToRgbNorm('#ecd0a8'),
    fog: hexToRgbNorm('#ecc89f'),
    fogDensity: 0.0048,
    cloudColor: hexToRgbNorm('#fff0d6'),
    cloudOpacity: 0.34,
    sunElevationDeg: 25,
    sunAzimuthX: -0.22,
    sunDiskOpacity: 0.94,
    sunColor: hexToRgbNorm('#ffebba'),
    sunGlowStrength: 0.7,
    moonElevationDeg: -26,
    moonAzimuthX: 0.28,
    moonOpacity: 0.0,
    starOpacity: 0.0,
    keyLightColor: hexToRgbNorm('#ffe2b0'),
    keyLightIntensity: 2.22,
    hemiSkyColor: hexToRgbNorm('#b8d4f8'),
    hemiGroundColor: hexToRgbNorm('#e0b584'),
    hemiIntensity: 0.96,
    envIntensity: 0.95,
    exposure: 1.05,
    oceanColor: hexToRgbNorm('#12738c'),
    shimmerColor: hexToRgbNorm('#ffe6a8'),
    shimmerOpacity: 0.32,
    headlightStrength: 0.0,
    archEmissiveBoost: 1.12,
    terrainTint: [1.03, 0.99, 0.94],
  },
  {
    hour: 18.3, // Signature Golden Hour Sunset
    zenith: hexToRgbNorm('#1d2246'),
    midSky: hexToRgbNorm('#a74b63'),
    horizon: hexToRgbNorm('#f7bc7e'),
    groundGlow: hexToRgbNorm('#e9b189'),
    fog: hexToRgbNorm('#f2b086'),
    fogDensity: 0.0056,
    cloudColor: hexToRgbNorm('#ffe0ba'),
    cloudOpacity: 0.36,
    sunElevationDeg: 8.5,
    sunAzimuthX: -0.25,
    sunDiskOpacity: 1.0,
    sunColor: hexToRgbNorm('#ffe4a0'),
    sunGlowStrength: 0.95,
    moonElevationDeg: -6,
    moonAzimuthX: 0.32,
    moonOpacity: 0.04,
    starOpacity: 0.03,
    keyLightColor: hexToRgbNorm('#ffcb8c'),
    keyLightIntensity: 2.05,
    hemiSkyColor: hexToRgbNorm('#a5b4fc'),
    hemiGroundColor: hexToRgbNorm('#d99b66'),
    hemiIntensity: 0.85,
    envIntensity: 0.85,
    exposure: 1.08,
    oceanColor: hexToRgbNorm('#16697a'),
    shimmerColor: hexToRgbNorm('#fbd38d'),
    shimmerOpacity: 0.4,
    headlightStrength: 0.34,
    archEmissiveBoost: 1.38,
    terrainTint: [1.0, 0.95, 0.9],
  },
  {
    hour: 19.65, // Evening Twilight Dusk
    zenith: hexToRgbNorm('#101738'),
    midSky: hexToRgbNorm('#3c2f61'),
    horizon: hexToRgbNorm('#a65268'),
    groundGlow: hexToRgbNorm('#3e2e4f'),
    fog: hexToRgbNorm('#4f3b5f'),
    fogDensity: 0.0058,
    cloudColor: hexToRgbNorm('#bd778f'),
    cloudOpacity: 0.3,
    sunElevationDeg: -7,
    sunAzimuthX: -0.34,
    sunDiskOpacity: 0.05,
    sunColor: hexToRgbNorm('#ff9e78'),
    sunGlowStrength: 0.28,
    moonElevationDeg: 14.5,
    moonAzimuthX: -0.17,
    moonOpacity: 0.74,
    starOpacity: 0.65,
    keyLightColor: hexToRgbNorm('#b2a6eb'),
    keyLightIntensity: 0.94,
    hemiSkyColor: hexToRgbNorm('#4f5799'),
    hemiGroundColor: hexToRgbNorm('#302642'),
    hemiIntensity: 0.58,
    envIntensity: 0.46,
    exposure: 1.03,
    oceanColor: hexToRgbNorm('#0e2d4a'),
    shimmerColor: hexToRgbNorm('#e8b2d4'),
    shimmerOpacity: 0.48,
    headlightStrength: 0.9,
    archEmissiveBoost: 1.75,
    terrainTint: [0.58, 0.57, 0.74],
  },
  {
    hour: 21.25, // Starlit Coastal Night
    zenith: hexToRgbNorm('#070d20'),
    midSky: hexToRgbNorm('#111e3d'),
    horizon: hexToRgbNorm('#1f3457'),
    groundGlow: hexToRgbNorm('#14223a'),
    fog: hexToRgbNorm('#1b2c4a'),
    fogDensity: 0.0053,
    cloudColor: hexToRgbNorm('#324a73'),
    cloudOpacity: 0.22,
    sunElevationDeg: -26,
    sunAzimuthX: -0.42,
    sunDiskOpacity: 0,
    sunColor: hexToRgbNorm('#ffcf87'),
    sunGlowStrength: 0,
    moonElevationDeg: 16.0,
    moonAzimuthX: -0.15,
    moonOpacity: 0.96,
    starOpacity: 0.95,
    keyLightColor: hexToRgbNorm('#9ec6ff'),
    keyLightIntensity: 0.76,
    hemiSkyColor: hexToRgbNorm('#2e4980'),
    hemiGroundColor: hexToRgbNorm('#172538'),
    hemiIntensity: 0.5,
    envIntensity: 0.38,
    exposure: 1.01,
    oceanColor: hexToRgbNorm('#0a2136'),
    shimmerColor: hexToRgbNorm('#b8d9ff'),
    shimmerOpacity: 0.58,
    headlightStrength: 1.0,
    archEmissiveBoost: 1.9,
    terrainTint: [0.48, 0.55, 0.73],
  },
];

/**
 * Wrap any numeric hour smoothly into [0, 24).
 */
export function normalizeHour(hour) {
  const numeric = Number(hour);
  if (!Number.isFinite(numeric)) return 18.3;
  return ((numeric % 24) + 24) % 24;
}

/**
 * Return local decimal clock hour in [0, 24) from a Date instance.
 */
export function getLocalDecimalHour(date = new Date()) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  return normalizeHour(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600);
}

/**
 * Parse an optional `?skyHour=<0..24>` query string override (returns null if absent/invalid).
 */
export function parseSkyHourOverride(search = '') {
  if (!search || typeof search !== 'string') return null;
  try {
    const query = search.startsWith('?') ? search.slice(1) : search;
    const params = new URLSearchParams(query);
    const raw = params.get('skyHour');
    if (raw === null || raw.trim() === '') return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return null;
    return normalizeHour(parsed);
  } catch {
    return null;
  }
}

/**
 * Classify a 24-hour decimal clock time into a human-friendly sky phase ID.
 */
export function classifySkyPhase(hour) {
  const h = normalizeHour(hour);
  if (h >= 5.25 && h < 7.5) return 'dawn';
  if (h >= 7.5 && h < 11.25) return 'morning';
  if (h >= 11.25 && h < 17.0) return 'day';
  if (h >= 17.0 && h < 19.0) return 'sunset';
  if (h >= 19.0 && h < 20.6) return 'evening';
  return 'night';
}

/**
 * Format decimal hour (e.g. 19.75 -> "7:45 PM", 8.05 -> "8:03 AM").
 */
export function formatClockTime(hour) {
  const hNorm = normalizeHour(hour);
  const totalMinutes = Math.round(hNorm * 60) % (24 * 60);
  const h24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

/**
 * Resolve the next sky mode in the interactive cycle (`auto -> morning -> midday -> sunset -> evening -> night -> auto`).
 */
export function getNextSkyMode(currentModeId) {
  const idx = SKY_MODES.findIndex((m) => m.id === currentModeId);
  if (idx < 0) return SKY_MODES[0];
  return SKY_MODES[(idx + 1) % SKY_MODES.length];
}

/**
 * Shortest signed angular difference in hours across the 24-hour clock (-12..+12).
 */
export function shortestHourDelta(fromHour, toHour) {
  const a = normalizeHour(fromHour);
  const b = normalizeHour(toHour);
  let diff = b - a;
  if (diff > 12) diff -= 24;
  if (diff < -12) diff += 24;
  return diff;
}

/**
 * Compute full interpolated coastal sky, celestial, ocean, and vehicle lighting state for any hour (0..24).
 */
export function computeCoastalSkyState(hourOfDay) {
  const h = normalizeHour(hourOfDay);
  const count = SKY_KEYFRAMES.length;

  let prev = SKY_KEYFRAMES[count - 1];
  let next = SKY_KEYFRAMES[0];
  let span = 24 - prev.hour + next.hour;
  let offset = h >= prev.hour ? h - prev.hour : 24 - prev.hour + h;

  for (let i = 0; i < count - 1; i += 1) {
    const a = SKY_KEYFRAMES[i];
    const b = SKY_KEYFRAMES[i + 1];
    if (h >= a.hour && h <= b.hour) {
      prev = a;
      next = b;
      span = Math.max(0.0001, b.hour - a.hour);
      offset = h - a.hour;
      break;
    }
  }

  const t = smoothStepT(offset / span);
  const zenithColor = lerpRgb(prev.zenith, next.zenith, t);
  const midSkyColor = lerpRgb(prev.midSky, next.midSky, t);
  const horizonColor = lerpRgb(prev.horizon, next.horizon, t);
  const groundGlowColor = lerpRgb(prev.groundGlow, next.groundGlow, t);
  const fogColor = lerpRgb(prev.fog, next.fog, t);
  const cloudColor = lerpRgb(prev.cloudColor, next.cloudColor, t);
  const sunColor = lerpRgb(prev.sunColor, next.sunColor, t);
  const keyLightColor = lerpRgb(prev.keyLightColor, next.keyLightColor, t);
  const hemiSkyColor = lerpRgb(prev.hemiSkyColor, next.hemiSkyColor, t);
  const hemiGroundColor = lerpRgb(prev.hemiGroundColor, next.hemiGroundColor, t);
  const oceanColor = lerpRgb(prev.oceanColor, next.oceanColor, t);
  const shimmerColor = lerpRgb(prev.shimmerColor, next.shimmerColor, t);
  const terrainTint = lerpRgb(prev.terrainTint, next.terrainTint, t);

  const sunElevationDeg = lerp(prev.sunElevationDeg, next.sunElevationDeg, t);
  const sunAzimuthX = lerp(prev.sunAzimuthX, next.sunAzimuthX, t);
  const moonElevationDeg = lerp(prev.moonElevationDeg, next.moonElevationDeg, t);
  const moonAzimuthX = lerp(prev.moonAzimuthX, next.moonAzimuthX, t);
  const phaseId = classifySkyPhase(h);
  const headlightStrength = clamp01(lerp(prev.headlightStrength, next.headlightStrength, t));
  const starOpacity = clamp01(lerp(prev.starOpacity, next.starOpacity, t));
  const moonOpacity = clamp01(lerp(prev.moonOpacity, next.moonOpacity, t));
  const sunDiskOpacity = clamp01(lerp(prev.sunDiskOpacity, next.sunDiskOpacity, t));

  return {
    hour: h,
    phaseId,
    clockLabel: formatClockTime(h),
    isNightOrEvening: phaseId === 'evening' || phaseId === 'night',
    zenithColor,
    midSkyColor,
    horizonColor,
    groundGlowColor,
    fogColor,
    fogHex: rgbNormToHex(fogColor),
    fogDensity: lerp(prev.fogDensity, next.fogDensity, t),
    cloudColor,
    cloudOpacity: clamp01(lerp(prev.cloudOpacity, next.cloudOpacity, t)),
    sunElevationDeg,
    sunAzimuthX,
    sunDiskOpacity,
    sunColor,
    sunGlowStrength: clamp01(lerp(prev.sunGlowStrength, next.sunGlowStrength, t)),
    moonElevationDeg,
    moonAzimuthX,
    moonOpacity,
    starOpacity,
    keyLightColor,
    keyLightIntensity: lerp(prev.keyLightIntensity, next.keyLightIntensity, t),
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity: lerp(prev.hemiIntensity, next.hemiIntensity, t),
    envIntensity: lerp(prev.envIntensity, next.envIntensity, t),
    exposure: lerp(prev.exposure, next.exposure, t),
    oceanColor,
    shimmerColor,
    shimmerOpacity: clamp01(lerp(prev.shimmerOpacity, next.shimmerOpacity, t)),
    headlightStrength,
    archEmissiveBoost: lerp(prev.archEmissiveBoost, next.archEmissiveBoost, t),
    terrainTint,
  };
}
