<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  X,
  Wind,
  HeartPulse,
  Sparkles,
  Clock,
  BookOpen,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import {
  POST_DRIVE_ROUTINE_DURATION_SEC,
  POST_DRIVE_MOBILITY_STEPS,
  POST_DRIVE_BONUS_REWARDS,
  getPostDriveRoutineState,
} from '../../services/postDriveRoutine.js';
import { formatCoastalDistance } from '../../services/coastalLeaderboard.js';
import { gameRoomAudio } from '../../services/gameRoomAudio.js';

const props = defineProps({
  offer: {
    type: Object,
    required: true,
  },
  autoStart: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['complete', 'dismiss', 'open-evidence']);

const localeStore = useLocaleStore();

const elapsedSec = ref(props.offer?.completed ? POST_DRIVE_ROUTINE_DURATION_SEC : 0);
const isRunning = ref(false);
const hasRewarded = ref(Boolean(props.offer?.completed));
let tickTimer = null;
let lastTickMs = 0;
let lastNotifiedStepIdx = 0;

const routineState = computed(() => getPostDriveRoutineState(elapsedSec.value));

const formattedCountdown = computed(() => {
  const sec = routineState.value.remainingSec;
  return `0:${String(sec).padStart(2, '0')}`;
});

function stopTimer() {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
  isRunning.value = false;
}

function finishRoutine() {
  elapsedSec.value = POST_DRIVE_ROUTINE_DURATION_SEC;
  stopTimer();
  gameRoomAudio.playRoundComplete?.();
  if (!hasRewarded.value) {
    hasRewarded.value = true;
    emit('complete', { ...POST_DRIVE_BONUS_REWARDS });
  }
}

function startRoutine() {
  if (routineState.value.isComplete) {
    elapsedSec.value = 0;
    lastNotifiedStepIdx = 0;
  }
  if (isRunning.value) return;
  isRunning.value = true;
  lastTickMs = performance.now();
  lastNotifiedStepIdx = routineState.value.activeStepIndex;
  gameRoomAudio.playBlossomChime?.();

  tickTimer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.25, Math.max(0.02, (now - lastTickMs) / 1000));
    lastTickMs = now;
    const nextElapsed = Math.min(POST_DRIVE_ROUTINE_DURATION_SEC, elapsedSec.value + dt);
    elapsedSec.value = nextElapsed;

    const nextState = getPostDriveRoutineState(nextElapsed);
    if (nextState.activeStepIndex > lastNotifiedStepIdx && !nextState.isComplete) {
      lastNotifiedStepIdx = nextState.activeStepIndex;
      gameRoomAudio.playBlossomChime?.();
    }
    if (nextState.isComplete) {
      finishRoutine();
    }
  }, 100);
}

function togglePause() {
  if (isRunning.value) {
    stopTimer();
  } else {
    startRoutine();
  }
}

function resetRoutine() {
  stopTimer();
  elapsedSec.value = 0;
  lastNotifiedStepIdx = 0;
}

watch(
  () => props.autoStart,
  (shouldStart) => {
    if (shouldStart && !routineState.value.isComplete && !isRunning.value) {
      startRoutine();
    }
  }
);

onMounted(() => {
  if (props.autoStart && !routineState.value.isComplete) {
    startRoutine();
  }
});

onUnmounted(() => {
  stopTimer();
});
</script>

<template>
  <section
    data-testid="post-drive-mobility-card"
    :aria-label="localeStore.t('gameroom.postDrive.title')"
    class="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-50/90 via-[var(--df-surface)] to-amber-50/45 dark:from-[#10262B] dark:via-[#111F25] dark:to-[#1E1C18] p-5 shadow-sm space-y-4"
  >
    <!-- Header Row: Clinical Context + Timer / Actions + Dismiss -->
    <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
      <div class="space-y-1 min-w-0">
        <div class="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
          <Wind class="w-3.5 h-3.5 shrink-0" />
          <span>{{ localeStore.t('gameroom.postDrive.eyebrow') }}</span>
        </div>
        <h2 class="font-display text-lg font-bold tracking-tight text-[var(--df-text)]">
          {{ localeStore.t('gameroom.postDrive.title') }}
        </h2>
        <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed max-w-2xl">
          {{
            localeStore.t('gameroom.postDrive.subtitle', {
              dist: formatCoastalDistance(offer.distanceM || 0),
              count: offer.checkpointsPassed || 0,
            })
          }}
        </p>
        <button
          type="button"
          data-testid="post-drive-evidence-btn"
          class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
          @click="emit('open-evidence')"
        >
          <BookOpen class="w-3.5 h-3.5 shrink-0" />
          <span>{{ localeStore.t('evidence.postDriveEvidenceBtn') }}</span>
        </button>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <div
          v-if="!routineState.isComplete"
          data-testid="post-drive-countdown"
          class="h-9 px-3 rounded-lg bg-[var(--df-surface)]/90 border border-[var(--df-border)] inline-flex items-center gap-1.5 font-mono-tabular text-sm font-bold text-[var(--df-text)]"
        >
          <Clock class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <span>{{ formattedCountdown }}</span>
        </div>

        <Button
          v-if="!isRunning && !routineState.isComplete && elapsedSec === 0"
          variant="primary"
          size="sm"
          data-testid="post-drive-start-btn"
          @click="startRoutine"
        >
          <Play class="w-3.5 h-3.5 fill-current" />
          <span>{{ localeStore.t('gameroom.postDrive.startBtn') }}</span>
        </Button>

        <template v-else-if="!routineState.isComplete">
          <Button
            variant="primary"
            size="sm"
            data-testid="post-drive-pause-btn"
            @click="togglePause"
          >
            <Pause v-if="isRunning" class="w-3.5 h-3.5" />
            <Play v-else class="w-3.5 h-3.5 fill-current" />
            <span>
              {{
                isRunning
                  ? localeStore.t('gameroom.postDrive.pauseBtn')
                  : localeStore.t('gameroom.postDrive.resumeBtn')
              }}
            </span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            data-testid="post-drive-complete-early-btn"
            @click="finishRoutine"
          >
            <CheckCircle2 class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('gameroom.postDrive.doneBtn') }}</span>
          </Button>
        </template>

        <template v-else>
          <Button
            variant="secondary"
            size="sm"
            data-testid="post-drive-repeat-btn"
            @click="() => { resetRoutine(); startRoutine(); }"
          >
            <RotateCcw class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('gameroom.postDrive.repeatBtn') }}</span>
          </Button>
        </template>

        <button
          type="button"
          data-testid="post-drive-dismiss-btn"
          :aria-label="localeStore.t('common.close')"
          class="h-8 w-8 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)]/80 text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center justify-center cursor-pointer transition-colors"
          @click="emit('dismiss')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
    </div>

    <!-- Clean Linear 30s Progress Track -->
    <div
      role="progressbar"
      :aria-label="localeStore.t('gameroom.postDrive.title')"
      :aria-valuenow="routineState.progressPct"
      aria-valuemin="0"
      aria-valuemax="100"
      class="h-1.5 w-full rounded-full bg-slate-200/85 dark:bg-[#132229] overflow-hidden"
    >
      <div
        class="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-150 ease-out"
        :style="{ width: `${routineState.progressPct}%` }"
      />
    </div>

    <!-- Completed Banner OR 3-Step Guided Mobility Strip -->
    <div
      v-if="routineState.isComplete"
      data-testid="post-drive-complete-banner"
      class="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs"
    >
      <div class="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-medium">
        <CheckCircle2 class="w-4 h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
        <span>{{ localeStore.t('gameroom.postDrive.completedMsg') }}</span>
      </div>
      <div class="inline-flex items-center gap-2 font-mono-tabular font-semibold">
        <span class="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
          <HeartPulse class="w-3.5 h-3.5" />
          {{ localeStore.t('hero.energyGainShort', { amount: POST_DRIVE_BONUS_REWARDS.hpBonus }) }}
        </span>
        <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
        <span class="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
          <Sparkles class="w-3.5 h-3.5" />
          +{{ POST_DRIVE_BONUS_REWARDS.sparksBonus }} Sparks
        </span>
      </div>
    </div>

    <ol
      v-else
      class="grid grid-cols-1 md:grid-cols-3 gap-2.5 tabular-nums"
    >
      <li
        v-for="(step, idx) in POST_DRIVE_MOBILITY_STEPS"
        :key="step.id"
        :data-testid="`post-drive-step-${idx + 1}`"
        :class="[
          'rounded-xl border px-3.5 py-2.5 transition-colors',
          isRunning && routineState.activeStepIndex === idx
            ? 'border-emerald-500/65 bg-emerald-50/85 dark:bg-emerald-950/35'
            : elapsedSec >= step.endSec
              ? 'border-emerald-500/30 bg-[var(--df-surface)]/75 opacity-80'
              : 'border-[var(--df-border)]/80 bg-[var(--df-surface)]/80',
        ]"
      >
        <div class="flex items-center justify-between gap-2 text-xs">
          <span
            :class="[
              'font-semibold flex items-center gap-1.5',
              isRunning && routineState.activeStepIndex === idx
                ? 'text-emerald-800 dark:text-emerald-200'
                : 'text-[var(--df-text)]',
            ]"
          >
            <CheckCircle2
              v-if="elapsedSec >= step.endSec"
              class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0"
            />
            <span
              v-else
              class="font-mono-tabular text-[11px] text-[var(--df-text-muted)]"
            >
              0{{ idx + 1 }}
            </span>
            <span>{{ localeStore.t(step.titleKey) }}</span>
          </span>
          <span class="font-mono-tabular text-[11px] text-[var(--df-text-muted)] shrink-0">
            {{
              isRunning && routineState.activeStepIndex === idx
                ? `${routineState.stepRemainingSec}s`
                : `${step.durationSec}s`
            }}
          </span>
        </div>
        <p class="mt-1 text-[11px] text-[var(--df-text-secondary)] leading-relaxed">
          {{ localeStore.t(step.cueKey) }}
        </p>
      </li>
    </ol>
  </section>
</template>
