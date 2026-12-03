<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Moon,
  Printer,
  Search,
  ShieldAlert,
  Stethoscope,
  Sun,
  X,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import BrandMark from '../ui/BrandMark.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';
import {
  EVIDENCE_REGION_IDS,
  getEvidenceLibraryCatalog,
} from '../../services/clinicalEvidence.js';

const props = defineProps({
  initialItemId: {
    type: String,
    default: '',
  },
});

const emit = defineEmits(['close', 'navigate-legal']);

const localeStore = useLocaleStore();
const themeStore = useThemeStore();

const pageRef = ref(null);
const typeFilter = ref('all'); // 'all' | 'exercise' | 'game'
const regionFilter = ref('all');
const searchQuery = ref('');
const copiedUrl = ref(false);
let copyResetTimer = null;

const catalog = getEvidenceLibraryCatalog();

const REGION_LABEL_KEYS = {
  all: 'evidence.page.regionAll',
  'neck-shoulders': 'evidence.page.regionNeckShoulders',
  'hands-wrists': 'evidence.page.regionHandsWrists',
  eyes: 'evidence.page.regionEyes',
  breathing: 'evidence.page.regionBreathing',
};

const topNavLinks = computed(() => [
  { id: 'evidence', href: '/evidence', label: localeStore.t('evidence.navLabel'), active: true },
  { id: 'privacy', href: '/privacy', label: localeStore.t('legal.privacyTab'), active: false },
  { id: 'terms', href: '/terms', label: localeStore.t('legal.termsTab'), active: false },
  { id: 'disclaimer', href: '/disclaimer', label: localeStore.t('legal.disclaimerTab'), active: false },
]);

const directUrl = computed(() => {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return '/evidence';
  }
  return `${window.location.origin.replace(/\/+$/, '')}/evidence`;
});

const hasActiveFilters = computed(
  () => typeFilter.value !== 'all' || regionFilter.value !== 'all' || searchQuery.value.trim().length > 0
);

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return catalog.allItems.filter((item) => {
    if (typeFilter.value !== 'all' && item.entityType !== typeFilter.value) {
      return false;
    }
    if (regionFilter.value !== 'all' && item.region !== regionFilter.value) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      localeStore.t(item.titleKey),
      localeStore.t(item.therapyBasisKey),
      localeStore.t(item.targetAreaKey),
      localeStore.t(item.summaryKey),
      ...item.benefitKeys.map((k) => localeStore.t(k)),
      ...item.references.map((r) => `${r.title} ${r.authorsOrOrg}`),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
});

function resetFilters() {
  typeFilter.value = 'all';
  regionFilter.value = 'all';
  searchQuery.value = '';
}

function handleTopNavClick(item) {
  if (item.id === 'evidence') return;
  emit('navigate-legal', item.id);
}

function scrollToAnchor(anchorId) {
  const el = pageRef.value?.querySelector(`#${anchorId}`);
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function focusItemIfRequested(itemId) {
  if (!itemId) return;
  resetFilters();
  nextTick(() => {
    const el = pageRef.value?.querySelector(`#evidence-item-${itemId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
}

onMounted(() => {
  if (props.initialItemId) {
    focusItemIfRequested(props.initialItemId);
  }
});

onUnmounted(() => {
  if (copyResetTimer) clearTimeout(copyResetTimer);
});

watch(
  () => props.initialItemId,
  (nextId) => {
    if (nextId) {
      focusItemIfRequested(nextId);
    }
  }
);

async function copyDirectUrl() {
  const text = directUrl.value;
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    copiedUrl.value = true;
    if (copyResetTimer) clearTimeout(copyResetTimer);
    copyResetTimer = setTimeout(() => {
      copiedUrl.value = false;
    }, 2400);
  } catch {
    copiedUrl.value = false;
  }
}

function handlePrint() {
  if (typeof window !== 'undefined' && typeof window.print === 'function') {
    window.print();
  }
}
</script>

<template>
  <div
    ref="pageRef"
    data-testid="evidence-page"
    class="fixed inset-0 w-full h-full overflow-y-auto overflow-x-hidden bg-[var(--df-bg)] text-[var(--df-text)]"
  >
    <!-- 3-Zone Editorial Top Bar (Brand — Public Docs Links — Return CTA) -->
    <header
      class="sticky top-0 z-20 border-b border-[var(--df-border)] bg-[var(--df-bg)]/92 backdrop-blur-md print:static print:bg-transparent"
    >
      <div class="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
        <!-- Zone 1: Brand Wordmark Link -->
        <a
          href="/"
          data-testid="evidence-brand-home-link"
          class="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-[var(--df-text)] whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
          @click.prevent="emit('close')"
        >
          <BrandMark size-class="w-7 h-7" />
          <span>Physio Hack</span>
        </a>

        <!-- Zone 2: Public Pages Navigation (Desktop) -->
        <nav
          :aria-label="localeStore.t('legal.tabsAria')"
          class="hidden md:flex items-center gap-6 text-sm font-medium print:hidden"
        >
          <a
            v-for="item in topNavLinks"
            :key="item.id"
            :href="item.href"
            :data-testid="`evidence-nav-${item.id}`"
            :aria-current="item.active ? 'page' : undefined"
            :class="[
              'whitespace-nowrap shrink-0 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded',
              item.active
                ? 'text-[var(--df-accent)] font-semibold underline underline-offset-8 decoration-2'
                : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
            ]"
            @click.prevent="handleTopNavClick(item)"
          >
            {{ item.label }}
          </a>
        </nav>

        <!-- Zone 3: Single Primary Return CTA -->
        <div class="shrink-0 print:hidden">
          <Button
            variant="primary"
            size="sm"
            data-testid="evidence-back-btn"
            @click="emit('close')"
          >
            <ArrowLeft class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('legal.backToApp') }}</span>
          </Button>
        </div>
      </div>

      <!-- Mobile Sub-Nav -->
      <nav
        :aria-label="localeStore.t('legal.tabsAria')"
        class="flex md:hidden items-center gap-5 overflow-x-auto px-4 py-2.5 border-t border-[var(--df-border)]/70 text-xs font-medium print:hidden"
      >
        <a
          v-for="item in topNavLinks"
          :key="`mob-${item.id}`"
          :href="item.href"
          :aria-current="item.active ? 'page' : undefined"
          :class="[
            'whitespace-nowrap shrink-0 transition-colors',
            item.active
              ? 'text-[var(--df-accent)] font-semibold underline underline-offset-4'
              : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
          ]"
          @click.prevent="handleTopNavClick(item)"
        >
          {{ item.label }}
        </a>
      </nav>
    </header>

    <!-- Editorial Hero -->
    <section class="max-w-5xl mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-8 border-b border-[var(--df-border)]">
      <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--df-text-muted)] tabular-nums">
        <span class="inline-flex items-center gap-1.5 font-semibold text-[var(--df-accent)]">
          <BookOpen class="w-3.5 h-3.5 shrink-0" />
          <span>{{ localeStore.t('evidence.kicker') }}</span>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {{
            localeStore.t('evidence.page.metaSummary', {
              exercises: catalog.counts.exercises,
              games: catalog.counts.games,
              sources: catalog.counts.totalReferences,
            })
          }}
        </span>
      </div>

      <h1
        data-testid="evidence-page-title"
        class="mt-4 font-display text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.12] tracking-tight text-balance text-[var(--df-text)] max-w-3xl"
      >
        {{ localeStore.t('evidence.page.title') }}
      </h1>
      <p class="mt-3 text-base sm:text-lg leading-relaxed text-[var(--df-text-secondary)] max-w-2xl">
        {{ localeStore.t('evidence.page.subtitle') }}
      </p>
    </section>

    <!-- Asymmetric Two-Column Reading Canvas (8-col Main Library + 4-col Sticky Utility Rail) -->
    <div class="max-w-5xl mx-auto px-4 sm:px-8 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
      <!-- Primary Editorial Content Column -->
      <div class="lg:col-span-8 space-y-12 min-w-0">
        <!-- Interactive Library Filter Toolbar -->
        <section id="evidence-library" class="scroll-mt-24 space-y-6">
          <div class="space-y-3 pb-5 border-b border-[var(--df-border)] print:hidden">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <!-- Entity Type Segmented Filter -->
              <div
                role="tablist"
                :aria-label="localeStore.t('evidence.page.sectionLibrary')"
                class="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)]"
              >
                <button
                  type="button"
                  role="tab"
                  data-testid="evidence-filter-all"
                  :aria-selected="typeFilter === 'all'"
                  :class="[
                    'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                    typeFilter === 'all'
                      ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] font-semibold'
                      : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
                  ]"
                  @click="typeFilter = 'all'"
                >
                  {{ localeStore.t('evidence.page.filterAll', { count: catalog.counts.totalItems }) }}
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="evidence-filter-exercise"
                  :aria-selected="typeFilter === 'exercise'"
                  :class="[
                    'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                    typeFilter === 'exercise'
                      ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] font-semibold'
                      : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
                  ]"
                  @click="typeFilter = 'exercise'"
                >
                  {{ localeStore.t('evidence.page.filterExercises', { count: catalog.counts.exercises }) }}
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="evidence-filter-game"
                  :aria-selected="typeFilter === 'game'"
                  :class="[
                    'px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                    typeFilter === 'game'
                      ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] font-semibold'
                      : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
                  ]"
                  @click="typeFilter = 'game'"
                >
                  {{ localeStore.t('evidence.page.filterGames', { count: catalog.counts.games }) }}
                </button>
              </div>

              <span class="text-xs text-[var(--df-text-muted)] tabular-nums">
                {{
                  localeStore.t('evidence.page.showingCount', {
                    shown: filteredItems.length,
                    total: catalog.counts.totalItems,
                  })
                }}
              </span>
            </div>

            <!-- Body Region Filter Buttons + Instant Search -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-3">
              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  v-for="regId in EVIDENCE_REGION_IDS"
                  :key="regId"
                  type="button"
                  :data-testid="`evidence-region-${regId}`"
                  :aria-pressed="regionFilter === regId"
                  :class="[
                    'px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                    regionFilter === regId
                      ? 'bg-[var(--df-surface)] border-[var(--df-accent)] text-[var(--df-accent)] font-semibold'
                      : 'bg-transparent border-[var(--df-border)] text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:bg-[var(--df-surface)]',
                  ]"
                  @click="regionFilter = regId"
                >
                  {{ localeStore.t(REGION_LABEL_KEYS[regId]) }}
                </button>
              </div>

              <div class="relative sm:ml-auto sm:w-60 shrink-0">
                <Search class="w-3.5 h-3.5 text-[var(--df-text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  v-model="searchQuery"
                  type="search"
                  data-testid="evidence-search-input"
                  :placeholder="localeStore.t('evidence.page.searchPlaceholder')"
                  class="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs bg-[var(--df-surface)] border border-[var(--df-border)] text-[var(--df-text)] placeholder:text-[var(--df-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
                />
                <button
                  v-if="searchQuery"
                  type="button"
                  :aria-label="localeStore.t('evidence.page.clearFilters')"
                  class="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--df-text-muted)] hover:text-[var(--df-text)] cursor-pointer"
                  @click="searchQuery = ''"
                >
                  <X class="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <!-- Empty Filter State -->
          <div
            v-if="filteredItems.length === 0"
            data-testid="evidence-empty-state"
            class="py-10 text-center space-y-3 border-b border-[var(--df-border)]"
          >
            <p class="text-sm text-[var(--df-text-secondary)] max-w-md mx-auto">
              {{ localeStore.t('evidence.page.emptyState') }}
            </p>
            <Button variant="outline" size="sm" @click="resetFilters">
              {{ localeStore.t('evidence.page.clearFilters') }}
            </Button>
          </div>

          <!-- Editorial Movement Entries -->
          <div v-else class="divide-y divide-[var(--df-border)]/80">
            <article
              v-for="item in filteredItems"
              :id="`evidence-item-${item.id}`"
              :key="item.id"
              :data-testid="`evidence-entry-${item.id}`"
              :class="[
                'scroll-mt-24 py-8 first:pt-0 space-y-4 transition-colors',
                initialItemId === item.id ? 'bg-[var(--df-accent)]/[0.04] -mx-4 px-4 rounded-xl' : '',
              ]"
            >
              <!-- Entry Kicker + Title -->
              <div class="space-y-1">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--df-text-muted)]">
                  <span class="font-medium text-[var(--df-accent)]">
                    {{
                      item.entityType === 'game'
                        ? localeStore.t('evidence.typeGame')
                        : localeStore.t('evidence.typeExercise')
                    }}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{{ localeStore.t(REGION_LABEL_KEYS[item.region]) }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="text-[var(--df-text-secondary)]">{{ localeStore.t(item.targetAreaKey) }}</span>
                </div>
                <h2 class="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--df-text)]">
                  {{ localeStore.t(item.titleKey) }}
                </h2>
              </div>

              <!-- Physiotherapy Basis & Rationale -->
              <div class="space-y-1.5 max-w-prose">
                <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--df-text)]">
                  <Stethoscope class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
                  <span>{{ localeStore.t(item.therapyBasisKey) }}</span>
                </div>
                <p class="text-[15px] leading-[1.72] text-[var(--df-text-secondary)]">
                  {{ localeStore.t(item.summaryKey) }}
                </p>
              </div>

              <!-- 3 Scannable Health Benefits -->
              <ul class="space-y-1.5 max-w-prose">
                <li
                  v-for="bKey in item.benefitKeys"
                  :key="bKey"
                  class="flex items-start gap-2.5 text-sm text-[var(--df-text-secondary)] leading-relaxed"
                >
                  <CheckCircle2 class="w-4 h-4 text-[var(--df-accent)] shrink-0 mt-0.5" />
                  <span>{{ localeStore.t(bKey) }}</span>
                </li>
              </ul>

              <!-- Pain-Stop Safety Guidance (Subtle All-Around Border, Explicit Label + Icon) -->
              <div class="rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-500/30 px-4 py-3 space-y-1 max-w-prose">
                <div class="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
                  <ShieldAlert class="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span>{{ localeStore.t('evidence.safetyHeading') }}</span>
                </div>
                <p class="text-xs text-amber-950/90 dark:text-amber-100/90 leading-relaxed">
                  {{ localeStore.t(item.safetyKey) }}
                </p>
              </div>

              <!-- Inline Supporting Citations -->
              <div class="pt-1 space-y-1.5">
                <div class="text-xs font-semibold text-[var(--df-text)]">
                  {{ localeStore.t('evidence.referencesHeading') }}
                </div>
                <ul class="space-y-1">
                  <li v-for="refItem in item.references" :key="`${item.id}-${refItem.id}`">
                    <a
                      :href="refItem.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="group inline-flex items-baseline gap-1.5 text-xs text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] transition-colors"
                    >
                      <span class="font-medium text-[var(--df-text)] group-hover:text-[var(--df-accent)] underline-offset-4 group-hover:underline">
                        {{ refItem.title }}
                      </span>
                      <span class="text-[var(--df-text-muted)] tabular-nums">
                        — {{ refItem.authorsOrOrg }}<template v-if="refItem.year"> ({{ refItem.year }})</template>
                      </span>
                      <ExternalLink class="w-3 h-3 shrink-0 self-center text-[var(--df-text-muted)] group-hover:text-[var(--df-accent)]" aria-hidden="true" />
                    </a>
                  </li>
                </ul>
              </div>
            </article>
          </div>
        </section>

        <!-- Complete Verified Reference Directory -->
        <section
          id="evidence-references"
          data-testid="evidence-references-directory"
          class="scroll-mt-24 pt-10 border-t border-[var(--df-border)] space-y-8"
        >
          <div class="space-y-1">
            <h2 class="font-display text-2xl font-bold tracking-tight text-[var(--df-text)]">
              {{ localeStore.t('evidence.page.sectionReferences') }}
            </h2>
            <p class="text-xs text-[var(--df-text-muted)]">
              {{ localeStore.t('evidence.opensNewTab') }}
            </p>
          </div>

          <!-- Group 1: Peer-Reviewed PubMed Studies -->
          <div class="space-y-3">
            <h3 class="text-sm font-semibold text-[var(--df-text)] tabular-nums">
              {{ localeStore.t('evidence.page.pubmedHeading', { count: catalog.counts.pubmed }) }}
            </h3>
            <ul class="divide-y divide-[var(--df-border)]/75">
              <li
                v-for="refItem in catalog.pubmedReferences"
                :key="refItem.id"
                class="py-3 first:pt-1"
              >
                <a
                  :href="refItem.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  :data-testid="`evidence-dir-link-${refItem.id}`"
                  class="group flex items-start justify-between gap-3 rounded-lg -mx-2 px-2 py-1 hover:bg-[var(--df-surface)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                >
                  <div class="min-w-0 space-y-0.5">
                    <div class="text-sm font-medium text-[var(--df-text)] group-hover:text-[var(--df-accent)] transition-colors leading-snug">
                      {{ refItem.title }}
                    </div>
                    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--df-text-muted)] tabular-nums">
                      <span class="font-medium text-[var(--df-text-secondary)]">{{ refItem.authorsOrOrg }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ localeStore.t(refItem.evidenceLabelKey) }}</span>
                      <template v-if="refItem.year">
                        <span aria-hidden="true">·</span>
                        <span>{{ refItem.year }}</span>
                      </template>
                    </div>
                  </div>
                  <ExternalLink class="w-3.5 h-3.5 text-[var(--df-text-muted)] group-hover:text-[var(--df-accent)] shrink-0 mt-1" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <!-- Group 2: Official Clinical & Ergonomic Guidelines -->
          <div class="space-y-3">
            <h3 class="text-sm font-semibold text-[var(--df-text)] tabular-nums">
              {{ localeStore.t('evidence.page.guidesHeading', { count: catalog.counts.guides }) }}
            </h3>
            <ul class="divide-y divide-[var(--df-border)]/75">
              <li
                v-for="refItem in catalog.guideReferences"
                :key="refItem.id"
                class="py-3 first:pt-1"
              >
                <a
                  :href="refItem.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  :data-testid="`evidence-dir-link-${refItem.id}`"
                  class="group flex items-start justify-between gap-3 rounded-lg -mx-2 px-2 py-1 hover:bg-[var(--df-surface)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                >
                  <div class="min-w-0 space-y-0.5">
                    <div class="text-sm font-medium text-[var(--df-text)] group-hover:text-[var(--df-accent)] transition-colors leading-snug">
                      {{ refItem.title }}
                    </div>
                    <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--df-text-muted)]">
                      <span class="font-medium text-[var(--df-text-secondary)]">{{ refItem.authorsOrOrg }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ localeStore.t(refItem.evidenceLabelKey) }}</span>
                    </div>
                  </div>
                  <ExternalLink class="w-3.5 h-3.5 text-[var(--df-text-muted)] group-hover:text-[var(--df-accent)] shrink-0 mt-1" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>
        </section>

        <!-- Methodology & General Wellness Scope -->
        <section
          id="evidence-scope"
          class="scroll-mt-24 pt-8 border-t border-[var(--df-border)] space-y-4 max-w-prose"
        >
          <h2 class="font-display text-lg font-semibold text-[var(--df-text)]">
            {{ localeStore.t('evidence.page.methodologyHeading') }}
          </h2>
          <p class="text-sm leading-[1.75] text-[var(--df-text-secondary)]">
            {{ localeStore.t('evidence.page.methodologyBody') }}
          </p>
          <div class="pt-2 flex items-start gap-2 text-xs text-[var(--df-text-muted)] leading-relaxed">
            <Info class="w-4 h-4 shrink-0 mt-0.5" />
            <p>{{ localeStore.t('evidence.wellnessDisclaimer') }}</p>
          </div>
        </section>
      </div>

      <!-- Sticky Right Utility & Navigation Rail -->
      <aside class="lg:col-span-4 lg:sticky lg:top-24 space-y-6 print:hidden">
        <!-- On This Page Index -->
        <div class="space-y-2.5">
          <h2 class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('legal.onThisPage') }}
          </h2>
          <ol class="space-y-1.5 text-sm">
            <li>
              <a
                href="#evidence-library"
                class="block py-1 text-[13px] text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] transition-colors"
                @click.prevent="scrollToAnchor('evidence-library')"
              >
                01. {{ localeStore.t('evidence.page.sectionLibrary') }}
              </a>
            </li>
            <li>
              <a
                href="#evidence-references"
                class="block py-1 text-[13px] text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] transition-colors"
                @click.prevent="scrollToAnchor('evidence-references')"
              >
                02. {{ localeStore.t('evidence.page.sectionReferences') }}
              </a>
            </li>
            <li>
              <a
                href="#evidence-scope"
                class="block py-1 text-[13px] text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] transition-colors"
                @click.prevent="scrollToAnchor('evidence-scope')"
              >
                03. {{ localeStore.t('evidence.page.sectionScope') }}
              </a>
            </li>
          </ol>
        </div>

        <!-- Shareable Direct URL Card (Single Elevation) -->
        <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-4 space-y-3">
          <div class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('evidence.page.shareUrlLabel') }}
          </div>
          <div
            data-testid="evidence-direct-url"
            class="font-mono-tabular text-xs text-[var(--df-text-secondary)] break-all select-all"
          >
            {{ directUrl }}
          </div>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              data-testid="evidence-copy-url-btn"
              @click="copyDirectUrl"
            >
              <Check v-if="copiedUrl" class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <Copy v-else class="w-3.5 h-3.5" />
              <span>{{ copiedUrl ? localeStore.t('legal.urlCopied') : localeStore.t('legal.copyUrl') }}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-testid="evidence-print-btn"
              @click="handlePrint"
            >
              <Printer class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('legal.printDoc') }}</span>
            </Button>
          </div>
        </div>

        <button
          v-if="hasActiveFilters"
          type="button"
          class="text-xs font-medium text-[var(--df-accent)] hover:underline underline-offset-4 cursor-pointer"
          @click="resetFilters"
        >
          {{ localeStore.t('evidence.page.clearFilters') }}
        </button>

        <!-- Language & Theme Controls -->
        <div class="pt-4 border-t border-[var(--df-border)] flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            :aria-label="localeStore.t('common.language')"
            class="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--df-surface)] border border-[var(--df-border)]"
          >
            <button
              v-for="lang in SUPPORTED_LOCALES"
              :key="lang.code"
              type="button"
              :aria-pressed="localeStore.locale === lang.code"
              :class="[
                'px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
                localeStore.locale === lang.code
                  ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)]'
                  : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
              ]"
              @click="localeStore.setLocale(lang.code)"
            >
              {{ lang.nativeName }}
            </button>
          </div>

          <button
            type="button"
            :aria-label="localeStore.t('theme.toggleAria')"
            :aria-pressed="themeStore.isDark"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] text-xs font-medium text-[var(--df-text-secondary)] hover:text-[var(--df-text)] whitespace-nowrap cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
            @click="themeStore.toggleMode()"
          >
            <Sun v-if="themeStore.isDark" class="w-3.5 h-3.5 text-amber-400" />
            <Moon v-else class="w-3.5 h-3.5 text-slate-600" />
            <span>{{ themeStore.isDark ? localeStore.t('theme.light') : localeStore.t('theme.dark') }}</span>
          </button>
        </div>
      </aside>
    </div>

    <!-- Clean Editorial Footer -->
    <footer class="max-w-5xl mx-auto px-4 sm:px-8 py-8 border-t border-[var(--df-border)] flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--df-text-muted)]">
      <span>{{ localeStore.t('legal.brandFooter') }}</span>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 print:hidden">
        <a
          v-for="item in topNavLinks"
          :key="`footer-${item.id}`"
          :href="item.href"
          :class="[
            'hover:text-[var(--df-text)] hover:underline underline-offset-4',
            item.active ? 'text-[var(--df-accent)] font-medium' : '',
          ]"
          @click.prevent="handleTopNavClick(item)"
        >
          {{ item.label }}
        </a>
        <span aria-hidden="true">·</span>
        <a
          href="/"
          class="text-[var(--df-text-secondary)] hover:text-[var(--df-text)] hover:underline underline-offset-4"
          @click.prevent="emit('close')"
        >
          {{ localeStore.t('legal.backToApp') }}
        </a>
      </div>
    </footer>
  </div>
</template>
