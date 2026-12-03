<script setup>
const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  label: {
    type: String,
    default: 'Toggle setting',
  },
  disabled: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:modelValue']);

function toggle() {
  if (props.disabled) return;
  emit('update:modelValue', !props.modelValue);
}
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :aria-label="label"
    :disabled="disabled"
    :class="[
      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--df-bg)] disabled:opacity-40',
      modelValue
        ? 'bg-[var(--df-accent)] border-[var(--df-accent)]'
        : 'bg-slate-300 dark:bg-[#0E161A] border-slate-400/50 dark:border-[#E2ECE8]/20',
    ]"
    @click="toggle"
  >
    <span
      :class="[
        'pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-150',
        modelValue
          ? 'translate-x-5.5 bg-white dark:bg-[#0A1412]'
          : 'translate-x-1 bg-white dark:bg-[#F1F5F3]',
      ]"
    />
  </button>
</template>
