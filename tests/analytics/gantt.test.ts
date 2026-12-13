import { describe, it, expect } from 'vitest';
import { generateGanttData, type GanttBar } from '../../src/analytics/gantt';
import { SAMPLE_PLAN, SAMPLE_REALITY } from '../fixtures/sampleDay';

describe('generateGanttData', () => {
  it('returns one bar per reality entry, sorted by startMins', () => {
    const data = generateGanttData(SAMPLE_PLAN, SAMPLE_REALITY);

    // Sample reality is back-to-back → no gaps → 8 bars.
    expect(Array.isArray(data)).toBe(true);
    expect(data).toHaveLength(8);

    // Sorted ascending by startMins.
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
    const gapped = [
      { text: 'A', startTime: '8:00 AM', endTime: '8:30 AM', startMins: 0,  endMins: 30,  durationMins: 30, type: 'planned', planned: true,  subcat: 'a' },
      // gap: 30 → 40
      { text: 'B', startTime: '8:40 AM', endTime: '9:10 AM', startMins: 40, endMins: 70,  durationMins: 30, type: 'planned', planned: true,  subcat: 'b' },
    ];
    const data = generateGanttData(SAMPLE_PLAN, gapped);
    const gaps = data.filter((b: GanttBar) => b.type === 'gap');
    expect(gaps).toHaveLength(1);
    expect(gaps[0].startMins).toBe(30);
    expect(gaps[0].durationMins).toBe(10);
    expect(gaps[0].planned).toBe(false);
  });

  it('returns an empty array when reality is empty', () => {
    const data = generateGanttData(SAMPLE_PLAN, []);
    expect(data).toEqual([]);
  });
});