import type { RealityEntry, Settings } from '../domain/types';
import {
  interruptionStats,
  contextSwitches as computeContextSwitches,
  longestFocusRun as computeLongestFocusRun,
  unaccountedMins as computeUnaccountedMins,
} from './metrics';

export interface DayMetrics {
  dateKey: string;
  planFidelity: number;
  interruptionCount: number;
  interruptionCost: number;
  longestFocusRun: number;
  contextSwitches: number;
  unaccountedMins: number;
}

export type MetricKey = Exclude<keyof DayMetrics, 'dateKey'>;

export interface Baseline {
  metric: MetricKey;
  window: 7 | 30;
  avg: number;
  min: number;
  max: number;
  sampleSize: number;
}

const MS_PER_MIN = 60_000;

const METRIC_KEYS: MetricKey[] = [
  'planFidelity',
  'interruptionCount',
  'interruptionCost',
  'longestFocusRun',
  'contextSwitches',
  'unaccountedMins',
];

/**
 * Compute one day's metric values from a single day's reality array.
 * `dateKey` is taken from the first entry, or '' when the array is empty.
 */
export function computeDayMetrics(
  reality: RealityEntry[],
  settings: Pick<Settings, 'dayStartHour'>
): DayMetrics {
  const dateKey = reality.length > 0 ? reality[0].dateKey : '';

  const plannedMins = reality
    .filter((e) => e.planned === true)
    .reduce((sum, e) => sum + (e.endTimestamp - e.startTimestamp) / MS_PER_MIN, 0);
  const totalMins = reality.reduce(
    (sum, e) => sum + (e.endTimestamp - e.startTimestamp) / MS_PER_MIN,
    0
  );
  const planFidelity = totalMins > 0 ? (plannedMins / totalMins) * 100 : 0;

  const interruptions = interruptionStats(reality);

  return {
    dateKey,
    planFidelity,
    interruptionCount: interruptions.count,
    interruptionCost: interruptions.totalMins,
    longestFocusRun: computeLongestFocusRun(reality),
    contextSwitches: computeContextSwitches(reality),
    unaccountedMins: computeUnaccountedMins(reality, settings.dayStartHour),
  };
}

/**
 * Compute rolling baselines over the last `window` entries of `history`.
 * `history` is expected to be sorted by date, most recent last.
 * `sampleSize` is the actual number of entries used (may be less than
 * `window` when the history is shorter).
 */
export function computeBaselines(
  history: DayMetrics[],
  window: 7 | 30
): Map<MetricKey, Baseline> {
  const result = new Map<MetricKey, Baseline>();
  if (history.length === 0) return result;

  const slice = history.slice(-window);
  const sampleSize = slice.length;

  for (const metric of METRIC_KEYS) {
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;

    for (const day of slice) {
      const value = day[metric];
      sum += value;
      if (value < min) min = value;
      if (value > max) max = value;
    }

    result.set(metric, {
      metric,
      window,
      avg: sum / sampleSize,
      min,
      max,
      sampleSize,
    });
  }

  return result;
}

/**
 * Express `value` relative to a baseline's average, using a 10% band so
 * small noise variations are reported as 'at'.
 */
export function expressRelativeToBaseline(
  value: number,
  baseline: Baseline
): 'above' | 'below' | 'at' {
  const band = 0.1 * Math.abs(baseline.avg);
  if (value > baseline.avg + band) return 'above';
  if (value < baseline.avg - band) return 'below';
  return 'at';
}