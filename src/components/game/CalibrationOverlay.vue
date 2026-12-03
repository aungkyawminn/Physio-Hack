<script setup>
import { Camera, Keyboard, ShieldCheck, ArrowRight, RefreshCw, Eye } from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import Progress from '../ui/Progress.vue';
import { useGameStore } from '../../stores/gameStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';

const emit = defineEmits(['switch-simulated', 'retry-camera', 'skip-calibration', 'cancel']);
const gameStore = useGameStore();
const localeStore = useLocaleStore();
</script>

<template>
  <div
    class="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-6 sm:p-8"
    :aria-label="gameStore.isEyeProtocol ? localeStore.t('eye.calibTitle') : 'Neutral Posture Calibration'"
  >
    <!-- Top bar -->
    <div class="flex items-center justify-between gap-4">
      <div class="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-white/92 dark:bg-[#0D161A]/85 border border-[var(--df-border)] px-4 py-2 text-xs text-[var(--df-text-secondary)] shadow-sm">
        <ShieldCheck class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
        <span>{{ localeStore.t('calib.privacy') }}</span>
      </div>

      <Button
        variant="secondary"
        size="sm"
        class="pointer-events-auto"
        @click="emit('cancel')"
      >
        {{ localeStore.t('common.backToTitle') }}
      </Button>
    </div>

    <!-- Bottom Calibration Card (keeps center silhouette unobstructed!) -->
    <div class="pointer-events-auto mx-auto w-full max-w-xl rounded-2xl bg-white/95 dark:bg-[#0E171C]/92 border border-[var(--df-border)] p-5 shadow-2xl">
      <div class="flex items-start justify-between gap-4 mb-3">
        <div>
          <h2 class="font-display text-lg font-semibold text-[var(--df-text)] flex items-center gap-2">
            <Eye v-if="gameStore.isEyeProtocol" class="w-5 h-5 text-[var(--df-accent)] shrink-0" />
            <span>{{ gameStore.isEyeProtocol ? localeStore.t('eye.calibTitle') : localeStore.t('calib.title') }}</span>
          </h2>
          <p class="mt-1 text-sm text-[var(--df-text-secondary)]">
            {{ gameStore.isEyeProtocol ? localeStore.t('eye.calibDesc') : localeStore.t('calib.desc') }}
          </p>
        </div>

        <div
          class="font-mono-tabular text-3xl font-semibold text-[var(--df-accent)] shrink-0 w-12 text-right"
          aria-live="polite"
        >
          {{ gameStore.calibrationCountdown }}s
        </div>
      </div>

      <Progress
        :value="Math.round(gameStore.calibrationProgress * 100)"
        :label="gameStore.isEyeProtocol ? localeStore.t('eye.calibTitle') : localeStore.t('calib.title')"
        class="mb-3"
      />

      <!-- 1-Line Clinical Eye Safety Notice (migraine, dizziness, zero-pressure palming) -->
      <div
        v-if="gameStore.isEyeProtocol"
        data-testid="eye-safety-notice"
        class="mb-3.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-500/30 px-3.5 py-2 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed"
      >
        {{ localeStore.t('eye.safetyNotice') }}
      </div>

      <div
        v-if="gameStore.cameraMessage"
        class="mb-4 rounded-lg bg-amber-500/12 border border-amber-500/35 px-3.5 py-2 text-xs text-amber-800 dark:text-amber-200"
      >
        {{ gameStore.cameraMessage }}
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2 text-xs text-[var(--df-text-muted)]">
          <component :is="gameStore.inputMode === 'camera' ? Camera : Keyboard" class="w-4 h-4 text-[var(--df-accent)]" />
          <span>
            {{
              gameStore.inputMode === 'camera'
                ? (gameStore.isEyeProtocol ? localeStore.t('eye.cameraActive') : localeStore.t('calib.cameraActive'))
                : (gameStore.isEyeProtocol ? localeStore.t('eye.guidedActive') : localeStore.t('calib.simActive'))
            }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <Button
            v-if="gameStore.inputMode === 'camera'"
            variant="outline"
            size="sm"
            @click="emit('switch-simulated')"
          >
            <Keyboard class="w-3.5 h-3.5" />
            <span>{{ gameStore.isEyeProtocol ? localeStore.t('eye.switchGuided') : localeStore.t('calib.switchSim') }}</span>
          </Button>
          <Button
            v-else
            variant="outline"
            size="sm"
            @click="emit('retry-camera')"
          >
            <RefreshCw class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('calib.tryWebcam') }}</span>
          </Button>

          <Button
            variant="primary"
            size="sm"
            @click="emit('skip-calibration')"
          >
            <span>{{ localeStore.t('calib.startNow') }}</span>
            <ArrowRight class="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  </div>
</template>
