// src/charts/gantt.ts
import type { GanttBar } from '../analytics/gantt';
import { t } from '../i18n';

const SVG_NS = 'http://www.w3.org/2000/svg';

const VIEW_W = 400;
const VIEW_H = 100;
const LEFT_MARGIN = 40;
const TIMELINE_W = 360;
const BAR_Y = 20;
const BAR_H = 40;
const TICK_Y1 = 60;
const TICK_Y2 = 68;
const TICK_LABEL_Y = 82;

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

function formatHour(mins: number): string {
  const hour = Math.floor(mins / 60);
  const minute = mins % 60;
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Render a daily activity timeline into `container`.
 *
 * The timeline spans `windowStartMins`–`windowEndMins` (minutes from midnight)
 * mapped onto 360 px starting at x = 40. Planned and unplanned bars are drawn
 * as rectangles; gap bars use a dashed stroke. Hour ticks and labels sit below
 * the timeline, and a border outlines the full chart area.
 */
export function drawGantt(
  container: HTMLElement,
  data: GanttBar[],
  windowStartMins = 480,
  windowEndMins = 1200
): void {
  container.innerHTML = '';

  if (data.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = t('chart.common.empty');
    container.appendChild(empty);
    return;
  }

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_W} ${VIEW_H}`,
    width: '100%',
    role: 'img',
    'aria-label': t('chart.gantt.ariaLabel'),
    overflow: 'hidden',
  });

  const gapCount = data.filter((b) => b.type === 'gap').length;
  const gapSuffix =
    gapCount > 0
      ? t('chart.gantt.descGaps', { gaps: gapCount })
      : t('chart.gantt.descNoGaps');

  const desc = svgEl('desc');
  desc.textContent = t('chart.gantt.desc', {
    count: data.length,
    start: formatHour(windowStartMins),
    end: formatHour(windowEndMins),
    gaps: gapSuffix,
  });
  svg.insertBefore(desc, svg.firstChild);

  const windowWidth = Math.max(1, windowEndMins - windowStartMins);
  const minsToX = (mins: number): number =>
    LEFT_MARGIN + ((mins - windowStartMins) / windowWidth) * TIMELINE_W;

  // Border rectangle outlining the timeline area.
  const border = svgEl('rect', {
    x: LEFT_MARGIN,
    y: BAR_Y,
    width: TIMELINE_W,
    height: BAR_H,
    fill: 'none',
    stroke: 'rgba(255,255,255,0.2)',
    'stroke-width': 1,
    class: 'gantt-border',
  });
  svg.appendChild(border);

  // Hour tick marks and labels.
  const firstHour = Math.ceil(windowStartMins / 60);
  const lastHour = Math.floor(windowEndMins / 60);
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const x = minsToX(hour * 60);
    if (x < LEFT_MARGIN || x > LEFT_MARGIN + TIMELINE_W) continue;

    const tick = svgEl('line', {
      x1: x,
      y1: TICK_Y1,
      x2: x,
      y2: TICK_Y2,
      stroke: 'rgba(255,255,255,0.2)',
      'stroke-width': 1,
      class: 'gantt-tick',
    });
    svg.appendChild(tick);

    const label = svgEl('text', {
      x,
      y: TICK_LABEL_Y,
      'text-anchor': 'middle',
      'font-size': 8,
      class: 'gantt-hour',
    });
    label.textContent = String(hour);
    svg.appendChild(label);
  }

  // Bars.
  for (const bar of data) {
    const barStart = bar.startMins;
    const barEnd = bar.startMins + bar.durationMins;

    // Clamp to the window.
    const clampedStart = Math.max(barStart, windowStartMins);
    const clampedEnd = Math.min(barEnd, windowEndMins);

    let x = minsToX(clampedStart);
    let width = ((clampedEnd - clampedStart) / windowWidth) * TIMELINE_W;

    if (bar.durationMins === 0) {
      // Minimum visible width for a zero-duration entry.
      width = 1;
    } else if (width < 1) {
      width = 1;
    }

    // If the bar starts before the window, reduce width to fit.
    if (barStart < windowStartMins) {
      const overflowMins = windowStartMins - barStart;
      const overflowPx = (overflowMins / windowWidth) * TIMELINE_W;
      width = Math.max(1, width - overflowPx);
      x = LEFT_MARGIN;
    }

    // If the bar ends past the window, clamp its right edge.
    const rightEdge = LEFT_MARGIN + TIMELINE_W;
    if (x + width > rightEdge) {
      width = Math.max(1, rightEdge - x);
    }

    let barClass: string;
    if (bar.type === 'gap') barClass = 'gantt-gap';
    else if (bar.planned) barClass = 'gantt-planned';
    else barClass = 'gantt-unplanned';

    const rect = svgEl('rect', {
      x,
      y: BAR_Y,
      width,
      height: BAR_H,
      class: barClass,
    });

    if (bar.type === 'gap') {
      rect.setAttribute('stroke-dasharray', '3 2');
      rect.setAttribute('stroke', 'rgba(255,255,255,0.25)');
    }

    const title = svgEl('title');
    if (bar.type === 'gap') {
      title.textContent = t('chart.gantt.gapTitle', {
        label: bar.label,
        mins: bar.durationMins,
      });
    } else {
      title.textContent = t('chart.gantt.barTitle', {
        label: bar.label,
        mins: bar.durationMins,
        status: bar.planned ? t('common.planned') : t('common.unplanned'),
      });
    }
    rect.appendChild(title);
    svg.appendChild(rect);
  }

  container.appendChild(svg);

  // Visually hidden data table for screen readers (gap bars excluded).
  const table = document.createElement('table');
  table.className = 'sr-only';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const col of [
    t('chart.gantt.colActivity'),
    t('chart.gantt.colStart'),
    t('chart.gantt.colDuration'),
    t('chart.gantt.colType'),
  ]) {
    const th = document.createElement('th');
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const bar of data) {
    if (bar.type === 'gap') continue;
    const row = document.createElement('tr');

    const cellActivity = document.createElement('td');
    cellActivity.textContent = bar.label;

    const cellStart = document.createElement('td');
    cellStart.textContent = formatHour(bar.startMins);

    const cellDuration = document.createElement('td');
    cellDuration.textContent = t('chart.common.mins', {
      mins: bar.durationMins,
    });

    const cellType = document.createElement('td');
    cellType.textContent = bar.planned
      ? t('common.planned')
      : t('common.unplanned');

    row.appendChild(cellActivity);
    row.appendChild(cellStart);
    row.appendChild(cellDuration);
    row.appendChild(cellType);
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  container.appendChild(table);
}