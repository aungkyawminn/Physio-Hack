import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_DESK_PROFILES,
  evaluateWorkstationAuditFrame,
  finalizeWorkstationAudit,
  createDeskProfile,
  sanitizeDeskProfiles,
  evaluateScreenDistanceCreep,
  buildPersonalStrainHeatmap,
  computeStiffnessBreakCorrelation,
  enrollInRecoveryTrack,
  recordTrackSessionCompletion,
  summarizeTrackProgress,
  sanitizeProWorkspaceForCloud,
} from './proWorkspace.js';
import { createSimulatedCalibrationMetrics, buildClinicalCsv } from './postureGuardian.js';
import { buildNeutralBaseline } from './physioEngine.js';

describe('Pro Workspace engines (Workstation Audit, Multi-Desk Profiles, Distance Creep, Heatmap, 7-Day Tracks)', () => {
  it('scores optimal workstation ergonomics high and flags low-laptop / too-close / tilted setups', () => {
    const optimal = evaluateWorkstationAuditFrame(createSimulatedCalibrationMetrics('optimal', 0));
    assert.equal(optimal.valid, true);
    assert.ok(optimal.score >= 85, `Expected optimal score >= 85, got ${optimal.score}`);
    assert.equal(optimal.grade, 'optimal');
    assert.deepEqual(optimal.recommendations, ['optimal_setup']);

    const camLow = evaluateWorkstationAuditFrame(createSimulatedCalibrationMetrics('cam-low', 0));
    assert.ok(camLow.score < optimal.score);
    assert.ok(camLow.recommendations.includes('raise_screen'));

    const tooClose = evaluateWorkstationAuditFrame(createSimulatedCalibrationMetrics('too-close', 0));
    assert.ok(tooClose.recommendations.includes('move_back'));

    const tilted = evaluateWorkstationAuditFrame(createSimulatedCalibrationMetrics('tilted', 0));
    assert.ok(tilted.recommendations.includes('level_armrests'));

    const finalized = finalizeWorkstationAudit([
      createSimulatedCalibrationMetrics('optimal', 0),
      createSimulatedCalibrationMetrics('optimal', 0.2),
    ]);
    assert.ok(finalized.score >= 85);
    assert.equal(finalized.grade, 'optimal');
  });

  it('sanitizes Multi-Desk Profiles and enforces the 5-profile cap with deduplicated IDs', () => {
    const raw = [];
    for (let i = 0; i < 8; i += 1) {
      raw.push(createDeskProfile({ id: `desk_${i}`, name: `Desk ${i}`, preset: 'monitor', lastAuditScore: 88 }));
    }
    raw.push(createDeskProfile({ id: 'desk_0', name: 'Duplicate', preset: 'laptop' }));
    const clean = sanitizeDeskProfiles(raw);
    assert.equal(clean.length, MAX_DESK_PROFILES);
    assert.equal(clean[0].id, 'desk_0');
    assert.equal(clean[0].lastAuditScore, 88);
  });

  it('detects Pro Eye Guardian Screen-Distance Creep accurately against calibrated baseline', () => {
    const baseline = buildNeutralBaseline([]);
    const neutralRes = evaluateScreenDistanceCreep(baseline, baseline);
    assert.equal(neutralRes.distanceCreepPct, 0);
    assert.equal(neutralRes.status, 'comfortable');

    const closeRes = evaluateScreenDistanceCreep(
      {
        ...baseline,
        shoulderWidth: baseline.shoulderWidth * 1.24,
        earWidth: baseline.earWidth * 1.28,
      },
      baseline
    );
    assert.ok(closeRes.distanceCreepPct >= 58, `Expected distanceCreepPct >= 58, got ${closeRes.distanceCreepPct}`);
    assert.equal(closeRes.status, 'too-close');
  });

  it('buckets Personal Strain Heatmap by hour-of-day, supports zone filtering, and finds peak slump window', () => {
    const makeLocalIso = (hour) => {
      const d = new Date(2026, 10, 15, hour, 15, 0);
      return d.toISOString();
    };
    const episodes = [
      { id: '1', zone: 'neck', peakPct: 74, durationSec: 30, timestampIso: makeLocalIso(15) },
      { id: '2', zone: 'neck', peakPct: 68, durationSec: 25, timestampIso: makeLocalIso(15) },
      { id: '3', zone: 'shoulders', peakPct: 62, durationSec: 20, timestampIso: makeLocalIso(11) },
      { id: '4', zone: 'distance', peakPct: 78, durationSec: 35, timestampIso: makeLocalIso(15) },
    ];

    const allMap = buildPersonalStrainHeatmap(episodes, { zoneFilter: 'all' });
    assert.equal(allMap.totalMatched, 4);
    assert.equal(allMap.peakHour, 15);
    assert.equal(allMap.peakLabel, '3p');
    assert.equal(allMap.peakCount, 3);
    assert.equal(allMap.topZone, 'neck');

    const distanceMap = buildPersonalStrainHeatmap(episodes, { zoneFilter: 'distance' });
    assert.equal(distanceMap.totalMatched, 1);
    assert.equal(distanceMap.topZone, 'distance');
  });

  it('computes Stiffness-to-Break Correlation cleanly across active vs light days', () => {
    const dayActive = new Date(2026, 10, 14, 14, 0, 0).toISOString();
    const dayLight = new Date(2026, 10, 15, 14, 0, 0).toISOString();
    const sessions = [
      { id: 's1', completedAtIso: dayActive },
      { id: 's2', completedAtIso: dayActive },
      { id: 's3', completedAtIso: dayLight },
    ];
    const stiffnessLogs = [
      { beforeScore: 5, afterScore: 2, timestampIso: dayActive },
      { beforeScore: 4, afterScore: 3, timestampIso: dayLight },
    ];
    const corr = computeStiffnessBreakCorrelation(sessions, stiffnessLogs);
    assert.equal(corr.totalCheckIns, 2);
    assert.equal(corr.hasComparison, true);
    assert.equal(corr.activeDayAvgRelief, 3);
    assert.equal(corr.lightDayAvgRelief, 1);
  });

  it('enrolls, deduplicates same-day sessions, advances across 7 days, and graduates a Clinical Recovery Track', () => {
    let track = enrollInRecoveryTrack('tech-neck-7d', { baselineStiffness: 4, todayKey: '2026-11-01' });
    assert.equal(track.trackId, 'tech-neck-7d');
    assert.equal(track.baselineStiffness, 4);

    // Non-matching protocol should not advance
    const nonMatch = recordTrackSessionCompletion(track, { protocolId: 'gamer-wrist-recovery', todayKey: '2026-11-01' });
    assert.equal(nonMatch.advanced, false);

    // Same-day duplicate completion should advance only once
    const day1a = recordTrackSessionCompletion(track, { protocolId: 'tech-neck-reset', todayKey: '2026-11-01' });
    assert.equal(day1a.advanced, true);
    track = day1a.updatedTrack;
    const day1b = recordTrackSessionCompletion(track, { protocolId: 'tech-neck-reset', todayKey: '2026-11-01' });
    assert.equal(day1b.advanced, false);

    // Advance Days 2..7
    for (let d = 2; d <= 7; d += 1) {
      const res = recordTrackSessionCompletion(track, {
        protocolId: 'tech-neck-reset',
        todayKey: `2026-11-0${d}`,
        afterStiffness: d === 7 ? 2 : null,
      });
      track = res.updatedTrack;
      if (d === 7) {
        assert.equal(res.justCompleted, true);
      }
    }

    const summary = summarizeTrackProgress(track, '2026-11-07');
    assert.equal(summary.isCompleted, true);
    assert.equal(summary.completedDaysCount, 7);
    assert.equal(summary.stiffnessDelta, 2);
  });

  it('sanitizes full ProWorkspace payload for Firestore and appends Audit/Track rows to clinical CSV', () => {
    const clean = sanitizeProWorkspaceForCloud(
      {
        activeDeskProfileId: 'missing_id',
        deskProfiles: [createDeskProfile({ id: 'home_1', name: 'Home Desk', preset: 'monitor' })],
        latestAudit: finalizeWorkstationAudit([createSimulatedCalibrationMetrics('optimal', 0)]),
        activeTrack: enrollInRecoveryTrack('eye-screen-7d', { baselineStiffness: 3, todayKey: '2026-11-10' }),
        completedTrackIds: ['tech-neck-7d', 'invalid-track-id', 'tech-neck-7d'],
      },
      'user_abc'
    );

    assert.equal(clean.uid, 'user_abc');
    assert.equal(clean.activeDeskProfileId, 'home_1');
    assert.deepEqual(clean.completedTrackIds, ['tech-neck-7d']);
    assert.ok(clean.latestAudit.score >= 85);

    const csv = buildClinicalCsv({
      memberName: 'Alex',
      sessions: [],
      guardianEpisodes: [],
      stiffnessLogs: [],
      latestAudit: clean.latestAudit,
      activeTrack: clean.activeTrack,
    });
    assert.ok(csv.includes('Latest Workstation Setup Score (/100)'));
    assert.ok(csv.includes('Active 7-Day Recovery Track'));
  });
});
