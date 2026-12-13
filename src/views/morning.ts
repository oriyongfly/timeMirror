import type { AppState } from '../domain/types';
import type { Store } from '../state/store';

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

  state.plan.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'plan-item';

    const label = document.createElement('label');
    label.className = 'plan-item-label';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(state.completions[index]);
    checkbox.dataset.index = String(index);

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

    const indexAttr = target.dataset.index;
    if (indexAttr === undefined) return;

    const index = Number(indexAttr);
    if (!Number.isInteger(index)) return;

    dispatch({ type: 'ToggleCompletion', index });
  });
}