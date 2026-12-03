<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Camera,
  Keyboard,
  Music,
  Volume2,
  VolumeX,
  Pause,
  Play,
  RotateCcw,
  ArrowLeft,
  HeartPulse,
  Sparkles,
  Trophy,
  Flame,
  Hand,
  AlertCircle,
  CheckCircle2,
  Bot,
  Users,
  Globe,
  Copy,
  Check,
  LogOut,
  Sun,
  Sunrise,
  Sunset,
  Moon,
  Wind,
  Car,
  Feather,
  Eye,
  BookOpen,
  Target,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import CoastalCockpitHud from './CoastalCockpitHud.vue';
import EyeMonitorOverlay from '../game/EyeMonitorOverlay.vue';
import ClinicalEvidenceModal from '../game/ClinicalEvidenceModal.vue';
import { getEvidenceForGame } from '../../services/clinicalEvidence.js';
import { useGameRoomStore } from '../../stores/gameRoomStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { poseTracker } from '../../services/poseTracker.js';
import { extractHandMetrics, extractUpperBodyMetrics } from '../../services/physioEngine.js';
import {
  buildEyeBaseline,
  createBlinkDetectorState,
  extractRawEyeMetrics,
  stepBlinkDetector,
} from '../../services/eyeTherapyEngine.js';
import { createFireflyGameEngine } from '../../services/fireflyGameEngine.js';
import { renderFireflyCanvas } from '../../services/fireflyRenderer.js';
import { createPianoRippleEngine, PIANO_LANES } from '../../services/pianoRippleEngine.js';
import { renderPianoRippleCanvas } from '../../services/pianoRippleRenderer.js';
import { createKoiGlideEngine } from '../../services/koiGlideEngine.js';
import { renderKoiGlideCanvas } from '../../services/koiGlideRenderer.js';
import { createPingPongEngine } from '../../services/pingPongEngine.js';
import { renderPingPongCanvas } from '../../services/pingPongRenderer.js';
import { createCoastalDriveEngine, computeAirWheelInput } from '../../services/coastalDriveEngine.js';
import { createCoastalDriveScene3D } from '../../services/coastalDriveScene3D.js';
import { computeCockpitSteeringState } from '../../services/coastalSteeringHud.js';
import { renderCoastalHandMirror } from '../../services/coastalHandMirrorRenderer.js';
import { createHorizonGazeEngine } from '../../services/horizonGazeEngine.js';
import { renderHorizonGazeCanvas } from '../../services/horizonGazeRenderer.js';
import { createBambooArcheryEngine } from '../../services/bambooArcheryEngine.js';
import { renderBambooArcheryCanvas } from '../../services/bambooArcheryRenderer.js';
import {
  SKY_MODES,
  computeCoastalSkyState,
  getLocalDecimalHour,
  getNextSkyMode,
  parseSkyHourOverride,
} from '../../services/coastalSkySystem.js';
import {
  createOnlineRoomController,
  normalizeRoomCode,
  isValidRoomCodeFormat,
} from '../../services/onlineRoomService.js';
import { gameRoomAudio } from '../../services/gameRoomAudio.js';

const emit = defineEmits(['back-lobby', 'close-room', 'session-finished']);

const gameRoomStore = useGameRoomStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();
const themeStore = useThemeStore();

const canvasRef = ref(null);
const threeMountRef = ref(null);
const videoRef = ref(null);
const cockpitHudRef = ref(null);
const readyMirrorCanvasRef = ref(null);
const readyEyeMonitorRef = ref(null);
const activeEyeMonitorRef = ref(null);
const recentHpHeal = ref(0);
let healPulseTimer = null;

// Online Room UI state (Zen Paddle Rally)
const joinCodeInput = ref('');
const onlineError = ref('');
const onlineBusy = ref(false);
const codeCopied = ref(false);
let copyTimer = null;
let onlineRoom = null;

// Real-time local-clock coastal sky & driver camera view state
const initialSkyHourOverride =
  typeof window !== 'undefined' ? parseSkyHourOverride(window.location.search) : null;
const initialSky = computeCoastalSkyState(
  initialSkyHourOverride !== null ? initialSkyHourOverride : getLocalDecimalHour(new Date())
);
const coastalSkyMode = ref(initialSkyHourOverride !== null ? 'custom' : 'auto');
const coastalSkyPhase = ref(initialSky.phaseId);
const coastalSkyClock = ref(initialSky.clockLabel);
const coastalCamView = ref('cockpit'); // 'cockpit' | 'chase'
const cockpitState = ref(
  computeCockpitSteeringState({ inputMode: gameRoomStore.inputMode })
);

// Non-reactive 60fps runtime state (never triggers Vue re-renders per frame)
let rafId = null;
let loopTimerId = null;
let loopActive = false;
let lastFrameMs = 0;
let hudSyncTimer = 0;
let engine = null;
let scene3D = null;
let lastHandMetrics = null;
let lastPoseMetrics = null;
let lastEyeMetrics = null;
let lastRawEye = null;
let lastFaceLandmarks = null;
let gazeCalibSamples = [];
let gazeBaseline = null;
let gazeBlinkDetector = createBlinkDetectorState();
let resizeObserver = null;
let canvasCssW = 1280;
let canvasCssH = 720;

const gazeGentlePace = ref(false);
const archeryCalibrating = ref(false);
const evidenceOpen = ref(false);

const heldSim = {
  fist: false,
  bloom: false,
  pinch: false,
  waveLeft: false,
  waveRight: false,
  leftUp: false,
  leftDown: false,
  rightUp: false,
  rightDown: false,
  tapFinger: null,
};

const activeGameId = computed(() => gameRoomStore.activeGameId);
const activeGameEvidence = computed(() => getEvidenceForGame(activeGameId.value));
const isPingPong = computed(() => activeGameId.value === 'zen-paddle-rally');
const isCoastalDrive = computed(() => activeGameId.value === 'sunset-coast-cruise');
const isHorizonGaze = computed(() => activeGameId.value === 'horizon-lantern-gaze');
const isBambooArchery = computed(() => activeGameId.value === 'zen-bamboo-archery');

function handleSkipArcheryCalibration() {
  if (isBambooArchery.value && engine && typeof engine.skipCalibration === 'function') {
    engine.skipCalibration();
    archeryCalibrating.value = false;
  }
}

function handleToggleGazeGentlePace() {
  gazeGentlePace.value = !gazeGentlePace.value;
  if (isHorizonGaze.value && engine && typeof engine.setGentlePace === 'function') {
    engine.setGentlePace(gazeGentlePace.value);
  }
}

function handleRecenterHorizonGaze() {
  if (lastRawEye) {
    gazeBaseline = {
      ...(gazeBaseline || buildEyeBaseline([])),
      gazeCenterX: lastRawEye.gazeX ?? 0,
      gazeCenterY: lastRawEye.gazeY ?? 0,
      headYawDeg: lastRawEye.headYawDeg ?? 0,
      headPitchDeg: lastRawEye.headPitchDeg ?? 0,
    };
  }
  gazeBlinkDetector.smoothedGazeX = 0;
  gazeBlinkDetector.smoothedGazeY = 0;
}

function handleEnableHorizonCamera() {
  if (gameRoomStore.inputMode !== 'camera') {
    initInputSource('camera');
  }
}

const coastalSkyIcon = computed(() => {
  if (coastalSkyPhase.value === 'dawn') return Sunrise;
  if (coastalSkyPhase.value === 'sunset') return Sunset;
  if (coastalSkyPhase.value === 'evening' || coastalSkyPhase.value === 'night') return Moon;
  return Sun;
});

const coastalSkyLabel = computed(() => {
  if (coastalSkyMode.value === 'auto') {
    return `${localeStore.t('gameroom.sky.auto')} · ${coastalSkyClock.value}`;
  }
  const preset = SKY_MODES.find((m) => m.id === coastalSkyMode.value);
  if (preset && preset.i18nKey) {
    return localeStore.t(preset.i18nKey);
  }
  return localeStore.t(`gameroom.sky.${coastalSkyPhase.value}`);
});

function handleCycleCoastalSky() {
  const baseMode = coastalSkyMode.value === 'custom' ? 'auto' : coastalSkyMode.value;
  const next = getNextSkyMode(baseMode);
  coastalSkyMode.value = next.id;
  if (scene3D && typeof scene3D.setSkyMode === 'function') {
    scene3D.setSkyMode(next.id, null, false);
  }
}

function handleToggleCoastalCam() {
  const next = coastalCamView.value === 'cockpit' ? 'chase' : 'cockpit';
  coastalCamView.value = next;
  if (scene3D && typeof scene3D.setCameraView === 'function') {
    scene3D.setCameraView(next);
  }
}

function handleCockpitWheelDrag(steerVal) {
  if (!isCoastalDrive.value || !engine || typeof engine.setSimulatedControls !== 'function') return;
  engine.setSimulatedControls({ pointerSteer: steerVal });
}

function syncCoastalCockpitFromSnapshot(snap) {
  if (!isCoastalDrive.value || !snap) return;
  cockpitState.value = computeCockpitSteeringState({
    steerAngle: snap.steerAngle,
    steerMode: snap.steerMode,
    inputMode: gameRoomStore.inputMode,
    speedKmh: snap.speedKmh,
    boostFactor: snap.boostFactor,
    brakeFactor: snap.brakeFactor,
    laneX: snap.laneX,
    gear: snap.gear,
    driveState: snap.driveState,
    transmissionMode: snap.transmissionMode,
    rpmRatio: snap.rpmRatio,
    gearLabelKey: snap.gearLabelKey,
    handMetrics: lastHandMetrics,
  });
}

function handleSetTransmissionMode(mode) {
  if (!isCoastalDrive.value || !engine || typeof engine.setTransmissionMode !== 'function') return;
  engine.setTransmissionMode(mode);
  const snap = engine.getHudSnapshot();
  gameRoomStore.updateHudSnapshot(snap);
  syncCoastalCockpitFromSnapshot(snap);
}

function handleSetGear(gearNum) {
  if (!isCoastalDrive.value || !engine || typeof engine.setGear !== 'function') return;
  engine.setGear(gearNum);
  const snap = engine.getHudSnapshot();
  gameRoomStore.updateHudSnapshot(snap);
  syncCoastalCockpitFromSnapshot(snap);
}

function handleSetDriveState(nextState) {
  if (!isCoastalDrive.value || !engine || typeof engine.setDriveState !== 'function') return;
  engine.setDriveState(nextState);
  const snap = engine.getHudSnapshot();
  gameRoomStore.updateHudSnapshot(snap);
  syncCoastalCockpitFromSnapshot(snap);
}

function handleToggleDriveState() {
  if (!isCoastalDrive.value || !engine || typeof engine.toggleDriveState !== 'function') return;
  engine.toggleDriveState();
  const snap = engine.getHudSnapshot();
  gameRoomStore.updateHudSnapshot(snap);
  syncCoastalCockpitFromSnapshot(snap);
}

function handleToggleTransmissionMode() {
  const next = cockpitState.value.transmissionMode === 'manual' ? 'auto' : 'manual';
  handleSetTransmissionMode(next);
}

const pingPongModeOptions = computed(() => [
  { id: 'solo', label: localeStore.t('gameroom.pp.modeSolo'), icon: Bot },
  { id: 'local2p', label: localeStore.t('gameroom.pp.modeLocal2p'), icon: Users },
  { id: 'online', label: localeStore.t('gameroom.pp.modeOnline'), icon: Globe },
]);

const canStartPingPong = computed(() => {
  if (!isPingPong.value || gameRoomStore.pingPongMode !== 'online') return true;
  return gameRoomStore.onlineStatus === 'connected' || gameRoomStore.onlineStatus === 'connecting';
});

const formattedTimer = computed(() => {
  const sec = Math.max(0, Math.floor(gameRoomStore.remainingSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
});

const liveHpTone = computed(() => {
  if (gameRoomStore.liveHeroHp >= 75) return 'emerald';
  if (gameRoomStore.liveHeroHp >= 45) return 'amber';
  return 'rose';
});

const liveHpTextClass = computed(() => {
  if (liveHpTone.value === 'emerald') return 'text-emerald-700 dark:text-emerald-300';
  if (liveHpTone.value === 'amber') return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-700 dark:text-rose-300';
});

const liveHpBarClass = computed(() => {
  if (liveHpTone.value === 'emerald') return 'bg-gradient-to-r from-emerald-600 to-emerald-400 dark:from-emerald-500 dark:to-emerald-300';
  if (liveHpTone.value === 'amber') return 'bg-gradient-to-r from-amber-600 to-amber-400 dark:from-amber-500 dark:to-amber-300';
  return 'bg-gradient-to-r from-rose-600 to-rose-400 dark:from-rose-500 dark:to-rose-400';
});

const startBtnLabel = computed(() => {
  if (activeGameId.value === 'finger-piano-ripple') return localeStore.t('gameroom.startPianoBtn');
  if (activeGameId.value === 'koi-pond-glide') return localeStore.t('gameroom.startKoiBtn');
  if (activeGameId.value === 'zen-paddle-rally') return localeStore.t('gameroom.startPingPongBtn');
  if (activeGameId.value === 'sunset-coast-cruise') return localeStore.t('gameroom.startDriveBtn');
  if (activeGameId.value === 'horizon-lantern-gaze') return localeStore.t('gameroom.startGazeBtn');
  if (activeGameId.value === 'zen-bamboo-archery') return localeStore.t('gameroom.startArcheryBtn');
  return localeStore.t('gameroom.startFlowBtn');
});

const simReadyHint = computed(() => {
  if (activeGameId.value === 'finger-piano-ripple') return localeStore.t('gameroom.simReadyPiano');
  if (activeGameId.value === 'koi-pond-glide') return localeStore.t('gameroom.simReadyKoi');
  if (activeGameId.value === 'zen-paddle-rally') return localeStore.t('gameroom.simReadyPingPong');
  if (activeGameId.value === 'sunset-coast-cruise') return localeStore.t('gameroom.simReadyDrive');
  if (activeGameId.value === 'horizon-lantern-gaze') return localeStore.t('gameroom.simReadyGaze');
  if (activeGameId.value === 'zen-bamboo-archery') return localeStore.t('gameroom.simReadyArchery');
  return localeStore.t('gameroom.simReadyPrompt');
});

const hudSecondaryLine = computed(() => {
  if (activeGameId.value === 'finger-piano-ripple') {
    return {
      first: localeStore.t('gameroom.hudNotes', { count: gameRoomStore.primaryStatCount }),
      second: localeStore.t('gameroom.hudFlourishes', { count: gameRoomStore.secondaryStatCount }),
    };
  }
  if (activeGameId.value === 'koi-pond-glide') {
    return {
      first: localeStore.t('gameroom.hudGates', { count: gameRoomStore.primaryStatCount }),
      second: localeStore.t('gameroom.hudBlossoms', { count: gameRoomStore.secondaryStatCount }),
    };
  }
  if (activeGameId.value === 'zen-paddle-rally') {
    return {
      first: localeStore.t('gameroom.hudRallies', { count: gameRoomStore.primaryStatCount }),
      second: localeStore.t('gameroom.hudMatchScore', {
        left: gameRoomStore.playerScore,
        right: gameRoomStore.opponentScore,
      }),
    };
  }
  if (activeGameId.value === 'sunset-coast-cruise') {
    return {
      first: localeStore.t('gameroom.hudCheckpoints', { count: gameRoomStore.primaryStatCount }),
      second: localeStore.t('gameroom.hudOrbs', { count: gameRoomStore.secondaryStatCount }),
    };
  }
  if (activeGameId.value === 'horizon-lantern-gaze') {
    return {
      first: localeStore.t('gameroom.hudRipples', { count: gameRoomStore.primaryStatCount }),
      second: localeStore.t('gameroom.hudBlinks', { count: gameRoomStore.secondaryStatCount }),
    };
  }
  if (activeGameId.value === 'zen-bamboo-archery') {
    return {
      first: localeStore.t('gameroom.hudTargets', { count: gameRoomStore.primaryStatCount }),
      second: localeStore.t('gameroom.hudBullseyes', { count: gameRoomStore.secondaryStatCount }),
    };
  }
  return {
    first: localeStore.t('gameroom.hudBloomed', { count: gameRoomStore.firefliesBloomed }),
    second: localeStore.t('gameroom.hudPinched', { count: gameRoomStore.lanternsPinched }),
  };
});

const summaryActionsText = computed(() => {
  const s = gameRoomStore.lastSummary;
  if (!s) return '';
  if (activeGameId.value === 'finger-piano-ripple') {
    return `${s.notesPlayed ?? 0} ${localeStore.t('gameroom.notesWord')} · ${s.flourishesCount ?? 0} ${localeStore.t('gameroom.flourishesWord')} · ${s.perfectTaps ?? 0} ${localeStore.t('gameroom.perfectWord')}`;
  }
  if (activeGameId.value === 'koi-pond-glide') {
    return `${s.gatesPassed ?? 0} ${localeStore.t('gameroom.gatesWord')} · ${s.blossomsCollected ?? 0} ${localeStore.t('gameroom.blossomsWord')} · ${s.auraBlooms ?? 0} ${localeStore.t('gameroom.aurasWord')}`;
  }
  if (activeGameId.value === 'zen-paddle-rally') {
    return `${s.ralliesCount ?? 0} ${localeStore.t('gameroom.ralliesWord')} · ${s.playerScore ?? 0}–${s.opponentScore ?? 0} ${localeStore.t('gameroom.pointsWord')} · ${s.spinReturns ?? 0} ${localeStore.t('gameroom.spinsWord')}`;
  }
  if (activeGameId.value === 'sunset-coast-cruise') {
    return `${s.checkpointsPassed ?? 0} ${localeStore.t('gameroom.checkpointsWord')} · ${s.orbsCollected ?? 0} ${localeStore.t('gameroom.orbsWord')} · ${s.distanceM ?? 0} ${localeStore.t('gameroom.metersWord')}`;
  }
  if (activeGameId.value === 'horizon-lantern-gaze') {
    return `${s.ripplesCreated ?? 0} ${localeStore.t('gameroom.ripplesWord')} · ${s.completeBlinks ?? 0} ${localeStore.t('gameroom.blinksWord')} · ${s.orbsCollected ?? 0} ${localeStore.t('gameroom.orbsWord')}`;
  }
  if (activeGameId.value === 'zen-bamboo-archery') {
    return `${s.targetsHit ?? 0} ${localeStore.t('gameroom.targetsWord')} · ${s.bullseyes ?? 0} ${localeStore.t('gameroom.bullseyesWord')} · ${s.steadyHolds ?? 0} ${localeStore.t('gameroom.steadyHoldsWord')}`;
  }
  return `${s.firefliesBloomed ?? 0} ${localeStore.t('gameroom.bloomsWord')} · ${s.lanternsPinched ?? 0} ${localeStore.t('gameroom.pinchesWord')} · ${s.wavesCount ?? 0} ${localeStore.t('gameroom.wavesWord')}`;
});

const simButtons = computed(() => {
  if (activeGameId.value === 'finger-piano-ripple') {
    return [
      { id: 'tap0', label: localeStore.t('gameroom.gesture.tapIndex'), key: '1', laneIdx: 0 },
      { id: 'tap1', label: localeStore.t('gameroom.gesture.tapMiddle'), key: '2', laneIdx: 1 },
      { id: 'tap2', label: localeStore.t('gameroom.gesture.tapRing'), key: '3', laneIdx: 2 },
      { id: 'tap3', label: localeStore.t('gameroom.gesture.tapPinky'), key: '4', laneIdx: 3 },
    ];
  }
  if (activeGameId.value === 'koi-pond-glide') {
    return [
      { id: 'waveLeft', label: localeStore.t('gameroom.gesture.koiLeft'), key: 'A' },
      { id: 'waveRight', label: localeStore.t('gameroom.gesture.koiRight'), key: 'D' },
      { id: 'bloom', label: localeStore.t('gameroom.gesture.koiAura'), key: 'G' },
    ];
  }
  if (activeGameId.value === 'zen-paddle-rally') {
    return [
      { id: 'leftUp', label: localeStore.t('gameroom.pp.simUp'), key: 'W' },
      { id: 'leftDown', label: localeStore.t('gameroom.pp.simDown'), key: 'S' },
      { id: 'waveRight', label: localeStore.t('gameroom.pp.simSpin'), key: 'D' },
      { id: 'bloom', label: localeStore.t('gameroom.pp.simShield'), key: 'G' },
      { id: 'fist', label: localeStore.t('gameroom.pp.simServe'), key: 'F' },
    ];
  }
  if (activeGameId.value === 'sunset-coast-cruise') {
    return [
      { id: 'waveLeft', label: localeStore.t('gameroom.drive.simLeft'), key: 'A' },
      { id: 'waveRight', label: localeStore.t('gameroom.drive.simRight'), key: 'D' },
      { id: 'bloom', label: localeStore.t('gameroom.drive.simBoost'), key: 'W' },
      { id: 'fist', label: localeStore.t('gameroom.drive.simBrake'), key: 'S' },
    ];
  }
  if (activeGameId.value === 'horizon-lantern-gaze') {
    return [
      { id: 'pinch', label: localeStore.t('gameroom.gaze.simBlink'), key: 'Space' },
      { id: 'waveLeft', label: localeStore.t('gameroom.gaze.simLeft'), key: 'A' },
      { id: 'waveRight', label: localeStore.t('gameroom.gaze.simRight'), key: 'D' },
    ];
  }
  if (activeGameId.value === 'zen-bamboo-archery') {
    return [
      { id: 'pinch', label: localeStore.t('gameroom.archery.simDraw'), key: 'Space' },
      { id: 'waveLeft', label: localeStore.t('gameroom.archery.simLeft'), key: 'A' },
      { id: 'waveRight', label: localeStore.t('gameroom.archery.simRight'), key: 'D' },
      { id: 'fist', label: localeStore.t('gameroom.archery.simBell'), key: 'S' },
    ];
  }
  return [
    { id: 'fist', label: localeStore.t('gameroom.gesture.fist'), key: 'F' },
    { id: 'bloom', label: localeStore.t('gameroom.gesture.bloom'), key: 'G' },
    { id: 'pinch', label: localeStore.t('gameroom.gesture.pinch'), key: 'Space' },
    { id: 'waveLeft', label: localeStore.t('sim.wristLeft'), key: 'A' },
    { id: 'waveRight', label: localeStore.t('sim.wristRight'), key: 'D' },
  ];
});

const pingPongCourtLabels = computed(() => {
  if (gameRoomStore.pingPongMode === 'local2p') {
    return {
      left: localeStore.t('gameroom.pp.sideP1'),
      right: localeStore.t('gameroom.pp.sideP2'),
    };
  }
  if (gameRoomStore.pingPongMode === 'online') {
    if (gameRoomStore.onlineRole === 'guest') {
      return {
        left: gameRoomStore.onlinePeerName || localeStore.t('gameroom.pp.sideP1'),
        right: localeStore.t('gameroom.pp.sideYou'),
      };
    }
    return {
      left: localeStore.t('gameroom.pp.sideYou'),
      right: gameRoomStore.onlinePeerName || localeStore.t('gameroom.pp.sideP2'),
    };
  }
  return {
    left: localeStore.t('gameroom.pp.sideYou'),
    right: localeStore.t('gameroom.pp.sideBot'),
  };
});

watch(
  () => gameRoomStore.lastHpHealSeq,
  (seq) => {
    if (!seq || gameRoomStore.lastHpHealDelta <= 0) return;
    recentHpHeal.value = gameRoomStore.lastHpHealDelta;
    if (healPulseTimer) clearTimeout(healPulseTimer);
    healPulseTimer = setTimeout(() => {
      recentHpHeal.value = 0;
      healPulseTimer = null;
    }, 1500);
  }
);

watch(
  () => gameRoomStore.activeGameId,
  () => {
    evidenceOpen.value = false;
    teardownOnlineRoom();
    clearHeldInputs();
    createFreshEngine();
    if (gameRoomStore.inputMode === 'camera') {
      initInputSource('camera');
    }
    if (isCoastalDrive.value) {
      nextTick(() => {
        ensureScene3D();
      });
    } else {
      disposeScene3D();
    }
  }
);

watch(
  () => gameRoomStore.pingPongMode,
  (nextMode) => {
    if (nextMode !== 'online') {
      teardownOnlineRoom();
    }
    if (isPingPong.value && gameRoomStore.view === 'ready') {
      createFreshEngine();
    }
  }
);

function resolvePingPongEngineMode() {
  if (gameRoomStore.pingPongMode === 'local2p') return 'local2p';
  if (gameRoomStore.pingPongMode === 'online') {
    return gameRoomStore.onlineRole === 'guest' ? 'online-guest' : 'online-host';
  }
  return 'solo';
}

function ensureOnlineRoomController() {
  if (onlineRoom) return onlineRoom;
  onlineRoom = createOnlineRoomController({
    onStatusChange: ({ status, role, roomCode, transport, peerName }) => {
      gameRoomStore.setOnlineRoomMeta({
        status,
        role,
        roomCode,
        transport,
        ...(peerName !== undefined ? { peerName } : {}),
      });
    },
    onPeerJoined: ({ peerName }) => {
      gameRoomStore.setOnlineRoomMeta({ peerName });
    },
    onRemoteGuestInput: (input) => {
      if (isPingPong.value && engine && typeof engine.applyRemoteGuestInput === 'function') {
        engine.applyRemoteGuestInput(input);
      }
    },
    onRemoteHostState: (snap) => {
      if (isPingPong.value && engine && typeof engine.applyRemoteHostState === 'function') {
        engine.applyRemoteHostState(snap);
      }
    },
    onRoomClosed: () => {
      gameRoomStore.resetOnlineRoomMeta();
    },
  });
  return onlineRoom;
}

async function teardownOnlineRoom() {
  onlineError.value = '';
  if (onlineRoom) {
    await onlineRoom.leaveRoom();
  }
  gameRoomStore.resetOnlineRoomMeta();
}

async function handleCreateOnlineRoom() {
  if (onlineBusy.value || !userStore.isAuthenticated || !userStore.uid) return;
  onlineBusy.value = true;
  onlineError.value = '';
  try {
    const ctrl = ensureOnlineRoomController();
    const res = await ctrl.createRoom({
      uid: userStore.uid,
      displayName: userStore.displayName,
    });
    gameRoomStore.setOnlineRoomMeta({
      role: 'host',
      roomCode: res.roomCode,
      status: 'waiting',
      peerName: '',
      transport: 'idle',
    });
    createFreshEngine();
  } catch (err) {
    onlineError.value = err?.message || 'Unable to create Online Room.';
  } finally {
    onlineBusy.value = false;
  }
}

async function handleJoinOnlineRoom() {
  if (onlineBusy.value || !userStore.isAuthenticated || !userStore.uid) return;
  const code = normalizeRoomCode(joinCodeInput.value);
  joinCodeInput.value = code;
  if (!isValidRoomCodeFormat(code)) {
    onlineError.value = 'Enter a valid 4-character room code.';
    return;
  }
  onlineBusy.value = true;
  onlineError.value = '';
  try {
    const ctrl = ensureOnlineRoomController();
    const res = await ctrl.joinRoom(code, {
      uid: userStore.uid,
      displayName: userStore.displayName,
    });
    gameRoomStore.setOnlineRoomMeta({
      role: 'guest',
      roomCode: res.roomCode,
      status: 'connecting',
      peerName: res.hostName,
    });
    createFreshEngine();
  } catch (err) {
    onlineError.value = err?.message || 'Unable to join room.';
  } finally {
    onlineBusy.value = false;
  }
}

async function handleCopyRoomCode() {
  const code = gameRoomStore.onlineRoomCode;
  if (!code || typeof navigator === 'undefined' || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(code);
    codeCopied.value = true;
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => {
      codeCopied.value = false;
      copyTimer = null;
    }, 1800);
  } catch {
    // Ignore clipboard rejection in restricted frames
  }
}

async function handleOnlineSignIn() {
  onlineError.value = '';
  try {
    await userStore.loginWithGoogle();
  } catch (err) {
    onlineError.value = err?.message || 'Google sign-in cancelled.';
  }
}

function clearHeldInputs() {
  heldSim.fist = false;
  heldSim.bloom = false;
  heldSim.pinch = false;
  heldSim.waveLeft = false;
  heldSim.waveRight = false;
  heldSim.leftUp = false;
  heldSim.leftDown = false;
  heldSim.rightUp = false;
  heldSim.rightDown = false;
  heldSim.tapFinger = null;
  syncSimInputsToTracker();
}

function syncSimInputsToTracker() {
  const wave = (heldSim.waveRight ? 1 : 0) - (heldSim.waveLeft ? 1 : 0);
  poseTracker.setSimulatedInput({
    handFist: heldSim.fist ? 1 : 0,
    handFan: heldSim.bloom ? 1 : 0,
    handPinch: heldSim.pinch ? 1 : 0,
    wristWave: wave,
    tapFinger: heldSim.tapFinger,
  });
  if (isPingPong.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({
      leftUp: heldSim.leftUp,
      leftDown: heldSim.leftDown,
      rightUp: heldSim.rightUp,
      rightDown: heldSim.rightDown,
      spinLeft: heldSim.waveLeft,
      spinRight: heldSim.waveRight,
      bloom: heldSim.bloom,
      fist: heldSim.fist,
    });
  } else if (isCoastalDrive.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({
      left: heldSim.waveLeft,
      right: heldSim.waveRight,
      boost: heldSim.bloom,
      brake: heldSim.fist,
    });
  } else if (isHorizonGaze.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({
      left: heldSim.waveLeft,
      right: heldSim.waveRight,
      up: heldSim.leftUp,
      down: heldSim.leftDown,
      blinkHold: heldSim.pinch,
    });
  } else if (isBambooArchery.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({
      aimLeft: heldSim.waveLeft,
      aimRight: heldSim.waveRight,
      aimUp: heldSim.leftUp,
      aimDown: heldSim.leftDown,
      drawBow: heldSim.pinch,
      shrugDrop: heldSim.fist,
    });
  }
}

function triggerPianoLane(laneIdx, pressed) {
  const fingerNames = ['index', 'middle', 'ring', 'pinky'];
  const name = fingerNames[laneIdx] || null;
  if (pressed) {
    heldSim.tapFinger = name;
    syncSimInputsToTracker();
    if (activeGameId.value === 'finger-piano-ripple' && engine && typeof engine.triggerLane === 'function') {
      engine.triggerLane(laneIdx);
    }
  } else if (heldSim.tapFinger === name) {
    heldSim.tapFinger = null;
    syncSimInputsToTracker();
  }
}

function setSimButton(ctrl, pressed) {
  if (typeof ctrl === 'object' && typeof ctrl.laneIdx === 'number') {
    triggerPianoLane(ctrl.laneIdx, pressed);
    return;
  }
  const id = typeof ctrl === 'string' ? ctrl : ctrl?.id;
  if (!(id in heldSim)) return;

  // In Coastal Cruise Manual mode, clicking Shift Up (bloom) or Shift Down (fist) shifts gears cleanly
  if (
    isCoastalDrive.value &&
    cockpitState.value.transmissionMode === 'manual' &&
    (id === 'bloom' || id === 'fist')
  ) {
    if (pressed && engine) {
      if (id === 'bloom' && typeof engine.shiftGearUp === 'function') engine.shiftGearUp();
      if (id === 'fist' && typeof engine.shiftGearDown === 'function') engine.shiftGearDown();
      const snap = engine.getHudSnapshot();
      gameRoomStore.updateHudSnapshot(snap);
      syncCoastalCockpitFromSnapshot(snap);
    }
    return;
  }

  heldSim[id] = Boolean(pressed);
  syncSimInputsToTracker();
}

function ensureScene3D() {
  if (!isCoastalDrive.value || scene3D || !threeMountRef.value) return;
  try {
    scene3D = createCoastalDriveScene3D(threeMountRef.value);
    if (!scene3D) return;
    if (typeof scene3D.setSkyMode === 'function') {
      if (coastalSkyMode.value === 'custom' && initialSkyHourOverride !== null) {
        scene3D.setSkyMode('custom', initialSkyHourOverride, true);
      } else {
        scene3D.setSkyMode(coastalSkyMode.value, null, true);
      }
    }
    if (typeof scene3D.setCameraView === 'function') {
      scene3D.setCameraView(coastalCamView.value);
    }
    const rect = threeMountRef.value.getBoundingClientRect();
    scene3D.resize(rect.width || window.innerWidth, rect.height || window.innerHeight);
    if (engine) {
      scene3D.updateAndRender(engine.getRenderState(), 0.016);
      if (typeof scene3D.getSkySnapshot === 'function') {
        const snap = scene3D.getSkySnapshot();
        coastalSkyPhase.value = snap.phaseId;
        coastalSkyClock.value = snap.clockLabel;
      }
    }
  } catch (err) {
    console.warn('[Physio Hack] Unable to initialize 3D Coastal Cruise scene:', err?.message || err);
    scene3D = null;
  }
}

function disposeScene3D() {
  if (scene3D) {
    scene3D.dispose();
    scene3D = null;
  }
}

function resizeCanvas() {
  const canvas = canvasRef.value;
  if (canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasCssW = Math.max(320, Math.floor(rect.width || window.innerWidth));
    canvasCssH = Math.max(240, Math.floor(rect.height || window.innerHeight));
    canvas.width = Math.floor(canvasCssW * dpr);
    canvas.height = Math.floor(canvasCssH * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }
  if (scene3D && threeMountRef.value) {
    const rect3d = threeMountRef.value.getBoundingClientRect();
    scene3D.resize(rect3d.width || window.innerWidth, rect3d.height || window.innerHeight);
  }
}

async function initInputSource(mode) {
  gameRoomStore.inputMode = mode === 'simulated' ? 'simulated' : 'camera';
  gameRoomStore.preferredInputMode = gameRoomStore.inputMode;
  clearHeldInputs();

  if (gameRoomStore.inputMode === 'simulated') {
    poseTracker.enableSimulatedMode();
    lastFaceLandmarks = null;
    gazeCalibSamples = [];
    gazeBaseline = null;
    gameRoomStore.cameraStatus = 'ready';
    gameRoomStore.cameraMessage = '';
    return;
  }

  gameRoomStore.cameraStatus = 'loading';
  gameRoomStore.cameraMessage = '';
  gazeCalibSamples = [];
  gazeBaseline = null;
  lastFaceLandmarks = null;
  lastPoseMetrics = null;
  const res = isHorizonGaze.value
    ? await poseTracker.initFaceCamera(videoRef.value)
    : isBambooArchery.value
      ? await poseTracker.initCamera(videoRef.value)
      : await poseTracker.initHandCamera(videoRef.value);
  if (res.cancelled) return;
  if (res.ok) {
    gameRoomStore.cameraStatus = 'ready';
    gameRoomStore.cameraMessage = '';
  } else {
    gameRoomStore.inputMode = 'simulated';
    gameRoomStore.cameraStatus = 'error';
    gameRoomStore.cameraMessage = res.reason || '';
  }
}

function createFreshEngine() {
  const game = gameRoomStore.activeGame;
  const durationSec = game?.durationSec || 90;
  const startingHp = userStore.currentHeroHp;
  archeryCalibrating.value = false;

  if (game?.id === 'finger-piano-ripple') {
    engine = createPianoRippleEngine({ durationSec, startingHp });
  } else if (game?.id === 'koi-pond-glide') {
    engine = createKoiGlideEngine({ durationSec, startingHp });
  } else if (game?.id === 'zen-paddle-rally') {
    engine = createPingPongEngine({
      durationSec,
      startingHp,
      mode: resolvePingPongEngineMode(),
    });
  } else if (game?.id === 'sunset-coast-cruise') {
    engine = createCoastalDriveEngine({ durationSec, startingHp });
  } else if (game?.id === 'horizon-lantern-gaze') {
    gazeBlinkDetector = createBlinkDetectorState();
    lastEyeMetrics = null;
    engine = createHorizonGazeEngine({
      durationSec,
      startingHp,
      gentlePace: gazeGentlePace.value,
    });
  } else if (game?.id === 'zen-bamboo-archery') {
    const skipCalib = gameRoomStore.inputMode === 'simulated';
    archeryCalibrating.value = !skipCalib;
    engine = createBambooArcheryEngine({
      durationSec,
      startingHp,
      skipCalibrationOnStart: skipCalib,
    });
  } else {
    engine = createFireflyGameEngine({ durationSec, startingHp });
  }
}

function startPlayingNow() {
  if (!canStartPingPong.value) return;
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  clearHeldInputs();
  createFreshEngine();
  gameRoomStore.beginRound(userStore.currentHeroHp);
  if (isCoastalDrive.value && engine && typeof engine.getHudSnapshot === 'function') {
    const snap = engine.getHudSnapshot();
    gameRoomStore.updateHudSnapshot(snap);
    syncCoastalCockpitFromSnapshot(snap);
  }
}

function finishRoundNow() {
  if (!engine || gameRoomStore.view === 'summary') return;
  clearHeldInputs();
  const summary = engine.buildSessionSummary(userStore.weightKg || 70);
  gameRoomStore.completeRound(summary, userStore.uid || 'guest');
  emit('session-finished', summary);
}

function handlePlayAgain() {
  startPlayingNow();
}

function handleToggleInputMode() {
  if (gameRoomStore.inputMode === 'camera') {
    initInputSource('simulated');
  } else {
    initInputSource('camera');
  }
}

function handlePointerMove(e) {
  if (gameRoomStore.inputMode !== 'simulated' || gameRoomStore.view !== 'playing') return;
  const targetEl = isCoastalDrive.value ? threeMountRef.value : canvasRef.value;
  if (!targetEl) return;
  const rect = targetEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const nx = Math.max(0.12, Math.min(0.88, (e.clientX - rect.left) / rect.width));
  const ny = Math.max(0.16, Math.min(0.84, (e.clientY - rect.top) / rect.height));
  poseTracker.setSimulatedInput({ handCenterX: nx, handCenterY: ny });
  if (isPingPong.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({ pointerY: ny });
  } else if (isCoastalDrive.value && engine && typeof engine.setSimulatedControls === 'function') {
    const steerNorm = Math.max(-1, Math.min(1, (nx - 0.5) / 0.34));
    engine.setSimulatedControls({ pointerSteer: steerNorm });
  } else if (isHorizonGaze.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({ pointerX: nx, pointerY: ny });
  } else if (isBambooArchery.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({ pointerActive: true, pointerX: nx, pointerY: ny });
  }
}

function handleCanvasPointerDown(e) {
  if (gameRoomStore.view !== 'playing') return;
  const targetEl = isCoastalDrive.value ? threeMountRef.value : canvasRef.value;
  if (!targetEl) return;
  const rect = targetEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  const nx = (e.clientX - rect.left) / rect.width;

  if (activeGameId.value === 'finger-piano-ripple') {
    // Allow direct clicks/taps on any of the 4 water piano lanes in both Sim & touch/mouse fallback
    let nearestLane = 0;
    let nearestDist = Infinity;
    for (let i = 0; i < PIANO_LANES.length; i += 1) {
      const d = Math.abs(nx - PIANO_LANES[i].x);
      if (d < nearestDist) {
        nearestDist = d;
        nearestLane = i;
      }
    }
    triggerPianoLane(nearestLane, true);
    return;
  }

  if (gameRoomStore.inputMode !== 'simulated') return;
  handlePointerMove(e);
  if (
    activeGameId.value === 'koi-pond-glide' ||
    activeGameId.value === 'zen-paddle-rally' ||
    isCoastalDrive.value
  ) {
    setSimButton('bloom', true);
  } else {
    setSimButton('pinch', true);
  }
}

function handleCanvasPointerUp(isLeave = false) {
  if (heldSim.pinch) setSimButton('pinch', false);
  if (
    (activeGameId.value === 'koi-pond-glide' ||
      activeGameId.value === 'zen-paddle-rally' ||
      isCoastalDrive.value) &&
    heldSim.bloom
  ) {
    setSimButton('bloom', false);
  }
  if (isLeave && isCoastalDrive.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({ pointerSteer: null });
  }
  if (isLeave && isHorizonGaze.value && engine && typeof engine.setSimulatedControls === 'function') {
    engine.setSimulatedControls({ pointerX: null, pointerY: null });
  }
  if (heldSim.tapFinger) {
    heldSim.tapFinger = null;
    syncSimInputsToTracker();
  }
}

function handleKeyDown(e) {
  if (evidenceOpen.value) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (gameRoomStore.view === 'ready') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startPlayingNow();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      emit('back-lobby');
    }
    return;
  }

  if (gameRoomStore.view === 'paused') {
    if (e.key === 'Escape') {
      e.preventDefault();
      gameRoomStore.resumeRound();
    }
    return;
  }

  if (gameRoomStore.view !== 'playing') return;

  const lower = e.key.toLowerCase();
  if (e.key === 'Escape') {
    e.preventDefault();
    clearHeldInputs();
    gameRoomStore.pauseRound();
    return;
  }
  if (lower === 'm') {
    e.preventDefault();
    gameRoomStore.toggleMusic();
    return;
  }
  if (isCoastalDrive.value && lower === 'v' && !e.repeat) {
    e.preventDefault();
    handleToggleCoastalCam();
    return;
  }

  if (activeGameId.value === 'finger-piano-ripple') {
    if (e.repeat) return;
    if (e.key === '1' || lower === 'a') triggerPianoLane(0, true);
    else if (e.key === '2' || lower === 's') triggerPianoLane(1, true);
    else if (e.key === '3' || lower === 'd') triggerPianoLane(2, true);
    else if (e.key === '4' || lower === 'f') triggerPianoLane(3, true);
    return;
  }

  if (isPingPong.value) {
    if (lower === 'w') {
      heldSim.leftUp = true;
      syncSimInputsToTracker();
    } else if (lower === 's') {
      heldSim.leftDown = true;
      syncSimInputsToTracker();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (gameRoomStore.pingPongMode === 'local2p') {
        heldSim.rightUp = true;
      } else {
        heldSim.leftUp = true;
      }
      syncSimInputsToTracker();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (gameRoomStore.pingPongMode === 'local2p') {
        heldSim.rightDown = true;
      } else {
        heldSim.leftDown = true;
      }
      syncSimInputsToTracker();
    } else if (lower === 'a' || e.key === 'ArrowLeft') {
      heldSim.waveLeft = true;
      syncSimInputsToTracker();
    } else if (lower === 'd' || e.key === 'ArrowRight') {
      heldSim.waveRight = true;
      syncSimInputsToTracker();
    } else if (lower === 'g') {
      heldSim.bloom = true;
      syncSimInputsToTracker();
    } else if (lower === 'f' || e.key === ' ') {
      e.preventDefault();
      heldSim.fist = true;
      syncSimInputsToTracker();
    }
    return;
  }

  if (isCoastalDrive.value) {
    if (lower === 'n' && !e.repeat) {
      e.preventDefault();
      handleToggleDriveState();
      return;
    }
    if (lower === 'g' && !e.repeat) {
      e.preventDefault();
      handleToggleTransmissionMode();
      return;
    }
    if ((e.key === '1' || e.key === '2' || e.key === '3') && !e.repeat) {
      e.preventDefault();
      handleSetGear(Number(e.key));
      return;
    }
    if (lower === 'a' || e.key === 'ArrowLeft') {
      heldSim.waveLeft = true;
      syncSimInputsToTracker();
    } else if (lower === 'd' || e.key === 'ArrowRight') {
      heldSim.waveRight = true;
      syncSimInputsToTracker();
    } else if (lower === 'w' || e.key === 'ArrowUp' || e.key === ' ') {
      if (e.key === ' ' || e.key === 'ArrowUp') e.preventDefault();
      if (cockpitState.value.transmissionMode === 'manual') {
        if (!e.repeat && engine && typeof engine.shiftGearUp === 'function') {
          engine.shiftGearUp();
          const snap = engine.getHudSnapshot();
          gameRoomStore.updateHudSnapshot(snap);
          syncCoastalCockpitFromSnapshot(snap);
        }
      } else {
        heldSim.bloom = true;
        syncSimInputsToTracker();
      }
    } else if (lower === 's' || e.key === 'ArrowDown' || lower === 'f') {
      if (e.key === 'ArrowDown') e.preventDefault();
      if (cockpitState.value.transmissionMode === 'manual') {
        if (!e.repeat && engine && typeof engine.shiftGearDown === 'function') {
          engine.shiftGearDown();
          const snap = engine.getHudSnapshot();
          gameRoomStore.updateHudSnapshot(snap);
          syncCoastalCockpitFromSnapshot(snap);
        }
      } else {
        heldSim.fist = true;
        syncSimInputsToTracker();
      }
    }
    return;
  }

  if (isHorizonGaze.value) {
    if (lower === 'g' && !e.repeat) {
      e.preventDefault();
      handleToggleGazeGentlePace();
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      heldSim.pinch = true;
      syncSimInputsToTracker();
    } else if (lower === 'a' || e.key === 'ArrowLeft') {
      heldSim.waveLeft = true;
      syncSimInputsToTracker();
    } else if (lower === 'd' || e.key === 'ArrowRight') {
      heldSim.waveRight = true;
      syncSimInputsToTracker();
    } else if (lower === 'w' || e.key === 'ArrowUp') {
      if (e.key === 'ArrowUp') e.preventDefault();
      heldSim.leftUp = true;
      syncSimInputsToTracker();
    } else if (lower === 's' || e.key === 'ArrowDown') {
      if (e.key === 'ArrowDown') e.preventDefault();
      heldSim.leftDown = true;
      syncSimInputsToTracker();
    }
    return;
  }

  if (isBambooArchery.value) {
    if (e.key === ' ' || lower === 'w') {
      if (e.key === ' ') e.preventDefault();
      heldSim.pinch = true;
      syncSimInputsToTracker();
    } else if (lower === 'a' || e.key === 'ArrowLeft') {
      heldSim.waveLeft = true;
      syncSimInputsToTracker();
    } else if (lower === 'd' || e.key === 'ArrowRight') {
      heldSim.waveRight = true;
      syncSimInputsToTracker();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      heldSim.leftUp = true;
      syncSimInputsToTracker();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      heldSim.leftDown = true;
      syncSimInputsToTracker();
    } else if (lower === 's') {
      heldSim.fist = true;
      syncSimInputsToTracker();
    }
    return;
  }

  if (lower === 'f') {
    heldSim.fist = true;
    syncSimInputsToTracker();
  } else if (lower === 'g') {
    heldSim.bloom = true;
    syncSimInputsToTracker();
  } else if (e.key === ' ' || lower === 'p') {
    e.preventDefault();
    heldSim.pinch = true;
    syncSimInputsToTracker();
  } else if (lower === 'a' || e.key === 'ArrowLeft') {
    heldSim.waveLeft = true;
    syncSimInputsToTracker();
  } else if (lower === 'd' || e.key === 'ArrowRight') {
    heldSim.waveRight = true;
    syncSimInputsToTracker();
  }
}

function handleKeyUp(e) {
  const lower = e.key.toLowerCase();

  if (activeGameId.value === 'finger-piano-ripple') {
    if (e.key === '1' || lower === 'a') triggerPianoLane(0, false);
    else if (e.key === '2' || lower === 's') triggerPianoLane(1, false);
    else if (e.key === '3' || lower === 'd') triggerPianoLane(2, false);
    else if (e.key === '4' || lower === 'f') triggerPianoLane(3, false);
    return;
  }

  if (isPingPong.value) {
    if (lower === 'w') heldSim.leftUp = false;
    else if (lower === 's') heldSim.leftDown = false;
    else if (e.key === 'ArrowUp') {
      heldSim.rightUp = false;
      heldSim.leftUp = false;
    } else if (e.key === 'ArrowDown') {
      heldSim.rightDown = false;
      heldSim.leftDown = false;
    } else if (lower === 'a' || e.key === 'ArrowLeft') heldSim.waveLeft = false;
    else if (lower === 'd' || e.key === 'ArrowRight') heldSim.waveRight = false;
    else if (lower === 'g') heldSim.bloom = false;
    else if (lower === 'f' || e.key === ' ') heldSim.fist = false;
    syncSimInputsToTracker();
    return;
  }

  if (isCoastalDrive.value) {
    if (lower === 'a' || e.key === 'ArrowLeft') heldSim.waveLeft = false;
    else if (lower === 'd' || e.key === 'ArrowRight') heldSim.waveRight = false;
    else if (lower === 'w' || e.key === 'ArrowUp' || lower === 'g' || e.key === ' ') heldSim.bloom = false;
    else if (lower === 's' || e.key === 'ArrowDown' || lower === 'f') heldSim.fist = false;
    syncSimInputsToTracker();
    return;
  }

  if (isHorizonGaze.value) {
    if (e.key === ' ') heldSim.pinch = false;
    else if (lower === 'a' || e.key === 'ArrowLeft') heldSim.waveLeft = false;
    else if (lower === 'd' || e.key === 'ArrowRight') heldSim.waveRight = false;
    else if (lower === 'w' || e.key === 'ArrowUp') heldSim.leftUp = false;
    else if (lower === 's' || e.key === 'ArrowDown') heldSim.leftDown = false;
    syncSimInputsToTracker();
    return;
  }

  if (isBambooArchery.value) {
    if (e.key === ' ' || lower === 'w') heldSim.pinch = false;
    else if (lower === 'a' || e.key === 'ArrowLeft') heldSim.waveLeft = false;
    else if (lower === 'd' || e.key === 'ArrowRight') heldSim.waveRight = false;
    else if (e.key === 'ArrowUp') heldSim.leftUp = false;
    else if (e.key === 'ArrowDown') heldSim.leftDown = false;
    else if (lower === 's') heldSim.fist = false;
    syncSimInputsToTracker();
    return;
  }

  if (lower === 'f') {
    heldSim.fist = false;
    syncSimInputsToTracker();
  } else if (lower === 'g') {
    heldSim.bloom = false;
    syncSimInputsToTracker();
  } else if (e.key === ' ' || lower === 'p') {
    heldSim.pinch = false;
    syncSimInputsToTracker();
  } else if (lower === 'a' || e.key === 'ArrowLeft') {
    heldSim.waveLeft = false;
    syncSimInputsToTracker();
  } else if (lower === 'd' || e.key === 'ArrowRight') {
    heldSim.waveRight = false;
    syncSimInputsToTracker();
  }
}

function handleWindowBlur() {
  clearHeldInputs();
}

function handleVisibilityChange() {
  if (document.hidden) {
    clearHeldInputs();
  }
}

function handleEngineEvents(events, snap) {
  for (let i = 0; i < events.length; i += 1) {
    const ev = events[i];
    if (ev.type === 'gather') {
      gameRoomAudio.playGatherPulse(ev.count);
    } else if (ev.type === 'bloom') {
      gameRoomAudio.playBloomChord(ev.count, ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'pinch') {
      gameRoomAudio.playLanternPinch(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'wave') {
      gameRoomAudio.playBreezeWave();
    } else if (ev.type === 'note') {
      gameRoomAudio.playFingerNote(ev.laneIdx, ev.combo, ev.isHit);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'flourish') {
      gameRoomAudio.playFlourishChord(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'gate') {
      gameRoomAudio.playLotusGateChime(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'blossom') {
      gameRoomAudio.playBlossomChime();
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'paddle-hit') {
      gameRoomAudio.playPaddleHit(ev.spin, ev.rallyStreak, ev.side);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'shield-bounce') {
      gameRoomAudio.playShieldBounce(ev.rallyStreak);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'serve') {
      gameRoomAudio.playSoftServe();
    } else if (ev.type === 'point') {
      gameRoomAudio.playRallyPoint(ev.isPlayerPoint);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'checkpoint-pass') {
      gameRoomAudio.playCheckpointPass(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'orb-collect') {
      gameRoomAudio.playBreezeOrb(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'breeze-boost') {
      gameRoomAudio.playBreezeBoost();
    } else if (ev.type === 'gear-shift') {
      gameRoomAudio.playGearShift(ev.direction, ev.gear);
    } else if (ev.type === 'shoulder-nudge') {
      gameRoomAudio.playShoulderNudge();
    } else if (ev.type === 'lantern-ripple') {
      gameRoomAudio.playLanternRipple(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'gaze-harmony') {
      gameRoomAudio.playGazeHarmony(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'bow-draw') {
      gameRoomAudio.playBowDrawCue();
    } else if (ev.type === 'steady-lock') {
      gameRoomAudio.playSteadyLockChime(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'bow-release') {
      gameRoomAudio.playBowRelease(ev.wasSteady);
    } else if (ev.type === 'target-hit') {
      gameRoomAudio.playTargetHit(ev.ring, ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'wind-bell') {
      gameRoomAudio.playWindBellBreeze(ev.combo);
      if (ev.hpHealed > 0) gameRoomStore.pulseHpHeal(ev.hpHealed, snap.liveHeroHp);
    } else if (ev.type === 'calibration-done') {
      gameRoomAudio.playSteadyLockChime(2);
    } else if (ev.type === 'jerky' || ev.type === 'slow-cue') {
      gameRoomAudio.playGentleSlowCue();
    } else if (ev.type === 'complete') {
      finishRoundNow();
    }
  }
}

function scheduleNextFrame() {
  if (!loopActive) return;
  if (isCoastalDrive.value && scene3D && scene3D.isSoftwareGl) {
    loopTimerId = scene3D.scheduleAfterDraw(() => {
      loopTimerId = null;
      if (loopActive) tickFrame(performance.now());
    });
  } else {
    rafId = window.requestAnimationFrame(tickFrame);
  }
}

function tickFrame(nowMs) {
  if (!loopActive) return;
  const rawDt = lastFrameMs > 0 ? (nowMs - lastFrameMs) / 1000 : 0.016;
  lastFrameMs = nowMs;
  const dt = Math.min(0.05, Math.max(0.001, rawDt));

  // Sample hand landmarks OR face/eye landmarks during ready & playing
  if (gameRoomStore.view === 'ready' || gameRoomStore.view === 'playing') {
    if (isHorizonGaze.value) {
      if (gameRoomStore.inputMode === 'camera') {
        const faceSample = poseTracker.sampleFaceLandmarks(nowMs, dt);
        if (faceSample && faceSample.source === 'camera') {
          lastFaceLandmarks = faceSample.faceLandmarks || null;
          const rawEye = extractRawEyeMetrics(faceSample, { mirrored: true });
          if (rawEye) {
            lastRawEye = rawEye;
          }
          // Auto-calibrate resting gaze center & eyelid floor during Ready screen or first 15 active frames
          if (
            rawEye &&
            faceSample.isFreshFrame &&
            (gameRoomStore.view === 'ready' || !gazeBaseline) &&
            gazeCalibSamples.length < 30
          ) {
            gazeCalibSamples.push(rawEye);
            if (gazeCalibSamples.length >= 8) {
              gazeBaseline = buildEyeBaseline(gazeCalibSamples);
            }
          }
          lastEyeMetrics = stepBlinkDetector(gazeBlinkDetector, rawEye, gazeBaseline, dt);
        }
      } else {
        lastEyeMetrics = null;
        lastRawEye = null;
        lastFaceLandmarks = null;
      }
    } else if (isBambooArchery.value) {
      if (gameRoomStore.inputMode === 'camera') {
        const poseSample = poseTracker.sampleLandmarks(nowMs, dt);
        if (poseSample && poseSample.landmarks) {
          const isMirrored = poseSample.source === 'camera';
          const rawPose = extractUpperBodyMetrics(poseSample.landmarks, {
            mirrored: isMirrored,
            aspectRatio: poseSample.aspectRatio ?? 1,
          });
          lastPoseMetrics = rawPose
            ? {
                ...rawPose,
                shoulderMidX: isMirrored ? 1 - rawPose.shoulderMidX : rawPose.shoulderMidX,
              }
            : null;
        } else if (poseSample && poseSample.isFreshFrame && !poseSample.landmarks) {
          lastPoseMetrics = null;
        }
      } else {
        lastPoseMetrics = null;
      }
    } else {
      const sample = poseTracker.sampleHandLandmarks(nowMs, dt);
      if (sample && sample.hands !== null) {
        const mirrored = sample.source === 'camera';
        lastHandMetrics = extractHandMetrics(sample.hands, {
          mirrored,
          aspectRatio: sample.aspectRatio ?? 1,
          isFreshFrame: Boolean(sample.isFreshFrame),
          sampleDtSec: sample.sampleDtSec ?? dt,
          slotIds: sample.slotIds,
        });
      } else if (lastHandMetrics) {
        // Duplicate RAF tick between webcam frames: keep pose visual smooth without recomputing velocity
        lastHandMetrics = { ...lastHandMetrics, isFreshFrame: false };
      }
    }
  }

  // Step active simulation engine only during active play
  if (gameRoomStore.view === 'playing' && engine) {
    const activeInputMetrics = isHorizonGaze.value
      ? lastEyeMetrics
      : isBambooArchery.value
        ? lastPoseMetrics
        : lastHandMetrics;
    const { events, snapshot } = engine.step(dt, activeInputMetrics, gameRoomStore.inputMode);
    if (events.length > 0) {
      handleEngineEvents(events, snapshot);
    }

    // Dispatch online room sync (WebRTC DataChannel ~26Hz or Firestore fallback ~4.5Hz)
    if (isPingPong.value && gameRoomStore.pingPongMode === 'online' && onlineRoom) {
      if (gameRoomStore.onlineRole === 'host' && typeof engine.exportNetworkState === 'function') {
        onlineRoom.sendHostState(engine.exportNetworkState(), nowMs);
      } else if (gameRoomStore.onlineRole === 'guest' && typeof engine.getLocalGuestInputSnapshot === 'function') {
        onlineRoom.sendGuestInput(engine.getLocalGuestInputSnapshot(), nowMs);
      }
    }

    hudSyncTimer += dt;
    if (hudSyncTimer >= 0.08 || events.length > 0) {
      hudSyncTimer = 0;
      gameRoomStore.updateHudSnapshot(snapshot);
      if (isBambooArchery.value) {
        archeryCalibrating.value = Boolean(snapshot.calibrating);
      }
      gameRoomAudio.setIntensity(snapshot.combo, snapshot.circulationWarmth);
      if (isCoastalDrive.value) {
        syncCoastalCockpitFromSnapshot(snapshot);
        if (scene3D && typeof scene3D.getSkySnapshot === 'function') {
          const skySnap = scene3D.getSkySnapshot();
          if (coastalSkyPhase.value !== skySnap.phaseId) coastalSkyPhase.value = skySnap.phaseId;
          if (coastalSkyClock.value !== skySnap.clockLabel) coastalSkyClock.value = skySnap.clockLabel;
        }
      }
    }
  } else if (gameRoomStore.view === 'ready') {
    hudSyncTimer += dt;
    if (hudSyncTimer >= 0.1) {
      hudSyncTimer = 0;
      gameRoomStore.handsDetected = isHorizonGaze.value
        ? (lastEyeMetrics?.faceDetected ? 1 : 0)
        : isBambooArchery.value
          ? (lastPoseMetrics ? 1 : 0)
          : (lastHandMetrics?.handsDetected || 0);
      if (isCoastalDrive.value) {
        const previewWheel =
          gameRoomStore.inputMode === 'camera'
            ? computeAirWheelInput(lastHandMetrics)
            : { steerMode: 'simulated', targetSteer: 0, wantsBoost: false, wantsBrake: false };
        cockpitState.value = computeCockpitSteeringState({
          steerAngle: previewWheel.targetSteer,
          steerMode: previewWheel.steerMode,
          inputMode: gameRoomStore.inputMode,
          speedKmh: 0,
          gear: 1,
          driveState: 'drive',
          transmissionMode: 'auto',
          rpmRatio: 0.16,
          boostFactor: previewWheel.wantsBoost ? 1 : 0,
          brakeFactor: previewWheel.wantsBrake ? 1 : 0,
          laneX: 0,
          handMetrics: lastHandMetrics,
        });
        if (scene3D && typeof scene3D.getSkySnapshot === 'function') {
          const skySnap = scene3D.getSkySnapshot();
          if (coastalSkyPhase.value !== skySnap.phaseId) coastalSkyPhase.value = skySnap.phaseId;
          if (coastalSkyClock.value !== skySnap.clockLabel) coastalSkyClock.value = skySnap.clockLabel;
        }
      }
    }
  }

  // Render active visual layer only while ready or playing (idle when paused/summary for battery & smooth modals)
  if (engine && (gameRoomStore.view === 'ready' || gameRoomStore.view === 'playing')) {
    if (isCoastalDrive.value) {
      if (!scene3D && threeMountRef.value) {
        ensureScene3D();
      }
      if (scene3D) {
        scene3D.updateAndRender(engine.getRenderState(), dt);
      }
      // Draw live mirrored hand-alignment cockpit canvas (60fps zero-Vue-overhead)
      const activeMirrorCanvas =
        gameRoomStore.view === 'ready'
          ? readyMirrorCanvasRef.value
          : cockpitHudRef.value?.getMirrorCanvas?.();
      if (activeMirrorCanvas && gameRoomStore.inputMode === 'camera') {
        const mCtx = activeMirrorCanvas.getContext('2d');
        if (mCtx) {
          renderCoastalHandMirror(mCtx, activeMirrorCanvas.width, activeMirrorCanvas.height, {
            videoEl: videoRef.value,
            handMetrics: lastHandMetrics,
            steerAngle: cockpitState.value.steerAngle,
            inputMode: gameRoomStore.inputMode,
          });
        }
      }
    } else if (canvasRef.value) {
      const ctx = canvasRef.value.getContext('2d');
      const sharedOpts = {
        renderState: engine.getRenderState(),
        handMetrics: lastHandMetrics,
        faceLandmarks: lastFaceLandmarks,
        eyeMetrics: lastEyeMetrics,
        videoEl: videoRef.value,
        inputMode: gameRoomStore.inputMode,
        isDark: themeStore.isDark,
        nowMs,
      };

      if (activeGameId.value === 'finger-piano-ripple') {
        renderPianoRippleCanvas(ctx, canvasCssW, canvasCssH, {
          ...sharedOpts,
          laneLabels: [
            localeStore.t('gameroom.finger.index'),
            localeStore.t('gameroom.finger.middle'),
            localeStore.t('gameroom.finger.ring'),
            localeStore.t('gameroom.finger.pinky'),
          ],
        });
      } else if (activeGameId.value === 'koi-pond-glide') {
        renderKoiGlideCanvas(ctx, canvasCssW, canvasCssH, sharedOpts);
      } else if (activeGameId.value === 'zen-paddle-rally') {
        renderPingPongCanvas(ctx, canvasCssW, canvasCssH, {
          ...sharedOpts,
          leftLabel: pingPongCourtLabels.value.left,
          rightLabel: pingPongCourtLabels.value.right,
        });
      } else if (activeGameId.value === 'horizon-lantern-gaze') {
        renderHorizonGazeCanvas(ctx, canvasCssW, canvasCssH, sharedOpts);
        const targetMonitor =
          gameRoomStore.view === 'ready' ? readyEyeMonitorRef.value : activeEyeMonitorRef.value;
        if (targetMonitor && typeof targetMonitor.drawFrame === 'function') {
          const rs = sharedOpts.renderState;
          const simGazeX = rs?.gazeAura
            ? Math.max(-1, Math.min(1, (rs.gazeAura.x - 0.5) / 0.42))
            : 0;
          const simGazeY = rs?.gazeAura
            ? Math.max(-1, Math.min(1, (rs.gazeAura.y - 0.47) / 0.30))
            : 0;
          targetMonitor.drawFrame({
            videoEl: videoRef.value,
            faceLandmarks: lastFaceLandmarks,
            eyeMetrics: lastEyeMetrics,
            simGazeX,
            simGazeY,
            simBlinkDepth: rs?.blinkDepth ?? 0,
            nowMs,
          });
        }
      } else if (activeGameId.value === 'zen-bamboo-archery') {
        renderBambooArcheryCanvas(ctx, canvasCssW, canvasCssH, {
          ...sharedOpts,
          labels: {
            calibrating: localeStore.t('gameroom.archery.calibCue'),
            symmetry: localeStore.t('gameroom.archery.symmetryLabel'),
            windBell: localeStore.t('gameroom.archery.bellTag'),
            states: {
              draw: localeStore.t('gameroom.archery.stateDraw'),
              hold: localeStore.t('gameroom.archery.stateHold'),
              release: localeStore.t('gameroom.archery.stateRelease'),
            },
          },
        });
      } else {
        renderFireflyCanvas(ctx, canvasCssW, canvasCssH, sharedOpts);
      }
    }
  }

  scheduleNextFrame();
}

function blurClick(e, cb) {
  e?.currentTarget?.blur?.();
  cb();
}

onMounted(() => {
  createFreshEngine();
  if (isCoastalDrive.value) {
    ensureScene3D();
  }
  resizeCanvas();
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => resizeCanvas());
    if (canvasRef.value) resizeObserver.observe(canvasRef.value);
    if (threeMountRef.value) resizeObserver.observe(threeMountRef.value);
  }
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleWindowBlur);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  initInputSource(gameRoomStore.inputMode);
  loopActive = true;
  lastFrameMs = performance.now();
  scheduleNextFrame();
});

onUnmounted(() => {
  loopActive = false;
  if (rafId) {
    window.cancelAnimationFrame(rafId);
    rafId = null;
  }
  if (loopTimerId) {
    clearTimeout(loopTimerId);
    loopTimerId = null;
  }
  disposeScene3D();
  if (healPulseTimer) {
    clearTimeout(healPulseTimer);
    healPulseTimer = null;
  }
  if (copyTimer) {
    clearTimeout(copyTimer);
    copyTimer = null;
  }
  if (onlineRoom) {
    onlineRoom.destroy();
    onlineRoom = null;
  }
  gameRoomStore.resetOnlineRoomMeta();
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  window.removeEventListener('resize', resizeCanvas);
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('keyup', handleKeyUp);
  window.removeEventListener('blur', handleWindowBlur);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  clearHeldInputs();
  poseTracker.stopCamera();
});

defineExpose({
  startPlayingNow,
  finishRoundNow,
  initInputSource,
});
</script>

<template>
  <section
    class="fixed inset-0 z-40 w-full h-full overflow-hidden select-none bg-[#091419]"
    :aria-label="localeStore.t(gameRoomStore.activeGame.titleKey)"
    data-testid="gameroom-stage"
  >
    <!-- Hidden Mirrored Webcam Feed Source -->
    <video
      ref="videoRef"
      playsinline
      muted
      autoplay
      class="hidden"
      aria-hidden="true"
    />

    <!-- Full-Viewport 3D Three.js WebGL Stage (Sunset Coast Cruise) -->
    <div
      v-show="isCoastalDrive"
      ref="threeMountRef"
      data-testid="coastal-drive-3d-stage"
      class="block w-full h-full cursor-ew-resize"
      @pointermove="handlePointerMove"
      @pointerdown="handleCanvasPointerDown"
      @pointerup="() => handleCanvasPointerUp(false)"
      @pointerleave="() => handleCanvasPointerUp(true)"
    />

    <!-- Full-Viewport 60fps 2D Interactive Sanctuary Canvas -->
    <canvas
      v-show="!isCoastalDrive"
      ref="canvasRef"
      data-testid="firefly-canvas"
      class="block w-full h-full cursor-crosshair"
      @pointermove="handlePointerMove"
      @pointerdown="handleCanvasPointerDown"
      @pointerup="() => handleCanvasPointerUp(false)"
      @pointerleave="() => handleCanvasPointerUp(true)"
    />

    <!-- 1. READY OVERLAY: Quick Hand Check & 4-Gesture Guide -->
    <div
      v-if="gameRoomStore.view === 'ready'"
      data-testid="gameroom-ready-overlay"
      class="fixed inset-0 z-20 flex items-center justify-center p-4 sm:p-6 bg-slate-950/55"
    >
      <div class="w-full max-w-xl rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-6 sm:p-7 shadow-2xl space-y-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Sparkles class="w-3.5 h-3.5" />
              <span>
                {{
                  isHorizonGaze
                    ? localeStore.t('gameroom.focus.eyes')
                    : isBambooArchery
                      ? localeStore.t('gameroom.focus.shoulders')
                      : localeStore.t('gameroom.readyEyebrow')
                }}
              </span>
            </div>
            <h2 class="mt-1 font-display text-2xl font-bold text-[var(--df-text)]">
              {{ localeStore.t(gameRoomStore.activeGame.titleKey) }}
            </h2>
            <p class="mt-1 text-xs text-[var(--df-text-secondary)]">
              {{ localeStore.t('gameroom.bgmLabel') }}: {{ localeStore.t(gameRoomStore.activeGame.soundtrackTitleKey) }}
            </p>
          </div>
          <Button variant="ghost" size="sm" @click="emit('back-lobby')">
            <ArrowLeft class="w-4 h-4" />
            <span>{{ localeStore.t('gameroom.lobbyBtn') }}</span>
          </Button>
        </div>

        <!-- Live Camera / Simulated Status Line -->
        <div
          class="rounded-xl px-3.5 py-2.5 border text-xs flex flex-wrap items-center justify-between gap-2"
          :class="
            gameRoomStore.inputMode === 'camera' && gameRoomStore.handsDetected > 0
              ? 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-500/35 text-emerald-900 dark:text-emerald-200'
              : 'bg-[var(--df-surface-soft)] border-[var(--df-border)] text-[var(--df-text-secondary)]'
          "
        >
          <div class="flex items-center gap-2 min-w-0">
            <CheckCircle2
              v-if="gameRoomStore.inputMode === 'camera' && gameRoomStore.handsDetected > 0"
              class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
            />
            <Camera
              v-else-if="gameRoomStore.inputMode === 'camera'"
              class="w-4 h-4 text-[var(--df-accent)] shrink-0"
            />
            <Keyboard v-else class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
            <span>
              <template v-if="gameRoomStore.cameraMessage">
                {{ gameRoomStore.cameraMessage }}
              </template>
              <template v-else-if="gameRoomStore.inputMode === 'camera' && gameRoomStore.cameraStatus === 'loading'">
                {{ localeStore.t('gameroom.cameraLoading') }}
              </template>
              <template v-else-if="gameRoomStore.inputMode === 'camera' && gameRoomStore.handsDetected > 0">
                {{
                  isHorizonGaze
                    ? localeStore.t('eye.cameraActive')
                    : isBambooArchery
                      ? localeStore.t('gameroom.archery.poseReady')
                      : localeStore.t('gameroom.handsReady', { count: gameRoomStore.handsDetected })
                }}
              </template>
              <template v-else-if="gameRoomStore.inputMode === 'camera'">
                {{
                  isHorizonGaze
                    ? localeStore.t('gameroom.gaze.facePrompt')
                    : isBambooArchery
                      ? localeStore.t('gameroom.archery.posePrompt')
                      : localeStore.t('gameroom.raiseHandsPrompt')
                }}
              </template>
              <template v-else>
                {{ simReadyHint }}
              </template>
            </span>
          </div>

          <button
            type="button"
            class="text-xs font-semibold text-[var(--df-accent)] hover:underline cursor-pointer shrink-0"
            @click="handleToggleInputMode"
          >
            {{
              gameRoomStore.inputMode === 'camera'
                ? localeStore.t('calib.switchSim')
                : localeStore.t('calib.tryWebcam')
            }}
          </button>
        </div>

        <!-- Zen Paddle Rally Play Mode Selector & Online Room Handshake -->
        <div v-if="isPingPong" class="space-y-2.5" data-testid="pingpong-mode-panel">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              v-for="m in pingPongModeOptions"
              :key="m.id"
              type="button"
              :aria-pressed="gameRoomStore.pingPongMode === m.id"
              :data-testid="`stage-pp-mode-${m.id}`"
              :class="[
                'h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                gameRoomStore.pingPongMode === m.id
                  ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500 font-semibold'
                  : 'bg-[var(--df-surface-soft)] border-[var(--df-border)] text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
              ]"
              @click="gameRoomStore.setPingPongMode(m.id)"
            >
              <component :is="m.icon" class="w-3.5 h-3.5 shrink-0" />
              <span class="truncate">{{ m.label }}</span>
            </button>
          </div>

          <!-- Local 2P Split Tip -->
          <p
            v-if="gameRoomStore.pingPongMode === 'local2p'"
            class="text-[11px] text-[var(--df-text-secondary)] px-1"
          >
            {{ localeStore.t('gameroom.pp.local2pTip') }}
          </p>

          <!-- Online Room Panel (2 Devices via 4-Char Code) -->
          <div
            v-else-if="gameRoomStore.pingPongMode === 'online'"
            data-testid="pingpong-online-panel"
            class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 space-y-2.5 text-xs"
          >
            <!-- Guest Sign-In Gate -->
            <template v-if="!userStore.isAuthenticated">
              <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="min-w-0 flex-1">
                  <div class="font-semibold text-[var(--df-text)]">
                    {{ localeStore.t('gameroom.pp.onlineSignInTitle') }}
                  </div>
                  <p class="mt-0.5 text-[11px] text-[var(--df-text-secondary)] leading-snug">
                    {{ localeStore.t('gameroom.pp.onlineSignInDesc') }}
                  </p>
                </div>
                <Button
                  variant="primary"
                  size="sm"
                  data-testid="online-signin-btn"
                  @click="handleOnlineSignIn"
                >
                  {{ localeStore.t('gameroom.pp.onlineSignInBtn') }}
                </Button>
              </div>
            </template>

            <!-- Active Room Banner -->
            <template v-else-if="gameRoomStore.onlineRoomCode">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2.5">
                  <span class="text-[11px] text-[var(--df-text-muted)]">
                    {{ localeStore.t('gameroom.pp.yourRoomCode') }}
                  </span>
                  <strong
                    data-testid="online-room-code-display"
                    class="font-mono-tabular text-lg font-bold tracking-widest text-emerald-700 dark:text-emerald-300"
                  >
                    {{ gameRoomStore.onlineRoomCode }}
                  </strong>
                  <button
                    type="button"
                    class="h-7 px-2 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] text-[11px] font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-elevated)] inline-flex items-center gap-1 cursor-pointer"
                    @click="handleCopyRoomCode"
                  >
                    <Check v-if="codeCopied" class="w-3 h-3 text-emerald-500" />
                    <Copy v-else class="w-3 h-3" />
                    <span>{{ codeCopied ? localeStore.t('gameroom.pp.copiedCode') : localeStore.t('gameroom.pp.copyCode') }}</span>
                  </button>
                </div>

                <button
                  type="button"
                  class="h-7 px-2.5 rounded-lg border border-[var(--df-border)] text-[11px] font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                  @click="teardownOnlineRoom"
                >
                  <LogOut class="w-3 h-3" />
                  <span>{{ localeStore.t('gameroom.pp.leaveRoom') }}</span>
                </button>
              </div>

              <div class="text-[11px] text-[var(--df-text-secondary)]">
                <template v-if="gameRoomStore.onlineStatus === 'waiting'">
                  {{ localeStore.t('gameroom.pp.waitingPartner', { code: gameRoomStore.onlineRoomCode }) }}
                </template>
                <template v-else-if="gameRoomStore.onlineStatus === 'connecting'">
                  {{ localeStore.t('gameroom.pp.connectingPartner', { name: gameRoomStore.onlinePeerName || 'Partner' }) }}
                </template>
                <template v-else-if="gameRoomStore.onlineTransport === 'webrtc'">
                  {{ localeStore.t('gameroom.pp.connectedP2P', { name: gameRoomStore.onlinePeerName || 'Partner' }) }}
                </template>
                <template v-else>
                  {{ localeStore.t('gameroom.pp.connectedCloud', { name: gameRoomStore.onlinePeerName || 'Partner' }) }}
                </template>
              </div>

              <p
                v-if="gameRoomStore.onlineStatus === 'connected' || gameRoomStore.onlineStatus === 'connecting'"
                class="text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
              >
                {{
                  gameRoomStore.onlineRole === 'guest'
                    ? localeStore.t('gameroom.pp.guestReadyHint', { name: gameRoomStore.onlinePeerName || 'Host' })
                    : localeStore.t('gameroom.pp.hostStartsHint')
                }}
              </p>
            </template>

            <!-- Create or Join Room Form -->
            <template v-else>
              <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  data-testid="online-create-room-btn"
                  :disabled="onlineBusy"
                  @click="handleCreateOnlineRoom"
                >
                  <Globe class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('gameroom.pp.createRoom') }}</span>
                </Button>

                <div class="flex items-center gap-1.5 flex-1">
                  <input
                    v-model="joinCodeInput"
                    type="text"
                    maxlength="8"
                    data-testid="online-join-code-input"
                    :placeholder="localeStore.t('gameroom.pp.codePlaceholder')"
                    class="flex-1 h-9 px-3 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] text-xs font-mono-tabular uppercase tracking-wider text-[var(--df-text)] placeholder:text-[var(--df-text-muted)] placeholder:normal-case placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    @keyup.enter="handleJoinOnlineRoom"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    data-testid="online-join-room-btn"
                    :disabled="onlineBusy"
                    @click="handleJoinOnlineRoom"
                  >
                    {{ localeStore.t('gameroom.pp.joinRoom') }}
                  </Button>
                </div>
              </div>
            </template>

            <p v-if="onlineError" role="alert" class="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
              {{ onlineError }}
            </p>
          </div>
        </div>

        <!-- Sunset Coast Cruise Live Pre-Drive Steering Wheel Grip Check -->
        <div
          v-if="isCoastalDrive"
          data-testid="coastal-ready-wheel-preview"
          class="rounded-xl bg-[#0D1A20] border border-emerald-500/30 p-3.5 flex flex-col sm:flex-row items-center gap-4 text-slate-100"
        >
          <!-- Mini Live Rotating Wheel + Hand Lock Preview -->
          <div class="relative w-28 h-24 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 140 120" class="w-full h-full overflow-visible" aria-hidden="true">
              <g
                :style="{
                  transform: `rotate(${cockpitState.wheelAngleDeg}deg)`,
                  transformOrigin: '70px 62px',
                }"
                class="transition-transform duration-75"
              >
                <circle cx="70" cy="62" r="42" fill="none" stroke="#B46E3C" stroke-width="8" />
                <rect x="67.5" y="16" width="5" height="9" rx="2" fill="#F59E0B" />
                <line x1="30" y1="62" x2="110" y2="62" stroke="#CBD5E1" stroke-width="4" />
                <line x1="70" y1="62" x2="70" y2="102" stroke="#94A3B8" stroke-width="5" />
                <circle cx="70" cy="62" r="12" fill="#132229" stroke="#E2E8F0" stroke-width="1.8" />
                <!-- L Grip -->
                <circle
                  cx="28"
                  cy="62"
                  r="9.5"
                  :fill="cockpitState.leftHand.detected ? '#10B981' : 'rgba(15,23,42,0.75)'"
                  :stroke="cockpitState.leftHand.detected ? '#A7F3D0' : '#FBBF24'"
                  stroke-width="1.8"
                />
                <text x="28" y="65" text-anchor="middle" font-size="8.5" font-weight="700" :fill="cockpitState.leftHand.detected ? '#052E16' : '#FDE68A'">L</text>
                <!-- R Grip -->
                <circle
                  cx="112"
                  cy="62"
                  r="9.5"
                  :fill="cockpitState.rightHand.detected ? '#10B981' : 'rgba(15,23,42,0.75)'"
                  :stroke="cockpitState.rightHand.detected ? '#A7F3D0' : '#FBBF24'"
                  stroke-width="1.8"
                />
                <text x="112" y="65" text-anchor="middle" font-size="8.5" font-weight="700" :fill="cockpitState.rightHand.detected ? '#052E16' : '#FDE68A'">R</text>
              </g>
            </svg>
          </div>

          <div class="flex-1 min-w-0 space-y-1 text-center sm:text-left">
            <div class="text-xs font-semibold text-white">
              {{ localeStore.t('gameroom.drive.readyWheelTitle') }}
            </div>
            <p class="text-[11px] text-slate-300 leading-relaxed">
              {{
                gameRoomStore.inputMode === 'camera'
                  ? localeStore.t('gameroom.drive.readyWheelCamHint')
                  : localeStore.t('gameroom.drive.readyWheelSimHint')
              }}
            </p>
            <div class="text-[11px] font-medium text-emerald-300 tabular-nums">
              {{
                cockpitState.gripStatus === 'locked-2h'
                  ? localeStore.t('gameroom.drive.gripLocked2H')
                  : cockpitState.gripStatus === 'one-hand'
                    ? localeStore.t('gameroom.drive.gripOneHand')
                    : cockpitState.gripStatus === 'sim'
                      ? localeStore.t('gameroom.drive.gripSimWheel')
                      : localeStore.t('gameroom.drive.gripSearching')
              }}
            </div>
          </div>

          <!-- Live Mirrored Hand-Wheel Alignment Cam inside Ready Screen (Webcam mode only) -->
          <div
            v-if="gameRoomStore.inputMode === 'camera'"
            class="w-[152px] h-[90px] rounded-lg overflow-hidden border border-white/15 bg-[#081116] shrink-0"
          >
            <canvas
              ref="readyMirrorCanvasRef"
              width="304"
              height="180"
              class="block w-full h-full"
            />
          </div>
        </div>

        <!-- Horizon Lantern Gaze Live Pre-Play Eye Monitor Check -->
        <div
          v-if="isHorizonGaze"
          data-testid="gaze-ready-eye-monitor"
          class="rounded-xl bg-[#0B171E] border border-emerald-500/30 p-3.5 flex flex-col sm:flex-row items-center gap-4 text-slate-100"
        >
          <EyeMonitorOverlay
            ref="readyEyeMonitorRef"
            :visible="true"
            :embedded="true"
            :input-mode="gameRoomStore.inputMode"
            @recenter-gaze="handleRecenterHorizonGaze"
            @enable-camera="handleEnableHorizonCamera"
          />

          <div class="flex-1 min-w-0 space-y-1 text-center sm:text-left">
            <div class="text-xs font-semibold text-white">
              {{ localeStore.t('eyeMonitor.title') }}
            </div>
            <p class="text-[11px] text-slate-300 leading-relaxed">
              {{ localeStore.t('gameroom.game.horizonGaze.benefits') }}
            </p>
            <div class="text-[11px] font-medium text-emerald-300">
              {{
                gameRoomStore.inputMode === 'camera'
                  ? localeStore.t('eyeMonitor.statusLocked')
                  : localeStore.t('eyeMonitor.statusSimulated')
              }}
            </div>
          </div>
        </div>

        <!-- 4 Circulation Gestures Quick Visual Grid -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div
            v-for="g in gameRoomStore.activeGame.gestures"
            :key="g.id"
            class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] px-3.5 py-2.5"
          >
            <div class="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--df-text)]">
              <span>{{ localeStore.t(g.labelKey) }}</span>
              <span class="font-mono-tabular text-[11px] text-[var(--df-text-muted)]">[{{ g.keyHint }}]</span>
            </div>
            <p class="mt-0.5 text-[11px] text-[var(--df-text-muted)] leading-snug">
              {{ localeStore.t(g.descKey) }}
            </p>
          </div>
        </div>

        <!-- Primary Start CTA -->
        <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--df-text-muted)]">
            <span>{{ localeStore.t('gameroom.readyDurationNote', { sec: gameRoomStore.activeGame.durationSec }) }}</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              data-testid="gameroom-ready-evidence-btn"
              class="inline-flex items-center gap-1 font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="evidenceOpen = true"
            >
              <BookOpen class="w-3.5 h-3.5 shrink-0" />
              <span>{{ localeStore.t('evidence.viewBenefitsSources') }}</span>
            </button>
          </div>
          <Button
            variant="primary"
            size="lg"
            data-start="true"
            data-testid="firefly-start-btn"
            :disabled="!canStartPingPong"
            @click="startPlayingNow"
          >
            <Play class="w-4 h-4 fill-current" />
            <span>{{ startBtnLabel }}</span>
          </Button>
        </div>
      </div>
    </div>

    <!-- 2. ACTIVE LOW-OCCLUSION ZERO-PILL GAME HUD -->
    <div
      v-if="gameRoomStore.view === 'playing'"
      data-testid="firefly-hud"
      class="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-5"
    >
      <!-- Top Perimeter Clusters -->
      <div class="flex items-start justify-between gap-3">
        <!-- Top-Left: Score · Combo · Circulation Warmth · Timer (Zero-Pill Tabular Readout) -->
        <div class="rounded-2xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] px-4 py-3 shadow-lg space-y-2">
          <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 tabular-nums">
            <div>
              <div class="text-[10px] uppercase tracking-wider text-[var(--df-text-muted)]">
                {{ localeStore.t('hud.score') }}
              </div>
              <div
                data-testid="firefly-score"
                class="font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-300 leading-none"
              >
                {{ gameRoomStore.score }}
              </div>
            </div>

            <div class="h-7 w-px bg-[var(--df-border)]" aria-hidden="true" />

            <div>
              <div class="text-[10px] uppercase tracking-wider text-[var(--df-text-muted)]">
                {{ localeStore.t('gameroom.hudCombo') }}
              </div>
              <div
                data-testid="firefly-combo"
                class="font-mono-tabular text-xl font-bold text-amber-600 dark:text-amber-300 leading-none"
              >
                x{{ gameRoomStore.combo }}
              </div>
            </div>

            <div class="h-7 w-px bg-[var(--df-border)]" aria-hidden="true" />

            <div>
              <div class="text-[10px] uppercase tracking-wider text-[var(--df-text-muted)]">
                {{ isHorizonGaze ? localeStore.t('eye.headStillnessLabel') : localeStore.t('gameroom.hudWarmth') }}
              </div>
              <div class="font-mono-tabular text-xl font-semibold text-[var(--df-text)] leading-none inline-flex items-center gap-1">
                <Eye v-if="isHorizonGaze" class="w-4 h-4 text-emerald-500" />
                <Flame v-else class="w-4 h-4 text-amber-500" />
                <span>{{ gameRoomStore.circulationWarmth }}%</span>
              </div>
            </div>

            <div class="h-7 w-px bg-[var(--df-border)]" aria-hidden="true" />

            <div>
              <div class="text-[10px] uppercase tracking-wider text-[var(--df-text-muted)]">
                {{ localeStore.t('hud.time') }}
              </div>
              <div class="font-mono-tabular text-xl font-semibold text-[var(--df-text)] leading-none">
                {{ formattedTimer }}
              </div>
            </div>
          </div>

          <!-- Compact unboxed stats line (Adapts cleanly per game) -->
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] tabular-nums text-[var(--df-text-muted)]">
            <span data-testid="gameroom-hud-stat1">{{ hudSecondaryLine.first }}</span>
            <span aria-hidden="true">·</span>
            <span data-testid="gameroom-hud-stat2">{{ hudSecondaryLine.second }}</span>
            <span aria-hidden="true">·</span>
            <span class="inline-flex items-center gap-1">
              <Music class="w-3 h-3 text-[var(--df-accent)]" />
              <span>{{ localeStore.t(gameRoomStore.activeGame.soundtrackTitleKey) }}</span>
            </span>
          </div>
        </div>

        <!-- Top-Right: Live Hero HP + Compact Controls -->
        <div class="flex flex-col items-end gap-2">
          <div class="rounded-2xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] px-3.5 py-2.5 shadow-lg min-w-[205px] space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-[11px] tabular-nums">
              <span class="inline-flex items-center gap-1.5 font-medium text-[var(--df-text)]">
                <HeartPulse :class="['w-3.5 h-3.5', liveHpTextClass]" />
                <span>{{ localeStore.t('hero.hpLabel') }}</span>
                <strong :class="['font-mono-tabular', liveHpTextClass]">{{ gameRoomStore.liveHeroHp }}/100</strong>
              </span>
              <span v-if="recentHpHeal > 0" class="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-300">
                {{ localeStore.t('hero.energyGainShort', { amount: recentHpHeal }) }}
              </span>
            </div>
            <div class="relative h-2 w-full rounded-full bg-slate-200 dark:bg-[#15242B] border border-[var(--df-border)] overflow-hidden">
              <div
                :class="['h-full rounded-full transition-all duration-300 ease-out', liveHpBarClass]"
                :style="{ width: `${gameRoomStore.liveHeroHp}%` }"
              />
            </div>
          </div>

          <div class="pointer-events-auto flex items-center gap-1.5">
            <button
              v-if="isCoastalDrive"
              type="button"
              tabindex="-1"
              data-testid="coastal-cam-toggle"
              :title="localeStore.t('gameroom.drive.camToggleTitle')"
              :aria-label="localeStore.t('gameroom.drive.camToggleTitle')"
              class="h-9 px-2.5 rounded-xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap"
              @click="(e) => blurClick(e, handleToggleCoastalCam)"
            >
              <Car class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                {{
                  coastalCamView === 'cockpit'
                    ? localeStore.t('gameroom.drive.camCockpit')
                    : localeStore.t('gameroom.drive.camChase')
                }}
              </span>
            </button>

            <button
              v-if="isCoastalDrive"
              type="button"
              tabindex="-1"
              data-testid="coastal-sky-toggle"
              :title="localeStore.t('gameroom.sky.toggleTitle', { time: coastalSkyClock })"
              :aria-label="localeStore.t('gameroom.sky.toggleTitle', { time: coastalSkyClock })"
              class="h-9 px-2.5 rounded-xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center gap-1.5 cursor-pointer shadow-sm tabular-nums whitespace-nowrap"
              @click="(e) => blurClick(e, handleCycleCoastalSky)"
            >
              <component
                :is="coastalSkyIcon"
                :class="[
                  'w-3.5 h-3.5 shrink-0',
                  coastalSkyPhase === 'evening' || coastalSkyPhase === 'night'
                    ? 'text-indigo-500 dark:text-indigo-300'
                    : 'text-amber-500 dark:text-amber-300',
                ]"
              />
              <span>{{ coastalSkyLabel }}</span>
            </button>

            <button
              v-if="isHorizonGaze"
              type="button"
              tabindex="-1"
              data-testid="gameroom-gentle-pace-btn"
              :aria-pressed="gazeGentlePace"
              :class="[
                'h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shadow-sm whitespace-nowrap shrink-0 transition-colors',
                gazeGentlePace
                  ? 'bg-emerald-700 text-white border-emerald-500'
                  : 'bg-white/92 dark:bg-[#0B171C]/92 border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)]',
              ]"
              @click="(e) => blurClick(e, handleToggleGazeGentlePace)"
            >
              <Feather class="w-3.5 h-3.5 shrink-0" />
              <span>{{ localeStore.t('eye.gentlePace') }}</span>
            </button>

            <button
              type="button"
              tabindex="-1"
              :aria-label="gameRoomStore.inputMode === 'camera' ? localeStore.t('calib.switchSim') : localeStore.t('calib.tryWebcam')"
              class="h-9 px-2.5 rounded-xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              @click="(e) => blurClick(e, handleToggleInputMode)"
            >
              <component :is="gameRoomStore.inputMode === 'camera' ? Camera : Keyboard" class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ gameRoomStore.inputMode === 'camera' ? localeStore.t('hud.webcam') : localeStore.t('hud.simMode') }}</span>
            </button>

            <button
              type="button"
              tabindex="-1"
              :aria-label="gameRoomStore.musicEnabled ? localeStore.t('gameroom.musicOff') : localeStore.t('gameroom.musicOn')"
              class="h-9 w-9 rounded-xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center justify-center cursor-pointer shadow-sm"
              @click="(e) => blurClick(e, () => gameRoomStore.toggleMusic())"
            >
              <Music :class="['w-4 h-4', gameRoomStore.musicEnabled ? 'text-[var(--df-accent)]' : 'text-[var(--df-text-muted)] opacity-55']" />
            </button>

            <button
              type="button"
              tabindex="-1"
              :aria-label="gameRoomStore.sfxMuted ? 'Unmute SFX' : 'Mute SFX'"
              class="h-9 w-9 rounded-xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center justify-center cursor-pointer shadow-sm"
              @click="(e) => blurClick(e, () => gameRoomStore.toggleSfxMute())"
            >
              <VolumeX v-if="gameRoomStore.sfxMuted" class="w-4 h-4 text-rose-500" />
              <Volume2 v-else class="w-4 h-4 text-[var(--df-accent)]" />
            </button>

            <button
              type="button"
              tabindex="-1"
              data-testid="firefly-pause-btn"
              aria-label="Pause game (Escape)"
              class="h-9 w-9 rounded-xl bg-white/92 dark:bg-[#0B171C]/92 border border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center justify-center cursor-pointer shadow-sm"
              @click="(e) => blurClick(e, () => { clearHeldInputs(); gameRoomStore.pauseRound(); })"
            >
              <Pause class="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <!-- Gentle Anti-Jerkiness Whisper Banner -->
      <div
        v-if="gameRoomStore.warningCueKey"
        role="status"
        aria-live="polite"
        class="mx-auto rounded-xl bg-amber-50/95 dark:bg-[#271F14]/95 border border-amber-500/40 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2 shadow-lg"
      >
        <AlertCircle class="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
        <span>{{ localeStore.t(gameRoomStore.warningCueKey) }}</span>
      </div>

      <!-- Bottom Driver Cockpit Console (Sunset Coast Cruise) OR Standard Whisper Bar (2D Games) -->
      <CoastalCockpitHud
        v-if="isCoastalDrive"
        ref="cockpitHudRef"
        :cockpit-state="cockpitState"
        :input-mode="gameRoomStore.inputMode"
        :active-cue-key="gameRoomStore.activeCueKey"
        :sim-buttons="simButtons"
        @sim-control="({ ctrl, active }) => setSimButton(ctrl, active)"
        @wheel-drag="handleCockpitWheelDrag"
        @set-transmission-mode="handleSetTransmissionMode"
        @set-gear="handleSetGear"
        @toggle-drive-state="handleToggleDriveState"
        @set-drive-state="handleSetDriveState"
        @finish="finishRoundNow"
      />

      <div v-else class="flex flex-col items-center gap-2">
        <div class="flex flex-wrap items-center justify-center gap-2">
          <div
            class="rounded-xl bg-white/90 dark:bg-[#0B171C]/90 border border-[var(--df-border)] px-3.5 py-1.5 text-xs font-medium text-[var(--df-text)] shadow-md inline-flex items-center gap-2"
          >
            <Eye v-if="isHorizonGaze" class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
            <Target v-else-if="isBambooArchery" class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
            <Hand v-else class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
            <span>{{ localeStore.t(gameRoomStore.activeCueKey) }}</span>
          </div>

          <button
            v-if="isBambooArchery && archeryCalibrating"
            type="button"
            tabindex="-1"
            data-testid="archery-skip-calib-btn"
            class="pointer-events-auto h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-md cursor-pointer transition-colors"
            @click="(e) => blurClick(e, handleSkipArcheryCalibration)"
          >
            {{ localeStore.t('gameroom.archery.skipCalib') }}
          </button>
        </div>

        <div
          v-if="gameRoomStore.inputMode === 'simulated'"
          class="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-white/94 dark:bg-[#0B171C]/94 border border-[var(--df-border)] px-3 py-2 shadow-xl"
        >
          <button
            v-for="ctrl in simButtons"
            :key="ctrl.id"
            type="button"
            tabindex="-1"
            :data-testid="`firefly-sim-${ctrl.id}`"
            class="h-10 px-3 rounded-lg bg-[var(--df-surface-soft)] dark:bg-[#16272F] hover:bg-[var(--df-surface-elevated)] active:bg-emerald-600 active:text-white border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            @pointerdown.prevent="setSimButton(ctrl, true)"
            @pointerup="setSimButton(ctrl, false)"
            @pointerleave="setSimButton(ctrl, false)"
            @pointercancel="setSimButton(ctrl, false)"
          >
            <span>{{ ctrl.label }}</span>
            <span class="font-mono-tabular text-[10px] opacity-70">[{{ ctrl.key }}]</span>
          </button>

          <button
            type="button"
            tabindex="-1"
            data-testid="firefly-finish-btn"
            class="h-10 px-3 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-600/35 text-xs font-semibold text-emerald-800 dark:text-emerald-200 cursor-pointer transition-colors"
            @click="(e) => blurClick(e, finishRoundNow)"
          >
            {{ localeStore.t('hud.finishSave') }}
          </button>
        </div>

        <div
          v-else
          class="pointer-events-auto"
        >
          <button
            type="button"
            tabindex="-1"
            data-testid="firefly-finish-btn"
            class="h-8 px-3 rounded-lg bg-white/88 dark:bg-[#0B171C]/88 border border-[var(--df-border)] text-[11px] font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] cursor-pointer shadow-sm"
            @click="(e) => blurClick(e, finishRoundNow)"
          >
            {{ localeStore.t('hud.finishSave') }}
          </button>
        </div>
      </div>

      <!-- Floating Real-Time Eye Monitor Overlay (Horizon Lantern Gaze Active Play) -->
      <EyeMonitorOverlay
        v-if="isHorizonGaze"
        ref="activeEyeMonitorRef"
        :visible="true"
        :input-mode="gameRoomStore.inputMode"
        @recenter-gaze="handleRecenterHorizonGaze"
        @enable-camera="handleEnableHorizonCamera"
      />
    </div>

    <!-- 3. PAUSE MODAL -->
    <div
      v-if="gameRoomStore.view === 'paused'"
      data-testid="firefly-pause-modal"
      class="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div class="w-full max-w-sm rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-6 shadow-2xl space-y-4 text-center">
        <h2 class="font-display text-xl font-bold text-[var(--df-text)]">
          {{ localeStore.t('pause.title') }}
        </h2>
        <p class="text-xs text-[var(--df-text-secondary)]">
          {{ localeStore.t('gameroom.pauseDesc') }}
        </p>

        <div class="flex flex-col gap-2 pt-1">
          <Button variant="primary" size="md" data-testid="firefly-resume-btn" @click="gameRoomStore.resumeRound()">
            <Play class="w-4 h-4 fill-current" />
            <span>{{ localeStore.t('pause.resume') }}</span>
          </Button>
          <Button variant="secondary" size="md" @click="finishRoundNow">
            <CheckCircle2 class="w-4 h-4" />
            <span>{{ localeStore.t('pause.finishSave') }}</span>
          </Button>
          <Button
            variant="ghost"
            size="md"
            data-testid="gameroom-pause-evidence-btn"
            @click="evidenceOpen = true"
          >
            <BookOpen class="w-4 h-4 text-[var(--df-accent)]" />
            <span>{{ localeStore.t('evidence.whyThisWorks') }}</span>
          </Button>
          <Button variant="outline" size="md" @click="emit('back-lobby')">
            <ArrowLeft class="w-4 h-4" />
            <span>{{ localeStore.t('gameroom.backToLobby') }}</span>
          </Button>
        </div>
      </div>
    </div>

    <!-- 4. SUMMARY & REWARDS CELEBRATION MODAL -->
    <div
      v-if="gameRoomStore.view === 'summary' && gameRoomStore.lastSummary"
      data-testid="firefly-summary-modal"
      class="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/65 overflow-y-auto"
    >
      <div class="w-full max-w-lg rounded-2xl bg-[var(--df-surface)] border border-emerald-500/35 p-6 sm:p-7 shadow-2xl space-y-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <Sparkles class="w-4 h-4" />
              <span>{{ localeStore.t('gameroom.summaryEyebrow') }}</span>
            </div>
            <h2 class="mt-1 font-display text-2xl font-bold text-[var(--df-text)]">
              {{ localeStore.t(gameRoomStore.activeGame.titleKey) }}
            </h2>
          </div>

          <div
            v-if="gameRoomStore.lastRunIsNewBest"
            data-testid="firefly-new-best"
            class="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300"
          >
            <Trophy class="w-4 h-4" />
            <span>{{ localeStore.t('gameroom.newPersonalBest') }}</span>
          </div>
        </div>

        <!-- Primary Mastery Stat Tiles -->
        <div class="grid grid-cols-3 gap-3 tabular-nums">
          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3 text-center">
            <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.score') }}</div>
            <div class="mt-0.5 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-300">
              {{ gameRoomStore.lastSummary.score }}
            </div>
          </div>
          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3 text-center">
            <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('gameroom.bestComboLabel') }}</div>
            <div class="mt-0.5 font-mono-tabular text-2xl font-bold text-amber-600 dark:text-amber-300">
              x{{ gameRoomStore.lastSummary.bestCombo }}
            </div>
          </div>
          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3 text-center">
            <div class="text-[11px] text-[var(--df-text-muted)]">
              {{ isHorizonGaze ? localeStore.t('eye.headStillnessLabel') : localeStore.t('gameroom.peakWarmthLabel') }}
            </div>
            <div class="mt-0.5 font-mono-tabular text-2xl font-bold text-[var(--df-text)]">
              {{ gameRoomStore.lastSummary.peakWarmthPct }}%
            </div>
          </div>
        </div>

        <!-- Circulation & Physio Hack Rewards Breakdown -->
        <div class="rounded-xl bg-[var(--df-surface-soft)]/75 border border-[var(--df-border)] p-4 space-y-2.5 text-xs tabular-nums">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('gameroom.summaryActions') }}</span>
            <span class="font-semibold text-[var(--df-text)]">
              {{ summaryActionsText }}
            </span>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--df-border)]">
            <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('gameroom.summaryRewards') }}</span>
            <span class="font-semibold text-emerald-700 dark:text-emerald-300">
              {{ localeStore.t('hero.energyGainShort', { amount: gameRoomStore.lastSummary.hpHealed }) }} · +{{ gameRoomStore.lastSummary.xpEarned }} XP · +{{ gameRoomStore.lastSummary.coinsEarned }} Sparks
            </span>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--df-border)]">
            <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('summary.estBurn') }}</span>
            <span class="font-semibold text-[var(--df-text)]">
              {{ Number(gameRoomStore.lastSummary.estimatedCalories || 0).toFixed(1) }} kcal
            </span>
          </div>

          <div class="pt-2 border-t border-[var(--df-border)] flex justify-end">
            <button
              type="button"
              data-testid="gameroom-summary-evidence-btn"
              class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="evidenceOpen = true"
            >
              <BookOpen class="w-3.5 h-3.5 shrink-0" />
              <span>{{ localeStore.t('evidence.viewBenefitsSources') }}</span>
            </button>
          </div>
        </div>

        <!-- 30s Post-Drive Shoulder Mobility Next-Step Callout (Sunset Coast Cruise only) -->
        <div
          v-if="isCoastalDrive"
          data-testid="summary-post-drive-callout"
          class="rounded-xl border border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-950/30 px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
        >
          <div class="flex items-start gap-2.5 min-w-0">
            <Wind class="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
            <div class="min-w-0">
              <div class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('gameroom.postDrive.title') }} · 30s
              </div>
              <p class="text-[11px] text-[var(--df-text-secondary)] leading-snug mt-0.5">
                {{ localeStore.t('gameroom.postDrive.summaryTeaser') }}
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            size="sm"
            data-testid="summary-post-drive-btn"
            class="shrink-0"
            @click="emit('back-lobby', true)"
          >
            <span>{{ localeStore.t('gameroom.postDrive.summaryCta') }}</span>
          </Button>
        </div>

        <!-- Action Buttons: Single-line Play Again + Back to Game Room + Home -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div class="flex items-center gap-2">
            <Button variant="outline" size="md" data-testid="firefly-summary-lobby-btn" @click="emit('back-lobby', false)">
              <ArrowLeft class="w-4 h-4" />
              <span>{{ localeStore.t('gameroom.backToLobby') }}</span>
            </Button>
            <Button variant="ghost" size="md" @click="emit('close-room')">
              <span>{{ localeStore.t('common.title') }}</span>
            </Button>
          </div>

          <Button variant="primary" size="md" data-start="true" data-testid="firefly-play-again-btn" @click="handlePlayAgain">
            <RotateCcw class="w-4 h-4" />
            <span>{{ localeStore.t('summary.playAgain') }}</span>
          </Button>
        </div>
      </div>
    </div>

    <!-- Clinical Evidence & Verified Sources Sheet -->
    <ClinicalEvidenceModal
      :open="evidenceOpen"
      :items="activeGameEvidence ? [activeGameEvidence] : []"
      :initial-id="activeGameEvidence?.id || ''"
      :context-label="gameRoomStore.activeGame ? localeStore.t(gameRoomStore.activeGame.titleKey) : ''"
      @close="evidenceOpen = false"
    />
  </section>
</template>
