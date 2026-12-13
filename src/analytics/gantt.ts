import type { PlanItem, RealityEntry } from '../domain/types';

export interface GanttBar {
  label: string;
  startMins: number;
  durationMins: number;
  planned: boolean;
  type: string;
}

export function generateGanttData(
  _plan: PlanItem[],
  reality: RealityEntry[]
): GanttBar[] {
  if (reality.length === 0) {
    return [];
  }

  const bars: GanttBar[] = reality.map((entry) => ({
    label: entry.text,
    startMins: entry.startMins,
    durationMins: entry.durationMins,
    planned: entry.planned,
    type: entry.type,
  }));

  // Insert gap bars between consecutive entries (never before the first,
  // never after the last). Only positive-width spans become gaps.
  const sorted = [...reality].sort((a, b) => a.startMins - b.startMins);
  for (let i = 0; i < sorted.length - 1; i++) {
    const currentEnd = sorted[i].startMins + sorted[i].durationMins;
    const nextStart = sorted[i + 1].startMins;
    const gap = nextStart - currentEnd;
    if (gap > 0) {
      bars.push({
        label: 'Gap',
        startMins: currentEnd,
        durationMins: gap,
        planned: false,
        type: 'gap',
      });
    }
  }

  return bars.sort((a, b) => a.startMins - b.startMins);
}