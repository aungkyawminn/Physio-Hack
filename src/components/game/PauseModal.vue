<script setup>
import { Play, RefreshCw, CheckCircle2, Home } from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import { useGameStore } from '../../stores/gameStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';

defineProps({
  open: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['resume', 'recalibrate', 'finish-save', 'title']);
const gameStore = useGameStore();
const localeStore = useLocaleStore();
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('pause.title')"
    :description="localeStore.t('pause.desc')"
    max-width="max-w-md"
    @close="emit('resume')"
  >
    <div class="grid grid-cols-3 gap-3 mb-6 text-center">
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3">
        <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.score') }}</div>
        <div class="mt-1 font-mono-tabular text-lg font-semibold text-[var(--df-accent)]">
          {{ gameStore.score }}
        </div>
      </div>
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3">
        <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('pause.reps') }}</div>
        <div class="mt-1 font-mono-tabular text-lg font-semibold text-[var(--df-text)]">
          {{ gameStore.exercisesCompleted }}
        </div>
      </div>
      <div class="rounded-xl bg-[var(--df-surface-soft)] border border-[var(--df-border)] p-3">
        <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('hud.symmetry') }}</div>
        <div class="mt-1 font-mono-tabular text-lg font-semibold text-[var(--df-text)]">
          {{ gameStore.liveSymmetryPct }}%
        </div>
      </div>
    </div>

    <div class="flex flex-col gap-2.5">
      <Button variant="primary" size="lg" class="w-full" @click="emit('resume')">
        <Play class="w-4 h-4 fill-current" />
        <span>{{ localeStore.t('pause.resume') }}</span>
      </Button>
      <Button variant="secondary" size="md" class="w-full" @click="emit('recalibrate')">
        <RefreshCw class="w-4 h-4" />
        <span>{{ localeStore.t('pause.recalibrate') }}</span>
      </Button>
      <Button variant="outline" size="md" class="w-full" @click="emit('finish-save')">
        <CheckCircle2 class="w-4 h-4 text-[var(--df-accent)]" />
        <span>{{ localeStore.t('pause.finishSave') }}</span>
      </Button>
      <Button variant="ghost" size="md" class="w-full" @click="emit('title')">
        <Home class="w-4 h-4" />
        <span>{{ localeStore.t('pause.returnTitle') }}</span>
      </Button>
    </div>
  </Dialog>
</template>
