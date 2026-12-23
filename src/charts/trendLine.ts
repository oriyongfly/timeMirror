// src/charts/trendLine.ts
import type { DailySummary } from '../domain/types';
import { computeBaselines } from '../analytics/baselines';
import { t } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

const VIEW_W = 400;
const VIEW_H = 120;
const LEFT_MARGIN = 30;
const RIGHT_MARGIN = 10;
const TOP_MARGIN = 10;
const BOTTOM_MARGIN = 24;
const PLOT_W = VIEW_W - LEFT_MARGIN - RIGHT_MARGIN;
const PLOT_H = VIEW_H - TOP_MARGIN - BOTTOM_MARGIN;
const MAX_POINTS = 30;

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

/**
 * Render a planFidelity trend line over the last 30 summaries.
 */
export function drawTrendLine(
  container: HTMLElement,
  summaries: DailySummary[]
): void {
  container.innerHTML = '';

  if (summaries.length < 2) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = t('chart.trendLine.empty');
    container.appendChild(empty);
    return;
  }

  const sorted = [...summaries].sort((a, b) =>
    a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0
  );
  const points = sorted.slice(-MAX_POINTS);

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_W} ${VIEW_H}`,
    width: '100%',
    role: 'img',
    'aria-label': t('chart.trendLine.ariaLabel'),
  });

  const n = points.length;
  const xFor = (i: number): number =>
    LEFT_MARGIN + (n === 1 ? PLOT_W / 2 : (i / (n - 1)) * PLOT_W);
  const yFor = (value: number): number =>
    TOP_MARGIN + PLOT_H - (Math.max(0, Math.min(100, value)) / 100) * PLOT_H;

  // ±10% baseline band from computeBaselines over the same points.
  const dayMetrics = points.map((p) => ({
    dateKey: p.dateKey,
    planFidelity: p.planFidelity,
    interruptionCount: p.interruptionCount,
    interruptionCost: p.interruptionCost,
    longestFocusRun: p.longestFocusRun,
    contextSwitches: p.contextSwitches,
    unaccountedMins: p.unaccountedMins,
  }));
  const baselines = computeBaselines(dayMetrics, 30);
  const fidelityBaseline = baselines.get('planFidelity');

  if (fidelityBaseline) {
    const avg = fidelityBaseline.avg;
    const low = Math.max(0, avg - 0.1 * Math.abs(avg));
    const high = Math.min(100, avg + 0.1 * Math.abs(avg));
    const bandTop = yFor(high);
    const bandBottom = yFor(low);

    const band = svgEl('polygon', {
      points: [
        `${LEFT_MARGIN},${bandTop}`,
        `${LEFT_MARGIN + PLOT_W},${bandTop}`,
        `${LEFT_MARGIN + PLOT_W},${bandBottom}`,
        `${LEFT_MARGIN},${bandBottom}`,
      ].join(' '),
      fill: 'rgba(0, 200, 100, 0.12)',
      class: 'trend-band',
    });
    svg.appendChild(band);

    // Dashed rolling-average line.
    const avgLine = svgEl('line', {
      x1: LEFT_MARGIN,
      y1: yFor(avg),
      x2: LEFT_MARGIN + PLOT_W,
      y2: yFor(avg),
      stroke: 'rgba(255,255,255,0.3)',
      'stroke-width': 1,
      'stroke-dasharray': '4 3',
      class: 'trend-average',
    });
    svg.appendChild(avgLine);
  }

  // Polyline connecting the points.
  if (n > 1) {
    const polyPoints = points
      .map((p, i) => `${xFor(i)},${yFor(p.planFidelity)}`)
      .join(' ');
    const polyline = svgEl('polyline', {
      points: polyPoints,
      fill: 'none',
      stroke: '#2a7',
      'stroke-width': 2,
      class: 'trend-line',
    });
    svg.appendChild(polyline);
  }

  // Dots with titles.
  points.forEach((p, i) => {
    const isLast = i === n - 1;
    const dot = svgEl('circle', {
      cx: xFor(i),
      cy: yFor(p.planFidelity),
      r: isLast ? 4 : 2.5,
      fill: isLast ? '#175' : '#2a7',
      class: isLast ? 'trend-point trend-point-last' : 'trend-point',
    });
    const title = svgEl('title');
    title.textContent = t('chart.trendLine.cellTitle', {
      date: p.dateKey,
      pct: p.planFidelity.toFixed(1),
    });
    dot.appendChild(title);
    svg.appendChild(dot);
  });

  // Y-axis ticks (0%, 50%, 100%).
  for (const val of [0, 50, 100]) {
    const y = yFor(val);
    const tick = svgEl('text', {
      x: LEFT_MARGIN - 4,
      y: y + 3,
      'text-anchor': 'end',
      'font-size': 8,
      class: 'trend-axis-label',
    });
    tick.textContent = `${val}`;
    svg.appendChild(tick);
  }

  container.appendChild(svg);
}