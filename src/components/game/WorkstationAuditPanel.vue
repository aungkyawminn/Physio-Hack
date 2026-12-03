<script setup>
import { computed, onBeforeUnmount, ref } from 'vue';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  Monitor,
  Laptop,
  ArrowUpDown,
  Sliders,
  Play,
  RotateCcw,
  BookmarkPlus,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import Progress from '../ui/Progress.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useProWorkspaceStore } from '../../stores/proWorkspaceStore.js';
import { poseTracker } from '../../services/poseTracker.js';
import { buildNeutralBaseline, extractUpperBodyMetrics } from '../../services/physioEngine.js';
import { createSimulatedCalibrationMetrics } from '../../services/postureGuardian.js';
import {
  DESK_PROFILE_PRESETS,
  evaluateWorkstationAuditFrame,
  finalizeWorkstationAudit,
} from '../../services/proWorkspace.js';
import { soundEngine } from '../../services/soundEngine.js';

const emit = defineEmits(['profile-saved']);

const localeStore = useLocaleStore();
const guardianStore = useGuardianStore();
const proWorkspaceStore = useProWorkspaceStore();

const scanning = ref(false);
const scanProgress = ref(0);
const scanMode = ref('simulated'); // 'camera' | 'simulated'
const simPreset = ref('cam-low'); // 'cam-low' | 'tilted' | 'too-close' | 'optimal'
const scanNotice = ref('');
const liveEval = ref(null);
const capturedBaseline = ref(null);
const completedAudit = ref(proWorkspaceStore.latestAudit || null);

// Save-as-Desk-Profile form
const profileName = ref('');
const profilePreset = ref('monitor');
const saveFeedback = ref('');

let scanTimer = null;
let ownedAuditCamera = false;
let hiddenAuditVideo = null;

const presetOptions = computed(() => [
  { id: 'cam-low', label: localeStore.t('audit.presetCamLow') },
  { id: 'tilted', label: localeStore.t('audit.presetTilted') },
  { id: 'too-close', label: localeStore.t('audit.presetTooClose') },
  { id: 'optimal', label: localeStore.t('audit.presetOptimal') },
]);

const deskPresetOptions = computed(() =>
  DESK_PROFILE_PRESETS.map((id) => ({
    id,
    label: localeStore.t(`deskProfiles.preset.${id}`),
  }))
);

const displayedAudit = computed(() => {
  if (scanning.value && liveEval.value) return liveEval.value;
  return completedAudit.value || proWorkspaceStore.latestAudit || null;
});

const axisRows = computed(() => {
  const src = displayedAudit.value;
  if (!src) return [];
  return [
    {
      id: 'eye',
      label: localeStore.t('audit.axisEyeLine'),
      score: src.eyeScore ?? 0,
      max: 25,
    },
    {
      id: 'distance',
      label: localeStore.t('audit.axisDistance'),
      score: src.distanceScore ?? 0,
      max: 25,
    },
    {
      id: 'center',
      label: localeStore.t('audit.axisCentering'),
      score: src.centerScore ?? 0,
      max: 25,
    },
    {
      id: 'balance',
      label: localeStore.t('audit.axisBalance'),
      score: src.balanceScore ?? 0,
      max: 25,
    },
  ];
});

function scoreToneClass(score) {
  if (score >= 85) return 'text-emerald-700 dark:text-emerald-300';
  if (score >= 68) return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-600 dark:text-rose-400';
}

function axisBarClass(score) {
  if (score >= 21) return 'bg-emerald-500 dark:bg-emerald-400';
  if (score >= 15) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-rose-500 dark:bg-rose-400';
}

function presetIcon(id) {
  if (id === 'laptop') return Laptop;
  if (id === 'standing') return ArrowUpDown;
  if (id === 'custom') return Sliders;
  return Monitor;
}

function cleanupScanResources() {
  if (scanTimer) {
    window.clearInterval(scanTimer);
    scanTimer = null;
  }
  if (ownedAuditCamera && hiddenAuditVideo && poseTracker.videoEl === hiddenAuditVideo) {
    poseTracker.stopCamera();
  }
  ownedAuditCamera = false;
  if (hiddenAuditVideo && hiddenAuditVideo.parentNode) {
    hiddenAuditVideo.parentNode.removeChild(hiddenAuditVideo);
    hiddenAuditVideo = null;
  }
}

async function runAuditScan(requestedMode = 'camera') {
  cleanupScanResources();
  scanNotice.value = '';
  saveFeedback.value = '';
  scanning.value = true;
  scanProgress.value = 0;
  scanMode.value = requestedMode;

  let activeMode = requestedMode;
  if (requestedMode === 'camera') {
    if (guardianStore.mode === 'camera' && poseTracker.stream) {
      activeMode = 'camera';
      ownedAuditCamera = false;
    } else {
      hiddenAuditVideo = document.createElement('video');
      hiddenAuditVideo.muted = true;
      hiddenAuditVideo.playsInline = true;
      hiddenAuditVideo.width = 480;
      hiddenAuditVideo.height = 270;
      hiddenAuditVideo.style.display = 'none';
      document.body.appendChild(hiddenAuditVideo);
      const res = await poseTracker.initCamera(hiddenAuditVideo);
      if (res.ok) {
        activeMode = 'camera';
        ownedAuditCamera = true;
      } else {
        activeMode = 'simulated';
        scanNotice.value = localeStore.t('audit.cameraFallbackNotice');
        cleanupScanResources();
      }
    }
  }

  scanMode.value = activeMode;
  const collected = [];
  const totalSteps = 16; // ~3.2s guided ergonomic capture
  let step = 0;
  let phase = 0;

  scanTimer = window.setInterval(async () => {
    step += 1;
    phase += 0.35;
    scanProgress.value = Math.min(100, Math.round((step / totalSteps) * 100));

    let metrics = null;
    let framingWarning = '';
    if (activeMode === 'camera') {
      const frame = poseTracker.sampleLandmarks(performance.now(), 0.2);
      framingWarning = frame?.framingWarning || '';
      if (frame?.landmarks) {
        metrics = extractUpperBodyMetrics(frame.landmarks, {
          mirrored: true,
          aspectRatio: frame.aspectRatio ?? 1,
          isFreshFrame: Boolean(frame.isFreshFrame),
          sampleDtSec: frame.sampleDtSec ?? 0.2,
        });
      }
    } else {
      metrics = createSimulatedCalibrationMetrics(simPreset.value, phase);
    }

    if (metrics) {
      collected.push(metrics);
      liveEval.value = evaluateWorkstationAuditFrame(metrics, { framingWarning });
    }

    if (step >= totalSteps) {
      cleanupScanResources();
      scanning.value = false;
      const result = finalizeWorkstationAudit(collected);
      completedAudit.value = result;
      capturedBaseline.value = buildNeutralBaseline(collected);
      await proWorkspaceStore.saveAuditResult(result);
      soundEngine.playRepComplete(1);
    }
  }, 200);
}

async function handleSaveAsDeskProfile() {
  const label =
    profileName.value.trim() ||
    localeStore.t(`deskProfiles.preset.${profilePreset.value}`);
  const baselineToSave = capturedBaseline.value || guardianStore.baseline;
  const res = await proWorkspaceStore.saveDeskProfile({
    name: label,
    preset: profilePreset.value,
    baseline: baselineToSave,
    lastAuditScore: displayedAudit.value?.score ?? null,
  });

  if (!res.ok) {
    saveFeedback.value = localeStore.t('deskProfiles.maxReached');
    return;
  }

  guardianStore.applyDeskProfile(res.profile);
  profileName.value = '';
  saveFeedback.value = localeStore.t('deskProfiles.savedConfirm', { name: res.profile.name });
  soundEngine.playStageComplete();
  emit('profile-saved', res.profile);
}

onBeforeUnmount(() => {
  cleanupScanResources();
});
</script>

<template>
  <section
    data-testid="workstation-audit-panel"
    class="space-y-4"
    aria-labelledby="workstation-audit-heading"
  >
    <!-- Guided Scan Header & Launch Controls -->
    <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0 flex-1">
          <h3
            id="workstation-audit-heading"
            class="font-display text-sm font-semibold text-[var(--df-text)]"
          >
            {{ localeStore.t('audit.title') }}
          </h3>
          <p class="mt-0.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('audit.subtitle') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="primary"
            size="sm"
            data-testid="audit-start-camera-btn"
            :disabled="scanning"
            @click="runAuditScan('camera')"
          >
            <Camera class="w-3.5 h-3.5" />
            <span>
              {{
                scanning && scanMode === 'camera'
                  ? localeStore.t('audit.scanningBtn')
                  : localeStore.t('audit.startCameraBtn')
              }}
            </span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            data-testid="audit-start-sim-btn"
            :disabled="scanning"
            @click="runAuditScan('simulated')"
          >
            <Play class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('audit.runPreviewBtn') }}</span>
          </Button>
        </div>
      </div>

      <!-- Simulated Desk Preset Selector (Zero-Webcam Testing) -->
      <div class="pt-2.5 border-t border-[var(--df-border)] flex flex-wrap items-center justify-between gap-2">
        <span class="text-[11px] font-medium text-[var(--df-text-muted)]">
          {{ localeStore.t('audit.simPresetLabel') }}
        </span>
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="opt in presetOptions"
            :key="opt.id"
            type="button"
            :data-testid="`audit-preset-${opt.id}`"
            :aria-pressed="simPreset === opt.id"
            :class="[
              'px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer',
              simPreset === opt.id
                ? 'bg-[var(--df-surface)] text-[var(--df-text)] border-[var(--df-accent)] font-semibold'
                : 'bg-transparent text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
            ]"
            @click="simPreset = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <p
        v-if="scanNotice"
        class="text-xs text-amber-700 dark:text-amber-300"
      >
        {{ scanNotice }}
      </p>

      <div v-if="scanning" class="space-y-1.5">
        <Progress :value="scanProgress" :label="localeStore.t('audit.scanningBtn')" />
      </div>
    </div>

    <!-- Audit Scorecard & 4-Axis Ergonomic Breakdown -->
    <div
      v-if="displayedAudit"
      data-testid="workstation-audit-results"
      class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-4"
    >
      <div class="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--df-border)]">
        <div>
          <div class="text-[11px] font-medium text-[var(--df-text-muted)]">
            {{ localeStore.t('audit.scoreLabel') }}
          </div>
          <div class="mt-0.5 flex items-baseline gap-2 tabular-nums">
            <span
              data-testid="audit-score-value"
              :class="['font-mono-tabular text-3xl font-bold', scoreToneClass(displayedAudit.score)]"
            >
              {{ displayedAudit.score }}
            </span>
            <span class="text-xs text-[var(--df-text-muted)]">/ 100</span>
            <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
            <span :class="['text-xs font-semibold', scoreToneClass(displayedAudit.score)]">
              {{ localeStore.t(`audit.grade.${displayedAudit.grade}`) }}
            </span>
          </div>
        </div>

        <div class="text-right tabular-nums">
          <div class="text-[11px] text-[var(--df-text-muted)]">
            {{ localeStore.t('audit.cameraPitchLabel') }}
          </div>
          <div class="font-mono-tabular text-sm font-semibold text-[var(--df-text)] mt-0.5">
            {{ displayedAudit.pitchDeg > 0 ? `+${displayedAudit.pitchDeg}` : displayedAudit.pitchDeg }}°
          </div>
        </div>
      </div>

      <!-- 4-Axis Breakdown -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div
          v-for="axis in axisRows"
          :key="axis.id"
          class="rounded-lg bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3"
        >
          <div class="flex items-center justify-between text-xs tabular-nums">
            <span class="font-medium text-[var(--df-text)]">{{ axis.label }}</span>
            <span class="font-mono-tabular font-semibold text-[var(--df-text-secondary)]">
              {{ axis.score }}/{{ axis.max }}
            </span>
          </div>
          <div class="mt-2 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#142229] overflow-hidden">
            <div
              :class="['h-full rounded-full transition-[width] duration-200', axisBarClass(axis.score)]"
              :style="{ width: `${Math.round((axis.score / axis.max) * 100)}%` }"
            />
          </div>
        </div>
      </div>

      <!-- Actionable Ergonomic Fixes -->
      <div class="space-y-2">
        <div class="text-xs font-semibold text-[var(--df-text)]">
          {{ localeStore.t('audit.recommendationsHeading') }}
        </div>
        <ul class="space-y-1.5">
          <li
            v-for="rec in displayedAudit.recommendations"
            :key="rec"
            class="flex items-start gap-2 text-xs text-[var(--df-text-secondary)] leading-relaxed"
          >
            <CheckCircle2
              v-if="rec === 'optimal_setup'"
              class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
            />
            <AlertTriangle
              v-else
              class="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5"
            />
            <span>{{ localeStore.t(`audit.rec.${rec}`) }}</span>
          </li>
        </ul>
      </div>

      <!-- Save Calibration as Named Desk Profile -->
      <div class="pt-3 border-t border-[var(--df-border)] space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('deskProfiles.saveFromAuditTitle') }}
          </span>
          <span class="text-[11px] text-[var(--df-text-muted)] tabular-nums">
            {{ proWorkspaceStore.deskProfiles.length }}/5
          </span>
        </div>

        <div class="flex flex-col sm:flex-row gap-2">
          <input
            v-model="profileName"
            type="text"
            maxlength="40"
            data-testid="audit-profile-name-input"
            :placeholder="localeStore.t('deskProfiles.namePlaceholder')"
            class="flex-1 h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface-soft)] text-xs text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
          />
          <div class="flex items-center gap-1">
            <button
              v-for="preset in deskPresetOptions"
              :key="preset.id"
              type="button"
              :aria-pressed="profilePreset === preset.id"
              :title="preset.label"
              :class="[
                'h-9 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors',
                profilePreset === preset.id
                  ? 'bg-[var(--df-surface-soft)] border-[var(--df-accent)] text-[var(--df-text)] font-semibold'
                  : 'border-[var(--df-border)] text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="profilePreset = preset.id"
            >
              <component :is="presetIcon(preset.id)" class="w-3.5 h-3.5 shrink-0" />
              <span class="hidden sm:inline">{{ preset.label }}</span>
            </button>
          </div>
          <Button
            variant="primary"
            size="sm"
            data-testid="audit-save-profile-btn"
            :disabled="!proWorkspaceStore.canAddMoreProfiles"
            @click="handleSaveAsDeskProfile"
          >
            <BookmarkPlus class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('deskProfiles.saveBtn') }}</span>
          </Button>
        </div>

        <p
          v-if="saveFeedback"
          data-testid="audit-save-feedback"
          class="text-xs font-medium text-emerald-700 dark:text-emerald-300"
        >
          {{ saveFeedback }}
        </p>
      </div>
    </div>

    <!-- Empty Pre-Scan Prompt -->
    <div
      v-else
      class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-8 text-center space-y-2.5"
    >
      <Monitor class="w-6 h-6 mx-auto text-[var(--df-accent)]" />
      <div class="text-sm font-semibold text-[var(--df-text)]">
        {{ localeStore.t('audit.emptyTitle') }}
      </div>
      <p class="text-xs text-[var(--df-text-secondary)] max-w-md mx-auto leading-relaxed">
        {{ localeStore.t('audit.emptyDesc') }}
      </p>
      <div class="pt-2">
        <Button variant="outline" size="sm" @click="runAuditScan('simulated')">
          <RotateCcw class="w-3.5 h-3.5" />
          <span>{{ localeStore.t('audit.runPreviewBtn') }}</span>
        </Button>
      </div>
    </div>
  </section>
</template>
