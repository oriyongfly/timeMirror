import type { AppState, Experiment, ExperimentMetric } from '../domain/types';
import { buildNightData } from '../analytics/verdict';
import type { AppAction } from '../state/store';
import { generateWaterfallData } from '../analytics/waterfall';
import { generateGanttData } from '../analytics/gantt';
import { getCategoryBreakdown } from '../analytics/categories';
import { detectPatterns } from '../analytics/sequenceSnitch';
import { applyRules } from '../analytics/rules';
import { drawWaterfall } from '../charts/waterfall';
import { drawGantt } from '../charts/gantt';
import { drawCategoryBreakdown } from '../charts/categoryBreakdown';
import { generateShareCard, shareOrDownload } from '../charts/shareCard';
import { showToast } from '../ui/toast';
import { t } from '../i18n';

export function renderNight(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-night');
  if (!container) return;

  container.textContent = '';

  const selected = state.selectedDateKey;
  const plan = state.plan.filter((b) => b.dateKey === selected);
  const reality = state.reality.filter((e) => e.dateKey === selected);

  if (reality.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'night-empty';

    const emptyTitle = document.createElement('p');
    emptyTitle.className = 'night-empty-title';
    emptyTitle.textContent = t('night.empty');
    empty.appendChild(emptyTitle);

    const emptyBody = document.createElement('p');
    emptyBody.className = 'night-empty-body';
    emptyBody.textContent = t('night.review.noRules');
    empty.appendChild(emptyBody);

    container.appendChild(empty);
    return;
  }

  // ----- Daily Review -----
  const nightData = buildNightData(plan, reality);
  const rules = applyRules(nightData, state.summaries);

  const verdictSection = document.createElement('section');
  verdictSection.className = 'night-verdict';

  const verdictCard = document.createElement('div');
  verdictCard.className = 'verdict-card';

  const verdictLabel = document.createElement('p');
  verdictLabel.className = 'verdict-label';
  verdictLabel.textContent = t('night.review.heading');
  verdictCard.appendChild(verdictLabel);

  if (rules.length === 0) {
    const verdictText = document.createElement('div');
    verdictText.className = 'verdict-text';
    verdictText.textContent = t('night.review.noRules');
    verdictCard.appendChild(verdictText);
  } else {
    for (const rule of rules) {
      const verdictText = document.createElement('div');
      verdictText.className = 'verdict-text';

      const severityStrong = document.createElement('strong');
      severityStrong.textContent = rule.severity;
      verdictText.appendChild(severityStrong);

      verdictText.appendChild(document.createTextNode(' ' + rule.title + ' '));

      const actionEm = document.createElement('em');
      actionEm.textContent = rule.action;
      verdictText.appendChild(actionEm);

      verdictCard.appendChild(verdictText);
    }
  }

  verdictSection.appendChild(verdictCard);
  container.appendChild(verdictSection);

  // ----- Experiment -----
  renderExperimentSection(container, state, rules);

  // ----- Patterns -----
  const patternsSection = document.createElement('section');
  patternsSection.className = 'night-patterns';

  const patternsCard = document.createElement('div');
  patternsCard.className = 'chart-card';

  const patternsTitle = document.createElement('p');
  patternsTitle.className = 'chart-title';
  patternsTitle.textContent = t('week.patterns.heading');
  patternsCard.appendChild(patternsTitle);

  const patterns = detectPatterns(groupRealityByDay(state.reality));

  if (patterns.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'snitch-empty';
    empty.textContent = t('week.patterns.empty');
    patternsCard.appendChild(empty);
  } else {
    for (const pattern of patterns) {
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

      patternsCard.appendChild(card);
    }
  }

  patternsSection.appendChild(patternsCard);
  container.appendChild(patternsSection);

  // ----- Waterfall -----
  const waterfallSection = document.createElement('section');
  waterfallSection.className = 'night-waterfall';

  const wfCard = document.createElement('div');
  wfCard.className = 'chart-card';

  const wfTitle = document.createElement('p');
  wfTitle.className = 'chart-title';
  wfTitle.textContent = t('night.waterfall.heading');
  wfCard.appendChild(wfTitle);

  const wfContainer = document.createElement('div');
  wfContainer.className = 'chart-container';
  wfContainer.id = 'chart-waterfall';
  wfCard.appendChild(wfContainer);

  waterfallSection.appendChild(wfCard);
  container.appendChild(waterfallSection);

  // ----- Gantt -----
  const ganttSection = document.createElement('section');
  ganttSection.className = 'night-gantt';

  const ganttCard = document.createElement('div');
  ganttCard.className = 'chart-card';

  const ganttTitle = document.createElement('p');
  ganttTitle.className = 'chart-title';
  ganttTitle.textContent = t('night.gantt.heading');
  ganttCard.appendChild(ganttTitle);

  const ganttContainer = document.createElement('div');
  ganttContainer.className = 'chart-container';
  ganttContainer.id = 'chart-gantt';
  ganttCard.appendChild(ganttContainer);

  ganttSection.appendChild(ganttCard);
  container.appendChild(ganttSection);

  // ----- Category breakdown -----
  const catSection = document.createElement('section');
  catSection.className = 'night-categories';

  const catCard = document.createElement('div');
  catCard.className = 'chart-card';

  const catTitle = document.createElement('p');
  catTitle.className = 'chart-title';
  catTitle.textContent = t('night.categories.heading');
  catCard.appendChild(catTitle);

  const catContainer = document.createElement('div');
  catContainer.className = 'chart-container';
  catContainer.id = 'chart-category';
  catCard.appendChild(catContainer);

  catSection.appendChild(catCard);
  container.appendChild(catSection);

  // ----- Draw -----
  drawWaterfall(wfContainer, generateWaterfallData(plan, reality));
  drawGantt(ganttContainer, generateGanttData(plan, reality));
  drawCategoryBreakdown(catContainer, getCategoryBreakdown(reality));

  // ----- Share -----
  const shareSection = document.createElement('section');
  shareSection.className = 'night-share';

  const shareButton = document.createElement('button');
  shareButton.className = 'share-btn';
  shareButton.dataset.role = 'share';
  shareButton.textContent = t('night.share.button');
  shareSection.appendChild(shareButton);

  container.appendChild(shareSection);
}

/* ------------------------------------------------------------------ */
/* Experiment section                                                  */
/* ------------------------------------------------------------------ */

function renderExperimentSection(
  container: HTMLElement,
  state: AppState,
  rules: ReturnType<typeof applyRules>
): void {
  const section = document.createElement('section');
  section.className = 'night-experiment';

  const heading = document.createElement('h3');
  heading.textContent = t('night.experiment.heading');
  section.appendChild(heading);

  const active = state.activeExperiment;

  if (active === null) {
    // No active experiment — show the start form.
    const suggestion =
      rules.length > 0
        ? rules[0].action
        : t('night.experiment.defaultSuggestion');

    const suggestionLine = document.createElement('p');
    suggestionLine.className = 'experiment-suggestion';
    suggestionLine.textContent = suggestion;
    section.appendChild(suggestionLine);

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'experiment-title-input';
    titleInput.value = suggestion;
    titleInput.placeholder = t('night.experiment.titlePlaceholder');
    titleInput.dataset.role = 'experiment-title';
    section.appendChild(titleInput);

    const metricSelect = document.createElement('select');
    metricSelect.className = 'experiment-metric-select';
    metricSelect.dataset.role = 'experiment-metric';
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

    const startButton = document.createElement('button');
    startButton.className = 'experiment-start-btn';
    startButton.dataset.role = 'experiment-start';
    startButton.textContent = t('night.experiment.start');
    section.appendChild(startButton);
  } else {
    // Active experiment — show title, metric, progress, finish/cancel buttons.
    const title = document.createElement('p');
    title.className = 'experiment-title';
    title.textContent = active.title;
    section.appendChild(title);

    const metricLine = document.createElement('p');
    metricLine.className = 'experiment-metric';
    metricLine.textContent = t('week.review.metric', {
      metric: metricLabel(active.metric),
    });
    section.appendChild(metricLine);

    const daysElapsed = daysBetween(active.startedDateKey, todayDateKey());
    const progress = document.createElement('p');
    progress.className = 'experiment-progress';
    progress.textContent = t('week.review.progress', {
      elapsed: Math.min(daysElapsed, active.targetDays),
      target: active.targetDays,
    });
    section.appendChild(progress);

    const finishButton = document.createElement('button');
    finishButton.className = 'experiment-finish-btn';
    finishButton.dataset.role = 'experiment-finish';
    finishButton.textContent = t('night.experiment.finish');
    section.appendChild(finishButton);

    const cancelButton = document.createElement('button');
    cancelButton.className = 'experiment-cancel-btn';
    cancelButton.dataset.role = 'experiment-cancel';
    cancelButton.textContent = t('common.cancel');
    section.appendChild(cancelButton);
  }

  // Completed history
  const completed = state.experiments.filter((e) => e.status === 'completed');
  if (completed.length > 0) {
    const historyHeading = document.createElement('h4');
    historyHeading.textContent = t('night.experiment.historyHeading');
    section.appendChild(historyHeading);

    for (const exp of completed) {
      const card = document.createElement('div');
      card.className = 'experiment-history-card';

      const cardTitle = document.createElement('p');
      cardTitle.className = 'experiment-history-title';
      cardTitle.textContent = exp.title;
      card.appendChild(cardTitle);

      const numbers = document.createElement('p');
      numbers.className = 'experiment-history-numbers';
      if (exp.result) {
        numbers.textContent = t('night.experiment.historyNumbers', {
          before: formatMetric(exp.metric, exp.result.beforeAvg),
          after: formatMetric(exp.metric, exp.result.afterAvg),
          days: exp.result.daysCompared,
        });
      } else {
        numbers.textContent = t('night.experiment.noResult');
      }
      card.appendChild(numbers);

      const honesty = document.createElement('p');
      honesty.className = 'experiment-honesty';
      honesty.textContent = t('night.experiment.honesty');
      card.appendChild(honesty);

      section.appendChild(card);
    }
  }

  container.appendChild(section);
}

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(fromKey: string, toKey: string): number {
  const from = Date.parse(fromKey);
  const to = Date.parse(toKey);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.max(0, Math.floor((to - from) / 86_400_000));
}

function formatMetric(metric: ExperimentMetric, value: number): string {
  if (metric === 'planFidelity') return `${value.toFixed(0)}%`;
  if (metric === 'distractionCost') return `${value.toFixed(0)} mins`;
  return `${value.toFixed(0)} mins`;
}

function metricLabel(metric: ExperimentMetric): string {
  if (metric === 'planFidelity') return t('week.review.metric.planFidelity');
  if (metric === 'distractionCost') return t('week.review.metric.distractionCost');
  return t('week.review.metric.longestFocusRun');
}

/* ------------------------------------------------------------------ */
/* Event binding                                                       */
/* ------------------------------------------------------------------ */

export function bindNightEvents(
  container: HTMLElement,
  dispatch: (action: AppAction) => void,
  getState: () => AppState
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const shareButton = target.closest<HTMLElement>('[data-role="share"]');
    if (shareButton) {
      void handleShare(getState);
      return;
    }

    const startButton = target.closest<HTMLElement>('[data-role="experiment-start"]');
    if (startButton) {
      handleStartExperiment(container, dispatch);
      return;
    }

    const finishButton = target.closest<HTMLElement>('[data-role="experiment-finish"]');
    if (finishButton) {
      handleFinishExperiment(dispatch, getState);
      return;
    }

    const cancelButton = target.closest<HTMLElement>('[data-role="experiment-cancel"]');
    if (cancelButton) {
      dispatch({ type: 'CancelExperiment' });
      return;
    }
  });
}

function handleStartExperiment(
  container: HTMLElement,
  dispatch: (action: AppAction) => void
): void {
  const titleInput = container.querySelector<HTMLInputElement>(
    '[data-role="experiment-title"]'
  );
  const metricSelect = container.querySelector<HTMLSelectElement>(
    '[data-role="experiment-metric"]'
  );

  const title =
    (titleInput?.value ?? '').trim() || t('week.untitledExperiment');
  const metric = (metricSelect?.value ?? 'planFidelity') as ExperimentMetric;

  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `exp-${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const experiment: Experiment = {
    id,
    title,
    metric,
    startedAt: Date.now(),
    startedDateKey: todayDateKey(),
    targetDays: 14,
    status: 'active',
  };

  dispatch({ type: 'StartExperiment', experiment });
}

function handleFinishExperiment(
  dispatch: (action: AppAction) => void,
  getState: () => AppState
): void {
  const state = getState();
  const active = state.activeExperiment;
  if (!active) return;

  const metric = active.metric;

  const before = state.summaries.filter((s) => s.dateKey < active.startedDateKey);
  const after = state.summaries.filter((s) => s.dateKey >= active.startedDateKey);

  const beforeAvg =
    before.length > 0 ? mean(before.map((s) => metricValue(s, metric))) : 0;
  const afterAvg =
    after.length > 0 ? mean(after.map((s) => metricValue(s, metric))) : 0;

  if (before.length < 2 || after.length < 2) {
    showToast(t('night.experiment.insufficient'));
  }

  dispatch({
    type: 'CompleteExperiment',
    result: {
      beforeAvg,
      afterAvg,
      daysCompared: after.length,
    },
  });
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function metricValue(
  summary: AppState['summaries'][number],
  metric: ExperimentMetric
): number {
  if (metric === 'planFidelity') return summary.planFidelity;
  if (metric === 'distractionCost') return summary.interruptionCost;
  return summary.longestFocusRun;
}

async function handleShare(getState: () => AppState): Promise<void> {
  try {
    const state = getState();
    const dateKey = state.selectedDateKey;
    const summary =
      state.summaries.find((s) => s.dateKey === dateKey) ?? null;

    showToast(t('night.share.preparing'));
    const blob = await generateShareCard(summary, dateKey);
    await shareOrDownload(blob, `timemirror-${dateKey}.png`);
    showToast(t('night.share.ready'));
  } catch {
    showToast(t('night.share.failed'));
  }
}

function groupRealityByDay(reality: AppState['reality']): AppState['reality'][] {
  const byDay = new Map<string, AppState['reality']>();
  for (const entry of reality) {
    let list = byDay.get(entry.dateKey);
    if (!list) {
      list = [];
      byDay.set(entry.dateKey, list);
    }
    list.push(entry);
  }
  return Array.from(byDay.values());
}