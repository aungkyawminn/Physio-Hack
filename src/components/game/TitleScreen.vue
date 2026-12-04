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
  Gamepad2,
  ArrowRight,
  ChevronRight,
  BookOpen,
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
import { useAlignmentStore } from '../../stores/alignmentStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';
import { STIFFNESS_CHECKINS, getCheckInRecommendation } from '../../services/explainerTimeline.js';
import { getPlayableGames } from '../../services/gameRoomRegistry.js';
import {
  SANCTUARY_ASSET_KEYS,
  resolveSanctuaryAtmosphere,
} from '../../services/sanctuaryBackdrop.js';
import sanctuaryNordicLightUrl from '../../assets/images/sanctuary_nordic_light_1796295048512.jpg';
import sanctuaryNordicDarkUrl from '../../assets/images/sanctuary_nordic_dark_1796295050338.jpg';
import sanctuaryKyotoMossUrl from '../../assets/images/theme_kyoto_moss_1795491826755.jpg';
import sanctuaryTwilightFjordUrl from '../../assets/images/sanctuary_twilight_fjord_1796295051930.jpg';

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
const alignmentStore = useAlignmentStore();

const imageFailed = ref(false);
const theaterRef = ref(null);
const cinemaModalOpen = ref(false);
const privacyModalOpen = ref(false);
const mechanicsModalOpen = ref(false);
const selectedCheckInId = ref('shoulders');
const checkInExplicitlySelected = ref(false);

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

function selectCheckIn(id) {
  selectedCheckInId.value = id;
  checkInExplicitlySelected.value = true;
}

const SANCTUARY_IMAGE_MAP = Object.freeze({
  [SANCTUARY_ASSET_KEYS.NORDIC_LIGHT]: sanctuaryNordicLightUrl,
  [SANCTUARY_ASSET_KEYS.NORDIC_DARK]: sanctuaryNordicDarkUrl,
  [SANCTUARY_ASSET_KEYS.KYOTO_MOSS]: sanctuaryKyotoMossUrl,
  [SANCTUARY_ASSET_KEYS.TWILIGHT_FJORD]: sanctuaryTwilightFjordUrl,
});

const sanctuaryAtmosphere = computed(() =>
  resolveSanctuaryAtmosphere({
    equippedThemeId: userStore.entitlements.equippedThemeId,
    colorMode: themeStore.mode,
  })
);

const backdropSrc = computed(
  () => SANCTUARY_IMAGE_MAP[sanctuaryAtmosphere.value.assetKey] || sanctuaryNordicLightUrl
);

watch(backdropSrc, () => {
  imageFailed.value = false;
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

const activeStartingMoveLabel = computed(() => {
  if (activeCheckIn.value?.moveShortKey) {
    return localeStore.t(activeCheckIn.value.moveShortKey);
  }
  return localeStore.t('checkin.shoulders.moveShort');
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
  if (userStore.readiness.tone === 'emerald') {
    return 'bg-gradient-to-r from-emerald-600 to-emerald-400 dark:from-emerald-500 dark:to-emerald-300';
  }
  if (userStore.readiness.tone === 'amber') {
    return 'bg-gradient-to-r from-amber-600 to-amber-400 dark:from-amber-500 dark:to-amber-300';
  }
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
  if (e.key === 'Enter' || e.key === ' ') {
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
  <div
    data-testid="title-screen-root"
    class="fixed inset-0 w-full h-full overflow-y-auto overflow-x-hidden select-none bg-[var(--df-bg)] text-[var(--df-text)]"
  >
    <!-- Living Architectural Sanctuary Backdrop (Sunlit Morning / Twilight Lantern Vibe) -->
    <div class="fixed inset-0 pointer-events-none overflow-hidden" data-testid="sanctuary-backdrop">
      <img
        v-if="!imageFailed"
        :key="backdropSrc"
        :src="backdropSrc"
        :alt="sanctuaryAtmosphere.altText"
        referrerpolicy="no-referrer"
        :class="[
          'w-full h-full object-cover object-center sanctuary-bg-still transition-opacity duration-500',
          sanctuaryAtmosphere.imageFilterClass,
        ]"
        @error="imageFailed = true"
      />
      <div
        v-else
        class="w-full h-full bg-gradient-to-br from-[#E4EFEA] via-[#F4F7F6] to-[#DCE8E3] dark:from-[#0E181D] dark:via-[#16252C] dark:to-[#1F3035]"
      />
      <!-- Asymmetric reading veil: crisp WCAG contrast behind left text, clear sunlit/twilight window on right -->
      <div :class="['absolute inset-0 transition-colors duration-500', sanctuaryAtmosphere.scrimVariant]" />
      <!-- Subtle top-bar & footer feathering -->
      <div :class="['absolute inset-0 transition-colors duration-500', sanctuaryAtmosphere.edgeVariant]" />
      <!-- Gentle sunbeam / lantern ambient light wash -->
      <div
        :class="[
          'absolute inset-0 sanctuary-sunbeam-aura transition-opacity duration-500',
          sanctuaryAtmosphere.glowVariant,
        ]"
      />
    </div>

    <!-- Pure Single-Screen Sanctuary Shell -->
    <div class="relative z-10 min-h-full w-full max-w-[1280px] mx-auto flex flex-col justify-between px-4 sm:px-8 lg:px-12 pt-4 sm:py-5 pb-20 sm:pb-5 gap-6">
      <!-- TOP BAR: Clean 3-Zone Contract (Brand — Plain Text Nav — Slim Preferences & Auth) -->
      <header class="w-full">
        <div class="flex items-center justify-between gap-4 sm:gap-8 h-11">
          <!-- Zone 1: Single-Line Brand Wordmark -->
          <div class="flex items-center gap-2.5 shrink-0">
            <BrandMark />
            <span class="font-display text-[15px] sm:text-lg font-bold tracking-tight text-[var(--df-text)] whitespace-nowrap">
              Physio Hack
            </span>
          </div>

          <!-- Zone 2: Clean Desktop Navigation Links -->
          <nav
            aria-label="Primary navigation"
            class="hidden md:flex items-center gap-7 text-[13px] font-medium"
          >
            <button
              type="button"
              data-testid="nav-gameroom-link"
              class="inline-flex items-center gap-1.5 text-[var(--df-accent)] font-semibold hover:opacity-80 whitespace-nowrap shrink-0 cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="openGameRoomLobby()"
            >
              <Gamepad2 class="w-4 h-4 shrink-0" />
              <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
            </button>

            <button
              type="button"
              data-testid="open-guardian-btn"
              class="whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              :class="
                guardianStore.active
                  ? 'text-emerald-700 dark:text-emerald-300 font-semibold'
                  : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]'
              "
              @click="emit('open-guardian')"
            >
              {{
                guardianStore.active
                  ? localeStore.t('title.guardianWatching')
                  : localeStore.t('title.guardianBtn')
              }}
            </button>

            <button
              v-if="userStore.isAuthenticated"
              type="button"
              data-testid="open-analytics-btn"
              class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="emit('open-analytics')"
            >
              {{ localeStore.t('title.navInsights') }}
            </button>

            <button
              type="button"
              data-testid="open-shop-btn"
              class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
              @click="emit('open-shop')"
            >
              {{ localeStore.t('title.navPlans') }}
            </button>
          </nav>

          <!-- Zone 3: Compact Language, Theme, Settings & Sign-In -->
          <div class="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              :aria-label="localeStore.t('common.language')"
              class="h-8 px-2 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] text-xs font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="toggleLocale"
            >
              {{ nextLocaleLabel }}
            </button>

            <button
              type="button"
              data-testid="theme-toggle"
              :aria-label="localeStore.t('theme.toggleAria')"
              :aria-pressed="themeStore.isDark"
              :title="themeStore.isDark ? localeStore.t('theme.light') : localeStore.t('theme.dark')"
              class="h-8 w-8 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-text)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="themeStore.toggleMode()"
            >
              <Sun v-if="themeStore.isDark" class="w-4 h-4 text-amber-400" />
              <Moon v-else class="w-4 h-4 text-slate-600" />
            </button>

            <button
              type="button"
              data-testid="open-settings-btn"
              :aria-label="localeStore.t('title.settingsBtn')"
              :title="localeStore.t('title.settingsBtn')"
              class="h-8 w-8 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-text)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
              @click="emit('open-settings')"
            >
              <Settings class="w-4 h-4" />
            </button>

            <template v-if="userStore.isAuthenticated">
              <button
                v-if="adminStore.isAdmin"
                type="button"
                data-testid="open-admin-btn"
                class="h-8 px-2 rounded-md hover:bg-[var(--df-surface)]/85 text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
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
                class="h-8 px-2.5 rounded-md border border-[var(--df-border)] bg-[var(--df-surface)]/80 dark:bg-[#132026]/80 hover:bg-[var(--df-surface-soft)] text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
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
                class="h-8 px-2.5 rounded-md border border-[var(--df-border)] bg-[var(--df-surface)]/80 dark:bg-[#132026]/80 hover:bg-[var(--df-surface-soft)] text-xs font-medium text-[var(--df-text)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                @click="userStore.loginWithGoogle()"
              >
                <LogIn class="w-3.5 h-3.5" />
                <span class="sm:hidden">{{ localeStore.t('title.signInShort') }}</span>
                <span class="hidden sm:inline">{{ localeStore.t('title.signInGoogle') }}</span>
              </button>
            </template>
          </div>
        </div>

        <!-- Mobile Quick-Nav Strip (< 768px only) -->
        <nav
          aria-label="Mobile quick navigation"
          class="flex md:hidden items-center justify-between gap-2 pt-2.5 mt-2 border-t border-[var(--df-border)]/70 text-xs font-medium"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1 text-[var(--df-accent)] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            @click="openGameRoomLobby()"
          >
            <Gamepad2 class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
          </button>
          <button
            type="button"
            class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap shrink-0 cursor-pointer"
            @click="emit('open-guardian')"
          >
            {{ guardianStore.active ? localeStore.t('title.guardianWatching') : localeStore.t('title.navGuardian') }}
          </button>
          <button
            v-if="userStore.isAuthenticated"
            type="button"
            class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap shrink-0 cursor-pointer"
            @click="emit('open-analytics')"
          >
            {{ localeStore.t('title.navInsights') }}
          </button>
          <button
            type="button"
            class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap shrink-0 cursor-pointer"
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

      <!-- CALM SPLIT-STAGE HERO: Intuitive 2-Step Launcher (Left) + Unified Discovery Stage (Right) -->
      <main class="my-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <!-- LEFT COLUMN: Self-Explanatory 2-Step Flow with Gentle Beginner Labels -->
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

          <!-- Editorial Display Headline + Plain 1-Sentence How-It-Works Hook -->
          <h1
            :class="[
              'font-display font-bold tracking-tight text-balance text-[var(--df-text)]',
              localeStore.locale === 'my'
                ? 'text-[clamp(1.65rem,2.7vw,2.3rem)] leading-[1.42]'
                : 'text-[clamp(2rem,3.3vw,2.85rem)] leading-[1.12]',
            ]"
          >
            {{ localeStore.t('title.heroHeadline') }}
          </h1>
          <p class="mt-2.5 text-sm sm:text-[15px] text-[var(--df-text-secondary)] leading-relaxed max-w-lg">
            {{ localeStore.t('title.heroSimpleHow') }}
          </p>

          <!-- Signed-In Only Compact Body Energy Bar (Cleanly Hidden When Logged Out) -->
          <div
            v-if="userStore.isAuthenticated"
            data-tour-target="readiness"
            class="mt-5 pt-3.5 border-t border-[var(--df-border)]/75 space-y-2 tabular-nums"
          >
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
          </div>

          <!-- STEP 1: Tactile Stiffness Selector + Crisp 1-Line Instant Preview -->
          <div class="mt-6 space-y-2.5">
            <h2 class="text-xs font-semibold text-[var(--df-text)]">
              {{ localeStore.t('checkin.step1Label') }}
            </h2>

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

            <!-- Quiet 1-Line Selection Feedback + Evidence Drawer Trigger -->
            <div
              data-testid="checkin-evidence-preview"
              class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5 text-xs text-[var(--df-text-secondary)] tabular-nums"
            >
              <p class="min-w-0">
                <strong class="font-semibold text-[var(--df-accent)]">{{ activeProtocolName }}</strong>
                <span aria-hidden="true" class="mx-1.5 text-[var(--df-text-muted)]">·</span>
                <span>{{ localeStore.t('checkin.startsWithMove', { move: activeStartingMoveLabel }) }}</span>
              </p>
              <button
                type="button"
                data-testid="checkin-open-evidence-btn"
                class="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--df-text-muted)] hover:text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                @click="openCheckInEvidence"
              >
                <BookOpen class="w-3 h-3 shrink-0" />
                <span>{{ localeStore.t('title.evidenceShort') }}</span>
              </button>
            </div>
          </div>

          <!-- Live Posture Guardian Alert (Appears ONLY when posture rescue is actively triggered) -->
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

          <!-- STEP 2: Clear Primary Action + Gentle Beginner Helper Row -->
          <div class="mt-6 space-y-2.5">
            <h2 class="text-xs font-semibold text-[var(--df-text)]">
              {{ localeStore.t('title.step2Label') }}
            </h2>

            <div data-tour-target="cta" class="flex flex-wrap items-center gap-2.5">
              <Button
                variant="primary"
                size="md"
                data-start="true"
                @click="launchCameraSession()"
              >
                <Play class="w-4 h-4 fill-current" />
                <span>{{ localeStore.t('title.startSession') }}</span>
              </Button>

              <Button
                variant="outline"
                size="md"
                @click="launchSimulatedSession()"
              >
                <Keyboard class="w-4 h-4" />
                <span>{{ localeStore.t('title.simulatedMode') }}</span>
              </Button>
            </div>

            <!-- Beginner-Friendly Instruction Strip (Fits Cleanly on One Line on Desktop) -->
            <div class="pt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--df-text-muted)]">
              <span class="inline-flex items-center gap-1">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 hover:text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                  :class="showFirstTimeBanner ? 'text-[var(--df-accent)] font-semibold' : 'text-[var(--df-text-secondary)]'"
                  @click="emit('open-tour')"
                >
                  <Compass class="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {{
                      showFirstTimeBanner
                        ? `${localeStore.t('title.beginnerPrefix')} ${localeStore.t('title.beginnerGuide')}`
                        : localeStore.t('title.beginnerGuide')
                    }}
                  </span>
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

              <span aria-hidden="true" class="opacity-60">·</span>

              <button
                type="button"
                data-testid="home-align-camera-btn"
                class="inline-flex items-center gap-1 hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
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
                      : localeStore.t('title.alignCameraShort')
                  }}
                </span>
              </button>

              <span aria-hidden="true" class="opacity-60">·</span>

              <button
                type="button"
                data-testid="how-mechanics-btn"
                class="inline-flex items-center gap-1 text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                @click="mechanicsModalOpen = true"
              >
                <HelpCircle class="w-3.5 h-3.5 shrink-0" />
                <span>{{ localeStore.t('title.howRewardsShort') }}</span>
              </button>
            </div>
          </div>
        </div>

        <!-- RIGHT COLUMN: Single-Bar Interactive Discovery Stage (30s Preview | 10s Breath | 7 Stretches | Games) -->
        <div data-tour-target="menu" class="lg:col-span-6 w-full">
          <ExplainerTheater
            ref="theaterRef"
            :suspended="hasOpenModal || privacyModalOpen || mechanicsModalOpen"
            :selected-check-in-id="selectedCheckInId"
            :games-count="featuredGames.length"
            @practice-stage="(payload) => launchSimulatedSession(payload)"
            @start-camera="launchCameraSession()"
            @open-game-room="openGameRoomLobby()"
            @cinema-change="(isOpen) => (cinemaModalOpen = isOpen)"
          >
            <template #games>
              <!-- Clean Motion Games Discovery Panel -->
              <div class="px-5 py-4 border-b border-[var(--df-border)]/80 flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0">
                  <h2 class="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--df-text)]">
                    {{ localeStore.t('title.gamesCompactHeading') }}
                  </h2>
                  <p class="text-xs text-[var(--df-text-secondary)] mt-0.5">
                    {{ localeStore.t('title.gamesCompactSub') }}
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  data-testid="open-gameroom-btn"
                  class="shrink-0"
                  @click="openGameRoomLobby()"
                >
                  <span>{{ localeStore.t('title.enterGameRoom') }}</span>
                  <ArrowRight class="w-3.5 h-3.5" />
                </Button>
              </div>

              <!-- 2 Flagship Motion Games -->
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
                    <p class="text-[11px] text-[var(--df-text-muted)] leading-snug mt-1">
                      {{ localeStore.t(`title.gameShort.${game.id}`) }}
                    </p>
                  </div>
                </button>
              </div>

              <!-- 5 Quick-Launch Mini-Games -->
              <div class="grid grid-cols-2 sm:grid-cols-5 gap-px bg-[var(--df-border)]/70 border-b border-[var(--df-border)]/70">
                <button
                  v-for="game in quickGames"
                  :key="game.id"
                  type="button"
                  :data-testid="`landing-game-row-${game.id}`"
                  class="px-2.5 py-3 bg-[var(--df-surface)] flex flex-col items-center text-center gap-1.5 hover:bg-[var(--df-surface-soft)]/90 dark:hover:bg-[#16262F]/90 transition-colors cursor-pointer group focus-visible:outline-none focus-visible:bg-[var(--df-surface-soft)] dark:focus-visible:bg-[#16262F]"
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

              <!-- Quiet 1-Line Games Footer -->
              <div class="px-5 py-2.5 bg-[var(--df-surface-soft)]/50 dark:bg-[#0D171C]/70 flex flex-wrap items-center justify-between gap-2 text-[11px]">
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
            </template>
          </ExplainerTheater>
        </div>
      </main>

      <!-- Quiet Single-Line Footer (Right Clearance for Persistent Corner Audio Control) -->
      <footer class="flex flex-wrap items-center justify-between gap-2 pr-32 sm:pr-36 text-[11px] text-[var(--df-text-muted)]">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            data-testid="footer-feedback-btn"
            class="inline-flex items-center gap-1 font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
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

    <!-- Game Mechanics & Start-to-End Journey Guide (Body Energy, XP, Sparks, Daily Goal & Streak) -->
    <MechanicsGuideModal
      :open="mechanicsModalOpen"
      @close="mechanicsModalOpen = false"
      @open-shop="emit('open-shop')"
      @start-session="launchCameraSession()"
    />
  </div>
</template>
