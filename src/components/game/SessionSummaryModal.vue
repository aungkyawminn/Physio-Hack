<script setup>
import { computed, ref, watch } from 'vue';
import {
  RotateCcw,
  Activity,
  Home,
  CheckCircle2,
  Flame,
  HeartPulse,
  Sparkles,
  Award,
  TrendingDown,
  Eye,
  BookOpen,
  MessageSquareHeart,
} from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import Progress from '../ui/Progress.vue';
import { useGameStore } from '../../stores/gameStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useGuardianStore } from '../../stores/guardianStore.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['play-again', 'open-analytics', 'title', 'open-evidence', 'open-feedback']);
const gameStore = useGameStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();
const guardianStore = useGuardianStore();

const beforeStiffness = ref(4);
const afterStiffness = ref(2);
const stiffnessSaved = ref(false);

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      beforeStiffness.value = 4;
      afterStiffness.value = 2;
      stiffnessSaved.value = false;
    }
  }
);

const summary = computed(() => gameStore.lastSummary);
const isEyeSession = computed(
  () => Boolean(summary.value?.isEyeProtocol || summary.value?.protocolId === 'digital-eye-reset')
);

const readinessKey = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'balanced';
  if (userStore.readiness.tone === 'amber') return 'recovering';
  return 'stressed';
});

const durationFormatted = computed(() => {
  const sec = summary.value?.durationSec || 0;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${String(s).padStart(2, '0')}s`;
});

const hpBefore = computed(() =>
  typeof summary.value?.hpBefore === 'number' ? summary.value.hpBefore : userStore.currentHeroHp
);
const hpAfter = computed(() =>
  typeof summary.value?.hpAfter === 'number' ? summary.value.hpAfter : userStore.currentHeroHp
);
const hpHealed = computed(() =>
  typeof summary.value?.hpHealed === 'number'
    ? summary.value.hpHealed
    : Math.max(0, hpAfter.value - hpBefore.value)
);

const tensionDropPct = computed(() =>
  typeof summary.value?.tensionDropPct === 'number' ? summary.value.tensionDropPct : 18
);
const stillnessScore = computed(() =>
  typeof summary.value?.stillnessScore === 'number' ? summary.value.stillnessScore : 90
);
const releaseLevel = computed(() => summary.value?.releaseLevel || 'moderate');

function saveStiffnessCheck() {
  guardianStore.logStiffnessCheck({
    beforeScore: beforeStiffness.value,
    afterScore: afterStiffness.value,
    protocolId: summary.value?.protocolId || 'daily-desk-relief',
    tensionDropPct: tensionDropPct.value,
  });
  stiffnessSaved.value = true;
}
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('summary.title')"
    :description="localeStore.t(isEyeSession ? 'eye.summarySubtitle' : 'summary.desc')"
    max-width="max-w-xl"
    :closable="false"
  >
    <template v-if="summary">
      <!-- Hero HP Restored & Daily Goal Banner -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 mb-4 flex flex-wrap items-start justify-between gap-4">
        <div class="flex-1 min-w-[230px]">
          <div class="flex items-center gap-2 text-xs text-[var(--df-text-muted)]">
            <HeartPulse class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{{ localeStore.t('summary.hpRestored') }}</span>
          </div>
          <div class="mt-1 flex flex-wrap items-baseline gap-2 tabular-nums">
            <span class="font-mono-tabular text-lg font-semibold text-[var(--df-text)]">
              {{ hpBefore }} → {{ hpAfter }}/100
            </span>
            <span
              v-if="hpHealed > 0"
              class="font-mono-tabular text-xs font-semibold text-emerald-700 dark:text-emerald-300"
            >
              {{ localeStore.t('summary.hpHealed', { healed: hpHealed }) }}
            </span>
          </div>

          <div
            role="progressbar"
            :aria-label="localeStore.t('summary.hpRestored')"
            :aria-valuenow="hpAfter"
            aria-valuemin="0"
            aria-valuemax="100"
            class="relative mt-2 h-2.5 w-full rounded-full bg-emerald-950/12 dark:bg-[#16252B] border border-[var(--df-border)] overflow-hidden"
          >
            <div
              class="absolute inset-y-0 left-0 bg-emerald-500 dark:bg-emerald-400/90 rounded-full transition-all duration-500"
              :style="{ width: `${hpAfter}%` }"
            />
            <div
              class="absolute inset-y-0 left-0 bg-emerald-700/80 dark:bg-emerald-600/85 rounded-l-full"
              :style="{ width: `${Math.min(hpBefore, hpAfter)}%` }"
            />
            <div class="pointer-events-none absolute inset-0 grid grid-cols-4">
              <span class="border-r border-[var(--df-surface-soft)]" />
              <span class="border-r border-[var(--df-surface-soft)]" />
              <span class="border-r border-[var(--df-surface-soft)]" />
              <span />
            </div>
          </div>

          <p class="mt-1.5 text-xs text-[var(--df-text-muted)]">
            <strong class="text-[var(--df-text)] font-medium">{{ localeStore.t(`readiness.${readinessKey}.label`) }}</strong>
            · {{ localeStore.t(`readiness.${readinessKey}.summary`) }}
          </p>
        </div>

        <div class="text-right tabular-nums shrink-0 space-y-2">
          <div>
            <div class="text-xs text-[var(--df-text-muted)]">
              {{ localeStore.t('common.level', { level: userStore.levelInfo.level }) }}
            </div>
            <div class="text-xs text-[var(--df-text-secondary)] mt-0.5">
              {{ userStore.levelInfo.currentLevelXp }} / {{ userStore.levelInfo.nextLevelXp }} XP
            </div>
            <div class="w-28 mt-1.5 ml-auto">
              <Progress :value="userStore.levelInfo.progressPct" label="Level XP progress" />
            </div>
          </div>

          <div class="text-xs">
            <span
              :class="userStore.dailyProgress.goalMet ? 'text-emerald-700 dark:text-emerald-300 font-medium' : 'text-[var(--df-text-secondary)]'"
            >
              {{
                userStore.dailyProgress.goalMet
                  ? localeStore.t('hero.dailyGoalMet')
                  : localeStore.t('summary.todayBreaks', {
                    done: userStore.dailyProgress.completedToday,
                    goal: userStore.dailyProgress.dailyGoal,
                  })
              }}
            </span>
          </div>
        </div>
      </div>

      <!-- Before vs. After Relief Verification (Eye Hydration OR Muscular Tension-Drop) -->
      <div
        v-if="isEyeSession"
        class="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-500/30 p-3.5 mb-4 flex items-start gap-3"
      >
        <Eye class="w-5 h-5 text-[var(--df-accent)] shrink-0 mt-0.5" />
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-semibold text-[var(--df-text)]">{{ localeStore.t('eye.summaryBannerTitle') }}</span>
            <span class="font-mono-tabular font-semibold text-[var(--df-accent)]">
              · {{ localeStore.t('eye.summaryBlinksVal', { count: summary.completeBlinks || 0 }) }}
            </span>
            <span class="text-[var(--df-text-muted)]">
              · {{ localeStore.t('eye.summaryStillnessVal', { pct: summary.avgHeadStillnessPct || 96 }) }}
            </span>
          </div>
          <p class="mt-0.5 text-[11px] text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('eye.summaryBannerDesc') }}
          </p>
        </div>
      </div>

      <div
        v-else
        class="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-500/30 p-3.5 mb-4 flex items-start gap-3"
      >
        <TrendingDown class="w-5 h-5 text-[var(--df-accent)] shrink-0 mt-0.5" />
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="font-semibold text-[var(--df-text)]">{{ localeStore.t('summary.tensionDropTitle') }}</span>
            <span class="font-mono-tabular font-semibold text-[var(--df-accent)]">
              · {{ localeStore.t('summary.tensionDropValue', { pct: tensionDropPct }) }}
            </span>
            <span class="text-[var(--df-text-muted)]">
              · {{ localeStore.t(`summary.releaseLevel.${releaseLevel}`) }}
            </span>
          </div>
          <p class="mt-0.5 text-[11px] text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('summary.tensionDropDesc', { stillness: stillnessScore }) }}
          </p>
        </div>
      </div>

      <!-- Core Mastery Metrics -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
        <template v-if="isEyeSession">
          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5">
            <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('eye.blinksLabel') }}</div>
            <div class="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--df-text)]">
              {{ summary.completeBlinks || 0 }}
            </div>
          </div>

          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5">
            <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('eye.headStillnessLabel') }}</div>
            <div class="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--df-accent)]">
              {{ summary.avgHeadStillnessPct || 96 }}%
            </div>
          </div>
        </template>

        <template v-else>
          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5">
            <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('summary.formAccuracy') }}</div>
            <div class="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--df-text)]">
              {{ summary.formAccuracy }}%
            </div>
          </div>

          <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5">
            <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('summary.lrSymmetry') }}</div>
            <div class="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--df-accent)]">
              {{ summary.symmetryIndex }}%
            </div>
          </div>
        </template>

        <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5">
          <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('summary.duration') }}</div>
          <div class="mt-1 font-mono-tabular text-2xl font-semibold text-[var(--df-text)]">
            {{ durationFormatted }}
          </div>
        </div>

        <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5">
          <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('summary.estBurn') }}</div>
          <div class="mt-1 font-mono-tabular text-2xl font-semibold text-amber-700 dark:text-amber-300">
            {{ Number(summary.estimatedCalories || 0).toFixed(1) }}
            <span class="text-xs font-normal text-[var(--df-text-muted)]">kcal</span>
          </div>
        </div>
      </div>

      <!-- Optional 1-Tap Pre/Post Strain Check (Local Clinical Log) -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 mb-4">
        <div class="text-xs font-medium text-[var(--df-text)] mb-2">
          {{ isEyeSession ? localeStore.t('eye.comfortCheckHeading') : localeStore.t('summary.stiffnessHeading') }}
        </div>
        <div v-if="stiffnessSaved" class="text-xs text-[var(--df-accent)] inline-flex items-center gap-1.5">
          <CheckCircle2 class="w-4 h-4 shrink-0" />
          <span>{{ localeStore.t('summary.stiffnessSaved', { delta: Math.max(0, beforeStiffness - afterStiffness) }) }}</span>
        </div>
        <div v-else class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex flex-wrap items-center gap-4 text-[11px] text-[var(--df-text-secondary)]">
            <div class="flex items-center gap-1.5">
              <span>{{ localeStore.t('summary.stiffnessBefore') }}</span>
              <div class="inline-flex gap-1">
                <button
                  v-for="n in 5"
                  :key="`b-${n}`"
                  type="button"
                  :class="[
                    'h-6 w-6 rounded-md text-xs font-mono-tabular border cursor-pointer',
                    beforeStiffness === n
                      ? 'bg-[var(--df-surface)] border-[var(--df-accent)] text-[var(--df-text)] font-semibold'
                      : 'border-[var(--df-border)] text-[var(--df-text-muted)]',
                  ]"
                  @click="beforeStiffness = n"
                >
                  {{ n }}
                </button>
              </div>
            </div>

            <div class="flex items-center gap-1.5">
              <span>{{ localeStore.t('summary.stiffnessAfter') }}</span>
              <div class="inline-flex gap-1">
                <button
                  v-for="n in 5"
                  :key="`a-${n}`"
                  type="button"
                  :class="[
                    'h-6 w-6 rounded-md text-xs font-mono-tabular border cursor-pointer',
                    afterStiffness === n
                      ? 'bg-[var(--df-surface)] border-[var(--df-accent)] text-[var(--df-text)] font-semibold'
                      : 'border-[var(--df-border)] text-[var(--df-text-muted)]',
                  ]"
                  @click="afterStiffness = n"
                >
                  {{ n }}
                </button>
              </div>
            </div>
          </div>

          <Button variant="outline" size="sm" @click="saveStiffnessCheck">
            <span>{{ localeStore.t('summary.stiffnessSave') }}</span>
          </Button>
        </div>
      </div>

      <!-- Rewards & Transparent MET Formula Note -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 mb-4 space-y-2.5 text-xs text-[var(--df-text-secondary)]">
        <div class="flex flex-wrap items-center gap-4 text-sm text-[var(--df-text)] tabular-nums">
          <span class="inline-flex items-center gap-1.5">
            <Award class="w-4 h-4 text-[var(--df-accent)]" />
            <strong>+{{ summary.xpEarned }} XP</strong>
          </span>
          <span class="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
            <Sparkles class="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <strong>+{{ localeStore.t('common.coins', { count: summary.coinsEarned }) }}</strong>
          </span>
          <span class="inline-flex items-center gap-1.5">
            <Flame class="w-4 h-4 text-emerald-600 dark:text-emerald-300" />
            <span>{{ localeStore.t('common.streak', { count: userStore.streak }) }}</span>
          </span>
          <span v-if="summary.standingResetCompleted" class="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 class="w-4 h-4" />
            <span>{{ localeStore.t('summary.standingDone') }}</span>
          </span>
        </div>

        <div class="pt-2 border-t border-[var(--df-border)]/70 flex flex-wrap items-center justify-between gap-2">
          <p class="text-[11px] text-[var(--df-text-muted)] flex-1 min-w-[200px]">
            {{
              localeStore.t(isEyeSession ? 'eye.metFormula' : 'summary.metFormula', {
                met: summary.avgMet || (isEyeSession ? 1.2 : 2.05),
                kg: summary.weightKg || userStore.weightKg,
                sec: summary.durationSec,
                kcal: Number(summary.estimatedCalories || 0).toFixed(1),
              })
            }}
          </p>
          <button
            type="button"
            data-testid="summary-evidence-btn"
            class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
            @click="emit('open-evidence', { kind: 'protocol', protocolId: summary.protocolId || 'daily-desk-relief' })"
          >
            <BookOpen class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('evidence.sessionEvidenceLink') }}</span>
          </button>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="w-full flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" @click="emit('title')">
            <Home class="w-4 h-4" />
            <span>{{ localeStore.t('common.title') }}</span>
          </Button>
          <Button
            v-if="userStore.isAuthenticated"
            variant="outline"
            size="sm"
            @click="emit('open-analytics')"
          >
            <Activity class="w-4 h-4 text-[var(--df-accent)]" />
            <span>{{ localeStore.t('title.analyticsBtn') }}</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            data-testid="summary-feedback-btn"
            @click="emit('open-feedback', { source: 'session_summary', area: 'exercises' })"
          >
            <MessageSquareHeart class="w-4 h-4 text-[var(--df-accent)]" />
            <span>{{ localeStore.t('feedback.sessionLink') }}</span>
          </Button>
        </div>

        <Button variant="primary" size="md" data-start="true" @click="emit('play-again')">
          <RotateCcw class="w-4 h-4" />
          <span>{{ localeStore.t('summary.playAgain') }}</span>
        </Button>
      </div>
    </template>
  </Dialog>
</template>
