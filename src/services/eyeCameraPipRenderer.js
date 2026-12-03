/**
 * Physio Hack — Real-Time Eye Monitor & Mirrored Eye-Tracking Canvas Renderer
 * Pure JavaScript + HTML5 Canvas 2D helper shared across EyeMonitorOverlay, GameCanvas, and Horizon Lantern Gaze.
 *
 * Capabilities:
 * - Auto-centered Eye-Zoom crop around both eyes (33..263 + 468/473 irises) or Full-Face mirrored feed
 * - Pixel-accurate eyelid contour rings, iris centers, and live directional gaze vector arrows
 * - Integrated 60fps Gaze Quadrant Radar + Left/Right Blink Closure aperture bars
 * - Graceful Simulated Gaze Monitor visualizer when running without a webcam
 */

// Compact MediaPipe FaceMesh eyelid rings (subject right eye & subject left eye)
const RIGHT_EYE_CONTOUR = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const LEFT_EYE_CONTOUR = [362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382];

function clamp(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/**
 * Compute a clean source crop rectangle in raw video pixel coordinates focused tightly on both eyes.
 * Falls back cleanly to a full-frame cover crop when face landmarks are unavailable.
 */
export function computeEyeZoomCrop(faceLandmarks, videoW = 640, videoH = 480, targetAspect = 16 / 10) {
  const vw = Math.max(1, Number(videoW) || 640);
  const vh = Math.max(1, Number(videoH) || 480);
  const aspect = Math.max(0.5, Number(targetAspect) || 1.6);

  // Full-frame cover crop fallback
  const computeFullCoverCrop = () => {
    const vidAspect = vw / vh;
    let sw = vw;
    let sh = vh;
    if (vidAspect > aspect) {
      sw = vh * aspect;
    } else {
      sh = vw / aspect;
    }
    return {
      sx: (vw - sw) * 0.5,
      sy: (vh - sh) * 0.5,
      sw,
      sh,
      isZoomed: false,
    };
  };

  if (!Array.isArray(faceLandmarks) || faceLandmarks.length < 390) {
    return computeFullCoverCrop();
  }

  const rOuter = faceLandmarks[33];
  const rInner = faceLandmarks[133];
  const lInner = faceLandmarks[362];
  const lOuter = faceLandmarks[263];
  if (!rOuter || !rInner || !lInner || !lOuter) {
    return computeFullCoverCrop();
  }

  const minX = Math.min(rOuter.x, rInner.x, lInner.x, lOuter.x) * vw;
  const maxX = Math.max(rOuter.x, rInner.x, lInner.x, lOuter.x) * vw;
  const centerX = (minX + maxX) * 0.5;
  const centerY = ((rOuter.y + rInner.y + lInner.y + lOuter.y) * 0.25) * vh;

  const eyeSpanPx = Math.max(vw * 0.14, maxX - minX);
  // Frame ~2.25x binocular span so both eyes, brows, and gaze arrows have generous breathing room
  let sw = clamp(eyeSpanPx * 2.25, vw * 0.30, vw);
  let sh = sw / aspect;
  if (sh > vh) {
    sh = vh;
    sw = Math.min(vw, sh * aspect);
  }

  const sx = clamp(centerX - sw * 0.5, 0, Math.max(0, vw - sw));
  const sy = clamp(centerY - sh * 0.5, 0, Math.max(0, vh - sh));

  return {
    sx,
    sy,
    sw,
    sh,
    isZoomed: true,
  };
}

/**
 * Convert normalized screen-space gaze (-1..+1) into a calm semantic direction key.
 */
export function describeGazeDirection(gazeX = 0, gazeY = 0, deadzone = 0.22) {
  const gx = clamp(gazeX, -1, 1);
  const gy = clamp(gazeY, -1, 1);
  const dz = Math.max(0.05, Number(deadzone) || 0.22);

  const horiz = gx <= -dz ? 'left' : gx >= dz ? 'right' : '';
  const vert = gy <= -dz ? 'up' : gy >= dz ? 'down' : '';

  if (vert && horiz) return `${vert}-${horiz}`;
  if (horiz) return horiz;
  if (vert) return vert;
  return 'center';
}

/**
 * Draw a crisp directional gaze vector arrow from an iris center.
 */
function drawGazeVectorArrow(ctx, x, y, gazeX, gazeY, lengthPx, color) {
  const mag = Math.hypot(gazeX, gazeY);
  if (mag < 0.08) return;

  const dx = clamp(gazeX, -1, 1) * lengthPx;
  const dy = clamp(gazeY, -1, 1) * lengthPx * 0.85;
  const tx = x + dx;
  const ty = y + dy;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tx, ty);
  ctx.stroke();

  // Crisp arrowhead
  const angle = Math.atan2(ty - y, tx - x);
  const headLen = 5.5;
  ctx.beginPath();
  ctx.moveTo(tx, ty);
  ctx.lineTo(tx - headLen * Math.cos(angle - Math.PI / 6), ty - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(tx - headLen * Math.cos(angle + Math.PI / 6), ty - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw live eyelid contours + iris tracking rings + optional gaze vector arrows
 * mapped cleanly onto a mirrored video rect (supports both full-bleed & cropped eye-zoom).
 */
export function drawFaceEyeOverlay(
  ctx,
  faceLandmarks,
  transform,
  {
    mirrored = true,
    blinkDepth = 0,
    headStill = true,
    scale = 1,
    gazeX = 0,
    gazeY = 0,
    showGazeVectors = false,
  } = {}
) {
  if (!ctx || !Array.isArray(faceLandmarks) || faceLandmarks.length < 390) return;

  const { drawX, drawY, drawW, drawH, mapPoint } = transform;
  const toCanvas =
    typeof mapPoint === 'function'
      ? mapPoint
      : (pt) => ({
          x: drawX + (mirrored ? 1 - pt.x : pt.x) * drawW,
          y: drawY + pt.y * drawH,
        });

  const isClosing = blinkDepth >= 0.45;
  const contourColor = isClosing
    ? 'rgba(251, 191, 36, 0.94)'
    : headStill
      ? 'rgba(52, 211, 153, 0.90)'
      : 'rgba(251, 191, 36, 0.88)';

  ctx.save();
  ctx.strokeStyle = contourColor;
  ctx.lineWidth = Math.max(1.2, 1.55 * scale);

  const drawLoop = (indices) => {
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < indices.length; i += 1) {
      const pt = faceLandmarks[indices[i]];
      if (!pt) continue;
      const mapped = toCanvas(pt);
      if (!started) {
        ctx.moveTo(mapped.x, mapped.y);
        started = true;
      } else {
        ctx.lineTo(mapped.x, mapped.y);
      }
    }
    if (started) {
      ctx.closePath();
      ctx.stroke();
    }
  };

  drawLoop(RIGHT_EYE_CONTOUR);
  drawLoop(LEFT_EYE_CONTOUR);

  // Draw glowing 478-mesh iris centers (468 = subject right iris, 473 = subject left iris)
  if (faceLandmarks.length >= 474 && blinkDepth < 0.72) {
    const irises = [faceLandmarks[468], faceLandmarks[473]];
    for (let i = 0; i < irises.length; i += 1) {
      const iris = irises[i];
      if (!iris) continue;
      const mapped = toCanvas(iris);

      if (showGazeVectors) {
        drawGazeVectorArrow(
          ctx,
          mapped.x,
          mapped.y,
          gazeX,
          gazeY,
          Math.max(16, 22 * scale),
          'rgba(254, 240, 138, 0.92)'
        );
      }

      ctx.strokeStyle = 'rgba(254, 240, 138, 0.94)';
      ctx.lineWidth = Math.max(1.3, 1.5 * scale);
      ctx.beginPath();
      ctx.arc(mapped.x, mapped.y, Math.max(4, 5.2 * scale), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(mapped.x, mapped.y, Math.max(2, 2.5 * scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw simulated twin-eye gaze preview inside Eye Monitor when running in Guided / No-Webcam Mode.
 */
function drawSimulatedEyeMonitorBg(ctx, width, height, { gazeX, gazeY, blinkLeft, blinkRight, headStill }) {
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#07131A');
  bg.addColorStop(1, '#0C1E27');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle calibration grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(width * 0.5, 10);
  ctx.lineTo(width * 0.5, height - 10);
  ctx.moveTo(10, height * 0.46);
  ctx.lineTo(width - 10, height * 0.46);
  ctx.stroke();

  const cy = height * 0.46;
  const eyeGap = width * 0.21;
  const halfW = width * 0.145;
  const maxH = height * 0.145;
  const gx = clamp(gazeX, -1, 1);
  const gy = clamp(gazeY, -1, 1);

  const drawSimEye = (ex, closure) => {
    const c = clamp(closure, 0, 1);
    const openH = Math.max(2, (1 - c * 0.92) * maxH);
    const isClosing = c >= 0.48;
    const strokeCol = isClosing ? '#FBBF24' : headStill ? '#34D399' : '#FBBF24';

    // Eyebrow
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.30)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - halfW * 0.85, cy - maxH - 10);
    ctx.quadraticCurveTo(ex, cy - maxH - 17, ex + halfW * 0.85, cy - maxH - 10);
    ctx.stroke();

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(ex - halfW, cy);
      ctx.quadraticCurveTo(ex, cy - openH, ex + halfW, cy);
      ctx.quadraticCurveTo(ex, cy + openH, ex - halfW, cy);
      ctx.closePath();
    };

    if (c < 0.86) {
      ctx.save();
      trace();
      ctx.clip();

      ctx.fillStyle = 'rgba(226, 240, 236, 0.14)';
      ctx.fillRect(ex - halfW - 2, cy - maxH - 2, halfW * 2 + 4, maxH * 2 + 4);

      const ix = ex + gx * (halfW * 0.38);
      const iy = cy + gy * (maxH * 0.36);
      const irisR = Math.min(13, maxH * 0.62);

      ctx.fillStyle = isClosing ? '#D97706' : '#10B981';
      ctx.beginPath();
      ctx.arc(ix, iy, irisR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#061117';
      ctx.beginPath();
      ctx.arc(ix, iy, irisR * 0.46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.arc(ix - irisR * 0.28, iy - irisR * 0.28, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      trace();
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Gaze vector arrow
      drawGazeVectorArrow(ctx, ix, iy, gx, gy, 19, 'rgba(254, 240, 138, 0.88)');
    } else {
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ex - halfW * 0.9, cy);
      ctx.quadraticCurveTo(ex, cy + 8, ex + halfW * 0.9, cy);
      ctx.stroke();
    }
  };

  drawSimEye(width * 0.5 - eyeGap, blinkRight);
  drawSimEye(width * 0.5 + eyeGap, blinkLeft);
}

/**
 * Draw integrated bottom-left L/R blink closure bars & bottom-right Gaze Quadrant Radar.
 */
function drawMonitorTelemetryHud(ctx, width, height, { gazeX, gazeY, blinkLeft, blinkRight, headStill }) {
  const gx = clamp(gazeX, -1, 1);
  const gy = clamp(gazeY, -1, 1);
  const bl = clamp(blinkLeft, 0, 1);
  const br = clamp(blinkRight, 0, 1);
  const isClosing = (bl + br) * 0.5 >= 0.45;

  // Bottom scrim for legibility over bright webcam scenes
  const bottomScrim = ctx.createLinearGradient(0, height - 46, 0, height);
  bottomScrim.addColorStop(0, 'rgba(5, 12, 18, 0)');
  bottomScrim.addColorStop(1, 'rgba(5, 12, 18, 0.78)');
  ctx.fillStyle = bottomScrim;
  ctx.fillRect(0, height - 46, width, 46);

  // 1. Bottom-left: L & R eyelid closure micro-bars
  const barBaseX = 10;
  const barBottomY = height - 18;
  const barH = 22;
  const barW = 5;

  const drawLidBar = (bx, val, lbl) => {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.beginPath();
    ctx.roundRect(bx, barBottomY - barH, barW, barH, 2.5);
    ctx.fill();

    // Openness = 1 - closure (full emerald when open, shrinks & turns amber as eyelid closes)
    const openFrac = clamp(1 - val, 0.08, 1);
    const fillH = Math.max(2, barH * openFrac);
    ctx.fillStyle = val >= 0.48 ? '#FBBF24' : '#34D399';
    ctx.beginPath();
    ctx.roundRect(bx, barBottomY - fillH, barW, fillH, 2.5);
    ctx.fill();

    ctx.font = '600 9px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(lbl, bx + barW * 0.5, barBottomY + 3);
  };

  drawLidBar(barBaseX, br, 'R');
  drawLidBar(barBaseX + 11, bl, 'L');

  // 2. Bottom-right: Live Gaze Quadrant Radar
  const radarR = 16;
  const radarX = width - radarR - 10;
  const radarY = height - radarR - 9;

  ctx.fillStyle = 'rgba(6, 15, 21, 0.78)';
  ctx.beginPath();
  ctx.arc(radarX, radarY, radarR, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = headStill ? 'rgba(52, 211, 153, 0.52)' : 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(radarX, radarY, radarR, 0, Math.PI * 2);
  ctx.stroke();

  // Crosshairs
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(radarX - radarR + 3, radarY);
  ctx.lineTo(radarX + radarR - 3, radarY);
  ctx.moveTo(radarX, radarY - radarR + 3);
  ctx.lineTo(radarX, radarY + radarR - 3);
  ctx.stroke();

  // Gaze vector ray from radar center to gaze dot
  const dotX = radarX + gx * (radarR - 4);
  const dotY = radarY + gy * (radarR - 4);
  ctx.strokeStyle = isClosing ? 'rgba(251, 191, 36, 0.65)' : 'rgba(110, 231, 183, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(radarX, radarY);
  ctx.lineTo(dotX, dotY);
  ctx.stroke();

  ctx.fillStyle = isClosing ? '#FBBF24' : '#FEF08A';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 3.4, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Main 60fps Canvas renderer for the dedicated EyeMonitorOverlay.vue component.
 * Supports live mirrored webcam (Eye-Zoom or Full-Face) AND Simulated Gaze visualizer.
 */
export function renderEyeMonitorCanvas(ctx, width, height, opts = {}) {
  const {
    videoEl = null,
    inputMode = 'simulated',
    viewMode = 'eye-zoom', // 'eye-zoom' | 'full-face'
    faceLandmarks = null,
    eyeMetrics = null,
    simGazeX = 0,
    simGazeY = 0,
    simBlinkDepth = 0,
    cropState = null,
  } = opts;

  if (!ctx || width <= 0 || height <= 0) return;

  const hasLiveVideo = inputMode === 'camera' && Boolean(videoEl) && videoEl.readyState >= 2;
  const hasFace = Array.isArray(faceLandmarks) && faceLandmarks.length >= 390;

  const gazeX = hasLiveVideo && eyeMetrics ? Number(eyeMetrics.gazeX ?? 0) : Number(simGazeX ?? 0);
  const gazeY = hasLiveVideo && eyeMetrics ? Number(eyeMetrics.gazeY ?? 0) : Number(simGazeY ?? 0);
  const blinkLeft = hasLiveVideo && eyeMetrics
    ? Number(eyeMetrics.blinkLeftNorm ?? eyeMetrics.blinkDepthNorm ?? 0)
    : Number(simBlinkDepth ?? 0);
  const blinkRight = hasLiveVideo && eyeMetrics
    ? Number(eyeMetrics.blinkRightNorm ?? eyeMetrics.blinkDepthNorm ?? 0)
    : Number(simBlinkDepth ?? 0);
  const blinkDepth = (blinkLeft + blinkRight) * 0.5;
  const headStill = hasLiveVideo && eyeMetrics ? eyeMetrics.isHeadStill !== false : true;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  if (hasLiveVideo) {
    const vw = videoEl.videoWidth || 640;
    const vh = videoEl.videoHeight || 480;
    const targetAspect = width / Math.max(1, height);

    const targetCrop =
      viewMode === 'eye-zoom' && hasFace
        ? computeEyeZoomCrop(faceLandmarks, vw, vh, targetAspect)
        : computeEyeZoomCrop(null, vw, vh, targetAspect);

    // Smoothly damp crop rectangle so Eye Zoom glides calmly without jitter
    let activeCrop = targetCrop;
    if (cropState) {
      if (!cropState.initialized) {
        cropState.sx = targetCrop.sx;
        cropState.sy = targetCrop.sy;
        cropState.sw = targetCrop.sw;
        cropState.sh = targetCrop.sh;
        cropState.initialized = true;
      } else {
        const alpha = 0.14;
        cropState.sx += (targetCrop.sx - cropState.sx) * alpha;
        cropState.sy += (targetCrop.sy - cropState.sy) * alpha;
        cropState.sw += (targetCrop.sw - cropState.sw) * alpha;
        cropState.sh += (targetCrop.sh - cropState.sh) * alpha;
      }
      activeCrop = cropState;
    }

    // Draw mirrored cropped webcam video
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(
      videoEl,
      activeCrop.sx,
      activeCrop.sy,
      Math.max(1, activeCrop.sw),
      Math.max(1, activeCrop.sh),
      0,
      0,
      width,
      height
    );
    ctx.restore();

    // Gentle low-glare twilight tint
    ctx.fillStyle = 'rgba(6, 14, 20, 0.20)';
    ctx.fillRect(0, 0, width, height);

    // Pixel-accurate landmark mapping through the mirrored crop rect
    if (hasFace) {
      const mapPoint = (pt) => {
        const rawPxX = pt.x * vw;
        const rawPxY = pt.y * vh;
        const normInCropX = (rawPxX - activeCrop.sx) / Math.max(1, activeCrop.sw);
        const normInCropY = (rawPxY - activeCrop.sy) / Math.max(1, activeCrop.sh);
        return {
          x: (1 - normInCropX) * width,
          y: normInCropY * height,
        };
      };

      drawFaceEyeOverlay(
        ctx,
        faceLandmarks,
        { mapPoint },
        {
          mirrored: true,
          blinkDepth,
          headStill,
          scale: viewMode === 'eye-zoom' ? 1.15 : 0.85,
          gazeX,
          gazeY,
          showGazeVectors: true,
        }
      );
    }
  } else {
    drawSimulatedEyeMonitorBg(ctx, width, height, {
      gazeX,
      gazeY,
      blinkLeft,
      blinkRight,
      headStill,
    });
  }

  // Draw integrated L/R blink bars & Gaze Quadrant Radar
  drawMonitorTelemetryHud(ctx, width, height, {
    gazeX,
    gazeY,
    blinkLeft,
    blinkRight,
    headStill,
  });

  ctx.restore();
}

/**
 * Legacy helper retained for backward compatibility if called directly.
 */
export function renderEyeCameraPip(ctx, canvasW, canvasH, opts = {}) {
  const {
    videoEl = null,
    faceLandmarks = null,
    eyeMetrics = null,
    bottomOffset = 22,
  } = opts;
  if (!ctx || !videoEl || videoEl.readyState < 2 || canvasW < 360 || canvasH < 240) return;

  const pipW = Math.min(232, Math.max(176, Math.round(canvasW * 0.175)));
  const pipH = Math.round(pipW * 0.62);
  const pipX = 20;
  const pipY = canvasH - pipH - bottomOffset;

  ctx.save();
  ctx.translate(pipX, pipY);
  ctx.beginPath();
  ctx.roundRect(0, 0, pipW, pipH, 14);
  ctx.clip();
  renderEyeMonitorCanvas(ctx, pipW, pipH, {
    videoEl,
    inputMode: 'camera',
    viewMode: 'full-face',
    faceLandmarks,
    eyeMetrics,
  });
  ctx.restore();
}
