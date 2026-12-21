// src/analytics/rules.ts
import type { NightData } from './verdict';
import type { DailySummary } from '../domain/types';

export interface RuleResult {
  ruleId: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  evidence: string;
  action: string;
}

/**
 * Apply the review rules to a day's NightData and recent summaries.
 * Returns non-null rule results sorted by severity (high first), capped at
 * 3 rules plus always one positive finding.
 *
 * `_summaries` is reserved for future rules that need multi-day context.
 */
export function applyRules(
  nightData: NightData,
  _summaries: DailySummary[]
): RuleResult[] {
  const results: RuleResult[] = [];

  const fired = [
    lowPlanFidelity(nightData),
    highDistractionCost(nightData),
    overloadedPlan(nightData),
    planAdherenceLow(nightData),
  ].filter((r): r is RuleResult => r !== null);

  const positive = strongFocusRun(nightData);

  fired.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
  results.push(...fired.slice(0, 3));
  results.push(positive);

  return results;
}

function severityRank(s: 'high' | 'medium' | 'low'): number {
  return s === 'high' ? 3 : s === 'medium' ? 2 : 1;
}

/* ------------------------------------------------------------------ */
/* Rule 1: low-plan-fidelity                                           */
/* ------------------------------------------------------------------ */

export function lowPlanFidelity(data: NightData): RuleResult | null {
  if (data.totalRealityMins <= 0) return null;
  if (data.plannedPercent >= 50) return null;
  return {
    ruleId: 'low-plan-fidelity',
    severity: 'high',
    title: 'Most of your time was unplanned',
    evidence: `Only ${data.plannedPercent.toFixed(0)}% of your logged time was planned.`,
    action:
      'Review your plan tomorrow — reduce the number of blocks or allow more buffer.',
  };
}

/* ------------------------------------------------------------------ */
/* Rule 2: high-distraction-cost                                       */
/* ------------------------------------------------------------------ */

export function highDistractionCost(data: NightData): RuleResult | null {
  if (data.distractionCost <= 60) return null;
  return {
    ruleId: 'high-distraction-cost',
    severity: 'high',
    title: 'High distraction cost',
    evidence: `${data.distractionCost.toFixed(0)} mins lost to unplanned interruptions.`,
    action:
      'Identify your top distraction trigger and block a 90-min focus window tomorrow morning.',
  };
}

/* ------------------------------------------------------------------ */
/* Rule 3: strong-focus-run (positive finding — always fires)          */
/* ------------------------------------------------------------------ */

export function strongFocusRun(data: NightData): RuleResult {
  const focusRun = data.longestFocusRun ?? 0;

  if (focusRun > 90) {
    return {
      ruleId: 'strong-focus-run',
      severity: 'low',
      title: 'Strong focus run',
      evidence: `Your longest focus run was ${focusRun} mins.`,
      action: 'Protect this time slot tomorrow.',
    };
  }

  if (data.totalRealityMins > 0) {
    return {
      ruleId: 'strong-focus-run',
      severity: 'low',
      title: 'You showed up today',
      evidence: `You logged ${data.totalRealityMins.toFixed(0)} mins of activity.`,
      action: 'Keep the habit going — log again tomorrow.',
    };
  }

  return {
    ruleId: 'strong-focus-run',
    severity: 'low',
    title: 'You logged data today',
    evidence: 'You logged data today.',
    action: 'Keep the habit going.',
  };
}

/* ------------------------------------------------------------------ */
/* Rule 4: overloaded-plan                                             */
/* ------------------------------------------------------------------ */

export function overloadedPlan(data: NightData): RuleResult | null {
  if (data.totalRealityMins <= 0) return null;
  if (data.totalPlannedMins <= 480) return null;
  return {
    ruleId: 'overloaded-plan',
    severity: 'medium',
    title: 'Your plan was overloaded',
    evidence: `You planned ${data.totalPlannedMins} mins for an 8-hour day.`,
    action: 'Remove the lowest-priority block to create buffer.',
  };
}

/* ------------------------------------------------------------------ */
/* Rule 5: plan-adherence-low                                          */
/* ------------------------------------------------------------------ */

export function planAdherenceLow(data: NightData): RuleResult | null {
  if (data.totalRealityMins <= 0) return null;

  const adherence =
    (data as NightData & { planAdherence?: number }).planAdherence ??
    data.plannedPercent;

  if (adherence >= 50) return null;
  return {
    ruleId: 'plan-adherence-low',
    severity: 'medium',
    title: 'You drifted from your plan',
    evidence: `Only ${adherence.toFixed(0)}% of blocks started within 15 minutes of their scheduled time.`,
    action: 'Pick one block tomorrow and commit to starting it on time.',
  };
}