import { describe, it, expect } from 'vitest';
import { validatePlan, validateRealityEntry } from '../../src/domain/validation';
import {
  SAMPLE_PLAN,
  SAMPLE_REALITY,
  REFERENCE_MS,
  MIN_MS,
} from '../fixtures/sampleDay';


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
    const bad = [{ ...SAMPLE_PLAN[0], label: undefined }];
    expect(validatePlan(bad)).toBe(false);
  });

  it('rejects an item with durationMins: 0', () => {
    const bad = [{ ...SAMPLE_PLAN[0], durationMins: 0 }];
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

  it('rejects an entry missing category', () => {
    const { category: _omit, ...rest } = SAMPLE_REALITY[0];
    expect(validateRealityEntry(rest)).toBe(false);
  });

  it('rejects endTimestamp less than startTimestamp', () => {
    const bad = {
      ...SAMPLE_REALITY[0],
      startTimestamp: REFERENCE_MS + 100 * MIN_MS,
      endTimestamp: REFERENCE_MS + 50 * MIN_MS,
    };
    expect(validateRealityEntry(bad)).toBe(false);
  });

  it('rejects endTimestamp equal to startTimestamp', () => {
    const bad = {
      ...SAMPLE_REALITY[0],
      startTimestamp: REFERENCE_MS + 100 * MIN_MS,
      endTimestamp: REFERENCE_MS + 100 * MIN_MS,
    };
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