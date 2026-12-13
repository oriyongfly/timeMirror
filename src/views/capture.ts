import type { AppState, RealityEntry } from '../domain/types';
import type { Store } from '../state/store';
import { parseTimeToMinutes, formatMinutesToTime } from '../domain/time';

const VALID_SUBCATS = [
  'deep-work', 'emails', 'meetings', 'admin', 'planning',
  'exercise', 'social', 'notifications', 'lunch', 'break',
  'learning', 'other',
] as const;

const DURATION_CHIPS = [5, 10, 15, 30, 60] as const;

function isRealityEntryType(value: string): value is 'planned' | 'unplanned' | 'break' {
  return value === 'planned' || value === 'unplanned' || value === 'break';
}

export function renderCaptureZone(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-capture');
  if (!container) return;

  container.textContent = '';

  // ----- Form -----
  const form = document.createElement('form');
  form.className = 'capture-form';
  form.dataset.role = 'capture-form';

  const formTitle = document.createElement('h2');
  formTitle.textContent = 'Log activity';
  form.appendChild(formTitle);

  const descInput = document.createElement('input');
  descInput.type = 'text';
  descInput.placeholder = 'What did you just do?';
  descInput.dataset.role = 'desc';
  form.appendChild(descInput);

  const startInput = document.createElement('input');
  startInput.type = 'time';
  startInput.dataset.role = 'start';
  form.appendChild(startInput);

  const endInput = document.createElement('input');
  endInput.type = 'time';
  endInput.dataset.role = 'end';
  form.appendChild(endInput);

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

  const subcatRow = document.createElement('div');
  subcatRow.className = 'subcat-chips';
  subcatRow.dataset.role = 'subcat-row';
  for (const subcat of VALID_SUBCATS) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'subcat-chip';
    chip.textContent = subcat;
    chip.dataset.subcat = subcat;
    subcatRow.appendChild(chip);
  }
  form.appendChild(subcatRow);

  const errorMsg = document.createElement('p');
  errorMsg.className = 'form-error';
  errorMsg.dataset.role = 'error';
  errorMsg.hidden = true;
  form.appendChild(errorMsg);

  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.textContent = 'Log';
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
    state.reality.forEach((entry, index) => {
      feed.appendChild(renderFeedCard(entry, index));
    });
  }

  container.appendChild(feed);
}

function renderFeedCard(entry: RealityEntry, index: number): HTMLElement {
  const card = document.createElement('div');
  card.className = 'feed-card';

  const text = document.createElement('p');
  text.className = 'feed-text';
  text.textContent = entry.text;
  card.appendChild(text);

  const meta = document.createElement('p');
  meta.className = 'feed-meta';
  meta.textContent = `${entry.startTime} – ${entry.endTime} · ${entry.durationMins}m · ${entry.subcat}`;
  card.appendChild(meta);

  const del = document.createElement('button');
  del.type = 'button';
  del.className = 'feed-delete';
  del.textContent = 'Delete';
  del.dataset.role = 'delete';
  del.dataset.index = String(index);
  card.appendChild(del);

  return card;
}

export function bindCaptureEvents(
  container: HTMLElement,
  dispatch: Store['dispatch']
): void {
  const form = container.querySelector<HTMLFormElement>('[data-role="capture-form"]');
  const feed = container.querySelector<HTMLElement>('[data-role="feed"]');
  const errorMsg = container.querySelector<HTMLElement>('[data-role="error"]');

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

  // ----- Duration chips -----
  if (form) {
    form.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;

      const chip = target.closest<HTMLElement>('.duration-chip');
      if (chip) {
        const mins = Number(chip.dataset.minutes);
        const startInput = form.querySelector<HTMLInputElement>('[data-role="start"]');
        const endInput = form.querySelector<HTMLInputElement>('[data-role="end"]');
        if (startInput && endInput && startInput.value && Number.isFinite(mins)) {
          try {
            const startM = parseTimeToMinutes(startInput.value);
            endInput.value = formatMinutesToTime(startM + mins);
            setError(null);
          } catch {
            setError('Start time is not valid.');
          }
        }
        return;
      }

      const subcatChip = target.closest<HTMLElement>('.subcat-chip');
      if (subcatChip) {
        form.querySelectorAll('.subcat-chip').forEach((c) => c.classList.remove('selected'));
        subcatChip.classList.add('selected');
        return;
      }
    });

    // ----- Submit -----
    form.addEventListener('submit', (event) => {
      event.preventDefault();

      const desc = form.querySelector<HTMLInputElement>('[data-role="desc"]');
      const start = form.querySelector<HTMLInputElement>('[data-role="start"]');
      const end = form.querySelector<HTMLInputElement>('[data-role="end"]');
      const selectedSubcat = form.querySelector<HTMLElement>('.subcat-chip.selected');
      const selectedType = form.querySelector<HTMLInputElement>(
        'input[name="entry-type"]:checked'
      );

      const textValue = desc?.value.trim() ?? '';
      const startValue = start?.value ?? '';
      const endValue = end?.value ?? '';
      const subcat = selectedSubcat?.dataset.subcat ?? 'other';
      const typeValue = selectedType?.value ?? 'unplanned';

      if (textValue === '') {
        setError('Description cannot be empty.');
        return;
      }
      if (!startValue || !endValue) {
        setError('Start and end times are required.');
        return;
      }

      let startMins: number;
      let endMins: number;
      try {
        startMins = parseTimeToMinutes(startValue);
        endMins = parseTimeToMinutes(endValue);
      } catch {
        setError('Times must be in H:MM AM/PM format.');
        return;
      }
      if (endMins <= startMins) {
        setError('End time must be after start time.');
        return;
      }

      const type = isRealityEntryType(typeValue) ? typeValue : 'unplanned';
      const entry: RealityEntry = {
        text: textValue,
        startTime: startValue,
        endTime: endValue,
        startMins,
        endMins,
        durationMins: endMins - startMins,
        type,
        planned: type === 'planned',
        subcat,
      };

      dispatch({ type: 'AddRealityEntry', entry });

      form.reset();
      form.querySelectorAll('.subcat-chip.selected').forEach((c) => c.classList.remove('selected'));
      const unplanned = form.querySelector<HTMLInputElement>('input[name="entry-type"][value="unplanned"]');
      if (unplanned) unplanned.checked = true;
      setError(null);
    });
  }

  // ----- Feed delete (delegation) -----
  if (feed) {
    feed.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const btn = target.closest<HTMLElement>('[data-role="delete"]');
      if (!btn) return;
      const idx = Number(btn.dataset.index);
      if (!Number.isInteger(idx)) return;
      dispatch({ type: 'DeleteRealityEntry', index: idx });
    });
  }
}