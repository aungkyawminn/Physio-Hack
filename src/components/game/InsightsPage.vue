<script setup>
import { computed, ref, watch } from 'vue';
import {
  Lock,
  Unlock,
  TrendingUp,
  ShieldCheck,
  Printer,
  Download,
  BellRing,
  Flame,
  CalendarCheck2,
  Play,
  CheckCircle2,
  Monitor,
  Trophy,
  Radar,
  LogIn,
} from 'lucide-vue-next';
import WorkspaceTopBar from '../ui/WorkspaceTopBar.vue';
import Button from '../ui/Button.vue';
import Progress from '../ui/Progress.vue';
import { useUserStore } from '../../stores/userStore.js';
import { useShopStore } from '../../stores/shopStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useProWorkspaceStore } from '../../stores/proWorkspaceStore.js';
import { buildClinicalCsv, GUARDIAN_RESCUE_MAP } from '../../services/postureGuardian.js';
import {
  CLINICAL_RECOVERY_TRACKS,
  buildPersonalStrainHeatmap,
  computeStiffnessBreakCorrelation,
} from '../../services/proWorkspace.js';
import { computeSessionAverages } from '../../services/guestSnapshot.js';
import { soundEngine } from '../../services/soundEngine.js';

const props = defineProps({
  initialTab: {
    type: String,
    default: 'overview', // 'overview' | 'heatmap' | 'tracks'
  },
});

const emit = defineEmits([
  'close',
  'open-waitlist',
  'open-guardian',
  'open-game-room',
  'open-shop',
  'launch-track-session',
  'open-feedback',
]);

const userStore = useUserStore();
const shopStore = useShopStore();
const localeStore = useLocaleStore();
const guardianStore = useGuardianStore();
const proWorkspaceStore = useProWorkspaceStore();

const activeTab = ref(['overview', 'heatmap', 'tracks'].includes(props.initialTab) ? props.initialTab : 'overview');
const heatmapZone = ref('all');
const baselineStiffnessChoice = ref(3);

watch(
  () => props.initialTab,
  (nextTab) => {
    activeTab.value = ['overview', 'heatmap', 'tracks'].includes(nextTab) ? nextTab : 'overview';
  }
);

const readinessKey = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'balanced';
  if (userStore.readiness.tone === 'amber') return 'recovering';
  return 'stressed';
});

const hasSessions = computed(() => userStore.totalSessions > 0 || userStore.sessions.length > 0);

const recentChartSessions = computed(() => {
  return [...userStore.sessions].slice(0, 8).reverse();
});

const avgTensionDropPct = computed(() => {
  return computeSessionAverages(userStore.sessions).avgTensionDropPct;
});

const eyeSessionCount = computed(() =>
  userStore.sessions.filter(
    (s) =>
      s?.protocolId === 'digital-eye-reset' ||
      s?.protocolId === 'horizon-lantern-gaze' ||
      s?.protocolId === 'eye-neck-reset'
  ).length
);

const symmetryPolyline = computed(() => {
  const list = recentChartSessions.value;
  if (list.length === 0) return '';
  if (list.length === 1) {
    const y = 110 - ((list[0].symmetryIndex || 90) / 100) * 90;
    return `20,${y} 380,${y}`;
  }
  return list
    .map((s, idx) => {
      const x = 24 + (idx / (list.length - 1)) * 352;
      const y = 110 - (Math.max(40, Math.min(100, s.symmetryIndex || 85)) - 40) * 1.45;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
});

const symmetryPoints = computed(() => {
  const list = recentChartSessions.value;
  if (list.length === 0) return [];
  return list.map((s, idx) => {
    const x = list.length === 1 ? 200 : 24 + (idx / (list.length - 1)) * 352;
    const y = 110 - (Math.max(40, Math.min(100, s.symmetryIndex || 85)) - 40) * 1.45;
    return {
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      val: s.symmetryIndex || 85,
      id: s.id,
    };
  });
});

// Personal Hour-of-Day Strain Heatmap
const heatmapZoneOptions = computed(() => [
  { id: 'all', label: localeStore.t('heatmap.filterAll') },
  { id: 'neck', label: localeStore.t('guardian.zone.neck') },
  { id: 'shoulders', label: localeStore.t('guardian.zone.shoulders') },
  { id: 'lean', label: localeStore.t('guardian.zone.lean') },
  { id: 'distance', label: localeStore.t('guardian.zone.distance') },
]);

const strainHeatmap = computed(() =>
  buildPersonalStrainHeatmap(guardianStore.episodes, { zoneFilter: heatmapZone.value })
);

const stiffnessCorrelation = computed(() =>
  computeStiffnessBreakCorrelation(userStore.sessions, guardianStore.stiffnessLogs)
);

function heatmapCellClass(intensity) {
  if (intensity >= 4) return 'bg-rose-500/85 dark:bg-rose-500/75 text-white border-rose-500';
  if (intensity === 3) return 'bg-amber-500/75 dark:bg-amber-500/65 text-slate-950 dark:text-slate-950 border-amber-500/80';
  if (intensity === 2) return 'bg-amber-300/65 dark:bg-amber-400/35 text-amber-950 dark:text-amber-100 border-amber-400/60';
  if (intensity === 1) return 'bg-emerald-500/25 dark:bg-emerald-400/25 text-emerald-950 dark:text-emerald-100 border-emerald-500/35';
  return 'bg-[var(--df-surface-soft)] text-[var(--df-text-muted)] border-[var(--df-border)]';
}

function launchPeakZoneRescue() {
  const topZone = strainHeatmap.value.topZone !== 'none' ? strainHeatmap.value.topZone : 'neck';
  const rescue = GUARDIAN_RESCUE_MAP[topZone] || GUARDIAN_RESCUE_MAP.neck;
  emit('close');
  emit('launch-track-session', {
    protocolId: rescue.protocolId,
    stageId: rescue.stageId,
  });
}

// 7-Day Targeted Recovery Tracks
const trackSummary = computed(() => proWorkspaceStore.trackSummary);

async function handleEnrollTrack(trackId) {
  await proWorkspaceStore.enrollTrack(trackId, baselineStiffnessChoice.value);
  soundEngine.playRepComplete(1);
}

function handleStartActiveTrackDay() {
  const summary = trackSummary.value;
  if (!summary?.nextDayPlan) return;
  emit('close');
  emit('launch-track-session', {
    protocolId: summary.nextDayPlan.protocolId,
    stageId: summary.nextDayPlan.stageId,
  });
}

async function handleQuickCompleteTrackDay() {
  const summary = trackSummary.value;
  if (!summary) return;
  const res = await proWorkspaceStore.logTrackProgress({
    protocolId: summary.nextDayPlan?.protocolId || '',
    forceAdvance: true,
  });
  if (res.advanced || res.justCompleted) {
    soundEngine.playStageComplete();
  }
}

function formatShortDate(iso) {
  try {
    return new Date(iso).toLocaleDateString(localeStore.locale === 'my' ? 'my-MM' : undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Recent';
  }
}

function handlePrintClinicalReport() {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
  }
}

function handleDownloadCsv() {
  const csv = buildClinicalCsv({
    memberName: userStore.displayName || 'Physio Hack Member',
    sessions: userStore.sessions,
    guardianEpisodes: guardianStore.episodes,
    stiffnessLogs: guardianStore.stiffnessLogs,
    avgSymmetry: userStore.avgSymmetry ?? 0,
    avgHoldVariance: userStore.avgHoldVariance ?? 0,
    avgTensionDropPct: avgTensionDropPct.value ?? 0,
    eyeRestsCompletedToday: guardianStore.eyeRestsCompletedToday,
    latestAudit: proWorkspaceStore.latestAudit,
    activeTrack: proWorkspaceStore.activeTrack,
  });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `physio-hack-clinical-report-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
</script>

<template>
  <section
    class="fixed inset-0 z-30 w-full h-full overflow-y-auto bg-[var(--df-bg)] text-[var(--df-text)]"
    :aria-label="localeStore.t('bio.title')"
    data-testid="insights-page"
  >
    <!-- Serene Studio Backdrop matching Game Room -->
    <div
      class="no-print fixed inset-0 pointer-events-none bg-gradient-to-br from-[#E6F2EE] via-[#F2F7F5] to-[#DCECE6] dark:from-[#091419] dark:via-[#0D1E24] dark:to-[#12272D]"
    />

    <div class="print-clinical-sheet relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-5 sm:py-7 pb-20 flex flex-col gap-6 min-h-full">
      <!-- Unified Full-Page Workspace Navigation Bar -->
      <WorkspaceTopBar
        active-page="insights"
        back-test-id="insights-back-home"
        @back-home="emit('close')"
        @open-game-room="emit('open-game-room')"
        @open-guardian="emit('open-guardian', { view: 'monitor' })"
        @open-shop="emit('open-shop')"
        @open-feedback="emit('open-feedback', { source: 'workspace', area: 'insights' })"
      >
        <template #actions>
          <template v-if="userStore.hasDeepInsights">
            <Button
              variant="outline"
              size="sm"
              data-testid="clinical-print-btn"
              @click="handlePrintClinicalReport"
            >
              <Printer class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span class="hidden sm:inline">{{ localeStore.t('bio.printReportBtn') }}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              data-testid="clinical-csv-btn"
              @click="handleDownloadCsv"
            >
              <Download class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span class="hidden sm:inline">{{ localeStore.t('bio.exportCsvBtn') }}</span>
            </Button>
          </template>
        </template>
      </WorkspaceTopBar>

      <!-- Print-Only Clinical Header -->
      <div class="hidden print:block pb-3 border-b border-slate-300">
        <h2 class="text-lg font-bold text-slate-900">{{ localeStore.t('bio.clinicalTitle') }}</h2>
        <p class="text-xs text-slate-600 mt-0.5">
          {{ localeStore.t('bio.clinicalSubtitle') }} · {{ userStore.displayName }}
        </p>
      </div>

      <!-- Page Hero Heading & Zero-Pill Pro Status Strip -->
      <div class="no-print flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div class="max-w-2xl">
          <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--df-text)]">
            {{ localeStore.t('bio.title') }}
          </h1>
          <p class="mt-1.5 text-sm text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('bio.desc') }}
          </p>
        </div>

        <div
          v-if="userStore.hasDeepInsights"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--df-accent)] tabular-nums"
        >
          <span>
            {{
              userStore.proAccess.isPermanentPro
                ? localeStore.t('bio.proActiveTag')
                : localeStore.t('bio.trialDaysLeft', { days: userStore.proAccess.daysRemaining })
            }}
          </span>
        </div>
      </div>

      <!-- Subtle Guest Mode Notice When Signed Out -->
      <div
        v-if="!userStore.isAuthenticated"
        data-testid="insights-guest-banner"
        class="no-print rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
      >
        <div class="text-xs space-y-0.5">
          <div class="font-semibold text-[var(--df-text)]">
            {{ localeStore.t('bio.guestBannerTitle') }}
          </div>
          <p class="text-[var(--df-text-secondary)]">
            {{ localeStore.t('bio.guestBannerDesc') }}
          </p>
        </div>
        <Button
          v-if="userStore.firebaseConfigured"
          variant="outline"
          size="sm"
          data-testid="insights-google-signin-btn"
          @click="userStore.loginWithGoogle()"
        >
          <LogIn class="w-3.5 h-3.5 text-[var(--df-accent)]" />
          <span>{{ localeStore.t('bio.signInToSyncBtn') }}</span>
        </Button>
      </div>

      <!-- Always-Free Core Recovery Summary (4 Single-Elevation KPI Cards) -->
      <div class="space-y-3">
        <h2 class="text-xs font-semibold uppercase tracking-wider text-[var(--df-text-muted)]">
          {{ localeStore.t('bio.coreHeader') }}
        </h2>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
            <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.heroHp') }}</div>
            <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--df-accent)]">
              {{ hasSessions ? `${userStore.currentHeroHp}/100` : '—' }}
            </div>
            <div class="text-xs text-[var(--df-text-secondary)] mt-1">
              {{ hasSessions ? localeStore.t(`readiness.${readinessKey}.label`) : localeStore.t('bio.noSessionsYet') }}
            </div>
          </div>

          <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
            <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.sessionsCompleted') }}</div>
            <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--df-text)]">
              {{ userStore.totalSessions }}
            </div>
            <div class="text-xs text-[var(--df-text-secondary)] mt-1 tabular-nums">
              {{
                localeStore.t('hero.todayGoal', {
                  done: userStore.dailyProgress.completedToday,
                  goal: userStore.dailyProgress.dailyGoal,
                })
              }}
              · {{ localeStore.t('common.streak', { count: userStore.streak }) }}
            </div>
          </div>

          <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
            <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('summary.estBurn') }}</div>
            <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-300">
              {{ Number(userStore.totalEstimatedCalories || 0).toFixed(1) }}
            </div>
            <div class="text-xs text-[var(--df-text-secondary)] mt-1">{{ localeStore.t('bio.cumulativeBurn') }}</div>
          </div>

          <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
            <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.activeLevel') }}</div>
            <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--df-text)]">
              {{ localeStore.t('common.level', { level: userStore.levelInfo.level }) }}
            </div>
            <div class="text-xs text-[var(--df-text-secondary)] mt-1 tabular-nums">
              {{ localeStore.t('bio.totalXp', { xp: userStore.xp }) }}
            </div>
          </div>
        </div>
      </div>

      <!-- Deep Biomechanics, Strain Heatmap & 7-Day Recovery Tracks -->
      <div class="space-y-5 pt-2 border-t border-[var(--df-border)]">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2">
            <TrendingUp class="w-4 h-4 text-[var(--df-accent)]" />
            <h2 class="font-display text-base font-semibold text-[var(--df-text)]">
              {{ localeStore.t('bio.advancedHeader') }}
            </h2>
          </div>

          <!-- 3-Tab Pro Insights Segmented Control -->
          <div
            v-if="userStore.hasDeepInsights"
            role="tablist"
            :aria-label="localeStore.t('bio.tabsAria')"
            class="no-print inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)]"
          >
            <button
              type="button"
              role="tab"
              data-testid="bio-tab-overview"
              :aria-selected="activeTab === 'overview'"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors',
                activeTab === 'overview'
                  ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="activeTab = 'overview'"
            >
              <TrendingUp class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('bio.tabOverview') }}</span>
            </button>

            <button
              type="button"
              role="tab"
              data-testid="bio-tab-heatmap"
              :aria-selected="activeTab === 'heatmap'"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors',
                activeTab === 'heatmap'
                  ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="activeTab = 'heatmap'"
            >
              <Flame class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('bio.tabHeatmap') }}</span>
            </button>

            <button
              type="button"
              role="tab"
              data-testid="bio-tab-tracks"
              :aria-selected="activeTab === 'tracks'"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors',
                activeTab === 'tracks'
                  ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="activeTab = 'tracks'"
            >
              <CalendarCheck2 class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('bio.tabTracks') }}</span>
              <span
                v-if="trackSummary"
                class="font-mono-tabular text-[11px] text-[var(--df-accent)]"
              >
                · {{ trackSummary.completedDaysCount }}/7
              </span>
            </button>
          </div>
        </div>

        <!-- Locked State -->
        <div
          v-if="!userStore.hasDeepInsights"
          class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-8 text-center max-w-2xl mx-auto"
        >
          <div class="mx-auto mb-4 h-12 w-12 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] flex items-center justify-center">
            <Lock class="w-5 h-5 text-[var(--df-accent)]" />
          </div>
          <h3 class="font-display text-lg font-semibold text-[var(--df-text)]">
            {{ localeStore.t('bio.lockedTitle') }}
          </h3>
          <p class="mt-2 mx-auto max-w-lg text-sm text-[var(--df-text-secondary)] leading-relaxed">
            {{
              userStore.proAccess.trialExpired
                ? localeStore.t('bio.trialExpiredDesc')
                : localeStore.t('bio.lockedDesc')
            }}
          </p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              v-if="userStore.proAccess.canStartTrial"
              variant="primary"
              size="md"
              data-testid="bio-start-trial-btn"
              @click="shopStore.startFreeTrial()"
            >
              <Unlock class="w-4 h-4" />
              <span>{{ localeStore.t('bio.startTrialBtn') }}</span>
            </Button>
            <Button
              :variant="userStore.proAccess.canStartTrial ? 'outline' : 'primary'"
              size="md"
              data-testid="bio-waitlist-btn"
              @click="emit('open-waitlist', 'biomechanics')"
            >
              <BellRing class="w-4 h-4" />
              <span>{{ localeStore.t('waitlist.notifyWhenAvailableBtn') }}</span>
            </Button>
          </div>
        </div>

        <!-- UNLOCKED PRO DEEP INSIGHTS WORKSPACE -->
        <template v-else>
          <!-- TAB 1: OVERVIEW & CLINICAL REPORT -->
          <div v-if="activeTab === 'overview'" class="space-y-5">
            <!-- 4 Biomechanical KPIs -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
                <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.lrSymmetryTitle') }}</div>
                <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--df-accent)]">
                  {{ userStore.avgSymmetry !== null ? `${userStore.avgSymmetry}%` : '—' }}
                </div>
                <div class="text-xs text-[var(--df-text-secondary)] mt-1">{{ localeStore.t('bio.lrSymmetrySub') }}</div>
              </div>

              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
                <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.tensionDropTitle') }}</div>
                <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-300">
                  {{ avgTensionDropPct !== null ? `-${avgTensionDropPct}%` : '—' }}
                </div>
                <div class="text-xs text-[var(--df-text-secondary)] mt-1">{{ localeStore.t('bio.tensionDropSub') }}</div>
              </div>

              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
                <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.varianceTitle') }}</div>
                <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-[var(--df-text)]">
                  {{ userStore.avgHoldVariance !== null ? `±${userStore.avgHoldVariance}%` : '—' }}
                </div>
                <div class="text-xs text-[var(--df-text-secondary)] mt-1">{{ localeStore.t('bio.varianceSub') }}</div>
              </div>

              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4">
                <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('bio.guardianSummaryTitle') }}</div>
                <div class="mt-1.5 font-mono-tabular text-2xl font-bold text-amber-700 dark:text-amber-300">
                  {{ guardianStore.summary.totalEpisodes }}
                </div>
                <div class="text-xs text-[var(--df-text-secondary)] mt-1">
                  {{
                    guardianStore.summary.topZone !== 'none'
                      ? localeStore.t('bio.guardianTopZone', {
                        zone: localeStore.t(`guardian.zone.${guardianStore.summary.topZone}`),
                      })
                      : localeStore.t('bio.guardianNoAlerts')
                  }}
                </div>
              </div>
            </div>

            <!-- Workstation Audit, Weekly Recovery & Eye Relief Summary Row -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center gap-2.5 min-w-0">
                  <Monitor class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
                  <div class="text-xs min-w-0 tabular-nums">
                    <div class="font-semibold text-[var(--df-text)]">
                      {{ localeStore.t('audit.clinicalStripTitle') }}
                    </div>
                    <div class="mt-0.5">
                      <template v-if="proWorkspaceStore.latestAudit">
                        <span class="font-mono-tabular font-semibold text-[var(--df-accent)]">
                          {{ proWorkspaceStore.latestAudit.score }}/100
                        </span>
                        <span class="text-[var(--df-text-secondary)]">
                          · {{ localeStore.t(`audit.grade.${proWorkspaceStore.latestAudit.grade}`) }}
                        </span>
                      </template>
                      <span v-else class="text-[var(--df-text-muted)]">
                        {{ localeStore.t('audit.notAuditedYet') }}
                      </span>
                    </div>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  class="no-print shrink-0"
                  data-testid="bio-open-audit-btn"
                  @click="emit('open-guardian', { view: 'audit' })"
                >
                  <span>{{ localeStore.t('audit.runAuditLink') }}</span>
                </Button>
              </div>

              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4 flex flex-col justify-center gap-2">
                <div class="flex items-center justify-between text-xs">
                  <span class="font-medium text-[var(--df-text)]">{{ localeStore.t('bio.weeklyRatioTitle') }}</span>
                  <span class="font-mono-tabular font-semibold text-amber-700 dark:text-amber-300">
                    {{ userStore.weeklyRecoveryRatio }}%
                  </span>
                </div>
                <Progress :value="userStore.weeklyRecoveryRatio" :label="localeStore.t('bio.weeklyRatioTitle')" />
              </div>

              <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4 flex flex-col justify-center gap-1 text-xs tabular-nums">
                <span class="font-semibold text-[var(--df-text)]">{{ localeStore.t('bio.eyeRecoveryTitle') }}</span>
                <span class="text-[var(--df-text-secondary)]">
                  {{ localeStore.t('bio.eyeRecoveryStats', { sessions: eyeSessionCount, rests: guardianStore.eyeRestsCompletedToday }) }}
                </span>
              </div>
            </div>

            <!-- Spacious Desktop 2-Column Split: Symmetry Trend Chart + Session History Table -->
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
              <!-- Custom SVG Left-Right Symmetry Trend Chart -->
              <div class="xl:col-span-5 rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5">
                <div class="flex items-center justify-between text-xs mb-3">
                  <span class="font-semibold text-[var(--df-text)]">{{ localeStore.t('bio.chartTitle') }}</span>
                  <span class="text-[var(--df-text-muted)] tabular-nums">{{ localeStore.t('bio.chartTarget') }}</span>
                </div>
                <svg
                  v-if="symmetryPoints.length > 0"
                  viewBox="0 0 400 130"
                  class="w-full h-44"
                  role="img"
                  :aria-label="localeStore.t('bio.chartTitle')"
                >
                  <line x1="20" y1="37" x2="380" y2="37" stroke="rgba(5, 150, 105, 0.35)" stroke-dasharray="4 4" />
                  <line x1="20" y1="110" x2="380" y2="110" stroke="var(--df-border)" />
                  <polyline
                    v-if="symmetryPolyline"
                    :points="symmetryPolyline"
                    fill="none"
                    stroke="var(--df-accent)"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                  <g v-for="pt in symmetryPoints" :key="pt.id">
                    <circle :cx="pt.x" :cy="pt.y" r="4.5" fill="var(--df-accent)" stroke="var(--df-surface)" stroke-width="2" />
                    <text
                      :x="pt.x"
                      :y="pt.y - 10"
                      text-anchor="middle"
                      fill="var(--df-text-secondary)"
                      font-family="'JetBrains Mono', monospace"
                      font-size="10"
                    >
                      {{ pt.val }}%
                    </text>
                  </g>
                </svg>
                <div
                  v-else
                  class="h-44 flex items-center justify-center text-center px-4 text-xs text-[var(--df-text-muted)] leading-relaxed"
                >
                  {{ localeStore.t('bio.chartEmpty') }}
                </div>
              </div>

              <!-- Session History Table -->
              <div class="xl:col-span-7 rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 overflow-x-auto">
                <table class="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr class="border-b border-[var(--df-border)] text-[var(--df-text-muted)]">
                      <th class="py-2.5 pr-3 font-medium">{{ localeStore.t('bio.colDate') }}</th>
                      <th class="py-2.5 px-3 font-medium">{{ localeStore.t('bio.colMode') }}</th>
                      <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('bio.colForm') }}</th>
                      <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('bio.colSymmetry') }}</th>
                      <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('bio.colTensionDrop') }}</th>
                      <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('bio.colVariance') }}</th>
                      <th class="py-2.5 pl-3 font-medium text-right">{{ localeStore.t('bio.colEstBurn') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--df-border)] tabular-nums">
                    <tr v-if="userStore.sessions.length === 0">
                      <td colspan="7" class="py-8 text-center text-xs text-[var(--df-text-muted)]">
                        {{ localeStore.t('bio.tableEmpty') }}
                      </td>
                    </tr>
                    <tr v-for="sess in userStore.sessions.slice(0, 10)" :key="sess.id" class="text-[var(--df-text)]">
                      <td class="py-3 pr-3 whitespace-nowrap">{{ formatShortDate(sess.completedAtIso) }}</td>
                      <td class="py-3 px-3 text-[var(--df-text-secondary)] whitespace-nowrap">
                        {{ sess.inputMode === 'camera' ? localeStore.t('bio.modeCamera') : localeStore.t('bio.modeSimulated') }}
                      </td>
                      <td class="py-3 px-3 text-right font-mono-tabular">{{ sess.formAccuracy }}%</td>
                      <td class="py-3 px-3 text-right font-mono-tabular text-[var(--df-accent)]">{{ sess.symmetryIndex }}%</td>
                      <td class="py-3 px-3 text-right font-mono-tabular text-emerald-700 dark:text-emerald-300">
                        {{
                          typeof sess.tensionDropPct === 'number'
                            ? `-${sess.tensionDropPct}%`
                            : avgTensionDropPct !== null
                              ? `-${avgTensionDropPct}%`
                              : '—'
                        }}
                      </td>
                      <td class="py-3 px-3 text-right font-mono-tabular">±{{ sess.holdStabilityVariance }}%</td>
                      <td class="py-3 pl-3 text-right font-mono-tabular whitespace-nowrap">{{ Number(sess.estimatedCalories || 0).toFixed(1) }} kcal</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- TAB 2: PERSONAL HOUR-OF-DAY STRAIN HEATMAP -->
          <div
            v-else-if="activeTab === 'heatmap'"
            data-testid="strain-heatmap-panel"
            class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
          >
            <!-- Main 13-Hour Thermal Grid -->
            <div class="lg:col-span-8 rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-5">
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 class="font-display text-base font-semibold text-[var(--df-text)]">
                    {{ localeStore.t('heatmap.title') }}
                  </h3>
                  <p class="mt-0.5 text-xs text-[var(--df-text-secondary)]">
                    {{ localeStore.t('heatmap.subtitle') }}
                  </p>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="opt in heatmapZoneOptions"
                    :key="opt.id"
                    type="button"
                    :data-testid="`heatmap-filter-${opt.id}`"
                    :aria-pressed="heatmapZone === opt.id"
                    :class="[
                      'px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors',
                      heatmapZone === opt.id
                        ? 'bg-[var(--df-surface-soft)] text-[var(--df-text)] border-[var(--df-accent)] font-semibold'
                        : 'bg-transparent text-[var(--df-text-muted)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                    ]"
                    @click="heatmapZone = opt.id"
                  >
                    {{ opt.label }}
                  </button>
                </div>
              </div>

              <!-- 13-Hour Thermal Grid (8a - 8p) -->
              <div class="grid grid-cols-7 sm:grid-cols-13 gap-2 tabular-nums">
                <div
                  v-for="cell in strainHeatmap.buckets"
                  :key="cell.hour"
                  :title="`${cell.label}: ${cell.total}`"
                  :class="[
                    'rounded-xl border py-3 px-1.5 flex flex-col items-center justify-center text-center transition-colors',
                    heatmapCellClass(cell.intensity),
                  ]"
                >
                  <span class="text-[11px] font-medium opacity-80">{{ cell.label }}</span>
                  <span class="mt-1.5 font-mono-tabular text-base font-bold">{{ cell.total }}</span>
                </div>
              </div>

              <!-- Peak Window Callout OR Empty Prompt -->
              <div
                v-if="strainHeatmap.totalMatched > 0"
                class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div class="text-xs space-y-1 tabular-nums">
                  <div class="font-semibold text-[var(--df-text)]">
                    {{
                      localeStore.t('heatmap.peakSummary', {
                        hour: strainHeatmap.peakLabel,
                        count: strainHeatmap.peakCount,
                        zone: localeStore.t(`guardian.zone.${strainHeatmap.topZone}`),
                      })
                    }}
                  </div>
                  <p class="text-[var(--df-text-secondary)]">
                    {{ localeStore.t('heatmap.peakAdvice') }}
                  </p>
                </div>
                <Button variant="primary" size="sm" @click="launchPeakZoneRescue">
                  <Play class="w-3.5 h-3.5 fill-current" />
                  <span>{{ localeStore.t('heatmap.launchRescueBtn') }}</span>
                </Button>
              </div>

              <div
                v-else
                class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div class="text-xs text-[var(--df-text-secondary)] max-w-md leading-relaxed">
                  {{ localeStore.t('heatmap.emptyDesc') }}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  @click="emit('open-guardian', { view: 'monitor' })"
                >
                  <Radar class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                  <span>{{ localeStore.t('heatmap.openGuardianBtn') }}</span>
                </Button>
              </div>
            </div>

            <!-- Stiffness-to-Break Correlation Sidebar Card -->
            <div class="lg:col-span-4 rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-4">
              <div class="text-sm font-semibold text-[var(--df-text)]">
                {{ localeStore.t('heatmap.correlationTitle') }}
              </div>
              <div v-if="stiffnessCorrelation.totalCheckIns > 0" class="space-y-3 text-xs tabular-nums">
                <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 flex items-center justify-between gap-2">
                  <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('heatmap.corrOverall') }}</span>
                  <span class="font-mono-tabular text-lg font-bold text-emerald-700 dark:text-emerald-300">
                    -{{ stiffnessCorrelation.avgOverallRelief }}
                  </span>
                </div>
                <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 flex items-center justify-between gap-2">
                  <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('heatmap.corrActiveDays') }}</span>
                  <span class="font-mono-tabular text-lg font-bold text-[var(--df-accent)]">
                    -{{ stiffnessCorrelation.activeDayAvgRelief }}
                  </span>
                </div>
                <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3.5 flex items-center justify-between gap-2">
                  <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('heatmap.corrLightDays') }}</span>
                  <span class="font-mono-tabular text-lg font-bold text-[var(--df-text)]">
                    -{{ stiffnessCorrelation.lightDayAvgRelief }}
                  </span>
                </div>
              </div>
              <p v-else class="text-xs text-[var(--df-text-muted)] leading-relaxed">
                {{ localeStore.t('heatmap.corrEmpty') }}
              </p>
            </div>
          </div>

          <!-- TAB 3: 7-DAY TARGETED CLINICAL RECOVERY TRACKS -->
          <div v-else data-testid="recovery-tracks-panel" class="space-y-6">
            <!-- Active or Graduated 7-Day Track Card -->
            <div
              v-if="trackSummary"
              data-testid="active-recovery-track-card"
              class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-accent)] p-5 sm:p-6 space-y-5"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div class="text-xs font-semibold text-[var(--df-accent)] uppercase tracking-wider">
                    {{
                      trackSummary.isCompleted
                        ? localeStore.t('tracks.graduatedBadge')
                        : localeStore.t('tracks.activeTrackBadge')
                    }}
                  </div>
                  <h3 class="mt-1 font-display text-lg font-bold text-[var(--df-text)]">
                    {{ localeStore.t(`tracks.${trackSummary.track.id}.name`) }}
                  </h3>
                  <p class="mt-1 text-xs text-[var(--df-text-secondary)] max-w-2xl leading-relaxed">
                    {{ localeStore.t(`tracks.${trackSummary.track.id}.desc`) }}
                  </p>
                </div>

                <div class="text-right tabular-nums">
                  <div class="font-mono-tabular text-xl font-bold text-[var(--df-accent)]">
                    {{ localeStore.t('tracks.dayProgress', { done: trackSummary.completedDaysCount, total: 7 }) }}
                  </div>
                  <div class="text-xs text-[var(--df-text-muted)] mt-0.5">
                    {{
                      localeStore.t('tracks.stiffnessDeltaLine', {
                        before: trackSummary.state.baselineStiffness,
                        now: trackSummary.state.latestStiffness,
                      })
                    }}
                  </div>
                </div>
              </div>

              <Progress :value="trackSummary.progressPct" :label="localeStore.t(`tracks.${trackSummary.track.id}.name`)" />

              <!-- 7-Day Roadmap Grid -->
              <div class="grid grid-cols-7 gap-2 tabular-nums">
                <div
                  v-for="dayPlan in trackSummary.track.days"
                  :key="dayPlan.day"
                  :class="[
                    'rounded-xl border py-3 px-2 text-center',
                    dayPlan.day <= trackSummary.completedDaysCount
                      ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-800 dark:text-emerald-200'
                      : dayPlan.day === trackSummary.currentDayNumber && !trackSummary.isCompleted
                        ? 'bg-[var(--df-surface-soft)] border-[var(--df-accent)] text-[var(--df-text)] font-semibold'
                        : 'bg-[var(--df-surface-soft)] border-[var(--df-border)] text-[var(--df-text-muted)]',
                  ]"
                >
                  <div class="text-xs font-medium">D{{ dayPlan.day }}</div>
                  <div class="mt-1.5 flex justify-center">
                    <CheckCircle2
                      v-if="dayPlan.day <= trackSummary.completedDaysCount"
                      class="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                    />
                    <span v-else class="text-xs font-mono-tabular">
                      {{ dayPlan.day === trackSummary.currentDayNumber ? '●' : '·' }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- Graduation Summary OR Active Day Actions -->
              <div
                v-if="trackSummary.isCompleted"
                class="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-500/35 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div class="flex items-center gap-2.5 text-xs text-emerald-950 dark:text-emerald-100">
                  <Trophy class="w-5 h-5 text-amber-500 shrink-0" />
                  <span>
                    {{
                      localeStore.t('tracks.graduationSummary', {
                        delta: Math.max(0, trackSummary.stiffnessDelta),
                      })
                    }}
                  </span>
                </div>
                <Button variant="outline" size="sm" @click="proWorkspaceStore.clearActiveTrack()">
                  <span>{{ localeStore.t('tracks.pickNextBtn') }}</span>
                </Button>
              </div>

              <div v-else class="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div class="flex flex-wrap items-center gap-2.5">
                  <Button
                    variant="primary"
                    size="sm"
                    data-testid="track-start-today-btn"
                    @click="handleStartActiveTrackDay"
                  >
                    <Play class="w-3.5 h-3.5 fill-current" />
                    <span>
                      {{ localeStore.t('tracks.startDayBtn', { day: trackSummary.currentDayNumber }) }}
                    </span>
                  </Button>
                  <Button
                    v-if="!trackSummary.todayCompleted"
                    variant="outline"
                    size="sm"
                    data-testid="track-checkin-day-btn"
                    @click="handleQuickCompleteTrackDay"
                  >
                    <CheckCircle2 class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                    <span>{{ localeStore.t('tracks.logDayDoneBtn') }}</span>
                  </Button>
                </div>

                <!-- Live Stiffness Re-check (1-5) -->
                <div class="flex items-center gap-1.5 text-xs">
                  <span class="text-[var(--df-text-muted)]">{{ localeStore.t('tracks.recheckStiffnessLabel') }}</span>
                  <button
                    v-for="lvl in [1, 2, 3, 4, 5]"
                    :key="lvl"
                    type="button"
                    :aria-pressed="trackSummary.state.latestStiffness === lvl"
                    :class="[
                      'h-8 w-8 rounded-lg border text-xs font-mono-tabular font-semibold cursor-pointer transition-colors',
                      trackSummary.state.latestStiffness === lvl
                        ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] border-[var(--df-accent)]'
                        : 'bg-[var(--df-surface-soft)] text-[var(--df-text-secondary)] border-[var(--df-border)]',
                    ]"
                    @click="proWorkspaceStore.updateTrackStiffness(lvl)"
                  >
                    {{ lvl }}
                  </button>
                </div>
              </div>
            </div>

            <!-- Choose / Switch Clinical Recovery Track -->
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 class="text-sm font-semibold text-[var(--df-text)]">
                    {{ localeStore.t('tracks.catalogHeading') }}
                  </h3>
                  <p class="text-xs text-[var(--df-text-muted)] mt-0.5">
                    {{ localeStore.t('tracks.catalogSub') }}
                  </p>
                </div>
                <div class="flex items-center gap-1.5 text-xs">
                  <span class="text-[var(--df-text-muted)]">{{ localeStore.t('tracks.baselineStiffnessLabel') }}</span>
                  <button
                    v-for="lvl in [1, 2, 3, 4, 5]"
                    :key="lvl"
                    type="button"
                    :aria-pressed="baselineStiffnessChoice === lvl"
                    :class="[
                      'h-8 w-8 rounded-lg border text-xs font-mono-tabular font-semibold cursor-pointer transition-colors',
                      baselineStiffnessChoice === lvl
                        ? 'bg-[var(--df-surface)] text-[var(--df-text)] border-[var(--df-accent)]'
                        : 'bg-transparent text-[var(--df-text-muted)] border-[var(--df-border)]',
                    ]"
                    @click="baselineStiffnessChoice = lvl"
                  >
                    {{ lvl }}
                  </button>
                </div>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div
                  v-for="track in CLINICAL_RECOVERY_TRACKS"
                  :key="track.id"
                  :data-testid="`recovery-track-card-${track.id}`"
                  class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div class="flex items-center justify-between gap-2 text-xs text-[var(--df-text-muted)] tabular-nums">
                      <span>{{ localeStore.t('tracks.durationMeta', { min: track.dailyMinutes }) }}</span>
                      <span
                        v-if="proWorkspaceStore.completedTrackIds.includes(track.id)"
                        class="text-emerald-700 dark:text-emerald-300 font-semibold"
                      >
                        {{ localeStore.t('tracks.completedTag') }}
                      </span>
                    </div>
                    <h4 class="mt-1.5 font-display text-base font-semibold text-[var(--df-text)]">
                      {{ localeStore.t(`tracks.${track.id}.name`) }}
                    </h4>
                    <p class="mt-1.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
                      {{ localeStore.t(`tracks.${track.id}.desc`) }}
                    </p>
                  </div>

                  <Button
                    :variant="proWorkspaceStore.activeTrack?.trackId === track.id ? 'secondary' : 'outline'"
                    size="sm"
                    class="w-full"
                    :data-testid="`enroll-track-${track.id}`"
                    :disabled="proWorkspaceStore.activeTrack?.trackId === track.id"
                    @click="handleEnrollTrack(track.id)"
                  >
                    <span>
                      {{
                        proWorkspaceStore.activeTrack?.trackId === track.id
                          ? localeStore.t('tracks.activeBtn')
                          : localeStore.t('tracks.enrollBtn')
                      }}
                    </span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>

      <!-- Privacy Footer -->
      <div class="mt-auto pt-2 flex items-center gap-2 text-xs text-[var(--df-text-muted)]">
        <ShieldCheck class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
        <span>{{ localeStore.t('bio.privacyFooter') }}</span>
      </div>
    </div>
  </section>
</template>
