<script setup>
import { onMounted, onUnmounted } from 'vue';
import { X } from 'lucide-vue-next';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  title: {
    type: String,
    default: '',
  },
  description: {
    type: String,
    default: '',
  },
  maxWidth: {
    type: String,
    default: 'max-w-2xl',
  },
  closable: {
    type: Boolean,
    default: true,
  },
});

const emit = defineEmits(['close']);

function handleKeydown(e) {
  if (props.open && props.closable && e.key === 'Escape') {
    e.stopPropagation();
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      role="dialog"
      aria-modal="true"
      :aria-label="title || 'Dialog'"
      class="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/45 dark:bg-[#070D10]/80 backdrop-blur-[2px] print:static print:inset-auto print:block print:p-0 print:bg-white print:backdrop-blur-none"
      @click.self="closable ? emit('close') : null"
    >
      <div
        :class="[
          'w-full rounded-2xl border border-[var(--df-border)] bg-[var(--df-surface)] text-[var(--df-text)] shadow-2xl max-h-[88vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none print:bg-white print:text-slate-900',
          maxWidth,
        ]"
      >
        <div
          v-if="title || closable"
          class="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-[var(--df-border)] print:hidden"
        >
          <div class="min-w-0">
            <h2 v-if="title" class="font-display text-lg font-semibold tracking-tight text-[var(--df-text)]">
              {{ title }}
            </h2>
            <p v-if="description" class="mt-1 text-sm text-[var(--df-text-muted)]">
              {{ description }}
            </p>
          </div>
          <button
            v-if="closable"
            type="button"
            aria-label="Close dialog"
            class="h-9 w-9 rounded-lg inline-flex items-center justify-center text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-slate-900/5 dark:hover:bg-[#F1F5F3]/10 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <div class="p-6 overflow-y-auto flex-1 print:p-0 print:overflow-visible">
          <slot />
        </div>

        <div
          v-if="$slots.footer"
          class="px-6 py-4 border-t border-[var(--df-border)] bg-[var(--df-surface-soft)] flex items-center justify-end gap-3 print:hidden"
        >
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
