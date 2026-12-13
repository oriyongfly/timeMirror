import { describe, it, expect } from 'vitest';
import { validatePlan, validateRealityEntry } from '../../src/domain/validation';
import { SAMPLE_PLAN, SAMPLE_REALITY } from '../fixtures/sampleDay';

describe('validatePlan', () => {
  it('accepts a valid plan array', () => {
    expect(validatePlan(SAMPLE_PLAN)).toBe(true);
  });

  it('accepts an empty array (empty plan is valid)', () => {
    expect(validatePlan([])).toBe(true);
  });

  it('rejects non-array input', () => {
    expect(validatePlan(null)).toBe(false);
    expect(validatePlan(undefined)).toBe(false);
    expect(validatePlan('not an array')).toBe(false);
    expect(validatePlan({})).toBe(false);
  });

  it('rejects an item with a missing label', () => {
    const bad = [{ time: '8:00 AM', durationMins: 30, startMins: 0 }];
    expect(validatePlan(bad)).toBe(false);
  });

  it('rejects an item with durationMins: 0', () => {
    const bad = [{ time: '8:00 AM', label: 'X', durationMins: 0, startMins: 0 }];
    expect(validatePlan(bad)).toBe(false);
  });

  it('permissive on extra fields', () => {
    const withExtras = [{ ...SAMPLE_PLAN[0], futureField: 'whatever', score: 42 }];
    expect(validatePlan(withExtras)).toBe(true);
  });
});

describe('validateRealityEntry', () => {
  it('accepts a valid entry from the fixture', () => {
    expect(validateRealityEntry(SAMPLE_REALITY[0])).toBe(true);
  });

  it('rejects null', () => {
    expect(validateRealityEntry(null)).toBe(false);
  });

  it('rejects an entry missing subcat', () => {
    const { subcat: _omit, ...rest } = SAMPLE_REALITY[0];
    expect(validateRealityEntry(rest)).toBe(false);
  });

  it('rejects endMins less than startMins', () => {
    const bad = { ...SAMPLE_REALITY[0], startMins: 100, endMins: 50 };
    expect(validateRealityEntry(bad)).toBe(false);
  });

  it('rejects endMins equal to startMins', () => {
    const bad = { ...SAMPLE_REALITY[0], startMins: 100, endMins: 100 };
    expect(validateRealityEntry(bad)).toBe(false);
  });

  it('rejects durationMins: 0', () => {
    const bad = { ...SAMPLE_REALITY[0], durationMins: 0 };
    expect(validateRealityEntry(bad)).toBe(false);
  });

  it('rejects planned as a string instead of boolean', () => {
    const bad = { ...SAMPLE_REALITY[0], planned: 'true' };
    expect(validateRealityEntry(bad)).toBe(false);
  });

  it('permissive on extra fields', () => {
    const withExtras = { ...SAMPLE_REALITY[0], futureField: 'whatever' };
    expect(validateRealityEntry(withExtras)).toBe(true);
  });
});