import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { formatTimestamp } from '../domain/time';
import { showToast } from '../ui/toast';
import { exportData, importData } from '../storage/backup';
import { DEFAULT_TEMPLATES } from '../domain/defaultTemplates';

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function timeInputToTimestamp(timeValue: string): number {
  const [hh, mm] = timeValue.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) {
    throw new Error(`Invalid time: "${timeValue}"`);
  }
  const [y, mo, d] = todayDateKey().split('-').map(Number);
  return Date.UTC(y, mo - 1, d, hh, mm, 0);
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pb-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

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
      label.textContent = `${formatTimestamp(item.startTimestamp, '12h')} · ${item.label} · ${item.durationMins}m`;
      row.appendChild(label);

      const up = document.createElement('button');
      up.type = 'button';
      up.textContent = '↑';
      up.dataset.action = 'reorder-plan';
      up.dataset.index = String(index);
      up.dataset.direction = 'up';
      up.disabled = index === 0;
      row.appendChild(up);

      const down = document.createElement('button');
      down.type = 'button';
      down.textContent = '↓';
      down.dataset.action = 'reorder-plan';
      down.dataset.index = String(index);
      down.dataset.direction = 'down';
      down.disabled = index === state.plan.length - 1;
      row.appendChild(down);

      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = 'Delete';
      del.dataset.action = 'delete-plan';
      del.dataset.index = String(index);
      row.appendChild(del);

      planSection.appendChild(row);
    });
  }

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

  // ----- Templates subsection -----
  const templatesBox = document.createElement('div');
  templatesBox.className = 'admin-templates';
  templatesBox.dataset.role = 'templates-section';

  const templatesTitle = document.createElement('h3');
  templatesTitle.textContent = 'Templates';
  templatesBox.appendChild(templatesTitle);

  for (const template of DEFAULT_TEMPLATES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = `Apply: ${template.name}`;
    btn.dataset.action = 'apply-template';
    btn.dataset.templateId = template.id;
    templatesBox.appendChild(btn);
  }

  planSection.appendChild(templatesBox);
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
      label.textContent =
        `${formatTimestamp(entry.startTimestamp, '12h')} – ` +
        `${formatTimestamp(entry.endTimestamp, '12h')} · ` +
        `${entry.description} · ${entry.category}`;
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

  // ----- Data section -----
  const dataSection = document.createElement('section');
  dataSection.className = 'admin-section';
  dataSection.dataset.role = 'data-section';

  const dataTitle = document.createElement('h2');
  dataTitle.textContent = 'Data';
  dataSection.appendChild(dataTitle);

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.textContent = 'Export';
  exportBtn.dataset.action = 'export-data';
  dataSection.appendChild(exportBtn);

  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.textContent = 'Import';
  importBtn.dataset.action = 'import-data';
  dataSection.appendChild(importBtn);

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.hidden = true;
  fileInput.dataset.role = 'import-file';
  dataSection.appendChild(fileInput);

  container.appendChild(dataSection);
}

export function bindAdminEvents(
  container: HTMLElement,
  dispatch: Store['dispatch'],
  getState?: () => AppState
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const btn = target.closest<HTMLElement>('[data-action]');
    if (!btn) return;

    const action = btn.dataset.action;

    if (action === 'export-data') {
      if (!getState) return;
      const json = exportData(getState());
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `timemirror-backup-${todayDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Backup exported');
      return;
    }

    if (action === 'import-data') {
      const fileInput = container.querySelector<HTMLInputElement>(
        '[data-role="import-file"]'
      );
      fileInput?.click();
      return;
    }

    if (action === 'apply-template') {
      if (!getState) return;
      const templateId = btn.dataset.templateId;
      const template = DEFAULT_TEMPLATES.find((t) => t.id === templateId);
      if (!template) return;

      const ok = window.confirm(
        `This will replace your current plan with "${template.name}". Continue?`
      );
      if (!ok) return;

      const state = getState();
      const [y, mo, d] = todayDateKey().split('-').map(Number);
      const baseMs = Date.UTC(y, mo - 1, d, state.settings.dayStartHour, 0, 0);
      const dateKey = todayDateKey();

      const plan = template.blocks.map((b) => ({
        id: newId(),
        dateKey,
        startTimestamp: baseMs + b.offsetMins * 60_000,
        durationMins: b.durationMins,
        label: b.label,
        category: b.category,
        priority: b.priority,
        mustDo: b.mustDo,
      }));

      dispatch({ type: 'ReplacePlan', plan });
      showToast(`Applied: ${template.name}`);
      return;
    }

    const idx = Number(btn.dataset.index);
    if (!Number.isInteger(idx)) return;

    if (action === 'delete-plan') {
      dispatch({ type: 'DeletePlanItem', index: idx });
      showToast('Plan item deleted');
    } else if (action === 'delete-reality') {
      dispatch({ type: 'DeleteRealityEntry', index: idx });
      showToast('Reality entry deleted');
    } else if (action === 'reorder-plan') {
      const direction = btn.dataset.direction;
      const from = idx;
      const to = direction === 'up' ? idx - 1 : idx + 1;
      dispatch({ type: 'ReorderPlanItem', from, to });
    }
  });

  // ----- Import file handling -----
  const fileInput = container.querySelector<HTMLInputElement>(
    '[data-role="import-file"]'
  );

  fileInput?.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => {
      showToast('Could not read the file.');
      fileInput.value = '';
    };
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = importData(text, 3);
      if (!result.valid || !result.state || !result.summary) {
        showToast(result.error ?? 'Import failed.');
        fileInput.value = '';
        return;
      }

      const { planCount, realityCount, dateRange } = result.summary;
      const rangeLine = dateRange ? `\nDate range: ${dateRange}` : '';
      const ok = window.confirm(
        `Import will replace all current data with ` +
          `${planCount} plan block(s) and ${realityCount} reality entr(y/ies).` +
          rangeLine +
          `\n\nContinue?`
      );
      if (!ok) {
        fileInput.value = '';
        return;
      }

      dispatch({ type: 'ReplaceAll', state: result.state! });
      showToast('Backup imported');
      fileInput.value = '';
    };
    reader.readAsText(file);
  });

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
    if (!timeValue) {
      setError('Time is required.');
      return;
    }

    let startTimestamp: number;
    try {
      startTimestamp = timeInputToTimestamp(timeValue);
    } catch {
      setError('Time must be in HH:MM format.');
      return;
    }

    dispatch({
      type: 'AddPlanItem',
      item: {
        id: newId(),
        dateKey: todayDateKey(),
        startTimestamp,
        durationMins: durValue,
        label: labelValue,
        category: 'other',
        priority: 'should-do',
        mustDo: false,
      },
    });
    showToast('Plan item added');
    form.reset();
    setError(null);
  });
}