<script setup>
import { computed } from 'vue';
import {
  HeartPulse,
  Award,
  Flame,
  ShoppingBag,
  Play,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Compass,
} from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';

defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'open-shop', 'start-session']);

const userStore = useUserStore();
const localeStore = useLocaleStore();

const xpPct = computed(() => {
  const pct = Number(userStore.levelInfo?.progressPct);
  return Number.isFinite(pct) ? Math.max(0, Math.min(100, pct)) : 0;
});

const readinessToneClass = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'text-emerald-700 dark:text-emerald-300';
  if (userStore.readiness.tone === 'amber') return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-700 dark:text-rose-300';
});

const journeySteps = computed(() => [
  {
    num: 1,
    title: localeStore.t('mechanics.step1Title'),
    desc: localeStore.t('mechanics.step1Desc'),
  },
  {
    num: 2,
    title: localeStore.t('mechanics.step2Title'),
    desc: localeStore.t('mechanics.step2Desc'),
  },
  {
    num: 3,
    title: localeStore.t('mechanics.step3Title'),
    desc: localeStore.t('mechanics.step3Desc'),
  },
  {
    num: 4,
    title: localeStore.t('mechanics.step4Title'),
    desc: localeStore.t('mechanics.step4Desc'),
  },
]);
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('mechanics.title')"
    :description="localeStore.t('mechanics.subtitle')"
    max-width="max-w-3xl"
    @close="emit('close')"
  >
    <div class="space-y-5">
      <!-- Live Snapshot Bar: Connects explanation directly to the user's real current stats when signed in -->
      <div
        v-if="userStore.isAuthenticated"
        class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] px-4 py-3 space-y-2.5"
      >
        <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-text-muted)]">
          {{ localeStore.t('mechanics.snapshotLabel') }}
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
          <div class="rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] px-3 py-2">
            <div class="flex items-center gap-1.5 text-[11px] text-[var(--df-text-muted)]">
              <HeartPulse :class="['w-3.5 h-3.5 shrink-0', readinessToneClass]" />
              <span>{{ localeStore.t('hero.hpLabel') }}</span>
            </div>
            <div :class="['mt-0.5 text-sm font-bold font-mono-tabular', readinessToneClass]">
              {{ userStore.currentHeroHp }}/100
            </div>
          </div>

          <div class="rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] px-3 py-2">
            <div class="flex items-center gap-1.5 text-[11px] text-[var(--df-text-muted)]">
              <Sparkles class="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>Sparks</span>
            </div>
            <div class="mt-0.5 text-sm font-bold text-amber-700 dark:text-amber-300">
              {{ localeStore.t('common.coins', { count: userStore.coinBalance }) }}
            </div>
          </div>

          <div class="rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] px-3 py-2">
            <div class="flex items-center gap-1.5 text-[11px] text-[var(--df-text-muted)]">
              <Award class="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{{ localeStore.t('common.level', { level: userStore.levelInfo.level }) }}</span>
            </div>
            <div class="mt-1 h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#1A2A32] overflow-hidden">
              <div
                class="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all"
                :style="{ width: `${xpPct}%` }"
              />
            </div>
            <div class="mt-1 text-[10px] text-[var(--df-text-muted)]">
              {{
                localeStore.t('mechanics.xpProgress', {
                  current: userStore.levelInfo.currentLevelXp ?? 0,
                  target: userStore.levelInfo.nextLevelXp ?? 200,
                  next: userStore.levelInfo.level + 1,
                })
              }}
            </div>
          </div>

          <div class="rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] px-3 py-2">
            <div class="flex items-center gap-1.5 text-[11px] text-[var(--df-text-muted)]">
              <Flame class="w-3.5 h-3.5 shrink-0 text-orange-600 dark:text-orange-400" />
              <span>
                {{
                  localeStore.t('hero.todayGoal', {
                    done: userStore.dailyProgress.completedToday,
                    goal: userStore.dailyProgress.dailyGoal,
                  })
                }}
              </span>
            </div>
            <div class="mt-0.5 text-sm font-bold text-[var(--df-text)]">
              {{ localeStore.t('common.streak', { count: userStore.streak }) }}
            </div>
          </div>
        </div>
      </div>

      <!-- 2x2 Clear Mechanics Breakdown: Hero HP, Sparks, XP & Level, Daily Goal & Streak -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        <!-- 1. Hero HP -->
        <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-4 space-y-2">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-emerald-500/12 dark:bg-emerald-400/15 border border-emerald-600/25 dark:border-emerald-400/30 flex items-center justify-center shrink-0">
              <HeartPulse class="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
            </div>
            <h3 class="text-sm font-semibold text-[var(--df-text)]">
              {{ localeStore.t('mechanics.hpTitle') }}
            </h3>
          </div>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('mechanics.hpSummary') }}
          </p>
          <ul class="space-y-1 text-xs text-[var(--df-text-muted)] leading-relaxed">
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.hpRule1') }}</span>
            </li>
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.hpRule2') }}</span>
            </li>
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.hpRule3') }}</span>
            </li>
          </ul>
        </div>

        <!-- 2. Sparks (In-App Studio Rewards) -->
        <div class="rounded-xl border border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/15 p-4 space-y-2">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-600/30 dark:border-amber-400/30 flex items-center justify-center shrink-0">
              <Sparkles class="w-4 h-4 text-amber-700 dark:text-amber-300" />
            </div>
            <h3 class="text-sm font-semibold text-[var(--df-text)]">
              {{ localeStore.t('mechanics.goldTitle') }}
            </h3>
          </div>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('mechanics.goldSummary') }}
          </p>
          <ul class="space-y-1 text-xs text-[var(--df-text-muted)] leading-relaxed">
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.goldRule1') }}</span>
            </li>
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.goldRule2') }}</span>
            </li>
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.goldRule3') }}</span>
            </li>
          </ul>
        </div>

        <!-- 3. XP & Level -->
        <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-4 space-y-2">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-sky-500/12 dark:bg-sky-400/15 border border-sky-600/25 dark:border-sky-400/30 flex items-center justify-center shrink-0">
              <Award class="w-4 h-4 text-sky-700 dark:text-sky-300" />
            </div>
            <h3 class="text-sm font-semibold text-[var(--df-text)]">
              {{ localeStore.t('mechanics.xpTitle') }}
            </h3>
          </div>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('mechanics.xpSummary') }}
          </p>
          <ul class="space-y-1 text-xs text-[var(--df-text-muted)] leading-relaxed">
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.xpRule1') }}</span>
            </li>
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.xpRule2') }}</span>
            </li>
          </ul>
        </div>

        <!-- 4. Daily Goal & Streak -->
        <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-4 space-y-2">
          <div class="flex items-center gap-2.5">
            <div class="w-8 h-8 rounded-lg bg-orange-500/12 dark:bg-orange-400/15 border border-orange-600/25 dark:border-orange-400/30 flex items-center justify-center shrink-0">
              <Flame class="w-4 h-4 text-orange-700 dark:text-orange-300" />
            </div>
            <h3 class="text-sm font-semibold text-[var(--df-text)]">
              {{ localeStore.t('mechanics.dailyTitle') }}
            </h3>
          </div>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('mechanics.dailySummary') }}
          </p>
          <ul class="space-y-1 text-xs text-[var(--df-text-muted)] leading-relaxed">
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.dailyRule1') }}</span>
            </li>
            <li class="flex items-start gap-1.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
              <span>{{ localeStore.t('mechanics.dailyRule2') }}</span>
            </li>
          </ul>
        </div>
      </div>

      <!-- Smooth Start-to-End 4-Step Journey Strip -->
      <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-4 space-y-3">
        <div class="flex items-center gap-2">
          <Compass class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
          <h3 class="text-sm font-semibold text-[var(--df-text)]">
            {{ localeStore.t('mechanics.journeyHeading') }}
          </h3>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div
            v-for="(step, idx) in journeySteps"
            :key="step.num"
            class="relative rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] p-3 flex flex-col justify-between gap-1.5"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="text-xs font-semibold text-[var(--df-accent)]">
                {{ step.title }}
              </span>
              <ArrowRight
                v-if="idx < journeySteps.length - 1"
                class="hidden lg:block w-3.5 h-3.5 text-[var(--df-text-muted)] shrink-0"
                aria-hidden="true"
              />
            </div>
            <p class="text-[11px] text-[var(--df-text-secondary)] leading-relaxed">
              {{ step.desc }}
            </p>
          </div>
        </div>

        <p class="text-xs text-[var(--df-text-muted)] leading-relaxed pt-1 border-t border-[var(--df-border)]">
          {{ localeStore.t('mechanics.paceRule') }}
        </p>
      </div>
    </div>

    <template #footer>
      <div class="w-full flex flex-wrap items-center justify-between gap-2.5">
        <Button variant="ghost" size="sm" @click="emit('close')">
          <span>{{ localeStore.t('privacyModal.gotIt') }}</span>
        </Button>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            data-testid="mechanics-open-shop"
            @click="
              emit('close');
              emit('open-shop');
            "
          >
            <ShoppingBag class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{{ localeStore.t('mechanics.openShopBtn') }}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            @click="
              emit('close');
              emit('start-session');
            "
          >
            <Play class="w-3.5 h-3.5 fill-current" />
            <span>{{ localeStore.t('mechanics.startNowBtn') }}</span>
          </Button>
        </div>
      </div>
    </template>
  </Dialog>
</template>
