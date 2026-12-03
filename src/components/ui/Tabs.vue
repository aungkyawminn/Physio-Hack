<script setup>
defineProps({
  modelValue: {
    type: String,
    required: true,
  },
  tabs: {
    type: Array,
    required: true,
  },
});

const emit = defineEmits(['update:modelValue']);
</script>

<template>
  <div role="tablist" class="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)]">
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      role="tab"
      :aria-selected="modelValue === tab.value"
      :class="[
        'px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
        modelValue === tab.value
          ? 'bg-[var(--df-surface)] dark:bg-[#24343C] text-[var(--df-text)] shadow-sm'
          : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
      ]"
      @click="emit('update:modelValue', tab.value)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>
