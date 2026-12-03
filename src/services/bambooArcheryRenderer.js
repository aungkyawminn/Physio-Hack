/**
 * Physio Hack — Zen Bamboo Archery 60fps 2D Canvas Sanctuary Renderer
 * Pure Canvas 2D renderer with zero DOM/Vue coupling.
 * Renders a serene Sunlit Kyoto Bamboo Grove (Light mode) / Twilight Bamboo Sanctuary (Dark mode),
 * 3 depth planes of drifting washi-paper targets, overhead golden temple Wind-Bell,
 * dynamically flexing laminated bamboo bow, curved cedar arrow flight, golden focus reticle
 * with explicit text state cues, and a subtle shoulder-symmetry mini-guide.
 */

const BACK_STALKS = [
  { x: 0.06, w: 12, lean: -0.015, phase: 0.2 },
  { x: 0.14, w: 10, lean: 0.012, phase: 1.4 },
  { x: 0.24, w: 9, lean: -0.008, phase: 2.6 },
  { x: 0.37, w: 8, lean: 0.010, phase: 0.9 },
  { x: 0.63, w: 8, lean: -0.010, phase: 1.9 },
  { x: 0.76, w: 10, lean: 0.014, phase: 3.1 },
  { x: 0.87, w: 11, lean: -0.012, phase: 0.5 },
  { x: 0.94, w: 13, lean: 0.016, phase: 2.1 },
];

const FORE_STALKS = [
  { x: 0.035, w: 22, lean: -0.02, phase: 0.7 },
  { x: 0.105, w: 16, lean: 0.015, phase: 2.3 },
  { x: 0.895, w: 17, lean: -0.018, phase: 1.1 },
  { x: 0.965, w: 24, lean: 0.022, phase: 3.0 },
];

function drawBambooStalk(ctx, baseX, height, width, leanRatio, swayPx, colorMain, colorNode, colorHighlight) {
  const topX = baseX + leanRatio * height + swayPx;
  const segments = 6;
  const segH = height / segments;

  ctx.save();
  ctx.lineCap = 'butt';
  for (let i = 0; i < segments; i += 1) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const x0 = baseX + (topX - baseX) * t0;
    const y0 = height - i * segH;
    const x1 = baseX + (topX - baseX) * t1;
    const y1 = height - (i + 1) * segH;
    const segW = width * (1 - t0 * 0.22);

    ctx.strokeStyle = colorMain;
    ctx.lineWidth = segW;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    // Soft vertical specular rim
    ctx.strokeStyle = colorHighlight;
    ctx.lineWidth = Math.max(1.2, segW * 0.2);
    ctx.beginPath();
    ctx.moveTo(x0 - segW * 0.22, y0);
    ctx.lineTo(x1 - segW * 0.22, y1);
    ctx.stroke();

    // Bamboo internode ring
    if (i > 0) {
      ctx.strokeStyle = colorNode;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0 - segW * 0.56, y0);
      ctx.lineTo(x0 + segW * 0.56, y0);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBambooLeafCluster(ctx, x, y, scale, flip, swayRad, fillStyle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(flip, 1);
  ctx.rotate(swayRad);
  ctx.fillStyle = fillStyle;
  const leaves = [
    { angle: -0.45, len: 34 * scale, w: 5.2 * scale },
    { angle: -0.15, len: 42 * scale, w: 6.0 * scale },
    { angle: 0.22, len: 32 * scale, w: 5.0 * scale },
  ];
  for (let i = 0; i < leaves.length; i += 1) {
    const lf = leaves[i];
    ctx.save();
    ctx.rotate(lf.angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(lf.len * 0.45, -lf.w, lf.len, 0);
    ctx.quadraticCurveTo(lf.len * 0.45, lf.w, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawWashiTarget(ctx, target, w, h, isDark) {
  const cx = target.x * w;
  const cy = target.y * h;
  const minDim = Math.min(w, h);
  const r = target.radius * minDim * target.scale;
  if (r < 4) return;

  const alpha = Math.max(0, 1 - target.fadeOut);
  const depthAlpha = target.depth === 2 ? 0.84 : target.depth === 1 ? 0.92 : 1;

  ctx.save();
  ctx.globalAlpha = alpha * depthAlpha;

  // Hanging bamboo twine cord from upper canopy
  ctx.strokeStyle = isDark ? 'rgba(186, 230, 211, 0.28)' : 'rgba(69, 98, 76, 0.34)';
  ctx.lineWidth = target.depth === 2 ? 1.1 : 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - target.swayAngle * 55, 0);
  ctx.quadraticCurveTo(cx - target.swayAngle * 18, cy * 0.55, cx, cy - r);
  ctx.stroke();

  ctx.translate(cx, cy);
  ctx.rotate(target.swayAngle);

  // Hit celebration aura
  if (target.hitFlash > 0) {
    const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 1.85);
    const glowColor = target.hitRing === 'bullseye' ? '251, 191, 36' : '52, 211, 153';
    glow.addColorStop(0, `rgba(${glowColor}, ${0.58 * target.hitFlash})`);
    glow.addColorStop(1, `rgba(${glowColor}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft depth drop shadow
  ctx.fillStyle = isDark ? 'rgba(2, 10, 14, 0.42)' : 'rgba(20, 44, 30, 0.14)';
  ctx.beginPath();
  ctx.ellipse(3, r * 0.12 + 5, r * 1.03, r * 1.01, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer carved bamboo hoop frame
  ctx.fillStyle = isDark ? '#5C442C' : '#8C6239';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.06, 0, Math.PI * 2);
  ctx.fill();

  // Warm cream Washi paper face
  const paperGrad = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
  paperGrad.addColorStop(0, '#FFFDF7');
  paperGrad.addColorStop(1, '#EFE6D2');
  ctx.fillStyle = paperGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.fill();

  // Outer sage-emerald ring
  ctx.strokeStyle = '#1E7A5F';
  ctx.lineWidth = Math.max(2.5, r * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Inner warm vermilion ring
  ctx.fillStyle = '#D95D39';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Golden bullseye center
  const bullGrad = ctx.createRadialGradient(-r * 0.06, -r * 0.06, 1, 0, 0, r * 0.25);
  bullGrad.addColorStop(0, '#FEF08A');
  bullGrad.addColorStop(0.65, '#F59E0B');
  bullGrad.addColorStop(1, '#D97706');
  ctx.fillStyle = bullGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
  ctx.fill();

  // Center pinpoint dot
  ctx.fillStyle = '#FFFBEB';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(2, r * 0.065), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCloudWindBell(ctx, bell, w, h, isDark, labelText) {
  if (!bell || !bell.active) return;
  const cx = bell.x * w;
  const cy = bell.y * h;
  const sway = Math.sin(bell.swayPhase) * 0.16;

  ctx.save();
  ctx.translate(cx, cy);

  // Shimmering aura indicating bonus shrug-drop availability
  const haloR = 46 + bell.shrugCharge * 16 + bell.ringFlash * 28;
  const halo = ctx.createRadialGradient(0, 0, 6, 0, 0, haloR);
  halo.addColorStop(0, `rgba(251, 191, 36, ${0.42 + bell.ringFlash * 0.4})`);
  halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, haloR, 0, Math.PI * 2);
  ctx.fill();

  // Suspension cord
  ctx.strokeStyle = isDark ? 'rgba(253, 230, 138, 0.55)' : 'rgba(146, 64, 14, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -cy);
  ctx.lineTo(0, -14);
  ctx.stroke();

  ctx.rotate(sway);

  // Brass temple bell dome
  const bellGrad = ctx.createLinearGradient(-16, -12, 16, 12);
  bellGrad.addColorStop(0, '#FEF08A');
  bellGrad.addColorStop(0.55, '#F59E0B');
  bellGrad.addColorStop(1, '#B45309');
  ctx.fillStyle = bellGrad;
  ctx.beginPath();
  ctx.moveTo(-14, 10);
  ctx.quadraticCurveTo(-15, -14, 0, -16);
  ctx.quadraticCurveTo(15, -14, 14, 10);
  ctx.closePath();
  ctx.fill();

  // Bell lip & clapper
  ctx.fillStyle = '#92400E';
  ctx.beginPath();
  ctx.ellipse(0, 10, 14.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.beginPath();
  ctx.arc(0, 14, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Fluttering silk tanzaku strip
  ctx.save();
  ctx.translate(0, 17);
  ctx.rotate(Math.sin(bell.swayPhase * 1.6) * 0.22);
  ctx.fillStyle = isDark ? '#34D399' : '#0F766E';
  ctx.beginPath();
  ctx.roundRect(-5.5, 0, 11, 28, 3);
  ctx.fill();
  ctx.fillStyle = '#FEF3C7';
  ctx.fillRect(-1.5, 5, 3, 16);
  ctx.restore();

  // Shrug charge ring around bell when user shrugs up
  if (bell.shrugCharge > 0.05) {
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + bell.shrugCharge * Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();

  // Crisp readable label beside bell
  if (labelText && bell.ringFlash === 0) {
    ctx.save();
    ctx.font = '600 11px "Inter", system-ui, sans-serif';
    const textW = ctx.measureText(labelText).width;
    const padX = 9;
    const bx = cx - (textW + padX * 2) / 2;
    const by = cy - 42;
    ctx.fillStyle = isDark ? 'rgba(11, 23, 28, 0.86)' : 'rgba(255, 251, 235, 0.94)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(bx, by, textW + padX * 2, 22, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isDark ? '#FDE68A' : '#92400E';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, cx, by + 11);
    ctx.restore();
  }
}

function drawInFlightArrows(ctx, arrows, w, h, isDark) {
  for (let i = 0; i < arrows.length; i += 1) {
    const a = arrows[i];
    if (!a.active) continue;
    const x = a.x * w;
    const y = a.y * h;
    const px = a.prevX * w;
    const py = a.prevY * h;
    const angle = Math.atan2(y - py, x - px) || -Math.PI / 2;
    const perspectiveScale = a.lodged ? 0.44 : 1.0 - Math.min(1, a.t) * 0.56;
    const alpha = a.lodged ? Math.max(0, a.lodgeLife / 0.62) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);

    // Subtle luminous arrow trail during flight
    if (!a.lodged) {
      const trailLen = 58 * perspectiveScale;
      const trailGrad = ctx.createLinearGradient(-trailLen, 0, 0, 0);
      trailGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
      trailGrad.addColorStop(
        1,
        a.wasSteady ? 'rgba(251, 191, 36, 0.65)' : 'rgba(167, 243, 208, 0.48)'
      );
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = 3 * perspectiveScale;
      ctx.beginPath();
      ctx.moveTo(-trailLen, 0);
      ctx.lineTo(0, 0);
      ctx.stroke();
    }

    const shaftLen = 42 * perspectiveScale;
    // Cedar shaft
    ctx.strokeStyle = isDark ? '#F3D5A5' : '#7C4A22';
    ctx.lineWidth = Math.max(2, 3.4 * perspectiveScale);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-shaftLen, 0);
    ctx.lineTo(0, 0);
    ctx.stroke();

    // Brass arrowhead
    ctx.fillStyle = a.wasSteady ? '#F59E0B' : '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(6 * perspectiveScale, 0);
    ctx.lineTo(-4 * perspectiveScale, -4 * perspectiveScale);
    ctx.lineTo(-4 * perspectiveScale, 4 * perspectiveScale);
    ctx.closePath();
    ctx.fill();

    // Crimson & cream fletching feathers
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(-shaftLen + 8 * perspectiveScale, 0);
    ctx.lineTo(-shaftLen - 2 * perspectiveScale, -5.5 * perspectiveScale);
    ctx.lineTo(-shaftLen + 1 * perspectiveScale, 0);
    ctx.lineTo(-shaftLen - 2 * perspectiveScale, 5.5 * perspectiveScale);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

function drawZenBowForeground(ctx, renderState, w, h, isDark, nowMs) {
  const { aimX, aimY, drawTension, steadyReady, stringVibration, bowRecoil, drawState } = renderState;
  const bowCenterX = (0.5 + (aimX - 0.5) * 0.28) * w;
  const bowCenterY = h * 0.72 + bowRecoil * 8;
  const halfSpan = Math.min(185, Math.max(118, w * 0.145));
  const flexIn = drawTension * 24;
  const flexDown = drawTension * 22;
  const aimAngle = Math.atan2(aimY * h - bowCenterY, aimX * w - bowCenterX) + Math.PI / 2;
  const subtleTilt = Math.max(-0.28, Math.min(0.28, aimAngle * 0.45));

  ctx.save();
  ctx.translate(bowCenterX, bowCenterY);
  ctx.rotate(subtleTilt);

  const leftTipX = -halfSpan + flexIn;
  const leftTipY = 14 + flexDown;
  const rightTipX = halfSpan - flexIn;
  const rightTipY = 14 + flexDown;

  // Bowstring with damped sinusoidal vibration on release
  const pullY = 12 + drawTension * 58;
  const vibY = Math.sin(nowMs * 0.085) * stringVibration * 11;
  ctx.strokeStyle = isDark ? 'rgba(241, 245, 249, 0.88)' : 'rgba(51, 65, 85, 0.78)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftTipX, leftTipY);
  ctx.quadraticCurveTo(0, pullY + vibY, rightTipX, rightTipY);
  ctx.stroke();

  // Laminated cedar & bamboo bow limbs
  const limbGrad = ctx.createLinearGradient(-halfSpan, 0, halfSpan, 0);
  limbGrad.addColorStop(0, '#B46936');
  limbGrad.addColorStop(0.5, '#E2A96B');
  limbGrad.addColorStop(1, '#B46936');

  ctx.strokeStyle = isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(28, 45, 34, 0.22)';
  ctx.lineWidth = 11.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(leftTipX, leftTipY + 4);
  ctx.quadraticCurveTo(0, -48 + flexDown * 0.22, rightTipX, rightTipY + 4);
  ctx.stroke();

  ctx.strokeStyle = limbGrad;
  ctx.lineWidth = 9.5;
  ctx.beginPath();
  ctx.moveTo(leftTipX, leftTipY);
  ctx.quadraticCurveTo(0, -50 + flexDown * 0.22, rightTipX, rightTipY);
  ctx.stroke();

  // Silk emerald leather grip wrap at bow riser
  ctx.strokeStyle = steadyReady ? '#F59E0B' : '#0F766E';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(-22, -23 + flexDown * 0.14);
  ctx.quadraticCurveTo(0, -27 + flexDown * 0.14, 22, -23 + flexDown * 0.14);
  ctx.stroke();

  // Brass nock caps at tips
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(leftTipX, leftTipY, 4.5, 0, Math.PI * 2);
  ctx.arc(rightTipX, rightTipY, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Nocked Cedar Arrow (hidden briefly during release recoil)
  if (drawState !== 'releasing' && bowRecoil < 0.35) {
    const arrowTailY = pullY * 0.5 + 8;
    const arrowTipY = arrowTailY - 96;

    // Warm golden aura around arrow tip when steady-hold is locked
    if (steadyReady) {
      const tipGlow = ctx.createRadialGradient(0, arrowTipY, 2, 0, arrowTipY, 22);
      tipGlow.addColorStop(0, 'rgba(251, 191, 36, 0.85)');
      tipGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = tipGlow;
      ctx.beginPath();
      ctx.arc(0, arrowTipY, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shaft
    ctx.strokeStyle = isDark ? '#F6DEC0' : '#7C4A22';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(0, arrowTailY);
    ctx.lineTo(0, arrowTipY);
    ctx.stroke();

    // Arrowhead
    ctx.fillStyle = steadyReady ? '#F59E0B' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(0, arrowTipY - 12);
    ctx.lineTo(-6, arrowTipY + 2);
    ctx.lineTo(6, arrowTipY + 2);
    ctx.closePath();
    ctx.fill();

    // Crimson fletching
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(0, arrowTailY - 16);
    ctx.lineTo(-8, arrowTailY);
    ctx.lineTo(0, arrowTailY - 4);
    ctx.lineTo(8, arrowTailY);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawFocusReticle(ctx, renderState, w, h, isDark, stateLabels) {
  const { aimX, aimY, drawTension, holdProgress, steadyReady, focusRing, drawState } = renderState;
  const cx = aimX * w;
  const cy = aimY * h;
  const baseRadius = 42 - focusRing * 22;

  ctx.save();
  ctx.translate(cx, cy);

  // Outer converging breath ring
  ctx.strokeStyle = steadyReady
    ? 'rgba(245, 158, 11, 0.95)'
    : drawTension > 0.2
      ? (isDark ? 'rgba(52, 211, 153, 0.88)' : 'rgba(15, 118, 110, 0.86)')
      : (isDark ? 'rgba(226, 232, 240, 0.55)' : 'rgba(30, 58, 47, 0.48)');
  ctx.lineWidth = steadyReady ? 3 : 2;
  ctx.beginPath();
  ctx.arc(0, 0, baseRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Isometric steady-hold progress arc
  if (holdProgress > 0.01) {
    ctx.strokeStyle = steadyReady ? '#F59E0B' : '#10B981';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, baseRadius + 7, -Math.PI / 2, -Math.PI / 2 + holdProgress * Math.PI * 2);
    ctx.stroke();
  }

  // Subtle crosshairs
  const tickIn = 6;
  const tickOut = 12;
  ctx.strokeStyle = steadyReady ? '#F59E0B' : (isDark ? '#E2E8F0' : '#1E3A2F');
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-tickOut, 0);
  ctx.lineTo(-tickIn, 0);
  ctx.moveTo(tickIn, 0);
  ctx.lineTo(tickOut, 0);
  ctx.moveTo(0, -tickOut);
  ctx.lineTo(0, -tickIn);
  ctx.moveTo(0, tickIn);
  ctx.lineTo(0, tickOut);
  ctx.stroke();

  // Center dot
  ctx.fillStyle = steadyReady ? '#F59E0B' : '#10B981';
  ctx.beginPath();
  ctx.arc(0, 0, steadyReady ? 4 : 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Non-hue-only explicit state caption below reticle
  const cueText = steadyReady
    ? (stateLabels?.release || 'RELEASE NOW')
    : drawState === 'holding'
      ? (stateLabels?.hold || 'HOLD STEADY')
      : drawState === 'drawing'
        ? (stateLabels?.draw || 'OPEN CHEST')
        : '';

  if (cueText) {
    ctx.font = '700 10.5px "Inter", system-ui, sans-serif';
    const tw = ctx.measureText(cueText).width;
    const padX = 8;
    const py = baseRadius + 16;
    ctx.fillStyle = isDark ? 'rgba(9, 20, 25, 0.85)' : 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = steadyReady ? 'rgba(245, 158, 11, 0.65)' : 'rgba(16, 185, 129, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-(tw + padX * 2) / 2, py, tw + padX * 2, 20, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = steadyReady
      ? (isDark ? '#FDE68A' : '#B45309')
      : (isDark ? '#A7F3D0' : '#065F46');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cueText, 0, py + 10);
  }

  ctx.restore();
}

function drawShoulderSymmetryMiniGuide(ctx, renderState, w, h, isDark, labelSymmetry) {
  const boxW = 140;
  const boxH = 74;
  const x = w - boxW - 20;
  const y = h - boxH - 96;
  if (x < 180 || y < 120) return;

  const { drawTension, symmetryPct, steadyReady } = renderState;

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(11, 23, 28, 0.82)' : 'rgba(255, 255, 255, 0.88)';
  ctx.strokeStyle = isDark ? 'rgba(52, 211, 153, 0.28)' : 'rgba(15, 118, 110, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  // Mini W-retraction posture icon
  const cx = x + 36;
  const cy = y + 39;
  const spread = 12 + drawTension * 13;

  // Head dot
  ctx.fillStyle = isDark ? '#A7F3D0' : '#0F766E';
  ctx.beginPath();
  ctx.arc(cx, cy - 16, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Shoulder line + W elbows
  ctx.strokeStyle = steadyReady ? '#F59E0B' : (isDark ? '#34D399' : '#0D9488');
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - spread, cy + 8);
  ctx.lineTo(cx - 11, cy - 3);
  ctx.lineTo(cx + 11, cy - 3);
  ctx.lineTo(cx + spread, cy + 8);
  ctx.stroke();

  // Text readout
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '600 10px "Inter", system-ui, sans-serif';
  ctx.fillStyle = isDark ? '#94A3B8' : '#475569';
  ctx.fillText(labelSymmetry || 'Symmetry', x + 70, y + 14);

  ctx.font = '700 16px "JetBrains Mono", monospace';
  ctx.fillStyle = isDark ? '#ECFDF5' : '#0F172A';
  ctx.fillText(`${Math.round(symmetryPct || 94)}%`, x + 70, y + 29);

  // Draw progress micro-bar
  ctx.fillStyle = isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(148, 163, 184, 0.28)';
  ctx.beginPath();
  ctx.roundRect(x + 70, y + 53, 56, 5, 3);
  ctx.fill();
  ctx.fillStyle = steadyReady ? '#F59E0B' : '#10B981';
  ctx.beginPath();
  ctx.roundRect(x + 70, y + 53, Math.max(4, 56 * drawTension), 5, 3);
  ctx.fill();

  ctx.restore();
}

function drawCalibrationOverlay(ctx, renderState, w, h, isDark, calibLabel) {
  if (!renderState.calibrating) return;
  const cx = w * 0.5;
  const cy = h * 0.45;
  const r = 56;

  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(6, 17, 21, 0.58)' : 'rgba(241, 248, 241, 0.62)';
  ctx.fillRect(0, 0, w, h);

  // Progress halo
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.28)' : 'rgba(15, 118, 110, 0.22)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + renderState.calibrationProgress * Math.PI * 2);
  ctx.stroke();

  // Countdown digit
  ctx.fillStyle = isDark ? '#ECFDF5' : '#0F172A';
  ctx.font = '700 34px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(Math.max(1, renderState.calibrationRemainingSec || 1)), cx, cy);

  // Caption
  ctx.font = '600 14px "Inter", system-ui, sans-serif';
  ctx.fillStyle = isDark ? '#E2E8F0' : '#1E293B';
  ctx.fillText(calibLabel || 'Relax shoulders neutrally to calibrate...', cx, cy + r + 28);
  ctx.restore();
}

export function renderBambooArcheryCanvas(ctx, cssW, cssH, opts = {}) {
  const {
    renderState,
    isDark = false,
    nowMs = 0,
    labels = {},
  } = opts;
  if (!ctx || !renderState || cssW <= 0 || cssH <= 0) return;

  const tSec = nowMs * 0.001;
  const breezeBoost = 1 + (renderState.breezeFlash || 0) * 2.2;

  // 1. Sunlit Kyoto Bamboo Sky / Twilight Bamboo Sky Backdrop
  const skyGrad = ctx.createLinearGradient(0, 0, 0, cssH);
  if (isDark) {
    skyGrad.addColorStop(0, '#07151A');
    skyGrad.addColorStop(0.52, '#0D2329');
    skyGrad.addColorStop(1, '#122E2F');
  } else {
    skyGrad.addColorStop(0, '#F1F7EC');
    skyGrad.addColorStop(0.55, '#DCECD9');
    skyGrad.addColorStop(1, '#BDD9C1');
  }
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, cssW, cssH);

  // 2. Dappled Sunlight / Moonlight Shafts
  ctx.save();
  const shaftCount = 4;
  for (let i = 0; i < shaftCount; i += 1) {
    const sx = cssW * (0.18 + i * 0.22) + Math.sin(tSec * 0.35 + i) * 18;
    const shaftGrad = ctx.createLinearGradient(sx, 0, sx - 90, cssH * 0.85);
    if (isDark) {
      shaftGrad.addColorStop(0, 'rgba(110, 231, 183, 0.08)');
      shaftGrad.addColorStop(1, 'rgba(110, 231, 183, 0)');
    } else {
      shaftGrad.addColorStop(0, 'rgba(254, 243, 199, 0.42)');
      shaftGrad.addColorStop(1, 'rgba(254, 243, 199, 0)');
    }
    ctx.fillStyle = shaftGrad;
    ctx.beginPath();
    ctx.moveTo(sx - 28, 0);
    ctx.lineTo(sx + 48, 0);
    ctx.lineTo(sx - 40, cssH * 0.9);
    ctx.lineTo(sx - 125, cssH * 0.9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3. Distant Kyoto Mountain Ridge Silhouettes
  ctx.save();
  ctx.fillStyle = isDark ? 'rgba(16, 42, 46, 0.72)' : 'rgba(128, 168, 144, 0.35)';
  ctx.beginPath();
  ctx.moveTo(0, cssH * 0.72);
  ctx.quadraticCurveTo(cssW * 0.22, cssH * 0.50, cssW * 0.46, cssH * 0.64);
  ctx.quadraticCurveTo(cssW * 0.74, cssH * 0.46, cssW, cssH * 0.66);
  ctx.lineTo(cssW, cssH);
  ctx.lineTo(0, cssH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 4. Far Bamboo Grove Stalks
  for (let i = 0; i < BACK_STALKS.length; i += 1) {
    const st = BACK_STALKS[i];
    const sway = Math.sin(tSec * 0.9 + st.phase) * 7 * breezeBoost;
    drawBambooStalk(
      ctx,
      st.x * cssW,
      cssH,
      st.w,
      st.lean,
      sway,
      isDark ? 'rgba(22, 68, 62, 0.68)' : 'rgba(98, 146, 108, 0.44)',
      isDark ? 'rgba(52, 118, 104, 0.55)' : 'rgba(72, 114, 80, 0.46)',
      isDark ? 'rgba(110, 231, 183, 0.14)' : 'rgba(236, 253, 245, 0.36)'
    );
  }

  // 5. Soft Sanctuary Horizon Mist & Mossy Ground Floor
  const floorGrad = ctx.createLinearGradient(0, cssH * 0.68, 0, cssH);
  if (isDark) {
    floorGrad.addColorStop(0, 'rgba(13, 35, 38, 0)');
    floorGrad.addColorStop(0.55, 'rgba(10, 27, 30, 0.72)');
    floorGrad.addColorStop(1, '#08181B');
  } else {
    floorGrad.addColorStop(0, 'rgba(189, 217, 193, 0)');
    floorGrad.addColorStop(0.55, 'rgba(143, 184, 148, 0.55)');
    floorGrad.addColorStop(1, '#79A981');
  }
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, cssH * 0.68, cssW, cssH * 0.32);

  // 6. Drifting Washi Targets sorted far -> near
  const orderedTargets = renderState.targets
    .filter((t) => t.active)
    .sort((a, b) => b.depth - a.depth);
  for (let i = 0; i < orderedTargets.length; i += 1) {
    drawWashiTarget(ctx, orderedTargets[i], cssW, cssH, isDark);
  }

  // 7. Overhead Golden Cloud Wind-Bell
  drawCloudWindBell(ctx, renderState.windBell, cssW, cssH, isDark, labels.windBell || 'Shrug & Drop [S]');

  // 8. Chime Ripples
  const minDim = Math.min(cssW, cssH);
  for (let i = 0; i < renderState.ripples.length; i += 1) {
    const r = renderState.ripples[i];
    if (!r.active) continue;
    const alpha = Math.max(0, r.life / r.maxLife);
    ctx.save();
    ctx.strokeStyle = `hsla(${r.hue}, 82%, ${isDark ? 66 : 45}%, ${alpha * 0.78})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(r.x * cssW, r.y * cssH, r.radius * minDim, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 9. In-Flight & Lodged Cedar Arrows
  drawInFlightArrows(ctx, renderState.arrows, cssW, cssH, isDark);

  // 10. Foreground Framing Bamboo Stalks & Leaf Clusters
  for (let i = 0; i < FORE_STALKS.length; i += 1) {
    const st = FORE_STALKS[i];
    const sway = Math.sin(tSec * 1.15 + st.phase) * 11 * breezeBoost;
    const bx = st.x * cssW;
    drawBambooStalk(
      ctx,
      bx,
      cssH,
      st.w,
      st.lean,
      sway,
      isDark ? '#14443D' : '#4E825A',
      isDark ? '#2B6E62' : '#365F40',
      isDark ? 'rgba(110, 231, 183, 0.24)' : 'rgba(240, 253, 244, 0.42)'
    );
    const leafFill = isDark ? 'rgba(34, 114, 96, 0.85)' : 'rgba(63, 122, 76, 0.78)';
    const flip = st.x < 0.5 ? 1 : -1;
    drawBambooLeafCluster(ctx, bx + sway * 0.6, cssH * 0.22, 1.15, flip, Math.sin(tSec * 1.3 + i) * 0.08, leafFill);
    drawBambooLeafCluster(ctx, bx + sway * 0.35, cssH * 0.48, 0.9, flip, Math.cos(tSec * 1.1 + i) * 0.07, leafFill);
  }

  // 11. Floating Bamboo Leaves & Golden Pollen Particles
  for (let i = 0; i < renderState.leaves.length; i += 1) {
    const lf = renderState.leaves[i];
    if (!lf.active) continue;
    const alpha = Math.max(0, lf.life / lf.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(lf.x * cssW, lf.y * cssH);
    ctx.rotate(lf.rot);
    ctx.fillStyle = `hsl(${lf.hue}, 72%, ${isDark ? 64 : 46}%)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.size * 1.5, lf.size * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 12. Converging Aim Focus Reticle & Steady-Hold Arc
  if (!renderState.calibrating) {
    drawFocusReticle(ctx, renderState, cssW, cssH, isDark, labels.states);
  }

  // 13. Foreground Laminated Cedar & Bamboo Bow
  drawZenBowForeground(ctx, renderState, cssW, cssH, isDark, nowMs);

  // 14. Score & HP Floaters
  for (let i = 0; i < renderState.floaters.length; i += 1) {
    const f = renderState.floaters[i];
    if (!f.active) continue;
    const alpha = Math.min(1, (f.life / f.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 15px "Inter", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fx = f.x * cssW;
    const fy = f.y * cssH;
    ctx.fillStyle = isDark ? 'rgba(6, 17, 21, 0.65)' : 'rgba(255, 255, 255, 0.78)';
    ctx.fillText(f.text, fx + 1, fy + 1);
    ctx.fillStyle = f.tone === 'amber'
      ? (isDark ? '#FDE047' : '#B45309')
      : (isDark ? '#6EE7B7' : '#047857');
    ctx.fillText(f.text, fx, fy);
    ctx.restore();
  }

  // 15. Subtle Shoulder Symmetry Mini-Guide
  if (!renderState.calibrating) {
    drawShoulderSymmetryMiniGuide(ctx, renderState, cssW, cssH, isDark, labels.symmetry);
  }

  // 16. 3-Second Neutral Posture Calibration Veil (Webcam Mode)
  drawCalibrationOverlay(ctx, renderState, cssW, cssH, isDark, labels.calibrating);
}
