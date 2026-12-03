<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  CheckCircle2,
  Compass,
  AlertCircle,
  Play,
  X,
  Lock,
  ScanFace,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { soundEngine } from '../../services/soundEngine.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const guardianStore = useGuardianStore();
const localeStore = useLocaleStore();

const calVideoRef = ref(null);

const isCameraVideoLive = computed(() => {
  void guardianStore.streamReadyVersion;
  return (
    guardianStore.mode === 'camera' &&
    guardianStore.calibrationGateActive &&
    Boolean(guardianStore.getCameraStream())
  );
});

watch(
  [
    () => props.open,
    () => guardianStore.calibrationGateActive,
    () => guardianStore.mode,
    () => guardianStore.streamReadyVersion,
    calVideoRef,
  ],
  () => {
    const el = calVideoRef.value;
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
  { flush: 'post', immediate: true }
);

onUnmounted(() => {
  if (calVideoRef.value) {
    calVideoRef.value.srcObject = null;
  }
});

const readiness = computed(() => guardianStore.calibrationReadiness);

const liveGeo = computed(() => {
  const pose = guardianStore.livePose;
  const isMirrored = guardianStore.mode === 'camera';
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
      noseY: 20,
      eyeY: 18.8,
      leftEyeX: 46,
      rightEyeX: 54,
      lsX: 35,
      lsY: 32.5,
      rsX: 65,
      rsY: 32.5,
      midX: 50,
      midY: 32.5,
    };
  }

  const noseX = mx(pose.noseX, 0.5);
  const noseY = my(pose.noseY, 0.36);
  const eyeY = my(pose.eyeMidY, clamp01(pose.noseY, 0.36) - 0.022);
  const lsX = mx(pose.leftShoulderX, 0.35);
  const lsY = my(pose.leftShoulderY, 0.58);
  const rsX = mx(pose.rightShoulderX, 0.65);
  const rsY = my(pose.rightShoulderY, 0.58);
  const earSpan = Math.max(4.5, Math.min(11, Math.abs(mx(pose.rightEarX, 0.55) - mx(pose.leftEarX, 0.45))));
  const eyeHalf = Math.round(earSpan * 0.34 * 10) / 10;

  return {
    hasPose: true,
    noseX,
    noseY,
    eyeY,
    leftEyeX: Math.round((noseX - eyeHalf) * 10) / 10,
    rightEyeX: Math.round((noseX + eyeHalf) * 10) / 10,
    lsX,
    lsY,
    rsX,
    rsY,
    midX: Math.round(((lsX + rsX) / 2) * 10) / 10,
    midY: Math.round(((lsY + rsY) / 2) * 10) / 10,
  };
});

const eyeWireColor = computed(() =>
  readiness.value.checks.eyesAligned ? '#34D399' : '#F59E0B'
);

const shoulderWireColor = computed(() =>
  readiness.value.checks.shouldersFramed && readiness.value.checks.shouldersBalanced
    ? '#34D399'
    : '#F59E0B'
);

const liveStrokeColor = computed(() =>
  readiness.value.isReady ? '#10B981' : '#F59E0B'
);

const checkpoints = computed(() => [
  {
    id: 'eyes',
    label: localeStore.t('guardian.calCheckEyes'),
    ok: readiness.value.checks.eyesAligned,
    meta: localeStore.t(readiness.value.cameraFraming.labelKey),
  },
  {
    id: 'shoulders',
    label: localeStore.t('guardian.calCheckShoulders'),
    ok: readiness.value.checks.shouldersFramed,
    meta: readiness.value.checks.shouldersFramed ? '✓' : '—',
  },
  {
    id: 'balance',
    label: localeStore.t('guardian.calCheckBalance'),
    ok: readiness.value.checks.shouldersBalanced,
    meta: localeStore.t('guardian.hudTilt', { deg: readiness.value.shoulderTiltDeg }),
  },
]);

const simPresets = computed(() => [
  { id: 'cam-low', label: localeStore.t('guardian.calPresetCamLow') },
  { id: 'tilted', label: localeStore.t('guardian.calPresetTilted') },
  { id: 'too-close', label: localeStore.t('guardian.calPresetTooClose') },
  { id: 'optimal', label: localeStore.t('guardian.calPresetOptimal') },
]);

function handleConfirmStart() {
  const started = guardianStore.confirmCalibrationAndStart();
  if (started) {
    soundEngine.playStageComplete();
  }
}
</script>

<template>
  <section
    data-testid="guardian-calibration-overlay"
    class="rounded-2xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] overflow-hidden"
  >
    <!-- Header Bar -->
    <div class="px-4 py-3 border-b border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-2.5 min-w-0">
        <div class="h-8 w-8 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] flex items-center justify-center shrink-0">
          <ScanFace class="w-4 h-4 text-[var(--df-accent)]" />
        </div>
        <div class="min-w-0">
          <h3 class="text-sm font-semibold text-[var(--df-text)] leading-tight">
            {{ localeStore.t('guardian.calTitle') }}
          </h3>
          <p class="text-[11px] text-[var(--df-text-secondary)] truncate">
            {{ localeStore.t('guardian.calSubtitle') }}
          </p>
        </div>
      </div>

      <!-- Strict Ready / Aligning Status Indicator -->
      <div
        data-testid="guardian-calibration-status"
        :data-status="readiness.status"
        :class="[
          'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-colors shrink-0',
          readiness.isReady
            ? 'bg-emerald-50 dark:bg-emerald-950/55 border-emerald-500/60 text-emerald-800 dark:text-emerald-200'
            : 'bg-amber-50 dark:bg-amber-950/55 border-amber-500/60 text-amber-800 dark:text-amber-200',
        ]"
      >
        <CheckCircle2 v-if="readiness.isReady" class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />
        <Compass v-else class="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
        <span>
          {{
            readiness.isReady
              ? localeStore.t('guardian.calStatusReady')
              : localeStore.t('guardian.calStatusAligning')
          }}
        </span>
        <span class="font-mono-tabular opacity-75">· {{ readiness.passedCount }}/3</span>
      </div>
    </div>

    <!-- Live Mirrored Camera Viewport with Ergonomic Eye & Shoulder Wireframe Guide -->
    <div class="relative aspect-[16/8.6] max-h-[340px] w-full bg-[#0F1B20] overflow-hidden">
      <video
        v-if="isCameraVideoLive"
        ref="calVideoRef"
        autoplay
        muted
        playsinline
        class="absolute inset-0 w-full h-full object-cover -scale-x-100"
      />

      <div
        v-if="!isCameraVideoLive"
        class="absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(16,185,129,0.14),transparent_68%)]"
        aria-hidden="true"
      />

      <!-- Ergonomic Wireframe Guide + Live Tracked Posture Overlay -->
      <svg
        data-testid="guardian-calibration-wireframe"
        viewBox="0 0 100 56.25"
        preserveAspectRatio="xMidYMid meet"
        class="absolute inset-0 w-full h-full pointer-events-none"
        role="img"
        :aria-label="localeStore.t('guardian.calTitle')"
      >
        <!-- Outer Corner Framing Brackets -->
        <path
          d="M 10 12 L 10 7 L 15 7 M 85 7 L 90 7 L 90 12 M 10 45 L 10 50 L 15 50 M 85 50 L 90 50 L 90 45"
          fill="none"
          :stroke="readiness.isReady ? '#34D399' : '#F59E0B'"
          stroke-width="0.65"
          stroke-opacity="0.82"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        <!-- Center Vertical Plumb Axis -->
        <line
          x1="50"
          y1="6.5"
          x2="50"
          y2="51.5"
          stroke="rgba(148, 163, 184, 0.28)"
          stroke-width="0.35"
          stroke-dasharray="1.3 1.3"
        />

        <!-- Wireframe Zone 1: Eye-Level Band & Dual Eye Reticles -->
        <g data-testid="guardian-wireframe-eyes">
          <rect
            x="16"
            y="12.5"
            width="68"
            height="11.5"
            rx="2"
            :fill="readiness.checks.eyesAligned ? 'rgba(16, 185, 129, 0.08)' : 'rgba(245, 158, 11, 0.09)'"
            :stroke="eyeWireColor"
            stroke-opacity="0.6"
            stroke-width="0.4"
            stroke-dasharray="2 1.5"
          />
          <line
            x1="16"
            y1="18.6"
            x2="84"
            y2="18.6"
            :stroke="eyeWireColor"
            stroke-opacity="0.45"
            stroke-width="0.32"
            stroke-dasharray="1.2 1.4"
          />
          <!-- Target Left & Right Eye Reticles -->
          <circle
            cx="45.8"
            cy="18.6"
            r="2.1"
            fill="none"
            :stroke="eyeWireColor"
            stroke-width="0.45"
            stroke-opacity="0.85"
          />
          <circle
            cx="54.2"
            cy="18.6"
            r="2.1"
            fill="none"
            :stroke="eyeWireColor"
            stroke-width="0.45"
            stroke-opacity="0.85"
          />
          <!-- Dashed Ergonomic Head Oval Wireframe -->
          <ellipse
            cx="50"
            cy="19.5"
            rx="7.6"
            ry="9.2"
            fill="none"
            :stroke="eyeWireColor"
            stroke-width="0.45"
            stroke-opacity="0.58"
            stroke-dasharray="1.8 1.5"
          />
          <text
            x="17.8"
            y="15.3"
            :fill="eyeWireColor"
            font-size="2.1"
            font-weight="600"
            letter-spacing="0.22"
            opacity="0.9"
          >
            {{ localeStore.t('guardian.calEyeLineLabel') }}
          </text>
        </g>

        <!-- Wireframe Zone 2: Shoulder Saddle Arch & Target Nodes -->
        <g data-testid="guardian-wireframe-shoulders">
          <path
            d="M 27 52 Q 29 35 35 32.5 L 65 32.5 Q 71 35 73 52"
            fill="none"
            :stroke="shoulderWireColor"
            stroke-width="0.55"
            stroke-opacity="0.72"
            stroke-dasharray="2.2 1.5"
            stroke-linecap="round"
          />
          <line
            x1="18"
            y1="32.5"
            x2="82"
            y2="32.5"
            :stroke="shoulderWireColor"
            stroke-width="0.35"
            stroke-opacity="0.45"
            stroke-dasharray="1.4 1.4"
          />
          <circle
            cx="35"
            cy="32.5"
            r="2.8"
            fill="none"
            :stroke="shoulderWireColor"
            stroke-width="0.5"
            stroke-opacity="0.82"
          />
          <circle
            cx="65"
            cy="32.5"
            r="2.8"
            fill="none"
            :stroke="shoulderWireColor"
            stroke-width="0.5"
            stroke-opacity="0.82"
          />
          <text
            x="17.8"
            y="31.2"
            :fill="shoulderWireColor"
            font-size="2.1"
            font-weight="600"
            letter-spacing="0.22"
            opacity="0.9"
          >
            {{ localeStore.t('guardian.calShoulderLineLabel') }}
          </text>
        </g>

        <!-- Simulated Silhouette Fill when Camera Video is Inactive -->
        <g v-if="!isCameraVideoLive && liveGeo.hasPose">
          <circle
            :cx="liveGeo.noseX"
            :cy="liveGeo.noseY"
            r="5.6"
            fill="rgba(148, 163, 184, 0.14)"
            :stroke="liveStrokeColor"
            stroke-width="0.5"
            stroke-opacity="0.62"
          />
          <path
            :d="`M ${liveGeo.lsX - 4} 55 Q ${liveGeo.lsX - 2.5} ${liveGeo.lsY + 1} ${liveGeo.lsX} ${liveGeo.lsY} L ${liveGeo.rsX} ${liveGeo.rsY} Q ${liveGeo.rsX + 2.5} ${liveGeo.rsY + 1} ${liveGeo.rsX + 4} 55`"
            fill="rgba(148, 163, 184, 0.11)"
            :stroke="liveStrokeColor"
            stroke-width="0.45"
            stroke-opacity="0.45"
          />
        </g>

        <!-- Live Tracked User Eye Line, Spine & Shoulders -->
        <g v-if="liveGeo.hasPose">
          <line
            :x1="liveGeo.leftEyeX"
            :y1="liveGeo.eyeY"
            :x2="liveGeo.rightEyeX"
            :y2="liveGeo.eyeY"
            :stroke="eyeWireColor"
            stroke-width="0.75"
            stroke-linecap="round"
          />
          <circle :cx="liveGeo.leftEyeX" :cy="liveGeo.eyeY" r="1.15" :fill="eyeWireColor" />
          <circle :cx="liveGeo.rightEyeX" :cy="liveGeo.eyeY" r="1.15" :fill="eyeWireColor" />

          <line
            :x1="liveGeo.midX"
            :y1="liveGeo.midY"
            :x2="liveGeo.noseX"
            :y2="liveGeo.noseY"
            :stroke="liveStrokeColor"
            stroke-width="0.75"
            stroke-opacity="0.82"
            stroke-linecap="round"
          />
          <line
            :x1="liveGeo.lsX"
            :y1="liveGeo.lsY"
            :x2="liveGeo.rsX"
            :y2="liveGeo.rsY"
            :stroke="shoulderWireColor"
            stroke-width="1.25"
            stroke-linecap="round"
          />
          <circle
            :cx="liveGeo.lsX"
            :cy="liveGeo.lsY"
            r="2.0"
            :fill="shoulderWireColor"
            stroke="#0F1B20"
            stroke-width="0.5"
          />
          <circle
            :cx="liveGeo.rsX"
            :cy="liveGeo.rsY"
            r="2.0"
            :fill="shoulderWireColor"
            stroke="#0F1B20"
            stroke-width="0.5"
          />
        </g>
      </svg>

      <!-- Subtle Top-Left Camera Mode & Framing HUD -->
      <div class="absolute top-2 left-3 right-3 flex items-center justify-between gap-2 text-[11px] text-slate-200 pointer-events-none">
        <span class="px-2 py-0.5 rounded bg-slate-950/75 border border-white/10 font-medium">
          {{
            guardianStore.mode === 'camera'
              ? localeStore.t('guardian.previewCameraLabel')
              : localeStore.t('guardian.previewSimLabel')
          }}
        </span>
        <span
          :class="[
            'px-2 py-0.5 rounded border font-mono-tabular text-[10px] font-medium',
            readiness.cameraFraming.tone === 'emerald'
              ? 'bg-emerald-950/80 border-emerald-400/45 text-emerald-200'
              : 'bg-amber-950/85 border-amber-400/50 text-amber-200',
          ]"
        >
          {{ localeStore.t(readiness.cameraFraming.labelKey) }} ·
          {{ localeStore.t('guardian.hudTilt', { deg: readiness.shoulderTiltDeg }) }}
        </span>
      </div>
    </div>

    <!-- Docked Actionable Guidance Prompt -->
    <div
      data-testid="guardian-cal-prompt"
      :class="[
        'px-4 py-2.5 border-t text-xs leading-snug flex items-center gap-2 transition-colors',
        readiness.isReady
          ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
          : 'bg-amber-950/90 border-amber-500/45 text-amber-100',
      ]"
    >
      <CheckCircle2 v-if="readiness.isReady" class="w-4 h-4 text-emerald-300 shrink-0" />
      <AlertCircle v-else class="w-4 h-4 text-amber-300 shrink-0" />
      <span class="min-w-0 flex-1">
        {{ guardianStore.framingWarning || localeStore.t(readiness.promptKey) }}
      </span>
    </div>

    <!-- 3 Real-Time Posture Alignment Checkpoints -->
    <div class="p-3.5 space-y-3">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div
          v-for="cp in checkpoints"
          :key="cp.id"
          :data-testid="`guardian-cal-check-${cp.id}`"
          :data-passed="cp.ok ? 'true' : 'false'"
          :class="[
            'rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors',
            cp.ok
              ? 'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-500/45 text-[var(--df-text)]'
              : 'bg-[var(--df-surface)] border-[var(--df-border)] text-[var(--df-text-secondary)]',
          ]"
        >
          <span class="inline-flex items-center gap-1.5 font-medium min-w-0">
            <CheckCircle2
              v-if="cp.ok"
              class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
            />
            <span
              v-else
              class="w-2.5 h-2.5 rounded-full bg-amber-500/80 shrink-0"
              aria-hidden="true"
            />
            <span class="truncate">{{ cp.label }}</span>
          </span>
          <span class="text-[11px] font-mono-tabular shrink-0 text-[var(--df-text-muted)]">
            {{ cp.meta }}
          </span>
        </div>
      </div>

      <!-- Interactive Camera-Angle Presets (Zero-Webcam Mode) -->
      <div
        v-if="guardianStore.mode === 'simulated'"
        class="rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)] p-3 space-y-2"
      >
        <div class="text-[11px] font-medium text-[var(--df-text-secondary)]">
          {{ localeStore.t('guardian.calSimPresetsLabel') }}
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="preset in simPresets"
            :key="preset.id"
            type="button"
            :data-testid="`guardian-cal-preset-${preset.id}`"
            :aria-pressed="guardianStore.simCalibrationPreset === preset.id"
            :class="[
              'px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
              guardianStore.simCalibrationPreset === preset.id
                ? preset.id === 'optimal'
                  ? 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-800 dark:text-emerald-200 border-emerald-500'
                  : 'bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-200 border-amber-500'
                : 'bg-transparent text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
            ]"
            @click="guardianStore.setSimCalibrationPreset(preset.id)"
          >
            {{ preset.label }}
          </button>
        </div>
      </div>

      <!-- Calibration Gate Action Bar -->
      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <Button
          variant="ghost"
          size="sm"
          data-testid="guardian-cal-cancel-btn"
          @click="guardianStore.cancelCalibrationOverlay()"
        >
          <X class="w-3.5 h-3.5" />
          <span>{{ localeStore.t('guardian.calCancelBtn') }}</span>
        </Button>

        <Button
          variant="primary"
          size="md"
          data-testid="guardian-confirm-start-btn"
          :disabled="!readiness.isReady"
          @click="handleConfirmStart"
        >
          <Play v-if="readiness.isReady" class="w-3.5 h-3.5 fill-current" />
          <Lock v-else class="w-3.5 h-3.5" />
          <span>
            {{
              readiness.isReady
                ? localeStore.t('guardian.calConfirmStartBtn')
                : localeStore.t('guardian.calWaitingBtn')
            }}
          </span>
        </Button>
      </div>
    </div>
  </section>
</template>
