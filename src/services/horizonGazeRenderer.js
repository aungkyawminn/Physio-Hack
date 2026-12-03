/**
 * Physio Hack — Horizon Lantern Gaze 2D Twilight Lake Sanctuary Renderer
 * Pure 2D HTML5 Canvas renderer tuned for low-glare twilight comfort (zero neon strobes, zero backdrop-blur).
 */

const STAR_SEEDS = [
  { x: 0.08, y: 0.12, r: 1.2, p: 0.4 },
  { x: 0.16, y: 0.22, r: 1.0, p: 1.2 },
  { x: 0.25, y: 0.10, r: 1.4, p: 2.1 },
  { x: 0.34, y: 0.18, r: 1.1, p: 0.9 },
  { x: 0.45, y: 0.09, r: 1.3, p: 3.0 },
  { x: 0.56, y: 0.16, r: 1.1, p: 1.8 },
  { x: 0.67, y: 0.11, r: 1.5, p: 2.6 },
  { x: 0.78, y: 0.20, r: 1.0, p: 0.3 },
  { x: 0.87, y: 0.13, r: 1.3, p: 3.7 },
  { x: 0.93, y: 0.24, r: 1.1, p: 2.0 },
  { x: 0.21, y: 0.29, r: 0.9, p: 4.2 },
  { x: 0.72, y: 0.27, r: 1.0, p: 1.5 },
];

export function renderHorizonGazeCanvas(ctx, width, height, opts = {}) {
  const { renderState, nowMs = 0 } = opts;
  if (!ctx || !renderState || width <= 0 || height <= 0) return;

  const t = nowMs * 0.001;
  const horizonY = height * 0.62;

  // 1. Low-glare twilight indigo-slate sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
  skyGrad.addColorStop(0, '#050C12');
  skyGrad.addColorStop(0.58, '#0A1923');
  skyGrad.addColorStop(1, '#122933');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, horizonY + 2);

  // Subtle soft amber horizon mist
  const mistGrad = ctx.createRadialGradient(
    width * 0.5,
    horizonY,
    width * 0.05,
    width * 0.5,
    horizonY,
    width * 0.62
  );
  mistGrad.addColorStop(0, 'rgba(245, 180, 90, 0.13)');
  mistGrad.addColorStop(0.55, 'rgba(45, 212, 191, 0.05)');
  mistGrad.addColorStop(1, 'rgba(10, 25, 35, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, horizonY * 0.28, width, horizonY * 0.75);

  // 2. Calm twinkling twilight stars
  for (let i = 0; i < STAR_SEEDS.length; i += 1) {
    const s = STAR_SEEDS[i];
    const alpha = 0.24 + Math.sin(t * 1.1 + s.p) * 0.14;
    ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x * width, s.y * height, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Layered distant mountain silhouettes
  ctx.fillStyle = '#0D212B';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width * 0.14, horizonY - height * 0.11);
  ctx.lineTo(width * 0.29, horizonY - height * 0.05);
  ctx.lineTo(width * 0.46, horizonY - height * 0.13);
  ctx.lineTo(width * 0.63, horizonY - height * 0.06);
  ctx.lineTo(width * 0.80, horizonY - height * 0.12);
  ctx.lineTo(width, horizonY - height * 0.04);
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#091820';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width * 0.18, horizonY - height * 0.055);
  ctx.lineTo(width * 0.37, horizonY - height * 0.025);
  ctx.lineTo(width * 0.54, horizonY - height * 0.065);
  ctx.lineTo(width * 0.73, horizonY - height * 0.03);
  ctx.lineTo(width * 0.90, horizonY - height * 0.06);
  ctx.lineTo(width, horizonY - height * 0.02);
  ctx.lineTo(width, horizonY);
  ctx.closePath();
  ctx.fill();

  // 4. Still twilight lake surface below horizon
  const lakeGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  lakeGrad.addColorStop(0, '#0B1E28');
  lakeGrad.addColorStop(0.45, '#07141C');
  lakeGrad.addColorStop(1, '#050D13');
  ctx.fillStyle = lakeGrad;
  ctx.fillRect(0, horizonY, width, height - horizonY);

  // Subtle horizon line shimmer
  ctx.strokeStyle = 'rgba(253, 224, 140, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 0.5);
  ctx.lineTo(width, horizonY + 0.5);
  ctx.stroke();

  const lx = renderState.lantern.x * width;
  const ly = renderState.lantern.y * height;

  // 5. Warm lantern reflection shimmering vertically on the lake
  const reflY = horizonY + (horizonY - ly) * 0.42;
  for (let i = 0; i < 6; i += 1) {
    const ry = horizonY + 12 + i * ((height - horizonY) * 0.11);
    const sway = Math.sin(t * 1.4 + i * 0.9) * (6 + i * 2);
    const barW = Math.max(14, 48 - i * 5);
    const alpha = Math.max(0.03, 0.18 - i * 0.024);
    ctx.fillStyle = `rgba(251, 191, 36, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(lx + sway, ry, barW, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft reflected glow ellipse on water
  const reflGrad = ctx.createRadialGradient(lx, reflY, 4, lx, reflY, 85);
  reflGrad.addColorStop(0, 'rgba(251, 191, 36, 0.16)');
  reflGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = reflGrad;
  ctx.beginPath();
  ctx.ellipse(lx, Math.max(horizonY + 16, reflY), 90, 26, 0, 0, Math.PI * 2);
  ctx.fill();

  // 6. Soft dotted infinity pursuit path
  if (Array.isArray(renderState.pathPoints) && renderState.pathPoints.length > 2) {
    ctx.save();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 9]);
    ctx.beginPath();
    for (let i = 0; i < renderState.pathPoints.length; i += 1) {
      const pt = renderState.pathPoints[i];
      const px = pt.x * width;
      const py = pt.y * height;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 7. Expanding golden blink ripples
  const minDim = Math.min(width, height);
  for (let i = 0; i < renderState.ripples.length; i += 1) {
    const r = renderState.ripples[i];
    const rx = r.x * width;
    const ry = r.y * height;
    const rad = r.radius * minDim;
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 120, ${(r.alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rx, ry, rad, 0, Math.PI * 2);
    ctx.stroke();

    // Inner secondary wave ring
    if (rad > 18) {
      ctx.strokeStyle = `rgba(110, 231, 183, ${(r.alpha * 0.35).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(rx, ry, rad * 0.68, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. Floating Lotus Mist Orbs
  for (let i = 0; i < renderState.orbs.length; i += 1) {
    const orb = renderState.orbs[i];
    if (!orb.active) continue;
    const ox = orb.x * width;
    const oy = orb.y * height;
    const haloR = 22 + orb.glow * 6;

    const orbGrad = ctx.createRadialGradient(ox, oy, 2, ox, oy, haloR);
    orbGrad.addColorStop(0, 'rgba(167, 243, 208, 0.85)');
    orbGrad.addColorStop(0.45, 'rgba(52, 211, 153, 0.28)');
    orbGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, haloR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ECFDF5';
    ctx.beginPath();
    ctx.arc(ox, oy, 5.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 9. Harvest sparkles
  for (let i = 0; i < renderState.sparkles.length; i += 1) {
    const sp = renderState.sparkles[i];
    ctx.fillStyle = `rgba(254, 240, 138, ${Math.max(0, sp.life).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sp.x * width, sp.y * height, 3.2 * sp.life + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  // 10. Responsive Eyeball Gaze Detection Reticle (clear luminous tracking circle + lantern tether)
  const gx = renderState.gazeAura.x * width;
  const gy = renderState.gazeAura.y * height;
  const focusProg = renderState.gazeAura.focusProgress || 0;
  const isLocked = Boolean(renderState.gazeAura.lockedOnLantern);
  const ringRadius = 26 + (1 - focusProg) * 7;

  ctx.save();
  // Subtle dotted gaze-to-lantern guide thread so user immediately feels eye-to-lantern lock
  const distPx = Math.hypot(lx - gx, ly - gy);
  if (distPx > 28 && distPx < Math.min(width, height) * 0.65) {
    ctx.strokeStyle = isLocked
      ? 'rgba(253, 224, 120, 0.34)'
      : 'rgba(110, 231, 183, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(lx, ly);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Soft radial aura inside reticle
  const reticleGlow = ctx.createRadialGradient(gx, gy, 2, gx, gy, ringRadius + 10);
  reticleGlow.addColorStop(
    0,
    isLocked ? 'rgba(253, 224, 120, 0.24)' : 'rgba(52, 211, 153, 0.20)'
  );
  reticleGlow.addColorStop(1, 'rgba(52, 211, 153, 0)');
  ctx.fillStyle = reticleGlow;
  ctx.beginPath();
  ctx.arc(gx, gy, ringRadius + 10, 0, Math.PI * 2);
  ctx.fill();

  // Outer detection ring
  ctx.strokeStyle = isLocked
    ? `rgba(253, 224, 120, ${(0.72 + focusProg * 0.24).toFixed(3)})`
    : `rgba(110, 231, 183, ${(0.58 + focusProg * 0.28).toFixed(3)})`;
  ctx.lineWidth = isLocked ? 2.6 : 2.1;
  ctx.beginPath();
  ctx.arc(gx, gy, ringRadius, 0, Math.PI * 2);
  ctx.stroke();

  // Delicate 4-point ocular crosshair ticks
  const tickInner = ringRadius - 6;
  const tickOuter = ringRadius + 4;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(gx - tickOuter, gy);
  ctx.lineTo(gx - tickInner, gy);
  ctx.moveTo(gx + tickInner, gy);
  ctx.lineTo(gx + tickOuter, gy);
  ctx.moveTo(gx, gy - tickOuter);
  ctx.lineTo(gx, gy - tickInner);
  ctx.moveTo(gx, gy + tickInner);
  ctx.lineTo(gx, gy + tickOuter);
  ctx.stroke();

  // Crisp inner pupil tracking dot
  ctx.fillStyle = isLocked ? '#FEF08A' : '#6EE7B7';
  ctx.beginPath();
  ctx.arc(gx, gy, isLocked ? 4.5 : 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 11. Glowing Amber Paper Lantern
  const bobY = Math.sin(t * 2.1) * 3.5;
  const drawY = ly + bobY;

  // Outer warm low-glare halo
  const lanternGlowR = renderState.lantern.edgeHold ? 82 : 70;
  const lGlow = ctx.createRadialGradient(lx, drawY, 8, lx, drawY, lanternGlowR);
  lGlow.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
  lGlow.addColorStop(0.42, 'rgba(245, 158, 11, 0.24)');
  lGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = lGlow;
  ctx.beginPath();
  ctx.arc(lx, drawY, lanternGlowR, 0, Math.PI * 2);
  ctx.fill();

  // Blink-charge halo ring while eyes are gently closing / Space held
  if (renderState.blinkDepth > 0.08) {
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(
      lx,
      drawY,
      36,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.min(1, renderState.blinkDepth)
    );
    ctx.stroke();
    ctx.restore();
  }

  // Lantern body (warm amber gradient rounded vessel)
  const bodyW = 28;
  const bodyH = 34;
  const bodyGrad = ctx.createLinearGradient(lx, drawY - bodyH * 0.5, lx, drawY + bodyH * 0.5);
  bodyGrad.addColorStop(0, '#FEF9C3');
  bodyGrad.addColorStop(0.48, '#FBBF24');
  bodyGrad.addColorStop(1, '#D97706');

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(lx - bodyW * 0.5, drawY - bodyH * 0.5, bodyW, bodyH, 11);
  ctx.fill();

  // Delicate ribs & wooden cap/base
  ctx.strokeStyle = 'rgba(146, 64, 14, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(lx - bodyW * 0.46, drawY - 4);
  ctx.lineTo(lx + bodyW * 0.46, drawY - 4);
  ctx.moveTo(lx - bodyW * 0.46, drawY + 5);
  ctx.lineTo(lx + bodyW * 0.46, drawY + 5);
  ctx.stroke();

  ctx.fillStyle = '#3B2314';
  ctx.fillRect(lx - 9, drawY - bodyH * 0.5 - 3, 18, 4);
  ctx.fillRect(lx - 7, drawY + bodyH * 0.5 - 1, 14, 3.5);

  // Inner soft flame core
  ctx.fillStyle = 'rgba(255, 251, 235, 0.92)';
  ctx.beginPath();
  ctx.arc(lx, drawY + 1, 5.5, 0, Math.PI * 2);
  ctx.fill();

  // Soft silk tassel swaying underneath
  const tasselSway = Math.sin(t * 2.4) * 3;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(lx, drawY + bodyH * 0.5 + 2);
  ctx.quadraticCurveTo(lx + tasselSway * 0.6, drawY + bodyH * 0.5 + 10, lx + tasselSway, drawY + bodyH * 0.5 + 16);
  ctx.stroke();

  // 12. Subtle Head-Stillness Horizon Compass (above bottom bar, low visual noise)
  const compassX = width * 0.5;
  const compassY = height * 0.78;
  const yawNorm = Math.max(-1, Math.min(1, (renderState.headYawDeltaDeg || 0) / 14));
  ctx.save();
  ctx.strokeStyle = renderState.headStill
    ? 'rgba(52, 211, 153, 0.34)'
    : 'rgba(251, 191, 36, 0.58)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(compassX, compassY + 18, 34, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  const dotAngle = Math.PI * 1.5 + yawNorm * Math.PI * 0.28;
  const dotX = compassX + Math.cos(dotAngle) * 34;
  const dotY = compassY + 18 + Math.sin(dotAngle) * 34;
  ctx.fillStyle = renderState.headStill ? '#6EE7B7' : '#FBBF24';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
