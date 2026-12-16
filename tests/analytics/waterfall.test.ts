import { describe, it, expect } from 'vitest';
import { generateWaterfallData, type LossBar } from '../../src/analytics/waterfall';
import {
  SAMPLE_PLAN,
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
  DATE_KEY,
} from '../fixtures/sampleDay';
import type { RealityEntry } from '../../src/domain/types';

describe('generateWaterfallData', () => {
  it('produces a start bar, one loss bar per unplanned category, and an end bar', () => {
    const data = generateWaterfallData(SAMPLE_PLAN, SAMPLE_REALITY);

    expect(data[0].value).toBe(300);

    // v3: breaks are unplanned (no `type` field). Three unplanned categories:
    //   notifications: 15 + 15 = 30 → -30
    //   social:        20           → -20
    //   lunch:         40           → -40
    const lossBars = data.filter((b): b is LossBar => b.kind === 'loss');
    expect(lossBars).toHaveLength(3);
    const byCategory = Object.fromEntries(
      lossBars.map((b: LossBar) => [b.category, b.value])
    );
    expect(byCategory['notifications']).toBe(-30);
    expect(byCategory['social']).toBe(-20);
    expect(byCategory['lunch']).toBe(-40);

    // Final bar = planned minutes actually executed:
    //   Exercise 30 + Deep Work 105 + Emails 30 + Admin 45 = 210.
    expect(data[data.length - 1].value).toBe(210);

    // Bar count: start + 3 losses + end = 5.
    expect(data).toHaveLength(5);
  });

  it('emits no loss bars when reality contains only planned entries', () => {
    const plannedOnly = SAMPLE_REALITY.filter((e) => e.planned === true);
    const data = generateWaterfallData(SAMPLE_PLAN, plannedOnly);
    expect(data.filter((b): b is LossBar => b.kind === 'loss')).toHaveLength(0);
  });

  it('documents behavior when unplanned time exceeds planned time', () => {
    const allUnplanned: RealityEntry[] = [
      {
        id: 'u-1', dateKey: DATE_KEY,
        startTimestamp: REFERENCE_MS,
        endTimestamp: REFERENCE_MS + 120 * MIN_MS,
        description: 'Doom scroll', planned: false, category: 'social', source: 'manual',
      },
      {
        id: 'u-2', dateKey: DATE_KEY,
        startTimestamp: REFERENCE_MS + 180 * MIN_MS,
        endTimestamp: REFERENCE_MS + 300 * MIN_MS,
        description: 'Doom scroll', planned: false, category: 'social', source: 'manual',
      },
    ];
    const data = generateWaterfallData(SAMPLE_PLAN, allUnplanned);
    expect(data[data.length - 1].value).toBeLessThanOrEqual(300);
  });
});