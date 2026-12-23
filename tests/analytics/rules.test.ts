import { describe, it, expect } from 'vitest';
import {
  applyRules,
  lowPlanFidelity,
  highDistractionCost,
  strongFocusRun,
  overloadedPlan,
  planAdherenceLow,
} from '../../src/analytics/rules';
import type { NightData } from '../../src/analytics/verdict';

function makeNightData(overrides: Partial<NightData> = {}): NightData {
  return {
    totalPlannedMins: 300,
    productivePlannedMins: 300,
    totalRealityMins: 300,
    plannedPercent: 80,
    avgBlockExecution: 75,
    unplannedMins: 30,
    topCategory: 'deep-work',
    biggestTimeSink: 'notifications',
    mostProductiveHour: '9:00 AM',
    distractionCost: 30,
    longestFocusRun: 120,
    planAdherence: 80,
    ...overrides,
  };
}
/* ------------------------------------------------------------------ */
/* lowPlanFidelity                                                     */
/* ------------------------------------------------------------------ */

describe('lowPlanFidelity', () => {
  it('fires when plannedPercent < 50', () => {
    const result = lowPlanFidelity(makeNightData({ plannedPercent: 40 }));
    expect(result).not.toBeNull();
    expect(result!.ruleId).toBe('low-plan-fidelity');
    expect(result!.severity).toBe('high');
    expect(result!.evidence).toContain('40%');
  });

  it('does not fire when plannedPercent >= 50', () => {
    expect(lowPlanFidelity(makeNightData({ plannedPercent: 50 }))).toBeNull();
    expect(lowPlanFidelity(makeNightData({ plannedPercent: 80 }))).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* highDistractionCost                                                 */
/* ------------------------------------------------------------------ */

describe('highDistractionCost', () => {
  it('fires when distractionCost > 60', () => {
    const result = highDistractionCost(makeNightData({ distractionCost: 90 }));
    expect(result).not.toBeNull();
    expect(result!.ruleId).toBe('high-distraction-cost');
    expect(result!.severity).toBe('high');
    expect(result!.evidence).toContain('90');
  });

  it('does not fire when distractionCost <= 60', () => {
    expect(highDistractionCost(makeNightData({ distractionCost: 60 }))).toBeNull();
    expect(highDistractionCost(makeNightData({ distractionCost: 30 }))).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* strongFocusRun (positive finding — always fires)                    */
/* ------------------------------------------------------------------ */

describe('strongFocusRun', () => {
  it('always returns a positive finding', () => {
    expect(strongFocusRun(makeNightData({ longestFocusRun: 120 }))).not.toBeNull();
    expect(strongFocusRun(makeNightData({ longestFocusRun: 30 }))).not.toBeNull();
    expect(strongFocusRun(makeNightData({ longestFocusRun: 0, totalRealityMins: 0 }))).not.toBeNull();
  });

  it('reports the focus run when longestFocusRun > 90', () => {
    const result = strongFocusRun(makeNightData({ longestFocusRun: 120 }));
    expect(result.evidence).toContain('120');
    expect(result.action).toContain('Protect');
  });
});

/* ------------------------------------------------------------------ */
/* overloadedPlan                                                      */
/* ------------------------------------------------------------------ */

describe('overloadedPlan', () => {
  it('fires when productivePlannedMins > 480', () => {
    const result = overloadedPlan(
      makeNightData({ productivePlannedMins: 600 })
    );
    expect(result).not.toBeNull();
    expect(result!.ruleId).toBe('overloaded-plan');
    expect(result!.severity).toBe('medium');
    expect(result!.evidence).toContain('600');
  });

  it('does not fire when productivePlannedMins <= 480', () => {
    expect(
      overloadedPlan(makeNightData({ productivePlannedMins: 480 }))
    ).toBeNull();
    expect(
      overloadedPlan(makeNightData({ productivePlannedMins: 300 }))
    ).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* planAdherenceLow                                                    */
/* ------------------------------------------------------------------ */

describe('planAdherenceLow', () => {
  it('fires when planAdherence < 50', () => {
    const result = planAdherenceLow(makeNightData({ planAdherence: 30 }));
    expect(result).not.toBeNull();
    expect(result!.ruleId).toBe('plan-adherence-low');
    expect(result!.severity).toBe('medium');
    expect(result!.evidence).toContain('30%');
  });

  it('does not fire when planAdherence >= 50', () => {
    expect(planAdherenceLow(makeNightData({ planAdherence: 50 }))).toBeNull();
    expect(planAdherenceLow(makeNightData({ planAdherence: 90 }))).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* applyRules                                                          */
/* ------------------------------------------------------------------ */

describe('applyRules', () => {
  it('returns at most 3 rule results plus always one positive finding', () => {
    const data = makeNightData({
      plannedPercent: 30,
      distractionCost: 90,
      totalPlannedMins: 600,
      planAdherence: 20,
      longestFocusRun: 60,
    });

    const results = applyRules(data, []);

    // 3 fired (capped) + 1 positive = 4
    expect(results.length).toBeLessThanOrEqual(4);
    expect(results.length).toBeGreaterThanOrEqual(1);

    // The last result is the positive finding (severity low, strong-focus-run).
    const last = results[results.length - 1];
    expect(last.ruleId).toBe('strong-focus-run');
    expect(last.severity).toBe('low');
  });

  it('sorts fired rules by severity (high first)', () => {
    const data = makeNightData({
      plannedPercent: 30,      // high
      distractionCost: 90,     // high
      totalPlannedMins: 600,   // medium
      planAdherence: 20,       // medium
      longestFocusRun: 120,    // positive (low)
    });

    const results = applyRules(data, []);
    const severities = results.map((r) => r.severity);

    // High results come before medium results, and low is last.
    const highIndex = severities.indexOf('high');
    const mediumIndex = severities.indexOf('medium');
    const lowIndex = severities.indexOf('low');
    if (highIndex !== -1 && mediumIndex !== -1) {
      expect(highIndex).toBeLessThan(mediumIndex);
    }
    if (lowIndex !== -1) {
      expect(severities[severities.length - 1]).toBe('low');
    }
  });

  it('returns only the positive finding for all-zero NightData', () => {
    const zero = makeNightData({
      totalPlannedMins: 0,
      totalRealityMins: 0,
      plannedPercent: 0,
      avgBlockExecution: 0,
      unplannedMins: 0,
      topCategory: 'N/A',
      biggestTimeSink: 'N/A',
      mostProductiveHour: 'N/A',
      distractionCost: 0,
      longestFocusRun: 0,
      planAdherence: 0,
    });

    const results = applyRules(zero, []);
    expect(results.length).toBe(1);
    expect(results[0].ruleId).toBe('strong-focus-run');
    expect(results[0].severity).toBe('low');
  });

  it('returns empty-array-tolerant results when summaries are missing', () => {
    const data = makeNightData({ plannedPercent: 80 });
    expect(() => applyRules(data, [])).not.toThrow();
  });
});