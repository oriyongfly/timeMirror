import { describe, it, expect } from 'vitest';
import { getCategoryBreakdown } from '../../src/analytics/categories';
import {
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
  DATE_KEY,
} from '../fixtures/sampleDay';
import type { RealityEntry } from '../../src/domain/types';

describe('getCategoryBreakdown', () => {
  it('groups by category and sorts by totalMins descending', () => {
    const breakdown = getCategoryBreakdown(SAMPLE_REALITY);

    for (let i = 1; i < breakdown.length; i++) {
      expect(breakdown[i].totalMins).toBeLessThanOrEqual(breakdown[i - 1].totalMins);
    }

    expect(breakdown[0].category).toBe('deep-work');
    expect(breakdown[0].totalMins).toBe(105);
  });

  it('per-category values match the fixture', () => {
    const breakdown = getCategoryBreakdown(SAMPLE_REALITY);
    const byCategory = Object.fromEntries(breakdown.map((b) => [b.category, b]));

    expect(byCategory['deep-work']).toMatchObject({
      totalMins: 105, plannedMins: 105, unplannedMins: 0, entryCount: 1,
    });
    expect(byCategory['admin']).toMatchObject({
      totalMins: 45, plannedMins: 45, unplannedMins: 0, entryCount: 1,
    });
    expect(byCategory['exercise']).toMatchObject({
      totalMins: 30, plannedMins: 30, unplannedMins: 0, entryCount: 1,
    });
    expect(byCategory['emails']).toMatchObject({
      totalMins: 30, plannedMins: 30, unplannedMins: 0, entryCount: 1,
    });
    expect(byCategory['notifications']).toMatchObject({
      totalMins: 30, plannedMins: 0, unplannedMins: 30, entryCount: 2,
    });
    expect(byCategory['social']).toMatchObject({
      totalMins: 20, plannedMins: 0, unplannedMins: 20, entryCount: 1,
    });
  });

  it('classifies non-planned entries as unplanned (lunch included)', () => {
    const breakdown = getCategoryBreakdown(SAMPLE_REALITY);
    const lunch = breakdown.find((b) => b.category === 'lunch');
    expect(lunch).toBeDefined();
    expect(lunch!.totalMins).toBe(40);
    expect(lunch!.plannedMins).toBe(0);
    expect(lunch!.unplannedMins).toBe(40);
    expect(lunch!.entryCount).toBe(1);
  });

  it('groups entries with the same category but different planned values', () => {
    const mixed: RealityEntry[] = [
      {
        id: 'mx-1', dateKey: DATE_KEY,
        startTimestamp: REFERENCE_MS,
        endTimestamp: REFERENCE_MS + 30 * MIN_MS,
        description: 'X', planned: true, category: 'foo', source: 'manual',
      },
      {
        id: 'mx-2', dateKey: DATE_KEY,
        startTimestamp: REFERENCE_MS + 30 * MIN_MS,
        endTimestamp: REFERENCE_MS + 60 * MIN_MS,
        description: 'Y', planned: false, category: 'foo', source: 'manual',
      },
    ];
    const breakdown = getCategoryBreakdown(mixed);
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0]).toMatchObject({
      category: 'foo',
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