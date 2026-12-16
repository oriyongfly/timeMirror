import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { TelegramBridge } from '../telegram/index';

export function renderMorning(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-morning');
  if (!container) return;

  container.textContent = '';

  if (state.plan.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No plan for today. Add items in Admin.';
    container.appendChild(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'plan-list';

  state.plan.forEach((item) => {
    const completed = state.completions.some(
      (c) => c.planBlockId === item.id && c.completed
    );

    const row = document.createElement('div');
    row.className = 'plan-item';

    const label = document.createElement('label');
    label.className = 'plan-item-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = completed;
    checkbox.dataset.planBlockId = item.id;

    const text = document.createElement('span');
    text.className = 'plan-item-text';
    text.textContent = item.label;

    label.appendChild(checkbox);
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