// src/views/night.ts
import type {
  AppState,
  Experiment,
  ExperimentMetric,
  UnplannedReason,
} from '../domain/types';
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
import type { Messages } from '../i18n';
import { renderRadialGauge } from '../charts/radialGauge';
import { computePerformance } from '../analytics/performance';
import { getExecutionBreakdown } from '../analytics/execution';
import {
  getUnplannedReasonBreakdown,
  getTopLeaks,
} from '../analytics/reasons';
import { getScoreTrend, getCaptureStreak } from '../analytics/trend';
import { drawExecutionDonut } from '../charts/executionDonut';
import { drawReasonsDonut } from '../charts/reasonsDonut';
import { drawNightTimeline } from '../charts/nightTimeline';
import { drawTrendLine } from '../charts/trendLine';

const UNPLANNED_REASONS: UnplannedReason[] = [
  'PEER_PRESSURE',
  'CARELESSNESS',
  'FORGOT_TO_CHECK_PAGE',
  'FATIGUE',
  'EMERGENCY',
  'PROCRASTINATION',
  'DISTRACTION',
  'OTHER',
];

/** Counts distinct UTC hours whose union of entries fully covers 60 minutes. */
function computeCoveredHours(reality: AppState['reality'], dateKey: string): number {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const dayStart = Date.UTC(y, mo - 1, d, 0, 0, 0);
  const dayEntries = reality.filter((e) => e.dateKey === dateKey);
  let covered = 0;
  for (let h = 0; h < 24; h += 1) {
    const hs = dayStart + h * 3_600_000;
    const he = hs + 3_600_000;
    const spans: Array<[number, number]> = [];
    for (const e of dayEntries) {
      const s = Math.max(e.startTimestamp, hs);
      const ee = Math.min(e.endTimestamp, he);
      if (ee > s) spans.push([s, ee]);
    }
    if (spans.length === 0) continue;
    spans.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const [s, ee] of spans) {
      const last = merged[merged.length - 1];
      if (last && s <= last[1]) {
        if (ee > last[1]) last[1] = ee;
      } else {
        merged.push([s, ee]);
      }
    }
    const totalMins =
      merged.reduce((sum, [s, ee]) => sum + (ee - s), 0) / 60_000;
    if (totalMins >= 60) covered += 1;
  }
  return covered;
}

export function renderNight(
  state: AppState,
  root?: HTMLElement,
  _navigate?: (view: string) => void
): void {
  const container = root ?? document.getElementById('view-night');
  if (!container) return;

  container.textContent = '';

  const selected = state.selectedDateKey;
  const plan = state.plan.filter((b) => b.dateKey === selected);
  const reality = state.reality.filter((e) => e.dateKey === selected);

  // ----- Gate -----
  const coveredHours = computeCoveredHours(state.reality, selected);
  const completeness = coveredHours / 24;

  if (completeness < 1) {
    const gate = document.createElement('section');
    gate.className = 'night-gate';

    const title = document.createElement('h2');
    title.textContent = t('night.gate.title');
    gate.appendChild(title);

    const gaugeBox = document.createElement('div');
    renderRadialGauge(gaugeBox, completeness, { size: 96, strokeWidth: 8 });
    gate.appendChild(gaugeBox);

    const progress = document.createElement('p');
    progress.className = 'night-gate-progress';
    progress.textContent = t('night.gate.progress', { covered: coveredHours });
    gate.appendChild(progress);

    const fillBtn = document.createElement('button');
    fillBtn.type = 'button';
    fillBtn.className = 'admin-btn primary';
    fillBtn.dataset.role = 'fill-captured';
    fillBtn.textContent = t('night.gate.fill');
    gate.appendChild(fillBtn);

    container.appendChild(gate);
    return;
  }

  // ----- Complete day -----
  // Performance
  const perf = computePerformance(state.plan, state.reality, selected, state.summaries);
  const perfSection = document.createElement('section');
  perfSection.className = 'night-performance';

  const perfHeading = document.createElement('h3');
  perfHeading.textContent = t('night.performance.heading');
  perfSection.appendChild(perfHeading);

  const perfGauge = document.createElement('div');
  renderRadialGauge(perfGauge, perf.score / 100, { size: 128, strokeWidth: 10 });
  perfSection.appendChild(perfGauge);

  const scoreLine = document.createElement('p');
  scoreLine.className = 'night-performance-score';
  scoreLine.textContent = t('night.performance.score', { score: perf.score });
  perfSection.appendChild(scoreLine);

  const componentList = document.createElement('div');
  componentList.className = 'night-performance-components';
  const components: Array<{
    key: keyof typeof perf.components;
    labelKey: keyof Messages;
    weight: string;
  }> = [
    { key: 'planAdherence', labelKey: 'night.performance.component.planAdherence', weight: '35%' },
    { key: 'captureCompleteness', labelKey: 'night.performance.component.captureCompleteness', weight: '25%' },
    { key: 'unplannedControl', labelKey: 'night.performance.component.unplannedControl', weight: '25%' },
    { key: 'consistency', labelKey: 'night.performance.component.consistency', weight: '15%' },
  ];
  for (const c of components) {
    const row = document.createElement('div');
    row.className = 'perf-component-row';
    const name = document.createElement('span');
    name.className = 'perf-component-name';
    name.textContent = t(c.labelKey);
    row.appendChild(name);
    const pct = document.createElement('span');
    pct.className = 'perf-component-pct';
    pct.textContent = `${Math.round(perf.components[c.key] * 100)}%`;
    row.appendChild(pct);
    const weight = document.createElement('span');
    weight.className = 'perf-component-weight';
    weight.textContent = c.weight;
    row.appendChild(weight);
    componentList.appendChild(row);
  }
  perfSection.appendChild(componentList);
  container.appendChild(perfSection);

  // Stat cards
  const statsSection = document.createElement('section');
  statsSection.className = 'night-stats';
  const plannedHrs = (plan.reduce((s, b) => s + b.durationMins, 0) / 60).toFixed(1);
  const capturedHrs = (
    reality.reduce((s, e) => s + (e.endTimestamp - e.startTimestamp) / 60_000, 0) / 60
  ).toFixed(1);
  const unplannedMins = reality
    .filter((e) => !e.planned && e.must !== true)
    .reduce((s, e) => s + (e.endTimestamp - e.startTimestamp) / 60_000, 0);
  const unplannedHrs = (unplannedMins / 60).toFixed(1);
  const exec = getExecutionBreakdown(plan, reality);
  const execTotal = exec.executedMins + exec.partialMins + exec.missedMins;
  const execPct = execTotal > 0 ? Math.round((exec.executedMins / execTotal) * 100) : 0;

  const statCards: Array<{ label: string; value: string }> = [
    { label: t('night.stats.plannedHrs'), value: `${plannedHrs}h` },
    { label: t('night.stats.capturedHrs'), value: `${capturedHrs}h` },
    { label: t('night.stats.unplannedHrs'), value: `${unplannedHrs}h` },
    { label: t('night.stats.executionPct'), value: `${execPct}%` },
  ];
  for (const card of statCards) {
    const el = document.createElement('div');
    el.className = 'night-stat-card';
    const val = document.createElement('div');
    val.className = 'night-stat-value';
    val.textContent = card.value;
    el.appendChild(val);
    const lbl = document.createElement('div');
    lbl.className = 'night-stat-label';
    lbl.textContent = card.label;
    el.appendChild(lbl);
    statsSection.appendChild(el);
  }
  container.appendChild(statsSection);

  // Timeline
  const timelineSection = document.createElement('section');
  timelineSection.className = 'night-timeline';
  const timelineHeading = document.createElement('h3');
  timelineHeading.textContent = t('night.timeline.heading');
  timelineSection.appendChild(timelineHeading);
  const timelineBox = document.createElement('div');
  timelineBox.className = 'night-timeline-scroll';
  drawNightTimeline(timelineBox, plan, reality);
  timelineSection.appendChild(timelineBox);
  container.appendChild(timelineSection);

  // Execution donut
  const execDonutSection = document.createElement('section');
  execDonutSection.className = 'night-exec-donut';
  const execDonutHeading = document.createElement('h3');
  execDonutHeading.textContent = t('night.execDonut.heading');
  execDonutSection.appendChild(execDonutHeading);
  const execDonutBox = document.createElement('div');
  drawExecutionDonut(execDonutBox, exec);
  execDonutSection.appendChild(execDonutBox);
  container.appendChild(execDonutSection);

  // "Why" section
  const whySection = document.createElement('section');
  whySection.className = 'night-why';
  const whyHeading = document.createElement('h3');
  whyHeading.textContent = t('night.why.heading');
  whySection.appendChild(whyHeading);

  const unplannedNoReason = state.reality
    .map((entry, index) => ({ entry, index }))
    .filter(
      ({ entry }) =>
        entry.dateKey === selected &&
        entry.planned === false &&
        entry.must !== true
    );

  if (unplannedNoReason.length === 0) {
    const done = document.createElement('p');
    done.className = 'night-why-done';
    done.textContent = t('night.why.allDone');
    whySection.appendChild(done);
  } else {
    const list = document.createElement('div');
    list.className = 'night-why-list';
    for (const { entry, index } of unplannedNoReason) {
      const row = document.createElement('div');
      row.className = 'night-why-row';

      const meta = document.createElement('span');
      meta.className = 'night-why-meta';
      const time = new Date(entry.startTimestamp).toISOString().slice(11, 16);
      meta.textContent = `${time} · ${entry.description}`;
      row.appendChild(meta);

      const select = document.createElement('select');
      select.className = 'night-why-select';
      select.dataset.role = 'reason-select';
      select.dataset.index = String(index);
      for (const r of UNPLANNED_REASONS) {
        const opt = document.createElement('option');
        opt.value = r;
        opt.textContent = t(`night.reason.${r}`);
        if (entry.unplannedReason === r) opt.selected = true;
        select.appendChild(opt);
      }
      row.appendChild(select);

      const noteInput = document.createElement('input');
      noteInput.type = 'text';
      noteInput.className = 'night-why-note';
      noteInput.placeholder = 'Note (optional)';
      noteInput.value = entry.unplannedReasonNote ?? '';
      noteInput.dataset.role = 'reason-note';
      noteInput.dataset.index = String(index);
      row.appendChild(noteInput);

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'admin-btn secondary';
      saveBtn.dataset.role = 'save-reason';
      saveBtn.dataset.index = String(index);
      saveBtn.textContent = t('night.why.save');
      row.appendChild(saveBtn);

      list.appendChild(row);
    }
    whySection.appendChild(list);
  }
  container.appendChild(whySection);

  // Reasons donut + top leaks
  const reasonsSection = document.createElement('section');
  reasonsSection.className = 'night-reasons';
  const reasonsHeading = document.createElement('h3');
  reasonsHeading.textContent = t('night.reasons.heading');
  reasonsSection.appendChild(reasonsHeading);

  const reasonBreakdown = getUnplannedReasonBreakdown(
    state.reality.filter((e) => e.dateKey === selected)
  );
  const reasonsBox = document.createElement('div');
  drawReasonsDonut(reasonsBox, reasonBreakdown);
  reasonsSection.appendChild(reasonsBox);

  const leaksHeading = document.createElement('h4');
  leaksHeading.textContent = t('night.leaks.heading');
  reasonsSection.appendChild(leaksHeading);
  const leaks = getTopLeaks(reasonBreakdown, 3);
  if (leaks.length > 0) {
    const leaksList = document.createElement('ul');
    leaksList.className = 'night-leaks-list';
    for (const leak of leaks) {
      const li = document.createElement('li');
      li.textContent = t('night.leaks.item', {
        reason: t(`night.reason.${leak.reason}`),
        pct: Math.round(leak.share * 100),
      });
      leaksList.appendChild(li);
    }
    reasonsSection.appendChild(leaksList);
  }
  container.appendChild(reasonsSection);

  // 7-day trend + streak
  const trendSection = document.createElement('section');
  trendSection.className = 'night-trend';
  const trendHeading = document.createElement('h3');
  trendHeading.textContent = t('night.trend.heading');
  trendSection.appendChild(trendHeading);

  const trendBox = document.createElement('div');
  trendBox.className = 'night-trend-chart';
  const trendPoints = getScoreTrend(state.summaries, selected, 7);
  const trendWindowKeys = new Set(trendPoints.map((p) => p.dateKey));
  const trendSummaries = state.summaries.filter((s) =>
    trendWindowKeys.has(s.dateKey)
  );
  drawTrendLine(trendBox, trendSummaries);
  trendSection.appendChild(trendBox);

  const streak = getCaptureStreak(state.summaries, selected);
  if (streak > 0) {
    const streakLine = document.createElement('p');
    streakLine.className = 'night-streak';
    streakLine.textContent = t('night.streak.label', { n: streak });
    trendSection.appendChild(streakLine);
  }
  container.appendChild(trendSection);

  // ----- Existing sections (preserved) -----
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

  renderExperimentSection(container, state, rules);

  // Patterns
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

  // Waterfall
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
  wfCard.appendChild(wfContainer);
  waterfallSection.appendChild(wfCard);
  container.appendChild(waterfallSection);

  // Gantt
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
  ganttCard.appendChild(ganttContainer);
  ganttSection.appendChild(ganttCard);
  container.appendChild(ganttSection);

  // Category breakdown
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
  catCard.appendChild(catContainer);
  catSection.appendChild(catCard);
  container.appendChild(catSection);

  drawWaterfall(wfContainer, generateWaterfallData(plan, reality));
  drawGantt(ganttContainer, generateGanttData(plan, reality));
  drawCategoryBreakdown(catContainer, getCategoryBreakdown(reality));

  // Share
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
/* Experiment section (unchanged)                                      */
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
  getState: () => AppState,
  navigate?: (view: string) => void
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const fillCaptured = target.closest<HTMLElement>('[data-role="fill-captured"]');
    if (fillCaptured) {
      if (navigate) navigate('capture');
      return;
    }

    const saveReason = target.closest<HTMLElement>('[data-role="save-reason"]');
    if (saveReason) {
      const idx = Number(saveReason.dataset.index);
      if (!Number.isInteger(idx)) return;
      const row = saveReason.closest<HTMLElement>('.night-why-row');
      const select = row?.querySelector<HTMLSelectElement>('[data-role="reason-select"]');
      const note = row?.querySelector<HTMLInputElement>('[data-role="reason-note"]');
      if (!select) return;
      const reason = select.value as UnplannedReason;
      dispatch({
        type: 'SetUnplannedReason',
        index: idx,
        reason,
        note: note?.value ?? undefined,
      });
      showToast(t('night.why.saved'));
      return;
    }

    const toggleWhy = target.closest<HTMLElement>('[data-role="toggle-why"]');
    if (toggleWhy) {
      const list = container.querySelector<HTMLElement>('.night-why-list');
      if (list) list.hidden = !list.hidden;
      return;
    }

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