import { describe, it, expect } from 'vitest';
import { generateFlowChains, buildChain } from '../../src/analytics/flowChains';
import { SAMPLE_REALITY } from '../fixtures/sampleDay';

describe('generateFlowChains', () => {
  it('returns chains of length ≥ 2 for the sample day', () => {
    const chains = generateFlowChains(SAMPLE_REALITY);

    // Walking SAMPLE_REALITY by planned polarity:
    //   0-1  Exercise + Deep Work     → planned, length 2, flow-state
    //   2    Notifications            → length 1, skipped
    //   3    Emails                   → length 1, skipped
    //   4-5  Social media + Lunch     → unplanned, length 2, distraction-cascade
    //   6    Admin                    → length 1, skipped
    //   7    Notifications            → length 1, skipped
    expect(Array.isArray(chains)).toBe(true);
    expect(chains).toHaveLength(2);

    const flowState = chains.find((c) => c.type === 'flow-state');
    expect(flowState).toBeDefined();
    expect(flowState!.length).toBe(2);
    expect(flowState!.totalMins).toBe(135);
    expect(flowState!.entries.map((e) => e.text)).toEqual(['Exercise', 'Deep Work']);

    const cascade = chains.find((c) => c.type === 'distraction-cascade');
    expect(cascade).toBeDefined();
    expect(cascade!.length).toBe(2);
    expect(cascade!.totalMins).toBe(60);
    expect(cascade!.entries.map((e) => e.text)).toEqual(['Social media', 'Lunch']);
  });

  it('returns an empty array for alternating entries', () => {
    const alternating = [
      { text: 'A', startTime: '8:00 AM', endTime: '8:30 AM', startMins: 0,   endMins: 30, durationMins: 30, type: 'planned',   planned: true,  subcat: 'a' },
      { text: 'B', startTime: '8:30 AM', endTime: '9:00 AM', startMins: 30,  endMins: 60, durationMins: 30, type: 'unplanned', planned: false, subcat: 'b' },
      { text: 'C', startTime: '9:00 AM', endTime: '9:30 AM', startMins: 60,  endMins: 90, durationMins: 30, type: 'planned',   planned: true,  subcat: 'a' },
    ];
    expect(generateFlowChains(alternating)).toEqual([]);
  });

  it('returns one long flow-state when all entries are planned', () => {
    const allPlanned = SAMPLE_REALITY.map((e) => ({ ...e, planned: true, type: 'planned' }));
    const chains = generateFlowChains(allPlanned);
    expect(chains).toHaveLength(1);
    expect(chains[0].type).toBe('flow-state');
    expect(chains[0].length).toBe(SAMPLE_REALITY.length);
  });

  it('returns an empty array for empty reality', () => {
    expect(generateFlowChains([])).toEqual([]);
  });

  it('returns an empty array for a single entry', () => {
    expect(generateFlowChains([SAMPLE_REALITY[0]])).toEqual([]);
  });
});

describe('buildChain', () => {
  it('builds the planned chain starting at index 0', () => {
    const chain = buildChain(0, SAMPLE_REALITY);
    expect(chain.type).toBe('flow-state');
    expect(chain.length).toBe(2); // Exercise + Deep Work
    expect(chain.totalMins).toBe(135);
    expect(chain.entries.map((e) => e.text)).toEqual(['Exercise', 'Deep Work']);
  });

  it('builds a single-entry chain when polarity changes immediately', () => {
    const chain = buildChain(2, SAMPLE_REALITY); // first unplanned
    expect(chain.type).toBe('distraction-cascade');
    expect(chain.length).toBe(1);
    expect(chain.totalMins).toBe(15);
    expect(chain.entries.map((e) => e.text)).toEqual(['Notifications']);
  });
});