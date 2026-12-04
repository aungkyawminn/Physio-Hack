<script setup>
import { computed, defineAsyncComponent, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { Crown, X } from 'lucide-vue-next';
import TitleScreen from './components/game/TitleScreen.vue';
import LegalPage from './components/game/LegalPage.vue';
import HorizonRestOverlay from './components/game/HorizonRestOverlay.vue';
import FloatingPipDock from './components/game/FloatingPipDock.vue';
import AudioControlWidget from './components/ui/AudioControlWidget.vue';

const GameCanvas = defineAsyncComponent(() => import('./components/game/GameCanvas.vue'));
const CalibrationOverlay = defineAsyncComponent(() => import('./components/game/CalibrationOverlay.vue'));
const GameHud = defineAsyncComponent(() => import('./components/game/GameHud.vue'));
const PauseModal = defineAsyncComponent(() => import('./components/game/PauseModal.vue'));
const SessionSummaryModal = defineAsyncComponent(() => import('./components/game/SessionSummaryModal.vue'));
const ShopModal = defineAsyncComponent(() => import('./components/game/ShopModal.vue'));
const InsightsPage = defineAsyncComponent(() => import('./components/game/InsightsPage.vue'));
const SettingsModal = defineAsyncComponent(() => import('./components/game/SettingsModal.vue'));
const GuidedTourOverlay = defineAsyncComponent(() => import('./components/game/GuidedTourOverlay.vue'));
const PostureGuardianPage = defineAsyncComponent(() => import('./components/game/PostureGuardianPage.vue'));
const ClinicalEvidenceModal = defineAsyncComponent(() => import('./components/game/ClinicalEvidenceModal.vue'));
const EvidencePage = defineAsyncComponent(() => import('./components/game/EvidencePage.vue'));
const FeedbackModal = defineAsyncComponent(() => import('./components/game/FeedbackModal.vue'));
const CameraAlignmentModal = defineAsyncComponent(() => import('./components/game/CameraAlignmentModal.vue'));
const AdminConsole = defineAsyncComponent(() => import('./components/admin/AdminConsole.vue'));
const GameRoomShell = defineAsyncComponent(() => import('./components/gameroom/GameRoomShell.vue'));
import { useGameStore } from './stores/gameStore.js';
import { useGameRoomStore } from './stores/gameRoomStore.js';
import { useUserStore } from './stores/userStore.js';
import { useLocaleStore } from './stores/localeStore.js';
import { useThemeStore } from './stores/themeStore.js';
import { useGuardianStore } from './stores/guardianStore.js';
import { useConfigStore } from './stores/configStore.js';
import { useShopStore } from './stores/shopStore.js';
import { useAdminStore } from './stores/adminStore.js';
import { useAudioStore } from './stores/audioStore.js';
import { useProWorkspaceStore } from './stores/proWorkspaceStore.js';
import { useAlignmentStore } from './stores/alignmentStore.js';
import { soundEngine } from './services/soundEngine.js';
import { readTourSeenFlag, writeTourSeenFlag } from './services/tourSteps.js';
import {
  getEvidenceForStage,
  getEvidenceBundleForCheckIn,
  getEvidenceBundleForProtocol,
  parseEvidenceRouteFromLocation,
} from './services/clinicalEvidence.js';
import { applySeoMetadata } from './services/seoManager.js';
import { parseLegalTabFromLocation, sanitizeLegalTab } from './services/legalContent.js';
import {
  initAnalytics,
  trackScreenView,
  trackSessionStart,
  trackSessionComplete,
} from './services/analytics.js';

const gameStore = useGameStore();
const gameRoomStore = useGameRoomStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();
const themeStore = useThemeStore();
const guardianStore = useGuardianStore();
const configStore = useConfigStore();
const shopStore = useShopStore();
const adminStore = useAdminStore();
const audioStore = useAudioStore();
const proWorkspaceStore = useProWorkspaceStore();
const alignmentStore = useAlignmentStore();

const canvasCompRef = ref(null);
const gameRoomShellRef = ref(null);
const shopOpen = ref(false);
const shopLaunch = ref({ tab: 'plans', focusWaitlist: false, source: 'plans' });
const analyticsOpen = ref(false);
const analyticsInitialTab = ref('overview');
const settingsOpen = ref(false);
const guardianOpen = ref(false);
const guardianInitialView = ref('monitor');
const tourOpen = ref(false);
const tourSeen = ref(true);
const feedbackOpen = ref(false);
const feedbackLaunch = ref({ source: 'header', area: 'general' });
const initialRouteLegalTab =
  typeof window !== 'undefined' ? parseLegalTabFromLocation(window.location) : null;
const initialRouteEvidence =
  typeof window !== 'undefined' ? parseEvidenceRouteFromLocation(window.location) : null;
const legalOpen = ref(Boolean(initialRouteLegalTab));
const legalTab = ref(initialRouteLegalTab || 'privacy');
const evidencePageOpen = ref(Boolean(initialRouteEvidence) && !initialRouteLegalTab);
const evidencePageItemId = ref(initialRouteEvidence?.itemId || '');

function syncPublicRouteBrowserUrl(targetPathOrNull, { push = true } = {}) {
  if (typeof window === 'undefined' || !window.history || typeof window.history.replaceState !== 'function') {
    return;
  }
  try {
    const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
    const params = new URLSearchParams(window.location.search);
    const hasRouteQuery = params.has('legal') || params.has('view') || params.has('item');
    const langSuffix =
      (params.get('lang') || '').toLowerCase() === 'my' && localeStore.locale === 'my'
        ? '?lang=my'
        : '';

    if (targetPathOrNull) {
      if (currentPath === targetPathOrNull && !hasRouteQuery) {
        return;
      }
      const nextUrl = `${targetPathOrNull}${langSuffix}`;
      if (push && typeof window.history.pushState === 'function') {
        window.history.pushState({ publicRoute: targetPathOrNull }, '', nextUrl);
      } else {
        window.history.replaceState({ publicRoute: targetPathOrNull }, '', nextUrl);
      }
    } else if (
      currentPath === '/privacy' ||
      currentPath === '/privacy-policy' ||
      currentPath === '/terms' ||
      currentPath === '/terms-of-service' ||
      currentPath === '/disclaimer' ||
      currentPath === '/wellness-disclaimer' ||
      currentPath === '/evidence' ||
      currentPath === '/science' ||
      currentPath === '/benefits-sources' ||
      hasRouteQuery
    ) {
      const homeUrl = `/${langSuffix}`;
      if (push && typeof window.history.pushState === 'function') {
        window.history.pushState({}, '', homeUrl);
      } else {
        window.history.replaceState({}, '', homeUrl);
      }
    }
  } catch {
    // Ignore history API restrictions in sandboxed frames
  }
}

function openLegal(tab = 'privacy') {
  const safeTab = sanitizeLegalTab(tab);
  shopOpen.value = false;
  settingsOpen.value = false;
  analyticsOpen.value = false;
  guardianOpen.value = false;
  tourOpen.value = false;
  feedbackOpen.value = false;
  evidencePageOpen.value = false;
  evidencePageItemId.value = '';
  if (gameRoomStore.isOpen) {
    handleCloseGameRoom();
  }
  legalTab.value = safeTab;
  legalOpen.value = true;
  syncPublicRouteBrowserUrl(`/${safeTab}`, { push: true });
}

function handleLegalTabChange(nextTab) {
  const safeTab = sanitizeLegalTab(nextTab);
  legalTab.value = safeTab;
  legalOpen.value = true;
  evidencePageOpen.value = false;
  syncPublicRouteBrowserUrl(`/${safeTab}`, { push: true });
}

function closeLegal() {
  legalOpen.value = false;
  syncPublicRouteBrowserUrl(null, { push: true });
}

function openEvidencePage(itemId = '') {
  shopOpen.value = false;
  settingsOpen.value = false;
  analyticsOpen.value = false;
  guardianOpen.value = false;
  tourOpen.value = false;
  feedbackOpen.value = false;
  legalOpen.value = false;
  evidenceModal.value = { open: false, items: [], initialId: '', contextLabel: '', autoPaused: false };
  if (gameRoomStore.isOpen) {
    handleCloseGameRoom();
  }
  if (gameStore.screen === 'gameover') {
    gameStore.returnToTitle();
  }
  evidencePageItemId.value = typeof itemId === 'string' ? itemId : '';
  evidencePageOpen.value = true;
  syncPublicRouteBrowserUrl('/evidence', { push: true });
}

function closeEvidencePage() {
  evidencePageOpen.value = false;
  evidencePageItemId.value = '';
  syncPublicRouteBrowserUrl(null, { push: true });
}

function handlePopState() {
  const tab = parseLegalTabFromLocation(window.location);
  const evidenceRoute = parseEvidenceRouteFromLocation(window.location);
  if (tab) {
    legalTab.value = tab;
    legalOpen.value = true;
    evidencePageOpen.value = false;
    evidencePageItemId.value = '';
  } else if (evidenceRoute) {
    legalOpen.value = false;
    evidencePageItemId.value = evidenceRoute.itemId || '';
    evidencePageOpen.value = true;
  } else {
    if (legalOpen.value) legalOpen.value = false;
    if (evidencePageOpen.value) {
      evidencePageOpen.value = false;
      evidencePageItemId.value = '';
    }
  }
}

function openFeedback(payload = {}) {
  const { source = 'header', area = 'general' } =
    payload && typeof payload === 'object' ? payload : {};
  feedbackLaunch.value = { source, area };
  feedbackOpen.value = true;
}

function openShop(payload = {}) {
  const { tab = 'plans', focusWaitlist = false, source = 'plans' } =
    payload && typeof payload === 'object' ? payload : {};
  settingsOpen.value = false;
  shopLaunch.value = { tab, focusWaitlist, source };
  shopOpen.value = true;
}

function openGuardian(payload = {}) {
  const view = payload && typeof payload === 'object' && payload.view === 'audit' ? 'audit' : 'monitor';
  if (gameRoomStore.isOpen) {
    handleCloseGameRoom();
  }
  if (gameStore.screen === 'gameover') {
    gameStore.returnToTitle();
  }
  shopOpen.value = false;
  analyticsOpen.value = false;
  settingsOpen.value = false;
  guardianInitialView.value = view;
  guardianOpen.value = true;
}

function openAnalytics(payload = {}) {
  if (!userStore.isAuthenticated) {
    return;
  }
  const rawTab = payload && typeof payload === 'object' ? payload.tab : 'overview';
  const tab = ['overview', 'heatmap', 'tracks'].includes(rawTab) ? rawTab : 'overview';
  if (gameRoomStore.isOpen) {
    handleCloseGameRoom();
  }
  if (gameStore.screen === 'gameover') {
    gameStore.returnToTitle();
  }
  shopOpen.value = false;
  guardianOpen.value = false;
  settingsOpen.value = false;
  analyticsInitialTab.value = tab;
  analyticsOpen.value = true;
}

watch(
  () => userStore.isAuthenticated,
  (isAuthed) => {
    if (!isAuthed && analyticsOpen.value) {
      analyticsOpen.value = false;
    }
  }
);
const trialToastVisible = ref(false);
let trialToastTimer = null;

const evidenceModal = ref({
  open: false,
  items: [],
  initialId: '',
  contextLabel: '',
  autoPaused: false,
});

function openClinicalEvidence(payload = {}) {
  const kind = payload?.kind || 'active-stage';
  if (kind === 'checkin') {
    const bundle = getEvidenceBundleForCheckIn(
      payload.checkInId || 'shoulders',
      payload.protocolId || userStore.entitlements.equippedProtocolId || 'daily-desk-relief'
    );
    evidenceModal.value = {
      open: true,
      items: bundle.items,
      initialId: bundle.initialId,
      contextLabel: localeStore.t(bundle.contextTitleKey),
      autoPaused: false,
    };
    return;
  }

  if (kind === 'protocol') {
    const bundle = getEvidenceBundleForProtocol(
      payload.protocolId || 'daily-desk-relief',
      payload.initialStageId || null
    );
    evidenceModal.value = {
      open: true,
      items: bundle.items,
      initialId: bundle.initialId,
      contextLabel: localeStore.t(bundle.contextTitleKey),
      autoPaused: false,
    };
    return;
  }

  // Active clinical session HUD trigger — auto-pause safely without showing PauseModal behind
  const shouldAutoPause = gameStore.screen === 'playing';
  if (shouldAutoPause) {
    gameStore.pauseGame();
  }
  const stageRecord = getEvidenceForStage(payload.stageId || gameStore.activeStageId);
  evidenceModal.value = {
    open: true,
    items: [stageRecord],
    initialId: stageRecord.id,
    contextLabel: localeStore.t('evidence.activeExerciseContext'),
    autoPaused: shouldAutoPause,
  };
}

function closeClinicalEvidence() {
  const shouldResume = evidenceModal.value.autoPaused;
  evidenceModal.value = {
    open: false,
    items: [],
    initialId: '',
    contextLabel: '',
    autoPaused: false,
  };
  if (shouldResume && gameStore.screen === 'paused') {
    gameStore.resumeGame();
  }
}

function showTrialActivatedToast() {
  trialToastVisible.value = true;
  if (trialToastTimer) clearTimeout(trialToastTimer);
  trialToastTimer = setTimeout(() => {
    trialToastVisible.value = false;
  }, 6000);
}

function dismissTrialToast() {
  trialToastVisible.value = false;
  if (trialToastTimer) {
    clearTimeout(trialToastTimer);
    trialToastTimer = null;
  }
}

onUnmounted(() => {
  if (trialToastTimer) clearTimeout(trialToastTimer);
  if (typeof window !== 'undefined') {
    window.removeEventListener('popstate', handlePopState);
  }
});

const hasOpenModal = computed(
  () =>
    shopOpen.value ||
    analyticsOpen.value ||
    settingsOpen.value ||
    guardianOpen.value ||
    tourOpen.value ||
    feedbackOpen.value ||
    legalOpen.value ||
    evidencePageOpen.value ||
    alignmentStore.isOpen ||
    evidenceModal.value.open ||
    adminStore.consoleOpen ||
    gameRoomStore.isOpen
);

watch(
  () => userStore.uid,
  (nextUid) => {
    gameRoomStore.loadBestsForUser(nextUid || 'guest');
  }
);

watch(
  () => proWorkspaceStore.activeDeskProfile,
  (profile) => {
    if (profile) {
      guardianStore.applyDeskProfile(profile);
    }
  },
  { immediate: true }
);

watch(
  () => [audioStore.isEffectivelyMuted, audioStore.isMusicAudible, audioStore.isSfxAudible],
  ([effMuted, musicAudible, sfxAudible]) => {
    gameStore.muted = effMuted;
    gameRoomStore.musicEnabled = musicAudible;
    gameRoomStore.sfxMuted = !sfxAudible;
  },
  { immediate: true }
);

function openAlignmentCheck() {
  shopOpen.value = false;
  settingsOpen.value = false;
  tourOpen.value = false;
  feedbackOpen.value = false;
  alignmentStore.openManualCheck();
}

function openGameRoom({ startGameId = null, preferSimulated = null, skipAlignmentGate = false } = {}) {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  shopOpen.value = false;
  analyticsOpen.value = false;
  settingsOpen.value = false;
  tourOpen.value = false;
  guardianOpen.value = false;
  evidenceModal.value = { open: false, items: [], initialId: '', contextLabel: '', autoPaused: false };
  if (guardianStore.active || guardianStore.calibrating || guardianStore.calibrationGateActive) {
    guardianStore.stopMonitor();
  }
  if (gameStore.screen !== 'title') {
    gameStore.returnToTitle();
  }

  const effectiveMode =
    preferSimulated === true
      ? 'simulated'
      : preferSimulated === false
        ? 'camera'
        : gameRoomStore.preferredInputMode || 'camera';
  if (
    startGameId &&
    effectiveMode === 'camera' &&
    !skipAlignmentGate &&
    !alignmentStore.isVerifiedFor('game')
  ) {
    alignmentStore.openForGame({
      gameId: startGameId,
      onContinueCamera: () =>
        openGameRoom({ startGameId, preferSimulated: false, skipAlignmentGate: true }),
      onSwitchSimulated: () =>
        openGameRoom({ startGameId, preferSimulated: true, skipAlignmentGate: true }),
    });
    return;
  }

  gameRoomStore.openLobby({
    uid: userStore.uid || 'guest',
    startGameId,
    preferSimulated,
  });
}

function handleCloseGameRoom() {
  gameRoomStore.closeGameRoom();
  gameStore.syncBodyState();
}

function openTour() {
  shopOpen.value = false;
  analyticsOpen.value = false;
  settingsOpen.value = false;
  guardianOpen.value = false;
  tourSeen.value = true;
  writeTourSeenFlag(true);
  tourOpen.value = true;
}

function closeTour() {
  tourOpen.value = false;
  tourSeen.value = true;
  writeTourSeenFlag(true);
}

function dismissFirstTimeBanner() {
  tourSeen.value = true;
  writeTourSeenFlag(true);
}

function startSession(preferSimulated = false, launchPayload = null, { skipAlignmentGate = false } = {}) {
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  tourOpen.value = false;
  guardianOpen.value = false;
  analyticsOpen.value = false;
  evidenceModal.value = { open: false, items: [], initialId: '', contextLabel: '', autoPaused: false };
  if (guardianStore.active || guardianStore.calibrating || guardianStore.calibrationGateActive) {
    guardianStore.stopMonitor();
  }

  if (!preferSimulated && !skipAlignmentGate && !alignmentStore.isVerifiedFor('exercise')) {
    alignmentStore.openForExercise({
      onContinueCamera: () => startSession(false, launchPayload, { skipAlignmentGate: true }),
      onSwitchSimulated: () => startSession(true, launchPayload, { skipAlignmentGate: true }),
    });
    return;
  }

  soundEngine.setSoundscape(userStore.entitlements.equippedAudioId || 'warm-chimes');

  const initialStageId =
    typeof launchPayload === 'string'
      ? launchPayload
      : launchPayload && typeof launchPayload.stageId === 'string'
        ? launchPayload.stageId
        : null;
  const protocolId =
    launchPayload && typeof launchPayload === 'object' && typeof launchPayload.protocolId === 'string'
      ? launchPayload.protocolId
      : initialStageId === 'finger-bloom' || initialStageId === 'wrist-tendon-glide'
        ? 'hand-finger-relief'
        : typeof initialStageId === 'string' && initialStageId.startsWith('eye-')
          ? 'digital-eye-reset'
          : null;

  const effectiveDurationMin = userStore.sessionDurationMin || 3;
  gameStore.startCalibration({
    preferSimulated,
    durationMin: effectiveDurationMin,
    initialStageId,
    protocolId,
    startingHp: userStore.currentHeroHp,
  });

  trackSessionStart({
    protocolId: protocolId || userStore.entitlements.equippedProtocolId || 'daily-desk-relief',
    stageId: initialStageId,
    inputMode: preferSimulated ? 'simulated' : 'camera',
    durationMin: effectiveDurationMin,
  });
}

function handleSessionFinished(summary) {
  userStore.recordCompletedSession(summary);
  trackSessionComplete(summary);
}

function handleToggleInputMode() {
  if (gameStore.inputMode === 'camera') {
    canvasCompRef.value?.switchSimulated();
  } else {
    canvasCompRef.value?.retryCamera();
  }
}

const isLandingScreen = computed(
  () =>
    gameStore.screen === 'title' &&
    !legalOpen.value &&
    !evidencePageOpen.value &&
    !gameRoomStore.isOpen &&
    !guardianOpen.value &&
    !analyticsOpen.value &&
    !(adminStore.consoleOpen && adminStore.isAdmin)
);

const activeSeoView = computed(() => {
  if (legalOpen.value) return legalTab.value;
  if (evidencePageOpen.value) return 'evidence';
  if (gameRoomStore.isOpen) return 'gameroom';
  if (guardianOpen.value) return 'guardian';
  if (analyticsOpen.value) return 'insights';
  if (gameStore.screen !== 'title') return 'session';
  return 'landing';
});

watch(
  [activeSeoView, () => localeStore.locale],
  ([view, locale]) => {
    applySeoMetadata({ view, locale });
    trackScreenView({ view, locale });
  },
  { immediate: true }
);

onMounted(() => {
  themeStore.initTheme();
  localeStore.initLocale();
  audioStore.initAudio();
  initAnalytics();
  userStore.initAuth();
  guardianStore.initEyeGuard();
  configStore.loadLiveConfig().then(() => {
    guardianStore.applyDefaultSensitivity(configStore.mechanics.guardianDefaultSensitivitySec);
  });
  shopStore.loadCatalogFromCloud();
  gameStore.syncBodyState();
  soundEngine.setSoundscape(userStore.entitlements.equippedAudioId || 'warm-chimes');
  tourSeen.value = readTourSeenFlag();

  window.addEventListener('popstate', handlePopState);
  const initialLegalTab = parseLegalTabFromLocation(window.location);
  const initialEvidenceRoute = parseEvidenceRouteFromLocation(window.location);
  if (initialLegalTab) {
    legalTab.value = initialLegalTab;
    legalOpen.value = true;
    evidencePageOpen.value = false;
    syncPublicRouteBrowserUrl(`/${initialLegalTab}`, { push: false });
  } else if (initialEvidenceRoute) {
    evidencePageItemId.value = initialEvidenceRoute.itemId || '';
    evidencePageOpen.value = true;
    syncPublicRouteBrowserUrl('/evidence', { push: false });
  }

  // Support ?autostart=1|eyes (& optional ?mode=hands) or ?autostart=gameroom|firefly|piano|koi|pingpong|drive|lantern|archery
  const params = new URLSearchParams(window.location.search);
  const autoParam = params.get('autostart');
  const gameAutoMap = {
    firefly: 'firefly-catch-bloom',
    piano: 'finger-piano-ripple',
    koi: 'koi-pond-glide',
    pingpong: 'zen-paddle-rally',
    drive: 'sunset-coast-cruise',
    lantern: 'horizon-lantern-gaze',
    archery: 'zen-bamboo-archery',
  };
  if (autoParam === 'gameroom') {
    openGameRoom({ preferSimulated: true });
  } else if (gameAutoMap[autoParam]) {
    openGameRoom({ startGameId: gameAutoMap[autoParam], preferSimulated: true });
    nextTick(() => {
      const tryStart = (attempts = 0) => {
        if (gameRoomShellRef.value?.startPlayingNow) {
          gameRoomShellRef.value.startPlayingNow();
        } else if (attempts < 35) {
          setTimeout(() => tryStart(attempts + 1), 80);
        }
      };
      setTimeout(() => tryStart(0), 100);
    });
  } else if (autoParam === 'eyes') {
    startSession(true, { stageId: 'eye-slow-blink', protocolId: 'digital-eye-reset' });
    const trySkip = (attempts = 0) => {
      if (canvasCompRef.value?.skipCalibration) {
        canvasCompRef.value.skipCalibration();
      } else if (attempts < 35) {
        setTimeout(() => trySkip(attempts + 1), 80);
      }
    };
    setTimeout(() => trySkip(0), 120);
  } else if (autoParam === '1') {
    const isHands = params.get('mode') === 'hands';
    startSession(true, isHands ? { stageId: 'finger-bloom', protocolId: 'hand-finger-relief' } : null);
    const trySkip = (attempts = 0) => {
      if (canvasCompRef.value?.skipCalibration) {
        canvasCompRef.value.skipCalibration();
      } else if (attempts < 35) {
        setTimeout(() => trySkip(attempts + 1), 80);
      }
    };
    setTimeout(() => trySkip(0), 120);
  }
});
</script>

<template>
  <component
    :is="isLandingScreen ? 'div' : 'main'"
    class="relative w-full h-full overflow-hidden bg-[var(--df-bg)] text-[var(--df-text)]"
  >
    <!-- Full-Screen Verified Admin Console -->
    <AdminConsole v-if="adminStore.consoleOpen && adminStore.isAdmin" />

    <!-- Dedicated Full-Screen Legal Document Pages (/privacy, /terms, /disclaimer) -->
    <LegalPage
      v-else-if="legalOpen"
      :active-page="legalTab"
      @navigate="handleLegalTabChange"
      @open-evidence-page="openEvidencePage()"
      @close="closeLegal"
    />

    <!-- Dedicated Full-Screen Science & Sources Library Page (/evidence) -->
    <EvidencePage
      v-else-if="evidencePageOpen"
      :initial-item-id="evidencePageItemId"
      @navigate-legal="openLegal"
      @close="closeEvidencePage"
    />

    <!-- Full-Screen Multi-Game Sanctuary Game Room -->
    <GameRoomShell
      v-else-if="gameRoomStore.isOpen"
      ref="gameRoomShellRef"
      @close="handleCloseGameRoom"
      @session-finished="handleSessionFinished"
      @open-guardian="(payload) => openGuardian(payload || { view: 'monitor' })"
      @open-analytics="(payload) => openAnalytics(payload || { tab: 'overview' })"
      @open-shop="() => openShop({ tab: 'plans', focusWaitlist: false, source: 'plans' })"
      @open-feedback="openFeedback"
    />

    <!-- Full-Page Posture & Eye Guardian Studio -->
    <PostureGuardianPage
      v-else-if="guardianOpen"
      :initial-view="guardianInitialView"
      @close="guardianOpen = false"
      @launch-rescue="(rescue) => startSession(guardianStore.mode !== 'camera', rescue)"
      @open-waitlist="(source) => openShop({ tab: 'plans', focusWaitlist: true, source: source || 'posture_guardian' })"
      @open-game-room="() => openGameRoom()"
      @open-analytics="(payload) => openAnalytics(payload || { tab: 'overview' })"
      @open-shop="() => openShop({ tab: 'plans', focusWaitlist: false, source: 'plans' })"
      @open-feedback="openFeedback"
    />

    <!-- Full-Page Deep Biomechanics & Insights Dashboard -->
    <InsightsPage
      v-else-if="analyticsOpen"
      :initial-tab="analyticsInitialTab"
      @close="analyticsOpen = false"
      @open-guardian="(payload) => openGuardian(payload || { view: 'monitor' })"
      @open-game-room="() => openGameRoom()"
      @open-shop="() => openShop({ tab: 'plans', focusWaitlist: false, source: 'plans' })"
      @launch-track-session="(payload) => startSession(false, payload)"
      @open-waitlist="(source) => openShop({ tab: 'plans', focusWaitlist: true, source: source || 'biomechanics' })"
      @open-feedback="openFeedback"
    />

    <!-- Title Screen -->
    <TitleScreen
      v-else-if="gameStore.screen === 'title'"
      :has-open-modal="hasOpenModal"
      :show-first-time-banner="!tourSeen"
      @start-camera="(stageId) => startSession(false, stageId)"
      @start-simulated="(stageId) => startSession(true, stageId)"
      @launch-track-session="(payload) => startSession(false, payload)"
      @open-shop="(payload) => openShop(payload || { tab: 'plans', focusWaitlist: false, source: 'plans' })"
      @open-analytics="(payload) => openAnalytics(payload || { tab: 'overview' })"
      @open-settings="settingsOpen = true"
      @open-tour="openTour"
      @open-guardian="(payload) => openGuardian(payload || { view: 'monitor' })"
      @open-game-room="(payload) => openGameRoom(payload || {})"
      @open-evidence="openClinicalEvidence"
      @open-evidence-page="openEvidencePage()"
      @open-feedback="openFeedback"
      @open-legal="openLegal"
      @open-alignment="openAlignmentCheck"
      @dismiss-first-time="dismissFirstTimeBanner"
    />

    <!-- Isolated Live Canvas Stage (Mounted during Calibrating, Playing, Paused, Summary) -->
    <template v-else>
      <GameCanvas
        ref="canvasCompRef"
        @session-finished="handleSessionFinished"
      />

      <!-- 3-Second Neutral Posture Calibration Overlay -->
      <CalibrationOverlay
        v-if="gameStore.screen === 'calibrating'"
        @switch-simulated="canvasCompRef?.switchSimulated()"
        @retry-camera="canvasCompRef?.retryCamera()"
        @skip-calibration="canvasCompRef?.skipCalibration()"
        @cancel="gameStore.returnToTitle()"
      />

      <!-- Active Low-Occlusion Gameplay HUD -->
      <GameHud
        v-if="gameStore.screen === 'playing'"
        @pause="gameStore.pauseGame()"
        @toggle-mode="handleToggleInputMode"
        @sim-down="(id) => canvasCompRef?.setSimButton(id, true)"
        @sim-up="(id) => canvasCompRef?.setSimButton(id, false)"
        @complete-standing="canvasCompRef?.completeStandingReset()"
        @dismiss-standing="gameStore.standingPromptOpen = false"
        @finish-early="canvasCompRef?.endSessionNow()"
        @prev-stage="canvasCompRef?.stepStage(-1)"
        @next-stage="canvasCompRef?.stepStage(1)"
        @open-game-room="openGameRoom({ preferSimulated: gameStore.inputMode === 'simulated' })"
        @open-evidence="openClinicalEvidence({ kind: 'active-stage' })"
        @eye-checkpoint="canvasCompRef?.triggerEyeCheckpoint()"
      />

      <!-- Pause Modal (Hidden while ClinicalEvidenceModal auto-paused an active exercise) -->
      <PauseModal
        :open="gameStore.screen === 'paused' && !evidenceModal.open"
        @resume="gameStore.resumeGame()"
        @recalibrate="startSession(gameStore.inputMode === 'simulated', { protocolId: gameStore.activeProtocolOverride })"
        @finish-save="canvasCompRef?.endSessionNow()"
        @title="gameStore.returnToTitle()"
      />

      <!-- Session Complete / Victory Modal -->
      <SessionSummaryModal
        :open="gameStore.screen === 'gameover'"
        @play-again="startSession(gameStore.inputMode === 'simulated', { protocolId: gameStore.activeProtocolOverride })"
        @open-analytics="openAnalytics({ tab: 'overview' })"
        @open-evidence="openClinicalEvidence"
        @open-feedback="openFeedback"
        @title="gameStore.returnToTitle()"
      />
    </template>

    <!-- Global Utility Modals (Plans & Shop, Settings, Voice Guided Tour, Clinical Evidence) -->
    <ShopModal
      :open="shopOpen"
      :initial-tab="shopLaunch.tab"
      :focus-waitlist="shopLaunch.focusWaitlist"
      :waitlist-source="shopLaunch.source"
      @close="shopOpen = false"
      @trial-activated="showTrialActivatedToast"
      @open-evidence="openClinicalEvidence"
    />
    <SettingsModal
      :open="settingsOpen"
      @close="settingsOpen = false"
      @open-tour="openTour"
      @open-shop="() => openShop({ tab: 'plans', focusWaitlist: false, source: 'plans' })"
      @open-legal="openLegal"
      @open-alignment="openAlignmentCheck"
    />
    <CameraAlignmentModal />
    <GuidedTourOverlay
      :open="tourOpen"
      @close="closeTour"
      @start-camera="startSession(false)"
      @start-simulated="startSession(true)"
    />
    <ClinicalEvidenceModal
      :open="evidenceModal.open"
      :items="evidenceModal.items"
      :initial-id="evidenceModal.initialId"
      :context-label="evidenceModal.contextLabel"
      :resume-label="evidenceModal.autoPaused ? localeStore.t('evidence.resumeExercise') : ''"
      :show-library-link="!evidenceModal.autoPaused"
      @open-library="(itemId) => openEvidencePage(itemId)"
      @close="closeClinicalEvidence"
    />
    <FeedbackModal
      :open="feedbackOpen"
      :initial-source="feedbackLaunch.source"
      :initial-area="feedbackLaunch.area"
      @close="feedbackOpen = false"
    />

    <!-- Non-intrusive Top-Center Confirmation Toast after Free Trial Activation -->
    <Teleport to="body">
      <div
        v-if="trialToastVisible"
        role="status"
        aria-live="polite"
        data-testid="trial-activated-toast"
        class="fixed top-16 left-1/2 -translate-x-1/2 z-[60] max-w-md w-[calc(100%-2rem)] rounded-xl border border-emerald-500/45 bg-emerald-50/95 dark:bg-[#0E221D]/95 text-emerald-950 dark:text-emerald-100 shadow-lg px-4 py-3 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0 text-xs font-medium leading-snug">
          <Crown class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{{ localeStore.t('toast.trialActivated') }}</span>
        </div>
        <button
          type="button"
          :aria-label="localeStore.t('common.close')"
          class="h-7 w-7 rounded-lg inline-flex items-center justify-center text-emerald-800/70 dark:text-emerald-200/70 hover:text-emerald-950 dark:hover:text-white cursor-pointer shrink-0"
          @click="dismissTrialToast"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>
    </Teleport>

    <!-- Global Opt-In 20-20-20 Eye Guard Whisper & Low-Glare Horizon Rest Overlay -->
    <HorizonRestOverlay />

    <!-- Floating In-App PiP Mini-Dock Fallback (when native Document/Video PiP is restricted) -->
    <FloatingPipDock
      @open-guardian="openGuardian({ view: 'monitor' })"
      @launch-reset="(rescue) => startSession(guardianStore.mode !== 'camera', rescue)"
    />

    <!-- Persistent Corner Web Audio Soundtrack & Volume Control Widget -->
    <AudioControlWidget v-if="!legalOpen && !evidencePageOpen" />
  </component>
</template>

