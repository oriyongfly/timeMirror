import type { PlanBlock, RealityEntry, Completion } from '../../src/domain/types';

// Fixed reference: 2025-01-15 at 08:00 UTC. All timestamps anchor here so
// tests are deterministic regardless of machine timezone.
export const REFERENCE_MS = Date.UTC(2025, 0, 15, 8, 0, 0);
export const MIN_MS = 60_000;
export const DATE_KEY = '2025-01-15';

const at = (minsFromBase: number): number => REFERENCE_MS + minsFromBase * MIN_MS;

export function durationMins(entry: RealityEntry): number {
  return (entry.endTimestamp - entry.startTimestamp) / MIN_MS;
}

export const SAMPLE_PLAN: PlanBlock[] = [
  { id: 'pb-exercise', dateKey: DATE_KEY, startTimestamp: at(0),   durationMins: 30,  label: 'Exercise',  category: 'exercise',  priority: 'should-do',   mustDo: false },
  { id: 'pb-deepwork', dateKey: DATE_KEY, startTimestamp: at(30),  durationMins: 120, label: 'Deep Work', category: 'deep-work', priority: 'must-do',     mustDo: true  },
  { id: 'pb-emails',   dateKey: DATE_KEY, startTimestamp: at(150), durationMins: 30,  label: 'Emails',    category: 'emails',    priority: 'should-do',   mustDo: false },
  { id: 'pb-lunch',    dateKey: DATE_KEY, startTimestamp: at(180), durationMins: 60,  label: 'Lunch',     category: 'lunch',     priority: 'nice-to-have', mustDo: false },
  { id: 'pb-admin',    dateKey: DATE_KEY, startTimestamp: at(240), durationMins: 60,  label: 'Admin',     category: 'admin',     priority: 'should-do',   mustDo: false },
];

export const SAMPLE_REALITY: RealityEntry[] = [
  { id: 'r-1', dateKey: DATE_KEY, startTimestamp: at(0),   endTimestamp: at(30),  description: 'Exercise',      planned: true,  category: 'exercise',      source: 'manual' },
  { id: 'r-2', dateKey: DATE_KEY, startTimestamp: at(30),  endTimestamp: at(135), description: 'Deep Work',     planned: true,  category: 'deep-work',     source: 'manual' },
  { id: 'r-3', dateKey: DATE_KEY, startTimestamp: at(135), endTimestamp: at(150), description: 'Notifications', planned: false, category: 'notifications', source: 'manual' },
  { id: 'r-4', dateKey: DATE_KEY, startTimestamp: at(150), endTimestamp: at(180), description: 'Emails',        planned: true,  category: 'emails',        source: 'manual' },
  { id: 'r-5', dateKey: DATE_KEY, startTimestamp: at(180), endTimestamp: at(200), description: 'Social media',  planned: false, category: 'social',        source: 'manual' },
  { id: 'r-6', dateKey: DATE_KEY, startTimestamp: at(200), endTimestamp: at(240), description: 'Lunch',         planned: false, category: 'lunch',         source: 'manual' },
  { id: 'r-7', dateKey: DATE_KEY, startTimestamp: at(240), endTimestamp: at(285), description: 'Admin',         planned: true,  category: 'admin',         source: 'manual' },
  { id: 'r-8', dateKey: DATE_KEY, startTimestamp: at(285), endTimestamp: at(300), description: 'Notifications', planned: false, category: 'notifications', source: 'manual' },
];

export const SAMPLE_COMPLETIONS: Completion[] = [
  { planBlockId: 'pb-exercise', completed: true },
  { planBlockId: 'pb-emails',   completed: true },
];