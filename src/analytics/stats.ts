import type { PlanBlock, RealityEntry, Completion } from '../domain/types';

export interface DayStats {
  totalPlannedMins: number;
  totalRealityMins: number;
  plannedPercent: number;
  completedCount: number;
  totalEntries: number;
}

const MIN_MS = 60_000;

export function getDayStats(
  plan: PlanBlock[],
  reality: RealityEntry[],
  completions: Completion[]
): DayStats {
  const totalPlannedMins = plan.reduce((sum, item) => sum + item.durationMins, 0);

  const totalRealityMins = reality.reduce(
    (sum, entry) => sum + (entry.endTimestamp - entry.startTimestamp) / MIN_MS,
    0
  );

  const plannedRealityMins = reality
    .filter((entry) => entry.planned === true)
    .reduce(
      (sum, entry) => sum + (entry.endTimestamp - entry.startTimestamp) / MIN_MS,
      0
    );

  const plannedPercent =
    totalRealityMins === 0
      ? 0
      : Math.round((plannedRealityMins / totalRealityMins) * 100);

  const completedCount = completions.filter((c) => c.completed).length;

  return {
    totalPlannedMins,
    totalRealityMins,
    plannedPercent,
    completedCount,
    totalEntries: reality.length,
  };
}