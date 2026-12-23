// src/analytics/performance.ts
import type {
  PlanBlock,
  RealityEntry,
  DailySummary,
} from '../domain/types';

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
  planAdherence: 0.35,
  captureCompleteness: 0.25,
  unplannedControl: 0.25,
  consistency: 0.15,
} as const;

function entryOverlapMins(
  entry: RealityEntry,
  block: PlanBlock
): number {
  const bs = block.startTimestamp;
  const be = block.startTimestamp + block.durationMins * 60_000;
  const s = Math.max(entry.startTimestamp, bs);
  const e = Math.min(entry.endTimestamp, be);
  return Math.max(0, (e - s) / 60_000);
}

/** Computes the union of minutes covered by reality entries in a single hour. */
function coverageInHour(
  entries: RealityEntry[],
  hourStart: number
): number {
  const hourEnd = hourStart + 3_600_000;
  const spans: Array<[number, number]> = [];
  for (const e of entries) {
    const s = Math.max(e.startTimestamp, hourStart);
    const eEnd = Math.min(e.endTimestamp, hourEnd);
    if (eEnd > s) spans.push([s, eEnd]);
  }
  if (spans.length === 0) return 0;
  spans.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [s, e] of spans) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) {
      if (e > last[1]) last[1] = e;
    } else {
      merged.push([s, e]);
    }
  }
  return merged.reduce((sum, [s, e]) => sum + (e - s), 0) / 60_000;
}

export function computePerformance(
  plan: PlanBlock[],
  reality: RealityEntry[],
  dayKey: string,
  summaries: DailySummary[]
): PerformanceResult {
  const dayPlan = plan.filter((b) => b.dateKey === dayKey);
  const dayReality = reality.filter((e) => e.dateKey === dayKey);

  // ----- planAdherence -----
  const totalPlannedMins = dayPlan.reduce(
    (sum, b) => sum + b.durationMins,
    0
  );
  let matchingMins = 0;
  if (totalPlannedMins > 0) {
    for (const block of dayPlan) {
      for (const entry of dayReality) {
        const overlap = entryOverlapMins(entry, block);
        if (overlap <= 0) continue;
        const explicitlyLinked = entry.plannedBlockId === block.id;
        const categoryMatch = entry.category === block.category;
        if (explicitlyLinked || categoryMatch) {
          matchingMins += Math.min(overlap, block.durationMins);
        }
      }
    }
  }
  const planAdherence =
    totalPlannedMins > 0
      ? Math.min(1, matchingMins / totalPlannedMins)
      : 0;

  // ----- captureCompleteness: full 60-min hours covered -----
  const [y, mo, d] = dayKey.split('-').map(Number);
  const dayStart = Date.UTC(y, mo - 1, d, 0, 0, 0);
  let coveredHours = 0;
  for (let h = 0; h < 24; h += 1) {
    const hourStart = dayStart + h * 3_600_000;
    const cov = coverageInHour(dayReality, hourStart);
    if (cov >= 60) coveredHours += 1;
  }
  const captureCompleteness = coveredHours / 24;

  // ----- unplannedControl -----
  // Exclude MUST entries from the penalty (they were unavoidable).
  let unplannedMins = 0;
  for (const entry of dayReality) {
    if (entry.planned) continue;
    if (entry.must === true) continue;
    unplannedMins += (entry.endTimestamp - entry.startTimestamp) / 60_000;
  }
  const wakingMins = Math.max(1, 16 * 60); // 16h awake baseline
  const unplannedControl = Math.max(
    0,
    Math.min(1, 1 - unplannedMins / wakingMins)
  );

  // ----- consistency: previous 7 days' stored scores -----
  const priorScores: number[] = [];
  const [py, pm, pd] = dayKey.split('-').map(Number);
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
  const consistency =
    priorScores.length >= 2
      ? Math.max(
          0,
          Math.min(
            1,
            priorScores.reduce((a, b) => a + b, 0) / priorScores.length / 100
          )
        )
      : 0.5;

  // ----- Weighted sum -----
  const score =
    (planAdherence * WEIGHTS.planAdherence +
      captureCompleteness * WEIGHTS.captureCompleteness +
      unplannedControl * WEIGHTS.unplannedControl +
      consistency * WEIGHTS.consistency) *
    100;

  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    components: {
      planAdherence,
      captureCompleteness,
      unplannedControl,
      consistency,
    },
  };
}