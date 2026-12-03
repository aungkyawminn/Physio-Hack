<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { poseTracker } from '../../services/poseTracker.js';
import {
  extractUpperBodyMetrics,
  extractHandMetrics,
  buildNeutralBaseline,
  createPhysioSessionEvaluator,
  stepPhysioSession,
  buildSessionSummary,
  calculateEstimatedCalories,
  healSessionHeroHp,
  HP_HEAL_STANDING_BONUS,
} from '../../services/physioEngine.js';
import {
  extractRawEyeMetrics,
  buildEyeBaseline,
  createBlinkDetectorState,
  stepBlinkDetector,
  EYE_CLINICAL_MET,
} from '../../services/eyeTherapyEngine.js';
import { drawFaceEyeOverlay } from '../../services/eyeCameraPipRenderer.js';
import EyeMonitorOverlay from './EyeMonitorOverlay.vue';
import { soundEngine } from '../../services/soundEngine.js';
import { useGameStore } from '../../stores/gameStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { useConfigStore } from '../../stores/configStore.js';

const emit = defineEmits(['session-finished']);

const gameStore = useGameStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();
const themeStore = useThemeStore();
const configStore = useConfigStore();

const canvasRef = ref(null);
const videoRef = ref(null);
const eyeMonitorRef = ref(null);

// Mutable simulation state kept strictly outside Vue reactivity for zero-GC 60fps loop
let rafId = null;
let lastFrameMs = 0;
let hudSyncAccum = 0;
let canvasW = 1280;
let canvasH = 720;
let resizeObserver = null;

// Calibration accumulator
let calibElapsed = 0;
let calibSamples = [];
let eyeCalibSamples = [];
let eyeBaseline = null;
let blinkDetector = createBlinkDetectorState();
let lastCalibWholeSec = 3;

// Gameplay evaluator & zero-GC pooled particles (ring buffer of 64)
let sessionEval = null;
let lastLandmarks = null;
let lastHands = null;
let lastEyeMetrics = null;
let lastRawEye = null;
let lastFaceLandmarks = null;
let manualEyeCheckpointQueued = false;
let hitFlashAlpha = 0;
let hitstopTimer = 0;
let standingPromptShownThisRun = false;

const PARTICLE_COUNT = 64;
const particles = Array.from({ length: PARTICLE_COUNT }, () => ({
  active: false,
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  life: 0,
  maxLife: 1,
  radius: 4,
  color: '#34D399',
}));
let particleCursor = 0;

// Floating relief orbs for Scapular W stage (fixed small pool)
const reliefOrbs = Array.from({ length: 5 }, (_, i) => ({
  angle: (i / 5) * Math.PI * 2,
  dist: 0.28 + (i % 2) * 0.06,
  pulse: i * 1.1,
  collected: 0,
}));

// Held keyboard + on-screen sim button inputs
const heldKeys = new Set();
const simButtons = {
  shrugUp: false,
  shrugDrop: false,
  chestOpen: false,
  chinTuck: false,
  rotLeft: false,
  rotRight: false,
  breathInhale: false,
  handFist: false,
  handFan: false,
};

function spawnParticles(cx, cy, count = 14, color = '#34D399') {
  for (let i = 0; i < count; i++) {
    const p = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_COUNT;
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const speed = 45 + Math.random() * 115;
    p.active = true;
    p.x = cx;
    p.y = cy;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed - 25;
    p.life = 0.7 + Math.random() * 0.55;
    p.maxLife = p.life;
    p.radius = 3 + Math.random() * 4;
    p.color = color;
  }
}

function syncSimulatedInputs() {
  let shrug = 0;
  if (heldKeys.has('KeyW') || heldKeys.has('ArrowUp') || simButtons.shrugUp) shrug = 1;
  else if (heldKeys.has('KeyS') || heldKeys.has('ArrowDown') || simButtons.shrugDrop) shrug = -0.8;

  const chestOpen = heldKeys.has('KeyE') || simButtons.chestOpen ? 1 : 0;
  const chinTuck = heldKeys.has('KeyC') || simButtons.chinTuck ? 1 : 0;

  let rotation = 0;
  if (heldKeys.has('KeyA') || heldKeys.has('ArrowLeft') || simButtons.rotLeft) rotation -= 1;
  if (heldKeys.has('KeyD') || heldKeys.has('ArrowRight') || simButtons.rotRight) rotation += 1;

  const breathInhale = heldKeys.has('Space') || simButtons.breathInhale;
  const handFist = heldKeys.has('KeyF') || simButtons.handFist ? 1 : 0;
  const handFan = heldKeys.has('KeyG') || simButtons.handFan ? 1 : 0;
  const wristWave = rotation;

  poseTracker.setSimulatedInput({
    shrug,
    chestOpen,
    chinTuck,
    rotation,
    breathInhale,
    handFist,
    handFan,
    wristWave,
  });
}

function clearAllInputs() {
  heldKeys.clear();
  Object.keys(simButtons).forEach((k) => {
    simButtons[k] = false;
  });
  syncSimulatedInputs();
}

function handleKeyDown(e) {
  if (gameStore.screen === 'title' || gameStore.screen === 'gameover') return;
  if (document.querySelector('[data-testid="clinical-evidence-modal"]')) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

  if (!e.repeat) {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      if (gameStore.screen === 'playing') gameStore.pauseGame();
      else if (gameStore.screen === 'paused') gameStore.resumeGame();
      return;
    }
    if (e.code === 'KeyM') {
      e.preventDefault();
      gameStore.toggleMute();
      return;
    }
    if (e.code === 'Space' && gameStore.screen === 'playing' && gameStore.isEyeStage) {
      e.preventDefault();
      manualEyeCheckpointQueued = true;
      return;
    }
  }

  if (
    [
      'KeyW',
      'KeyS',
      'KeyA',
      'KeyD',
      'KeyE',
      'KeyC',
      'KeyF',
      'KeyG',
      'Space',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
    ].includes(e.code)
  ) {
    if (e.code === 'Space') e.preventDefault();
    heldKeys.add(e.code);
    syncSimulatedInputs();
  }
}

function handleKeyUp(e) {
  if (heldKeys.has(e.code)) {
    heldKeys.delete(e.code);
    syncSimulatedInputs();
  }
}

function handleBlurOrVisibility() {
  clearAllInputs();
}

function isEyeActiveProtocol() {
  const activeProto =
    gameStore.activeProtocolOverride || userStore.entitlements.equippedProtocolId || 'daily-desk-relief';
  return (
    activeProto === 'digital-eye-reset' ||
    activeProto === 'eye-neck-reset' ||
    String(gameStore.preferredStartStageId || '').startsWith('eye-')
  );
}

async function setupInputSource() {
  if (gameStore.inputMode === 'camera') {
    gameStore.cameraStatus = 'loading';
    gameStore.cameraMessage = localeStore.t('camera.initializing');
    const activeProto =
      gameStore.activeProtocolOverride || userStore.entitlements.equippedProtocolId || 'daily-desk-relief';
    const isPureEye = activeProto === 'digital-eye-reset';
    const res = isPureEye
      ? await poseTracker.initFaceCamera(videoRef.value)
      : await poseTracker.initCamera(videoRef.value);
    if (res.ok) {
      gameStore.cameraStatus = 'ready';
      gameStore.cameraMessage = '';
      const needsHands =
        activeProto === 'hand-finger-relief' ||
        activeProto === 'gamer-wrist-recovery' ||
        gameStore.preferredStartStageId === 'finger-bloom' ||
        gameStore.preferredStartStageId === 'wrist-tendon-glide';
      if (needsHands) {
        poseTracker.ensureHandLandmarker();
      }
      if (!isPureEye && isEyeActiveProtocol()) {
        poseTracker.ensureFaceLandmarker();
      }
    } else {
      gameStore.setInputMode('simulated');
      gameStore.cameraStatus = 'error';
      if (res.reason?.includes('declined')) gameStore.cameraMessage = localeStore.t('camera.denied');
      else if (res.reason?.includes('No webcam detected')) gameStore.cameraMessage = localeStore.t('camera.notFound');
      else if (res.reason?.includes('No webcam API')) gameStore.cameraMessage = localeStore.t('camera.noApi');
      else gameStore.cameraMessage = localeStore.t('camera.unavailable');
    }
  } else {
    poseTracker.enableSimulatedMode();
    lastFaceLandmarks = null;
    gameStore.cameraStatus = 'ready';
    gameStore.cameraMessage = '';
  }
}

function startNewRunCalibration() {
  calibElapsed = 0;
  calibSamples = [];
  eyeCalibSamples = [];
  eyeBaseline = null;
  blinkDetector = createBlinkDetectorState();
  lastEyeMetrics = null;
  lastRawEye = null;
  lastFaceLandmarks = null;
  manualEyeCheckpointQueued = false;
  lastCalibWholeSec = 3;
  standingPromptShownThisRun = false;
  clearAllInputs();
  setupInputSource();
}

function handleRecenterEyeGaze() {
  if (lastRawEye) {
    eyeBaseline = {
      ...(eyeBaseline || buildEyeBaseline([])),
      gazeCenterX: lastRawEye.gazeX ?? 0,
      gazeCenterY: lastRawEye.gazeY ?? 0,
      headYawDeg: lastRawEye.headYawDeg ?? 0,
      headPitchDeg: lastRawEye.headPitchDeg ?? 0,
    };
  }
  blinkDetector.smoothedGazeX = 0;
  blinkDetector.smoothedGazeY = 0;
}

function handleEnableEyeCamera() {
  gameStore.setInputMode('camera');
}

function finalizeCalibrationAndPlay() {
  const baseline = buildNeutralBaseline(calibSamples);
  eyeBaseline = buildEyeBaseline(eyeCalibSamples);
  blinkDetector = createBlinkDetectorState();
  const durationSec = Math.max(30, (userStore.sessionDurationMin || 3) * 60);
  const protocolId =
    gameStore.activeProtocolOverride || userStore.entitlements.equippedProtocolId || 'daily-desk-relief';
  const startingHp = userStore.currentHeroHp;
  sessionEval = createPhysioSessionEvaluator(protocolId, durationSec, startingHp, {
    ...configStore.mechanics,
    eyeGentlePace: gameStore.eyeGentlePace,
  });
  if (gameStore.preferredStartStageId && sessionEval.stages) {
    const preferredIdx = sessionEval.stages.findIndex((s) => s.id === gameStore.preferredStartStageId);
    if (preferredIdx >= 0) {
      sessionEval.stageIndex = preferredIdx;
    }
  }
  const firstStage = sessionEval.stages[sessionEval.stageIndex] || sessionEval.stages[0];
  standingPromptShownThisRun = false;
  manualEyeCheckpointQueued = false;
  clearAllInputs();
  if (firstStage) {
    gameStore.updateHudSnapshot({
      activeStageId: firstStage.id,
      activeStageIndex: sessionEval.stageIndex,
      totalStages: sessionEval.stages.length,
      stageRepsDone: 0,
      stageTargetReps: firstStage.targetReps,
      activeStageTitle: firstStage.title,
      activeStageCue: firstStage.cue,
      activeStageHint: firstStage.shortKeyHint,
      shrugPhase: 'idle',
      handPhase: 'idle',
      wristTargetSide: sessionEval.wristTargetSide,
      isEyeStage: Boolean(firstStage.isEyeStage),
      isEyeProtocol: Boolean(sessionEval.isEyeProtocol),
      eyePhase: 'idle',
      eyeCompleteBlinks: 0,
      eyeHeadStillnessPct: 96,
      eyeRestRemainingSec: 20,
      supportsClosedEyes: Boolean(firstStage.supportsClosedEyes),
      stageProgress: 0,
      holdMeter: 0,
      isAligned: false,
      breathPhase: 'inhale',
      breathLabel: 'Inhale slowly',
      breathRemainingSec: 4,
      remainingSessionSec: durationSec,
      elapsedSessionSec: 0,
      score: 0,
      combo: 1,
      exercisesCompleted: 0,
      liveHeroHp: startingHp,
      liveSymmetryPct: 95,
      liveEstimatedKcal: 0,
      warningBanner: '',
    });
  }
  gameStore.beginPlaying(baseline, userStore.sessionDurationMin || 3, startingHp);
  soundEngine.playStageComplete();
}

function finishActiveSession() {
  if (!sessionEval) return;
  const summary = buildSessionSummary(sessionEval, {
    weightKg: userStore.weightKg,
    inputMode: gameStore.inputMode,
    standingResetCompleted: gameStore.standingResetDone,
  });
  gameStore.finishSession(summary);
  emit('session-finished', summary);
}

function completeStandingResetBonus() {
  gameStore.standingResetDone = true;
  gameStore.standingPromptOpen = false;
  if (sessionEval) {
    sessionEval.standingResetCompleted = true;
    sessionEval.score += 180;
    const standingBonus = configStore.mechanics.hpHealStandingBonus ?? HP_HEAL_STANDING_BONUS;
    const healed = healSessionHeroHp(sessionEval, standingBonus);
    gameStore.pulseHpHeal(healed, sessionEval.liveHp);
    spawnParticles(canvasW * 0.5, canvasH * 0.45, 24, '#34D399');
    soundEngine.playStageComplete();
  }
}

function setSimButton(name, active) {
  if (name in simButtons) {
    simButtons[name] = Boolean(active);
    syncSimulatedInputs();
  }
}

function stepStage(delta = 1) {
  if (!sessionEval || !sessionEval.stages || sessionEval.stages.length === 0) return;
  const count = sessionEval.stages.length;
  sessionEval.stageIndex = ((sessionEval.stageIndex + delta) % count + count) % count;
  sessionEval.stageRepsDone = 0;
  sessionEval.shrugPhase = 'idle';
  sessionEval.shrugCharge = 0;
  sessionEval.shrugHoldSec = 0;
  sessionEval.shrugReleaseSec = 0;
  sessionEval.scapularHoldSec = 0;
  sessionEval.tuckHoldSec = 0;
  sessionEval.rotationHoldSec = 0;
  sessionEval.breathAlignSec = 0;
  sessionEval.handPhase = 'idle';
  sessionEval.handCharge = 0;
  sessionEval.handHoldSec = 0;
  sessionEval.handBloomSec = 0;
  sessionEval.wristHoldSec = 0;
  sessionEval.eyeStageElapsedSec = 0;
  sessionEval.eyeLastAudioCue = null;
  sessionEval.eyeRestRemainingSec = 20;
  const nextStage = sessionEval.stages[sessionEval.stageIndex];
  if (nextStage) {
    gameStore.updateHudSnapshot({
      activeStageId: nextStage.id,
      activeStageIndex: sessionEval.stageIndex,
      totalStages: count,
      stageRepsDone: 0,
      stageTargetReps: nextStage.targetReps,
      activeStageTitle: nextStage.title,
      activeStageCue: nextStage.cue,
      activeStageHint: nextStage.shortKeyHint,
      shrugPhase: 'idle',
      handPhase: 'idle',
      wristTargetSide: sessionEval.wristTargetSide,
      isEyeStage: Boolean(nextStage.isEyeStage),
      isEyeProtocol: Boolean(sessionEval.isEyeProtocol),
      eyePhase: 'idle',
      eyeCompleteBlinks: sessionEval.eyeCompleteBlinks,
      eyeHeadStillnessPct: gameStore.eyeHeadStillnessPct,
      eyeRestRemainingSec: 20,
      supportsClosedEyes: Boolean(nextStage.supportsClosedEyes),
      stageProgress: 0,
      holdMeter: 0,
      isAligned: false,
      breathPhase: gameStore.breathPhase,
      breathLabel: gameStore.breathLabel,
      breathRemainingSec: gameStore.breathRemainingSec,
      remainingSessionSec: gameStore.remainingSessionSec,
      elapsedSessionSec: gameStore.elapsedSessionSec,
      score: Math.round(sessionEval.score),
      combo: sessionEval.combo,
      exercisesCompleted: sessionEval.exercisesCompleted,
      liveSymmetryPct: gameStore.liveSymmetryPct,
      liveEstimatedKcal: gameStore.liveEstimatedKcal,
      warningBanner: '',
    });
  }
  soundEngine.playCalibrationTick(sessionEval.stageIndex);
}

function getThemePalette() {
  const theme = userStore.entitlements.equippedThemeId || 'nordic-cedar';
  const isLight = themeStore.isLight;

  if (isLight) {
    if (theme === 'kyoto-moss') {
      return {
        isLight: true,
        bgTop: '#EEF6F0',
        bgBottom: '#DCECE0',
        grid: 'rgba(18, 52, 30, 0.06)',
        accent: '#16A34A',
        accentSoft: 'rgba(22, 163, 74, 0.16)',
        warm: '#CA8A04',
        line: 'rgba(22, 54, 34, 0.58)',
        dash: 'rgba(22, 54, 34, 0.3)',
        silhouetteFill: 'rgba(22, 54, 34, 0.07)',
        silhouetteStroke: 'rgba(22, 54, 34, 0.22)',
        jointFill: '#FFFFFF',
        jointStroke: '#10261A',
        orbIdle: '#647D72',
      };
    }
    if (theme === 'twilight-fjord') {
      return {
        isLight: true,
        bgTop: '#EEF4FA',
        bgBottom: '#DCE8F5',
        grid: 'rgba(18, 42, 68, 0.06)',
        accent: '#0284C7',
        accentSoft: 'rgba(2, 132, 199, 0.16)',
        warm: '#D97706',
        line: 'rgba(18, 44, 72, 0.58)',
        dash: 'rgba(18, 44, 72, 0.3)',
        silhouetteFill: 'rgba(18, 44, 72, 0.07)',
        silhouetteStroke: 'rgba(18, 44, 72, 0.22)',
        jointFill: '#FFFFFF',
        jointStroke: '#0F2236',
        orbIdle: '#627B94',
      };
    }
    return {
      isLight: true,
      bgTop: '#EFF5F3',
      bgBottom: '#DDEBE6',
      grid: 'rgba(16, 44, 48, 0.06)',
      accent: '#059669',
      accentSoft: 'rgba(5, 150, 105, 0.16)',
      warm: '#D97706',
      line: 'rgba(20, 52, 58, 0.6)',
      dash: 'rgba(20, 52, 58, 0.32)',
      silhouetteFill: 'rgba(16, 46, 52, 0.07)',
      silhouetteStroke: 'rgba(16, 46, 52, 0.22)',
      jointFill: '#FFFFFF',
      jointStroke: '#102026',
      orbIdle: '#5E7A76',
    };
  }

  if (theme === 'kyoto-moss') {
    return {
      isLight: false,
      bgTop: '#101B15',
      bgBottom: '#182A21',
      grid: 'rgba(226, 238, 234, 0.05)',
      accent: '#4ADE80',
      accentSoft: 'rgba(74, 222, 128, 0.22)',
      warm: '#EAB308',
      line: 'rgba(218, 240, 226, 0.55)',
      dash: 'rgba(226, 238, 234, 0.35)',
      silhouetteFill: 'rgba(226, 238, 234, 0.08)',
      silhouetteStroke: 'rgba(226, 238, 234, 0.2)',
      jointFill: '#F1F5F3',
      jointStroke: '#0D161A',
      orbIdle: '#E2ECE8',
    };
  }
  if (theme === 'twilight-fjord') {
    return {
      isLight: false,
      bgTop: '#0E1724',
      bgBottom: '#16263A',
      grid: 'rgba(226, 238, 234, 0.05)',
      accent: '#38BDF8',
      accentSoft: 'rgba(56, 189, 248, 0.22)',
      warm: '#FBBF24',
      line: 'rgba(210, 232, 248, 0.55)',
      dash: 'rgba(226, 238, 234, 0.35)',
      silhouetteFill: 'rgba(226, 238, 234, 0.08)',
      silhouetteStroke: 'rgba(226, 238, 234, 0.2)',
      jointFill: '#F1F5F3',
      jointStroke: '#0D161A',
      orbIdle: '#E2ECE8',
    };
  }
  return {
    isLight: false,
    bgTop: '#10191E',
    bgBottom: '#192930',
    grid: 'rgba(226, 238, 234, 0.05)',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.22)',
    warm: '#F59E0B',
    line: 'rgba(226, 238, 234, 0.55)',
    dash: 'rgba(226, 238, 234, 0.35)',
    silhouetteFill: 'rgba(226, 238, 234, 0.08)',
    silhouetteStroke: 'rgba(226, 238, 234, 0.2)',
    jointFill: '#F1F5F3',
    jointStroke: '#0D161A',
    orbIdle: '#E2ECE8',
  };
}

const HAND_BONE_CHAINS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
];

function drawHandStageVisuals(ctx, pal, handsList, stepResult, mapX, mapY) {
  const stageId = stepResult.activeStage.id;
  const centerX = canvasW * 0.5;
  const centerY = canvasH * 0.54;
  const palmCenters = [
    { x: canvasW * 0.34, y: centerY },
    { x: canvasW * 0.66, y: centerY },
  ];

  // 1. Stage-specific interactive rings/arcs behind the hands
  if (stageId === 'finger-bloom') {
    const isBlooming = sessionEval.handPhase === 'blooming';
    const guideR = isBlooming ? 118 + stepResult.holdMeter * 26 : 82 - stepResult.holdMeter * 14;

    palmCenters.forEach((pc) => {
      ctx.save();
      const grad = ctx.createRadialGradient(pc.x, pc.y, 12, pc.x, pc.y, guideR + 22);
      grad.addColorStop(0, isBlooming ? pal.accentSoft : 'rgba(217, 119, 6, 0.14)');
      grad.addColorStop(1, 'rgba(5, 150, 105, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, guideR + 22, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isBlooming ? pal.accent : pal.warm;
      ctx.lineWidth = 2.5;
      if (!isBlooming) ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, guideR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Progress ring arc
      ctx.strokeStyle = isBlooming ? pal.accent : pal.warm;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, guideR + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stepResult.holdMeter);
      ctx.stroke();
      ctx.restore();
    });

    ctx.save();
    ctx.font = '600 13px "DM Sans", "Noto Sans Myanmar", sans-serif';
    ctx.fillStyle = isBlooming ? pal.accent : pal.warm;
    ctx.textAlign = 'center';
    ctx.fillText(
      isBlooming ? localeStore.t('canvas.bloomZone') : localeStore.t('canvas.fistZone'),
      centerX,
      canvasH * 0.25
    );
    ctx.restore();
  } else if (stageId === 'wrist-tendon-glide') {
    const targetLeft = sessionEval.wristTargetSide < 0;
    palmCenters.forEach((pc) => {
      ctx.save();
      const arcR = 112;
      // Left radial/ulnar target arc
      ctx.strokeStyle = targetLeft ? pal.accent : pal.dash;
      ctx.lineWidth = targetLeft ? 6 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(pc.x, pc.y + 70, arcR, Math.PI * 1.18, Math.PI * 1.44);
      ctx.stroke();

      // Right radial/ulnar target arc
      ctx.strokeStyle = !targetLeft ? pal.accent : pal.dash;
      ctx.lineWidth = !targetLeft ? 6 : 2.5;
      ctx.beginPath();
      ctx.arc(pc.x, pc.y + 70, arcR, Math.PI * 1.56, Math.PI * 1.82);
      ctx.stroke();
      ctx.restore();
    });

    ctx.save();
    ctx.font = '600 13px "DM Sans", "Noto Sans Myanmar", sans-serif';
    ctx.fillStyle = pal.accent;
    ctx.textAlign = 'center';
    ctx.fillText(
      targetLeft ? localeStore.t('canvas.wristLeftZone') : localeStore.t('canvas.wristRightZone'),
      centerX,
      canvasH * 0.25
    );
    ctx.restore();
  }

  // 2. Render articulated 21-point hands (palm shield + 5 finger chains + fingertip bloom nodes)
  if (!Array.isArray(handsList) || handsList.length === 0) return;

  handsList.forEach((handLm) => {
    if (!handLm || handLm.length < 21) return;
    const pts = handLm.map((p) => ({ x: mapX(p.x), y: mapY(p.y) }));

    ctx.save();
    // Soft ergonomic palm polygon fill
    const palmIdx = [0, 1, 5, 9, 13, 17];
    ctx.fillStyle = stepResult.isAligned ? pal.accentSoft : pal.silhouetteFill;
    ctx.strokeStyle = stepResult.isAligned ? pal.accent : pal.silhouetteStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    palmIdx.forEach((idx, i) => {
      if (i === 0) ctx.moveTo(pts[idx].x, pts[idx].y);
      else ctx.lineTo(pts[idx].x, pts[idx].y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Knuckle ridge bridge (5 -> 9 -> 13 -> 17)
    ctx.strokeStyle = stepResult.isAligned ? pal.accent : pal.line;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    [5, 9, 13, 17].forEach((idx, i) => {
      if (i === 0) ctx.moveTo(pts[idx].x, pts[idx].y);
      else ctx.lineTo(pts[idx].x, pts[idx].y);
    });
    ctx.stroke();

    // 5 Articulated finger bone chains
    HAND_BONE_CHAINS.forEach((chain) => {
      ctx.beginPath();
      chain.forEach((idx, i) => {
        if (i === 0) ctx.moveTo(pts[idx].x, pts[idx].y);
        else ctx.lineTo(pts[idx].x, pts[idx].y);
      });
      ctx.strokeStyle = stepResult.isAligned ? pal.accent : pal.line;
      ctx.lineWidth = 4;
      ctx.stroke();
    });

    // Joint circles & glowing fingertips
    const tipSet = new Set([4, 8, 12, 16, 20]);
    for (let i = 0; i < pts.length; i += 1) {
      const isTip = tipSet.has(i);
      const isWrist = i === 0;
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, isTip ? 6.5 : isWrist ? 7.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = isTip || isWrist ? pal.accent : pal.jointFill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pal.jointStroke;
      ctx.stroke();
    }
    ctx.restore();
  });
}

function drawEyeStageVisuals(ctx, nowMs, stepResult) {
  const stageId = stepResult.activeStage.id;
  const guided = stepResult.eyeGuidedFrame || sessionEval.eyeGuidedFrame || {};
  const cx = canvasW * 0.5;
  const cy = canvasH * 0.52;

  // Dedicated low-glare twilight slate canvas for visual comfort (even in Light UI theme)
  ctx.save();
  const bg = ctx.createLinearGradient(0, 0, 0, canvasH);
  if (stageId === 'eye-horizon-rest') {
    bg.addColorStop(0, '#070E12');
    bg.addColorStop(1, '#0C171D');
  } else {
    bg.addColorStop(0, '#0A1318');
    bg.addColorStop(1, '#102028');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle distant mountain silhouette at bottom horizon
  ctx.fillStyle = 'rgba(20, 39, 48, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, canvasH);
  ctx.lineTo(0, canvasH * 0.78);
  ctx.quadraticCurveTo(canvasW * 0.22, canvasH * 0.68, canvasW * 0.45, canvasH * 0.77);
  ctx.quadraticCurveTo(canvasW * 0.72, canvasH * 0.66, canvasW, canvasH * 0.76);
  ctx.lineTo(canvasW, canvasH);
  ctx.closePath();
  ctx.fill();

  if (stageId === 'eye-slow-blink') {
    // Natural 2-eye binocular illustration responding live to Left/Right eyelids in Camera Mode
    // or smoothly animating with the 2s slow-blink guide in Camera-Free Guided Mode.
    const guidedClosure = Math.max(0, Math.min(1, Number(guided.lidClosure) || 0));
    const hasLiveCamEyes = gameStore.inputMode === 'camera' && Boolean(lastEyeMetrics?.faceDetected);
    const leftClosure = hasLiveCamEyes
      ? Math.max(0, Math.min(1, Number(lastEyeMetrics.blinkLeftNorm ?? guidedClosure)))
      : guidedClosure;
    const rightClosure = hasLiveCamEyes
      ? Math.max(0, Math.min(1, Number(lastEyeMetrics.blinkRightNorm ?? guidedClosure)))
      : guidedClosure;
    const avgClosure = (leftClosure + rightClosure) * 0.5;
    const isClosing = guided.phase === 'closing' || avgClosure >= 0.52;

    // Responsive binocular spacing scaled to canvas width
    const eyeGap = Math.min(canvasW * 0.125, 118);
    const eyeHalfW = Math.min(canvasW * 0.088, 80);
    const eyeMaxH = Math.min(canvasH * 0.068, 42);
    const eyesCenterY = cy - 6;

    // Ambient breathing aura behind both eyes
    const glow = ctx.createRadialGradient(cx, eyesCenterY, 24, cx, eyesCenterY, eyeGap + eyeHalfW + 96);
    glow.addColorStop(0, isClosing ? 'rgba(245, 158, 11, 0.24)' : 'rgba(52, 211, 153, 0.22)');
    glow.addColorStop(1, 'rgba(10, 19, 24, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, eyesCenterY, eyeGap + eyeHalfW + 96, 0, Math.PI * 2);
    ctx.fill();

    // Soft subtle nose-bridge guideline between the two eyes
    ctx.strokeStyle = 'rgba(226, 238, 234, 0.10)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, eyesCenterY - 12);
    ctx.quadraticCurveTo(cx, eyesCenterY + 26, cx, eyesCenterY + 46);
    ctx.stroke();

    // Subtle iris gaze offset (in Camera Mode eyes look softly where the user looks)
    const irisLookX = hasLiveCamEyes ? Math.max(-1, Math.min(1, lastEyeMetrics.gazeX || 0)) * (eyeHalfW * 0.24) : 0;
    const irisLookY = hasLiveCamEyes ? Math.max(-1, Math.min(1, lastEyeMetrics.gazeY || 0)) * (eyeMaxH * 0.18) : 0;

    const drawSingleEye = (ex, ey, closureVal, sideSign) => {
      const c = Math.max(0, Math.min(1, closureVal));
      const openH = Math.max(2, (1 - c * 0.94) * eyeMaxH);
      const browLift = (1 - c) * 6;
      const strokeCol = c >= 0.52 || isClosing ? '#FBBF24' : '#34D399';

      // Delicate eyebrow arch above each eye
      ctx.save();
      ctx.strokeStyle = 'rgba(226, 238, 234, 0.36)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - eyeHalfW * 0.88, ey - eyeMaxH - 18 - browLift * 0.4);
      ctx.quadraticCurveTo(
        ex + sideSign * 6,
        ey - eyeMaxH - 34 - browLift,
        ex + eyeHalfW * 0.88,
        ey - eyeMaxH - 20 - browLift * 0.5
      );
      ctx.stroke();

      // Almond eye path (used both for clipping sclera/iris and outer lid stroke)
      const traceAlmond = () => {
        ctx.beginPath();
        ctx.moveTo(ex - eyeHalfW, ey);
        ctx.quadraticCurveTo(ex, ey - openH, ex + eyeHalfW, ey);
        ctx.quadraticCurveTo(ex, ey + openH, ex - eyeHalfW, ey);
        ctx.closePath();
      };

      if (c < 0.88) {
        // Clip sclera + iris + pupil cleanly inside opening eyelids
        ctx.save();
        traceAlmond();
        ctx.clip();

        // Low-glare soft twilight sclera (calm off-white tint, never harsh glare)
        const scleraGrad = ctx.createRadialGradient(ex, ey, 4, ex, ey, eyeHalfW);
        scleraGrad.addColorStop(0, 'rgba(226, 240, 236, 0.22)');
        scleraGrad.addColorStop(1, 'rgba(148, 184, 178, 0.08)');
        ctx.fillStyle = scleraGrad;
        ctx.fillRect(ex - eyeHalfW - 2, ey - eyeMaxH - 2, eyeHalfW * 2 + 4, eyeMaxH * 2 + 4);

        // Layered iris & pupil
        const ix = ex + irisLookX;
        const iy = ey + irisLookY;
        const irisR = Math.min(22, eyeMaxH * 0.56);
        const irisGrad = ctx.createRadialGradient(ix, iy, 3, ix, iy, irisR);
        irisGrad.addColorStop(0, '#0F766E');
        irisGrad.addColorStop(0.68, isClosing ? '#D97706' : '#10B981');
        irisGrad.addColorStop(1, '#064E3B');
        ctx.fillStyle = irisGrad;
        ctx.beginPath();
        ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
        ctx.fill();

        // Subtle limbal iris ring
        ctx.strokeStyle = isClosing ? 'rgba(253, 224, 120, 0.55)' : 'rgba(167, 243, 208, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Calm dark pupil
        ctx.fillStyle = '#071318';
        ctx.beginPath();
        ctx.arc(ix, iy, irisR * 0.44, 0, Math.PI * 2);
        ctx.fill();

        // Gentle specular catchlight dot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.beginPath();
        ctx.arc(ix - irisR * 0.26, iy - irisR * 0.28, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Crisp upper & lower eyelids
        traceAlmond();
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Subtle upper eyelid crease
        ctx.strokeStyle = 'rgba(226, 238, 234, 0.20)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(ex - eyeHalfW * 0.78, ey - openH * 0.42 - 6);
        ctx.quadraticCurveTo(ex, ey - openH - 11, ex + eyeHalfW * 0.78, ey - openH * 0.42 - 6);
        ctx.stroke();
      } else {
        // Peaceful fully-closed crescent eyelid with tiny soft lash ticks
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 3.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - eyeHalfW * 0.94, ey - 2);
        ctx.quadraticCurveTo(ex, ey + 15, ex + eyeHalfW * 0.94, ey - 2);
        ctx.stroke();

        // Subtle resting lash accents
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 1.6;
        for (let t = -2; t <= 2; t += 1) {
          const lx = ex + t * (eyeHalfW * 0.28);
          const ly = ey + 7 - Math.abs(t) * 1.4;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + t * 2.5, ly + 6);
          ctx.stroke();
        }
      }

      // Soft lower tear-film shimmer droplets when eyes are calmly open
      if (c < 0.35) {
        const tearAlpha = (0.35 - c) * 1.1;
        ctx.fillStyle = `rgba(110, 231, 183, ${tearAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex - sideSign * (eyeHalfW * 0.62), ey + openH * 0.55 + 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    // Draw symmetrical Left & Right eyes (mirrored viewer perspective: viewer-left = right eye, viewer-right = left eye)
    drawSingleEye(cx - eyeGap, eyesCenterY, rightClosure, -1);
    drawSingleEye(cx + eyeGap, eyesCenterY, leftClosure, 1);

    // Spacious horizontal capsule progress track framing both eyes cleanly
    const frameW = (eyeGap + eyeHalfW) * 2 + 76;
    const frameH = 196;
    const frameX = cx - frameW * 0.5;
    const frameY = eyesCenterY - frameH * 0.5;
    ctx.strokeStyle = 'rgba(226, 238, 234, 0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, 98);
    ctx.stroke();

    // Smooth bottom pacing bar inside lower edge of the binocular frame
    const barW = Math.min(260, frameW * 0.52);
    const barX = cx - barW * 0.5;
    const barY = frameY + frameH + 24;
    ctx.fillStyle = 'rgba(226, 238, 234, 0.14)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 6, 3);
    ctx.fill();

    ctx.fillStyle = isClosing ? '#FBBF24' : '#34D399';
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(6, barW * (guided.progress || 0)), 6, 3);
    ctx.fill();

    ctx.font = '600 18px "DM Sans", "Noto Sans Myanmar", sans-serif';
    ctx.fillStyle = isClosing ? '#FDE68A' : '#A7F3D0';
    ctx.textAlign = 'center';
    ctx.fillText(
      isClosing ? localeStore.t('eye.canvas.closeGently') : localeStore.t('eye.canvas.openSoft'),
      cx,
      barY + 34
    );
  } else if (stageId === 'eye-smooth-pursuit') {
    // Low-glare warm amber infinity path + gliding lantern + emerald head stillness halo
    const ampX = Math.min(canvasW * 0.3, 320);
    const ampY = Math.min(canvasH * 0.16, 120);

    // Draw subtle lemniscate track
    ctx.strokeStyle = 'rgba(245, 190, 95, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    for (let i = 0; i <= 96; i += 1) {
      const a = (i / 96) * Math.PI * 2;
      const px = cx + Math.sin(a) * ampX;
      const py = cy + Math.sin(a * 2) * 0.5 * ampY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    // Amber lantern at guided target
    const tx = (guided.targetX ?? 0.5) * canvasW;
    const ty = (guided.targetY ?? 0.5) * canvasH;
    const lanternGlow = ctx.createRadialGradient(tx, ty, 6, tx, ty, 66);
    lanternGlow.addColorStop(0, 'rgba(251, 191, 36, 0.72)');
    lanternGlow.addColorStop(0.45, 'rgba(245, 158, 11, 0.24)');
    lanternGlow.addColorStop(1, 'rgba(10, 19, 24, 0)');
    ctx.fillStyle = lanternGlow;
    ctx.beginPath();
    ctx.arc(tx, ty, 66, 0, Math.PI * 2);
    ctx.fill();

    // Inner amber lantern body
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.arc(tx, ty, 17 + Math.sin(nowMs * 0.004) * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF3C7';
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.fill();

    // Live Eyeball Gaze Reticle in Camera Mode so user sees their eyes following the lantern
    if (gameStore.inputMode === 'camera' && lastEyeMetrics?.faceDetected) {
      const gx = (0.5 + (lastEyeMetrics.gazeX || 0) * 0.42) * canvasW;
      const gy = (0.52 + (lastEyeMetrics.gazeY || 0) * 0.28) * canvasH;
      const locked = Math.hypot(gx - tx, gy - ty) <= 130;
      ctx.save();
      ctx.strokeStyle = locked ? 'rgba(253, 224, 120, 0.88)' : 'rgba(110, 231, 183, 0.75)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(gx, gy, 24, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = locked ? '#FEF08A' : '#6EE7B7';
      ctx.beginPath();
      ctx.arc(gx, gy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Head-stillness compass indicator centered cleanly above path
    const stillOk = stepResult.isAligned;
    ctx.strokeStyle = stillOk ? 'rgba(52, 211, 153, 0.55)' : 'rgba(245, 158, 11, 0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '500 13px "DM Sans", "Noto Sans Myanmar", sans-serif';
    ctx.fillStyle = stillOk ? '#A7F3D0' : '#FDE68A';
    ctx.textAlign = 'center';
    ctx.fillText(
      stillOk ? localeStore.t('eye.canvas.headSteady') : localeStore.t('eye.keepHeadStill'),
      cx,
      cy + ampY + 74
    );
  } else if (stageId === 'eye-near-far') {
    const isNear = guided.phase === 'near';
    const baseR = isNear ? 56 + Math.sin(nowMs * 0.003) * 4 : 18;
    const targetY = isNear ? cy + 28 : cy - 52;

    // Distant horizon line glow during far phase
    ctx.strokeStyle = isNear ? 'rgba(226, 238, 234, 0.12)' : 'rgba(52, 211, 153, 0.52)';
    ctx.lineWidth = isNear ? 1.5 : 3;
    ctx.beginPath();
    ctx.moveTo(canvasW * 0.16, cy - 52);
    ctx.lineTo(canvasW * 0.84, cy - 52);
    ctx.stroke();

    const orbGlow = ctx.createRadialGradient(cx, targetY, 6, cx, targetY, baseR + 60);
    orbGlow.addColorStop(0, isNear ? 'rgba(251, 191, 36, 0.5)' : 'rgba(52, 211, 153, 0.35)');
    orbGlow.addColorStop(1, 'rgba(10, 19, 24, 0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(cx, targetY, baseR + 60, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isNear ? '#FBBF24' : '#34D399';
    ctx.beginPath();
    ctx.arc(cx, targetY, baseR * 0.48, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 18px "DM Sans", "Noto Sans Myanmar", sans-serif';
    ctx.fillStyle = isNear ? '#FDE68A' : '#A7F3D0';
    ctx.textAlign = 'center';
    ctx.fillText(
      isNear ? localeStore.t('eye.canvas.focusNear') : localeStore.t('eye.canvas.focusFar'),
      cx,
      cy + 148
    );
  } else if (stageId === 'eye-horizon-rest') {
    // 20-Second Low-Glare Horizon / Palming Rest Ring
    const remSec = Math.max(0, Math.ceil(Number(guided.remainingSec ?? 20)));
    const ringR = 114;

    ctx.strokeStyle = 'rgba(226, 238, 234, 0.12)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (guided.progress || 0));
    ctx.stroke();

    ctx.font = '600 44px "JetBrains Mono", monospace';
    ctx.fillStyle = '#E6F4EF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${remSec}s`, cx, cy);

    ctx.textBaseline = 'alphabetic';
    ctx.font = '500 15px "DM Sans", "Noto Sans Myanmar", sans-serif';
    ctx.fillStyle = '#9FB7B2';
    ctx.fillText(localeStore.t('eye.canvas.horizonPrompt'), cx, cy + ringR + 42);
  }

  ctx.restore();
}

function drawScene(ctx, nowMs, dt, landmarks, stepResult, handsList = null) {
  const pal = getThemePalette();
  const isEyeStage = Boolean(stepResult?.activeStage?.isEyeStage);
  const isEyeCalib = gameStore.screen === 'calibrating' && gameStore.isEyeProtocol;

  // 1. Background: Low-glare twilight slate for Eye stages, OR live webcam / studio gradient
  ctx.save();
  if (isEyeStage) {
    drawEyeStageVisuals(ctx, nowMs, stepResult);
    ctx.restore();
  } else if (gameStore.inputMode === 'camera' && videoRef.value && videoRef.value.readyState >= 2) {
    const vid = videoRef.value;
    const vidAspect = vid.videoWidth / Math.max(1, vid.videoHeight);
    const canvasAspect = canvasW / Math.max(1, canvasH);
    let drawW = canvasW;
    let drawH = canvasH;
    let offsetX = 0;
    let offsetY = 0;
    if (canvasAspect > vidAspect) {
      drawH = canvasW / vidAspect;
      offsetY = (canvasH - drawH) / 2;
    } else {
      drawW = canvasH * vidAspect;
      offsetX = (canvasW - drawW) / 2;
    }
    ctx.translate(canvasW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(vid, offsetX, offsetY, drawW, drawH);
    ctx.restore();

    // Soft calming vignette over webcam for crisp landmark readability
    const vig = ctx.createRadialGradient(
      canvasW * 0.5,
      canvasH * 0.5,
      canvasH * 0.22,
      canvasW * 0.5,
      canvasH * 0.5,
      canvasW * 0.72
    );
    vig.addColorStop(0, 'rgba(12, 20, 24, 0.18)');
    vig.addColorStop(1, 'rgba(10, 17, 21, 0.72)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Overlay live binocular eye contours & iris centers during 3s Eye Calibration
    if (isEyeCalib && Array.isArray(lastFaceLandmarks) && lastFaceLandmarks.length >= 390) {
      drawFaceEyeOverlay(
        ctx,
        lastFaceLandmarks,
        { drawX: offsetX, drawY: offsetY, drawW, drawH },
        { mirrored: true, blinkDepth: 0, headStill: true, scale: 1.4 }
      );
    }
  } else {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvasH);
    bgGrad.addColorStop(0, isEyeCalib ? '#0A1318' : pal.bgTop);
    bgGrad.addColorStop(1, isEyeCalib ? '#112129' : pal.bgBottom);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Subtle ambient architectural horizon lines
    ctx.strokeStyle = isEyeCalib ? 'rgba(226, 238, 234, 0.04)' : pal.grid;
    ctx.lineWidth = 1;
    for (let y = 120; y < canvasH; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvasW, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Helper to convert normalized landmark [0..1] to mirrored screen coords
  const mapX = (nx) => (gameStore.inputMode === 'camera' ? (1 - nx) * canvasW : nx * canvasW);
  const mapY = (ny) => ny * canvasH;

  // 2. Stage-specific interactive physiotherapy visuals
  const isHandStage = Boolean(stepResult?.activeStage?.isHandStage);
  if (gameStore.screen === 'playing' && sessionEval && stepResult && !isEyeStage) {
    const stageId = stepResult.activeStage.id;
    const baseY = mapY(gameStore.baseline?.shoulderMidY ?? 0.56);
    const centerX = canvasW * 0.5;

    if (isHandStage) {
      drawHandStageVisuals(ctx, pal, handsList, stepResult, mapX, mapY);
    } else if (stageId === 'shrug-drop') {
      // Neutral baseline horizon line
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = pal.dash;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(canvasW * 0.22, baseY);
      ctx.lineTo(canvasW * 0.78, baseY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Tension charge zone above baseline
      const chargeH = 72;
      const isReleasing = sessionEval.shrugPhase === 'releasing';
      ctx.fillStyle = isReleasing ? 'rgba(52, 211, 153, 0.14)' : 'rgba(245, 158, 11, 0.12)';
      const zoneY = isReleasing ? baseY + 6 : baseY - chargeH;
      ctx.fillRect(canvasW * 0.28, zoneY, canvasW * 0.44, chargeH - 6);

      ctx.font = '500 13px "DM Sans", "Noto Sans Myanmar", sans-serif';
      ctx.fillStyle = isReleasing ? pal.accent : pal.warm;
      ctx.textAlign = 'center';
      ctx.fillText(
        isReleasing ? localeStore.t('canvas.dropZone') : localeStore.t('canvas.liftZone'),
        centerX,
        isReleasing ? baseY + 52 : baseY - chargeH + 22
      );
      ctx.restore();
    } else if (stageId === 'scapular-w') {
      // Expanding protective sage aura + drifting relief orbs
      const auraR = 90 + sessionEval.auraRadius * 130;
      const auraGrad = ctx.createRadialGradient(centerX, baseY, 20, centerX, baseY, auraR);
      auraGrad.addColorStop(0, pal.accentSoft);
      auraGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.arc(centerX, baseY, auraR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = pal.accent;
      ctx.globalAlpha = 0.45 + sessionEval.auraRadius * 0.45;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(centerX, baseY, auraR * 0.88, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;

      reliefOrbs.forEach((orb) => {
        orb.angle += dt * 0.35;
        const radiusPx = Math.min(canvasW, canvasH) * orb.dist * (1 - sessionEval.auraRadius * 0.28);
        const ox = centerX + Math.cos(orb.angle) * radiusPx;
        const oy = baseY + Math.sin(orb.angle) * radiusPx * 0.58;
        ctx.beginPath();
        ctx.arc(ox, oy, 9 + Math.sin(nowMs * 0.004 + orb.pulse) * 2, 0, Math.PI * 2);
        ctx.fillStyle = sessionEval.auraRadius > 0.45 ? pal.accent : pal.orbIdle;
        ctx.fill();
      });
    } else if (stageId === 'cervical-tuck') {
      // Steady cervical alignment crosshair reticle
      const headX = centerX;
      const headY = mapY((gameStore.baseline?.shoulderMidY ?? 0.56) - (gameStore.baseline?.headOffsetY ?? 0.2));
      const reticleR = 54 - sessionEval.tuckFocus * 12;

      ctx.save();
      ctx.strokeStyle = stepResult.isAligned ? pal.accent : pal.warm;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(headX, headY, reticleR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(headX, headY, reticleR + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * stepResult.holdMeter);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    } else if (stageId === 'thoracic-rotation') {
      // Wide unhurried side gates
      const leftGateX = canvasW * 0.24;
      const rightGateX = canvasW * 0.76;
      const targetIsLeft = sessionEval.rotationTargetSide < 0;

      const drawGate = (gx, active) => {
        ctx.save();
        ctx.strokeStyle = active ? pal.accent : pal.dash;
        ctx.lineWidth = active ? 4 : 2;
        ctx.beginPath();
        ctx.roundRect(gx - 34, baseY - 75, 68, 150, 34);
        ctx.stroke();
        if (active) {
          ctx.fillStyle = pal.accentSoft;
          ctx.fill();
        }
        ctx.restore();
      };

      drawGate(leftGateX, targetIsLeft);
      drawGate(rightGateX, !targetIsLeft);
    }

    // Parasympathetic 4s Inhale / 6s Exhale subtle sinusoidal wave across lower viewport
    const waveBaseY = canvasH - (gameStore.inputMode === 'simulated' ? 116 : 64);
    const waveAmp = stageId === 'vagal-breath' ? 32 : 16;
    ctx.save();
    ctx.beginPath();
    for (let x = 0; x <= canvasW; x += 14) {
      const phase = (x / canvasW) * Math.PI * 3 + nowMs * 0.0012;
      const wy = waveBaseY - Math.sin(phase) * waveAmp * (0.5 + stepResult.breath.waveHeight * 0.5);
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.strokeStyle = stepResult.breath.phase === 'inhale' ? pal.warm : pal.accent;
    ctx.globalAlpha = stageId === 'vagal-breath' ? 0.75 : 0.35;
    ctx.lineWidth = stageId === 'vagal-breath' ? 3 : 2;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Draw Calibration Ring during 'calibrating'
  if (gameStore.screen === 'calibrating') {
    const cx = canvasW * 0.5;
    const cy = canvasH * 0.44;
    const r = Math.min(canvasW, canvasH) * 0.19;
    ctx.save();
    ctx.strokeStyle = pal.dash;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * gameStore.calibrationProgress);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Skeletal & Posture Landmark Overlay (hidden when Hand or Eye Visualizer owns center stage)
  if (!isHandStage && !isEyeStage && !isEyeCalib && landmarks && landmarks.length >= 17) {
    const nose = landmarks[0];
    const ls = landmarks[11];
    const rs = landmarks[12];
    const le = landmarks[13];
    const re = landmarks[14];
    const lw = landmarks[15];
    const rw = landmarks[16];

    const pts = {
      nose: { x: mapX(nose.x), y: mapY(nose.y) },
      ls: { x: mapX(ls.x), y: mapY(ls.y) },
      rs: { x: mapX(rs.x), y: mapY(rs.y) },
      le: { x: mapX(le.x), y: mapY(le.y) },
      re: { x: mapX(re.x), y: mapY(re.y) },
      lw: { x: mapX(lw.x), y: mapY(lw.y) },
      rw: { x: mapX(rw.x), y: mapY(rw.y) },
    };
    const shoulderMid = { x: (pts.ls.x + pts.rs.x) / 2, y: (pts.ls.y + pts.rs.y) / 2 };

    // In Simulated Mode, draw a serene minimalist upper-body ergonomic silhouette behind the landmarks
    if (gameStore.inputMode === 'simulated') {
      ctx.save();
      ctx.fillStyle = pal.silhouetteFill;
      ctx.strokeStyle = pal.silhouetteStroke;
      ctx.lineWidth = 2;

      // Head oval
      ctx.beginPath();
      ctx.ellipse(pts.nose.x, pts.nose.y - 6, 36, 44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Torso silhouette
      ctx.beginPath();
      ctx.moveTo(pts.ls.x - 16, pts.ls.y);
      ctx.quadraticCurveTo(shoulderMid.x, shoulderMid.y - 20, pts.rs.x + 16, pts.rs.y);
      ctx.lineTo(pts.rs.x - 12, canvasH * 0.92);
      ctx.lineTo(pts.ls.x + 12, canvasH * 0.92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Skeletal connections
    const strokeCol = stepResult?.isAligned ? pal.accent : pal.line;
    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const drawSegment = (a, b) => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    drawSegment(pts.ls, pts.rs);
    drawSegment(pts.ls, pts.le);
    drawSegment(pts.le, pts.lw);
    drawSegment(pts.rs, pts.re);
    drawSegment(pts.re, pts.rw);
    drawSegment(shoulderMid, pts.nose);

    // Joint nodes
    [pts.nose, pts.ls, pts.rs, pts.le, pts.re, pts.lw, pts.rw].forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, idx === 0 ? 7 : 6, 0, Math.PI * 2);
      ctx.fillStyle = idx <= 2 ? pal.accent : pal.jointFill;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = pal.jointStroke;
      ctx.stroke();
    });
    ctx.restore();
  }

  // 5. Update & Render Pooled Particles
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const p = particles[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.97;
    p.vy *= 0.97;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. Soft calm success flash
  if (hitFlashAlpha > 0.005) {
    ctx.fillStyle = `rgba(52, 211, 153, ${hitFlashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, canvasW, canvasH);
    hitFlashAlpha = Math.max(0, hitFlashAlpha - dt * 1.4);
  }
}

let lastDrawMs = 0;

function tick(nowMs) {
  rafId = window.requestAnimationFrame(tick);

  if (!lastFrameMs) lastFrameMs = nowMs;
  const rawDt = (nowMs - lastFrameMs) / 1000;
  lastFrameMs = nowMs;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

  const canvas = canvasRef.value;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (gameStore.screen === 'title' || gameStore.screen === 'gameover' || gameStore.screen === 'paused') {
    return;
  }

  // Pace canvas paint to ~30fps in simulated mode to keep laptop battery & CPU cool
  const minDrawIntervalMs = gameStore.inputMode === 'simulated' ? 32 : 16;
  const shouldDraw = nowMs - lastDrawMs >= minDrawIntervalMs;

  const isMirroredCam = gameStore.inputMode === 'camera';
  const activeStageCheck = sessionEval?.stages?.[sessionEval.stageIndex] || null;
  const activeIsEyeStage = Boolean(activeStageCheck?.isEyeStage);
  const needsFaceOnly =
    (gameStore.screen === 'calibrating' && gameStore.isEyeProtocol) ||
    (gameStore.screen === 'playing' && activeIsEyeStage);

  let sample = { landmarks: null, framingWarning: '', aspectRatio: 1, isFreshFrame: false, sampleDtSec: dt };
  let metrics = null;
  let faceSample = null;

  if (needsFaceOnly) {
    faceSample = poseTracker.sampleFaceLandmarks(nowMs, dt);
    lastFaceLandmarks = faceSample?.faceLandmarks || null;
    const rawEye = extractRawEyeMetrics(faceSample, { mirrored: isMirroredCam });
    if (gameStore.screen === 'calibrating') {
      if (rawEye && faceSample.isFreshFrame) {
        eyeCalibSamples.push(rawEye);
      }
      calibElapsed += dt;
      hudSyncAccum += dt;
      const progress = Math.min(1, calibElapsed / 3.0);
      const wholeSec = Math.max(1, Math.ceil(3.0 - calibElapsed));
      if (hudSyncAccum >= 0.08 || progress >= 1) {
        hudSyncAccum = 0;
        gameStore.calibrationProgress = progress;
      }
      if (wholeSec !== lastCalibWholeSec) {
        lastCalibWholeSec = wholeSec;
        gameStore.calibrationCountdown = wholeSec;
        soundEngine.playCalibrationTick(3 - wholeSec);
      }
      if (calibElapsed >= 3.0) {
        finalizeCalibrationAndPlay();
      }
      if (shouldDraw) {
        lastDrawMs = nowMs;
        drawScene(ctx, nowMs, dt, null, null);
      }
      return;
    }
  } else {
    // Sample posture landmarks (100% client-side MediaPipe or Simulated Mode)
    sample = poseTracker.sampleLandmarks(nowMs, dt);
    if (sample.landmarks) {
      lastLandmarks = sample.landmarks;
    }
    metrics = extractUpperBodyMetrics(lastLandmarks, {
      mirrored: isMirroredCam,
      aspectRatio: sample.aspectRatio ?? 1,
      isFreshFrame: Boolean(sample.isFreshFrame && sample.landmarks),
      sampleDtSec: sample.sampleDtSec ?? dt,
    });

    if (gameStore.screen === 'calibrating') {
      if (metrics) {
        if (sample.isFreshFrame && sample.landmarks) {
          calibSamples.push(metrics);
        }
        calibElapsed += dt;
        hudSyncAccum += dt;
        const progress = Math.min(1, calibElapsed / 3.0);
        const wholeSec = Math.max(1, Math.ceil(3.0 - calibElapsed));
        if (hudSyncAccum >= 0.08 || progress >= 1) {
          hudSyncAccum = 0;
          gameStore.calibrationProgress = progress;
        }
        if (wholeSec !== lastCalibWholeSec) {
          lastCalibWholeSec = wholeSec;
          gameStore.calibrationCountdown = wholeSec;
          soundEngine.playCalibrationTick(3 - wholeSec);
        }
        if (calibElapsed >= 3.0) {
          finalizeCalibrationAndPlay();
        }
      }
      if (shouldDraw) {
        lastDrawMs = nowMs;
        drawScene(ctx, nowMs, dt, lastLandmarks, null);
      }
      return;
    }
  }

  if (gameStore.screen === 'playing' && sessionEval) {
    let simDt = dt;
    if (hitstopTimer > 0) {
      hitstopTimer = Math.max(0, hitstopTimer - dt);
      simDt = 0;
    }

    const currentStage = sessionEval.stages[sessionEval.stageIndex] || sessionEval.stages[0];
    let handMetrics = null;
    let handFramingWarning = '';
    if (currentStage?.isHandStage) {
      const handSample = poseTracker.sampleHandLandmarks(nowMs, dt);
      if (handSample.hands !== null) {
        lastHands = handSample.hands;
      }
      handFramingWarning = handSample.framingWarning || '';
      handMetrics = extractHandMetrics(lastHands, {
        mirrored: isMirroredCam,
        aspectRatio: handSample.aspectRatio ?? 1,
        isFreshFrame: Boolean(handSample.isFreshFrame && handSample.hands !== null),
        sampleDtSec: handSample.sampleDtSec ?? dt,
        slotIds: handSample.slotIds,
      });
    }

    let eyeMetrics = null;
    if (currentStage?.isEyeStage) {
      if (!faceSample) {
        faceSample = poseTracker.sampleFaceLandmarks(nowMs, dt);
      }
      lastFaceLandmarks = faceSample?.faceLandmarks || null;
      const rawEye = extractRawEyeMetrics(faceSample, { mirrored: isMirroredCam });
      if (rawEye) {
        lastRawEye = rawEye;
      }
      eyeMetrics = stepBlinkDetector(blinkDetector, rawEye, eyeBaseline, simDt, {
        allowOcclusionRest: currentStage?.id === 'eye-horizon-rest',
      });
      lastEyeMetrics = eyeMetrics;
    }

    const manualPulse = manualEyeCheckpointQueued;
    manualEyeCheckpointQueued = false;

    const stepResult = stepPhysioSession(
      sessionEval,
      metrics,
      gameStore.baseline,
      simDt,
      poseTracker.simTarget.breathInhale,
      handMetrics,
      eyeMetrics,
      currentStage?.isEyeStage
        ? {
            gentlePace: gameStore.eyeGentlePace,
            manualCheckpointPulse: manualPulse,
          }
        : null
    );

    // Handle discrete feedback events (weight-scaled audio + pooled particles)
    if (stepResult.events.length > 0) {
      stepResult.events.forEach((evt) => {
        if (evt.type === 'charge-full') {
          soundEngine.playChargeFull();
        } else if (evt.type === 'prompt-release') {
          soundEngine.playPromptRelease();
        } else if (evt.type === 'eye-close') {
          soundEngine.playEyeCloseCue();
        } else if (evt.type === 'eye-open-near') {
          soundEngine.playEyeOpenNearCue();
        } else if (evt.type === 'eye-horizon') {
          soundEngine.playEyeHorizonCue();
        } else if (evt.type === 'eye-rest-complete') {
          soundEngine.playHorizonRestComplete();
        } else if (evt.type === 'rep-complete') {
          soundEngine.playRepComplete(sessionEval.combo);
          spawnParticles(canvasW * 0.5, canvasH * 0.48, 16, currentStage?.isEyeStage ? '#FBBF24' : getThemePalette().accent);
          gameStore.pulseHpHeal(evt.hpHeal || 0, sessionEval.liveHp);
          hitFlashAlpha = currentStage?.isEyeStage ? 0.05 : 0.14;
          hitstopTimer = currentStage?.isEyeStage ? 0 : 0.045;
        } else if (evt.type === 'stage-complete') {
          soundEngine.playStageComplete();
          spawnParticles(canvasW * 0.5, canvasH * 0.44, 24, '#F59E0B');
          gameStore.pulseHpHeal(evt.hpHeal || 0, sessionEval.liveHp);
          hitFlashAlpha = currentStage?.isEyeStage ? 0.07 : 0.2;
        } else if (evt.type === 'jerky') {
          soundEngine.playJerkyTap();
        }
      });
    }

    // Trigger optional Standing Glute/Hip Reset prompt near the last 18% of non-eye sessions
    if (
      !sessionEval.isEyeProtocol &&
      !standingPromptShownThisRun &&
      !gameStore.standingResetDone &&
      sessionEval.elapsedSec >= sessionEval.totalDurationSec * 0.82 &&
      sessionEval.totalDurationSec >= 60
    ) {
      standingPromptShownThisRun = true;
      gameStore.standingPromptOpen = true;
    }

    // Throttle reactive HUD updates to ~10 Hz so Vue never re-renders at 60fps
    hudSyncAccum += dt;
    if (hudSyncAccum >= 0.1 || stepResult.events.length > 0) {
      hudSyncAccum = 0;
      const remaining = Math.max(0, Math.ceil(sessionEval.totalDurationSec - sessionEval.elapsedSec));
      const activeMet = sessionEval.isEyeProtocol ? EYE_CLINICAL_MET : 2.05;
      const estKcal = calculateEstimatedCalories(activeMet, userStore.weightKg, sessionEval.elapsedSec);
      const suppressEyeWarning =
        Boolean(currentStage?.supportsClosedEyes) || Boolean(eyeMetrics?.isRestingCovered);
      const rawFraming = currentStage?.isEyeStage
        ? suppressEyeWarning
          ? ''
          : (faceSample?.framingWarning || '')
        : currentStage?.isHandStage
          ? handFramingWarning
          : sample.framingWarning;

      const localizedWarning = sessionEval.lastWarningText
        ? sessionEval.lastWarningText === 'eye.keepHeadStill'
          ? localeStore.t('eye.keepHeadStill')
          : localeStore.t('warning.jerky')
        : rawFraming
          ? rawFraming.includes('palms')
            ? localeStore.t('warning.raiseHands')
            : rawFraming.includes('brighten')
              ? localeStore.t('warning.lowConfidence')
              : localeStore.t('warning.alignFrame')
          : '';
      gameStore.framingWarning = rawFraming || '';
      const avgHeadStillness =
        sessionEval.eyeHeadStillnessSamples > 0
          ? Math.round(sessionEval.eyeHeadStillnessSum / sessionEval.eyeHeadStillnessSamples)
          : (lastEyeMetrics?.headStillnessPct ?? 96);

      gameStore.updateHudSnapshot({
        activeStageId: stepResult.activeStage.id,
        activeStageIndex: sessionEval.stageIndex,
        totalStages: sessionEval.stages.length,
        stageRepsDone: sessionEval.stageRepsDone,
        stageTargetReps: stepResult.activeStage.targetReps,
        activeStageTitle: stepResult.activeStage.title,
        activeStageCue: stepResult.activeStage.cue,
        activeStageHint: stepResult.activeStage.shortKeyHint,
        shrugPhase: sessionEval.shrugPhase,
        handPhase: sessionEval.handPhase,
        wristTargetSide: sessionEval.wristTargetSide,
        isEyeStage: Boolean(stepResult.activeStage.isEyeStage),
        isEyeProtocol: Boolean(sessionEval.isEyeProtocol),
        eyePhase: sessionEval.eyePhase,
        eyeCompleteBlinks: sessionEval.eyeCompleteBlinks,
        eyeHeadStillnessPct: avgHeadStillness,
        eyeRestRemainingSec: sessionEval.eyeRestRemainingSec,
        supportsClosedEyes: Boolean(stepResult.activeStage.supportsClosedEyes),
        stageProgress: stepResult.stageProgress,
        holdMeter: stepResult.holdMeter,
        isAligned: stepResult.isAligned,
        breathPhase: stepResult.breath.phase,
        breathLabel: stepResult.breath.label,
        breathRemainingSec: Number(stepResult.breath.remainingSec.toFixed(1)),
        remainingSessionSec: remaining,
        elapsedSessionSec: Math.round(sessionEval.elapsedSec),
        score: Math.round(sessionEval.score),
        combo: sessionEval.combo,
        exercisesCompleted: sessionEval.exercisesCompleted,
        liveHeroHp: sessionEval.liveHp,
        liveSymmetryPct: handMetrics?.symmetryPct ?? metrics?.symmetryPct ?? avgHeadStillness,
        liveEstimatedKcal: estKcal,
        warningBanner: localizedWarning,
      });
    }

    if (shouldDraw) {
      lastDrawMs = nowMs;
      drawScene(ctx, nowMs, dt, lastLandmarks, stepResult, lastHands);
      if (
        currentStage?.isEyeStage &&
        currentStage.id !== 'eye-horizon-rest' &&
        eyeMonitorRef.value &&
        typeof eyeMonitorRef.value.drawFrame === 'function'
      ) {
        const guided = stepResult.eyeGuidedFrame || sessionEval.eyeGuidedFrame || {};
        const simGazeX =
          currentStage.id === 'eye-smooth-pursuit'
            ? Math.max(-1, Math.min(1, ((guided.targetX ?? 0.5) - 0.5) / 0.31))
            : 0;
        const simGazeY =
          currentStage.id === 'eye-smooth-pursuit'
            ? Math.max(-1, Math.min(1, ((guided.targetY ?? 0.5) - 0.5) / 0.24))
            : currentStage.id === 'eye-near-far'
              ? guided.phase === 'far'
                ? -0.35
                : 0.25
              : 0;
        eyeMonitorRef.value.drawFrame({
          videoEl: videoRef.value,
          faceLandmarks: lastFaceLandmarks,
          eyeMetrics: lastEyeMetrics,
          simGazeX,
          simGazeY,
          simBlinkDepth: Number(guided.lidClosure ?? 0),
          nowMs,
        });
      }
    }

    if (stepResult.sessionDone) {
      finishActiveSession();
    }
  }
}

function updateCanvasSize() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  canvasW = Math.max(320, Math.round(rect.width));
  canvasH = Math.max(240, Math.round(rect.height));
  canvas.width = Math.round(canvasW * dpr);
  canvas.height = Math.round(canvasH * dpr);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}

watch(
  () => gameStore.sessionRunId,
  () => {
    if (gameStore.screen === 'calibrating') {
      startNewRunCalibration();
    }
  }
);

watch(
  () => gameStore.inputMode,
  (mode) => {
    if (gameStore.screen === 'calibrating' || gameStore.screen === 'playing') {
      if (mode === 'simulated') {
        poseTracker.enableSimulatedMode();
        gameStore.cameraMessage = '';
      } else {
        setupInputSource();
      }
    }
  }
);

onMounted(() => {
  updateCanvasSize();
  resizeObserver = new ResizeObserver(() => updateCanvasSize());
  if (canvasRef.value) {
    resizeObserver.observe(canvasRef.value);
  }
  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('keyup', handleKeyUp);
  window.addEventListener('blur', handleBlurOrVisibility);
  document.addEventListener('visibilitychange', handleBlurOrVisibility);

  if (gameStore.screen === 'calibrating') {
    startNewRunCalibration();
  }
  rafId = window.requestAnimationFrame(tick);
});

onUnmounted(() => {
  if (rafId) window.cancelAnimationFrame(rafId);
  if (resizeObserver) resizeObserver.disconnect();
  window.removeEventListener('keydown', handleKeyDown);
  window.removeEventListener('keyup', handleKeyUp);
  window.removeEventListener('blur', handleBlurOrVisibility);
  document.removeEventListener('visibilitychange', handleBlurOrVisibility);
  poseTracker.stopCamera();
  soundEngine.stopAmbient();
});

defineExpose({
  skipCalibration: finalizeCalibrationAndPlay,
  retryCamera: () => {
    gameStore.setInputMode('camera');
    setupInputSource();
  },
  switchSimulated: () => {
    gameStore.setInputMode('simulated');
    poseTracker.enableSimulatedMode();
    gameStore.cameraMessage = '';
  },
  setSimButton,
  stepStage,
  triggerEyeCheckpoint: () => {
    manualEyeCheckpointQueued = true;
  },
  completeStandingReset: completeStandingResetBonus,
  endSessionNow: finishActiveSession,
});
</script>

<template>
  <div class="fixed inset-0 z-10 w-full h-full overflow-hidden bg-[var(--df-bg)]">
    <video ref="videoRef" playsinline muted class="hidden" />
    <canvas
      ref="canvasRef"
      data-testid="game-canvas"
      class="block w-full h-full"
    />
    <EyeMonitorOverlay
      v-if="gameStore.screen === 'playing' && gameStore.isEyeStage && gameStore.activeStageId !== 'eye-horizon-rest'"
      ref="eyeMonitorRef"
      :visible="true"
      :input-mode="gameStore.inputMode"
      @recenter-gaze="handleRecenterEyeGaze"
      @enable-camera="handleEnableEyeCamera"
    />
  </div>
</template>
