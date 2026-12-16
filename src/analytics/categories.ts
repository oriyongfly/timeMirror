import type { RealityEntry } from '../domain/types';

export interface CategoryBreakdown {
  category: string;
  totalMins: number;
  plannedMins: number;
  unplannedMins: number;
  entryCount: number;
}

const MIN_MS = 60_000;

export function getCategoryBreakdown(
  reality: RealityEntry[]
): CategoryBreakdown[] {
  const groups = new Map<string, CategoryBreakdown>();

  for (const entry of reality) {
    const mins = (entry.endTimestamp - entry.startTimestamp) / MIN_MS;
    let group = groups.get(entry.category);
    if (!group) {
      group = {
        category: entry.category,
        totalMins: 0,
        plannedMins: 0,
        unplannedMins: 0,
        entryCount: 0,
      };
      groups.set(entry.category, group);
    }
    group.totalMins += mins;
    group.entryCount += 1;
    if (entry.planned) {
      group.plannedMins += mins;
    } else {
      group.unplannedMins += mins;
    }
  }

  return Array.from(groups.values()).sort((a, b) => b.totalMins - a.totalMins);
}