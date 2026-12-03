<script setup>
import { computed } from 'vue';
import { Eye, Clock, X, CheckCircle2, Sparkles } from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { EYE_GUARD_REST_DURATION_SEC } from '../../services/eyeTherapyEngine.js';

const guardianStore = useGuardianStore();
const localeStore = useLocaleStore();

const restProgressPct = computed(() => {
  const rem = Math.max(0, Math.min(EYE_GUARD_REST_DURATION_SEC, guardianStore.horizonRestRemainingSec));
  return Math.round(((EYE_GUARD_REST_DURATION_SEC - rem) / EYE_GUARD_REST_DURATION_SEC) * 100);
});

const ringCircumference = 2 * Math.PI * 96;
const ringOffset = computed(() => {
  const frac = Math.max(0, Math.min(1, restProgressPct.value / 100));
  return ringCircumference * (1 - frac);
});
</script>

<template>
  <Teleport to="body">
    <!-- Calm Non-Blocking 20-20-20 / Dry-Eye Whisper Prompt -->
    <div
      v-if="(guardianStore.eyePromptActive || guardianStore.dryEyeAlertActive) && !guardianStore.horizonRestActive"
      role="status"
      aria-live="polite"
      data-testid="eye-guard-whisper"
      class="fixed top-16 right-4 z-[55] w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white/96 dark:bg-[#0D181E]/96 border border-emerald-500/40 shadow-2xl p-4"
    >
      <div class="flex items-start justify-between gap-2.5">
        <div class="flex items-start gap-2.5 min-w-0">
          <div class="h-9 w-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Eye class="w-4 h-4 text-[var(--df-accent)]" />
          </div>
          <div class="min-w-0">
            <h3 class="font-display text-sm font-semibold text-[var(--df-text)]">
              {{
                guardianStore.eyePromptActive
                  ? localeStore.t('eyeGuard.promptTitle')
                  : localeStore.t('eyeGuard.dryEyeTitle')
              }}
            </h3>
            <p class="mt-0.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
              {{
                guardianStore.eyePromptActive
                  ? localeStore.t('eyeGuard.promptDesc')
                  : localeStore.t('eyeGuard.dryEyeDesc', { rate: guardianStore.blinkRatePerMin ?? 6 })
              }}
            </p>
          </div>
        </div>

        <button
          type="button"
          :aria-label="localeStore.t('common.close')"
          class="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] cursor-pointer shrink-0"
          @click="guardianStore.eyePromptActive ? guardianStore.dismissEyePrompt() : guardianStore.dismissDryEyeAlert()"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          size="sm"
          data-testid="eye-prompt-start-btn"
          @click="guardianStore.startHorizonRest()"
        >
          <Eye class="w-3.5 h-3.5" />
          <span>{{ localeStore.t('eyeGuard.startRestBtn') }}</span>
        </Button>

        <Button
          v-if="guardianStore.eyePromptActive"
          variant="outline"
          size="sm"
          data-testid="eye-prompt-snooze-btn"
          @click="guardianStore.snoozeEyeGuard(5)"
        >
          <Clock class="w-3.5 h-3.5" />
          <span>{{ localeStore.t('eyeGuard.snoozeBtn') }}</span>
        </Button>
      </div>
    </div>

    <!-- Full-Viewport Low-Glare 20-Second Horizon Rest Overlay -->
    <div
      v-if="guardianStore.horizonRestActive"
      role="dialog"
      aria-modal="true"
      :aria-label="localeStore.t('eyeGuard.horizonOverlayTitle')"
      data-testid="horizon-rest-overlay"
      class="fixed inset-0 z-[70] bg-[#070E12] text-[#E6F4EF] flex flex-col items-center justify-center p-6 select-none"
    >
      <div class="w-full max-w-lg text-center space-y-6">
        <div class="inline-flex items-center gap-2 text-xs font-medium text-emerald-300/90">
          <Sparkles class="w-4 h-4 shrink-0" />
          <span>{{ localeStore.t('eyeGuard.horizonOverlayKicker') }}</span>
        </div>

        <h2 class="font-display text-2xl sm:text-3xl font-semibold text-[#F1F8F5] tracking-tight">
          {{ localeStore.t('eyeGuard.horizonOverlayTitle') }}
        </h2>

        <!-- Low-Glare Circular 20-Second Countdown Ring -->
        <div class="relative mx-auto w-56 h-56 flex items-center justify-center">
          <svg viewBox="0 0 220 220" class="w-full h-full -rotate-90" aria-hidden="true">
            <circle
              cx="110"
              cy="110"
              r="96"
              fill="none"
              stroke="rgba(226, 238, 234, 0.1)"
              stroke-width="6"
            />
            <circle
              cx="110"
              cy="110"
              r="96"
              fill="none"
              stroke="#34D399"
              stroke-width="6"
              stroke-linecap="round"
              :stroke-dasharray="ringCircumference"
              :stroke-dashoffset="ringOffset"
              class="transition-[stroke-dashoffset] duration-700 ease-linear"
            />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center">
            <span
              data-testid="horizon-rest-countdown"
              class="font-mono-tabular text-5xl font-semibold text-[#F1F8F5]"
              aria-live="polite"
            >
              {{ guardianStore.horizonRestRemainingSec }}s
            </span>
            <span class="mt-1 text-xs text-[#9BB4AE]">
              {{ localeStore.t('eyeGuard.horizonUnit') }}
            </span>
          </div>
        </div>

        <p class="mx-auto max-w-md text-sm text-[#BFD3CD] leading-relaxed">
          {{ localeStore.t('eyeGuard.horizonGuidance') }}
        </p>

        <p class="text-xs text-[#8AA49E]">
          {{ localeStore.t('eyeGuard.horizonChimeNote') }}
        </p>

        <div class="pt-2 flex items-center justify-center gap-3">
          <Button
            variant="secondary"
            size="sm"
            data-testid="horizon-rest-done-btn"
            class="bg-[#12222B] hover:bg-[#19303D] text-[#E6F4EF] border-[#26414F]"
            @click="guardianStore.finishHorizonRest(true)"
          >
            <CheckCircle2 class="w-4 h-4 text-emerald-400" />
            <span>{{ localeStore.t('eyeGuard.doneEarlyBtn') }}</span>
          </Button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
