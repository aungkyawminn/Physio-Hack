<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  ChevronLeft,
  ChevronRight,
  X,
  Play,
  Keyboard,
  Languages,
  Sparkles,
  CheckCircle2,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import TourVisualStage from './TourVisualStage.vue';
import { TOUR_STEPS } from '../../services/tourSteps.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';
import { useLocaleStore } from '../../stores/localeStore.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'start-camera', 'start-simulated']);

const localeStore = useLocaleStore();

const stepIndex = ref(0);
const spotlightRect = ref(null);

const totalSteps = TOUR_STEPS.length;
const currentStep = computed(() => TOUR_STEPS[stepIndex.value] || TOUR_STEPS[0]);
const isFirstStep = computed(() => stepIndex.value === 0);
const isLastStep = computed(() => stepIndex.value === totalSteps - 1);

function updateSpotlight() {
  if (!props.open || typeof document === 'undefined') {
    spotlightRect.value = null;
    return;
  }
  const targetName = currentStep.value?.spotlightTarget;
  if (!targetName) {
    spotlightRect.value = null;
    return;
  }
  const el = document.querySelector(`[data-tour-target="${targetName}"]`);
  if (!el) {
    spotlightRect.value = null;
    return;
  }
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    spotlightRect.value = null;
    return;
  }
  spotlightRect.value = {
    top: Math.max(8, rect.top - 8),
    left: Math.max(8, rect.left - 10),
    width: rect.width + 20,
    height: rect.height + 16,
  };
}

function goToStep(idx) {
  stepIndex.value = Math.max(0, Math.min(totalSteps - 1, idx));
}

function nextStep() {
  if (isLastStep.value) {
    closeTour();
    return;
  }
  goToStep(stepIndex.value + 1);
}

function prevStep() {
  if (!isFirstStep.value) {
    goToStep(stepIndex.value - 1);
  }
}

function closeTour() {
  emit('close');
}

function launchFromTour(mode) {
  emit('close');
  if (mode === 'camera') emit('start-camera');
  else emit('start-simulated');
}

function handleKeydown(e) {
  if (!props.open) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeTour();
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    nextStep();
  } else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    prevStep();
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      stepIndex.value = 0;
      await nextTick();
      updateSpotlight();
    } else {
      spotlightRect.value = null;
    }
  }
);

watch(stepIndex, async () => {
  if (!props.open) return;
  await nextTick();
  updateSpotlight();
});

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
  window.addEventListener('resize', updateSpotlight);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  window.removeEventListener('resize', updateSpotlight);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      role="dialog"
      aria-modal="true"
      :aria-label="localeStore.t('tour.ariaLabel')"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <!-- Calm Backdrop Scrim -->
      <div
        class="fixed inset-0 bg-slate-950/50 dark:bg-[#070E12]/78 backdrop-blur-[2px] transition-opacity"
        @click="closeTour"
      />

      <!-- Live Title-Screen Target Spotlight Ring -->
      <div
        v-if="spotlightRect"
        aria-hidden="true"
        class="fixed z-40 pointer-events-none rounded-xl border-2 border-[var(--df-accent)] shadow-[0_0_0_4px_rgba(5,150,105,0.2),0_0_28px_rgba(5,150,105,0.32)] transition-all duration-300"
        :style="{
          top: `${spotlightRect.top}px`,
          left: `${spotlightRect.left}px`,
          width: `${spotlightRect.width}px`,
          height: `${spotlightRect.height}px`,
        }"
      />

      <!-- Main Visual Guided Tour Card -->
      <div
        class="relative z-50 w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[var(--df-surface)] border border-[var(--df-accent)]/35 shadow-2xl flex flex-col"
      >
        <!-- Header Row: Step Indicator + Language Switcher + Close -->
        <div class="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 pt-5 pb-4 border-b border-[var(--df-border)]">
          <div class="flex items-center gap-2.5">
            <Sparkles class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
            <span class="font-mono-tabular text-xs font-semibold text-[var(--df-accent)]">
              {{ localeStore.t('tour.stepCounter', { current: stepIndex + 1, total: totalSteps }) }}
            </span>
            <span aria-hidden="true" class="text-[var(--df-text-muted)]">·</span>
            <span class="text-xs font-medium text-[var(--df-text-secondary)]">
              {{ localeStore.t(currentStep.categoryKey) }}
            </span>
          </div>

          <div class="flex items-center gap-2">
            <!-- Quick Bilingual Switcher inside Tour -->
            <div
              role="group"
              :aria-label="localeStore.t('common.language')"
              class="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--df-surface-soft)] border border-[var(--df-border)]"
            >
              <Languages class="w-3.5 h-3.5 text-[var(--df-text-muted)] ml-1.5 mr-0.5 shrink-0" aria-hidden="true" />
              <button
                v-for="lang in SUPPORTED_LOCALES"
                :key="lang.code"
                type="button"
                :aria-pressed="localeStore.locale === lang.code"
                :class="[
                  'px-2 py-0.5 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer',
                  localeStore.locale === lang.code
                    ? 'bg-[var(--df-surface)] dark:bg-[#263840] text-[var(--df-text)] shadow-xs'
                    : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
                ]"
                @click="localeStore.setLocale(lang.code)"
              >
                {{ lang.label }}
              </button>
            </div>

            <!-- Close Button -->
            <button
              type="button"
              :aria-label="localeStore.t('common.close')"
              class="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] cursor-pointer transition-colors"
              @click="closeTour"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Clickable 9-Step Segmented Progress Bar -->
        <div class="px-5 sm:px-6 pt-3.5 flex items-center gap-1.5" role="tablist" aria-label="Tour steps">
          <button
            v-for="(step, idx) in TOUR_STEPS"
            :key="step.id"
            type="button"
            role="tab"
            :aria-selected="idx === stepIndex"
            :aria-label="localeStore.t(step.titleKey)"
            :class="[
              'h-2 flex-1 rounded-full transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              idx === stepIndex
                ? 'bg-[var(--df-accent)]'
                : idx < stepIndex
                  ? 'bg-[var(--df-accent)]/45 hover:bg-[var(--df-accent)]/70'
                  : 'bg-[var(--df-surface-elevated)] hover:bg-[var(--df-accent)]/25',
            ]"
            @click="goToStep(idx)"
          />
        </div>

        <!-- Main Body: Animated Visual Demonstration + Clear Structured Briefing -->
        <div class="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          <!-- Left: Animated Posture / Mechanism Visual -->
          <div class="md:col-span-5">
            <TourVisualStage :visual-id="currentStep.visualId" />
          </div>

          <!-- Right: Benefits, How It Works & Controls -->
          <div class="md:col-span-7 flex flex-col gap-3.5">
            <h2 class="font-display text-xl sm:text-2xl font-semibold text-[var(--df-text)] leading-snug">
              {{ localeStore.t(currentStep.titleKey) }}
            </h2>

            <!-- Benefit Callout -->
            <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-accent)]/25 px-3.5 py-2.5">
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-accent)] mb-1">
                {{ localeStore.t('tour.benefitLabel') }}
              </div>
              <p class="text-sm text-[var(--df-text)] leading-relaxed">
                {{ localeStore.t(currentStep.benefitKey) }}
              </p>
            </div>

            <!-- How It Works -->
            <div>
              <div class="text-[11px] font-semibold uppercase tracking-wider text-[var(--df-text-muted)] mb-1">
                {{ localeStore.t('tour.howLabel') }}
              </div>
              <p class="text-xs sm:text-sm text-[var(--df-text-secondary)] leading-relaxed">
                {{ localeStore.t(currentStep.howKey) }}
              </p>
            </div>

            <!-- Flat Control Hint Line -->
            <div class="text-xs text-[var(--df-text-muted)] flex items-center gap-2 pt-0.5">
              <CheckCircle2 class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
              <span>{{ localeStore.t(currentStep.controlKey) }}</span>
            </div>
          </div>
        </div>

        <!-- Footer Navigation Bar -->
        <div class="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-[var(--df-border)] bg-[var(--df-surface-soft)]/80 rounded-b-2xl">
          <div class="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              :disabled="isFirstStep"
              @click="prevStep"
            >
              <ChevronLeft class="w-4 h-4" />
              <span>{{ localeStore.t('tour.prev') }}</span>
            </Button>

            <button
              type="button"
              class="text-xs text-[var(--df-text-muted)] hover:text-[var(--df-text)] px-2 py-1.5 cursor-pointer transition-colors"
              @click="closeTour"
            >
              {{ localeStore.t('tour.skip') }}
            </button>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <template v-if="isLastStep">
              <Button variant="secondary" size="sm" @click="launchFromTour('simulated')">
                <Keyboard class="w-4 h-4" />
                <span>{{ localeStore.t('tour.startSimulated') }}</span>
              </Button>
              <Button variant="primary" size="sm" @click="launchFromTour('camera')">
                <Play class="w-4 h-4 fill-current" />
                <span>{{ localeStore.t('tour.startCamera') }}</span>
              </Button>
            </template>
            <template v-else>
              <Button variant="primary" size="sm" @click="nextStep">
                <span>{{ localeStore.t('tour.next') }}</span>
                <ChevronRight class="w-4 h-4" />
              </Button>
            </template>
          </div>
        </div>

        <!-- Subtle Keyboard Hint Footer -->
        <div class="px-5 sm:px-6 py-2 text-[11px] text-[var(--df-text-muted)] text-center border-t border-[var(--df-border)]/60">
          {{ localeStore.t('tour.keyboardNav') }}
        </div>
      </div>
    </div>
  </Teleport>
</template>
