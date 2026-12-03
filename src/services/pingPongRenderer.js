/**
 * Physio Hack — Zen Paddle Rally 60fps Canvas 2D Sanctuary Renderer
 * Renders a serene bamboo-and-water Ping Pong court with subtle mirrored camera underlay,
 * luminous bamboo paddles, wrist-tilt angle & Zen Shield aura, curved spin trails, and contact ripples.
 */

export function renderPingPongCanvas(
  ctx,
  width,
  height,
  {
    renderState,
    handMetrics,
    videoEl,
    inputMode = 'camera',
    isDark = true,
    nowMs = 0,
    leftLabel = 'You',
    rightLabel = 'Calm Bot',
  } = {}
) {
  if (!ctx || !renderState) return;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Serene Bamboo Water-Garden Court Backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  if (isDark) {
    bg.addColorStop(0, '#09181B');
    bg.addColorStop(0.5, '#0D2328');
    bg.addColorStop(1, '#102A2C');
  } else {
    bg.addColorStop(0, '#DFF0EA');
    bg.addColorStop(0.5, '#EAF5F0');
    bg.addColorStop(1, '#D6EAE2');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Subtle Mirrored Webcam Underlay (only in Camera mode when feed is live)
  if (inputMode === 'camera' && videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    ctx.save();
    ctx.globalAlpha = isDark ? 0.16 : 0.13;
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    const videoAspect = videoEl.videoWidth / videoEl.videoHeight;
    const canvasAspect = width / height;
    let drawW = width;
    let drawH = height;
    let dx = 0;
    let dy = 0;
    if (videoAspect > canvasAspect) {
      drawW = height * videoAspect;
      dx = (width - drawW) * 0.5;
    } else {
      drawH = width / videoAspect;
      dy = (height - drawH) * 0.5;
    }
    ctx.drawImage(videoEl, dx, dy, drawW, drawH);
    ctx.restore();
  }

  // 3. Framed Bamboo & Water Court Surface
  const topY = renderState.courtTop * height;
  const botY = renderState.courtBottom * height;
  const courtH = Math.max(120, botY - topY);
  const courtLeft = width * 0.04;
  const courtRight = width * 0.96;
  const courtW = courtRight - courtLeft;

  ctx.save();
  const tableGrad = ctx.createLinearGradient(courtLeft, topY, courtRight, botY);
  if (isDark) {
    tableGrad.addColorStop(0, 'rgba(13, 44, 48, 0.72)');
    tableGrad.addColorStop(0.5, 'rgba(16, 54, 56, 0.80)');
    tableGrad.addColorStop(1, 'rgba(13, 44, 48, 0.72)');
  } else {
    tableGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    tableGrad.addColorStop(0.5, 'rgba(241, 250, 246, 0.82)');
    tableGrad.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
  }
  ctx.fillStyle = tableGrad;
  ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.24)' : 'rgba(15, 118, 110, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(courtLeft, topY, courtW, courtH, 24);
  } else {
    ctx.rect(courtLeft, topY, courtW, courtH);
  }
  ctx.fill();
  ctx.stroke();

  // Gentle ambient water shimmer rings in court center
  const pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.002);
  ctx.strokeStyle = isDark ? `rgba(110, 231, 183, ${0.08 + pulse * 0.05})` : `rgba(13, 148, 136, ${0.10 + pulse * 0.05})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(width * 0.5, topY + courtH * 0.5, Math.min(courtW, courtH) * 0.19, 0, Math.PI * 2);
  ctx.stroke();

  // Bamboo center net line
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.32)' : 'rgba(180, 83, 9, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width * 0.5, topY + 14);
  ctx.lineTo(width * 0.5, botY - 14);
  ctx.stroke();
  ctx.setLineDash([]);

  // Diegetic Scoreboard Watermark on Court (subtle, zero occlusion)
  ctx.font = '700 54px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.07)';
  ctx.fillText(String(renderState.playerScore ?? 0), width * 0.34, topY + courtH * 0.5);
  ctx.fillText(String(renderState.opponentScore ?? 0), width * 0.66, topY + courtH * 0.5);

  ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = isDark ? 'rgba(167, 243, 208, 0.48)' : 'rgba(15, 118, 110, 0.55)';
  ctx.fillText(leftLabel, width * 0.17, topY + 22);
  ctx.fillStyle = isDark ? 'rgba(253, 186, 116, 0.52)' : 'rgba(194, 65, 12, 0.55)';
  ctx.fillText(rightLabel, width * 0.83, topY + 22);
  ctx.restore();

  // 4. Water Ripples
  const minDim = Math.min(width, height);
  for (let i = 0; i < renderState.ripples.length; i += 1) {
    const r = renderState.ripples[i];
    if (!r.active) continue;
    const alpha = Math.max(0, 1 - r.life / r.maxLife) * (isDark ? 0.52 : 0.44);
    ctx.beginPath();
    ctx.arc(r.x * width, r.y * height, r.radius * minDim, 0, Math.PI * 2);
    ctx.strokeStyle = `hsla(${r.hue}, 78%, ${isDark ? 68 : 44}%, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // 5. Hand Presence Indicators (Subtle floating glow rings in camera mode)
  const hands = Array.isArray(handMetrics?.hands) ? handMetrics.hands : [];
  for (let i = 0; i < hands.length; i += 1) {
    const h = hands[i];
    const hx = (h.palmX ?? 0.5) * width;
    const hy = (h.palmY ?? 0.5) * height;
    const grad = ctx.createRadialGradient(hx, hy, 4, hx, hy, 34);
    grad.addColorStop(0, isDark ? 'rgba(110, 231, 183, 0.28)' : 'rgba(16, 185, 129, 0.22)');
    grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(hx, hy, 34, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Left & Right Bamboo Paddles (with Wrist-Tilt Angle & Zen Shield Bloom Aura)
  function drawPaddle(paddle, side) {
    const px = paddle.x * width;
    const py = paddle.y * height;
    const baseHalfH = renderState.paddleHalfHeight * height;
    const totalHalfH = (renderState.paddleHalfHeight + paddle.aura * renderState.shieldBonusHalfHeight) * height;
    const paddleW = Math.max(12, Math.min(18, width * 0.013));
    const isLeft = side === 'left';

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(paddle.tilt * 0.22 * (isLeft ? 1 : -1));

    // Zen Shield Wide-Finger Bloom Aura
    if (paddle.aura > 0.05) {
      const auraGrad = ctx.createRadialGradient(0, 0, paddleW * 0.6, 0, 0, totalHalfH * 1.15);
      auraGrad.addColorStop(0, isLeft ? `rgba(52, 211, 153, ${0.34 * paddle.aura})` : `rgba(251, 146, 60, ${0.34 * paddle.aura})`);
      auraGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = auraGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, paddleW * 2.4, totalHalfH * 1.12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isDark ? `rgba(253, 224, 71, ${0.58 * paddle.aura})` : `rgba(217, 119, 6, ${0.52 * paddle.aura})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, paddleW * 1.35, totalHalfH, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Main Bamboo Paddle Body
    const pGrad = ctx.createLinearGradient(-paddleW * 0.5, -baseHalfH, paddleW * 0.5, baseHalfH);
    if (isLeft) {
      pGrad.addColorStop(0, paddle.hitFlash > 0.2 ? '#A7F3D0' : '#34D399');
      pGrad.addColorStop(1, '#0F766E');
    } else {
      pGrad.addColorStop(0, paddle.hitFlash > 0.2 ? '#FED7AA' : '#FB923C');
      pGrad.addColorStop(1, '#C2410C');
    }

    ctx.fillStyle = pGrad;
    ctx.shadowColor = isLeft ? 'rgba(52, 211, 153, 0.45)' : 'rgba(251, 146, 60, 0.45)';
    ctx.shadowBlur = 14 + paddle.hitFlash * 12;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(-paddleW * 0.5, -baseHalfH, paddleW, baseHalfH * 2, paddleW * 0.5);
    } else {
      ctx.rect(-paddleW * 0.5, -baseHalfH, paddleW, baseHalfH * 2);
    }
    ctx.fill();
    ctx.shadowBlur = 0;

    // Subtle bamboo node highlight lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-paddleW * 0.32, -baseHalfH * 0.35);
    ctx.lineTo(paddleW * 0.32, -baseHalfH * 0.35);
    ctx.moveTo(-paddleW * 0.32, baseHalfH * 0.35);
    ctx.lineTo(paddleW * 0.32, baseHalfH * 0.35);
    ctx.stroke();

    // Soft-fist cushion indicator dot
    if (paddle.fistCushion > 0.35) {
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  drawPaddle(renderState.leftPaddle, 'left');
  drawPaddle(renderState.rightPaddle, 'right');

  // 7. Curved Spin Ball Trail
  const ballPxRadius = Math.max(8, renderState.ballRadius * minDim);
  for (let i = 0; i < renderState.trail.length; i += 1) {
    const t = renderState.trail[i];
    if (!t.active) continue;
    const ratio = Math.max(0, 1 - t.life / t.maxLife);
    const hasSpin = Math.abs(t.spin) >= 0.25;
    ctx.fillStyle = hasSpin
      ? `rgba(251, 191, 36, ${ratio * 0.45})`
      : isDark
        ? `rgba(167, 243, 208, ${ratio * 0.36})`
        : `rgba(13, 148, 136, ${ratio * 0.28})`;
    ctx.beginPath();
    ctx.arc(t.x * width, t.y * height, ballPxRadius * (0.35 + ratio * 0.55), 0, Math.PI * 2);
    ctx.fill();
  }

  // 8. Luminous Sanctuary Ping Pong Ball
  const bx = renderState.ball.x * width;
  const by = renderState.ball.y * height;
  const spinGlow = Math.abs(renderState.ball.spin) >= 0.25;

  const ballAura = ctx.createRadialGradient(bx, by, 2, bx, by, ballPxRadius * 2.5);
  ballAura.addColorStop(0, spinGlow ? 'rgba(253, 224, 71, 0.72)' : 'rgba(255, 251, 235, 0.65)');
  ballAura.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = ballAura;
  ctx.beginPath();
  ctx.arc(bx, by, ballPxRadius * 2.5, 0, Math.PI * 2);
  ctx.fill();

  const orbGrad = ctx.createRadialGradient(
    bx - ballPxRadius * 0.3,
    by - ballPxRadius * 0.3,
    1.5,
    bx,
    by,
    ballPxRadius
  );
  orbGrad.addColorStop(0, '#FFFFFF');
  orbGrad.addColorStop(0.55, spinGlow ? '#FDE047' : '#FEF3C7');
  orbGrad.addColorStop(1, spinGlow ? '#F59E0B' : '#FBBF24');

  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(bx, by, ballPxRadius, 0, Math.PI * 2);
  ctx.fill();

  // Serving direction indicator ring
  if (renderState.ball.serving) {
    ctx.strokeStyle = isDark ? 'rgba(253, 224, 71, 0.65)' : 'rgba(180, 83, 9, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, ballPxRadius + 6 + pulse * 5, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 9. Petals & Impact Sparkles
  for (let i = 0; i < renderState.petals.length; i += 1) {
    const p = renderState.petals[i];
    if (!p.active) continue;
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.fillStyle = `hsla(${p.hue}, 82%, ${isDark ? 72 : 52}%, ${alpha})`;
    ctx.beginPath();
    ctx.arc(p.x * width, p.y * height, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  // 10. Floating Rally / Spin / Point Feedback Text
  ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < renderState.floaters.length; i += 1) {
    const f = renderState.floaters[i];
    if (!f.active) continue;
    const alpha = Math.max(0, 1 - f.life / f.maxLife);
    ctx.fillStyle =
      f.tone === 'amber'
        ? isDark
          ? `rgba(253, 224, 71, ${alpha})`
          : `rgba(180, 83, 9, ${alpha})`
        : isDark
          ? `rgba(110, 231, 183, ${alpha})`
          : `rgba(4, 120, 87, ${alpha})`;
    ctx.fillText(f.text, f.x * width, f.y * height);
  }

  ctx.restore();
}
