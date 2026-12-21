// src/views/week.ts
import type { AppState, Experiment, ExperimentMetric, Template } from '../domain/types';
import type { AppAction } from '../state/store';
import {
  buildWeekSummary,
  weekFidelity,
  type WeekSummary,
} from '../analytics/week';
import { searchAll, type SearchFilters } from '../analytics/search';
import { drawExecutionBars } from '../charts/executionBars';
import { drawWeeklyHeatmap } from '../charts/weeklyHeatmap';
import { drawTrendLine } from '../charts/trendLine';
import { DEFAULT_TEMPLATES } from '../domain/defaultTemplates';
import { todayKey } from '../domain/dates';
import { VALID_CATEGORIES } from '../domain/categories';
import { showToast } from '../ui/toast';
import { buildMonthGrid } from '../analytics/month';
import { drawMonthCalendar } from '../charts/monthCalendar';
import { t } from '../i18n';

function weekdayName(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const [y, m, d] = parts;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
    weekday: 'long',
    timeZone: 'UTC',
  });
}

function groupRealityByDay(
  reality: AppState['reality']
): Record<string, AppState['reality']> {
  const byDay: Record<string, AppState['reality']> = {};
  for (const entry of reality) {
    if (!byDay[entry.dateKey]) byDay[entry.dateKey] = [];
    byDay[entry.dateKey].push(entry);
  }
  return byDay;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `exp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function renderWeek(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-week');
  if (!container) return;

  container.textContent = '';

  const endKey = state.selectedDateKey;
  const summary: WeekSummary = buildWeekSummary(
    state.summaries,
    endKey,
    groupRealityByDay(state.reality)
  );

  const oldestKey = summary.days[0]?.dateKey ?? endKey;

  // ----- Heading with date range -----
  const heading = document.createElement('h2');
  heading.className = 'week-heading';
  heading.textContent = t('week.heading', { from: oldestKey, to: endKey });
  container.appendChild(heading);

  // ----- Execution bars chart -----
  const barsContainer = document.createElement('div');
  barsContainer.className = 'chart-container';
  barsContainer.id = 'chart-execution-bars';
  container.appendChild(barsContainer);
  drawExecutionBars(barsContainer, summary.days);

  // ----- Totals row -----
  const totals = document.createElement('div');
  totals.className = 'week-totals';

  const plannedStat = document.createElement('p');
  plannedStat.className = 'week-total-planned';
  plannedStat.textContent = t('week.total.planned', {
    mins: summary.totalPlannedMins,
  });
  totals.appendChild(plannedStat);

  const realityStat = document.createElement('p');
  realityStat.className = 'week-total-reality';
  realityStat.textContent = t('week.total.tracked', {
    mins: summary.totalRealityMins,
  });
  totals.appendChild(realityStat);

  const fidelityStat = document.createElement('p');
  fidelityStat.className = 'week-total-fidelity';
  fidelityStat.textContent = t('week.total.fidelity', {
    pct: weekFidelity(summary).toFixed(0),
  });
  totals.appendChild(fidelityStat);

  container.appendChild(totals);

  // ----- Best / worst day block -----
  const bestWorst = document.createElement('div');
  bestWorst.className = 'week-best-worst';

  const bestLine = document.createElement('p');
  bestLine.className = 'week-best';
  if (summary.bestDay) {
    bestLine.textContent = t('week.best', {
      day: weekdayName(summary.bestDay.dateKey),
      pct: summary.bestDay.planFidelity.toFixed(0),
    });
  } else {
    bestLine.textContent = t('week.best.none');
  }
  bestWorst.appendChild(bestLine);

  const worstLine = document.createElement('p');
  worstLine.className = 'week-worst';
  if (summary.worstDay) {
    worstLine.textContent = t('week.worst', {
      day: weekdayName(summary.worstDay.dateKey),
      pct: summary.worstDay.planFidelity.toFixed(0),
    });
  } else {
    worstLine.textContent = t('week.worst.none');
  }
  bestWorst.appendChild(worstLine);

  container.appendChild(bestWorst);

  // ----- Patterns -----
  const patternsSection = document.createElement('section');
  patternsSection.className = 'week-patterns';

  const patternsHeading = document.createElement('h3');
  patternsHeading.textContent = t('week.patterns.heading');
  patternsSection.appendChild(patternsHeading);

  if (summary.topPatterns.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'snitch-empty';
    empty.textContent = t('week.patterns.empty');
    patternsSection.appendChild(empty);
  } else {
    for (const pattern of summary.topPatterns) {
      const card = document.createElement('div');
      card.className = 'snitch-card';

      const severity = document.createElement('span');
      severity.className = `snitch-severity snitch-severity-${pattern.severity}`;
      severity.textContent = pattern.severity;
      card.appendChild(severity);

      const transition = document.createElement('p');
      transition.className = 'snitch-transition';
      transition.textContent = t('week.patterns.transition', {
        from: pattern.transition.fromCategory,
        to: pattern.transition.toCategory,
      });
      card.appendChild(transition);

      const evidence = document.createElement('p');
      evidence.className = 'snitch-evidence';
      evidence.textContent = pattern.evidenceLine;
      card.appendChild(evidence);

      patternsSection.appendChild(card);
    }
  }

  container.appendChild(patternsSection);

  // ----- Weekly heatmap -----
  const heatmapContainer = document.createElement('div');
  heatmapContainer.className = 'chart-container';
  heatmapContainer.id = 'chart-weekly-heatmap';
  container.appendChild(heatmapContainer);
  drawWeeklyHeatmap(heatmapContainer, state.summaries);

  // ----- Trend line -----
  const trendContainer = document.createElement('div');
  trendContainer.className = 'chart-container';
  trendContainer.id = 'chart-trend-line';
  container.appendChild(trendContainer);
  drawTrendLine(trendContainer, state.summaries);

  // ----- Month calendar -----
  const monthContainer = document.createElement('div');
  monthContainer.className = 'chart-container';
  monthContainer.id = 'chart-month-calendar';
  container.appendChild(monthContainer);
  const monthGrid = buildMonthGrid(state.summaries, state.selectedDateKey);
  drawMonthCalendar(monthContainer, monthGrid);

  // ----- Weekly Review -----
  renderWeeklyReview(container, state, summary, oldestKey, endKey);

  // ----- History search -----
  renderHistorySearch(container);
}

/* ------------------------------------------------------------------ */
/* Weekly Review section                                               */
/* ------------------------------------------------------------------ */

function renderWeeklyReview(
  container: HTMLElement,
  state: AppState,
  summary: WeekSummary,
  oldestKey: string,
  endKey: string
): void {
  const section = document.createElement('section');
  section.className = 'week-review';

  const heading = document.createElement('h3');
  heading.textContent = t('week.review.heading');
  section.appendChild(heading);

  const today = todayKey();
  const weekIsPast = endKey < today;

  const startedInWindow = state.experiments.find(
    (e) => e.startedDateKey >= oldestKey && e.startedDateKey <= endKey
  );

  if (startedInWindow) {
    const title = document.createElement('p');
    title.className = 'week-review-title';
    title.textContent = startedInWindow.title;
    section.appendChild(title);

    const metric = document.createElement('p');
    metric.className = 'week-review-metric';
    metric.textContent = t('week.review.metric', {
      metric: metricLabel(startedInWindow.metric),
    });
    section.appendChild(metric);

    const elapsed = daysBetween(startedInWindow.startedDateKey, today);
    const progress = document.createElement('p');
    progress.className = 'week-review-progress';
    progress.textContent = t('week.review.progress', {
      elapsed: Math.min(elapsed, startedInWindow.targetDays),
      target: startedInWindow.targetDays,
    });
    section.appendChild(progress);

    container.appendChild(section);
    return;
  }

  const headline = document.createElement('p');
  headline.className = 'week-review-headline';
  headline.textContent = t('week.review.headline', {
    pct: weekFidelity(summary).toFixed(0),
    mins: summary.totalRealityMins,
  });
  section.appendChild(headline);

  const suggestedAction =
    summary.topPatterns.length > 0 ? actionForPattern(summary) : '';

  const intentInput = document.createElement('input');
  intentInput.type = 'text';
  intentInput.className = 'week-intent-input';
  intentInput.dataset.role = 'week-intent';
  intentInput.placeholder =
    summary.topPatterns.length > 0
      ? t('week.review.intentPlaceholderWithPattern')
      : t('week.review.intentPlaceholderNoPattern');
  intentInput.value = suggestedAction;
  intentInput.disabled = weekIsPast;
  section.appendChild(intentInput);

  const metricSelect = document.createElement('select');
  metricSelect.className = 'week-metric-select';
  metricSelect.dataset.role = 'week-metric';
  metricSelect.disabled = weekIsPast;
  const metricOptions: Array<{ value: ExperimentMetric; label: string }> = [
    { value: 'planFidelity', label: t('week.review.metric.planFidelity') },
    { value: 'distractionCost', label: t('week.review.metric.distractionCost') },
    { value: 'longestFocusRun', label: t('week.review.metric.longestFocusRun') },
  ];
  for (const opt of metricOptions) {
    const option = document.createElement('option');
    option.value = opt.value;
    option.textContent = opt.label;
    metricSelect.appendChild(option);
  }
  section.appendChild(metricSelect);

  const commitButton = document.createElement('button');
  commitButton.type = 'button';
  commitButton.className = 'week-commit-btn';
  commitButton.dataset.role = 'week-commit';
  commitButton.textContent = t('week.review.commit');
  commitButton.disabled = weekIsPast;
  section.appendChild(commitButton);

  const templateButton = document.createElement('button');
  templateButton.type = 'button';
  templateButton.className = 'week-template-btn';
  templateButton.dataset.role = 'week-template-toggle';
  templateButton.textContent = t('week.review.templateToggle');
  templateButton.disabled = weekIsPast;
  section.appendChild(templateButton);

  const templateList = document.createElement('div');
  templateList.className = 'week-template-list';
  templateList.dataset.role = 'week-template-list';
  templateList.hidden = true;

  const allTemplates: Template[] = [...DEFAULT_TEMPLATES, ...state.templates];
  for (const template of allTemplates) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'week-template-option';
    option.dataset.role = 'week-template-apply';
    option.dataset.templateId = template.id;
    option.textContent = template.name;
    option.disabled = weekIsPast;
    templateList.appendChild(option);
  }
  section.appendChild(templateList);

  if (weekIsPast) {
    const note = document.createElement('p');
    note.className = 'week-review-note';
    note.textContent = t('week.review.note');
    section.appendChild(note);
  }

  container.appendChild(section);
}

function actionForPattern(summary: WeekSummary): string {
  const pattern = summary.topPatterns[0];
  if (!pattern) return '';
  return t('week.review.suggestedAction', {
    from: pattern.transition.fromCategory,
    to: pattern.transition.toCategory,
  });
}

function metricLabel(metric: ExperimentMetric): string {
  if (metric === 'planFidelity') return t('week.review.metric.planFidelity');
  if (metric === 'distractionCost') return t('week.review.metric.distractionCost');
  return t('week.review.metric.longestFocusRun');
}

function daysBetween(fromKey: string, toKey: string): number {
  const from = Date.parse(fromKey);
  const to = Date.parse(toKey);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.floor((to - from) / 86_400_000));
}

/* ------------------------------------------------------------------ */
/* History search section                                              */
/* ------------------------------------------------------------------ */

const MAX_SEARCH_ROWS = 50;

function renderHistorySearch(container: HTMLElement): void {
  const section = document.createElement('section');
  section.className = 'week-search';
  section.dataset.role = 'week-search';

  const heading = document.createElement('h3');
  heading.textContent = t('week.search.heading');
  section.appendChild(heading);

  const textInput = document.createElement('input');
  textInput.type = 'text';
  textInput.className = 'week-search-text';
  textInput.dataset.role = 'week-search-text';
  textInput.placeholder = t('week.search.placeholder');
  section.appendChild(textInput);

  const categorySelect = document.createElement('select');
  categorySelect.className = 'week-search-category';
  categorySelect.dataset.role = 'week-search-category';
  const anyOption = document.createElement('option');
  anyOption.value = 'any';
  anyOption.textContent = t('week.search.anyCategory');
  categorySelect.appendChild(anyOption);
  for (const category of VALID_CATEGORIES) {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    categorySelect.appendChild(option);
  }
  section.appendChild(categorySelect);

  const fromInput = document.createElement('input');
  fromInput.type = 'date';
  fromInput.className = 'week-search-from';
  fromInput.dataset.role = 'week-search-from';
  section.appendChild(fromInput);

  const toInput = document.createElement('input');
  toInput.type = 'date';
  toInput.className = 'week-search-to';
  toInput.dataset.role = 'week-search-to';
  section.appendChild(toInput);

  const searchButton = document.createElement('button');
  searchButton.type = 'button';
  searchButton.className = 'week-search-btn';
  searchButton.dataset.role = 'week-search-btn';
  searchButton.textContent = t('week.search.button');
  section.appendChild(searchButton);

  const resultsContainer = document.createElement('div');
  resultsContainer.className = 'week-search-results';
  resultsContainer.dataset.role = 'week-search-results';
  section.appendChild(resultsContainer);

  container.appendChild(section);
}

function readSearchFilters(container: HTMLElement): SearchFilters {
  const textInput = container.querySelector<HTMLInputElement>(
    '[data-role="week-search-text"]'
  );
  const categorySelect = container.querySelector<HTMLSelectElement>(
    '[data-role="week-search-category"]'
  );
  const fromInput = container.querySelector<HTMLInputElement>(
    '[data-role="week-search-from"]'
  );
  const toInput = container.querySelector<HTMLInputElement>(
    '[data-role="week-search-to"]'
  );

  const filters: SearchFilters = {};
  const text = (textInput?.value ?? '').trim();
  if (text !== '') filters.text = text;

  const category = (categorySelect?.value ?? '').trim();
  if (category !== '' && category !== 'any') filters.category = category;

  const fromKey = (fromInput?.value ?? '').trim();
  if (fromKey !== '') filters.fromDateKey = fromKey;

  const toKey = (toInput?.value ?? '').trim();
  if (toKey !== '') filters.toDateKey = toKey;

  return filters;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function renderSearchResults(
  resultsContainer: HTMLElement,
  state: AppState,
  filters: SearchFilters
): void {
  resultsContainer.textContent = '';

  const { reality } = searchAll(state, filters);

  if (reality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'week-search-empty';
    empty.textContent = t('week.search.empty');
    resultsContainer.appendChild(empty);
    return;
  }

  const truncated = reality.length > MAX_SEARCH_ROWS;
  const shown = truncated ? reality.slice(0, MAX_SEARCH_ROWS) : reality;

  if (truncated) {
    const countLine = document.createElement('p');
    countLine.className = 'week-search-count';
    countLine.textContent = t('week.search.count', {
      shown: shown.length,
      total: reality.length,
    });
    resultsContainer.appendChild(countLine);
  }

  for (const entry of shown) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'week-search-row';
    row.dataset.role = 'week-search-row';
    row.dataset.dateKey = entry.dateKey;

    const start = new Date(entry.startTimestamp);
    const end = new Date(entry.endTimestamp);
    const timeRange =
      `${pad2(start.getUTCHours())}:${pad2(start.getUTCMinutes())}–` +
      `${pad2(end.getUTCHours())}:${pad2(end.getUTCMinutes())}`;

    const label = document.createElement('span');
    label.className = 'week-search-row-label';
    label.textContent = t('week.search.row', {
      date: entry.dateKey,
      range: timeRange,
      description: entry.description,
      category: entry.category,
    });
    row.appendChild(label);

    resultsContainer.appendChild(row);
  }
}

/* ------------------------------------------------------------------ */
/* Event binding                                                       */
/* ------------------------------------------------------------------ */

export function bindWeekEvents(
  container: HTMLElement,
  dispatch: (action: AppAction) => void,
  getState: () => AppState
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const state = getState();
    const today = todayKey();
    const endKey = state.selectedDateKey;
    const weekIsPast = endKey < today;

    const searchButton = target.closest<HTMLElement>('[data-role="week-search-btn"]');
    if (searchButton) {
      const resultsContainer = container.querySelector<HTMLElement>(
        '[data-role="week-search-results"]'
      );
      if (!resultsContainer) return;
      const filters = readSearchFilters(container);
      renderSearchResults(resultsContainer, state, filters);
      return;
    }

    const searchRow = target.closest<HTMLElement>('[data-role="week-search-row"]');
    if (searchRow) {
      const dateKey = searchRow.dataset.dateKey;
      if (!dateKey) return;
      dispatch({ type: 'SetSelectedDate', dateKey });
      // Reuse the existing nav switch: select the Morning view.
      dispatch({ type: 'SetView', view: 'morning' });
      return;
    }

    const commitButton = target.closest<HTMLElement>('[data-role="week-commit"]');
    if (commitButton) {
      if (weekIsPast) return;
      handleCommit(container, dispatch);
      return;
    }

    const toggleButton = target.closest<HTMLElement>('[data-role="week-template-toggle"]');
    if (toggleButton) {
      if (weekIsPast) return;
      const list = container.querySelector<HTMLElement>('[data-role="week-template-list"]');
      if (list) list.hidden = !list.hidden;
      return;
    }

    const applyButton = target.closest<HTMLElement>('[data-role="week-template-apply"]');
    if (applyButton) {
      if (weekIsPast) return;

      const allTemplates: Template[] = [...DEFAULT_TEMPLATES, ...state.templates];
      const template = allTemplates.find(
        (t) => t.id === (applyButton.dataset.templateId ?? '')
      );
      if (!template) return;

      const startDateKey = todayKey();
      const windowKeys: string[] = [];
      for (let offset = 0; offset < 7; offset += 1) {
        windowKeys.push(shift(startDateKey, offset));
      }
      const windowSet = new Set(windowKeys);
      const hasExistingBlocks = state.plan.some((b) => windowSet.has(b.dateKey));

      handleApplyTemplate(dispatch, template, hasExistingBlocks);
      return;
    }
  });
}

function handleCommit(
  container: HTMLElement,
  dispatch: (action: AppAction) => void
): void {
  const intentInput = container.querySelector<HTMLInputElement>('[data-role="week-intent"]');
  const metricSelect = container.querySelector<HTMLSelectElement>('[data-role="week-metric"]');

  const title =
    (intentInput?.value ?? '').trim() || t('week.untitledExperiment');
  const metric = (metricSelect?.value ?? 'planFidelity') as ExperimentMetric;

  const experiment: Experiment = {
    id: newId(),
    title,
    metric,
    startedAt: Date.now(),
    startedDateKey: todayKey(),
    targetDays: 14,
    status: 'active',
  };

  dispatch({ type: 'StartExperiment', experiment });
  showToast(t('toast.experimentStarted'));
}

function handleApplyTemplate(
  dispatch: (action: AppAction) => void,
  template: Template,
  hasExistingBlocks: boolean
): void {
  const startDateKey = todayKey();

  const confirmMessage = hasExistingBlocks
    ? t('week.review.confirmReplace', { name: template.name })
    : t('week.review.confirmApply', { name: template.name });

  const ok = window.confirm(confirmMessage);
  if (!ok) return;

  dispatch({
    type: 'ApplyTemplateToWeek',
    template,
    startDateKey,
  });
  showToast(t('toast.templateApplied', { name: template.name }));
}

function shift(dateKey: string, offset: number): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const [y, m, d] = parts;
  const shifted = new Date(Date.UTC(y, m - 1, d) + offset * 86_400_000);
  const yy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}