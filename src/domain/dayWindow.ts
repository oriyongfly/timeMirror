// src/domain/dayWindow.ts
import type { PlanBlock, RealityEntry } from './types';

export interface DayWindow {
  startMs: number;
  endMs: number;
}

export interface Interval {
  startMs: number;
  endMs: number;
}

const DAY_MS = 1440 * 60_000;

/**
 * UTC-encoded 24-hour window for `dateKey`, anchored at `dayStartHour`.
 */
export function dayWindow(dateKey: string, dayStartHour: number): DayWindow {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const startMs = Date.UTC(y, mo - 1, d, dayStartHour, 0, 0);
  return { startMs, endMs: startMs + DAY_MS };
}

/**
 * Convert a wall-clock 'HH:MM' on `dateKey` to a timestamp.
 * Hours < dayStartHour belong to the next calendar day (the tail of the window).
 */
export function wallTimeToTimestamp(
  dateKey: string,
  hhmm: string,
  dayStartHour: number
): number {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const [h, m] = hhmm.split(':').map(Number);
  const dayOffset = h < dayStartHour ? 1 : 0;
  return Date.UTC(y, mo - 1, d + dayOffset, h, m, 0);
}

/**
 * Convert a start/end wall-clock range on `dateKey` to timestamps.
 * May cross midnight. `end` may equal the window end. Returns null if either
 * endpoint falls outside the window.
 */
export function rangeToTimestamps(
  dateKey: string,
  start: string,
  end: string,
  dayStartHour: number
): { startMs: number; endMs: number } | null {
  const win = dayWindow(dateKey, dayStartHour);
  const startMs = wallTimeToTimestamp(dateKey, start, dayStartHour);
  const endMs = wallTimeToTimestamp(dateKey, end, dayStartHour);
  if (startMs < win.startMs || startMs > win.endMs) return null;
  if (endMs < win.startMs || endMs > win.endMs) return null;
  if (endMs <= startMs) return null;
  return { startMs, endMs };
}

/**
 * Current wall-clock time encoded as if it were UTC, built from LOCAL getters.
 */
export function nowAsWallClockMs(): number {
  const now = new Date();
  return Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds()
  );
}

/**
 * The current dayKey. Before `dayStartHour` it is still yesterday's key.
 */
export function currentDayKey(dayStartHour: number): string {
  const now = new Date();
  const localMs = Date.UTC(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds(),
    now.getMilliseconds()
  );
  const adjusted = localMs - dayStartHour * 60 * 60_000;
  const d = new Date(adjusted);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${day}`;
}

/**
 * Merge and clip the intervals of `items` (PlanBlock or RealityEntry) to the
 * given window. Overlaps are counted once.
 */
export function coveredIntervals(
  items: Array<Pick<PlanBlock, 'dateKey' | 'startTimestamp' | 'durationMins'> | RealityEntry>,
  window: DayWindow
): Interval[] {
  const spans: Interval[] = [];
  for (const item of items) {
    let startMs: number;
    let endMs: number;
    if ('durationMins' in item) {
      startMs = item.startTimestamp;
      endMs = item.startTimestamp + item.durationMins * 60_000;
    } else {
      startMs = item.startTimestamp;
      endMs = item.endTimestamp;
    }
    const clippedStart = Math.max(startMs, window.startMs);
    const clippedEnd = Math.min(endMs, window.endMs);
    if (clippedEnd <= clippedStart) continue;
    spans.push({ startMs: clippedStart, endMs: clippedEnd });
  }

  spans.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const merged: Interval[] = [];
  for (const span of spans) {
    const last = merged[merged.length - 1];
    if (last && span.startMs <= last.endMs) {
      if (span.endMs > last.endMs) last.endMs = span.endMs;
    } else {
      merged.push({ ...span });
    }
  }
  return merged;
}