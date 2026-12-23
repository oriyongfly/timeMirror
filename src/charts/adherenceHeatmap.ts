// src/charts/adherenceHeatmap.ts
import type { HourlyAdherenceCell } from '../analytics/analysisHourly';

const LOW_CONFIDENCE_THRESHOLD = 5;

function classFor(adherence: number | null, lowConf: boolean): string {
  let base: string;
  if (adherence === null) base = 'adh-null';
  else if (adherence <= 0.01) base = 'adh-bad';
  else if (adherence <= 0.25) base = 'adh-low';
  else if (adherence <= 0.75) base = 'adh-mid';
  else base = 'adh-good';
  return lowConf ? `${base} adh-low-conf` : base;
}

export function drawAdherenceHeatmap(
  container: HTMLElement,
  data: HourlyAdherenceCell[]
): void {
  if (data.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No data in this range';
    container.appendChild(empty);
    return;
  }

  const cellW = 18;
  const cellH = 14;
  const labelW = 28;
  const headerH = 14;
  const width = labelW + 7 * cellW + 4;
  const height = headerH + 24 * cellH + 4;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Hourly adherence heatmap');
  svg.style.maxWidth = '100%';
  svg.style.height = 'auto';

  // Defs: hatch pattern for low-confidence cells (referenced via CSS class).
  const defs = document.createElementNS(ns, 'defs');
  const pattern = document.createElementNS(ns, 'pattern');
  pattern.setAttribute('id', 'low-conf-hatch');
  pattern.setAttribute('width', '4');
  pattern.setAttribute('height', '4');
  pattern.setAttribute('patternUnits', 'userSpaceOnUse');
  pattern.setAttribute('patternTransform', 'rotate(45)');
  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', '4');
  bg.setAttribute('height', '4');
  bg.setAttribute('fill', 'transparent');
  pattern.appendChild(bg);
  const line = document.createElementNS(ns, 'line');
  line.setAttribute('x1', '0');
  line.setAttribute('y1', '0');
  line.setAttribute('x2', '0');
  line.setAttribute('y2', '4');
  line.setAttribute('stroke', 'rgba(255,255,255,0.15)');
  line.setAttribute('stroke-width', '1');
  pattern.appendChild(line);
  defs.appendChild(pattern);
  svg.appendChild(defs);

  // Weekday headers
  const dayLabels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  for (let w = 0; w < 7; w += 1) {
    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', String(labelW + w * cellW + cellW / 2));
    lbl.setAttribute('y', String(headerH - 2));
    lbl.setAttribute('text-anchor', 'middle');
    lbl.setAttribute('font-size', '9');
    lbl.setAttribute('fill', 'rgba(255,255,255,0.5)');
    lbl.textContent = dayLabels[w];
    svg.appendChild(lbl);
  }

  const byKey = new Map<string, HourlyAdherenceCell>();
  for (const cell of data) {
    byKey.set(`${cell.weekday}-${cell.hour}`, cell);
  }

  for (let h = 0; h < 24; h += 1) {
    const rowLabel = document.createElementNS(ns, 'text');
    rowLabel.setAttribute('x', String(labelW - 4));
    rowLabel.setAttribute('y', String(headerH + h * cellH + cellH - 3));
    rowLabel.setAttribute('text-anchor', 'end');
    rowLabel.setAttribute('font-size', '9');
    rowLabel.setAttribute('fill', 'rgba(255,255,255,0.5)');
    rowLabel.textContent = String(h).padStart(2, '0');
    svg.appendChild(rowLabel);

    for (let w = 0; w < 7; w += 1) {
      const cell = byKey.get(`${w}-${h}`);
      const adherence = cell ? cell.adherence : null;
      const samples = cell ? cell.samples : 0;
      const lowConf = samples < LOW_CONFIDENCE_THRESHOLD;

      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', String(labelW + w * cellW));
      rect.setAttribute('y', String(headerH + h * cellH));
      rect.setAttribute('width', String(cellW - 1));
      rect.setAttribute('height', String(cellH - 1));
      rect.setAttribute(
        'class',
        cell
          ? classFor(adherence, lowConf)
          : classFor(null, false)
      );

      const title = document.createElementNS(ns, 'title');
      const adhText =
        adherence === null ? 'no data' : `${Math.round(adherence * 100)}%`;
      title.textContent = `${dayLabels[w]} ${String(h).padStart(2, '0')}:00 — ${adhText} (${samples} samples)`;
      rect.appendChild(title);

      svg.appendChild(rect);
    }
  }

  container.appendChild(svg);
}