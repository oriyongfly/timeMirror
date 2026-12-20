import { describe, it, expect } from 'vitest';
import { buildDailySummary } from '../../src/analytics/dailySummary';
import { getDayStats } from '../../src/analytics/stats';
import { interruptionStats } from '../../src/analytics/metrics';
import type { PlanBlock, RealityEntry } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

const DATE_KEY = '2025-01-15';
const DAY0 = Date.UTC(2025, 0, 15);
const at = (hour: number, min = 0) => DAY0 + hour * HOUR + min * MIN;

const SETTINGS = { dayStartHour: 8 };

let counter = 0;

function makePlan(
  id: string,
  label: string,
  category: string,
  startHour: number,
  durationMins: number
): PlanBlock {
  counter += 1;
  return {
    id,
    dateKey: DATE_KEY,
    label,
    category,
    priority: 'should-do' as const,
    mustDo: false,
    startTimestamp: at(startHour),
    durationMins,
  };
}

function makeReality(
  category: string,
  startHour: number,
  durationMins: number,
  opts: { planned?: boolean; linkedPlanBlockId?: string } = {}
): RealityEntry {
  counter += 1;
  return {
    id: `e${counter}`,
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category,
    planned: opts.planned ?? true,
    startTimestamp: at(startHour),
    endTimestamp: at(startHour) + durationMins * MIN,
    linkedPlanBlockId: opts.linkedPlanBlockId,
  };
}

const SAMPLE_PLAN: PlanBlock[] = [
  makePlan('p1', 'Exercise', 'exercise', 8, 30),
  makePlan('p2', 'Deep Work', 'deep-work', 8, 120), // 08:00 + 120
  makePlan('p3', 'Lunch', 'lunch', 10, 60),
  makePlan('p4', 'Emails', 'emails', 11, 30),
  makePlan('p5', 'Planning', 'planning', 12, 60),
];

// 300 planned mins total: 30 + 120 + 60 + 30 + 60 = 300.

const SAMPLE_REALITY: RealityEntry[] = [
  makeReality('exercise', 8, 30, { planned: true, linkedPlanBlockId: 'p1' }),
  makeReality('deep-work', 8, 105, { planned: true, linkedPlanBlockId: 'p2' }),
  makeReality('notifications', 9, 15, { planned: false }),
  makeReality('lunch', 10, 40, { planned: false }),
  makeReality('notifications', 10, 15, { planned: false }),
  makeReality('emails', 11, 30, { planned: true, linkedPlanBlockId: 'p4' }),
  makeReality('social', 11, 20, { planned: false }),
  makeReality('planning', 12, 60, { planned: true, linkedPlanBlockId: 'p5' }),
];

describe('buildDailySummary', () => {
  it('matches the input dateKey', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    expect(summary.dateKey).toBe(DATE_KEY);
  });

  it('planFidelity matches getDayStats output', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    const stats = getDayStats(SAMPLE_PLAN, SAMPLE_REALITY, []);
    // getDayStats rounds plannedPercent to a whole number; allow ±1.
    expect(Math.abs(summary.planFidelity - stats.plannedPercent)).toBeLessThanOrEqual(1);
  });

  it('interruptionCount and interruptionCost match interruptionStats', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    const stats = interruptionStats(SAMPLE_REALITY);
    expect(summary.interruptionCount).toBe(stats.count);
    expect(summary.interruptionCost).toBeCloseTo(stats.totalMins, 5);
  });

  it('totalPlannedMins is 300 for SAMPLE_PLAN', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    expect(summary.totalPlannedMins).toBe(300);
  });

  it('avgBlockExecution is a finite number between 0 and 200', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    expect(Number.isFinite(summary.avgBlockExecution)).toBe(true);
    expect(summary.avgBlockExecution).toBeGreaterThanOrEqual(0);
    expect(summary.avgBlockExecution).toBeLessThanOrEqual(200);
  });

  it('bestFocusHour is a number or null', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    expect(
      summary.bestFocusHour === null || typeof summary.bestFocusHour === 'number'
    ).toBe(true);
  });

  it('highestFailureHour is a number or null', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, SAMPLE_REALITY, SETTINGS);
    expect(
      summary.highestFailureHour === null || typeof summary.highestFailureHour === 'number'
    ).toBe(true);
  });

  it('empty reality returns zero metrics with null hour fields', () => {
    const summary = buildDailySummary(DATE_KEY, SAMPLE_PLAN, [], SETTINGS);
    expect(summary.planFidelity).toBe(0);
    expect(summary.interruptionCount).toBe(0);
    expect(summary.interruptionCost).toBe(0);
    expect(summary.longestFocusRun).toBe(0);
    expect(summary.contextSwitches).toBe(0);
    expect(summary.avgBlockExecution).toBe(0);
    expect(summary.bestFocusHour).toBeNull();
    expect(summary.highestFailureHour).toBeNull();
    expect(summary.totalRealityMins).toBe(0);
  });

  it('empty plan returns totalPlannedMins: 0 and avgBlockExecution: 0', () => {
    const summary = buildDailySummary(DATE_KEY, [], SAMPLE_REALITY, SETTINGS);
    expect(summary.totalPlannedMins).toBe(0);
    expect(summary.avgBlockExecution).toBe(0);
  });
});