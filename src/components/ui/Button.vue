<script setup>
import { computed } from 'vue';

const props = defineProps({
  variant: {
    type: String,
    default: 'primary',
  },
  size: {
    type: String,
    default: 'md',
  },
  type: {
    type: String,
    default: 'button',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const variantClasses = computed(() => {
  switch (props.variant) {
    case 'secondary':
      return 'bg-[var(--df-surface-elevated)] text-[var(--df-text)] border border-[var(--df-border)] hover:brightness-95 dark:hover:brightness-110 active:scale-[0.99]';
    case 'ghost':
      return 'bg-transparent text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-slate-900/5 dark:hover:bg-[#F1F5F3]/10 active:scale-[0.99]';
    case 'outline':
      return 'bg-[var(--df-surface)]/80 dark:bg-transparent text-[var(--df-text)] border border-[var(--df-border)] hover:bg-[var(--df-surface-soft)] dark:hover:bg-[#F1F5F3]/10 active:scale-[0.99]';
    case 'danger':
      return 'bg-rose-500/12 text-rose-700 dark:text-[#FECDD3] border border-rose-500/30 hover:bg-rose-500/20 active:scale-[0.99]';
    case 'primary':
    default:
      return 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] font-semibold hover:brightness-105 active:scale-[0.99] shadow-sm';
  }
});

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'sm':
      return 'h-9 px-3.5 text-xs rounded-lg gap-1.5';
    case 'lg':
      return 'h-12 px-6 text-sm rounded-xl gap-2.5';
    case 'icon':
      return 'h-10 w-10 p-0 rounded-lg justify-center';
    case 'md':
    default:
      return 'h-10 px-4 text-sm rounded-lg gap-2';
  }
});
</script>

<template>
  <button
    :type="type"
    :disabled="disabled"
    :class="[
      'inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-[transform,opacity,background-color,border-color,color] duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--df-bg)] disabled:opacity-45 disabled:pointer-events-none',
      variantClasses,
      sizeClasses,
    ]"
  >
    <slot />
  </button>
</template>
