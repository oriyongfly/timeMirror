import { describe, it, expect } from 'vitest';
import { generateFlowChains, buildChain } from '../../src/analytics/flowChains';
import {
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
  DATE_KEY,
} from '../fixtures/sampleDay';
import type { RealityEntry } from '../../src/domain/types';

describe('generateFlowChains', () => {
  it('returns chains of length ≥ 2 for the sample day', () => {
    const chains = generateFlowChains(SAMPLE_REALITY);

    expect(Array.isArray(chains)).toBe(true);
    expect(chains).toHaveLength(2);

    const flowState = chains.find((c) => c.type === 'flow-state');
    expect(flowState).toBeDefined();
    expect(flowState!.length).toBe(2);
    expect(flowState!.totalMins).toBe(135);
    expect(flowState!.entries.map((e) => e.description)).toEqual(['Exercise', 'Deep Work']);

    const cascade = chains.find((c) => c.type === 'distraction-cascade');
    expect(cascade).toBeDefined();
    expect(cascade!.length).toBe(2);
    expect(cascade!.totalMins).toBe(60);
    expect(cascade!.entries.map((e) => e.description)).toEqual(['Social media', 'Lunch']);
  });

  it('returns an empty array for alternating entries', () => {
    const alternating: RealityEntry[] = [
      { id: 'a-1', dateKey: DATE_KEY, startTimestamp: REFERENCE_MS,                  endTimestamp: REFERENCE_MS + 30 * MIN_MS, description: 'A', planned: true,  category: 'a', source: 'manual' },
      { id: 'a-2', dateKey: DATE_KEY, startTimestamp: REFERENCE_MS + 30 * MIN_MS,    endTimestamp: REFERENCE_MS + 60 * MIN_MS, description: 'B', planned: false, category: 'b', source: 'manual' },
      { id: 'a-3', dateKey: DATE_KEY, startTimestamp: REFERENCE_MS + 60 * MIN_MS,    endTimestamp: REFERENCE_MS + 90 * MIN_MS, description: 'C', planned: true,  category: 'a', source: 'manual' },
    ];
    expect(generateFlowChains(alternating)).toEqual([]);
  });

  it('returns one long flow-state when all entries are planned', () => {
    const allPlanned: RealityEntry[] = SAMPLE_REALITY.map((e) => ({ ...e, planned: true }));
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
    expect(chain.length).toBe(2);
    expect(chain.totalMins).toBe(135);
    expect(chain.entries.map((e) => e.description)).toEqual(['Exercise', 'Deep Work']);
  });

  it('builds a single-entry chain when polarity changes immediately', () => {
    const chain = buildChain(2, SAMPLE_REALITY);
    expect(chain.type).toBe('distraction-cascade');
    expect(chain.length).toBe(1);
    expect(chain.totalMins).toBe(15);
    expect(chain.entries.map((e) => e.description)).toEqual(['Notifications']);
  });
});