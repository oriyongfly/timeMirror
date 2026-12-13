import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { parseTimeToMinutes } from '../domain/time';
import { showToast } from '../ui/toast';

export function renderAdmin(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-admin');
  if (!container) return;

  container.textContent = '';

  // ----- Plan section -----
  const planSection = document.createElement('section');
  planSection.className = 'admin-section';
  planSection.dataset.role = 'plan-section';

  const planTitle = document.createElement('h2');
  planTitle.textContent = 'Plan';
  planSection.appendChild(planTitle);

  if (state.plan.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No plan items yet.';
    planSection.appendChild(empty);
  } else {
    state.plan.forEach((item, index) => {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const label = document.createElement('span');
      label.className = 'admin-row-label';
      label.textContent = `${item.time} · ${item.label} · ${item.durationMins}m`;
      row.appendChild(label);

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'Delete';
      del.dataset.action = 'delete-plan';
      del.dataset.index = String(index);
      row.appendChild(del);

      planSection.appendChild(row);
    });
  }

  // Add form
  const addForm = document.createElement('form');
  addForm.className = 'admin-add-form';
  addForm.dataset.role = 'add-plan-form';

  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.dataset.role = 'plan-time';
  addForm.appendChild(timeInput);

  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.placeholder = 'Label';
  labelInput.dataset.role = 'plan-label';
  addForm.appendChild(labelInput);

  const durInput = document.createElement('input');
  durInput.type = 'number';
  durInput.min = '1';
  durInput.placeholder = 'Minutes';
  durInput.dataset.role = 'plan-duration';
  addForm.appendChild(durInput);

  const errorMsg = document.createElement('p');
  errorMsg.className = 'form-error';
  errorMsg.dataset.role = 'error';
  errorMsg.hidden = true;
  addForm.appendChild(errorMsg);

  const addBtn = document.createElement('button');
  addBtn.type = 'submit';
  addBtn.textContent = 'Add Plan Item';
  addForm.appendChild(addBtn);

  planSection.appendChild(addForm);
  container.appendChild(planSection);

  // ----- Reality section -----
  const realitySection = document.createElement('section');
  realitySection.className = 'admin-section';
  realitySection.dataset.role = 'reality-section';

  const realityTitle = document.createElement('h2');
  realityTitle.textContent = 'Reality';
  realitySection.appendChild(realityTitle);

  if (state.reality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No reality entries yet.';
    realitySection.appendChild(empty);
  } else {
    state.reality.forEach((entry, index) => {
      const row = document.createElement('div');
      row.className = 'admin-row';

      const label = document.createElement('span');
      label.className = 'admin-row-label';
      label.textContent = `${entry.startTime} – ${entry.endTime} · ${entry.text} · ${entry.type}`;
      row.appendChild(label);

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'Delete';
      del.dataset.action = 'delete-reality';
      del.dataset.index = String(index);
      row.appendChild(del);

      realitySection.appendChild(row);
    });
  }

  container.appendChild(realitySection);
}

export function bindAdminEvents(
  container: HTMLElement,
  dispatch: Store['dispatch']
): void {
  // ----- Row delete (delegated across both sections) -----
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const btn = target.closest<HTMLElement>('[data-action]');
    if (!btn) return;

    const idx = Number(btn.dataset.index);
    if (!Number.isInteger(idx)) return;

    if (btn.dataset.action === 'delete-plan') {
      dispatch({ type: 'DeletePlanItem', index: idx });
      showToast('Plan item deleted');
    } else if (btn.dataset.action === 'delete-reality') {
      dispatch({ type: 'DeleteRealityEntry', index: idx });
      showToast('Reality entry deleted');
    }
  });

  // ----- Add plan item -----
  const form = container.querySelector<HTMLFormElement>('[data-role="add-plan-form"]');
  const errorMsg = form?.querySelector<HTMLElement>('[data-role="error"]');

  function setError(msg: string | null): void {
    if (!errorMsg) return;
    if (msg === null) {
      errorMsg.hidden = true;
      errorMsg.textContent = '';
    } else {
      errorMsg.textContent = msg;
      errorMsg.hidden = false;
    }
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();

    const timeInput = form.querySelector<HTMLInputElement>('[data-role="plan-time"]');
    const labelInput = form.querySelector<HTMLInputElement>('[data-role="plan-label"]');
    const durInput = form.querySelector<HTMLInputElement>('[data-role="plan-duration"]');

    const timeValue = timeInput?.value ?? '';
    const labelValue = labelInput?.value.trim() ?? '';
    const durValue = Number(durInput?.value ?? '');

    if (labelValue === '') {
      setError('Label cannot be empty.');
      return;
    }
    if (!Number.isFinite(durValue) || durValue <= 0) {
      setError('Duration must be a positive number.');
      return;
    }

    let startMins: number;
    try {
      startMins = parseTimeToMinutes(timeValue);
    } catch {
      setError('Time must be in H:MM AM/PM format.');
      return;
    }

    dispatch({
      type: 'AddPlanItem',
      item: {
        time: timeValue,
        label: labelValue,
        durationMins: durValue,
        startMins,
      },
    });
    showToast('Plan item added');
    form.reset();
    setError(null);
  });
}