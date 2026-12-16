import { describe, it, expect } from 'vitest';
import { getDayStats } from '../../src/analytics/stats';
import { SAMPLE_PLAN, SAMPLE_REALITY, SAMPLE_COMPLETIONS } from '../fixtures/sampleDay';

describe('getDayStats', () => {
  it('returns the correct aggregate stats for the sample day', () => {
    const stats = getDayStats(SAMPLE_PLAN, SAMPLE_REALITY, SAMPLE_COMPLETIONS);

    expect(stats.totalPlannedMins).toBe(300);
    expect(stats.totalRealityMins).toBe(300);
    expect(stats.plannedPercent).toBe(70);
    expect(stats.completedCount).toBe(2);
    expect(stats.totalEntries).toBe(8);
  });

  it('returns zeros cleanly when reality is empty', () => {
    const stats = getDayStats(SAMPLE_PLAN, [], SAMPLE_COMPLETIONS);
    expect(stats.totalRealityMins).toBe(0);
    expect(stats.plannedPercent).toBe(0);
    expect(Number.isNaN(stats.plannedPercent)).toBe(false);
  });

  it('returns zeros cleanly when plan is empty (no division by zero)', () => {
    const stats = getDayStats([], SAMPLE_REALITY, SAMPLE_COMPLETIONS);
    expect(stats.totalPlannedMins).toBe(0);
    expect(Number.isNaN(stats.plannedPercent)).toBe(false);
  });

  it('returns zeros cleanly when plan and reality are both empty', () => {
    const stats = getDayStats([], [], []);
    expect(stats.totalPlannedMins).toBe(0);
    expect(stats.totalRealityMins).toBe(0);
    expect(stats.plannedPercent).toBe(0);
    expect(stats.completedCount).toBe(0);
    expect(stats.totalEntries).toBe(0);
  });
});