import type { AppState, RealityEntry } from '../domain/types';
import type { Store } from '../state/store';
import {
  formatTimestamp,
  computeDurationMins,
} from '../domain/time';
import { showToast } from '../ui/toast';
import { TelegramBridge } from '../telegram/index';

const VALID_CATEGORIES = [
  'deep-work', 'emails', 'meetings', 'admin', 'planning',
  'exercise', 'social', 'notifications', 'lunch', 'break',
  'learning', 'other',
] as const;

const DURATION_CHIPS = [5, 10, 15, 30, 60] as const;

let timerInterval: ReturnType<typeof setInterval> | null = null;

let pendingUndo: { entry: RealityEntry; index: number } | null = null;

function clearTimerInterval(): void {
  if (timerInterval !== null) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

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

function timestampToTimeInput(ts: number): string {
  const d = new Date(ts);
  const hh = d.getUTCHours();
  const mm = d.getUTCMinutes();
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function currentTimeInput(): string {
  return timestampToTimeInput(Date.now());
}

function minutesAgoInput(mins: number): string {
  const now = new Date();
  const totalMins = now.getUTCHours() * 60 + now.getUTCMinutes();
  const target = totalMins - mins;
  if (target < 0) return '00:00';
  return `${String(Math.floor(target / 60)).padStart(2, '0')}:${String(target % 60).padStart(2, '0')}`;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `r-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(totalSec / 3600);
  const mm = Math.floor((totalSec % 3600) / 60);
  const ss = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`;
}

function hourLabel(hour: number): string {
  const start = String(hour).padStart(2, '0');
  const end = String((hour + 1) % 24).padStart(2, '0');
  return `${start}:00 – ${end}:00`;
}

export function renderCaptureZone(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-capture');
  if (!container) return;

  container.textContent = '';

  clearTimerInterval();

  // ----- Timer section (at top) -----
  const timerSection = document.createElement('section');
  timerSection.className = 'timer-section';
  timerSection.dataset.role = 'timer-section';

  if (state.activeTimer === null) {
    const timerTitle = document.createElement('h2');
    timerTitle.textContent = 'Timer';
    timerSection.appendChild(timerTitle);

    const timerDesc = document.createElement('input');
    timerDesc.type = 'text';
    timerDesc.placeholder = 'Activity name';
    timerDesc.dataset.role = 'timer-desc';
    timerSection.appendChild(timerDesc);

    const timerCatRow = document.createElement('div');
    timerCatRow.className = 'subcat-chips';
    timerCatRow.dataset.role = 'timer-category-row';
    for (const category of VALID_CATEGORIES) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'subcat-chip';
      chip.textContent = category;
      chip.dataset.subcat = category;
      chip.dataset.role = 'timer-category-chip';
      timerCatRow.appendChild(chip);
    }
    timerSection.appendChild(timerCatRow);

    const timerErr = document.createElement('p');
    timerErr.className = 'form-error';
    timerErr.dataset.role = 'timer-error';
    timerErr.hidden = true;
    timerSection.appendChild(timerErr);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.textContent = 'Start';
    startBtn.dataset.role = 'timer-start';
    timerSection.appendChild(startBtn);
  } else {
    const timerTitle = document.createElement('h2');
    timerTitle.textContent = 'Timer running';
    timerSection.appendChild(timerTitle);

    const runningDesc = document.createElement('p');
    runningDesc.className = 'timer-running-desc';
    runningDesc.textContent = state.activeTimer.description || '(no description)';
    timerSection.appendChild(runningDesc);

    const runningMeta = document.createElement('p');
    runningMeta.className = 'timer-running-meta';
    runningMeta.textContent = `Category: ${state.activeTimer.category} · ${
      state.activeTimer.planned ? 'Planned' : 'Unplanned'
    }`;
    timerSection.appendChild(runningMeta);

    const elapsed = document.createElement('p');
    elapsed.className = 'timer-elapsed';
    const startMs = state.activeTimer.startTimestamp;
    elapsed.textContent = formatElapsed(Date.now() - startMs);
    timerSection.appendChild(elapsed);

    timerInterval = setInterval(() => {
      elapsed.textContent = formatElapsed(Date.now() - startMs);
    }, 1000);

    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.textContent = 'Stop';
    stopBtn.dataset.role = 'timer-stop';
    timerSection.appendChild(stopBtn);
  }

  container.appendChild(timerSection);

  // ----- Form -----
  const form = document.createElement('form');
  form.className = 'capture-form';
  form.dataset.role = 'capture-form';

  const formTitle = document.createElement('h2');
  formTitle.textContent = 'Log activity';
  form.appendChild(formTitle);

  const descField = document.createElement('div');
  descField.className = 'form-field';

  const descInput = document.createElement('input');
  descInput.type = 'text';
  descInput.placeholder = 'What did you just do?';
  descInput.dataset.role = 'desc';
  descField.appendChild(descInput);

  const descErr = document.createElement('span');
  descErr.className = 'field-error';
  descErr.dataset.role = 'error-desc';
  descErr.hidden = true;
  descField.appendChild(descErr);

  form.appendChild(descField);

  const startField = document.createElement('div');
  startField.className = 'form-field';

  const startInput = document.createElement('input');
  startInput.type = 'time';
  startInput.dataset.role = 'start';
  startField.appendChild(startInput);

  const startErr = document.createElement('span');
  startErr.className = 'field-error';
  startErr.dataset.role = 'error-start';
  startErr.hidden = true;
  startField.appendChild(startErr);

  form.appendChild(startField);

  const endField = document.createElement('div');
  endField.className = 'form-field';

  const endInput = document.createElement('input');
  endInput.type = 'time';
  endInput.dataset.role = 'end';
  endField.appendChild(endInput);

  const endErr = document.createElement('span');
  endErr.className = 'field-error';
  endErr.dataset.role = 'error-end';
  endErr.hidden = true;
  endField.appendChild(endErr);

  form.appendChild(endField);

  const presetRow = document.createElement('div');
  presetRow.className = 'time-presets';
  presetRow.dataset.role = 'time-presets';

  const nowBtn = document.createElement('button');
  nowBtn.type = 'button';
  nowBtn.className = 'time-preset';
  nowBtn.textContent = 'Now';
  nowBtn.dataset.preset = 'now';
  presetRow.appendChild(nowBtn);

  const fiveAgoBtn = document.createElement('button');
  fiveAgoBtn.type = 'button';
  fiveAgoBtn.className = 'time-preset';
  fiveAgoBtn.textContent = '5 min ago';
  fiveAgoBtn.dataset.preset = 'five-ago';
  presetRow.appendChild(fiveAgoBtn);

  const hasReality = state.reality.length > 0;

  const afterLastBtn = document.createElement('button');
  afterLastBtn.type = 'button';
  afterLastBtn.className = 'time-preset';
  afterLastBtn.textContent = 'After last entry';
  afterLastBtn.dataset.preset = 'after-last';
  afterLastBtn.disabled = !hasReality;
  presetRow.appendChild(afterLastBtn);

  form.appendChild(presetRow);

  const chipsRow = document.createElement('div');
  chipsRow.className = 'duration-chips';
  for (const mins of DURATION_CHIPS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'duration-chip';
    chip.textContent = `+${mins}`;
    chip.dataset.minutes = String(mins);
    chipsRow.appendChild(chip);
  }
  form.appendChild(chipsRow);

  const typeRow = document.createElement('div');
  typeRow.className = 'type-toggle';
  const plannedRadio = document.createElement('input');
  plannedRadio.type = 'radio';
  plannedRadio.name = 'entry-type';
  plannedRadio.value = 'planned';
  plannedRadio.id = 'capture-type-planned';
  const unplannedRadio = document.createElement('input');
  unplannedRadio.type = 'radio';
  unplannedRadio.name = 'entry-type';
  unplannedRadio.value = 'unplanned';
  unplannedRadio.id = 'capture-type-unplanned';
  unplannedRadio.checked = true;

  const plannedLabel = document.createElement('label');
  plannedLabel.htmlFor = 'capture-type-planned';
  plannedLabel.textContent = 'Planned';
  const unplannedLabel = document.createElement('label');
  unplannedLabel.htmlFor = 'capture-type-unplanned';
  unplannedLabel.textContent = 'Unplanned';

  typeRow.appendChild(plannedRadio);
  typeRow.appendChild(plannedLabel);
  typeRow.appendChild(unplannedRadio);
  typeRow.appendChild(unplannedLabel);
  form.appendChild(typeRow);

  const categoryRow = document.createElement('div');
  categoryRow.className = 'subcat-chips';
  categoryRow.dataset.role = 'category-row';
  for (const category of VALID_CATEGORIES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'subcat-chip';
    chip.textContent = category;
    chip.dataset.subcat = category;
    categoryRow.appendChild(chip);
  }
  form.appendChild(categoryRow);

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = 'Log';
  submit.dataset.role = 'submit';
  form.appendChild(submit);

  container.appendChild(form);

  // ----- Feed -----
  const feed = document.createElement('section');
  feed.className = 'reality-feed';
  feed.dataset.role = 'feed';

  if (state.reality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = 'No entries yet. Start logging your day.';
    feed.appendChild(empty);
  } else {
    const groups = groupByHour(state.reality);
    for (const group of groups) {
      feed.appendChild(renderFeedGroup(group));
    }
  }

  container.appendChild(feed);
}

interface HourGroup {
  hour: number;
  entries: { entry: RealityEntry; index: number }[];
  totalMins: number;
}

function groupByHour(reality: RealityEntry[]): HourGroup[] {
  const indexed = reality.map((entry, index) => ({ entry, index }));
  const buckets = new Map<number, HourGroup>();

  for (const item of indexed) {
    const hour = new Date(item.entry.startTimestamp).getUTCHours();
    let g = buckets.get(hour);
    if (!g) {
      g = { hour, entries: [], totalMins: 0 };
      buckets.set(hour, g);
    }
    g.entries.push(item);
    g.totalMins += computeDurationMins(item.entry.startTimestamp, item.entry.endTimestamp);
  }

  const groups = Array.from(buckets.values());
  for (const g of groups) {
    g.entries.sort((a, b) => a.entry.startTimestamp - b.entry.startTimestamp);
  }
  groups.sort((a, b) => a.hour - b.hour);
  return groups;
}

function renderFeedGroup(group: HourGroup): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'feed-group';

  const header = document.createElement('h3');
  header.className = 'feed-group-header';
  header.textContent = hourLabel(group.hour);
  wrap.appendChild(header);

  for (const { entry, index } of group.entries) {
    wrap.appendChild(renderFeedCard(entry, index));
  }

  const footer = document.createElement('p');
  footer.className = 'feed-group-footer';
  footer.textContent = `${group.totalMins}m total`;
  wrap.appendChild(footer);

  return wrap;
}

function renderFeedCard(entry: RealityEntry, index: number): HTMLElement {
  const card = document.createElement('div');
  card.className = 'feed-card';

  const text = document.createElement('p');
  text.className = 'feed-text';
  text.textContent = entry.description;
  card.appendChild(text);

  const meta = document.createElement('p');
  meta.className = 'feed-meta';
  meta.textContent =
    `${formatTimestamp(entry.startTimestamp, '12h')} – ` +
    `${formatTimestamp(entry.endTimestamp, '12h')} · ` +
    `${computeDurationMins(entry.startTimestamp, entry.endTimestamp)}m · ` +
    `${entry.category}`;
  card.appendChild(meta);

  const actions = document.createElement('div');
  actions.className = 'feed-actions';

  const edit = document.createElement('button');
  edit.type = 'button';
  edit.className = 'feed-edit';
  edit.textContent = 'Edit';
  edit.dataset.role = 'edit';
  edit.dataset.index = String(index);
  actions.appendChild(edit);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'feed-delete';
  del.textContent = 'Delete';
  del.dataset.role = 'delete';
  del.dataset.index = String(index);
  actions.appendChild(del);

  card.appendChild(actions);
  return card;
}

export function bindCaptureEvents(
  container: HTMLElement,
  dispatch: Store['dispatch'],
  getState?: () => AppState
): void {
  const timerSection = container.querySelector<HTMLElement>('[data-role="timer-section"]');

  if (timerSection) {
    timerSection.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      const catChip = target.closest<HTMLElement>('[data-role="timer-category-chip"]');
      if (catChip) {
        timerSection
          .querySelectorAll('[data-role="timer-category-chip"]')
          .forEach((c) => c.classList.remove('selected'));
        catChip.classList.add('selected');
        return;
      }

      const startBtn = target.closest<HTMLElement>('[data-role="timer-start"]');
      if (startBtn) {
        if (getState && getState().activeTimer !== null) {
          const err = timerSection.querySelector<HTMLElement>('[data-role="timer-error"]');
          if (err) {
            err.textContent = 'Stop the current activity first.';
            err.hidden = false;
          }
          return;
        }
        const desc = timerSection.querySelector<HTMLInputElement>('[data-role="timer-desc"]');
        const selectedCat = timerSection.querySelector<HTMLElement>(
          '[data-role="timer-category-chip"].selected'
        );
        const description = desc?.value.trim() ?? '';
        const category = selectedCat?.dataset.subcat ?? 'other';
        dispatch({
          type: 'StartTimer',
          description,
          category,
          planned: false,
        });
        return;
      }

      const stopBtn = target.closest<HTMLElement>('[data-role="timer-stop"]');
      if (stopBtn) {
        dispatch({ type: 'StopTimer', endTimestamp: Date.now() });
        TelegramBridge.hapticLight(); // <-- added
        return;
      }
    });
  }

  const form = container.querySelector<HTMLFormElement>('[data-role="capture-form"]');
  const feed = container.querySelector<HTMLElement>('[data-role="feed"]');

  function fieldError(role: 'desc' | 'start' | 'end', msg: string | null): void {
    const el = form?.querySelector<HTMLElement>(`[data-role="error-${role}"]`);
    if (!el) return;
    if (msg === null) {
      el.hidden = true;
      el.textContent = '';
    } else {
      el.textContent = msg;
      el.hidden = false;
    }
  }

  function clearAllFieldErrors(): void {
    fieldError('desc', null);
    fieldError('start', null);
    fieldError('end', null);
  }

  function setSubmitLabel(label: 'Log' | 'Update'): void {
    const submitBtn = form?.querySelector<HTMLButtonElement>('[data-role="submit"]');
    if (submitBtn) submitBtn.textContent = label;
  }

  if (form) {
    form.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      const preset = target.closest<HTMLButtonElement>('[data-preset]');
      if (preset) {
        const startInput = form.querySelector<HTMLInputElement>('[data-role="start"]');
        if (!startInput) return;
        const kind = preset.dataset.preset;
        if (kind === 'now') {
          startInput.value = currentTimeInput();
          clearAllFieldErrors();
        } else if (kind === 'five-ago') {
          startInput.value = minutesAgoInput(5);
          clearAllFieldErrors();
        } else if (kind === 'after-last') {
          if (!getState) return;
          const state = getState();
          const last = state.reality[state.reality.length - 1];
          if (last) {
            startInput.value = timestampToTimeInput(last.endTimestamp);
            clearAllFieldErrors();
          }
        }
        return;
      }

      const chip = target.closest<HTMLElement>('.duration-chip');
      if (chip) {
        const mins = Number(chip.dataset.minutes);
        const startInput = form.querySelector<HTMLInputElement>('[data-role="start"]');
        const endInput = form.querySelector<HTMLInputElement>('[data-role="end"]');
        if (!startInput || !endInput) return;
        if (!startInput.value) {
          fieldError('start', 'Set a start time first.');
          return;
        }
        if (!Number.isFinite(mins)) return;
        const [hh, mm] = startInput.value.split(':').map(Number);
        if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
        const totalMins = hh * 60 + mm + mins;
        const endHh = Math.floor(totalMins / 60) % 24;
        const endMm = ((totalMins % 60) + 60) % 60;
        endInput.value = `${String(endHh).padStart(2, '0')}:${String(endMm).padStart(2, '0')}`;
        fieldError('end', null);
        return;
      }

      const categoryChip = target.closest<HTMLElement>('.subcat-chip');
      if (categoryChip) {
        form.querySelectorAll('.subcat-chip').forEach((c) => c.classList.remove('selected'));
        categoryChip.classList.add('selected');
        return;
      }
    });

    form.addEventListener('submit', (event) => {
      event.preventDefault();

      clearAllFieldErrors();

      const desc = form.querySelector<HTMLInputElement>('[data-role="desc"]');
      const start = form.querySelector<HTMLInputElement>('[data-role="start"]');
      const end = form.querySelector<HTMLInputElement>('[data-role="end"]');
      const selectedCategory = form.querySelector<HTMLElement>('.subcat-chip.selected');
      const selectedType = form.querySelector<HTMLInputElement>(
        'input[name="entry-type"]:checked'
      );

      const descValue = desc?.value.trim() ?? '';
      const startValue = start?.value ?? '';
      const endValue = end?.value ?? '';
      const category = selectedCategory?.dataset.subcat ?? 'other';
      const planned = (selectedType?.value ?? 'unplanned') === 'planned';

      let hasError = false;

      if (descValue === '') {
        fieldError('desc', 'Description cannot be empty.');
        hasError = true;
      }
      if (!startValue) {
        fieldError('start', 'Start time is required.');
        hasError = true;
      }
      if (!endValue) {
        fieldError('end', 'End time is required.');
        hasError = true;
      }
      if (hasError) return;

      let startTimestamp: number;
      let endTimestamp: number;
      try {
        startTimestamp = timeInputToTimestamp(startValue);
        endTimestamp = timeInputToTimestamp(endValue);
      } catch {
        fieldError('start', 'Times must be in HH:MM format.');
        return;
      }
      if (endTimestamp <= startTimestamp) {
        fieldError('end', 'End time must be after start time.');
        return;
      }

      const editingIdxRaw = form.dataset.editingIndex;

      if (editingIdxRaw !== undefined) {
        const editingIdx = Number(editingIdxRaw);
        const state = getState ? getState() : null;
        const original = state?.reality[editingIdx];

        if (
          state &&
          Number.isInteger(editingIdx) &&
          original !== undefined
        ) {
          const updated: RealityEntry = {
            id: original.id,
            dateKey: todayDateKey(),
            startTimestamp,
            endTimestamp,
            description: descValue,
            planned,
            category,
            source: original.source,
          };
          dispatch({ type: 'DeleteRealityEntry', index: editingIdx });
          dispatch({ type: 'AddRealityEntry', entry: updated });
          TelegramBridge.hapticLight(); // <-- added
        } else {
          const entry: RealityEntry = {
            id: newId(),
            dateKey: todayDateKey(),
            startTimestamp,
            endTimestamp,
            description: descValue,
            planned,
            category,
            source: 'manual',
          };
          dispatch({ type: 'AddRealityEntry', entry });
          TelegramBridge.hapticLight(); // <-- added
        }

        delete form.dataset.editingIndex;
        setSubmitLabel('Log');
      } else {
        const entry: RealityEntry = {
          id: newId(),
          dateKey: todayDateKey(),
          startTimestamp,
          endTimestamp,
          description: descValue,
          planned,
          category,
          source: 'manual',
        };
        dispatch({ type: 'AddRealityEntry', entry });
        TelegramBridge.hapticLight(); // <-- added
      }

      form.reset();
      form.querySelectorAll('.subcat-chip.selected').forEach((c) => c.classList.remove('selected'));
      const unplanned = form.querySelector<HTMLInputElement>('input[name="entry-type"][value="unplanned"]');
      if (unplanned) unplanned.checked = true;
      clearAllFieldErrors();
    });
  }

  if (feed) {
    feed.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      const editBtn = target.closest<HTMLElement>('[data-role="edit"]');
      if (editBtn) {
        if (!form || !getState) return;
        const idx = Number(editBtn.dataset.index);
        if (!Number.isInteger(idx)) return;
        const state = getState();
        const entry = state.reality[idx];
        if (!entry) return;

        const descInput = form.querySelector<HTMLInputElement>('[data-role="desc"]');
        const startInput = form.querySelector<HTMLInputElement>('[data-role="start"]');
        const endInput = form.querySelector<HTMLInputElement>('[data-role="end"]');
        const plannedRadio = form.querySelector<HTMLInputElement>(
          'input[name="entry-type"][value="planned"]'
        );
        const unplannedRadio = form.querySelector<HTMLInputElement>(
          'input[name="entry-type"][value="unplanned"]'
        );

        if (descInput) descInput.value = entry.description;
        if (startInput) startInput.value = timestampToTimeInput(entry.startTimestamp);
        if (endInput) endInput.value = timestampToTimeInput(entry.endTimestamp);
        if (plannedRadio) plannedRadio.checked = entry.planned;
        if (unplannedRadio) unplannedRadio.checked = !entry.planned;

        form.querySelectorAll('.subcat-chip').forEach((c) => c.classList.remove('selected'));
        const chip = form.querySelector<HTMLElement>(
          `.subcat-chip[data-subcat="${entry.category}"]`
        );
        if (chip) chip.classList.add('selected');

        form.dataset.editingIndex = String(idx);
        setSubmitLabel('Update');
        clearAllFieldErrors();
        return;
      }

      const delBtn = target.closest<HTMLElement>('[data-role="delete"]');
      if (delBtn) {
        const idx = Number(delBtn.dataset.index);
        if (!Number.isInteger(idx)) return;
        if (!getState) {
          dispatch({ type: 'DeleteRealityEntry', index: idx });
          return;
        }
        const state = getState();
        const entry = state.reality[idx];
        if (!entry) return;

        pendingUndo = { entry, index: idx };
        dispatch({ type: 'DeleteRealityEntry', index: idx });

        showToast('Entry deleted', {
          action: {
            label: 'Undo',
            onClick: () => {
              if (!pendingUndo) return;
              dispatch({ type: 'AddRealityEntry', entry: pendingUndo.entry });
              pendingUndo = null;
            },
          },
        });

        setTimeout(() => {
          pendingUndo = null;
        }, 3000);
        return;
      }
    });
  }
}