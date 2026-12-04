/**
 * Physio Hack — Pure 30-Second Bilingual Explainer Story Timeline & Landing Helpers
 * Zero DOM/Vue dependencies for deterministic unit testing and 60fps canvas rendering.
 */

export const EXPLAINER_DURATION_SEC = 30;

export const EXPLAINER_CHAPTERS = [
  {
    id: 'problem-strain',
    phase: 'problem',
    index: 0,
    startSec: 0,
    endSec: 5,
    shortKey: 'explainer.ch1.short',
    kickerKey: 'explainer.ch1.kicker',
    titleKey: 'explainer.ch1.title',
    captionKey: 'explainer.ch1.caption',
    voiceKey: 'explainer.ch1.voice',
    accent: '#D97706',
  },
  {
    id: 'solution-physio',
    phase: 'solution',
    index: 1,
    startSec: 5,
    endSec: 10,
    shortKey: 'explainer.ch2.short',
    kickerKey: 'explainer.ch2.kicker',
    titleKey: 'explainer.ch2.title',
    captionKey: 'explainer.ch2.caption',
    voiceKey: 'explainer.ch2.voice',
    accent: '#059669',
  },
  {
    id: 'solution-fullbody',
    phase: 'solution',
    index: 2,
    startSec: 10,
    endSec: 15,
    shortKey: 'explainer.ch3.short',
    kickerKey: 'explainer.ch3.kicker',
    titleKey: 'explainer.ch3.title',
    captionKey: 'explainer.ch3.caption',
    voiceKey: 'explainer.ch3.voice',
    accent: '#059669',
  },
  {
    id: 'product-gameroom',
    phase: 'product',
    index: 3,
    startSec: 15,
    endSec: 20,
    shortKey: 'explainer.ch4.short',
    kickerKey: 'explainer.ch4.kicker',
    titleKey: 'explainer.ch4.title',
    captionKey: 'explainer.ch4.caption',
    voiceKey: 'explainer.ch4.voice',
    accent: '#0D9488',
  },
  {
    id: 'product-privacy',
    phase: 'product',
    index: 4,
    startSec: 20,
    endSec: 25,
    shortKey: 'explainer.ch5.short',
    kickerKey: 'explainer.ch5.kicker',
    titleKey: 'explainer.ch5.title',
    captionKey: 'explainer.ch5.caption',
    voiceKey: 'explainer.ch5.voice',
    accent: '#059669',
  },
  {
    id: 'product-value',
    phase: 'product',
    index: 5,
    startSec: 25,
    endSec: 30,
    shortKey: 'explainer.ch6.short',
    kickerKey: 'explainer.ch6.kicker',
    titleKey: 'explainer.ch6.title',
    captionKey: 'explainer.ch6.caption',
    voiceKey: 'explainer.ch6.voice',
    accent: '#059669',
  },
];

export const STIFFNESS_CHECKINS = [
  {
    id: 'shoulders',
    labelKey: 'checkin.shoulders.label',
    moveShortKey: 'checkin.shoulders.moveShort',
    recommendationKey: 'checkin.shoulders.rec',
    initialStageId: 'shrug-drop',
    durationMin: 3,
  },
  {
    id: 'neck',
    labelKey: 'checkin.neck.label',
    moveShortKey: 'checkin.neck.moveShort',
    recommendationKey: 'checkin.neck.rec',
    initialStageId: 'cervical-tuck',
    durationMin: 3,
  },
  {
    id: 'midback',
    labelKey: 'checkin.midback.label',
    moveShortKey: 'checkin.midback.moveShort',
    recommendationKey: 'checkin.midback.rec',
    initialStageId: 'thoracic-rotation',
    durationMin: 3,
  },
  {
    id: 'stress',
    labelKey: 'checkin.stress.label',
    moveShortKey: 'checkin.stress.moveShort',
    recommendationKey: 'checkin.stress.rec',
    initialStageId: 'vagal-breath',
    durationMin: 3,
  },
  {
    id: 'hands',
    labelKey: 'checkin.hands.label',
    moveShortKey: 'checkin.hands.moveShort',
    recommendationKey: 'checkin.hands.rec',
    initialStageId: 'finger-bloom',
    protocolId: 'hand-finger-relief',
    durationMin: 3,
  },
  {
    id: 'eyes',
    labelKey: 'checkin.eyes.label',
    moveShortKey: 'checkin.eyes.moveShort',
    recommendationKey: 'checkin.eyes.rec',
    initialStageId: 'eye-slow-blink',
    protocolId: 'digital-eye-reset',
    durationMin: 3,
  },
];

export const LANDING_MECHANISMS = [
  {
    id: 'shrug-drop',
    number: 1,
    visualId: 'shrug-drop',
    stageId: 'shrug-drop',
    shortKey: 'mech.1.short',
    titleKey: 'tour.step3.title',
    benefitKey: 'tour.step3.benefit',
    howKey: 'tour.step3.how',
    controlKey: 'tour.step3.control',
  },
  {
    id: 'scapular-w',
    number: 2,
    visualId: 'scapular-w',
    stageId: 'scapular-w',
    shortKey: 'mech.2.short',
    titleKey: 'tour.step4.title',
    benefitKey: 'tour.step4.benefit',
    howKey: 'tour.step4.how',
    controlKey: 'tour.step4.control',
  },
  {
    id: 'cervical-tuck',
    number: 3,
    visualId: 'cervical-tuck',
    stageId: 'cervical-tuck',
    shortKey: 'mech.3.short',
    titleKey: 'tour.step5.title',
    benefitKey: 'tour.step5.benefit',
    howKey: 'tour.step5.how',
    controlKey: 'tour.step5.control',
  },
  {
    id: 'thoracic-rotation',
    number: 4,
    visualId: 'thoracic-rotation',
    stageId: 'thoracic-rotation',
    shortKey: 'mech.4.short',
    titleKey: 'tour.step6.title',
    benefitKey: 'tour.step6.benefit',
    howKey: 'tour.step6.how',
    controlKey: 'tour.step6.control',
  },
  {
    id: 'vagal-breath',
    number: 5,
    visualId: 'vagal-breath',
    stageId: 'vagal-breath',
    shortKey: 'mech.5.short',
    titleKey: 'exercise.vagal-breath.title',
    benefitKey: 'mech.5.benefit',
    howKey: 'mech.5.how',
    controlKey: 'tour.step7.control',
  },
  {
    id: 'standing-reset',
    number: 6,
    visualId: 'standing-reset',
    stageId: 'shrug-drop',
    shortKey: 'mech.6.short',
    titleKey: 'mech.6.title',
    benefitKey: 'mech.6.benefit',
    howKey: 'mech.6.how',
    controlKey: 'mech.6.control',
  },
  {
    id: 'finger-bloom',
    number: 7,
    visualId: 'hand-relief',
    stageId: 'finger-bloom',
    protocolId: 'hand-finger-relief',
    shortKey: 'mech.7.short',
    titleKey: 'mech.7.title',
    benefitKey: 'mech.7.benefit',
    howKey: 'mech.7.how',
    controlKey: 'mech.7.control',
  },
];

export function clampExplainerTime(elapsedSec) {
  const n = Number(elapsedSec);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= EXPLAINER_DURATION_SEC) return EXPLAINER_DURATION_SEC;
  return n;
}

export function wrapExplainerLoopTime(elapsedSec) {
  const n = Number(elapsedSec);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const wrapped = n % EXPLAINER_DURATION_SEC;
  return wrapped < 0 ? 0 : wrapped;
}

export function getChapterAtTime(elapsedSec) {
  const t = clampExplainerTime(elapsedSec);
  for (let i = 0; i < EXPLAINER_CHAPTERS.length; i += 1) {
    const ch = EXPLAINER_CHAPTERS[i];
    if (t < ch.endSec || i === EXPLAINER_CHAPTERS.length - 1) {
      return ch;
    }
  }
  return EXPLAINER_CHAPTERS[0];
}

/**
 * Pure frame interpolation state for the 30-second explainer animation.
 */
export function getExplainerFrameState(elapsedSec) {
  const t = clampExplainerTime(elapsedSec);
  const chapter = getChapterAtTime(t);
  const span = Math.max(0.001, chapter.endSec - chapter.startSec);
  const localT = Math.min(1, Math.max(0, (t - chapter.startSec) / span));

  // Crisp cross-dissolve between chapters while keeping t=0 (landing preview) at full visibility
  const fadeWindow = Math.min(0.32, span * 0.14);
  const into = chapter.index === 0 ? 1 : Math.min(1, (t - chapter.startSec) / fadeWindow);
  const out = chapter.index === EXPLAINER_CHAPTERS.length - 1 ? 1 : Math.min(1, (chapter.endSec - t) / fadeWindow);
  const chapterAlpha = Math.min(into, out);

  // Overall emotional arc: tension starts high (0.88) in Ch1 and melts to 0.08 by Ch6
  const overallProgress = t / EXPLAINER_DURATION_SEC;
  const tensionLevel = Math.max(0.08, Math.min(0.92, 0.88 - overallProgress * 0.8));

  // Gentle 4s/6s breath wave value (0..1)
  const breathCycle = (t % 10) / 10;
  const breathWave =
    breathCycle < 0.4
      ? Math.sin((breathCycle / 0.4) * (Math.PI / 2))
      : Math.cos(((breathCycle - 0.4) / 0.6) * (Math.PI / 2));

  return {
    elapsedSec: t,
    durationSec: EXPLAINER_DURATION_SEC,
    overallProgress,
    chapter,
    chapterIndex: chapter.index,
    localT,
    chapterAlpha: Math.max(0.2, Math.min(1, chapterAlpha)),
    tensionLevel,
    breathWave: Math.max(0, Math.min(1, breathWave)),
  };
}

export function formatExplainerTime(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function getCheckInRecommendation(checkInId) {
  return STIFFNESS_CHECKINS.find((item) => item.id === checkInId) || null;
}

export function getMoveIndexForCheckIn(checkInId) {
  const rec = getCheckInRecommendation(checkInId);
  if (!rec) return 0;
  const idx = LANDING_MECHANISMS.findIndex((m) => m.stageId === rec.initialStageId);
  if (idx !== -1) return idx;
  if (checkInId === 'eyes') {
    const neckIdx = LANDING_MECHANISMS.findIndex((m) => m.stageId === 'cervical-tuck');
    return neckIdx !== -1 ? neckIdx : 0;
  }
  return 0;
}

/**
 * Pure 10-second Quick Reset state helper:
 * 0–4s: Gentle inhale & soft shoulder lift
 * 4–10s: Long 6s exhale & full shoulder drop melt
 */
export function getQuickResetState(elapsedSec) {
  const t = Math.max(0, Math.min(10, Number(elapsedSec) || 0));
  const isComplete = t >= 10;
  const isInhale = t < 4;
  const phaseProgress = isInhale ? t / 4 : Math.min(1, (t - 4) / 6);
  const remainingSec = Math.max(0, Math.ceil(10 - t));
  const phaseRemainingSec = isInhale
    ? Math.max(1, Math.ceil(4 - t))
    : Math.max(0, Math.ceil(10 - t));

  return {
    elapsedSec: t,
    progress: t / 10,
    phase: isComplete ? 'complete' : isInhale ? 'inhale' : 'exhale',
    phaseProgress,
    remainingSec,
    phaseRemainingSec,
    isComplete,
  };
}
