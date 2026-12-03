/**
 * Physio Hack — 100% Client-Side MediaPipe PoseLandmarker & HandLandmarker + Simulated Posture Tracker
 * Zero video frames ever leave the browser.
 */
import { FaceLandmarker, FilesetResolver, HandLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import { createLandmarkSmoother, stabilizeHandSlots } from './motionFilter.js';

const POSE_DROPOUT_GRACE_MS = 160;
const HAND_DROPOUT_GRACE_MS = 150;
const FACE_DROPOUT_GRACE_MS = 180;
const FACE_INIT_TIMEOUT_MS = 4000;

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm';
const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const BENIGN_TFLITE_INFO_PATTERNS = [
  /^\s*INFO:\s*Created TensorFlow Lite/i,
  /^\s*INFO:\s*.*XNNPACK delegate/i,
];

/**
 * MediaPipe's Emscripten WASM runtime writes benign TensorFlow Lite C++ `INFO:` diagnostics
 * (e.g. "INFO: Created TensorFlow Lite XNNPACK delegate for CPU.") to stderr (`console.error`).
 * Detect only those known informational messages so real runtime errors are never masked.
 */
export function isBenignMediaPipeInfoLog(args) {
  if (!Array.isArray(args) || args.length === 0) return false;
  for (let i = 0; i < args.length; i += 1) {
    const val = args[i];
    if (typeof val === 'string' && BENIGN_TFLITE_INFO_PATTERNS.some((re) => re.test(val))) {
      return true;
    }
  }
  return false;
}

function installMediaPipeLogFilter() {
  if (typeof console === 'undefined' || typeof console.error !== 'function') return;
  if (console.error.__physioHackMediaPipeFiltered) return;

  const originalError = console.error.bind(console);
  const originalInfo = typeof console.info === 'function' ? console.info.bind(console) : null;

  const filteredError = (...args) => {
    if (isBenignMediaPipeInfoLog(args)) {
      if (originalInfo) originalInfo(...args);
      return;
    }
    originalError(...args);
  };
  filteredError.__physioHackMediaPipeFiltered = true;
  console.error = filteredError;
}

installMediaPipeLogFilter();

/**
 * Build a realistic 21-point normalized MediaPipe hand skeleton centered at (cx, cy).
 * side: -1 (left hand on screen), +1 (right hand on screen)
 * curl: 0 (open) .. 1 (soft fist)
 * fan: 0 (relaxed) .. 1 (wide finger bloom)
 * tilt: -1 (wave left) .. +1 (wave right)
 */
function buildSimulatedHand(cx, cy, side, curl, fan, tilt, pinch = 0, tapFinger = null, tapAmount = 0) {
  const angle = tilt * 0.52;
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const palmH = 0.145;

  const toPoint = (lx, ly) => ({
    x: cx + lx * cosA - ly * sinA,
    y: cy + lx * sinA + ly * cosA,
    z: 0,
  });

  const lm = new Array(21);
  // 0: Wrist
  lm[0] = toPoint(0, 0);

  // Thumb (1..4): sits on inner side toward center of screen (-side)
  const thumbDir = -side;
  const thumbSpread = 0.038 + fan * 0.042 - curl * 0.025;
  const thumbLenScale = 1 - curl * 0.44 + fan * 0.14;
  lm[1] = toPoint(thumbDir * 0.036, -0.028);
  lm[2] = toPoint(thumbDir * (0.056 + thumbSpread * 0.35), -0.062);
  lm[3] = toPoint(thumbDir * (0.072 + thumbSpread * 0.72) * thumbLenScale, -0.098 * thumbLenScale);
  const baseThumbTipX = thumbDir * (0.085 + thumbSpread * 1.1) * thumbLenScale;
  const baseThumbTipY = -0.132 * thumbLenScale;

  // Four fingers: Index (5..8), Middle (9..12), Ring (13..16), Pinky (17..20)
  const fingerSpecs = [
    { id: 'index', baseIdx: 5, xBase: -side * 0.044, splay: -side * 0.042, len: 0.138 },
    { id: 'middle', baseIdx: 9, xBase: -side * 0.015, splay: -side * 0.012, len: 0.154 },
    { id: 'ring', baseIdx: 13, xBase: side * 0.015, splay: side * 0.016, len: 0.142 },
    { id: 'pinky', baseIdx: 17, xBase: side * 0.044, splay: side * 0.046, len: 0.114 },
  ];

  const tipLocals = {};

  for (let i = 0; i < fingerSpecs.length; i += 1) {
    const f = fingerSpecs[i];
    const mcpX = f.xBase;
    const mcpY = -palmH * (i === 3 ? 0.92 : 1.0);
    // Extension shrinks smoothly as fingers curl into a soft fist
    const ext = Math.max(0.18, 1 - curl * 0.78 + fan * 0.14);
    const fanOffset = f.splay * (0.35 + fan * 1.45) * (1 - curl * 0.82);

    lm[f.baseIdx] = toPoint(mcpX, mcpY);
    lm[f.baseIdx + 1] = toPoint(mcpX + fanOffset * 0.35, mcpY - f.len * 0.42 * (0.62 + ext * 0.38));
    lm[f.baseIdx + 2] = toPoint(mcpX + fanOffset * 0.72, mcpY - f.len * 0.72 * ext);
    const tipX = mcpX + fanOffset * 1.08;
    const tipY = mcpY - f.len * 1.04 * ext;
    tipLocals[f.id] = { tipIdx: f.baseIdx + 3, x: tipX, y: tipY };
    lm[f.baseIdx + 3] = toPoint(tipX, tipY);
  }

  // Smoothly draw thumb tip (#4) and target finger tip together for pinch or individual finger tap
  const activeFingerId = tapAmount > 0.02 && tapFinger && tipLocals[tapFinger]
    ? tapFinger
    : pinch > 0.01
      ? 'index'
      : null;
  const blend = activeFingerId === tapFinger && tapAmount > 0.02
    ? Math.max(0, Math.min(1, tapAmount))
    : Math.max(0, Math.min(1, pinch));

  if (activeFingerId && blend > 0.01) {
    const target = tipLocals[activeFingerId];
    const meetX = (baseThumbTipX + target.x) * 0.5;
    const meetY = (baseThumbTipY + target.y) * 0.5 + 0.01;
    lm[4] = toPoint(
      baseThumbTipX + (meetX - baseThumbTipX) * blend,
      baseThumbTipY + (meetY - baseThumbTipY) * blend
    );
    lm[target.tipIdx] = toPoint(
      target.x + (meetX - target.x) * blend,
      target.y + (meetY - target.y) * blend
    );
  } else {
    lm[4] = toPoint(baseThumbTipX, baseThumbTipY);
  }

  return lm;
}

export class PoseTracker {
  constructor() {
    this.vision = null;
    this.landmarker = null;
    this.handLandmarker = null;
    this.handLandmarkerLoading = false;
    this.handLandmarkerFailed = false;
    this.faceLandmarker = null;
    this.faceLandmarkerLoading = false;
    this.faceLandmarkerFailed = false;
    this.stream = null;
    this.videoEl = null;
    this.mode = 'simulated'; // 'camera' | 'simulated'
    this.status = 'idle'; // 'idle' | 'loading' | 'ready' | 'error'
    this.errorReason = '';
    this.lastVideoTime = -1;
    this.lastHandVideoTime = -1;
    this.lastFaceVideoTime = -1;
    this.lastPoseTimestampMs = 0;
    this.lastHandTimestampMs = 0;
    this.lastFaceTimestampMs = 0;
    this.lastPoseSampleMs = 0;
    this.lastHandSampleMs = 0;
    this.lastFaceSampleMs = 0;
    this.cameraRequestId = 0;

    // Adaptive One-Euro landmark smoothers & brief dropout coasting state
    this.poseSmoother = createLandmarkSmoother({
      numLandmarks: 33,
      minCutoff: 1.5,
      beta: 3.5,
      dCutoff: 1.0,
    });
    this.handSmoothers = [
      createLandmarkSmoother({ numLandmarks: 21, minCutoff: 2.0, beta: 6.0, dCutoff: 1.0 }),
      createLandmarkSmoother({ numLandmarks: 21, minCutoff: 2.0, beta: 6.0, dCutoff: 1.0 }),
    ];
    this.handSlots = [null, null];
    this.lastSmoothedPose = null;
    this.lastValidPoseMs = 0;
    this.lastSmoothedHands = null;
    this.lastHandSlotIds = [];
    this.lastValidHandsMs = 0;
    this.lastValidFace = null;
    this.lastValidFaceMs = 0;

    // Smooth simulated upper-body, hand, & eye/face state for Keyboard/Mouse Fallback Mode
    this.simTarget = {
      shrug: 0, // -1 (dropped below neutral) .. +1 (shrugged high)
      chestOpen: 0, // 0 .. 1
      chinTuck: 0, // 0 .. 1
      rotation: 0, // -1 .. +1
      breathInhale: false,
      handFist: 0, // 0 .. 1
      handFan: 0, // 0 .. 1
      handPinch: 0, // 0 .. 1
      tapFinger: null, // null | 'index' | 'middle' | 'ring' | 'pinky'
      tapAmount: 0, // 0 .. 1
      wristWave: 0, // -1 .. +1
      handCenterX: 0.5, // 0.15 .. 0.85 (optional pointer steering for Game Room)
      handCenterY: 0.62, // 0.25 .. 0.85
      eyeBlink: 0, // 0 (open) .. 1 (soft closed)
      eyeGazeX: 0, // -1 .. +1
      eyeGazeY: 0, // -1 .. +1
      headYawDeg: 0,
      headPitchDeg: 0,
    };
    this.simCurrent = {
      shrug: 0,
      chestOpen: 0,
      chinTuck: 0,
      rotation: 0,
      handFist: 0,
      handFan: 0,
      handPinch: 0,
      tapFinger: null,
      tapAmount: 0,
      wristWave: 0,
      handCenterX: 0.5,
      handCenterY: 0.62,
      eyeBlink: 0,
      eyeGazeX: 0,
      eyeGazeY: 0,
      headYawDeg: 0,
      headPitchDeg: 0,
    };
  }

  async initCamera(videoElement) {
    const reqId = ++this.cameraRequestId;
    this.videoEl = videoElement;
    this.status = 'loading';
    this.errorReason = '';

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.mode = 'simulated';
      this.status = 'error';
      this.errorReason = 'No webcam API available in this browser. Switched to Simulated Mode.';
      return { ok: false, reason: this.errorReason };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 960 },
          height: { ideal: 540 },
          frameRate: { ideal: 30 },
          facingMode: 'user',
        },
        audio: false,
      });

      // Bail out immediately if stopCamera() or a newer initCamera() superseded this request
      if (reqId !== this.cameraRequestId) {
        stream.getTracks().forEach((track) => track.stop());
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      this.stream = stream;
      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play();
      }

      if (reqId !== this.cameraRequestId) {
        stream.getTracks().forEach((track) => track.stop());
        if (this.stream === stream) {
          this.stream = null;
        }
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      if (!this.vision) {
        this.vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      }

      if (!this.landmarker) {
        try {
          this.landmarker = await PoseLandmarker.createFromOptions(this.vision, {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.55,
            minPosePresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        } catch {
          this.landmarker = await PoseLandmarker.createFromOptions(this.vision, {
            baseOptions: {
              modelAssetPath: POSE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.55,
            minPosePresenceConfidence: 0.55,
            minTrackingConfidence: 0.55,
          });
        }
      }

      if (reqId !== this.cameraRequestId) {
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      this.mode = 'camera';
      this.status = 'ready';
      return { ok: true };
    } catch (err) {
      if (reqId !== this.cameraRequestId) {
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }
      this.stopCamera();
      this.mode = 'simulated';
      this.status = 'error';
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.errorReason = 'Camera permission was declined. You can play right away in Simulated Mode.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.errorReason = 'No webcam detected on this device. Switched to Simulated Keyboard & Mouse Mode.';
      } else {
        this.errorReason = 'Webcam or MediaPipe initialization unavailable. Running in Simulated Mode.';
      }
      return { ok: false, reason: this.errorReason };
    }
  }

  /**
   * Lazily load MediaPipe HandLandmarker only when entering a Hand & Fingers stage in Camera Mode.
   */
  async ensureHandLandmarker() {
    if (this.handLandmarker || this.handLandmarkerLoading || this.handLandmarkerFailed) {
      return Boolean(this.handLandmarker);
    }
    this.handLandmarkerLoading = true;
    try {
      if (!this.vision) {
        this.vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);
      }
      try {
        this.handLandmarker = await HandLandmarker.createFromOptions(this.vision, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.52,
          minHandPresenceConfidence: 0.52,
          minTrackingConfidence: 0.52,
        });
      } catch {
        this.handLandmarker = await HandLandmarker.createFromOptions(this.vision, {
          baseOptions: {
            modelAssetPath: HAND_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.52,
          minHandPresenceConfidence: 0.52,
          minTrackingConfidence: 0.52,
        });
      }
      return true;
    } catch {
      this.handLandmarkerFailed = true;
      return false;
    } finally {
      this.handLandmarkerLoading = false;
    }
  }

  /**
   * Fast webcam + HandLandmarker-only initializer for Hands & Fingers Game Room titles.
   */
  async initHandCamera(videoElement) {
    const reqId = ++this.cameraRequestId;
    this.videoEl = videoElement;
    this.status = 'loading';
    this.errorReason = '';

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.mode = 'simulated';
      this.status = 'error';
      this.errorReason = 'No webcam API available in this browser. Switched to Simulated Mode.';
      return { ok: false, reason: this.errorReason };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 960 },
          height: { ideal: 540 },
          frameRate: { ideal: 30 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (reqId !== this.cameraRequestId) {
        stream.getTracks().forEach((track) => track.stop());
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      this.stream = stream;
      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play();
      }

      if (reqId !== this.cameraRequestId) {
        stream.getTracks().forEach((track) => track.stop());
        if (this.stream === stream) this.stream = null;
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      const handReady = await this.ensureHandLandmarker();
      if (reqId !== this.cameraRequestId) {
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }
      if (!handReady) {
        this.stopCamera();
        this.mode = 'simulated';
        this.status = 'error';
        this.errorReason = 'Hand tracking model could not initialize. Switched to Simulated Mode.';
        return { ok: false, reason: this.errorReason };
      }

      this.mode = 'camera';
      this.status = 'ready';
      return { ok: true };
    } catch (err) {
      if (reqId !== this.cameraRequestId) {
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }
      this.stopCamera();
      this.mode = 'simulated';
      this.status = 'error';
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.errorReason = 'Camera permission was declined. You can play right away in Simulated Mode.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.errorReason = 'No webcam detected on this device. Switched to Simulated Keyboard & Mouse Mode.';
      } else {
        this.errorReason = 'Webcam or hand tracking unavailable. Running in Simulated Mode.';
      }
      return { ok: false, reason: this.errorReason };
    }
  }

  /**
   * Lazily load MediaPipe FaceLandmarker (with eye blendshapes) only when needed for Eye Reset,
   * Horizon Lantern Gaze, or opt-in Eye Guard blink burst sampling.
   * Uses GPU -> CPU fallback with a 4-second timeout guard so slow connections gracefully fall back.
   */
  async ensureFaceLandmarker() {
    if (this.faceLandmarker || this.faceLandmarkerLoading || this.faceLandmarkerFailed) {
      return Boolean(this.faceLandmarker);
    }
    this.faceLandmarkerLoading = true;
    const withTimeout = (promise, ms) =>
      Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('FaceLandmarker timeout')), ms)),
      ]);
    try {
      if (!this.vision) {
        this.vision = await withTimeout(FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL), FACE_INIT_TIMEOUT_MS);
      }
      try {
        this.faceLandmarker = await withTimeout(
          FaceLandmarker.createFromOptions(this.vision, {
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            outputFaceBlendshapes: true,
            numFaces: 1,
            minFaceDetectionConfidence: 0.5,
            minFacePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
          FACE_INIT_TIMEOUT_MS
        );
      } catch {
        this.faceLandmarker = await withTimeout(
          FaceLandmarker.createFromOptions(this.vision, {
            baseOptions: {
              modelAssetPath: FACE_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            outputFaceBlendshapes: true,
            numFaces: 1,
            minFaceDetectionConfidence: 0.5,
            minFacePresenceConfidence: 0.5,
            minTrackingConfidence: 0.5,
          }),
          FACE_INIT_TIMEOUT_MS
        );
      }
      return true;
    } catch {
      this.faceLandmarkerFailed = true;
      return false;
    } finally {
      this.faceLandmarkerLoading = false;
    }
  }

  /**
   * Fast webcam + FaceLandmarker-only initializer for Digital Eye Reset & Horizon Lantern Gaze.
   */
  async initFaceCamera(videoElement) {
    const reqId = ++this.cameraRequestId;
    this.videoEl = videoElement;
    this.status = 'loading';
    this.errorReason = '';

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.mode = 'simulated';
      this.status = 'error';
      this.errorReason = 'No webcam API available in this browser. Running in Guided Camera-Free Mode.';
      return { ok: false, reason: this.errorReason };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 960 },
          height: { ideal: 540 },
          frameRate: { ideal: 30 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (reqId !== this.cameraRequestId) {
        stream.getTracks().forEach((track) => track.stop());
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      this.stream = stream;
      if (this.videoEl) {
        this.videoEl.srcObject = stream;
        await this.videoEl.play();
      }

      if (reqId !== this.cameraRequestId) {
        stream.getTracks().forEach((track) => track.stop());
        if (this.stream === stream) this.stream = null;
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }

      const faceReady = await this.ensureFaceLandmarker();
      if (reqId !== this.cameraRequestId) {
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }
      if (!faceReady) {
        this.stopCamera();
        this.mode = 'simulated';
        this.status = 'error';
        this.errorReason = 'Eye tracking model unavailable. Switched smoothly to Guided Camera-Free Mode.';
        return { ok: false, reason: this.errorReason };
      }

      this.mode = 'camera';
      this.status = 'ready';
      return { ok: true };
    } catch (err) {
      if (reqId !== this.cameraRequestId) {
        return { ok: false, cancelled: true, reason: 'Camera startup cancelled.' };
      }
      this.stopCamera();
      this.mode = 'simulated';
      this.status = 'error';
      const name = err?.name || '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        this.errorReason = 'Camera permission was declined. You can continue right away in Guided Mode.';
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        this.errorReason = 'No webcam detected on this device. Running in Guided Camera-Free Mode.';
      } else {
        this.errorReason = 'Webcam or eye tracking unavailable. Running in Guided Camera-Free Mode.';
      }
      return { ok: false, reason: this.errorReason };
    }
  }

  enableSimulatedMode() {
    this.stopCamera();
    this.mode = 'simulated';
    this.status = 'ready';
    this.errorReason = '';
  }

  resetTrackingFilters() {
    this.poseSmoother.reset();
    this.handSmoothers[0].reset();
    this.handSmoothers[1].reset();
    this.handSlots = [null, null];
    this.lastSmoothedPose = null;
    this.lastValidPoseMs = 0;
    this.lastSmoothedHands = null;
    this.lastHandSlotIds = [];
    this.lastValidHandsMs = 0;
    this.lastValidFace = null;
    this.lastValidFaceMs = 0;
    this.lastPoseSampleMs = 0;
    this.lastHandSampleMs = 0;
    this.lastFaceSampleMs = 0;
  }

  getVideoAspectRatio() {
    const w = this.videoEl?.videoWidth || 0;
    const h = this.videoEl?.videoHeight || 0;
    if (w > 0 && h > 0) {
      return Math.max(0.5, Math.min(3.0, w / h));
    }
    return 16 / 9;
  }

  stopCamera() {
    this.cameraRequestId += 1;
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
    }
    this.lastVideoTime = -1;
    this.lastHandVideoTime = -1;
    this.lastFaceVideoTime = -1;
    this.resetTrackingFilters();
  }

  setSimulatedInput(partial) {
    Object.assign(this.simTarget, partial);
  }

  /**
   * Sample 21-point hand landmarks for Hand & Fingers tension release stages.
   * Uses live MediaPipe HandLandmarker in camera mode or smooth dual-hand kinematics in Simulated Mode.
   */
  sampleHandLandmarks(nowMs, dtSec = 0.016) {
    if (
      this.mode === 'camera' &&
      this.videoEl &&
      this.videoEl.readyState >= 2
    ) {
      const aspectRatio = this.getVideoAspectRatio();
      if (!this.handLandmarker && !this.handLandmarkerLoading && !this.handLandmarkerFailed) {
        this.ensureHandLandmarker();
      }
      if (this.handLandmarker && this.videoEl.currentTime !== this.lastHandVideoTime) {
        this.lastHandVideoTime = this.videoEl.currentTime;
        const tsMs = Math.max(this.lastHandTimestampMs + 1, Math.round(nowMs));
        this.lastHandTimestampMs = tsMs;
        const sampleDtSec =
          this.lastHandSampleMs > 0
            ? Math.max(0.016, Math.min(0.25, (nowMs - this.lastHandSampleMs) / 1000))
            : Math.max(0.016, Math.min(0.1, dtSec));
        this.lastHandSampleMs = nowMs;

        try {
          const result = this.handLandmarker.detectForVideo(this.videoEl, tsMs);
          if (result?.landmarks?.length > 0) {
            const { orderedHands, slotAssignments, nextPrevSlots } = stabilizeHandSlots(
              result.landmarks,
              result.handedness,
              this.handSlots,
              { mirrored: true }
            );
            this.handSlots = nextPrevSlots;
            const smoothedHands = orderedHands.map((lm, idx) => {
              const slotId = slotAssignments[idx]?.slotId ?? idx;
              const smoother = this.handSmoothers[slotId] || this.handSmoothers[0];
              return smoother.filter(lm, sampleDtSec);
            });
            const slotIds = slotAssignments.map((s) => s.slotId);
            this.lastSmoothedHands = smoothedHands;
            this.lastHandSlotIds = slotIds;
            this.lastValidHandsMs = nowMs;
            return {
              hands: smoothedHands,
              slotIds,
              source: 'camera',
              aspectRatio,
              isFreshFrame: true,
              sampleDtSec,
              framingWarning: '',
            };
          }
          // Brief grace coasting on 1-3 dropped camera frames to avoid flicker & velocity resets
          if (this.lastSmoothedHands && nowMs - this.lastValidHandsMs <= HAND_DROPOUT_GRACE_MS) {
            return {
              hands: this.lastSmoothedHands,
              slotIds: this.lastHandSlotIds,
              source: 'camera',
              aspectRatio,
              isFreshFrame: false,
              sampleDtSec,
              framingWarning: '',
            };
          }
          this.handSmoothers[0].reset();
          this.handSmoothers[1].reset();
          this.handSlots = [null, null];
          this.lastSmoothedHands = null;
          this.lastHandSlotIds = [];
          return {
            hands: [],
            slotIds: [],
            source: 'camera',
            aspectRatio,
            isFreshFrame: true,
            sampleDtSec,
            framingWarning: 'Raise one or both open palms in front of the camera.',
          };
        } catch {
          return {
            hands: this.lastSmoothedHands || [],
            slotIds: this.lastHandSlotIds,
            source: 'camera',
            aspectRatio,
            isFreshFrame: false,
            sampleDtSec,
            framingWarning: '',
          };
        }
      }
      return {
        hands: null,
        slotIds: this.lastHandSlotIds,
        source: 'camera',
        aspectRatio,
        isFreshFrame: false,
        sampleDtSec: dtSec,
        framingWarning: '',
      };
    }

    // Smooth simulated hand damping
    const damp = Math.min(1, dtSec * 4.8);
    this.simCurrent.handFist += (this.simTarget.handFist - this.simCurrent.handFist) * damp;
    this.simCurrent.handFan += (this.simTarget.handFan - this.simCurrent.handFan) * damp;
    this.simCurrent.handPinch += (this.simTarget.handPinch - this.simCurrent.handPinch) * Math.min(1, dtSec * 8.5);
    if (this.simTarget.tapFinger) {
      this.simCurrent.tapFinger = this.simTarget.tapFinger;
    }
    const targetTapAmt = this.simTarget.tapFinger ? 1 : 0;
    this.simCurrent.tapAmount += (targetTapAmt - this.simCurrent.tapAmount) * Math.min(1, dtSec * 12.0);
    if (this.simCurrent.tapAmount < 0.02 && !this.simTarget.tapFinger) {
      this.simCurrent.tapFinger = null;
    }
    this.simCurrent.wristWave += (this.simTarget.wristWave - this.simCurrent.wristWave) * damp;
    this.simCurrent.handCenterX += (this.simTarget.handCenterX - this.simCurrent.handCenterX) * Math.min(1, dtSec * 7.0);
    this.simCurrent.handCenterY += (this.simTarget.handCenterY - this.simCurrent.handCenterY) * Math.min(1, dtSec * 7.0);

    const idleFloat = Math.sin(nowMs * 0.0016) * 0.006;
    const offsetX = (this.simCurrent.handCenterX - 0.5) * 0.72;
    const baseY = this.simCurrent.handCenterY + 0.04;
    const leftHand = buildSimulatedHand(
      Math.max(0.14, Math.min(0.68, 0.3 + offsetX)),
      baseY + idleFloat,
      -1,
      this.simCurrent.handFist,
      this.simCurrent.handFan,
      this.simCurrent.wristWave,
      this.simCurrent.handPinch,
      this.simCurrent.tapFinger,
      this.simCurrent.tapAmount
    );
    const rightHand = buildSimulatedHand(
      Math.max(0.32, Math.min(0.86, 0.7 + offsetX)),
      baseY - idleFloat,
      1,
      this.simCurrent.handFist,
      this.simCurrent.handFan,
      this.simCurrent.wristWave,
      this.simCurrent.handPinch,
      this.simCurrent.tapFinger,
      this.simCurrent.tapAmount
    );

    return {
      hands: [leftHand, rightHand],
      slotIds: [0, 1],
      source: 'simulated',
      aspectRatio: 1,
      isFreshFrame: true,
      sampleDtSec: dtSec,
      framingWarning: '',
    };
  }

  /**
   * Detect landmarks from webcam video or generate smooth biomechanically accurate
   * simulated landmarks when running in Simulated Keyboard/Mouse Mode.
   */
  sampleLandmarks(nowMs, dtSec = 0.016) {
    if (
      this.mode === 'camera' &&
      this.landmarker &&
      this.videoEl &&
      this.videoEl.readyState >= 2
    ) {
      const aspectRatio = this.getVideoAspectRatio();
      if (this.videoEl.currentTime !== this.lastVideoTime) {
        this.lastVideoTime = this.videoEl.currentTime;
        const tsMs = Math.max(this.lastPoseTimestampMs + 1, Math.round(nowMs));
        this.lastPoseTimestampMs = tsMs;
        const sampleDtSec =
          this.lastPoseSampleMs > 0
            ? Math.max(0.016, Math.min(0.35, (nowMs - this.lastPoseSampleMs) / 1000))
            : Math.max(0.016, Math.min(0.25, dtSec));
        this.lastPoseSampleMs = nowMs;

        try {
          const result = this.landmarker.detectForVideo(this.videoEl, tsMs);
          if (result?.landmarks?.length > 0) {
            const rawLm = result.landmarks[0];
            const lm = this.poseSmoother.filter(rawLm, sampleDtSec);
            this.lastSmoothedPose = lm;
            this.lastValidPoseMs = nowMs;
            // Check framing quality: ensure both shoulders are visible and centered reasonably
            const ls = lm[11];
            const rs = lm[12];
            const lowConfidence = (ls?.visibility ?? 1) < 0.5 || (rs?.visibility ?? 1) < 0.5;
            return {
              landmarks: lm,
              source: 'camera',
              aspectRatio,
              isFreshFrame: true,
              sampleDtSec,
              framingWarning: lowConfidence
                ? 'Step slightly back or brighten lighting so both shoulders stay visible.'
                : '',
            };
          }
          // Brief grace coasting on transient frame blur
          if (this.lastSmoothedPose && nowMs - this.lastValidPoseMs <= POSE_DROPOUT_GRACE_MS) {
            return {
              landmarks: this.lastSmoothedPose,
              source: 'camera',
              aspectRatio,
              isFreshFrame: false,
              sampleDtSec,
              framingWarning: '',
            };
          }
          this.poseSmoother.reset();
          this.lastSmoothedPose = null;
          return {
            landmarks: null,
            source: 'camera',
            aspectRatio,
            isFreshFrame: true,
            sampleDtSec,
            framingWarning: 'Align your head and shoulders within the center frame.',
          };
        } catch {
          return {
            landmarks: this.lastSmoothedPose,
            source: 'camera',
            aspectRatio,
            isFreshFrame: false,
            sampleDtSec,
            framingWarning: '',
          };
        }
      }
      return {
        landmarks: null,
        source: 'camera',
        aspectRatio,
        isFreshFrame: false,
        sampleDtSec: dtSec,
        framingWarning: '',
      };
    }

    // Simulated smooth kinematic interpolation (gentle damping unless user taps wildly)
    const damp = Math.min(1, dtSec * 4.2);
    this.simCurrent.shrug += (this.simTarget.shrug - this.simCurrent.shrug) * damp;
    this.simCurrent.chestOpen += (this.simTarget.chestOpen - this.simCurrent.chestOpen) * damp;
    this.simCurrent.chinTuck += (this.simTarget.chinTuck - this.simCurrent.chinTuck) * damp;
    this.simCurrent.rotation += (this.simTarget.rotation - this.simCurrent.rotation) * damp;

    const breathSubtle = Math.sin(nowMs * 0.0012) * 0.004;
    const baseShoulderY = 0.56 - this.simCurrent.shrug * 0.055 + breathSubtle;
    const baseHalfW = 0.14 * (1 - Math.abs(this.simCurrent.rotation) * 0.14);
    const elbowSpread = 1.15 + this.simCurrent.chestOpen * 0.48;
    const noseX = 0.5 + this.simCurrent.rotation * 0.045;
    const noseY = 0.36 - this.simCurrent.chinTuck * 0.028 + breathSubtle * 0.5;
    const noseZ = -0.05 + this.simCurrent.chinTuck * 0.05;

    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.6, z: 0, visibility: 0.99 }));
    // Nose, Eyes & Ears
    lm[0] = { x: noseX, y: noseY, z: noseZ, visibility: 0.99 };
    lm[2] = { x: noseX - 0.026, y: noseY - 0.022, z: noseZ, visibility: 0.98 };
    lm[5] = { x: noseX + 0.026, y: noseY - 0.022, z: noseZ, visibility: 0.98 };
    lm[7] = { x: noseX - 0.052, y: noseY + 0.006, z: 0, visibility: 0.98 };
    lm[8] = { x: noseX + 0.052, y: noseY + 0.006, z: 0, visibility: 0.98 };
    // Shoulders
    lm[11] = {
      x: 0.5 - baseHalfW,
      y: baseShoulderY,
      z: this.simCurrent.rotation * 0.14,
      visibility: 0.99,
    };
    lm[12] = {
      x: 0.5 + baseHalfW,
      y: baseShoulderY,
      z: -this.simCurrent.rotation * 0.14,
      visibility: 0.99,
    };
    // Elbows (flare gently out & slightly back for W-retraction)
    const elbowHalf = baseHalfW * elbowSpread;
    const elbowY = baseShoulderY + 0.19 - this.simCurrent.chestOpen * 0.04;
    lm[13] = { x: 0.5 - elbowHalf, y: elbowY, z: this.simCurrent.chestOpen * 0.06, visibility: 0.99 };
    lm[14] = { x: 0.5 + elbowHalf, y: elbowY, z: this.simCurrent.chestOpen * 0.06, visibility: 0.99 };
    // Wrists (rise into "W" posture when chest opens)
    const wristY = elbowY - 0.06 - this.simCurrent.chestOpen * 0.14;
    lm[15] = { x: 0.5 - elbowHalf * (0.9 + this.simCurrent.chestOpen * 0.18), y: wristY, z: 0, visibility: 0.98 };
    lm[16] = { x: 0.5 + elbowHalf * (0.9 + this.simCurrent.chestOpen * 0.18), y: wristY, z: 0, visibility: 0.98 };
    // Hips
    lm[23] = { x: 0.5 - baseHalfW * 0.72, y: 0.88, z: 0, visibility: 0.95 };
    lm[24] = { x: 0.5 + baseHalfW * 0.72, y: 0.88, z: 0, visibility: 0.95 };

    return {
      landmarks: lm,
      source: 'simulated',
      aspectRatio: 1,
      isFreshFrame: true,
      sampleDtSec: dtSec,
      framingWarning: '',
    };
  }

  /**
   * Sample MediaPipe FaceLandmarker + eye blendshapes in Camera Mode,
   * or smooth simulated eye blink/gaze/head telemetry in Guided/Simulated Mode.
   */
  sampleFaceLandmarks(nowMs, dtSec = 0.016) {
    if (this.mode === 'camera' && this.videoEl && this.videoEl.readyState >= 2) {
      const aspectRatio = this.getVideoAspectRatio();
      if (!this.faceLandmarker && !this.faceLandmarkerLoading && !this.faceLandmarkerFailed) {
        this.ensureFaceLandmarker();
      }
      if (this.faceLandmarker && this.videoEl.currentTime !== this.lastFaceVideoTime) {
        this.lastFaceVideoTime = this.videoEl.currentTime;
        const tsMs = Math.max(this.lastFaceTimestampMs + 1, Math.round(nowMs));
        this.lastFaceTimestampMs = tsMs;
        const sampleDtSec =
          this.lastFaceSampleMs > 0
            ? Math.max(0.016, Math.min(0.35, (nowMs - this.lastFaceSampleMs) / 1000))
            : Math.max(0.016, Math.min(0.25, dtSec));
        this.lastFaceSampleMs = nowMs;

        try {
          const result = this.faceLandmarker.detectForVideo(this.videoEl, tsMs);
          if (result?.faceLandmarks?.length > 0) {
            const payload = {
              faceLandmarks: result.faceLandmarks[0],
              blendshapes: result.faceBlendshapes || null,
              source: 'camera',
              aspectRatio,
              isFreshFrame: true,
              sampleDtSec,
              framingWarning: '',
            };
            this.lastValidFace = payload;
            this.lastValidFaceMs = nowMs;
            return payload;
          }
          if (this.lastValidFace && nowMs - this.lastValidFaceMs <= FACE_DROPOUT_GRACE_MS) {
            return {
              ...this.lastValidFace,
              isFreshFrame: false,
              sampleDtSec,
            };
          }
          this.lastValidFace = null;
          return {
            faceLandmarks: null,
            blendshapes: null,
            source: 'camera',
            aspectRatio,
            isFreshFrame: true,
            sampleDtSec,
            framingWarning: 'Center your face gently in soft light.',
          };
        } catch {
          return this.lastValidFace
            ? { ...this.lastValidFace, isFreshFrame: false, sampleDtSec }
            : {
                faceLandmarks: null,
                blendshapes: null,
                source: 'camera',
                aspectRatio,
                isFreshFrame: false,
                sampleDtSec,
                framingWarning: '',
              };
        }
      }
      return this.lastValidFace
        ? { ...this.lastValidFace, isFreshFrame: false, sampleDtSec: dtSec }
        : {
            faceLandmarks: null,
            blendshapes: null,
            source: 'camera',
            aspectRatio,
            isFreshFrame: false,
            sampleDtSec: dtSec,
            framingWarning: '',
          };
    }

    // Smooth simulated eye blink & gaze response for Camera-Free Guided Mode
    const blinkDamp = Math.min(1, dtSec * 9.5);
    const gazeDamp = Math.min(1, dtSec * 6.5);
    this.simCurrent.eyeBlink += (this.simTarget.eyeBlink - this.simCurrent.eyeBlink) * blinkDamp;
    this.simCurrent.eyeGazeX += (this.simTarget.eyeGazeX - this.simCurrent.eyeGazeX) * gazeDamp;
    this.simCurrent.eyeGazeY += (this.simTarget.eyeGazeY - this.simCurrent.eyeGazeY) * gazeDamp;
    this.simCurrent.headYawDeg += (this.simTarget.headYawDeg - this.simCurrent.headYawDeg) * gazeDamp;
    this.simCurrent.headPitchDeg += (this.simTarget.headPitchDeg - this.simCurrent.headPitchDeg) * gazeDamp;

    const gx = Math.max(-1, Math.min(1, this.simCurrent.eyeGazeX));
    const gy = Math.max(-1, Math.min(1, this.simCurrent.eyeGazeY));
    const bVal = Math.max(0, Math.min(1, this.simCurrent.eyeBlink));

    return {
      faceLandmarks: null,
      blendshapes: {
        eyeBlinkLeft: bVal,
        eyeBlinkRight: bVal,
        eyeLookOutLeft: gx < 0 ? Math.abs(gx) * 0.72 : 0,
        eyeLookInRight: gx < 0 ? Math.abs(gx) * 0.72 : 0,
        eyeLookInLeft: gx > 0 ? gx * 0.72 : 0,
        eyeLookOutRight: gx > 0 ? gx * 0.72 : 0,
        eyeLookUpLeft: gy < 0 ? Math.abs(gy) * 0.68 : 0,
        eyeLookUpRight: gy < 0 ? Math.abs(gy) * 0.68 : 0,
        eyeLookDownLeft: gy > 0 ? gy * 0.68 : 0,
        eyeLookDownRight: gy > 0 ? gy * 0.68 : 0,
      },
      headYawDeg: this.simCurrent.headYawDeg,
      headPitchDeg: this.simCurrent.headPitchDeg,
      source: 'simulated',
      aspectRatio: 1,
      isFreshFrame: true,
      sampleDtSec: dtSec,
      framingWarning: '',
    };
  }

  dispose() {
    this.stopCamera();
    if (this.landmarker) {
      try {
        this.landmarker.close();
      } catch {
        // Ignore cleanup errors
      }
      this.landmarker = null;
    }
    if (this.handLandmarker) {
      try {
        this.handLandmarker.close();
      } catch {
        // Ignore cleanup errors
      }
      this.handLandmarker = null;
    }
    if (this.faceLandmarker) {
      try {
        this.faceLandmarker.close();
      } catch {
        // Ignore cleanup errors
      }
      this.faceLandmarker = null;
    }
  }
}

export const poseTracker = new PoseTracker();
