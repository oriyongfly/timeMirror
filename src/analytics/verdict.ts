// src/analytics/verdict.ts
import type { PlanBlock, RealityEntry } from '../domain/types';
import { getCategoryBreakdown } from './categories';
import { getDayStats } from './stats';
import { linkEntriesToBlocks, computeBlockExecutionMap } from './linking';
import {
  longestFocusRun as computeLongestFocusRun,
  planAdherence as computePlanAdherence,
} from './metrics';

export interface NightData {
  totalPlannedMins: number;
  totalRealityMins: number;
  plannedPercent: number;
  avgBlockExecution: number;
  unplannedMins: number;
  topCategory: string;
  biggestTimeSink: string;
  mostProductiveHour: string;
  distractionCost: number;
  longestFocusRun: number;
  planAdherence: number;
  productivePlannedMins: number;
}

export interface VerdictResult {
  plannedLine: string;
  timeSinkLine: string;
  productiveHourLine: string;
  distractionLine: string;
}

const MIN_MS = 60_000;
const DEFAULT_DAY_START_HOUR = 8;

function dayStartMs(dateKey: string, dayStartHour: number): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y, m - 1, d, dayStartHour, 0, 0);
}

export function buildNightData(
  plan: PlanBlock[],
  reality: RealityEntry[],
  dayStartHour: number = DEFAULT_DAY_START_HOUR
): NightData {
  // Link reality entries to plan blocks first; everything below uses the
  // linked array so per-block execution and category breakdowns agree.
  const linkedReality = linkEntriesToBlocks(plan, reality);

  const stats = getDayStats(plan, linkedReality, []);
  const breakdown = getCategoryBreakdown(linkedReality);
  const longestFocusRun = computeLongestFocusRun(linkedReality);
  const planAdherence = computePlanAdherence(plan, linkedReality);

  // Mean execution across all plan blocks. 0 when there is no plan, 0 when
  // no block was executed. Not capped above 100 — each block is already
  // capped at 200% inside blockExecution.
  let avgBlockExecution = 0;
  if (plan.length > 0) {
    const executionMap = computeBlockExecutionMap(plan, linkedReality);
    let total = 0;
    for (const pct of executionMap.values()) total += pct;
    avgBlockExecution = total / plan.length;
  }

  const topCategory = breakdown.length > 0 ? breakdown[0].category : 'N/A';

  // v3 has no `type` field. Every unplanned entry — including breaks — is a
  // time-sink candidate. Phase 5's breakMins metric will refine this.
  const sinkCandidates = new Set<string>();
  for (const entry of linkedReality) {
    if (entry.planned === false) sinkCandidates.add(entry.category);
  }

  let biggestTimeSink = 'N/A';
  let maxUnplanned = 0;
  for (const cat of breakdown) {
    if (!sinkCandidates.has(cat.category)) continue;
    if (cat.unplannedMins > maxUnplanned) {
      maxUnplanned = cat.unplannedMins;
      biggestTimeSink = cat.category;
    }
  }

  // Bucket planned entries by hour-of-day relative to dayStartHour.
  const hourBuckets = new Map<number, number>();
  for (const entry of linkedReality) {
    if (!entry.planned) continue;
    const startMins =
      (entry.startTimestamp - dayStartMs(entry.dateKey, dayStartHour)) / MIN_MS;
    const hour = Math.floor(startMins / 60);
    const mins = (entry.endTimestamp - entry.startTimestamp) / MIN_MS;
    hourBuckets.set(hour, (hourBuckets.get(hour) ?? 0) + mins);
  }

  let mostProductiveHour = 'N/A';
  let maxHourMins = 0;
  for (const [hour, mins] of hourBuckets.entries()) {
    if (mins > maxHourMins) {
      maxHourMins = mins;
      const absoluteHour = dayStartHour + hour;
      const hour12 = ((absoluteHour + 11) % 12) + 1;
      const period = absoluteHour < 12 ? 'AM' : 'PM';
      mostProductiveHour = `${hour12}:00 ${period}`;
    }
  }

  const unplannedMins = linkedReality
    .filter((e) => !e.planned)
    .reduce(
      (sum, e) => sum + (e.endTimestamp - e.startTimestamp) / MIN_MS,
      0
    );

  const productivePlannedMins = plan
    .filter((b) => b.category !== 'sleep' && b.category !== 'break')
    .reduce((sum, b) => sum + b.durationMins, 0);

  return {
    totalPlannedMins: stats.totalPlannedMins,
    totalRealityMins: stats.totalRealityMins,
    plannedPercent: stats.plannedPercent,
    avgBlockExecution,
    unplannedMins,
    topCategory,
    biggestTimeSink,
    mostProductiveHour,
    distractionCost: unplannedMins,
    longestFocusRun,
    planAdherence,
    productivePlannedMins,
  };
}

import type { DailySummary } from '../domain/types';
import { applyRules } from './rules';

export function generateVerdict(
  data: NightData,
  summaries: DailySummary[] = []
): VerdictResult {
  const rules = applyRules(data, summaries);

  const primary = rules[0];
  const secondary = rules[1];
  const third = rules[2];
  const positive = rules[rules.length - 1];

  const plannedLine = primary
    ? `${primary.title}: ${primary.evidence}`
    : '';

  const timeSinkLine = secondary
    ? `${secondary.title}: ${secondary.evidence}`
    : '';

  const productiveHourLine = positive ? positive.action : '';

  const distractionLine = third
    ? `${third.title}: ${third.evidence}`
    : data.distractionCost === 0
    ? 'Zero distraction cost — clean day.'
    : `Distraction cost: ${data.distractionCost} mins.`;

  return { plannedLine, timeSinkLine, productiveHourLine, distractionLine };
}