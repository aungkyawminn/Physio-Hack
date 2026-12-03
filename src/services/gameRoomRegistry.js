/**
 * Physio Hack — Extensible Game Room Catalog, Filtering & Per-Game Personal Bests
 * Pure JavaScript module (zero Vue/DOM coupling) so future games plug in cleanly.
 */

const STORAGE_PREFIX = 'physiohack.gameroom.bests.v1.';

export const GAME_ROOM_FILTERS = [
  { id: 'all', labelKey: 'gameroom.filter.all' },
  { id: 'shoulders', labelKey: 'gameroom.filter.shoulders' },
  { id: 'eyes', labelKey: 'gameroom.filter.eyes' },
  { id: 'circulation', labelKey: 'gameroom.filter.circulation' },
  { id: 'agility', labelKey: 'gameroom.filter.agility' },
  { id: 'wrist', labelKey: 'gameroom.filter.wrist' },
  { id: 'multiplayer', labelKey: 'gameroom.filter.multiplayer' },
];

export const GAME_ROOM_CATALOG = [
  {
    id: 'firefly-catch-bloom',
    protocolId: 'firefly-catch-bloom',
    emblemId: 'firefly-catch-bloom',
    status: 'playable',
    category: 'circulation',
    tags: ['circulation', 'hand-pump', 'pinch', 'solo'],
    supportsMultiplayer: false,
    playerLabelKey: 'gameroom.players.solo',
    focusLabelKey: 'gameroom.focus.circulation',
    durationSec: 90,
    metValue: 1.8,
    soundtrackId: 'firefly-nocturne',
    accent: 'emerald',
    titleKey: 'gameroom.game.firefly.title',
    taglineKey: 'gameroom.game.firefly.tagline',
    benefitsKey: 'gameroom.game.firefly.benefits',
    soundtrackTitleKey: 'gameroom.bgm.fireflyNocturne',
    soundtrackDescKey: 'gameroom.bgm.fireflyNocturneDesc',
    gestures: [
      { id: 'fist', labelKey: 'gameroom.gesture.fist', descKey: 'gameroom.gesture.fistDesc', keyHint: 'F' },
      { id: 'bloom', labelKey: 'gameroom.gesture.bloom', descKey: 'gameroom.gesture.bloomDesc', keyHint: 'G' },
      { id: 'pinch', labelKey: 'gameroom.gesture.pinch', descKey: 'gameroom.gesture.pinchDesc', keyHint: 'Space' },
      { id: 'wave', labelKey: 'gameroom.gesture.wave', descKey: 'gameroom.gesture.waveDesc', keyHint: 'A / D' },
    ],
  },
  {
    id: 'finger-piano-ripple',
    protocolId: 'finger-piano-ripple',
    emblemId: 'finger-piano-ripple',
    status: 'playable',
    category: 'agility',
    tags: ['agility', 'circulation', 'finger-taps', 'solo'],
    supportsMultiplayer: false,
    playerLabelKey: 'gameroom.players.solo',
    focusLabelKey: 'gameroom.focus.agility',
    durationSec: 90,
    metValue: 1.6,
    soundtrackId: 'piano-waltz',
    accent: 'sky',
    titleKey: 'gameroom.game.pianoRipple.title',
    taglineKey: 'gameroom.game.pianoRipple.tagline',
    benefitsKey: 'gameroom.game.pianoRipple.benefits',
    soundtrackTitleKey: 'gameroom.bgm.pianoWaltz',
    soundtrackDescKey: 'gameroom.bgm.pianoWaltzDesc',
    gestures: [
      { id: 'index', labelKey: 'gameroom.gesture.tapIndex', descKey: 'gameroom.gesture.tapIndexDesc', keyHint: '1' },
      { id: 'middle', labelKey: 'gameroom.gesture.tapMiddle', descKey: 'gameroom.gesture.tapMiddleDesc', keyHint: '2' },
      { id: 'ring', labelKey: 'gameroom.gesture.tapRing', descKey: 'gameroom.gesture.tapRingDesc', keyHint: '3' },
      { id: 'pinky', labelKey: 'gameroom.gesture.tapPinky', descKey: 'gameroom.gesture.tapPinkyDesc', keyHint: '4' },
    ],
  },
  {
    id: 'koi-pond-glide',
    protocolId: 'koi-pond-glide',
    emblemId: 'koi-pond-glide',
    status: 'playable',
    category: 'wrist',
    tags: ['wrist', 'circulation', 'tendon-glide', 'solo'],
    supportsMultiplayer: false,
    playerLabelKey: 'gameroom.players.solo',
    focusLabelKey: 'gameroom.focus.wrist',
    durationSec: 90,
    metValue: 1.7,
    soundtrackId: 'koto-drift',
    accent: 'amber',
    titleKey: 'gameroom.game.koiGlide.title',
    taglineKey: 'gameroom.game.koiGlide.tagline',
    benefitsKey: 'gameroom.game.koiGlide.benefits',
    soundtrackTitleKey: 'gameroom.bgm.kotoDrift',
    soundtrackDescKey: 'gameroom.bgm.kotoDriftDesc',
    gestures: [
      { id: 'left', labelKey: 'gameroom.gesture.koiLeft', descKey: 'gameroom.gesture.koiLeftDesc', keyHint: 'A' },
      { id: 'right', labelKey: 'gameroom.gesture.koiRight', descKey: 'gameroom.gesture.koiRightDesc', keyHint: 'D' },
      { id: 'bloom', labelKey: 'gameroom.gesture.koiAura', descKey: 'gameroom.gesture.koiAuraDesc', keyHint: 'G' },
      { id: 'flow', labelKey: 'gameroom.gesture.koiCalm', descKey: 'gameroom.gesture.koiCalmDesc', keyHint: 'Flow' },
    ],
  },
  {
    id: 'zen-paddle-rally',
    protocolId: 'zen-paddle-rally',
    emblemId: 'zen-paddle-rally',
    status: 'playable',
    category: 'multiplayer',
    tags: ['multiplayer', 'wrist', 'circulation', 'ping-pong', 'rally', '2p', 'online'],
    supportsMultiplayer: true,
    playerLabelKey: 'gameroom.players.multi',
    focusLabelKey: 'gameroom.focus.multiplayer',
    durationSec: 90,
    metValue: 1.9,
    soundtrackId: 'bamboo-rally',
    accent: 'coral',
    titleKey: 'gameroom.game.pingPong.title',
    taglineKey: 'gameroom.game.pingPong.tagline',
    benefitsKey: 'gameroom.game.pingPong.benefits',
    soundtrackTitleKey: 'gameroom.bgm.bambooRally',
    soundtrackDescKey: 'gameroom.bgm.bambooRallyDesc',
    modes: ['solo', 'local2p', 'online'],
    gestures: [
      { id: 'glide', labelKey: 'gameroom.gesture.ppGlide', descKey: 'gameroom.gesture.ppGlideDesc', keyHint: 'W / S' },
      { id: 'spin', labelKey: 'gameroom.gesture.ppSpin', descKey: 'gameroom.gesture.ppSpinDesc', keyHint: 'A / D' },
      { id: 'shield', labelKey: 'gameroom.gesture.ppShield', descKey: 'gameroom.gesture.ppShieldDesc', keyHint: 'G' },
      { id: 'serve', labelKey: 'gameroom.gesture.ppServe', descKey: 'gameroom.gesture.ppServeDesc', keyHint: 'F' },
    ],
  },
  {
    id: 'sunset-coast-cruise',
    protocolId: 'sunset-coast-cruise',
    emblemId: 'sunset-coast-cruise',
    status: 'playable',
    is3D: true,
    category: 'wrist',
    tags: ['wrist', 'circulation', 'posture', 'shoulder', 'driving', 'car', '3d', 'solo'],
    supportsMultiplayer: false,
    playerLabelKey: 'gameroom.players.solo3d',
    focusLabelKey: 'gameroom.focus.postureFlow',
    durationSec: 90,
    metValue: 1.9,
    soundtrackId: 'coastal-cruise',
    accent: 'sunset',
    titleKey: 'gameroom.game.coastalDrive.title',
    taglineKey: 'gameroom.game.coastalDrive.tagline',
    benefitsKey: 'gameroom.game.coastalDrive.benefits',
    soundtrackTitleKey: 'gameroom.bgm.coastalCruise',
    soundtrackDescKey: 'gameroom.bgm.coastalCruiseDesc',
    gestures: [
      { id: 'wheel', labelKey: 'gameroom.gesture.driveWheel', descKey: 'gameroom.gesture.driveWheelDesc', keyHint: 'A / D' },
      { id: 'onehand', labelKey: 'gameroom.gesture.driveOneHand', descKey: 'gameroom.gesture.driveOneHandDesc', keyHint: '← / →' },
      { id: 'boost', labelKey: 'gameroom.gesture.driveBoost', descKey: 'gameroom.gesture.driveBoostDesc', keyHint: 'W / Space' },
      { id: 'brake', labelKey: 'gameroom.gesture.driveBrake', descKey: 'gameroom.gesture.driveBrakeDesc', keyHint: 'S / F' },
    ],
  },
  {
    id: 'horizon-lantern-gaze',
    protocolId: 'horizon-lantern-gaze',
    emblemId: 'horizon-lantern-gaze',
    status: 'playable',
    category: 'eyes',
    tags: ['eyes', 'focus', 'blink', 'gaze', 'relax', 'solo'],
    supportsMultiplayer: false,
    playerLabelKey: 'gameroom.players.solo',
    focusLabelKey: 'gameroom.focus.eyes',
    durationSec: 90,
    metValue: 1.2,
    soundtrackId: 'twilight-horizon',
    accent: 'amber',
    titleKey: 'gameroom.game.horizonGaze.title',
    taglineKey: 'gameroom.game.horizonGaze.tagline',
    benefitsKey: 'gameroom.game.horizonGaze.benefits',
    soundtrackTitleKey: 'gameroom.bgm.twilightHorizon',
    soundtrackDescKey: 'gameroom.bgm.twilightHorizonDesc',
    gestures: [
      { id: 'gazeTrack', labelKey: 'gameroom.gesture.gazeTrack', descKey: 'gameroom.gesture.gazeTrackDesc', keyHint: 'A / D' },
      { id: 'slowBlink', labelKey: 'gameroom.gesture.gazeBlink', descKey: 'gameroom.gesture.gazeBlinkDesc', keyHint: 'Space' },
      { id: 'headStill', labelKey: 'gameroom.gesture.gazeStill', descKey: 'gameroom.gesture.gazeStillDesc', keyHint: 'Still' },
      { id: 'gentlePace', labelKey: 'gameroom.gesture.gazePace', descKey: 'gameroom.gesture.gazePaceDesc', keyHint: 'G' },
    ],
  },
  {
    id: 'zen-bamboo-archery',
    protocolId: 'zen-bamboo-archery',
    emblemId: 'zen-bamboo-archery',
    status: 'playable',
    category: 'shoulders',
    tags: ['shoulders', 'chest', 'posture', 'scapular', 'archery', 'bamboo', 'upper-back', 'solo'],
    supportsMultiplayer: false,
    playerLabelKey: 'gameroom.players.solo',
    focusLabelKey: 'gameroom.focus.shoulders',
    durationSec: 90,
    metValue: 2.1,
    soundtrackId: 'bamboo-grove',
    accent: 'emerald',
    titleKey: 'gameroom.game.bambooArchery.title',
    taglineKey: 'gameroom.game.bambooArchery.tagline',
    benefitsKey: 'gameroom.game.bambooArchery.benefits',
    soundtrackTitleKey: 'gameroom.bgm.bambooGrove',
    soundtrackDescKey: 'gameroom.bgm.bambooGroveDesc',
    gestures: [
      { id: 'draw', labelKey: 'gameroom.gesture.archeryDraw', descKey: 'gameroom.gesture.archeryDrawDesc', keyHint: 'Hold Space' },
      { id: 'aim', labelKey: 'gameroom.gesture.archeryAim', descKey: 'gameroom.gesture.archeryAimDesc', keyHint: 'A / D' },
      { id: 'hold', labelKey: 'gameroom.gesture.archeryHold', descKey: 'gameroom.gesture.archeryHoldDesc', keyHint: '1.8s Hold' },
      { id: 'windBell', labelKey: 'gameroom.gesture.archeryBell', descKey: 'gameroom.gesture.archeryBellDesc', keyHint: 'S' },
    ],
  },
];

export function getGameById(gameId) {
  return GAME_ROOM_CATALOG.find((g) => g.id === gameId) || GAME_ROOM_CATALOG[0];
}

export function getPlayableGames() {
  return GAME_ROOM_CATALOG.filter((g) => g.status === 'playable');
}

/**
 * Filter Game Room catalog by focus category and live search query.
 * Accepts optional `translate(key)` so localized titles, taglines, and soundtracks match seamlessly.
 */
export function filterGameCatalog(
  catalog = GAME_ROOM_CATALOG,
  { category = 'all', query = '', translate = (k) => k } = {}
) {
  const safeCat = typeof category === 'string' && category.trim() ? category.trim() : 'all';
  const normalizedQuery = typeof query === 'string' ? query.trim().toLowerCase() : '';
  const list = Array.isArray(catalog) ? catalog : [];

  return list.filter((game) => {
    if (!game || game.status !== 'playable') return false;

    if (safeCat !== 'all') {
      const matchesCategory =
        game.category === safeCat ||
        (safeCat === 'multiplayer' && Boolean(game.supportsMultiplayer)) ||
        (Array.isArray(game.tags) && game.tags.includes(safeCat));
      if (!matchesCategory) return false;
    }

    if (!normalizedQuery) return true;

    const haystack = [
      game.id,
      game.category,
      ...(Array.isArray(game.tags) ? game.tags : []),
      translate(game.titleKey),
      translate(game.taglineKey),
      translate(game.benefitsKey),
      translate(game.soundtrackTitleKey),
      translate(game.focusLabelKey),
      translate(game.playerLabelKey),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(normalizedQuery);
  });
}

function getStorageKey(uid) {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : 'guest';
  return `${STORAGE_PREFIX}${safeUid}`;
}

export function createEmptyGameBest() {
  return {
    bestScore: 0,
    bestCombo: 1,
    totalBlooms: 0,
    totalPinches: 0,
    totalSparksEarned: 0,
    roundsPlayed: 0,
    lastPlayedAt: null,
  };
}

function resolveStorage(storage) {
  if (storage !== undefined) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Read per-game Personal Bests map from localStorage (or injected storage in tests).
 */
export function readGameRoomBests(uid = 'guest', storage = undefined) {
  const store = resolveStorage(storage);
  if (!store) return {};
  try {
    const raw = store.getItem(getStorageKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

/**
 * Record a completed Game Room run into the per-user Personal Bests map.
 * Returns { bestsByGame, entry, isNewBest }.
 */
export function recordGameRoomRun(
  uid = 'guest',
  gameId = 'firefly-catch-bloom',
  runStats = {},
  storage = undefined
) {
  const store = resolveStorage(storage);
  const currentMap = readGameRoomBests(uid, store);
  const prev = { ...createEmptyGameBest(), ...(currentMap[gameId] || {}) };
  const safeScore = Math.max(0, Math.round(Number(runStats.score) || 0));
  const safeCombo = Math.max(1, Math.round(Number(runStats.bestCombo ?? runStats.bestRally) || 1));
  const safeBlooms = Math.max(
    0,
    Math.round(
      Number(
        runStats.firefliesBloomed ??
          runStats.notesPlayed ??
          runStats.gatesPassed ??
          runStats.ralliesCount ??
          runStats.checkpointsPassed ??
          runStats.ripplesCreated ??
          runStats.targetsHit
      ) || 0
    )
  );
  const safePinches = Math.max(
    0,
    Math.round(
      Number(
        runStats.lanternsPinched ??
          runStats.flourishesCount ??
          runStats.blossomsCollected ??
          runStats.pointsScored ??
          runStats.playerScore ??
          runStats.completeBlinks ??
          runStats.orbsCollected ??
          runStats.bullseyes
      ) || 0
    )
  );
  const safeSparks = Math.max(0, Math.round(Number(runStats.coinsEarned) || 0));

  const isNewBest = safeScore > 0 && (prev.roundsPlayed === 0 || safeScore > prev.bestScore);
  const nextEntry = {
    bestScore: Math.max(prev.bestScore, safeScore),
    bestCombo: Math.max(prev.bestCombo, safeCombo),
    totalBlooms: prev.totalBlooms + safeBlooms,
    totalPinches: prev.totalPinches + safePinches,
    totalSparksEarned: prev.totalSparksEarned + safeSparks,
    roundsPlayed: prev.roundsPlayed + 1,
    lastPlayedAt: runStats.completedAtIso || new Date().toISOString(),
  };

  const nextMap = {
    ...currentMap,
    [gameId]: nextEntry,
  };

  if (store) {
    try {
      store.setItem(getStorageKey(uid), JSON.stringify(nextMap));
    } catch {
      // Ignore quota / privacy mode storage errors
    }
  }

  return {
    bestsByGame: nextMap,
    entry: nextEntry,
    isNewBest,
  };
}

/**
 * Compute aggregate Game Room stats for the Lobby header.
 */
export function getGameRoomAggregateStats(bestsMap = {}) {
  const entries = Object.values(bestsMap || {});
  let totalRounds = 0;
  let totalSparks = 0;
  let totalBlooms = 0;
  let highestScore = 0;

  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    if (!e || typeof e !== 'object') continue;
    totalRounds += Number(e.roundsPlayed) || 0;
    totalSparks += Number(e.totalSparksEarned) || 0;
    totalBlooms += Number(e.totalBlooms) || 0;
    highestScore = Math.max(highestScore, Number(e.bestScore) || 0);
  }

  return {
    totalRounds,
    totalSparks,
    totalBlooms,
    highestScore,
  };
}
