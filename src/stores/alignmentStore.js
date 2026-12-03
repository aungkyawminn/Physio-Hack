import { defineStore } from 'pinia';
import {
  evaluateUnifiedAlignment,
  isAlignmentLevelSufficient,
  resolveGameSensorType,
} from '../services/cameraAlignment.js';
import {
  ALIGNMENT_LEVEL_RANK,
} from '../services/cameraAlignment.js';

let pendingContinueCamera = null;
let pendingSwitchSimulated = null;

export const useAlignmentStore = defineStore('alignment', {
  state: () => ({
    isOpen: false,
    context: 'manual', // 'exercise' | 'game' | 'guardian' | 'manual'
    gameId: null,
    gameSensorType: 'shoulders', // 'shoulders' | 'hands' | 'eyes'
    verifiedLevel: 'none', // 'none' | 'flexible' | 'exercise' | 'guardian'
    verifiedAt: null,
    verifiedCameraAngleOptimal: false,
    verifiedBaseline: null,
    lastEvaluation: evaluateUnifiedAlignment(null, { context: 'manual', cameraLive: false }),
  }),

  getters: {
    isAlignedAny: (state) => state.verifiedLevel !== 'none',
    isVerifiedForExercises: (state) => isAlignmentLevelSufficient(state.verifiedLevel, 'exercise'),
    isVerifiedForGames: (state) => isAlignmentLevelSufficient(state.verifiedLevel, 'game'),
    isVerifiedForGuardian: (state) => isAlignmentLevelSufficient(state.verifiedLevel, 'guardian'),
  },

  actions: {
    isVerifiedFor(targetContext) {
      return isAlignmentLevelSufficient(this.verifiedLevel, targetContext);
    },

    openForExercise({ onContinueCamera = null, onSwitchSimulated = null } = {}) {
      pendingContinueCamera = onContinueCamera;
      pendingSwitchSimulated = onSwitchSimulated;
      this.context = 'exercise';
      this.gameId = null;
      this.gameSensorType = 'shoulders';
      this.lastEvaluation = evaluateUnifiedAlignment(null, { context: 'exercise', cameraLive: false });
      this.isOpen = true;
    },

    openForGame({ gameId = null, onContinueCamera = null, onSwitchSimulated = null } = {}) {
      pendingContinueCamera = onContinueCamera;
      pendingSwitchSimulated = onSwitchSimulated;
      this.context = 'game';
      this.gameId = gameId;
      this.gameSensorType = resolveGameSensorType(gameId);
      this.lastEvaluation = evaluateUnifiedAlignment(null, {
        context: 'game',
        gameSensorType: this.gameSensorType,
        cameraLive: false,
      });
      this.isOpen = true;
    },

    openManualCheck() {
      pendingContinueCamera = null;
      pendingSwitchSimulated = null;
      this.context = 'manual';
      this.gameId = null;
      this.gameSensorType = 'shoulders';
      this.lastEvaluation = evaluateUnifiedAlignment(null, { context: 'manual', cameraLive: false });
      this.isOpen = true;
    },

    recordExternalVerification({ level = 'guardian', baseline = null, cameraAngleOptimal = true } = {}) {
      const nextRank = ALIGNMENT_LEVEL_RANK[level] ?? 0;
      const curRank = ALIGNMENT_LEVEL_RANK[this.verifiedLevel] ?? 0;
      if (nextRank >= curRank) {
        this.verifiedLevel = level;
      }
      this.verifiedAt = Date.now();
      this.verifiedCameraAngleOptimal = Boolean(cameraAngleOptimal);
      if (baseline) {
        this.verifiedBaseline = baseline;
      }
    },

    completeAlignment({ evaluation = null, baseline = null } = {}) {
      let achievedLevel = 'flexible';
      if (evaluation?.isOptimal) {
        achievedLevel = 'guardian';
      } else if (evaluation?.isStrictReady && this.context !== 'game') {
        achievedLevel = 'exercise';
      } else if (evaluation?.checks?.framingDistance?.ok && evaluation?.checks?.centeredLevel?.ok && evaluation?.checks?.neutralPosture?.ok) {
        achievedLevel = 'exercise';
      }

      const nextRank = ALIGNMENT_LEVEL_RANK[achievedLevel] ?? 0;
      const curRank = ALIGNMENT_LEVEL_RANK[this.verifiedLevel] ?? 0;
      if (nextRank >= curRank) {
        this.verifiedLevel = achievedLevel;
      }
      this.verifiedAt = Date.now();
      this.verifiedCameraAngleOptimal = Boolean(evaluation?.checks?.cameraAngle?.ok);
      if (baseline) {
        this.verifiedBaseline = baseline;
      }
      if (evaluation) {
        this.lastEvaluation = evaluation;
      }

      const callback = pendingContinueCamera;
      pendingContinueCamera = null;
      pendingSwitchSimulated = null;
      this.isOpen = false;

      if (typeof callback === 'function') {
        callback();
      }
    },

    chooseSimulatedMode() {
      const callback = pendingSwitchSimulated;
      pendingContinueCamera = null;
      pendingSwitchSimulated = null;
      this.isOpen = false;

      if (typeof callback === 'function') {
        callback();
      }
    },

    closeAlignment() {
      pendingContinueCamera = null;
      pendingSwitchSimulated = null;
      this.isOpen = false;
    },

    resetVerification() {
      this.verifiedLevel = 'none';
      this.verifiedAt = null;
      this.verifiedCameraAngleOptimal = false;
      this.verifiedBaseline = null;
    },
  },
});
