import type { RealityEntry } from '../domain/types';

export interface Transition {
  fromCategory: string;
  toCategory: string;
  count: number;
  dayCount: number;
  expectedCount: number;
  excessRatio: number;
}

export interface SnitchPattern {
  transition: Transition;
  evidenceLine: string;
  severity: 'high' | 'medium' | 'low';
}

const MAX_PATTERNS = 5;

/**
 * Walk each day's entries in time order and record every consecutive
 * fromCategory → toCategory transition. Breaks are included — they can reveal
 * meaningful patterns.
 *
 * `expectedCount` for a pair (A, B) is the count you would expect if the
 * "from" and "to" categories were independent:
 *
 *   expected(A→B) = fromTotal(A) * toTotal(B) / totalTransitions
 *
 * `excessRatio` is `count / expectedCount`. Above 1.0 means the transition
 * happens more often than chance.
 */
export function countTransitions(
  days: RealityEntry[][]
): Map<string, Transition> {
  const result = new Map<string, Transition>();

  // Aggregate counts across all days.
  const counts = new Map<string, number>();
  const daysSeen = new Map<string, Set<number>>();

  // Totals used for the expected-count formula.
  let totalTransitions = 0;
  const fromTotals = new Map<string, number>();
  const toTotals = new Map<string, number>();

  days.forEach((day, dayIndex) => {
    if (day.length < 2) return;

    const sorted = [...day].sort(
      (a, b) => a.startTimestamp - b.startTimestamp
    );

    for (let i = 1; i < sorted.length; i += 1) {
      const fromCategory = sorted[i - 1].category;
      const toCategory = sorted[i].category;
      const key = `${fromCategory}→${toCategory}`;

      counts.set(key, (counts.get(key) ?? 0) + 1);

      let daySet = daysSeen.get(key);
      if (!daySet) {
        daySet = new Set<number>();
        daysSeen.set(key, daySet);
      }
      daySet.add(dayIndex);

      totalTransitions += 1;
      fromTotals.set(fromCategory, (fromTotals.get(fromCategory) ?? 0) + 1);
      toTotals.set(toCategory, (toTotals.get(toCategory) ?? 0) + 1);
    }
  });

  if (totalTransitions === 0) return result;

  for (const [key, count] of counts) {
    const [fromCategory, toCategory] = key.split('→');
    const fromTotal = fromTotals.get(fromCategory) ?? 0;
    const toTotal = toTotals.get(toCategory) ?? 0;

    const expectedCount =
      totalTransitions > 0 ? (fromTotal * toTotal) / totalTransitions : 0;
    const excessRatio = expectedCount > 0 ? count / expectedCount : count > 0 ? Infinity : 0;

    result.set(key, {
      fromCategory,
      toCategory,
      count,
      dayCount: daysSeen.get(key)?.size ?? 0,
      expectedCount,
      excessRatio,
    });
  }

  return result;
}

/**
 * Detect recurring transition patterns across a multi-day history.
 *
 * Filters to transitions that appear on at least `minDays` distinct days,
 * sorts by `excessRatio` descending, and builds a human-readable evidence
 * line for each. Returns up to 5 patterns (the caller trims to 3 for review).
 * Returns an empty array if there are fewer than `minDays` days of history.
 */
export function detectPatterns(
  days: RealityEntry[][],
  minDays = 3
): SnitchPattern[] {
  if (days.length < minDays) return [];

  const transitions = countTransitions(days);
  if (transitions.size === 0) return [];

  const qualifying = [...transitions.values()]
    .filter((t) => t.dayCount >= minDays)
    .sort((a, b) => b.excessRatio - a.excessRatio)
    .slice(0, MAX_PATTERNS);

  return qualifying.map((transition) => {
    const { fromCategory, toCategory, count, dayCount } = transition;

    const evidenceLine =
      `After ${fromCategory}, you went to ${toCategory} ` +
      `${count} ${count === 1 ? 'time' : 'times'} ` +
      `on ${dayCount} of ${days.length} days.`;

    const severity = severityFor(transition.excessRatio);

    return { transition, evidenceLine, severity };
  });
}

function severityFor(excessRatio: number): 'high' | 'medium' | 'low' {
  if (excessRatio >= 2) return 'high';
  if (excessRatio >= 1.5) return 'medium';
  return 'low';
}