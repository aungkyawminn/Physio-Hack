/**
 * Physio Hack — Real-Time Motion Signal Processing & Landmark Stabilization
 * Pure JavaScript (zero DOM dependencies) for deterministic unit testing.
 *
 * Implements:
 * 1. Adaptive One-Euro Filter (Casiez et al., 2012) for jitter-free static posture
 *    combined with low-latency tracking during intentional movement.
 * 2. Multi-point 3D Landmark Smoother for 33-point Pose & 21-point Hand skeletons.
 * 3. Persistent Hand Slot Matcher to prevent MediaPipe two-hand array swapping.
 * 4. Outlier-resistant trimmed mean for 3-second neutral posture calibration.
 */

const TWO_PI = Math.PI * 2;

function smoothingAlpha(dtSec, cutoffHz) {
  const safeCutoff = Math.max(0.01, cutoffHz);
  const tau = 1 / (TWO_PI * safeCutoff);
  return 1 / (1 + tau / dtSec);
}

/**
 * Create a scalar One-Euro Filter instance.
 * - minCutoff: base low-pass cutoff (Hz) when stationary; lower = smoother rest.
 * - beta: speed responsiveness coefficient; higher = less lag on fast moves.
 * - dCutoff: cutoff (Hz) for derivative estimation.
 * - maxGapSec: reset filter automatically if frame gap exceeds this threshold.
 */
export function createOneEuroFilter({
  minCutoff = 1.6,
  beta = 3.5,
  dCutoff = 1.0,
  maxGapSec = 0.45,
} = {}) {
  let initialized = false;
  let prevX = 0;
  let prevDx = 0;

  return {
    filter(value, dtSec = 1 / 30) {
      const x = Number(value);
      if (!Number.isFinite(x)) {
        return initialized ? prevX : 0;
      }
      const dt = Number(dtSec);
      if (!initialized || !Number.isFinite(dt) || dt <= 0.0001 || dt > maxGapSec) {
        initialized = true;
        prevX = x;
        prevDx = 0;
        return x;
      }

      const rawDx = (x - prevX) / dt;
      const alphaD = smoothingAlpha(dt, dCutoff);
      const smoothedDx = prevDx + alphaD * (rawDx - prevDx);
      const dynamicCutoff = minCutoff + beta * Math.abs(smoothedDx);
      const alphaX = smoothingAlpha(dt, dynamicCutoff);
      const filteredX = prevX + alphaX * (x - prevX);

      prevX = filteredX;
      prevDx = smoothedDx;
      return filteredX;
    },

    reset() {
      initialized = false;
      prevX = 0;
      prevDx = 0;
    },
  };
}

/**
 * Create a per-landmark 3D One-Euro smoother for a skeleton of `numLandmarks` points.
 * Preserves MediaPipe visibility/presence metadata untouched.
 */
export function createLandmarkSmoother({
  numLandmarks = 33,
  minCutoff = 1.6,
  beta = 3.5,
  dCutoff = 1.0,
  zMinCutoff = null,
  filterZ = true,
  maxGapSec = 0.45,
} = {}) {
  const effectiveZCutoff = zMinCutoff ?? Math.max(0.7, minCutoff * 0.72);
  const filters = Array.from({ length: numLandmarks }, () => ({
    x: createOneEuroFilter({ minCutoff, beta, dCutoff, maxGapSec }),
    y: createOneEuroFilter({ minCutoff, beta, dCutoff, maxGapSec }),
    z: createOneEuroFilter({ minCutoff: effectiveZCutoff, beta: beta * 0.7, dCutoff, maxGapSec }),
  }));

  return {
    filter(landmarks, dtSec = 1 / 30) {
      if (!Array.isArray(landmarks) || landmarks.length === 0) {
        return null;
      }
      const count = Math.min(landmarks.length, filters.length);
      const out = new Array(landmarks.length);
      for (let i = 0; i < count; i += 1) {
        const pt = landmarks[i];
        if (!pt) {
          out[i] = pt;
          continue;
        }
        const f = filters[i];
        const next = {
          x: f.x.filter(pt.x, dtSec),
          y: f.y.filter(pt.y, dtSec),
          z: filterZ ? f.z.filter(pt.z ?? 0, dtSec) : (pt.z ?? 0),
        };
        if (pt.visibility !== undefined) next.visibility = pt.visibility;
        if (pt.presence !== undefined) next.presence = pt.presence;
        out[i] = next;
      }
      for (let i = count; i < landmarks.length; i += 1) {
        out[i] = landmarks[i];
      }
      return out;
    },

    reset() {
      for (let i = 0; i < filters.length; i += 1) {
        filters[i].x.reset();
        filters[i].y.reset();
        filters[i].z.reset();
      }
    },
  };
}

/**
 * Extract normalized handedness string ('Left' | 'Right' | null) from MediaPipe HandLandmarker output.
 */
function parseHandedness(entry) {
  if (!entry) return null;
  if (typeof entry === 'string') return entry;
  const first = Array.isArray(entry) ? entry[0] : entry;
  const label = first?.categoryName || first?.displayName || first?.label || null;
  if (label === 'Left' || label === 'Right') return label;
  return null;
}

function getPalmCentroid(landmarks) {
  const wrist = landmarks?.[0];
  const middleMcp = landmarks?.[9];
  if (wrist && middleMcp) {
    return {
      cx: (wrist.x + middleMcp.x) * 0.5,
      cy: (wrist.y + middleMcp.y) * 0.5,
    };
  }
  const fallback = wrist || landmarks?.[0] || { x: 0.5, y: 0.5 };
  return { cx: fallback.x, cy: fallback.y };
}

/**
 * Stabilize two-hand ordering across frames so MediaPipe swapping result.landmarks[0] and [1]
 * never causes velocity teleportation, dropped fireflies, or cross-contaminated smoothing filters.
 *
 * Returns:
 * - orderedHands: array of landmarks ordered consistently by persistent slotId
 * - slotAssignments: array of { slotId, handedness, cx, cy } matching orderedHands
 * - nextPrevSlots: updated slot memory (indexed by slotId 0 or 1) to pass into the next frame
 */
export function stabilizeHandSlots(rawHands, rawHandedness = null, prevSlots = null, { mirrored = true } = {}) {
  if (!Array.isArray(rawHands) || rawHands.length === 0) {
    return {
      orderedHands: [],
      slotAssignments: [],
      nextPrevSlots: prevSlots || [null, null],
    };
  }

  const incoming = rawHands.slice(0, 2).map((lm, idx) => {
    const { cx, cy } = getPalmCentroid(lm);
    const handedness = parseHandedness(Array.isArray(rawHandedness) ? rawHandedness[idx] : null);
    const screenX = mirrored ? 1 - cx : cx;
    return { lm, cx, cy, screenX, handedness };
  });

  const prev = Array.isArray(prevSlots) ? [prevSlots[0] || null, prevSlots[1] || null] : [null, null];

  const matchCost = (item, slot) => {
    if (!slot) return 0.5;
    const dist = Math.hypot(item.cx - slot.cx, item.cy - slot.cy);
    let penalty = 0;
    if (item.handedness && slot.handedness) {
      penalty = item.handedness === slot.handedness ? -0.18 : 0.35;
    }
    return dist + penalty;
  };

  let paired = [];

  if (incoming.length === 1) {
    const item = incoming[0];
    let targetSlot = 0;
    if (prev[0] && prev[1]) {
      targetSlot = matchCost(item, prev[0]) <= matchCost(item, prev[1]) ? 0 : 1;
    } else if (prev[1] && !prev[0]) {
      targetSlot = matchCost(item, prev[1]) < 0.42 ? 1 : 0;
    } else if (prev[0] && !prev[1]) {
      targetSlot = matchCost(item, prev[0]) < 0.42 ? 0 : 1;
    } else {
      targetSlot = 0;
    }
    paired = [{ slotId: targetSlot, item }];
  } else {
    // 2 hands detected: compare direct assignment (0->0, 1->1) vs swapped (0->1, 1->0)
    const hasPrev = Boolean(prev[0] || prev[1]);
    if (hasPrev) {
      const directCost = matchCost(incoming[0], prev[0]) + matchCost(incoming[1], prev[1]);
      const swappedCost = matchCost(incoming[0], prev[1]) + matchCost(incoming[1], prev[0]);
      if (swappedCost < directCost) {
        paired = [
          { slotId: 0, item: incoming[1] },
          { slotId: 1, item: incoming[0] },
        ];
      } else {
        paired = [
          { slotId: 0, item: incoming[0] },
          { slotId: 1, item: incoming[1] },
        ];
      }
    } else {
      // Cold start: deterministic left-to-right screen ordering
      const sorted = incoming.slice().sort((a, b) => a.screenX - b.screenX);
      paired = [
        { slotId: 0, item: sorted[0] },
        { slotId: 1, item: sorted[1] },
      ];
    }
  }

  // Sort output by slotId so hands[0] is always the lower active slotId
  paired.sort((a, b) => a.slotId - b.slotId);

  const nextPrevSlots = [prev[0], prev[1]];
  const orderedHands = [];
  const slotAssignments = [];

  for (let i = 0; i < paired.length; i += 1) {
    const { slotId, item } = paired[i];
    orderedHands.push(item.lm);
    const meta = {
      slotId,
      handedness: item.handedness,
      cx: item.cx,
      cy: item.cy,
    };
    slotAssignments.push(meta);
    nextPrevSlots[slotId] = meta;
  }

  return {
    orderedHands,
    slotAssignments,
    nextPrevSlots,
  };
}

/**
 * Compute an outlier-resistant trimmed mean for calibration arrays.
 * For small arrays (< 6 samples), computes the exact arithmetic mean to preserve
 * deterministic behavior on compact calibration fixtures.
 */
export function trimmedMean(values, trimFraction = 0.15) {
  if (!Array.isArray(values) || values.length === 0) return 0;
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length === 0) return 0;
  if (finite.length < 6) {
    return finite.reduce((sum, v) => sum + v, 0) / finite.length;
  }
  const sorted = finite.slice().sort((a, b) => a - b);
  const trimCount = Math.min(
    Math.floor((sorted.length - 2) / 2),
    Math.max(1, Math.floor(sorted.length * trimFraction))
  );
  let sum = 0;
  const start = trimCount;
  const end = sorted.length - trimCount;
  for (let i = start; i < end; i += 1) {
    sum += sorted[i];
  }
  return sum / Math.max(1, end - start);
}
