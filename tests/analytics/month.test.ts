import { describe, it, expect } from 'vitest';
import { buildMonthGrid } from '../../src/analytics/month';
import type { DailySummary } from '../../src/domain/types';

function summary(dateKey: string, planFidelity: number): DailySummary {
  // buildMonthGrid only reads dateKey and planFidelity; the remaining
  // DailySummary fields are irrelevant to this unit under test.
  return {
    dateKey,
    planFidelity,
    plannedMins: 0,
    realityMins: 0,
  } as unknown as DailySummary;
}

describe('buildMonthGrid', () => {
  it('pads a month starting on Monday (no leading padding)', () => {
    // 2025-09-01 is a Monday.
    const grid = buildMonthGrid([], '2025-09-15');
    expect(grid.monthLabel).toBe('September 2025');
    expect(grid.weeks[0][0].dateKey).toBe('2025-09-01');
    expect(grid.weeks[0][0].outOfMonth).toBe(false);
  });

  it('pads a month starting mid-week with out-of-month cells', () => {
    // 2025-01-01 is a Wednesday → two leading padding cells.
    const grid = buildMonthGrid([], '2025-01-10');
    expect(grid.weeks[0][0].outOfMonth).toBe(true);
    expect(grid.weeks[0][1].outOfMonth).toBe(true);
    expect(grid.weeks[0][2].dateKey).toBe('2025-01-01');
    expect(grid.weeks[0][2].outOfMonth).toBe(false);
  });

  it('marks trailing padding as out-of-month', () => {
    // 2025-01-31 is a Friday → two trailing padding cells in the last week.
    const grid = buildMonthGrid([], '2025-01-10');
    const lastWeek = grid.weeks[grid.weeks.length - 1];
    expect(lastWeek[4].dateKey).toBe('2025-01-31');
    expect(lastWeek[5].outOfMonth).toBe(true);
    expect(lastWeek[6].outOfMonth).toBe(true);
  });

  it('in-month cells carry fidelity and hasData from summaries', () => {
    const grid = buildMonthGrid(
      [summary('2025-01-10', 80)],
      '2025-01-10'
    );
    const all = grid.weeks.flat().filter((c) => !c.outOfMonth);
    const tenth = all.find((c) => c.dateKey === '2025-01-10')!;
    expect(tenth.hasData).toBe(true);
    expect(tenth.planFidelity).toBe(80);
    const eleventh = all.find((c) => c.dateKey === '2025-01-11')!;
    expect(eleventh.hasData).toBe(false);
  });

  it('a month with no summaries renders all in-month cells data-less', () => {
    const grid = buildMonthGrid([], '2025-03-01');
    const inMonth = grid.weeks.flat().filter((c) => !c.outOfMonth);
    expect(inMonth.length).toBe(31);
    expect(inMonth.every((c) => c.hasData === false)).toBe(true);
  });

  it('leap-year February yields 29 in-month cells', () => {
    const grid = buildMonthGrid([], '2024-02-10');
    const inMonth = grid.weeks.flat().filter((c) => !c.outOfMonth);
    expect(inMonth.length).toBe(29);
    expect(inMonth.some((c) => c.dateKey === '2024-02-29')).toBe(true);
  });

  it('non-leap February yields 28 in-month cells', () => {
    const grid = buildMonthGrid([], '2025-02-10');
    const inMonth = grid.weeks.flat().filter((c) => !c.outOfMonth);
    expect(inMonth.length).toBe(28);
  });
});