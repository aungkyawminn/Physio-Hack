<script setup>
import { computed, reactive, ref, watch } from 'vue';
import {
  Shield,
  LayoutDashboard,
  Sliders,
  Users,
  ShoppingBag,
  RefreshCw,
  ArrowLeft,
  Search,
  RotateCcw,
  Check,
  AlertTriangle,
  Sun,
  Moon,
  Sparkles,
  CloudUpload,
  Lock,
  BellRing,
  Download,
  MessageSquareHeart,
  Star,
  Trash2,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import Switch from '../ui/Switch.vue';
import { useAdminStore } from '../../stores/adminStore.js';
import { useConfigStore } from '../../stores/configStore.js';
import { useShopStore } from '../../stores/shopStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import {
  DEFAULT_GAME_MECHANICS,
  GAME_MECHANICS_SCHEMA,
  OWNER_ADMIN_EMAIL,
  diffGameMechanicsConfig,
  sanitizeGameMechanicsConfig,
} from '../../services/gameConfig.js';
import { evaluateProAccess } from '../../services/entitlements.js';
import { buildWaitlistCsv, WAITLIST_STATUSES } from '../../services/waitlist.js';
import {
  buildFeedbackCsv,
  FEEDBACK_STATUSES,
  FEEDBACK_CATEGORIES,
  FEEDBACK_ADMIN_REPLY_MAX,
} from '../../services/feedback.js';

const adminStore = useAdminStore();
const configStore = useConfigStore();
const shopStore = useShopStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();
const themeStore = useThemeStore();

// Section navigation
const navItems = computed(() => [
  { id: 'overview', label: localeStore.t('admin.navOverview'), icon: LayoutDashboard },
  { id: 'mechanics', label: localeStore.t('admin.navMechanics'), icon: Sliders },
  { id: 'users', label: localeStore.t('admin.navUsers'), icon: Users },
  { id: 'catalog', label: localeStore.t('admin.navCatalog'), icon: ShoppingBag },
  {
    id: 'waitlist',
    label: localeStore.t('admin.navWaitlist'),
    icon: BellRing,
    badgeCount: adminStore.waitlistKpis.newCount,
  },
  {
    id: 'feedback',
    label: localeStore.t('admin.navFeedback'),
    icon: MessageSquareHeart,
    badgeCount: adminStore.feedbackKpis.newCount,
  },
]);

const activeNavLabel = computed(() => {
  const found = navItems.value.find((n) => n.id === adminStore.activeSection);
  return found ? found.label : localeStore.t('admin.navOverview');
});

// Human-readable clinical metadata for each mechanics schema field
const FIELD_META = {
  dailyBreakGoal: {
    label: 'Daily Break Goal',
    hint: 'Micro-breaks needed per day to hit the daily goal bar.',
  },
  xpMultiplier: {
    label: 'XP Reward Multiplier',
    hint: 'Scales XP earned at session completion.',
  },
  sparksMultiplier: {
    label: 'Sparks Reward Multiplier',
    hint: 'Scales wellness Sparks earned per session.',
  },
  hpGraceHours: {
    label: 'Post-Break Energy Grace Window',
    hint: 'Hours after a break before passive desk energy drain starts.',
  },
  hpDrainPerHour: {
    label: 'Daytime Energy Drain Rate',
    hint: 'Body Energy drained per work hour without a desk reset.',
  },
  hpOvernightDrainPerHour: {
    label: 'Overnight Energy Drain Rate',
    hint: 'Gentler energy drain rate applied after 8 hours away.',
  },
  hpFloor: {
    label: 'Minimum Body Energy Floor',
    hint: 'Lowest passive Body Energy so returning workers never feel punished.',
  },
  hpHealPerRep: {
    label: 'Energy Recharge Per Controlled Rep',
    hint: 'Body Energy recharged for each slow, aligned exercise rep.',
  },
  hpHealStageBonus: {
    label: 'Stage Completion Energy Bonus',
    hint: 'Extra Body Energy recharged when finishing a movement stage.',
  },
  hpHealStandingBonus: {
    label: 'Standing Reset Energy Bonus',
    hint: 'Bonus Body Energy awarded for completing the 5s standing glute reset.',
  },
  breathInhaleSec: {
    label: 'Vagal Breath Inhale Duration',
    hint: 'Inhale wave length in seconds for the breathing guide.',
  },
  breathExhaleSec: {
    label: 'Vagal Breath Exhale Duration',
    hint: 'Extended exhale wave length to stimulate vagal downshift.',
  },
  shrugHoldSec: {
    label: 'Autogenic Shrug Hold Time',
    hint: 'Top-of-shrug isometric hold before full trapezius release.',
  },
  jerkSensitivity: {
    label: 'Anti-Jerk Velocity Strictness',
    hint: '1.0x is standard clinical pacing; higher catches rushed motion sooner.',
  },
  guardianDefaultSensitivitySec: {
    label: 'Default Posture Guardian Delay',
    hint: 'Sustained slouch duration before a whisper rescue cue triggers for new users.',
  },
};

const MECHANICS_GROUPS = computed(() => [
  { id: 'hp', title: localeStore.t('admin.mechanicsGroupHp') },
  { id: 'rewards', title: localeStore.t('admin.mechanicsGroupRewards') },
  { id: 'clinical', title: localeStore.t('admin.mechanicsGroupClinical') },
  { id: 'guardian', title: localeStore.t('admin.mechanicsGroupGuardian') },
]);

function fieldsByGroup(groupId) {
  return GAME_MECHANICS_SCHEMA.filter((f) => f.group === groupId);
}

// Mechanics Tuner local draft
const mechanicsDraft = reactive({ ...configStore.mechanics });
const mechanicsNote = ref('');
const confirmResetOpen = ref(false);

watch(
  () => configStore.mechanics,
  (next) => {
    Object.assign(mechanicsDraft, sanitizeGameMechanicsConfig(next));
  },
  { deep: true }
);

const pendingDiffs = computed(() =>
  diffGameMechanicsConfig(mechanicsDraft, configStore.mechanics)
);

const isDifferentFromDefaults = computed(
  () => diffGameMechanicsConfig(configStore.mechanics, DEFAULT_GAME_MECHANICS).length > 0
);

function discardMechanicsDraft() {
  Object.assign(mechanicsDraft, sanitizeGameMechanicsConfig(configStore.mechanics));
  mechanicsNote.value = '';
  confirmResetOpen.value = false;
}

async function handlePublishMechanics() {
  const ok = await adminStore.publishMechanics(mechanicsDraft, mechanicsNote.value.trim());
  if (ok) {
    mechanicsNote.value = '';
    confirmResetOpen.value = false;
  }
}

async function handleConfirmResetDefaults() {
  const ok = await adminStore.resetMechanicsToDefaults();
  if (ok) {
    Object.assign(mechanicsDraft, DEFAULT_GAME_MECHANICS);
    mechanicsNote.value = '';
    confirmResetOpen.value = false;
  }
}

// Overview Audit Log filter
const auditFilter = ref('all'); // 'all' | 'mechanics' | 'users' | 'catalog' | 'roles'
const filteredAuditLogs = computed(() => {
  if (auditFilter.value === 'all') return adminStore.auditLogs;
  return adminStore.auditLogs.filter((log) => {
    if (auditFilter.value === 'mechanics') {
      return log.actionType === 'mechanics_update' || log.actionType === 'mechanics_reset';
    }
    if (auditFilter.value === 'users') {
      return log.actionType === 'user_entitlement_update' || log.actionType === 'user_sparks_adjust';
    }
    if (auditFilter.value === 'catalog') {
      return log.actionType === 'catalog_update';
    }
    if (auditFilter.value === 'roles') {
      return log.actionType === 'admin_role_change';
    }
    if (auditFilter.value === 'waitlist') {
      return log.actionType === 'waitlist_update';
    }
    if (auditFilter.value === 'feedback') {
      return log.actionType === 'feedback_update';
    }
    return true;
  });
});

function formatActionLabel(actionType) {
  const map = {
    mechanics_update: 'Mechanics',
    mechanics_reset: 'Reset Defaults',
    user_entitlement_update: 'User Tier',
    user_sparks_adjust: 'Sparks Grant',
    catalog_update: 'Catalog',
    admin_role_change: 'Admin Role',
    waitlist_update: 'Waitlist',
    feedback_update: 'Feedback',
  };
  return map[actionType] || actionType;
}

function formatTimestamp(iso) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

// Users Directory & Inspector
const userSearch = ref('');
const userFilter = ref('all'); // 'all' | 'pro' | 'free' | 'admins'
const selectedUserId = ref('');

function isUserOwner(user) {
  return (user?.email || '').trim().toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
}

function isUserDelegatedAdmin(user) {
  return Boolean(user?.uid && adminStore.adminUidSet.has(user.uid));
}

function getUserRoleLabel(user) {
  if (isUserOwner(user)) return localeStore.t('admin.roleOwner');
  if (isUserDelegatedAdmin(user)) return localeStore.t('admin.roleAdmin');
  return localeStore.t('admin.roleMember');
}

function getUserProAccess(user) {
  return evaluateProAccess(user?.entitlements);
}

function getUserTierDisplay(user) {
  const access = getUserProAccess(user);
  if (access.isPermanentPro) {
    return { label: localeStore.t('admin.tierPro'), tone: 'text-emerald-700 dark:text-emerald-300' };
  }
  if (access.trialActive) {
    return {
      label: localeStore.t('admin.tierTrial', { days: access.daysRemaining }),
      tone: 'text-amber-700 dark:text-amber-300',
    };
  }
  if (access.trialExpired) {
    return { label: localeStore.t('admin.tierTrialExpired'), tone: 'text-[var(--df-text-muted)]' };
  }
  return { label: localeStore.t('admin.tierFree'), tone: 'text-[var(--df-text-muted)]' };
}

function formatShortDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

const filteredUsers = computed(() => {
  const q = userSearch.value.trim().toLowerCase();
  return adminStore.users.filter((u) => {
    const access = getUserProAccess(u);
    if (userFilter.value === 'pro' && !access.hasPro) return false;
    if (userFilter.value === 'free' && access.hasPro) return false;
    if (userFilter.value === 'admins' && !isUserOwner(u) && !isUserDelegatedAdmin(u)) return false;
    if (!q) return true;
    return (
      (u.displayName || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.uid || '').toLowerCase().includes(q)
    );
  });
});

const selectedUser = computed(
  () => adminStore.users.find((u) => u.uid === selectedUserId.value) || null
);

const selectedUserProAccess = computed(() =>
  selectedUser.value ? getUserProAccess(selectedUser.value) : null
);

const inspectorDraft = reactive({
  isPro: false,
  unlockedInsights: false,
  resetTrial: false,
  coinBalance: 0,
  deskReadinessScore: 85,
  reason: '',
});

watch(
  selectedUser,
  (u) => {
    if (!u) return;
    inspectorDraft.isPro = Boolean(u.entitlements?.isPro);
    inspectorDraft.unlockedInsights = Boolean(u.entitlements?.unlockedInsights);
    inspectorDraft.resetTrial = false;
    inspectorDraft.coinBalance = Number(u.coinBalance) || 0;
    inspectorDraft.deskReadinessScore = Number(u.deskReadinessScore) || 0;
    inspectorDraft.reason = '';
  },
  { immediate: true }
);

function grantSparksQuick(delta) {
  inspectorDraft.coinBalance = Math.max(0, Math.min(1000000, (Number(inspectorDraft.coinBalance) || 0) + delta));
}

async function handleSaveUserInspector() {
  if (!selectedUser.value) return;
  const ok = await adminStore.saveUserSupport(
    selectedUser.value,
    {
      coinBalance: inspectorDraft.coinBalance,
      isPro: inspectorDraft.isPro,
      unlockedInsights: inspectorDraft.unlockedInsights,
      deskReadinessScore: inspectorDraft.deskReadinessScore,
      resetTrial: inspectorDraft.resetTrial,
    },
    inspectorDraft.reason
  );
  if (ok) {
    inspectorDraft.resetTrial = false;
    inspectorDraft.reason = '';
  }
}

async function handleToggleAdminRole(makeAdmin) {
  if (!selectedUser.value) return;
  await adminStore.toggleUserAdminRole(selectedUser.value, makeAdmin);
}

// Sparks Catalog Manager
const catalogCategory = ref('all'); // 'all' | 'protocol' | 'theme' | 'audio'
const catalogDrafts = reactive({});

function hydrateCatalogDrafts() {
  adminStore.mergedCatalog.forEach((item) => {
    catalogDrafts[item.id] = {
      id: item.id,
      name: item.name,
      category: item.category,
      description: item.description || '',
      priceCoins: Number(item.priceCoins) || 0,
      proOnly: Boolean(item.proOnly),
      isActive: item.isActive !== false,
    };
  });
}

watch(
  () => adminStore.mergedCatalog,
  () => {
    hydrateCatalogDrafts();
  },
  { immediate: true, deep: true }
);

const filteredCatalog = computed(() => {
  if (catalogCategory.value === 'all') return adminStore.mergedCatalog;
  return adminStore.mergedCatalog.filter((item) => item.category === catalogCategory.value);
});

const unsyncedCatalogCount = computed(
  () => adminStore.mergedCatalog.filter((item) => !item.syncedInCloud).length
);

function isCatalogRowDirty(item) {
  const d = catalogDrafts[item.id];
  if (!d) return false;
  return (
    Number(d.priceCoins) !== Number(item.priceCoins) ||
    Boolean(d.proOnly) !== Boolean(item.proOnly) ||
    Boolean(d.isActive) !== Boolean(item.isActive !== false)
  );
}

async function handleSaveCatalogRow(item) {
  const d = catalogDrafts[item.id];
  if (!d) return;
  await adminStore.saveCatalogItem(d);
}

// Pro Pass Waitlist Leads Manager
const waitlistSearch = ref('');
const waitlistStatusFilter = ref('all'); // 'all' | 'new' | 'contacted' | 'invited' | 'archived'
const selectedLeadId = ref('');

const filteredWaitlistLeads = computed(() => {
  const q = waitlistSearch.value.trim().toLowerCase();
  return adminStore.waitlistLeads.filter((lead) => {
    const status = lead.status || 'new';
    if (waitlistStatusFilter.value !== 'all' && status !== waitlistStatusFilter.value) return false;
    if (!q) return true;
    return (
      (lead.displayName || '').toLowerCase().includes(q) ||
      (lead.email || '').toLowerCase().includes(q) ||
      (lead.note || '').toLowerCase().includes(q) ||
      (lead.adminNote || '').toLowerCase().includes(q)
    );
  });
});

const selectedLead = computed(
  () => adminStore.waitlistLeads.find((lead) => lead.uid === selectedLeadId.value) || null
);

const leadInspectorDraft = reactive({
  status: 'new',
  adminNote: '',
});

watch(
  selectedLead,
  (lead) => {
    if (!lead) return;
    leadInspectorDraft.status = lead.status || 'new';
    leadInspectorDraft.adminNote = lead.adminNote || '';
  },
  { immediate: true }
);

function getWaitlistStatusTone(status) {
  if (status === 'invited') return 'text-emerald-700 dark:text-emerald-300';
  if (status === 'contacted') return 'text-sky-700 dark:text-sky-300';
  if (status === 'archived') return 'text-[var(--df-text-muted)]';
  return 'text-amber-700 dark:text-amber-300';
}

async function handleSaveWaitlistReview() {
  if (!selectedLead.value) return;
  await adminStore.saveWaitlistLeadReview(selectedLead.value, {
    status: leadInspectorDraft.status,
    adminNote: leadInspectorDraft.adminNote,
  });
}

function handleExportWaitlistCsv() {
  const csv = buildWaitlistCsv(filteredWaitlistLeads.value);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `physio-hack-pro-waitlist-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}

// User Reviews & Feedback Triage
const feedbackSearch = ref('');
const feedbackStatusFilter = ref('all');
const feedbackCategoryFilter = ref('all');
const selectedFeedbackId = ref('');
const confirmDeleteFeedback = ref(false);

const filteredFeedbackItems = computed(() => {
  const q = feedbackSearch.value.trim().toLowerCase();
  return adminStore.feedbackItems.filter((item) => {
    const status = item.status || 'new';
    const category = item.category || 'praise';
    if (feedbackStatusFilter.value !== 'all' && status !== feedbackStatusFilter.value) return false;
    if (feedbackCategoryFilter.value !== 'all' && category !== feedbackCategoryFilter.value) return false;
    if (!q) return true;
    return (
      (item.displayName || '').toLowerCase().includes(q) ||
      (item.email || '').toLowerCase().includes(q) ||
      (item.message || '').toLowerCase().includes(q) ||
      (item.adminReply || '').toLowerCase().includes(q) ||
      (item.area || '').toLowerCase().includes(q)
    );
  });
});

const selectedFeedback = computed(
  () => adminStore.feedbackItems.find((item) => item.id === selectedFeedbackId.value) || null
);

const feedbackInspectorDraft = reactive({
  status: 'new',
  adminReply: '',
});

watch(
  selectedFeedback,
  (item) => {
    confirmDeleteFeedback.value = false;
    if (!item) return;
    feedbackInspectorDraft.status = item.status || 'new';
    feedbackInspectorDraft.adminReply = item.adminReply || '';
  },
  { immediate: true }
);

function getFeedbackStatusTone(status) {
  if (status === 'resolved') return 'text-emerald-700 dark:text-emerald-300';
  if (status === 'planned') return 'text-sky-700 dark:text-sky-300';
  if (status === 'reviewed') return 'text-[var(--df-accent)]';
  return 'text-amber-700 dark:text-amber-300';
}

function getRatingBarPct(star) {
  const total = adminStore.feedbackKpis.total || 0;
  if (total === 0) return 0;
  const count = adminStore.feedbackKpis.ratingDistribution?.[star] || 0;
  return Math.round((count / total) * 100);
}

async function handleSaveFeedbackReview() {
  if (!selectedFeedback.value) return;
  await adminStore.saveFeedbackReview(selectedFeedback.value, {
    status: feedbackInspectorDraft.status,
    adminReply: feedbackInspectorDraft.adminReply,
  });
}

async function handleDeleteFeedback() {
  if (!selectedFeedback.value) return;
  const target = selectedFeedback.value;
  const ok = await adminStore.deleteFeedbackItem(target);
  if (ok) {
    selectedFeedbackId.value = '';
    confirmDeleteFeedback.value = false;
  }
}

function handleExportFeedbackCsv() {
  const csv = buildFeedbackCsv(filteredFeedbackItems.value);
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `physio-hack-user-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
</script>

<template>
  <section
    data-testid="admin-console"
    class="fixed inset-0 z-40 flex bg-[var(--df-bg)] text-[var(--df-text)] overflow-hidden"
    aria-label="Physio Hack Admin Console"
  >
    <!-- Persistent Left Sidebar (248px on md+) -->
    <aside class="hidden md:flex w-[248px] shrink-0 flex-col justify-between border-r border-[var(--df-border)] bg-[var(--df-surface)]">
      <div>
        <!-- Brand Header -->
        <div class="h-14 px-5 flex items-center gap-2.5 border-b border-[var(--df-border)]">
          <div class="w-7 h-7 rounded-lg bg-emerald-500/15 border border-[var(--df-accent)]/40 flex items-center justify-center text-[var(--df-accent)] shrink-0">
            <Shield class="w-4 h-4" />
          </div>
          <div class="min-w-0">
            <div class="text-sm font-semibold tracking-tight truncate">
              {{ localeStore.t('admin.brandTitle') }}
            </div>
            <div class="text-[11px] text-[var(--df-text-muted)] truncate">
              {{ adminStore.isOwnerAdmin ? localeStore.t('admin.brandRoleOwner') : localeStore.t('admin.brandRoleDelegated') }}
            </div>
          </div>
        </div>

        <!-- Primary Navigation -->
        <nav class="p-3 space-y-1" aria-label="Admin sections">
          <button
            v-for="item in navItems"
            :key="item.id"
            type="button"
            :data-testid="`admin-nav-${item.id}`"
            :class="[
              'w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer text-left',
              adminStore.activeSection === item.id
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)]',
            ]"
            @click="adminStore.activeSection = item.id"
          >
            <component :is="item.icon" class="w-4 h-4 shrink-0" />
            <span class="truncate flex-1">{{ item.label }}</span>
            <span
              v-if="item.badgeCount > 0"
              class="font-mono-tabular text-[11px] font-semibold text-amber-700 dark:text-amber-300 shrink-0"
            >
              {{ item.badgeCount }}
            </span>
          </button>
        </nav>
      </div>

      <!-- Signed-In Admin Identity Footer -->
      <div class="p-4 border-t border-[var(--df-border)] text-xs text-[var(--df-text-muted)] space-y-1">
        <div class="font-medium text-[var(--df-text)] truncate">
          {{ userStore.displayName }}
        </div>
        <div class="truncate font-mono-tabular text-[11px]">
          {{ userStore.email }}
        </div>
      </div>
    </aside>

    <!-- Main Right Column -->
    <div class="flex-1 flex flex-col min-w-0">
      <!-- Top Bar: Breadcrumb (left) + Utility Actions (right) -->
      <header class="h-14 shrink-0 px-4 sm:px-6 border-b border-[var(--df-border)] bg-[var(--df-surface)] flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-xs sm:text-sm min-w-0">
          <span class="text-[var(--df-text-muted)] hidden sm:inline">{{ localeStore.t('admin.breadcrumbRoot') }}</span>
          <span class="text-[var(--df-text-muted)] hidden sm:inline">/</span>
          <span class="text-[var(--df-text-muted)]">{{ localeStore.t('admin.breadcrumbAdmin') }}</span>
          <span class="text-[var(--df-text-muted)]">/</span>
          <span class="font-semibold text-[var(--df-text)] truncate">{{ activeNavLabel }}</span>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <button
            type="button"
            :aria-label="localeStore.t('theme.toggleAria')"
            class="h-9 w-9 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface-soft)] hover:brightness-95 inline-flex items-center justify-center cursor-pointer transition-colors"
            @click="themeStore.toggleMode()"
          >
            <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
            <Moon v-else class="w-4 h-4 text-slate-600" />
          </button>

          <Button
            variant="outline"
            size="sm"
            :disabled="adminStore.loadingOverview || adminStore.loadingUsers || adminStore.loadingCatalog || adminStore.loadingWaitlist || adminStore.loadingFeedback"
            @click="adminStore.refreshAll()"
          >
            <RefreshCw :class="['w-3.5 h-3.5', (adminStore.loadingOverview || adminStore.loadingUsers || adminStore.loadingWaitlist || adminStore.loadingFeedback) ? 'animate-spin' : '']" />
            <span class="hidden sm:inline">{{ localeStore.t('admin.refresh') }}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            data-testid="admin-return-btn"
            @click="adminStore.closeConsole()"
          >
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('admin.returnToApp') }}</span>
          </Button>
        </div>
      </header>

      <!-- Mobile Horizontal Navigation Tabs -->
      <div class="md:hidden shrink-0 flex items-center gap-1 px-3 py-2 border-b border-[var(--df-border)] bg-[var(--df-surface)] overflow-x-auto">
        <button
          v-for="item in navItems"
          :key="item.id"
          type="button"
          :class="[
            'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer',
            adminStore.activeSection === item.id
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
              : 'text-[var(--df-text-secondary)]',
          ]"
          @click="adminStore.activeSection = item.id"
        >
          <component :is="item.icon" class="w-3.5 h-3.5" />
          <span>{{ item.label }}</span>
        </button>
      </div>

      <!-- Scrollable Workspace Content -->
      <div class="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
        <div class="max-w-[1280px] mx-auto space-y-6">
          <!-- Status / Error Notification Banner -->
          <div
            v-if="adminStore.errorMessage || adminStore.statusMessage"
            :class="[
              'rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-3',
              adminStore.errorMessage
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200',
            ]"
          >
            <div class="flex items-center gap-2 min-w-0">
              <AlertTriangle v-if="adminStore.errorMessage" class="w-4 h-4 shrink-0" />
              <Check v-else class="w-4 h-4 shrink-0" />
              <span class="truncate">{{ adminStore.errorMessage || adminStore.statusMessage }}</span>
            </div>
            <button
              type="button"
              class="text-xs underline underline-offset-2 shrink-0 cursor-pointer opacity-80 hover:opacity-100"
              @click="adminStore.errorMessage = ''; adminStore.statusMessage = ''"
            >
              {{ localeStore.t('common.close') }}
            </button>
          </div>

          <!-- ======================================================== -->
          <!-- SECTION 1: OVERVIEW & IMMUTABLE AUDIT LOG                -->
          <!-- ======================================================== -->
          <template v-if="adminStore.activeSection === 'overview'">
            <!-- 4-Column Flat KPI Grid -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.kpiUsers') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular">
                  {{ adminStore.users.length }}
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{ adminStore.adminRoles.length + 1 }} Admin(s)
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.kpiProMembers') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular text-emerald-700 dark:text-emerald-300">
                  {{ adminStore.proUsersCount }}
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{ adminStore.users.length > 0 ? Math.round((adminStore.proUsersCount / adminStore.users.length) * 100) : 0 }}% · {{ adminStore.waitlistKpis.total }} {{ localeStore.t('admin.navWaitlist') }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.kpiActiveCatalog') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular">
                  {{ adminStore.activeCatalogCount }} / {{ adminStore.mergedCatalog.length }}
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{ unsyncedCatalogCount === 0 ? 'All synced' : `${unsyncedCatalogCount} local default(s)` }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.kpiConfigSource') }}
                </div>
                <div class="mt-2 text-lg font-semibold tracking-tight">
                  {{ configStore.source === 'firestore' ? localeStore.t('admin.sourceFirestore') : localeStore.t('admin.sourceDefaults') }}
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] truncate">
                  {{ configStore.updatedByEmail ? localeStore.t('admin.mechanicsPublishedBy', { email: configStore.updatedByEmail }) : 'Safe clinical baseline' }}
                </div>
              </div>
            </div>

            <!-- Immutable Admin Audit Log Panel -->
            <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden">
              <div class="p-5 border-b border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 class="text-base font-semibold tracking-tight">
                    {{ localeStore.t('admin.auditTitle') }}
                  </h2>
                  <p class="text-xs text-[var(--df-text-muted)] mt-0.5">
                    {{ localeStore.t('admin.auditSubtitle') }}
                  </p>
                </div>

                <!-- Segmented Audit Filter -->
                <div class="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)]">
                  <button
                    v-for="tab in [
                      { id: 'all', label: localeStore.t('admin.auditFilterAll') },
                      { id: 'mechanics', label: localeStore.t('admin.auditFilterMechanics') },
                      { id: 'users', label: localeStore.t('admin.auditFilterUsers') },
                      { id: 'catalog', label: localeStore.t('admin.auditFilterCatalog') },
                      { id: 'roles', label: localeStore.t('admin.auditFilterRoles') },
                      { id: 'waitlist', label: localeStore.t('admin.navWaitlist') },
                      { id: 'feedback', label: localeStore.t('admin.auditFilterFeedback') },
                    ]"
                    :key="tab.id"
                    type="button"
                    :class="[
                      'px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap',
                      auditFilter === tab.id
                        ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold shadow-2xs'
                        : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                    ]"
                    @click="auditFilter = tab.id"
                  >
                    {{ tab.label }}
                  </button>
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr class="border-b border-[var(--df-border)] text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                      <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.auditColTime') }}</th>
                      <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.auditColActor') }}</th>
                      <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.auditColAction') }}</th>
                      <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.auditColDetails') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--df-border)]">
                    <tr v-if="adminStore.loadingOverview">
                      <td colspan="4" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                        Loading audit records…
                      </td>
                    </tr>
                    <tr v-else-if="filteredAuditLogs.length === 0">
                      <td colspan="4" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                        {{ localeStore.t('admin.auditEmpty') }}
                      </td>
                    </tr>
                    <tr
                      v-for="log in filteredAuditLogs"
                      :key="log.id"
                      class="hover:bg-[var(--df-surface-soft)] transition-colors"
                    >
                      <td class="py-2.5 px-4 font-mono-tabular text-xs text-[var(--df-text-muted)] whitespace-nowrap">
                        {{ formatTimestamp(log.createdAtIso) }}
                      </td>
                      <td class="py-2.5 px-4 text-xs font-medium whitespace-nowrap">
                        {{ log.actorEmail || log.actorUid }}
                      </td>
                      <td class="py-2.5 px-4 text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                        {{ formatActionLabel(log.actionType) }}
                      </td>
                      <td class="py-2.5 px-4 text-xs text-[var(--df-text-secondary)]">
                        {{ log.summary }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </template>

          <!-- ======================================================== -->
          <!-- SECTION 2: LIVE GAME MECHANICS & CLINICAL PACING TUNER   -->
          <!-- ======================================================== -->
          <template v-else-if="adminStore.activeSection === 'mechanics'">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 class="text-lg font-semibold tracking-tight">
                  {{ localeStore.t('admin.mechanicsTitle') }}
                </h1>
                <p class="text-xs sm:text-sm text-[var(--df-text-muted)] mt-1">
                  {{ localeStore.t('admin.mechanicsSubtitle') }}
                </p>
              </div>

              <!-- Safe Two-Step Clinical Reset -->
              <div class="flex items-center gap-2 shrink-0">
                <template v-if="!confirmResetOpen">
                  <Button
                    variant="outline"
                    size="sm"
                    :disabled="adminStore.saving || !isDifferentFromDefaults"
                    @click="confirmResetOpen = true"
                  >
                    <RotateCcw class="w-3.5 h-3.5" />
                    <span>{{ localeStore.t('admin.mechanicsResetDefaults') }}</span>
                  </Button>
                </template>
                <template v-else>
                  <Button
                    variant="danger"
                    size="sm"
                    :disabled="adminStore.saving"
                    @click="handleConfirmResetDefaults"
                  >
                    <span>{{ localeStore.t('admin.mechanicsResetConfirm') }}</span>
                  </Button>
                  <Button variant="ghost" size="sm" @click="confirmResetOpen = false">
                    <span>{{ localeStore.t('admin.mechanicsCancel') }}</span>
                  </Button>
                </template>
              </div>
            </div>

            <!-- Unsaved Changes & Publish Control Strip -->
            <div
              v-if="pendingDiffs.length > 0"
              class="rounded-xl border border-emerald-500/45 bg-emerald-500/8 p-4 space-y-3"
            >
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                  {{ localeStore.t('admin.mechanicsUnsaved', { count: pendingDiffs.length }) }}
                </div>
                <div class="flex items-center gap-2">
                  <Button variant="ghost" size="sm" :disabled="adminStore.saving" @click="discardMechanicsDraft">
                    <span>{{ localeStore.t('admin.mechanicsDiscard') }}</span>
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    data-testid="admin-publish-mechanics-btn"
                    :disabled="adminStore.saving"
                    @click="handlePublishMechanics"
                  >
                    <Check class="w-3.5 h-3.5" />
                    <span>{{ localeStore.t('admin.mechanicsPublish') }}</span>
                  </Button>
                </div>
              </div>

              <!-- Live Field Diff Line -->
              <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono-tabular text-[var(--df-text-secondary)]">
                <span v-for="d in pendingDiffs" :key="d.key">
                  <strong class="text-[var(--df-text)]">{{ FIELD_META[d.key]?.label || d.key }}:</strong>
                  {{ d.before }}{{ d.unit ? ` ${d.unit}` : '' }} → {{ d.after }}{{ d.unit ? ` ${d.unit}` : '' }}
                </span>
              </div>

              <div>
                <label class="block text-xs text-[var(--df-text-muted)] mb-1">
                  {{ localeStore.t('admin.mechanicsNoteLabel') }}
                </label>
                <input
                  v-model="mechanicsNote"
                  type="text"
                  maxlength="160"
                  :placeholder="localeStore.t('admin.mechanicsNotePlaceholder')"
                  class="w-full max-w-xl h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                />
              </div>
            </div>

            <!-- Grouped Clinical Parameter Panels -->
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div
                v-for="group in MECHANICS_GROUPS"
                :key="group.id"
                class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden"
              >
                <div class="px-5 py-3.5 border-b border-[var(--df-border)]">
                  <h2 class="text-sm font-semibold tracking-tight">{{ group.title }}</h2>
                </div>

                <div class="divide-y divide-[var(--df-border)]">
                  <div
                    v-for="field in fieldsByGroup(group.id)"
                    :key="field.key"
                    class="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div class="min-w-0">
                      <div class="text-xs sm:text-sm font-medium text-[var(--df-text)]">
                        {{ FIELD_META[field.key]?.label || field.key }}
                      </div>
                      <div class="text-[11px] text-[var(--df-text-muted)] mt-0.5 leading-snug">
                        {{ FIELD_META[field.key]?.hint }}
                        <span class="font-mono-tabular ml-1">
                          · {{ localeStore.t('admin.mechanicsDefaultLabel', { val: `${DEFAULT_GAME_MECHANICS[field.key]} ${field.unit}` }) }}
                        </span>
                      </div>
                    </div>

                    <!-- Enum selector for Posture Guardian sensitivity -->
                    <div
                      v-if="Array.isArray(field.enumValues)"
                      class="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] shrink-0"
                    >
                      <button
                        v-for="opt in field.enumValues"
                        :key="opt"
                        type="button"
                        :class="[
                          'px-2.5 py-1 text-xs font-mono-tabular rounded-md cursor-pointer transition-colors',
                          Number(mechanicsDraft[field.key]) === opt
                            ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] font-semibold'
                            : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
                        ]"
                        @click="mechanicsDraft[field.key] = opt"
                      >
                        {{ opt }}s
                      </button>
                    </div>

                    <!-- Bounded numeric input -->
                    <div v-else class="flex items-center gap-2 shrink-0">
                      <input
                        v-model.number="mechanicsDraft[field.key]"
                        type="number"
                        :min="field.min"
                        :max="field.max"
                        :step="field.step"
                        class="w-24 h-9 px-2.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-right text-sm font-mono-tabular text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                      />
                      <span class="text-xs font-mono-tabular text-[var(--df-text-muted)] w-14">
                        {{ field.unit }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </template>

          <!-- ======================================================== -->
          <!-- SECTION 3: USER DIRECTORY, SUPPORT & ADMIN ROLES         -->
          <!-- ======================================================== -->
          <template v-else-if="adminStore.activeSection === 'users'">
            <div>
              <h1 class="text-lg font-semibold tracking-tight">
                {{ localeStore.t('admin.usersTitle') }}
              </h1>
              <p class="text-xs sm:text-sm text-[var(--df-text-muted)] mt-1">
                {{ localeStore.t('admin.usersSubtitle') }}
              </p>
            </div>

            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <!-- Left Table (8 cols) -->
              <div class="lg:col-span-8 rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden">
                <!-- Filter Bar -->
                <div class="p-4 border-b border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3">
                  <div class="relative flex-1 min-w-[200px]">
                    <Search class="w-4 h-4 text-[var(--df-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      v-model="userSearch"
                      type="text"
                      :placeholder="localeStore.t('admin.usersSearchPlaceholder')"
                      class="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                    />
                  </div>

                  <div class="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)]">
                    <button
                      v-for="tab in [
                        { id: 'all', label: localeStore.t('admin.usersFilterAll') },
                        { id: 'pro', label: localeStore.t('admin.usersFilterPro') },
                        { id: 'free', label: localeStore.t('admin.usersFilterFree') },
                        { id: 'admins', label: localeStore.t('admin.usersFilterAdmins') },
                      ]"
                      :key="tab.id"
                      type="button"
                      :class="[
                        'px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap',
                        userFilter === tab.id
                          ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold'
                          : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                      ]"
                      @click="userFilter = tab.id"
                    >
                      {{ tab.label }}
                    </button>
                  </div>
                </div>

                <div class="overflow-x-auto">
                  <table class="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr class="border-b border-[var(--df-border)] text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                        <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.usersColMember') }}</th>
                        <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('admin.usersColHp') }}</th>
                        <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('admin.usersColSessions') }}</th>
                        <th class="py-2.5 px-3 font-medium text-right">{{ localeStore.t('admin.usersColSparks') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.usersColTier') }}</th>
                        <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.usersColRole') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[var(--df-border)]">
                      <tr v-if="adminStore.loadingUsers">
                        <td colspan="6" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                          Loading users…
                        </td>
                      </tr>
                      <tr v-else-if="filteredUsers.length === 0">
                        <td colspan="6" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                          {{ localeStore.t('admin.usersEmpty') }}
                        </td>
                      </tr>
                      <tr
                        v-for="u in filteredUsers"
                        :key="u.uid"
                        :class="[
                          'cursor-pointer transition-colors',
                          selectedUserId === u.uid
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-[var(--df-surface-soft)]',
                        ]"
                        @click="selectedUserId = u.uid"
                      >
                        <td class="py-2.5 px-4">
                          <div class="font-medium text-[var(--df-text)] truncate max-w-[200px]">
                            {{ u.displayName || 'Member' }}
                          </div>
                          <div class="text-[11px] text-[var(--df-text-muted)] font-mono-tabular truncate max-w-[200px]">
                            {{ u.email || u.uid }}
                          </div>
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono-tabular font-medium">
                          {{ u.deskReadinessScore }}
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono-tabular text-[var(--df-text-secondary)]">
                          {{ u.totalSessions }}
                        </td>
                        <td class="py-2.5 px-3 text-right font-mono-tabular text-amber-700 dark:text-amber-300 font-medium">
                          {{ u.coinBalance }}
                        </td>
                        <td class="py-2.5 px-3 text-xs font-semibold whitespace-nowrap tabular-nums">
                          <span :class="getUserTierDisplay(u).tone">
                            {{ getUserTierDisplay(u).label }}
                          </span>
                        </td>
                        <td class="py-2.5 px-4 text-xs text-[var(--df-text-secondary)] whitespace-nowrap">
                          {{ getUserRoleLabel(u) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Right Inline Member Inspector (4 cols) -->
              <div class="lg:col-span-4 rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5 space-y-5">
                <template v-if="!selectedUser">
                  <div class="py-10 text-center text-xs text-[var(--df-text-muted)] leading-relaxed">
                    {{ localeStore.t('admin.inspectorEmpty') }}
                  </div>
                </template>

                <template v-else>
                  <div class="border-b border-[var(--df-border)] pb-4">
                    <div class="text-xs font-medium text-[var(--df-text-muted)]">
                      {{ localeStore.t('admin.inspectorTitle') }}
                    </div>
                    <div class="mt-1 text-base font-semibold truncate">
                      {{ selectedUser.displayName }}
                    </div>
                    <div class="text-xs text-[var(--df-text-muted)] font-mono-tabular truncate">
                      {{ selectedUser.email || selectedUser.uid }}
                    </div>
                    <div class="mt-2 text-xs text-[var(--df-text-secondary)] font-mono-tabular">
                      Lv. {{ selectedUser.level }} · {{ selectedUser.streak }}d streak · {{ selectedUser.totalSessions }} sessions
                    </div>
                  </div>

                  <!-- Entitlements -->
                  <div class="space-y-3">
                    <div class="flex items-center justify-between gap-3">
                      <span class="text-xs sm:text-sm font-medium">{{ localeStore.t('admin.inspectorProPass') }}</span>
                      <Switch v-model="inspectorDraft.isPro" :label="localeStore.t('admin.inspectorProPass')" />
                    </div>
                    <div class="flex items-center justify-between gap-3">
                      <span class="text-xs sm:text-sm font-medium">{{ localeStore.t('admin.inspectorDeepInsights') }}</span>
                      <Switch v-model="inspectorDraft.unlockedInsights" :label="localeStore.t('admin.inspectorDeepInsights')" />
                    </div>

                    <!-- 1-Month Free Trial Status & Optional Reset -->
                    <div class="rounded-lg bg-[var(--df-bg)] border border-[var(--df-border)] p-3 space-y-2 text-xs tabular-nums">
                      <div class="flex items-center justify-between gap-2">
                        <span class="text-[var(--df-text-muted)]">{{ localeStore.t('admin.inspectorTrialStatus') }}</span>
                        <span class="font-medium text-[var(--df-text)]">
                          <template v-if="selectedUserProAccess?.trialActive">
                            {{
                              localeStore.t('admin.inspectorTrialActive', {
                                days: selectedUserProAccess.daysRemaining,
                                date: formatShortDate(selectedUserProAccess.trialExpiresIso),
                              })
                            }}
                          </template>
                          <template v-else-if="selectedUserProAccess?.trialExpired">
                            {{
                              localeStore.t('admin.inspectorTrialEnded', {
                                date: formatShortDate(selectedUserProAccess.trialExpiresIso),
                              })
                            }}
                          </template>
                          <template v-else>
                            {{ localeStore.t('admin.inspectorTrialNone') }}
                          </template>
                        </span>
                      </div>
                      <div
                        v-if="selectedUserProAccess?.trialUsed"
                        class="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--df-border)]"
                      >
                        <span class="text-[var(--df-text-secondary)]">{{ localeStore.t('admin.inspectorResetTrial') }}</span>
                        <Switch
                          v-model="inspectorDraft.resetTrial"
                          :label="localeStore.t('admin.inspectorResetTrial')"
                        />
                      </div>
                    </div>
                  </div>

                  <!-- Sparks & Quick Grants -->
                  <div class="space-y-2">
                    <label class="block text-xs font-medium text-[var(--df-text-secondary)]">
                      {{ localeStore.t('admin.inspectorSparks') }}
                    </label>
                    <div class="flex items-center gap-2">
                      <input
                        v-model.number="inspectorDraft.coinBalance"
                        type="number"
                        min="0"
                        max="1000000"
                        step="10"
                        class="flex-1 h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-sm font-mono-tabular text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                      />
                      <Button variant="outline" size="sm" @click="grantSparksQuick(100)">
                        <Sparkles class="w-3 h-3" />
                        <span>+100</span>
                      </Button>
                      <Button variant="outline" size="sm" @click="grantSparksQuick(500)">
                        <span>+500</span>
                      </Button>
                    </div>
                  </div>

                  <!-- Stored Hero HP -->
                  <div class="space-y-2">
                    <div class="flex items-center justify-between text-xs">
                      <label class="font-medium text-[var(--df-text-secondary)]">
                        {{ localeStore.t('admin.inspectorHeroHp') }}
                      </label>
                      <span class="font-mono-tabular font-semibold">{{ inspectorDraft.deskReadinessScore }}/100</span>
                    </div>
                    <input
                      v-model.number="inspectorDraft.deskReadinessScore"
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      class="w-full accent-[var(--df-accent)] cursor-pointer"
                    />
                  </div>

                  <!-- Audit Note & Save -->
                  <div class="space-y-2">
                    <label class="block text-xs font-medium text-[var(--df-text-secondary)]">
                      {{ localeStore.t('admin.inspectorReasonLabel') }}
                    </label>
                    <input
                      v-model="inspectorDraft.reason"
                      type="text"
                      maxlength="140"
                      :placeholder="localeStore.t('admin.inspectorReasonPlaceholder')"
                      class="w-full h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                    />
                  </div>

                  <Button
                    variant="primary"
                    size="md"
                    class="w-full"
                    :disabled="adminStore.saving"
                    @click="handleSaveUserInspector"
                  >
                    <Check class="w-4 h-4" />
                    <span>{{ localeStore.t('admin.inspectorSaveUser') }}</span>
                  </Button>

                  <!-- Admin Role Delegation (Owner Admin Only) -->
                  <div class="pt-4 border-t border-[var(--df-border)] space-y-2.5">
                    <div class="text-xs font-semibold text-[var(--df-text-secondary)] flex items-center gap-1.5">
                      <Shield class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                      <span>{{ localeStore.t('admin.inspectorRoleSection') }}</span>
                    </div>

                    <div v-if="isUserOwner(selectedUser)" class="text-xs text-[var(--df-text-muted)] flex items-start gap-1.5">
                      <Lock class="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{{ localeStore.t('admin.inspectorOwnerLocked') }}</span>
                    </div>

                    <div v-else-if="!adminStore.isOwnerAdmin" class="text-xs text-[var(--df-text-muted)]">
                      {{ localeStore.t('admin.inspectorOwnerOnlyNote') }}
                    </div>

                    <template v-else>
                      <Button
                        v-if="!isUserDelegatedAdmin(selectedUser)"
                        variant="outline"
                        size="sm"
                        class="w-full"
                        :disabled="adminStore.saving"
                        @click="handleToggleAdminRole(true)"
                      >
                        <Shield class="w-3.5 h-3.5" />
                        <span>{{ localeStore.t('admin.inspectorPromoteAdmin') }}</span>
                      </Button>
                      <Button
                        v-else
                        variant="danger"
                        size="sm"
                        class="w-full"
                        :disabled="adminStore.saving"
                        @click="handleToggleAdminRole(false)"
                      >
                        <span>{{ localeStore.t('admin.inspectorRevokeAdmin') }}</span>
                      </Button>
                    </template>
                  </div>
                </template>
              </div>
            </div>
          </template>

          <!-- ======================================================== -->
          <!-- SECTION 4: SPARKS CATALOG & PRICING MANAGER              -->
          <!-- ======================================================== -->
          <template v-else-if="adminStore.activeSection === 'catalog'">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 class="text-lg font-semibold tracking-tight">
                  {{ localeStore.t('admin.catalogTitle') }}
                </h1>
                <p class="text-xs sm:text-sm text-[var(--df-text-muted)] mt-1">
                  {{ localeStore.t('admin.catalogSubtitle') }}
                </p>
              </div>

              <Button
                v-if="unsyncedCatalogCount > 0"
                variant="outline"
                size="sm"
                :disabled="adminStore.saving"
                @click="adminStore.syncAllDefaultCatalogToCloud()"
              >
                <CloudUpload class="w-3.5 h-3.5" />
                <span>{{ localeStore.t('admin.catalogSyncDefaults', { count: unsyncedCatalogCount }) }}</span>
              </Button>
            </div>

            <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden">
              <div class="p-4 border-b border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3">
                <div class="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)]">
                  <button
                    v-for="tab in [
                      { id: 'all', label: localeStore.t('admin.catalogFilterAll') },
                      { id: 'protocol', label: localeStore.t('admin.catalogFilterProtocol') },
                      { id: 'theme', label: localeStore.t('admin.catalogFilterTheme') },
                      { id: 'audio', label: localeStore.t('admin.catalogFilterAudio') },
                    ]"
                    :key="tab.id"
                    type="button"
                    :class="[
                      'px-3 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap',
                      catalogCategory === tab.id
                        ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold'
                        : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                    ]"
                    @click="catalogCategory = tab.id"
                  >
                    {{ tab.label }}
                  </button>
                </div>
              </div>

              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr class="border-b border-[var(--df-border)] text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                      <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.catalogColItem') }}</th>
                      <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.catalogColCategory') }}</th>
                      <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.catalogColPrice') }}</th>
                      <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.catalogColProOnly') }}</th>
                      <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.catalogColActive') }}</th>
                      <th class="py-2.5 px-4 font-medium text-right">{{ localeStore.t('admin.catalogColAction') }}</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-[var(--df-border)]">
                    <tr
                      v-for="item in filteredCatalog"
                      :key="item.id"
                      class="hover:bg-[var(--df-surface-soft)] transition-colors"
                    >
                      <td class="py-3 px-4">
                        <div class="font-medium text-[var(--df-text)]">
                          {{ shopStore.getLocalizedName(item) }}
                        </div>
                        <div class="text-[11px] text-[var(--df-text-muted)] font-mono-tabular">
                          {{ item.id }} · {{ item.syncedInCloud ? localeStore.t('admin.catalogCloudSynced') : localeStore.t('admin.catalogLocalDefault') }}
                        </div>
                      </td>
                      <td class="py-3 px-3 text-xs capitalize text-[var(--df-text-secondary)]">
                        {{ item.category }}
                      </td>
                      <td class="py-3 px-3">
                        <input
                          v-if="catalogDrafts[item.id]"
                          v-model.number="catalogDrafts[item.id].priceCoins"
                          type="number"
                          min="0"
                          max="50000"
                          step="10"
                          class="w-24 h-8 px-2.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-right text-xs font-mono-tabular text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                        />
                      </td>
                      <td class="py-3 px-3">
                        <Switch
                          v-if="catalogDrafts[item.id]"
                          v-model="catalogDrafts[item.id].proOnly"
                          :label="`Pro only for ${item.name}`"
                        />
                      </td>
                      <td class="py-3 px-3">
                        <Switch
                          v-if="catalogDrafts[item.id]"
                          v-model="catalogDrafts[item.id].isActive"
                          :label="`Active status for ${item.name}`"
                        />
                      </td>
                      <td class="py-3 px-4 text-right">
                        <Button
                          :variant="isCatalogRowDirty(item) ? 'primary' : 'outline'"
                          size="sm"
                          :disabled="adminStore.saving || (!isCatalogRowDirty(item) && item.syncedInCloud)"
                          @click="handleSaveCatalogRow(item)"
                        >
                          <span>{{ isCatalogRowDirty(item) || !item.syncedInCloud ? localeStore.t('admin.catalogSaveRow') : localeStore.t('admin.catalogSaved') }}</span>
                        </Button>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </template>

          <!-- ======================================================== -->
          <!-- SECTION 5: PRO PASS PAID-BILLING WAITLIST LEADS          -->
          <!-- ======================================================== -->
          <template v-else-if="adminStore.activeSection === 'waitlist'">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 class="text-lg font-semibold tracking-tight">
                  {{ localeStore.t('admin.waitlistTitle') }}
                </h1>
                <p class="text-xs sm:text-sm text-[var(--df-text-muted)] mt-1">
                  {{ localeStore.t('admin.waitlistSubtitle') }}
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                data-testid="admin-waitlist-export-csv"
                :disabled="filteredWaitlistLeads.length === 0"
                @click="handleExportWaitlistCsv"
              >
                <Download class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                <span>{{ localeStore.t('admin.waitlistExportCsv') }}</span>
              </Button>
            </div>

            <!-- 4 Flat Waitlist KPI Cards -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.waitlistKpiTotal') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular">
                  {{ adminStore.waitlistKpis.total }}
                </div>
                <div class="mt-1 text-xs text-amber-700 dark:text-amber-300 font-mono-tabular">
                  {{ localeStore.t('admin.waitlistKpiNewSub', { count: adminStore.waitlistKpis.newCount }) }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.waitlistKpiAnnual') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular text-emerald-700 dark:text-emerald-300">
                  {{ adminStore.waitlistKpis.annualPct }}%
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{ localeStore.t('admin.waitlistKpiLeadsCount', { count: adminStore.waitlistKpis.annualCount }) }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.waitlistKpiMonthly') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular">
                  {{ adminStore.waitlistKpis.monthlyPct }}%
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{ localeStore.t('admin.waitlistKpiLeadsCount', { count: adminStore.waitlistKpis.monthlyCount }) }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.waitlistKpiTopFeature') }}
                </div>
                <div class="mt-2 text-sm font-semibold tracking-tight truncate">
                  {{
                    adminStore.waitlistKpis.topFeatureId !== 'none'
                      ? localeStore.t(`waitlist.feature.${adminStore.waitlistKpis.topFeatureId}`)
                      : '—'
                  }}
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{
                    adminStore.waitlistKpis.topFeatureCount > 0
                      ? localeStore.t('admin.waitlistKpiLeadsCount', { count: adminStore.waitlistKpis.topFeatureCount })
                      : localeStore.t('admin.waitlistNoDataYet')
                  }}
                </div>
              </div>
            </div>

            <!-- 8-Col Lead Table + 4-Col Inline Lead Inspector -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div class="lg:col-span-8 rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden">
                <div class="p-4 border-b border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3">
                  <div class="relative flex-1 min-w-[200px]">
                    <Search class="w-4 h-4 text-[var(--df-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      v-model="waitlistSearch"
                      type="text"
                      :placeholder="localeStore.t('admin.waitlistSearchPlaceholder')"
                      class="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                    />
                  </div>

                  <div class="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] overflow-x-auto">
                    <button
                      v-for="tab in [
                        { id: 'all', label: localeStore.t('admin.waitlistFilterAll') },
                        { id: 'new', label: localeStore.t('admin.waitlistStatus.new') },
                        { id: 'contacted', label: localeStore.t('admin.waitlistStatus.contacted') },
                        { id: 'invited', label: localeStore.t('admin.waitlistStatus.invited') },
                        { id: 'archived', label: localeStore.t('admin.waitlistStatus.archived') },
                      ]"
                      :key="tab.id"
                      type="button"
                      :class="[
                        'px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap',
                        waitlistStatusFilter === tab.id
                          ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold'
                          : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                      ]"
                      @click="waitlistStatusFilter = tab.id"
                    >
                      {{ tab.label }}
                    </button>
                  </div>
                </div>

                <div class="overflow-x-auto">
                  <table class="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr class="border-b border-[var(--df-border)] text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                        <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.waitlistColMember') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.waitlistColBilling') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.waitlistColSource') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.waitlistColStatus') }}</th>
                        <th class="py-2.5 px-4 font-medium text-right">{{ localeStore.t('admin.waitlistColDate') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[var(--df-border)]">
                      <tr v-if="adminStore.loadingWaitlist">
                        <td colspan="5" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                          Loading waitlist leads…
                        </td>
                      </tr>
                      <tr v-else-if="filteredWaitlistLeads.length === 0">
                        <td colspan="5" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                          {{ localeStore.t('admin.waitlistEmpty') }}
                        </td>
                      </tr>
                      <tr
                        v-for="lead in filteredWaitlistLeads"
                        :key="lead.uid"
                        :class="[
                          'cursor-pointer transition-colors',
                          selectedLeadId === lead.uid
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-[var(--df-surface-soft)]',
                        ]"
                        @click="selectedLeadId = lead.uid"
                      >
                        <td class="py-2.5 px-4">
                          <div class="font-medium text-[var(--df-text)] truncate max-w-[200px]">
                            {{ lead.displayName || 'Member' }}
                          </div>
                          <div class="text-[11px] text-[var(--df-text-muted)] font-mono-tabular truncate max-w-[200px]">
                            {{ lead.email }}
                          </div>
                        </td>
                        <td class="py-2.5 px-3 text-xs font-mono-tabular text-[var(--df-text-secondary)] whitespace-nowrap capitalize">
                          {{ lead.billingPreference || 'annual' }}
                        </td>
                        <td class="py-2.5 px-3 text-xs text-[var(--df-text-secondary)] whitespace-nowrap">
                          {{ localeStore.t(`admin.waitlistSource.${lead.sourceSurface || 'plans'}`) }}
                        </td>
                        <td class="py-2.5 px-3 text-xs font-semibold whitespace-nowrap">
                          <span :class="getWaitlistStatusTone(lead.status || 'new')">
                            {{ localeStore.t(`admin.waitlistStatus.${lead.status || 'new'}`) }}
                          </span>
                        </td>
                        <td class="py-2.5 px-4 text-right font-mono-tabular text-xs text-[var(--df-text-muted)] whitespace-nowrap">
                          {{ formatTimestamp(lead.createdAtIso) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Right Inline Waitlist Lead Inspector -->
              <div class="lg:col-span-4 rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5 space-y-4">
                <template v-if="!selectedLead">
                  <div class="py-10 text-center text-xs text-[var(--df-text-muted)] leading-relaxed">
                    {{ localeStore.t('admin.waitlistInspectorEmpty') }}
                  </div>
                </template>

                <template v-else>
                  <div class="border-b border-[var(--df-border)] pb-4 space-y-1">
                    <div class="text-xs font-medium text-[var(--df-text-muted)]">
                      {{ localeStore.t('admin.waitlistInspectorTitle') }}
                    </div>
                    <div class="text-base font-semibold truncate">
                      {{ selectedLead.displayName || 'Member' }}
                    </div>
                    <div class="text-xs text-[var(--df-text-muted)] font-mono-tabular truncate">
                      {{ selectedLead.email }}
                    </div>
                    <div class="pt-1 text-xs text-[var(--df-text-secondary)] font-mono-tabular">
                      {{ localeStore.t(`admin.waitlistTier.${selectedLead.accountTierAtSignup || 'free'}`) }}
                      · {{ localeStore.t(`admin.waitlistSource.${selectedLead.sourceSurface || 'plans'}`) }}
                    </div>
                  </div>

                  <div class="space-y-3 text-xs">
                    <div>
                      <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('admin.waitlistColBilling') }}</div>
                      <div class="mt-0.5 font-medium text-[var(--df-text)] capitalize">
                        {{ selectedLead.billingPreference || 'annual' }}
                      </div>
                    </div>

                    <div>
                      <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('waitlist.savedFeaturesLabel') }}</div>
                      <div class="mt-1 text-[var(--df-text)] leading-relaxed">
                        <template v-if="selectedLead.featureInterests?.length">
                          {{
                            selectedLead.featureInterests
                              .map((id) => localeStore.t(`waitlist.feature.${id}`))
                              .join(' · ')
                          }}
                        </template>
                        <template v-else>—</template>
                      </div>
                    </div>

                    <div v-if="selectedLead.note">
                      <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('admin.waitlistUserNoteLabel') }}</div>
                      <p class="mt-1 rounded-lg bg-[var(--df-bg)] border border-[var(--df-border)] p-2.5 text-[var(--df-text-secondary)] leading-relaxed">
                        {{ selectedLead.note }}
                      </p>
                    </div>
                  </div>

                  <!-- Admin Outreach Status & Note -->
                  <div class="pt-3 border-t border-[var(--df-border)] space-y-3">
                    <div class="space-y-1.5">
                      <label class="block text-xs font-medium text-[var(--df-text-secondary)]">
                        {{ localeStore.t('admin.waitlistColStatus') }}
                      </label>
                      <div class="grid grid-cols-2 gap-1.5">
                        <button
                          v-for="st in WAITLIST_STATUSES"
                          :key="st"
                          type="button"
                          :class="[
                            'px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors',
                            leadInspectorDraft.status === st
                              ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] border-[var(--df-accent)] font-semibold'
                              : 'bg-[var(--df-bg)] text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                          ]"
                          @click="leadInspectorDraft.status = st"
                        >
                          {{ localeStore.t(`admin.waitlistStatus.${st}`) }}
                        </button>
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <label class="block text-xs font-medium text-[var(--df-text-secondary)]">
                        {{ localeStore.t('admin.waitlistAdminNoteLabel') }}
                      </label>
                      <input
                        v-model="leadInspectorDraft.adminNote"
                        type="text"
                        maxlength="240"
                        :placeholder="localeStore.t('admin.waitlistAdminNotePlaceholder')"
                        class="w-full h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                      />
                    </div>

                    <Button
                      variant="primary"
                      size="md"
                      class="w-full"
                      :disabled="adminStore.saving"
                      @click="handleSaveWaitlistReview"
                    >
                      <Check class="w-4 h-4" />
                      <span>{{ localeStore.t('admin.waitlistSaveReview') }}</span>
                    </Button>
                  </div>
                </template>
              </div>
            </div>
          </template>

          <!-- ======================================================== -->
          <!-- SECTION 6: USER REVIEWS & FEEDBACK TRIAGE                -->
          <!-- ======================================================== -->
          <template v-else-if="adminStore.activeSection === 'feedback'">
            <div class="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 class="text-xl font-semibold tracking-tight">
                  {{ localeStore.t('admin.feedbackTitle') }}
                </h1>
                <p class="text-xs sm:text-sm text-[var(--df-text-muted)] mt-1 max-w-2xl">
                  {{ localeStore.t('admin.feedbackSubtitle') }}
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                data-testid="admin-feedback-export-csv"
                :disabled="filteredFeedbackItems.length === 0"
                @click="handleExportFeedbackCsv"
              >
                <Download class="w-4 h-4" />
                <span>{{ localeStore.t('admin.feedbackExportCsv') }}</span>
              </Button>
            </div>

            <!-- 4 Flat Feedback KPI Cards -->
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.feedbackKpiAvgRating') }}
                </div>
                <div class="mt-2 flex items-baseline gap-1.5 font-mono-tabular">
                  <span class="text-2xl font-semibold tracking-tight text-amber-600 dark:text-amber-300">
                    {{ adminStore.feedbackKpis.total > 0 ? adminStore.feedbackKpis.avgRating.toFixed(1) : '—' }}
                  </span>
                  <span v-if="adminStore.feedbackKpis.total > 0" class="text-xs text-[var(--df-text-muted)]">/ 5.0</span>
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{ localeStore.t('admin.feedbackKpiReviewsCount', { count: adminStore.feedbackKpis.total }) }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.feedbackKpiTotal') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular">
                  {{ adminStore.feedbackKpis.total }}
                </div>
                <div class="mt-1 text-xs text-amber-700 dark:text-amber-300 font-mono-tabular">
                  {{ localeStore.t('admin.feedbackKpiNewCount', { count: adminStore.feedbackKpis.newCount }) }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.feedbackKpiPositive') }}
                </div>
                <div class="mt-2 text-2xl font-semibold tracking-tight font-mono-tabular text-emerald-700 dark:text-emerald-300">
                  {{ adminStore.feedbackKpis.positivePct }}%
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.feedbackKpiPositiveSub') }}
                </div>
              </div>

              <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5">
                <div class="text-xs font-medium text-[var(--df-text-muted)]">
                  {{ localeStore.t('admin.feedbackKpiTopArea') }}
                </div>
                <div class="mt-2 text-sm font-semibold tracking-tight truncate">
                  {{
                    adminStore.feedbackKpis.topArea !== 'none'
                      ? localeStore.t(`feedback.area.${adminStore.feedbackKpis.topArea}`)
                      : '—'
                  }}
                </div>
                <div class="mt-1 text-xs text-[var(--df-text-muted)] font-mono-tabular">
                  {{
                    adminStore.feedbackKpis.topCategory !== 'none'
                      ? localeStore.t(`feedback.category.${adminStore.feedbackKpis.topCategory}`)
                      : localeStore.t('admin.waitlistNoDataYet')
                  }}
                </div>
              </div>
            </div>

            <!-- Compact 5★ to 1★ Rating Distribution Bar -->
            <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] px-5 py-4">
              <div class="text-xs font-medium text-[var(--df-text-muted)] mb-3">
                {{ localeStore.t('admin.feedbackRatingBreakdown') }}
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div
                  v-for="star in [5, 4, 3, 2, 1]"
                  :key="star"
                  class="space-y-1.5"
                >
                  <div class="flex items-center justify-between text-xs font-mono-tabular">
                    <span class="inline-flex items-center gap-1 font-medium text-[var(--df-text)]">
                      <span>{{ star }}</span>
                      <Star class="w-3 h-3 text-amber-500 fill-amber-400" />
                    </span>
                    <span class="text-[var(--df-text-muted)]">
                      {{ adminStore.feedbackKpis.ratingDistribution?.[star] || 0 }} ({{ getRatingBarPct(star) }}%)
                    </span>
                  </div>
                  <div class="h-1.5 w-full rounded-full bg-[var(--df-bg)] overflow-hidden">
                    <div
                      class="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all duration-300"
                      :style="{ width: `${getRatingBarPct(star)}%` }"
                    />
                  </div>
                </div>
              </div>
            </div>

            <!-- 8-Col Feedback Table + 4-Col Inline Feedback Inspector -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div class="lg:col-span-8 rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] overflow-hidden">
                <div class="p-4 border-b border-[var(--df-border)] space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="relative flex-1 min-w-[200px]">
                      <Search class="w-4 h-4 text-[var(--df-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        v-model="feedbackSearch"
                        type="text"
                        data-testid="admin-feedback-search"
                        :placeholder="localeStore.t('admin.feedbackSearchPlaceholder')"
                        class="w-full h-9 pl-9 pr-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                      />
                    </div>

                    <select
                      v-model="feedbackCategoryFilter"
                      aria-label="Filter by topic"
                      class="h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                    >
                      <option value="all">{{ localeStore.t('admin.feedbackCategoryAll') }}</option>
                      <option
                        v-for="cat in FEEDBACK_CATEGORIES"
                        :key="cat"
                        :value="cat"
                      >
                        {{ localeStore.t(`feedback.category.${cat}`) }}
                      </option>
                    </select>
                  </div>

                  <div class="inline-flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] overflow-x-auto max-w-full">
                    <button
                      v-for="tab in [
                        { id: 'all', label: localeStore.t('admin.feedbackFilterAll') },
                        ...FEEDBACK_STATUSES.map((st) => ({ id: st, label: localeStore.t(`feedback.status.${st}`) })),
                      ]"
                      :key="tab.id"
                      type="button"
                      :class="[
                        'px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap',
                        feedbackStatusFilter === tab.id
                          ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold'
                          : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                      ]"
                      @click="feedbackStatusFilter = tab.id"
                    >
                      {{ tab.label }}
                    </button>
                  </div>
                </div>

                <div class="overflow-x-auto">
                  <table class="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr class="border-b border-[var(--df-border)] text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                        <th class="py-2.5 px-4 font-medium">{{ localeStore.t('admin.feedbackColMember') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.feedbackColRating') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.feedbackColCategory') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.feedbackColArea') }}</th>
                        <th class="py-2.5 px-3 font-medium">{{ localeStore.t('admin.feedbackColStatus') }}</th>
                        <th class="py-2.5 px-4 font-medium text-right">{{ localeStore.t('admin.feedbackColDate') }}</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-[var(--df-border)]">
                      <tr v-if="adminStore.loadingFeedback">
                        <td colspan="6" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                          {{ localeStore.t('admin.feedbackLoading') }}
                        </td>
                      </tr>
                      <tr v-else-if="filteredFeedbackItems.length === 0">
                        <td colspan="6" class="py-8 px-4 text-center text-xs text-[var(--df-text-muted)]">
                          {{ localeStore.t('admin.feedbackEmpty') }}
                        </td>
                      </tr>
                      <tr
                        v-for="item in filteredFeedbackItems"
                        :key="item.id"
                        :class="[
                          'cursor-pointer transition-colors',
                          selectedFeedbackId === item.id
                            ? 'bg-emerald-500/10'
                            : 'hover:bg-[var(--df-surface-soft)]',
                        ]"
                        @click="selectedFeedbackId = item.id"
                      >
                        <td class="py-2.5 px-4 max-w-[220px]">
                          <div class="font-medium text-[var(--df-text)] truncate">
                            {{ item.displayName || 'Member' }}
                          </div>
                          <div class="text-[11px] text-[var(--df-text-muted)] truncate">
                            {{ item.message }}
                          </div>
                        </td>
                        <td class="py-2.5 px-3 whitespace-nowrap font-mono-tabular">
                          <span class="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-300">
                            <span>{{ item.rating }}</span>
                            <Star class="w-3.5 h-3.5 fill-amber-400 text-amber-500 dark:text-amber-400" />
                          </span>
                        </td>
                        <td class="py-2.5 px-3 text-xs text-[var(--df-text-secondary)] whitespace-nowrap">
                          {{ localeStore.t(`feedback.category.${item.category || 'praise'}`) }}
                        </td>
                        <td class="py-2.5 px-3 text-xs text-[var(--df-text-secondary)] whitespace-nowrap">
                          {{ localeStore.t(`feedback.area.${item.area || 'general'}`) }}
                        </td>
                        <td class="py-2.5 px-3 text-xs font-semibold whitespace-nowrap">
                          <span :class="getFeedbackStatusTone(item.status || 'new')">
                            {{ localeStore.t(`feedback.status.${item.status || 'new'}`) }}
                          </span>
                        </td>
                        <td class="py-2.5 px-4 text-right font-mono-tabular text-xs text-[var(--df-text-muted)] whitespace-nowrap">
                          {{ formatTimestamp(item.createdAtIso) }}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <!-- Right Inline Feedback Inspector -->
              <div class="lg:col-span-4 rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-5 space-y-4">
                <template v-if="!selectedFeedback">
                  <div class="py-10 text-center text-xs text-[var(--df-text-muted)] leading-relaxed">
                    {{ localeStore.t('admin.feedbackInspectorEmpty') }}
                  </div>
                </template>

                <template v-else>
                  <div class="border-b border-[var(--df-border)] pb-4 space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                      <span class="text-xs font-medium text-[var(--df-text-muted)]">
                        {{ localeStore.t('admin.feedbackInspectorTitle') }}
                      </span>
                      <span class="inline-flex items-center gap-0.5">
                        <Star
                          v-for="s in 5"
                          :key="s"
                          :class="[
                            'w-3.5 h-3.5',
                            s <= selectedFeedback.rating
                              ? 'fill-amber-400 text-amber-500 dark:text-amber-400'
                              : 'text-[var(--df-border)]',
                          ]"
                        />
                      </span>
                    </div>
                    <div class="text-base font-semibold truncate">
                      {{ selectedFeedback.displayName || 'Member' }}
                    </div>
                    <div class="text-xs text-[var(--df-text-muted)] font-mono-tabular truncate">
                      {{ selectedFeedback.email }}
                    </div>
                    <div class="pt-0.5 text-[11px] text-[var(--df-text-secondary)] font-mono-tabular">
                      {{ localeStore.t(`feedback.category.${selectedFeedback.category || 'praise'}`) }}
                      · {{ localeStore.t(`feedback.area.${selectedFeedback.area || 'general'}`) }}
                      · {{ localeStore.t(`admin.feedbackSource.${selectedFeedback.sourceSurface || 'header'}`) }}
                      · {{ (selectedFeedback.locale || 'en').toUpperCase() }}
                    </div>
                  </div>

                  <div class="space-y-1.5 text-xs">
                    <div class="text-[11px] text-[var(--df-text-muted)]">
                      {{ localeStore.t('admin.feedbackMessageLabel') }}
                    </div>
                    <p class="rounded-lg bg-[var(--df-bg)] border border-[var(--df-border)] p-3 text-[var(--df-text)] leading-relaxed whitespace-pre-line">
                      {{ selectedFeedback.message }}
                    </p>
                  </div>

                  <!-- Status Triage & Visible Team Reply -->
                  <div class="pt-3 border-t border-[var(--df-border)] space-y-3">
                    <div class="space-y-1.5">
                      <label class="block text-xs font-medium text-[var(--df-text-secondary)]">
                        {{ localeStore.t('admin.feedbackColStatus') }}
                      </label>
                      <div class="grid grid-cols-2 gap-1.5">
                        <button
                          v-for="st in FEEDBACK_STATUSES"
                          :key="st"
                          type="button"
                          :class="[
                            'px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors',
                            feedbackInspectorDraft.status === st
                              ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] border-[var(--df-accent)] font-semibold'
                              : 'bg-[var(--df-bg)] text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                          ]"
                          @click="feedbackInspectorDraft.status = st"
                        >
                          {{ localeStore.t(`feedback.status.${st}`) }}
                        </button>
                      </div>
                    </div>

                    <div class="space-y-1.5">
                      <div class="flex items-center justify-between gap-2">
                        <label class="block text-xs font-medium text-[var(--df-text-secondary)]">
                          {{ localeStore.t('admin.feedbackReplyLabel') }}
                        </label>
                        <span class="text-[11px] font-mono-tabular text-[var(--df-text-muted)]">
                          {{ feedbackInspectorDraft.adminReply.length }}/{{ FEEDBACK_ADMIN_REPLY_MAX }}
                        </span>
                      </div>
                      <textarea
                        v-model="feedbackInspectorDraft.adminReply"
                        rows="3"
                        :maxlength="FEEDBACK_ADMIN_REPLY_MAX"
                        :placeholder="localeStore.t('admin.feedbackReplyPlaceholder')"
                        class="w-full px-3 py-2 rounded-lg border border-[var(--df-border)] bg-[var(--df-bg)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)] resize-y"
                      />
                    </div>

                    <Button
                      variant="primary"
                      size="md"
                      class="w-full"
                      :disabled="adminStore.saving"
                      @click="handleSaveFeedbackReview"
                    >
                      <Check class="w-4 h-4" />
                      <span>{{ localeStore.t('admin.feedbackSaveReview') }}</span>
                    </Button>

                    <!-- Safe 2-Click Delete (Spam Cleanup) -->
                    <div class="pt-2 border-t border-[var(--df-border)]">
                      <div v-if="confirmDeleteFeedback" class="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          class="flex-1 border-rose-500/50 text-rose-700 dark:text-rose-300"
                          :disabled="adminStore.saving"
                          @click="handleDeleteFeedback"
                        >
                          <Trash2 class="w-3.5 h-3.5" />
                          <span>{{ localeStore.t('admin.feedbackConfirmDelete') }}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          @click="confirmDeleteFeedback = false"
                        >
                          <span>{{ localeStore.t('admin.feedbackCancelDelete') }}</span>
                        </Button>
                      </div>
                      <button
                        v-else
                        type="button"
                        class="w-full text-center text-xs text-[var(--df-text-muted)] hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center justify-center gap-1.5 py-1 cursor-pointer transition-colors"
                        @click="confirmDeleteFeedback = true"
                      >
                        <Trash2 class="w-3.5 h-3.5" />
                        <span>{{ localeStore.t('admin.feedbackDeleteBtn') }}</span>
                      </button>
                    </div>
                  </div>
                </template>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
  </section>
</template>
