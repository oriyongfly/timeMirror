import type { RealityEntry } from '../domain/types';
import { normalizeCategory } from '../domain/categories';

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
    const category = normalizeCategory(entry.category);
    let group = groups.get(category);
    if (!group) {
      group = {
        category,
        totalMins: 0,
        plannedMins: 0,
        unplannedMins: 0,
        entryCount: 0,
      };
      groups.set(category, group);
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