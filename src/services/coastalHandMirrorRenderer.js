/**
 * Physio Hack — Sunset Coast Cruise Live Hand-Wheel Mirror Canvas Renderer
 * Draws the mirrored webcam feed + chest-height virtual steering ring (9 & 3 target sockets)
 * + real-time MediaPipe 21-point hand skeletons and connecting steering bar so players always
 * see their exact hand grip on the wheel instead of feeling like they are waving in air.
 */

import { WHEEL_TARGET_CENTER, WHEEL_TARGET_RADIUS } from './coastalSteeringHud.js';

const HAND_BONE_PAIRS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function drawHandSkeleton(ctx, hand, w, h) {
  const lm = hand?.landmarks;
  if (!Array.isArray(lm) || lm.length < 21) return;

  const isBrake = (hand.curl || 0) >= 0.58;
  const isBoost = !isBrake && (hand.spread || 0) >= 0.44 && (hand.curl || 0) < 0.44;

  const strokeCol = isBrake
    ? 'rgba(251, 113, 133, 0.92)'
    : isBoost
      ? 'rgba(251, 191, 36, 0.95)'
      : 'rgba(52, 211, 153, 0.92)';

  ctx.save();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < HAND_BONE_PAIRS.length; i += 1) {
    const a = lm[HAND_BONE_PAIRS[i][0]];
    const b = lm[HAND_BONE_PAIRS[i][1]];
    if (!a || !b) continue;
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
  }
  ctx.stroke();

  // Fingertip dots
  const tips = [4, 8, 12, 16, 20];
  ctx.fillStyle = isBoost ? '#FEF08A' : isBrake ? '#FECDD3' : '#A7F3D0';
  for (let i = 0; i < tips.length; i += 1) {
    const pt = lm[tips[i]];
    if (!pt) continue;
    ctx.beginPath();
    ctx.arc(pt.x * w, pt.y * h, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Palm grip anchor circle
  const px = (Number(hand.palmX) || 0.5) * w;
  const py = (Number(hand.palmY) || 0.5) * h;
  ctx.beginPath();
  ctx.arc(px, py, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = isBrake
    ? 'rgba(244, 63, 94, 0.28)'
    : isBoost
      ? 'rgba(245, 158, 11, 0.28)'
      : 'rgba(16, 185, 129, 0.28)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = strokeCol;
  ctx.stroke();
  ctx.restore();
}

/**
 * Render the compact live cockpit hand-alignment mirror into a 2D canvas.
 */
export function renderCoastalHandMirror(
  ctx,
  width,
  height,
  { videoEl = null, handMetrics = null, steerAngle = 0, inputMode = 'camera' } = {}
) {
  if (!ctx || width <= 0 || height <= 0) return;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Mirrored live webcam feed (dimmed cleanly for high overlay legibility) or obsidian mirror surface
  const hasVideo =
    inputMode === 'camera' &&
    videoEl &&
    videoEl.readyState >= 2 &&
    videoEl.videoWidth > 0 &&
    videoEl.videoHeight > 0;

  if (hasVideo) {
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const scale = Math.max(width / vw, height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    ctx.drawImage(videoEl, (width - dw) * 0.5, (height - dh) * 0.5, dw, dh);
    ctx.restore();

    ctx.fillStyle = 'rgba(8, 17, 22, 0.46)';
    ctx.fillRect(0, 0, width, height);
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#0E1C22');
    bg.addColorStop(1, '#091217');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Virtual Steering Wheel Alignment Guide Ring (shows exact 9 & 3 chest-height grip zone)
  const cx = width * WHEEL_TARGET_CENTER.x;
  const cy = height * WHEEL_TARGET_CENTER.y;
  const r = Math.min(width * (WHEEL_TARGET_RADIUS * 1.28), height * 0.36);
  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];
  const hasTwo = hands.length >= 2;
  const hasOne = hands.length === 1;
  const wheelRad = (Number(steerAngle) || 0) * 0.92;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(wheelRad);

  // Outer alignment rim
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = hasTwo
    ? 'rgba(52, 211, 153, 0.85)'
    : hasOne
      ? 'rgba(251, 191, 36, 0.78)'
      : 'rgba(226, 232, 240, 0.42)';
  ctx.lineWidth = hasTwo ? 3 : 2;
  if (!hasTwo) ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 12-o'clock top alignment notch
  ctx.beginPath();
  ctx.moveTo(0, -r - 3);
  ctx.lineTo(0, -r + 5);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // 9 o'clock & 3 o'clock hand target sockets
  const drawSocket = (sx, sy, label, locked) => {
    ctx.beginPath();
    ctx.arc(sx, sy, 8, 0, Math.PI * 2);
    ctx.fillStyle = locked ? 'rgba(16, 185, 129, 0.32)' : 'rgba(15, 23, 42, 0.65)';
    ctx.fill();
    ctx.strokeStyle = locked ? '#34D399' : 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = locked ? '#D1FAE5' : 'rgba(248, 250, 252, 0.72)';
    ctx.font = '600 8px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, sy + 0.5);
  };
  drawSocket(-r, 0, 'L', hasTwo);
  drawSocket(r, 0, 'R', hasTwo);
  ctx.restore();

  // 3. Live Hand Skeletons & Steering Axle Connecting Line
  if (hasTwo) {
    const sorted = hands
      .slice(0, 2)
      .sort((a, b) => (Number(a.palmX) || 0.5) - (Number(b.palmX) || 0.5));
    const lx = (Number(sorted[0].palmX) || 0.3) * width;
    const ly = (Number(sorted[0].palmY) || 0.55) * height;
    const rx = (Number(sorted[1].palmX) || 0.7) * width;
    const ry = (Number(sorted[1].palmY) || 0.55) * height;

    // Connecting steering wheel crossbar between left and right hands
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(rx, ry);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.88)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Center pivot dot
    ctx.beginPath();
    ctx.arc((lx + rx) * 0.5, (ly + ry) * 0.5, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FBBF24';
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < hands.length; i += 1) {
    drawHandSkeleton(ctx, hands[i], width, height);
  }

  // Subtle corner frame border
  ctx.strokeStyle = hasTwo
    ? 'rgba(52, 211, 153, 0.55)'
    : 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);

  ctx.restore();
}
