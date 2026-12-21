import { describe, it, expect } from 'vitest';
import {
  PERFECT_DAY,
  CHAOTIC_DAY,
  EMPTY_DAY,
  MIDNIGHT_CROSSING_DAY,
  DST_DAY,
  type FixtureDay,
} from '../fixtures/snapshotDays';
import { getCategoryBreakdown } from '../../src/analytics/categories';
import { generateWaterfallData } from '../../src/analytics/waterfall';
import { generateGanttData } from '../../src/analytics/gantt';
import { generateFlowChains } from '../../src/analytics/flowChains';
import { getDayStats } from '../../src/analytics/stats';
import { buildNightData, generateVerdict } from '../../src/analytics/verdict';
import {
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
import {
  linkEntriesToBlocks,
  computeBlockExecutionMap,
} from '../../src/analytics/linking';
import { detectPatterns } from '../../src/analytics/sequenceSnitch';
import {
  aggregateHourlyHistory,
  bestFocusHour,
  highestFailureHour,
} from '../../src/analytics/timeOfDay';
import { computeDayMetrics } from '../../src/analytics/baselines';
import { buildDailySummary } from '../../src/analytics/dailySummary';

const FIXTURES: Array<[string, FixtureDay]> = [
  ['PERFECT_DAY', PERFECT_DAY],
  ['CHAOTIC_DAY', CHAOTIC_DAY],
  ['EMPTY_DAY', EMPTY_DAY],
  ['MIDNIGHT_CROSSING_DAY', MIDNIGHT_CROSSING_DAY],
  ['DST_DAY', DST_DAY],
];

function singleDayHistory(reality: FixtureDay['reality']) {
  // detectPatterns requires at least 3 days; pass the same day 3 times.
  return [reality, reality, reality];
}

describe.each(FIXTURES)('%s', (name, day) => {
  const { plan, reality, dateKey, settings } = day;

  it(`${name} > getCategoryBreakdown`, () => {
    expect(getCategoryBreakdown(reality)).toMatchSnapshot();
  });

  it(`${name} > generateWaterfallData`, () => {
    expect(generateWaterfallData(plan, reality)).toMatchSnapshot();
  });

  it(`${name} > generateGanttData`, () => {
    expect(generateGanttData(plan, reality)).toMatchSnapshot();
  });

  it(`${name} > generateFlowChains`, () => {
    expect(generateFlowChains(reality)).toMatchSnapshot();
  });

  it(`${name} > getDayStats`, () => {
    expect(getDayStats(plan, reality, [])).toMatchSnapshot();
  });

  it(`${name} > buildNightData + generateVerdict`, () => {
    const nightData = buildNightData(plan, reality);
    expect(nightData).toMatchSnapshot();
    expect(generateVerdict(nightData)).toMatchSnapshot();
  });

  it(`${name} > blockExecution (first plan block)`, () => {
    const first = plan[0];
    if (!first) {
      expect(blockExecution(undefined as never, reality)).toMatchSnapshot();
      return;
    }
    expect(blockExecution(first, reality)).toMatchSnapshot();
  });

  it(`${name} > planAdherence`, () => {
    expect(planAdherence(plan, reality)).toMatchSnapshot();
  });

  it(`${name} > interruptionStats`, () => {
    expect(interruptionStats(reality)).toMatchSnapshot();
  });

  it(`${name} > unaccountedMins`, () => {
    expect(unaccountedMins(reality, settings.dayStartHour)).toMatchSnapshot();
  });

  it(`${name} > contextSwitches`, () => {
    expect(contextSwitches(reality)).toMatchSnapshot();
  });

  it(`${name} > longestFocusRun`, () => {
    expect(longestFocusRun(reality)).toMatchSnapshot();
  });

  it(`${name} > avgRecoveryMins`, () => {
    expect(avgRecoveryMins(reality)).toMatchSnapshot();
  });

  it(`${name} > estimateRatios`, () => {
    expect(estimateRatios(plan, reality)).toMatchSnapshot();
  });

  it(`${name} > hourlyProductivity`, () => {
    expect(hourlyProductivity(reality)).toMatchSnapshot();
  });

  it(`${name} > linkEntriesToBlocks`, () => {
    expect(linkEntriesToBlocks(plan, reality)).toMatchSnapshot();
  });

  it(`${name} > computeBlockExecutionMap`, () => {
    const linked = linkEntriesToBlocks(plan, reality);
    expect(computeBlockExecutionMap(plan, linked)).toMatchSnapshot();
  });

  it(`${name} > detectPatterns (3-day repeated history)`, () => {
    expect(detectPatterns(singleDayHistory(reality))).toMatchSnapshot();
  });

  it(`${name} > aggregateHourlyHistory (single-day history)`, () => {
    expect(aggregateHourlyHistory([reality])).toMatchSnapshot();
  });

  it(`${name} > bestFocusHour`, () => {
    const profile = aggregateHourlyHistory([reality]);
    expect(bestFocusHour(profile)).toMatchSnapshot();
  });

  it(`${name} > highestFailureHour`, () => {
    const profile = aggregateHourlyHistory([reality]);
    expect(highestFailureHour(profile)).toMatchSnapshot();
  });

  it(`${name} > computeDayMetrics`, () => {
    expect(computeDayMetrics(reality, settings)).toMatchSnapshot();
  });

  it(`${name} > buildDailySummary`, () => {
    expect(buildDailySummary(dateKey, plan, reality, settings)).toMatchSnapshot();
  });
});

/* ------------------------------------------------------------------ */
/* Explicit day-boundary assertions                                    */
/* ------------------------------------------------------------------ */

describe('MIDNIGHT_CROSSING_DAY boundary handling', () => {
  it('computes the entry duration as 60 minutes despite crossing midnight', () => {
    const entry = MIDNIGHT_CROSSING_DAY.reality[0];
    const durationMins = (entry.endTimestamp - entry.startTimestamp) / 60_000;
    expect(durationMins).toBe(60);
    expect(entry.endTimestamp).toBeGreaterThan(entry.startTimestamp);
  });
});

describe('DST_DAY boundary handling', () => {
  it('computes each entry duration correctly across the DST gap', () => {
    const durations = DST_DAY.reality.map(
      (e) => (e.endTimestamp - e.startTimestamp) / 60_000
    );
    // Each entry is one hour long in absolute UTC minutes.
    expect(durations).toEqual([60, 60, 60]);
  });

  it('treats the 2 AM to 3 AM UTC span as a continuous one-hour block', () => {
    const acrossGap = DST_DAY.reality[1];
    expect((acrossGap.endTimestamp - acrossGap.startTimestamp) / 60_000).toBe(60);
  });
});