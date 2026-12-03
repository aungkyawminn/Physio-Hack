<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  Eye,
  EyeOff,
  Compass,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Play,
  ArrowDown,
  MoveHorizontal,
  Crosshair,
  RefreshCw,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { computeGuardianOverlayFeedback } from '../../services/postureGuardian.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['launch-rescue']);

const guardianStore = useGuardianStore();
const localeStore = useLocaleStore();

const previewVideoRef = ref(null);
const showAlignmentGuides = ref(true);

const isCameraVideoLive = computed(() => {
  void guardianStore.streamReadyVersion;
  const hasStream = Boolean(guardianStore.getCameraStream());
  return (
    hasStream &&
    (guardianStore.mode === 'camera' || guardianStore.calibrating) &&
    guardianStore.showCameraPreview
  );
});

watch(
  () => props.open,
  (isOpen) => {
    guardianStore.setPreviewVisible(isOpen);
  },
  { immediate: true }
);

watch(
  [
    () => props.open,
    () => guardianStore.mode,
    () => guardianStore.calibrating,
    () => guardianStore.showCameraPreview,
    () => guardianStore.streamReadyVersion,
    previewVideoRef,
  ],
  () => {
    const el = previewVideoRef.value;
    if (!el) return;
    if (props.open && isCameraVideoLive.value) {
      const stream = guardianStore.getCameraStream();
      if (stream && el.srcObject !== stream) {
        el.srcObject = stream;
      }
      if (stream) {
        el.play().catch(() => {});
      }
    } else if (el.srcObject) {
      el.srcObject = null;
    }
  },
  { flush: 'post' }
);

onUnmounted(() => {
  guardianStore.setPreviewVisible(false);
  if (previewVideoRef.value) {
    previewVideoRef.value.srcObject = null;
  }
});

const feedback = computed(() =>
  computeGuardianOverlayFeedback({
    active: guardianStore.active,
    calibrating: guardianStore.calibrating,
    calibrationPct: guardianStore.calibrationPct,
    mode: guardianStore.mode,
    severity: guardianStore.severity,
    dominantZone: guardianStore.dominantZone,
    strainScore: guardianStore.strainScore,
    framingWarning: guardianStore.framingWarning,
    cameraFraming: guardianStore.cameraFraming,
    livePose: guardianStore.livePose,
    baseline: guardianStore.baseline,
  })
);

const geo = computed(() => feedback.value.geometry);

const previewStatusCaption = computed(() => {
  if (guardianStore.mode === 'camera' || guardianStore.calibrating) {
    return guardianStore.showCameraPreview
      ? localeStore.t('guardian.previewCameraLabel')
      : localeStore.t('guardian.previewHiddenLabel');
  }
  return localeStore.t('guardian.previewSimLabel');
});

const frameBracketColor = computed(() => {
  if (feedback.value.guidePhase === 'framing') return '#F59E0B';
  if (feedback.value.cue.tone === 'rose') return 'rgba(244, 63, 94, 0.78)';
  if (feedback.value.cue.tone === 'amber') return 'rgba(245, 158, 11, 0.78)';
  return 'rgba(52, 211, 153, 0.72)';
});

const cueBannerToneClass = computed(() => {
  const tone = feedback.value.cue.tone;
  if (tone === 'rose') return 'bg-rose-950/90 border-rose-400/55 text-rose-100';
  if (tone === 'amber') return 'bg-amber-950/90 border-amber-400/55 text-amber-100';
  if (tone === 'emerald') return 'bg-emerald-950/88 border-emerald-400/50 text-emerald-100';
  return 'bg-slate-950/85 border-white/15 text-slate-100';
});

const guideSteps = computed(() => [
  {
    index: 0,
    title: localeStore.t('guardian.guideStep1Title'),
    desc: localeStore.t('guardian.guideStep1Desc'),
    done:
      (guardianStore.calibrating || guardianStore.active) &&
      !guardianStore.framingWarning,
  },
  {
    index: 1,
    title: localeStore.t('guardian.guideStep2Title'),
    desc: localeStore.t('guardian.guideStep2Desc'),
    done: guardianStore.active && !guardianStore.calibrating,
  },
  {
    index: 2,
    title: localeStore.t('guardian.guideStep3Title'),
    desc: localeStore.t('guardian.guideStep3Desc'),
    done: guardianStore.active && feedback.value.guidePhase === 'aligned',
  },
]);

const calibrationCircumference = 2 * Math.PI * 11;
const calibrationDashOffset = computed(
  () => calibrationCircumference * (1 - feedback.value.calibrationPct / 100)
);
</script>

<template>
  <div
    data-testid="guardian-camera-overlay"
    class="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch"
  >
    <!-- Left (7 cols): Live Camera Feed + Real-Time Skeletal & Vector Overlay -->
    <div
      data-testid="guardian-live-viewport"
      class="md:col-span-7 rounded-xl border border-[var(--df-border)] bg-[#0F1B20] overflow-hidden flex flex-col"
    >
      <div class="relative flex-1 min-h-[250px] w-full overflow-hidden bg-[#0F1B20]">
        <!-- Mirrored Private On-Device Webcam Stream -->
        <video
          v-if="isCameraVideoLive"
          ref="previewVideoRef"
          autoplay
          muted
          playsinline
          class="absolute inset-0 w-full h-full object-cover -scale-x-100"
        />

        <!-- Architectural Depth Grid when Camera Hidden or Simulated -->
        <div
          v-if="!isCameraVideoLive"
          class="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(16,185,129,0.14),transparent_68%)]"
          aria-hidden="true"
        />

        <!-- Real-Time Posture Alignment & Correction Vector SVG Overlay -->
        <svg
          viewBox="0 0 100 56.25"
          preserveAspectRatio="xMidYMid meet"
          class="absolute inset-0 w-full h-full pointer-events-none"
          role="img"
          :aria-label="previewStatusCaption"
        >
          <!-- Corner Framing Brackets & Neutral Target Halo -->
          <g v-if="showAlignmentGuides" data-testid="guardian-overlay-guides">
            <!-- 4 Subtle Framing Corner Brackets -->
            <path
              d="M 10 13 L 10 8 L 15 8 M 85 8 L 90 8 L 90 13 M 10 45 L 10 50 L 15 50 M 85 50 L 90 50 L 90 45"
              fill="none"
              :stroke="frameBracketColor"
              stroke-width="0.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            />

            <!-- Center Vertical Plumb Spine Reference -->
            <line
              x1="50"
              y1="7"
              x2="50"
              y2="52"
              stroke="rgba(148, 163, 184, 0.24)"
              stroke-width="0.35"
              stroke-dasharray="1.4 1.4"
            />

            <!-- Ideal Eye-Level Horizon Band (Upper-Third Camera Framing Zone) -->
            <rect
              x="14"
              y="11.5"
              width="72"
              height="11.5"
              rx="2"
              :fill="feedback.cameraFraming.tone === 'emerald' ? 'rgba(16, 185, 129, 0.05)' : 'rgba(245, 158, 11, 0.08)'"
              :stroke="feedback.cameraFraming.tone === 'emerald' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(245, 158, 11, 0.48)'"
              stroke-width="0.3"
              stroke-dasharray="1.8 1.6"
            />

            <!-- Neutral Calibrated Head Target Halo -->
            <circle
              cx="50"
              :cy="geo.targetHeadY"
              r="5.2"
              fill="none"
              stroke="rgba(16, 185, 129, 0.45)"
              stroke-width="0.45"
              stroke-dasharray="1.6 1.4"
            />

            <!-- Calibrated 3s Neutral Shoulder Baseline Anchor -->
            <line
              x1="14"
              :y1="geo.baseY"
              x2="86"
              :y2="geo.baseY"
              stroke="rgba(16, 185, 129, 0.78)"
              stroke-width="0.6"
              stroke-dasharray="2.4 1.5"
            />
          </g>

          <!-- Vector Silhouette when Camera Feed Hidden or Simulated -->
          <g v-if="!isCameraVideoLive">
            <circle
              :cx="geo.noseX"
              :cy="geo.noseY"
              r="5.5"
              fill="rgba(148, 163, 184, 0.14)"
              :stroke="feedback.strokeColor"
              stroke-width="0.6"
              stroke-opacity="0.72"
            />
            <path
              :d="`M ${geo.lsX - 4} 55 Q ${geo.lsX - 3} ${geo.lsY + 1} ${geo.lsX} ${geo.lsY} L ${geo.rsX} ${geo.rsY} Q ${geo.rsX + 3} ${geo.rsY + 1} ${geo.rsX + 4} 55`"
              fill="rgba(148, 163, 184, 0.12)"
              :stroke="feedback.strokeColor"
              stroke-width="0.55"
              stroke-opacity="0.58"
            />
          </g>

          <!-- Tracked Head Ear-Level Bar, Spine Plumb & Shoulder Bar -->
          <line
            :x1="geo.leX"
            :y1="geo.leY"
            :x2="geo.reX"
            :y2="geo.reY"
            :stroke="feedback.strokeColor"
            stroke-width="0.6"
            stroke-opacity="0.7"
            stroke-linecap="round"
          />
          <line
            :x1="geo.midX"
            :y1="geo.midY"
            :x2="geo.noseX"
            :y2="geo.noseY"
            :stroke="feedback.strokeColor"
            stroke-width="0.85"
            stroke-linecap="round"
          />
          <line
            :x1="geo.lsX"
            :y1="geo.lsY"
            :x2="geo.rsX"
            :y2="geo.rsY"
            :stroke="feedback.strokeColor"
            stroke-width="1.2"
            stroke-linecap="round"
          />

          <!-- Real-Time Directional Correction Vectors -->
          <g
            v-if="showAlignmentGuides && feedback.cue.vectorType === 'drop-shoulders'"
            data-testid="guardian-vector-shoulders"
          >
            <!-- Twin Downward Arrows Guiding Raised Shoulders Back to Emerald Anchor -->
            <line
              :x1="geo.lsX"
              :y1="Math.max(7, geo.lsY - 6.8)"
              :x2="geo.lsX"
              :y2="Math.max(11, geo.lsY - 2.2)"
              :stroke="feedback.strokeColor"
              stroke-width="0.9"
              stroke-linecap="round"
            />
            <path
              :d="`M ${geo.lsX - 1.6} ${Math.max(9.4, geo.lsY - 3.8)} L ${geo.lsX} ${Math.max(11, geo.lsY - 2.1)} L ${geo.lsX + 1.6} ${Math.max(9.4, geo.lsY - 3.8)}`"
              fill="none"
              :stroke="feedback.strokeColor"
              stroke-width="0.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
            <line
              :x1="geo.rsX"
              :y1="Math.max(7, geo.rsY - 6.8)"
              :x2="geo.rsX"
              :y2="Math.max(11, geo.rsY - 2.2)"
              :stroke="feedback.strokeColor"
              stroke-width="0.9"
              stroke-linecap="round"
            />
            <path
              :d="`M ${geo.rsX - 1.6} ${Math.max(9.4, geo.rsY - 3.8)} L ${geo.rsX} ${Math.max(11, geo.rsY - 2.1)} L ${geo.rsX + 1.6} ${Math.max(9.4, geo.rsY - 3.8)}`"
              fill="none"
              :stroke="feedback.strokeColor"
              stroke-width="0.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </g>

          <g
            v-else-if="showAlignmentGuides && feedback.cue.vectorType === 'retract-chin'"
            data-testid="guardian-vector-neck"
          >
            <!-- Upward Cervical Lengthening & Chin-Retraction Vector Toward Target Halo -->
            <line
              :x1="geo.noseX"
              :y1="geo.noseY - 2.5"
              :x2="50"
              :y2="Math.max(7, geo.targetHeadY - 1.5)"
              :stroke="feedback.strokeColor"
              stroke-width="0.95"
              stroke-linecap="round"
            />
            <path
              :d="`M 48.2 ${Math.max(9, geo.targetHeadY + 0.4)} L 50 ${Math.max(7, geo.targetHeadY - 1.5)} L 51.8 ${Math.max(9, geo.targetHeadY + 0.4)}`"
              fill="none"
              :stroke="feedback.strokeColor"
              stroke-width="0.95"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </g>

          <g
            v-else-if="showAlignmentGuides && feedback.cue.vectorType === 'level-shoulders'"
            data-testid="guardian-vector-lean"
          >
            <!-- Opposing Balance Arrows Showing Which Shoulder to Drop & Which to Lift -->
            <line
              :x1="geo.lsX"
              :y1="feedback.higherShoulderSide === 'left' ? geo.lsY - 6 : geo.lsY + 6"
              :x2="geo.lsX"
              :y2="feedback.higherShoulderSide === 'left' ? geo.lsY - 2.2 : geo.lsY + 2.2"
              :stroke="feedback.strokeColor"
              stroke-width="0.9"
              stroke-linecap="round"
            />
            <line
              :x1="geo.rsX"
              :y1="feedback.higherShoulderSide === 'right' ? geo.rsY - 6 : geo.rsY + 6"
              :x2="geo.rsX"
              :y2="feedback.higherShoulderSide === 'right' ? geo.rsY - 2.2 : geo.rsY + 2.2"
              :stroke="feedback.strokeColor"
              stroke-width="0.9"
              stroke-linecap="round"
            />
            <line
              :x1="geo.midX"
              :y1="geo.midY - 3"
              x2="50"
              :y2="geo.midY - 3"
              :stroke="feedback.strokeColor"
              stroke-width="0.7"
              stroke-dasharray="1.2 1.2"
            />
          </g>

          <!-- Tracked Landmark Nodes (Nose, Ears & Shoulders) -->
          <circle :cx="geo.leX" :cy="geo.leY" r="1.05" :fill="feedback.strokeColor" />
          <circle :cx="geo.reX" :cy="geo.reY" r="1.05" :fill="feedback.strokeColor" />
          <circle
            :cx="geo.noseX"
            :cy="geo.noseY"
            r="1.75"
            :fill="feedback.strokeColor"
            stroke="#0F1B20"
            stroke-width="0.5"
          />
          <circle
            :cx="geo.lsX"
            :cy="geo.lsY"
            r="2.0"
            :fill="feedback.strokeColor"
            stroke="#0F1B20"
            stroke-width="0.5"
          />
          <circle
            :cx="geo.rsX"
            :cy="geo.rsY"
            r="2.0"
            :fill="feedback.strokeColor"
            stroke="#0F1B20"
            stroke-width="0.5"
          />

          <!-- Centered 3-Second Neutral Anchor Calibration Ring -->
          <g v-if="guardianStore.calibrating" transform="translate(50, 26)">
            <circle
              cx="0"
              cy="0"
              r="11"
              fill="rgba(15, 27, 32, 0.72)"
              stroke="rgba(148, 163, 184, 0.35)"
              stroke-width="1.3"
            />
            <circle
              cx="0"
              cy="0"
              r="11"
              fill="none"
              stroke="#34D399"
              stroke-width="1.5"
              stroke-linecap="round"
              :stroke-dasharray="calibrationCircumference"
              :stroke-dashoffset="calibrationDashOffset"
              transform="rotate(-90)"
            />
          </g>
        </svg>

        <!-- Top Translucent Telemetry Bar -->
        <div class="absolute top-0 inset-x-0 px-3 py-2 bg-gradient-to-b from-slate-950/85 via-slate-950/45 to-transparent flex items-center justify-between gap-2 text-[11px] text-slate-200">
          <div class="flex items-center gap-2 min-w-0">
            <span class="truncate font-medium">{{ previewStatusCaption }}</span>
            <span
              data-testid="guardian-camera-framing-badge"
              :class="[
                'shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded border',
                feedback.cameraFraming.tone === 'emerald'
                  ? 'bg-emerald-950/75 border-emerald-400/40 text-emerald-200'
                  : 'bg-amber-950/85 border-amber-400/50 text-amber-200',
              ]"
            >
              {{ localeStore.t(feedback.cameraFraming.labelKey) }}
            </span>
          </div>
          <div class="flex items-center gap-2 font-mono-tabular shrink-0">
            <span class="text-emerald-300">
              {{ localeStore.t('guardian.hudAlignment', { pct: feedback.alignmentScore }) }}
            </span>
            <span aria-hidden="true" class="text-slate-400">·</span>
            <span class="text-slate-200">
              {{ localeStore.t('guardian.hudTilt', { deg: feedback.shoulderTiltDeg }) }}
            </span>
          </div>
        </div>

        <!-- Centered Calibration Callout Text -->
        <div
          v-if="guardianStore.calibrating"
          class="absolute inset-0 flex items-center justify-center pointer-events-none"
        >
          <div class="mt-20 rounded-lg bg-slate-950/80 border border-emerald-400/45 px-3 py-1.5 text-center">
            <div class="text-xs font-semibold text-emerald-200 tabular-nums">
              {{ localeStore.t('guardian.calibratingOverlayTitle', { pct: feedback.calibrationPct }) }}
            </div>
            <div class="text-[10px] text-slate-300">
              {{ localeStore.t('guardian.calibratingOverlaySub') }}
            </div>
          </div>
        </div>
      </div>

      <!-- Docked Real-Time Clinical Coaching Strip (Zero Silhouette Occlusion) -->
      <div
        data-testid="guardian-live-cue"
        :class="[
          'px-3 py-2 border-t text-[11px] leading-snug flex items-center gap-2 transition-colors',
          cueBannerToneClass,
        ]"
      >
        <AlertCircle
          v-if="feedback.cue.tone === 'rose' || feedback.cue.tone === 'amber'"
          class="w-3.5 h-3.5 shrink-0"
        />
        <CheckCircle2
          v-else-if="feedback.cue.tone === 'emerald'"
          class="w-3.5 h-3.5 shrink-0 text-emerald-300"
        />
        <Sparkles v-else class="w-3.5 h-3.5 shrink-0 text-slate-300" />
        <span class="min-w-0 flex-1">
          {{ guardianStore.framingWarning || localeStore.t(feedback.cue.key) }}
        </span>
      </div>

      <!-- Viewport Footer Bar: Baseline Legend + 1-Click Recalibrate + Guides & Privacy Camera Toggles -->
      <div class="px-3 py-2 bg-[#142229] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <span class="truncate">{{ localeStore.t('guardian.baselineLegend') }}</span>
        <div class="flex items-center gap-3 shrink-0">
          <button
            v-if="guardianStore.active && !guardianStore.calibrating"
            type="button"
            data-testid="guardian-overlay-recalibrate-btn"
            class="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-medium cursor-pointer transition-colors"
            @click="guardianStore.recalibrateNeutral()"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('guardian.recalibrateShortBtn') }}</span>
          </button>
          <button
            type="button"
            data-testid="guardian-toggle-guides-btn"
            class="inline-flex items-center gap-1 text-slate-300 hover:text-emerald-300 font-medium cursor-pointer transition-colors"
            @click="showAlignmentGuides = !showAlignmentGuides"
          >
            <Compass class="w-3.5 h-3.5" />
            <span>
              {{
                showAlignmentGuides
                  ? localeStore.t('guardian.hideGuidesBtn')
                  : localeStore.t('guardian.showGuidesBtn')
              }}
            </span>
          </button>
          <button
            type="button"
            data-testid="guardian-toggle-camera-preview-btn"
            class="inline-flex items-center gap-1 text-slate-200 hover:text-emerald-300 font-medium cursor-pointer transition-colors"
            @click="guardianStore.setShowCameraPreview(!guardianStore.showCameraPreview)"
          >
            <EyeOff v-if="guardianStore.showCameraPreview" class="w-3.5 h-3.5" />
            <Eye v-else class="w-3.5 h-3.5" />
            <span>
              {{
                guardianStore.showCameraPreview
                  ? localeStore.t('guardian.hideCameraBtn')
                  : localeStore.t('guardian.showCameraBtn')
              }}
            </span>
          </button>
        </div>
      </div>
    </div>

    <!-- Right (5 cols): Integrated Interactive Instructional Guide & Correction Reference -->
    <div
      data-testid="guardian-instructions"
      class="md:col-span-5 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3 flex flex-col justify-between gap-2.5"
    >
      <div>
        <div class="flex items-center justify-between gap-2 mb-2">
          <div class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('guardian.guideTitle') }}
          </div>
          <span class="text-[11px] font-mono-tabular text-[var(--df-text-muted)]">
            {{ localeStore.t(`guardian.severity.${guardianStore.severity}`) }}
          </span>
        </div>

        <ol class="space-y-1.5">
          <li
            v-for="step in guideSteps"
            :key="step.index"
            :data-testid="`guardian-guide-step-${step.index + 1}`"
            :class="[
              'rounded-lg border px-2.5 py-1.5 text-xs transition-colors',
              feedback.activeStepIndex === step.index
                ? 'bg-[var(--df-surface)] border-[var(--df-accent)]/60'
                : 'bg-transparent border-[var(--df-border)]/70',
            ]"
          >
            <div class="flex items-center justify-between gap-2">
              <span class="font-medium text-[var(--df-text)]">{{ step.title }}</span>
              <span
                v-if="step.done"
                class="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0"
              >
                <CheckCircle2 class="w-3 h-3" />
                <span>{{ localeStore.t('guardian.stepDoneTag') }}</span>
              </span>
              <span
                v-else-if="feedback.activeStepIndex === step.index"
                class="text-[10px] font-semibold text-[var(--df-accent)] shrink-0"
              >
                {{ localeStore.t('guardian.stepActiveTag') }}
              </span>
            </div>
            <p class="text-[11px] text-[var(--df-text-secondary)] mt-0.5 leading-snug">
              {{ step.desc }}
            </p>
          </li>
        </ol>
      </div>

      <!-- Compact Real-Time Visual Vector Legend + Contextual Rescue CTA -->
      <div class="pt-2 border-t border-[var(--df-border)] space-y-1.5">
        <div class="text-[11px] font-semibold text-[var(--df-text)]">
          {{ localeStore.t('guardian.legendHeading') }}
        </div>
        <ul class="space-y-1 text-[11px] text-[var(--df-text-secondary)]">
          <li class="flex items-center gap-1.5">
            <ArrowDown class="w-3 h-3 text-amber-600 dark:text-amber-300 shrink-0" />
            <span>{{ localeStore.t('guardian.legendShoulders') }}</span>
          </li>
          <li class="flex items-center gap-1.5">
            <Crosshair class="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
            <span>{{ localeStore.t('guardian.legendNeck') }}</span>
          </li>
          <li class="flex items-center gap-1.5">
            <MoveHorizontal class="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{{ localeStore.t('guardian.legendLean') }}</span>
          </li>
        </ul>

        <Button
          v-if="guardianStore.active && (guardianStore.severity === 'strain' || guardianStore.alertActive)"
          variant="primary"
          size="sm"
          class="w-full mt-1"
          data-testid="guardian-guide-rescue-btn"
          @click="emit('launch-rescue')"
        >
          <Play class="w-3.5 h-3.5 fill-current" />
          <span>{{ localeStore.t('guardian.quickCorrectBtn') }}</span>
        </Button>
      </div>
    </div>
  </div>
</template>
