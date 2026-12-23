import type { WaterfallBar } from '../analytics/waterfall';

const SVG_NS = 'http://www.w3.org/2000/svg';

const VIEW_W = 400;
const VIEW_H = 240;
const LEFT_MARGIN = 40;
const BASELINE_Y = 180;
const BAR_AREA_H = 160;
const DEFAULT_BAR_W = 50;
const DEFAULT_GAP = 10;
const BASE_LABEL_MAX = 7;
const CROWDED_LABEL_MAX = 5;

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
 * Render a deviation waterfall into `container`.
 *
 * Layout: bars sit left-to-right starting at x = 40. Start and end bars rise
 * above the baseline (y = 180); loss bars with negative values extend below
 * it. The Y scale maps the largest absolute bar value to 160 px.
 */
export function drawWaterfall(
  container: HTMLElement,
  data: WaterfallBar[]
): void {
  container.innerHTML = '';

  if (data.length < 2) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No data yet';
    container.appendChild(empty);
    return;
  }

  const svg = svgEl('svg', {
    viewBox: `0 0 ${VIEW_W} ${VIEW_H}`,
    width: '100%',
    role: 'img',
    'aria-label': 'Deviation waterfall',
  });

  const startBarForDesc = data[0];
  const endBarForDesc = data[data.length - 1];
  const lossBarsForDesc = data.slice(1, -1);

  const desc = svgEl('desc');
  desc.textContent =
    `Deviation waterfall: planned ${startBarForDesc.value} mins, ` +
    `${lossBarsForDesc.length} loss categories, executed ${endBarForDesc.value} mins.`;
  svg.insertBefore(desc, svg.firstChild);

  const maxValue = Math.max(
    1,
    ...data.map((b) => Math.abs(b.value))
  );

  const crowded = data.length > 6;
  const barWidth = crowded ? 28 : DEFAULT_BAR_W;
  const gap = crowded ? 6 : DEFAULT_GAP;
  const labelMax = crowded ? CROWDED_LABEL_MAX : BASE_LABEL_MAX;

  // Horizontal baseline across the chart.
  const baseline = svgEl('line', {
    x1: 0,
    y1: BASELINE_Y,
    x2: VIEW_W,
    y2: BASELINE_Y,
    class: 'waterfall-baseline',
    stroke: 'rgba(255,255,255,0.2)',
    'stroke-width': 1,
  });
  svg.appendChild(baseline);

  data.forEach((bar, index) => {
    const x = LEFT_MARGIN + index * (barWidth + gap);
    const absHeight = (Math.abs(bar.value) / maxValue) * BAR_AREA_H;

    const isStart = index === 0;
    const isEnd = index === data.length - 1;
    const isLoss = bar.value < 0;

    let kindClass: string;
    if (isStart) kindClass = 'bar-start';
    else if (isEnd) kindClass = 'bar-end';
    else kindClass = 'bar-loss';

    let rectY: number;
    let rectH: number;

    if (isEnd && isLoss) {
      // Negative end bar: clip visually at the baseline, keep the label signed.
      rectY = BASELINE_Y;
      rectH = 0;
    } else if (isLoss) {
      // Loss bars extend downward from the baseline.
      rectY = BASELINE_Y;
      rectH = absHeight;
    } else {
      // Start/end/positive bars rise above the baseline.
      rectY = BASELINE_Y - absHeight;
      rectH = absHeight;
    }

    const displayLabel =
      bar.kind === 'loss'
        ? bar.category
        : bar.kind === 'start'
        ? 'Planned'
        : 'Executed';

    const rect = svgEl('rect', {
      x,
      y: rectY,
      width: barWidth,
      height: Math.max(0, rectH),
      class: kindClass,
    });

    const title = svgEl('title');
    title.textContent = `${displayLabel}: ${bar.value} mins`;
    rect.appendChild(title);
    svg.appendChild(rect);

    // Category label below the baseline.
    const label = svgEl('text', {
      x: x + barWidth / 2,
      y: BASELINE_Y + 22,
      'text-anchor': 'middle',
      class: 'waterfall-label',
      'font-size': 10,
    });
    label.textContent = truncate(displayLabel, labelMax);
    svg.appendChild(label);

    // Value label above the bar (or above the baseline for a clipped end bar).
    const valueY = isLoss ? BASELINE_Y + 14 : rectY - 4;
    const valueLabel = svgEl('text', {
      x: x + barWidth / 2,
      y: valueY,
      'text-anchor': 'middle',
      class: 'waterfall-value',
      'font-size': 10,
    });
    valueLabel.textContent = `${bar.value}m`;
    svg.appendChild(valueLabel);
  });

  container.appendChild(svg);
    // Visually hidden data table for screen readers.
  const table = document.createElement('table');
  table.className = 'sr-only';

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const col of ['Category', 'Minutes']) {
    const th = document.createElement('th');
    th.textContent = col;
    headRow.appendChild(th);
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');
  for (const bar of data) {
    const displayLabel =
      bar.kind === 'loss'
        ? bar.category
        : bar.kind === 'start'
        ? 'Planned'
        : 'Executed';
    const row = document.createElement('tr');
    const cellLabel = document.createElement('td');
    cellLabel.textContent = displayLabel;
    const cellValue = document.createElement('td');
    cellValue.textContent = String(bar.value);
    row.appendChild(cellLabel);
    row.appendChild(cellValue);
    tbody.appendChild(row);
  }
  table.appendChild(tbody);
  container.appendChild(table);
}