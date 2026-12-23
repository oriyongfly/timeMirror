// src/charts/reasonArea.ts
import type { ReasonByHourRow } from '../analytics/analysisReasons';
import { REASON_COLORS } from './reasonColors';

export function drawReasonArea(
  container: HTMLElement,
  data: ReasonByHourRow[],
  metric: 'minutes' | 'count'
): void {
  // Flatten into per-hour totals per reason.
  const reasons = new Set<string>();
  const hourTotals = new Map<number, Map<string, number>>();

  for (const row of data) {
    let m = hourTotals.get(row.hour);
    if (!m) {
      m = new Map();
      hourTotals.set(row.hour, m);
    }
    for (const b of row.buckets) {
      reasons.add(b.reason);
      const val = metric === 'minutes' ? b.minutes : b.count;
      m.set(b.reason, (m.get(b.reason) ?? 0) + val);
    }
  }

  if (reasons.size === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No data in this range';
    container.appendChild(empty);
    return;
  }

  // Order reasons by total descending so largest is at the bottom.
  const reasonTotals = new Map<string, number>();
  for (const m of hourTotals.values()) {
    for (const [r, v] of m) {
      reasonTotals.set(r, (reasonTotals.get(r) ?? 0) + v);
    }
  }
  const orderedReasons = Array.from(reasonTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([r]) => r);

  // Compute max total per hour for Y scale.
  let maxTotal = 0;
  for (let h = 0; h < 24; h += 1) {
    const m = hourTotals.get(h);
    if (!m) continue;
    let t = 0;
    for (const v of m.values()) t += v;
    if (t > maxTotal) maxTotal = t;
  }
  if (maxTotal === 0) maxTotal = 1;

  const width = 360;
  const height = 160;
  const padL = 32;
  const padR = 8;
  const padT = 8;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xFor = (hour: number): number => padL + (hour / 23) * plotW;
  const yFor = (v: number): number =>
    padT + (1 - v / maxTotal) * plotH;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Unplanned reasons over the day');
  svg.style.maxWidth = '100%';
  svg.style.height = 'auto';

  // Cumulative stack per hour.
  const cumulative: number[] = new Array(24).fill(0);
  for (const reason of orderedReasons) {
    const topPts: string[] = [];
    const bottomPts: string[] = [];
    for (let h = 0; h < 24; h += 1) {
      const m = hourTotals.get(h);
      const v = m?.get(reason) ?? 0;
      const bottom = cumulative[h];
      const top = bottom + v;
      bottomPts.push(`${xFor(h)},${yFor(bottom)}`);
      topPts.push(`${xFor(h)},${yFor(top)}`);
      cumulative[h] = top;
    }
    const pathPts = [...bottomPts, ...topPts.reverse()].join(' ');
    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', pathPts);
    poly.setAttribute('fill', REASON_COLORS[reason] ?? '#757575');
    poly.setAttribute('fill-opacity', '0.8');
    const title = document.createElementNS(ns, 'title');
    title.textContent = reason;
    poly.appendChild(title);
    svg.appendChild(poly);
  }

  // X labels
  for (let h = 0; h < 24; h += 3) {
    const lbl = document.createElementNS(ns, 'text');
    lbl.setAttribute('x', String(xFor(h)));
    lbl.setAttribute('y', String(height - 6));
    lbl.setAttribute('text-anchor', 'middle');
    lbl.setAttribute('font-size', '9');
    lbl.setAttribute('fill', 'rgba(255,255,255,0.45)');
    lbl.textContent = String(h).padStart(2, '0');
    svg.appendChild(lbl);
  }

  container.appendChild(svg);
}