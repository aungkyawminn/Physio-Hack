<script setup>
import { computed, onMounted, onUnmounted } from 'vue';
import {
  X,
  Play,
  Keyboard,
  Camera,
  Music,
  Trophy,
  Users,
  Bot,
  Globe,
  BookOpen,
  CheckCircle2,
  ShieldAlert,
  ExternalLink,
  Info,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import GameEmblemSvg from './GameEmblemSvg.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useGameRoomStore } from '../../stores/gameRoomStore.js';
import { getEvidenceForGame } from '../../services/clinicalEvidence.js';

const props = defineProps({
  game: {
    type: Object,
    default: null,
  },
  best: {
    type: Object,
    default: null,
  },
});

const emit = defineEmits(['close', 'launch']);

const localeStore = useLocaleStore();
const gameRoomStore = useGameRoomStore();

const isPingPong = computed(() => props.game?.id === 'zen-paddle-rally');
const evidence = computed(() => (props.game ? getEvidenceForGame(props.game.id) : null));

const pingPongModes = computed(() => [
  { id: 'solo', label: localeStore.t('gameroom.pp.modeSolo'), icon: Bot },
  { id: 'local2p', label: localeStore.t('gameroom.pp.modeLocal2p'), icon: Users },
  { id: 'online', label: localeStore.t('gameroom.pp.modeOnline'), icon: Globe },
]);

function handleKeyDown(e) {
  if (e.key === 'Escape' && props.game) {
    e.preventDefault();
    emit('close');
  }
}

function handleLaunch(inputMode) {
  if (!props.game) return;
  emit('launch', {
    gameId: props.game.id,
    mode: inputMode,
    pingPongMode: isPingPong.value ? gameRoomStore.pingPongMode : null,
  });
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown);
});
</script>

<template>
  <div
    v-if="game"
    role="dialog"
    aria-modal="true"
    :aria-label="localeStore.t(game.titleKey)"
    data-testid="gameroom-details-modal"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 overflow-y-auto"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-xl rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] shadow-2xl overflow-hidden"
    >
      <!-- Top Header -->
      <div class="p-5 sm:p-6 border-b border-[var(--df-border)] flex items-start justify-between gap-4">
        <div class="flex items-start gap-4 min-w-0">
          <GameEmblemSvg :game-id="game.emblemId || game.id" size="modal" />
          <div class="min-w-0">
            <div class="text-xs font-medium text-[var(--df-text-muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span class="text-[var(--df-accent)] font-semibold">{{ localeStore.t(game.focusLabelKey) }}</span>
              <span aria-hidden="true">·</span>
              <span>{{ localeStore.t(game.playerLabelKey) }}</span>
              <span aria-hidden="true">·</span>
              <span class="font-mono-tabular">{{ game.durationSec }}s</span>
            </div>
            <h2 class="mt-1 font-display text-xl sm:text-2xl font-bold text-[var(--df-text)] leading-tight">
              {{ localeStore.t(game.titleKey) }}
            </h2>
            <p class="mt-1.5 text-xs sm:text-sm text-[var(--df-text-secondary)] leading-relaxed">
              {{ localeStore.t(game.taglineKey) }}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="details-modal-close"
          :aria-label="localeStore.t('gameroom.closeDetails')"
          class="h-9 w-9 rounded-lg border border-[var(--df-border)] text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          @click="emit('close')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <!-- Modal Body -->
      <div class="p-5 sm:p-6 space-y-5 max-h-[68vh] overflow-y-auto">
        <!-- Ping Pong Play Mode Selector (only shown for multiplayer Ping Pong) -->
        <div v-if="isPingPong" class="space-y-2">
          <div class="text-xs font-semibold uppercase tracking-wider text-[var(--df-text-muted)]">
            {{ localeStore.t('gameroom.pp.modeHeading') }}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              v-for="m in pingPongModes"
              :key="m.id"
              type="button"
              :aria-pressed="gameRoomStore.pingPongMode === m.id"
              :data-testid="`details-pp-mode-${m.id}`"
              :class="[
                'h-10 px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors',
                gameRoomStore.pingPongMode === m.id
                  ? 'bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500 font-semibold'
                  : 'bg-[var(--df-surface-soft)] border-[var(--df-border)] text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
              ]"
              @click="gameRoomStore.setPingPongMode(m.id)"
            >
              <component :is="m.icon" class="w-3.5 h-3.5 shrink-0" />
              <span class="truncate">{{ m.label }}</span>
            </button>
          </div>
        </div>

        <!-- Real-World Physiotherapy Basis, Health Benefits, Safety & Verified Sources -->
        <div
          v-if="evidence"
          data-testid="details-clinical-evidence"
          class="space-y-4 border-b border-[var(--df-border)] pb-5"
        >
          <div class="flex items-start gap-2.5">
            <BookOpen class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
            <div class="min-w-0 space-y-1">
              <div class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('evidence.therapyBasisHeading') }}
              </div>
              <p class="text-[13px] font-semibold text-[var(--df-text)] leading-snug">
                {{ localeStore.t(evidence.therapyBasisKey) }}
              </p>
              <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
                {{ localeStore.t(evidence.summaryKey) }}
              </p>
            </div>
          </div>

          <ul class="space-y-1.5 pl-6">
            <li
              v-for="bKey in evidence.benefitKeys"
              :key="bKey"
              class="flex items-start gap-2 text-xs text-[var(--df-text-secondary)] leading-relaxed"
            >
              <CheckCircle2 class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0 mt-0.5" />
              <span>{{ localeStore.t(bKey) }}</span>
            </li>
          </ul>

          <div class="rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-500/30 px-3.5 py-2.5 space-y-1">
            <div class="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
              <ShieldAlert class="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
              <span>{{ localeStore.t('evidence.safetyHeading') }}</span>
            </div>
            <p class="text-[11px] text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
              {{ localeStore.t(evidence.safetyKey) }}
            </p>
          </div>

          <div class="space-y-1.5 pt-1">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('evidence.referencesHeading') }}
              </span>
              <span class="text-[11px] text-[var(--df-text-muted)]">
                {{ localeStore.t('evidence.opensNewTab') }}
              </span>
            </div>
            <ul class="divide-y divide-[var(--df-border)]/70">
              <li
                v-for="refItem in evidence.references"
                :key="refItem.id"
                class="py-2 first:pt-1 last:pb-0"
              >
                <a
                  :href="refItem.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  :data-testid="`details-evidence-link-${refItem.id}`"
                  class="group flex items-start justify-between gap-2.5 rounded-lg -mx-1.5 px-1.5 py-1 hover:bg-[var(--df-surface-soft)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                >
                  <div class="min-w-0">
                    <div class="text-xs font-medium text-[var(--df-text)] group-hover:text-[var(--df-accent)] transition-colors leading-snug">
                      {{ refItem.title }}
                    </div>
                    <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[var(--df-text-muted)] tabular-nums">
                      <span class="font-medium text-[var(--df-text-secondary)]">{{ refItem.authorsOrOrg }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ localeStore.t(refItem.evidenceLabelKey) }}</span>
                      <template v-if="refItem.year">
                        <span aria-hidden="true">·</span>
                        <span>{{ refItem.year }}</span>
                      </template>
                    </div>
                  </div>
                  <ExternalLink class="w-3.5 h-3.5 text-[var(--df-text-muted)] group-hover:text-[var(--df-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <div class="flex items-start gap-1.5 text-[11px] text-[var(--df-text-muted)] leading-relaxed">
            <Info class="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{{ localeStore.t('evidence.wellnessDisclaimer') }}</span>
          </div>

          <div class="pt-3 border-t border-[var(--df-border)]/70 flex items-start gap-2.5">
            <Music class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
            <div>
              <div class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('gameroom.bgmLabel') }} · {{ localeStore.t(game.soundtrackTitleKey) }}
              </div>
              <p class="mt-0.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
                {{ localeStore.t(game.soundtrackDescKey) }}
              </p>
            </div>
          </div>
        </div>

        <!-- Full 4-Gesture Guide -->
        <div class="space-y-2.5">
          <div class="text-xs font-semibold uppercase tracking-wider text-[var(--df-text-muted)]">
            {{ localeStore.t('gameroom.detailsGesturesHeading') }}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div
              v-for="g in game.gestures"
              :key="g.id"
              class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] px-3.5 py-2.5"
            >
              <div class="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--df-text)]">
                <span>{{ localeStore.t(g.labelKey) }}</span>
                <span class="font-mono-tabular text-[11px] text-[var(--df-text-muted)]">[{{ g.keyHint }}]</span>
              </div>
              <p class="mt-1 text-[11px] text-[var(--df-text-secondary)] leading-snug">
                {{ localeStore.t(g.descKey) }}
              </p>
            </div>
          </div>
        </div>

        <!-- Personal Record Row -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--df-border)] text-xs tabular-nums">
          <span class="inline-flex items-center gap-1.5 font-medium text-[var(--df-text-secondary)]">
            <Trophy class="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
            <span>{{ localeStore.t('gameroom.detailsBestsHeading') }}</span>
          </span>
          <div class="flex items-center gap-2.5 text-[var(--df-text)] font-medium">
            <span v-if="best?.bestScore > 0" class="text-amber-700 dark:text-amber-300 font-semibold">
              {{ localeStore.t('gameroom.personalBest', { score: best.bestScore }) }}
            </span>
            <span v-else class="text-[var(--df-text-muted)]">
              {{ localeStore.t('gameroom.noBestYet') }}
            </span>
            <template v-if="best?.bestCombo > 1">
              <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
              <span>{{ localeStore.t('gameroom.bestComboShort', { combo: best.bestCombo }) }}</span>
            </template>
            <template v-if="best?.roundsPlayed > 0">
              <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
              <span class="text-[var(--df-text-muted)]">
                {{ localeStore.t('gameroom.detailsRoundsShort', { count: best.roundsPlayed }) }}
              </span>
            </template>
          </div>
        </div>
      </div>

      <!-- Footer Action Bar -->
      <div class="px-5 sm:px-6 py-4 bg-[var(--df-surface-soft)]/60 border-t border-[var(--df-border)] flex flex-wrap items-center justify-end gap-2.5">
        <Button
          variant="secondary"
          size="md"
          data-testid="details-play-sim-btn"
          @click="handleLaunch('simulated')"
        >
          <Keyboard class="w-4 h-4" />
          <span>{{ localeStore.t('gameroom.detailsPlaySim') }}</span>
        </Button>
        <Button
          variant="primary"
          size="md"
          data-testid="details-play-camera-btn"
          @click="handleLaunch(gameRoomStore.preferredInputMode)"
        >
          <Camera v-if="gameRoomStore.preferredInputMode === 'camera'" class="w-4 h-4" />
          <Play v-else class="w-4 h-4 fill-current" />
          <span>
            {{
              gameRoomStore.preferredInputMode === 'camera'
                ? localeStore.t('gameroom.detailsPlayCamera')
                : localeStore.t('gameroom.playNow')
            }}
          </span>
        </Button>
      </div>
    </div>
  </div>
</template>
