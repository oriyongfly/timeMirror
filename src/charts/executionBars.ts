// src/charts/executionBars.ts
import type { WeekDayBar } from '../analytics/week';
import { t } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

const VIEW_W = 400;
const VIEW_H = 200;
const PADDING_LEFT = 24;
const PADDING_RIGHT = 24;
const PADDING_TOP = 16;
const PADDING_BOTTOM = 32;
const PLOT_W = VIEW_W - PADDING_LEFT - PADDING_RIGHT;
const PLOT_H = VIEW_H - PADDING_TOP - PADDING_BOTTOM;
const BASELINE_Y = PADDING_TOP + PLOT_H;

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

function weekdayLetter(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return '?';
  const [y, m, d] = parts;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return ['S', 'M', 'T', 'W', 'T', 'F', 'S'][day];
}

/**
 * Render seven vertical execution bars, one per day, into `container`.
 *
 * Bar height maps planFidelity (0–100) onto the plot height. Days without
 * data render a flat baseline stub in a muted style with a title noting
 * "no data", so no-data is visually distinct from a 0% bar.
 */
export function drawExecutionBars(
  container: HTMLElement,
  days: WeekDayBar[]
): void {
  container.innerHTML = '';

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_W} ${VIEW_H}`,
    width: '100%',
    role: 'img',
    'aria-label': t('chart.executionBars.ariaLabel'),
  });

  const joined = days
    .map((d) =>
      d.hasData
        ? `${d.dateKey} ${d.planFidelity.toFixed(0)}%`
        : `${d.dateKey} no data`
    )
    .join(', ');

  const desc = svgEl('desc');
  desc.textContent = t('chart.executionBars.desc', { days: joined });
  svg.insertBefore(desc, svg.firstChild);

  const maxFidelity = Math.max(1, ...days.map((d) => d.planFidelity));

  const gap = 8;
  const count = Math.max(1, days.length);
  const barW = Math.max(8, (PLOT_W - gap * (count - 1)) / count);

  // Baseline.
  const baseline = svgEl('line', {
    x1: PADDING_LEFT,
    y1: BASELINE_Y,
    x2: VIEW_W - PADDING_RIGHT,
    y2: BASELINE_Y,
    stroke: 'rgba(255,255,255,0.2)',
    'stroke-width': 1,
    class: 'execution-baseline',
  });
  svg.appendChild(baseline);

  days.forEach((day, index) => {
    const x = PADDING_LEFT + index * (barW + gap);
    const weekday = weekdayLetter(day.dateKey);

    let barHeight: number;
    let barClass: string;
    let titleText: string;

    if (!day.hasData) {
      barHeight = 2; // flat stub
      barClass = 'execution-bar execution-bar-empty';
      titleText = t('chart.executionBars.cellTitleNoData', {
        date: day.dateKey,
        weekday,
      });
    } else {
      barHeight = (day.planFidelity / maxFidelity) * PLOT_H;
      barClass = 'execution-bar execution-bar-data';
      titleText = t('chart.executionBars.cellTitle', {
        date: day.dateKey,
        weekday,
        pct: day.planFidelity.toFixed(0),
      });
    }

    const rect = svgEl('rect', {
      x,
      y: BASELINE_Y - barHeight,
      width: barW,
      height: Math.max(0, barHeight),
      class: barClass,
    });
    const title = svgEl('title');
    title.textContent = titleText;
    rect.appendChild(title);
    svg.appendChild(rect);

    const label = svgEl('text', {
      x: x + barW / 2,
      y: BASELINE_Y + 18,
      'text-anchor': 'middle',
      'font-size': 10,
      class: 'execution-label',
    });
    label.textContent = weekday;
    svg.appendChild(label);
  });

  container.appendChild(svg);

  // Visually hidden data table.
  const table = document.createElement('table');
  table.className = 'sr-only';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const col of [t('chart.common.date'), t('chart.executionBars.fidelity')]) {
    const th = document.createElement('th');
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const day of days) {
    const row = document.createElement('tr');

    const cellDate = document.createElement('td');
    cellDate.textContent = day.dateKey;

    const cellFidelity = document.createElement('td');
    cellFidelity.textContent = day.hasData
      ? `${day.planFidelity.toFixed(0)}%`
      : t('chart.common.noData');

    row.appendChild(cellDate);
    row.appendChild(cellFidelity);
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  container.appendChild(table);
}