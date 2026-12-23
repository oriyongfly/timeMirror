// src/analytics/performance.ts
import type {
  PlanBlock,
  RealityEntry,
  DailySummary,
} from '../domain/types';
import { getExecution } from './execution';
import { computeCaptureHours } from './planCompleteness';

export interface PerformanceComponents {
  planAdherence: number;       // 0..1
  captureCompleteness: number; // 0..1
  unplannedControl: number;    // 0..1
  consistency: number;         // 0..1
}

export interface PerformanceResult {
  score: number; // 0..100
  components: PerformanceComponents;
}

const WEIGHTS = {
  planAdherence: 0.40,
  captureCompleteness: 0.25,
  unplannedControl: 0.20,
  consistency: 0.15,
} as const;

const MS_PER_MIN = 60_000;

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

export function computePerformance(
  plan: PlanBlock[],
  reality: RealityEntry[],
  dateKey: string,
  dayStartHour: number,
  summaries: DailySummary[]
): PerformanceResult {
  const dayPlan = plan.filter((b) => b.dateKey === dateKey);
  const dayReality = reality.filter((e) => e.dateKey === dateKey);

  // ----- planAdherence: the single adherence definition -----
  const planAdherence = getExecution(dayPlan, dayReality).adherence;

  // ----- captureCompleteness: full 60-min hours covered -----
  const captureCompleteness = computeCaptureHours(
    dayReality,
    dateKey,
    dayStartHour
  ).completeness;

  // ----- unplannedControl -----
  // Sleep is neither waking time nor a loss. MUST entries are unavoidable.
  let sleepMins = 0;
  for (const entry of dayReality) {
    if (entry.category === 'sleep') {
      sleepMins += (entry.endTimestamp - entry.startTimestamp) / MS_PER_MIN;
    }
  }

  let unplannedMins = 0;
  for (const entry of dayReality) {
    if (entry.category === 'sleep') continue;
    if (entry.planned !== false) continue;
    if (entry.must === true) continue;
    unplannedMins += (entry.endTimestamp - entry.startTimestamp) / MS_PER_MIN;
  }

  const wakingBaselineMins = Math.max(1, 1440 - sleepMins);
  const unplannedControl = clamp01(1 - unplannedMins / wakingBaselineMins);

  // ----- consistency -----
  const base =
    (100 *
      (WEIGHTS.planAdherence * planAdherence +
        WEIGHTS.captureCompleteness * captureCompleteness +
        WEIGHTS.unplannedControl * unplannedControl)) /
    (WEIGHTS.planAdherence +
      WEIGHTS.captureCompleteness +
      WEIGHTS.unplannedControl);

  const priorScores: number[] = [];
  const [py, pm, pd] = dateKey.split('-').map(Number);
  const anchorMs = Date.UTC(py, pm - 1, pd);
  for (let offset = 1; offset <= 7; offset += 1) {
    const dt = new Date(anchorMs - offset * 86_400_000);
    const key = `${dt.getUTCFullYear()}-${String(
      dt.getUTCMonth() + 1
    ).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    const s = summaries.find((x) => x.dateKey === key);
    if (s && typeof s.performanceScore === 'number') {
      priorScores.push(s.performanceScore);
    }
  }

  let consistency: number;
  if (priorScores.length < 2) {
    consistency = 0.5;
  } else {
    const avg7 =
      priorScores.reduce((a, b) => a + b, 0) / priorScores.length;
    if (avg7 === 0) {
      consistency = 0.5;
    } else {
      consistency = 1 - clamp01(Math.abs(base - avg7) / avg7);
    }
  }

  // ----- Weighted sum -----
  const weighted =
    WEIGHTS.planAdherence * planAdherence +
    WEIGHTS.captureCompleteness * captureCompleteness +
    WEIGHTS.unplannedControl * unplannedControl +
    WEIGHTS.consistency * consistency;

  return {
    score: Math.round(100 * clamp01(weighted)),
    components: {
      planAdherence,
      captureCompleteness,
      unplannedControl,
      consistency,
    },
  };
}