import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { TelegramBridge } from '../telegram/index';
import { formatTimestamp } from '../domain/time';
import { t } from '../i18n';

export function renderMorning(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-morning');
  if (!container) return;

  container.textContent = '';

  const selected = state.selectedDateKey;
  const plan = state.plan.filter((b) => b.dateKey === selected);

  if (plan.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'morning-footer-note';
    empty.textContent = t('morning.empty');
    container.appendChild(empty);
    return;
  }

  const planIds = new Set(plan.map((b) => b.id));
  const completions = state.completions.filter((c) => planIds.has(c.planBlockId));

  const list = document.createElement('ul');
  list.className = 'schedule-list';

  plan.forEach((item) => {
    const completed = completions.some(
      (c) => c.planBlockId === item.id && c.completed
    );

    const row = document.createElement('li');
    row.className = completed ? 'schedule-item done' : 'schedule-item';

    const label = document.createElement('label');
    label.className = 'exec-toggle';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = completed;
    checkbox.dataset.planBlockId = item.id;

    const timeChip = document.createElement('span');
    timeChip.className = 'time-chip';
    timeChip.textContent = formatTimestamp(item.startTimestamp, '12h');

    const text = document.createElement('span');
    text.className = 'task-label';
    text.textContent = item.label;

    label.appendChild(checkbox);
    label.appendChild(timeChip);
    label.appendChild(text);
    row.appendChild(label);
    list.appendChild(row);
  });

  container.appendChild(list);
}

export function bindMorningEvents(
  container: HTMLElement,
  dispatch: Store['dispatch']
): void {
  container.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.type !== 'checkbox') return;

    const planBlockId = target.dataset.planBlockId;
    if (!planBlockId) return;

    dispatch({ type: 'ToggleCompletion', planBlockId });
    TelegramBridge.hapticLight();
  });
}