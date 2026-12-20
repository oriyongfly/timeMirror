import { describe, it, expect } from 'vitest';
import {
  ADHERENCE_TOLERANCE_MINS,
  blockExecution,
  planAdherence,
  interruptionStats,
  unaccountedMins,
  contextSwitches,
  longestFocusRun,
  avgRecoveryMins,
  estimateRatios,
  hourlyProductivity,
} from '../../src/analytics/metrics';
import type { PlanBlock, RealityEntry } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

/** 2025-01-15 00:00 UTC */
const DAY0 = Date.UTC(2025, 0, 15);
const at = (hour: number, min = 0) => DAY0 + hour * HOUR + min * MIN;

/** dateKey shared by every fixture entry. */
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
    linkedPlanBlockId: 'p1',
  },
  {
    id: 'r2',
    dateKey: DATE_KEY,
    description: 'test',
    source: 'manual' as const,
    category: 'work',
    planned: true,
    startTimestamp: at(8, 30),
    endTimestamp: at(10, 15), // 105 mins
    linkedPlanBlockId: 'p2',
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
    linkedPlanBlockId: 'p4',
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
    linkedPlanBlockId: 'p5',
  },
];

/* ------------------------------------------------------------------ */
/* 1. blockExecution                                                   */
/* ------------------------------------------------------------------ */

describe('blockExecution', () => {
  it('caps at 200% and sums linked entries', () => {
    const deepWork = SAMPLE_PLAN[1]; // 120 mins planned
    const pct = blockExecution(deepWork, SAMPLE_REALITY); // 105 actual
    expect(pct).toBeCloseTo(87.5, 5);
  });

  it('returns 0% when no entries are linked', () => {
    const lunch = SAMPLE_PLAN[2]; // no linked entries
    expect(blockExecution(lunch, SAMPLE_REALITY)).toBe(0);
  });

  it('returns 0 when durationMins is 0 (no divide-by-zero)', () => {
    const block: PlanBlock = {
      ...SAMPLE_PLAN[0],
      dateKey: DATE_KEY,
      priority: 'should-do' as const,
      mustDo: false,
      durationMins: 0,
    };
    expect(blockExecution(block, SAMPLE_REALITY)).toBe(0);
  });

  it('caps at 200% when actual exceeds twice the plan', () => {
    const block: PlanBlock = {
      ...SAMPLE_PLAN[0],
      dateKey: DATE_KEY,
      priority: 'should-do' as const,
      mustDo: false,
      durationMins: 10,
    };
    const reality: RealityEntry[] = [
      {
        id: 'x',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'health',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(8, 60),
        linkedPlanBlockId: block.id,
      },
    ];
    expect(blockExecution(block, reality)).toBe(200);
  });

  it('sums multiple entries linked to the same block', () => {
    // Deep Work is 120 mins planned. Two linked entries: 60 mins + 45 mins.
    // (60 + 45) / 120 * 100 = 87.5
    const block: PlanBlock = {
      ...SAMPLE_PLAN[1], // Deep Work, durationMins: 120
      dateKey: DATE_KEY,
      priority: 'should-do' as const,
      mustDo: false,
    };
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 30),
        endTimestamp: at(9, 30), // 60 mins
        linkedPlanBlockId: block.id,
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
        linkedPlanBlockId: block.id,
      },
    ];
    expect(blockExecution(block, reality)).toBe(87.5);
  });
});

/* ------------------------------------------------------------------ */
/* 2. planAdherence                                                    */
/* ------------------------------------------------------------------ */

describe('planAdherence', () => {
  it('is 100% when entries start at the plan timestamps', () => {
    const alignedReality: RealityEntry[] = SAMPLE_PLAN.map((block, i) => ({
      id: `aligned-${i}`,
      dateKey: DATE_KEY,
      description: 'test',
      source: 'manual' as const,
      category: block.category,
      planned: true,
      startTimestamp: block.startTimestamp,
      endTimestamp: block.startTimestamp + block.durationMins * MIN,
      linkedPlanBlockId: block.id,
    }));

    expect(planAdherence(SAMPLE_PLAN, alignedReality)).toBe(100);
  });

  it('is 0% when all entries are shifted 20 minutes late', () => {
    const shifted: RealityEntry[] = SAMPLE_PLAN.map((block, i) => ({
      id: `shifted-${i}`,
      dateKey: DATE_KEY,
      description: 'test',
      source: 'manual' as const,
      category: block.category,
      planned: true,
      startTimestamp: block.startTimestamp + 20 * MIN,
      endTimestamp:
        block.startTimestamp + 20 * MIN + block.durationMins * MIN,
      linkedPlanBlockId: block.id,
    }));

    expect(planAdherence(SAMPLE_PLAN, shifted)).toBe(0);
  });

  it('returns 0 for an empty plan (not NaN)', () => {
    expect(planAdherence([], SAMPLE_REALITY)).toBe(0);
    expect(Number.isNaN(planAdherence([], SAMPLE_REALITY))).toBe(false);
  });

  it('returns 0 for empty reality', () => {
    expect(planAdherence(SAMPLE_PLAN, [])).toBe(0);
  });

  it('uses ADHERENCE_TOLERANCE_MINS = 15', () => {
    expect(ADHERENCE_TOLERANCE_MINS).toBe(15);
  });

  it('counts an entry exactly at the tolerance boundary', () => {
    const block = SAMPLE_PLAN[0];
    const reality: RealityEntry[] = [
      {
        id: 'boundary',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: block.category,
        planned: true,
        startTimestamp: block.startTimestamp + 15 * MIN,
        endTimestamp: block.startTimestamp + 45 * MIN,
        linkedPlanBlockId: block.id,
      },
    ];
    expect(planAdherence([block], reality)).toBe(100);
  });
});

/* ------------------------------------------------------------------ */
/* 3. interruptionStats                                                */
/* ------------------------------------------------------------------ */

describe('interruptionStats', () => {
  it('counts 3 interruptions totalling 50 mins (breaks excluded)', () => {
    const { count, totalMins } = interruptionStats(SAMPLE_REALITY);
    // notifications 15 + notifications 15 + social 20 = 50
    expect(count).toBe(3);
    expect(totalMins).toBe(50);
  });

  it('returns zeros for empty reality', () => {
    expect(interruptionStats([])).toEqual({ count: 0, totalMins: 0 });
  });

  it('excludes break entries', () => {
    const breaksOnly: RealityEntry[] = SAMPLE_REALITY.filter(
      (e) => e.category === 'break'
    );
    expect(interruptionStats(breaksOnly)).toEqual({ count: 0, totalMins: 0 });
  });

  it('ignores planned entries', () => {
    const plannedOnly: RealityEntry[] = SAMPLE_REALITY.filter(
      (e) => e.planned === true
    );
    expect(interruptionStats(plannedOnly)).toEqual({ count: 0, totalMins: 0 });
  });
});

/* ------------------------------------------------------------------ */
/* 4. unaccountedMins                                                  */
/* ------------------------------------------------------------------ */

describe('unaccountedMins', () => {
  it('returns 0 when reality fully covers the waking window', () => {
    const reality: RealityEntry[] = [
      {
        id: 'full',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(13, 0),
      },
    ];
    expect(unaccountedMins(reality, 8, 13)).toBe(0);
  });

  it('returns the gap minutes when there is a gap', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(9, 0), // 60 mins
      },
    ];
    expect(unaccountedMins(reality, 8, 10)).toBe(60);
  });

  it('clips entries that extend past dayEndHour', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(21, 0),
        endTimestamp: at(23, 0), // extends past 22:00
      },
    ];
    expect(unaccountedMins(reality, 21, 22)).toBe(0);
  });

  it('clips entries that start before dayStartHour', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(6, 0),
        endTimestamp: at(9, 0), // starts before 08:00
      },
    ];
    expect(unaccountedMins(reality, 8, 9)).toBe(0);
  });

  it('merges overlapping entries before subtracting', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(9, 0),
      },
      {
        id: 'b',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 30),
        endTimestamp: at(9, 30),
      },
    ];
    expect(unaccountedMins(reality, 8, 10)).toBe(30);
  });

  it('returns 0 for empty reality when window is zero-length', () => {
    expect(unaccountedMins([], 8, 8)).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* 5. contextSwitches                                                  */
/* ------------------------------------------------------------------ */

describe('contextSwitches', () => {
  it('counts transitions in SAMPLE_REALITY skipping breaks', () => {
    expect(contextSwitches(SAMPLE_REALITY)).toBe(5);
  });

  it('returns 0 for empty or single-entry reality', () => {
    expect(contextSwitches([])).toBe(0);
    expect(contextSwitches([SAMPLE_REALITY[0]])).toBe(0);
  });

  it('returns 0 when all entries are the same category', () => {
    const same: RealityEntry[] = [
      { ...SAMPLE_REALITY[0], category: 'work' },
      { ...SAMPLE_REALITY[1], category: 'work' },
    ];
    expect(contextSwitches(same)).toBe(0);
  });

  it('treats breaks as transparent', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(8, 30),
      },
      {
        id: 'b',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'break',
        planned: false,
        startTimestamp: at(8, 30),
        endTimestamp: at(8, 45),
      },
      {
        id: 'c',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'email',
        planned: true,
        startTimestamp: at(8, 45),
        endTimestamp: at(9, 0),
      },
    ];
    expect(contextSwitches(reality)).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/* 6. longestFocusRun                                                  */
/* ------------------------------------------------------------------ */

describe('longestFocusRun', () => {
  it('finds 135 mins before the first interruption in SAMPLE_REALITY', () => {
    expect(longestFocusRun(SAMPLE_REALITY)).toBe(135);
  });

  it('returns 0 for empty reality', () => {
    expect(longestFocusRun([])).toBe(0);
  });

  it('returns 0 when no entries are planned', () => {
    const unplanned = SAMPLE_REALITY.filter((e) => e.planned === false);
    expect(longestFocusRun(unplanned)).toBe(0);
  });

  it('breaks the run on a planned: false break entry', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(8, 30),
      },
      {
        id: 'b',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'break',
        planned: false,
        startTimestamp: at(8, 30),
        endTimestamp: at(8, 45),
      },
      {
        id: 'c',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 45),
        endTimestamp: at(9, 45),
      },
    ];
    expect(longestFocusRun(reality)).toBe(60);
  });
});

/* ------------------------------------------------------------------ */
/* 7. avgRecoveryMins                                                  */
/* ------------------------------------------------------------------ */

describe('avgRecoveryMins', () => {
  it('computes recovery after each non-break interruption in SAMPLE_REALITY', () => {
    // r3 (ends 9:15) → next planned r6 at 10:45 = 90 mins.
    // r5 (ends 10:45) → next planned r6 at 10:45 = 0 mins.
    // r7 (ends 11:35) → next planned r8 at 11:35 = 0 mins.
    // Average = (90 + 0 + 0) / 3 = 30.
    expect(avgRecoveryMins(SAMPLE_REALITY)).toBeCloseTo(30, 5);
  });

  it('returns null for empty reality', () => {
    expect(avgRecoveryMins([])).toBeNull();
  });

  it('returns null when there are no interruptions', () => {
    const plannedOnly = SAMPLE_REALITY.filter((e) => e.planned === true);
    expect(avgRecoveryMins(plannedOnly)).toBeNull();
  });

  it('excludes an interruption at end of day with no following planned entry', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(8, 30),
      },
      {
        id: 'b',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'notifications',
        planned: false,
        startTimestamp: at(8, 30),
        endTimestamp: at(8, 45),
      },
      {
        id: 'c',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(9, 0),
        endTimestamp: at(9, 30),
      },
      {
        id: 'd',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'social',
        planned: false,
        startTimestamp: at(9, 30),
        endTimestamp: at(9, 45), // last entry, no following planned
      },
    ];
    expect(avgRecoveryMins(reality)).toBe(15);
  });

  it('returns null when the only interruption has no following planned entry', () => {
    const reality: RealityEntry[] = [
      {
        id: 'a',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(8, 30),
      },
      {
        id: 'b',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'social',
        planned: false,
        startTimestamp: at(8, 30),
        endTimestamp: at(8, 45),
      },
    ];
    expect(avgRecoveryMins(reality)).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* 8. estimateRatios                                                   */
/* ------------------------------------------------------------------ */

describe('estimateRatios', () => {
  it('computes actual/estimated per category with explicit estimates', () => {
    // work: actual = Deep Work 105 + Planning 60 = 165; estimated = 90 + 60 = 150
    // health: actual = 30; estimated = 30
    // email: actual = 30; estimated = 40
    const ratios = estimateRatios(SAMPLE_PLAN, SAMPLE_REALITY);
    expect(ratios.get('work')).toBeCloseTo(165 / 150, 5);
    expect(ratios.get('health')).toBeCloseTo(30 / 30, 5);
    expect(ratios.get('email')).toBeCloseTo(30 / 40, 5);
  });

  it('skips categories with no plan blocks', () => {
    const ratios = estimateRatios(SAMPLE_PLAN, SAMPLE_REALITY);
    expect(ratios.has('social')).toBe(false);
    expect(ratios.has('notifications')).toBe(false);
  });

  it('defaults estimatedMins to durationMins when missing', () => {
    const plan: PlanBlock[] = [
      {
        id: 'p1',
        dateKey: DATE_KEY,
        label: 'Planning',
        category: 'work',
        priority: 'should-do' as const,
        mustDo: false,
        startTimestamp: at(8, 0),
        durationMins: 60,
        // no estimatedMins
      },
    ];
    const reality: RealityEntry[] = [
      {
        id: 'r1',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(8, 0),
        endTimestamp: at(9, 0),
        linkedPlanBlockId: 'p1',
      },
    ];
    const ratios = estimateRatios(plan, reality);
    expect(ratios.get('work')).toBeCloseTo(60 / 60, 5);
  });

  it('returns 0 ratio for a category with estimate but no actuals', () => {
    const plan: PlanBlock[] = [
      {
        id: 'p1',
        dateKey: DATE_KEY,
        label: 'Emails',
        category: 'email',
        priority: 'should-do' as const,
        mustDo: false,
        startTimestamp: at(8, 0),
        durationMins: 30,
        estimatedMins: 30,
      },
    ];
    const ratios = estimateRatios(plan, []);
    expect(ratios.get('email')).toBe(0);
  });
});

/* ------------------------------------------------------------------ */
/* 9. hourlyProductivity                                               */
/* ------------------------------------------------------------------ */

describe('hourlyProductivity', () => {
  it('populates the correct hour buckets for SAMPLE_REALITY', () => {
    // Planned entries:
    //  Exercise 08:00–08:30 → hour 8: 30
    //  Deep Work 08:30–10:15 → hour 8: 30, hour 9: 60, hour 10: 15
    //  Emails 10:45–11:15 → hour 10: 15, hour 11: 15
    //  Planning 11:35–12:35 → hour 11: 25, hour 12: 35
    const map = hourlyProductivity(SAMPLE_REALITY);
    expect(map.get(8)).toBeCloseTo(60, 5);
    expect(map.get(9)).toBeCloseTo(60, 5);
    expect(map.get(10)).toBeCloseTo(30, 5);
    expect(map.get(11)).toBeCloseTo(40, 5);
    expect(map.get(12)).toBeCloseTo(35, 5);
  });

  it('returns an empty map for empty reality', () => {
    expect(hourlyProductivity([]).size).toBe(0);
  });

  it('ignores unplanned entries', () => {
    const unplanned = SAMPLE_REALITY.filter((e) => e.planned === false);
    expect(hourlyProductivity(unplanned).size).toBe(0);
  });

  it('splits an entry spanning midnight UTC across hour 23 and hour 0', () => {
    const reality: RealityEntry[] = [
      {
        id: 'midnight',
        dateKey: DATE_KEY,
        description: 'test',
        source: 'manual' as const,
        category: 'work',
        planned: true,
        startTimestamp: at(23, 30),
        endTimestamp: at(23, 30) + 90 * MIN, // 23:30 → 01:00 next day
      },
    ];
    const map = hourlyProductivity(reality);
    expect(map.get(23)).toBeCloseTo(30, 5);
    expect(map.get(0)).toBeCloseTo(60, 5);
  });
});