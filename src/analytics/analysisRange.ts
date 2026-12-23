// src/analytics/analysisRange.ts
import type { PlanBlock, RealityEntry } from '../domain/types';

const OPEN_LOW = '';
const OPEN_HIGH = '9999-99-99';

export function filterRealityByRange(
  reality: RealityEntry[],
  fromKey: string,
  toKey: string
): RealityEntry[] {
  const from = fromKey || OPEN_LOW;
  const to = toKey || OPEN_HIGH;
  return reality.filter((e) => e.dateKey >= from && e.dateKey <= to);
}

export function filterPlanByRange(
  plan: PlanBlock[],
  fromKey: string,
  toKey: string
): PlanBlock[] {
  const from = fromKey || OPEN_LOW;
  const to = toKey || OPEN_HIGH;
  return plan.filter((b) => b.dateKey >= from && b.dateKey <= to);
}

export function sampleSizeBadge(
  reality: RealityEntry[],
  fromKey: string,
  toKey: string
): { days: number; entries: number } {
  const filtered = filterRealityByRange(reality, fromKey, toKey);
  const daySet = new Set<string>();
  for (const e of filtered) daySet.add(e.dateKey);
  return { days: daySet.size, entries: filtered.length };
}