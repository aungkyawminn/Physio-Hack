import { defineStore } from 'pinia';
import { soundEngine } from '../services/soundEngine.js';
import { useAudioStore } from './audioStore.js';

export const useGameStore = defineStore('game', {
  state: () => ({
    screen: 'title', // 'title' | 'calibrating' | 'playing' | 'paused' | 'gameover'
    inputMode: 'camera', // 'camera' | 'simulated'
    cameraStatus: 'idle', // 'idle' | 'loading' | 'ready' | 'error'
    cameraMessage: '',
    framingWarning: '',
    muted: false,

    // Calibration state
    calibrationProgress: 0, // 0..1
    calibrationCountdown: 3,
    baseline: null,

    // Live gameplay HUD readouts (throttled integer/discrete updates from loop)
    preferredStartStageId: null,
    activeProtocolOverride: null,
    activeStageId: 'shrug-drop',
    activeStageIndex: 0,
    totalStages: 5,
    stageRepsDone: 0,
    stageTargetReps: 3,
    activeStageTitle: 'Autogenic Shrug & Drop',
    activeStageCue: 'Slowly lift both shoulders toward ears, hold 2s, then melt them down past neutral.',
    activeStageHint: 'Hold W to lift · Release to drop below neutral',
    shrugPhase: 'idle',
    handPhase: 'idle',
    wristTargetSide: -1,
    isEyeStage: false,
    isEyeProtocol: false,
    eyePhase: 'idle',
    eyeGentlePace: false,
    eyeCompleteBlinks: 0,
    eyeHeadStillnessPct: 96,
    eyeRestRemainingSec: 20,
    supportsClosedEyes: false,
    stageProgress: 0,
    holdMeter: 0,
    isAligned: false,
    breathPhase: 'inhale',
    breathLabel: 'Inhale slowly',
    breathRemainingSec: 4,
    remainingSessionSec: 180,
    elapsedSessionSec: 0,
    score: 0,
    combo: 1,
    exercisesCompleted: 0,
    startHeroHp: 60,
    liveHeroHp: 60,
    lastHpHealDelta: 0,
    lastHpHealSeq: 0,
    liveSymmetryPct: 94,
    liveEstimatedKcal: 0,
    warningBanner: '',

    // Optional standing glute/hip reset bonus
    standingPromptOpen: false,
    standingResetDone: false,

    // Frozen end-of-session snapshot
    lastSummary: null,
    sessionRunId: 0,
  }),

  actions: {
    syncBodyState() {
      if (typeof document === 'undefined') return;
      document.body.dataset.state = this.screen;
    },

    startCalibration({
      preferSimulated = false,
      durationMin = 3,
      initialStageId = null,
      protocolId = null,
      startingHp = 60,
    } = {}) {
      const safeHp = Math.max(0, Math.min(100, Math.round(Number(startingHp) ?? 60)));
      this.inputMode = preferSimulated ? 'simulated' : this.inputMode;
      this.preferredStartStageId = initialStageId || null;
      this.activeProtocolOverride = protocolId || null;
      const isEyeProto =
        protocolId === 'digital-eye-reset' ||
        (typeof initialStageId === 'string' && initialStageId.startsWith('eye-'));
      this.isEyeProtocol = isEyeProto;
      this.isEyeStage = isEyeProto;
      this.eyePhase = 'idle';
      this.eyeCompleteBlinks = 0;
      this.eyeHeadStillnessPct = 96;
      this.eyeRestRemainingSec = 20;
      this.supportsClosedEyes = false;
      if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        this.eyeGentlePace = true;
      }
      this.handPhase = 'idle';
      this.wristTargetSide = -1;
      this.calibrationProgress = 0;
      this.calibrationCountdown = 3;
      this.baseline = null;
      this.remainingSessionSec = Math.max(30, durationMin * 60);
      this.elapsedSessionSec = 0;
      this.score = 0;
      this.combo = 1;
      this.exercisesCompleted = 0;
      this.startHeroHp = safeHp;
      this.liveHeroHp = safeHp;
      this.lastHpHealDelta = 0;
      this.liveEstimatedKcal = 0;
      this.warningBanner = '';
      this.standingPromptOpen = false;
      this.standingResetDone = false;
      this.lastSummary = null;
      this.sessionRunId += 1;
      this.screen = 'calibrating';
      this.syncBodyState();
    },

    beginPlaying(baseline, durationMin = 3, startingHp = null) {
      this.baseline = baseline;
      this.remainingSessionSec = Math.max(30, durationMin * 60);
      this.elapsedSessionSec = 0;
      if (typeof startingHp === 'number') {
        const safeHp = Math.max(0, Math.min(100, Math.round(startingHp)));
        this.startHeroHp = safeHp;
        this.liveHeroHp = safeHp;
      }
      this.screen = 'playing';
      this.syncBodyState();
      const audioStore = useAudioStore();
      this.muted = audioStore.isEffectivelyMuted;
      soundEngine.startAmbient();
    },

    pulseHpHeal(amount, nextHp) {
      if (typeof nextHp === 'number') {
        this.liveHeroHp = Math.max(0, Math.min(100, Math.round(nextHp)));
      }
      if (amount > 0) {
        this.lastHpHealDelta = amount;
        this.lastHpHealSeq += 1;
      }
    },

    pauseGame() {
      if (this.screen !== 'playing') return;
      this.screen = 'paused';
      this.syncBodyState();
      soundEngine.stopAmbient();
    },

    resumeGame() {
      if (this.screen !== 'paused') return;
      this.screen = 'playing';
      this.syncBodyState();
      const audioStore = useAudioStore();
      this.muted = audioStore.isEffectivelyMuted;
      soundEngine.startAmbient();
    },

    finishSession(summary) {
      this.lastSummary = { ...summary };
      this.standingPromptOpen = false;
      this.screen = 'gameover';
      this.syncBodyState();
      soundEngine.stopAmbient();
      soundEngine.playSessionComplete();
    },

    returnToTitle() {
      this.screen = 'title';
      this.standingPromptOpen = false;
      this.syncBodyState();
      soundEngine.stopAmbient();
    },

    toggleMute() {
      const audioStore = useAudioStore();
      audioStore.toggleMute();
      this.muted = audioStore.isEffectivelyMuted;
    },

    setInputMode(mode) {
      this.inputMode = mode === 'camera' ? 'camera' : 'simulated';
    },

    toggleEyeGentlePace() {
      this.eyeGentlePace = !this.eyeGentlePace;
    },

    updateHudSnapshot(payload) {
      this.activeStageId = payload.activeStageId;
      if (typeof payload.activeStageIndex === 'number') this.activeStageIndex = payload.activeStageIndex;
      if (typeof payload.totalStages === 'number') this.totalStages = payload.totalStages;
      if (typeof payload.stageRepsDone === 'number') this.stageRepsDone = payload.stageRepsDone;
      if (typeof payload.stageTargetReps === 'number') this.stageTargetReps = payload.stageTargetReps;
      this.activeStageTitle = payload.activeStageTitle;
      this.activeStageCue = payload.activeStageCue;
      this.activeStageHint = payload.activeStageHint;
      this.shrugPhase = payload.shrugPhase;
      if (payload.handPhase) this.handPhase = payload.handPhase;
      if (typeof payload.wristTargetSide === 'number') this.wristTargetSide = payload.wristTargetSide;
      if (typeof payload.isEyeStage === 'boolean') this.isEyeStage = payload.isEyeStage;
      if (typeof payload.isEyeProtocol === 'boolean') this.isEyeProtocol = payload.isEyeProtocol;
      if (payload.eyePhase) this.eyePhase = payload.eyePhase;
      if (typeof payload.eyeCompleteBlinks === 'number') this.eyeCompleteBlinks = payload.eyeCompleteBlinks;
      if (typeof payload.eyeHeadStillnessPct === 'number') this.eyeHeadStillnessPct = payload.eyeHeadStillnessPct;
      if (typeof payload.eyeRestRemainingSec === 'number') this.eyeRestRemainingSec = payload.eyeRestRemainingSec;
      if (typeof payload.supportsClosedEyes === 'boolean') this.supportsClosedEyes = payload.supportsClosedEyes;
      this.stageProgress = payload.stageProgress;
      this.holdMeter = payload.holdMeter;
      this.isAligned = payload.isAligned;
      this.breathPhase = payload.breathPhase;
      this.breathLabel = payload.breathLabel;
      this.breathRemainingSec = payload.breathRemainingSec;
      this.remainingSessionSec = payload.remainingSessionSec;
      this.elapsedSessionSec = payload.elapsedSessionSec;
      this.score = payload.score;
      this.combo = payload.combo;
      this.exercisesCompleted = payload.exercisesCompleted;
      if (typeof payload.liveHeroHp === 'number') this.liveHeroHp = payload.liveHeroHp;
      this.liveSymmetryPct = payload.liveSymmetryPct;
      this.liveEstimatedKcal = payload.liveEstimatedKcal;
      this.warningBanner = payload.warningBanner;
    },
  },
});
