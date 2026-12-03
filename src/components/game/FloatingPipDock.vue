<script setup>
import { computed } from 'vue';
import { Radar, Play, X, Maximize2 } from 'lucide-vue-next';
import { useGuardianStore } from '../../stores/guardianStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { formatEyeCountdown } from '../../services/eyeTherapyEngine.js';

const emit = defineEmits(['open-guardian', 'launch-reset']);

const guardianStore = useGuardianStore();
const localeStore = useLocaleStore();

const visible = computed(() => guardianStore.pipMode === 'dock');

const alignmentScore = computed(() =>
  Math.max(0, 100 - Math.max(guardianStore.strainScore, guardianStore.screenDistanceCreepPct))
);

const effectiveSeverity = computed(() => {
  if (guardianStore.screenDistanceStatus === 'too-close' && guardianStore.severity === 'aligned') {
    return 'strain';
  }
  if (guardianStore.screenDistanceStatus === 'creeping' && guardianStore.severity === 'aligned') {
    return 'mild';
  }
  return guardianStore.severity;
});

const statusZoneKey = computed(() => {
  if (guardianStore.screenDistanceStatus === 'too-close' && guardianStore.severity === 'aligned') {
    return 'distance';
  }
  return guardianStore.dominantZone || 'aligned';
});

const toneTextClass = computed(() => {
  if (effectiveSeverity.value === 'strain') return 'text-rose-600 dark:text-rose-400';
  if (effectiveSeverity.value === 'mild') return 'text-amber-700 dark:text-amber-300';
  return 'text-emerald-700 dark:text-emerald-300';
});

const toneBarClass = computed(() => {
  if (effectiveSeverity.value === 'strain') return 'bg-rose-500 dark:bg-rose-400';
  if (effectiveSeverity.value === 'mild') return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-emerald-500 dark:bg-emerald-400';
});

const eyeTimerText = computed(() =>
  guardianStore.eyeGuardEnabled ? formatEyeCountdown(guardianStore.eyeNextBreakSec) : '20:00'
);

function handleLaunchReset() {
  const rescue = guardianStore.alertRescue || {
    protocolId: 'daily-desk-relief',
    stageId: 'shrug-drop',
  };
  guardianStore.dismissAlert();
  emit('launch-reset', rescue);
}
</script>

<template>
  <Teleport to="body">
    <aside
      v-if="visible"
      data-testid="floating-pip-dock"
      role="region"
      :aria-label="localeStore.t('pip.dockAria')"
      class="no-print fixed top-[4.25rem] right-4 z-[45] w-[264px] sm:w-[284px] rounded-xl bg-[var(--df-surface)]/95 dark:bg-[#0E191F]/95 border border-[var(--df-border)] shadow-lg backdrop-blur-md p-3 space-y-2 tabular-nums"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <Radar :class="['w-4 h-4 shrink-0', toneTextClass]" />
          <div class="min-w-0">
            <div class="text-[10px] font-medium uppercase tracking-wider text-[var(--df-text-muted)] truncate">
              {{ guardianStore.activeDeskName }}
            </div>
            <div :class="['text-xs font-semibold truncate', toneTextClass]">
              {{ localeStore.t(`guardian.zone.${statusZoneKey}`) }}
            </div>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <span :class="['font-mono-tabular text-base font-bold mr-1', toneTextClass]">
            {{ alignmentScore }}%
          </span>
          <button
            type="button"
            :aria-label="localeStore.t('pip.openGuardianAria')"
            :title="localeStore.t('pip.openGuardianAria')"
            class="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] cursor-pointer transition-colors"
            @click="emit('open-guardian')"
          >
            <Maximize2 class="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="floating-pip-close-btn"
            :aria-label="localeStore.t('common.close')"
            class="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] cursor-pointer transition-colors"
            @click="guardianStore.closePip()"
          >
            <X class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <!-- Slim Alignment Meter -->
      <div class="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#142229] overflow-hidden">
        <div
          :class="['h-full rounded-full transition-[width] duration-200', toneBarClass]"
          :style="{ width: `${alignmentScore}%` }"
        />
      </div>

      <!-- Eye Timer + 1-Click 10s Reset -->
      <div class="flex items-center justify-between gap-2 text-[11px] text-[var(--df-text-secondary)]">
        <span class="truncate">
          {{ localeStore.t('pip.eyeCountdownShort', { time: eyeTimerText }) }}
          <template v-if="guardianStore.blinkRatePerMin !== null">
            · {{ guardianStore.blinkRatePerMin }}/m
          </template>
        </span>
        <button
          type="button"
          data-testid="floating-pip-reset-btn"
          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--df-accent)] text-[var(--df-accent-fg)] text-[11px] font-semibold hover:opacity-90 cursor-pointer shrink-0 transition-opacity"
          @click="handleLaunchReset"
        >
          <Play class="w-3 h-3 fill-current" />
          <span>{{ localeStore.t('pip.resetBtn') }}</span>
        </button>
      </div>
    </aside>
  </Teleport>
</template>
