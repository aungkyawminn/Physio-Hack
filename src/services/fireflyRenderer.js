/**
 * Physio Hack — 60fps HTML5 Canvas 2D Renderer for Firefly Catch & Bloom
 * Supports both sunlit morning sage pond (Light Mode) and tranquil twilight emerald pond (Dark Mode),
 * translucent front-camera-mirrored webcam feed, glowing 21-point hand silk aura, and crisp non-hue-only affordances.
 */

const HAND_BONE_CHAINS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
  [5, 9, 13, 17],
];

export function renderFireflyCanvas(ctx, width, height, {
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

  // 1. Dominant 60% Pond Sanctuary Backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    bgGrad.addColorStop(0, warmthT > 0.65 ? '#0E2125' : '#091419');
    bgGrad.addColorStop(0.55, warmthT > 0.65 ? '#132E30' : '#0E2025');
    bgGrad.addColorStop(1, '#081317');
  } else {
    bgGrad.addColorStop(0, warmthT > 0.65 ? '#E8F3EE' : '#E3F0EB');
    bgGrad.addColorStop(0.55, warmthT > 0.65 ? '#D4EAE0' : '#CEE4DC');
    bgGrad.addColorStop(1, '#BDD8CE');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Translucent Front-Camera-Mirrored Webcam Layer (so real hands are always visible in context)
  if (inputMode === 'camera' && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    const scale = Math.max(width / vw, height / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (width - dw) * 0.5;
    const dy = (height - dh) * 0.5;

    ctx.save();
    ctx.globalAlpha = isDark ? 0.34 : 0.36;
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, dx, dy, dw, dh);
    ctx.restore();

    // Soft atmospheric scrim over camera feed to preserve foreground firefly contrast
    ctx.fillStyle = isDark ? 'rgba(9, 20, 25, 0.42)' : 'rgba(226, 241, 235, 0.46)';
    ctx.fillRect(0, 0, width, height);
  }

  // 3. Soft Golden-Hour Circulation Warmth Glow at Pond Center
  const glowRadius = minDim * (0.42 + warmthT * 0.2);
  const centerGlow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.52,
    minDim * 0.04,
    width * 0.5,
    height * 0.52,
    glowRadius
  );
  if (isDark) {
    centerGlow.addColorStop(0, `rgba(52, 211, 153, ${0.09 + warmthT * 0.14})`);
    centerGlow.addColorStop(0.55, `rgba(245, 158, 11, ${0.03 + warmthT * 0.08})`);
    centerGlow.addColorStop(1, 'rgba(9, 20, 25, 0)');
  } else {
    centerGlow.addColorStop(0, `rgba(16, 185, 129, ${0.08 + warmthT * 0.12})`);
    centerGlow.addColorStop(0.55, `rgba(245, 158, 11, ${0.04 + warmthT * 0.08})`);
    centerGlow.addColorStop(1, 'rgba(227, 240, 235, 0)');
  }
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative lotus pond rings (ambient motion)
  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(110, 231, 183, 0.07)' : 'rgba(15, 118, 110, 0.09)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i += 1) {
    const pulse = Math.sin(nowMs * 0.0008 + i * 1.9) * 14;
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 0.55, minDim * (0.24 + i * 0.14) + pulse, minDim * (0.14 + i * 0.08) + pulse * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Water Ripples
  const { ripples, ribbons, fireflies, lanterns, petals, floaters, calmCooldown } = renderState;
  for (let i = 0; i < ripples.length; i += 1) {
    const r = ripples[i];
    if (!r.active) continue;
    const alpha = Math.max(0, (r.life / r.maxLife) * (isDark ? 0.52 : 0.44));
    ctx.beginPath();
    ctx.arc(r.x * width, r.y * height, r.radius * minDim, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${r.hue}, 82%, ${isDark ? 64 : 38}%, ${alpha})`;
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // 5. Silky Wrist-Wave Breeze Ribbons
  for (let i = 0; i < ribbons.length; i += 1) {
    const rb = ribbons[i];
    if (!rb.active) continue;
    const alpha = Math.max(0, (rb.life / rb.maxLife) * 0.55);
    const x1 = rb.x * width;
    const y1 = rb.y * height;
    const dir = rb.vx >= 0 ? 1 : -1;
    const len = rb.length * width;
    ctx.beginPath();
    ctx.moveTo(x1 - dir * len, y1 + Math.sin(nowMs * 0.006 + i) * 8);
    ctx.quadraticCurveTo(x1 - dir * len * 0.5, y1 - 12, x1, y1);
    ctx.strokeStyle = isDark
      ? `rgba(167, 243, 208, ${alpha})`
      : `rgba(13, 148, 136, ${alpha})`;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 6. Glowing 21-Point Hand Silk Aura (drawn under fireflies so gathered swarms shine brightly)
  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];
  for (let hIdx = 0; hIdx < hands.length; hIdx += 1) {
    const h = hands[hIdx];
    const px = h.palmX * width;
    const py = h.palmY * height;
    const isFist = h.curl >= 0.56;
    const isBloom = h.spread >= 0.54 && h.curl < 0.44;
    const isPinch = h.pinch >= 0.66 && !isFist;
    const cooled = calmCooldown > 0;

    // Palm vortex aura
    const auraRadius = minDim * (isFist ? 0.13 : isBloom ? 0.16 : 0.095);
    const auraGrad = ctx.createRadialGradient(px, py, 4, px, py, auraRadius);
    if (cooled) {
      auraGrad.addColorStop(0, 'rgba(148, 163, 184, 0.34)');
      auraGrad.addColorStop(1, 'rgba(148, 163, 184, 0)');
    } else if (isPinch) {
      auraGrad.addColorStop(0, 'rgba(245, 158, 11, 0.42)');
      auraGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    } else if (isFist) {
      auraGrad.addColorStop(0, 'rgba(52, 211, 153, 0.44)');
      auraGrad.addColorStop(0.55, 'rgba(16, 185, 129, 0.16)');
      auraGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    } else {
      auraGrad.addColorStop(0, isDark ? 'rgba(110, 231, 183, 0.28)' : 'rgba(5, 150, 105, 0.22)');
      auraGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    }
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(px, py, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Dashed magnetic gather ring when forming a Soft Fist (non-hue-only shape affordance)
    if (isFist && !cooled) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(nowMs * 0.0022);
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = isDark ? 'rgba(110, 231, 183, 0.65)' : 'rgba(5, 150, 105, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, minDim * 0.092, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 21-point skeletal silk threads
    if (Array.isArray(h.landmarks) && h.landmarks.length >= 21) {
      ctx.strokeStyle = cooled
        ? 'rgba(148, 163, 184, 0.55)'
        : isDark
          ? 'rgba(167, 243, 208, 0.68)'
          : 'rgba(6, 95, 70, 0.62)';
      ctx.lineWidth = 2.2;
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

      // Luminous fingertip jewels
      const tips = [4, 8, 12, 16, 20];
      for (let t = 0; t < tips.length; t += 1) {
        const pt = h.landmarks[tips[t]];
        const isPinchTip = tips[t] === 4 || tips[t] === 8;
        ctx.beginPath();
        ctx.arc(pt.x * width, pt.y * height, isPinch && isPinchTip ? 6.5 : 4.2, 0, Math.PI * 2);
        ctx.fillStyle = isPinch && isPinchTip
          ? '#F59E0B'
          : isDark
            ? '#A7F3D0'
            : '#047857';
        ctx.fill();
      }
    }
  }

  // 7. Bioluminescent Fireflies + Magnetic Tether Threads
  for (let i = 0; i < fireflies.length; i += 1) {
    const f = fireflies[i];
    if (!f.active) continue;
    const fx = f.x * width;
    const fy = f.y * height;
    const r = Math.max(4, f.size * minDim);

    // Subtle silk tether line when magnetically orbiting a player's palm
    if (f.state === 'orbiting' && hands[f.orbitHandIdx]) {
      const host = hands[f.orbitHandIdx];
      ctx.beginPath();
      ctx.moveTo(host.palmX * width, host.palmY * height);
      ctx.lineTo(fx, fy);
      ctx.strokeStyle = isDark ? 'rgba(110, 231, 183, 0.32)' : 'rgba(5, 150, 105, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Outer luminous emerald-gold glow
    const fGrad = ctx.createRadialGradient(fx, fy, 1, fx, fy, r * 3.4);
    fGrad.addColorStop(0, `hsla(${f.hue}, 95%, ${isDark ? 82 : 52}%, ${0.95 * f.glow})`);
    fGrad.addColorStop(0.42, `hsla(${f.hue}, 86%, ${isDark ? 62 : 44}%, ${0.52 * f.glow})`);
    fGrad.addColorStop(1, `hsla(${f.hue}, 86%, 55%, 0)`);
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 3.4, 0, Math.PI * 2);
    ctx.fill();

    // Delicate fluttering firefly wings
    const wingFlutter = Math.sin(f.phase * 5.2) * 0.45;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.fillStyle = isDark ? 'rgba(236, 253, 245, 0.55)' : 'rgba(5, 150, 105, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.72, -r * 0.42, r * 0.65, r * 0.3, -0.5 + wingFlutter, 0, Math.PI * 2);
    ctx.ellipse(r * 0.72, -r * 0.42, r * 0.65, r * 0.3, 0.5 - wingFlutter, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Luminous warm cream-gold core with crisp emerald ring
    ctx.beginPath();
    ctx.arc(fx, fy, r * 0.85, 0, Math.PI * 2);
    ctx.fillStyle = isDark ? '#FEF9C3' : '#FFFBEB';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = isDark ? '#34D399' : '#059669';
    ctx.stroke();
  }

  // 8. Faceted Diamond-Halo Amber Lanterns (Thumb-Pinch bonus targets)
  for (let i = 0; i < lanterns.length; i += 1) {
    const l = lanterns[i];
    if (!l.active) continue;
    const lx = l.x * width;
    const ly = l.y * height;
    const pulse = 1 + Math.sin(l.phase * 2.2) * 0.1 + l.highlight * 0.18;
    const rad = minDim * 0.03 * pulse;

    // Warm golden aura
    const lGrad = ctx.createRadialGradient(lx, ly, 2, lx, ly, rad * 2.6);
    lGrad.addColorStop(0, 'rgba(251, 191, 36, 0.92)');
    lGrad.addColorStop(0.48, 'rgba(245, 158, 11, 0.36)');
    lGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = lGrad;
    ctx.beginPath();
    ctx.arc(lx, ly, rad * 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Distinct diamond silhouette (non-hue-only shape affordance vs circular fireflies)
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(Math.sin(l.phase) * 0.14);
    ctx.beginPath();
    ctx.moveTo(0, -rad * 1.15);
    ctx.lineTo(rad * 0.85, 0);
    ctx.lineTo(0, rad * 1.15);
    ctx.lineTo(-rad * 0.85, 0);
    ctx.closePath();
    ctx.fillStyle = isDark ? '#FDE68A' : '#F59E0B';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = isDark ? '#F59E0B' : '#92400E';
    ctx.stroke();

    // Inner sparkle core
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.34, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFBEB';
    ctx.fill();
    ctx.restore();

    // Outer rotating pinch target halo when hand approaches
    if (l.highlight > 0.15) {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(-nowMs * 0.003);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = isDark ? 'rgba(253, 230, 138, 0.88)' : 'rgba(180, 83, 9, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, rad * 1.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 9. Bloom Petal Particles
  for (let i = 0; i < petals.length; i += 1) {
    const p = petals[i];
    if (!p.active) continue;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.translate(p.x * width, p.y * height);
    ctx.rotate(Math.atan2(p.vy, p.vx));
    ctx.fillStyle = `hsla(${p.hue}, 90%, ${isDark ? 72 : 46}%, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size * 1.3, p.size * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 10. Floating Score & Combo Wisps
  ctx.save();
  ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let i = 0; i < floaters.length; i += 1) {
    const fl = floaters[i];
    if (!fl.active) continue;
    const alpha = Math.max(0, Math.min(1, (fl.life / fl.maxLife) * 1.4));
    const fx = fl.x * width;
    const fy = fl.y * height;
    ctx.lineWidth = 3;
    ctx.strokeStyle = isDark ? `rgba(8, 19, 23, ${alpha * 0.75})` : `rgba(255, 255, 255, ${alpha * 0.85})`;
    ctx.strokeText(fl.text, fx, fy);
    ctx.fillStyle = fl.tone === 'amber'
      ? isDark
        ? `rgba(253, 230, 138, ${alpha})`
        : `rgba(180, 83, 9, ${alpha})`
      : isDark
        ? `rgba(167, 243, 208, ${alpha})`
        : `rgba(6, 95, 70, ${alpha})`;
    ctx.fillText(fl.text, fx, fy);
  }
  ctx.restore();

  ctx.restore();
}
