import type { PlanItem, RealityEntry } from '../domain/types';

export interface StartEndBar {
  kind: 'start' | 'end';
  value: number;
}

export interface LossBar {
  kind: 'loss';
  value: number;
  subcat: string;
}

export type WaterfallBar = StartEndBar | LossBar;

export function generateWaterfallData(
  plan: PlanItem[],
  reality: RealityEntry[]
): WaterfallBar[] {
  const totalPlannedMins = plan.reduce((sum, item) => sum + item.durationMins, 0);

  // Group unplanned reality entries by subcat (case-sensitive — no normalization).
  const lossBySubcat = new Map<string, number>();
  for (const entry of reality) {
    if (entry.planned === false && entry.type === 'unplanned') {
      lossBySubcat.set(
        entry.subcat,
        (lossBySubcat.get(entry.subcat) ?? 0) + entry.durationMins
      );
    }
  }

  const lossBars: LossBar[] = Array.from(lossBySubcat.entries()).map(
    ([subcat, mins]) => ({
      kind: 'loss',
      value: -mins,
      subcat,
    })
  );

  const plannedExecutedMins = reality
    .filter((entry) => entry.planned === true)
    .reduce((sum, entry) => sum + entry.durationMins, 0);

  return [
    { kind: 'start', value: totalPlannedMins },
    ...lossBars,
    { kind: 'end', value: plannedExecutedMins },
  ];
}