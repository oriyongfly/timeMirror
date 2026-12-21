// src/charts/categoryBreakdown.ts
import type { CategoryBreakdown } from '../analytics/categories';
import { t } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

const VIEW_W = 400;
const LEFT_LABEL_X = 75;
const CHART_X = 80;
const CHART_W = 280;
const ROW_H = 36;
const BAR_H = 20;
const BAR_Y_OFFSET = 12;
const LABEL_Y_OFFSET = 22;
const TOP_N = 6;
const LABEL_MAX = 10;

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

function truncate(label: string, max: number): string {
  return label.length > max ? label.slice(0, max) : label;
}

/**
 * Render a horizontal bar breakdown of minutes per category into `container`.
 *
 * The top 6 categories (by totalMins, already sorted descending by
 * getCategoryBreakdown) are drawn as stacked planned/unplanned bars. A legend
 * sits below the bars, and a "and N more categories" note is added when the
 * input has more than 6 categories.
 */
export function drawCategoryBreakdown(
  container: HTMLElement,
  data: CategoryBreakdown[]
): void {
  container.innerHTML = '';

  const hasAnyTime = data.some((c) => c.totalMins > 0);
  if (data.length === 0 || !hasAnyTime) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = t('chart.common.empty');
    container.appendChild(empty);
    return;
  }

  const top = data.slice(0, TOP_N);
  const viewH = top.length * ROW_H + 20;

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_W} ${viewH}`,
    width: '100%',
    role: 'img',
    'aria-label': t('chart.categories.ariaLabel'),
  });

  const top3 = top
    .slice(0, 3)
    .map((c) => `${c.category} (${c.totalMins} mins)`)
    .join(', ');
  const desc = svgEl('desc');
  desc.textContent = t('chart.categories.desc', { top3 });
  svg.insertBefore(desc, svg.firstChild);

  const maxTotal = Math.max(1, ...top.map((c) => c.totalMins));

  top.forEach((cat, i) => {
    const rowY = i * ROW_H;
    const barY = rowY + BAR_Y_OFFSET;

    // Left-side category name label, right-aligned at x = 75.
    const nameLabel = svgEl('text', {
      x: LEFT_LABEL_X,
      y: rowY + LABEL_Y_OFFSET,
      'text-anchor': 'end',
      'font-size': 10,
      class: 'category-label',
    });
    nameLabel.textContent = truncate(cat.category, LABEL_MAX);
    svg.appendChild(nameLabel);

    const plannedW = (cat.plannedMins / maxTotal) * CHART_W;
    const unplannedW = (cat.unplannedMins / maxTotal) * CHART_W;

    // Planned segment.
    const plannedRect = svgEl('rect', {
      x: CHART_X,
      y: barY,
      width: Math.max(0, plannedW),
      height: BAR_H,
      class: 'bar-planned',
    });
    const plannedTitle = svgEl('title');
    plannedTitle.textContent = t('chart.categories.cellTitle', {
      category: cat.category,
      mins: cat.plannedMins,
    });
    plannedRect.appendChild(plannedTitle);
    svg.appendChild(plannedRect);

    // Unplanned segment, immediately after the planned segment.
    const unplannedRect = svgEl('rect', {
      x: CHART_X + plannedW,
      y: barY,
      width: Math.max(0, unplannedW),
      height: BAR_H,
      class: 'bar-unplanned',
    });
    const unplannedTitle = svgEl('title');
    unplannedTitle.textContent = t('chart.categories.cellTitleUnplanned', {
      category: cat.category,
      mins: cat.unplannedMins,
    });
    unplannedRect.appendChild(unplannedTitle);
    svg.appendChild(unplannedRect);

    // Total label at the right end of the full bar.
    const totalLabel = svgEl('text', {
      x: CHART_X + plannedW + unplannedW + 6,
      y: rowY + LABEL_Y_OFFSET,
      'text-anchor': 'start',
      'font-size': 10,
      class: 'category-total',
    });
    totalLabel.textContent = `${cat.totalMins}m`;
    svg.appendChild(totalLabel);
  });

  // Legend row at the bottom.
  const legendY = top.length * ROW_H + 4;

  const plannedSwatch = svgEl('rect', {
    x: CHART_X,
    y: legendY,
    width: 10,
    height: 10,
    class: 'bar-planned',
  });
  svg.appendChild(plannedSwatch);

  const plannedLegend = svgEl('text', {
    x: CHART_X + 14,
    y: legendY + 9,
    'font-size': 10,
    class: 'legend-label',
  });
  plannedLegend.textContent = t('common.planned');
  svg.appendChild(plannedLegend);

  const unplannedSwatch = svgEl('rect', {
    x: CHART_X + 80,
    y: legendY,
    width: 10,
    height: 10,
    class: 'bar-unplanned',
  });
  svg.appendChild(unplannedSwatch);

  const unplannedLegend = svgEl('text', {
    x: CHART_X + 94,
    y: legendY + 9,
    'font-size': 10,
    class: 'legend-label',
  });
  unplannedLegend.textContent = t('common.unplanned');
  svg.appendChild(unplannedLegend);

  container.appendChild(svg);

  // Visually hidden data table for screen readers.
  const table = document.createElement('table');
  table.className = 'sr-only';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const col of [
    t('chart.categories.colCategory'),
    t('chart.common.totalMins'),
    t('chart.categories.colPlannedMins'),
    t('chart.categories.colUnplannedMins'),
  ]) {
    const th = document.createElement('th');
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const cat of top) {
    const row = document.createElement('tr');

    const cellCategory = document.createElement('td');
    cellCategory.textContent = cat.category;

    const cellTotal = document.createElement('td');
    cellTotal.textContent = String(cat.totalMins);

    const cellPlanned = document.createElement('td');
    cellPlanned.textContent = String(cat.plannedMins);

    const cellUnplanned = document.createElement('td');
    cellUnplanned.textContent = String(cat.unplannedMins);

    row.appendChild(cellCategory);
    row.appendChild(cellTotal);
    row.appendChild(cellPlanned);
    row.appendChild(cellUnplanned);
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  container.appendChild(table);

  // "and N more categories" note when there are more than 6.
  if (data.length > TOP_N) {
    const more = document.createElement('p');
    more.className = 'chart-more';
    more.textContent = t('chart.categories.more', {
      count: data.length - TOP_N,
    });
    container.appendChild(more);
  }
}