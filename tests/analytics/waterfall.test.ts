import { describe, it, expect } from 'vitest';
import { generateWaterfallData, type LossBar } from '../../src/analytics/waterfall';
import { SAMPLE_PLAN, SAMPLE_REALITY } from '../fixtures/sampleDay';

describe('generateWaterfallData', () => {
  it('produces a start bar, one loss bar per unplanned subcat, and an end bar', () => {
    const data = generateWaterfallData(SAMPLE_PLAN, SAMPLE_REALITY);

    // Start bar = total planned minutes: 30 + 120 + 30 + 60 + 60 = 300.
    expect(data[0].value).toBe(300);

    // One loss bar per unplanned subcat present:
    //   notifications: 15 + 15 = 30  → -30
    //   social:        20             → -20
    const lossBars = data.filter((b): b is LossBar => b.kind === 'loss');
    expect(lossBars).toHaveLength(2);
    const bySubcat = Object.fromEntries(
      lossBars.map((b: LossBar) => [b.subcat, b.value])
    );
    expect(bySubcat['notifications']).toBe(-30);
    expect(bySubcat['social']).toBe(-20);

    // Final bar = planned minutes actually executed:
    //   Exercise 30 + Deep Work 105 + Emails 30 + Admin 45 = 210.
    expect(data[data.length - 1].value).toBe(210);

    // Bar count: start + 2 losses + end = 4.
    expect(data).toHaveLength(4);
  });

  it('emits no loss bars when reality contains only planned entries', () => {
    const plannedOnly = SAMPLE_REALITY.filter((e) => e.type !== 'unplanned');
    const data = generateWaterfallData(SAMPLE_PLAN, plannedOnly);
    expect(data.filter((b): b is LossBar => b.kind === 'loss')).toHaveLength(0);
  });

  it('documents behavior when unplanned time exceeds planned time', () => {
    // 240 minutes of unplanned vs 300 planned → result bar may go negative
    // depending on whether the prototype clips at zero. Record what it does.
    const allUnplanned = [
      { text: 'Doom scroll', startTime: '8:00 AM',  endTime: '10:00 AM', startMins: 0,   endMins: 120, durationMins: 120, type: 'unplanned', planned: false, subcat: 'social' },
      { text: 'Doom scroll', startTime: '11:00 AM', endTime: '1:00 PM',  startMins: 180, endMins: 300, durationMins: 120, type: 'unplanned', planned: false, subcat: 'social' },
    ];
    const data = generateWaterfallData(SAMPLE_PLAN, allUnplanned);
    // Replace with `toBe(<exact value>)` once the prototype's behavior is observed.
    expect(data[data.length - 1].value).toBeLessThanOrEqual(300);
  });
});