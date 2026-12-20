import { describe, it, expect } from 'vitest';
import {
  linkEntriesToBlocks,
  computeBlockExecutionMap,
} from '../../src/analytics/linking';
import type { PlanBlock, RealityEntry } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

/** 2025-01-15 00:00 UTC */
const DAY0 = Date.UTC(2025, 0, 15);
const at = (hour: number, min = 0) => DAY0 + hour * HOUR + min * MIN;
const DATE_KEY = '2025-01-15';

/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */

const SAMPLE_PLAN: PlanBlock[] = [
  {
    id: 'p1',
    dateKey: DATE_KEY,
    label: 'Exercise',
    category: 'health',
    priority: 'should-do' as const,
    mustDo: false,
    startTimestamp: at(8, 0),
    durationMins: 30,
    estimatedMins: 30,
  },
  {
    id: 'p2',
    dateKey: DATE_KEY,
    label: 'Deep Work',
    category: 'work',
    priority: 'should-do' as const,
    mustDo: false,
    startTimestamp: at(8, 30),
    durationMins: 120,
    estimatedMins: 90,
  },
  {
    id: 'p3',
    dateKey: DATE_KEY,
    label: 'Lunch',
    category: 'break',
    priority: 'should-do' as const,
    mustDo: false,
    startTimestamp: at(10, 30),
    durationMins: 60,
  },
  {
    id: 'p4',
    dateKey: DATE_KEY,
    label: 'Emails',
    category: 'email',
    priority: 'should-do' as const,
    mustDo: false,
    startTimestamp: at(11, 30),
    durationMins: 30,
    estimatedMins: 40,
  },
  {
    id: 'p5',
    dateKey: DATE_KEY,
    label: 'Planning',
    category: 'work',
    priority: 'should-do' as const,
    mustDo: false,
    startTimestamp: at(12, 0),
    durationMins: 60,
  },
];

/** Same shape as metrics.test.ts SAMPLE_REALITY, but planned entries are
 *  intentionally left unlinked so linkEntriesToBlocks has work to do. */
const SAMPLE_REALITY: RealityEntry[] = [
  {
    id: 'r1',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'health',
    planned: true,
    startTimestamp: at(8, 0),
    endTimestamp: at(8, 30),
  },
  {
    id: 'r2',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'work',
    planned: true,
    startTimestamp: at(8, 30),
    endTimestamp: at(10, 15), // 105 mins — overlaps p2
  },
  {
    id: 'r3',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'notifications',
    planned: false,
    startTimestamp: at(9, 0),
    endTimestamp: at(9, 15),
  },
  {
    id: 'r4',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'break',
    planned: false,
    startTimestamp: at(10, 15),
    endTimestamp: at(10, 30),
  },
  {
    id: 'r5',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'notifications',
    planned: false,
    startTimestamp: at(10, 30),
    endTimestamp: at(10, 45),
  },
  {
    id: 'r6',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'email',
    planned: true,
    startTimestamp: at(10, 45),
    endTimestamp: at(11, 15),
  },
  {
    id: 'r7',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'social',
    planned: false,
    startTimestamp: at(11, 15),
    endTimestamp: at(11, 35), // 20 mins
  },
  {
    id: 'r8',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'work',
    planned: true,
    startTimestamp: at(11, 35),
    endTimestamp: at(12, 35), // 60 mins
  },
];

/* ------------------------------------------------------------------ */
/* linkEntriesToBlocks                                                 */
/* ------------------------------------------------------------------ */

describe('linkEntriesToBlocks', () => {
  it('leaves entries that already have linkedPlanBlockId unchanged', () => {
    const entry: RealityEntry = {
      ...SAMPLE_REALITY[0],
      linkedPlanBlockId: 'p1',
    };
    const result = linkEntriesToBlocks(SAMPLE_PLAN, [entry]);
    expect(result).toHaveLength(1);
    expect(result[0].linkedPlanBlockId).toBe('p1');
    // Must not mutate the input.
    expect(entry.linkedPlanBlockId).toBe('p1');
  });

  it('links an entry by category + time overlap', () => {
    // r2 (work, 08:30–10:15) overlaps p2 (work, 08:30–10:30).
    const result = linkEntriesToBlocks(SAMPLE_PLAN, [SAMPLE_REALITY[1]]);
    expect(result[0].linkedPlanBlockId).toBe('p2');
  });

  it('links an entry by category + overlap to the correct block in SAMPLE_REALITY', () => {
    const result = linkEntriesToBlocks(SAMPLE_PLAN, SAMPLE_REALITY);

    // health entry r1 → p1 (Exercise)
    expect(result.find((e) => e.id === 'r1')?.linkedPlanBlockId).toBe('p1');
    // work entry r2 (08:30–10:15) → p2 (Deep Work 08:30–10:30)
    expect(result.find((e) => e.id === 'r2')?.linkedPlanBlockId).toBe('p2');
    // email entry r6 (10:45–11:15): no email block overlaps, but p4 (email)
    // exists → falls back to category-only nearest match → p4.
    expect(result.find((e) => e.id === 'r6')?.linkedPlanBlockId).toBe('p4');
    // work entry r8 (11:35–12:35) → overlaps p5 (work 12:00–13:00) by 35 mins;
    // does it overlap p2? No (p2 ends 10:30). So → p5.
    expect(result.find((e) => e.id === 'r8')?.linkedPlanBlockId).toBe('p5');
  });

  it('falls back to the nearest block by start time when there is no overlap', () => {
    // Email entry 09:00–09:15 — p4 (email) is at 11:30, no overlap.
    const entry: RealityEntry = {
      id: 'email-early',
      dateKey: DATE_KEY,
      description: 'test',
      source: 'manual' as const,
      category: 'email',
      planned: true,
      startTimestamp: at(9, 0),
      endTimestamp: at(9, 15),
    };
    const result = linkEntriesToBlocks(SAMPLE_PLAN, [entry]);
    expect(result[0].linkedPlanBlockId).toBe('p4');
  });

  it('leaves linkedPlanBlockId null when no block shares the category', () => {
    const social = SAMPLE_REALITY.find((e) => e.id === 'r7')!;
    const result = linkEntriesToBlocks(SAMPLE_PLAN, [social]);
    expect(result[0].linkedPlanBlockId).toBeUndefined();
  });

  it('picks the block with the greatest overlap when two blocks share a category', () => {
    const plan: PlanBlock[] = [
      {
        id: 'work-a',
        dateKey: DATE_KEY,
        label: 'Work A',
        category: 'work',
        priority: 'should-do' as const,
        mustDo: false,
        startTimestamp: at(9, 0),
        durationMins: 30, // 09:00–09:30
      },
      {
        id: 'work-b',
        dateKey: DATE_KEY,
        label: 'Work B',
        category: 'work',
        priority: 'should-do' as const,
        mustDo: false,
        startTimestamp: at(9, 20),
        durationMins: 60, // 09:20–10:20
      },
    ];
    const entry: RealityEntry = {
      id: 'w',
      dateKey: DATE_KEY,
      description: 'test',
      source: 'manual' as const,
      category: 'work',
      planned: true,
      startTimestamp: at(9, 10),
      endTimestamp: at(10, 0),
    };
    const result = linkEntriesToBlocks(plan, [entry]);
    // work-a overlaps 09:10–09:30 = 20 mins; work-b overlaps 09:20–10:00 = 40 mins.
    expect(result[0].linkedPlanBlockId).toBe('work-b');
  });

  it('returns all entries unlinked when the plan is empty', () => {
    const result = linkEntriesToBlocks([], SAMPLE_REALITY);
    expect(result).toHaveLength(SAMPLE_REALITY.length);
    for (const entry of result) {
            expect(entry.linkedPlanBlockId).toBeUndefined();
    }
  });

  it('returns an empty array when reality is empty', () => {
    expect(linkEntriesToBlocks(SAMPLE_PLAN, [])).toEqual([]);
  });

  it('does not mutate the input array or its entries', () => {
    const before = SAMPLE_REALITY.map((e) => ({ ...e }));
    linkEntriesToBlocks(SAMPLE_PLAN, SAMPLE_REALITY);
    expect(SAMPLE_REALITY).toEqual(before);
  });
});

/* ------------------------------------------------------------------ */
/* computeBlockExecutionMap                                            */
/* ------------------------------------------------------------------ */

describe('computeBlockExecutionMap', () => {
  it('returns the correct execution % for a linked entry', () => {
    const linked: RealityEntry[] = [
      {
        ...SAMPLE_REALITY[1], // work, 08:30–10:15 (105 mins)
        linkedPlanBlockId: 'p2',
      },
    ];
    const map = computeBlockExecutionMap(SAMPLE_PLAN, linked);
    // p2 = 120 mins planned, 105 actual → 87.5%
    expect(map.get('p2')).toBeCloseTo(87.5, 5);
  });

  it('returns 0% for a block with no linked entries', () => {
    const linked: RealityEntry[] = [];
    const map = computeBlockExecutionMap(SAMPLE_PLAN, linked);
    for (const block of SAMPLE_PLAN) {
      expect(map.get(block.id)).toBe(0);
    }
  });

  it('produces an entry for every plan block', () => {
    const map = computeBlockExecutionMap(SAMPLE_PLAN, []);
    expect(map.size).toBe(SAMPLE_PLAN.length);
    for (const block of SAMPLE_PLAN) {
      expect(map.has(block.id)).toBe(true);
    }
  });

  it('sums multiple linked entries for the same block', () => {
    const linked: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 30),
        endTimestamp: at(9, 30), // 60 mins
        linkedPlanBlockId: 'p2',
      },
      {
        id: 'b',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(9, 30),
        endTimestamp: at(10, 15), // 45 mins
        linkedPlanBlockId: 'p2',
      },
    ];
    const map = computeBlockExecutionMap(SAMPLE_PLAN, linked);
    // p2: (60 + 45) / 120 * 100 = 87.5
    expect(map.get('p2')).toBeCloseTo(87.5, 5);
  });
});