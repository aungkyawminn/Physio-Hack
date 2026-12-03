<script setup>
import { computed, ref, watch } from 'vue';
import { BellRing, CheckCircle2, AlertCircle, Pencil, ShieldCheck, Mail } from 'lucide-vue-next';
import Button from '../ui/Button.vue';
import { useShopStore } from '../../stores/shopStore.js';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import { WAITLIST_FEATURE_OPTIONS } from '../../services/waitlist.js';

const props = defineProps({
  sourceSurface: {
    type: String,
    default: 'plans',
  },
  defaultBilling: {
    type: String,
    default: 'annual',
  },
});

const shopStore = useShopStore();
const userStore = useUserStore();
const localeStore = useLocaleStore();

const billingPref = ref(props.defaultBilling || 'annual');
const selectedFeatures = ref(['posture_guardian', 'clinical_reports']);
const note = ref('');
const editingExisting = ref(false);

const hasSubmittedLead = computed(() => Boolean(shopStore.waitlistLead));

const billingOptions = computed(() => [
  { id: 'annual', label: localeStore.t('waitlist.billingAnnual') },
  { id: 'monthly', label: localeStore.t('waitlist.billingMonthly') },
  { id: 'undecided', label: localeStore.t('waitlist.billingUndecided') },
]);

const featureOptions = computed(() =>
  WAITLIST_FEATURE_OPTIONS.map((id) => ({
    id,
    label: localeStore.t(`waitlist.feature.${id}`),
  }))
);

function hydrateFromLead(lead) {
  if (!lead) return;
  billingPref.value = lead.billingPreference || 'annual';
  selectedFeatures.value = Array.isArray(lead.featureInterests) ? [...lead.featureInterests] : [];
  note.value = lead.note || '';
}

watch(
  () => shopStore.waitlistLead,
  (lead) => {
    if (lead) {
      hydrateFromLead(lead);
    }
  },
  { immediate: true }
);

watch(
  () => props.defaultBilling,
  (next) => {
    if (!hasSubmittedLead.value && (next === 'annual' || next === 'monthly')) {
      billingPref.value = next;
    }
  }
);

function toggleFeature(id) {
  if (selectedFeatures.value.includes(id)) {
    selectedFeatures.value = selectedFeatures.value.filter((item) => item !== id);
  } else {
    selectedFeatures.value = [...selectedFeatures.value, id];
  }
}

async function handleSubmit() {
  const res = await shopStore.submitWaitlistLead({
    billingPreference: billingPref.value,
    featureInterests: selectedFeatures.value,
    sourceSurface: props.sourceSurface || 'plans',
    note: note.value,
  });
  if (res.ok) {
    editingExisting.value = false;
  }
}

function startEditing() {
  hydrateFromLead(shopStore.waitlistLead);
  editingExisting.value = true;
}

const savedBillingLabel = computed(() => {
  const pref = shopStore.waitlistLead?.billingPreference || 'annual';
  if (pref === 'monthly') return localeStore.t('waitlist.billingMonthly');
  if (pref === 'undecided') return localeStore.t('waitlist.billingUndecided');
  return localeStore.t('waitlist.billingAnnual');
});
</script>

<template>
  <section
    data-testid="pro-waitlist-card"
    class="rounded-2xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-4 sm:p-5 space-y-4"
    aria-labelledby="pro-waitlist-heading"
  >
    <!-- Already On Waitlist Confirmed State -->
    <template v-if="hasSubmittedLead && !editingExisting">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex items-start gap-3 min-w-0">
          <div class="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
            <CheckCircle2 class="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div class="min-w-0">
            <h3
              id="pro-waitlist-heading"
              class="font-display text-sm sm:text-base font-semibold text-[var(--df-text)]"
            >
              {{ localeStore.t('waitlist.confirmedTitle') }}
            </h3>
            <p class="mt-0.5 text-xs text-[var(--df-text-secondary)] leading-relaxed">
              {{ localeStore.t('waitlist.confirmedSubtitle', { email: shopStore.waitlistLead.email }) }}
            </p>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          data-testid="waitlist-edit-btn"
          @click="startEditing"
        >
          <Pencil class="w-3.5 h-3.5" />
          <span>{{ localeStore.t('waitlist.editPrefsBtn') }}</span>
        </Button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-[var(--df-border)] text-xs">
        <div>
          <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('waitlist.savedPlanLabel') }}</div>
          <div class="mt-0.5 font-medium text-[var(--df-text)] font-mono-tabular">
            {{ savedBillingLabel }}
          </div>
        </div>
        <div>
          <div class="text-[11px] text-[var(--df-text-muted)]">{{ localeStore.t('waitlist.savedFeaturesLabel') }}</div>
          <div class="mt-0.5 font-medium text-[var(--df-text)]">
            <template v-if="shopStore.waitlistLead.featureInterests?.length">
              {{
                shopStore.waitlistLead.featureInterests
                  .map((id) => localeStore.t(`waitlist.feature.${id}`))
                  .join(' · ')
              }}
            </template>
            <template v-else>
              {{ localeStore.t('waitlist.noFeaturesSelected') }}
            </template>
          </div>
        </div>
      </div>
    </template>

    <!-- Waitlist Interest Form (Create or Edit) -->
    <template v-else>
      <div class="flex items-start gap-3">
        <div class="h-10 w-10 rounded-xl bg-[var(--df-surface)] border border-[var(--df-border)] flex items-center justify-center shrink-0">
          <BellRing class="w-5 h-5 text-[var(--df-accent)]" />
        </div>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h3
              id="pro-waitlist-heading"
              class="font-display text-sm sm:text-base font-semibold text-[var(--df-text)]"
            >
              {{ localeStore.t('waitlist.title') }}
            </h3>
            <span class="text-[11px] font-semibold text-[var(--df-accent)]">
              · {{ localeStore.t('waitlist.comingSoonTag') }}
            </span>
          </div>
          <p class="mt-1 text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('waitlist.subtitle') }}
          </p>
        </div>
      </div>

      <!-- Preferred Billing Cycle -->
      <div class="space-y-1.5">
        <label class="block text-xs font-medium text-[var(--df-text)]">
          {{ localeStore.t('waitlist.billingLabel') }}
        </label>
        <div
          role="group"
          :aria-label="localeStore.t('waitlist.billingLabel')"
          class="grid grid-cols-1 sm:grid-cols-3 gap-2"
        >
          <button
            v-for="opt in billingOptions"
            :key="opt.id"
            type="button"
            :data-testid="`waitlist-billing-${opt.id}`"
            :aria-pressed="billingPref === opt.id"
            :class="[
              'px-3 py-2 rounded-lg text-xs font-medium border text-left transition-colors cursor-pointer tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              billingPref === opt.id
                ? 'bg-[var(--df-surface)] border-[var(--df-accent)] text-[var(--df-text)] font-semibold'
                : 'bg-transparent border-[var(--df-border)] text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
            ]"
            @click="billingPref = opt.id"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Feature Interests -->
      <div class="space-y-1.5">
        <div class="text-xs font-medium text-[var(--df-text)]">
          {{ localeStore.t('waitlist.featuresLabel') }}
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            v-for="feat in featureOptions"
            :key="feat.id"
            type="button"
            :data-testid="`waitlist-feature-${feat.id}`"
            :aria-pressed="selectedFeatures.includes(feat.id)"
            :class="[
              'px-3 py-2 rounded-lg text-xs border text-left flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]',
              selectedFeatures.includes(feat.id)
                ? 'bg-[var(--df-surface)] border-[var(--df-accent)] text-[var(--df-text)] font-medium'
                : 'bg-transparent border-[var(--df-border)] text-[var(--df-text-secondary)] hover:text-[var(--df-text)]',
            ]"
            @click="toggleFeature(feat.id)"
          >
            <span
              :class="[
                'h-4 w-4 rounded border flex items-center justify-center shrink-0 text-[10px]',
                selectedFeatures.includes(feat.id)
                  ? 'bg-[var(--df-accent)] border-[var(--df-accent)] text-[var(--df-accent-fg)]'
                  : 'border-[var(--df-border)] bg-[var(--df-surface)]',
              ]"
              aria-hidden="true"
            >
              <span v-if="selectedFeatures.includes(feat.id)">✓</span>
            </span>
            <span class="truncate">{{ feat.label }}</span>
          </button>
        </div>
      </div>

      <!-- Optional Note -->
      <div class="space-y-1.5">
        <label for="waitlist-note-input" class="block text-xs font-medium text-[var(--df-text)]">
          {{ localeStore.t('waitlist.noteLabel') }}
        </label>
        <input
          id="waitlist-note-input"
          v-model="note"
          type="text"
          maxlength="240"
          data-testid="waitlist-note-input"
          :placeholder="localeStore.t('waitlist.notePlaceholder')"
          class="w-full h-9 px-3 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface)] text-xs sm:text-sm text-[var(--df-text)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)]"
        />
      </div>

      <!-- Inline Error -->
      <div
        v-if="shopStore.waitlistError"
        role="alert"
        class="rounded-lg border border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2"
      >
        <AlertCircle class="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-300" />
        <span>{{ shopStore.waitlistError }}</span>
      </div>

      <!-- Action Footer -->
      <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div class="flex items-center gap-1.5 text-[11px] text-[var(--df-text-muted)] min-w-0">
          <Mail v-if="userStore.isAuthenticated" class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <ShieldCheck v-else class="w-3.5 h-3.5 text-[var(--df-accent)] shrink-0" />
          <span class="truncate">
            {{
              userStore.isAuthenticated
                ? localeStore.t('waitlist.signedInEmailHint', { email: userStore.email })
                : localeStore.t('waitlist.guestEmailHint')
            }}
          </span>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <Button
            v-if="editingExisting"
            variant="ghost"
            size="sm"
            :disabled="shopStore.waitlistSaving"
            @click="editingExisting = false"
          >
            <span>{{ localeStore.t('common.cancel') }}</span>
          </Button>
          <Button
            variant="primary"
            size="sm"
            data-testid="waitlist-submit-btn"
            :disabled="shopStore.waitlistSaving"
            @click="handleSubmit"
          >
            <BellRing class="w-3.5 h-3.5" />
            <span>
              {{
                shopStore.waitlistSaving
                  ? localeStore.t('waitlist.submittingBtn')
                  : editingExisting
                    ? localeStore.t('waitlist.updateBtn')
                    : userStore.isAuthenticated
                      ? localeStore.t('waitlist.submitBtn')
                      : localeStore.t('waitlist.googleSubmitBtn')
              }}
            </span>
          </Button>
        </div>
      </div>
    </template>
  </section>
</template>
