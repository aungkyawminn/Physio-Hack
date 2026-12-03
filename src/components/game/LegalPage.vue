<script setup>
import { computed, ref, watch } from 'vue';
import {
  ArrowLeft,
  Check,
  Copy,
  Mail,
  Moon,
  Printer,
  Sun,
} from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import BrandMark from '../ui/BrandMark.vue';
import { useLocaleStore } from '../../stores/localeStore.js';
import { useThemeStore } from '../../stores/themeStore.js';
import { SUPPORTED_LOCALES } from '../../services/i18n.js';
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_CONTACT_EMAIL,
  getLegalDocument,
  sanitizeLegalTab,
} from '../../services/legalContent.js';

const props = defineProps({
  activePage: {
    type: String,
    default: 'privacy',
  },
});

const emit = defineEmits(['close', 'navigate', 'open-evidence-page']);

const localeStore = useLocaleStore();
const themeStore = useThemeStore();

const pageRef = ref(null);
const copiedUrl = ref(false);
let copyResetTimer = null;

const currentTab = computed(() => sanitizeLegalTab(props.activePage));
const activeDoc = computed(() => getLegalDocument(currentTab.value, localeStore.locale));

const navLinks = computed(() => [
  { id: 'evidence', href: '/evidence', label: localeStore.t('evidence.navLabel') },
  { id: 'privacy', href: '/privacy', label: localeStore.t('legal.privacyTab') },
  { id: 'terms', href: '/terms', label: localeStore.t('legal.termsTab') },
  { id: 'disclaimer', href: '/disclaimer', label: localeStore.t('legal.disclaimerTab') },
]);

const directUrl = computed(() => {
  const path = `/${currentTab.value}`;
  if (typeof window === 'undefined' || !window.location?.origin) {
    return path;
  }
  return `${window.location.origin.replace(/\/+$/, '')}${path}`;
});

watch(currentTab, () => {
  copiedUrl.value = false;
  if (pageRef.value) {
    pageRef.value.scrollTo({ top: 0, behavior: 'auto' });
  }
});

function navigateToPage(tabId) {
  if (tabId === 'evidence') {
    emit('open-evidence-page');
    return;
  }
  const safe = sanitizeLegalTab(tabId);
  if (safe === currentTab.value) return;
  emit('navigate', safe);
}

function scrollToSection(index) {
  const el = pageRef.value?.querySelector(`#legal-section-${index + 1}`);
  if (el && typeof el.scrollIntoView === 'function') {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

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
    data-testid="legal-page"
    :data-legal-page="currentTab"
    class="fixed inset-0 w-full h-full overflow-y-auto overflow-x-hidden bg-[var(--df-bg)] text-[var(--df-text)]"
  >
    <!-- 3-Zone Editorial Top Bar (Brand — Legal Page Links — Return CTA) -->
    <header
      class="sticky top-0 z-20 border-b border-[var(--df-border)] bg-[var(--df-bg)]/92 backdrop-blur-md print:static print:bg-transparent"
    >
      <div class="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-6">
        <!-- Zone 1: Brand Wordmark Link -->
        <a
          href="/"
          data-testid="legal-brand-home-link"
          class="inline-flex items-center gap-2.5 font-display text-base sm:text-lg font-bold tracking-tight text-[var(--df-text)] whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded"
          @click.prevent="emit('close')"
        >
          <BrandMark size-class="w-7 h-7" />
          <span>Physio Hack</span>
        </a>

        <!-- Zone 2: Direct Legal Page Navigation (Desktop) -->
        <nav
          :aria-label="localeStore.t('legal.tabsAria')"
          class="hidden md:flex items-center gap-6 text-sm font-medium print:hidden"
        >
          <a
            v-for="item in navLinks"
            :key="item.id"
            :href="item.href"
            :data-testid="`legal-nav-${item.id}`"
            :aria-current="currentTab === item.id ? 'page' : undefined"
            :class="[
              'whitespace-nowrap shrink-0 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)] rounded',
              currentTab === item.id
                ? 'text-[var(--df-accent)] font-semibold underline underline-offset-8 decoration-2'
                : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
            ]"
            @click.prevent="navigateToPage(item.id)"
          >
            {{ item.label }}
          </a>
        </nav>

        <!-- Zone 3: Single Primary Return CTA -->
        <div class="shrink-0 print:hidden">
          <Button
            variant="primary"
            size="sm"
            data-testid="legal-back-btn"
            @click="emit('close')"
          >
            <ArrowLeft class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('legal.backToApp') }}</span>
          </Button>
        </div>
      </div>

      <!-- Mobile Legal Page Navigation -->
      <nav
        :aria-label="localeStore.t('legal.tabsAria')"
        class="flex md:hidden items-center gap-5 overflow-x-auto px-4 py-2.5 border-t border-[var(--df-border)]/70 text-xs font-medium print:hidden"
      >
        <a
          v-for="item in navLinks"
          :key="item.id"
          :href="item.href"
          :aria-current="currentTab === item.id ? 'page' : undefined"
          :class="[
            'whitespace-nowrap shrink-0 transition-colors',
            currentTab === item.id
              ? 'text-[var(--df-accent)] font-semibold underline underline-offset-4'
              : 'text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
          ]"
          @click.prevent="navigateToPage(item.id)"
        >
          {{ item.label }}
        </a>
      </nav>
    </header>

    <!-- Editorial Document Hero -->
    <section class="max-w-5xl mx-auto px-4 sm:px-8 pt-10 sm:pt-14 pb-8 border-b border-[var(--df-border)]">
      <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--df-text-muted)]">
        <span>Physio Hack</span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums">{{ localeStore.t('legal.effectiveDate', { date: LEGAL_EFFECTIVE_DATE }) }}</span>
        <span aria-hidden="true">·</span>
        <a
          :href="`mailto:${LEGAL_CONTACT_EMAIL}`"
          class="text-[var(--df-accent)] hover:underline underline-offset-4"
        >
          {{ LEGAL_CONTACT_EMAIL }}
        </a>
      </div>

      <h1
        data-testid="legal-page-title"
        class="mt-4 font-display text-[clamp(2rem,3.6vw,3rem)] font-bold leading-[1.12] tracking-tight text-balance text-[var(--df-text)] max-w-3xl"
      >
        {{ activeDoc.title }}
      </h1>
      <p class="mt-3 text-base sm:text-lg leading-relaxed text-[var(--df-text-secondary)] max-w-2xl">
        {{ activeDoc.subtitle }}
      </p>
    </section>

    <!-- Asymmetric Two-Column Reading Canvas (Main Prose 8 cols + Sticky Utility Rail 4 cols) -->
    <div class="max-w-5xl mx-auto px-4 sm:px-8 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
      <!-- Primary Editorial Reading Column -->
      <article class="lg:col-span-8 max-w-prose space-y-8">
        <section
          v-for="(section, idx) in activeDoc.sections"
          :id="`legal-section-${idx + 1}`"
          :key="`${currentTab}-${idx}`"
          class="scroll-mt-24 pb-8 border-b border-[var(--df-border)]/75 last:border-b-0 last:pb-0 space-y-2.5"
        >
          <h2 class="font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--df-text)]">
            {{ section.heading }}
          </h2>
          <p class="text-[15px] sm:text-base leading-[1.78] text-[var(--df-text-secondary)]">
            {{ section.body }}
          </p>
        </section>

        <!-- Direct Contact & Data Request Block -->
        <section class="pt-6 border-t border-[var(--df-border)] space-y-2">
          <h2 class="font-display text-base font-semibold text-[var(--df-text)]">
            {{ localeStore.t('legal.contactHeading') }}
          </h2>
          <p class="text-sm leading-relaxed text-[var(--df-text-secondary)]">
            {{ localeStore.t('legal.contactDesc') }}
          </p>
          <div class="pt-1">
            <a
              :href="`mailto:${LEGAL_CONTACT_EMAIL}`"
              class="inline-flex items-center gap-2 text-sm font-semibold text-[var(--df-accent)] hover:underline underline-offset-4"
            >
              <Mail class="w-4 h-4 shrink-0" />
              <span>{{ LEGAL_CONTACT_EMAIL }}</span>
            </a>
          </div>
        </section>
      </article>

      <!-- Right Sticky Table of Contents & Direct URL Verification Rail -->
      <aside class="lg:col-span-4 lg:sticky lg:top-24 space-y-6 print:hidden">
        <!-- Section Index -->
        <div class="space-y-2.5">
          <h2 class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('legal.onThisPage') }}
          </h2>
          <ol class="space-y-1.5 text-sm">
            <li v-for="(section, idx) in activeDoc.sections" :key="`toc-${idx}`">
              <a
                :href="`#legal-section-${idx + 1}`"
                class="block py-1 text-[13px] leading-snug text-[var(--df-text-secondary)] hover:text-[var(--df-accent)] transition-colors"
                @click.prevent="scrollToSection(idx)"
              >
                {{ section.heading }}
              </a>
            </li>
          </ol>
        </div>

        <!-- Direct Verification URL Card -->
        <div class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface)] p-4 space-y-3">
          <div class="text-xs font-semibold text-[var(--df-text)]">
            {{ localeStore.t('legal.directUrlLabel') }}
          </div>
          <div
            data-testid="legal-direct-url"
            class="font-mono-tabular text-xs text-[var(--df-text-secondary)] break-all select-all"
          >
            {{ directUrl }}
          </div>
          <div class="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="outline"
              size="sm"
              data-testid="legal-copy-url-btn"
              @click="copyDirectUrl"
            >
              <Check v-if="copiedUrl" class="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <Copy v-else class="w-3.5 h-3.5" />
              <span>{{ copiedUrl ? localeStore.t('legal.urlCopied') : localeStore.t('legal.copyUrl') }}</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              data-testid="legal-print-btn"
              @click="handlePrint"
            >
              <Printer class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('legal.printDoc') }}</span>
            </Button>
          </div>
        </div>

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
          v-for="item in navLinks"
          :key="`footer-${item.id}`"
          :href="item.href"
          :class="[
            'hover:text-[var(--df-text)] hover:underline underline-offset-4',
            currentTab === item.id ? 'text-[var(--df-accent)] font-medium' : '',
          ]"
          @click.prevent="navigateToPage(item.id)"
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
