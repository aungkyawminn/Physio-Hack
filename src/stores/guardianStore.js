/**
 * Physio Hack — Live Posture Guardian Pinia Store
 * Low-CPU (~1.5 FPS) silent background posture monitor with local-only biofeedback logs
 * (never writes per-frame to Firestore and never uploads webcam video).
 */
import { defineStore } from 'pinia';
import {
  buildNeutralBaseline,
  extractUpperBodyMetrics,
  toLocalDateKey,
} from '../services/physioEngine.js';
import {
  createGuardianMonitorState,
  createSimulatedCalibrationMetrics,
  createSimulatedGuardianMetrics,
  evaluateCalibrationReadiness,
  evaluateCameraFraming,
  evaluateGuardianSample,
  stepGuardianMonitor,
  summarizeGuardianHistory,
} from '../services/postureGuardian.js';
import {
  EYE_GUARD_DEFAULT_INTERVAL_MIN,
  EYE_GUARD_REST_DURATION_SEC,
  createEyeGuardState,
  setEyeGuardEnabledState,
  startEyeGuardHorizonRest,
  finishEyeGuardHorizonRest,
  snoozeEyeGuardState,
  stepEyeGuardState,
  createBlinkDetectorState,
  extractRawEyeMetrics,
  stepBlinkDetector,
} from '../services/eyeTherapyEngine.js';
import { poseTracker } from '../services/poseTracker.js';
import { pianoEngine } from '../services/pianoEngine.js';
import { soundEngine } from '../services/soundEngine.js';
import { evaluateScreenDistanceCreep } from '../services/proWorkspace.js';
import { pipWidget } from '../services/pipWidget.js';
import { formatEyeCountdown } from '../services/eyeTherapyEngine.js';
import { useAlignmentStore } from './alignmentStore.js';

const STORAGE_KEY_PREFIX = 'physio_hack_guardian_v1';
const BG_SAMPLE_INTERVAL_MS = 650; // ~1.5 FPS ultra-low CPU background sampling
const PREVIEW_SAMPLE_INTERVAL_MS = 180; // ~5.5 FPS smooth alignment feedback while preview is open

const DEFAULT_BASELINE = buildNeutralBaseline([]);

function getGuardianStorageKey(uid = null) {
  const safeUid = typeof uid === 'string' && uid.trim() ? uid.trim() : '';
  return safeUid ? `${STORAGE_KEY_PREFIX}_${safeUid}` : STORAGE_KEY_PREFIX;
}

function loadStoredState(uid = null) {
  const todayKey = toLocalDateKey();
  const fallback = {
    sensitivitySec: 10,
    hasCustomSensitivity: false,
    audioCueEnabled: true,
    showCameraPreview: true,
    eyeGuardEnabled: false,
    eyeIntervalMin: EYE_GUARD_DEFAULT_INTERVAL_MIN,
    eyeRestsDateKey: todayKey,
    eyeRestsCompletedToday: 0,
    episodes: [],
    stiffnessLogs: [],
  };
  if (typeof window === 'undefined') {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(getGuardianStorageKey(uid));
    if (!raw) {
      return fallback;
    }
    const parsed = JSON.parse(raw);
    const hasCustom = [10, 60, 180].includes(Number(parsed.sensitivitySec));
    const sameDay = parsed.eyeRestsDateKey === todayKey;
    return {
      sensitivitySec: hasCustom ? Number(parsed.sensitivitySec) : 10,
      hasCustomSensitivity: hasCustom,
      audioCueEnabled: parsed.audioCueEnabled !== false,
      showCameraPreview: parsed.showCameraPreview !== false,
      eyeGuardEnabled: Boolean(parsed.eyeGuardEnabled),
      eyeIntervalMin: Math.max(5, Math.min(60, Number(parsed.eyeIntervalMin) || EYE_GUARD_DEFAULT_INTERVAL_MIN)),
      eyeRestsDateKey: todayKey,
      eyeRestsCompletedToday: sameDay ? Math.max(0, Math.round(Number(parsed.eyeRestsCompletedToday) || 0)) : 0,
      episodes: Array.isArray(parsed.episodes) ? parsed.episodes.slice(0, 80) : [],
      stiffnessLogs: Array.isArray(parsed.stiffnessLogs) ? parsed.stiffnessLogs.slice(0, 40) : [],
    };
  } catch {
    return fallback;
  }
}

function buildSimulatedOverlayPose(metrics) {
  if (!metrics) return null;
  const halfW = (metrics.shoulderWidth || 0.28) * 0.5;
  const earHalfW = (metrics.earWidth || 0.096) * 0.5;
  const tiltHalf = (metrics.shoulderTiltDiff || 0) * 0.5;
  const shoulderMidX = metrics.shoulderMidX ?? 0.5;
  const shoulderMidY = metrics.shoulderMidY ?? 0.56;
  const noseX = shoulderMidX + (metrics.headOffsetX || 0);
  const noseY = shoulderMidY - (metrics.headOffsetY || 0.2);
  const earY = Number.isFinite(metrics.earMidY) ? metrics.earMidY : noseY + 0.008;
  const eyeMidY = Number.isFinite(metrics.eyeMidY) ? metrics.eyeMidY : Math.max(0.08, noseY - 0.022);
  return {
    noseX,
    noseY,
    eyeMidY,
    leftShoulderX: shoulderMidX - halfW,
    leftShoulderY: shoulderMidY - tiltHalf,
    rightShoulderX: shoulderMidX + halfW,
    rightShoulderY: shoulderMidY + tiltHalf,
    leftEarX: noseX - earHalfW,
    leftEarY: earY,
    rightEarX: noseX + earHalfW,
    rightEarY: earY,
  };
}

function extractOverlayPose(landmarks) {
  if (!landmarks || landmarks.length < 13) return null;
  const nose = landmarks[0];
  const leftEye = landmarks[2];
  const rightEye = landmarks[5];
  const le = landmarks[7];
  const re = landmarks[8];
  const ls = landmarks[11];
  const rs = landmarks[12];
  if (!nose || !ls || !rs) return null;
  const earMidY = le && re ? (le.y + re.y) / 2 : nose.y + 0.008;
  const eyesValid =
    leftEye &&
    rightEye &&
    Math.abs((leftEye.y + rightEye.y) / 2 - nose.y) < 0.14;
  return {
    noseX: nose.x,
    noseY: nose.y,
    eyeMidY: eyesValid ? (leftEye.y + rightEye.y) / 2 : Math.max(0.05, Math.min(nose.y, earMidY) - 0.018),
    leftShoulderX: ls.x,
    leftShoulderY: ls.y,
    rightShoulderX: rs.x,
    rightShoulderY: rs.y,
    leftEarX: le ? le.x : nose.x - 0.048,
    leftEarY: le ? le.y : nose.y + 0.008,
    rightEarX: re ? re.x : nose.x + 0.048,
    rightEarY: re ? re.y : nose.y + 0.008,
  };
}

let pollTimer = null;
let calibrationTimer = null;
let gateTimer = null;
let eyeGuardTimer = null;
let eyeVisibilityBound = false;
let eyeFaceLoadRequested = false;
let gateReadySamples = [];
let lastGateMetrics = null;
let monitorState = createGuardianMonitorState();
let eyeGuardState = createEyeGuardState({ enabled: false, intervalMin: EYE_GUARD_DEFAULT_INTERVAL_MIN });
let eyeBlinkDetector = createBlinkDetectorState();
let hiddenVideoEl = null;
let wavePhase = 0;
let monitorRunId = 0;

function ensureHiddenVideo() {
  if (typeof document === 'undefined') return null;
  if (!hiddenVideoEl) {
    hiddenVideoEl = document.createElement('video');
    hiddenVideoEl.muted = true;
    hiddenVideoEl.playsInline = true;
    hiddenVideoEl.width = 480;
    hiddenVideoEl.height = 270;
    hiddenVideoEl.style.display = 'none';
    document.body.appendChild(hiddenVideoEl);
  }
  return hiddenVideoEl;
}

export const useGuardianStore = defineStore('guardian', {
  state: () => {
    const stored = loadStoredState(null);
    return {
      ownerUid: null,
      active: false,
      calibrating: false,
      calibrationPct: 0,
      calibrationGateActive: false,
      calibrationReadiness: evaluateCalibrationReadiness(null),
      simCalibrationPreset: 'cam-low', // 'cam-low' | 'tilted' | 'too-close' | 'optimal'
      mode: 'simulated', // 'camera' | 'simulated'
      cameraError: '',
      simDrift: 'aligned', // 'aligned' | 'shoulders' | 'neck' | 'lean'
      sensitivitySec: stored.sensitivitySec,
      hasCustomSensitivity: stored.hasCustomSensitivity,
      audioCueEnabled: stored.audioCueEnabled,
      showCameraPreview: stored.showCameraPreview,
      previewVisible: false,
      streamReadyVersion: 0,
      framingWarning: '',
      cameraFraming: evaluateCameraFraming(null),
      livePose: buildSimulatedOverlayPose(createSimulatedGuardianMetrics(DEFAULT_BASELINE, 'aligned', 0)),
      baseline: { ...DEFAULT_BASELINE },
      shoulderCreepPct: 0,
      forwardHeadPct: 0,
      asymmetricLeanPct: 0,
      screenDistanceCreepPct: 0,
      screenDistanceStatus: 'comfortable', // 'comfortable' | 'creeping' | 'too-close'
      strainScore: 0,
      dominantZone: 'aligned',
      severity: 'aligned',
      sustainedStrainSec: 0,
      progressToAlertPct: 0,
      alertActive: false,
      alertZone: null,
      alertRescue: null,
      // Floating Picture-in-Picture (PiP) Mini-Widget state
      pipMode: 'off', // 'off' | 'document' | 'video' | 'dock'
      activeDeskName: 'Home Monitor',
      // Opt-In Eye & 20-20-20 Guard (100% Free, wall-clock Date.now() immune to tab throttling)
      eyeGuardEnabled: stored.eyeGuardEnabled,
      eyeIntervalMin: stored.eyeIntervalMin,
      eyeNextBreakSec: stored.eyeIntervalMin * 60,
      eyePromptActive: false,
      horizonRestActive: false,
      horizonRestRemainingSec: EYE_GUARD_REST_DURATION_SEC,
      blinkRatePerMin: null,
      dryEyeAlertActive: false,
      eyeRestsCompletedToday: stored.eyeRestsCompletedToday,
      episodes: stored.episodes,
      stiffnessLogs: stored.stiffnessLogs,
    };
  },

  getters: {
    summary(state) {
      return summarizeGuardianHistory(state.episodes, state.stiffnessLogs);
    },
  },

  actions: {
    persist() {
      if (typeof window === 'undefined') return;
      try {
        window.localStorage.setItem(
          getGuardianStorageKey(this.ownerUid),
          JSON.stringify({
            sensitivitySec: this.sensitivitySec,
            audioCueEnabled: this.audioCueEnabled,
            showCameraPreview: this.showCameraPreview,
            eyeGuardEnabled: this.eyeGuardEnabled,
            eyeIntervalMin: this.eyeIntervalMin,
            eyeRestsDateKey: toLocalDateKey(),
            eyeRestsCompletedToday: this.eyeRestsCompletedToday,
            episodes: this.episodes.slice(0, 80),
            stiffnessLogs: this.stiffnessLogs.slice(0, 40),
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    },

    switchAccountScope(uid = null) {
      const normalizedUid = typeof uid === 'string' && uid.trim() ? uid.trim() : null;
      this.ownerUid = normalizedUid;
      const stored = loadStoredState(normalizedUid);
      this.sensitivitySec = stored.sensitivitySec;
      this.hasCustomSensitivity = stored.hasCustomSensitivity;
      this.audioCueEnabled = stored.audioCueEnabled;
      this.showCameraPreview = stored.showCameraPreview;
      this.eyeGuardEnabled = stored.eyeGuardEnabled;
      this.eyeIntervalMin = stored.eyeIntervalMin;
      this.eyeRestsCompletedToday = stored.eyeRestsCompletedToday;
      this.episodes = stored.episodes;
      this.stiffnessLogs = stored.stiffnessLogs;
      this.initEyeGuard();
    },

    initEyeGuard() {
      eyeGuardState = createEyeGuardState({
        enabled: this.eyeGuardEnabled,
        intervalMin: this.eyeIntervalMin,
        nowMs: Date.now(),
        restsCompletedToday: this.eyeRestsCompletedToday,
      });
      this.syncEyeGuardSnapshot();
      this.ensureEyeGuardTimer();
    },

    syncEyeGuardSnapshot(stepOut = null) {
      const nowMs = Date.now();
      const nextSec =
        typeof stepOut?.nextBreakSec === 'number'
          ? stepOut.nextBreakSec
          : eyeGuardState.nextBreakAtMs
            ? Math.max(0, Math.ceil((eyeGuardState.nextBreakAtMs - nowMs) / 1000))
            : this.eyeIntervalMin * 60;
      const remSec =
        typeof stepOut?.horizonRestRemainingSec === 'number'
          ? stepOut.horizonRestRemainingSec
          : eyeGuardState.horizonRestActive && eyeGuardState.horizonRestEndsAtMs
            ? Math.max(0, Math.ceil((eyeGuardState.horizonRestEndsAtMs - nowMs) / 1000))
            : EYE_GUARD_REST_DURATION_SEC;

      this.eyeGuardEnabled = eyeGuardState.enabled;
      this.eyeNextBreakSec = nextSec;
      this.eyePromptActive = eyeGuardState.promptActive;
      this.horizonRestActive = eyeGuardState.horizonRestActive;
      this.horizonRestRemainingSec = remSec;
      this.dryEyeAlertActive = eyeGuardState.dryEyeAlertActive;
      this.eyeRestsCompletedToday = eyeGuardState.restsCompletedToday;
    },

    ensureEyeGuardTimer() {
      if (typeof window === 'undefined') return;
      if (!eyeVisibilityBound && typeof document !== 'undefined') {
        eyeVisibilityBound = true;
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && (this.eyeGuardEnabled || this.horizonRestActive)) {
            this.tickEyeGuard();
          }
        });
      }
      const needsTimer = this.eyeGuardEnabled || this.horizonRestActive;
      if (needsTimer && !eyeGuardTimer) {
        eyeGuardTimer = window.setInterval(() => {
          this.tickEyeGuard();
        }, 1000);
      } else if (!needsTimer && eyeGuardTimer) {
        window.clearInterval(eyeGuardTimer);
        eyeGuardTimer = null;
      }
    },

    tickEyeGuard(observedBlinkRate = null) {
      const nowMs = Date.now();
      const res = stepEyeGuardState(eyeGuardState, nowMs, {
        observedBlinkRatePerMin: observedBlinkRate,
      });
      this.syncEyeGuardSnapshot(res);
      if (res.events.includes('eye-break-due') && this.audioCueEnabled) {
        soundEngine.playEyeHorizonCue();
      }
      if (res.events.includes('horizon-rest-complete')) {
        soundEngine.playHorizonRestComplete();
        this.persist();
        this.ensureEyeGuardTimer();
      }
    },

    setEyeGuardEnabled(val) {
      const next = Boolean(val);
      setEyeGuardEnabledState(eyeGuardState, next, Date.now());
      this.syncEyeGuardSnapshot();
      this.persist();
      this.ensureEyeGuardTimer();
    },

    startHorizonRest() {
      startEyeGuardHorizonRest(eyeGuardState, Date.now());
      this.syncEyeGuardSnapshot();
      this.ensureEyeGuardTimer();
      soundEngine.playEyeHorizonCue();
    },

    finishHorizonRest(countCompletion = true) {
      finishEyeGuardHorizonRest(eyeGuardState, Date.now(), countCompletion);
      this.syncEyeGuardSnapshot();
      this.persist();
      this.ensureEyeGuardTimer();
      if (countCompletion) {
        soundEngine.playHorizonRestComplete();
      }
    },

    snoozeEyeGuard(minutes = 5) {
      snoozeEyeGuardState(eyeGuardState, Date.now(), minutes);
      this.syncEyeGuardSnapshot();
    },

    dismissEyePrompt() {
      eyeGuardState.promptActive = false;
      eyeGuardState.nextBreakAtMs = Date.now() + this.eyeIntervalMin * 60 * 1000;
      this.syncEyeGuardSnapshot();
    },

    dismissDryEyeAlert() {
      eyeGuardState.dryEyeAlertActive = false;
      this.dryEyeAlertActive = false;
    },

    getCameraStream() {
      if (this.mode !== 'camera' && !this.calibrating && !this.calibrationGateActive) return null;
      return poseTracker.stream || null;
    },

    setShowCameraPreview(val) {
      this.showCameraPreview = Boolean(val);
      this.persist();
    },

    setPreviewVisible(visible) {
      const next = Boolean(visible);
      if (this.previewVisible === next) return;
      this.previewVisible = next;
      if (this.active) {
        this.startLoop();
      }
    },

    applyDefaultSensitivity(sec) {
      if (this.hasCustomSensitivity) return;
      if ([10, 60, 180].includes(Number(sec))) {
        this.sensitivitySec = Number(sec);
      }
    },

    setSensitivity(sec) {
      if (![10, 60, 180].includes(Number(sec))) return;
      this.sensitivitySec = Number(sec);
      this.hasCustomSensitivity = true;
      this.persist();
    },

    setAudioCueEnabled(val) {
      this.audioCueEnabled = Boolean(val);
      this.persist();
    },

    setSimDrift(driftMode) {
      const valid = ['aligned', 'shoulders', 'neck', 'lean', 'distance'].includes(driftMode)
        ? driftMode
        : 'aligned';
      this.simDrift = valid;
      if (!this.active) {
        this.startSimulatedMonitor(valid);
        return;
      }
      // Give immediate tactile visual response when switching simulated posture
      this.tickSample(0.65);
    },

    /**
     * Inject a saved Multi-Desk Calibration Profile baseline immediately without recalibrating.
     */
    applyDeskProfile(profile) {
      if (!profile || !profile.baseline) return;
      this.baseline = { ...DEFAULT_BASELINE, ...profile.baseline };
      this.activeDeskName = profile.name || 'Main Desk';
      monitorState = createGuardianMonitorState();
      this.sustainedStrainSec = 0;
      this.progressToAlertPct = 0;
      this.alertActive = false;
      this.alertZone = null;
      this.alertRescue = null;
      if (this.active) {
        this.tickSample(0.2);
      }
      this.syncPipPayload();
    },

    buildPipPayload({ statusText = '', resetLabel = '10s Reset' } = {}) {
      const alignmentScore = Math.max(0, 100 - Math.max(this.strainScore, this.screenDistanceCreepPct));
      const zoneLabels = {
        aligned: 'Aligned',
        shoulders: 'Shoulders Rising',
        neck: 'Forward Head',
        lean: 'Asymmetric Lean',
        distance: 'Too Close to Screen',
      };
      const resolvedZone =
        this.screenDistanceStatus === 'too-close' && this.severity === 'aligned'
          ? 'distance'
          : this.dominantZone;
      const resolvedSeverity =
        this.screenDistanceStatus === 'too-close' && this.severity === 'aligned'
          ? 'strain'
          : this.screenDistanceStatus === 'creeping' && this.severity === 'aligned'
            ? 'mild'
            : this.severity;

      return {
        alignmentScore,
        severity: resolvedSeverity,
        statusText: statusText || zoneLabels[resolvedZone] || 'Aligned',
        deskName: this.activeDeskName || 'Main Desk',
        eyeCountdown: this.eyeGuardEnabled ? formatEyeCountdown(this.eyeNextBreakSec) : '20:00',
        blinkRatePerMin: this.blinkRatePerMin,
        resetLabel,
      };
    },

    syncPipPayload() {
      if (this.pipMode === 'document' || this.pipMode === 'video') {
        pipWidget.update(this.buildPipPayload());
      }
    },

    async togglePip({ onReset = null, statusText = '', resetLabel = '10s Reset' } = {}) {
      if (this.pipMode !== 'off') {
        await this.closePip();
        return { mode: 'off' };
      }
      if (!this.active && !this.calibrating && !this.calibrationGateActive) {
        this.startSimulatedMonitor('aligned');
      }
      const res = await pipWidget.open(this.buildPipPayload({ statusText, resetLabel }), {
        onReset,
        onClose: () => {
          this.pipMode = 'off';
        },
      });
      this.pipMode = res.mode || 'dock';
      return res;
    },

    async closePip() {
      await pipWidget.close({ notify: false });
      this.pipMode = 'off';
    },

    /**
     * Open the interactive Posture Calibration wireframe overlay BEFORE starting monitoring.
     * Continuously validates eye alignment, shoulder wireframe framing, and left/right balance,
     * displaying "Ready" only when optimal, balanced posture relative to the laptop is detected.
     */
    async openCalibrationOverlay(requestedMode = 'camera') {
      this.stopMonitor();
      const runId = ++monitorRunId;
      gateReadySamples = [];
      lastGateMetrics = null;
      this.cameraError = '';
      this.calibrationGateActive = true;
      this.calibrationReadiness = evaluateCalibrationReadiness(null);

      if (requestedMode === 'camera') {
        const videoEl = ensureHiddenVideo();
        const res = await poseTracker.initCamera(videoEl);
        if (runId !== monitorRunId || res.cancelled) {
          this.calibrationGateActive = false;
          return false;
        }
        if (res.ok) {
          this.mode = 'camera';
          this.streamReadyVersion += 1;
          this.startCalibrationGateLoop(runId);
          return true;
        }
        // Gracefully fall back to simulated calibration overlay with clear camera notice
        this.cameraError = res.reason || 'Camera unavailable. Previewing interactive Posture Calibration.';
      }

      this.mode = 'simulated';
      this.simCalibrationPreset = 'cam-low';
      this.tickCalibrationGateSample();
      this.startCalibrationGateLoop(runId);
      return true;
    },

    setSimCalibrationPreset(preset) {
      const valid = ['cam-low', 'tilted', 'too-close', 'optimal'].includes(preset)
        ? preset
        : 'optimal';
      this.simCalibrationPreset = valid;
      gateReadySamples = [];
      if (this.calibrationGateActive && this.mode === 'simulated') {
        this.tickCalibrationGateSample();
      }
    },

    startCalibrationGateLoop(runId) {
      if (gateTimer) {
        window.clearInterval(gateTimer);
      }
      gateTimer = window.setInterval(() => {
        if (runId !== monitorRunId || !this.calibrationGateActive) {
          window.clearInterval(gateTimer);
          gateTimer = null;
          return;
        }
        this.tickCalibrationGateSample();
      }, 180);
    },

    tickCalibrationGateSample() {
      if (!this.calibrationGateActive) return;
      wavePhase += 0.25;

      let metrics = null;
      if (this.mode === 'camera') {
        const frame = poseTracker.sampleLandmarks(performance.now(), 0.18);
        this.framingWarning = frame?.framingWarning || '';
        if (frame?.landmarks) {
          this.livePose = extractOverlayPose(frame.landmarks);
          metrics = extractUpperBodyMetrics(frame.landmarks, {
            mirrored: true,
            aspectRatio: frame.aspectRatio ?? 1,
            isFreshFrame: Boolean(frame.isFreshFrame),
            sampleDtSec: frame.sampleDtSec ?? 0.18,
          });
        }
      } else {
        this.framingWarning = '';
        metrics = createSimulatedCalibrationMetrics(this.simCalibrationPreset, wavePhase);
        this.livePose = buildSimulatedOverlayPose(metrics);
      }

      const readiness = evaluateCalibrationReadiness(metrics, {
        framingWarning: this.framingWarning,
      });
      this.calibrationReadiness = readiness;
      this.cameraFraming = readiness.cameraFraming;

      if (readiness.isReady && metrics) {
        lastGateMetrics = metrics;
        gateReadySamples.push(metrics);
        if (gateReadySamples.length > 12) {
          gateReadySamples.shift();
        }
      } else {
        gateReadySamples = [];
      }
    },

    /**
     * Lock the verified balanced neutral baseline and start Posture Guardian monitoring.
     * Strictly requires `calibrationReadiness.isReady === true`.
     */
    confirmCalibrationAndStart() {
      if (!this.calibrationGateActive || !this.calibrationReadiness?.isReady) {
        return false;
      }
      if (gateTimer) {
        window.clearInterval(gateTimer);
        gateTimer = null;
      }

      const samplesToLock =
        gateReadySamples.length > 0
          ? gateReadySamples
          : lastGateMetrics
            ? [lastGateMetrics]
            : [];
      this.baseline = buildNeutralBaseline(samplesToLock);
      try {
        useAlignmentStore().recordExternalVerification({
          level: 'guardian',
          baseline: this.baseline,
          cameraAngleOptimal: true,
        });
      } catch {
        // Ignore if Pinia context is inactive in isolated tests
      }
      this.calibrationGateActive = false;
      this.calibrating = false;
      this.calibrationPct = 100;
      monitorState = createGuardianMonitorState();
      if (this.mode === 'simulated') {
        this.simDrift = 'aligned';
      }
      this.active = true;
      this.tickSample(0.65);
      this.startLoop();
      return true;
    },

    cancelCalibrationOverlay() {
      this.stopMonitor();
    },

    startSimulatedMonitor(initialDrift = null) {
      this.stopMonitor();
      if (initialDrift) {
        this.simDrift = initialDrift;
      }
      this.mode = 'simulated';
      this.cameraError = '';
      this.baseline = { ...DEFAULT_BASELINE };
      monitorState = createGuardianMonitorState();
      this.active = true;
      this.calibrating = false;
      this.calibrationPct = 100;
      this.tickSample(0.65);
      this.startLoop();
    },

    async startCameraMonitor() {
      this.stopMonitor();
      const runId = ++monitorRunId;
      this.cameraError = '';
      this.calibrating = true;
      this.calibrationPct = 0;

      const videoEl = ensureHiddenVideo();
      const res = await poseTracker.initCamera(videoEl);
      if (runId !== monitorRunId || res.cancelled) {
        this.calibrating = false;
        this.calibrationPct = 0;
        return false;
      }

      if (!res.ok) {
        this.calibrating = false;
        this.cameraError = res.reason || 'Camera unavailable. Running Simulated Guardian.';
        this.startSimulatedMonitor('aligned');
        return false;
      }

      this.mode = 'camera';
      this.streamReadyVersion += 1;
      const samples = [];
      let ticks = 0;
      const totalTicks = 12; // ~3 seconds at 250ms per calibration sample

      calibrationTimer = window.setInterval(() => {
        if (runId !== monitorRunId) {
          window.clearInterval(calibrationTimer);
          calibrationTimer = null;
          return;
        }
        ticks += 1;
        this.calibrationPct = Math.min(100, Math.round((ticks / totalTicks) * 100));
        const frame = poseTracker.sampleLandmarks(performance.now(), 0.25);
        this.framingWarning = frame?.framingWarning || '';
        if (frame?.landmarks) {
          this.livePose = extractOverlayPose(frame.landmarks);
          const m = extractUpperBodyMetrics(frame.landmarks, {
            mirrored: true,
            aspectRatio: frame.aspectRatio ?? 1,
            isFreshFrame: Boolean(frame.isFreshFrame),
            sampleDtSec: frame.sampleDtSec ?? 0.25,
          });
          if (m) {
            samples.push(m);
            this.cameraFraming = evaluateCameraFraming(m, { framingWarning: this.framingWarning });
          }
        } else {
          this.cameraFraming = evaluateCameraFraming(null, { framingWarning: this.framingWarning });
        }
        if (ticks >= totalTicks) {
          window.clearInterval(calibrationTimer);
          calibrationTimer = null;
          this.baseline = buildNeutralBaseline(samples);
          this.calibrating = false;
          monitorState = createGuardianMonitorState();
          this.active = true;
          this.startLoop();
        }
      }, 250);

      return true;
    },

    /**
     * Seamless 1-click neutral posture recalibration without tearing down the live webcam stream
     * (useful right after tilting a laptop lid or adjusting chair height).
     */
    recalibrateNeutral() {
      if (this.calibrating) return;
      if (this.mode === 'camera' && poseTracker.stream) {
        if (pollTimer) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        if (calibrationTimer) {
          window.clearInterval(calibrationTimer);
          calibrationTimer = null;
        }
        const runId = ++monitorRunId;
        this.active = false;
        this.calibrating = true;
        this.calibrationPct = 0;
        this.alertActive = false;
        this.sustainedStrainSec = 0;
        this.progressToAlertPct = 0;

        const samples = [];
        let ticks = 0;
        const totalTicks = 12; // ~3 seconds at 250ms per calibration sample
        calibrationTimer = window.setInterval(() => {
          if (runId !== monitorRunId) {
            window.clearInterval(calibrationTimer);
            calibrationTimer = null;
            return;
          }
          ticks += 1;
          this.calibrationPct = Math.min(100, Math.round((ticks / totalTicks) * 100));
          const frame = poseTracker.sampleLandmarks(performance.now(), 0.25);
          this.framingWarning = frame?.framingWarning || '';
          if (frame?.landmarks) {
            this.livePose = extractOverlayPose(frame.landmarks);
            const m = extractUpperBodyMetrics(frame.landmarks, {
              mirrored: true,
              aspectRatio: frame.aspectRatio ?? 1,
              isFreshFrame: Boolean(frame.isFreshFrame),
              sampleDtSec: frame.sampleDtSec ?? 0.25,
            });
            if (m) {
              samples.push(m);
              this.cameraFraming = evaluateCameraFraming(m, { framingWarning: this.framingWarning });
            }
          } else {
            this.cameraFraming = evaluateCameraFraming(null, { framingWarning: this.framingWarning });
          }
          if (ticks >= totalTicks) {
            window.clearInterval(calibrationTimer);
            calibrationTimer = null;
            if (samples.length > 0) {
              this.baseline = buildNeutralBaseline(samples);
            }
            this.calibrating = false;
            monitorState = createGuardianMonitorState();
            this.active = true;
            this.startLoop();
          }
        }, 250);
        return;
      }

      // Simulated mode: brisk 1.5s neutral anchor reset back to aligned baseline
      if (pollTimer) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (calibrationTimer) {
        window.clearInterval(calibrationTimer);
        calibrationTimer = null;
      }
      const runId = ++monitorRunId;
      this.simDrift = 'aligned';
      this.active = false;
      this.calibrating = true;
      this.calibrationPct = 0;
      this.alertActive = false;
      this.sustainedStrainSec = 0;
      this.progressToAlertPct = 0;

      let ticks = 0;
      const totalTicks = 6;
      calibrationTimer = window.setInterval(() => {
        if (runId !== monitorRunId) {
          window.clearInterval(calibrationTimer);
          calibrationTimer = null;
          return;
        }
        ticks += 1;
        this.calibrationPct = Math.min(100, Math.round((ticks / totalTicks) * 100));
        const m = createSimulatedGuardianMetrics(DEFAULT_BASELINE, 'aligned', wavePhase);
        this.livePose = buildSimulatedOverlayPose(m);
        this.cameraFraming = evaluateCameraFraming(m);
        if (ticks >= totalTicks) {
          window.clearInterval(calibrationTimer);
          calibrationTimer = null;
          this.baseline = { ...DEFAULT_BASELINE };
          monitorState = createGuardianMonitorState();
          this.calibrating = false;
          this.active = true;
          this.tickSample(0.65);
          this.startLoop();
        }
      }, 250);
    },

    startLoop() {
      if (pollTimer) {
        window.clearInterval(pollTimer);
      }
      const intervalMs = this.previewVisible ? PREVIEW_SAMPLE_INTERVAL_MS : BG_SAMPLE_INTERVAL_MS;
      pollTimer = window.setInterval(() => {
        this.tickSample(intervalMs / 1000);
      }, intervalMs);
    },

    tickSample(dtSec = 0.65) {
      if (!this.active) return;
      // Pause posture drift alerts while user is actively resting their eyes on the 20s Horizon Rest screen
      if (this.horizonRestActive) return;
      wavePhase += dtSec * 1.4;

      // Low-CPU burst blink cadence check when camera Guardian + Eye Guard are both active
      if (this.mode === 'camera' && this.eyeGuardEnabled) {
        const nowMs = Date.now();
        const burst = stepEyeGuardState(eyeGuardState, nowMs);
        if (burst.shouldSampleBlinkBurst || this.previewVisible) {
          if (!poseTracker.faceLandmarker && !eyeFaceLoadRequested) {
            eyeFaceLoadRequested = true;
            poseTracker.ensureFaceLandmarker().catch(() => {});
          }
          if (poseTracker.faceLandmarker) {
            const faceSample = poseTracker.sampleFaceLandmarks(performance.now(), dtSec);
            const rawEye = extractRawEyeMetrics(faceSample);
            if (rawEye) {
              const blinkOut = stepBlinkDetector(eyeBlinkDetector, rawEye, null, dtSec, nowMs);
              if (typeof blinkOut.blinkRatePerMin === 'number') {
                this.blinkRatePerMin = blinkOut.blinkRatePerMin;
                this.tickEyeGuard(blinkOut.blinkRatePerMin);
              }
            }
          }
        }
      }

      let metrics = null;
      if (this.mode === 'camera') {
        const frame = poseTracker.sampleLandmarks(performance.now(), dtSec);
        this.framingWarning = frame?.framingWarning || '';
        if (frame?.landmarks) {
          this.livePose = extractOverlayPose(frame.landmarks);
          metrics = extractUpperBodyMetrics(frame.landmarks, {
            mirrored: true,
            aspectRatio: frame.aspectRatio ?? 1,
            isFreshFrame: Boolean(frame.isFreshFrame),
            sampleDtSec: frame.sampleDtSec ?? dtSec,
          });
        }
      } else {
        this.framingWarning = '';
        metrics = createSimulatedGuardianMetrics(this.baseline, this.simDrift, wavePhase);
        this.livePose = buildSimulatedOverlayPose(metrics);
      }

      if (!metrics) {
        this.cameraFraming = evaluateCameraFraming(null, { framingWarning: this.framingWarning });
        return;
      }

      this.cameraFraming = evaluateCameraFraming(metrics, { framingWarning: this.framingWarning });
      const evalSample = evaluateGuardianSample(metrics, this.baseline);
      const distEval = evaluateScreenDistanceCreep(metrics, this.baseline);
      this.screenDistanceCreepPct = distEval.distanceCreepPct;
      this.screenDistanceStatus = distEval.status;

      // Blend severe screen-distance creep into the strain pipeline if no higher spine drift exists
      const mergedSample =
        distEval.distanceCreepPct >= 58 && distEval.distanceCreepPct > evalSample.strainScore
          ? {
              ...evalSample,
              strainScore: distEval.distanceCreepPct,
              dominantZone: 'distance',
              severity: 'strain',
            }
          : evalSample;

      const stepped = stepGuardianMonitor(
        monitorState,
        mergedSample,
        dtSec,
        this.sensitivitySec,
        Date.now()
      );

      this.shoulderCreepPct = stepped.shoulderCreepPct;
      this.forwardHeadPct = stepped.forwardHeadPct;
      this.asymmetricLeanPct = stepped.asymmetricLeanPct;
      this.strainScore = Math.max(stepped.strainScore, distEval.status === 'too-close' ? distEval.distanceCreepPct : 0);
      this.dominantZone =
        distEval.status === 'too-close' && distEval.distanceCreepPct >= stepped.strainScore
          ? 'distance'
          : stepped.dominantZone;
      this.severity =
        distEval.status === 'too-close' && stepped.severity === 'aligned'
          ? 'strain'
          : distEval.status === 'creeping' && stepped.severity === 'aligned'
            ? 'mild'
            : stepped.severity;
      this.sustainedStrainSec = stepped.sustainedStrainSec;
      this.progressToAlertPct = stepped.progressToAlertPct;
      this.alertActive = stepped.alertActive;
      this.alertZone = stepped.alertZone;
      this.alertRescue = stepped.alertRescue;

      if (stepped.newEpisode) {
        const epZone =
          distEval.status === 'too-close' && distEval.distanceCreepPct >= stepped.strainScore
            ? 'distance'
            : stepped.newEpisode.zone;
        const taggedEp = {
          ...stepped.newEpisode,
          zone: epZone,
        };
        this.episodes = [taggedEp, ...this.episodes].slice(0, 80);
        this.persist();
        if (this.audioCueEnabled) {
          pianoEngine.playSoftChord('exhale');
        }
      }
      this.syncPipPayload();
    },

    dismissAlert() {
      monitorState.alertActive = false;
      monitorState.sustainedStrainSec = 0;
      this.alertActive = false;
      this.sustainedStrainSec = 0;
      this.progressToAlertPct = 0;
      if (this.mode === 'simulated') {
        this.simDrift = 'aligned';
      }
    },

    stopMonitor() {
      monitorRunId += 1;
      if (pollTimer) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (calibrationTimer) {
        window.clearInterval(calibrationTimer);
        calibrationTimer = null;
      }
      if (gateTimer) {
        window.clearInterval(gateTimer);
        gateTimer = null;
      }
      gateReadySamples = [];
      lastGateMetrics = null;
      if (
        (this.mode === 'camera' || this.calibrating || this.calibrationGateActive) &&
        hiddenVideoEl &&
        poseTracker.videoEl === hiddenVideoEl
      ) {
        poseTracker.stopCamera();
      }
      this.active = false;
      this.calibrating = false;
      this.calibrationGateActive = false;
      this.calibrationReadiness = evaluateCalibrationReadiness(null);
      this.calibrationPct = 0;
      this.framingWarning = '';
      this.cameraFraming = evaluateCameraFraming(null);
      this.streamReadyVersion += 1;
      this.sustainedStrainSec = 0;
      this.progressToAlertPct = 0;
      this.screenDistanceCreepPct = 0;
      this.screenDistanceStatus = 'comfortable';
      this.syncPipPayload();
    },

    logStiffnessCheck({ beforeScore, afterScore, protocolId = 'daily-desk-relief', tensionDropPct = null }) {
      const safeBefore = Math.max(1, Math.min(5, Math.round(Number(beforeScore) || 3)));
      const safeAfter = Math.max(1, Math.min(5, Math.round(Number(afterScore) || 2)));
      const entry = {
        id: `stiff_${Date.now()}`,
        timestampIso: new Date().toISOString(),
        protocolId,
        beforeScore: safeBefore,
        afterScore: safeAfter,
        reliefDelta: safeBefore - safeAfter,
        tensionDropPct: typeof tensionDropPct === 'number' ? tensionDropPct : null,
      };
      this.stiffnessLogs = [entry, ...this.stiffnessLogs].slice(0, 40);
      this.persist();
      return entry;
    },
  },
});
