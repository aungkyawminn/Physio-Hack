<script setup>
import { ShieldCheck, Cpu, Lock, Keyboard, CheckCircle2 } from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import { useLocaleStore } from '../../stores/localeStore.js';

defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'start-camera', 'start-simulated']);
const localeStore = useLocaleStore();
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('privacyModal.title')"
    :description="localeStore.t('privacyModal.subtitle')"
    max-width="max-w-xl"
    @close="emit('close')"
  >
    <div class="space-y-4">
      <!-- 1. What is MediaPipe? -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex items-start gap-3">
        <div class="w-9 h-9 rounded-lg bg-[var(--df-surface-elevated)] border border-[var(--df-accent)]/35 flex items-center justify-center shrink-0">
          <Cpu class="w-4 h-4 text-[var(--df-accent)]" />
        </div>
        <div class="space-y-1">
          <h3 class="text-sm font-semibold text-[var(--df-text)]">
            {{ localeStore.t('privacyModal.mpTitle') }}
          </h3>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('privacyModal.mpDesc') }}
          </p>
        </div>
      </div>

      <!-- 2. 100% Private on Your Laptop -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex items-start gap-3">
        <div class="w-9 h-9 rounded-lg bg-[var(--df-surface-elevated)] border border-[var(--df-accent)]/35 flex items-center justify-center shrink-0">
          <Lock class="w-4 h-4 text-[var(--df-accent)]" />
        </div>
        <div class="space-y-1">
          <h3 class="text-sm font-semibold text-[var(--df-text)]">
            {{ localeStore.t('privacyModal.privateTitle') }}
          </h3>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('privacyModal.privateDesc') }}
          </p>
        </div>
      </div>

      <!-- 3. Works Without a Webcam Too -->
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-4 flex items-start gap-3">
        <div class="w-9 h-9 rounded-lg bg-[var(--df-surface-elevated)] border border-[var(--df-accent)]/35 flex items-center justify-center shrink-0">
          <Keyboard class="w-4 h-4 text-[var(--df-accent)]" />
        </div>
        <div class="space-y-1">
          <h3 class="text-sm font-semibold text-[var(--df-text)]">
            {{ localeStore.t('privacyModal.noCamTitle') }}
          </h3>
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('privacyModal.noCamDesc') }}
          </p>
        </div>
      </div>

      <!-- Reassurance Summary Line -->
      <div class="flex items-center gap-2 text-xs text-[var(--df-text-muted)] pt-1">
        <ShieldCheck class="w-4 h-4 text-[var(--df-accent)] shrink-0" />
        <span>{{ localeStore.t('privacyModal.reassurance') }}</span>
      </div>

      <!-- Direct Action Footer -->
      <div class="pt-3 border-t border-[var(--df-border)] flex flex-wrap items-center justify-between gap-2.5">
        <Button variant="ghost" size="sm" @click="emit('close')">
          <CheckCircle2 class="w-3.5 h-3.5 text-[var(--df-accent)]" />
          <span>{{ localeStore.t('privacyModal.gotIt') }}</span>
        </Button>

        <div class="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            @click="
              emit('close');
              emit('start-simulated');
            "
          >
            <Keyboard class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('title.simulatedMode') }}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            @click="
              emit('close');
              emit('start-camera');
            "
          >
            <span>{{ localeStore.t('title.startSession') }}</span>
          </Button>
        </div>
      </div>
    </div>
  </Dialog>
</template>
