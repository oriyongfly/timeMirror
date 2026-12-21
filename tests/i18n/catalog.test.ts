import { describe, it, expect } from 'vitest';
import { t } from '../../src/i18n';
import { en } from '../../src/i18n/en';

/**
 * Source text is pulled through Vite's raw-module glob so the test needs no
 * Node filesystem APIs or @types/node. The storage adapter is included in the
 * reference scan because it consumes the banner.* and toast.* catalog keys.
 */
function rawViewModules(): Array<{ file: string; text: string }> {
  const modules = import.meta.glob('/src/views/**/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  return Object.entries(modules).map(([file, text]) => ({ file, text }));
}

function rawChartModules(): Array<{ file: string; text: string }> {
  const modules = import.meta.glob('/src/charts/**/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  return Object.entries(modules).map(([file, text]) => ({ file, text }));
}

function rawUiModules(): Array<{ file: string; text: string }> {
  const modules = import.meta.glob('/src/ui/**/*.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  return Object.entries(modules).map(([file, text]) => ({ file, text }));
}

function rawStorageAdapter(): Array<{ file: string; text: string }> {
  const modules = import.meta.glob('/src/storage/localStorage.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  return Object.entries(modules).map(([file, text]) => ({ file, text }));
}

function rawMainTs(): Array<{ file: string; text: string }> {
  const modules = import.meta.glob('/src/main.ts', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  return Object.entries(modules).map(([file, text]) => ({ file, text }));
}

const VIEW_MODULES = rawViewModules();
const SCAN_MODULES = [
  ...VIEW_MODULES,
  ...rawChartModules(),
  ...rawUiModules(),
  ...rawStorageAdapter(),
  ...rawMainTs(),
];

const SCAN_TEXT = SCAN_MODULES.map((m) => m.text).join('\n');

// Legitimate non-UI literals the prose scan must not flag. Each allowance is
// named with the reason it is not user-facing prose.
const PROSE_SCAN_ALLOWLIST: string[] = [
  // Template literal fragment in capture.ts elapsed-timer formatter.
  ')}:${String(target % 60).padStart(2, ',
  // Code comparison string in week.ts search filter.
  ' && category !== ',
];

describe('i18n interpolation', () => {
  it('fills {placeholders} from params', () => {
    const out = t('week.heading', { from: '2025-01-01', to: '2025-01-07' });
    expect(out).toBe('Week: 2025-01-01 to 2025-01-07');
  });

  it('renders unknown placeholders literally', () => {
    const out = t('week.heading', { from: 'X' });
    expect(out).toContain('{to}');
  });

  it('never throws on missing params', () => {
    expect(() => t('week.heading')).not.toThrow();
    expect(() => t('week.heading', {})).not.toThrow();
  });
});

describe('i18n completeness', () => {
  it('every catalog key is referenced somewhere in views/charts/ui/storage', () => {
    const missing: string[] = [];
    for (const key of Object.keys(en)) {
      const needle = `t('${key}'`;
      if (!SCAN_TEXT.includes(needle)) missing.push(key);
    }
    expect(
      missing,
      `Unreferenced catalog keys: ${missing.join(', ')}`
    ).toEqual([]);
  });

  it('no prose-shaped literal in view modules lacks a catalog call site', () => {
    // Sentence-like: a quoted literal containing at least three
    // whitespace-separated words, on a line that does not route through t(.
    const offenders: Array<{ file: string; literal: string }> = [];
    const proseRe = /(['"])((?:(?!\1).){3,}?)\1/g;

    for (const module of VIEW_MODULES) {
      const lines = module.text.split('\n');
      lines.forEach((line: string, idx: number) => {
        if (/\bt\(\s*['"]/.test(line)) return;

        let m: RegExpExecArray | null;
        while ((m = proseRe.exec(line)) !== null) {
          const literal = m[2];
          const wordCount = literal.trim().split(/\s+/).length;
          if (wordCount < 3) continue;

          // Exclude obvious non-prose shapes: identifiers, paths, data-role.
          if (/^[a-z0-9-]+$/i.test(literal)) continue;
          if (literal.startsWith('data-')) continue;
          if (literal.includes('/') && !literal.includes(' ')) continue;
          if (PROSE_SCAN_ALLOWLIST.includes(literal)) continue;

          offenders.push({ file: `${module.file}:${idx + 1}`, literal });
        }
        proseRe.lastIndex = 0;
      });
    }

    expect(
      offenders,
      'Prose-shaped literals not routed through t():\n' +
        offenders
          .map((o) => `  ${o.file}: ${JSON.stringify(o.literal)}`)
          .join('\n')
    ).toEqual([]);
  });
});
