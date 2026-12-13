import type { RealityEntry } from '../domain/types';

export interface CategoryBreakdown {
  subcat: string;
  totalMins: number;
  plannedMins: number;
  unplannedMins: number;
  entryCount: number;
}

export function getCategoryBreakdown(
  reality: RealityEntry[]
): CategoryBreakdown[] {
  const groups = new Map<string, CategoryBreakdown>();

  for (const entry of reality) {
    let group = groups.get(entry.subcat);
    if (!group) {
      group = {
        subcat: entry.subcat,
        totalMins: 0,
        plannedMins: 0,
        unplannedMins: 0,
        entryCount: 0,
      };
      groups.set(entry.subcat, group);
    }
    group.totalMins += entry.durationMins;
    group.entryCount += 1;
    if (entry.planned) {
      group.plannedMins += entry.durationMins;
    } else {
      group.unplannedMins += entry.durationMins;
    }
  }

  return Array.from(groups.values()).sort((a, b) => b.totalMins - a.totalMins);
}