<script setup>
import { computed, ref, watch } from 'vue';
import { LogIn, LogOut, ShieldCheck, Check, Languages, Compass, Sun, Moon, Crown, Camera, CheckCircle2 } from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import Switch from '../ui/Switch.vue';
import { useUserStore } from '../../stores/userStore.js';
import { useGameStore } from '../../stores/gameStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { useAlignmentStore } from '../../stores/alignmentStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'open-tour', 'open-shop', 'open-legal', 'open-alignment']);

const userStore = useUserStore();
const gameStore = useGameStore();
const localeStore = useLocaleStore();
const themeStore = useThemeStore();
const alignmentStore = useAlignmentStore();

const weightInput = ref(userStore.weightKg);
const durationInput = ref(userStore.sessionDurationMin);
const savedNotice = ref(false);
const confirmClearLocal = ref(false);
const localClearedNotice = ref(false);

const trialExpiresFormatted = computed(() => {
  const iso = userStore.proAccess?.trialExpiresIso;
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(localeStore.locale === 'my' ? 'my-MM' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
});

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      weightInput.value = userStore.weightKg;
      durationInput.value = userStore.sessionDurationMin;
      savedNotice.value = false;
      confirmClearLocal.value = false;
      localClearedNotice.value = false;
    }
  }
);

async function handleSave() {
  await userStore.updateSettings({
    weightKg: weightInput.value,
    sessionDurationMin: durationInput.value,
  });
  savedNotice.value = true;
  setTimeout(() => {
    savedNotice.value = false;
  }, 2000);
}

function handleClearLocalData() {
  if (!confirmClearLocal.value) {
    confirmClearLocal.value = true;
    return;
  }
  userStore.clearLocalData();
  confirmClearLocal.value = false;
  localClearedNotice.value = true;
  setTimeout(() => {
    localClearedNotice.value = false;
  }, 3000);
}
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('settings.title')"
    :description="localeStore.t('settings.desc')"
    max-width="max-w-lg"
    @close="emit('close')"
  >
    <div class="space-y-5">
      <!-- Appearance Selector (Light Mode Default / Dark Mode) -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <component
            :is="themeStore.isDark ? Moon : Sun"
            class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5"
          />
          <div>
            <div class="text-sm font-medium text-[var(--df-text)]">
              {{ localeStore.t('theme.appearance') }}
            </div>
            <p class="mt-0.5 text-xs text-[var(--df-text-muted)]">
              {{ localeStore.t('theme.appearanceDesc') }}
            </p>
          </div>
        </div>

        <div
          role="group"
          :aria-label="localeStore.t('theme.appearance')"
          class="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] shrink-0"
        >
          <button
            type="button"
            data-testid="settings-theme-light"
            :aria-pressed="!themeStore.isDark"
            :class="[
              'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              !themeStore.isDark
                ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] shadow-xs'
                : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
            ]"
            @click="themeStore.setMode('light')"
          >
            <Sun class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('theme.light') }}</span>
          </button>
          <button
            type="button"
            data-testid="settings-theme-dark"
            :aria-pressed="themeStore.isDark"
            :class="[
              'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              themeStore.isDark
                ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] shadow-xs'
                : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
            ]"
            @click="themeStore.setMode('dark')"
          >
            <Moon class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('theme.dark') }}</span>
          </button>
        </div>
      </div>

      <!-- Language Selector -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <Languages class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
          <div>
            <div class="text-sm font-medium text-[var(--df-text)]">
              {{ localeStore.t('common.language') }}
            </div>
            <p class="mt-0.5 text-xs text-[var(--df-text-muted)]">
              {{ localeStore.t('common.languageDesc') }}
            </p>
          </div>
        </div>

        <div
          role="group"
          :aria-label="localeStore.t('common.language')"
          class="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)] shrink-0"
        >
          <button
            v-for="lang in SUPPORTED_LOCALES"
            :key="lang.code"
            type="button"
            :aria-pressed="localeStore.locale === lang.code"
            :class="[
              'px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              localeStore.locale === lang.code
                ? 'bg-[var(--df-surface-elevated)] text-[var(--df-text)] font-semibold'
                : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
            ]"
            @click="localeStore.setLocale(lang.code)"
          >
            {{ lang.nativeName }}
          </button>
        </div>
      </div>

      <!-- Account / Firebase Sync -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <div class="text-xs text-[var(--df-text-muted)]">{{ localeStore.t('settings.profileSync') }}</div>
            <div class="mt-0.5 text-sm font-semibold text-[var(--df-text)]">
              {{ userStore.isAuthenticated ? userStore.displayName : localeStore.t('settings.guestLocal') }}
            </div>
            <div v-if="userStore.email" class="text-xs text-[var(--df-text-muted)]">
              {{ userStore.email }}
            </div>
          </div>

          <Button
            v-if="userStore.isAuthenticated"
            variant="outline"
            size="sm"
            @click="userStore.logout()"
          >
            <LogOut class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('title.signOut') }}</span>
          </Button>
          <Button
            v-else
            variant="primary"
            size="sm"
            :disabled="!userStore.firebaseConfigured"
            @click="userStore.loginWithGoogle()"
          >
            <LogIn class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('title.signInGoogle') }}</span>
          </Button>
        </div>

        <!-- Membership & 30-Day Free Trial Status -->
        <div
          data-testid="profile-trial-status"
          class="mt-3.5 pt-3.5 border-t border-[var(--df-border)] space-y-2.5"
        >
          <div class="flex flex-wrap items-center justify-between gap-2.5">
            <div class="min-w-0">
              <div class="text-[11px] uppercase tracking-wider text-[var(--df-text-muted)]">
                {{ localeStore.t('settings.membershipLabel') }}
              </div>
              <div class="mt-0.5 flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                <Crown
                  v-if="userStore.hasProAccess"
                  class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0"
                />
                <span
                  v-if="userStore.proAccess.isPermanentPro"
                  class="text-emerald-700 dark:text-emerald-300"
                >
                  {{ localeStore.t('settings.membershipPro') }}
                </span>
                <span
                  v-else-if="userStore.proAccess.trialActive"
                  class="text-emerald-700 dark:text-emerald-300"
                >
                  {{
                    localeStore.t('settings.membershipTrialActive', {
                      days: userStore.proAccess.daysRemaining,
                    })
                  }}
                </span>
                <span
                  v-else-if="userStore.proAccess.trialExpired"
                  class="text-[var(--df-text-secondary)]"
                >
                  {{
                    localeStore.t('settings.membershipTrialExpired', {
                      date: trialExpiresFormatted,
                    })
                  }}
                </span>
                <span v-else class="text-[var(--df-text-secondary)] font-normal">
                  {{ localeStore.t('settings.membershipTrialAutoSignIn') }}
                </span>
              </div>
              <div
                v-if="userStore.proAccess.trialActive && trialExpiresFormatted"
                class="mt-0.5 text-[11px] text-[var(--df-text-muted)] tabular-nums"
              >
                {{
                  localeStore.t('settings.membershipTrialEnds', {
                    date: trialExpiresFormatted,
                  })
                }}
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              data-testid="profile-view-plans-btn"
              @click="() => { emit('close'); emit('open-shop'); }"
            >
              <span>{{ localeStore.t('settings.viewPlansBtn') }}</span>
            </Button>
          </div>

          <div
            v-if="userStore.proAccess.trialActive"
            role="progressbar"
            :aria-label="localeStore.t('settings.membershipLabel')"
            :aria-valuenow="userStore.proAccess.daysRemaining"
            aria-valuemin="0"
            aria-valuemax="30"
            class="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#132026] overflow-hidden"
          >
            <div
              class="h-full rounded-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-300"
              :style="{ width: `${userStore.proAccess.trialProgressPct}%` }"
            />
          </div>
        </div>

        <p class="mt-3 text-[11px] text-[var(--df-text-muted)] leading-relaxed">
          {{ localeStore.t('settings.syncHint') }}
        </p>
      </div>

      <!-- Body Weight for MET Formula -->
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label for="df-weight-kg" class="block text-xs font-medium text-[var(--df-text-secondary)] mb-1.5">
            {{ localeStore.t('settings.weightLabel') }}
          </label>
          <input
            id="df-weight-kg"
            v-model.number="weightInput"
            type="number"
            min="30"
            max="250"
            class="w-full h-10 rounded-lg bg-[var(--df-surface-soft)] border border-[var(--df-border)] px-3 text-sm font-mono-tabular text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
          />
          <p class="mt-1 text-[11px] text-[var(--df-text-muted)]">
            {{ localeStore.t('settings.weightHint') }}
          </p>
        </div>

        <div>
          <label for="df-duration-min" class="block text-xs font-medium text-[var(--df-text-secondary)] mb-1.5">
            {{ localeStore.t('settings.durationLabel') }}
          </label>
          <select
            id="df-duration-min"
            v-model.number="durationInput"
            class="w-full h-10 rounded-lg bg-[var(--df-surface-soft)] border border-[var(--df-border)] px-3 text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
          >
            <option :value="2">{{ localeStore.t('settings.duration2') }}</option>
            <option :value="3">{{ localeStore.t('settings.duration3') }}</option>
            <option :value="4">{{ localeStore.t('settings.duration4') }}</option>
          </select>
          <p class="mt-1 text-[11px] text-[var(--df-text-muted)]">
            {{ localeStore.t('settings.durationHint') }}
          </p>
        </div>
      </div>

      <!-- Simulated Keyboard/Mouse Fallback Toggle -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex items-center justify-between gap-4">
        <div>
          <div class="text-sm font-medium text-[var(--df-text)]">
            {{ localeStore.t('settings.simTitle') }}
          </div>
          <p class="mt-0.5 text-xs text-[var(--df-text-muted)]">
            {{ localeStore.t('settings.simDesc') }}
          </p>
        </div>
        <Switch
          :model-value="gameStore.inputMode === 'simulated'"
          :label="localeStore.t('settings.simTitle')"
          @update:model-value="(val) => gameStore.setInputMode(val ? 'simulated' : 'camera')"
        />
      </div>

      <!-- Camera & Seat Alignment Check -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <CheckCircle2
            v-if="alignmentStore.isVerifiedForExercises"
            class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
          />
          <Camera v-else class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
          <div>
            <div class="text-sm font-medium text-[var(--df-text)]">
              {{ localeStore.t('align.settingsTitle') }}
            </div>
            <p class="mt-0.5 text-xs text-[var(--df-text-muted)]">
              {{
                alignmentStore.isVerifiedForGuardian
                  ? localeStore.t('align.settingsStatusOptimal')
                  : alignmentStore.isVerifiedForExercises
                    ? localeStore.t('align.settingsStatusExercise')
                    : alignmentStore.isVerifiedForGames
                      ? localeStore.t('align.settingsStatusFlexible')
                      : localeStore.t('align.settingsStatusNone')
              }}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          data-testid="settings-align-camera-btn"
          @click="() => { emit('close'); emit('open-alignment'); }"
        >
          <Camera class="w-3.5 h-3.5 text-[var(--df-accent)]" />
          <span>
            {{
              alignmentStore.isAlignedAny
                ? localeStore.t('align.settingsRealignBtn')
                : localeStore.t('align.settingsCheckBtn')
            }}
          </span>
        </Button>
      </div>

      <!-- Replay Guided Tour -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex flex-wrap items-center justify-between gap-4">
        <div class="flex items-start gap-2.5 min-w-0 flex-1">
          <Compass class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
          <div>
            <div class="text-sm font-medium text-[var(--df-text)]">
              {{ localeStore.t('settings.tourTitle') }}
            </div>
            <p class="mt-0.5 text-xs text-[var(--df-text-muted)]">
              {{ localeStore.t('settings.tourDesc') }}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          @click="() => { emit('close'); emit('open-tour'); }"
        >
          <Compass class="w-3.5 h-3.5 text-[var(--df-accent)]" />
          <span>{{ localeStore.t('settings.tourReplayBtn') }}</span>
        </Button>
      </div>

      <!-- Privacy, Terms & Local Device Data -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 text-xs text-[var(--df-text-secondary)] space-y-3">
        <div class="flex items-start gap-2.5">
          <ShieldCheck class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
          <div class="space-y-1">
            <div class="text-sm font-medium text-[var(--df-text)]">
              {{ localeStore.t('settings.legalHeading') }}
            </div>
            <div>{{ localeStore.t('settings.privacyLine') }}</div>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--df-border)]">
          <div class="flex flex-wrap items-center gap-3 text-[11px] font-medium">
            <a
              href="/privacy"
              class="text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer"
              @click.prevent="() => { emit('close'); emit('open-legal', 'privacy'); }"
            >
              {{ localeStore.t('legal.privacyTab') }}
            </a>
            <a
              href="/terms"
              class="text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer"
              @click.prevent="() => { emit('close'); emit('open-legal', 'terms'); }"
            >
              {{ localeStore.t('legal.termsTab') }}
            </a>
            <a
              href="/disclaimer"
              class="text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer"
              @click.prevent="() => { emit('close'); emit('open-legal', 'disclaimer'); }"
            >
              {{ localeStore.t('legal.disclaimerTab') }}
            </a>
          </div>
          <div class="flex items-center gap-2">
            <span v-if="localClearedNotice" role="status" class="text-[11px] text-[var(--df-accent)]">
              {{ localeStore.t('settings.clearLocalDone') }}
            </span>
            <button
              v-if="confirmClearLocal"
              type="button"
              class="px-2 py-1 rounded-md text-[11px] text-[var(--df-text-muted)] hover:text-[var(--df-text)] cursor-pointer"
              @click="confirmClearLocal = false"
            >
              {{ localeStore.t('common.cancel') }}
            </button>
            <button
              type="button"
              data-testid="settings-clear-local-btn"
              :class="[
                'px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer',
                confirmClearLocal
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'border border-[var(--df-border)] text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="handleClearLocalData"
            >
              {{
                confirmClearLocal
                  ? localeStore.t('settings.clearLocalConfirm')
                  : localeStore.t('settings.clearLocalBtn')
              }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="w-full flex items-center justify-between gap-3">
        <span v-if="savedNotice" role="status" class="text-xs text-[var(--df-accent)] inline-flex items-center gap-1">
          <Check class="w-3.5 h-3.5" />
          {{ localeStore.t('common.saved') }}
        </span>
        <span v-else />
        <div class="flex items-center gap-2">
          <Button variant="ghost" size="sm" @click="emit('close')">
            {{ localeStore.t('common.close') }}
          </Button>
          <Button variant="primary" size="sm" @click="handleSave">
            {{ localeStore.t('common.save') }}
          </Button>
        </div>
      </div>
    </template>
  </Dialog>
</template>
