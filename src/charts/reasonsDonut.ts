// src/charts/reasonsDonut.ts
import type { ReasonBucket } from '../analytics/reasons';
import { t } from '../i18n';
import type { Messages } from '../i18n';
import { REASON_COLORS } from './reasonColors';

function labelFor(reason: string): string {
  const key = `night.reason.${reason}`;
  const translated = t(key as keyof Messages);
  return translated === key ? reason : translated;
}
export function drawReasonsDonut(
  container: HTMLElement,
  breakdown: ReasonBucket[]
): void {
  const total = breakdown.reduce((sum, b) => sum + b.count, 0);
  if (total === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No unplanned activities to analyze';
    container.appendChild(empty);
    return;
  }

  // Top 6 + OTHER bucket
  const top = breakdown.slice(0, 6);
  const rest = breakdown.slice(6);
  const slices: Array<{ reason: string; count: number }> = [...top];
  if (rest.length > 0) {
    slices.push({
      reason: 'OTHER',
      count: rest.reduce((sum, b) => sum + b.count, 0),
    });
  }

  const size = 160;
  const stroke = 24;
  const radius = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * radius;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Unplanned reasons breakdown');

  let offset = 0;
  for (const slice of slices) {
    const frac = slice.count / total;
    const dash = circumference * frac;
    const gap = circumference - dash;

    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', String(cx));
    circle.setAttribute('cy', String(cy));
    circle.setAttribute('r', String(radius));
    circle.setAttribute('fill', 'none');
    circle.setAttribute(
      'stroke',
      REASON_COLORS[slice.reason] ?? '#757575'
    );
    circle.setAttribute('stroke-width', String(stroke));
    circle.setAttribute('stroke-dasharray', `${dash} ${gap}`);
    circle.setAttribute('stroke-dashoffset', String(-offset));
    circle.setAttribute(
      'transform',
      `rotate(-90 ${cx} ${cy})`
    );

    const title = document.createElementNS(ns, 'title');
    title.textContent = `${labelFor(slice.reason)}: ${
      slice.count
    } (${Math.round(frac * 100)}%)`;
    circle.appendChild(title);

    svg.appendChild(circle);
    offset += dash;
  }

  container.appendChild(svg);

  // Legend
  const legend = document.createElement('ul');
  legend.className = 'reasons-legend';
  for (const slice of slices) {
    const li = document.createElement('li');
    li.className = 'reasons-legend-item';

    const swatch = document.createElement('span');
    swatch.className = 'reasons-legend-swatch';
    swatch.style.backgroundColor =
      REASON_COLORS[slice.reason] ?? '#757575';
    li.appendChild(swatch);

    const text = document.createElement('span');
    text.textContent = `${labelFor(slice.reason)} (${slice.count})`;
    li.appendChild(text);

    legend.appendChild(li);
  }
  container.appendChild(legend);
}