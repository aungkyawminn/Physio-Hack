/**
 * Physio Hack — 60fps HTML5 Canvas 2D Renderer for Koi Pond Wrist Glide
 * Optimized for ultra-low CPU/GPU draw overhead (batched paths, zero per-entity radial gradient churn).
 * Renders a tranquil sunlit jade lotus pond (Light Mode) or moonlit indigo koi sanctuary (Dark Mode),
 * swaying lily pads, glowing twin-pillar Lotus Gates, Golden Blossoms, an articulated swimming Koi fish,
 * a wrist-tilt compass arc, and a subtle mirrored 21-point hand silk aura.
 */

const HAND_BONE_CHAINS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
  [5, 9, 13, 17],
];

const LILY_PADS = [
  { x: 0.08, y: 0.24, r: 0.055, notch: 0.4 },
  { x: 0.92, y: 0.30, r: 0.062, notch: 2.8 },
  { x: 0.09, y: 0.78, r: 0.058, notch: -0.5 },
  { x: 0.91, y: 0.74, r: 0.052, notch: 3.5 },
];

export function renderKoiGlideCanvas(ctx, width, height, {
  renderState,
  handMetrics,
  videoEl,
  inputMode = 'camera',
  isDark = true,
  nowMs = 0,
}) {
  if (!ctx || width <= 0 || height <= 0 || !renderState) return;
  const minDim = Math.min(width, height);
  const warmthT = Math.max(0, Math.min(1, (renderState.circulationWarmth || 0) / 100));

  ctx.save();

  // 1. Tranquil Koi Sanctuary Water Backdrop (Warm Jade-Gold / Moonlit Teal)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    bgGrad.addColorStop(0, '#07171C');
    bgGrad.addColorStop(0.55, warmthT > 0.6 ? '#0F2B2E' : '#0B2226');
    bgGrad.addColorStop(1, '#061317');
  } else {
    bgGrad.addColorStop(0, '#E6F5F0');
    bgGrad.addColorStop(0.55, '#D1ECE4');
    bgGrad.addColorStop(1, '#BBE0D6');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Translucent Front-Camera-Mirrored Webcam Layer
  if (inputMode === 'camera' && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const scale = Math.max(width / vw, height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (width - dw) * 0.5;
    const dy = (height - dh) * 0.5;

    ctx.save();
    ctx.globalAlpha = isDark ? 0.28 : 0.30;
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, dx, dy, dw, dh);
    ctx.restore();

    ctx.fillStyle = isDark ? 'rgba(7, 23, 28, 0.50)' : 'rgba(226, 245, 239, 0.54)';
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Batched Drifting Water Current Lines (single draw call for silky 60fps performance)
  ctx.beginPath();
  const scrollOffset = (nowMs * 0.055) % 110;
  for (let lane = 1; lane <= 5; lane += 1) {
    const lx = (width / 6) * lane;
    for (let y = -110 + scrollOffset; y < height + 110; y += 110) {
      const sway = Math.sin(y * 0.015 + lane) * 7;
      ctx.moveTo(lx + sway, y);
      ctx.lineTo(lx + sway * 0.8, y + 36);
    }
  }
  ctx.strokeStyle = isDark ? 'rgba(153, 246, 228, 0.09)' : 'rgba(15, 118, 110, 0.11)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 4. Perimeter Swaying Lily Pads (leaves central 75% wide open for Koi & Gates)
  const padFill = isDark ? 'rgba(16, 86, 72, 0.42)' : 'rgba(20, 125, 102, 0.22)';
  const padStroke = isDark ? 'rgba(52, 211, 153, 0.25)' : 'rgba(15, 118, 110, 0.28)';
  for (let i = 0; i < LILY_PADS.length; i += 1) {
    const pad = LILY_PADS[i];
    const px = pad.x * width + Math.sin(nowMs * 0.0009 + i * 2.1) * 4;
    const py = pad.y * height + Math.cos(nowMs * 0.0008 + i * 1.7) * 3;
    const pr = pad.r * minDim;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pad.notch + Math.sin(nowMs * 0.0007 + i) * 0.06);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, pr, 0.22, Math.PI * 2 - 0.22);
    ctx.closePath();
    ctx.fillStyle = padFill;
    ctx.fill();
    ctx.strokeStyle = padStroke;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  const {
    koiX,
    koiY,
    koiHeading,
    bloomAura,
    smoothedTilt,
    spine,
    gates,
    blossoms,
    ripples,
    petals,
    floaters,
    calmCooldown,
  } = renderState;

  // 5. Water Ripples
  ctx.lineWidth = 2.0;
  for (let i = 0; i < ripples.length; i += 1) {
    const r = ripples[i];
    if (!r.active) continue;
    const alpha = Math.max(0, (r.life / r.maxLife) * (isDark ? 0.56 : 0.46));
    ctx.beginPath();
    ctx.arc(r.x * width, r.y * height, r.radius * minDim, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${r.hue}, 82%, ${isDark ? 66 : 38}%, ${alpha})`;
    ctx.stroke();
  }

  // 6. Subtle Mirrored 21-Point Hand Silk Aura (batched per hand)
  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];
  if (hands.length > 0) {
    ctx.strokeStyle = calmCooldown > 0
      ? 'rgba(148, 163, 184, 0.36)'
      : isDark
        ? 'rgba(253, 230, 138, 0.32)'
        : 'rgba(180, 83, 9, 0.26)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
      const h = hands[hIdx];
      if (!Array.isArray(h.landmarks) || h.landmarks.length < 21) continue;
      for (let c = 0; c < HAND_BONE_CHAINS.length; c += 1) {
        const chain = HAND_BONE_CHAINS[c];
        for (let k = 0; k < chain.length; k += 1) {
          const pt = h.landmarks[chain[k]];
          const x = pt.x * width;
          const y = pt.y * height;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
    }
    ctx.stroke();
  }

  // 7. Twin-Pillar Glowing Lotus Gates (fast concentric glow discs, zero radial gradient churn)
  const pillarR = Math.max(11, Math.min(18, minDim * 0.02));
  for (let i = 0; i < gates.length; i += 1) {
    const g = gates[i];
    if (!g.active) continue;
    const gx = g.x * width;
    const gy = g.y * height;
    const halfPx = g.halfWidth * width;
    const isPassed = g.state === 'passed';
    const isMissed = g.state === 'missed';

    ctx.save();
    if (isMissed) ctx.globalAlpha = 0.30;

    // Gentle glowing threshold arc between twin lotus lanterns
    ctx.beginPath();
    ctx.moveTo(gx - halfPx, gy);
    ctx.quadraticCurveTo(gx, gy - 18, gx + halfPx, gy);
    ctx.strokeStyle = isPassed
      ? isDark ? 'rgba(110, 231, 183, 0.92)' : 'rgba(5, 150, 105, 0.90)'
      : isDark ? 'rgba(251, 191, 36, 0.80)' : 'rgba(217, 119, 6, 0.82)';
    ctx.lineWidth = isPassed ? 4 : 3;
    if (!isPassed) ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Soft center target chevron
    if (!isPassed && !isMissed) {
      ctx.beginPath();
      ctx.moveTo(gx - 8, gy - 6);
      ctx.lineTo(gx, gy + 4);
      ctx.lineTo(gx + 8, gy - 6);
      ctx.strokeStyle = isDark ? 'rgba(253, 230, 138, 0.78)' : 'rgba(180, 83, 9, 0.78)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Twin Lotus Lantern Pillars (Left & Right posts)
    const posts = [gx - halfPx, gx + halfPx];
    const outerGlowColor = isPassed ? 'rgba(52, 211, 153, 0.22)' : 'rgba(251, 191, 36, 0.24)';
    const petalColor = isPassed
      ? isDark ? '#6EE7B7' : '#10B981'
      : isDark ? '#FDE68A' : '#F59E0B';

    for (let p = 0; p < 2; p += 1) {
      const px = posts[p];
      ctx.beginPath();
      ctx.arc(px, gy, pillarR * 2.1, 0, Math.PI * 2);
      ctx.fillStyle = outerGlowColor;
      ctx.fill();

      ctx.save();
      ctx.translate(px, gy);
      ctx.rotate(g.phase * (p === 0 ? 0.45 : -0.45));
      ctx.fillStyle = petalColor;
      for (let petal = 0; petal < 6; petal += 1) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.ellipse(pillarR * 0.55, 0, pillarR * 0.52, pillarR * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, pillarR * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFBEB';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // 8. Drifting Golden-Rose Lotus Blossoms
  for (let i = 0; i < blossoms.length; i += 1) {
    const b = blossoms[i];
    if (!b.active) continue;
    const bx = b.x * width;
    const by = b.y * height;
    const br = Math.max(9, b.size * minDim);

    ctx.beginPath();
    ctx.arc(bx, by, br * 1.9, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(251, 113, 133, 0.24)';
    ctx.fill();

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(b.phase * 0.6);
    ctx.fillStyle = isDark ? '#FDA4AF' : '#F43F5E';
    for (let k = 0; k < 5; k += 1) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(br * 0.52, 0, br * 0.50, br * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, br * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#FEF3C7';
    ctx.fill();
    ctx.restore();
  }

  // 9. Articulated Swimming Koi Fish + Optional Lotus Aura
  const kx = koiX * width;
  const ky = koiY * height;
  const koiScale = Math.max(15, Math.min(26, minDim * 0.029));

  if (bloomAura > 0.04) {
    const auraR = minDim * (0.09 + bloomAura * 0.11);
    ctx.beginPath();
    ctx.arc(kx, ky, auraR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(52, 211, 153, ${0.18 * bloomAura})`;
    ctx.fill();

    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(nowMs * 0.0018);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = isDark
      ? `rgba(110, 231, 183, ${0.75 * bloomAura})`
      : `rgba(5, 150, 105, ${0.75 * bloomAura})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, auraR * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Draw articulated Koi from tail to head
  if (Array.isArray(spine) && spine.length >= 2) {
    const tail = spine[spine.length - 1];
    const prevTail = spine[spine.length - 2];
    const tailAngle = Math.atan2((tail.y - prevTail.y) * height, (tail.x - prevTail.x) * width);
    ctx.save();
    ctx.translate(tail.x * width, tail.y * height);
    ctx.rotate(tailAngle);
    ctx.fillStyle = isDark ? 'rgba(254, 215, 170, 0.80)' : 'rgba(249, 115, 22, 0.74)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(koiScale * 0.9, -koiScale * 0.75, koiScale * 1.45, -koiScale * 0.45);
    ctx.quadraticCurveTo(koiScale * 0.7, 0, koiScale * 1.45, koiScale * 0.45);
    ctx.quadraticCurveTo(koiScale * 0.9, koiScale * 0.75, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const shoulder = spine[2] || spine[0];
    ctx.save();
    ctx.translate(shoulder.x * width, shoulder.y * height);
    ctx.rotate(koiHeading);
    const finWave = Math.sin(nowMs * 0.008) * 0.16;
    ctx.fillStyle = isDark ? 'rgba(255, 247, 237, 0.68)' : 'rgba(234, 88, 12, 0.52)';
    ctx.beginPath();
    ctx.ellipse(-koiScale * 0.92, koiScale * 0.15, koiScale * 0.85, koiScale * 0.34, -0.42 + finWave, 0, Math.PI * 2);
    ctx.ellipse(koiScale * 0.92, koiScale * 0.15, koiScale * 0.85, koiScale * 0.34, 0.42 - finWave, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (let i = spine.length - 1; i >= 0; i -= 1) {
      const pt = spine[i];
      const t = i / (spine.length - 1);
      const segR = koiScale * (t < 0.25 ? 0.72 + t * 0.92 : Math.max(0.28, 1.0 - (t - 0.25) * 0.92));
      ctx.beginPath();
      ctx.arc(pt.x * width, pt.y * height, segR, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 1 ? '#F97316' : '#FFF7ED';
      ctx.fill();
      if (i === 0) {
        ctx.strokeStyle = isDark ? '#FDBA74' : '#C2410C';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // Kohaku crown mark + eyes
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(koiHeading);
    ctx.beginPath();
    ctx.arc(0, -koiScale * 0.05, koiScale * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#EA580C';
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-koiScale * 0.36, -koiScale * 0.28, 2.3, 0, Math.PI * 2);
    ctx.arc(koiScale * 0.36, -koiScale * 0.28, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 10. Wrist-Tilt Steering Compass Bar under Koi
  const compassY = ky + koiScale * 4.4;
  if (compassY < height - 96) {
    const arcW = Math.min(180, width * 0.2);
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - arcW * 0.5, compassY);
    ctx.lineTo(width * 0.5 + arcW * 0.5, compassY);
    ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.30)' : 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    const needleX = width * 0.5 + smoothedTilt * (arcW * 0.46);
    ctx.beginPath();
    ctx.arc(needleX, compassY, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? '#FBBF24' : '#D97706';
    ctx.fill();
  }

  // 11. Celebration Petals
  for (let i = 0; i < petals.length; i += 1) {
    const p = petals[i];
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.translate(p.x * width, p.y * height);
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = `hsla(${p.hue}, 90%, ${isDark ? 72 : 48}%, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size * 1.25, p.size * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 12. Floating Score & Combo Wisps
  ctx.save();
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < floaters.length; i += 1) {
    const fl = floaters[i];
    if (!fl.active) continue;
    const alpha = Math.max(0, Math.min(1, (fl.life / fl.maxLife) * 1.4));
    const fx = fl.x * width;
    const fy = fl.y * height;
    ctx.lineWidth = 3;
    ctx.strokeStyle = isDark ? `rgba(6, 19, 23, ${alpha * 0.78})` : `rgba(255, 255, 255, ${alpha * 0.88})`;
    ctx.strokeText(fl.text, fx, fy);
    ctx.fillStyle = fl.tone === 'amber'
      ? isDark ? `rgba(253, 230, 138, ${alpha})` : `rgba(180, 83, 9, ${alpha})`
      : isDark ? `rgba(110, 231, 183, ${alpha})` : `rgba(5, 150, 105, ${alpha})`;
    ctx.fillText(fl.text, fx, fy);
  }
  ctx.restore();

  ctx.restore();
}
