import { describe, it, expect } from 'vitest';
import { generateGanttData, type GanttBar } from '../../src/analytics/gantt';
import {
  SAMPLE_PLAN,
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
  DATE_KEY,
} from '../fixtures/sampleDay';
import type { RealityEntry } from '../../src/domain/types';

describe('generateGanttData', () => {
  it('returns one bar per reality entry, sorted by startMins', () => {
    const data = generateGanttData(SAMPLE_PLAN, SAMPLE_REALITY);
    expect(Array.isArray(data)).toBe(true);
    expect(data).toHaveLength(8);
    for (let i = 1; i < data.length; i++) {
      expect(data[i].startMins).toBeGreaterThanOrEqual(data[i - 1].startMins);
    }
  });

  it('every bar has the required fields', () => {
    const data = generateGanttData(SAMPLE_PLAN, SAMPLE_REALITY);
    for (const bar of data) {
      expect(typeof bar.startMins).toBe('number');
      expect(typeof bar.durationMins).toBe('number');
      expect(typeof bar.planned).toBe('boolean');
      expect(typeof bar.type).toBe('string');
    }
  });

  it('inserts a gap bar between entries separated by a positive span', () => {
    const gapped: RealityEntry[] = [
      {
        id: 'g-1', dateKey: DATE_KEY,
        startTimestamp: REFERENCE_MS,
        endTimestamp: REFERENCE_MS + 30 * MIN_MS,
        description: 'A', planned: true, category: 'a', source: 'manual',
      },
      // gap: 30 → 40 (10 mins)
      {
        id: 'g-2', dateKey: DATE_KEY,
        startTimestamp: REFERENCE_MS + 40 * MIN_MS,
        endTimestamp: REFERENCE_MS + 70 * MIN_MS,
        description: 'B', planned: true, category: 'b', source: 'manual',
      },
    ];
    const data = generateGanttData(SAMPLE_PLAN, gapped);
    const gaps = data.filter((b: GanttBar) => b.type === 'gap');
    expect(gaps).toHaveLength(1);
    expect(gaps[0].startMins).toBe(30);
    expect(gaps[0].durationMins).toBe(10);
    expect(gaps[0].planned).toBe(false);
  });

  it('returns an empty array when reality is empty', () => {
    expect(generateGanttData(SAMPLE_PLAN, [])).toEqual([]);
  });
});