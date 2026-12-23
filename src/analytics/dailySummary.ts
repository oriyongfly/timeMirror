// src/analytics/dailySummary.ts
import type {
  DailySummary,
  PlanBlock,
  RealityEntry,
  Settings,
} from '../domain/types';
import { computeDayMetrics } from './baselines';
import { linkEntriesToBlocks, computeBlockExecutionMap } from './linking';
import { aggregateHourlyHistory, bestFocusHour, highestFailureHour } from './timeOfDay';
import { getDayStats } from './stats';
import { computePlanCompleteness } from './planCompleteness';
import { getExecution } from './execution';
import { computeCaptureHours } from './planCompleteness';
import { computePerformance } from './performance';

/**
 * Build a flat DailySummary for one day. Pure function — no side effects.
 */
export function buildDailySummary(
  dateKey: string,
  plan: PlanBlock[],
  reality: RealityEntry[],
  settings: Pick<Settings, 'dayStartHour'>,
  previousSummaries: DailySummary[] = []
): DailySummary {
  const dayStartHour = settings.dayStartHour;
  const dayPlan = plan.filter((b) => b.dateKey === dateKey);
  const dayReality = reality.filter((e) => e.dateKey === dateKey);

  const metrics = computeDayMetrics(reality, settings);

  // Link reality entries to plan blocks, then compute per-block execution.
  const linked = linkEntriesToBlocks(plan, reality);
  let avgBlockExecution = 0;
  if (plan.length > 0) {
    const executionMap = computeBlockExecutionMap(plan, linked);
    let total = 0;
    for (const pct of executionMap.values()) total += pct;
    avgBlockExecution = total / plan.length;
  }

  // Single-day history for the time-of-day derived hours.
  const hourly = aggregateHourlyHistory([reality]);
  const bestHour = bestFocusHour(hourly);
  const failureHour = highestFailureHour(hourly);

  const stats = getDayStats(plan, reality, []);

  const planCoverage = computePlanCompleteness(
    dayPlan,
    dateKey,
    dayStartHour
  ).completeness;
  const planAdherence = getExecution(dayPlan, dayReality).adherence;
  const captureCompleteness = computeCaptureHours(
    dayReality,
    dateKey,
    dayStartHour
  ).completeness;

  let performanceScore: number | undefined;
  let performanceComponents:
    | DailySummary['performanceComponents']
    | undefined;

  if (captureCompleteness === 1) {
    const perf = computePerformance(
      plan,
      reality,
      dateKey,
      dayStartHour,
      previousSummaries
    );
    performanceScore = perf.score;
    performanceComponents = perf.components;
  }

  return {
    dateKey,
    planFidelity: metrics.planFidelity,
    interruptionCount: metrics.interruptionCount,
    interruptionCost: metrics.interruptionCost,
    longestFocusRun: metrics.longestFocusRun,
    contextSwitches: metrics.contextSwitches,
    unaccountedMins: metrics.unaccountedMins,
    avgBlockExecution,
    bestFocusHour: bestHour,
    highestFailureHour: failureHour,
    totalPlannedMins: stats.totalPlannedMins,
    totalRealityMins: stats.totalRealityMins,
    planCoverage,
    planAdherence,
    captureCompleteness,
    performanceScore,
    performanceComponents,
  };
}