/**
 * Physio Hack — 60fps HTML5 Canvas Bilingual 30-Second Explainer Story Renderer
 * Renders a punchy 6-chapter (5s each) narrative arc with English & Burmese typography,
 * 6-segment story progress rail, living idle poster animation, and Light/Dark studio palettes.
 */

import { EXPLAINER_CHAPTERS, EXPLAINER_DURATION_SEC, getExplainerFrameState } from './explainerTimeline.js';

function easeInOut(t) {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function getExplainerPalette(colorMode = 'light') {
  const isLight = colorMode !== 'dark';
  if (isLight) {
    return {
      isLight: true,
      bg0: '#F4F8F6',
      bg1: '#EAF3EE',
      bg2: '#E0ECE6',
      gridDot: 'rgba(16, 42, 46, 0.09)',
      moteAccent: 'rgba(5, 150, 105, 0.2)',
      moteWarm: 'rgba(217, 119, 6, 0.18)',
      moteSoft: 'rgba(16, 42, 46, 0.08)',
      accent: '#059669',
      accentSoft: 'rgba(5, 150, 105, 0.14)',
      teal: '#0D9488',
      tealSoft: 'rgba(13, 148, 136, 0.14)',
      warm: '#D97706',
      warmSoft: 'rgba(217, 119, 6, 0.14)',
      rose: '#E11D48',
      ink: '#102026',
      inkSub: '#334C52',
      inkMuted: '#546E74',
      strokeBody: '#1D3940',
      headFill: '#FFFFFF',
      cardFill: 'rgba(255, 255, 255, 0.92)',
      cardActiveFill: 'rgba(232, 248, 241, 0.97)',
      cardBorder: 'rgba(16, 42, 46, 0.14)',
      hpTrack: 'rgba(16, 36, 42, 0.12)',
      hpTrackBorder: 'rgba(16, 36, 42, 0.18)',
      hpNotch: 'rgba(255, 255, 255, 0.65)',
      railBg: 'rgba(16, 42, 46, 0.14)',
      dashLine: 'rgba(16, 42, 46, 0.26)',
      scrim0: 'rgba(244, 248, 246, 0)',
      scrim1: 'rgba(244, 248, 246, 0.92)',
      scrim2: 'rgba(238, 245, 242, 0.99)',
    };
  }
  return {
    isLight: false,
    bg0: '#0D171C',
    bg1: '#122128',
    bg2: '#0F1C21',
    gridDot: 'rgba(158, 177, 171, 0.11)',
    moteAccent: 'rgba(52, 211, 153, 0.2)',
    moteWarm: 'rgba(245, 158, 11, 0.18)',
    moteSoft: 'rgba(226, 238, 234, 0.1)',
    accent: '#34D399',
    accentSoft: 'rgba(52, 211, 153, 0.16)',
    teal: '#2DD4BF',
    tealSoft: 'rgba(45, 212, 191, 0.16)',
    warm: '#F59E0B',
    warmSoft: 'rgba(245, 158, 11, 0.16)',
    rose: '#FB7185',
    ink: '#F4F8F6',
    inkSub: '#CFDCD8',
    inkMuted: '#9EB1AB',
    strokeBody: '#E2ECE8',
    headFill: '#18272E',
    cardFill: 'rgba(15, 26, 32, 0.88)',
    cardActiveFill: 'rgba(19, 44, 42, 0.95)',
    cardBorder: 'rgba(226, 238, 234, 0.16)',
    hpTrack: 'rgba(11, 19, 24, 0.92)',
    hpTrackBorder: 'rgba(226, 238, 234, 0.22)',
    hpNotch: 'rgba(10, 17, 21, 0.5)',
    railBg: 'rgba(226, 238, 234, 0.18)',
    dashLine: 'rgba(226, 238, 234, 0.3)',
    scrim0: 'rgba(11, 19, 24, 0)',
    scrim1: 'rgba(11, 19, 24, 0.88)',
    scrim2: 'rgba(9, 15, 19, 0.98)',
  };
}

function drawStoryProgressRail(ctx, width, elapsedSec, scale, pal) {
  const padX = Math.round(18 * scale);
  const gap = Math.round(5 * scale);
  const railY = Math.round(11 * scale);
  const railH = Math.max(2.5, 3 * scale);
  const count = EXPLAINER_CHAPTERS.length;
  const segW = (width - padX * 2 - gap * (count - 1)) / count;

  for (let i = 0; i < count; i += 1) {
    const ch = EXPLAINER_CHAPTERS[i];
    const x = padX + i * (segW + gap);
    const span = Math.max(0.01, ch.endSec - ch.startSec);
    const fill = Math.max(0, Math.min(1, (elapsedSec - ch.startSec) / span));

    drawRoundedRect(ctx, x, railY, segW, railH, railH * 0.5);
    ctx.fillStyle = pal.railBg;
    ctx.fill();

    if (fill > 0.005) {
      drawRoundedRect(ctx, x, railY, Math.max(railH, segW * fill), railH, railH * 0.5);
      ctx.fillStyle = ch.phase === 'problem' ? pal.warm : pal.accent;
      ctx.fill();
    }
  }
}

function drawHeroHpBar(ctx, x, y, w, h, ratio, label, accentColor, scale, pal) {
  const clamped = Math.max(0.06, Math.min(1, ratio));
  drawRoundedRect(ctx, x, y, w, h, h * 0.45);
  ctx.fillStyle = pal.hpTrack;
  ctx.fill();
  ctx.strokeStyle = pal.hpTrackBorder;
  ctx.lineWidth = 1.2 * scale;
  ctx.stroke();

  const innerPad = 2 * scale;
  const fillW = Math.max(h * 0.6, (w - innerPad * 2) * clamped);
  drawRoundedRect(ctx, x + innerPad, y + innerPad, fillW, h - innerPad * 2, (h - innerPad * 2) * 0.45);
  ctx.fillStyle = accentColor;
  ctx.fill();

  ctx.strokeStyle = pal.hpNotch;
  ctx.lineWidth = 1 * scale;
  for (let i = 1; i < 4; i += 1) {
    const nx = x + (w * i) / 4;
    ctx.beginPath();
    ctx.moveTo(nx, y + innerPad);
    ctx.lineTo(nx, y + h - innerPad);
    ctx.stroke();
  }

  ctx.fillStyle = pal.ink;
  ctx.font = `700 ${Math.round(9.5 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x + w * 0.5, y - 4 * scale);
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  if (!text) return [];
  const words = text.split(' ');
  const lines = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const testLine = current ? `${current} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      current = testLine;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
      if (lines.length >= maxLines - 1) {
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines.slice(0, maxLines);
}

/**
 * Chapter 1 (0–5s): The Hidden Desk Toll — hunching posture, screen hours, draining Hero HP
 */
function drawChapter1ProblemStrain(ctx, cx, cy, scale, localT, pal) {
  const pulse = 0.5 + 0.5 * Math.sin(localT * Math.PI * 5);
  const hunch = easeInOut(Math.min(1, localT * 1.2));

  // Warm tension halo
  const aura = ctx.createRadialGradient(cx - 12 * scale, cy - 6 * scale, 10 * scale, cx - 12 * scale, cy - 6 * scale, 124 * scale);
  aura.addColorStop(0, `rgba(217, 119, 6, ${0.18 + pulse * 0.09})`);
  aura.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx - 12 * scale, cy - 6 * scale, 124 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Draining HP meter + screen hours readout aligned above the desk silhouette (leaving top-right sky clear for Play CTA)
  const hpRatio = 0.88 - hunch * 0.44;
  const hpVal = Math.round(hpRatio * 100);
  const hours = Math.min(6, Math.max(1, Math.round(1 + localT * 5)));
  drawHeroHpBar(
    ctx,
    cx - 146 * scale,
    cy - 64 * scale,
    172 * scale,
    11 * scale,
    hpRatio,
    `ENERGY ${hpVal}/100  ·  ${hours}h DESK`,
    hpVal < 60 ? pal.warm : pal.accent,
    scale,
    pal
  );

  // Desk horizon
  ctx.strokeStyle = pal.dashLine;
  ctx.lineWidth = 2.2 * scale;
  ctx.beginPath();
  ctx.moveTo(cx - 150 * scale, cy + 50 * scale);
  ctx.lineTo(cx + 150 * scale, cy + 50 * scale);
  ctx.stroke();

  // Glowing laptop screen on right
  drawRoundedRect(ctx, cx + 62 * scale, cy - 24 * scale, 64 * scale, 44 * scale, 7 * scale);
  ctx.fillStyle = pal.cardFill;
  ctx.fill();
  ctx.strokeStyle = pal.warm;
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();

  // Subtle screen lines + laptop base
  ctx.strokeStyle = pal.dashLine;
  ctx.lineWidth = 1.4 * scale;
  for (let row = 0; row < 3; row += 1) {
    ctx.beginPath();
    ctx.moveTo(cx + 72 * scale, cy - 12 * scale + row * 9 * scale);
    ctx.lineTo(cx + (116 - row * 7) * scale, cy - 12 * scale + row * 9 * scale);
    ctx.stroke();
  }
  ctx.strokeStyle = pal.strokeBody;
  ctx.lineWidth = 2.6 * scale;
  ctx.beginPath();
  ctx.moveTo(cx + 52 * scale, cy + 48 * scale);
  ctx.lineTo(cx + 122 * scale, cy + 48 * scale);
  ctx.stroke();

  // Hunched silhouette leaning toward screen
  const headX = cx - 22 * scale + hunch * 22 * scale;
  const headY = cy - 30 * scale + hunch * 7 * scale;
  const shoulderY = cy + 1 * scale - hunch * 11 * scale;

  ctx.strokeStyle = pal.strokeBody;
  ctx.lineWidth = 3.2 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 58 * scale, cy + 48 * scale);
  ctx.quadraticCurveTo(cx - 60 * scale, cy + 12 * scale, cx - 34 * scale, shoulderY);
  ctx.quadraticCurveTo(cx - 14 * scale, shoulderY - 11 * scale, cx + 14 * scale, shoulderY + 14 * scale);
  ctx.stroke();

  // Head
  ctx.fillStyle = pal.headFill;
  ctx.beginPath();
  ctx.arc(headX, headY, 15 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.warm;
  ctx.lineWidth = 2.4 * scale;
  ctx.stroke();

  // Expanding tension ripples on trapezius / neck
  for (let i = 0; i < 2; i += 1) {
    const phase = (localT * 1.8 + i * 0.5) % 1;
    const r = (10 + phase * 26) * scale;
    const a = 0.65 * (1 - phase);
    ctx.strokeStyle = `rgba(217, 119, 6, ${a})`;
    ctx.lineWidth = 1.8 * scale;
    ctx.beginPath();
    ctx.arc(cx - 24 * scale, shoulderY - 2 * scale, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Strain indicators on left side (quiet mono tags)
  const tags = ['NECK', 'TRAPS', 'EYES'];
  tags.forEach((tag, idx) => {
    const appear = easeOutCubic(Math.max(0, Math.min(1, localT * 2.4 - idx * 0.3)));
    ctx.save();
    ctx.globalAlpha = appear;
    const ty = cy - 28 * scale + idx * 24 * scale;
    drawRoundedRect(ctx, cx - 146 * scale, ty, 58 * scale, 18 * scale, 5 * scale);
    ctx.fillStyle = pal.warmSoft;
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.42)';
    ctx.lineWidth = 1.1 * scale;
    ctx.stroke();

    ctx.fillStyle = pal.warm;
    ctx.font = `700 ${Math.round(8.5 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`! ${tag}`, cx - 117 * scale, ty + 9 * scale);
    ctx.restore();
  });
}

/**
 * Chapter 2 (5–10s): Evidence-Backed Clinical Physiotherapy — Shrug-Drop & W-Retraction + Clinical Sources
 */
function drawChapter2SolutionPhysio(ctx, cx, cy, scale, localT, pal) {
  // Subtle clinical evidence source strip above stage
  ctx.fillStyle = pal.accent;
  ctx.font = `700 ${Math.round(9 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EVIDENCE BASIS  ·  PUBMED  ·  NHS  ·  APTA  ·  AAO', cx, cy - 70 * scale);

  if (localT < 0.54) {
    // Part A: Autogenic Shrug & Drop
    const p = localT / 0.54;
    let offset = 0;
    if (p < 0.38) offset = -22 * easeInOut(p / 0.38);
    else if (p < 0.56) offset = -22;
    else offset = -22 + 42 * easeInOut((p - 0.56) / 0.44);
    const isDropping = p >= 0.56;

    // Upper lift band & lower release band
    drawRoundedRect(ctx, cx - 122 * scale, cy - 36 * scale, 244 * scale, 32 * scale, 8 * scale);
    ctx.fillStyle = pal.warmSoft;
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 119, 6, 0.35)';
    ctx.lineWidth = 1.2 * scale;
    ctx.stroke();

    drawRoundedRect(ctx, cx - 122 * scale, cy + 4 * scale, 244 * scale, 36 * scale, 8 * scale);
    ctx.fillStyle = pal.accentSoft;
    ctx.fill();
    ctx.strokeStyle = 'rgba(5, 150, 105, 0.45)';
    ctx.lineWidth = 1.3 * scale;
    ctx.stroke();

    // Band labels
    ctx.font = `700 ${Math.round(8.5 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.fillStyle = pal.warm;
    ctx.fillText('LIFT 2s', cx + 112 * scale, cy - 20 * scale);
    ctx.fillStyle = pal.accent;
    ctx.fillText('MELT DROP 6s', cx + 112 * scale, cy + 22 * scale);

    // Neutral center hairline
    ctx.strokeStyle = pal.dashLine;
    ctx.setLineDash([5 * scale, 5 * scale]);
    ctx.beginPath();
    ctx.moveTo(cx - 134 * scale, cy);
    ctx.lineTo(cx + 134 * scale, cy);
    ctx.stroke();
    ctx.setLineDash([]);

    // Head
    ctx.fillStyle = pal.headFill;
    ctx.strokeStyle = pal.strokeBody;
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy - 46 * scale, 13 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Animated shoulder line
    const sy = cy + offset * scale;
    ctx.strokeStyle = isDropping ? pal.accent : pal.warm;
    ctx.lineWidth = 4.4 * scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 64 * scale, sy);
    ctx.quadraticCurveTo(cx, sy - 9 * scale, cx + 64 * scale, sy);
    ctx.stroke();

    [cx - 64 * scale, cx + 64 * scale].forEach((sx) => {
      ctx.fillStyle = isDropping ? pal.accent : pal.warm;
      ctx.beginPath();
      ctx.arc(sx, sy, 6.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    // Part B: Scapular W-Retraction chest open
    const p = (localT - 0.54) / 0.46;
    const expand = easeInOut(Math.sin(p * Math.PI));
    const auraR = (42 + expand * 34) * scale;

    ctx.fillStyle = pal.accentSoft;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy - 2 * scale, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const wSpread = (44 + expand * 16) * scale;
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 4 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - wSpread - 16 * scale, cy - 24 * scale);
    ctx.lineTo(cx - wSpread, cy + 16 * scale);
    ctx.lineTo(cx - 22 * scale, cy - 6 * scale);
    ctx.lineTo(cx + 22 * scale, cy - 6 * scale);
    ctx.lineTo(cx + wSpread, cy + 16 * scale);
    ctx.lineTo(cx + wSpread + 16 * scale, cy - 24 * scale);
    ctx.stroke();

    ctx.fillStyle = pal.headFill;
    ctx.strokeStyle = pal.strokeBody;
    ctx.lineWidth = 2.2 * scale;
    ctx.beginPath();
    ctx.arc(cx, cy - 42 * scale, 13 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.accent;
    ctx.font = `700 ${Math.round(9 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('SCAPULAR W · CHEST OPEN', cx, cy + 48 * scale);
  }
}

/**
 * Chapter 3 (10–15s): Full-Body 4-Zone Coverage (Neck, Eyes, Wrists, Breath)
 */
function drawChapter3FullBody(ctx, cx, cy, scale, localT, pal) {
  const zones = [
    { id: 'neck', label: 'NECK', sub: 'Chin Tuck' },
    { id: 'eyes', label: 'EYES', sub: '20-20-20' },
    { id: 'wrists', label: 'WRISTS', sub: 'Tendon Glide' },
    { id: 'breath', label: 'BREATH', sub: '4s In · 6s Out' },
  ];

  const cardW = 86 * scale;
  const cardH = 98 * scale;
  const gap = 10 * scale;
  const totalW = cardW * 4 + gap * 3;
  const startX = cx - totalW * 0.5;
  const activeIdx = Math.min(3, Math.floor(localT * 4));

  zones.forEach((zone, idx) => {
    const x = startX + idx * (cardW + gap);
    const y = cy - cardH * 0.5 - 4 * scale;
    const isCurrent = idx === activeIdx;
    const isReached = idx <= activeIdx;
    const cardCx = x + cardW * 0.5;
    const iconCy = y + 36 * scale;

    drawRoundedRect(ctx, x, y, cardW, cardH, 11 * scale);
    ctx.fillStyle = isCurrent ? pal.cardActiveFill : pal.cardFill;
    ctx.fill();
    ctx.strokeStyle = isCurrent ? pal.accent : isReached ? 'rgba(5, 150, 105, 0.36)' : pal.cardBorder;
    ctx.lineWidth = (isCurrent ? 2.1 : 1.2) * scale;
    ctx.stroke();

    const subT = (localT * 4) % 1;

    if (zone.id === 'neck') {
      // Chin tuck gliding back onto neutral plumb line
      const slide = isCurrent ? easeInOut(Math.sin(subT * Math.PI)) : 1;
      const hx = cardCx + (1 - slide) * 14 * scale;
      ctx.strokeStyle = pal.dashLine;
      ctx.setLineDash([3 * scale, 3 * scale]);
      ctx.lineWidth = 1.4 * scale;
      ctx.beginPath();
      ctx.moveTo(cardCx, iconCy - 18 * scale);
      ctx.lineTo(cardCx, iconCy + 20 * scale);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = pal.headFill;
      ctx.strokeStyle = isCurrent ? pal.accent : pal.strokeBody;
      ctx.lineWidth = 2.2 * scale;
      ctx.beginPath();
      ctx.arc(hx, iconCy, 11 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (zone.id === 'eyes') {
      // Proper dual eyes performing a calm slow blink hydration wave
      const blink = isCurrent ? Math.abs(Math.cos(subT * Math.PI)) : 0.85;
      const eyeH = Math.max(1.8, 7.5 * blink) * scale;
      [-15 * scale, 15 * scale].forEach((dx) => {
        ctx.strokeStyle = isCurrent ? pal.accent : pal.strokeBody;
        ctx.lineWidth = 2 * scale;
        ctx.beginPath();
        ctx.ellipse(cardCx + dx, iconCy, 11 * scale, eyeH, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (blink > 0.35) {
          ctx.fillStyle = isCurrent ? pal.teal : pal.strokeBody;
          ctx.beginPath();
          ctx.arc(cardCx + dx, iconCy, 3.2 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (zone.id === 'wrists') {
      // 5-finger bloom fanning smoothly from soft fist
      const bloom = isCurrent ? easeInOut(Math.sin(subT * Math.PI)) : 0.8;
      ctx.strokeStyle = isCurrent ? pal.accent : pal.strokeBody;
      ctx.lineWidth = 2.2 * scale;
      ctx.lineCap = 'round';
      for (let f = -2; f <= 2; f += 1) {
        const ang = -Math.PI / 2 + f * (0.2 + bloom * 0.16);
        const len = (11 + bloom * 10 - Math.abs(f) * 1.4) * scale;
        ctx.beginPath();
        ctx.moveTo(cardCx, iconCy + 10 * scale);
        ctx.lineTo(cardCx + Math.cos(ang) * len, iconCy + 10 * scale + Math.sin(ang) * len);
        ctx.stroke();
      }
      ctx.fillStyle = isCurrent ? pal.accent : pal.strokeBody;
      ctx.beginPath();
      ctx.arc(cardCx, iconCy + 11 * scale, 4.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 4s/6s Vagal breath sine curve with gliding orb
      ctx.strokeStyle = isCurrent ? pal.accent : pal.strokeBody;
      ctx.lineWidth = 2.4 * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cardCx - 24 * scale, iconCy + 10 * scale);
      ctx.bezierCurveTo(
        cardCx - 12 * scale,
        iconCy + 10 * scale,
        cardCx - 10 * scale,
        iconCy - 12 * scale,
        cardCx - 2 * scale,
        iconCy - 12 * scale
      );
      ctx.bezierCurveTo(
        cardCx + 10 * scale,
        iconCy - 12 * scale,
        cardCx + 14 * scale,
        iconCy + 10 * scale,
        cardCx + 24 * scale,
        iconCy + 10 * scale
      );
      ctx.stroke();

      const ox = cardCx - 24 * scale + subT * 48 * scale;
      const oy = iconCy + 10 * scale - Math.sin(subT * Math.PI) * 20 * scale;
      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(ox, oy, 4 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = isCurrent ? pal.accent : pal.ink;
    ctx.font = `700 ${Math.round(9.5 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(zone.label, cardCx, y + 72 * scale);

    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 ${Math.round(8.5 * scale)}px "DM Sans", sans-serif`;
    ctx.fillText(zone.sub, cardCx, y + 86 * scale);
  });
}

/**
 * Chapter 4 (15–20s): Playable Recovery Game Room (Sunset Coast Cruise, Firefly Catch, Lantern Gaze)
 */
function drawChapter4GameRoom(ctx, cx, cy, scale, localT, pal) {
  const games = [
    { id: 'cruise', label: 'COAST CRUISE', tag: 'Posture Steer' },
    { id: 'firefly', label: 'FIREFLY CATCH', tag: 'Finger Bloom' },
    { id: 'lantern', label: 'LANTERN GAZE', tag: 'Eye Pursuit' },
  ];

  const cardW = 114 * scale;
  const cardH = 104 * scale;
  const gap = 12 * scale;
  const totalW = cardW * 3 + gap * 2;
  const startX = cx - totalW * 0.5;
  const activeIdx = Math.min(2, Math.floor(localT * 3));

  games.forEach((game, idx) => {
    const x = startX + idx * (cardW + gap);
    const y = cy - cardH * 0.5 - 4 * scale;
    const isCurrent = idx === activeIdx;
    const gx = x + 8 * scale;
    const gy = y + 8 * scale;
    const gw = cardW - 16 * scale;
    const gh = 58 * scale;

    drawRoundedRect(ctx, x, y, cardW, cardH, 12 * scale);
    ctx.fillStyle = isCurrent ? pal.cardActiveFill : pal.cardFill;
    ctx.fill();
    ctx.strokeStyle = isCurrent ? pal.accent : pal.cardBorder;
    ctx.lineWidth = (isCurrent ? 2.2 : 1.2) * scale;
    ctx.stroke();

    // Inner game viewport
    ctx.save();
    drawRoundedRect(ctx, gx, gy, gw, gh, 7 * scale);
    ctx.clip();

    if (game.id === 'cruise') {
      // Sunset Coast Cruise miniature
      const sky = ctx.createLinearGradient(gx, gy, gx, gy + gh);
      sky.addColorStop(0, '#1E3A5F');
      sky.addColorStop(0.55, '#F59E0B');
      sky.addColorStop(1, '#1E293B');
      ctx.fillStyle = sky;
      ctx.fillRect(gx, gy, gw, gh);

      // Sun
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(gx + gw * 0.5, gy + gh * 0.44, 11 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Road trapezoid
      const sway = Math.sin(localT * Math.PI * 4) * 8 * scale;
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.42 + sway * 0.4, gy + gh * 0.54);
      ctx.lineTo(gx + gw * 0.58 + sway * 0.4, gy + gh * 0.54);
      ctx.lineTo(gx + gw * 0.88, gy + gh);
      ctx.lineTo(gx + gw * 0.12, gy + gh);
      ctx.closePath();
      ctx.fill();

      // Moving dashed road centerline
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.8 * scale;
      ctx.setLineDash([4 * scale, 4 * scale]);
      ctx.lineDashOffset = -localT * 42 * scale;
      ctx.beginPath();
      ctx.moveTo(gx + gw * 0.5 + sway * 0.4, gy + gh * 0.55);
      ctx.lineTo(gx + gw * 0.5, gy + gh);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (game.id === 'firefly') {
      // Twilight garden with glowing golden fireflies + blooming palm arc
      const bg = ctx.createLinearGradient(gx, gy, gx, gy + gh);
      bg.addColorStop(0, '#0F2428');
      bg.addColorStop(1, '#163834');
      ctx.fillStyle = bg;
      ctx.fillRect(gx, gy, gw, gh);

      // Blooming palm aura at bottom center
      const bloom = 0.5 + 0.5 * Math.sin(localT * Math.PI * 4);
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.8 * scale;
      ctx.beginPath();
      ctx.arc(gx + gw * 0.5, gy + gh * 0.78, (10 + bloom * 6) * scale, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Floating glowing fireflies
      for (let i = 0; i < 4; i += 1) {
        const fx = gx + gw * (0.2 + i * 0.2) + Math.sin(localT * 5 + i * 1.7) * 6 * scale;
        const fy = gy + gh * (0.3 + (i % 2) * 0.22) + Math.cos(localT * 4 + i) * 5 * scale;
        ctx.fillStyle = 'rgba(251, 191, 36, 0.32)';
        ctx.beginPath();
        ctx.arc(fx, fy, 6 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Horizon Lantern Gaze sky + drifting lantern + smooth gaze reticle
      const night = ctx.createLinearGradient(gx, gy, gx, gy + gh);
      night.addColorStop(0, '#131F36');
      night.addColorStop(1, '#1C3640');
      ctx.fillStyle = night;
      ctx.fillRect(gx, gy, gw, gh);

      const lx = gx + gw * 0.5 + Math.sin(localT * Math.PI * 2.5) * gw * 0.28;
      const ly = gy + gh * 0.48 + Math.sin(localT * Math.PI * 5) * gh * 0.14;

      // Lantern warm glow
      ctx.fillStyle = 'rgba(245, 158, 11, 0.3)';
      ctx.beginPath();
      ctx.arc(lx, ly, 12 * scale, 0, Math.PI * 2);
      ctx.fill();

      drawRoundedRect(ctx, lx - 5 * scale, ly - 7 * scale, 10 * scale, 13 * scale, 3 * scale);
      ctx.fillStyle = '#FBBF24';
      ctx.fill();

      // Gaze reticle locked smoothly onto lantern
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.6 * scale;
      ctx.beginPath();
      ctx.arc(lx, ly, 10.5 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = isCurrent ? pal.accent : pal.ink;
    ctx.font = `700 ${Math.round(9 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.label, x + cardW * 0.5, y + 79 * scale);

    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 ${Math.round(8.5 * scale)}px "DM Sans", sans-serif`;
    ctx.fillText(game.tag, x + cardW * 0.5, y + 92 * scale);
  });
}

/**
 * Chapter 5 (20–25s): 3-Second Setup · 100% Private On-Device or No-Webcam Mode
 */
function drawChapter5Privacy(ctx, cx, cy, scale, localT, pal) {
  const stepPositions = [cx - 114 * scale, cx, cx + 114 * scale];
  const activeStep = localT < 0.34 ? 0 : localT < 0.67 ? 1 : 2;

  ctx.strokeStyle = 'rgba(5, 150, 105, 0.38)';
  ctx.lineWidth = 2 * scale;
  ctx.beginPath();
  ctx.moveTo(stepPositions[0] + 42 * scale, cy - 6 * scale);
  ctx.lineTo(stepPositions[2] - 42 * scale, cy - 6 * scale);
  ctx.stroke();

  const labels = [
    { top: '1 · 3s LOCK', sub: 'Neutral Calibration' },
    { top: '2 · 0 B SENT', sub: 'On-Device Camera' },
    { top: '3 · ANY DESK', sub: 'Keyboard Fallback' },
  ];

  stepPositions.forEach((sx, idx) => {
    const isActive = idx <= activeStep;
    const isCurrent = idx === activeStep;
    const cardW = 96 * scale;
    const cardH = 92 * scale;
    drawRoundedRect(ctx, sx - cardW * 0.5, cy - 52 * scale, cardW, cardH, 12 * scale);
    ctx.fillStyle = isCurrent ? pal.cardActiveFill : pal.cardFill;
    ctx.fill();
    ctx.strokeStyle = isCurrent ? pal.accent : isActive ? 'rgba(5, 150, 105, 0.42)' : pal.cardBorder;
    ctx.lineWidth = (isCurrent ? 2.2 : 1.3) * scale;
    ctx.stroke();

    if (idx === 0) {
      // 3s radial calibration lock
      const prog = idx < activeStep ? 1 : easeInOut(Math.min(1, localT / 0.34));
      ctx.strokeStyle = pal.dashLine;
      ctx.lineWidth = 3 * scale;
      ctx.beginPath();
      ctx.arc(sx, cy - 20 * scale, 16 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(sx, cy - 20 * scale, 16 * scale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      ctx.stroke();
      ctx.fillStyle = pal.ink;
      ctx.font = `700 ${Math.round(10 * scale)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('3s', sx, cy - 20 * scale);
    } else if (idx === 1) {
      // Privacy shield with local shoulder landmark dots inside
      ctx.strokeStyle = pal.accent;
      ctx.fillStyle = pal.accentSoft;
      ctx.lineWidth = 2 * scale;
      ctx.beginPath();
      ctx.moveTo(sx, cy - 39 * scale);
      ctx.lineTo(sx + 17 * scale, cy - 32 * scale);
      ctx.lineTo(sx + 15 * scale, cy - 12 * scale);
      ctx.quadraticCurveTo(sx, cy - 1 * scale, sx - 15 * scale, cy - 12 * scale);
      ctx.lineTo(sx - 17 * scale, cy - 32 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Checkmark / pose dots inside shield
      ctx.fillStyle = pal.accent;
      [
        [sx, cy - 27 * scale],
        [sx - 7 * scale, cy - 17 * scale],
        [sx + 7 * scale, cy - 17 * scale],
      ].forEach(([px, py]) => {
        ctx.beginPath();
        ctx.arc(px, py, 2.5 * scale, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      // Keyboard / No-Webcam keys
      const keyW = 14 * scale;
      const keyH = 13 * scale;
      const keys = [
        [sx - 16 * scale, cy - 21 * scale],
        [sx, cy - 21 * scale],
        [sx + 16 * scale, cy - 21 * scale],
        [sx, cy - 36 * scale],
      ];
      keys.forEach(([kx, ky], ki) => {
        drawRoundedRect(ctx, kx - keyW * 0.5, ky - keyH * 0.5, keyW, keyH, 3 * scale);
        ctx.fillStyle = ki === 3 && isCurrent ? pal.accentSoft : pal.cardFill;
        ctx.fill();
        ctx.strokeStyle = isCurrent ? pal.accent : pal.strokeBody;
        ctx.lineWidth = 1.5 * scale;
        ctx.stroke();
      });
    }

    ctx.fillStyle = isCurrent ? pal.accent : pal.ink;
    ctx.font = `700 ${Math.round(9 * scale)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labels[idx].top, sx, cy + 14 * scale);

    ctx.fillStyle = pal.inkMuted;
    ctx.font = `500 ${Math.round(8.2 * scale)}px "DM Sans", sans-serif`;
    ctx.fillText(labels[idx].sub, sx, cy + 28 * scale);
  });
}

/**
 * Chapter 6 (25–30s): Feel the Value — Hero HP 44 -> 100, radiant posture emblem & daily benefits
 */
function drawChapter6ProductValue(ctx, cx, cy, scale, localT, pal) {
  const fill = easeOutCubic(Math.min(1, localT * 1.15));
  const arcR = 40 * scale;

  const hpRatio = 0.44 + 0.56 * fill;
  const hpVal = Math.round(hpRatio * 100);
  const bonusHp = Math.round(56 * fill);
  drawHeroHpBar(
    ctx,
    cx - 106 * scale,
    cy - 70 * scale,
    212 * scale,
    12 * scale,
    hpRatio,
    `BODY ENERGY ${hpVal}/100  (+${bonusHp} RECHARGED)`,
    pal.accent,
    scale,
    pal
  );

  const emblemY = cy - 2 * scale;
  const halo = ctx.createRadialGradient(cx, emblemY, 8 * scale, cx, emblemY, 96 * scale);
  halo.addColorStop(0, 'rgba(5, 150, 105, 0.24)');
  halo.addColorStop(1, 'rgba(5, 150, 105, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, emblemY, 96 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Gentle expanding breath ring
  const ripple = (localT * 1.4) % 1;
  ctx.strokeStyle = `rgba(5, 150, 105, ${0.42 * (1 - ripple)})`;
  ctx.lineWidth = 1.6 * scale;
  ctx.beginPath();
  ctx.arc(cx, emblemY, arcR + ripple * 28 * scale, 0, Math.PI * 2);
  ctx.stroke();

  // Readiness progress arc
  ctx.strokeStyle = pal.dashLine;
  ctx.lineWidth = 5.5 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, emblemY, arcR, Math.PI * 0.78, Math.PI * 2.22);
  ctx.stroke();

  ctx.strokeStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(cx, emblemY, arcR, Math.PI * 0.78, Math.PI * 0.78 + Math.PI * 1.44 * (0.28 + 0.72 * fill));
  ctx.stroke();

  // Balanced shoulders & aligned spine emblem
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 3.2 * scale;
  ctx.beginPath();
  ctx.moveTo(cx - 20 * scale, emblemY + 8 * scale);
  ctx.quadraticCurveTo(cx, emblemY - 2 * scale, cx + 20 * scale, emblemY + 8 * scale);
  ctx.stroke();

  ctx.strokeStyle = pal.strokeBody;
  ctx.lineWidth = 2.2 * scale;
  ctx.beginPath();
  ctx.moveTo(cx, emblemY - 17 * scale);
  ctx.lineTo(cx, emblemY + 17 * scale);
  ctx.stroke();

  ctx.fillStyle = pal.strokeBody;
  ctx.beginPath();
  ctx.arc(cx, emblemY - 17 * scale, 4.8 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Crisp value summary line below emblem
  ctx.fillStyle = pal.accent;
  ctx.font = `700 ${Math.round(9 * scale)}px "JetBrains Mono", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('3 MIN / DAY  ·  100% PRIVATE  ·  CLINICALLY GROUNDED', cx, cy + 52 * scale);
}

function drawCalmPosterScene(ctx, width, height, scale, idlePulse, isBurmese, t, pal) {
  const cx = width * 0.5;
  const cy = height * 0.43;
  const cycle = ((idlePulse || 0) % 6) / 6;
  // Smooth slow lift (0..0.38) -> gentle hold (0.38..0.52) -> soothing release drop (0.52..1)
  let liftOffset = 0;
  if (cycle < 0.38) {
    liftOffset = -14 * easeInOut(cycle / 0.38);
  } else if (cycle < 0.52) {
    liftOffset = -14;
  } else {
    liftOffset = -14 + 24 * easeInOut((cycle - 0.52) / 0.48);
  }
  const releasing = cycle >= 0.52;

  // Soft concentric calm breath rings
  for (let i = 0; i < 3; i += 1) {
    const breathR = (54 + i * 24 + Math.sin((idlePulse || 0) * 1.1 + i * 0.7) * 4) * scale;
    ctx.strokeStyle = i === 0 ? pal.accentSoft : pal.gridDot;
    ctx.lineWidth = (i === 0 ? 2.2 : 1.2) * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, breathR, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle camera alignment corner brackets around figure
  const bw = 156 * scale;
  const bh = 108 * scale;
  const bx = cx - bw * 0.5;
  const by = cy - bh * 0.52;
  const cLen = 13 * scale;
  ctx.strokeStyle = releasing ? pal.accent : pal.teal;
  ctx.lineWidth = 2 * scale;
  ctx.lineCap = 'round';
  const corners = [
    [bx, by + cLen, bx, by, bx + cLen, by],
    [bx + bw - cLen, by, bx + bw, by, bx + bw, by + cLen],
    [bx, by + bh - cLen, bx, by + bh, bx + cLen, by + bh],
    [bx + bw - cLen, by + bh, bx + bw, by + bh, bx + bw, by + bh - cLen],
  ];
  corners.forEach(([x1, y1, x2, y2, x3, y3]) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.stroke();
  });

  // Calm upright head + releasing shoulders silhouette
  const shoulderY = cy + (10 + liftOffset * 0.55) * scale;
  ctx.fillStyle = pal.accentSoft;
  ctx.beginPath();
  ctx.ellipse(cx, shoulderY + 14 * scale, 52 * scale, 22 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = pal.strokeBody;
  ctx.lineWidth = 3.4 * scale;
  ctx.beginPath();
  ctx.moveTo(cx - 50 * scale, cy + 44 * scale);
  ctx.quadraticCurveTo(cx - 46 * scale, shoulderY, cx - 18 * scale, shoulderY - 2 * scale);
  ctx.lineTo(cx + 18 * scale, shoulderY - 2 * scale);
  ctx.quadraticCurveTo(cx + 46 * scale, shoulderY, cx + 50 * scale, cy + 44 * scale);
  ctx.stroke();

  // Gentle downward release arrows on both shoulders
  const arrowAlpha = releasing ? 0.9 : 0.42;
  ctx.save();
  ctx.globalAlpha = arrowAlpha;
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 2 * scale;
  [-34, 34].forEach((dx) => {
    const ax = cx + dx * scale;
    const ay = shoulderY - 12 * scale;
    ctx.beginPath();
    ctx.moveTo(ax, ay - 7 * scale);
    ctx.lineTo(ax, ay + 7 * scale);
    ctx.moveTo(ax - 4 * scale, ay + 3 * scale);
    ctx.lineTo(ax, ay + 7 * scale);
    ctx.lineTo(ax + 4 * scale, ay + 3 * scale);
    ctx.stroke();
  });
  ctx.restore();

  // Head
  ctx.fillStyle = pal.headFill;
  ctx.beginPath();
  ctx.arc(cx, cy - 22 * scale, 15.5 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.accent;
  ctx.lineWidth = 2.5 * scale;
  ctx.stroke();

  // Bottom clean 3-step visual cue bar (zero paragraph clutter)
  const scrimTop = height * 0.68;
  const scrim = ctx.createLinearGradient(0, scrimTop, 0, height);
  scrim.addColorStop(0, pal.scrim0);
  scrim.addColorStop(0.45, pal.scrim1);
  scrim.addColorStop(1, pal.scrim2);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, scrimTop, width, height - scrimTop);

  const steps = [
    t('explainer.posterStep1'),
    t('explainer.posterStep2'),
    t('explainer.posterStep3'),
  ];
  const padX = Math.round(18 * scale);
  const gap = Math.round(8 * scale);
  const pillH = Math.round((isBurmese ? 28 : 25) * scale);
  const pillY = height - pillH - Math.round(13 * scale);
  const pillW = (width - padX * 2 - gap * 2) / 3;
  const fontSize = Math.max(10, Math.round((isBurmese ? 10.5 : 11) * scale));

  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "Noto Sans Myanmar", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  steps.forEach((label, idx) => {
    const px = padX + idx * (pillW + gap);
    drawRoundedRect(ctx, px, pillY, pillW, pillH, 7 * scale);
    ctx.fillStyle = idx === 1 ? pal.cardActiveFill : pal.cardFill;
    ctx.fill();
    ctx.strokeStyle = idx === 1 ? pal.accent : pal.cardBorder;
    ctx.lineWidth = 1.1 * scale;
    ctx.stroke();

    ctx.fillStyle = idx === 1 ? pal.accent : pal.ink;
    const clipped = wrapTextLines(ctx, label, pillW - 10 * scale, 1)[0] || label;
    ctx.fillText(clipped, px + pillW * 0.5, pillY + pillH * 0.5 + 0.5 * scale);
  });
}

/**
 * Render one complete frame of the 30-second bilingual explainer film.
 */
export function renderExplainerFrame(
  ctx,
  width,
  height,
  elapsedSec,
  { locale, t, idlePulse = 0, colorMode = 'light', posterMode = false }
) {
  const frame = getExplainerFrameState(elapsedSec);
  const scale = Math.min(width / 560, height / 315);
  const isBurmese = locale === 'my';
  const pal = getExplainerPalette(colorMode);

  // 1. Calm atmospheric studio stage backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, pal.bg0);
  bg.addColorStop(0.55, pal.bg1);
  bg.addColorStop(1, pal.bg2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural dot grid
  ctx.fillStyle = pal.gridDot;
  const step = Math.max(20, Math.round(26 * scale));
  for (let gx = step; gx < width; gx += step) {
    for (let gy = step; gy < height; gy += step) {
      ctx.fillRect(gx, gy, 1.35, 1.35);
    }
  }

  // Gentle ambient floating motes
  const drift = elapsedSec > 0 ? elapsedSec * 15 : idlePulse * 14;
  for (let i = 0; i < 8; i += 1) {
    const mx = ((i * 97 + drift) % (width + 40)) - 20;
    const my =
      height * (0.16 + ((i * 29) % 40) / 100) +
      Math.sin((elapsedSec + idlePulse) * 0.9 + i) * 6 * scale;
    ctx.fillStyle =
      !posterMode && frame.chapter.phase === 'problem' && i % 3 === 0
        ? pal.moteWarm
        : i % 3 === 0
          ? pal.moteAccent
          : pal.moteSoft;
    ctx.beginPath();
    ctx.arc(mx, my, (2 + (i % 3)) * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pre-play calm visual poster mode: self-explanatory motion + 3-step cue without wall-of-text captions
  if (posterMode) {
    drawCalmPosterScene(ctx, width, height, scale, idlePulse, isBurmese, t, pal);
    return;
  }

  // 2. Top 6-Segment Story Progress Rail
  drawStoryProgressRail(ctx, width, Math.min(EXPLAINER_DURATION_SEC, elapsedSec), scale, pal);

  // 3. Active Chapter Motion Graphics in upper-middle stage with clear sky below progress rail
  const stageCx = width * 0.5;
  const stageCy = height * 0.39;
  const effectiveLocalT =
    elapsedSec === 0 && idlePulse > 0 ? 0.44 + 0.18 * Math.sin(idlePulse * 1.15) : frame.localT;

  ctx.save();
  ctx.globalAlpha = frame.chapterAlpha;
  if (frame.chapter.id === 'problem-strain') {
    drawChapter1ProblemStrain(ctx, stageCx, stageCy, scale, effectiveLocalT, pal);
  } else if (frame.chapter.id === 'solution-physio') {
    drawChapter2SolutionPhysio(ctx, stageCx, stageCy, scale, effectiveLocalT, pal);
  } else if (frame.chapter.id === 'solution-fullbody') {
    drawChapter3FullBody(ctx, stageCx, stageCy, scale, effectiveLocalT, pal);
  } else if (frame.chapter.id === 'product-gameroom') {
    drawChapter4GameRoom(ctx, stageCx, stageCy, scale, effectiveLocalT, pal);
  } else if (frame.chapter.id === 'product-privacy') {
    drawChapter5Privacy(ctx, stageCx, stageCy, scale, effectiveLocalT, pal);
  } else {
    drawChapter6ProductValue(ctx, stageCx, stageCy, scale, effectiveLocalT, pal);
  }
  ctx.restore();

  // 4. Measured lower contrast scrim for razor-sharp English & Burmese captions
  const scrimTop = height * 0.56;
  const scrim = ctx.createLinearGradient(0, scrimTop, 0, height);
  scrim.addColorStop(0, pal.scrim0);
  scrim.addColorStop(0.36, pal.scrim1);
  scrim.addColorStop(1, pal.scrim2);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, scrimTop, width, height - scrimTop);

  // 5. Localized Chapter Kicker, Headline & Subtitle
  const padX = Math.round(20 * scale);
  const maxTextW = width - padX * 2;
  const titleText = t(frame.chapter.titleKey);
  const captionText = t(frame.chapter.captionKey);
  const kickerText = `${String(frame.chapterIndex + 1).padStart(2, '0')} · ${t(frame.chapter.kickerKey)}`;
  const kickerColor = frame.chapter.phase === 'problem' ? pal.warm : pal.accent;

  ctx.save();
  ctx.globalAlpha = Math.max(0.75, frame.chapterAlpha);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const kickerFontSize = Math.max(10, Math.round(10.5 * scale));
  ctx.fillStyle = kickerColor;
  ctx.font = `700 ${kickerFontSize}px "JetBrains Mono", "Noto Sans Myanmar", sans-serif`;
  ctx.fillText(kickerText, padX, height - Math.round((isBurmese ? 110 : 102) * scale));

  const titleFontSize = Math.max(14, Math.round((isBurmese ? 15 : 17.5) * scale));
  ctx.fillStyle = pal.ink;
  ctx.font = `700 ${titleFontSize}px "Plus Jakarta Sans", "Noto Sans Myanmar", sans-serif`;
  const titleLines = wrapTextLines(ctx, titleText, maxTextW, 1);
  ctx.fillText(titleLines[0] || titleText, padX, height - Math.round((isBurmese ? 91 : 83) * scale));

  const captionFontSize = Math.max(11, Math.round((isBurmese ? 11.2 : 12) * scale));
  const lineH = Math.round(captionFontSize * (isBurmese ? 1.54 : 1.36));
  ctx.fillStyle = pal.inkSub;
  ctx.font = `400 ${captionFontSize}px "DM Sans", "Noto Sans Myanmar", sans-serif`;
  const captionLines = wrapTextLines(ctx, captionText, maxTextW, 3);
  captionLines.forEach((line, idx) => {
    ctx.fillText(line, padX, height - Math.round((isBurmese ? 62 : 56) * scale) + idx * lineH);
  });

  ctx.restore();
}
