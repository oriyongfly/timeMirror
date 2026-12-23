// tests/domain/categories.test.ts
import { describe, it, expect } from 'vitest';
import {
  VALID_CATEGORIES,
  normalizeCategory,
  isValidCategory,
} from '../../src/domain/categories';

describe('normalizeCategory', () => {
  it('returns already-normalized input unchanged', () => {
    expect(normalizeCategory('deep-work')).toBe('deep-work');
    expect(normalizeCategory('exercise')).toBe('exercise');
  });

  it('lowercases uppercase input', () => {
    expect(normalizeCategory('EXERCISE')).toBe('exercise');
    expect(normalizeCategory('Deep-Work')).toBe('deep-work');
  });

  it('replaces spaces with hyphens', () => {
    expect(normalizeCategory('deep work')).toBe('deep-work');
    expect(normalizeCategory('bad habits')).toBe('bad-habits');
  });

  it('normalizes mixed case with spaces', () => {
    expect(normalizeCategory('Deep Work')).toBe('deep-work');
    expect(normalizeCategory('  Deep   Work  ')).toBe('deep-work');
  });

  it('collapses multiple spaces into a single hyphen', () => {
    expect(normalizeCategory('a   b    c')).toBe('a-b-c');
  });

  it('trims leading and trailing hyphens after normalization', () => {
    expect(normalizeCategory('  -deep-work-  ')).toBe('deep-work');
    expect(normalizeCategory('--foo--')).toBe('foo');
  });

  it('returns an empty string for empty input', () => {
    expect(normalizeCategory('')).toBe('');
    expect(normalizeCategory('   ')).toBe('');
  });
});

describe('isValidCategory', () => {
  it('accepts all 13 valid categories', () => {
    for (const cat of VALID_CATEGORIES) {
      expect(isValidCategory(cat)).toBe(true);
    }
  });

  it('accepts valid categories that need normalization', () => {
    expect(isValidCategory('Deep Work')).toBe(true);
    expect(isValidCategory('  DEEP-WORK  ')).toBe(true);
  });

  it('rejects invalid categories', () => {
    expect(isValidCategory('foo')).toBe(false);
    expect(isValidCategory('bad-habits')).toBe(false);
    expect(isValidCategory('')).toBe(false);
  });

  it('rejects normalized-but-invalid categories', () => {
    expect(isValidCategory('not-a-category')).toBe(false);
  });

  it('exposes exactly 13 valid categories', () => {
    expect(VALID_CATEGORIES).toHaveLength(13);
  });
});