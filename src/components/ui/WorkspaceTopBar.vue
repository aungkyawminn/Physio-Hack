<script setup>
import { computed } from 'vue';
import { ArrowLeft, Gamepad2, Radar, TrendingUp, Sun, Moon, MessageSquareHeart } from 'lucide-vue-next';
import Button from './Button.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';

defineProps({
  activePage: {
    type: String,
    default: '', // 'gameroom' | 'guardian' | 'insights'
  },
  backTestId: {
    type: String,
    default: 'workspace-back-home',
  },
});

const emit = defineEmits([
  'back-home',
  'open-game-room',
  'open-guardian',
  'open-analytics',
  'open-shop',
  'open-feedback',
]);

const localeStore = useLocaleStore();
const themeStore = useThemeStore();
const guardianStore = useGuardianStore();
const userStore = useUserStore();

const nextLocaleLabel = computed(() => {
  const target = SUPPORTED_LOCALES.find((l) => l.code !== localeStore.locale);
  return target ? target.label : 'EN';
});

function toggleLocale() {
  localeStore.setLocale(localeStore.locale === 'en' ? 'my' : 'en');
}
</script>

<template>
  <header class="no-print w-full pb-3.5 border-b border-[var(--df-border)] space-y-2.5">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <!-- Left: Back to Home -->
      <div class="flex items-center gap-3 shrink-0">
        <Button
          variant="secondary"
          size="sm"
          :data-testid="backTestId"
          @click="emit('back-home')"
        >
          <ArrowLeft class="w-4 h-4" />
          <span>{{ localeStore.t('common.backToTitle') }}</span>
        </Button>
      </div>

      <!-- Center: Clean Desktop Workspace Cross-Navigation (Zero Pill Boxes) -->
      <nav
        aria-label="Workspace navigation"
        class="hidden md:flex items-center gap-6 text-[13px] font-medium"
      >
        <button
          type="button"
          data-testid="ws-nav-gameroom"
          :aria-current="activePage === 'gameroom' ? 'page' : undefined"
          :class="[
            'inline-flex items-center gap-1.5 py-1 whitespace-nowrap cursor-pointer transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded-t',
            activePage === 'gameroom'
              ? 'text-[var(--df-accent)] font-semibold border-[var(--df-accent)]'
              : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)] border-transparent',
          ]"
          @click="activePage !== 'gameroom' && emit('open-game-room')"
        >
          <Gamepad2 class="w-3.5 h-3.5 shrink-0" />
          <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
        </button>

        <button
          type="button"
          data-testid="ws-nav-guardian"
          :aria-current="activePage === 'guardian' ? 'page' : undefined"
          :class="[
            'inline-flex items-center gap-1.5 py-1 whitespace-nowrap cursor-pointer transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded-t',
            activePage === 'guardian'
              ? 'text-[var(--df-accent)] font-semibold border-[var(--df-accent)]'
              : guardianStore.active
                ? 'text-emerald-700 dark:text-emerald-300 font-semibold border-transparent'
                : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)] border-transparent',
          ]"
          @click="activePage !== 'guardian' && emit('open-guardian')"
        >
          <Radar class="w-3.5 h-3.5 shrink-0" />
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
          data-testid="ws-nav-insights"
          :aria-current="activePage === 'insights' ? 'page' : undefined"
          :class="[
            'inline-flex items-center gap-1.5 py-1 whitespace-nowrap cursor-pointer transition-colors border-b-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded-t',
            activePage === 'insights'
              ? 'text-[var(--df-accent)] font-semibold border-[var(--df-accent)]'
              : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)] border-transparent',
          ]"
          @click="activePage !== 'insights' && emit('open-analytics')"
        >
          <TrendingUp class="w-3.5 h-3.5 shrink-0" />
          <span>{{ localeStore.t('title.navInsights') }}</span>
        </button>

        <button
          type="button"
          data-testid="ws-nav-plans"
          class="py-1 text-[var(--df-text-secondary)] hover:text-[var(--df-text)] border-b-2 border-transparent whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded-t"
          @click="emit('open-shop')"
        >
          {{ localeStore.t('title.navPlans') }}
        </button>
      </nav>

      <!-- Right: Page-Specific Actions Slot + Theme & Language Utilities -->
      <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <slot name="actions" />

        <div class="flex items-center gap-0.5 pl-1">
          <button
            type="button"
            data-testid="ws-open-feedback-btn"
            :aria-label="localeStore.t('feedback.navBtn')"
            :title="localeStore.t('feedback.navBtn')"
            class="h-8 w-8 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="emit('open-feedback')"
          >
            <MessageSquareHeart class="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="ws-theme-toggle"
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
            data-testid="ws-locale-toggle"
            :aria-label="localeStore.t('common.language')"
            class="h-8 px-2 rounded-md hover:bg-[var(--df-surface)]/85 dark:hover:bg-[#17262E] text-xs font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="toggleLocale"
          >
            {{ nextLocaleLabel }}
          </button>
        </div>
      </div>
    </div>

    <!-- Mobile Cross-Navigation Strip -->
    <nav
      aria-label="Mobile workspace navigation"
      class="flex md:hidden items-center gap-4 overflow-x-auto pb-0.5 text-xs font-medium"
    >
      <button
        type="button"
        :aria-current="activePage === 'gameroom' ? 'page' : undefined"
        :class="[
          'inline-flex items-center gap-1 py-1 whitespace-nowrap cursor-pointer border-b-2',
          activePage === 'gameroom'
            ? 'text-[var(--df-accent)] font-semibold border-[var(--df-accent)]'
            : 'text-[var(--df-text-secondary)] border-transparent',
        ]"
        @click="activePage !== 'gameroom' && emit('open-game-room')"
      >
        <Gamepad2 class="w-3.5 h-3.5 shrink-0" />
        <span>{{ localeStore.t('title.gameRoomBtn') }}</span>
      </button>

      <button
        type="button"
        :aria-current="activePage === 'guardian' ? 'page' : undefined"
        :class="[
          'inline-flex items-center gap-1 py-1 whitespace-nowrap cursor-pointer border-b-2',
          activePage === 'guardian'
            ? 'text-[var(--df-accent)] font-semibold border-[var(--df-accent)]'
            : 'text-[var(--df-text-secondary)] border-transparent',
        ]"
        @click="activePage !== 'guardian' && emit('open-guardian')"
      >
        <Radar class="w-3.5 h-3.5 shrink-0" />
        <span>{{ localeStore.t('title.guardianBtn') }}</span>
      </button>

      <button
        v-if="userStore.isAuthenticated"
        type="button"
        :aria-current="activePage === 'insights' ? 'page' : undefined"
        :class="[
          'inline-flex items-center gap-1 py-1 whitespace-nowrap cursor-pointer border-b-2',
          activePage === 'insights'
            ? 'text-[var(--df-accent)] font-semibold border-[var(--df-accent)]'
            : 'text-[var(--df-text-secondary)] border-transparent',
        ]"
        @click="activePage !== 'insights' && emit('open-analytics')"
      >
        <TrendingUp class="w-3.5 h-3.5 shrink-0" />
        <span>{{ localeStore.t('title.navInsights') }}</span>
      </button>

      <button
        type="button"
        class="py-1 text-[var(--df-text-secondary)] border-b-2 border-transparent whitespace-nowrap cursor-pointer"
        @click="emit('open-shop')"
      >
        {{ localeStore.t('title.navPlans') }}
      </button>
    </nav>
  </header>
</template>
