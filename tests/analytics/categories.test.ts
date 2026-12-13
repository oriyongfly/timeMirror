import { describe, it, expect } from 'vitest';
import { getCategoryBreakdown } from '../../src/analytics/categories';
import { SAMPLE_REALITY } from '../fixtures/sampleDay';

describe('getCategoryBreakdown', () => {
  it('groups by subcat and sorts by totalMins descending', () => {
    const breakdown = getCategoryBreakdown(SAMPLE_REALITY);

    // Sorted descending by totalMins.
    for (let i = 1; i < breakdown.length; i++) {
      expect(breakdown[i].totalMins).toBeLessThanOrEqual(breakdown[i - 1].totalMins);
    }

    // Top entry is deep-work at 105.
    expect(breakdown[0].subcat).toBe('deep-work');
    expect(breakdown[0].totalMins).toBe(105);
  });

  it('per-subcat values match the fixture', () => {
    const breakdown = getCategoryBreakdown(SAMPLE_REALITY);
    const bySubcat = Object.fromEntries(breakdown.map((b) => [b.subcat, b]));

    expect(bySubcat['deep-work']).toMatchObject({
      totalMins: 105, plannedMins: 105, unplannedMins: 0, entryCount: 1,
    });
    expect(bySubcat['admin']).toMatchObject({
      totalMins: 45, plannedMins: 45, unplannedMins: 0, entryCount: 1,
    });
    expect(bySubcat['exercise']).toMatchObject({
      totalMins: 30, plannedMins: 30, unplannedMins: 0, entryCount: 1,
    });
    expect(bySubcat['emails']).toMatchObject({
      totalMins: 30, plannedMins: 30, unplannedMins: 0, entryCount: 1,
    });
    expect(bySubcat['notifications']).toMatchObject({
      totalMins: 30, plannedMins: 0, unplannedMins: 30, entryCount: 2,
    });
    expect(bySubcat['social']).toMatchObject({
      totalMins: 20, plannedMins: 0, unplannedMins: 20, entryCount: 1,
    });
  });

  it('classifies break-type entries as unplanned', () => {
    // Lunch has type: 'break', planned: false → must land in unplannedMins.
    const breakdown = getCategoryBreakdown(SAMPLE_REALITY);
    const lunch = breakdown.find((b) => b.subcat === 'lunch');
    expect(lunch).toBeDefined();
    expect(lunch!.totalMins).toBe(40);
    expect(lunch!.plannedMins).toBe(0);
    expect(lunch!.unplannedMins).toBe(40);
    expect(lunch!.entryCount).toBe(1);
  });

  it('groups entries with the same subcat but different planned values', () => {
    const mixed = [
      { text: 'X', startTime: '8:00 AM', endTime: '8:30 AM', startMins: 0,  endMins: 30, durationMins: 30, type: 'planned',   planned: true,  subcat: 'foo' },
      { text: 'Y', startTime: '8:30 AM', endTime: '9:00 AM', startMins: 30, endMins: 60, durationMins: 30, type: 'unplanned', planned: false, subcat: 'foo' },
    ];
    const breakdown = getCategoryBreakdown(mixed);
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0]).toMatchObject({
      subcat: 'foo',
      totalMins: 60,
      plannedMins: 30,
      unplannedMins: 30,
      entryCount: 2,
    });
  });

  it('returns an empty array for empty reality', () => {
    expect(getCategoryBreakdown([])).toEqual([]);
  });
});