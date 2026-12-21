import { describe, it, expect } from 'vitest';
import { generateVerdict, buildNightData } from '../../src/analytics/verdict';
import { SAMPLE_PLAN, SAMPLE_REALITY } from '../fixtures/sampleDay';

describe('buildNightData', () => {
  it('computes correct night data for the sample day', () => {
    const night = buildNightData(SAMPLE_PLAN, SAMPLE_REALITY);

    // Planned = 30 + 120 + 30 + 60 + 60 = 300.
    expect(night.totalPlannedMins).toBe(300);

    // Reality = 30 + 105 + 15 + 30 + 20 + 40 + 45 + 15 = 300.
    expect(night.totalRealityMins).toBe(300);

    // Planned-executed / total-reality = 210 / 300 = 70%.
    expect(night.plannedPercent).toBe(70);

    // Unplanned = notifications(15) + social(20) + lunch(40) + notifications(15) = 90.
    expect(night.unplannedMins).toBe(90);

    // Top category by totalMins: deep-work (105).
    expect(night.topCategory).toBe('deep-work');

    // Biggest time sink by unplannedMins: v3 has no `type: 'break'`, so breaks
    // are ordinary unplanned entries and compete. lunch (40) > notifications (30).
    expect(night.biggestTimeSink).toBe('lunch');

    // Most productive hour: a real label, not the N/A sentinel.
    expect(night.mostProductiveHour).not.toBe('N/A');
    expect(typeof night.mostProductiveHour).toBe('string');
    expect(night.mostProductiveHour.length).toBeGreaterThan(0);

    // Distraction cost == total unplanned minutes.
    expect(night.distractionCost).toBe(90);
  });

  it('returns zero values and N/A sentinels for an empty day', () => {
    const night = buildNightData([], []);
    expect(night.totalPlannedMins).toBe(0);
    expect(night.totalRealityMins).toBe(0);
    expect(night.plannedPercent).toBe(0);
    expect(night.unplannedMins).toBe(0);
    expect(night.topCategory).toBe('N/A');
    expect(night.biggestTimeSink).toBe('N/A');
    expect(night.mostProductiveHour).toBe('N/A');
    expect(night.distractionCost).toBe(0);
  });
});

describe('generateVerdict', () => {
  it('produces all four non-empty verdict lines for the sample day', () => {
    const night = buildNightData(SAMPLE_PLAN, SAMPLE_REALITY);
    const verdict = generateVerdict(night);

    expect(typeof verdict.plannedLine).toBe('string');
    expect(typeof verdict.timeSinkLine).toBe('string');
    expect(typeof verdict.productiveHourLine).toBe('string');
    expect(typeof verdict.distractionLine).toBe('string');

    expect(verdict.plannedLine.length).toBeGreaterThan(0);
    expect(verdict.timeSinkLine.length).toBeGreaterThan(0);
    expect(verdict.productiveHourLine.length).toBeGreaterThan(0);
    expect(verdict.distractionLine.length).toBeGreaterThan(0);
  });

  it('populates the lines from the rule results', () => {
    const night = buildNightData(SAMPLE_PLAN, SAMPLE_REALITY);
    const verdict = generateVerdict(night);

    expect(verdict.plannedLine.length).toBeGreaterThan(0);
    expect(verdict.productiveHourLine.length).toBeGreaterThan(0);
    // timeSinkLine and distractionLine may be empty when fewer than three
    // rules fire, but they must still be strings.
    expect(typeof verdict.timeSinkLine).toBe('string');
    expect(typeof verdict.distractionLine).toBe('string');
  });

  it('returns a non-empty plannedLine for the empty day (positive finding)', () => {
    const night = buildNightData([], []);
    const verdict = generateVerdict(night);
    expect(typeof verdict.plannedLine).toBe('string');
    expect(verdict.plannedLine.length).toBeGreaterThan(0);
  });
});