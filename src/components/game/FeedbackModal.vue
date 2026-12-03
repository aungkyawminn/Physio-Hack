<script setup>
import { computed, ref, watch } from 'vue';
import {
  Star,
  Send,
  CheckCircle2,
  LogIn,
  BookmarkCheck,
  MessageSquareHeart,
  Clock,
  AlertCircle,
} from 'lucide-vue-next';
import Dialog from '../ui/Dialog.vue';
import Button from '../ui/Button.vue';
import { useUserStore } from '../../stores/userStore.js';
import { useLocaleStore } from '../../stores/localeStore.js';
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_AREAS,
  FEEDBACK_MESSAGE_MIN,
  FEEDBACK_MESSAGE_MAX,
  deriveFeedbackAccountTier,
  loadLocalFeedbackDraft,
  saveLocalFeedbackDraft,
  clearLocalFeedbackDraft,
} from '../../services/feedback.js';
import { submitUserFeedback, fetchOwnUserFeedback } from '../../services/firebase.js';

const props = defineProps({
  open: {
    type: Boolean,
    default: false,
  },
  initialSource: {
    type: String,
    default: 'header',
  },
  initialArea: {
    type: String,
    default: 'general',
  },
});

const emit = defineEmits(['close']);

const userStore = useUserStore();
const localeStore = useLocaleStore();

const activeTab = ref('compose'); // 'compose' | 'mine'
const rating = ref(5);
const hoverRating = ref(0);
const category = ref('praise');
const area = ref('general');
const message = ref('');

const submitting = ref(false);
const submittedSuccess = ref(false);
const draftSavedNotice = ref(false);
const draftRestoredNotice = ref(false);
const errorMessage = ref('');

const mySubmissions = ref([]);
const loadingMine = ref(false);

const effectiveDisplayRating = computed(() => hoverRating.value || rating.value);
const trimmedLength = computed(() => message.value.trim().length);
const canSubmitMessage = computed(() => trimmedLength.value >= FEEDBACK_MESSAGE_MIN);

const ratingCaption = computed(() =>
  localeStore.t(`feedback.ratingCaption.${effectiveDisplayRating.value || 5}`)
);

async function loadMyFeedbackList() {
  if (!userStore.isAuthenticated || !userStore.uid) {
    mySubmissions.value = [];
    return;
  }
  loadingMine.value = true;
  try {
    mySubmissions.value = await fetchOwnUserFeedback(userStore.uid);
  } catch (err) {
    console.warn('Could not load user feedback list:', err?.message || err);
  } finally {
    loadingMine.value = false;
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    activeTab.value = 'compose';
    submittedSuccess.value = false;
    draftSavedNotice.value = false;
    draftRestoredNotice.value = false;
    errorMessage.value = '';
    hoverRating.value = 0;

    const savedDraft = loadLocalFeedbackDraft();
    if (savedDraft && savedDraft.message) {
      rating.value = savedDraft.rating || 5;
      category.value = FEEDBACK_CATEGORIES.includes(savedDraft.category)
        ? savedDraft.category
        : 'praise';
      area.value = FEEDBACK_AREAS.includes(savedDraft.area)
        ? savedDraft.area
        : FEEDBACK_AREAS.includes(props.initialArea)
          ? props.initialArea
          : 'general';
      message.value = savedDraft.message;
      draftRestoredNotice.value = true;
    } else {
      rating.value = 5;
      category.value = 'praise';
      area.value = FEEDBACK_AREAS.includes(props.initialArea) ? props.initialArea : 'general';
      message.value = '';
    }

    if (userStore.isAuthenticated) {
      loadMyFeedbackList();
    }
  }
);

watch(
  () => userStore.uid,
  (nextUid) => {
    if (props.open && nextUid) {
      loadMyFeedbackList();
    }
  }
);

function handleSaveDraftLocally() {
  errorMessage.value = '';
  const ok = saveLocalFeedbackDraft({
    rating: rating.value,
    category: category.value,
    area: area.value,
    message: message.value,
  });
  if (ok) {
    draftSavedNotice.value = true;
    draftRestoredNotice.value = false;
  }
}

async function performSubmit() {
  errorMessage.value = '';
  draftSavedNotice.value = false;
  if (!canSubmitMessage.value) {
    errorMessage.value = localeStore.t('feedback.validationShort', { min: FEEDBACK_MESSAGE_MIN });
    return;
  }

  submitting.value = true;
  try {
    const tier = deriveFeedbackAccountTier(userStore.proAccess);
    const created = await submitUserFeedback(
      {
        uid: userStore.uid,
        email: userStore.email,
        displayName: userStore.displayName,
      },
      {
        rating: rating.value,
        category: category.value,
        area: area.value,
        message: message.value,
        sourceSurface: props.initialSource || 'header',
        locale: localeStore.locale || 'en',
        accountTier: tier,
      }
    );

    clearLocalFeedbackDraft();
    message.value = '';
    draftRestoredNotice.value = false;
    submittedSuccess.value = true;
    if (created) {
      mySubmissions.value = [created, ...mySubmissions.value];
    } else {
      await loadMyFeedbackList();
    }
  } catch (err) {
    console.error('Feedback submit failed:', err);
    errorMessage.value = err?.message || localeStore.t('feedback.errorGeneric');
  } finally {
    submitting.value = false;
  }
}

async function handleSignInAndSubmit() {
  errorMessage.value = '';
  if (!canSubmitMessage.value) {
    errorMessage.value = localeStore.t('feedback.validationShort', { min: FEEDBACK_MESSAGE_MIN });
    return;
  }
  saveLocalFeedbackDraft({
    rating: rating.value,
    category: category.value,
    area: area.value,
    message: message.value,
  });

  submitting.value = true;
  try {
    await userStore.loginWithGoogle();
    if (userStore.isAuthenticated) {
      submitting.value = false;
      await performSubmit();
    } else {
      submitting.value = false;
      draftSavedNotice.value = true;
    }
  } catch (err) {
    submitting.value = false;
    errorMessage.value = err?.message || localeStore.t('feedback.errorGeneric');
  }
}

function resetForAnother() {
  submittedSuccess.value = false;
  errorMessage.value = '';
  draftSavedNotice.value = false;
  draftRestoredNotice.value = false;
  rating.value = 5;
  category.value = 'praise';
  message.value = '';
}

function statusToneClass(status) {
  if (status === 'resolved') return 'text-emerald-700 dark:text-emerald-300';
  if (status === 'planned') return 'text-sky-700 dark:text-sky-300';
  if (status === 'reviewed') return 'text-[var(--df-accent)]';
  return 'text-amber-700 dark:text-amber-300';
}

function formatDate(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso.slice(0, 10);
  }
}
</script>

<template>
  <Dialog
    :open="open"
    :title="localeStore.t('feedback.title')"
    :description="localeStore.t('feedback.desc')"
    max-width="max-w-xl"
    @close="emit('close')"
  >
    <div data-testid="feedback-modal" class="space-y-4">
      <!-- Clean Two-Tab Switcher (Compose / My Submissions) -->
      <div
        role="tablist"
        class="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--df-surface-soft)] border border-[var(--df-border)]"
      >
        <button
          type="button"
          role="tab"
          data-testid="feedback-tab-compose"
          :aria-selected="activeTab === 'compose'"
          :class="[
            'px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors',
            activeTab === 'compose'
              ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold shadow-2xs'
              : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
          ]"
          @click="activeTab = 'compose'"
        >
          {{ localeStore.t('feedback.tabCompose') }}
        </button>
        <button
          type="button"
          role="tab"
          data-testid="feedback-tab-mine"
          :aria-selected="activeTab === 'mine'"
          :class="[
            'px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors inline-flex items-center gap-1.5',
            activeTab === 'mine'
              ? 'bg-[var(--df-surface)] text-[var(--df-text)] font-semibold shadow-2xs'
              : 'text-[var(--df-text-muted)] hover:text-[var(--df-text)]',
          ]"
          @click="activeTab = 'mine'"
        >
          <span>{{ localeStore.t('feedback.tabMine') }}</span>
          <span
            v-if="mySubmissions.length > 0"
            class="font-mono-tabular text-[11px] text-[var(--df-accent)]"
          >
            ({{ mySubmissions.length }})
          </span>
        </button>
      </div>

      <!-- TAB 1: COMPOSE FEEDBACK -->
      <template v-if="activeTab === 'compose'">
        <!-- Post-Submit Success Confirmation -->
        <div
          v-if="submittedSuccess"
          data-testid="feedback-success-view"
          class="rounded-xl border border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-950/25 p-5 text-center space-y-3"
        >
          <div class="mx-auto w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
            <CheckCircle2 class="w-5 h-5" />
          </div>
          <div class="space-y-1">
            <h3 class="text-base font-semibold text-[var(--df-text)]">
              {{ localeStore.t('feedback.successTitle') }}
            </h3>
            <p class="text-xs text-[var(--df-text-secondary)] max-w-md mx-auto leading-relaxed">
              {{ localeStore.t('feedback.successDesc') }}
            </p>
          </div>
          <div class="pt-1 flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" size="sm" @click="activeTab = 'mine'">
              <span>{{ localeStore.t('feedback.tabMine') }}</span>
            </Button>
            <Button variant="primary" size="sm" @click="resetForAnother">
              <MessageSquareHeart class="w-3.5 h-3.5" />
              <span>{{ localeStore.t('feedback.sendAnotherBtn') }}</span>
            </Button>
          </div>
        </div>

        <!-- Compose Form -->
        <form v-else class="space-y-4" @submit.prevent="performSubmit">
          <!-- Interactive 1-5 Star Rating -->
          <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
              <label class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('feedback.ratingLabel') }}
              </label>
              <span class="text-xs font-medium text-[var(--df-accent)] tabular-nums">
                {{ effectiveDisplayRating }}/5 · {{ ratingCaption }}
              </span>
            </div>
            <div
              role="radiogroup"
              :aria-label="localeStore.t('feedback.ratingLabel')"
              class="flex items-center gap-1.5"
              @mouseleave="hoverRating = 0"
            >
              <button
                v-for="star in 5"
                :key="star"
                type="button"
                role="radio"
                :aria-checked="rating === star"
                :aria-label="`${star} / 5`"
                :data-testid="`feedback-star-${star}`"
                class="h-10 w-10 rounded-lg border border-[var(--df-border)] bg-[var(--df-surface-soft)] hover:border-amber-500/60 inline-flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--df-accent)]"
                @mouseenter="hoverRating = star"
                @click="rating = star"
              >
                <Star
                  :class="[
                    'w-5 h-5 transition-colors',
                    star <= effectiveDisplayRating
                      ? 'text-amber-500 fill-amber-400 dark:text-amber-400 dark:fill-amber-400'
                      : 'text-[var(--df-text-muted)]',
                  ]"
                />
              </button>
            </div>
          </div>

          <!-- Topic / Category Selector -->
          <div class="space-y-1.5">
            <div class="text-xs font-semibold text-[var(--df-text)]">
              {{ localeStore.t('feedback.categoryLabel') }}
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="cat in FEEDBACK_CATEGORIES"
                :key="cat"
                type="button"
                :data-testid="`feedback-cat-${cat}`"
                :aria-pressed="category === cat"
                :class="[
                  'px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors',
                  category === cat
                    ? 'bg-[var(--df-accent)] text-[var(--df-accent-fg)] border-[var(--df-accent)] font-semibold'
                    : 'bg-[var(--df-surface-soft)] text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                ]"
                @click="category = cat"
              >
                {{ localeStore.t(`feedback.category.${cat}`) }}
              </button>
            </div>
          </div>

          <!-- App Area Selector -->
          <div class="space-y-1.5">
            <div class="text-xs font-semibold text-[var(--df-text)]">
              {{ localeStore.t('feedback.areaLabel') }}
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <button
                v-for="areaId in FEEDBACK_AREAS"
                :key="areaId"
                type="button"
                :data-testid="`feedback-area-${areaId}`"
                :aria-pressed="area === areaId"
                :class="[
                  'px-2.5 py-1.5 rounded-lg text-xs font-medium border text-left truncate cursor-pointer transition-colors',
                  area === areaId
                    ? 'border-[var(--df-accent)] bg-emerald-500/10 text-[var(--df-text)] font-semibold'
                    : 'bg-[var(--df-surface-soft)] text-[var(--df-text-secondary)] border-[var(--df-border)] hover:text-[var(--df-text)]',
                ]"
                @click="area = areaId"
              >
                {{ localeStore.t(`feedback.area.${areaId}`) }}
              </button>
            </div>
          </div>

          <!-- Message Textarea -->
          <div class="space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <label for="feedback-message-field" class="text-xs font-semibold text-[var(--df-text)]">
                {{ localeStore.t('feedback.messageLabel') }}
              </label>
              <span class="text-[11px] font-mono-tabular text-[var(--df-text-muted)]">
                {{ localeStore.t('feedback.charCount', { count: message.length, max: FEEDBACK_MESSAGE_MAX }) }}
              </span>
            </div>
            <textarea
              id="feedback-message-field"
              v-model="message"
              data-testid="feedback-message-input"
              rows="4"
              :maxlength="FEEDBACK_MESSAGE_MAX"
              :placeholder="localeStore.t('feedback.messagePlaceholder')"
              class="w-full rounded-xl border border-[var(--df-border)] bg-[var(--df-bg)] px-3.5 py-2.5 text-sm text-[var(--df-text)] placeholder:text-[var(--df-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--df-accent)] resize-y"
            />
          </div>

          <!-- Helpful Notices / Validation Errors -->
          <div
            v-if="errorMessage"
            role="alert"
            class="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2"
          >
            <AlertCircle class="w-4 h-4 shrink-0" />
            <span>{{ errorMessage }}</span>
          </div>

          <div
            v-else-if="draftSavedNotice"
            data-testid="feedback-draft-saved-banner"
            class="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
          >
            <BookmarkCheck class="w-4 h-4 shrink-0" />
            <span>{{ localeStore.t('feedback.draftSavedNote') }}</span>
          </div>

          <div
            v-else-if="draftRestoredNotice"
            class="text-[11px] text-[var(--df-accent)] flex items-center gap-1.5"
          >
            <Clock class="w-3.5 h-3.5 shrink-0" />
            <span>{{ localeStore.t('feedback.draftRestoredNote') }}</span>
          </div>

          <p
            v-if="!userStore.isAuthenticated"
            class="rounded-lg border border-[var(--df-border)] bg-[var(--df-surface-soft)] px-3 py-2 text-[11px] text-[var(--df-text-secondary)] leading-relaxed"
          >
            {{ localeStore.t('feedback.guestNotice') }}
          </p>

          <!-- Action Buttons -->
          <div class="pt-1 flex flex-wrap items-center justify-end gap-2">
            <template v-if="userStore.isAuthenticated">
              <Button
                type="submit"
                variant="primary"
                size="md"
                data-testid="feedback-submit-btn"
                :disabled="submitting || !canSubmitMessage"
              >
                <Send class="w-4 h-4" />
                <span>
                  {{ submitting ? localeStore.t('feedback.submittingBtn') : localeStore.t('feedback.submitBtn') }}
                </span>
              </Button>
            </template>

            <template v-else>
              <Button
                type="button"
                variant="outline"
                size="sm"
                data-testid="feedback-save-draft-btn"
                :disabled="!message.trim()"
                @click="handleSaveDraftLocally"
              >
                <BookmarkCheck class="w-3.5 h-3.5" />
                <span>{{ localeStore.t('feedback.saveDraftBtn') }}</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                data-testid="feedback-signin-submit-btn"
                :disabled="submitting || !userStore.firebaseConfigured || !canSubmitMessage"
                @click="handleSignInAndSubmit"
              >
                <LogIn class="w-4 h-4" />
                <span>
                  {{ submitting ? localeStore.t('feedback.submittingBtn') : localeStore.t('feedback.signInAndSubmitBtn') }}
                </span>
              </Button>
            </template>
          </div>
        </form>
      </template>

      <!-- TAB 2: MY SUBMISSIONS -->
      <template v-else>
        <div
          v-if="!userStore.isAuthenticated"
          class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-6 text-center space-y-3"
        >
          <p class="text-xs text-[var(--df-text-secondary)] leading-relaxed">
            {{ localeStore.t('feedback.myGuestEmpty') }}
          </p>
          <Button
            variant="primary"
            size="sm"
            :disabled="!userStore.firebaseConfigured"
            @click="userStore.loginWithGoogle()"
          >
            <LogIn class="w-3.5 h-3.5" />
            <span>{{ localeStore.t('title.signInGoogle') }}</span>
          </Button>
        </div>

        <div
          v-else-if="loadingMine"
          class="py-8 text-center text-xs text-[var(--df-text-muted)]"
        >
          {{ localeStore.t('feedback.loadingMine') }}
        </div>

        <div
          v-else-if="mySubmissions.length === 0"
          class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-6 text-center text-xs text-[var(--df-text-muted)]"
        >
          {{ localeStore.t('feedback.myEmpty') }}
        </div>

        <div v-else class="space-y-3 max-h-[380px] overflow-y-auto pr-1">
          <article
            v-for="item in mySubmissions"
            :key="item.id"
            class="rounded-xl border border-[var(--df-border)] bg-[var(--df-surface-soft)] p-3.5 space-y-2"
          >
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="inline-flex items-center gap-0.5 text-amber-500 dark:text-amber-400">
                  <Star
                    v-for="s in 5"
                    :key="s"
                    :class="[
                      'w-3.5 h-3.5',
                      s <= item.rating ? 'fill-amber-400 text-amber-500 dark:text-amber-400' : 'text-[var(--df-border)]',
                    ]"
                  />
                </span>
                <span class="font-medium text-[var(--df-text)]">
                  {{ localeStore.t(`feedback.category.${item.category || 'praise'}`) }}
                </span>
                <span class="text-[var(--df-text-muted)]">·</span>
                <span class="text-[var(--df-text-secondary)]">
                  {{ localeStore.t(`feedback.area.${item.area || 'general'}`) }}
                </span>
              </div>

              <div class="flex items-center gap-2 shrink-0 text-[11px] font-mono-tabular">
                <span :class="['font-semibold', statusToneClass(item.status || 'new')]">
                  {{ localeStore.t(`feedback.status.${item.status || 'new'}`) }}
                </span>
                <span class="text-[var(--df-text-muted)]">
                  {{ formatDate(item.createdAtIso) }}
                </span>
              </div>
            </div>

            <p class="text-xs text-[var(--df-text)] leading-relaxed whitespace-pre-line">
              {{ item.message }}
            </p>

            <div
              v-if="item.adminReply"
              class="rounded-lg border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/25 px-3 py-2 space-y-0.5"
            >
              <div class="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                {{ localeStore.t('feedback.teamReplyLabel') }}
              </div>
              <p class="text-xs text-[var(--df-text)] leading-relaxed">
                {{ item.adminReply }}
              </p>
            </div>
          </article>
        </div>
      </template>
    </div>
  </Dialog>
</template>
