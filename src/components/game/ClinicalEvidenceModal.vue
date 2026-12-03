<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  X,
  BookOpen,
  CheckCircle2,
  ShieldAlert,
  ExternalLink,
  Stethoscope,
  Info,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useLocaleStore } from '../../stores/localeStore.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  /**
   * Array of evidence records (from clinicalEvidence.js). Single item hides tab strip; multiple renders stage switcher tabs.
   */
  items: {
    type: Array,
    default: () => [],
  },
  initialId: {
    type: String,
    default: '',
  },
  contextLabel: {
    type: String,
    default: '',
  },
  resumeLabel: {
    type: String,
    default: '',
  },
  showLibraryLink: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['close', 'open-library']);
const localeStore = useLocaleStore();

const activeId = ref('');

const normalizedItems = computed(() =>
  Array.isArray(props.items) ? props.items.filter(Boolean) : []
);

watch(
  () => [props.open, props.initialId, normalizedItems.value.length],
  () => {
    if (!props.open) return;
    const match = normalizedItems.value.find((item) => item.id === props.initialId);
    activeId.value = match ? match.id : (normalizedItems.value[0]?.id || '');
  },
  { immediate: true }
);

const activeItem = computed(() => {
  if (normalizedItems.value.length === 0) return null;
  return normalizedItems.value.find((item) => item.id === activeId.value) || normalizedItems.value[0];
});

function handleKeyDown(e) {
  if (e.key === 'Escape' && props.open) {
    e.preventDefault();
    e.stopImmediatePropagation();
    emit('close');
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown, true);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown, true);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open && activeItem"
      role="dialog"
      aria-modal="true"
      :aria-label="localeStore.t('evidence.modalTitle')"
      data-testid="clinical-evidence-modal"
      class="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6 bg-slate-950/60 overflow-y-auto"
      @click.self="emit('close')"
    >
      <div
        class="w-full max-w-2xl rounded-2xl bg-[var(--df-surface)] border border-[var(--df-border)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
      >
        <!-- Editorial Clinical Header -->
        <div class="px-5 sm:px-6 py-4 sm:py-5 border-b border-[var(--df-border)] flex items-start justify-between gap-4 shrink-0">
          <div class="min-w-0 space-y-1">
            <!-- Unboxed Metadata Row (Zero-Pill Discipline) -->
            <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--df-text-muted)]">
              <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--df-accent)]">
                <BookOpen class="w-3.5 h-3.5 shrink-0" />
                <span>{{ localeStore.t('evidence.kicker') }}</span>
              </span>
              <template v-if="contextLabel">
                <span aria-hidden="true">·</span>
                <span class="text-[var(--df-text-secondary)] font-medium">{{ contextLabel }}</span>
              </template>
              <span aria-hidden="true">·</span>
              <span>
                {{
                  activeItem.entityType === 'game'
                    ? localeStore.t('evidence.typeGame')
                    : localeStore.t('evidence.typeExercise')
                }}
              </span>
            </div>

            <h2 class="font-display text-xl sm:text-2xl font-bold text-[var(--df-text)] leading-tight text-balance">
              {{ localeStore.t(activeItem.titleKey) }}
            </h2>
            <p class="text-xs text-[var(--df-text-muted)]">
              <span class="font-medium text-[var(--df-text-secondary)]">{{ localeStore.t('evidence.targetLabel') }}:</span>
              {{ localeStore.t(activeItem.targetAreaKey) }}
            </p>
          </div>

          <button
            type="button"
            data-testid="evidence-modal-close"
            :aria-label="localeStore.t('common.close')"
            class="h-9 w-9 rounded-lg border border-[var(--df-border)] text-[var(--df-text-muted)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface-soft)] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="emit('close')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>

        <!-- Optional Routine / Protocol Stage Switcher Tabs -->
        <div
          v-if="normalizedItems.length > 1"
          role="tablist"
          :aria-label="localeStore.t('evidence.routineStagesAria')"
          class="px-5 sm:px-6 py-2.5 bg-[var(--df-surface-soft)]/70 border-b border-[var(--df-border)] flex items-center gap-1.5 overflow-x-auto shrink-0"
        >
          <button
            v-for="item in normalizedItems"
            :key="item.id"
            type="button"
            role="tab"
            :aria-selected="activeItem.id === item.id"
            :data-testid="`evidence-tab-${item.id}`"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              activeItem.id === item.id
                ? 'bg-[var(--df-surface)] text-[var(--df-text)] shadow-sm border border-[var(--df-border)] font-semibold'
                : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
            ]"
            @click="activeId = item.id"
          >
            {{ localeStore.t(item.titleKey) }}
          </button>
        </div>

        <!-- Scrollable Clinical Content Body -->
        <div class="px-5 sm:px-6 py-5 space-y-5 overflow-y-auto">
          <!-- 1. Real-World Physiotherapy Basis -->
          <section class="space-y-1.5">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--df-text)]">
              <Stethoscope class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
              <span>{{ localeStore.t('evidence.therapyBasisHeading') }}</span>
            </div>
            <p
              data-testid="evidence-therapy-basis"
              class="text-sm font-semibold text-[var(--df-text)] leading-snug"
            >
              {{ localeStore.t(activeItem.therapyBasisKey) }}
            </p>
            <p class="text-xs sm:text-[13px] text-[var(--df-text-secondary)] leading-relaxed">
              {{ localeStore.t(activeItem.summaryKey) }}
            </p>
          </section>

          <!-- 2. Concrete Health Benefits (3 Scannable Bullets) -->
          <section class="pt-4 border-t border-[var(--df-border)] space-y-2.5">
            <h3 class="text-xs font-semibold text-[var(--df-text)]">
              {{ localeStore.t('evidence.benefitsHeading') }}
            </h3>
            <ul class="space-y-2">
              <li
                v-for="(bKey, idx) in activeItem.benefitKeys"
                :key="bKey"
                :data-testid="`evidence-benefit-${idx + 1}`"
                class="flex items-start gap-2.5 text-xs sm:text-[13px] text-[var(--df-text-secondary)] leading-relaxed"
              >
                <CheckCircle2 class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
                <span>{{ localeStore.t(bKey) }}</span>
              </li>
            </ul>
          </section>

          <!-- 3. Pain-Stop Safety & Precautions (Subtle All-Around Border, Explicit Label + Icon) -->
          <section
            data-testid="evidence-safety-box"
            class="rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-500/30 px-4 py-3 space-y-1"
          >
            <div class="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <ShieldAlert class="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
              <span>{{ localeStore.t('evidence.safetyHeading') }}</span>
            </div>
            <p class="text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
              {{ localeStore.t(activeItem.safetyKey) }}
            </p>
          </section>

          <!-- 4. Verified Authoritative Reference Links -->
          <section class="pt-4 border-t border-[var(--df-border)] space-y-2.5">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('evidence.referencesHeading') }}
              </h3>
              <span class="text-[11px] text-[var(--df-text-muted)]">
                {{ localeStore.t('evidence.opensNewTab') }}
              </span>
            </div>

            <ul class="divide-y divide-[var(--df-border)]/75">
              <li
                v-for="refItem in activeItem.references"
                :key="refItem.id"
                class="py-2.5 first:pt-1 last:pb-0"
              >
                <a
                  :href="refItem.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  :data-testid="`evidence-link-${refItem.id}`"
                  class="group flex items-start justify-between gap-3 rounded-lg -mx-2 px-2 py-1.5 hover:bg-[var(--df-surface-soft)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                >
                  <div class="min-w-0 space-y-0.5">
                    <div class="text-xs sm:text-[13px] font-medium text-[var(--df-text)] group-hover:text-[var(--df-accent)] transition-colors leading-snug">
                      {{ refItem.title }}
                    </div>
                    <!-- Clean Unboxed Source Metadata with Middot Separators -->
                    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[var(--df-text-muted)] tabular-nums">
                      <span class="font-medium text-[var(--df-text-secondary)]">
                        {{ refItem.authorsOrOrg }}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{{ localeStore.t(refItem.evidenceLabelKey) }}</span>
                      <template v-if="refItem.year">
                        <span aria-hidden="true">·</span>
                        <span>{{ refItem.year }}</span>
                      </template>
                    </div>
                  </div>
                  <ExternalLink
                    class="w-3.5 h-3.5 text-[var(--df-text-muted)] group-hover:text-[var(--df-accent)] shrink-0 mt-0.5 transition-colors"
                    aria-hidden="true"
                  />
                </a>
              </li>
            </ul>
          </section>

          <!-- 5. General Wellness Scope Disclaimer -->
          <div class="pt-3 border-t border-[var(--df-border)] flex items-start gap-2 text-[11px] text-[var(--df-text-muted)] leading-relaxed">
            <Info class="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p data-testid="evidence-wellness-disclaimer">
              {{ localeStore.t('evidence.wellnessDisclaimer') }}
            </p>
          </div>
        </div>

        <!-- Clean Modal Footer -->
        <div class="px-5 sm:px-6 py-3.5 bg-[var(--df-surface-soft)]/60 border-t border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <a
            v-if="showLibraryLink && !resumeLabel"
            href="/evidence"
            data-testid="evidence-modal-library-link"
            class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--df-accent)] hover:underline underline-offset-4 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
            @click.prevent="emit('open-library', activeItem?.id || '')"
          >
            <BookOpen class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('evidence.browseAllSources') }}</span>
          </a>
          <span v-else aria-hidden="true" />
          <Button
            variant="primary"
            size="sm"
            data-testid="evidence-modal-done"
            @click="emit('close')"
          >
            <span>{{ resumeLabel || localeStore.t('common.close') }}</span>
          </Button>
        </div>
      </div>
    </div>
  </Teleport>
</template>
