import type { PlanBlock, RealityEntry, Settings } from '../../src/domain/types';

const MIN = 60_000;
const HOUR = 3_600_000;

interface FixtureDay {
  dateKey: string;
  plan: PlanBlock[];
  reality: RealityEntry[];
  settings: Pick<Settings, 'dayStartHour'>;
}

function dayBaseMs(dateKey: string): number {
  return Date.UTC(
    Number(dateKey.slice(0, 4)),
    Number(dateKey.slice(5, 7)) - 1,
    Number(dateKey.slice(8, 10))
  );
}

/* ------------------------------------------------------------------ */
/* PERFECT_DAY — 5 blocks, fully executed, no gaps, 8 AM–1:30 PM UTC  */
/* ------------------------------------------------------------------ */

const PERFECT_DATE = '2025-01-15';
const PERFECT_BASE = dayBaseMs(PERFECT_DATE);

const perfectPlan: PlanBlock[] = [
  {
    id: 'perfect-pb-exercise',
    dateKey: PERFECT_DATE,
    label: 'Exercise',
    category: 'exercise',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: PERFECT_BASE + 8 * HOUR,
    durationMins: 30,
  },
  {
    id: 'perfect-pb-deep-work',
    dateKey: PERFECT_DATE,
    label: 'Deep Work',
    category: 'deep-work',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: PERFECT_BASE + 8 * HOUR + 30 * MIN,
    durationMins: 150,
  },
  {
    id: 'perfect-pb-lunch',
    dateKey: PERFECT_DATE,
    label: 'Lunch',
    category: 'lunch',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: PERFECT_BASE + 11 * HOUR,
    durationMins: 30,
  },
  {
    id: 'perfect-pb-emails',
    dateKey: PERFECT_DATE,
    label: 'Emails',
    category: 'emails',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: PERFECT_BASE + 11 * HOUR + 30 * MIN,
    durationMins: 60,
  },
  {
    id: 'perfect-pb-admin',
    dateKey: PERFECT_DATE,
    label: 'Admin',
    category: 'admin',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: PERFECT_BASE + 12 * HOUR + 30 * MIN,
    durationMins: 60,
  },
];

const perfectReality: RealityEntry[] = [
  {
    id: 'perfect-r-exercise',
    dateKey: PERFECT_DATE,
    description: 'Exercise',
    source: 'manual',
    category: 'exercise',
    planned: true,
    startTimestamp: PERFECT_BASE + 8 * HOUR,
    endTimestamp: PERFECT_BASE + 8 * HOUR + 30 * MIN,
    linkedPlanBlockId: 'perfect-pb-exercise',
  },
  {
    id: 'perfect-r-deep-work',
    dateKey: PERFECT_DATE,
    description: 'Deep Work',
    source: 'manual',
    category: 'deep-work',
    planned: true,
    startTimestamp: PERFECT_BASE + 8 * HOUR + 30 * MIN,
    endTimestamp: PERFECT_BASE + 11 * HOUR,
    linkedPlanBlockId: 'perfect-pb-deep-work',
  },
  {
    id: 'perfect-r-lunch',
    dateKey: PERFECT_DATE,
    description: 'Lunch',
    source: 'manual',
    category: 'lunch',
    planned: true,
    startTimestamp: PERFECT_BASE + 11 * HOUR,
    endTimestamp: PERFECT_BASE + 11 * HOUR + 30 * MIN,
    linkedPlanBlockId: 'perfect-pb-lunch',
  },
  {
    id: 'perfect-r-emails',
    dateKey: PERFECT_DATE,
    description: 'Emails',
    source: 'manual',
    category: 'emails',
    planned: true,
    startTimestamp: PERFECT_BASE + 11 * HOUR + 30 * MIN,
    endTimestamp: PERFECT_BASE + 12 * HOUR + 30 * MIN,
    linkedPlanBlockId: 'perfect-pb-emails',
  },
  {
    id: 'perfect-r-admin',
    dateKey: PERFECT_DATE,
    description: 'Admin',
    source: 'manual',
    category: 'admin',
    planned: true,
    startTimestamp: PERFECT_BASE + 12 * HOUR + 30 * MIN,
    endTimestamp: PERFECT_BASE + 13 * HOUR + 30 * MIN,
    linkedPlanBlockId: 'perfect-pb-admin',
  },
];

export const PERFECT_DAY: FixtureDay = {
  dateKey: PERFECT_DATE,
  plan: perfectPlan,
  reality: perfectReality,
  settings: { dayStartHour: 6 },
};

/* ------------------------------------------------------------------ */
/* CHAOTIC_DAY — 3 blocks, 8 entries, 5 unplanned interruptions       */
/* ------------------------------------------------------------------ */

const CHAOTIC_DATE = '2025-01-16';
const CHAOTIC_BASE = dayBaseMs(CHAOTIC_DATE);

const chaoticPlan: PlanBlock[] = [
  {
    id: 'chaotic-pb-1',
    dateKey: CHAOTIC_DATE,
    label: 'Deep Work',
    category: 'deep-work',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: CHAOTIC_BASE + 9 * HOUR,
    durationMins: 120,
  },
  {
    id: 'chaotic-pb-2',
    dateKey: CHAOTIC_DATE,
    label: 'Emails',
    category: 'emails',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: CHAOTIC_BASE + 11 * HOUR,
    durationMins: 60,
  },
  {
    id: 'chaotic-pb-3',
    dateKey: CHAOTIC_DATE,
    label: 'Admin',
    category: 'admin',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: CHAOTIC_BASE + 12 * HOUR,
    durationMins: 60,
  },
];

const chaoticReality: RealityEntry[] = [
  {
    id: 'chaotic-r-1',
    dateKey: CHAOTIC_DATE,
    description: 'Deep Work',
    source: 'manual',
    category: 'deep-work',
    planned: true,
    startTimestamp: CHAOTIC_BASE + 9 * HOUR,
    endTimestamp: CHAOTIC_BASE + 9 * HOUR + 30 * MIN,
    linkedPlanBlockId: 'chaotic-pb-1',
  },
  {
    id: 'chaotic-r-2',
    dateKey: CHAOTIC_DATE,
    description: 'Notifications',
    source: 'manual',
    category: 'notifications',
    planned: false,
    startTimestamp: CHAOTIC_BASE + 9 * HOUR + 30 * MIN,
    endTimestamp: CHAOTIC_BASE + 9 * HOUR + 45 * MIN,
  },
  {
    id: 'chaotic-r-3',
    dateKey: CHAOTIC_DATE,
    description: 'Social',
    source: 'manual',
    category: 'social',
    planned: false,
    startTimestamp: CHAOTIC_BASE + 9 * HOUR + 45 * MIN,
    endTimestamp: CHAOTIC_BASE + 10 * HOUR + 15 * MIN,
  },
  {
    id: 'chaotic-r-4',
    dateKey: CHAOTIC_DATE,
    description: 'Deep Work',
    source: 'manual',
    category: 'deep-work',
    planned: true,
    startTimestamp: CHAOTIC_BASE + 10 * HOUR + 15 * MIN,
    endTimestamp: CHAOTIC_BASE + 10 * HOUR + 45 * MIN,
    linkedPlanBlockId: 'chaotic-pb-1',
  },
  {
    id: 'chaotic-r-5',
    dateKey: CHAOTIC_DATE,
    description: 'Notifications',
    source: 'manual',
    category: 'notifications',
    planned: false,
    startTimestamp: CHAOTIC_BASE + 10 * HOUR + 45 * MIN,
    endTimestamp: CHAOTIC_BASE + 11 * HOUR,
  },
  {
    id: 'chaotic-r-6',
    dateKey: CHAOTIC_DATE,
    description: 'Emails',
    source: 'manual',
    category: 'emails',
    planned: true,
    startTimestamp: CHAOTIC_BASE + 11 * HOUR,
    endTimestamp: CHAOTIC_BASE + 11 * HOUR + 45 * MIN,
    linkedPlanBlockId: 'chaotic-pb-2',
  },
  {
    id: 'chaotic-r-7',
    dateKey: CHAOTIC_DATE,
    description: 'Social',
    source: 'manual',
    category: 'social',
    planned: false,
    startTimestamp: CHAOTIC_BASE + 11 * HOUR + 45 * MIN,
    endTimestamp: CHAOTIC_BASE + 12 * HOUR + 15 * MIN,
  },
  {
    id: 'chaotic-r-8',
    dateKey: CHAOTIC_DATE,
    description: 'Notifications',
    source: 'manual',
    category: 'notifications',
    planned: false,
    startTimestamp: CHAOTIC_BASE + 12 * HOUR + 15 * MIN,
    endTimestamp: CHAOTIC_BASE + 12 * HOUR + 30 * MIN,
  },
];

export const CHAOTIC_DAY: FixtureDay = {
  dateKey: CHAOTIC_DATE,
  plan: chaoticPlan,
  reality: chaoticReality,
  settings: { dayStartHour: 6 },
};

/* ------------------------------------------------------------------ */
/* EMPTY_DAY — plan exists (3 blocks), reality is empty               */
/* ------------------------------------------------------------------ */

const EMPTY_DATE = '2025-01-17';
const EMPTY_BASE = dayBaseMs(EMPTY_DATE);

const emptyPlan: PlanBlock[] = [
  {
    id: 'empty-pb-1',
    dateKey: EMPTY_DATE,
    label: 'Exercise',
    category: 'exercise',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: EMPTY_BASE + 8 * HOUR,
    durationMins: 30,
  },
  {
    id: 'empty-pb-2',
    dateKey: EMPTY_DATE,
    label: 'Deep Work',
    category: 'deep-work',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: EMPTY_BASE + 9 * HOUR,
    durationMins: 120,
  },
  {
    id: 'empty-pb-3',
    dateKey: EMPTY_DATE,
    label: 'Planning',
    category: 'planning',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: EMPTY_BASE + 11 * HOUR,
    durationMins: 60,
  },
];

export const EMPTY_DAY: FixtureDay = {
  dateKey: EMPTY_DATE,
  plan: emptyPlan,
  reality: [],
  settings: { dayStartHour: 6 },
};

/* ------------------------------------------------------------------ */
/* MIDNIGHT_CROSSING_DAY — 23:30 UTC → 00:30 UTC next day             */
/* ------------------------------------------------------------------ */

const MIDNIGHT_DATE = '2025-01-18';
const MIDNIGHT_BASE = dayBaseMs(MIDNIGHT_DATE);

const midnightPlan: PlanBlock[] = [
  {
    id: 'midnight-pb-1',
    dateKey: MIDNIGHT_DATE,
    label: 'Evening Work',
    category: 'deep-work',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: MIDNIGHT_BASE + 20 * HOUR,
    durationMins: 180,
  },
];

const midnightReality: RealityEntry[] = [
  {
    id: 'midnight-r-1',
    dateKey: MIDNIGHT_DATE,
    description: 'Late session',
    source: 'manual',
    category: 'deep-work',
    planned: true,
    startTimestamp: MIDNIGHT_BASE + 23 * HOUR + 30 * MIN,
    endTimestamp: MIDNIGHT_BASE + 24 * HOUR + 30 * MIN,
    linkedPlanBlockId: 'midnight-pb-1',
  },
];

export const MIDNIGHT_CROSSING_DAY: FixtureDay = {
  dateKey: MIDNIGHT_DATE,
  plan: midnightPlan,
  reality: midnightReality,
  settings: { dayStartHour: 18 },
};

/* ------------------------------------------------------------------ */
/* DST_DAY — 2025-03-30 UTC, European DST transition day              */
/* ------------------------------------------------------------------ */

const DST_DATE = '2025-03-30';
const DST_BASE = dayBaseMs(DST_DATE);

const dstPlan: PlanBlock[] = [
  {
    id: 'dst-pb-1',
    dateKey: DST_DATE,
    label: 'Early Session',
    category: 'deep-work',
    priority: 'should-do',
    mustDo: false,
    startTimestamp: DST_BASE + 1 * HOUR,
    durationMins: 120,
  },
];

const dstReality: RealityEntry[] = [
  {
    id: 'dst-r-1',
    dateKey: DST_DATE,
    description: 'Early work',
    source: 'manual',
    category: 'deep-work',
    planned: true,
    startTimestamp: DST_BASE + 1 * HOUR,
    endTimestamp: DST_BASE + 2 * HOUR,
    linkedPlanBlockId: 'dst-pb-1',
  },
  {
    id: 'dst-r-2',
    dateKey: DST_DATE,
    description: 'Across the DST gap',
    source: 'manual',
    category: 'deep-work',
    planned: true,
    startTimestamp: DST_BASE + 2 * HOUR,
    endTimestamp: DST_BASE + 3 * HOUR,
    linkedPlanBlockId: 'dst-pb-1',
  },
  {
    id: 'dst-r-3',
    dateKey: DST_DATE,
    description: 'After the gap',
    source: 'manual',
    category: 'admin',
    planned: true,
    startTimestamp: DST_BASE + 3 * HOUR,
    endTimestamp: DST_BASE + 4 * HOUR,
    linkedPlanBlockId: 'dst-pb-1',
  },
];

export const DST_DAY: FixtureDay = {
  dateKey: DST_DATE,
  plan: dstPlan,
  reality: dstReality,
  settings: { dayStartHour: 1 },
};

export type { FixtureDay };