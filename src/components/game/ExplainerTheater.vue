<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  X,
  Film,
  Wind,
  Layers,
  Languages,
  CheckCircle2,
  ArrowRight,
  Mic,
  MicOff,
  Gamepad2,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import TourVisualStage from './TourVisualStage.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { useAudioStore } from '../../stores/audioStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';
import {
  EXPLAINER_DURATION_SEC,
  EXPLAINER_CHAPTERS,
  LANDING_MECHANISMS,
  getChapterAtTime,
  formatExplainerTime,
  getQuickResetState,
  getMoveIndexForCheckIn,
} from '../../services/explainerTimeline.js';
import { renderExplainerFrame } from '../../services/explainerRenderer.js';
import { pianoEngine } from '../../services/pianoEngine.js';
import { getVoicePaceForLocale, pickBestVoiceForLocale } from '../../services/explainerVoice.js';

const props = defineProps({
  suspended: {
    type: Boolean,
    default: false,
  },
  selectedCheckInId: {
    type: String,
    default: 'shoulders',
  },
  gamesCount: {
    type: Number,
    default: 7,
  },
});

const emit = defineEmits(['practice-stage', 'start-camera', 'open-game-room', 'cinema-change']);

const localeStore = useLocaleStore();
const themeStore = useThemeStore();
const audioStore = useAudioStore();

// Unified Sanctuary Stage tab: 'film' | 'reset' | 'moves' | 'games'
const activeTab = ref('film');

// 30s Explainer Film playback state
const inlineCanvasRef = ref(null);
const cinemaCanvasRef = ref(null);
const isPlaying = ref(false);
const hasStartedOnce = ref(false);
const elapsedSec = ref(0);
const pianoMuted = ref(!audioStore.isMusicAudible);
const pianoVolume = ref(0.58);
const voiceEnabled = ref(false);
const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
const availableVoices = ref([]);
const voicesLoaded = ref(false);
const cinemaOpen = ref(false);

const activeVoiceMatch = computed(() =>
  pickBestVoiceForLocale(availableVoices.value, localeStore.locale)
);
const showMissingBurmeseVoiceNotice = computed(
  () =>
    speechSupported &&
    voiceEnabled.value &&
    localeStore.locale === 'my' &&
    voicesLoaded.value &&
    !activeVoiceMatch.value.available
);

watch(
  () => audioStore.isMusicAudible,
  (audible) => {
    pianoMuted.value = !audible;
    pianoEngine.setMuted(!audible);
  }
);

// 10s Quick Reset mini-widget state
const resetRunning = ref(false);
const resetElapsed = ref(0);
let resetRafId = null;
let resetLastMs = 0;
let resetExhaleChimed = false;

// 7 Relief Moves interactive preview state (auto-synced when user taps a stiffness zone)
const selectedMoveIndex = ref(getMoveIndexForCheckIn(props.selectedCheckInId));

watch(
  () => props.selectedCheckInId,
  (nextCheckInId) => {
    selectedMoveIndex.value = getMoveIndexForCheckIn(nextCheckInId);
  }
);

let filmRafId = null;
let filmLastMs = 0;
let rawElapsedSec = 0;
let uiSyncAccum = 0;
let lastChapterIndex = -1;

// Subtle living-poster loop when paused at t = 0
let idleRafId = null;
let idleLastMs = 0;
let idlePulseSec = 0;

const currentChapter = computed(() => getChapterAtTime(elapsedSec.value));
const formattedCurrent = computed(() => formatExplainerTime(elapsedSec.value));
const formattedTotal = computed(() => formatExplainerTime(EXPLAINER_DURATION_SEC));
const isEnded = computed(() => !isPlaying.value && elapsedSec.value >= EXPLAINER_DURATION_SEC - 0.12);

const resetState = computed(() => getQuickResetState(resetElapsed.value));
const activeMove = computed(() => LANDING_MECHANISMS[selectedMoveIndex.value] || LANDING_MECHANISMS[0]);

const localizedGamesCount = computed(() => {
  const raw = String(props.gamesCount ?? 7);
  if (localeStore.locale !== 'my') return raw;
  const myDigits = ['၀', '၁', '၂', '၃', '၄', '၅', '၆', '၇', '၈', '၉'];
  return raw.replace(/\d/g, (d) => myDigits[Number(d)] ?? d);
});

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function refreshAvailableVoices() {
  if (!speechSupported) return;
  try {
    const list = window.speechSynthesis.getVoices();
    availableVoices.value = Array.isArray(list) ? list : [];
    voicesLoaded.value = true;
  } catch {
    availableVoices.value = [];
  }
}

function cancelVoiceover() {
  if (!speechSupported) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speechSynthesis cancellation errors
  }
}

function speakChapter(chapter) {
  if (!speechSupported || !voiceEnabled.value || !isPlaying.value || !chapter) return;
  if (audioStore.isEffectivelyMuted) return;
  try {
    if (!voicesLoaded.value || availableVoices.value.length === 0) {
      refreshAvailableVoices();
    }
    window.speechSynthesis.cancel();

    const locale = localeStore.locale === 'my' ? 'my' : 'en';
    const match = pickBestVoiceForLocale(availableVoices.value, locale);
    // Prevent browsers without a Burmese voice from speaking garbled English over Myanmar text
    if (locale === 'my' && !match.available) {
      return;
    }

    const spokenText = chapter.voiceKey
      ? localeStore.t(chapter.voiceKey)
      : localeStore.t(chapter.titleKey);
    const pace = getVoicePaceForLocale(locale);
    const utterance = new window.SpeechSynthesisUtterance(spokenText);
    utterance.lang = pace.lang;
    if (match.voice) {
      utterance.voice = match.voice;
    }
    utterance.rate = pace.rate;
    utterance.pitch = pace.pitch;
    utterance.volume = pace.volume;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

function drawToCanvas(canvasEl) {
  if (!canvasEl) return;
  const rect = canvasEl.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(rect.width * dpr);
  const targetH = Math.round(rect.height * dpr);
  if (canvasEl.width !== targetW || canvasEl.height !== targetH) {
    canvasEl.width = targetW;
    canvasEl.height = targetH;
  }

  const ctx = canvasEl.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);
  renderExplainerFrame(ctx, rect.width, rect.height, rawElapsedSec, {
    locale: localeStore.locale,
    t: (key, params) => localeStore.t(key, params),
    idlePulse: isPlaying.value ? 0 : Math.max(0.8, idlePulseSec),
    colorMode: themeStore.mode,
    posterMode: !isPlaying.value && !hasStartedOnce.value && !cinemaOpen.value,
  });
  ctx.restore();
}

function renderActiveCanvases() {
  if (cinemaOpen.value && cinemaCanvasRef.value) {
    drawToCanvas(cinemaCanvasRef.value);
  }
  if (activeTab.value === 'film' && inlineCanvasRef.value) {
    drawToCanvas(inlineCanvasRef.value);
  }
}

function stopIdleLoop() {
  if (idleRafId) {
    window.cancelAnimationFrame(idleRafId);
    idleRafId = null;
  }
  idleLastMs = 0;
}

function idleLoop(nowMs) {
  if (
    isPlaying.value ||
    rawElapsedSec > 0.05 ||
    activeTab.value !== 'film' ||
    props.suspended ||
    document.hidden ||
    prefersReducedMotion()
  ) {
    stopIdleLoop();
    return;
  }
  if (!idleLastMs) idleLastMs = nowMs;
  const elapsedMs = nowMs - idleLastMs;
  // Gentle ~25fps living-poster cadence for minimal CPU usage
  if (elapsedMs >= 40) {
    idleLastMs = nowMs;
    idlePulseSec += Math.min(0.1, elapsedMs / 1000);
    renderActiveCanvases();
  }
  idleRafId = window.requestAnimationFrame(idleLoop);
}

function startIdleLoopIfEligible() {
  if (
    idleRafId ||
    isPlaying.value ||
    rawElapsedSec > 0.05 ||
    activeTab.value !== 'film' ||
    props.suspended ||
    document.hidden ||
    prefersReducedMotion()
  ) {
    return;
  }
  idleLastMs = 0;
  idleRafId = window.requestAnimationFrame(idleLoop);
}

function stopFilmLoop() {
  if (filmRafId) {
    window.cancelAnimationFrame(filmRafId);
    filmRafId = null;
  }
  filmLastMs = 0;
}

function filmLoop(nowMs) {
  if (!isPlaying.value) {
    stopFilmLoop();
    return;
  }
  if (!filmLastMs) filmLastMs = nowMs;
  const dt = Math.min(0.08, Math.max(0, (nowMs - filmLastMs) / 1000));
  filmLastMs = nowMs;

  rawElapsedSec += dt;
  uiSyncAccum += dt;

  const ch = getChapterAtTime(rawElapsedSec);
  if (ch.index !== lastChapterIndex) {
    lastChapterIndex = ch.index;
    elapsedSec.value = rawElapsedSec;
    if (!pianoMuted.value && audioStore.isMusicAudible) {
      pianoEngine.playChapterChime(ch.index);
    }
    if (voiceEnabled.value) {
      speakChapter(ch);
    }
  }

  if (rawElapsedSec >= EXPLAINER_DURATION_SEC) {
    rawElapsedSec = EXPLAINER_DURATION_SEC;
    elapsedSec.value = EXPLAINER_DURATION_SEC;
    isPlaying.value = false;
    pianoEngine.pause();
    cancelVoiceover();
    renderActiveCanvases();
    stopFilmLoop();
    return;
  }

  // Throttle reactive UI slider/clock updates to ~8Hz while canvas paints smoothly at 60fps
  if (uiSyncAccum >= 0.12) {
    uiSyncAccum = 0;
    elapsedSec.value = rawElapsedSec;
  }

  renderActiveCanvases();
  filmRafId = window.requestAnimationFrame(filmLoop);
}

function playFilm() {
  stopIdleLoop();
  if (rawElapsedSec >= EXPLAINER_DURATION_SEC - 0.12) {
    rawElapsedSec = 0;
    elapsedSec.value = 0;
  }
  hasStartedOnce.value = true;
  isPlaying.value = true;
  uiSyncAccum = 0;
  const startCh = getChapterAtTime(rawElapsedSec);
  lastChapterIndex = startCh.index;

  pianoEngine.setVolume(pianoVolume.value);
  pianoEngine.setMuted(pianoMuted.value || !audioStore.isMusicAudible);
  pianoEngine.start(rawElapsedSec);
  if (voiceEnabled.value) {
    speakChapter(startCh);
  }
  renderActiveCanvases();
  if (!filmRafId) {
    filmLastMs = 0;
    filmRafId = window.requestAnimationFrame(filmLoop);
  }
}

function pauseFilm() {
  isPlaying.value = false;
  elapsedSec.value = rawElapsedSec;
  stopFilmLoop();
  pianoEngine.pause();
  cancelVoiceover();
  renderActiveCanvases();
  startIdleLoopIfEligible();
}

function togglePlayFilm() {
  if (isPlaying.value) {
    pauseFilm();
  } else {
    playFilm();
  }
}

function restartFilm() {
  rawElapsedSec = 0;
  elapsedSec.value = 0;
  lastChapterIndex = -1;
  pianoEngine.syncToTime(0);
  playFilm();
}

function seekToTime(sec) {
  stopIdleLoop();
  const clamped = Math.max(0, Math.min(EXPLAINER_DURATION_SEC, Number(sec) || 0));
  rawElapsedSec = clamped;
  elapsedSec.value = clamped;
  hasStartedOnce.value = true;
  const ch = getChapterAtTime(clamped);
  lastChapterIndex = ch.index;
  pianoEngine.syncToTime(clamped);
  cancelVoiceover();
  if (isPlaying.value && voiceEnabled.value) {
    speakChapter(ch);
  }
  renderActiveCanvases();
}

function handleScrubInput(event) {
  seekToTime(Number(event.target.value));
}

function jumpToChapter(chapter) {
  seekToTime(chapter.startSec);
  if (!isPlaying.value) {
    playFilm();
  }
}

function togglePianoMute() {
  pianoMuted.value = !pianoMuted.value;
  pianoEngine.setMuted(pianoMuted.value);
}

function toggleVoiceover() {
  voiceEnabled.value = !voiceEnabled.value;
  if (!voiceEnabled.value) {
    cancelVoiceover();
  } else if (isPlaying.value) {
    speakChapter(getChapterAtTime(rawElapsedSec));
  }
}

function openCinema() {
  cinemaOpen.value = true;
  emit('cinema-change', true);
  nextTick(() => {
    renderActiveCanvases();
  });
}

function closeCinema() {
  cinemaOpen.value = false;
  emit('cinema-change', false);
  nextTick(() => {
    renderActiveCanvases();
  });
}

function switchTab(tabId) {
  if (activeTab.value === tabId) return;
  if (activeTab.value === 'film') {
    stopIdleLoop();
    if (isPlaying.value) {
      pauseFilm();
    }
  }
  if (activeTab.value === 'reset' && resetRunning.value) {
    stopQuickReset();
  }
  activeTab.value = tabId;
  nextTick(() => {
    renderActiveCanvases();
    if (tabId === 'film') {
      startIdleLoopIfEligible();
    }
  });
}

// 10-Second Quick Reset Loop (throttled reactive updates at ~10Hz)
let rawResetElapsed = 0;
let resetUiAccum = 0;

function stopQuickReset() {
  resetRunning.value = false;
  if (resetRafId) {
    window.cancelAnimationFrame(resetRafId);
    resetRafId = null;
  }
}

function quickResetLoop(nowMs) {
  if (!resetRunning.value) return;
  if (!resetLastMs) resetLastMs = nowMs;
  const dt = Math.min(0.08, Math.max(0, (nowMs - resetLastMs) / 1000));
  resetLastMs = nowMs;

  rawResetElapsed = Math.min(10, rawResetElapsed + dt);
  resetUiAccum += dt;

  if (rawResetElapsed >= 4 && !resetExhaleChimed) {
    resetExhaleChimed = true;
    pianoEngine.playSoftChord('exhale');
  }

  if (rawResetElapsed >= 10) {
    resetElapsed.value = 10;
    stopQuickReset();
    pianoEngine.playSoftChord('complete');
    return;
  }

  if (resetUiAccum >= 0.08) {
    resetUiAccum = 0;
    resetElapsed.value = rawResetElapsed;
  }

  resetRafId = window.requestAnimationFrame(quickResetLoop);
}

function startQuickReset() {
  if (isPlaying.value) pauseFilm();
  rawResetElapsed = 0;
  resetUiAccum = 0;
  resetElapsed.value = 0;
  resetExhaleChimed = false;
  resetLastMs = 0;
  resetRunning.value = true;
  pianoEngine.setVolume(pianoVolume.value);
  pianoEngine.setMuted(pianoMuted.value || !audioStore.isMusicAudible);
  pianoEngine.playSoftChord('inhale');
  resetRafId = window.requestAnimationFrame(quickResetLoop);
}

function handlePracticeMove() {
  pauseFilm();
  stopQuickReset();
  emit('practice-stage', {
    stageId: activeMove.value.stageId,
    protocolId: activeMove.value.protocolId || null,
  });
}

function handleStartFromEnd() {
  closeCinema();
  pauseFilm();
  emit('start-camera');
}

function handleExploreGamesFromEnd() {
  closeCinema();
  pauseFilm();
  emit('open-game-room');
}

function handleGlobalKeydown(e) {
  if (cinemaOpen.value && e.key === 'Escape') {
    e.preventDefault();
    closeCinema();
  }
}

function handleVisibilityChange() {
  if (document.hidden) {
    stopIdleLoop();
    pauseFilm();
    stopQuickReset();
  } else {
    startIdleLoopIfEligible();
  }
}

function handleWindowResize() {
  renderActiveCanvases();
}

watch(
  () => props.suspended,
  (isSuspended) => {
    if (isSuspended) {
      stopIdleLoop();
      pauseFilm();
      stopQuickReset();
      if (cinemaOpen.value) {
        cinemaOpen.value = false;
        emit('cinema-change', false);
      }
    } else {
      startIdleLoopIfEligible();
    }
  }
);

watch(
  () => [localeStore.locale, themeStore.mode],
  () => {
    nextTick(() => renderActiveCanvases());
  }
);

watch(
  () => localeStore.locale,
  () => {
    cancelVoiceover();
    if (isPlaying.value && voiceEnabled.value) {
      speakChapter(getChapterAtTime(rawElapsedSec));
    }
  }
);

onMounted(() => {
  refreshAvailableVoices();
  if (speechSupported && typeof window.speechSynthesis.addEventListener === 'function') {
    window.speechSynthesis.addEventListener('voiceschanged', refreshAvailableVoices);
  }
  nextTick(() => {
    renderActiveCanvases();
    startIdleLoopIfEligible();
  });
  window.addEventListener('keydown', handleGlobalKeydown);
  window.addEventListener('resize', handleWindowResize);
  document.addEventListener('visibilitychange', handleVisibilityChange);
});

onUnmounted(() => {
  stopIdleLoop();
  stopFilmLoop();
  stopQuickReset();
  cancelVoiceover();
  if (speechSupported && typeof window.speechSynthesis.removeEventListener === 'function') {
    window.speechSynthesis.removeEventListener('voiceschanged', refreshAvailableVoices);
  }
  pianoEngine.stop();
  window.removeEventListener('keydown', handleGlobalKeydown);
  window.removeEventListener('resize', handleWindowResize);
  document.removeEventListener('visibilitychange', handleVisibilityChange);
});

  defineExpose({
  pauseAll() {
    stopIdleLoop();
    pauseFilm();
    stopQuickReset();
  },
  playExplainer() {
    switchTab('film');
    nextTick(() => playFilm());
  },
  openGamesTab() {
    switchTab('games');
  },
});
</script>

<template>
  <div
    class="w-full rounded-2xl bg-[var(--df-surface)]/92 dark:bg-[#101C22]/90 border border-white/65 dark:border-white/12 shadow-[0_18px_48px_-16px_rgba(16,32,38,0.18)] dark:shadow-[0_22px_56px_-16px_rgba(0,0,0,0.58)] overflow-hidden flex flex-col"
    data-testid="sanctuary-theater"
  >
    <!-- Single Unified Top Mode Bar (2x2 on Narrow Mobile, 1-Row on Desktop) -->
    <div class="px-3 py-2.5 border-b border-[var(--df-border)] flex items-center justify-between gap-2 bg-[var(--df-surface-soft)]/78 dark:bg-[#0D171C]/80">
      <div
        role="tablist"
        :aria-label="localeStore.t('theater.tabsAria')"
        class="grid grid-cols-2 sm:inline-flex items-center gap-1 sm:gap-0.5 p-0.5 rounded-lg bg-[var(--df-bg)] dark:bg-[#0B1317] border border-[var(--df-border)] w-full sm:w-auto"
      >
        <button
          type="button"
          role="tab"
          data-testid="theater-tab-film"
          :aria-selected="activeTab === 'film'"
          :class="[
            'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
            activeTab === 'film'
              ? 'bg-[var(--df-surface)] dark:bg-[#1D2F37] text-[var(--df-text)] font-semibold shadow-xs'
              : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
          ]"
          @click="switchTab('film')"
        >
          <Film class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <span>{{ localeStore.t('theater.tabFilm') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          data-testid="theater-tab-reset"
          :aria-selected="activeTab === 'reset'"
          :class="[
            'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
            activeTab === 'reset'
              ? 'bg-[var(--df-surface)] dark:bg-[#1D2F37] text-[var(--df-text)] font-semibold shadow-xs'
              : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
          ]"
          @click="switchTab('reset')"
        >
          <Wind class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <span>{{ localeStore.t('theater.tabReset') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          data-testid="theater-tab-moves"
          :aria-selected="activeTab === 'moves'"
          :class="[
            'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
            activeTab === 'moves'
              ? 'bg-[var(--df-surface)] dark:bg-[#1D2F37] text-[var(--df-text)] font-semibold shadow-xs'
              : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
          ]"
          @click="switchTab('moves')"
        >
          <Layers class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <span>{{ localeStore.t('theater.tabMoves') }}</span>
        </button>

        <button
          type="button"
          role="tab"
          data-testid="landing-tab-games"
          :aria-selected="activeTab === 'games'"
          :class="[
            'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
            activeTab === 'games'
              ? 'bg-[var(--df-surface)] dark:bg-[#1D2F37] text-[var(--df-text)] font-semibold shadow-xs'
              : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
          ]"
          @click="switchTab('games')"
        >
          <Gamepad2 class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <span>{{ localeStore.t('theater.tabGames', { count: localizedGamesCount }) }}</span>
        </button>
      </div>
    </div>

    <!-- TAB 1: 30-Second Bilingual Explainer Story Film (Progressive Disclosure) -->
    <div v-if="activeTab === 'film'" class="p-3.5 flex flex-col gap-2.5">
      <!-- 16:9 Interactive Video Stage -->
      <div
        class="relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-[var(--df-border)] bg-[var(--df-surface-soft)] dark:bg-[#0D171C] group"
      >
        <canvas
          ref="inlineCanvasRef"
          role="button"
          tabindex="0"
          :aria-label="localeStore.t('explainer.clickToToggle')"
          class="w-full h-full block cursor-pointer focus-visible:outline-none"
          data-testid="explainer-canvas"
          :data-chapter="currentChapter.id"
          :data-playing="isPlaying ? 'true' : 'false'"
          @click="togglePlayFilm"
          @keydown.space.prevent="togglePlayFilm"
          @keydown.enter.prevent="togglePlayFilm"
        />

        <!-- Initial / Paused Non-Occluding Top-Right Play Trigger (Keeps Motion Art & Captions 100% Clear) -->
        <div
          v-if="!isPlaying && !isEnded"
          class="pointer-events-none absolute inset-0 flex items-start justify-end p-3.5 pt-5"
        >
          <button
            type="button"
            data-testid="explainer-play-overlay-btn"
            class="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[var(--df-accent)] text-[var(--df-accent-fg)] font-semibold text-xs shadow-lg hover:brightness-105 transition-transform active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--df-accent)]"
            @click.stop="playFilm"
          >
            <Play class="w-3.5 h-3.5 fill-current shrink-0" />
            <span>
              {{
                hasStartedOnce
                  ? localeStore.t('explainer.resumeFilm')
                  : localeStore.t('explainer.watchFilm')
              }}
            </span>
            <span class="font-mono-tabular text-[11px] opacity-90 pl-1.5 border-l border-current/30">
              {{ formattedTotal }}
            </span>
          </button>
        </div>

        <!-- High-Conversion End-Screen Overlay (When 30s Film Finishes) -->
        <div
          v-if="isEnded"
          data-testid="explainer-end-overlay"
          class="absolute inset-0 flex flex-col items-center justify-center p-4 sm:p-6 text-center bg-[var(--df-surface)]/92 dark:bg-[#0C161B]/92 backdrop-blur-xs"
        >
          <div class="max-w-sm space-y-2">
            <h3 class="font-display text-lg sm:text-xl font-bold text-[var(--df-text)] tracking-tight">
              {{ localeStore.t('explainer.endTitle') }}
            </h3>
            <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
              {{ localeStore.t('explainer.endSub') }}
            </p>
            <div class="pt-2 flex flex-wrap items-center justify-center gap-2">
              <Button variant="primary" size="sm" data-testid="explainer-end-start-btn" @click="handleStartFromEnd">
                <Play class="w-3.5 h-3.5 fill-current" />
                <span>{{ localeStore.t('explainer.endStartCta') }}</span>
              </Button>
              <Button variant="secondary" size="sm" data-testid="explainer-end-games-btn" @click="handleExploreGamesFromEnd">
                <Gamepad2 class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                <span>{{ localeStore.t('explainer.endGamesCta') }}</span>
              </Button>
              <Button variant="ghost" size="sm" data-testid="explainer-end-replay-btn" @click="restartFilm">
                <RotateCcw class="w-3.5 h-3.5" />
                <span>{{ localeStore.t('explainer.replayFilm') }}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <!-- Pre-Play Calm One-Liner (Hides Scrubber, 6 Chapter Pills & Audio Toolbar Until Started) -->
      <div
        v-if="!isPlaying && !hasStartedOnce"
        class="flex items-center justify-between gap-3 px-0.5 pt-0.5 text-xs text-[var(--df-text-muted)]"
      >
        <p class="leading-snug min-w-0 flex-1">
          {{ localeStore.t('explainer.posterHint') }}
        </p>
        <button
          type="button"
          data-testid="explainer-cinema-btn"
          :aria-label="localeStore.t('explainer.expandCinema')"
          class="h-7.5 px-2 rounded-lg inline-flex items-center gap-1 text-xs text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#1C2C34] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          @click="openCinema"
        >
          <Maximize2 class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">{{ localeStore.t('explainer.cinema') }}</span>
        </button>
      </div>

      <!-- Active Playback Controls (Revealed Smoothly Once User Plays) -->
      <template v-else>
        <!-- Timeline Scrubber + 6 Clickable 5-Second Story Chapters -->
        <div class="space-y-1.5">
          <div class="flex items-center gap-2.5">
            <input
              type="range"
              min="0"
              :max="EXPLAINER_DURATION_SEC"
              step="0.2"
              :value="elapsedSec"
              :aria-label="localeStore.t('explainer.scrubAria')"
              class="flex-1 h-1.5 rounded-full accent-[var(--df-accent)] bg-slate-300 dark:bg-[#21333B] cursor-pointer"
              @input="handleScrubInput"
            />
            <span class="text-xs font-mono-tabular text-[var(--df-text-secondary)] shrink-0">
              {{ formattedCurrent }} / {{ formattedTotal }}
            </span>
          </div>

          <div class="grid grid-cols-3 sm:grid-cols-6 gap-1">
            <button
              v-for="ch in EXPLAINER_CHAPTERS"
              :key="ch.id"
              type="button"
              :data-testid="`explainer-chapter-${ch.index + 1}`"
              :aria-current="currentChapter.id === ch.id ? 'step' : undefined"
              :class="[
                'px-1 py-1.5 rounded-lg text-[11px] font-medium truncate text-center transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                currentChapter.id === ch.id
                  ? 'bg-emerald-50 dark:bg-[#1D3038] text-emerald-950 dark:text-[#F1F5F3] border-[var(--df-accent)]/70 font-semibold'
                  : 'bg-[var(--df-surface-soft)]/75 dark:bg-[#0F1B20]/70 text-[var(--df-text-muted)] border-transparent hover:text-[var(--df-text)] hover:bg-[var(--df-surface-elevated)] dark:hover:bg-[#17262D]',
              ]"
              @click="jumpToChapter(ch)"
            >
              {{ ch.index + 1 }}. {{ localeStore.t(ch.shortKey) }}
            </button>
          </div>
        </div>

        <!-- Clean Transport Bar (No Duplicate Volume Slider) -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[var(--df-border)]">
          <div class="flex items-center gap-1.5">
            <Button
              :variant="isPlaying ? 'secondary' : 'primary'"
              size="sm"
              data-testid="explainer-toggle-play-btn"
              @click="togglePlayFilm"
            >
              <Pause v-if="isPlaying" class="w-3.5 h-3.5" />
              <Play v-else class="w-3.5 h-3.5 fill-current" />
              <span>{{ isPlaying ? localeStore.t('explainer.pause') : localeStore.t('explainer.play') }}</span>
            </Button>
            <button
              type="button"
              :aria-label="localeStore.t('explainer.restart')"
              :title="localeStore.t('explainer.restart')"
              class="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#1C2C34] transition-colors cursor-pointer"
              @click="restartFilm"
            >
              <RotateCcw class="w-3.5 h-3.5" />
            </button>
          </div>

          <div class="flex items-center gap-1">
            <button
              type="button"
              :aria-label="pianoMuted ? localeStore.t('explainer.unmutePiano') : localeStore.t('explainer.mutePiano')"
              class="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#1C2C34] transition-colors cursor-pointer whitespace-nowrap"
              @click="togglePianoMute"
            >
              <VolumeX v-if="pianoMuted" class="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" />
              <Volume2 v-else class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <span class="hidden sm:inline">{{ localeStore.t('explainer.pianoLabel') }}</span>
            </button>

            <button
              v-if="speechSupported"
              type="button"
              data-testid="explainer-voice-toggle"
              :aria-pressed="voiceEnabled"
              :aria-label="voiceEnabled ? localeStore.t('explainer.disableVoice') : localeStore.t('explainer.enableVoice')"
              :title="voiceEnabled ? localeStore.t('explainer.disableVoice') : localeStore.t('explainer.enableVoice')"
              :class="[
                'h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs transition-colors cursor-pointer whitespace-nowrap',
                voiceEnabled
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 font-medium'
                  : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#1C2C34]',
              ]"
              @click="toggleVoiceover"
            >
              <Mic v-if="voiceEnabled" class="w-3.5 h-3.5 text-[var(--df-accent)]" />
              <MicOff v-else class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">{{ localeStore.t('explainer.voiceLabel') }}</span>
            </button>

            <button
              type="button"
              data-testid="explainer-cinema-btn"
              :aria-label="localeStore.t('explainer.expandCinema')"
              class="h-8 px-2 rounded-lg inline-flex items-center gap-1 text-xs text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#1C2C34] transition-colors cursor-pointer whitespace-nowrap"
              @click="openCinema"
            >
              <Maximize2 class="w-3.5 h-3.5" />
              <span class="hidden sm:inline">{{ localeStore.t('explainer.cinema') }}</span>
            </button>
          </div>
        </div>

        <p
          v-if="showMissingBurmeseVoiceNotice"
          data-testid="explainer-voice-notice"
          role="status"
          class="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200 bg-amber-50/80 dark:bg-amber-950/35 border border-amber-500/30 rounded-lg px-2.5 py-1.5"
        >
          {{ localeStore.t('explainer.burmeseVoiceMissing') }}
        </p>
      </template>
    </div>

    <!-- TAB 2: Live 10-Second Guided Breath & Shoulder-Drop Mini-Widget -->
    <div v-else-if="activeTab === 'reset'" class="p-5 flex flex-col items-center justify-between gap-4 min-h-[340px]">
      <div class="text-center max-w-md space-y-1">
        <h3 class="font-display text-lg font-semibold text-[var(--df-text)]">
          {{ localeStore.t('reset10.title') }}
        </h3>
        <p class="text-xs text-[var(--df-text-muted)] leading-relaxed">
          {{ localeStore.t('reset10.subtitle') }}
        </p>
      </div>

      <!-- Animated 10s Breath & Shoulder-Drop Ring -->
      <div class="relative w-44 h-44 flex items-center justify-center">
        <svg viewBox="0 0 180 180" class="w-full h-full -rotate-90" aria-hidden="true">
          <circle
            cx="90"
            cy="90"
            r="76"
            fill="none"
            :stroke="themeStore.isDark ? 'rgba(226, 238, 234, 0.14)' : 'rgba(16, 40, 44, 0.12)'"
            stroke-width="7"
          />
          <circle
            cx="90"
            cy="90"
            r="76"
            fill="none"
            :stroke="resetState.phase === 'inhale' && resetRunning ? '#D97706' : (themeStore.isDark ? '#34D399' : '#059669')"
            stroke-width="7"
            stroke-linecap="round"
            :stroke-dasharray="478"
            :stroke-dashoffset="478 * (1 - resetState.progress)"
            class="transition-[stroke] duration-300"
          />
        </svg>

        <div class="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <template v-if="resetState.isComplete">
            <CheckCircle2 class="w-8 h-8 text-[var(--df-accent)] mb-1" />
            <span class="text-sm font-semibold text-[var(--df-text)]">
              {{ localeStore.t('reset10.doneTitle') }}
            </span>
          </template>
          <template v-else-if="resetRunning">
            <span
              class="font-mono-tabular text-3xl font-bold"
              :class="resetState.phase === 'inhale' ? 'text-amber-600 dark:text-amber-300' : 'text-[var(--df-accent)]'"
            >
              {{ resetState.phaseRemainingSec }}s
            </span>
            <span class="text-xs font-medium text-[var(--df-text-secondary)] mt-1">
              {{
                resetState.phase === 'inhale'
                  ? localeStore.t('reset10.phaseInhale')
                  : localeStore.t('reset10.phaseExhale')
              }}
            </span>
          </template>
          <template v-else>
            <span class="font-mono-tabular text-2xl font-bold text-[var(--df-text)]">10s</span>
            <span class="text-[11px] text-[var(--df-text-muted)] mt-1">
              {{ localeStore.t('reset10.readyLabel') }}
            </span>
          </template>
        </div>
      </div>

      <!-- Guidance & Action Buttons -->
      <div class="w-full flex flex-col items-center gap-3">
        <p class="text-xs text-center text-[var(--df-text-secondary)] max-w-md min-h-[2.2rem]">
          {{
            resetState.isComplete
              ? localeStore.t('reset10.doneDesc')
              : resetRunning
                ? resetState.phase === 'inhale'
                  ? localeStore.t('reset10.cueInhale')
                  : localeStore.t('reset10.cueExhale')
                : localeStore.t('reset10.idleCue')
          }}
        </p>

        <div class="flex flex-wrap items-center justify-center gap-2.5">
          <Button v-if="!resetRunning && !resetState.isComplete" variant="primary" size="md" @click="startQuickReset">
            <Play class="w-4 h-4 fill-current" />
            <span>{{ localeStore.t('reset10.startBtn') }}</span>
          </Button>

          <Button v-else-if="resetRunning" variant="secondary" size="md" @click="stopQuickReset">
            <Pause class="w-4 h-4" />
            <span>{{ localeStore.t('explainer.pause') }}</span>
          </Button>

          <template v-else>
            <Button variant="primary" size="md" @click="emit('start-camera')">
              <span>{{ localeStore.t('reset10.continueFull') }}</span>
              <ArrowRight class="w-4 h-4" />
            </Button>
            <Button variant="secondary" size="md" @click="startQuickReset">
              <RotateCcw class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('reset10.repeatBtn') }}</span>
            </Button>
          </template>
        </div>
      </div>
    </div>

    <!-- TAB 3: Interactive 7-Mechanism Visual Preview Switcher -->
    <div v-else-if="activeTab === 'moves'" class="p-4 flex flex-col gap-3">
      <!-- 1–7 Segmented Exercise Switcher -->
      <div class="grid grid-cols-3 sm:grid-cols-7 gap-1.5" role="tablist" :aria-label="localeStore.t('theater.tabMoves')">
        <button
          v-for="(move, idx) in LANDING_MECHANISMS"
          :key="move.id"
          type="button"
          role="tab"
          :aria-selected="selectedMoveIndex === idx"
          :class="[
            'px-2 py-1.5 rounded-lg text-[11px] font-medium truncate text-center transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
            selectedMoveIndex === idx
              ? 'bg-emerald-50 dark:bg-[#1D3038] text-emerald-950 dark:text-[#F1F5F3] border-[var(--df-accent)]/70'
              : 'bg-[var(--df-surface-soft)]/75 dark:bg-[#0F1B20]/70 text-[var(--df-text-muted)] border-transparent hover:text-[var(--df-text)] hover:bg-[var(--df-surface-elevated)] dark:hover:bg-[#17262D]',
          ]"
          @click="selectedMoveIndex = idx"
        >
          {{ move.number }}. {{ localeStore.t(move.shortKey) }}
        </button>
      </div>

      <!-- Active Mechanism Animated Preview + Clinical Details -->
      <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
        <div class="sm:col-span-5">
          <TourVisualStage :visual-id="activeMove.visualId" />
        </div>

        <div class="sm:col-span-7 flex flex-col gap-2">
          <div>
            <div class="text-[11px] font-medium text-[var(--df-accent)] mb-0.5">
              {{ localeStore.t('mech.counter', { current: activeMove.number, total: LANDING_MECHANISMS.length }) }}
            </div>
            <h3 class="font-display text-base font-bold text-[var(--df-text)] leading-snug">
              {{ localeStore.t(activeMove.titleKey) }}
            </h3>
          </div>

          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t(activeMove.howKey) }}
          </p>

          <div class="pt-1">
            <Button variant="primary" size="sm" @click="handlePracticeMove">
              <Play class="w-3.5 h-3.5 fill-current" />
              <span>{{ localeStore.t('mech.practiceBtn') }}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 4: Unified Motion Games Hub Slot -->
    <div v-else data-testid="landing-gameroom-spotlight" class="flex flex-col">
      <slot name="games" />
    </div>

    <!-- Synchronized Wide Cinema Modal -->
    <Teleport to="body">
      <div
        v-if="cinemaOpen"
        data-testid="explainer-cinema-modal"
        class="fixed inset-0 z-50 bg-slate-950/55 dark:bg-[#070E12]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        role="dialog"
        aria-modal="true"
        :aria-label="localeStore.t('explainer.cinemaAria')"
        @click.self="closeCinema"
      >
        <div class="w-full max-w-4xl rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] shadow-2xl overflow-hidden flex flex-col">
          <!-- Cinema Top Bar -->
          <div class="px-5 py-3.5 border-b border-[var(--df-border)] flex items-center justify-between gap-3 bg-[var(--df-surface-soft)]">
            <div class="flex items-center gap-2 text-sm font-medium text-[var(--df-text)]">
              <Film class="w-4 h-4 text-[var(--df-accent)]" />
              <span>{{ localeStore.t('explainer.cinemaTitle') }}</span>
              <span class="text-xs text-[var(--df-text-muted)] font-mono-tabular">· {{ formattedCurrent }} / {{ formattedTotal }}</span>
            </div>

            <div class="flex items-center gap-2">
              <div
                role="group"
                :aria-label="localeStore.t('common.language')"
                class="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--df-bg)] border border-[var(--df-border)]"
              >
                <Languages class="w-3.5 h-3.5 text-[var(--df-text-muted)] ml-2 mr-1 shrink-0" aria-hidden="true" />
                <button
                  v-for="lang in SUPPORTED_LOCALES"
                  :key="lang.code"
                  type="button"
                  :aria-pressed="localeStore.locale === lang.code"
                  :class="[
                    'px-2 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                    localeStore.locale === lang.code
                      ? 'bg-[var(--df-surface)] dark:bg-[#24343C] text-[var(--df-text)] shadow-xs'
                      : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                  ]"
                  @click="localeStore.setLocale(lang.code)"
                >
                  {{ lang.label }}
                </button>
              </div>

              <button
                type="button"
                data-testid="explainer-cinema-close"
                :aria-label="localeStore.t('common.close')"
                class="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-elevated)] transition-colors cursor-pointer"
                @click="closeCinema"
              >
                <X class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Wide 16:9 Cinema Canvas -->
          <div class="p-5 flex flex-col gap-4">
            <div class="relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-[var(--df-border)] bg-[var(--df-surface-soft)] dark:bg-[#0D171C]">
              <canvas ref="cinemaCanvasRef" class="w-full h-full block cursor-pointer" @click="togglePlayFilm" />

              <div
                v-if="!isPlaying && !isEnded"
                class="pointer-events-none absolute inset-0 flex items-start justify-end p-5 pt-7"
              >
                <Button variant="primary" size="md" class="pointer-events-auto shadow-lg" @click="playFilm">
                  <Play class="w-4 h-4 fill-current" />
                  <span>{{ hasStartedOnce ? localeStore.t('explainer.resumeFilm') : localeStore.t('explainer.watchFilm') }}</span>
                </Button>
              </div>

              <div
                v-if="isEnded"
                class="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[var(--df-surface)]/92 dark:bg-[#0C161B]/92 backdrop-blur-xs"
              >
                <div class="max-w-md space-y-2.5">
                  <h3 class="font-display text-2xl font-bold text-[var(--df-text)]">
                    {{ localeStore.t('explainer.endTitle') }}
                  </h3>
                  <p class="text-sm text-[var(--df-text-secondary)]">
                    {{ localeStore.t('explainer.endSub') }}
                  </p>
                  <div class="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                    <Button variant="primary" size="md" @click="handleStartFromEnd">
                      <Play class="w-4 h-4 fill-current" />
                      <span>{{ localeStore.t('explainer.endStartCta') }}</span>
                    </Button>
                    <Button variant="secondary" size="md" @click="handleExploreGamesFromEnd">
                      <Gamepad2 class="w-4 h-4 text-[var(--df-accent)]" />
                      <span>{{ localeStore.t('explainer.endGamesCta') }}</span>
                    </Button>
                    <Button variant="ghost" size="md" @click="restartFilm">
                      <RotateCcw class="w-4 h-4" />
                      <span>{{ localeStore.t('explainer.replayFilm') }}</span>
                    </Button>
                  </div>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <input
                type="range"
                min="0"
                :max="EXPLAINER_DURATION_SEC"
                step="0.2"
                :value="elapsedSec"
                :aria-label="localeStore.t('explainer.scrubAria')"
                class="flex-1 h-1.5 rounded-full accent-[var(--df-accent)] bg-slate-300 dark:bg-[#21333B] cursor-pointer"
                @input="handleScrubInput"
              />
              <span class="text-xs font-mono-tabular text-[var(--df-text-secondary)] shrink-0">
                {{ formattedCurrent }} / {{ formattedTotal }}
              </span>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <Button variant="secondary" size="sm" @click="togglePlayFilm">
                  <Pause v-if="isPlaying" class="w-3.5 h-3.5" />
                  <Play v-else class="w-3.5 h-3.5 fill-current" />
                  <span>{{ isPlaying ? localeStore.t('explainer.pause') : localeStore.t('explainer.play') }}</span>
                </Button>
                <Button variant="ghost" size="sm" @click="restartFilm">
                  <RotateCcw class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('explainer.restart') }}</span>
                </Button>
                <button
                  type="button"
                  :aria-label="pianoMuted ? localeStore.t('explainer.unmutePiano') : localeStore.t('explainer.mutePiano')"
                  class="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] cursor-pointer"
                  @click="togglePianoMute"
                >
                  <VolumeX v-if="pianoMuted" class="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" />
                  <Volume2 v-else class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                  <span>{{ localeStore.t('explainer.pianoLabel') }}</span>
                </button>
                <button
                  v-if="speechSupported"
                  type="button"
                  :aria-pressed="voiceEnabled"
                  class="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] cursor-pointer"
                  @click="toggleVoiceover"
                >
                  <Mic v-if="voiceEnabled" class="w-3.5 h-3.5 text-[var(--df-accent)]" />
                  <MicOff v-else class="w-3.5 h-3.5" />
                  <span>{{ localeStore.t('explainer.voiceLabel') }}</span>
                </button>
              </div>

              <Button variant="primary" size="sm" @click="handleStartFromEnd">
                <Play class="w-3.5 h-3.5 fill-current" />
                <span>{{ localeStore.t('title.startSession') }}</span>
              </Button>
            </div>

            <p
              v-if="showMissingBurmeseVoiceNotice"
              role="status"
              class="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200 bg-amber-50/80 dark:bg-amber-950/35 border border-amber-500/30 rounded-lg px-3 py-1.5"
            >
              {{ localeStore.t('explainer.burmeseVoiceMissing') }}
            </p>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
