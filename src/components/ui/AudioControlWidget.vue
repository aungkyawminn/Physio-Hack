<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import {
  Volume2,
  Volume1,
  VolumeX,
  Music,
  Sparkles,
  SlidersHorizontal,
  ChevronDown,
  X,
} from 'lucide-vue-next';
import { useAudioStore } from '../../stores/audioStore.js';
import { useGameRoomStore } from '../../stores/gameRoomStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';

const audioStore = useAudioStore();
const gameRoomStore = useGameRoomStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();

const widgetRootRef = ref(null);

const effectiveVolumePct = computed(() =>
  audioStore.isEffectivelyMuted ? 0 : audioStore.masterVolume
);

const volumeIcon = computed(() => {
  if (audioStore.isEffectivelyMuted) return VolumeX;
  if (audioStore.masterVolume < 45) return Volume1;
  return Volume2;
});

const activeSoundtrackName = computed(() => {
  if (gameRoomStore.isOpen) {
    if (gameRoomStore.view === 'lobby') {
      return localeStore.t('gameroom.bgm.lobbyLounge');
    }
    const key = gameRoomStore.activeGame?.soundtrackTitleKey || 'gameroom.bgm.fireflyNocturne';
    return localeStore.t(key);
  }
  const equippedId = userStore.entitlements?.equippedAudioId || 'warm-chimes';
  return localeStore.t(`item.${equippedId}.name`);
});

function blurPointerClick(e, fn) {
  if (e && e.detail > 0) {
    e.currentTarget?.blur?.();
  }
  fn();
}

function handleMasterSlider(e) {
  audioStore.setMasterVolume(Number(e.target.value));
}

function handleMusicSlider(e) {
  audioStore.setMusicVolume(Number(e.target.value));
}

function handleSfxSlider(e) {
  audioStore.setSfxVolume(Number(e.target.value));
}

function handleSfxSliderCommit() {
  audioStore.playPreviewChime();
}

function handleOutsidePointerDown(e) {
  if (!audioStore.panelOpen) return;
  const root = widgetRootRef.value;
  if (root && !root.contains(e.target)) {
    audioStore.closePanel();
  }
}

function handleKeyDown(e) {
  if (e.key === 'Escape' && audioStore.panelOpen) {
    e.preventDefault();
    e.stopPropagation();
    audioStore.closePanel();
  }
}

onMounted(() => {
  window.addEventListener('pointerdown', handleOutsidePointerDown, true);
  window.addEventListener('keydown', handleKeyDown, true);
});

onUnmounted(() => {
  window.removeEventListener('pointerdown', handleOutsidePointerDown, true);
  window.removeEventListener('keydown', handleKeyDown, true);
});
</script>

<template>
  <Teleport to="body">
    <aside
      ref="widgetRootRef"
      data-testid="audio-widget"
      :aria-label="localeStore.t('audio.widgetAria')"
      class="no-print fixed bottom-3.5 right-3.5 sm:bottom-5 sm:right-5 z-[65] flex flex-col items-end gap-2 select-none"
    >
      <!-- Expandable Upward Volume Mixer Popover -->
      <div
        v-if="audioStore.panelOpen"
        id="df-audio-mixer-panel"
        data-testid="audio-widget-panel"
        role="region"
        :aria-label="localeStore.t('audio.panelTitle')"
        class="w-[292px] max-w-[calc(100vw-1.75rem)] rounded-2xl bg-white/96 dark:bg-[#0D181E]/96 backdrop-blur-md border border-[var(--df-border)] shadow-2xl p-4 space-y-3.5 text-[var(--df-text)]"
      >
        <!-- Header: Title, Active Track Metadata & Close -->
        <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-[var(--df-border)]">
          <div class="min-w-0">
            <h2 class="font-display text-sm font-semibold text-[var(--df-text)] leading-tight">
              {{ localeStore.t('audio.panelTitle') }}
            </h2>
            <p
              data-testid="audio-widget-track"
              class="mt-0.5 text-[11px] text-[var(--df-text-muted)] truncate"
            >
              {{ localeStore.t('audio.activeTrack', { track: activeSoundtrackName }) }}
            </p>
          </div>
          <button
            type="button"
            data-testid="audio-widget-close-btn"
            :aria-label="localeStore.t('common.close')"
            class="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#182830] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="(e) => blurPointerClick(e, () => audioStore.closePanel())"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- Sliders Stack -->
        <div class="space-y-3">
          <!-- 1. Master Volume -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  data-testid="audio-panel-mute-btn"
                  :aria-label="audioStore.isEffectivelyMuted ? localeStore.t('audio.unmuteAll') : localeStore.t('audio.muteAll')"
                  :aria-pressed="audioStore.isEffectivelyMuted"
                  class="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#182830] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                  @click="(e) => blurPointerClick(e, () => audioStore.toggleMute())"
                >
                  <component
                    :is="volumeIcon"
                    :class="[
                      'w-4 h-4',
                      audioStore.isEffectivelyMuted
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[var(--df-accent)]',
                    ]"
                  />
                </button>
                <label for="df-audio-master" class="font-medium text-[var(--df-text)] truncate">
                  {{ localeStore.t('audio.masterVolume') }}
                </label>
              </div>
              <span
                data-testid="audio-master-value"
                class="font-mono-tabular text-[11px] font-semibold text-[var(--df-text-secondary)] shrink-0"
              >
                {{ audioStore.isEffectivelyMuted ? localeStore.t('audio.mutedShort') : `${audioStore.masterVolume}%` }}
              </span>
            </div>
            <input
              id="df-audio-master"
              data-testid="audio-slider-master"
              type="range"
              min="0"
              max="100"
              step="1"
              :value="effectiveVolumePct"
              :aria-label="localeStore.t('audio.masterVolume')"
              class="df-audio-slider w-full"
              @input="handleMasterSlider"
            />
          </div>

          <!-- 2. Soundtrack (BGM) Volume -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  data-testid="audio-music-mute-btn"
                  :aria-label="audioStore.isMusicAudible ? localeStore.t('audio.muteMusic') : localeStore.t('audio.unmuteMusic')"
                  :aria-pressed="!audioStore.isMusicAudible"
                  class="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#182830] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                  @click="(e) => blurPointerClick(e, () => audioStore.toggleMusicMute())"
                >
                  <Music
                    :class="[
                      'w-3.5 h-3.5',
                      audioStore.isMusicAudible
                        ? 'text-[var(--df-accent)]'
                        : 'text-[var(--df-text-muted)] opacity-55',
                    ]"
                  />
                </button>
                <label for="df-audio-music" class="font-medium text-[var(--df-text)] truncate">
                  {{ localeStore.t('audio.musicVolume') }}
                </label>
              </div>
              <span
                data-testid="audio-music-value"
                class="font-mono-tabular text-[11px] font-semibold text-[var(--df-text-secondary)] shrink-0"
              >
                {{ !audioStore.isMusicAudible ? localeStore.t('audio.mutedShort') : `${audioStore.musicVolume}%` }}
              </span>
            </div>
            <input
              id="df-audio-music"
              data-testid="audio-slider-music"
              type="range"
              min="0"
              max="100"
              step="1"
              :value="audioStore.isMusicAudible ? audioStore.musicVolume : 0"
              :aria-label="localeStore.t('audio.musicVolume')"
              class="df-audio-slider w-full"
              @input="handleMusicSlider"
            />
          </div>

          <!-- 3. Sound Effects (SFX) Volume -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  data-testid="audio-sfx-mute-btn"
                  :aria-label="audioStore.isSfxAudible ? localeStore.t('audio.muteSfx') : localeStore.t('audio.unmuteSfx')"
                  :aria-pressed="!audioStore.isSfxAudible"
                  class="h-7 w-7 rounded-md inline-flex items-center justify-center hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#182830] cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                  @click="(e) => blurPointerClick(e, () => audioStore.toggleSfxMute())"
                >
                  <Sparkles
                    :class="[
                      'w-3.5 h-3.5',
                      audioStore.isSfxAudible
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-[var(--df-text-muted)] opacity-55',
                    ]"
                  />
                </button>
                <label for="df-audio-sfx" class="font-medium text-[var(--df-text)] truncate">
                  {{ localeStore.t('audio.sfxVolume') }}
                </label>
              </div>
              <span
                data-testid="audio-sfx-value"
                class="font-mono-tabular text-[11px] font-semibold text-[var(--df-text-secondary)] shrink-0"
              >
                {{ !audioStore.isSfxAudible ? localeStore.t('audio.mutedShort') : `${audioStore.sfxVolume}%` }}
              </span>
            </div>
            <input
              id="df-audio-sfx"
              data-testid="audio-slider-sfx"
              type="range"
              min="0"
              max="100"
              step="1"
              :value="audioStore.isSfxAudible ? audioStore.sfxVolume : 0"
              :aria-label="localeStore.t('audio.sfxVolume')"
              class="df-audio-slider w-full"
              @input="handleSfxSlider"
              @change="handleSfxSliderCommit"
            />
          </div>
        </div>

        <!-- Footer Row: Quick Toggle All + Persistence Note -->
        <div class="pt-2.5 border-t border-[var(--df-border)] flex items-center justify-between gap-2 text-[11px]">
          <span class="text-[var(--df-text-muted)] truncate">
            {{ localeStore.t('audio.webAudioLocal') }}
          </span>
          <button
            type="button"
            class="font-semibold text-[var(--df-accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
            @click="(e) => blurPointerClick(e, () => audioStore.toggleMute())"
          >
            {{ audioStore.isEffectivelyMuted ? localeStore.t('audio.unmuteAll') : localeStore.t('audio.muteAll') }}
          </button>
        </div>
      </div>

      <!-- Persistent Compact Corner Bar -->
      <div
        class="inline-flex items-center rounded-xl bg-white/95 dark:bg-[#0D181E]/95 backdrop-blur-md border border-[var(--df-border)] shadow-lg overflow-hidden"
      >
        <button
          type="button"
          data-testid="audio-widget-mute-btn"
          :aria-label="audioStore.isEffectivelyMuted ? localeStore.t('audio.unmuteAll') : localeStore.t('audio.muteAll')"
          :aria-pressed="audioStore.isEffectivelyMuted"
          class="h-10 w-10 inline-flex items-center justify-center hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#182830] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--df-accent)]"
          @click="(e) => blurPointerClick(e, () => audioStore.toggleMute())"
        >
          <component
            :is="volumeIcon"
            :class="[
              'w-4 h-4',
              audioStore.isEffectivelyMuted
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-[var(--df-accent)]',
            ]"
          />
        </button>

        <div class="h-5 w-px bg-[var(--df-border)]" aria-hidden="true" />

        <button
          type="button"
          data-testid="audio-widget-expand-btn"
          :aria-label="audioStore.panelOpen ? localeStore.t('audio.collapseControls') : localeStore.t('audio.expandControls')"
          :aria-expanded="audioStore.panelOpen"
          aria-controls="df-audio-mixer-panel"
          class="h-10 px-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#182830] whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--df-accent)]"
          @click="(e) => blurPointerClick(e, () => audioStore.togglePanel())"
        >
          <span
            data-testid="audio-widget-status"
            class="font-mono-tabular text-[11px] font-semibold"
            :class="audioStore.isEffectivelyMuted ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--df-text)]'"
          >
            {{ audioStore.isEffectivelyMuted ? localeStore.t('audio.mutedShort') : `${audioStore.masterVolume}%` }}
          </span>
          <ChevronDown
            v-if="audioStore.panelOpen"
            class="w-3.5 h-3.5 text-[var(--df-text-muted)] shrink-0"
          />
          <SlidersHorizontal
            v-else
            class="w-3.5 h-3.5 text-[var(--df-text-muted)] shrink-0"
          />
        </button>
      </div>
    </aside>
  </Teleport>
</template>
