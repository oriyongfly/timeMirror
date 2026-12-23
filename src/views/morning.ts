// src/views/morning.ts
import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { TelegramBridge } from '../telegram/index';
import { formatTimestamp } from '../domain/time';
import { t } from '../i18n';
import { computePlanCompleteness } from '../analytics/planCompleteness';
import { drawRadialGauge } from '../charts/radialGauge';

/**
 * Formats minutes-from-anchor as a wall-clock HH:MM, wrapping past midnight
 * relative to dayStartHour. Duplicated locally from admin.ts per the prompt
 * (admin.ts must not be modified in this change).
 */
function formatAnchorMins(mins: number, dayStartHour: number): string {
  const totalMins = dayStartHour * 60 + Math.round(mins);
  const wrapped = ((totalMins % 1440) + 1440) % 1440;
  const hh = Math.floor(wrapped / 60);
  const mm = wrapped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function toneForCompleteness(value: number): 'good' | 'warn' | 'bad' {
  if (value >= 0.9) return 'good';
  if (value >= 0.5) return 'warn';
  return 'bad';
}

export function renderMorning(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-morning');
  if (!container) return;

  container.textContent = '';

  const selected = state.selectedDateKey;
  const dayStartHour = state.settings.dayStartHour;
  const plan = state.plan.filter((b) => b.dateKey === selected);

  const completeness = computePlanCompleteness(
    state.plan,
    selected,
    dayStartHour
  );

  // ----- Gate: plan not yet complete -----
  if (completeness.completeness < 1) {
    const gate = document.createElement('div');
    gate.className = 'morning-gate';

    const title = document.createElement('h2');
    title.textContent = t('morning.gate.title');
    gate.appendChild(title);

    const gaugeContainer = document.createElement('div');
    drawRadialGauge(gaugeContainer, {
      value: completeness.completeness,
      label: t('morning.gate.title'),
      tone: toneForCompleteness(completeness.completeness),
      size: 96,
    });
    gate.appendChild(gaugeContainer);

    const progress = document.createElement('p');
    progress.className = 'morning-gate-progress';
    progress.textContent = t('morning.gate.progress', {
      covered: completeness.coveredMinutes,
    });
    gate.appendChild(progress);

    if (completeness.gaps.length > 0) {
      const missing = document.createElement('p');
      missing.className = 'morning-gate-missing';
      const gapTexts = completeness.gaps
        .slice(0, 3)
        .map(
          (g) =>
            `${formatAnchorMins(g.startMins, dayStartHour)}–${formatAnchorMins(
              g.endMins,
              dayStartHour
            )}`
        );
      missing.textContent = t('morning.gate.missing', {
        gaps: gapTexts.join(', '),
      });
      gate.appendChild(missing);
    }

    const fillBtn = document.createElement('button');
    fillBtn.type = 'button';
    fillBtn.className = 'admin-btn primary';
    fillBtn.dataset.role = 'fill-plan';
    fillBtn.textContent = t('morning.gate.fill');
    gate.appendChild(fillBtn);

    container.appendChild(gate);
    return;
  }

  // ----- Complete, but no blocks (defensive guard) -----
  if (plan.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'morning-footer-note';
    empty.textContent = t('morning.empty');
    container.appendChild(empty);
    return;
  }

  // ----- Complete with blocks -----
  const heading = document.createElement('h2');
  heading.textContent = t('morning.heading');
  container.appendChild(heading);

  const subline = document.createElement('p');
  subline.className = 'morning-subline';
  subline.textContent = t('morning.subline', { date: selected });
  container.appendChild(subline);

  const list = document.createElement('ul');
  list.className = 'schedule-list';

  const sorted = [...plan].sort((a, b) => a.startTimestamp - b.startTimestamp);

  for (const item of sorted) {
    const endTimestamp = item.startTimestamp + item.durationMins * 60_000;

    const row = document.createElement('li');
    row.className = 'schedule-item';

    const timeChip = document.createElement('span');
    timeChip.className = 'time-chip';
    timeChip.textContent = `${formatTimestamp(
      item.startTimestamp,
      '12h'
    )} – ${formatTimestamp(endTimestamp, '12h')}`;
    row.appendChild(timeChip);

    const taskLabel = document.createElement('span');
    taskLabel.className = 'task-label';
    taskLabel.textContent = item.label;
    row.appendChild(taskLabel);

    const meta = document.createElement('span');
    meta.className = 'schedule-meta';
    meta.textContent = `${item.durationMins}m · ${item.category}`;
    row.appendChild(meta);

    list.appendChild(row);
  }

  container.appendChild(list);

  const footerNote = document.createElement('p');
  footerNote.className = 'morning-footer-note';
  footerNote.textContent = t('morning.complete');
  container.appendChild(footerNote);

  const goCaptureBtn = document.createElement('button');
  goCaptureBtn.type = 'button';
  goCaptureBtn.className = 'admin-btn primary';
  goCaptureBtn.dataset.role = 'go-capture';
  goCaptureBtn.textContent = t('morning.goCapture');
  container.appendChild(goCaptureBtn);
}

export function bindMorningEvents(
  container: HTMLElement,
  dispatch: Store['dispatch'],
  navigate?: (view: string) => void
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const fillBtn = target.closest<HTMLElement>('[data-role="fill-plan"]');
    if (fillBtn) {
      TelegramBridge.hapticLight();
      dispatch({ type: 'SetView', view: 'admin' });
      if (navigate) navigate('admin');
      return;
    }

    const goCaptureBtn = target.closest<HTMLElement>('[data-role="go-capture"]');
    if (goCaptureBtn) {
      TelegramBridge.hapticLight();
      dispatch({ type: 'SetView', view: 'capture' });
      if (navigate) navigate('capture');
      return;
    }
  });
}