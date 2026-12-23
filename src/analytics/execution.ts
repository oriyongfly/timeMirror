// src/analytics/execution.ts
import type { PlanBlock, RealityEntry } from '../domain/types';

export interface ExecutionBreakdown {
  executedMins: number;
  partialMins: number;
  missedMins: number;
}

function overlapMins(entry: RealityEntry, block: PlanBlock): number {
  const bs = block.startTimestamp;
  const be = block.startTimestamp + block.durationMins * 60_000;
  const s = Math.max(entry.startTimestamp, bs);
  const e = Math.min(entry.endTimestamp, be);
  return Math.max(0, (e - s) / 60_000);
}

export function getExecutionBreakdown(
  plan: PlanBlock[],
  reality: RealityEntry[]
): ExecutionBreakdown {
  let executedMins = 0;
  let partialMins = 0;
  let missedMins = 0;

  for (const block of plan) {
    const dayReality = reality.filter((e) => e.dateKey === block.dateKey);
    let bestOverlap = 0;
    let categoryMatched = false;
    for (const entry of dayReality) {
      const ov = overlapMins(entry, block);
      if (ov <= 0) continue;
      if (entry.category === block.category) categoryMatched = true;
      if (ov > bestOverlap) bestOverlap = ov;
    }
    if (bestOverlap <= 0) {
      missedMins += block.durationMins;
      continue;
    }
    const ratio = bestOverlap / block.durationMins;
    if (ratio >= 0.8 && categoryMatched) {
      executedMins += block.durationMins;
    } else {
      partialMins += block.durationMins;
    }
  }

  return { executedMins, partialMins, missedMins };
}