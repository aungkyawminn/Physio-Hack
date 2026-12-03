/**
 * Physio Hack — 60fps HTML5 Canvas 2D Renderer for Finger Piano Ripple
 * Renders sunlit misty morning raindrop pond (Light Mode) or twilight indigo piano pool (Dark Mode),
 * 4 arched lotus-water keys (Index C5, Middle D5, Ring E5, Pinky G5), descending luminous dewdrop notes,
 * concentric water ripples, 4-finger Harmony Flourish progress arcs, and glowing 21-point hand silk aura.
 */

const HAND_BONE_CHAINS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
  [5, 9, 13, 17],
];

const FINGER_TIP_INDICES = [8, 12, 16, 20];

export function renderPianoRippleCanvas(ctx, width, height, {
  renderState,
  handMetrics,
  videoEl,
  inputMode = 'camera',
  isDark = true,
  nowMs = 0,
  laneLabels = ['Index', 'Middle', 'Ring', 'Pinky'],
}) {
  if (!ctx || width <= 0 || height <= 0 || !renderState) return;
  const minDim = Math.min(width, height);
  const warmthT = Math.max(0, Math.min(1, (renderState.circulationWarmth || 0) / 100));

  ctx.save();

  // 1. Calm Raindrop Pool Backdrop (Distinct sky-indigo water palette vs Firefly emerald)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    bgGrad.addColorStop(0, '#09131F');
    bgGrad.addColorStop(0.55, warmthT > 0.6 ? '#12273A' : '#0D1E2E');
    bgGrad.addColorStop(1, '#08121B');
  } else {
    bgGrad.addColorStop(0, '#EBF4FB');
    bgGrad.addColorStop(0.55, '#DAEBF6');
    bgGrad.addColorStop(1, '#C5DFEE');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Translucent Front-Camera-Mirrored Webcam Feed
  if (inputMode === 'camera' && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const scale = Math.max(width / vw, height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (width - dw) * 0.5;
    const dy = (height - dh) * 0.5;

    ctx.save();
    ctx.globalAlpha = isDark ? 0.30 : 0.32;
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, dx, dy, dw, dh);
    ctx.restore();

    ctx.fillStyle = isDark ? 'rgba(9, 19, 31, 0.48)' : 'rgba(232, 244, 252, 0.52)';
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Soft Ambient Water Reflection Shimmer
  const shimmer = ctx.createRadialGradient(
    width * 0.5,
    height * renderState.catchY,
    minDim * 0.05,
    width * 0.5,
    height * renderState.catchY,
    minDim * 0.62
  );
  if (isDark) {
    shimmer.addColorStop(0, `rgba(56, 189, 248, ${0.10 + warmthT * 0.12})`);
    shimmer.addColorStop(0.6, `rgba(52, 211, 153, ${0.04 + warmthT * 0.06})`);
    shimmer.addColorStop(1, 'rgba(9, 19, 31, 0)');
  } else {
    shimmer.addColorStop(0, `rgba(14, 165, 233, ${0.09 + warmthT * 0.10})`);
    shimmer.addColorStop(0.6, `rgba(16, 185, 129, ${0.05 + warmthT * 0.05})`);
    shimmer.addColorStop(1, 'rgba(235, 244, 251, 0)');
  }
  ctx.fillStyle = shimmer;
  ctx.fillRect(0, 0, width, height);

  const {
    lanes,
    catchY,
    notes,
    ripples,
    sparkles,
    floaters,
    laneGlow,
    flourishMask,
    flourishBannerTimer,
    calmCooldown,
  } = renderState;
  const catchPxY = catchY * height;
  const keyRadius = Math.max(28, Math.min(48, minDim * 0.058));

  // Horizontal calm water horizon line across catch rings
  ctx.save();
  const dashDrift = (nowMs * 0.012) % 14;
  ctx.beginPath();
  ctx.moveTo(width * 0.11, catchPxY);
  ctx.lineTo(width * 0.89, catchPxY);
  ctx.strokeStyle = isDark ? 'rgba(125, 211, 252, 0.20)' : 'rgba(3, 105, 161, 0.20)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 8]);
  ctx.lineDashOffset = -dashDrift;
  ctx.stroke();
  ctx.restore();

  // 4. Vertical Soft Raindrop Lane Guides + 4 Lotus-Water Catch Keys
  for (let i = 0; i < lanes.length; i += 1) {
    const lane = lanes[i];
    const lx = lane.x * width;
    const glow = laneGlow[i] || 0;
    const inFlourish = Boolean(flourishMask[i]);

    // Vertical mist track
    const trackGrad = ctx.createLinearGradient(lx, height * 0.12, lx, catchPxY);
    trackGrad.addColorStop(0, `hsla(${lane.hue}, 80%, ${isDark ? 65 : 44}%, 0)`);
    trackGrad.addColorStop(0.5, `hsla(${lane.hue}, 80%, ${isDark ? 65 : 44}%, ${0.08 + glow * 0.14})`);
    trackGrad.addColorStop(1, `hsla(${lane.hue}, 80%, ${isDark ? 65 : 44}%, ${0.22 + glow * 0.25})`);
    ctx.strokeStyle = trackGrad;
    ctx.lineWidth = 2 + glow * 2;
    ctx.beginPath();
    ctx.moveTo(lx, height * 0.13);
    ctx.lineTo(lx, catchPxY - keyRadius);
    ctx.stroke();

    // Catch ring outer bloom when pressed or harmony-lit
    if (glow > 0.02 || inFlourish) {
      const auraR = keyRadius * (1.7 + glow * 0.45);
      const keyAura = ctx.createRadialGradient(lx, catchPxY, 4, lx, catchPxY, auraR);
      keyAura.addColorStop(0, `hsla(${lane.hue}, 90%, ${isDark ? 72 : 52}%, ${0.28 + glow * 0.36})`);
      keyAura.addColorStop(1, `hsla(${lane.hue}, 90%, 55%, 0)`);
      ctx.fillStyle = keyAura;
      ctx.beginPath();
      ctx.arc(lx, catchPxY, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lotus-Water Key Disc
    ctx.beginPath();
    ctx.arc(lx, catchPxY, keyRadius, 0, Math.PI * 2);
    ctx.fillStyle = isDark
      ? `hsla(${lane.hue}, 55%, ${16 + glow * 20}%, 0.88)`
      : `hsla(${lane.hue}, 65%, ${95 - glow * 14}%, 0.92)`;
    ctx.fill();
    ctx.lineWidth = inFlourish || glow > 0.2 ? 3 : 2;
    ctx.strokeStyle = `hsla(${lane.hue}, 85%, ${isDark ? 68 : 38}%, ${0.65 + glow * 0.35})`;
    ctx.stroke();

    // Inner harmony completion ring (non-hue-only double ring affordance)
    if (inFlourish) {
      ctx.beginPath();
      ctx.arc(lx, catchPxY, keyRadius * 0.78, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(253, 230, 138, 0.82)' : 'rgba(180, 83, 9, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Key Note Name (C5/D5/E5/G5) + Finger Name & [1..4] hint
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 17px "JetBrains Mono", monospace';
    ctx.fillStyle = isDark ? '#F8FAFC' : '#0F172A';
    ctx.fillText(lane.noteName, lx, catchPxY - 5);

    ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = isDark ? 'rgba(226, 232, 240, 0.85)' : 'rgba(15, 23, 42, 0.78)';
    ctx.fillText(`[${lane.keyHint}] ${laneLabels[i] || lane.finger}`, lx, catchPxY + 13);
  }

  // 5. Concentric Water Ripples
  for (let i = 0; i < ripples.length; i += 1) {
    const r = ripples[i];
    if (!r.active) continue;
    const alpha = Math.max(0, (r.life / r.maxLife) * (isDark ? 0.65 : 0.56));
    ctx.beginPath();
    ctx.arc(r.x * width, r.y * height, r.radius * minDim, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${r.hue}, 88%, ${isDark ? 70 : 40}%, ${alpha})`;
    ctx.lineWidth = r.lineWidth;
    ctx.stroke();
  }

  // 6. Subtle Mirrored 21-Point Hand Silk Aura (placed behind falling drops so notes stay crystal clear)
  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];
  for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
    const h = hands[hIdx];
    if (!Array.isArray(h.landmarks) || h.landmarks.length < 21) continue;
    const cooled = calmCooldown > 0;
    const activeFinger = h.activeTapFinger;

    ctx.strokeStyle = cooled
      ? 'rgba(148, 163, 184, 0.45)'
      : isDark
        ? 'rgba(125, 211, 252, 0.46)'
        : 'rgba(3, 105, 161, 0.42)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let c = 0; c < HAND_BONE_CHAINS.length; c += 1) {
      const chain = HAND_BONE_CHAINS[c];
      ctx.beginPath();
      for (let k = 0; k < chain.length; k += 1) {
        const pt = h.landmarks[chain[k]];
        const x = pt.x * width;
        const y = pt.y * height;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Thumb jewel (#4) + 4 colored finger jewels matching lanes 0..3
    const thumbPt = h.landmarks[4];
    ctx.beginPath();
    ctx.arc(thumbPt.x * width, thumbPt.y * height, activeFinger ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? '#FDE68A' : '#D97706';
    ctx.fill();

    for (let f = 0; f < 4; f += 1) {
      const pt = h.landmarks[FINGER_TIP_INDICES[f]];
      const lane = lanes[f];
      const isTapping = activeFinger === lane.finger;
      ctx.beginPath();
      ctx.arc(pt.x * width, pt.y * height, isTapping ? 8 : 4.8, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${lane.hue}, 90%, ${isDark ? 72 : 44}%, ${isTapping ? 1 : 0.85})`;
      ctx.fill();
      if (isTapping) {
        // Connect thumb tip to active tapping fingertip with a luminous chime arc
        ctx.beginPath();
        ctx.moveTo(thumbPt.x * width, thumbPt.y * height);
        ctx.lineTo(pt.x * width, pt.y * height);
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }
    }
  }

  // 7. Descending Luminous Dewdrop Note Orbs
  for (let i = 0; i < notes.length; i += 1) {
    const n = notes[i];
    if (!n.active) continue;
    const nx = n.x * width;
    const ny = n.y * height;
    const distToCatch = Math.abs(n.y - catchY);
    const inZone = distToCatch <= 0.14;
    const pulse = 1 + Math.sin(n.phase * 2.2) * 0.08 + (inZone ? 0.14 : 0);
    const orbR = Math.max(15, Math.min(25, minDim * 0.028)) * pulse;
    const fade = n.missed ? Math.max(0.2, 1 - (n.y - catchY) * 3.2) : 1;

    // Outer glow
    const oGrad = ctx.createRadialGradient(nx, ny, 2, nx, ny, orbR * 2.4);
    oGrad.addColorStop(0, `hsla(${n.hue}, 95%, ${isDark ? 80 : 54}%, ${0.88 * fade})`);
    oGrad.addColorStop(0.5, `hsla(${n.hue}, 88%, ${isDark ? 60 : 44}%, ${0.38 * fade})`);
    oGrad.addColorStop(1, `hsla(${n.hue}, 88%, 55%, 0)`);
    ctx.fillStyle = oGrad;
    ctx.beginPath();
    ctx.arc(nx, ny, orbR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Teardrop / Dewdrop silhouette (distinct shape from Firefly spheres)
    ctx.save();
    ctx.translate(nx, ny);
    ctx.globalAlpha = fade;
    ctx.beginPath();
    ctx.moveTo(0, -orbR * 1.28);
    ctx.bezierCurveTo(orbR * 0.95, -orbR * 0.25, orbR * 1.05, orbR * 0.85, 0, orbR * 1.02);
    ctx.bezierCurveTo(-orbR * 1.05, orbR * 0.85, -orbR * 0.95, -orbR * 0.25, 0, -orbR * 1.28);
    ctx.closePath();
    ctx.fillStyle = isDark ? '#F8FAFC' : '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = inZone ? 3 : 2.2;
    ctx.strokeStyle = `hsla(${n.hue}, 88%, ${isDark ? 64 : 38}%, 1)`;
    ctx.stroke();

    // Crisp lane number inside dewdrop for rapid accessibility
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `hsla(${n.hue}, 85%, ${isDark ? 24 : 28}%, 1)`;
    ctx.fillText(String(n.lane + 1), 0, orbR * 0.14);
    ctx.restore();

    // Timing halo ring when orb enters catch zone
    if (inZone && !n.missed) {
      ctx.beginPath();
      ctx.arc(nx, ny, orbR * 1.55, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(253, 230, 138, 0.85)' : 'rgba(180, 83, 9, 0.78)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  // 8. Flourish Celebration Shimmer Arch
  if (flourishBannerTimer > 0) {
    const alpha = Math.min(1, flourishBannerTimer * 0.9) * 0.45;
    ctx.save();
    ctx.strokeStyle = isDark ? `rgba(253, 230, 138, ${alpha})` : `rgba(217, 119, 6, ${alpha})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(width * 0.5, catchPxY + minDim * 0.08, minDim * (0.36 + (1.6 - flourishBannerTimer) * 0.06), Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }

  // 9. Sparkle Droplets
  for (let i = 0; i < sparkles.length; i += 1) {
    const s = sparkles[i];
    if (!s.active) continue;
    const alpha = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = `hsla(${s.hue}, 92%, ${isDark ? 76 : 44}%, ${alpha})`;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.size, 0, Math.PI * 2);
    ctx.fill();
  }

  // 10. Floating Score & Harmony Wisps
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
    ctx.strokeStyle = isDark ? `rgba(8, 18, 27, ${alpha * 0.78})` : `rgba(255, 255, 255, ${alpha * 0.9})`;
    ctx.strokeText(fl.text, fx, fy);
    ctx.fillStyle = fl.tone === 'amber'
      ? isDark ? `rgba(253, 230, 138, ${alpha})` : `rgba(180, 83, 9, ${alpha})`
      : fl.tone === 'emerald'
        ? isDark ? `rgba(110, 231, 183, ${alpha})` : `rgba(5, 150, 105, ${alpha})`
        : isDark ? `rgba(125, 211, 252, ${alpha})` : `rgba(3, 105, 161, ${alpha})`;
    ctx.fillText(fl.text, fx, fy);
  }
  ctx.restore();

  ctx.restore();
}
