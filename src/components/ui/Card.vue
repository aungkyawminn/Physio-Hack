<script setup>
defineProps({
  elevated: {
    type: Boolean,
    default: false,
  },
});
</script>

<template>
  <div
    :class="[
      'rounded-xl border border-[var(--df-border)] text-[var(--df-text)]',
      elevated ? 'bg-[var(--df-surface-elevated)] shadow-xl' : 'bg-[var(--df-surface)]',
    ]"
  >
    <slot />
  </div>
</template>
