import { describe, it, expect, beforeEach } from 'vitest';
import { renderAdmin } from '../../src/views/admin';
import { renderWeek } from '../../src/views/week';
import type { AppState, PlanBlock, RealityEntry, Template } from '../../src/domain/types';

const PAYLOADS = [
  '<script>alert(1)</script>',
  '<img src=x onerror=alert(1)>',
  'javascript:alert(1)',
  '" onmouseover="alert(1)',
];

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    plan: [],
    reality: [],
    completions: [],
    templates: [],
    days: [],
    summaries: [],
    settings: { timeFormat: '12h', dayStartHour: 8, theme: 'system' },
    meta: { version: 3, createdAt: 0, lastMigratedAt: 0 },
    currentView: 'admin',
    activeTimer: null,
    activeExperiment: null,
    experiments: [],
    selectedDateKey: '2025-01-15',
    editOverride: true,
    ...overrides,
  };
}

function realityWith(payload: string): RealityEntry {
  return {
    id: 'r-x',
    dateKey: '2025-01-15',
    startTimestamp: Date.UTC(2025, 0, 15, 9, 0),
    endTimestamp: Date.UTC(2025, 0, 15, 10, 0),
    description: payload,
    planned: false,
    category: 'other',
    source: 'manual',
  };
}

function planWith(payload: string): PlanBlock {
  return {
    id: 'p-x',
    dateKey: '2025-01-15',
    startTimestamp: Date.UTC(2025, 0, 15, 11, 0),
    durationMins: 30,
    label: payload,
    category: 'other',
    priority: 'should-do',
    mustDo: false,
  };
}

function assertInert(root: HTMLElement, payload: string): void {
  // Payload substring exists as literal text inside the rendered container.
  expect(root.textContent ?? '').toContain(payload);

  // Zero script elements.
  expect(root.querySelectorAll('script').length).toBe(0);

  // No element carries an on* attribute.
  const all = Array.from(root.querySelectorAll('*'));
  for (const el of all) {
    for (const attr of Array.from(el.attributes)) {
      expect(attr.name.startsWith('on')).toBe(false);
    }
  }

  // No attribute value contains angle brackets.
  for (const el of all) {
    for (const attr of Array.from(el.attributes)) {
      expect(attr.value.includes('<')).toBe(false);
      expect(attr.value.includes('>')).toBe(false);
    }
  }
}

describe('render safety — user text is inert', () => {
  let root: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '';
    root = document.createElement('div');
    document.body.appendChild(root);
  });

  for (const payload of PAYLOADS) {
    it(`Admin: renders reality description payload inert: ${payload.slice(0, 24)}`, () => {
      const state = makeState({ reality: [realityWith(payload)] });
      renderAdmin(state, root);
      assertInert(root, payload);
    });

    it(`Admin: renders plan label payload inert: ${payload.slice(0, 24)}`, () => {
      const state = makeState({ plan: [planWith(payload)] });
      renderAdmin(state, root);
      assertInert(root, payload);
    });
  }

  it('Admin: template names from DEFAULT_TEMPLATES render inert', () => {
    const state = makeState();
    renderAdmin(state, root);
    // Template buttons are rendered from DEFAULT_TEMPLATES names; assert no
    // script/on* attributes leaked and all buttons carry plain text.
    const buttons = root.querySelectorAll('button');
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of Array.from(buttons)) {
      for (const attr of Array.from(b.attributes)) {
        expect(attr.name.startsWith('on')).toBe(false);
      }
    }
    expect(root.querySelectorAll('script').length).toBe(0);
  });

  it('Week: template names in the template list render inert', () => {
    const evil: Template = {
      id: 't-evil',
      name: '<img src=x onerror=alert(1)>',
      blocks: [],
    } as unknown as Template;

    const state = makeState({
      templates: [evil],
      currentView: 'week',
      selectedDateKey: '2025-01-15',
    });
    renderWeek(state, root);

    // The template list may be hidden until toggled, but the button exists in
    // the DOM with the payload as its textContent.
    expect(root.textContent ?? '').toContain(evil.name);
    expect(root.querySelectorAll('script').length).toBe(0);

    const all = Array.from(root.querySelectorAll('*'));
    for (const el of all) {
      for (const attr of Array.from(el.attributes)) {
        expect(attr.name.startsWith('on')).toBe(false);
        expect(attr.value.includes('<')).toBe(false);
        expect(attr.value.includes('>')).toBe(false);
      }
    }
  });
});