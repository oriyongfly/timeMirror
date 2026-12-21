// src/analytics/month.ts
import type { DailySummary } from '../domain/types';

export interface MonthDayCell {
  dateKey: string;
  planFidelity: number;
  hasData: boolean;
  /** True for padding cells from the adjacent months. */
  outOfMonth: boolean;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

const EMPTY_CELL: MonthDayCell = {
  dateKey: '',
  planFidelity: 0,
  hasData: false,
  outOfMonth: true,
};

function parseKey(dateKey: string): [number, number, number] | null {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const [y, m, d] = parts;
  return [y, m, d];
}

function keyFromUtc(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Monday = 0 … Sunday = 6. */
function mondayIndex(utcDay: number): number {
  return (utcDay + 6) % 7;
}

export function buildMonthGrid(
  summaries: DailySummary[],
  anchorDateKey: string
): { monthLabel: string; weeks: MonthDayCell[][] } {
  const parsed = parseKey(anchorDateKey);
  const anchor = parsed ?? [1970, 1, 1];
  const [year, month] = anchor; // month is 1-based

  const monthLabel = `${MONTH_NAMES[month - 1]} ${year}`;

  const summaryByKey = new Map<string, DailySummary>();
  for (const s of summaries) summaryByKey.set(s.dateKey, s);

  // First day of the month and its weekday offset (Monday-start).
  const firstMs = Date.UTC(year, month - 1, 1);
  const firstWeekday = mondayIndex(new Date(firstMs).getUTCDay());
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

  // Grid starts on the Monday on or before the first of the month.
  const gridStartMs = firstMs - firstWeekday * 86_400_000;

  const inMonthCells: MonthDayCell[] = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = keyFromUtc(Date.UTC(year, month - 1, day));
    const summary = summaryByKey.get(dateKey);
    inMonthCells.push({
      dateKey,
      planFidelity: summary ? summary.planFidelity : 0,
      hasData: summary !== undefined,
      outOfMonth: false,
    });
  }

  // Total cells: whole weeks covering the month, padded at both ends.
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const cells: MonthDayCell[] = [];
  let inMonthIndex = 0;
  for (let i = 0; i < totalCells; i += 1) {
    const cellMs = gridStartMs + i * 86_400_000;
    const cellKey = keyFromUtc(cellMs);
    const isInMonth = cellKey >= keyFromUtc(firstMs) &&
      cellKey <= keyFromUtc(Date.UTC(year, month - 1, daysInMonth));

    if (isInMonth) {
      cells.push(inMonthCells[inMonthIndex]);
      inMonthIndex += 1;
    } else {
      cells.push({ ...EMPTY_CELL });
    }
  }

  const weeks: MonthDayCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  return { monthLabel, weeks };
}