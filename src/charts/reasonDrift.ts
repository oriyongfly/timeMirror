// src/charts/reasonDrift.ts
import type { WeeklyShareRow } from '../analytics/analysisDrift';
import { REASON_COLORS } from './reasonColors';

export function drawReasonDrift(
  container: HTMLElement,
  data: WeeklyShareRow[]
): void {
  if (data.length < 2) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'Need at least 2 weeks of data';
    container.appendChild(empty);
    return;
  }

  // Collect all reasons across weeks, pick top 5 by total, add 'Other'.
  const totals = new Map<string, number>();
  for (const w of data) {
    for (const [r, share] of Object.entries(w.shares)) {
      totals.set(r, (totals.get(r) ?? 0) + share);
    }
  }
  const top5 = Array.from(totals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([r]) => r);

  const width = 360;
  const height = 160;
  const padL = 32;
  const padR = 8;
  const padT = 8;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xFor = (i: number): number =>
    padL + (i / (data.length - 1)) * plotW;
  const yFor = (v: number): number =>
    padT + (1 - Math.max(0, Math.min(1, v))) * plotH;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Reason share drift by week');
  svg.style.maxWidth = '100%';
  svg.style.height = 'auto';

  const drawSeries = (
    getValue: (w: WeeklyShareRow) => number | null,
    color: string
  ): void => {
    const pts: string[] = [];
    for (let i = 0; i < data.length; i += 1) {
      const v = getValue(data[i]);
      if (v === null) continue;
      pts.push(`${xFor(i)},${yFor(v)}`);
    }
    if (pts.length >= 2) {
      const poly = document.createElementNS(ns, 'polyline');
      poly.setAttribute('points', pts.join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', color);
      poly.setAttribute('stroke-width', '2');
      svg.appendChild(poly);
    }
    for (let i = 0; i < data.length; i += 1) {
      const v = getValue(data[i]);
      if (v === null) continue;
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', String(xFor(i)));
      dot.setAttribute('cy', String(yFor(v)));
      dot.setAttribute('r', '2.5');
      dot.setAttribute('fill', color);
      svg.appendChild(dot);
    }
  };

  for (const reason of top5) {
    drawSeries(
      (w) => (w.total < 3 ? null : w.shares[reason] ?? 0),
      REASON_COLORS[reason] ?? '#757575'
    );
  }
  // Other
  drawSeries((w) => {
    if (w.total < 3) return null;
    let other = 0;
    for (const [r, s] of Object.entries(w.shares)) {
      if (!top5.includes(r)) other += s;
    }
    return other;
  }, '#9e9e9e');

  container.appendChild(svg);
}