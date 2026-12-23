// src/charts/executionDonut.ts
import type { ExecutionResult } from '../analytics/execution';

const COLORS = {
  executed: '#2e7d32',
  partial: '#f9a825',
  missed: '#c62828',
} as const;

export function drawExecutionDonut(
  container: HTMLElement,
  breakdown: ExecutionResult
): void {
  // Derive executed / partial / missed minute totals from blocks.
  let executedMins = 0;
  let partialMins = 0;
  let missedMins = 0;
  for (const block of breakdown.blocks) {
    if (block.status === 'executed') executedMins += block.coveredMins;
    else if (block.status === 'partial') partialMins += block.coveredMins;
    else missedMins += Math.max(0, block.coveredMins);
  }

  const total = executedMins + partialMins + missedMins;

  if (total <= 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No plan minutes to show';
    container.appendChild(empty);
    return;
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
  svg.setAttribute('aria-label', 'Plan execution breakdown');

  const slices: Array<{
    label: string;
    mins: number;
    color: string;
  }> = [
    { label: 'Executed', mins: executedMins, color: COLORS.executed },
    { label: 'Partial', mins: partialMins, color: COLORS.partial },
    { label: 'Missed', mins: missedMins, color: COLORS.missed },
  ];

  let offset = 0;
  for (const slice of slices) {
    if (slice.mins <= 0) continue;
    const frac = slice.mins / total;
    const dash = circumference * frac;
    const gap = circumference - dash;

    const circle = document.createElementNS(ns, 'circle');
    circle.setAttribute('cx', String(cx));
    circle.setAttribute('cy', String(cy));
    circle.setAttribute('r', String(radius));
    circle.setAttribute('fill', 'none');
    circle.setAttribute('stroke', slice.color);
    circle.setAttribute('stroke-width', String(stroke));
    circle.setAttribute('stroke-dasharray', `${dash} ${gap}`);
    circle.setAttribute('stroke-dashoffset', String(-offset));
    circle.setAttribute(
      'transform',
      `rotate(-90 ${cx} ${cy})`
    );

    const title = document.createElementNS(ns, 'title');
    title.textContent = `${slice.label}: ${Math.round(slice.mins)}m (${Math.round(
      frac * 100
    )}%)`;
    circle.appendChild(title);

    svg.appendChild(circle);
    offset += dash;
  }

  const pct = Math.round((executedMins / total) * 100);
  const text = document.createElementNS(ns, 'text');
  text.setAttribute('x', String(cx));
  text.setAttribute('y', String(cy));
  text.setAttribute('text-anchor', 'middle');
  text.setAttribute('dominant-baseline', 'central');
  text.setAttribute('font-size', '28');
  text.setAttribute('fill', 'currentColor');
  text.textContent = `${pct}%`;
  svg.appendChild(text);

  container.appendChild(svg);
}