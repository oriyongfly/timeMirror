// src/views/analysis.ts
import type { AppState } from '../domain/types';
import type { AppAction } from '../state/store';
import { t } from '../i18n';
import { filterPlanByRange, filterRealityByRange, sampleSizeBadge } from '../analytics/analysisRange';
import { hourlyAdherence } from '../analytics/analysisHourly';
import { getExecution } from '../analytics/execution';
import { reasonByHour, reasonTotals } from '../analytics/analysisReasons';
import { reasonWeeklyShare } from '../analytics/analysisDrift';
import { getTopLeakHours, getTopLeakReasons } from '../analytics/analysisLeaks';
import { drawAdherenceHeatmap } from '../charts/adherenceHeatmap';
import { drawAdherenceLine } from '../charts/adherenceLine';
import { drawReasonArea } from '../charts/reasonArea';
import { drawReasonHeatmap } from '../charts/reasonHeatmap';
import { drawReasonDrift } from '../charts/reasonDrift';

interface RangeState {
  fromKey: string;
  toKey: string;
  preset: '7d' | '30d' | '90d' | 'all';
}

let activeRange: RangeState = {
  fromKey: '',
  toKey: '9999-99-99',
  preset: 'all',
};

let reasonMetric: 'minutes' | 'count' = 'minutes';

function shiftDays(dateKey: string, offset: number): string {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const ms = Date.UTC(y, mo - 1, d) + offset * 86_400_000;
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function applyPreset(preset: '7d' | '30d' | '90d' | 'all', anchorKey: string): void {
  activeRange.preset = preset;
  if (preset === 'all') {
    activeRange.fromKey = '';
    activeRange.toKey = '9999-99-99';
    return;
  }
  const days = preset === '7d' ? 7 : preset === '30d' ? 30 : 90;
  activeRange.toKey = anchorKey;
  activeRange.fromKey = shiftDays(anchorKey, -(days - 1));
}

function rangeAdherence(
  state: AppState,
  fromKey: string,
  toKey: string
): number | null {
  const plan = filterPlanByRange(state.plan, fromKey, toKey);
  const reality = filterRealityByRange(state.reality, fromKey, toKey);

  const planByDate = new Map<string, typeof plan>();
  for (const block of plan) {
    let list = planByDate.get(block.dateKey);
    if (!list) {
      list = [];
      planByDate.set(block.dateKey, list);
    }
    list.push(block);
  }

  const realityByDate = new Map<string, typeof reality>();
  for (const entry of reality) {
    let list = realityByDate.get(entry.dateKey);
    if (!list) {
      list = [];
      realityByDate.set(entry.dateKey, list);
    }
    list.push(entry);
  }

  let totalPlanned = 0;
  let totalExecuted = 0;
  for (const [dateKey, dayPlan] of planByDate) {
    const dayReality = realityByDate.get(dateKey) ?? [];
    const exec = getExecution(dayPlan, dayReality);
    totalPlanned += exec.plannedMins;
    totalExecuted += exec.executedMins;
  }

  if (totalPlanned === 0) return null;
  return Math.min(1, Math.max(0, totalExecuted / totalPlanned));
}

export function renderAnalysis(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-analysis');
  if (!container) return;
  container.textContent = '';


  // ----- Range control -----
  const rangeSection = document.createElement('section');
  rangeSection.className = 'analysis-range';

  // Preset buttons in a horizontally-scrollable row
  const presetsRow = document.createElement('div');
  presetsRow.className = 'analysis-range-presets';

  const presets = [
    { preset: '7d' as const, label: t('analysis.range.7d') },
    { preset: '30d' as const, label: t('analysis.range.30d') },
    { preset: '90d' as const, label: t('analysis.range.90d') },
    { preset: 'all' as const, label: t('analysis.range.all') },
  ];
  for (const p of presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'analysis-range-btn' + (activeRange.preset === p.preset ? ' active' : '');
    btn.dataset.role = 'range-preset';
    btn.dataset.preset = p.preset;
    btn.textContent = p.label;
    presetsRow.appendChild(btn);
  }
  rangeSection.appendChild(presetsRow);

  // Date inputs in their own row
  const datesRow = document.createElement('div');
  datesRow.className = 'analysis-range-dates';

  const fromInput = document.createElement('input');
  fromInput.type = 'date';
  fromInput.dataset.role = 'range-from';
  fromInput.value = activeRange.fromKey === '' ? '' : activeRange.fromKey;
  datesRow.appendChild(fromInput);

  const toInput = document.createElement('input');
  toInput.type = 'date';
  toInput.dataset.role = 'range-to';
  toInput.value = activeRange.toKey === '9999-99-99' ? '' : activeRange.toKey;
  datesRow.appendChild(toInput);

  rangeSection.appendChild(datesRow);

  const badge = sampleSizeBadge(state.reality, activeRange.fromKey, activeRange.toKey);
  const badgeEl = document.createElement('span');
  badgeEl.className = 'analysis-range-badge';
  badgeEl.dataset.role = 'range-badge';
  badgeEl.textContent = t('analysis.range.badge', {
    days: badge.days,
    entries: badge.entries,
  });
  rangeSection.appendChild(badgeEl);

  container.appendChild(rangeSection);

  // ----- Headline -----
  const headlineSection = document.createElement('section');
  headlineSection.className = 'analysis-headline';
  const adherence = rangeAdherence(state, activeRange.fromKey, activeRange.toKey);
  const headlineLabel = document.createElement('p');
  headlineLabel.textContent = t('analysis.headline.adherence');
  headlineSection.appendChild(headlineLabel);
  const headlineValue = document.createElement('p');
  headlineValue.className = 'analysis-headline-value';
  headlineValue.textContent = adherence === null ? '—' : `${Math.round(adherence * 100)}%`;
  headlineSection.appendChild(headlineValue);
  container.appendChild(headlineSection);

  // If no data, show empty state and stop.
  if (badge.entries === 0 && badge.days === 0) {
    const empty = document.createElement('p');
    empty.className = 'analysis-empty';
    empty.textContent = t('analysis.empty.range');
    container.appendChild(empty);
    return;
  }

  // ----- Hourly performance -----
  const hourly = hourlyAdherence(state.plan, state.reality, activeRange.fromKey, activeRange.toKey);
  const hourlySection = document.createElement('section');
  hourlySection.className = 'analysis-hourly';
  const hmTitle = document.createElement('h3');
  hmTitle.textContent = t('analysis.hourly.heatmap.title');
  hourlySection.appendChild(hmTitle);
  const hmBox = document.createElement('div');
  hmBox.id = 'chart-hourly-heatmap';
  drawAdherenceHeatmap(hmBox, hourly);
  hourlySection.appendChild(hmBox);
  const lineTitle = document.createElement('h3');
  lineTitle.textContent = t('analysis.hourly.line.title');
  hourlySection.appendChild(lineTitle);
  const lineBox = document.createElement('div');
  lineBox.id = 'chart-hourly-line';
  drawAdherenceLine(lineBox, hourly);
  hourlySection.appendChild(lineBox);
  container.appendChild(hourlySection);

  // ----- Reasons over the day -----
  const reasons = reasonByHour(state.reality, activeRange.fromKey, activeRange.toKey);
  const reasonsSection = document.createElement('section');
  reasonsSection.className = 'analysis-reasons';

  const metricToggle = document.createElement('div');
  metricToggle.className = 'analysis-metric-toggle';
  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.dataset.role = 'reason-metric';
  minBtn.dataset.metric = 'minutes';
  minBtn.className = 'analysis-metric-btn' + (reasonMetric === 'minutes' ? ' active' : '');
  minBtn.textContent = t('analysis.reasons.metric.minutes');
  metricToggle.appendChild(minBtn);
  const cntBtn = document.createElement('button');
  cntBtn.type = 'button';
  cntBtn.dataset.role = 'reason-metric';
  cntBtn.dataset.metric = 'count';
  cntBtn.className = 'analysis-metric-btn' + (reasonMetric === 'count' ? ' active' : '');
  cntBtn.textContent = t('analysis.reasons.metric.count');
  metricToggle.appendChild(cntBtn);
  reasonsSection.appendChild(metricToggle);

  const areaTitle = document.createElement('h3');
  areaTitle.textContent = t('analysis.reasons.area.title');
  reasonsSection.appendChild(areaTitle);
  const areaBox = document.createElement('div');
  areaBox.id = 'chart-reason-area';
  drawReasonArea(areaBox, reasons, reasonMetric);
  reasonsSection.appendChild(areaBox);

  const rhTitle = document.createElement('h3');
  rhTitle.textContent = t('analysis.reasons.heatmap.title');
  reasonsSection.appendChild(rhTitle);
  const rhBox = document.createElement('div');
  rhBox.id = 'chart-reason-heatmap';
  drawReasonHeatmap(rhBox, reasons, reasonMetric);
  reasonsSection.appendChild(rhBox);

  container.appendChild(reasonsSection);

  // ----- Reason drift -----
  const drift = reasonWeeklyShare(state.reality, activeRange.fromKey, activeRange.toKey);
  const driftSection = document.createElement('section');
  driftSection.className = 'analysis-drift';
  const driftTitle = document.createElement('h3');
  driftTitle.textContent = t('analysis.drift.title');
  driftSection.appendChild(driftTitle);
  const driftBox = document.createElement('div');
  driftBox.id = 'chart-reason-drift';
  drawReasonDrift(driftBox, drift);
  driftSection.appendChild(driftBox);
  container.appendChild(driftSection);

  // ----- Leak callouts -----
  const totals = reasonTotals(state.reality, activeRange.fromKey, activeRange.toKey);
  const leakHours = getTopLeakHours(reasons, 3);
  const leakReasons = getTopLeakReasons(totals, reasons, 3);

  const leaksSection = document.createElement('section');
  leaksSection.className = 'analysis-leaks';

  const hoursTitle = document.createElement('h3');
  hoursTitle.textContent = t('analysis.leaks.hours.title');
  leaksSection.appendChild(hoursTitle);
  const hoursList = document.createElement('ul');
  for (const lh of leakHours) {
    const li = document.createElement('li');
    li.textContent = `${String(lh.hour).padStart(2, '0')}:00 — ${lh.totalMins}m (${lh.dominantReason})`;
    hoursList.appendChild(li);
  }
  leaksSection.appendChild(hoursList);

  const reasonsTitle = document.createElement('h3');
  reasonsTitle.textContent = t('analysis.leaks.reasons.title');
  leaksSection.appendChild(reasonsTitle);
  const reasonsList = document.createElement('ul');
  for (const lr of leakReasons) {
    const li = document.createElement('li');
    li.textContent = `${lr.reason} — ${lr.count} entries`;
    reasonsList.appendChild(li);
  }
  leaksSection.appendChild(reasonsList);

  container.appendChild(leaksSection);
}

export function bindAnalysisEvents(
  container: HTMLElement,
  _dispatch: (action: AppAction) => void,
  getState: () => AppState
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const presetBtn = target.closest<HTMLElement>('[data-role="range-preset"]');
    if (presetBtn) {
      const preset = presetBtn.dataset.preset as '7d' | '30d' | '90d' | 'all';
      const state = getState();
      const anchor = state.selectedDateKey || new Date().toISOString().slice(0, 10);
      applyPreset(preset, anchor);
      renderAnalysis(state, container);
      return;
    }

    const metricBtn = target.closest<HTMLElement>('[data-role="reason-metric"]');
    if (metricBtn) {
      const metric = metricBtn.dataset.metric as 'minutes' | 'count';
      if (metric === 'minutes' || metric === 'count') {
        reasonMetric = metric;
        renderAnalysis(getState(), container);
      }
      return;
    }
  });

  container.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.dataset.role === 'range-from') {
      const input = target as HTMLInputElement;
      activeRange.fromKey = input.value;
      activeRange.preset = 'all';
      renderAnalysis(getState(), container);
      return;
    }

    if (target.dataset.role === 'range-to') {
      const input = target as HTMLInputElement;
      activeRange.toKey = input.value || '9999-99-99';
      activeRange.preset = 'all';
      renderAnalysis(getState(), container);
      return;
    }
  });
}