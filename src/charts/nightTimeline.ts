// src/charts/nightTimeline.ts
import type { PlanBlock, RealityEntry } from '../domain/types';

export function drawNightTimeline(
  container: HTMLElement,
  plan: PlanBlock[],
  reality: RealityEntry[]
): void {
  if (plan.length === 0 && reality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = 'No planned or captured activity to show';
    container.appendChild(empty);
    return;
  }

  const colWidth = 24;
  const rowHeight = 28;
  const labelWidth = 72;
  const width = labelWidth + 24 * colWidth;
  const height = rowHeight * 2 + 24;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', '24-hour planned vs captured timeline');

  // Hour grid
  for (let h = 0; h < 24; h += 1) {
    const x = labelWidth + h * colWidth;
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', String(x));
    line.setAttribute('x2', String(x));
    line.setAttribute('y1', '0');
    line.setAttribute('y2', String(height));
    line.setAttribute('stroke', 'rgba(255,255,255,0.1)');
    line.setAttribute('stroke-width', '1');
    svg.appendChild(line);

    if (h % 3 === 0) {
      const lbl = document.createElementNS(ns, 'text');
      lbl.setAttribute('x', String(x + 2));
      lbl.setAttribute('y', String(height - 4));
      lbl.setAttribute('font-size', '9');
      lbl.setAttribute('fill', 'rgba(255,255,255,0.45)');
      lbl.textContent = String(h).padStart(2, '0');
      svg.appendChild(lbl);
    }
  }

  // Row labels
  const planLabel = document.createElementNS(ns, 'text');
  planLabel.setAttribute('x', '4');
  planLabel.setAttribute('y', String(20));
  planLabel.setAttribute('font-size', '11');
  planLabel.setAttribute('fill', 'currentColor');
  planLabel.textContent = 'Planned';
  svg.appendChild(planLabel);

  const captureLabel = document.createElementNS(ns, 'text');
  captureLabel.setAttribute('x', '4');
  captureLabel.setAttribute('y', String(20 + rowHeight));
  captureLabel.setAttribute('font-size', '11');
  captureLabel.setAttribute('fill', 'currentColor');
  captureLabel.textContent = 'Captured';
  svg.appendChild(captureLabel);

  // Helpers
  const dayStart = (entry: { startTimestamp: number }): number => {
    const d = new Date(entry.startTimestamp);
    return Date.UTC(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate()
    );
  };

  const toX = (ts: number, dayBase: number): number => {
    const mins = (ts - dayBase) / 60_000;
    const clamped = Math.max(0, Math.min(1440, mins));
    return labelWidth + (clamped / 60) * colWidth;
  };

  const widthFor = (endTs: number, dayBase: number): number => {
    const mins = Math.max(
      0,
      Math.min(1440, (endTs - dayBase) / 60_000)
    );
    return (mins / 60) * colWidth;
  };

  // Determine day base from the first available timestamp.
  const referenceTs =
    plan[0]?.startTimestamp ??
    reality[0]?.startTimestamp ??
    Date.now();
  const dayBase = dayStart({ startTimestamp: referenceTs });

  const hasMatchingReality = (block: PlanBlock): boolean => {
    for (const entry of reality) {
      if (entry.linkedPlanBlockId === block.id) return true;
      const overlaps =
        entry.startTimestamp <
          block.startTimestamp + block.durationMins * 60_000 &&
        entry.endTimestamp > block.startTimestamp;
      if (overlaps && entry.category === block.category) return true;
    }
    return false;
  };

  // Planned row
  for (const block of plan) {
    const endTs = block.startTimestamp + block.durationMins * 60_000;
    const x = toX(block.startTimestamp, dayBase);
    const w = widthFor(endTs, dayBase);
    const matched = hasMatchingReality(block);

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', '6');
    rect.setAttribute('width', String(Math.max(2, w)));
    rect.setAttribute('height', String(rowHeight - 12));
    rect.setAttribute('fill', matched ? 'rgba(46,125,50,0.08)' : 'rgba(198,40,40,0.15)');
    rect.setAttribute('stroke', matched ? '#2e7d32' : '#c62828');
    rect.setAttribute('stroke-width', '1');

    const title = document.createElementNS(ns, 'title');
    title.textContent = `${block.label} (${block.durationMins}m)`;
    rect.appendChild(title);

    svg.appendChild(rect);
  }

  // Captured row
  for (const entry of reality) {
    const x = toX(entry.startTimestamp, dayBase);
    const w = widthFor(entry.endTimestamp, dayBase);
    const matchedPlan = plan.find(
      (b) =>
        entry.linkedPlanBlockId === b.id ||
        (entry.category === b.category &&
          entry.startTimestamp <
            b.startTimestamp + b.durationMins * 60_000 &&
          entry.endTimestamp > b.startTimestamp)
    );

    const fill = matchedPlan
      ? 'rgba(46,125,50,0.55)'
      : 'rgba(249,168,37,0.55)';

    const rect = document.createElementNS(ns, 'rect');
    rect.setAttribute('x', String(x));
    rect.setAttribute('y', String(6 + rowHeight));
    rect.setAttribute('width', String(Math.max(2, w)));
    rect.setAttribute('height', String(rowHeight - 12));
    rect.setAttribute('fill', fill);
    rect.setAttribute('stroke', matchedPlan ? '#2e7d32' : '#f9a825');
    rect.setAttribute('stroke-width', '1');

    const title = document.createElementNS(ns, 'title');
    const mins = (entry.endTimestamp - entry.startTimestamp) / 60_000;
    title.textContent = `${entry.description} (${Math.round(mins)}m)`;
    rect.appendChild(title);

    svg.appendChild(rect);
  }

  container.appendChild(svg);
}