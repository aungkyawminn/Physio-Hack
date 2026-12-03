<script setup>
import { computed, nextTick, ref, watch } from 'vue';
import {
  Sparkles,
  Check,
  CheckCircle2,
  AlertCircle,
  Lock,
  Crown,
  Volume2,
  ShieldCheck,
  X,
  ArrowRight,
  BookOpen,
  BellRing,
} from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import Tabs from '../ui/Tabs.vue';
import ProWaitlistCard from './ProWaitlistCard.vue';
import { useShopStore } from '../../stores/shopStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { soundEngine } from '../../services/soundEngine.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  initialTab: {
    type: String,
    default: 'plans',
  },
  focusWaitlist: {
    type: Boolean,
    default: false,
  },
  waitlistSource: {
    type: String,
    default: 'plans',
  },
});

const emit = defineEmits(['close', 'trial-activated', 'open-evidence']);

const shopStore = useShopStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();

const activeTab = ref('plans');
const billingCycle = ref('annual'); // 'annual' | 'monthly'
const activatingTrial = ref(false);
const trialJustActivated = ref(false);
const confirmationCardRef = ref(null);
const statusAlertRef = ref(null);
const waitlistAnchorRef = ref(null);

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      trialJustActivated.value = false;
      activatingTrial.value = false;
      shopStore.clearStatus();
      shopStore.waitlistError = '';
      activeTab.value = ['plans', 'protocol', 'studio'].includes(props.initialTab)
        ? props.initialTab
        : 'plans';
      if (props.focusWaitlist && activeTab.value === 'plans') {
        await nextTick();
        waitlistAnchorRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }
);

async function jumpToWaitlist() {
  activeTab.value = 'plans';
  await nextTick();
  waitlistAnchorRef.value?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function handleStartFreeTrial() {
  if (activatingTrial.value) return;
  activatingTrial.value = true;
  try {
    const ok = await shopStore.startFreeTrial();
    if (ok) {
      soundEngine.playStageComplete();
      trialJustActivated.value = true;
      await nextTick();
      confirmationCardRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      await nextTick();
      statusAlertRef.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } finally {
    activatingTrial.value = false;
  }
}

function handleExploreProProtocols() {
  trialJustActivated.value = false;
  activeTab.value = 'protocol';
}

function handleCloseModal() {
  const notifyToast = trialJustActivated.value;
  trialJustActivated.value = false;
  emit('close');
  if (notifyToast) {
    emit('trial-activated');
  }
}

const tabOptions = computed(() => [
  { value: 'plans', label: localeStore.t('shop.tabPlans') },
  { value: 'protocol', label: localeStore.t('shop.tabProtocols') },
  { value: 'studio', label: localeStore.t('shop.tabThemesAudio') },
]);

const protocolItems = computed(() =>
  shopStore.catalog.filter((item) => item.category === 'protocol')
);
const themeItems = computed(() =>
  shopStore.catalog.filter((item) => item.category === 'theme')
);
const audioItems = computed(() =>
  shopStore.catalog.filter((item) => item.category === 'audio')
);

const comparisonRows = computed(() => [
  {
    id: 'protocols',
    feature: localeStore.t('plans.matrixRowProtocols'),
    freeVal: localeStore.t('plans.matrixFreeProtocols'),
    proVal: localeStore.t('plans.matrixProProtocols'),
  },
  {
    id: 'gameroom',
    feature: localeStore.t('plans.matrixRowGameRoom'),
    freeVal: localeStore.t('plans.matrixFreeGameRoom'),
    proVal: localeStore.t('plans.matrixProGameRoom'),
  },
  {
    id: 'eye',
    feature: localeStore.t('plans.matrixRowEyeCare'),
    freeVal: localeStore.t('plans.matrixFreeEyeCare'),
    proVal: localeStore.t('plans.matrixProEyeCare'),
  },
  {
    id: 'evidence',
    feature: localeStore.t('plans.matrixRowEvidence'),
    freeVal: localeStore.t('plans.matrixFreeEvidence'),
    proVal: localeStore.t('plans.matrixProEvidence'),
  },
  {
    id: 'guardian',
    feature: localeStore.t('plans.matrixRowGuardian'),
    freeVal: localeStore.t('plans.matrixFreeGuardian'),
    proVal: localeStore.t('plans.matrixProGuardian'),
  },
  {
    id: 'audit',
    feature: localeStore.t('plans.matrixRowAudit'),
    freeVal: localeStore.t('plans.matrixFreeAudit'),
    proVal: localeStore.t('plans.matrixProAudit'),
  },
  {
    id: 'analytics',
    feature: localeStore.t('plans.matrixRowAnalytics'),
    freeVal: localeStore.t('plans.matrixFreeAnalytics'),
    proVal: localeStore.t('plans.matrixProAnalytics'),
  },
  {
    id: 'tracks',
    feature: localeStore.t('plans.matrixRowTracks'),
    freeVal: localeStore.t('plans.matrixFreeTracks'),
    proVal: localeStore.t('plans.matrixProTracks'),
  },
]);

function previewAudio(item) {
  soundEngine.setSoundscape(item.id);
  soundEngine.playRepComplete(2);
}

const trialExpiresFormatted = computed(() => {
  const iso = userStore.proAccess.trialExpiresIso;
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(localeStore.locale === 'my' ? 'my-MM' : undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
});
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('shop.titlePro')"
    :description="localeStore.t('shop.descPro')"
    max-width="max-w-3xl"
    @close="handleCloseModal"
  >
    <!-- Unmistakable 30-Day Pro Trial Activation Confirmation Banner -->
    <div
      v-if="trialJustActivated"
      ref="confirmationCardRef"
      data-testid="trial-activated-confirmation"
      role="status"
      aria-live="polite"
      class="mb-5 rounded-2xl border-2 border-emerald-500/50 bg-emerald-50/90 dark:bg-emerald-950/35 p-5 space-y-4"
    >
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-start gap-3">
          <div class="h-10 w-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <Crown class="w-5 h-5" />
          </div>
          <div class="min-w-0">
            <h3 class="font-display text-base font-semibold text-emerald-950 dark:text-emerald-100">
              {{ localeStore.t('shop.trialSuccessTitle') }}
            </h3>
            <p class="mt-0.5 text-xs text-emerald-900/90 dark:text-emerald-200/90 tabular-nums">
              {{ localeStore.t('shop.trialSuccessSubtitle', { date: trialExpiresFormatted }) }}
            </p>
            <p
              v-if="!userStore.isAuthenticated"
              class="mt-1 text-[11px] text-emerald-800/80 dark:text-emerald-300/80"
            >
              {{ localeStore.t('shop.trialSuccessGuestHint') }}
            </p>
          </div>
        </div>
        <button
          type="button"
          :aria-label="localeStore.t('common.close')"
          class="h-8 w-8 rounded-lg inline-flex items-center justify-center text-emerald-800/70 dark:text-emerald-200/70 hover:text-emerald-950 dark:hover:text-white cursor-pointer shrink-0"
          @click="trialJustActivated = false"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <ul class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-emerald-950 dark:text-emerald-100">
        <li class="flex items-start gap-1.5 rounded-lg bg-white/70 dark:bg-[#0D1A1F]/70 border border-emerald-500/20 px-3 py-2">
          <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>{{ localeStore.t('shop.trialSuccessBullet1') }}</span>
        </li>
        <li class="flex items-start gap-1.5 rounded-lg bg-white/70 dark:bg-[#0D1A1F]/70 border border-emerald-500/20 px-3 py-2">
          <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>{{ localeStore.t('shop.trialSuccessBullet2') }}</span>
        </li>
        <li class="flex items-start gap-1.5 rounded-lg bg-white/70 dark:bg-[#0D1A1F]/70 border border-emerald-500/20 px-3 py-2">
          <CheckCircle2 class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>{{ localeStore.t('shop.trialSuccessBullet3') }}</span>
        </li>
      </ul>

      <div class="flex flex-wrap items-center gap-2.5">
        <Button
          variant="primary"
          size="sm"
          data-testid="trial-explore-protocols-btn"
          @click="handleExploreProProtocols"
        >
          <span>{{ localeStore.t('shop.trialExploreProtocolsBtn') }}</span>
          <ArrowRight class="w-3.5 h-3.5" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          data-testid="trial-done-close-btn"
          @click="handleCloseModal"
        >
          <Check class="w-3.5 h-3.5 text-[var(--df-accent)]" />
          <span>{{ localeStore.t('shop.trialDoneCloseBtn') }}</span>
        </Button>
      </div>
    </div>

    <!-- Top Balance & Pro Status Row -->
    <div class="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-[var(--df-border)]">
      <div v-if="userStore.isAuthenticated" class="flex items-center gap-3">
        <div class="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center">
          <Sparkles class="w-5 h-5 text-amber-600 dark:text-amber-300" />
        </div>
        <div>
          <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('shop.balance') }}</div>
          <div class="font-mono-tabular text-xl font-semibold text-[var(--df-text)]">
            {{ localeStore.t('common.coins', { count: userStore.coinBalance }) }}
          </div>
        </div>
      </div>

      <div
        data-testid="shop-trial-banner"
        class="flex flex-wrap items-center gap-3 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] px-4 py-2.5"
      >
        <Crown class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
        <div class="text-xs tabular-nums">
          <div class="font-medium text-[var(--df-text)]">
            <template v-if="userStore.proAccess.isPermanentPro">
              {{ localeStore.t('shop.proPermanentTitle') }}
            </template>
            <template v-else-if="userStore.proAccess.trialActive">
              {{ localeStore.t('shop.trialActiveTitle', { days: userStore.proAccess.daysRemaining }) }}
            </template>
            <template v-else-if="userStore.proAccess.trialExpired">
              {{ localeStore.t('shop.trialExpiredTitle') }}
            </template>
            <template v-else>
              {{ localeStore.t('shop.trialAvailableTitle') }}
            </template>
          </div>
          <div class="text-[var(--df-text-muted)]">
            <template v-if="userStore.proAccess.isPermanentPro">
              {{ localeStore.t('shop.proPermanentSub') }}
            </template>
            <template v-else-if="userStore.proAccess.trialActive">
              {{ localeStore.t('shop.trialActiveSub', { date: trialExpiresFormatted }) }}
            </template>
            <template v-else-if="userStore.proAccess.trialExpired">
              {{ localeStore.t('shop.trialExpiredSub', { date: trialExpiresFormatted }) }}
            </template>
            <template v-else>
              {{ localeStore.t('shop.trialAvailableSub') }}
            </template>
          </div>
        </div>
        <Button
          v-if="userStore.proAccess.canStartTrial"
          variant="primary"
          size="sm"
          data-testid="shop-start-trial-btn"
          :disabled="activatingTrial"
          @click="handleStartFreeTrial"
        >
          <span>{{ activatingTrial ? localeStore.t('shop.startingTrialBtn') : localeStore.t('shop.startTrialBtn') }}</span>
        </Button>
        <Button
          v-else-if="!userStore.proAccess.isPermanentPro"
          variant="outline"
          size="sm"
          data-testid="shop-banner-waitlist-btn"
          @click="jumpToWaitlist"
        >
          <BellRing class="w-3.5 h-3.5 text-[var(--df-accent)]" />
          <span>
            {{
              shopStore.waitlistLead
                ? localeStore.t('waitlist.onListShortBtn')
                : localeStore.t('waitlist.notifyShortBtn')
            }}
          </span>
        </Button>
      </div>
    </div>

    <!-- 3-Tab Solo Navigation -->
    <div class="space-y-3 mb-4">
      <Tabs v-model="activeTab" :tabs="tabOptions" />

      <div
        v-if="shopStore.statusMessage && !trialJustActivated"
        ref="statusAlertRef"
        role="status"
        aria-live="polite"
        data-testid="shop-status-alert"
        :class="[
          'rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-3',
          shopStore.statusTone === 'error'
            ? 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-500/40 text-amber-900 dark:text-amber-200'
            : 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-500/40 text-emerald-900 dark:text-emerald-200',
        ]"
      >
        <div class="flex items-center gap-2 min-w-0">
          <AlertCircle
            v-if="shopStore.statusTone === 'error'"
            class="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-300"
          />
          <CheckCircle2
            v-else
            class="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-300"
          />
          <span>{{ shopStore.statusMessage }}</span>
        </div>
        <button
          type="button"
          :aria-label="localeStore.t('common.close')"
          class="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer shrink-0"
          @click="shopStore.clearStatus()"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <!-- TAB 1: SOLO PLANS (Free Core vs. Pro Pass + Paid Billing Waitlist) -->
    <div v-if="activeTab === 'plans'" class="space-y-5">
      <!-- Monthly / Annual Expected Launch Pricing Switch -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Billing period"
          class="inline-flex items-center p-1 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)]"
        >
          <button
            type="button"
            data-testid="billing-monthly-btn"
            :aria-pressed="billingCycle === 'monthly'"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
              billingCycle === 'monthly'
                ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold'
                : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
            ]"
            @click="billingCycle = 'monthly'"
          >
            {{ localeStore.t('plans.billingMonthly') }}
          </button>
          <button
            type="button"
            data-testid="billing-annual-btn"
            :aria-pressed="billingCycle === 'annual'"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer',
              billingCycle === 'annual'
                ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold'
                : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
            ]"
            @click="billingCycle = 'annual'"
          >
            {{ localeStore.t('plans.billingAnnual') }}
          </button>
        </div>

        <span class="text-xs text-[var(--df-text-muted)]">
          {{ localeStore.t('plans.noCardBanner') }}
        </span>
      </div>

      <!-- Balanced 2-Column Solo Tier Comparison -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Free Core -->
        <div
          data-testid="plan-card-free"
          class="rounded-2xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-5 flex flex-col justify-between"
        >
          <div>
            <div class="text-[11px] font-medium text-[var(--df-text-muted)]">
              {{ localeStore.t('plans.freeAudience') }}
            </div>
            <h3 class="mt-0.5 font-display text-lg font-semibold text-[var(--df-text)]">
              {{ localeStore.t('plans.freeName') }}
            </h3>
            <div class="mt-3 flex items-baseline gap-1.5 tabular-nums">
              <span class="font-mono-tabular text-2xl font-bold text-[var(--df-text)]">
                {{ localeStore.t('plans.freePrice') }}
              </span>
              <span class="text-xs text-[var(--df-text-muted)]">
                {{ localeStore.t('plans.freePeriod') }}
              </span>
            </div>
            <ul class="mt-4 space-y-2.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.freeFeat1') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.freeFeat2') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.freeFeat3') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.freeFeat4') }}</span>
              </li>
            </ul>
          </div>
          <div class="mt-5">
            <Button variant="secondary" size="sm" class="w-full" disabled>
              <span>{{ localeStore.t('plans.freeCurrent') }}</span>
            </Button>
          </div>
        </div>

        <!-- Pro Pass (Highlighted) -->
        <div
          data-testid="plan-card-pro"
          class="rounded-2xl bg-[var(--df-surface)] border-2 border-[var(--df-accent)] p-5 flex flex-col justify-between"
        >
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-[11px] font-semibold text-[var(--df-accent)]">
                {{ localeStore.t('plans.proAudience') }}
              </span>
              <span class="text-[11px] font-medium text-[var(--df-text-muted)]">
                {{ localeStore.t('plans.proBillingSoonTag') }}
              </span>
            </div>
            <h3 class="mt-0.5 font-display text-lg font-semibold text-[var(--df-text)]">
              {{ localeStore.t('plans.proName') }}
            </h3>
            <div class="mt-3 flex items-baseline gap-1.5 tabular-nums">
              <span class="font-mono-tabular text-2xl font-bold text-[var(--df-text)]">
                {{
                  billingCycle === 'annual'
                    ? localeStore.t('plans.proPriceAnnual')
                    : localeStore.t('plans.proPriceMonthly')
                }}
              </span>
              <span class="text-xs text-[var(--df-text-muted)]">
                {{
                  billingCycle === 'annual'
                    ? localeStore.t('plans.proPeriodAnnual')
                    : localeStore.t('plans.proPeriodMonthly')
                }}
              </span>
            </div>
            <div class="mt-1 text-[11px] text-[var(--df-text-muted)]">
              {{ localeStore.t('plans.proExpectedPriceHint') }}
            </div>
            <ul class="mt-4 space-y-2.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.proFeat1') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.proFeat2') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.proFeat3') }}</span>
              </li>
              <li class="flex items-start gap-2">
                <Check class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t('plans.proFeat4') }}</span>
              </li>
            </ul>
          </div>

          <div class="mt-5 space-y-2">
            <Button
              v-if="userStore.proAccess.canStartTrial"
              variant="primary"
              size="sm"
              class="w-full"
              data-testid="plan-start-trial-btn"
              :disabled="activatingTrial"
              @click="handleStartFreeTrial"
            >
              <Crown class="w-3.5 h-3.5" />
              <span>{{ activatingTrial ? localeStore.t('shop.startingTrialBtn') : localeStore.t('plans.proStartTrialBtn') }}</span>
            </Button>
            <Button
              v-else-if="userStore.proAccess.isPermanentPro"
              variant="secondary"
              size="sm"
              class="w-full"
              disabled
            >
              <Crown class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('plans.proPermanentBtn') }}</span>
            </Button>
            <template v-else-if="userStore.proAccess.trialActive">
              <Button
                variant="secondary"
                size="sm"
                class="w-full tabular-nums"
                disabled
              >
                <Crown class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                <span>{{ localeStore.t('plans.proTrialActiveBtn', { days: userStore.proAccess.daysRemaining }) }}</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                class="w-full"
                data-testid="plan-trial-notify-btn"
                @click="jumpToWaitlist"
              >
                <BellRing class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                <span>
                  {{
                    shopStore.waitlistLead
                      ? localeStore.t('waitlist.onListShortBtn')
                      : localeStore.t('waitlist.notifyWhenAvailableBtn')
                  }}
                </span>
              </Button>
            </template>
            <Button
              v-else
              variant="primary"
              size="sm"
              class="w-full"
              data-testid="plan-expired-waitlist-btn"
              @click="jumpToWaitlist"
            >
              <BellRing class="w-3.5 h-3.5" />
              <span>
                {{
                  shopStore.waitlistLead
                    ? localeStore.t('waitlist.onListShortBtn')
                    : localeStore.t('waitlist.notifyWhenAvailableBtn')
                }}
              </span>
            </Button>
          </div>
        </div>
      </div>

      <!-- Concrete Feature Comparison Matrix -->
      <div class="rounded-2xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden">
        <div class="px-4 py-3 border-b border-[var(--df-border)]">
          <h4 class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('plans.matrixHeading') }}
          </h4>
        </div>
        <div class="overflow-x-auto">
          <table class="w-full text-left border-collapse text-xs">
            <thead>
              <tr class="border-b border-[var(--df-border)] text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                <th class="py-2.5 px-4 font-medium">{{ localeStore.t('plans.matrixColFeature') }}</th>
                <th class="py-2.5 px-3 font-medium">{{ localeStore.t('plans.freeName') }}</th>
                <th class="py-2.5 px-4 font-medium text-[var(--df-accent)]">{{ localeStore.t('plans.proName') }}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--df-border)]">
              <tr v-for="row in comparisonRows" :key="row.id">
                <td class="py-2.5 px-4 font-medium text-[var(--df-text)]">{{ row.feature }}</td>
                <td class="py-2.5 px-3 text-[var(--df-text-secondary)]">{{ row.freeVal }}</td>
                <td class="py-2.5 px-4 font-medium text-[var(--df-text)]">{{ row.proVal }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Pro Billing Launching Soon — Notify Me Waitlist Card -->
      <div v-if="!userStore.proAccess.isPermanentPro" ref="waitlistAnchorRef">
        <ProWaitlistCard
          :source-surface="waitlistSource"
          :default-billing="billingCycle"
        />
      </div>

      <p class="text-[11px] text-[var(--df-text-muted)] flex items-center gap-1.5">
        <ShieldCheck class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
        <span>{{ localeStore.t('plans.sparksCompliance') }}</span>
      </p>
    </div>

    <!-- TAB 2: ALL PLAYABLE PHYSIO PROTOCOLS (Incl. Digital Eye Reset) -->
    <div v-else-if="activeTab === 'protocol'" class="space-y-3">
      <div
        v-for="item in protocolItems"
        :key="item.id"
        class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div class="flex items-start gap-3.5 min-w-0">
          <div
            class="h-10 w-10 rounded-lg border border-black/10 dark:border-white/10 shrink-0 mt-0.5"
            :style="{ backgroundColor: item.swatch, opacity: 0.9 }"
            aria-hidden="true"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="font-display text-sm font-semibold text-[var(--df-text)]">
                {{ shopStore.getLocalizedName(item) }}
              </h3>
              <span class="text-xs text-[var(--df-text-muted)] tabular-nums">
                ·
                {{
                  item.proOnly
                    ? localeStore.t('shop.proTier')
                    : item.priceCoins === 0
                      ? localeStore.t('shop.freeCore')
                      : localeStore.t('common.coins', { count: item.priceCoins })
                }}
              </span>
            </div>
            <p class="mt-1 text-xs text-[var(--df-text-secondary)] leading-relaxed">
              {{ shopStore.getLocalizedDescription(item) }}
            </p>
            <button
              type="button"
              :data-testid="`protocol-evidence-${item.id}`"
              class="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="emit('open-evidence', { kind: 'protocol', protocolId: item.id })"
            >
              <BookOpen class="w-3.5 h-3.5 shrink-0" />
              <span>{{ localeStore.t('evidence.protocolEvidenceBtn') }}</span>
            </button>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <Button v-if="shopStore.isEquipped(item)" variant="secondary" size="sm" disabled>
            <Check class="w-3.5 h-3.5 text-[var(--df-accent)]" />
            <span>{{ localeStore.t('shop.equipped') }}</span>
          </Button>
          <Button
            v-else-if="shopStore.isOwned(item)"
            variant="outline"
            size="sm"
            @click="shopStore.purchaseOrEquip(item)"
          >
            <span>{{ localeStore.t('shop.equip') }}</span>
          </Button>
          <Button
            v-else-if="item.proOnly && userStore.proAccess.canStartTrial"
            variant="secondary"
            size="sm"
            :disabled="activatingTrial"
            @click="handleStartFreeTrial"
          >
            <Lock class="w-3.5 h-3.5" />
            <span>
              {{ activatingTrial ? localeStore.t('shop.startingTrialBtn') : localeStore.t('shop.startTrialBtn') }}
            </span>
          </Button>
          <Button
            v-else-if="item.proOnly"
            variant="outline"
            size="sm"
            @click="jumpToWaitlist"
          >
            <BellRing class="w-3.5 h-3.5 text-[var(--df-accent)]" />
            <span>{{ localeStore.t('waitlist.notifyShortBtn') }}</span>
          </Button>
          <Button
            v-else
            variant="primary"
            size="sm"
            :data-testid="`unlock-protocol-${item.id}`"
            :disabled="userStore.coinBalance < item.priceCoins"
            @click="shopStore.purchaseOrEquip(item)"
          >
            <span>{{ localeStore.t('shop.unlockCoins', { price: item.priceCoins }) }}</span>
          </Button>
        </div>
      </div>
    </div>

    <!-- TAB 3: STUDIO THEMES & WEB AUDIO SOUNDSCAPES -->
    <div v-else class="space-y-5">
      <div class="space-y-2.5">
        <h3 class="text-xs font-semibold text-[var(--df-text-muted)]">
          {{ localeStore.t('shop.themesSubheading') }}
        </h3>
        <div
          v-for="item in themeItems"
          :key="item.id"
          class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-start gap-3 min-w-0">
            <div
              class="h-9 w-9 rounded-lg border border-black/10 dark:border-white/10 shrink-0 mt-0.5"
              :style="{ backgroundColor: item.swatch, opacity: 0.9 }"
              aria-hidden="true"
            />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="font-display text-sm font-semibold text-[var(--df-text)]">
                  {{ shopStore.getLocalizedName(item) }}
                </h4>
                <span class="text-xs text-[var(--df-text-muted)] tabular-nums">
                  ·
                  {{
                    item.priceCoins === 0
                      ? localeStore.t('shop.freeCore')
                      : localeStore.t('common.coins', { count: item.priceCoins })
                  }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-[var(--df-text-secondary)]">
                {{ shopStore.getLocalizedDescription(item) }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <Button v-if="shopStore.isEquipped(item)" variant="secondary" size="sm" disabled>
              <Check class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('shop.equipped') }}</span>
            </Button>
            <Button
              v-else-if="shopStore.isOwned(item)"
              variant="outline"
              size="sm"
              @click="shopStore.purchaseOrEquip(item)"
            >
              <span>{{ localeStore.t('shop.equip') }}</span>
            </Button>
            <Button
              v-else
              variant="primary"
              size="sm"
              :disabled="userStore.coinBalance < item.priceCoins"
              @click="shopStore.purchaseOrEquip(item)"
            >
              <span>{{ localeStore.t('shop.unlockCoins', { price: item.priceCoins }) }}</span>
            </Button>
          </div>
        </div>
      </div>

      <div class="space-y-2.5">
        <h3 class="text-xs font-semibold text-[var(--df-text-muted)]">
          {{ localeStore.t('shop.audioSubheading') }}
        </h3>
        <div
          v-for="item in audioItems"
          :key="item.id"
          class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div class="flex items-start gap-3 min-w-0">
            <div
              class="h-9 w-9 rounded-lg border border-black/10 dark:border-white/10 shrink-0 mt-0.5"
              :style="{ backgroundColor: item.swatch, opacity: 0.9 }"
              aria-hidden="true"
            />
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="font-display text-sm font-semibold text-[var(--df-text)]">
                  {{ shopStore.getLocalizedName(item) }}
                </h4>
                <span class="text-xs text-[var(--df-text-muted)] tabular-nums">
                  ·
                  {{
                    item.proOnly
                      ? localeStore.t('shop.proTier')
                      : item.priceCoins === 0
                        ? localeStore.t('shop.freeCore')
                        : localeStore.t('common.coins', { count: item.priceCoins })
                  }}
                </span>
              </div>
              <p class="mt-0.5 text-xs text-[var(--df-text-secondary)]">
                {{ shopStore.getLocalizedDescription(item) }}
              </p>
            </div>
          </div>

          <div class="flex items-center gap-2 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              :aria-label="`${localeStore.t('shop.preview')} ${shopStore.getLocalizedName(item)}`"
              @click="previewAudio(item)"
            >
              <Volume2 class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('shop.preview') }}</span>
            </Button>
            <Button v-if="shopStore.isEquipped(item)" variant="secondary" size="sm" disabled>
              <Check class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('shop.equipped') }}</span>
            </Button>
            <Button
              v-else-if="shopStore.isOwned(item)"
              variant="outline"
              size="sm"
              @click="shopStore.purchaseOrEquip(item)"
            >
              <span>{{ localeStore.t('shop.equip') }}</span>
            </Button>
            <Button
              v-else-if="item.proOnly && userStore.proAccess.canStartTrial"
              variant="secondary"
              size="sm"
              :disabled="activatingTrial"
              @click="handleStartFreeTrial"
            >
              <Lock class="w-3.5 h-3.5" />
              <span>
                {{ activatingTrial ? localeStore.t('shop.startingTrialBtn') : localeStore.t('shop.startTrialBtn') }}
              </span>
            </Button>
            <Button
              v-else-if="item.proOnly"
              variant="outline"
              size="sm"
              @click="jumpToWaitlist"
            >
              <BellRing class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('waitlist.notifyShortBtn') }}</span>
            </Button>
            <Button
              v-else
              variant="primary"
              size="sm"
              :disabled="userStore.coinBalance < item.priceCoins"
              @click="shopStore.purchaseOrEquip(item)"
            >
              <span>{{ localeStore.t('shop.unlockCoins', { price: item.priceCoins }) }}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  </Dialog>
</template>
