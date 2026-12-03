/**
 * Physio Hack — Pure Guided Tour Step Definitions & Persistence Helpers
 * Visual start-to-end onboarding tour (100% client-side, zero AI or voice API calls).
 */

export const TOUR_STORAGE_KEY = 'physio_hack_tour_seen_v1';

export const TOUR_STEPS = [
  {
    id: 'welcome',
    visualId: 'welcome',
    spotlightTarget: 'privacy',
    categoryKey: 'tour.step1.category',
    titleKey: 'tour.step1.title',
    benefitKey: 'tour.step1.benefit',
    howKey: 'tour.step1.how',
    controlKey: 'tour.step1.control',
  },
  {
    id: 'calibration',
    visualId: 'calibration',
    spotlightTarget: 'cta',
    categoryKey: 'tour.step2.category',
    titleKey: 'tour.step2.title',
    benefitKey: 'tour.step2.benefit',
    howKey: 'tour.step2.how',
    controlKey: 'tour.step2.control',
  },
  {
    id: 'shrug-drop',
    visualId: 'shrug-drop',
    spotlightTarget: null,
    categoryKey: 'tour.step3.category',
    titleKey: 'tour.step3.title',
    benefitKey: 'tour.step3.benefit',
    howKey: 'tour.step3.how',
    controlKey: 'tour.step3.control',
  },
  {
    id: 'scapular-w',
    visualId: 'scapular-w',
    spotlightTarget: null,
    categoryKey: 'tour.step4.category',
    titleKey: 'tour.step4.title',
    benefitKey: 'tour.step4.benefit',
    howKey: 'tour.step4.how',
    controlKey: 'tour.step4.control',
  },
  {
    id: 'cervical-tuck',
    visualId: 'cervical-tuck',
    spotlightTarget: null,
    categoryKey: 'tour.step5.category',
    titleKey: 'tour.step5.title',
    benefitKey: 'tour.step5.benefit',
    howKey: 'tour.step5.how',
    controlKey: 'tour.step5.control',
  },
  {
    id: 'thoracic-rotation',
    visualId: 'thoracic-rotation',
    spotlightTarget: null,
    categoryKey: 'tour.step6.category',
    titleKey: 'tour.step6.title',
    benefitKey: 'tour.step6.benefit',
    howKey: 'tour.step6.how',
    controlKey: 'tour.step6.control',
  },
  {
    id: 'vagal-breath',
    visualId: 'vagal-breath',
    spotlightTarget: null,
    categoryKey: 'tour.step7.category',
    titleKey: 'tour.step7.title',
    benefitKey: 'tour.step7.benefit',
    howKey: 'tour.step7.how',
    controlKey: 'tour.step7.control',
  },
  {
    id: 'progression',
    visualId: 'progression',
    spotlightTarget: 'readiness',
    categoryKey: 'tour.step8.category',
    titleKey: 'tour.step8.title',
    benefitKey: 'tour.step8.benefit',
    howKey: 'tour.step8.how',
    controlKey: 'tour.step8.control',
  },
  {
    id: 'ready',
    visualId: 'ready',
    spotlightTarget: 'cta',
    categoryKey: 'tour.step9.category',
    titleKey: 'tour.step9.title',
    benefitKey: 'tour.step9.benefit',
    howKey: 'tour.step9.how',
    controlKey: 'tour.step9.control',
  },
];

export function readTourSeenFlag() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeTourSeenFlag(seen = true) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, seen ? '1' : '0');
  } catch {
    // Ignore storage restriction
  }
}
