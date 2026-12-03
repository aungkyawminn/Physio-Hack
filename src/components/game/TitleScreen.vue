<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Play,
  Keyboard,
  Settings,
  ShieldCheck,
  LogIn,
  LogOut,
  AlertTriangle,
  Compass,
  X,
  HelpCircle,
  HeartPulse,
  Sparkles,
  Sun,
  Moon,
  AlertCircle,
  Shield,
  Crown,
  Gamepad2,
  Film,
  ArrowRight,
  ChevronRight,
  Volume2,
  VolumeX,
  Trophy,
  Flag,
  Route,
  BookOpen,
  Monitor,
  CalendarCheck2,
  Flame,
  Radar,
  MessageSquareHeart,
  Camera,
  CheckCircle2,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import BrandMark from '../ui/BrandMark.vue';
import ExplainerTheater from './ExplainerTheater.vue';
import PrivacyInfoModal from './PrivacyInfoModal.vue';
import MechanicsGuideModal from './MechanicsGuideModal.vue';
import StiffnessZoneIcon from './StiffnessZoneIcon.vue';
import GameEmblemSvg from '../gameroom/GameEmblemSvg.vue';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useAdminStore } from '../../stores/adminStore.js';
import { useGameRoomStore } from '../../stores/gameRoomStore.js';
import { useAudioStore } from '../../stores/audioStore.js';
import { useProWorkspaceStore } from '../../stores/proWorkspaceStore.js';
import { useAlignmentStore } from '../../stores/alignmentStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';
import { STIFFNESS_CHECKINS, getCheckInRecommendation } from '../../services/explainerTimeline.js';
import {
  getEvidenceBundleForCheckIn,
  getEvidenceBundleForProtocol,
} from '../../services/clinicalEvidence.js';
import { getPlayableGames } from '../../services/gameRoomRegistry.js';
import { formatCoastalDistance } from '../../services/coastalLeaderboard.js';

const props = defineProps({
  hasOpenModal: {
    type: Boolean,
    default: false,
  },
  showFirstTimeBanner: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits([
  'start-camera',
  'start-simulated',
  'open-shop',
  'open-analytics',
  'open-settings',
  'open-tour',
  'open-guardian',
  'open-game-room',
  'open-evidence',
  'open-evidence-page',
  'dismiss-first-time',
  'launch-track-session',
  'open-feedback',
  'open-legal',
  'open-alignment',
]);

const userStore = useUserStore();
const localeStore = useLocaleStore();
const themeStore = useThemeStore();
const guardianStore = useGuardianStore();
const adminStore = useAdminStore();
const gameRoomStore = useGameRoomStore();
const audioStore = useAudioStore();
const proWorkspaceStore = useProWorkspaceStore();
const alignmentStore = useAlignmentStore();

const copilotTrack = computed(() => proWorkspaceStore.trackSummary);

function launchCopilotTrackDay() {
  const summary = copilotTrack.value;
  if (!summary?.nextDayPlan) {
    emit('open-analytics', { tab: 'tracks' });
    return;
  }
  theaterRef.value?.pauseAll();
  emit('launch-track-session', {
    protocolId: summary.nextDayPlan.protocolId,
    stageId: summary.nextDayPlan.stageId,
  });
}

const imageFailed = ref(false);
const theaterRef = ref(null);
const cinemaModalOpen = ref(false);
const privacyModalOpen = ref(false);
const mechanicsModalOpen = ref(false);
const selectedCheckInId = ref('shoulders');
const checkInExplicitlySelected = ref(false);
const rightStageTab = ref('explainer'); // 'explainer' | 'games'

const FEATURED_GAME_ORDER = [
  'zen-bamboo-archery',
  'sunset-coast-cruise',
  'zen-paddle-rally',
  'horizon-lantern-gaze',
  'firefly-catch-bloom',
  'finger-piano-ripple',
  'koi-pond-glide',
];

const featuredGames = computed(() => {
  const playable = getPlayableGames();
  return [...playable].sort((a, b) => {
    const ia = FEATURED_GAME_ORDER.indexOf(a.id);
    const ib = FEATURED_GAME_ORDER.indexOf(b.id);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
});

const flagshipGames = computed(() => featuredGames.value.slice(0, 2));
const quickGames = computed(() => featuredGames.value.slice(2));
const showAllCruiseScores = ref(false);

const coastalBoard = computed(() => gameRoomStore.coastalLeaderboard);
const visibleCruiseEntries = computed(() => {
  const list = coastalBoard.value?.entries || [];
  return showAllCruiseScores.value ? list : list.slice(0, 3);
});

watch(
  () => userStore.uid,
  (nextUid) => {
    gameRoomStore.loadBestsForUser(nextUid || 'guest');
  }
);

watch(
  () => userStore.entitlements.equippedProtocolId,
  () => {
    checkInExplicitlySelected.value = false;
  }
);

watch(rightStageTab, (nextTab) => {
  if (nextTab !== 'explainer') {
    theaterRef.value?.pauseAll();
  }
});

function selectCheckIn(id) {
  selectedCheckInId.value = id;
  checkInExplicitlySelected.value = true;
}

const backdropSrc = computed(() => {
  if (userStore.entitlements.equippedThemeId === 'kyoto-moss') {
    return '/src/assets/images/theme_kyoto_moss_1795491826755.jpg';
  }
  return '/src/assets/images/title_sanctuary_bg_1795491824992.jpg';
});

const activeCheckIn = computed(() => getCheckInRecommendation(selectedCheckInId.value));

const useEquippedSpecializedProtocol = computed(() => {
  const equipped = userStore.entitlements.equippedProtocolId || 'daily-desk-relief';
  return equipped !== 'daily-desk-relief' && !checkInExplicitlySelected.value;
});

const activeProtocolId = computed(() => {
  const equipped = userStore.entitlements.equippedProtocolId || 'daily-desk-relief';
  return useEquippedSpecializedProtocol.value
    ? equipped
    : activeCheckIn.value?.protocolId || equipped;
});

const activeProtocolName = computed(() => localeStore.t(`protocol.${activeProtocolId.value}.name`));

const activeCheckInEvidence = computed(() => {
  if (useEquippedSpecializedProtocol.value) {
    const bundle = getEvidenceBundleForProtocol(activeProtocolId.value);
    return {
      ...bundle,
      primary: bundle.items[0] || null,
    };
  }
  return getEvidenceBundleForCheckIn(selectedCheckInId.value, activeProtocolId.value);
});

function openCheckInEvidence() {
  if (useEquippedSpecializedProtocol.value) {
    emit('open-evidence', {
      kind: 'protocol',
      protocolId: activeProtocolId.value,
    });
    return;
  }
  emit('open-evidence', {
    kind: 'checkin',
    checkInId: selectedCheckInId.value,
    protocolId: activeProtocolId.value,
  });
}

const readinessKey = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'balanced';
  if (userStore.readiness.tone === 'amber') return 'recovering';
  return 'stressed';
});

const readinessToneText = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'text-emerald-700 dark:text-emerald-300';
  if (userStore.readiness.tone === 'amber') return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-700 dark:text-rose-300';
});

const hpBarFillClass = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'bg-gradient-to-r from-emerald-600 to-emerald-400 dark:from-emerald-500 dark:to-emerald-300';
  if (userStore.readiness.tone === 'amber') return 'bg-gradient-to-r from-amber-600 to-amber-400 dark:from-amber-500 dark:to-amber-300';
  return 'bg-gradient-to-r from-rose-600 to-rose-400 dark:from-rose-500 dark:to-rose-400';
});

function buildLaunchPayload(stageOverride = null) {
  if (stageOverride && typeof stageOverride === 'object') {
    return stageOverride;
  }
  if (typeof stageOverride === 'string') {
    let protocolId = null;
    if (stageOverride === 'finger-bloom' || stageOverride === 'wrist-tendon-glide') {
      protocolId = 'hand-finger-relief';
    } else if (stageOverride.startsWith('eye-')) {
      protocolId = 'digital-eye-reset';
    }
    return {
      stageId: stageOverride,
      protocolId,
    };
  }
  if (useEquippedSpecializedProtocol.value) {
    return {
      stageId: null,
      protocolId: userStore.entitlements.equippedProtocolId,
    };
  }
  return {
    stageId: activeCheckIn.value?.initialStageId || null,
    protocolId: activeCheckIn.value?.protocolId || null,
  };
}

function launchCameraSession(stageOverride = null) {
  theaterRef.value?.pauseAll();
  emit('start-camera', buildLaunchPayload(stageOverride));
}

function launchSimulatedSession(stageOverride = null) {
  theaterRef.value?.pauseAll();
  emit('start-simulated', buildLaunchPayload(stageOverride));
}

function openGameRoomLobby(startGameId = null) {
  theaterRef.value?.pauseAll();
  emit('open-game-room', startGameId ? { startGameId } : {});
}

function launchGuardianRescue() {
  const rescue = guardianStore.alertRescue || {
    protocolId: 'daily-desk-relief',
    stageId: 'shrug-drop',
  };
  const preferSim = guardianStore.mode !== 'camera';
  guardianStore.dismissAlert();
  if (preferSim) {
    launchSimulatedSession(rescue);
  } else {
    launchCameraSession(rescue);
  }
}

function toggleLocale() {
  const next = localeStore.locale === 'en' ? 'my' : 'en';
  localeStore.setLocale(next);
}

const nextLocaleLabel = computed(() => {
  const current = localeStore.locale;
  const target = SUPPORTED_LOCALES.find((l) => l.code !== current);
  return target ? target.label : 'EN';
});

function handleKeydown(e) {
  if (props.hasOpenModal || cinemaModalOpen.value || privacyModalOpen.value || mechanicsModalOpen.value) return;
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(e.target.tagName)) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    launchCameraSession();
  } else if (e.key === 'm' || e.key === 'M') {
    e.preventDefault();
    audioStore.toggleMute();
  }
}

onMounted(() => {
  gameRoomStore.loadBestsForUser(userStore.uid || 'guest');
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <section
    class="fixed inset-0 w-full h-full overflow-y-auto overflow-x-hidden select-none bg-[var(--df-bg)] text-[var(--df-text)]"
    aria-label="Physio Hack Home"
  >
    <!-- Subtle Atmospheric Backdrop -->
    <div class="fixed inset-0 pointer-events-none">
      <img
        v-if="!imageFailed"
        :src="backdropSrc"
        alt="Calm sunlit studio sanctuary for Physio Hack"
        referrerpolicy="no-referrer"
        class="w-full h-full object-cover object-center scale-[1.01] transition-opacity duration-500 opacity-30 dark:opacity-90"
        @error="imageFailed = true"
      />
      <div
        v-else
        class="w-full h-full bg-gradient-to-br from-[#EAF2EF] via-[#F4F7F6] to-[#E2ECE8] dark:from-[#101A1F] dark:via-[#19282E] dark:to-[#233235]"
      />
      <div
        class="absolute inset-0 bg-gradient-to-r from-[#F5F8F7]/96 via-[#F4F7F6]/90 to-[#EEF4F2]/84 dark:from-[#0C1418]/94 dark:via-[#0E181D]/84 dark:to-[#0D171C]/74"
      />
      <div
        class="absolute inset-0 bg-gradient-to-t from-[#EEF4F2]/90 via-transparent to-[#F5F8F7]/65 dark:from-[#0B1216]/90 dark:via-transparent dark:to-[#0B1216]/50"
      />
    </div>

    <!-- Main Full-Viewport Shell -->
    <div class="relative z-10 min-h-full w-full max-w-[1320px] mx-auto flex flex-col justify-between px-4 sm:px-8 lg:px-12 pt-4 sm:py-5 pb-20 sm:pb-5 gap-4">
      <!-- TOP BAR: Clean 3-Zone Navigation (Brand — Plain Text Nav — Compact Utilities) -->
      <header class="w-full">
        <div class="flex items-center justify-between gap-2 sm:gap-3 h-11">
          <!-- Zone 1: Clean Brand Lockup (No subtitles or stat chips) -->
          <div class="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <BrandMark />
            <span class="font-display text-[15px] sm:text-lg font-bold tracking-tight text-[var(--df-text)] whitespace-nowrap">
              Physio Hack
            </span>
          </div>

          <!-- Zone 2: Clean Desktop Navigation Links (Zero Pill Boxes) -->
          <nav
            aria-label="Primary navigation"
            class="hidden md:flex items-center gap-6 text-[13px] font-medium"
          >
            <button
              type="button"
              data-testid="nav-gameroom-link"
              class="inline-flex items-center gap-1.5 text-[var(--df-accent)] font-semibold hover:opacity-80 whitespace-nowrap cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="openGameRoomLobby()"
            >
              <Gamepad2 class="w-4 h-4 shrink-0" />
              <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
            </button>

            <button
              type="button"
              data-testid="open-guardian-btn"
              class="inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              :class="
                guardianStore.active
                  ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]'
              "
              @click="emit('open-guardian')"
            >
              <span>
                {{
                  guardianStore.active
                    ? localeStore.t('title.guardianWatching')
                    : localeStore.t('title.guardianBtn')
                }}
              </span>
            </button>

            <button
              v-if="userStore.isAuthenticated"
              type="button"
              data-testid="open-analytics-btn"
              class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="emit('open-analytics')"
            >
              {{ localeStore.t('title.navInsights') }}
            </button>

            <button
              type="button"
              data-testid="open-shop-btn"
              class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="emit('open-shop')"
            >
              {{ localeStore.t('title.navPlans') }}
            </button>
          </nav>

          <!-- Zone 3: Slim Borderless Utility Icons (Global Mute, Theme, Language, Settings) + Compact Account -->
          <div class="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <!-- Global Procedural Soundtrack Mute Toggle (Persisted in localStorage) -->
            <button
              type="button"
              data-testid="header-mute-toggle"
              :aria-label="audioStore.isEffectivelyMuted ? localeStore.t('audio.unmuteAll') : localeStore.t('audio.muteAll')"
              :aria-pressed="audioStore.isEffectivelyMuted"
              :title="audioStore.isEffectivelyMuted ? localeStore.t('audio.unmuteAll') : localeStore.t('audio.muteAll')"
              :class="[
                'h-7.5 w-7.5 sm:h-8 sm:w-8 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                audioStore.isEffectivelyMuted
                  ? 'bg-rose-500/12 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
                  : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E]',
              ]"
              @click="audioStore.toggleMute()"
            >
              <VolumeX v-if="audioStore.isEffectivelyMuted" class="w-4 h-4" />
              <Volume2 v-else class="w-4 h-4 text-[var(--df-accent)]" />
            </button>

            <!-- Theme Mode Icon Toggle -->
            <button
              type="button"
              data-testid="theme-toggle"
              :aria-label="localeStore.t('theme.toggleAria')"
              :aria-pressed="themeStore.isDark"
              :title="themeStore.isDark ? localeStore.t('theme.light') : localeStore.t('theme.dark')"
              class="h-7.5 w-7.5 sm:h-8 sm:w-8 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-text)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="themeStore.toggleMode()"
            >
              <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
              <Moon v-else class="w-4 h-4 text-slate-600" />
            </button>

            <!-- Compact Language Toggle -->
            <button
              type="button"
              :aria-label="localeStore.t('common.language')"
              class="h-7.5 sm:h-8 px-1.5 sm:px-2 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] text-xs font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="toggleLocale"
            >
              {{ nextLocaleLabel }}
            </button>

            <!-- Compact Feedback Icon -->
            <button
              type="button"
              data-testid="open-feedback-btn"
              :aria-label="localeStore.t('feedback.navBtn')"
              :title="localeStore.t('feedback.navBtn')"
              class="h-7.5 w-7.5 sm:h-8 sm:w-8 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="emit('open-feedback', { source: 'header', area: 'general' })"
            >
              <MessageSquareHeart class="w-4 h-4" />
            </button>

            <!-- Compact Settings Icon -->
            <button
              type="button"
              data-testid="open-settings-btn"
              :aria-label="localeStore.t('title.settingsBtn')"
              :title="localeStore.t('title.settingsBtn')"
              class="h-7.5 w-7.5 sm:h-8 sm:w-8 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-text)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="emit('open-settings')"
            >
              <Settings class="w-4 h-4" />
            </button>

            <!-- Compact Account Action -->
            <template v-if="userStore.isAuthenticated">
              <button
                v-if="adminStore.isAdmin"
                type="button"
                data-testid="open-admin-btn"
                class="h-7.5 sm:h-8 px-2 rounded-md hover:bg-[var(--df-surface)]/85 text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                @click="adminStore.openConsole('overview')"
              >
                <Shield class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                <span class="hidden sm:inline">{{ localeStore.t('title.adminBtn') }}</span>
              </button>
              <span class="hidden lg:inline text-xs text-[var(--df-text-secondary)] truncate max-w-[110px] pl-1">
                {{ userStore.displayName }}
              </span>
              <button
                type="button"
                class="h-7.5 sm:h-8 px-2 sm:px-2.5 rounded-md border border-[var(--df-border)] bg-[var(--df-surface)]/80 dark:bg-[#132026]/80 hover:bg-[var(--df-surface-soft)] text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                @click="userStore.logout()"
              >
                <LogOut class="w-3.5 h-3.5" />
                <span class="hidden sm:inline">{{ localeStore.t('title.signOut') }}</span>
              </button>
            </template>
            <template v-else>
              <button
                type="button"
                :disabled="!userStore.firebaseConfigured"
                class="h-7.5 sm:h-8 px-2 sm:px-2.5 rounded-md border border-[var(--df-border)] bg-[var(--df-surface)]/80 dark:bg-[#132026]/80 hover:bg-[var(--df-surface-soft)] text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1 sm:gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                @click="userStore.loginWithGoogle()"
              >
                <LogIn class="w-3.5 h-3.5" />
                <span class="sm:hidden">{{ localeStore.t('title.signInShort') }}</span>
                <span class="hidden sm:inline">{{ localeStore.t('title.signInGoogle') }}</span>
              </button>
            </template>
          </div>
        </div>

        <!-- Mobile Quick-Nav Strip (< 768px only, zero horizontal clipping) -->
        <nav
          aria-label="Mobile quick navigation"
          class="flex md:hidden items-center justify-between gap-2 pt-2.5 mt-2 border-t border-[var(--df-border)]/70 text-xs font-medium"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1 text-[var(--df-accent)] font-semibold whitespace-nowrap cursor-pointer"
            @click="openGameRoomLobby()"
          >
            <Gamepad2 class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
          </button>
          <button
            type="button"
            class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer"
            @click="emit('open-guardian')"
          >
            {{ guardianStore.active ? localeStore.t('title.guardianWatching') : localeStore.t('title.navGuardian') }}
          </button>
          <button
            v-if="userStore.isAuthenticated"
            type="button"
            class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer"
            @click="emit('open-analytics')"
          >
            {{ localeStore.t('title.navInsights') }}
          </button>
          <button
            type="button"
            class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer"
            @click="emit('open-shop')"
          >
            {{ localeStore.t('title.navPlans') }}
          </button>
        </nav>
      </header>

      <!-- Optional Firebase Unconfigured / Auth Feedback Banner -->
      <div
        v-if="!userStore.firebaseConfigured || userStore.authError"
        class="max-w-xl rounded-xl border border-amber-500/35 bg-amber-50/90 dark:bg-[#1B1F1B]/90 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2"
      >
        <AlertTriangle class="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-300" />
        <span v-if="userStore.authError">{{ userStore.authError }}</span>
        <span v-else>{{ localeStore.t('title.firebaseUnconfigured') }}</span>
      </div>

      <!-- SPLIT-STAGE HERO: Streamlined Daily Relief (Left 6 cols) + Prominent Game Room Hub (Right 6 cols) -->
      <div class="my-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-12 items-center">
        <!-- LEFT COLUMN: Focused Editorial Proposition, Compact Status, Check-In & Single Primary CTA -->
        <div class="lg:col-span-6 flex flex-col max-w-xl">
          <!-- Quiet On-Device Privacy Trust Line -->
          <div
            data-tour-target="privacy"
            class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--df-text-muted)] mb-3"
          >
            <span class="inline-flex items-center gap-1.5">
              <ShieldCheck class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
              <span>{{ localeStore.t('title.privacyShort') }}</span>
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              class="text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="privacyModalOpen = true"
            >
              {{ localeStore.t('title.whatIsMediaPipe') }}
            </button>
          </div>

          <!-- Editorial Display Headline + Concrete Subtitle -->
          <h1 class="font-display text-[clamp(1.85rem,3.1vw,2.65rem)] font-bold leading-[1.12] tracking-tight text-balance text-[var(--df-text)]">
            {{ localeStore.t('title.heroHeadline') }}
          </h1>
          <p class="mt-3 text-sm sm:text-[15px] text-[var(--df-text-secondary)] leading-relaxed max-w-lg">
            {{ localeStore.t('title.heroValue') }}
          </p>

          <!-- Compact Hero HP & Daily Progress Strip (Signed-In) OR Quiet Guest Callout (Logged-Out) -->
          <div
            data-tour-target="readiness"
            class="mt-5 pt-4 border-t border-[var(--df-border)]/75 space-y-2 tabular-nums"
          >
            <template v-if="userStore.isAuthenticated">
              <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                <div class="flex items-center gap-1.5">
                  <HeartPulse :class="['w-3.5 h-3.5 shrink-0', readinessToneText]" />
                  <span class="font-semibold text-[var(--df-text)]">
                    {{ localeStore.t('hero.hpLabel') }}
                  </span>
                  <span :class="['font-mono-tabular font-semibold', readinessToneText]">
                    {{ userStore.currentHeroHp }}/100
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <span :class="['font-medium', readinessToneText]">
                    {{ localeStore.t(`readiness.${readinessKey}.label`) }}
                  </span>
                </div>

                <div class="flex items-center gap-2 text-[var(--df-text-secondary)]">
                  <span class="font-medium text-[var(--df-text)]">
                    {{ localeStore.t('common.level', { level: userStore.levelInfo.level }) }}
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <span :class="userStore.dailyProgress.goalMet ? 'text-emerald-700 dark:text-emerald-300 font-medium' : ''">
                    {{
                      localeStore.t('hero.todayGoal', {
                        done: userStore.dailyProgress.completedToday,
                        goal: userStore.dailyProgress.dailyGoal,
                      })
                    }}
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <button
                    type="button"
                    data-testid="gold-badge-btn"
                    :aria-label="localeStore.t('hero.goldExplainAria')"
                    class="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300 hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                    @click="mechanicsModalOpen = true"
                  >
                    <Sparkles class="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>{{ localeStore.t('common.coins', { count: userStore.coinBalance }) }}</span>
                  </button>
                </div>
              </div>

              <!-- Slim 4-Segment Hero HP Meter -->
              <div
                role="progressbar"
                :aria-label="localeStore.t('hero.hpLabel')"
                :aria-valuenow="userStore.currentHeroHp"
                aria-valuemin="0"
                aria-valuemax="100"
                class="relative h-2 w-full rounded-full bg-slate-200/90 dark:bg-[#132026] border border-[var(--df-border)]/80 overflow-hidden"
              >
                <div
                  :class="['h-full rounded-full transition-all duration-500 ease-out', hpBarFillClass]"
                  :style="{ width: `${userStore.currentHeroHp}%` }"
                />
                <div class="pointer-events-none absolute inset-0 grid grid-cols-4">
                  <span class="border-r border-white/75 dark:border-[#0B1216]/75" />
                  <span class="border-r border-white/75 dark:border-[#0B1216]/75" />
                  <span class="border-r border-white/75 dark:border-[#0B1216]/75" />
                  <span />
                </div>
              </div>

              <!-- Quiet Streak & Mechanics Helper Line -->
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--df-text-muted)]">
                <div class="flex items-center gap-2">
                  <span>{{ localeStore.t('common.streak', { count: userStore.streak }) }}</span>
                  <template v-if="userStore.heroHpState.drainedHp > 0">
                    <span aria-hidden="true">·</span>
                    <span>
                      {{ localeStore.t('hero.hpDrained', { drained: userStore.heroHpState.drainedHp }) }}
                    </span>
                  </template>
                  <template v-else-if="userStore.currentHeroHp >= 98">
                    <span aria-hidden="true">·</span>
                    <span class="text-emerald-700 dark:text-emerald-300">
                      {{ localeStore.t('hero.hpFull') }}
                    </span>
                  </template>
                </div>
                <button
                  type="button"
                  data-testid="how-mechanics-btn"
                  class="inline-flex items-center gap-1 text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] underline underline-offset-4 decoration-[var(--df-border)] hover:decoration-[var(--df-accent)] whitespace-nowrap cursor-pointer transition-colors"
                  @click="mechanicsModalOpen = true"
                >
                  <HelpCircle class="w-3 h-3 shrink-0" />
                  <span>{{ localeStore.t('hero.howItWorks') }}</span>
                </button>
              </div>
            </template>

            <div
              v-else
              data-testid="hero-guest-track-strip"
              class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 text-xs text-[var(--df-text-secondary)]"
            >
              <div class="flex items-center gap-1.5 min-w-0">
                <HeartPulse class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                <span>{{ localeStore.t('hero.guestTrackPrompt') }}</span>
              </div>
              <div class="flex items-center gap-3 shrink-0 text-[11px]">
                <button
                  type="button"
                  data-testid="how-mechanics-btn"
                  class="inline-flex items-center gap-1 text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] underline underline-offset-4 decoration-[var(--df-border)] hover:decoration-[var(--df-accent)] whitespace-nowrap cursor-pointer transition-colors"
                  @click="mechanicsModalOpen = true"
                >
                  <HelpCircle class="w-3 h-3 shrink-0" />
                  <span>{{ localeStore.t('hero.howItWorks') }}</span>
                </button>
                <button
                  v-if="userStore.firebaseConfigured"
                  type="button"
                  data-testid="hero-inline-signin-btn"
                  class="inline-flex items-center gap-1 font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors"
                  @click="userStore.loginWithGoogle()"
                >
                  <LogIn class="w-3 h-3 shrink-0" />
                  <span>{{ localeStore.t('title.signInShort') }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Tactile 3x2 Anatomical Stiffness Focus Selector with Custom SVG Icons -->
          <div class="mt-5 space-y-2.5">
            <div class="text-xs font-semibold text-[var(--df-text)]">
              {{ localeStore.t('checkin.label') }}
            </div>

            <div
              role="radiogroup"
              :aria-label="localeStore.t('checkin.label')"
              data-testid="stiffness-checkin-grid"
              class="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              <button
                v-for="item in STIFFNESS_CHECKINS"
                :key="item.id"
                type="button"
                role="radio"
                :data-testid="`checkin-zone-${item.id}`"
                :aria-checked="selectedCheckInId === item.id"
                :class="[
                  'group flex items-center gap-2.5 px-2.5 py-2 min-h-[44px] rounded-xl border text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                  selectedCheckInId === item.id
                    ? 'border-[var(--df-accent)] bg-emerald-50/90 dark:bg-emerald-950/40 text-[var(--df-text)] shadow-2xs ring-1 ring-[var(--df-accent)]/20'
                    : 'border-[var(--df-border)]/90 bg-[var(--df-surface)]/85 dark:bg-[#101D23]/85 text-[var(--df-text-secondary)] hover:border-[var(--df-accent)]/50 hover:text-[var(--df-text)] hover:bg-[var(--df-surface)]',
                ]"
                @click="selectCheckIn(item.id)"
              >
                <span
                  :class="[
                    'w-7 h-7 rounded-lg inline-flex items-center justify-center shrink-0 transition-colors',
                    selectedCheckInId === item.id
                      ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)]'
                      : 'bg-[var(--df-surface-soft)] dark:bg-[#16262E] text-[var(--df-text-secondary)] group-hover:text-[var(--df-text)]',
                  ]"
                >
                  <StiffnessZoneIcon :zone-id="item.id" :active="selectedCheckInId === item.id" />
                </span>
                <span
                  :class="[
                    'text-[12px] leading-tight min-w-0 flex-1',
                    selectedCheckInId === item.id ? 'font-semibold text-[var(--df-text)]' : 'font-medium',
                  ]"
                >
                  {{ localeStore.t(item.labelKey) }}
                </span>
              </button>
            </div>

            <p class="text-xs text-[var(--df-text-muted)] tabular-nums">
              <strong class="font-semibold text-[var(--df-accent)]">{{ activeProtocolName }}</strong>
              <span aria-hidden="true" class="mx-1.5">·</span>
              <span>{{ localeStore.t('title.microBreak', { min: userStore.sessionDurationMin }) }}</span>
              <template v-if="userStore.isAuthenticated">
                <span aria-hidden="true" class="mx-1.5">·</span>
                <span>{{ localeStore.t('title.estKcalBurned', { kcal: Number(userStore.totalEstimatedCalories || 0).toFixed(1) }) }}</span>
              </template>
            </p>

            <!-- Compact Evidence-Backed Therapy Origin & Verified Sources Preview -->
            <div
              v-if="activeCheckInEvidence?.primary"
              data-testid="checkin-evidence-preview"
              class="pt-1.5 border-t border-[var(--df-border)]/65 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-[11px] leading-snug"
            >
              <p class="text-[var(--df-text-secondary)] min-w-0 flex-1">
                <strong class="font-semibold text-[var(--df-text)]">
                  {{
                    localeStore.t('evidence.basedOnPrefix', {
                      basis: localeStore.t(activeCheckInEvidence.primary.therapyBasisKey),
                    })
                  }}
                </strong>
                <span aria-hidden="true" class="mx-1 text-[var(--df-text-muted)]">·</span>
                <span>{{ localeStore.t(activeCheckInEvidence.primary.shortBenefitKey) }}</span>
              </p>
              <button
                type="button"
                data-testid="checkin-open-evidence-btn"
                class="inline-flex items-center gap-1 font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                @click="openCheckInEvidence"
              >
                <BookOpen class="w-3 h-3 shrink-0" />
                <span>{{ localeStore.t('evidence.viewBenefitsSources') }}</span>
              </button>
            </div>
          </div>

          <!-- Live Posture Guardian Alert (Appears ONLY when posture rescue is triggered) -->
          <div
            v-if="guardianStore.alertActive"
            data-testid="home-guardian-banner"
            class="mt-4 rounded-xl bg-amber-50/95 dark:bg-amber-950/40 border border-amber-500/45 px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5"
          >
            <div class="flex items-start gap-2 min-w-0">
              <AlertCircle class="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
              <p class="text-xs font-medium text-[var(--df-text)] leading-relaxed">
                {{
                  localeStore.t('guardian.homeAlertTitle', {
                    zone: localeStore.t(`guardian.zone.${guardianStore.alertZone || 'shoulders'}`),
                  })
                }}
              </p>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <Button variant="primary" size="sm" @click="launchGuardianRescue">
                <span>{{ localeStore.t('guardian.homeAlertCta') }}</span>
              </Button>
              <button
                type="button"
                :aria-label="localeStore.t('guardian.homeAlertDismiss')"
                class="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] cursor-pointer"
                @click="guardianStore.dismissAlert()"
              >
                <X class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Slim, Reduced-Scale Action Row (Compact sm Height + Quiet Ghost Secondary) -->
          <div data-tour-target="cta" class="mt-5 flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="sm"
              data-start="true"
              @click="launchCameraSession()"
            >
              <Play class="w-3.5 h-3.5 fill-current" />
              <span>{{ localeStore.t('title.startSession') }}</span>
            </Button>

            <Button
              variant="ghost"
              size="sm"
              @click="launchSimulatedSession()"
            >
              <Keyboard class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('title.simulatedMode') }}</span>
            </Button>
          </div>

          <!-- Quiet Inline Utility Links (Guide + Pro Trial Status — Zero Bloat Boxes) -->
          <div class="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--df-text-muted)]">
            <span class="inline-flex items-center gap-1">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                :class="showFirstTimeBanner ? 'text-[var(--df-accent)] font-medium' : 'text-[var(--df-text-secondary)]'"
                @click="emit('open-tour')"
              >
                <Compass class="w-3.5 h-3.5 shrink-0" />
                <span>{{ localeStore.t('title.guideShort') }}</span>
              </button>
              <button
                v-if="showFirstTimeBanner"
                type="button"
                :aria-label="localeStore.t('title.dismissPrompt')"
                class="p-0.5 text-[var(--df-text-muted)] hover:text-[var(--df-text)] cursor-pointer rounded"
                @click="emit('dismiss-first-time')"
              >
                <X class="w-3 h-3" />
              </button>
            </span>

            <span aria-hidden="true" class="text-[var(--df-text-muted)]/60">·</span>

            <button
              type="button"
              data-testid="home-align-camera-btn"
              class="inline-flex items-center gap-1.5 hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              :class="
                alignmentStore.isVerifiedForExercises
                  ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                  : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]'
              "
              @click="emit('open-alignment')"
            >
              <CheckCircle2
                v-if="alignmentStore.isVerifiedForExercises"
                class="w-3.5 h-3.5 shrink-0"
              />
              <Camera v-else class="w-3.5 h-3.5 shrink-0 text-[var(--df-accent)]" />
              <span>
                {{
                  alignmentStore.isVerifiedForExercises
                    ? localeStore.t('align.homeAlignedLabel')
                    : localeStore.t('align.homeCheckLabel')
                }}
              </span>
            </button>

            <span aria-hidden="true" class="text-[var(--df-text-muted)]/60">·</span>

            <button
              type="button"
              data-testid="nav-pro-trial-status"
              class="inline-flex items-center gap-1.5 hover:underline underline-offset-4 whitespace-nowrap tabular-nums cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              :class="
                userStore.hasProAccess
                  ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                  : userStore.proAccess.trialExpired
                    ? 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]'
                    : 'text-amber-700 dark:text-amber-300 font-medium'
              "
              @click="emit('open-shop')"
            >
              <Crown
                v-if="userStore.hasProAccess || userStore.proAccess.canStartTrial"
                class="w-3.5 h-3.5 shrink-0"
              />
              <span v-if="userStore.proAccess.isPermanentPro">
                {{ localeStore.t('nav.proPermanent') }}
              </span>
              <span v-else-if="userStore.proAccess.trialActive">
                {{ localeStore.t('nav.proTrialDays', { days: userStore.proAccess.daysRemaining }) }}
              </span>
              <span v-else-if="userStore.proAccess.trialExpired">
                {{ localeStore.t('nav.proTrialEnded') }}
              </span>
              <span v-else>
                {{ localeStore.t('nav.proTrialOffer') }}
              </span>
            </button>
          </div>
        </div>

        <!-- RIGHT COLUMN: Prominent 30s Explainer Video Showcase & 1-Click Game Room Switcher -->
        <div class="lg:col-span-6 flex flex-col gap-2.5 w-full">
          <!-- Clean 2-Tab Stage Switcher (30s Explainer Default | Game Room Hub) -->
          <div class="flex items-center justify-between gap-2">
            <div
              role="tablist"
              :aria-label="localeStore.t('title.stageSwitcherAria')"
              class="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--df-surface)]/85 dark:bg-[#0F1B21]/90 border border-[var(--df-border)]"
            >
              <button
                type="button"
                role="tab"
                data-testid="landing-tab-explainer"
                :aria-selected="rightStageTab === 'explainer'"
                :class="[
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                  rightStageTab === 'explainer'
                    ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200'
                    : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                ]"
                @click="rightStageTab = 'explainer'"
              >
                <Film class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                <span>{{ localeStore.t('title.tabExplainer') }}</span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="landing-tab-games"
                :aria-selected="rightStageTab === 'games'"
                :class="[
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                  rightStageTab === 'games'
                    ? 'bg-emerald-600/12 dark:bg-emerald-400/18 text-emerald-900 dark:text-emerald-200'
                    : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                ]"
                @click="rightStageTab = 'games'"
              >
                <Gamepad2 class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                <span>{{ localeStore.t('title.gameRoomBtn') }} · {{ featuredGames.length }}</span>
              </button>
            </div>

            <button
              type="button"
              class="hidden sm:inline-flex items-center gap-1 text-xs font-medium text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="openGameRoomLobby()"
            >
              <span>{{ localeStore.t('title.enterGameRoom') }}</span>
              <ArrowRight class="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>

          <!-- DEFAULT SHOWCASE: 30s Explainer Film, 10s Breathing Reset & 7 Moves Preview -->
          <div v-if="rightStageTab === 'explainer'" data-tour-target="menu" class="w-full">
            <ExplainerTheater
              ref="theaterRef"
              :suspended="hasOpenModal || privacyModalOpen || mechanicsModalOpen"
              @practice-stage="(payload) => launchSimulatedSession(payload)"
              @start-camera="launchCameraSession()"
              @open-game-room="openGameRoomLobby()"
              @cinema-change="(isOpen) => (cinemaModalOpen = isOpen)"
            />
          </div>

          <!-- GAME ROOM HUB: 6 Playable Recovery Games & Coastal Cruise Leaderboard -->
          <div
            v-else
            data-tour-target="menu"
            data-testid="landing-gameroom-spotlight"
            class="w-full rounded-2xl bg-[var(--df-surface)]/96 dark:bg-[#101C22]/94 border border-[var(--df-border)] shadow-sm overflow-hidden flex flex-col"
          >
            <!-- Heroic Hub Entrance Header with Direct Primary Entry CTA -->
            <div class="px-5 pt-5 pb-4 bg-gradient-to-br from-emerald-50/85 via-[var(--df-surface)] to-teal-50/45 dark:from-[#12262B] dark:via-[#111E24] dark:to-[#0E191F] border-b border-[var(--df-border)]/80">
              <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <div class="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--df-accent)]">
                    <Gamepad2 class="w-3.5 h-3.5 shrink-0" />
                    <span>{{ localeStore.t('title.gameRoomKicker', { count: featuredGames.length }) }}</span>
                  </div>
                  <h2 class="mt-1 font-display text-xl sm:text-[22px] font-bold tracking-tight text-[var(--df-text)]">
                    {{ localeStore.t('title.gameRoomBtn') }}
                  </h2>
                  <p class="mt-1 text-xs text-[var(--df-text-secondary)] leading-relaxed max-w-md">
                    {{ localeStore.t('title.gameRoomSub') }}
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  data-testid="open-gameroom-btn"
                  class="mt-0.5 shrink-0"
                  @click="openGameRoomLobby()"
                >
                  <span>{{ localeStore.t('title.enterGameRoom') }}</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            <!-- Flagship 2-Column Portal Row (3D Cruise + Multiplayer Rally) -->
            <div class="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[var(--df-border)]/70 border-b border-[var(--df-border)]/70">
              <button
                v-for="game in flagshipGames"
                :key="game.id"
                type="button"
                :data-testid="`landing-game-row-${game.id}`"
                class="p-4 flex items-start gap-3 text-left hover:bg-[var(--df-surface-soft)]/85 dark:hover:bg-[#16262F]/85 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:bg-[var(--df-surface-soft)] dark:focus-visible:bg-[#16262F]"
                @click="openGameRoomLobby(game.id)"
              >
                <GameEmblemSvg :game-id="game.id" size="sm" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-1.5">
                    <span class="text-[13px] font-semibold text-[var(--df-text)] truncate">
                      {{ localeStore.t(game.titleKey) }}
                    </span>
                    <ChevronRight class="w-3.5 h-3.5 text-[var(--df-text-muted)] group-hover:text-[var(--df-accent)] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </div>
                  <div class="text-[11px] font-medium text-[var(--df-accent)] mt-0.5">
                    {{ localeStore.t(game.playerLabelKey) }}
                  </div>
                  <p class="text-[11px] text-[var(--df-text-muted)] leading-snug mt-1">
                    {{ localeStore.t(`title.gameShort.${game.id}`) }}
                  </p>
                </div>
              </button>
            </div>

            <!-- Compact 5-Game Direct-Launch Emblem Strip (Rally, Eye, Hand & Wrist Games) -->
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-px bg-[var(--df-border)]/70 border-b border-[var(--df-border)]/70">
              <button
                v-for="game in quickGames"
                :key="game.id"
                type="button"
                :data-testid="`landing-game-row-${game.id}`"
                class="px-2.5 py-2.5 bg-[var(--df-surface)] flex flex-col items-center text-center gap-1.5 hover:bg-[var(--df-surface-soft)]/90 dark:hover:bg-[#16262F]/90 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:bg-[var(--df-surface-soft)] dark:focus-visible:bg-[#16262F]"
                @click="openGameRoomLobby(game.id)"
              >
                <GameEmblemSvg :game-id="game.id" size="sm" />
                <div class="min-w-0 w-full">
                  <div class="text-xs font-semibold text-[var(--df-text)] group-hover:text-[var(--df-accent)] transition-colors truncate">
                    {{ localeStore.t(game.titleKey) }}
                  </div>
                  <div class="text-[10px] text-[var(--df-text-muted)] truncate mt-0.5">
                    {{ localeStore.t(game.focusLabelKey) }}
                  </div>
                </div>
              </button>
            </div>

            <!-- Sunset Coast Cruise Local High Score Leaderboard (Best Distance & Collected Checkpoints) -->
            <div
              data-testid="coastal-leaderboard-card"
              class="px-5 py-3 bg-[var(--df-surface)]/80 dark:bg-[#0F1B21]/80 space-y-2 tabular-nums"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--df-text)]">
                  <Trophy class="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span>{{ localeStore.t('title.cruiseBoardTitle') }}</span>
                </div>

                <div
                  v-if="coastalBoard.entries.length > 0"
                  data-testid="coastal-leaderboard-bests"
                  class="flex items-center gap-2 text-[11px]"
                >
                  <span class="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                    <Route class="w-3 h-3 shrink-0" />
                    <span>
                      {{
                        localeStore.t('title.cruiseBoardBestDist', {
                          dist: formatCoastalDistance(coastalBoard.bestDistanceM),
                        })
                      }}
                    </span>
                  </span>
                  <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                  <span class="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
                    <Flag class="w-3 h-3 shrink-0" />
                    <span>
                      {{
                        localeStore.t('title.cruiseBoardBestArch', {
                          count: coastalBoard.bestCheckpoints,
                        })
                      }}
                    </span>
                  </span>
                  <button
                    v-if="coastalBoard.entries.length > 3"
                    type="button"
                    data-testid="coastal-leaderboard-toggle"
                    class="ml-1 text-[10px] font-medium text-[var(--df-accent)] hover:underline underline-offset-2 cursor-pointer"
                    @click="showAllCruiseScores = !showAllCruiseScores"
                  >
                    {{
                      showAllCruiseScores
                        ? localeStore.t('title.cruiseBoardShowLess')
                        : localeStore.t('title.cruiseBoardShowAll', { count: coastalBoard.entries.length })
                    }}
                  </button>
                </div>

                <button
                  v-else
                  type="button"
                  data-testid="coastal-leaderboard-drive-cta"
                  class="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer"
                  @click="openGameRoomLobby('sunset-coast-cruise')"
                >
                  <span>{{ localeStore.t('title.cruiseBoardDriveNow') }}</span>
                  <ChevronRight class="w-3 h-3" />
                </button>
              </div>

              <ol
                v-if="visibleCruiseEntries.length > 0"
                data-testid="coastal-leaderboard-list"
                class="divide-y divide-[var(--df-border)]/55"
              >
                <li
                  v-for="(entry, idx) in visibleCruiseEntries"
                  :key="entry.id"
                  :data-testid="`coastal-leaderboard-row-${idx + 1}`"
                  class="py-1 flex items-center justify-between gap-2 text-[11px]"
                >
                  <div class="flex items-center gap-2 min-w-0">
                    <span
                      :class="[
                        'w-5 font-mono-tabular font-bold shrink-0',
                        idx === 0
                          ? 'text-amber-600 dark:text-amber-300'
                          : 'text-[var(--df-text-muted)]',
                      ]"
                    >
                      #{{ idx + 1 }}
                    </span>
                    <span class="font-mono-tabular font-semibold text-[var(--df-text)]">
                      {{ formatCoastalDistance(entry.distanceM) }}
                    </span>
                    <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
                    <span class="text-[var(--df-text-secondary)] truncate">
                      {{ localeStore.t('title.cruiseBoardBestArch', { count: entry.checkpoints }) }}
                    </span>
                  </div>
                  <span class="font-mono-tabular text-[var(--df-text-muted)] shrink-0">
                    {{ localeStore.t('title.cruiseBoardPts', { score: entry.score }) }}
                  </span>
                </li>
              </ol>

              <p
                v-else
                data-testid="coastal-leaderboard-empty"
                class="text-[11px] text-[var(--df-text-muted)] leading-snug"
              >
                {{ localeStore.t('title.cruiseBoardEmpty') }}
              </p>
            </div>

            <!-- Quiet Hub Footer: Live Progress -->
            <div class="px-5 py-2.5 border-t border-[var(--df-border)]/75 bg-[var(--df-surface-soft)]/50 dark:bg-[#0D171C]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span class="text-[var(--df-text-muted)] tabular-nums">
                <template v-if="gameRoomStore.aggregateStats.totalRounds > 0">
                  {{
                    localeStore.t('title.gameRoomRoundsMeta', {
                      rounds: gameRoomStore.aggregateStats.totalRounds,
                      score: gameRoomStore.aggregateStats.highestScore,
                    })
                  }}
                </template>
                <template v-else>
                  {{ localeStore.t('title.gameRoomMeta', { count: featuredGames.length }) }}
                </template>
              </span>

              <button
                type="button"
                class="inline-flex items-center gap-1 text-[var(--df-accent)] font-medium hover:underline underline-offset-4 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                @click="openGameRoomLobby()"
              >
                <span>{{ localeStore.t('title.gameRoomOpenAll') }}</span>
                <ChevronRight class="w-3.5 h-3.5 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Compact Home Pro Co-Pilot Strip (Single-Elevation, Zero Pill Clutter) -->
      <section
        data-testid="home-pro-copilot-card"
        :aria-label="localeStore.t('copilot.aria')"
        class="w-full rounded-xl bg-[var(--df-surface)]/92 dark:bg-[#0F1B21]/92 border border-[var(--df-border)] px-4 py-3 grid grid-cols-1 md:grid-cols-3 gap-3 items-center tabular-nums"
      >
        <!-- Slot 1: Active Desk Profile & 60s Workstation Audit -->
        <div class="flex items-center justify-between gap-2.5 md:pr-3 md:border-r md:border-[var(--df-border)]/80 min-w-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <Monitor class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
            <div class="min-w-0 text-xs">
              <div class="font-semibold text-[var(--df-text)] truncate">
                {{
                  userStore.isAuthenticated
                    ? (proWorkspaceStore.activeDeskProfile?.name || localeStore.t('copilot.defaultDesk'))
                    : localeStore.t('copilot.defaultDesk')
                }}
              </div>
              <div class="text-[11px] text-[var(--df-text-muted)] truncate">
                <template v-if="userStore.isAuthenticated && proWorkspaceStore.latestAudit">
                  {{ localeStore.t('copilot.auditScore', { score: proWorkspaceStore.latestAudit.score }) }}
                </template>
                <template v-else>
                  {{ localeStore.t('copilot.auditNotRun') }}
                </template>
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="copilot-audit-btn"
            class="text-xs font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer shrink-0"
            @click="emit('open-guardian', { view: 'audit' })"
          >
            {{ localeStore.t('copilot.auditAction') }}
          </button>
        </div>

        <!-- Slot 2: 7-Day Targeted Recovery Track -->
        <div class="flex items-center justify-between gap-2.5 md:pr-3 md:border-r md:border-[var(--df-border)]/80 min-w-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <CalendarCheck2 class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
            <div class="min-w-0 text-xs">
              <template v-if="userStore.isAuthenticated && copilotTrack">
                <div class="font-semibold text-[var(--df-text)] truncate">
                  {{ localeStore.t(`tracks.${copilotTrack.track.id}.name`) }}
                </div>
                <div class="text-[11px] text-[var(--df-text-muted)] truncate">
                  {{ localeStore.t('tracks.dayProgress', { done: copilotTrack.completedDaysCount, total: 7 }) }}
                  · {{ localeStore.t('tracks.stiffnessDeltaLine', { before: copilotTrack.state.baselineStiffness, now: copilotTrack.state.latestStiffness }) }}
                </div>
              </template>
              <template v-else>
                <div class="font-semibold text-[var(--df-text)] truncate">
                  {{ localeStore.t('copilot.tracksTitle') }}
                </div>
                <div class="text-[11px] text-[var(--df-text-muted)] truncate">
                  {{ localeStore.t('copilot.tracksSub') }}
                </div>
              </template>
            </div>
          </div>
          <button
            v-if="copilotTrack && !copilotTrack.isCompleted && userStore.isAuthenticated && userStore.hasProAccess"
            type="button"
            data-testid="copilot-start-track-day-btn"
            class="text-xs font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer shrink-0"
            @click="launchCopilotTrackDay"
          >
            {{ localeStore.t('tracks.startDayShort', { day: copilotTrack.currentDayNumber }) }}
          </button>
          <button
            v-else
            type="button"
            data-testid="copilot-tracks-btn"
            class="text-xs font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer shrink-0"
            @click="
              userStore.isAuthenticated
                ? emit('open-analytics', { tab: 'tracks' })
                : emit('open-shop', { tab: 'plans', source: 'home_copilot' })
            "
          >
            {{ localeStore.t('copilot.tracksAction') }}
          </button>
        </div>

        <!-- Slot 3: Live Pro Shortcuts OR Trial / Waitlist CTA -->
        <div class="flex items-center justify-between gap-2 min-w-0 text-xs">
          <template v-if="userStore.isAuthenticated && userStore.hasProAccess">
            <div class="flex items-center gap-3 min-w-0">
              <button
                type="button"
                data-testid="copilot-guardian-btn"
                class="inline-flex items-center gap-1.5 font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer"
                @click="emit('open-guardian', { view: 'monitor' })"
              >
                <Radar class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                <span>{{ localeStore.t('copilot.guardianPipLink') }}</span>
              </button>
              <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
              <button
                type="button"
                data-testid="copilot-heatmap-btn"
                class="inline-flex items-center gap-1.5 font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer"
                @click="emit('open-analytics', { tab: 'heatmap' })"
              >
                <Flame class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                <span>{{ localeStore.t('copilot.heatmapLink') }}</span>
              </button>
            </div>
            <span class="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 whitespace-nowrap shrink-0">
              {{
                userStore.proAccess.isPermanentPro
                  ? localeStore.t('bio.proActiveTag')
                  : localeStore.t('bio.trialDaysLeft', { days: userStore.proAccess.daysRemaining })
              }}
            </span>
          </template>
          <template v-else>
            <div class="min-w-0">
              <div class="font-semibold text-[var(--df-text)] truncate">
                {{ localeStore.t('copilot.proLockedTitle') }}
              </div>
              <div class="text-[11px] text-[var(--df-text-muted)] truncate">
                {{ localeStore.t('copilot.proLockedSub') }}
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              data-testid="copilot-unlock-btn"
              class="shrink-0"
              @click="emit('open-shop', { tab: 'plans', focusWaitlist: !userStore.proAccess.canStartTrial, source: 'home_copilot' })"
            >
              <span>
                {{
                  userStore.proAccess.canStartTrial
                    ? localeStore.t('copilot.tryProBtn')
                    : localeStore.t('waitlist.notifyShortBtn')
                }}
              </span>
            </Button>
          </template>
        </div>
      </section>

      <!-- Quiet Bottom Footer (Right Clearance for Persistent Corner Audio Widget) -->
      <footer class="flex flex-wrap items-center justify-between gap-2 pr-32 sm:pr-36 text-[11px] text-[var(--df-text-muted)]">
        <p class="tracking-wide">
          {{ localeStore.t('title.controlsHint') }}
        </p>
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            data-testid="footer-feedback-btn"
            class="inline-flex items-center gap-1 font-medium text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
            @click="emit('open-feedback', { source: 'footer', area: 'general' })"
          >
            <MessageSquareHeart class="w-3 h-3 shrink-0" />
            <span>{{ localeStore.t('feedback.footerLink') }}</span>
          </button>
          <span aria-hidden="true" class="opacity-60">·</span>
          <a
            href="/evidence"
            data-testid="footer-evidence-link"
            class="hover:text-[var(--df-text)] hover:underline underline-offset-4 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click.prevent="emit('open-evidence-page')"
          >
            {{ localeStore.t('evidence.navLabel') }}
          </a>
          <span aria-hidden="true" class="opacity-60">·</span>
          <a
            href="/privacy"
            data-testid="footer-privacy-link"
            class="hover:text-[var(--df-text)] hover:underline underline-offset-4 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click.prevent="emit('open-legal', 'privacy')"
          >
            {{ localeStore.t('legal.footerPrivacy') }}
          </a>
          <span aria-hidden="true" class="opacity-60">·</span>
          <a
            href="/terms"
            data-testid="footer-terms-link"
            class="hover:text-[var(--df-text)] hover:underline underline-offset-4 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click.prevent="emit('open-legal', 'terms')"
          >
            {{ localeStore.t('legal.footerTerms') }}
          </a>
          <span aria-hidden="true" class="opacity-60">·</span>
          <a
            href="/disclaimer"
            data-testid="footer-disclaimer-link"
            class="hover:text-[var(--df-text)] hover:underline underline-offset-4 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click.prevent="emit('open-legal', 'disclaimer')"
          >
            {{ localeStore.t('legal.footerDisclaimer') }}
          </a>
          <span aria-hidden="true" class="opacity-60">·</span>
          <span class="tabular-nums opacity-85">
            {{ localeStore.t('title.metFooter') }}
          </span>
        </div>
      </footer>
    </div>

    <!-- Plain-Language "What is MediaPipe?" & Privacy Clarity Modal -->
    <PrivacyInfoModal
      :open="privacyModalOpen"
      @close="privacyModalOpen = false"
      @start-camera="launchCameraSession()"
      @start-simulated="launchSimulatedSession()"
    />

    <!-- Game Mechanics & Start-to-End Journey Guide (HP, XP, Sparks, Daily Goal & Streak) -->
    <MechanicsGuideModal
      :open="mechanicsModalOpen"
      @close="mechanicsModalOpen = false"
      @open-shop="emit('open-shop')"
      @start-session="launchCameraSession()"
    />
  </section>
</template>
