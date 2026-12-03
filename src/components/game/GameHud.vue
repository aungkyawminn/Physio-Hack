<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  Volume2,
  VolumeX,
  Pause,
  Camera,
  Keyboard,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Gamepad2,
  Feather,
  Check,
  BookOpen,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import Progress from '../ui/Progress.vue';
import { useGameStore } from '../../stores/gameStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';

const emit = defineEmits([
  'pause',
  'toggle-mode',
  'sim-down',
  'sim-up',
  'complete-standing',
  'dismiss-standing',
  'finish-early',
  'prev-stage',
  'next-stage',
  'open-game-room',
  'open-evidence',
  'eye-checkpoint',
]);

const gameStore = useGameStore();
const localeStore = useLocaleStore();

const recentHpHeal = ref(0);
let healPulseTimer = null;

watch(
  () => gameStore.lastHpHealSeq,
  (seq) => {
    if (!seq || gameStore.lastHpHealDelta <= 0) return;
    recentHpHeal.value = gameStore.lastHpHealDelta;
    if (healPulseTimer) clearTimeout(healPulseTimer);
    healPulseTimer = setTimeout(() => {
      recentHpHeal.value = 0;
      healPulseTimer = null;
    }, 1600);
  }
);

onUnmounted(() => {
  if (healPulseTimer) {
    clearTimeout(healPulseTimer);
    healPulseTimer = null;
  }
});

const liveHpTone = computed(() => {
  if (gameStore.liveHeroHp >= 75) return 'emerald';
  if (gameStore.liveHeroHp >= 45) return 'amber';
  return 'rose';
});

const liveHpBarClass = computed(() => {
  if (liveHpTone.value === 'emerald') return 'bg-gradient-to-r from-emerald-600 to-emerald-400 dark:from-emerald-500 dark:to-emerald-300';
  if (liveHpTone.value === 'amber') return 'bg-gradient-to-r from-amber-600 to-amber-400 dark:from-amber-500 dark:to-amber-300';
  return 'bg-gradient-to-r from-rose-600 to-rose-400 dark:from-rose-500 dark:to-rose-400';
});

const liveHpTextClass = computed(() => {
  if (liveHpTone.value === 'emerald') return 'text-emerald-700 dark:text-emerald-300';
  if (liveHpTone.value === 'amber') return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-700 dark:text-rose-300';
});

const isHandStage = computed(
  () => gameStore.activeStageId === 'finger-bloom' || gameStore.activeStageId === 'wrist-tendon-glide'
);

const isEyeStage = computed(
  () => gameStore.isEyeStage || String(gameStore.activeStageId || '').startsWith('eye-')
);

const formattedTimer = computed(() => {
  const sec = Math.max(0, Math.floor(gameStore.remainingSessionSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
});

const localizedStageTitle = computed(() =>
  localeStore.t(`exercise.${gameStore.activeStageId}.title`)
);

const localizedStageHint = computed(() =>
  localeStore.t(`exercise.${gameStore.activeStageId}.hint`)
);

const phaseSubCue = computed(() => {
  if (gameStore.activeStageId === 'shrug-drop') {
    if (gameStore.shrugPhase === 'holding') return localeStore.t('exercise.shrug-drop.holding');
    if (gameStore.shrugPhase === 'releasing') return localeStore.t('exercise.shrug-drop.releasing');
    if (gameStore.shrugPhase === 'charging') return localeStore.t('exercise.shrug-drop.charging');
    return localeStore.t('exercise.shrug-drop.cue');
  }
  if (gameStore.activeStageId === 'finger-bloom') {
    if (gameStore.handPhase === 'holding') return localeStore.t('exercise.finger-bloom.holding');
    if (gameStore.handPhase === 'blooming') return localeStore.t('exercise.finger-bloom.blooming');
    if (gameStore.handPhase === 'clenching') return localeStore.t('exercise.finger-bloom.clenching');
    return localeStore.t('exercise.finger-bloom.cue');
  }
  if (gameStore.activeStageId === 'wrist-tendon-glide') {
    return gameStore.wristTargetSide < 0
      ? localeStore.t('exercise.wrist-tendon-glide.waveLeft')
      : localeStore.t('exercise.wrist-tendon-glide.waveRight');
  }
  if (gameStore.activeStageId === 'eye-slow-blink') {
    if (gameStore.eyePhase === 'closing') return localeStore.t('exercise.eye-slow-blink.closing');
    if (gameStore.eyePhase === 'opening') return localeStore.t('exercise.eye-slow-blink.opening');
    return localeStore.t('exercise.eye-slow-blink.cue');
  }
  if (gameStore.activeStageId === 'eye-smooth-pursuit') {
    if (gameStore.eyePhase === 'edge-pause') return localeStore.t('exercise.eye-smooth-pursuit.edgePause');
    return localeStore.t('exercise.eye-smooth-pursuit.cue');
  }
  if (gameStore.activeStageId === 'eye-near-far') {
    if (gameStore.eyePhase === 'near') return localeStore.t('exercise.eye-near-far.near');
    if (gameStore.eyePhase === 'far') return localeStore.t('exercise.eye-near-far.far');
    return localeStore.t('exercise.eye-near-far.cue');
  }
  if (gameStore.activeStageId === 'eye-horizon-rest') {
    return localeStore.t('exercise.eye-horizon-rest.cue');
  }
  return localeStore.t(`exercise.${gameStore.activeStageId}.cue`);
});

const simControls = computed(() => {
  if (isHandStage.value) {
    return [
      { id: 'handFist', label: localeStore.t('sim.handFist'), key: 'F' },
      { id: 'handFan', label: localeStore.t('sim.handFan'), key: 'G' },
      { id: 'rotLeft', label: localeStore.t('sim.wristLeft'), key: 'A' },
      { id: 'rotRight', label: localeStore.t('sim.wristRight'), key: 'D' },
      { id: 'breathInhale', label: localeStore.t('sim.breathInhale'), key: 'Space' },
    ];
  }
  return [
    { id: 'shrugUp', label: localeStore.t('sim.shrugUp'), key: 'W' },
    { id: 'shrugDrop', label: localeStore.t('sim.shrugDrop'), key: 'S' },
    { id: 'chestOpen', label: localeStore.t('sim.chestOpen'), key: 'E' },
    { id: 'chinTuck', label: localeStore.t('sim.chinTuck'), key: 'C' },
    { id: 'rotLeft', label: localeStore.t('sim.rotLeft'), key: 'A' },
    { id: 'rotRight', label: localeStore.t('sim.rotRight'), key: 'D' },
    { id: 'breathInhale', label: localeStore.t('sim.breathInhale'), key: 'Space' },
  ];
});

function blurClick(e, callback) {
  e?.currentTarget?.blur?.();
  callback();
}
</script>

<template>
  <div
    class="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6 select-none"
    aria-label="Active Physiotherapy Game HUD"
  >
    <!-- Top Perimeter Clusters -->
    <div class="flex items-start justify-between gap-4">
      <!-- Top-Left: Active Exercise Cue & Hold/Breath Readout -->
      <div class="max-w-md rounded-2xl bg-white/92 dark:bg-[#0D161A]/88 border border-[var(--df-border)] px-4 py-3.5 shadow-lg">
        <!-- Stage Counter & Exercise Switcher -->
        <div class="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--df-border)]">
          <div class="flex items-center gap-2 text-[11px] font-mono-tabular text-[var(--df-text-muted)]">
            <span class="text-[var(--df-accent)] font-semibold">
              {{ localeStore.t('hud.stageCounter', { current: gameStore.activeStageIndex + 1, total: gameStore.totalStages }) }}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {{ localeStore.t('hud.repsCounter', { done: gameStore.stageRepsDone, target: gameStore.stageTargetReps }) }}
            </span>
          </div>

          <div class="pointer-events-auto flex items-center gap-1">
            <button
              type="button"
              tabindex="-1"
              :aria-label="localeStore.t('hud.prevStage')"
              class="h-6 px-1.5 rounded-md bg-[var(--df-surface-soft)] hover:bg-[var(--df-surface-elevated)] border border-[var(--df-border)] text-[11px] text-[var(--df-text-secondary)] hover:text-[var(--df-text)] inline-flex items-center cursor-pointer transition-colors"
              @click="(e) => blurClick(e, () => emit('prev-stage'))"
            >
              <ChevronLeft class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              tabindex="-1"
              class="h-6 px-2 rounded-md bg-[var(--df-surface-soft)] hover:bg-[var(--df-surface-elevated)] border border-[var(--df-border)] text-[11px] font-medium text-[var(--df-text)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
              @click="(e) => blurClick(e, () => emit('next-stage'))"
            >
              <span>{{ localeStore.t('hud.nextStage') }}</span>
              <ChevronRight class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div class="flex items-center justify-between gap-3 mb-1">
          <h2 class="font-display text-base font-semibold text-[var(--df-text)] leading-snug">
            {{ localizedStageTitle }}
          </h2>
          <span
            :class="[
              'text-xs font-medium tabular-nums shrink-0',
              gameStore.isAligned ? 'text-emerald-700 dark:text-emerald-300' : 'text-[var(--df-text-muted)]',
            ]"
          >
            {{ gameStore.isAligned ? localeStore.t('hud.aligned') : localeStore.t('hud.guide') }}
          </span>
        </div>

        <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed mb-3">
          {{ phaseSubCue }}
        </p>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <div class="flex items-center justify-between text-[11px] text-[var(--df-text-muted)] mb-1">
              <span>{{ localeStore.t('hud.holdRelease') }}</span>
              <span class="font-mono-tabular text-[var(--df-text)]">{{ Math.round(gameStore.holdMeter * 100) }}%</span>
            </div>
            <Progress
              :value="Math.round(gameStore.holdMeter * 100)"
              :tone="gameStore.shrugPhase === 'charging' || gameStore.handPhase === 'clenching' ? 'warm' : 'accent'"
              :label="localeStore.t('hud.holdRelease')"
              instant
            />
          </div>

          <div>
            <div class="flex items-center justify-between text-[11px] text-[var(--df-text-muted)] mb-1">
              <span>{{ gameStore.breathPhase === 'inhale' ? localeStore.t('hud.inhale4s') : localeStore.t('hud.exhale6s') }}</span>
              <span class="font-mono-tabular text-[var(--df-text)]">{{ Number(gameStore.breathRemainingSec || 0).toFixed(1) }}s</span>
            </div>
            <Progress
              :value="gameStore.breathPhase === 'inhale' ? ((4 - gameStore.breathRemainingSec) / 4) * 100 : ((6 - gameStore.breathRemainingSec) / 6) * 100"
              :tone="gameStore.breathPhase === 'inhale' ? 'warm' : 'accent'"
              label="Breath pacing rhythm"
              instant
            />
          </div>
        </div>

        <div class="pointer-events-auto mt-2.5 pt-2 border-t border-[var(--df-border)]/75 flex items-center justify-between gap-2">
          <button
            type="button"
            tabindex="-1"
            data-testid="hud-why-works-btn"
            class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
            @click="(e) => blurClick(e, () => emit('open-evidence'))"
          >
            <BookOpen class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('evidence.whyThisWorks') }}</span>
          </button>
        </div>
      </div>

      <!-- Top-Right: Live Hero HP Bar + Tabular Telemetry + Utility Buttons -->
      <div class="flex flex-col items-end gap-2.5">
        <div class="rounded-2xl bg-white/92 dark:bg-[#0D161A]/88 border border-[var(--df-border)] px-4 py-2.5 shadow-lg space-y-2.5">
          <!-- Live Segmented Hero HP Bar -->
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-3 text-[11px] tabular-nums">
              <span class="inline-flex items-center gap-1.5 font-medium text-[var(--df-text)]">
                <HeartPulse :class="['w-3.5 h-3.5 shrink-0', liveHpTextClass]" />
                <span>{{ localeStore.t('hero.hpLabel') }}</span>
                <span :class="['font-mono-tabular font-semibold', liveHpTextClass]">
                  {{ gameStore.liveHeroHp }}/100
                </span>
              </span>
              <span
                v-if="recentHpHeal > 0"
                class="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-300"
              >
                {{ localeStore.t('hero.energyGainShort', { amount: recentHpHeal }) }}
              </span>
            </div>
            <div
              role="progressbar"
              :aria-label="localeStore.t('hero.hpLabel')"
              :aria-valuenow="gameStore.liveHeroHp"
              aria-valuemin="0"
              aria-valuemax="100"
              class="relative h-2 w-full rounded-full bg-slate-200 dark:bg-[#15242B] border border-[var(--df-border)] overflow-hidden"
            >
              <div
                :class="['h-full rounded-full transition-all duration-300 ease-out', liveHpBarClass]"
                :style="{ width: `${gameStore.liveHeroHp}%` }"
              />
              <div class="pointer-events-none absolute inset-0 grid grid-cols-4">
                <span class="border-r border-white/75 dark:border-[#0D161A]/80" />
                <span class="border-r border-white/75 dark:border-[#0D161A]/80" />
                <span class="border-r border-white/75 dark:border-[#0D161A]/80" />
                <span />
              </div>
            </div>
          </div>

          <!-- Session Telemetry Strip -->
          <div class="flex items-center gap-4 pt-2 border-t border-[var(--df-border)]">
            <div class="text-right">
              <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.time') }}</div>
              <div class="font-mono-tabular text-xl font-semibold text-[var(--df-text)] leading-tight">
                {{ formattedTimer }}
              </div>
            </div>

            <div class="h-7 w-px bg-[var(--df-border)]" aria-hidden="true" />

            <div class="text-right">
              <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.score') }}</div>
              <div class="font-mono-tabular text-xl font-semibold text-[var(--df-accent)] leading-tight">
                {{ gameStore.score }}
              </div>
            </div>

            <div class="hidden sm:block h-7 w-px bg-[var(--df-border)]" aria-hidden="true" />

            <template v-if="isEyeStage">
              <div class="hidden sm:block text-right">
                <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('eye.blinksLabel') }}</div>
                <div class="font-mono-tabular text-sm font-medium text-[var(--df-text)] leading-tight">
                  {{ gameStore.eyeCompleteBlinks }}
                </div>
              </div>

              <div class="hidden md:block text-right">
                <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('eye.headStillnessLabel') }}</div>
                <div class="font-mono-tabular text-sm font-medium text-[var(--df-text)] leading-tight">
                  {{ gameStore.eyeHeadStillnessPct }}%
                </div>
              </div>
            </template>

            <template v-else>
              <div class="hidden sm:block text-right">
                <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.estBurn') }}</div>
                <div class="font-mono-tabular text-sm font-medium text-[var(--df-text)] leading-tight">
                  {{ Number(gameStore.liveEstimatedKcal || 0).toFixed(1) }} kcal
                </div>
              </div>

              <div class="hidden md:block text-right">
                <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.symmetry') }}</div>
                <div class="font-mono-tabular text-sm font-medium text-[var(--df-text)] leading-tight">
                  {{ gameStore.liveSymmetryPct }}%
                </div>
              </div>
            </template>
          </div>
        </div>

        <!-- Compact Utility Buttons -->
        <div class="pointer-events-auto flex items-center gap-2">
          <button
            v-if="isEyeStage"
            type="button"
            tabindex="-1"
            data-testid="hud-gentle-pace-btn"
            :aria-pressed="gameStore.eyeGentlePace"
            :class="[
              'h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors shadow-sm',
              gameStore.eyeGentlePace
                ? 'bg-emerald-50/95 dark:bg-emerald-950/80 border-emerald-500/45 text-emerald-800 dark:text-emerald-200'
                : 'bg-white/92 dark:bg-[#0D161A]/88 border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#192830]',
            ]"
            @click="(e) => blurClick(e, () => gameStore.toggleEyeGentlePace())"
          >
            <Feather class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
            <span>{{ localeStore.t('eye.gentlePace') }}</span>
          </button>

          <button
            v-if="isHandStage"
            type="button"
            tabindex="-1"
            data-testid="hud-open-gameroom-btn"
            class="h-10 px-3 rounded-xl bg-emerald-50/95 dark:bg-emerald-950/75 border border-emerald-500/40 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
            @click="(e) => blurClick(e, () => emit('open-game-room'))"
          >
            <Gamepad2 class="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
          </button>

          <button
            type="button"
            tabindex="-1"
            :aria-label="gameStore.inputMode === 'camera' ? localeStore.t('calib.switchSim') : localeStore.t('calib.tryWebcam')"
            class="h-10 px-3 rounded-xl bg-white/92 dark:bg-[#0D161A]/88 border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#192830] inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm"
            @click="(e) => blurClick(e, () => emit('toggle-mode'))"
          >
            <component :is="gameStore.inputMode === 'camera' ? Camera : Keyboard" class="w-4 h-4 text-[var(--df-accent)]" />
            <span>
              {{
                gameStore.inputMode === 'camera'
                  ? localeStore.t('hud.webcam')
                  : (isEyeStage ? localeStore.t('eye.guidedModeShort') : localeStore.t('hud.simMode'))
              }}
            </span>
          </button>

          <button
            type="button"
            tabindex="-1"
            :aria-label="gameStore.muted ? 'Unmute audio (M)' : 'Mute audio (M)'"
            class="h-10 w-10 rounded-xl bg-white/92 dark:bg-[#0D161A]/88 border border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#192830] inline-flex items-center justify-center cursor-pointer transition-colors shadow-sm"
            @click="(e) => blurClick(e, () => gameStore.toggleMute())"
          >
            <VolumeX v-if="gameStore.muted" class="w-4 h-4 text-rose-600 dark:text-rose-300" />
            <Volume2 v-else class="w-4 h-4 text-[var(--df-accent)]" />
          </button>

          <button
            type="button"
            tabindex="-1"
            aria-label="Pause session (P or Escape)"
            class="h-10 w-10 rounded-xl bg-white/92 dark:bg-[#0D161A]/88 border border-[var(--df-border)] text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#192830] inline-flex items-center justify-center cursor-pointer transition-colors shadow-sm"
            @click="(e) => blurClick(e, () => emit('pause'))"
          >
            <Pause class="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>

    <!-- Non-blocking Jerkiness / Framing Guidance Banner -->
    <div
      v-if="gameStore.warningBanner"
      role="status"
      aria-live="polite"
      class="mx-auto rounded-xl bg-rose-50/95 dark:bg-[#27171B]/92 border border-rose-500/35 px-4 py-2 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2 shadow-lg"
    >
      <AlertCircle class="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0" />
      <span>{{ gameStore.warningBanner }}</span>
    </div>

    <!-- Optional Standing Glute/Hip Reset Bonus Card -->
    <div
      v-if="gameStore.standingPromptOpen"
      class="pointer-events-auto mx-auto max-w-md rounded-2xl bg-[var(--df-surface)] border border-[var(--df-accent)]/40 p-4 shadow-2xl"
    >
      <div class="flex items-start gap-3">
        <Sparkles class="w-5 h-5 text-[var(--df-accent)] shrink-0 mt-0.5" />
        <div class="flex-1">
          <h3 class="font-display text-sm font-semibold text-[var(--df-text)]">
            {{ localeStore.t('hud.standingTitle') }}
          </h3>
          <p class="mt-1 text-xs text-[var(--df-text-muted)]">
            {{ localeStore.t('hud.standingDesc') }}
          </p>
          <div class="mt-3 flex items-center gap-2">
            <Button variant="primary" size="sm" @click="emit('complete-standing')">
              <CheckCircle2 class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('hud.standingConfirm') }}</span>
            </Button>
            <Button variant="ghost" size="sm" @click="emit('dismiss-standing')">
              {{ localeStore.t('hud.standingSkip') }}
            </Button>
          </div>
        </div>
      </div>
    </div>

    <!-- Bottom Interactive Controls (Calm Eye Checkpoint Bar OR Simulated Mode Controls) -->
    <div class="flex flex-col items-center gap-2">
      <div
        v-if="isEyeStage"
        class="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl bg-[#0D161A]/90 border border-[#243842] px-3.5 py-2 shadow-xl"
      >
        <button
          type="button"
          tabindex="-1"
          data-testid="eye-checkpoint-btn"
          class="h-10 px-3.5 rounded-lg bg-[#162730] hover:bg-[#1F3541] border border-[#2F4A57] text-xs font-medium text-[#E5F0EC] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          @click="(e) => blurClick(e, () => emit('eye-checkpoint'))"
        >
          <Check class="w-3.5 h-3.5 text-emerald-400" />
          <span>{{ localeStore.t('eye.confirmStep') }}</span>
          <span class="font-mono-tabular text-[10px] opacity-75">[Space]</span>
        </button>

        <button
          type="button"
          tabindex="-1"
          data-testid="eye-finish-btn"
          class="h-10 px-3.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-semibold text-emerald-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          @click="(e) => blurClick(e, () => emit('finish-early'))"
        >
          {{ localeStore.t('hud.finishSave') }}
        </button>
      </div>

      <div
        v-else-if="gameStore.inputMode === 'simulated'"
        class="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-white/94 dark:bg-[#0D161A]/90 border border-[var(--df-border)] px-3 py-2 shadow-xl"
      >
        <button
          v-for="ctrl in simControls"
          :key="ctrl.id"
          type="button"
          tabindex="-1"
          class="h-10 px-3 rounded-lg bg-[var(--df-surface-soft)] dark:bg-[#1A2830] hover:bg-[var(--df-surface-elevated)] dark:hover:bg-[#233640] active:bg-[var(--df-accent)] active:text-[var(--df-accent-fg)] border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors select-none"
          @pointerdown.prevent="emit('sim-down', ctrl.id)"
          @pointerup="emit('sim-up', ctrl.id)"
          @pointerleave="emit('sim-up', ctrl.id)"
          @pointercancel="emit('sim-up', ctrl.id)"
        >
          <span>{{ ctrl.label }}</span>
          <span class="font-mono-tabular text-[10px] opacity-70">[{{ ctrl.key }}]</span>
        </button>

        <button
          type="button"
          tabindex="-1"
          class="h-10 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-600/30 dark:border-emerald-400/30 text-xs font-semibold text-emerald-800 dark:text-emerald-200 cursor-pointer transition-colors"
          @click="(e) => blurClick(e, () => emit('finish-early'))"
        >
          {{ localeStore.t('hud.finishSave') }}
        </button>
      </div>

      <div
        v-else
        class="text-xs text-[var(--df-text)] dark:text-[#BFD0CA] hud-text-stroke"
      >
        {{ localeStore.t('hud.smoothHint', { hint: localizedStageHint }) }}
      </div>
    </div>
  </div>
</template>
