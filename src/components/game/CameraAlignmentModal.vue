<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from 'vue';
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  Gamepad2,
  Hand,
  Keyboard,
  Lock,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useAlignmentStore } from '../../stores/alignmentStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { poseTracker } from '../../services/poseTracker.js';
import {
  buildNeutralBaseline,
  extractUpperBodyMetrics,
} from '../../services/physioEngine.js';
import { createSimulatedCalibrationMetrics } from '../../services/postureGuardian.js';
import {
  buildSimulatedAlignmentOverlayPose,
  evaluateUnifiedAlignment,
  extractAlignmentOverlayPose,
} from '../../services/cameraAlignment.js';
import { soundEngine } from '../../services/soundEngine.js';

const alignmentStore = useAlignmentStore();
const localeStore = useLocaleStore();

const videoRef = ref(null);
const cameraState = ref('idle'); // 'idle' | 'loading' | 'live' | 'unavailable'
const cameraNotice = ref('');
const previewSimulated = ref(false);
const simPreset = ref('optimal');
const framingWarning = ref('');
const livePose = ref(null);
const steadySec = ref(0);

const evaluation = ref(
  evaluateUnifiedAlignment(null, {
    context: 'exercise',
    cameraLive: false,
  })
);

let loopTimer = null;
let runSeq = 0;
let wavePhase = 0;
let steadySamples = [];
let chimedReady = false;

const STEADY_TARGET_SEC = 1.1;

const isGameMode = computed(() => alignmentStore.context === 'game');
const isManualMode = computed(() => alignmentStore.context === 'manual');
const isExerciseMode = computed(() => alignmentStore.context === 'exercise');

const steadyPct = computed(() => {
  if (!evaluation.value.isStrictReady) return 0;
  return Math.min(100, Math.round((steadySec.value / STEADY_TARGET_SEC) * 100));
});

const steadyStatusText = computed(() => {
  if (canConfirm.value) return localeStore.t('align.steadyLocked');
  if (evaluation.value.isStrictReady) return localeStore.t('align.steadyHolding');
  return localeStore.t('align.steadyWaiting', {
    done: evaluation.value.requiredPassed,
    total: evaluation.value.requiredTotal,
  });
});

const canConfirm = computed(() => {
  if (isGameMode.value) {
    return cameraState.value === 'live' || previewSimulated.value;
  }
  return evaluation.value.canProceed && steadySec.value >= STEADY_TARGET_SEC;
});

const modalTitle = computed(() => {
  if (isGameMode.value) return localeStore.t('align.gameTitle');
  if (isManualMode.value) return localeStore.t('align.manualTitle');
  return localeStore.t('align.exerciseTitle');
});

const modalSubtitle = computed(() => {
  if (isGameMode.value) {
    if (alignmentStore.gameSensorType === 'hands') return localeStore.t('align.gameSubHands');
    if (alignmentStore.gameSensorType === 'eyes') return localeStore.t('align.gameSubEyes');
    return localeStore.t('align.gameSubShoulders');
  }
  if (isManualMode.value) return localeStore.t('align.manualSub');
  return localeStore.t('align.exerciseSub');
});

const primaryCtaLabel = computed(() => {
  if (isGameMode.value) {
    return evaluation.value.isStrictReady
      ? localeStore.t('align.ctaPlayAligned')
      : localeStore.t('align.ctaPlayFlexible');
  }
  if (isManualMode.value) {
    return canConfirm.value
      ? localeStore.t('align.ctaSaveSetup')
      : localeStore.t('align.ctaHoldToVerify');
  }
  return canConfirm.value
    ? localeStore.t('align.ctaStartSession')
    : localeStore.t('align.ctaAlignToStart');
});

const checkRows = computed(() => {
  const c = evaluation.value.checks;
  return [
    { id: 'framingDistance', ...c.framingDistance },
    { id: 'centeredLevel', ...c.centeredLevel },
    { id: 'neutralPosture', ...c.neutralPosture },
    { id: 'cameraAngle', ...c.cameraAngle },
  ];
});

const liveGeo = computed(() => {
  const pose = livePose.value;
  const isMirrored = !previewSimulated.value && cameraState.value === 'live';
  const clamp01 = (v, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0.05, Math.min(0.95, n)) : fb;
  };
  const mx = (nx, fb) => {
    const c = clamp01(nx, fb);
    return Math.round((isMirrored ? 1 - c : c) * 1000) / 10;
  };
  const my = (ny, fb) => Math.round(clamp01(ny, fb) * 56.25 * 10) / 10;

  if (!pose) {
    return {
      hasPose: false,
      noseX: 50,
      noseY: 19,
      lsX: 35,
      lsY: 32,
      rsX: 65,
      rsY: 32,
    };
  }

  return {
    hasPose: true,
    noseX: mx(pose.noseX, 0.5),
    noseY: my(pose.noseY, 0.35),
    lsX: mx(pose.leftShoulderX, 0.35),
    lsY: my(pose.leftShoulderY, 0.56),
    rsX: mx(pose.rightShoulderX, 0.65),
    rsY: my(pose.rightShoulderY, 0.56),
  };
});

function stopLoopAndCamera() {
  runSeq += 1;
  if (loopTimer) {
    window.clearInterval(loopTimer);
    loopTimer = null;
  }
  if (videoRef.value && videoRef.value.srcObject) {
    videoRef.value.srcObject = null;
  }
  poseTracker.stopCamera();
}

function tickAlignment(activeSeq) {
  if (activeSeq !== runSeq || !alignmentStore.isOpen) return;
  wavePhase += 0.24;

  let metrics = null;
  const camLive = cameraState.value === 'live' && !previewSimulated.value;

  if (camLive) {
    const frame = poseTracker.sampleLandmarks(performance.now(), 0.16);
    framingWarning.value = frame?.framingWarning || '';
    if (frame?.landmarks) {
      livePose.value = extractAlignmentOverlayPose(frame.landmarks);
      metrics = extractUpperBodyMetrics(frame.landmarks, {
        mirrored: true,
        aspectRatio: frame.aspectRatio ?? 1,
        isFreshFrame: Boolean(frame.isFreshFrame),
        sampleDtSec: frame.sampleDtSec ?? 0.16,
      });
    } else {
      livePose.value = null;
    }
  } else if (previewSimulated.value) {
    framingWarning.value = '';
    metrics = createSimulatedCalibrationMetrics(simPreset.value, wavePhase);
    livePose.value = buildSimulatedAlignmentOverlayPose(metrics);
  } else {
    framingWarning.value = '';
    livePose.value = null;
  }

  const nextEval = evaluateUnifiedAlignment(metrics, {
    context: alignmentStore.context,
    framingWarning: framingWarning.value,
    cameraLive: camLive || previewSimulated.value,
    gameSensorType: alignmentStore.gameSensorType,
  });
  evaluation.value = nextEval;

  if (nextEval.isStrictReady && metrics) {
    steadySec.value = Math.min(STEADY_TARGET_SEC, steadySec.value + 0.16);
    steadySamples.push(metrics);
    if (steadySamples.length > 10) {
      steadySamples.shift();
    }
    if (steadySec.value >= STEADY_TARGET_SEC && !chimedReady) {
      chimedReady = true;
      try {
        soundEngine.playChime?.(587.33, 0.22);
      } catch {
        // Ignore audio context restriction before gesture
      }
    }
  } else {
    steadySec.value = 0;
    steadySamples = [];
    chimedReady = false;
  }
}

async function startCameraPreview() {
  stopLoopAndCamera();
  const activeSeq = runSeq;
  previewSimulated.value = false;
  cameraState.value = 'loading';
  cameraNotice.value = '';
  framingWarning.value = '';
  livePose.value = null;
  steadySec.value = 0;
  steadySamples = [];
  chimedReady = false;

  evaluation.value = evaluateUnifiedAlignment(null, {
    context: alignmentStore.context,
    cameraLive: false,
    gameSensorType: alignmentStore.gameSensorType,
  });

  await nextTick();
  if (activeSeq !== runSeq || !alignmentStore.isOpen) return;

  const videoEl = videoRef.value;
  if (!videoEl) {
    cameraState.value = 'unavailable';
    cameraNotice.value = localeStore.t('camera.unavailable');
    return;
  }

  const res = await poseTracker.initCamera(videoEl);
  if (activeSeq !== runSeq || !alignmentStore.isOpen || res.cancelled) {
    poseTracker.stopCamera();
    return;
  }

  if (res.ok) {
    cameraState.value = 'live';
    cameraNotice.value = '';
    try {
      await videoEl.play();
    } catch {
      // Ignore autoplay promise rejection
    }
    tickAlignment(activeSeq);
    loopTimer = window.setInterval(() => tickAlignment(activeSeq), 160);
  } else {
    cameraState.value = 'unavailable';
    if (res.reason?.includes('declined')) cameraNotice.value = localeStore.t('camera.denied');
    else if (res.reason?.includes('No webcam detected')) cameraNotice.value = localeStore.t('camera.notFound');
    else if (res.reason?.includes('No webcam API')) cameraNotice.value = localeStore.t('camera.noApi');
    else cameraNotice.value = localeStore.t('camera.unavailable');
  }
}

function enableInteractivePreview(preset = 'optimal') {
  stopLoopAndCamera();
  const activeSeq = runSeq;
  previewSimulated.value = true;
  simPreset.value = preset;
  cameraState.value = 'unavailable';
  steadySec.value = 0;
  steadySamples = [];
  chimedReady = false;
  tickAlignment(activeSeq);
  loopTimer = window.setInterval(() => tickAlignment(activeSeq), 160);
}

function selectSimPreset(preset) {
  simPreset.value = preset;
  steadySec.value = 0;
  steadySamples = [];
  chimedReady = false;
  tickAlignment(runSeq);
}

function handleConfirm() {
  if (!canConfirm.value) return;
  const baseline = steadySamples.length > 0 ? buildNeutralBaseline(steadySamples) : null;
  const snapshotEval = evaluation.value;
  stopLoopAndCamera();
  alignmentStore.completeAlignment({
    evaluation: snapshotEval,
    baseline,
  });
}

function handleSwitchSimulated() {
  stopLoopAndCamera();
  alignmentStore.chooseSimulatedMode();
}

function handleClose() {
  stopLoopAndCamera();
  alignmentStore.closeAlignment();
}

function handleKeydown(e) {
  if (!alignmentStore.isOpen) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    handleClose();
  }
}

watch(
  () => alignmentStore.isOpen,
  (isOpen) => {
    if (isOpen) {
      window.addEventListener('keydown', handleKeydown);
      startCameraPreview();
    } else {
      window.removeEventListener('keydown', handleKeydown);
      stopLoopAndCamera();
    }
  }
);

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  stopLoopAndCamera();
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="alignmentStore.isOpen"
      role="dialog"
      aria-modal="true"
      :aria-label="modalTitle"
      data-testid="camera-alignment-modal"
      :data-align-context="alignmentStore.context"
      class="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-sm overflow-y-auto"
    >
      <div
        class="relative w-full max-w-4xl rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] shadow-2xl overflow-hidden my-auto"
      >
        <!-- Top Header -->
        <div class="px-5 sm:px-6 py-4 border-b border-[var(--df-border)] flex items-start justify-between gap-4">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--df-text-muted)]">
              <span class="inline-flex items-center gap-1.5 text-[var(--df-accent)] font-medium">
                <ShieldCheck class="w-3.5 h-3.5 shrink-0" />
                <span>{{ localeStore.t('calib.privacy') }}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {{
                  isGameMode
                    ? localeStore.t('align.modeFlexibleLabel')
                    : localeStore.t('align.modeStrictLabel')
                }}
              </span>
            </div>
            <h2 class="mt-1 font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--df-text)]">
              {{ modalTitle }}
            </h2>
            <p class="mt-0.5 text-xs sm:text-sm text-[var(--df-text-secondary)]">
              {{ modalSubtitle }}
            </p>
          </div>

          <button
            type="button"
            data-testid="align-close-btn"
            :aria-label="localeStore.t('common.close')"
            class="h-9 w-9 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="handleClose"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- 2-Column Studio Body -->
        <div class="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <!-- Left 7 cols: Mirrored Camera Stage + Sensor-Adapted Silhouette Guide -->
          <div class="lg:col-span-7 flex flex-col gap-3">
            <div
              class="relative w-full aspect-video rounded-xl overflow-hidden bg-[#0E191F] border border-[var(--df-border)]"
            >
              <!-- Live Mirrored Webcam Feed -->
              <video
                ref="videoRef"
                autoplay
                playsinline
                muted
                :class="[
                  'w-full h-full object-cover -scale-x-100 transition-opacity duration-300',
                  cameraState === 'live' && !previewSimulated ? 'opacity-100' : 'opacity-0 pointer-events-none',
                ]"
              />

              <!-- Loading State -->
              <div
                v-if="cameraState === 'loading'"
                class="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-200 px-6 text-center"
              >
                <Camera class="w-7 h-7 text-emerald-400 animate-pulse" />
                <p class="text-sm font-medium">{{ localeStore.t('camera.initializing') }}</p>
              </div>

              <!-- Unavailable Camera State (when not previewing simulator) -->
              <div
                v-else-if="cameraState === 'unavailable' && !previewSimulated"
                class="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center bg-gradient-to-br from-[#101D24] to-[#172830]"
              >
                <AlertCircle class="w-8 h-8 text-amber-400" />
                <div class="max-w-sm space-y-1">
                  <p class="text-sm font-semibold text-white">
                    {{ localeStore.t('align.cameraUnavailableTitle') }}
                  </p>
                  <p class="text-xs text-slate-300 leading-relaxed">
                    {{ cameraNotice || localeStore.t('camera.unavailable') }}
                  </p>
                </div>
                <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <Button variant="primary" size="sm" @click="startCameraPreview">
                    <RefreshCw class="w-3.5 h-3.5" />
                    <span>{{ localeStore.t('calib.tryWebcam') }}</span>
                  </Button>
                  <Button variant="outline" size="sm" @click="enableInteractivePreview('optimal')">
                    <span>{{ localeStore.t('align.previewGuideBtn') }}</span>
                  </Button>
                </div>
              </div>

              <!-- Anatomical Alignment Wireframe Overlay -->
              <svg
                v-if="cameraState === 'live' || previewSimulated"
                viewBox="0 0 100 56.25"
                class="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                <!-- Soft Center Vertical Guide -->
                <line
                  x1="50"
                  y1="4"
                  x2="50"
                  y2="52"
                  stroke="rgba(255,255,255,0.22)"
                  stroke-width="0.28"
                  stroke-dasharray="1.4 1.4"
                />

                <!-- Target Eye-Level Band -->
                <rect
                  x="22"
                  y="11"
                  width="56"
                  height="12"
                  rx="2"
                  :fill="evaluation.checks.cameraAngle.ok ? 'rgba(52,211,153,0.08)' : 'rgba(251,191,36,0.08)'"
                  :stroke="evaluation.checks.cameraAngle.ok ? 'rgba(52,211,153,0.45)' : 'rgba(251,191,36,0.45)'"
                  stroke-width="0.3"
                  stroke-dasharray="1.6 1.2"
                />

                <!-- Target Head & Shoulders Silhouette -->
                <ellipse
                  cx="50"
                  cy="17.5"
                  rx="6.2"
                  ry="7.8"
                  fill="none"
                  :stroke="evaluation.isStrictReady ? '#34D399' : '#FBBF24'"
                  stroke-width="0.55"
                  stroke-opacity="0.85"
                />
                <path
                  d="M 27 42 C 30 32, 39 30, 50 30 C 61 30, 70 32, 73 42"
                  fill="none"
                  :stroke="evaluation.checks.framingDistance.ok && evaluation.checks.centeredLevel.ok ? '#34D399' : '#FBBF24'"
                  stroke-width="0.65"
                  stroke-linecap="round"
                  stroke-opacity="0.9"
                />

                <!-- Sensor-Specific Game Room Zone Guides -->
                <rect
                  v-if="isGameMode && alignmentStore.gameSensorType === 'hands'"
                  x="18"
                  y="27"
                  width="64"
                  height="24"
                  rx="3"
                  fill="rgba(52,211,153,0.06)"
                  stroke="rgba(52,211,153,0.65)"
                  stroke-width="0.45"
                  stroke-dasharray="2 1.4"
                />
                <ellipse
                  v-else-if="isGameMode && alignmentStore.gameSensorType === 'eyes'"
                  cx="50"
                  cy="19"
                  rx="11"
                  ry="12.5"
                  fill="none"
                  stroke="rgba(56,189,248,0.72)"
                  stroke-width="0.5"
                  stroke-dasharray="1.8 1.4"
                />

                <!-- Live Detected Nose & Shoulder Line -->
                <g v-if="liveGeo.hasPose">
                  <line
                    :x1="liveGeo.lsX"
                    :y1="liveGeo.lsY"
                    :x2="liveGeo.rsX"
                    :y2="liveGeo.rsY"
                    :stroke="evaluation.checks.centeredLevel.ok ? '#34D399' : '#FBBF24'"
                    stroke-width="0.85"
                    stroke-linecap="round"
                  />
                  <circle
                    :cx="liveGeo.lsX"
                    :cy="liveGeo.lsY"
                    r="1.35"
                    :fill="evaluation.checks.framingDistance.ok ? '#34D399' : '#FBBF24'"
                  />
                  <circle
                    :cx="liveGeo.rsX"
                    :cy="liveGeo.rsY"
                    r="1.35"
                    :fill="evaluation.checks.framingDistance.ok ? '#34D399' : '#FBBF24'"
                  />
                  <circle
                    :cx="liveGeo.noseX"
                    :cy="liveGeo.noseY"
                    r="1.3"
                    :fill="evaluation.checks.neutralPosture.ok ? '#34D399' : '#FBBF24'"
                  />
                </g>
              </svg>

              <!-- Measured Contrast Bottom Coaching Prompt Scrim -->
              <div
                v-if="cameraState === 'live' || previewSimulated"
                class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/55 to-transparent px-4 pt-6 pb-3 flex items-center justify-between gap-3"
              >
                <div class="flex items-center gap-2 min-w-0 text-xs sm:text-[13px] font-medium text-white">
                  <CheckCircle2
                    v-if="evaluation.isStrictReady"
                    class="w-4 h-4 text-emerald-400 shrink-0"
                  />
                  <AlertCircle
                    v-else
                    class="w-4 h-4 text-amber-300 shrink-0"
                  />
                  <span data-testid="align-live-prompt" class="truncate">
                    {{ localeStore.t(evaluation.promptKey) }}
                  </span>
                </div>
                <span
                  v-if="isGameMode"
                  class="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-200 whitespace-nowrap shrink-0"
                >
                  <Hand v-if="alignmentStore.gameSensorType === 'hands'" class="w-3.5 h-3.5" />
                  <Eye v-else-if="alignmentStore.gameSensorType === 'eyes'" class="w-3.5 h-3.5" />
                  <Gamepad2 v-else class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t(`align.sensor.${alignmentStore.gameSensorType}`) }}</span>
                </span>
              </div>
            </div>

            <!-- Interactive Simulator Controls (Only shown when camera unavailable & user opens preview) -->
            <div
              v-if="previewSimulated"
              class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--df-text-muted)]"
            >
              <span>{{ localeStore.t('align.simPreviewHint') }}</span>
              <div class="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--df-surface-soft)] border border-[var(--df-border)]">
                <button
                  v-for="preset in ['too-close', 'tilted', 'cam-low', 'optimal']"
                  :key="preset"
                  type="button"
                  :class="[
                    'px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap',
                    simPreset === preset
                      ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)]'
                      : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
                  ]"
                  @click="selectSimPreset(preset)"
                >
                  {{ localeStore.t(`align.preset.${preset}`) }}
                </button>
              </div>
            </div>
          </div>

          <!-- Right 5 cols: 4-Point Ergonomic Checklist & Actions -->
          <div class="lg:col-span-5 flex flex-col justify-between gap-5">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span class="font-semibold text-[var(--df-text)]">
                  {{ localeStore.t('align.checklistHeading') }}
                </span>
                <span class="font-mono-tabular text-[var(--df-text-muted)]">
                  {{ evaluation.allPassed }}/{{ evaluation.allTotal }}
                </span>
              </div>

              <!-- Hairline-Separated 4-Point Checklist (Zero Nested Card Clutter) -->
              <ul class="divide-y divide-[var(--df-border)]/75 border-y border-[var(--df-border)]/75">
                <li
                  v-for="row in checkRows"
                  :key="row.id"
                  :data-testid="`align-check-${row.id}`"
                  class="py-3 flex items-start gap-2.5"
                >
                  <CheckCircle2
                    v-if="row.ok"
                    class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                  />
                  <AlertCircle
                    v-else
                    class="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs sm:text-[13px] font-semibold text-[var(--df-text)]">
                        {{ localeStore.t(row.labelKey) }}
                      </span>
                      <span
                        class="text-[11px] whitespace-nowrap shrink-0"
                        :class="
                          row.ok
                            ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                            : row.required
                              ? 'text-amber-700 dark:text-amber-300 font-medium'
                              : 'text-[var(--df-text-muted)]'
                        "
                      >
                        {{
                          row.ok
                            ? localeStore.t('align.statusPass')
                            : row.required
                              ? localeStore.t('align.statusRequired')
                              : localeStore.t('align.statusTip')
                        }}
                      </span>
                    </div>
                    <p class="mt-0.5 text-xs text-[var(--df-text-secondary)] leading-snug">
                      {{ localeStore.t(row.detailKey) }}
                    </p>
                  </div>
                </li>
              </ul>

              <!-- Steady Hold Progress Bar (Exercises & Manual) -->
              <div v-if="!isGameMode" class="space-y-1.5 pt-1">
                <div class="flex items-center justify-between text-[11px] text-[var(--df-text-muted)] tabular-nums">
                  <span>{{ steadyStatusText }}</span>
                  <span class="font-mono-tabular font-semibold text-[var(--df-accent)]">
                    {{ steadyPct }}%
                  </span>
                </div>
                <div class="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#16262E] overflow-hidden">
                  <div
                    class="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-150"
                    :style="{ width: `${steadyPct}%` }"
                  />
                </div>
              </div>

              <!-- Flexible Notice for Game Room -->
              <p v-else class="text-xs text-[var(--df-text-muted)] leading-relaxed pt-1">
                {{ localeStore.t('align.gameFlexibleNote') }}
              </p>
            </div>

            <!-- Action Buttons -->
            <div class="space-y-2.5 pt-2 border-t border-[var(--df-border)]/75">
              <Button
                variant="primary"
                size="md"
                data-testid="align-confirm-btn"
                class="w-full"
                :disabled="!canConfirm"
                @click="handleConfirm"
              >
                <Lock v-if="!canConfirm" class="w-4 h-4 shrink-0" />
                <span>{{ primaryCtaLabel }}</span>
                <ArrowRight v-if="canConfirm" class="w-4 h-4 shrink-0" />
              </Button>

              <div class="flex flex-wrap items-center justify-between gap-2">
                <Button
                  v-if="isExerciseMode || isGameMode"
                  variant="ghost"
                  size="sm"
                  data-testid="align-switch-sim-btn"
                  @click="handleSwitchSimulated"
                >
                  <Keyboard class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('calib.switchSim') }}</span>
                </Button>
                <span v-else />

                <Button
                  variant="ghost"
                  size="sm"
                  @click="handleClose"
                >
                  {{ localeStore.t('common.cancel') }}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
