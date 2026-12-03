<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import {
  Radar,
  Camera,
  SlidersHorizontal,
  Volume2,
  ShieldCheck,
  Lock,
  Unlock,
  Play,
  Pause,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ScanFace,
  Eye,
  Clock,
  BellRing,
  Monitor,
  Laptop,
  ArrowUpDown,
  Sliders,
  PictureInPicture2,
  Plus,
  Trash2,
} from 'lucide-vue-next';
import WorkspaceTopBar from '../ui/WorkspaceTopBar.vue';
import Button from '../ui/Button.vue';
import Switch from '../ui/Switch.vue';
import Progress from '../ui/Progress.vue';
import GuardianCameraOverlay from './GuardianCameraOverlay.vue';
import GuardianCalibrationOverlay from './GuardianCalibrationOverlay.vue';
import WorkstationAuditPanel from './WorkstationAuditPanel.vue';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useShopStore } from '../../stores/shopStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useProWorkspaceStore } from '../../stores/proWorkspaceStore.js';
import { soundEngine } from '../../services/soundEngine.js';
import { GUARDIAN_SENSITIVITY_OPTIONS } from '../../services/postureGuardian.js';
import { formatEyeCountdown } from '../../services/eyeTherapyEngine.js';
import { DESK_PROFILE_PRESETS } from '../../services/proWorkspace.js';

const props = defineProps({
  initialView: {
    type: String,
    default: 'monitor', // 'monitor' | 'audit'
  },
});

const emit = defineEmits([
  'close',
  'launch-rescue',
  'open-waitlist',
  'open-game-room',
  'open-analytics',
  'open-shop',
  'open-feedback',
]);

const guardianStore = useGuardianStore();
const userStore = useUserStore();
const shopStore = useShopStore();
const localeStore = useLocaleStore();
const proWorkspaceStore = useProWorkspaceStore();

const activeView = ref(props.initialView === 'audit' ? 'audit' : 'monitor');
const quickSaveOpen = ref(false);
const quickProfileName = ref('');
const quickProfilePreset = ref('monitor');

watch(
  () => props.initialView,
  (nextView) => {
    activeView.value = nextView === 'audit' ? 'audit' : 'monitor';
    quickSaveOpen.value = false;
  }
);

onUnmounted(() => {
  guardianStore.setPreviewVisible(false);
});

const hasGuardianAccess = computed(() => userStore.hasProAccess);

async function handleUnlockTrial() {
  const ok = await shopStore.startFreeTrial();
  if (ok) {
    soundEngine.playStageComplete();
  }
}

const driftOptions = computed(() => [
  { id: 'aligned', label: localeStore.t('guardian.driftAligned') },
  { id: 'shoulders', label: localeStore.t('guardian.driftShoulders') },
  { id: 'neck', label: localeStore.t('guardian.driftNeck') },
  { id: 'lean', label: localeStore.t('guardian.driftLean') },
  { id: 'distance', label: localeStore.t('guardian.driftDistance') },
]);

const metricRows = computed(() => [
  {
    id: 'shoulders',
    label: localeStore.t('guardian.metricShoulders'),
    pct: guardianStore.shoulderCreepPct,
    sub: '',
  },
  {
    id: 'neck',
    label: localeStore.t('guardian.metricNeck'),
    pct: guardianStore.forwardHeadPct,
    sub: '',
  },
  {
    id: 'lean',
    label: localeStore.t('guardian.metricLean'),
    pct: guardianStore.asymmetricLeanPct,
    sub: '',
  },
  {
    id: 'distance',
    label: localeStore.t('guardian.metricDistance'),
    pct: guardianStore.screenDistanceCreepPct,
    sub: localeStore.t(`guardian.distanceStatus.${guardianStore.screenDistanceStatus}`),
  },
]);

function meterColorClass(pct) {
  if (pct >= 52) return 'text-rose-600 dark:text-rose-400';
  if (pct >= 28) return 'text-amber-700 dark:text-amber-300';
  return 'text-emerald-700 dark:text-emerald-300';
}

function meterFillClass(pct) {
  if (pct >= 52) return 'bg-rose-500 dark:bg-rose-400';
  if (pct >= 28) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-emerald-500 dark:bg-emerald-400';
}

function deskPresetIcon(preset) {
  if (preset === 'laptop') return Laptop;
  if (preset === 'standing') return ArrowUpDown;
  if (preset === 'custom') return Sliders;
  return Monitor;
}

async function handleSelectDeskProfile(profile) {
  const selected = await proWorkspaceStore.selectDeskProfile(profile.id);
  if (selected) {
    guardianStore.applyDeskProfile(selected);
  }
}

async function handleQuickSaveProfile() {
  const name =
    quickProfileName.value.trim() ||
    localeStore.t(`deskProfiles.preset.${quickProfilePreset.value}`);
  const res = await proWorkspaceStore.saveDeskProfile({
    name,
    preset: quickProfilePreset.value,
    baseline: guardianStore.baseline,
  });
  if (res.ok && res.profile) {
    guardianStore.applyDeskProfile(res.profile);
    quickProfileName.value = '';
    quickSaveOpen.value = false;
    soundEngine.playRepComplete(1);
  }
}

async function handleDeleteDeskProfile(profileId) {
  const ok = await proWorkspaceStore.deleteDeskProfile(profileId);
  if (ok && proWorkspaceStore.activeDeskProfile) {
    guardianStore.applyDeskProfile(proWorkspaceStore.activeDeskProfile);
  }
}

async function handleTogglePip() {
  await guardianStore.togglePip({
    onReset: launchRescue,
    resetLabel: localeStore.t('pip.resetBtn'),
  });
}

function formatEpisodeTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString(localeStore.locale === 'my' ? 'my-MM' : undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Now';
  }
}

function launchRescue() {
  const rescue = guardianStore.alertRescue || {
    protocolId: 'daily-desk-relief',
    stageId: 'shrug-drop',
  };
  guardianStore.dismissAlert();
  emit('close');
  emit('launch-rescue', rescue);
}

const eyeCountdownText = computed(() => formatEyeCountdown(guardianStore.eyeNextBreakSec));

function takeEyeRestNow() {
  guardianStore.startHorizonRest();
}
</script>

<template>
  <section
    class="fixed inset-0 z-30 w-full h-full overflow-y-auto bg-[var(--df-bg)] text-[var(--df-text)]"
    :aria-label="localeStore.t('guardian.title')"
    data-testid="guardian-page"
  >
    <!-- Serene Studio Backdrop matching Game Room -->
    <div
      class="fixed inset-0 pointer-events-none bg-gradient-to-br from-[#E6F2EE] via-[#F2F7F5] to-[#DCECE6] dark:from-[#091419] dark:via-[#0D1E24] dark:to-[#12272D]"
    />

    <div class="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-5 sm:py-7 pb-20 flex flex-col gap-6 min-h-full">
      <!-- Unified Full-Page Workspace Navigation Bar -->
      <WorkspaceTopBar
        active-page="guardian"
        back-test-id="guardian-back-home"
        @back-home="emit('close')"
        @open-game-room="emit('open-game-room')"
        @open-analytics="emit('open-analytics')"
        @open-shop="emit('open-shop')"
        @open-feedback="emit('open-feedback', { source: 'workspace', area: 'posture_guardian' })"
      >
        <template #actions>
          <Button
            v-if="hasGuardianAccess"
            :variant="guardianStore.pipMode !== 'off' ? 'secondary' : 'outline'"
            size="sm"
            data-testid="guardian-pip-btn"
            @click="handleTogglePip"
          >
            <PictureInPicture2 class="w-3.5 h-3.5 text-[var(--df-accent)]" />
            <span>
              {{
                guardianStore.pipMode !== 'off'
                  ? localeStore.t('pip.closeBtn')
                  : localeStore.t('pip.openBtn')
              }}
            </span>
          </Button>
        </template>
      </WorkspaceTopBar>

      <!-- Page Header & Zero-Pill Live Telemetry Strip -->
      <div class="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div class="max-w-2xl">
          <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--df-text)]">
            {{ localeStore.t('guardian.title') }}
          </h1>
          <p class="mt-1.5 text-sm text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('guardian.desc') }}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[var(--df-text-secondary)] tabular-nums">
          <span
            class="inline-flex items-center gap-1.5"
            :class="guardianStore.active ? 'text-emerald-700 dark:text-emerald-300 font-semibold' : ''"
          >
            <Radar class="w-3.5 h-3.5 text-[var(--df-accent)]" />
            <span>
              {{
                guardianStore.active
                  ? localeStore.t('guardian.statusWatching')
                  : localeStore.t('guardian.statusPaused')
              }}
            </span>
          </span>
          <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
          <span>{{ proWorkspaceStore.activeDeskProfile?.name || 'Main Desk' }}</span>
          <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
          <span class="font-mono-tabular">
            {{ localeStore.t('eyeGuard.nextBreakLabel') }}
            {{ guardianStore.eyeGuardEnabled ? eyeCountdownText : '20:00' }}
          </span>
        </div>
      </div>

      <!-- PRO LOCKED STATE: Spacious 2-Column Split (Pro Trial Hero + Always-Free Eye Guard) -->
      <div
        v-if="!hasGuardianAccess"
        class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div class="lg:col-span-7 rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-6 sm:p-8 text-center">
          <div class="mx-auto mb-4 h-12 w-12 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] flex items-center justify-center">
            <Lock class="w-5 h-5 text-[var(--df-accent)]" />
          </div>
          <h2 class="font-display text-lg font-semibold text-[var(--df-text)]">
            {{
              userStore.proAccess.trialExpired
                ? localeStore.t('guardian.trialExpiredTitle')
                : localeStore.t('guardian.proLockTitle')
            }}
          </h2>
          <p class="mt-2 mx-auto max-w-lg text-sm text-[var(--df-text-secondary)] leading-relaxed">
            {{
              userStore.proAccess.trialExpired
                ? localeStore.t('guardian.trialExpiredDesc')
                : localeStore.t('guardian.proLockDesc')
            }}
          </p>
          <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Button
              v-if="userStore.proAccess.canStartTrial"
              variant="primary"
              size="md"
              data-testid="guardian-start-trial-btn"
              @click="handleUnlockTrial"
            >
              <Unlock class="w-4 h-4" />
              <span>{{ localeStore.t('guardian.startTrialBtn') }}</span>
            </Button>
            <Button
              :variant="userStore.proAccess.canStartTrial ? 'outline' : 'primary'"
              size="md"
              data-testid="guardian-waitlist-btn"
              @click="emit('open-waitlist', 'posture_guardian')"
            >
              <BellRing class="w-4 h-4" />
              <span>{{ localeStore.t('waitlist.notifyWhenAvailableBtn') }}</span>
            </Button>
          </div>
        </div>

        <!-- Always-Free Opt-In Eye & 20-20-20 Guard Card -->
        <div
          data-testid="eye-guard-card"
          class="lg:col-span-5 rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-4"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3 min-w-0 flex-1">
              <div class="h-10 w-10 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] flex items-center justify-center shrink-0">
                <Eye :class="['w-5 h-5', guardianStore.eyeGuardEnabled ? 'text-[var(--df-accent)]' : 'text-[var(--df-text-muted)]']" />
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--df-text)]">
                  <span>{{ localeStore.t('eyeGuard.cardTitle') }}</span>
                  <span class="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    · {{ localeStore.t('eyeGuard.freeTag') }}
                  </span>
                </div>
                <p class="mt-1 text-xs text-[var(--df-text-secondary)] leading-relaxed">
                  {{ localeStore.t('eyeGuard.cardDesc') }}
                </p>
              </div>
            </div>

            <Switch
              data-testid="eye-guard-toggle"
              :model-value="guardianStore.eyeGuardEnabled"
              :label="localeStore.t('eyeGuard.toggleLabel')"
              @update:model-value="(val) => guardianStore.setEyeGuardEnabled(val)"
            />
          </div>

          <div class="pt-3.5 border-t border-[var(--df-border)] space-y-3">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--df-text-secondary)] tabular-nums">
              <span class="inline-flex items-center gap-1.5">
                <Clock class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                <span>{{ localeStore.t('eyeGuard.nextBreakLabel') }}</span>
                <strong class="font-mono-tabular text-[var(--df-text)]">
                  {{ guardianStore.eyeGuardEnabled ? eyeCountdownText : '20:00' }}
                </strong>
              </span>
              <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
              <span>
                {{
                  guardianStore.blinkRatePerMin !== null
                    ? localeStore.t('eyeGuard.blinkRateVal', { rate: guardianStore.blinkRatePerMin })
                    : localeStore.t('eyeGuard.guidedTimerNote')
                }}
              </span>
              <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
              <span>
                {{ localeStore.t('eyeGuard.restsToday', { count: guardianStore.eyeRestsCompletedToday }) }}
              </span>
            </div>

            <Button
              variant="outline"
              size="sm"
              class="w-full sm:w-auto"
              data-testid="guardian-take-eye-rest-btn"
              @click="takeEyeRestNow"
            >
              <Eye class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('eyeGuard.takeRestNowBtn') }}</span>
            </Button>
          </div>
        </div>
      </div>

      <!-- ACTIVE PRO GUARDIAN WORKSPACE -->
      <template v-else>
        <!-- Workspace Mode Switcher + Multi-Desk Profile Bar -->
        <div class="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div
            role="tablist"
            :aria-label="localeStore.t('guardian.workspaceModeAria')"
            class="inline-flex items-center gap-0.5 p-1 rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)] self-start shrink-0"
          >
            <button
              type="button"
              role="tab"
              data-testid="guardian-view-monitor"
              :aria-selected="activeView === 'monitor'"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors',
                activeView === 'monitor'
                  ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="activeView = 'monitor'"
            >
              <Radar class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('guardian.tabMonitor') }}</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="guardian-view-audit"
              :aria-selected="activeView === 'audit'"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors',
                activeView === 'audit'
                  ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="activeView = 'audit'"
            >
              <Monitor class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('guardian.tabAudit') }}</span>
              <span
                v-if="proWorkspaceStore.latestAudit"
                class="font-mono-tabular text-[11px] text-[var(--df-accent)]"
              >
                · {{ proWorkspaceStore.latestAudit.score }}
              </span>
            </button>
          </div>

          <!-- Multi-Desk Calibration Profile Bar -->
          <div
            data-testid="desk-profile-bar"
            class="flex-1 rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)] px-3.5 py-2.5 space-y-2.5"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-medium text-[var(--df-text-muted)] mr-1">
                  {{ localeStore.t('deskProfiles.barLabel') }}
                </span>
                <div
                  v-for="profile in proWorkspaceStore.deskProfiles"
                  :key="profile.id"
                  class="inline-flex items-center rounded-lg border transition-colors"
                  :class="
                    profile.id === proWorkspaceStore.activeDeskProfileId
                      ? 'bg-[var(--df-surface-soft)] border-[var(--df-accent)] text-[var(--df-text)]'
                      : 'bg-transparent border-[var(--df-border)] text-[var(--df-text-secondary)] hover:text-[var(--df-text)]'
                  "
                >
                  <button
                    type="button"
                    :data-testid="`desk-profile-btn-${profile.id}`"
                    :aria-pressed="profile.id === proWorkspaceStore.activeDeskProfileId"
                    class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium cursor-pointer tabular-nums"
                    @click="handleSelectDeskProfile(profile)"
                  >
                    <component :is="deskPresetIcon(profile.preset)" class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                    <span>{{ profile.name }}</span>
                    <span
                      v-if="typeof profile.lastAuditScore === 'number'"
                      class="font-mono-tabular text-[11px] text-[var(--df-text-muted)]"
                    >
                      · {{ profile.lastAuditScore }}
                    </span>
                  </button>
                  <button
                    v-if="proWorkspaceStore.deskProfiles.length > 1"
                    type="button"
                    :aria-label="localeStore.t('deskProfiles.deleteAria', { name: profile.name })"
                    class="pr-1.5 pl-0.5 py-1 text-[var(--df-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    @click="handleDeleteDeskProfile(profile.id)"
                  >
                    <Trash2 class="w-3 h-3" />
                  </button>
                </div>
              </div>

              <button
                v-if="proWorkspaceStore.canAddMoreProfiles"
                type="button"
                data-testid="desk-profile-quick-add-btn"
                class="inline-flex items-center gap-1 text-xs font-medium text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer shrink-0"
                @click="quickSaveOpen = !quickSaveOpen"
              >
                <Plus class="w-3.5 h-3.5" />
                <span>{{ localeStore.t('deskProfiles.addCurrentBtn') }}</span>
              </button>
            </div>

            <!-- Inline Quick-Save Desk Profile Form -->
            <div
              v-if="quickSaveOpen"
              class="pt-2 border-t border-[var(--df-border)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                v-model="quickProfileName"
                type="text"
                maxlength="40"
                data-testid="quick-profile-name-input"
                :placeholder="localeStore.t('deskProfiles.namePlaceholder')"
                class="flex-1 h-8 px-2.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface-soft)] text-xs text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
              />
              <select
                v-model="quickProfilePreset"
                :aria-label="localeStore.t('deskProfiles.presetLabel')"
                class="h-8 px-2 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface-soft)] text-xs text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
              >
                <option v-for="p in DESK_PROFILE_PRESETS" :key="p" :value="p">
                  {{ localeStore.t(`deskProfiles.preset.${p}`) }}
                </option>
              </select>
              <Button
                variant="primary"
                size="sm"
                data-testid="quick-profile-save-btn"
                @click="handleQuickSaveProfile"
              >
                <span>{{ localeStore.t('deskProfiles.saveBtn') }}</span>
              </Button>
            </div>
          </div>
        </div>

        <!-- VIEW B: 60-Second Webcam Workstation Ergonomic Audit -->
        <div
          v-if="activeView === 'audit'"
          class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <div class="lg:col-span-8">
            <WorkstationAuditPanel @profile-saved="activeView = 'monitor'" />
          </div>

          <div class="lg:col-span-4 space-y-5">
            <!-- Always-Free Eye & 20-20-20 Guard Card -->
            <div
              data-testid="eye-guard-card"
              class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-4"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <div class="h-10 w-10 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] flex items-center justify-center shrink-0">
                    <Eye :class="['w-5 h-5', guardianStore.eyeGuardEnabled ? 'text-[var(--df-accent)]' : 'text-[var(--df-text-muted)]']" />
                  </div>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--df-text)]">
                      <span>{{ localeStore.t('eyeGuard.cardTitle') }}</span>
                      <span class="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        · {{ localeStore.t('eyeGuard.freeTag') }}
                      </span>
                    </div>
                    <p class="mt-1 text-xs text-[var(--df-text-secondary)] leading-relaxed">
                      {{ localeStore.t('eyeGuard.cardDesc') }}
                    </p>
                  </div>
                </div>
                <Switch
                  data-testid="eye-guard-toggle"
                  :model-value="guardianStore.eyeGuardEnabled"
                  :label="localeStore.t('eyeGuard.toggleLabel')"
                  @update:model-value="(val) => guardianStore.setEyeGuardEnabled(val)"
                />
              </div>

              <div class="pt-3 border-t border-[var(--df-border)] space-y-3">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--df-text-secondary)] tabular-nums">
                  <span class="inline-flex items-center gap-1.5">
                    <Clock class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                    <strong class="font-mono-tabular text-[var(--df-text)]">
                      {{ guardianStore.eyeGuardEnabled ? eyeCountdownText : '20:00' }}
                    </strong>
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <span>
                    {{ localeStore.t('eyeGuard.restsToday', { count: guardianStore.eyeRestsCompletedToday }) }}
                  </span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  class="w-full"
                  data-testid="guardian-take-eye-rest-btn"
                  @click="takeEyeRestNow"
                >
                  <Eye class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                  <span>{{ localeStore.t('eyeGuard.takeRestNowBtn') }}</span>
                </Button>
              </div>
            </div>
          </div>
        </div>

        <!-- VIEW A: Live Posture & Eye Guardian Studio (Spacious 2-Column Desktop Grid) -->
        <div
          v-else
          class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <!-- LEFT PRIMARY COLUMN (Live Monitor Controls, Wireframe Stage, 4 Strain Meters, Drift Simulator) -->
          <div class="lg:col-span-7 space-y-5">
            <!-- Top Monitor Control Bar -->
            <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-10 w-10 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] flex items-center justify-center shrink-0">
                  <Radar :class="['w-5 h-5', guardianStore.active ? 'text-[var(--df-accent)]' : 'text-[var(--df-text-muted)]']" />
                </div>
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--df-text)]">
                    <span>
                      {{
                        guardianStore.calibrationGateActive
                          ? localeStore.t('guardian.calTitle')
                          : guardianStore.calibrating
                            ? localeStore.t('guardian.statusCalibrating')
                            : guardianStore.active
                              ? localeStore.t('guardian.statusWatching')
                              : localeStore.t('guardian.statusPaused')
                      }}
                    </span>
                    <span v-if="guardianStore.active" class="text-xs font-normal text-[var(--df-text-muted)]">
                      ·
                      {{
                        guardianStore.mode === 'camera'
                          ? localeStore.t('guardian.modeCamera')
                          : localeStore.t('guardian.modeSimulated')
                      }}
                    </span>
                  </div>
                  <p v-if="guardianStore.cameraError" class="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                    {{ guardianStore.cameraError }}
                  </p>
                  <p v-else-if="guardianStore.active" class="text-xs text-[var(--df-text-muted)] mt-0.5 tabular-nums">
                    {{ localeStore.t(`guardian.zone.${guardianStore.dominantZone}`) }}
                    · {{ localeStore.t(`guardian.severity.${guardianStore.severity}`) }}
                  </p>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <Button
                  v-if="!guardianStore.active && !guardianStore.calibrating && !guardianStore.calibrationGateActive"
                  variant="primary"
                  size="sm"
                  data-testid="guardian-start-cam-btn"
                  @click="guardianStore.openCalibrationOverlay('camera')"
                >
                  <Camera class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('guardian.startCameraBtn') }}</span>
                </Button>
                <Button
                  v-if="!guardianStore.active && !guardianStore.calibrating && !guardianStore.calibrationGateActive"
                  variant="outline"
                  size="sm"
                  data-testid="guardian-calibrate-sim-btn"
                  @click="guardianStore.openCalibrationOverlay('simulated')"
                >
                  <ScanFace class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('guardian.calibrateBtn') }}</span>
                </Button>
                <Button
                  v-if="!guardianStore.active && !guardianStore.calibrating && !guardianStore.calibrationGateActive"
                  variant="ghost"
                  size="sm"
                  data-testid="guardian-start-sim-btn"
                  @click="guardianStore.startSimulatedMonitor('aligned')"
                >
                  <Play class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('guardian.startSimBtn') }}</span>
                </Button>
                <Button
                  v-if="guardianStore.active && !guardianStore.calibrating"
                  variant="outline"
                  size="sm"
                  data-testid="guardian-recalibrate-btn"
                  @click="guardianStore.openCalibrationOverlay(guardianStore.mode)"
                >
                  <RefreshCw class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('guardian.recalibrateBtn') }}</span>
                </Button>
                <Button
                  v-if="guardianStore.active || guardianStore.calibrating || guardianStore.calibrationGateActive"
                  variant="secondary"
                  size="sm"
                  @click="guardianStore.stopMonitor()"
                >
                  <Pause class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('guardian.stopBtn') }}</span>
                </Button>
              </div>
            </div>

            <!-- Calibration Progress Bar -->
            <div v-if="guardianStore.calibrating" class="space-y-1.5">
              <Progress :value="guardianStore.calibrationPct" :label="localeStore.t('guardian.statusCalibrating')" />
            </div>

            <!-- Pre-Start Posture Calibration Wireframe Overlay OR Live Camera Overlay -->
            <GuardianCalibrationOverlay
              v-if="guardianStore.calibrationGateActive"
              :open="true"
            />
            <GuardianCameraOverlay
              v-else
              :open="true"
              @launch-rescue="launchRescue"
            />

            <!-- Active Whisper Alert Banner -->
            <div
              v-if="guardianStore.alertActive"
              data-testid="guardian-alert-banner"
              class="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-500/45 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div class="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertCircle class="w-5 h-5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <div class="text-sm font-semibold text-[var(--df-text)]">
                    {{
                      localeStore.t('guardian.alertBannerTitle', {
                        zone: localeStore.t(`guardian.zone.${guardianStore.alertZone || 'shoulders'}`),
                      })
                    }}
                  </div>
                  <p class="text-xs text-[var(--df-text-secondary)] mt-0.5 leading-relaxed">
                    {{ localeStore.t('guardian.alertBannerDesc') }}
                  </p>
                </div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <Button variant="primary" size="sm" data-testid="guardian-launch-rescue-btn" @click="launchRescue">
                  <Play class="w-3.5 h-3.5 fill-current" />
                  <span>{{ localeStore.t('guardian.launchRescueBtn') }}</span>
                </Button>
                <Button variant="ghost" size="sm" @click="guardianStore.dismissAlert()">
                  <span>{{ localeStore.t('guardian.homeAlertDismiss') }}</span>
                </Button>
              </div>
            </div>

            <!-- 4 Live Biomechanical & Pro Eye Distance Meters -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                v-for="row in metricRows"
                :key="row.id"
                :data-testid="`guardian-metric-${row.id}`"
                class="rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)] p-3.5"
              >
                <div class="flex items-center justify-between gap-2 text-xs">
                  <span class="text-[var(--df-text-secondary)] font-medium truncate">{{ row.label }}</span>
                  <span :class="['font-mono-tabular font-semibold shrink-0', meterColorClass(row.pct)]">
                    {{ row.pct }}%
                  </span>
                </div>
                <div class="mt-2.5 h-2 w-full rounded-full bg-slate-200 dark:bg-[#142229] overflow-hidden">
                  <div
                    :class="['h-full rounded-full transition-[width] duration-150', meterFillClass(row.pct)]"
                    :style="{ width: `${row.pct}%` }"
                  />
                </div>
                <div v-if="row.sub" class="mt-1.5 text-[11px] text-[var(--df-text-muted)] truncate">
                  {{ row.sub }}
                </div>
              </div>
            </div>

            <!-- Sustained Strain Progress toward Whisper Cue -->
            <div
              v-if="guardianStore.active"
              class="rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4 space-y-2 tabular-nums"
            >
              <div class="flex items-center justify-between text-xs text-[var(--df-text-secondary)]">
                <span>
                  {{
                    localeStore.t('guardian.sustainedLabel', {
                      sec: guardianStore.sustainedStrainSec,
                      limit: guardianStore.sensitivitySec,
                    })
                  }}
                </span>
                <span class="font-mono-tabular font-semibold text-[var(--df-text)]">
                  {{ guardianStore.progressToAlertPct }}%
                </span>
              </div>
              <Progress :value="guardianStore.progressToAlertPct" :label="localeStore.t('guardian.sensitivityLabel')" />
            </div>

            <!-- Interactive Drift Demo Switcher (Works Zero-Webcam!) -->
            <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-4 space-y-2.5">
              <div class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('guardian.simDriftHeading') }}
              </div>
              <div class="flex flex-wrap gap-2">
                <button
                  v-for="opt in driftOptions"
                  :key="opt.id"
                  type="button"
                  :data-testid="`guardian-drift-${opt.id}`"
                  :aria-pressed="guardianStore.active && guardianStore.mode === 'simulated' && guardianStore.simDrift === opt.id"
                  :class="[
                    'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                    guardianStore.active && guardianStore.mode === 'simulated' && guardianStore.simDrift === opt.id
                      ? 'bg-emerald-50 dark:bg-[#192D34] text-[var(--df-text)] border-[var(--df-accent)] font-semibold'
                      : 'bg-[var(--df-surface-soft)] text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                  ]"
                  @click="guardianStore.setSimDrift(opt.id)"
                >
                  {{ opt.label }}
                </button>
              </div>
            </div>
          </div>

          <!-- RIGHT SECONDARY COLUMN (Always-Free Eye Guard, Sensitivity & Audio, Recent Strain Log) -->
          <div class="lg:col-span-5 space-y-5">
            <!-- Always-Free Opt-In Eye & 20-20-20 Guard Card -->
            <div
              data-testid="eye-guard-card"
              class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-4"
            >
              <div class="flex items-start justify-between gap-3">
                <div class="flex items-start gap-3 min-w-0 flex-1">
                  <div class="h-10 w-10 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] flex items-center justify-center shrink-0">
                    <Eye :class="['w-5 h-5', guardianStore.eyeGuardEnabled ? 'text-[var(--df-accent)]' : 'text-[var(--df-text-muted)]']" />
                  </div>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-[var(--df-text)]">
                      <span>{{ localeStore.t('eyeGuard.cardTitle') }}</span>
                      <span class="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                        · {{ localeStore.t('eyeGuard.freeTag') }}
                      </span>
                    </div>
                    <p class="mt-1 text-xs text-[var(--df-text-secondary)] leading-relaxed">
                      {{ localeStore.t('eyeGuard.cardDesc') }}
                    </p>
                  </div>
                </div>

                <Switch
                  data-testid="eye-guard-toggle"
                  :model-value="guardianStore.eyeGuardEnabled"
                  :label="localeStore.t('eyeGuard.toggleLabel')"
                  @update:model-value="(val) => guardianStore.setEyeGuardEnabled(val)"
                />
              </div>

              <div class="pt-3.5 border-t border-[var(--df-border)] space-y-3">
                <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--df-text-secondary)] tabular-nums">
                  <span class="inline-flex items-center gap-1.5">
                    <Clock class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                    <span>{{ localeStore.t('eyeGuard.nextBreakLabel') }}</span>
                    <strong class="font-mono-tabular text-[var(--df-text)]">
                      {{ guardianStore.eyeGuardEnabled ? eyeCountdownText : '20:00' }}
                    </strong>
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <span>
                    {{
                      guardianStore.blinkRatePerMin !== null
                        ? localeStore.t('eyeGuard.blinkRateVal', { rate: guardianStore.blinkRatePerMin })
                        : localeStore.t('eyeGuard.guidedTimerNote')
                    }}
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <span>
                    {{ localeStore.t('eyeGuard.restsToday', { count: guardianStore.eyeRestsCompletedToday }) }}
                  </span>
                </div>

                <Button
                  variant="outline"
                  size="sm"
                  class="w-full sm:w-auto"
                  data-testid="guardian-take-eye-rest-btn"
                  @click="takeEyeRestNow"
                >
                  <Eye class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                  <span>{{ localeStore.t('eyeGuard.takeRestNowBtn') }}</span>
                </Button>
              </div>
            </div>

            <!-- Sensitivity & Whisper Audio Controls -->
            <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5 space-y-4">
              <div class="space-y-2.5">
                <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--df-text)]">
                  <SlidersHorizontal class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                  <span>{{ localeStore.t('guardian.sensitivityLabel') }}</span>
                </div>
                <div class="flex items-center gap-1.5">
                  <button
                    v-for="opt in GUARDIAN_SENSITIVITY_OPTIONS"
                    :key="opt.id"
                    type="button"
                    :aria-pressed="guardianStore.sensitivitySec === opt.sec"
                    :class="[
                      'flex-1 px-2.5 py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors tabular-nums',
                      guardianStore.sensitivitySec === opt.sec
                        ? 'bg-[var(--df-surface-soft)] text-[var(--df-text)] border-[var(--df-accent)] font-semibold'
                        : 'bg-transparent text-[var(--df-text-muted)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                    ]"
                    @click="guardianStore.setSensitivity(opt.sec)"
                  >
                    {{ localeStore.t(`guardian.sens${opt.id}`) }}
                  </button>
                </div>
              </div>

              <div class="pt-4 border-t border-[var(--df-border)] flex items-center justify-between gap-3">
                <div class="flex items-center gap-2 text-xs font-medium text-[var(--df-text)]">
                  <Volume2 class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
                  <span>{{ localeStore.t('guardian.audioCueLabel') }}</span>
                </div>
                <Switch
                  :model-value="guardianStore.audioCueEnabled"
                  :label="localeStore.t('guardian.audioCueLabel')"
                  @update:model-value="(val) => guardianStore.setAudioCueEnabled(val)"
                />
              </div>
            </div>

            <!-- Local Strain Episode Log -->
            <div class="rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] p-5">
              <div class="text-xs font-semibold text-[var(--df-text)] mb-3">
                {{ localeStore.t('guardian.episodesHeading', { count: guardianStore.episodes.length }) }}
              </div>
              <p v-if="guardianStore.episodes.length === 0" class="text-xs text-[var(--df-text-muted)] leading-relaxed">
                {{ localeStore.t('guardian.episodesEmpty') }}
              </p>
              <ul v-else class="divide-y divide-[var(--df-border)] text-xs tabular-nums">
                <li
                  v-for="ep in guardianStore.episodes.slice(0, 8)"
                  :key="ep.id"
                  class="py-2.5 flex items-center justify-between gap-2 text-[var(--df-text-secondary)]"
                >
                  <span class="inline-flex items-center gap-2 text-[var(--df-text)] font-medium">
                    <CheckCircle2 class="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                    <span>{{ localeStore.t(`guardian.zone.${ep.zone}`) }}</span>
                  </span>
                  <span class="font-mono-tabular text-[11px]">
                    {{ ep.peakPct }}% · {{ ep.durationSec }}s · {{ formatEpisodeTime(ep.timestampIso) }}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </template>

      <!-- Privacy Footer -->
      <div class="mt-auto pt-2 flex items-center gap-2 text-xs text-[var(--df-text-muted)]">
        <ShieldCheck class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
        <span>{{ localeStore.t('guardian.privacyNote') }}</span>
      </div>
    </div>
  </section>
</template>
