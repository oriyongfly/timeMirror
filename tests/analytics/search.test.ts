import { describe, it, expect } from 'vitest';
import {
  searchReality,
  searchPlan,
  searchAll,
  type SearchFilters,
} from '../../src/analytics/search';
import type { AppState, PlanBlock, RealityEntry } from '../../src/domain/types';

const REALITY: RealityEntry[] = [
  {
    id: 'r1',
    dateKey: '2025-01-10',
    startTimestamp: Date.UTC(2025, 0, 10, 9, 0),
    endTimestamp: Date.UTC(2025, 0, 10, 10, 0),
    description: 'Deep Work on specs',
    planned: true,
    category: 'deep-work',
    source: 'timer',
  },
  {
    id: 'r2',
    dateKey: '2025-01-12',
    startTimestamp: Date.UTC(2025, 0, 12, 14, 0),
    endTimestamp: Date.UTC(2025, 0, 12, 14, 30),
    description: 'Quick email sweep',
    planned: false,
    category: 'emails',
    source: 'manual',
  },
  {
    id: 'r3',
    dateKey: '2025-01-15',
    startTimestamp: Date.UTC(2025, 0, 15, 8, 0),
    endTimestamp: Date.UTC(2025, 0, 15, 9, 0),
    description: 'DEEP WORK again',
    planned: true,
    category: 'deep-work',
    source: 'timer',
  },
];

const PLAN: PlanBlock[] = [
  {
    id: 'p1',
    dateKey: '2025-01-10',
    startTimestamp: Date.UTC(2025, 0, 10, 9, 0),
    durationMins: 60,
    label: 'Deep Work block',
    category: 'deep-work',
    priority: 'must-do',
    mustDo: true,
  },
  {
    id: 'p2',
    dateKey: '2025-01-14',
    startTimestamp: Date.UTC(2025, 0, 14, 15, 0),
    durationMins: 30,
    label: 'Admin catch-up',
    category: 'admin',
    priority: 'should-do',
    mustDo: false,
  },
];

function makeState(): AppState {
  return {
    plan: PLAN,
    reality: REALITY,
    completions: [],
    templates: [],
    days: [],
    summaries: [],
    settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
    meta: { version: 3, createdAt: 0, lastMigratedAt: 0 },
    currentView: 'morning',
    activeTimer: null,
    activeExperiment: null,
    experiments: [],
    selectedDateKey: '2025-01-15',
    editOverride: false,
  };
}

describe('searchReality', () => {
  it('matches text case-insensitively across description', () => {
    const out = searchReality(REALITY, { text: 'deep work' });
    expect(out.map((e) => e.id)).toEqual(['r1', 'r3']);
  });

  it('matches category after normalization (Deep Work → deep-work)', () => {
    const out = searchReality(REALITY, { category: 'Deep Work' });
    expect(out.map((e) => e.id)).toEqual(['r1', 'r3']);
  });

  it('treats empty text as absent and returns everything sorted', () => {
    const out = searchReality(REALITY, { text: '   ' });
    expect(out.map((e) => e.id)).toEqual(['r1', 'r2', 'r3']);
  });

  it('treats whitespace-only text as absent', () => {
    const out = searchReality(REALITY, { text: '\t  ' });
    expect(out).toHaveLength(REALITY.length);
  });

  it('applies inclusive from/to bounds', () => {
    const out = searchReality(REALITY, {
      fromDateKey: '2025-01-10',
      toDateKey: '2025-01-12',
    });
    expect(out.map((e) => e.id)).toEqual(['r1', 'r2']);
  });

  it('supports single-bound ranges (from only)', () => {
    const out = searchReality(REALITY, { fromDateKey: '2025-01-12' });
    expect(out.map((e) => e.id)).toEqual(['r2', 'r3']);
  });

  it('supports single-bound ranges (to only)', () => {
    const out = searchReality(REALITY, { toDateKey: '2025-01-12' });
    expect(out.map((e) => e.id)).toEqual(['r1', 'r2']);
  });

  it('empty filter object returns everything sorted ascending', () => {
    const shuffled = [REALITY[2], REALITY[0], REALITY[1]];
    const out = searchReality(shuffled, {});
    expect(out.map((e) => e.id)).toEqual(['r1', 'r2', 'r3']);
  });
});

describe('searchPlan', () => {
  it('matches text case-insensitively against label', () => {
    const out = searchPlan(PLAN, { text: 'deep work' });
    expect(out.map((b) => b.id)).toEqual(['p1']);
  });

  it('matches category after normalization', () => {
    const out = searchPlan(PLAN, { category: 'Deep Work' });
    expect(out.map((b) => b.id)).toEqual(['p1']);
  });

  it('respects date range inclusive bounds', () => {
    const out = searchPlan(PLAN, {
      fromDateKey: '2025-01-11',
      toDateKey: '2025-01-20',
    });
    expect(out.map((b) => b.id)).toEqual(['p2']);
  });
});

describe('searchAll', () => {
  it('returns both entities for a combined filter', () => {
    const filters: SearchFilters = { text: 'deep work' };
    const out = searchAll(makeState(), filters);
    expect(out.reality.map((e) => e.id)).toEqual(['r1', 'r3']);
    expect(out.plan.map((b) => b.id)).toEqual(['p1']);
  });

  it('empty filters returns both sets sorted', () => {
    const out = searchAll(makeState(), {});
    expect(out.reality.map((e) => e.id)).toEqual(['r1', 'r2', 'r3']);
    expect(out.plan.map((b) => b.id)).toEqual(['p1', 'p2']);
  });
});