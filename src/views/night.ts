import type { AppState } from '../domain/types';
import { buildNightData, generateVerdict } from '../analytics/verdict';
import { generateWaterfallData } from '../analytics/waterfall';
import { generateGanttData } from '../analytics/gantt';
import { getCategoryBreakdown } from '../analytics/categories';
import { drawWaterfall } from '../charts/waterfall';
import { drawGantt } from '../charts/gantt';
import { drawCategoryBreakdown } from '../charts/categoryBreakdown';

export function renderNight(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-night');
  if (!container) return;

  container.textContent = '';

  if (state.reality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'Log some entries during the day to see your review.';
    container.appendChild(empty);
    return;
  }

  // ----- Verdict -----
  const nightData = buildNightData(state.plan, state.reality);
  const verdict = generateVerdict(nightData);

  const verdictSection = document.createElement('section');
  verdictSection.className = 'night-verdict';

  const verdictTitle = document.createElement('h2');
  verdictTitle.textContent = 'Verdict';
  verdictSection.appendChild(verdictTitle);

  for (const line of [
    verdict.plannedLine,
    verdict.timeSinkLine,
    verdict.productiveHourLine,
    verdict.distractionLine,
  ]) {
    const p = document.createElement('p');
    p.textContent = line;
    verdictSection.appendChild(p);
  }
  container.appendChild(verdictSection);

  // ----- Waterfall -----
  const waterfallSection = document.createElement('section');
  waterfallSection.className = 'night-waterfall';
  const wfTitle = document.createElement('h2');
  wfTitle.textContent = 'Deviation Waterfall';
  waterfallSection.appendChild(wfTitle);
  const wfCanvas = document.createElement('canvas');
  wfCanvas.dataset.chart = 'waterfall';
  waterfallSection.appendChild(wfCanvas);
  container.appendChild(waterfallSection);

  // ----- Gantt -----
  const ganttSection = document.createElement('section');
  ganttSection.className = 'night-gantt';
  const ganttTitle = document.createElement('h2');
  ganttTitle.textContent = 'Overlay Gantt';
  ganttSection.appendChild(ganttTitle);
  const ganttCanvas = document.createElement('canvas');
  ganttCanvas.dataset.chart = 'gantt';
  ganttSection.appendChild(ganttCanvas);
  container.appendChild(ganttSection);

  // ----- Category breakdown -----
  const catSection = document.createElement('section');
  catSection.className = 'night-categories';
  const catTitle = document.createElement('h2');
  catTitle.textContent = 'Category Breakdown';
  catSection.appendChild(catTitle);
  const catCanvas = document.createElement('canvas');
  catCanvas.dataset.chart = 'categories';
  catSection.appendChild(catCanvas);
  container.appendChild(catSection);

  // ----- Draw (guarded) -----
  if (wfCanvas) {
    drawWaterfall(wfCanvas, generateWaterfallData(state.plan, state.reality));
  }
  if (ganttCanvas) {
    drawGantt(ganttCanvas, generateGanttData(state.plan, state.reality));
  }
  if (catCanvas) {
    drawCategoryBreakdown(catCanvas, getCategoryBreakdown(state.reality));
  }
}