<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  Camera,
  Check,
  Crosshair,
  Eye,
  Maximize2,
  Minimize2,
  User,
  ZoomIn,
} from 'lucide-vue-next';
import { useLocaleStore } from '../../stores/localeStore.js';
import {
  describeGazeDirection,
  renderEyeMonitorCanvas,
} from '../../services/eyeCameraPipRenderer.js';

const props = defineProps({
  visible: {
    type: Boolean,
    default: true,
  },
  inputMode: {
    type: String,
    default: 'camera', // 'camera' | 'simulated'
  },
  embedded: {
    type: Boolean,
    default: false,
  },
  initialCollapsed: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['recenter-gaze', 'enable-camera']);

const localeStore = useLocaleStore();

const canvasRef = ref(null);
const isCollapsed = ref(Boolean(props.initialCollapsed));
const viewMode = ref('eye-zoom'); // 'eye-zoom' | 'full-face'
const justRecentered = ref(false);

// Throttled ~8Hz UI status readout (keeps 60fps canvas loop completely out of Vue reactivity)
const faceDetected = ref(false);
const headStill = ref(true);
const gazeDirKey = ref('center');
const isBlinking = ref(false);

let lastUiSyncMs = 0;
let recenterTimer = null;
const cropState = { initialized: false, sx: 0, sy: 0, sw: 640, sh: 400 };

const canvasCssW = computed(() => (props.embedded ? 228 : 264));
const canvasCssH = computed(() => (props.embedded ? 142 : 162));

const gazeDirLabel = computed(() => localeStore.t(`eyeMonitor.dir.${gazeDirKey.value}`));

const statusText = computed(() => {
  if (props.inputMode !== 'camera') {
    return localeStore.t('eyeMonitor.statusSimulated');
  }
  if (!faceDetected.value) {
    return localeStore.t('eyeMonitor.statusSearching');
  }
  return headStill.value
    ? localeStore.t('eyeMonitor.statusLocked')
    : localeStore.t('eyeMonitor.statusMoveEyesOnly');
});

const statusDotClass = computed(() => {
  if (props.inputMode !== 'camera') return 'bg-sky-400';
  if (!faceDetected.value) return 'bg-slate-400';
  if (isBlinking.value || !headStill.value) return 'bg-amber-400';
  return 'bg-emerald-400';
});

const borderAccentClass = computed(() => {
  if (props.inputMode !== 'camera') return 'border-slate-700/80';
  if (!faceDetected.value) return 'border-slate-600/80';
  if (isBlinking.value || !headStill.value) return 'border-amber-400/65';
  return 'border-emerald-400/55';
});

function toggleViewMode(e) {
  e?.currentTarget?.blur?.();
  viewMode.value = viewMode.value === 'eye-zoom' ? 'full-face' : 'eye-zoom';
  cropState.initialized = false;
}

function handleRecenter(e) {
  e?.currentTarget?.blur?.();
  emit('recenter-gaze');
  justRecentered.value = true;
  if (recenterTimer) clearTimeout(recenterTimer);
  recenterTimer = setTimeout(() => {
    justRecentered.value = false;
    recenterTimer = null;
  }, 1400);
}

function toggleCollapsed(e) {
  e?.currentTarget?.blur?.();
  isCollapsed.value = !isCollapsed.value;
}

function handleEnableCamera(e) {
  e?.currentTarget?.blur?.();
  emit('enable-camera');
}

watch(
  () => props.inputMode,
  () => {
    cropState.initialized = false;
  }
);

/**
 * Called directly from parent 60fps requestAnimationFrame loop — zero Vue re-render overhead.
 */
function drawFrame(frame = {}) {
  const nowMs = Number(frame.nowMs) || performance.now();
  const isCam = props.inputMode === 'camera';
  const metrics = frame.eyeMetrics || null;
  const hasFace = Boolean(
    metrics?.faceDetected || (Array.isArray(frame.faceLandmarks) && frame.faceLandmarks.length >= 390)
  );
  const gx = isCam && metrics ? Number(metrics.gazeX ?? 0) : Number(frame.simGazeX ?? 0);
  const gy = isCam && metrics ? Number(metrics.gazeY ?? 0) : Number(frame.simGazeY ?? 0);
  const blinkDepth = isCam && metrics
    ? Number(metrics.blinkDepthNorm ?? 0)
    : Number(frame.simBlinkDepth ?? 0);

  // Sync lightweight status labels at ~8Hz max
  if (nowMs - lastUiSyncMs >= 125) {
    lastUiSyncMs = nowMs;
    if (faceDetected.value !== hasFace) faceDetected.value = hasFace;
    const stillNow = isCam && metrics ? metrics.isHeadStill !== false : true;
    if (headStill.value !== stillNow) headStill.value = stillNow;
    const blinkingNow = blinkDepth >= 0.45;
    if (isBlinking.value !== blinkingNow) isBlinking.value = blinkingNow;
    const nextDir = describeGazeDirection(gx, gy);
    if (gazeDirKey.value !== nextDir) gazeDirKey.value = nextDir;
  }

  if (isCollapsed.value && !props.embedded) return;

  const canvas = canvasRef.value;
  if (!canvas) return;

  const cssW = canvasCssW.value;
  const cssH = canvasCssH.value;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderEyeMonitorCanvas(ctx, cssW, cssH, {
    videoEl: frame.videoEl || null,
    inputMode: props.inputMode,
    viewMode: viewMode.value,
    faceLandmarks: frame.faceLandmarks || null,
    eyeMetrics: metrics,
    simGazeX: frame.simGazeX ?? 0,
    simGazeY: frame.simGazeY ?? 0,
    simBlinkDepth: frame.simBlinkDepth ?? 0,
    cropState,
  });
}

onUnmounted(() => {
  if (recenterTimer) {
    clearTimeout(recenterTimer);
    recenterTimer = null;
  }
});

defineExpose({
  drawFrame,
});
</script>

<template>
  <aside
    v-if="visible"
    data-testid="eye-monitor-overlay"
    :aria-label="localeStore.t('eyeMonitor.title')"
    :class="[
      embedded
        ? 'relative select-none'
        : 'fixed left-4 bottom-4 sm:left-5 sm:bottom-5 z-[25] pointer-events-auto select-none',
    ]"
  >
    <!-- Minimized Corner Chip (Floating mode only) -->
    <button
      v-if="isCollapsed && !embedded"
      type="button"
      tabindex="-1"
      data-testid="eye-monitor-expand-btn"
      :aria-label="localeStore.t('eyeMonitor.showBtn')"
      class="h-10 px-3.5 rounded-xl bg-[#0A161D]/94 border border-emerald-500/45 text-slate-100 hover:bg-[#10222C] shadow-xl inline-flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors"
      @click="toggleCollapsed"
    >
      <span :class="['w-2 h-2 rounded-full shrink-0', statusDotClass]" aria-hidden="true" />
      <Eye class="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      <span>{{ localeStore.t('eyeMonitor.title') }}</span>
      <span class="font-mono-tabular text-[11px] text-emerald-300">{{ gazeDirLabel }}</span>
      <Maximize2 class="w-3.5 h-3.5 text-slate-400 ml-0.5 shrink-0" />
    </button>

    <!-- Expanded Real-Time Eye Monitor Card -->
    <div
      v-else
      :class="[
        'rounded-2xl bg-[#08131A]/95 border shadow-2xl overflow-hidden text-slate-100 transition-colors',
        borderAccentClass,
        embedded ? 'w-[228px]' : 'w-[264px]',
      ]"
    >
      <!-- Top Control Strip -->
      <div class="flex items-center justify-between gap-1.5 px-2.5 py-2 bg-[#060F15] border-b border-white/10">
        <div class="flex items-center gap-1.5 min-w-0">
          <span :class="['w-2 h-2 rounded-full shrink-0', statusDotClass]" aria-hidden="true" />
          <span class="text-[11px] font-semibold tracking-tight text-slate-100 truncate">
            {{ localeStore.t('eyeMonitor.title') }}
          </span>
          <span
            data-testid="eye-monitor-direction"
            class="font-mono-tabular text-[10px] font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 rounded px-1.5 py-0.5 shrink-0"
          >
            {{ gazeDirLabel }}
          </span>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <!-- Toggle Eye Zoom vs Full Face (Webcam Mode) -->
          <button
            v-if="inputMode === 'camera'"
            type="button"
            tabindex="-1"
            data-testid="eye-monitor-zoom-btn"
            :title="viewMode === 'eye-zoom' ? localeStore.t('eyeMonitor.fullFace') : localeStore.t('eyeMonitor.eyeZoom')"
            :aria-label="viewMode === 'eye-zoom' ? localeStore.t('eyeMonitor.fullFace') : localeStore.t('eyeMonitor.eyeZoom')"
            class="h-6 px-1.5 rounded-md bg-white/8 hover:bg-white/15 border border-white/10 text-[10px] font-medium text-slate-200 inline-flex items-center gap-1 cursor-pointer transition-colors"
            @click="toggleViewMode"
          >
            <User v-if="viewMode === 'eye-zoom'" class="w-3 h-3 text-emerald-300" />
            <ZoomIn v-else class="w-3 h-3 text-emerald-300" />
            <span v-if="!embedded" class="hidden sm:inline">
              {{ viewMode === 'eye-zoom' ? localeStore.t('eyeMonitor.eyeZoom') : localeStore.t('eyeMonitor.fullFace') }}
            </span>
          </button>

          <!-- One-Click Re-Center Gaze Baseline (Webcam Mode) -->
          <button
            v-if="inputMode === 'camera'"
            type="button"
            tabindex="-1"
            data-testid="eye-monitor-recenter-btn"
            :title="localeStore.t('eyeMonitor.recenter')"
            :aria-label="localeStore.t('eyeMonitor.recenter')"
            :class="[
              'h-6 w-6 rounded-md border inline-flex items-center justify-center cursor-pointer transition-colors',
              justRecentered
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                : 'bg-white/8 hover:bg-white/15 border-white/10 text-slate-200',
            ]"
            @click="handleRecenter"
          >
            <Check v-if="justRecentered" class="w-3 h-3" />
            <Crosshair v-else class="w-3 h-3" />
          </button>

          <!-- Minimize Monitor (Floating mode only) -->
          <button
            v-if="!embedded"
            type="button"
            tabindex="-1"
            data-testid="eye-monitor-collapse-btn"
            :title="localeStore.t('eyeMonitor.hideBtn')"
            :aria-label="localeStore.t('eyeMonitor.hideBtn')"
            class="h-6 w-6 rounded-md bg-white/8 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors"
            @click="toggleCollapsed"
          >
            <Minimize2 class="w-3 h-3" />
          </button>
        </div>
      </div>

      <!-- 60fps Live Eye-Tracking Canvas Viewport -->
      <div class="relative bg-[#071218] overflow-hidden">
        <canvas
          ref="canvasRef"
          data-testid="eye-monitor-canvas"
          :style="{ width: `${canvasCssW}px`, height: `${canvasCssH}px` }"
          class="block"
        />

        <!-- Brief Centered Toast Confirmation -->
        <div
          v-if="justRecentered"
          class="absolute top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-md bg-emerald-600/90 text-[10px] font-semibold text-white shadow"
        >
          {{ localeStore.t('eyeMonitor.recentered') }}
        </div>
      </div>

      <!-- Compact Footer Telemetry / Webcam Action -->
      <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#060F15] border-t border-white/10 text-[10px]">
        <span class="text-slate-300 truncate">
          {{ statusText }}
        </span>

        <button
          v-if="inputMode !== 'camera'"
          type="button"
          tabindex="-1"
          data-testid="eye-monitor-enable-cam-btn"
          class="h-5 px-2 rounded bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/35 text-[10px] font-semibold text-emerald-200 inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
          @click="handleEnableCamera"
        >
          <Camera class="w-2.5 h-2.5" />
          <span>{{ localeStore.t('eyeMonitor.enableWebcam') }}</span>
        </button>
      </div>
    </div>
  </aside>
</template>
