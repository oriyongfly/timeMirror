import type { AppState, RealityEntry } from '../domain/types';
import type { Store } from '../state/store';
import { formatTimestamp, computeDurationMins } from '../domain/time';
import { isPastKey } from '../domain/dates';
import { showToast } from '../ui/toast';
import { TelegramBridge } from '../telegram/index';
import { t } from '../i18n';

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

function timeInputToTimestamp(dateKey: string, timeValue: string): number {
  const [hh, mm] = timeValue.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) {
    throw new Error(`Invalid time: "${timeValue}"`);
  }
  const [y, mo, d] = dateKey.split('-').map(Number);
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

  const selected = state.selectedDateKey;
  const readOnly = isPastKey(selected) && !state.editOverride;
  const reality = state.reality.filter((e) => e.dateKey === selected);

  // ----- Timer section -----
  const timerSection = document.createElement('section');
  timerSection.className = 'timer-section';
  timerSection.dataset.role = 'timer-section';

  if (readOnly) {
    const gate = document.createElement('p');
    gate.className = 'gate-hint';
    gate.textContent = t('admin.gateHint');
    timerSection.appendChild(gate);
  } else if (state.activeTimer === null) {
    const timerTitle = document.createElement('h2');
    timerTitle.textContent = t('capture.timer.heading');
    timerSection.appendChild(timerTitle);

    const timerDesc = document.createElement('input');
    timerDesc.type = 'text';
    timerDesc.placeholder = t('capture.timer.placeholder');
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
    startBtn.textContent = t('capture.timer.start');
    startBtn.dataset.role = 'timer-start';
    timerSection.appendChild(startBtn);
  } else {
    const timerTitle = document.createElement('h2');
    timerTitle.textContent = t('capture.timer.runningHeading');
    timerSection.appendChild(timerTitle);

    const runningDesc = document.createElement('p');
    runningDesc.className = 'timer-running-desc';
    runningDesc.textContent =
      state.activeTimer.description || t('capture.timer.noDescription');
    timerSection.appendChild(runningDesc);

    const runningMeta = document.createElement('p');
    runningMeta.className = 'timer-running-meta';
    runningMeta.textContent = t('capture.timer.runningMeta', {
      category: state.activeTimer.category,
      type: state.activeTimer.planned
        ? t('common.planned')
        : t('common.unplanned'),
    });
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
    stopBtn.textContent = t('capture.timer.stop');
    stopBtn.dataset.role = 'timer-stop';
    timerSection.appendChild(stopBtn);
  }

  container.appendChild(timerSection);

  // ----- Form -----
  const form = document.createElement('div');
  form.className = 'capture-form';
  form.dataset.role = 'capture-form';

  const formTitle = document.createElement('h2');
  formTitle.textContent = t('capture.form.heading');
  form.appendChild(formTitle);

  const descField = document.createElement('div');
  descField.className = 'capture-form-field';

  const descLabel = document.createElement('span');
  descLabel.className = 'capture-label';
  descLabel.textContent = t('capture.form.descPlaceholder');
  descField.appendChild(descLabel);

  const descInput = document.createElement('input');
  descInput.type = 'text';
  descInput.placeholder = t('capture.form.descPlaceholder');
  descInput.dataset.role = 'desc';
  if (readOnly) descInput.disabled = true;
  descField.appendChild(descInput);

  const descErr = document.createElement('span');
  descErr.className = 'field-error';
  descErr.dataset.role = 'error-desc';
  descErr.hidden = true;
  descField.appendChild(descErr);

  form.appendChild(descField);

  const timesRow = document.createElement('div');
  timesRow.className = 'capture-form-times';

  const startField = document.createElement('div');
  startField.className = 'capture-form-field';

  const startInput = document.createElement('input');
  startInput.type = 'time';
  startInput.dataset.role = 'start';
  if (readOnly) startInput.disabled = true;
  startField.appendChild(startInput);

  const startErr = document.createElement('span');
  startErr.className = 'field-error';
  startErr.dataset.role = 'error-start';
  startErr.hidden = true;
  startField.appendChild(startErr);

  timesRow.appendChild(startField);

  const endField = document.createElement('div');
  endField.className = 'capture-form-field';

  const endInput = document.createElement('input');
  endInput.type = 'time';
  endInput.dataset.role = 'end';
  if (readOnly) endInput.disabled = true;
  endField.appendChild(endInput);

  const endErr = document.createElement('span');
  endErr.className = 'field-error';
  endErr.dataset.role = 'error-end';
  endErr.hidden = true;
  endField.appendChild(endErr);

  timesRow.appendChild(endField);

  form.appendChild(timesRow);

  const presetRow = document.createElement('div');
  presetRow.className = 'time-presets';
  presetRow.dataset.role = 'time-presets';

  const nowBtn = document.createElement('button');
  nowBtn.type = 'button';
  nowBtn.className = 'time-preset';
  nowBtn.textContent = t('capture.preset.now');
  nowBtn.dataset.preset = 'now';
  if (readOnly) nowBtn.disabled = true;
  presetRow.appendChild(nowBtn);

  const fiveAgoBtn = document.createElement('button');
  fiveAgoBtn.type = 'button';
  fiveAgoBtn.className = 'time-preset';
  fiveAgoBtn.textContent = t('capture.preset.fiveAgo');
  fiveAgoBtn.dataset.preset = 'five-ago';
  if (readOnly) fiveAgoBtn.disabled = true;
  presetRow.appendChild(fiveAgoBtn);

  const hasReality = reality.length > 0;

  const afterLastBtn = document.createElement('button');
  afterLastBtn.type = 'button';
  afterLastBtn.className = 'time-preset';
  afterLastBtn.textContent = t('capture.preset.afterLast');
  afterLastBtn.dataset.preset = 'after-last';
  afterLastBtn.disabled = !hasReality || readOnly;
  presetRow.appendChild(afterLastBtn);

  form.appendChild(presetRow);

  const chipsRow = document.createElement('div');
  chipsRow.className = 'duration-chips';

  const durationBadge = document.createElement('span');
  durationBadge.className = 'capture-duration-badge';

  for (const mins of DURATION_CHIPS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'duration-chip';
    chip.textContent = `+${mins}`;
    chip.dataset.minutes = String(mins);
    if (readOnly) chip.disabled = true;
    chipsRow.appendChild(chip);
  }
  form.appendChild(chipsRow);
  form.appendChild(durationBadge);

  const typeRow = document.createElement('div');
  typeRow.className = 'capture-toggle';
  typeRow.dataset.role = 'entry-type-toggle';
  const plannedBtn = document.createElement('button');
  plannedBtn.type = 'button';
  plannedBtn.className = 'capture-toggle-btn';
  plannedBtn.textContent = t('common.planned');
  plannedBtn.dataset.typeValue = 'planned';
  if (readOnly) plannedBtn.disabled = true;
  typeRow.appendChild(plannedBtn);

  const unplannedBtn = document.createElement('button');
  unplannedBtn.type = 'button';
  unplannedBtn.className = 'capture-toggle-btn active';
  unplannedBtn.textContent = t('common.unplanned');
  unplannedBtn.dataset.typeValue = 'unplanned';
  if (readOnly) unplannedBtn.disabled = true;
  typeRow.appendChild(unplannedBtn);

  form.appendChild(typeRow);

  const categoryRow = document.createElement('div');
  categoryRow.className = 'capture-subcats';
  categoryRow.dataset.role = 'category-row';
  for (const category of VALID_CATEGORIES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'capture-subcat';
    chip.textContent = category;
    chip.dataset.subcat = category;
    if (readOnly) chip.disabled = true;
    categoryRow.appendChild(chip);
  }
  form.appendChild(categoryRow);

  const submit = document.createElement('button');
  submit.type = 'button';
  submit.textContent = t('capture.submit');
  submit.dataset.role = 'submit';
  submit.className = 'btn-log';
  if (readOnly) submit.disabled = true;
  form.appendChild(submit);

  container.appendChild(form);

  // ----- Feed -----
  const feed = document.createElement('div');
  feed.className = 'timeline-feed';
  feed.dataset.role = 'feed';

  if (reality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'feed-empty';
    empty.textContent = t('capture.feed.empty');
    feed.appendChild(empty);
  } else {
    const groups = groupByHour(state);
    for (const group of groups) {
      feed.appendChild(renderFeedGroup(group, readOnly));
    }
  }

  container.appendChild(feed);
}

interface HourGroup {
  hour: number;
  entries: { entry: RealityEntry; index: number }[];
  totalMins: number;
}

function groupByHour(state: AppState): HourGroup[] {
  const buckets = new Map<number, HourGroup>();

  // Use global index so dispatch actions target the right item.
  const indexed = state.reality
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => entry.dateKey === state.selectedDateKey);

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

function renderFeedGroup(group: HourGroup, readOnly: boolean): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'feed-group';

  const header = document.createElement('h3');
  header.className = 'feed-group-header';
  header.textContent = hourLabel(group.hour);
  wrap.appendChild(header);

  for (const { entry, index } of group.entries) {
    wrap.appendChild(renderFeedCard(entry, index, readOnly));
  }

  const footer = document.createElement('p');
  footer.className = 'feed-group-footer';
  footer.textContent = t('capture.feed.groupTotal', { mins: group.totalMins });
  wrap.appendChild(footer);

  return wrap;
}

function renderFeedCard(entry: RealityEntry, index: number, readOnly: boolean): HTMLElement {
  const item = document.createElement('div');
  item.className = 'feed-item';

  const line = document.createElement('div');
  line.className = 'feed-line';
  const dot = document.createElement('div');
  dot.className = 'feed-dot';
  const connector = document.createElement('div');
  connector.className = 'feed-connector';
  line.appendChild(dot);
  line.appendChild(connector);
  item.appendChild(line);

  const content = document.createElement('div');
  content.className = 'feed-content';

  const timeEl = document.createElement('div');
  timeEl.className = 'feed-time';
  timeEl.textContent = formatTimestamp(entry.startTimestamp, '12h');
  content.appendChild(timeEl);

  const text = document.createElement('p');
  text.className = 'feed-text';
  text.textContent = entry.description;
  content.appendChild(text);

  const meta = document.createElement('div');
  meta.className = 'feed-meta';
  meta.textContent = t('capture.feed.cardMeta', {
    start: formatTimestamp(entry.startTimestamp, '12h'),
    end: formatTimestamp(entry.endTimestamp, '12h'),
    mins: computeDurationMins(entry.startTimestamp, entry.endTimestamp),
    category: entry.category,
  });
  content.appendChild(meta);

  const plannedBadge = document.createElement('span');
  plannedBadge.className = entry.planned
    ? 'feed-planned-badge planned'
    : 'feed-planned-badge unplanned';
  plannedBadge.textContent = entry.planned
    ? t('common.planned')
    : t('common.unplanned');
  content.appendChild(plannedBadge);

  if (!readOnly) {
    const actions = document.createElement('div');
    actions.className = 'feed-actions';

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'feed-edit';
    edit.textContent = t('common.edit');
    edit.dataset.role = 'edit';
    edit.dataset.index = String(index);
    actions.appendChild(edit);

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'feed-delete';
    del.textContent = t('common.delete');
    del.dataset.role = 'delete';
    del.dataset.index = String(index);
    actions.appendChild(del);

    content.appendChild(actions);
  }

  item.appendChild(content);
  return item;
}

export function bindCaptureEvents(
  container: HTMLElement,
  dispatch: Store['dispatch'],
  getState?: () => AppState
): void {
  // Bindings remain attached even when readOnly — handlers check state.

  const timerSection = container.querySelector<HTMLElement>('[data-role="timer-section"]');

  if (timerSection) {
    timerSection.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!getState) return;

      const state = getState();
      if (isPastKey(state.selectedDateKey) && !state.editOverride) return;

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
        if (getState().activeTimer !== null) {
          const err = timerSection.querySelector<HTMLElement>('[data-role="timer-error"]');
          if (err) {
            err.textContent = t('capture.timer.stopFirst');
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
        TelegramBridge.hapticLight();
        return;
      }
    });
  }

  const form = container.querySelector<HTMLElement>('[data-role="capture-form"]');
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
    if (submitBtn) {
      submitBtn.textContent =
        label === 'Log' ? t('capture.submit') : t('capture.submitUpdate');
    }
  }

  if (form) {
    form.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!getState) return;

      const state = getState();
      if (isPastKey(state.selectedDateKey) && !state.editOverride) return;

      // ----- Submit button -----
      const submitBtn = target.closest<HTMLElement>('[data-role="submit"]');
      if (submitBtn) {
        clearAllFieldErrors();

        const desc = form.querySelector<HTMLInputElement>('[data-role="desc"]');
        const start = form.querySelector<HTMLInputElement>('[data-role="start"]');
        const end = form.querySelector<HTMLInputElement>('[data-role="end"]');
        const selectedCategory = form.querySelector<HTMLElement>('.capture-subcat.active');
        const selectedType = form.querySelector<HTMLElement>('.capture-toggle-btn.active');

        const descValue = desc?.value.trim() ?? '';
        const startValue = start?.value ?? '';
        const endValue = end?.value ?? '';
        const category = selectedCategory?.dataset.subcat ?? 'other';
        const planned = (selectedType?.dataset.typeValue ?? 'unplanned') === 'planned';

        let hasError = false;

        if (descValue === '') {
          fieldError('desc', t('capture.error.descEmpty'));
          hasError = true;
        }
        if (!startValue) {
          fieldError('start', t('capture.error.startRequired'));
          hasError = true;
        }
        if (!endValue) {
          fieldError('end', t('capture.error.endRequired'));
          hasError = true;
        }
        if (hasError) return;

        const dateKey = state.selectedDateKey;

        let startTimestamp: number;
        let endTimestamp: number;
        try {
          startTimestamp = timeInputToTimestamp(dateKey, startValue);
          endTimestamp = timeInputToTimestamp(dateKey, endValue);
        } catch {
          fieldError('start', t('capture.error.timeFormat'));
          return;
        }
        if (endTimestamp <= startTimestamp) {
          fieldError('end', t('capture.error.endAfterStart'));
          return;
        }

        const editingIdxRaw = form.dataset.editingIndex;

        if (editingIdxRaw !== undefined) {
          const editingIdx = Number(editingIdxRaw);
          const original = state.reality[editingIdx];

          if (Number.isInteger(editingIdx) && original !== undefined) {
            const updated: RealityEntry = {
              id: original.id,
              dateKey,
              startTimestamp,
              endTimestamp,
              description: descValue,
              planned,
              category,
              source: original.source,
            };
            dispatch({ type: 'DeleteRealityEntry', index: editingIdx });
            dispatch({ type: 'AddRealityEntry', entry: updated });
            TelegramBridge.hapticLight();
          } else {
            const entry: RealityEntry = {
              id: newId(),
              dateKey,
              startTimestamp,
              endTimestamp,
              description: descValue,
              planned,
              category,
              source: 'manual',
            };
            dispatch({ type: 'AddRealityEntry', entry });
            TelegramBridge.hapticLight();
          }

          delete form.dataset.editingIndex;
          setSubmitLabel('Log');
        } else {
          const entry: RealityEntry = {
            id: newId(),
            dateKey,
            startTimestamp,
            endTimestamp,
            description: descValue,
            planned,
            category,
            source: 'manual',
          };
          dispatch({ type: 'AddRealityEntry', entry });
          TelegramBridge.hapticLight();
        }

        form.querySelectorAll('.capture-subcat.active').forEach((c) => c.classList.remove('active'));
        const unplannedToggle = form.querySelector<HTMLElement>('[data-type-value="unplanned"]');
        if (unplannedToggle) {
          form.querySelectorAll('.capture-toggle-btn').forEach((b) => b.classList.remove('active'));
          unplannedToggle.classList.add('active');
        }
        clearAllFieldErrors();
        return;
      }

      // ----- Preset buttons -----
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
          const dayReality = state.reality.filter(
            (e) => e.dateKey === state.selectedDateKey
          );
          const last = dayReality[dayReality.length - 1];
          if (last) {
            startInput.value = timestampToTimeInput(last.endTimestamp);
            clearAllFieldErrors();
          }
        }
        return;
      }

      // ----- Duration chips -----
      const chip = target.closest<HTMLElement>('.duration-chip');
      if (chip) {
        const mins = Number(chip.dataset.minutes);
        const startInput = form.querySelector<HTMLInputElement>('[data-role="start"]');
        const endInput = form.querySelector<HTMLInputElement>('[data-role="end"]');
        if (!startInput || !endInput) return;
        if (!startInput.value) {
          fieldError('start', t('capture.error.startFirst'));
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

      // ----- Category chips -----
      const categoryChip = target.closest<HTMLElement>('.capture-subcat');
      if (categoryChip) {
        form.querySelectorAll('.capture-subcat').forEach((c) => c.classList.remove('active'));
        categoryChip.classList.add('active');
        return;
      }

      // ----- Planned / Unplanned toggle -----
      const typeBtn = target.closest<HTMLElement>('.capture-toggle-btn');
      if (typeBtn) {
        form.querySelectorAll('.capture-toggle-btn').forEach((b) => b.classList.remove('active'));
        typeBtn.classList.add('active');
        return;
      }
    });
  }

  if (feed) {
    feed.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      if (!getState) return;

      const state = getState();
      if (isPastKey(state.selectedDateKey) && !state.editOverride) return;

      const editBtn = target.closest<HTMLElement>('[data-role="edit"]');
      if (editBtn) {
        if (!form) return;
        const idx = Number(editBtn.dataset.index);
        if (!Number.isInteger(idx)) return;
        const entry = state.reality[idx];
        if (!entry) return;

        const descInput = form.querySelector<HTMLInputElement>('[data-role="desc"]');
        const startInput = form.querySelector<HTMLInputElement>('[data-role="start"]');
        const endInput = form.querySelector<HTMLInputElement>('[data-role="end"]');

        if (descInput) descInput.value = entry.description;
        if (startInput) startInput.value = timestampToTimeInput(entry.startTimestamp);
        if (endInput) endInput.value = timestampToTimeInput(entry.endTimestamp);

        form.querySelectorAll('.capture-toggle-btn').forEach((b) => b.classList.remove('active'));
        const typeValue = entry.planned ? 'planned' : 'unplanned';
        const typeBtn = form.querySelector<HTMLElement>(`[data-type-value="${typeValue}"]`);
        if (typeBtn) typeBtn.classList.add('active');

        form.querySelectorAll('.capture-subcat').forEach((c) => c.classList.remove('active'));
        const chip = form.querySelector<HTMLElement>(
          `.capture-subcat[data-subcat="${entry.category}"]`
        );
        if (chip) chip.classList.add('active');

        form.dataset.editingIndex = String(idx);
        setSubmitLabel('Update');
        clearAllFieldErrors();
        return;
      }

      const delBtn = target.closest<HTMLElement>('[data-role="delete"]');
      if (delBtn) {
        const idx = Number(delBtn.dataset.index);
        if (!Number.isInteger(idx)) return;
        const entry = state.reality[idx];
        if (!entry) return;

        pendingUndo = { entry, index: idx };
        dispatch({ type: 'DeleteRealityEntry', index: idx });

        showToast(t('toast.realityEntryDeleted'), {
          action: {
            label: t('common.undo'),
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