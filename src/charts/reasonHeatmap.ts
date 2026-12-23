// src/charts/reasonHeatmap.ts
import type { ReasonByHourRow } from '../analytics/analysisReasons';

const SCALE = ['rgba(255,255,255,0.06)', '#1b5e2033', '#43a04766', '#43a047', '#1b5e20'];

function colorFor(value: number, max: number): string {
  if (value <= 0) return SCALE[0];
  const idx = Math.min(
    SCALE.length - 1,
    Math.max(1, Math.ceil((value / max) * (SCALE.length - 1)))
  );
  return SCALE[idx];
}

export function drawReasonHeatmap(
  container: HTMLElement,
  data: ReasonByHourRow[],
  metric: 'minutes' | 'count'
): void {
  const reasons = new Set<string>();
  const matrix = new Map<string, Map<number, { count: number; minutes: number }>>();
  let maxVal = 0;

  for (const row of data) {
    for (const b of row.buckets) {
      reasons.add(b.reason);
      let m = matrix.get(b.reason);
      if (!m) {
        m = new Map();
        matrix.set(b.reason, m);
      }
      m.set(row.hour, { count: b.count, minutes: b.minutes });
      const v = metric === 'minutes' ? b.minutes : b.count;
      if (v > maxVal) maxVal = v;
    }
  }

  if (reasons.size === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No data in this range';
    container.appendChild(empty);
    return;
  }
  if (maxVal === 0) maxVal = 1;

  const reasonList = Array.from(reasons).sort((a, b) => {
    const ta = Array.from(matrix.get(a)?.values() ?? []).reduce(
      (s, v) => s + (metric === 'minutes' ? v.minutes : v.count),
      0
    );
    const tb = Array.from(matrix.get(b)?.values() ?? []).reduce(
      (s, v) => s + (metric === 'minutes' ? v.minutes : v.count),
      0
    );
    return tb - ta;
  });

  const cellW = 14;
  const cellH = 16;
  const labelW = 90;
  const headerH = 16;
  const width = labelW + 24 * cellW + 4;
  const height = headerH + reasonList.length * cellH + 4;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Reason by hour heatmap');
  svg.style.maxWidth = '100%';
  svg.style.height = 'auto';

  for (let h = 0; h < 24; h += 3) {
    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', String(labelW + h * cellW + cellW / 2));
    lbl.setAttribute('y', String(headerH - 3));
    lbl.setAttribute('text-anchor', 'middle');
    lbl.setAttribute('font-size', '9');
    lbl.setAttribute('fill', 'rgba(255,255,255,0.45)');
    lbl.textContent = String(h).padStart(2, '0');
    svg.appendChild(lbl);
  }

  reasonList.forEach((reason, ri) => {
    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', String(labelW - 4));
    label.setAttribute('y', String(headerH + ri * cellH + cellH - 4));
    label.setAttribute('text-anchor', 'end');
    label.setAttribute('font-size', '9');
    label.setAttribute('fill', 'rgba(255,255,255,0.65)');
    label.textContent = reason;
    svg.appendChild(label);

    for (let h = 0; h < 24; h += 1) {
      const cell = matrix.get(reason)?.get(h);
      const value = cell
        ? metric === 'minutes'
          ? cell.minutes
          : cell.count
        : 0;
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', String(labelW + h * cellW));
      rect.setAttribute('y', String(headerH + ri * cellH));
      rect.setAttribute('width', String(cellW - 1));
      rect.setAttribute('height', String(cellH - 1));
      rect.setAttribute('fill', colorFor(value, maxVal));
      const title = document.createElementNS(ns, 'title');
      title.textContent = `${reason} @ ${String(h).padStart(2, '0')}:00 — ${cell?.count ?? 0} entries, ${cell?.minutes ?? 0} mins`;
      rect.appendChild(title);
      svg.appendChild(rect);
    }
  });

  container.appendChild(svg);
}