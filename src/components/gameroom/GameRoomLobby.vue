<script setup>
import { computed, ref } from 'vue';
import {
  Camera,
  Keyboard,
  Music,
  VolumeX,
  Sparkles,
  HeartPulse,
  Play,
  Trophy,
  Search,
  X,
  Info,
  BookOpen,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import WorkspaceTopBar from '../ui/WorkspaceTopBar.vue';
import GameEmblemSvg from './GameEmblemSvg.vue';
import GameDetailsModal from './GameDetailsModal.vue';
import PostDriveMobilityCard from './PostDriveMobilityCard.vue';
import ClinicalEvidenceModal from '../game/ClinicalEvidenceModal.vue';
import {
  GAME_ROOM_FILTERS,
  filterGameCatalog,
} from '../../services/gameRoomRegistry.js';
import {
  getEvidenceForGame,
  getEvidenceBundleForPostDrive,
} from '../../services/clinicalEvidence.js';
import { useGameRoomStore } from '../../stores/gameRoomStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';

const emit = defineEmits(['close', 'select-game', 'open-guardian', 'open-analytics', 'open-shop', 'open-feedback']);

const gameRoomStore = useGameRoomStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();

const detailsGame = ref(null);
const evidenceState = ref({
  open: false,
  items: [],
  initialId: '',
  contextLabel: '',
});

function openGameEvidence(game) {
  if (!game) return;
  const rec = getEvidenceForGame(game.id);
  evidenceState.value = {
    open: true,
    items: [rec],
    initialId: rec.id,
    contextLabel: localeStore.t(game.titleKey),
  };
}

function openPostDriveEvidence() {
  const bundle = getEvidenceBundleForPostDrive();
  evidenceState.value = {
    open: true,
    items: bundle.items,
    initialId: bundle.initialId,
    contextLabel: localeStore.t(bundle.contextTitleKey),
  };
}

function closeEvidence() {
  evidenceState.value = {
    open: false,
    items: [],
    initialId: '',
    contextLabel: '',
  };
}

function getGameTherapyBasis(gameId) {
  const rec = getEvidenceForGame(gameId);
  return rec ? localeStore.t(rec.therapyBasisKey) : '';
}

const readinessToneText = computed(() => {
  if (userStore.readiness.tone === 'emerald') return 'text-emerald-700 dark:text-emerald-300';
  if (userStore.readiness.tone === 'amber') return 'text-amber-700 dark:text-amber-300';
  return 'text-rose-700 dark:text-rose-300';
});

const totalPlayableCount = computed(
  () => gameRoomStore.catalog.filter((g) => g.status === 'playable').length
);

const filteredGames = computed(() =>
  filterGameCatalog(gameRoomStore.catalog, {
    category: gameRoomStore.activeFilter,
    query: gameRoomStore.searchQuery,
    translate: (key) => localeStore.t(key),
  })
);

function getBestForGame(gameId) {
  return gameRoomStore.bestsByGame[gameId] || null;
}

function getGameAccentTextClass(accent) {
  if (accent === 'sky') return 'text-sky-700 dark:text-sky-300';
  if (accent === 'amber') return 'text-amber-700 dark:text-amber-300';
  if (accent === 'coral') return 'text-orange-700 dark:text-orange-300';
  if (accent === 'sunset') return 'text-rose-700 dark:text-amber-300';
  return 'text-emerald-700 dark:text-emerald-300';
}

function getGameCardHoverBorderClass(accent) {
  if (accent === 'sky') return 'hover:border-sky-500/55 dark:hover:border-sky-400/50';
  if (accent === 'amber') return 'hover:border-amber-500/55 dark:hover:border-amber-400/50';
  if (accent === 'coral') return 'hover:border-orange-500/55 dark:hover:border-orange-400/50';
  if (accent === 'sunset') return 'hover:border-amber-500/60 dark:hover:border-amber-400/55';
  return 'hover:border-emerald-500/55 dark:hover:border-emerald-400/50';
}

function getPlayBtnTestId(gameId) {
  if (gameId === 'firefly-catch-bloom') return 'play-firefly-btn';
  if (gameId === 'finger-piano-ripple') return 'play-piano-btn';
  if (gameId === 'koi-pond-glide') return 'play-koi-btn';
  if (gameId === 'zen-paddle-rally') return 'play-pingpong-btn';
  if (gameId === 'sunset-coast-cruise') return 'play-drive-btn';
  return `play-${gameId}-btn`;
}

function getBestScoreTestId(gameId) {
  if (gameId === 'firefly-catch-bloom') return 'firefly-best-score';
  if (gameId === 'finger-piano-ripple') return 'piano-best-score';
  if (gameId === 'koi-pond-glide') return 'koi-best-score';
  if (gameId === 'zen-paddle-rally') return 'pingpong-best-score';
  if (gameId === 'sunset-coast-cruise') return 'drive-best-score';
  return `${gameId}-best-score`;
}

function handleLaunchGame(game, modeOverride = null, pingPongMode = null) {
  if (!game || game.status !== 'playable') return;
  detailsGame.value = null;
  emit('select-game', {
    gameId: game.id,
    mode: modeOverride || gameRoomStore.preferredInputMode,
    pingPongMode,
  });
}

function openDetails(game) {
  detailsGame.value = game;
}

function handleModalLaunch({ gameId, mode, pingPongMode }) {
  const target = gameRoomStore.catalog.find((g) => g.id === gameId);
  if (target) {
    handleLaunchGame(target, mode, pingPongMode);
  }
}

function handlePostDriveComplete(rewards) {
  userStore.applyCooldownBonus(rewards);
  gameRoomStore.markPostDriveMobilityCompleted();
}
</script>

<template>
  <section
    class="fixed inset-0 z-40 w-full h-full overflow-y-auto bg-[var(--df-bg)] text-[var(--df-text)] select-none"
    aria-label="Physio Hack Game Room"
    data-testid="gameroom-lobby"
  >
    <!-- Serene Ambient Water-Garden Background -->
    <div
      class="fixed inset-0 pointer-events-none bg-gradient-to-br from-[#E6F2EE] via-[#F2F7F5] to-[#DCECE6] dark:from-[#091419] dark:via-[#0D1E24] dark:to-[#12272D]"
    />

    <div class="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-5 sm:py-7 flex flex-col gap-5 min-h-full">
      <!-- Unified Full-Page Workspace Navigation Bar -->
      <WorkspaceTopBar
        active-page="gameroom"
        back-test-id="gameroom-back-home"
        @back-home="emit('close')"
        @open-guardian="emit('open-guardian')"
        @open-analytics="emit('open-analytics')"
        @open-shop="emit('open-shop')"
        @open-feedback="emit('open-feedback', { source: 'workspace', area: 'game_room' })"
      >
        <template #actions>
          <!-- Preferred Input Mode Switcher -->
          <div
            role="group"
            :aria-label="localeStore.t('gameroom.inputModeLabel')"
            class="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)]"
          >
            <button
              type="button"
              :aria-pressed="gameRoomStore.preferredInputMode === 'camera'"
              :class="[
                'h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                gameRoomStore.preferredInputMode === 'camera'
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="gameRoomStore.setPreferredInputMode('camera')"
            >
              <Camera class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('hud.webcam') }}</span>
            </button>
            <button
              type="button"
              :aria-pressed="gameRoomStore.preferredInputMode === 'simulated'"
              data-testid="gameroom-mode-sim"
              :class="[
                'h-7 px-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                gameRoomStore.preferredInputMode === 'simulated'
                  ? 'bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950 font-semibold'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="gameRoomStore.setPreferredInputMode('simulated')"
            >
              <Keyboard class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('hud.simMode') }}</span>
            </button>
          </div>

          <!-- Lobby & Game Music Toggle -->
          <button
            type="button"
            data-testid="gameroom-music-toggle"
            :aria-pressed="gameRoomStore.musicEnabled"
            class="h-8 px-2.5 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] text-xs font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            @click="gameRoomStore.toggleMusic()"
          >
            <Music v-if="gameRoomStore.musicEnabled" class="w-3.5 h-3.5 text-[var(--df-accent)]" />
            <VolumeX v-else class="w-3.5 h-3.5 text-[var(--df-text-muted)]" />
            <span class="hidden sm:inline">
              {{
                gameRoomStore.musicEnabled
                  ? localeStore.t('gameroom.musicOn')
                  : localeStore.t('gameroom.musicOff')
              }}
            </span>
          </button>
        </template>
      </WorkspaceTopBar>

      <!-- Lobby Title & Zero-Pill Aggregate Telemetry Strip -->
      <div class="space-y-2.5">
        <div class="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <h1 class="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--df-text)]">
              {{ localeStore.t('gameroom.title') }}
            </h1>
            <p class="mt-0.5 text-sm text-[var(--df-text-secondary)] max-w-2xl leading-relaxed">
              {{ localeStore.t('gameroom.subtitle') }}
            </p>
          </div>
          <div class="text-xs text-[var(--df-text-muted)] inline-flex items-center gap-1.5">
            <Music class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
            <span>{{ localeStore.t('gameroom.nowPlaying', { track: localeStore.t('gameroom.bgm.lobbyLounge') }) }}</span>
          </div>
        </div>

        <!-- Clean Unboxed Telemetry Line (Zero-Pill Discipline) -->
        <div
          v-if="userStore.isAuthenticated || gameRoomStore.aggregateStats.totalRounds > 0"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-[var(--df-text-secondary)] pt-2 border-t border-[var(--df-border)]"
        >
          <template v-if="userStore.isAuthenticated">
            <span class="inline-flex items-center gap-1.5 font-medium">
              <HeartPulse :class="['w-3.5 h-3.5', readinessToneText]" />
              <span>{{ localeStore.t('hero.hpLabel') }}</span>
              <strong :class="['font-mono-tabular', readinessToneText]">{{ userStore.currentHeroHp }}/100</strong>
            </span>
            <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
            <span class="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
              <Sparkles class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('common.coins', { count: userStore.coinBalance }) }}</span>
            </span>
            <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
          </template>
          <span>
            {{ localeStore.t('gameroom.statsRounds', { count: gameRoomStore.aggregateStats.totalRounds }) }}
          </span>
          <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
          <span>
            {{ localeStore.t('gameroom.statsActions', { count: gameRoomStore.aggregateStats.totalBlooms }) }}
          </span>
        </div>
      </div>

      <!-- 30-Second Post-Drive Shoulder Mobility Routine Card (shown after Sunset Coast Cruise) -->
      <PostDriveMobilityCard
        v-if="gameRoomStore.postDriveMobilityOffer"
        :offer="gameRoomStore.postDriveMobilityOffer"
        :auto-start="gameRoomStore.postDriveAutoStart"
        @complete="handlePostDriveComplete"
        @dismiss="gameRoomStore.dismissPostDriveMobility()"
        @open-evidence="openPostDriveEvidence"
      />

      <!-- Scalable Discovery Bar: Single-Row Focus Filter Tabs + Live Search Input -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter games by therapy focus"
          class="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0"
        >
          <button
            v-for="tab in GAME_ROOM_FILTERS"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="gameRoomStore.activeFilter === tab.id"
            :data-testid="`gameroom-filter-${tab.id}`"
            :class="[
              'h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 border',
              gameRoomStore.activeFilter === tab.id
                ? 'bg-[var(--df-text)] text-[var(--df-bg)] border-transparent font-semibold'
                : 'bg-[var(--df-surface)] text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)]',
            ]"
            @click="gameRoomStore.setActiveFilter(tab.id)"
          >
            {{ localeStore.t(tab.labelKey) }}
          </button>
        </div>

        <div class="flex items-center gap-3 shrink-0">
          <span class="hidden sm:inline text-xs tabular-nums text-[var(--df-text-muted)]">
            {{ localeStore.t('gameroom.catalogCount', { shown: filteredGames.length, total: totalPlayableCount }) }}
          </span>
          <div class="relative w-full md:w-72">
            <Search
              class="w-3.5 h-3.5 text-[var(--df-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              :value="gameRoomStore.searchQuery"
              type="search"
              data-testid="gameroom-search-input"
              :placeholder="localeStore.t('gameroom.searchPlaceholder')"
              :aria-label="localeStore.t('gameroom.searchPlaceholder')"
              class="w-full h-9 pl-8.5 pr-8 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] text-xs text-[var(--df-text)] placeholder:text-[var(--df-text-muted)] focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              @input="(e) => gameRoomStore.setSearchQuery(e.target.value)"
            />
            <button
              v-if="gameRoomStore.searchQuery"
              type="button"
              :aria-label="localeStore.t('gameroom.searchClear')"
              class="absolute right-2 top-1/2 -translate-y-1/2 h-5 w-5 rounded text-[var(--df-text-muted)] hover:text-[var(--df-text)] inline-flex items-center justify-center cursor-pointer"
              @click="gameRoomStore.setSearchQuery('')"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- Scalable Compact Emblem Card Grid (Zero Nested Boxes, Zero Static Pills) -->
      <div
        v-if="filteredGames.length > 0"
        data-testid="gameroom-card-grid"
        class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
      >
        <article
          v-for="game in filteredGames"
          :key="game.id"
          :data-testid="`gameroom-card-${game.id}`"
          :class="[
            'rounded-2xl border border-[var(--df-border)] p-5 flex flex-col justify-between gap-4 bg-[var(--df-surface)] shadow-sm transition-all',
            getGameCardHoverBorderClass(game.accent),
          ]"
        >
          <div class="space-y-3">
            <!-- Compact Header: Bespoke SVG Emblem + Title + Unboxed Metadata -->
            <div class="flex items-start gap-3 min-h-[56px]">
              <GameEmblemSvg :game-id="game.emblemId || game.id" size="card" />
              <div class="min-w-0 flex-1">
                <h2 class="font-display text-[15.5px] font-bold text-[var(--df-text)] leading-snug tracking-tight">
                  {{ localeStore.t(game.titleKey) }}
                </h2>
                <div class="mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-[var(--df-text-muted)] tabular-nums">
                  <span :class="['font-semibold', getGameAccentTextClass(game.accent)]">
                    {{ localeStore.t(game.focusLabelKey) }}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{{ localeStore.t(game.playerLabelKey) }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="font-mono-tabular">{{ game.durationSec }}s</span>
                </div>
              </div>
            </div>

            <!-- Concise 2-Line Description -->
            <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed line-clamp-2">
              {{ localeStore.t(game.taglineKey) }}
            </p>

            <!-- Unboxed Real-World Therapy Origin & Direct Sources Trigger -->
            <div class="flex items-start justify-between gap-2 text-[11px] leading-snug">
              <span class="text-[var(--df-text-muted)] line-clamp-1">
                {{ getGameTherapyBasis(game.id) }}
              </span>
              <button
                type="button"
                :data-testid="`evidence-${game.id}-btn`"
                class="inline-flex items-center gap-1 font-semibold text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
                @click="openGameEvidence(game)"
              >
                <BookOpen class="w-3 h-3 shrink-0" />
                <span>{{ localeStore.t('evidence.sourcesShort') }}</span>
              </button>
            </div>
          </div>

          <!-- Quiet Metadata & Single-Line Action Row -->
          <div class="pt-3 border-t border-[var(--df-border)] space-y-3">
            <div class="space-y-1 text-[11px] tabular-nums">
              <div class="flex items-center gap-1.5 text-[var(--df-text-muted)] truncate">
                <Music class="w-3 h-3 text-[var(--df-accent)] shrink-0" />
                <span class="truncate">{{ localeStore.t(game.soundtrackTitleKey) }}</span>
              </div>
              <div class="flex items-center gap-1.5 text-[var(--df-text-secondary)]">
                <Trophy class="w-3 h-3 text-amber-600 dark:text-amber-300 shrink-0" />
                <span
                  v-if="getBestForGame(game.id)?.bestScore > 0"
                  :data-testid="getBestScoreTestId(game.id)"
                  class="font-semibold text-amber-700 dark:text-amber-300"
                >
                  {{ localeStore.t('gameroom.personalBest', { score: getBestForGame(game.id).bestScore }) }}
                </span>
                <span v-else class="text-[var(--df-text-muted)]">
                  {{ localeStore.t('gameroom.noBestYet') }}
                </span>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                class="flex-1"
                :data-testid="getPlayBtnTestId(game.id)"
                @click="handleLaunchGame(game)"
              >
                <Play class="w-3.5 h-3.5 fill-current" />
                <span>{{ localeStore.t('gameroom.playShort') }}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                :data-testid="`details-${game.id}-btn`"
                :aria-label="`${localeStore.t('gameroom.detailsBtn')} — ${localeStore.t(game.titleKey)}`"
                @click="openDetails(game)"
              >
                <Info class="w-3.5 h-3.5" />
                <span>{{ localeStore.t('gameroom.detailsBtn') }}</span>
              </Button>
            </div>
          </div>
        </article>
      </div>

      <!-- Clean Filter Empty State -->
      <div
        v-else
        data-testid="gameroom-empty-state"
        class="rounded-2xl border border-[var(--df-border)] bg-[var(--df-surface)] p-8 text-center space-y-3"
      >
        <h2 class="font-display text-lg font-bold text-[var(--df-text)]">
          {{ localeStore.t('gameroom.emptyTitle') }}
        </h2>
        <p class="text-xs text-[var(--df-text-secondary)] max-w-md mx-auto">
          {{ localeStore.t('gameroom.emptyDesc') }}
        </p>
        <div class="pt-1">
          <Button
            variant="secondary"
            size="sm"
            data-testid="gameroom-empty-reset"
            @click="gameRoomStore.resetDiscoveryFilters()"
          >
            {{ localeStore.t('gameroom.emptyReset') }}
          </Button>
        </div>
      </div>

      <!-- Bottom Ergonomic Note (with right clearance for corner audio widget) -->
      <div class="mt-auto pt-2 pr-32 sm:pr-36 text-xs text-[var(--df-text-muted)] flex flex-wrap items-center justify-between gap-2">
        <span>{{ localeStore.t('gameroom.privacyNote') }}</span>
        <span>{{ localeStore.t('gameroom.freeAccessNote') }}</span>
      </div>
    </div>

    <!-- Progressive Disclosure Modal: Full Gestures, Clinical Benefits & Mode Picker -->
    <GameDetailsModal
      :game="detailsGame"
      :best="detailsGame ? getBestForGame(detailsGame.id) : null"
      @close="detailsGame = null"
      @launch="handleModalLaunch"
    />

    <!-- Clinical Evidence & Verified Sources Sheet -->
    <ClinicalEvidenceModal
      :open="evidenceState.open"
      :items="evidenceState.items"
      :initial-id="evidenceState.initialId"
      :context-label="evidenceState.contextLabel"
      @close="closeEvidence"
    />
  </section>
</template>
