import type { PlanBlock, RealityEntry } from '../domain/types';

export interface GanttBar {
  label: string;
  startMins: number;
  durationMins: number;
  planned: boolean;
  type: string;
}

const MIN_MS = 60_000;
const DAY_START_HOUR = 8; // Phase 2 Step 1: hardcoded base; Step 2 wires Settings.dayStartHour.

function dayStartMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d, DAY_START_HOUR, 0, 0);
}

function toStartMins(entry: RealityEntry): number {
  return (entry.startTimestamp - dayStartMs(entry.dateKey)) / MIN_MS;
}

export function generateGanttData(
  _plan: PlanBlock[],
  reality: RealityEntry[]
): GanttBar[] {
  if (reality.length === 0) return [];

  const bars: GanttBar[] = reality.map((entry) => ({
    label: entry.description,
    startMins: toStartMins(entry),
    durationMins: (entry.endTimestamp - entry.startTimestamp) / MIN_MS,
    planned: entry.planned,
    type: entry.planned ? 'planned' : 'unplanned',
  }));

  const sorted = [...reality].sort((a, b) => a.startTimestamp - b.startTimestamp);
  for (let i = 0; i < sorted.length - 1; i++) {
    const currentEnd = sorted[i].endTimestamp;
    const nextStart = sorted[i + 1].startTimestamp;
    const gapMs = nextStart - currentEnd;
    if (gapMs > 0) {
      bars.push({
        label: 'Gap',
        startMins: (currentEnd - dayStartMs(sorted[i].dateKey)) / MIN_MS,
        durationMins: gapMs / MIN_MS,
        planned: false,
        type: 'gap',
      });
    }
  }

  return bars.sort((a, b) => a.startMins - b.startMins);
}