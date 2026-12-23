// src/ui/dateBar.ts
import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { shiftDateKey, isPastKey } from '../domain/dates';
import { currentDayKey } from '../domain/dayWindow';
import { t } from '../i18n';

export function renderDateBar(state: AppState, container: HTMLElement): void {
  container.textContent = '';
  container.className = 'date-bar';

  const selected = state.selectedDateKey;
  const today = currentDayKey(state.settings.dayStartHour);

  const prevButton = document.createElement('button');
  prevButton.type = 'button';
  prevButton.className = 'date-bar-prev';
  prevButton.dataset.role = 'date-prev';
  prevButton.textContent = '‹';
  container.appendChild(prevButton);

  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.className = 'date-bar-input';
  dateInput.dataset.role = 'date-input';
  dateInput.value = selected;
  dateInput.max = today;
  container.appendChild(dateInput);

  const nextButton = document.createElement('button');
  nextButton.type = 'button';
  nextButton.className = 'date-bar-next';
  nextButton.dataset.role = 'date-next';
  nextButton.textContent = '›';
  nextButton.disabled = selected >= today;
  container.appendChild(nextButton);

  if (isPastKey(selected, today)) {
    const notice = document.createElement('span');
    notice.className = 'date-bar-notice';
    notice.textContent = t('dateBar.pastDayNotice');
    container.appendChild(notice);

    const overrideButton = document.createElement('button');
    overrideButton.type = 'button';
    overrideButton.className = 'date-bar-override';
    overrideButton.dataset.role = 'date-override';
    overrideButton.textContent = state.editOverride
      ? t('dateBar.editingUnlocked')
      : t('dateBar.editAnyway');
    container.appendChild(overrideButton);
  }
}

export function bindDateBarEvents(
  container: HTMLElement,
  dispatch: Store['dispatch'],
  dayStartHour: number
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    const prevButton = target.closest<HTMLElement>('[data-role="date-prev"]');
    if (prevButton) {
      const input = container.querySelector<HTMLInputElement>('[data-role="date-input"]');
      const current = input?.value ?? currentDayKey(dayStartHour);
      const next = shiftDateKey(current, -1);
      dispatch({ type: 'SetSelectedDate', dateKey: next });
      return;
    }

    const nextButton = target.closest<HTMLElement>('[data-role="date-next"]');
    if (nextButton) {
      const input = container.querySelector<HTMLInputElement>('[data-role="date-input"]');
      const current = input?.value ?? currentDayKey(dayStartHour);
      const next = shiftDateKey(current, 1);
      const today = currentDayKey(dayStartHour);
      if (next > today) return;
      dispatch({ type: 'SetSelectedDate', dateKey: next });
      return;
    }

    const overrideButton = target.closest<HTMLElement>('[data-role="date-override"]');
    if (overrideButton) {
      dispatch({ type: 'ToggleEditOverride' });
      return;
    }
  });

  container.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.dataset.role !== 'date-input') return;
    const value = target.value;
    if (!value) return;
    // Basic shape validation: YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    const today = currentDayKey(dayStartHour);
    const clamped = value > today ? today : value;
    dispatch({ type: 'SetSelectedDate', dateKey: clamped });
  });
}