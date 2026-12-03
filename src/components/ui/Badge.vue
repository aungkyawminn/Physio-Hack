<script setup>
import { computed } from 'vue';

const props = defineProps({
  tone: {
    type: String,
    default: 'neutral',
  },
});

const toneClass = computed(() => {
  switch (props.tone) {
    case 'emerald':
      return 'text-emerald-800 dark:text-emerald-300 border-emerald-600/25 dark:border-emerald-400/30 bg-emerald-500/12 dark:bg-emerald-500/10';
    case 'amber':
      return 'text-amber-800 dark:text-amber-200 border-amber-600/25 dark:border-amber-400/30 bg-amber-500/12 dark:bg-amber-500/10';
    case 'rose':
      return 'text-rose-800 dark:text-rose-200 border-rose-600/25 dark:border-rose-400/30 bg-rose-500/12 dark:bg-rose-500/10';
    default:
      return 'text-[var(--df-text-secondary)] border-[var(--df-border)] bg-[var(--df-surface-soft)]';
  }
});
</script>

<template>
  <span
    :class="[
      'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0',
      toneClass,
    ]"
  >
    <slot />
  </span>
</template>
