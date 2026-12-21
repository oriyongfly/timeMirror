// src/charts/weeklyHeatmap.ts
import type { DailySummary } from '../domain/types';
import { t } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

const CELL_W = 44;
const CELL_H = 22;
const LEFT_MARGIN = 28;
const TOP_MARGIN = 16;
const LEGEND_H = 26;
const MAX_DAYS = 7;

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

/** Map a 0–100 planFidelity value to a green shade. */
function fidelityColor(fidelity: number): string {
  const clamped = Math.max(0, Math.min(100, fidelity));
  // 0 → light grey-green, 100 → deep green.
  const lightness = 92 - (clamped / 100) * 60; // 92% → 32%
  const saturation = 20 + (clamped / 100) * 50; // 20% → 70%
  return `hsl(140, ${saturation}%, ${lightness}%)`;
}

/**
 * Render a simplified weekly heatmap into `container`.
 *
 * Columns are the most recent 7 days (by dateKey), rows are a single
 * planFidelity-colored cell per day — per-hour coloring requires Phase 9
 * data that DailySummary does not yet carry.
 */
export function drawWeeklyHeatmap(
  container: HTMLElement,
  summaries: DailySummary[]
): void {
  container.innerHTML = '';

  if (summaries.length < 2) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = t('chart.weeklyHeatmap.empty');
    container.appendChild(empty);
    return;
  }

  const sorted = [...summaries].sort((a, b) =>
    a.dateKey < b.dateKey ? -1 : a.dateKey > b.dateKey ? 1 : 0
  );
  const recent = sorted.slice(-MAX_DAYS);

  const viewW = LEFT_MARGIN + recent.length * CELL_W + 8;
  const viewH = TOP_MARGIN + CELL_H + LEGEND_H + 8;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${viewW} ${viewH}`,
    width: '100%',
    role: 'img',
    'aria-label': t('chart.weeklyHeatmap.ariaLabel'),
  });

  recent.forEach((summary, i) => {
    const x = LEFT_MARGIN + i * CELL_W;

    // Day label at the top.
    const dayLabel = svgEl('text', {
      x: x + CELL_W / 2,
      y: TOP_MARGIN - 4,
      'text-anchor': 'middle',
      'font-size': 8,
      class: 'heatmap-day',
    });
    dayLabel.textContent = summary.dateKey.slice(5); // MM-DD
    svg.appendChild(dayLabel);

    // Cell colored by planFidelity.
    const cell = svgEl('rect', {
      x,
      y: TOP_MARGIN,
      width: CELL_W - 2,
      height: CELL_H,
      fill: fidelityColor(summary.planFidelity),
      class: 'heatmap-cell',
    });
    const title = svgEl('title');
    title.textContent = t('chart.weeklyHeatmap.cellTitle', {
      date: summary.dateKey,
      pct: summary.planFidelity.toFixed(1),
    });
    cell.appendChild(title);
    svg.appendChild(cell);
  });

  // Legend strip: low → high gradient.
  const legendY = TOP_MARGIN + CELL_H + 8;
  const steps = 6;
  const swatchW = 14;

  for (let s = 0; s < steps; s += 1) {
    const pct = (s / (steps - 1)) * 100;
    const swatch = svgEl('rect', {
      x: LEFT_MARGIN + s * swatchW,
      y: legendY,
      width: swatchW,
      height: 10,
      fill: fidelityColor(pct),
      class: 'heatmap-legend-swatch',
    });
    svg.appendChild(swatch);
  }

  const lowLabel = svgEl('text', {
    x: LEFT_MARGIN - 2,
    y: legendY + 9,
    'text-anchor': 'end',
    'font-size': 8,
    class: 'heatmap-legend-label',
  });
  lowLabel.textContent = t('chart.weeklyHeatmap.legendLow');
  svg.appendChild(lowLabel);

  const highLabel = svgEl('text', {
    x: LEFT_MARGIN + steps * swatchW + 2,
    y: legendY + 9,
    'text-anchor': 'start',
    'font-size': 8,
    class: 'heatmap-legend-label',
  });
  highLabel.textContent = t('chart.weeklyHeatmap.legendHigh');
  svg.appendChild(highLabel);

  container.appendChild(svg);
}