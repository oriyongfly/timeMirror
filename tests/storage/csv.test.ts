import { describe, it, expect } from 'vitest';
import {
  escapeCsvField,
  realityToCsv,
  planToCsv,
} from '../../src/storage/csv';
import type { PlanBlock, RealityEntry } from '../../src/domain/types';

const REALITY: RealityEntry[] = [
  {
    id: 'r1',
    dateKey: '2025-01-10',
    startTimestamp: Date.UTC(2025, 0, 10, 9, 0),
    endTimestamp: Date.UTC(2025, 0, 10, 10, 30),
    description: 'Plain entry',
    planned: true,
    category: 'deep-work',
    source: 'timer',
  },
  {
    id: 'r2',
    dateKey: '2025-01-12',
    startTimestamp: Date.UTC(2025, 0, 12, 8, 0),
    endTimestamp: Date.UTC(2025, 0, 12, 8, 15),
    description: 'Comma, "quoted", and\nnewline',
    planned: false,
    category: 'emails',
    source: 'manual',
  },
];

const PLAN: PlanBlock[] = [
  {
    id: 'p1',
    dateKey: '2025-01-10',
    startTimestamp: Date.UTC(2025, 0, 10, 9, 0),
    durationMins: 60,
    label: 'Deep Work, block',
    category: 'deep-work',
    priority: 'must-do',
    mustDo: true,
  },
  {
    id: 'p2',
    dateKey: '2025-01-14',
    startTimestamp: Date.UTC(2025, 0, 14, 15, 0),
    durationMins: 30,
    label: 'Admin',
    category: 'admin',
    priority: 'should-do',
    mustDo: false,
  },
];

describe('escapeCsvField', () => {
  it('leaves plain fields untouched', () => {
    expect(escapeCsvField('plain')).toBe('plain');
  });

  it('wraps fields containing a comma', () => {
    expect(escapeCsvField('a,b')).toBe('"a,b"');
  });

  it('doubles embedded quotes', () => {
    expect(escapeCsvField('say "hi"')).toBe('"say ""hi"""');
  });

  it('wraps fields containing a newline', () => {
    expect(escapeCsvField('line1\nline2')).toBe('"line1\nline2"');
  });

  it('a description consisting solely of a quote is doubled', () => {
    expect(escapeCsvField('"')).toBe('""""');
  });
});

describe('realityToCsv', () => {
  it('emits the exact header row', () => {
    const csv = realityToCsv(REALITY);
    expect(csv.split('\n')[0]).toBe(
      'date,start,end,minutes,planned,category,description,source'
    );
  });

  it('orders rows by start timestamp ascending', () => {
    const shuffled = [REALITY[1], REALITY[0]];
    const csv = realityToCsv(shuffled);
    const lines = csv.trim().split('\n');
    expect(lines[1]).toContain('2025-01-10');
    expect(lines[2]).toContain('2025-01-12');
  });

  it('escapes commas, embedded quotes, and newlines', () => {
    const csv = realityToCsv(REALITY);
    expect(csv).toContain('"Comma, ""quoted"", and\nnewline"');
  });

  it('header-only output for empty input', () => {
    const csv = realityToCsv([]);
    expect(csv).toBe(
      'date,start,end,minutes,planned,category,description,source\n'
    );
  });

  it('duration column equals computed minutes', () => {
    const csv = realityToCsv(REALITY);
    const firstRow = csv.trim().split('\n')[1].split(',');
    // minutes is column index 3
    expect(firstRow[3]).toBe('90');
  });

  it('ends with a trailing newline', () => {
    expect(realityToCsv(REALITY).endsWith('\n')).toBe(true);
  });
});

describe('planToCsv', () => {
  it('emits the exact header row', () => {
    const csv = planToCsv(PLAN);
    expect(csv.split('\n')[0]).toBe(
      'date,start,minutes,category,label,priority,mustDo'
    );
  });

  it('orders rows by start timestamp ascending', () => {
    const shuffled = [PLAN[1], PLAN[0]];
    const csv = planToCsv(shuffled);
    const lines = csv.trim().split('\n');
    expect(lines[1]).toContain('2025-01-10');
    expect(lines[2]).toContain('2025-01-14');
  });

  it('escapes a comma-containing label', () => {
    const csv = planToCsv(PLAN);
    expect(csv).toContain('"Deep Work, block"');
  });

  it('header-only output for empty input', () => {
    const csv = planToCsv([]);
    expect(csv).toBe(
      'date,start,minutes,category,label,priority,mustDo\n'
    );
  });

  it('ends with a trailing newline', () => {
    expect(planToCsv(PLAN).endsWith('\n')).toBe(true);
  });
});