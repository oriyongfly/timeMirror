import type { PlanItem, RealityEntry, Completions } from '../domain/types';

export interface DayStats {
  totalPlannedMins: number;
  totalRealityMins: number;
  plannedPercent: number;
  completedCount: number;
  totalEntries: number;
}

export function getDayStats(
  plan: PlanItem[],
  reality: RealityEntry[],
  completions: Completions
): DayStats {
  const totalPlannedMins = plan.reduce((sum, item) => sum + item.durationMins, 0);
  const totalRealityMins = reality.reduce((sum, entry) => sum + entry.durationMins, 0);

  const plannedRealityMins = reality
    .filter((entry) => entry.planned === true)
    .reduce((sum, entry) => sum + entry.durationMins, 0);

  const plannedPercent =
    totalRealityMins === 0
      ? 0
      : Math.round((plannedRealityMins / totalRealityMins) * 100);

  const completedCount = Object.values(completions).filter(Boolean).length;

  return {
    totalPlannedMins,
    totalRealityMins,
    plannedPercent,
    completedCount,
    totalEntries: reality.length,
  };
}