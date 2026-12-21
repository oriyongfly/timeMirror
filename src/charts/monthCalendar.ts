// src/charts/monthCalendar.ts
import { buildMonthGrid } from '../analytics/month';
import { t } from '../i18n';

type MonthGrid = ReturnType<typeof buildMonthGrid>;

const SVG_NS = 'http://www.w3.org/2000/svg';
const WEEKDAY_INITIALS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

const CELL = 34;
const GAP = 4;
const HEADER_H = 22;
const LABEL_H = 26;
const LEGEND_H = 26;

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number> = {}
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function fidelityFill(fidelity: number, maxFidelity: number): string {
  const denom = Math.max(maxFidelity, 1);
  const t = Math.max(0, Math.min(1, fidelity / denom));
  // Light → dark green ramp.
  const r = Math.round(230 - t * 170);
  const g = Math.round(245 - t * 110);
  const b = Math.round(225 - t * 120);
  return `rgb(${r}, ${g}, ${b})`;
}

export function drawMonthCalendar(
  container: HTMLElement,
  grid: MonthGrid
): void {
  container.textContent = '';

  const weeks = grid.weeks;
  const cols = 7;
  const rows = weeks.length;

  let maxFidelity = 0;
  for (const week of weeks) {
    for (const cell of week) {
      if (!cell.outOfMonth) maxFidelity = Math.max(maxFidelity, cell.planFidelity);
    }
  }

  const gridW = cols * CELL + (cols - 1) * GAP;
  const gridH = rows * CELL + (rows - 1) * GAP;
  const width = gridW;
  const height = LABEL_H + HEADER_H + gridH + LEGEND_H;

  const svg = svgEl('svg', {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    role: 'img',
    'aria-label': t('chart.monthCalendar.ariaLabel', {
      month: grid.monthLabel,
    }),
  });

  // Month heading above the grid.
  const heading = svgEl('text', {
    x: 0,
    y: 16,
    'font-size': 14,
    'font-weight': 600,
  });
  heading.textContent = grid.monthLabel;
  svg.appendChild(heading);

  // Weekday initials.
  const headerY = LABEL_H + 14;
  WEEKDAY_INITIALS.forEach((label, col) => {
    const t = svgEl('text', {
      x: col * (CELL + GAP) + CELL / 2,
      y: headerY,
      'text-anchor': 'middle',
      'font-size': 11,
      fill: '#555',
    });
    t.textContent = label;
    svg.appendChild(t);
  });

  // Cells.
  const gridTop = LABEL_H + HEADER_H;
  const dataRows: Array<[string, string, string]> = [];

  weeks.forEach((week, rowIdx) => {
    week.forEach((cell, colIdx) => {
      const x = colIdx * (CELL + GAP);
      const y = gridTop + rowIdx * (CELL + GAP);

      if (cell.outOfMonth) {
        const placeholder = svgEl('rect', {
          x,
          y,
          width: CELL,
          height: CELL,
          rx: 4,
          fill: 'transparent',
          stroke: 'none',
        });
        svg.appendChild(placeholder);
        return;
      }

      const rect = svgEl('rect', {
        x,
        y,
        width: CELL,
        height: CELL,
        rx: 4,
      });

      if (cell.hasData) {
        rect.setAttribute('fill', fidelityFill(cell.planFidelity, maxFidelity));
        rect.setAttribute('stroke', '#7a8f7a');
        rect.setAttribute('stroke-width', '1');
      } else {
        // Data-less day: neutral stub with a dashed border so color is never
        // the sole signal.
        rect.setAttribute('fill', '#f3f3f3');
        rect.setAttribute('stroke', '#bbb');
        rect.setAttribute('stroke-width', '1');
        rect.setAttribute('stroke-dasharray', '3 2');
      }

      const title = svgEl('title');
      title.textContent = cell.hasData
        ? t('chart.monthCalendar.cellTitle', {
            date: cell.dateKey,
            pct: cell.planFidelity.toFixed(0),
          })
        : t('chart.monthCalendar.cellTitleNoData', { date: cell.dateKey });
      rect.appendChild(title);

      const desc = svgEl('desc');
      desc.textContent = cell.hasData
        ? t('chart.monthCalendar.cellDesc', {
            date: cell.dateKey,
            pct: cell.planFidelity.toFixed(0),
          })
        : t('chart.monthCalendar.cellDescNoData', { date: cell.dateKey });
      rect.appendChild(desc);

      svg.appendChild(rect);

      dataRows.push([
        cell.dateKey,
        cell.hasData ? cell.planFidelity.toFixed(0) : '',
        cell.hasData
          ? t('chart.monthCalendar.stateData')
          : t('chart.monthCalendar.stateNoData'),
      ]);
    });
  });

  // Legend strip with the fidelity gradient.
  const legendY = gridTop + gridH + 16;
  const legendLabel = svgEl('text', {
    x: 0,
    y: legendY + 4,
    'font-size': 10,
    fill: '#555',
  });
  legendLabel.textContent = t('chart.monthCalendar.legend');
  svg.appendChild(legendLabel);

  const steps = 5;
  const legendX = 52;
  const legendW = 14;
  for (let i = 0; i < steps; i += 1) {
    const t = i / (steps - 1);
    const f = t * Math.max(maxFidelity, 1);
    const swatch = svgEl('rect', {
      x: legendX + i * (legendW + 2),
      y: legendY - 8,
      width: legendW,
      height: 12,
      rx: 2,
      fill: fidelityFill(f, maxFidelity),
      stroke: '#7a8f7a',
      'stroke-width': '0.5',
    });
    svg.appendChild(swatch);
  }

  container.appendChild(svg);

  // Hidden data-table alternative for accessibility.
  const table = document.createElement('table');
  table.className = 'sr-only';
  table.hidden = true;
  table.dataset.role = 'month-calendar-table';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const h of [
    t('chart.common.date'),
    t('chart.executionBars.fidelity'),
    t('chart.monthCalendar.colState'),
  ]) {
    const th = document.createElement('th');
    th.textContent = h;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const [dateKey, fidelity, state] of dataRows) {
    const tr = document.createElement('tr');
    for (const value of [dateKey, fidelity, state]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  container.appendChild(table);
}