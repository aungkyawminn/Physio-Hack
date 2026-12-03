<script setup>
import { computed } from 'vue';

const props = defineProps({
  value: {
    type: Number,
    default: 0,
  },
  max: {
    type: Number,
    default: 100,
  },
  tone: {
    type: String,
    default: 'accent',
  },
  label: {
    type: String,
    default: 'Progress',
  },
  instant: {
    type: Boolean,
    default: false,
  },
});

const pct = computed(() => {
  const safeMax = Math.max(1, props.max);
  return Math.max(0, Math.min(100, (props.value / safeMax) * 100));
});

const fillClass = computed(() => {
  if (props.tone === 'warm') return 'bg-amber-500 dark:bg-amber-400';
  if (props.tone === 'rose') return 'bg-rose-500 dark:bg-rose-400';
  return 'bg-[var(--df-accent)]';
});
</script>

<template>
  <div
    role="progressbar"
    :aria-label="label"
    :aria-valuenow="Math.round(pct)"
    aria-valuemin="0"
    aria-valuemax="100"
    class="h-2 w-full overflow-hidden rounded-full bg-[var(--df-surface-elevated)] border border-[var(--df-border)]"
  >
    <div
      :class="[
        'h-full rounded-full origin-left',
        instant ? '' : 'transition-transform duration-150',
        fillClass,
      ]"
      :style="{ transform: `scaleX(${pct / 100})` }"
    />
  </div>
</template>
