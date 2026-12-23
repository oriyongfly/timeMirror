// src/charts/adherenceLine.ts
import type { HourlyAdherenceCell } from '../analytics/analysisHourly';

export function drawAdherenceLine(
  container: HTMLElement,
  data: HourlyAdherenceCell[]
): void {
  // Aggregate by hour: average adherence across weekdays with plannedMins > 0.
  const perHour = new Map<number, { total: number; count: number }>();
  for (const cell of data) {
    if (cell.adherence === null) continue;
    const agg = perHour.get(cell.hour) ?? { total: 0, count: 0 };
    agg.total += cell.adherence;
    agg.count += 1;
    perHour.set(cell.hour, agg);
  }

  const points: Array<{ hour: number; value: number }> = [];
  for (const [hour, agg] of perHour) {
    if (agg.count === 0) continue;
    points.push({ hour, value: agg.total / agg.count });
  }
  points.sort((a, b) => a.hour - b.hour);

  if (points.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No data in this range';
    container.appendChild(empty);
    return;
  }

  // 3-hour moving average
  const smooth: Array<{ hour: number; value: number }> = [];
  for (let i = 0; i < points.length; i += 1) {
    const win = points.slice(Math.max(0, i - 1), Math.min(points.length, i + 2));
    smooth.push({
      hour: points[i].hour,
      value: win.reduce((s, p) => s + p.value, 0) / win.length,
    });
  }

  const overallAvg =
    points.reduce((s, p) => s + p.value, 0) / points.length;

  const width = 360;
  const height = 140;
  const padL = 32;
  const padR = 8;
  const padT = 8;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const xFor = (hour: number): number =>
    padL + (hour / 23) * plotW;
  const yFor = (v: number): number =>
    padT + (1 - Math.max(0, Math.min(1, v))) * plotH;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('preserveAspectRatio', 'xMinYMin meet');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Adherence by hour');
  svg.style.maxWidth = '100%';
  svg.style.height = 'auto';

  // Baseline at overall average
  const baseline = document.createElementNS(ns, 'line');
  baseline.setAttribute('x1', String(padL));
  baseline.setAttribute('x2', String(width - padR));
  baseline.setAttribute('y1', String(yFor(overallAvg)));
  baseline.setAttribute('y2', String(yFor(overallAvg)));
  baseline.setAttribute('stroke', 'rgba(255,255,255,0.25)');
  baseline.setAttribute('stroke-dasharray', '4 3');
  baseline.setAttribute('stroke-width', '1');
  svg.appendChild(baseline);

  // Raw dots (faint)
  for (const p of points) {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', String(xFor(p.hour)));
    dot.setAttribute('cy', String(yFor(p.value)));
    dot.setAttribute('r', '2');
    dot.setAttribute('fill', 'rgba(46,125,50,0.25)');
    svg.appendChild(dot);
  }

  // Smoothed polyline
  if (smooth.length >= 2) {
    const pts = smooth
      .map((p) => `${xFor(p.hour)},${yFor(p.value)}`)
      .join(' ');
    const poly = document.createElementNS(ns, 'polyline');
    poly.setAttribute('points', pts);
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', '#2e7d32');
    poly.setAttribute('stroke-width', '2');
    svg.appendChild(poly);
  }

  // Hour labels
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