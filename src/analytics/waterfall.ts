import type { PlanBlock, RealityEntry } from '../domain/types';

export interface StartEndBar {
  kind: 'start' | 'end';
  value: number;
}

export interface LossBar {
  kind: 'loss';
  value: number;
  category: string;
}

export type WaterfallBar = StartEndBar | LossBar;

const MIN_MS = 60_000;

export function generateWaterfallData(
  plan: PlanBlock[],
  reality: RealityEntry[]
): WaterfallBar[] {
  const totalPlannedMins = plan.reduce((sum, item) => sum + item.durationMins, 0);

  // Unplanned = planned === false. In v3 there is no `type` field; breaks are
  // unplanned with category 'lunch' / 'break' and land here like any other.
  const lossByCategory = new Map<string, number>();
  for (const entry of reality) {
    if (entry.planned === false) {
      const mins = (entry.endTimestamp - entry.startTimestamp) / MIN_MS;
      lossByCategory.set(
        entry.category,
        (lossByCategory.get(entry.category) ?? 0) + mins
      );
    }
  }

  const lossBars: LossBar[] = Array.from(lossByCategory.entries()).map(
    ([category, mins]) => ({
      kind: 'loss',
      value: -mins,
      category,
    })
  );

  const plannedExecutedMins = reality
    .filter((entry) => entry.planned === true)
    .reduce(
      (sum, entry) => sum + (entry.endTimestamp - entry.startTimestamp) / MIN_MS,
      0
    );

  return [
    { kind: 'start', value: totalPlannedMins },
    ...lossBars,
    { kind: 'end', value: plannedExecutedMins },
  ];
}