// src/views/admin.ts
import type { AppState } from '../domain/types';
import type { Store } from '../state/store';
import { formatTimestamp } from '../domain/time';
import { isPastKey, todayKey } from '../domain/dates';
import { showToast } from '../ui/toast';
import { exportData, importData } from '../storage/backup';
import { realityToCsv, planToCsv } from '../storage/csv';
import { DEFAULT_TEMPLATES } from '../domain/defaultTemplates';
import { computeStorageUsage } from '../storage/usage';
import { renderHelp } from './help';
import { t } from '../i18n';
import { computePlanCompleteness } from '../analytics/planCompleteness';
import { drawRadialGauge } from '../charts/radialGauge';
import { VALID_CATEGORIES } from '../domain/categories';
import { wallTimeToTimestamp, dayWindow, currentDayKey } from '../domain/dayWindow';

function todayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function keyFromUtc(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pb-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function downloadText(
  text: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function makeSection(role: string, titleText: string): {
  section: HTMLDivElement;
  body: HTMLDivElement;
} {
  const section = document.createElement('div');
  section.className = 'admin-section open';
  section.dataset.role = role;

  const header = document.createElement('div');
  header.className = 'admin-section-header';
  header.dataset.role = `${role}-header`;

  const title = document.createElement('span');
  title.className = 'admin-section-title';
  title.textContent = titleText;
  header.appendChild(title);

  const chevron = document.createElement('span');
  chevron.className = 'admin-section-chevron';
  chevron.textContent = '▾';
  header.appendChild(chevron);

  section.appendChild(header);

  const body = document.createElement('div');
  body.className = 'admin-section-body';
  section.appendChild(body);

  header.addEventListener('click', () => {
    section.classList.toggle('open');
  });

  return { section, body };
}

/** Formats minutes-from-anchor as HH:MM. */
function formatAnchorMins(mins: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(mins)));
  const hh = Math.floor(clamped / 60);
  const mm = clamped % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

function toneForCompleteness(value: number): 'good' | 'warn' | 'bad' {
  if (value >= 0.9) return 'good';
  if (value >= 0.5) return 'warn';
  return 'bad';
}

export function renderAdmin(state: AppState, root?: HTMLElement): void {
  const container = root ?? document.getElementById('view-admin');
  if (!container) return;

  container.textContent = '';

  const selected = state.selectedDateKey;
  const readOnly =
    isPastKey(selected, currentDayKey(state.settings.dayStartHour)) &&
    !state.editOverride;

  const dayPlan = state.plan.filter((b) => b.dateKey === selected);
  const dayReality = state.reality.filter((e) => e.dateKey === selected);

  if (readOnly) {
    const hint = document.createElement('p');
    hint.className = 'gate-hint';
    hint.textContent = t('admin.gateHint');
    container.appendChild(hint);
  }

  // ----- Plan section -----
  const { section: planSection, body: planBody } = makeSection(
    'plan-section',
    t('admin.plan.heading')
  );

  // ----- Gate card (top of Plan section body, before the list) -----
  const completeness = computePlanCompleteness(
    state.plan,
    selected,
    state.settings.dayStartHour
  );
  const isComplete = completeness.completeness === 1;

  const gateCard = document.createElement('div');
  gateCard.className = 'admin-plan-gate';
  gateCard.dataset.role = 'plan-gate';

  const gateTitle = document.createElement('h3');
  gateTitle.textContent = t('admin.plan.gateTitle');
  gateCard.appendChild(gateTitle);

  const gaugeContainer = document.createElement('div');
  gaugeContainer.className = 'admin-plan-gauge';
  drawRadialGauge(gaugeContainer, {
    value: completeness.completeness,
    label: t('admin.plan.gateTitle'),
    tone: toneForCompleteness(completeness.completeness),
    size: 96,
  });
  gateCard.appendChild(gaugeContainer);

  const progressLine = document.createElement('p');
  progressLine.className = 'admin-plan-gate-progress';
  progressLine.textContent = t('admin.plan.gateProgress', {
    covered: completeness.coveredMinutes,
  });
  gateCard.appendChild(progressLine);

  if (completeness.gaps.length > 0) {
    const gapsLine = document.createElement('p');
    gapsLine.className = 'admin-plan-gate-gaps';
    const gapTexts = completeness.gaps
      .slice(0, 3)
      .map(
        (g) => `${formatAnchorMins(g.startMins)}–${formatAnchorMins(g.endMins)}`
      );
    gapsLine.textContent = t('admin.plan.missingGaps', {
      gaps: gapTexts.join(', '),
    });
    gateCard.appendChild(gapsLine);
  }

  if (isComplete) {
    const completeLine = document.createElement('p');
    completeLine.className = 'admin-plan-gate-complete';
    completeLine.textContent = t('admin.plan.complete');
    gateCard.appendChild(completeLine);
  } else {
    const hintLine = document.createElement('p');
    hintLine.className = 'admin-plan-gate-hint';
    hintLine.textContent = t('admin.plan.gateHint');
    gateCard.appendChild(hintLine);
  }

  const goMorningBtn = document.createElement('button');
  goMorningBtn.type = 'button';
  goMorningBtn.className = 'admin-btn primary';
  goMorningBtn.dataset.role = 'go-morning';
  goMorningBtn.textContent = t('admin.plan.goMorning');
  goMorningBtn.disabled = !isComplete;
  goMorningBtn.dataset.disabled = isComplete ? 'false' : 'true';
  gateCard.appendChild(goMorningBtn);

  planBody.appendChild(gateCard);

  // ----- Schedule preview (below gate card, above add form) -----
  const previewBox = document.createElement('div');
  previewBox.className = 'admin-schedule-preview';
  previewBox.dataset.role = 'schedule-preview';

  const previewTitle = document.createElement('h3');
  previewTitle.textContent = t('admin.plan.schedulePreviewTitle');
  previewBox.appendChild(previewTitle);

  if (dayPlan.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = t('admin.plan.empty');
    previewBox.appendChild(empty);
  } else {
    const sorted = [...dayPlan].sort(
      (a, b) => a.startTimestamp - b.startTimestamp
    );
    for (const block of sorted) {
      const endTimestamp = block.startTimestamp + block.durationMins * 60_000;
      const row = document.createElement('div');
      row.className = 'admin-schedule-row';
      row.textContent = `${formatTimestamp(block.startTimestamp, '12h')} – ${formatTimestamp(endTimestamp, '12h')} · ${block.label} · ${block.durationMins}m · ${block.category}`;
      previewBox.appendChild(row);
    }
  }
  planBody.appendChild(previewBox);

  // ----- Existing plan list (no reorder buttons) -----
  if (dayPlan.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = t('admin.plan.empty');
    planBody.appendChild(empty);
  } else {
    const list = document.createElement('div');
    list.className = 'admin-list-preview';

    dayPlan.forEach((item) => {
      const globalIndex = state.plan.findIndex((p) => p.id === item.id);
      const row = document.createElement('div');
      row.className = 'admin-list-item';

      const label = document.createElement('span');
      label.className = 'admin-row-label';
      label.textContent = t('admin.plan.row', {
        time: formatTimestamp(item.startTimestamp, '12h'),
        label: item.label,
        mins: item.durationMins,
      });
      row.appendChild(label);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'admin-btn danger';
      del.textContent = t('common.delete');
      del.dataset.action = 'delete-plan';
      del.dataset.index = String(globalIndex);
      del.disabled = readOnly;
      row.appendChild(del);

      list.appendChild(row);
    });

    planBody.appendChild(list);
  }

  const addForm = document.createElement('form');
  addForm.className = 'admin-add-form';
  addForm.dataset.role = 'add-plan-form';

  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.className = 'admin-input';
  timeInput.dataset.role = 'plan-time';
  if (readOnly) timeInput.disabled = true;
  addForm.appendChild(timeInput);

  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.className = 'admin-input';
  labelInput.placeholder = t('admin.plan.placeholderLabel');
  labelInput.dataset.role = 'plan-label';
  if (readOnly) labelInput.disabled = true;
  addForm.appendChild(labelInput);

  const durInput = document.createElement('input');
  durInput.type = 'number';
  durInput.min = '1';
  durInput.className = 'admin-input';
  durInput.placeholder = t('admin.plan.placeholderDuration');
  durInput.dataset.role = 'plan-duration';
  if (readOnly) durInput.disabled = true;
  addForm.appendChild(durInput);

  const categorySelect = document.createElement('select');
  categorySelect.className = 'admin-select';
  categorySelect.dataset.role = 'plan-category';
  if (readOnly) categorySelect.disabled = true;
  for (const cat of VALID_CATEGORIES) {
    const option = document.createElement('option');
    option.value = cat;
    option.textContent = cat;
    categorySelect.appendChild(option);
  }
  categorySelect.value = 'other';
  addForm.appendChild(categorySelect);

  const errorMsg = document.createElement('p');
  errorMsg.className = 'form-error';
  errorMsg.dataset.role = 'error';
  errorMsg.hidden = true;
  addForm.appendChild(errorMsg);

  const addBtn = document.createElement('button');
  addBtn.type = 'submit';
  addBtn.className = 'admin-btn primary';
  addBtn.textContent = t('admin.plan.addButton');
  if (readOnly) addBtn.disabled = true;
  addForm.appendChild(addBtn);

  planBody.appendChild(addForm);

  // ----- Templates subsection -----
  const templatesBox = document.createElement('div');
  templatesBox.className = 'admin-templates';
  templatesBox.dataset.role = 'templates-section';

  const templatesTitle = document.createElement('h3');
  templatesTitle.textContent = t('admin.templates.heading');
  templatesBox.appendChild(templatesTitle);

  for (const template of DEFAULT_TEMPLATES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'admin-btn secondary';
    btn.textContent = t('admin.templates.apply', { name: template.name });
    btn.dataset.action = 'apply-template';
    btn.dataset.templateId = template.id;
    if (readOnly) btn.disabled = true;
    templatesBox.appendChild(btn);
  }

  planBody.appendChild(templatesBox);
  container.appendChild(planSection);

  // ----- Reality section -----
  const { section: realitySection, body: realityBody } = makeSection(
    'reality-section',
    t('admin.reality.heading')
  );

  if (dayReality.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-state';
    empty.textContent = t('admin.reality.empty');
    realityBody.appendChild(empty);
  } else {
    const list = document.createElement('div');
    list.className = 'admin-list-preview';

    dayReality.forEach((entry) => {
      const globalIndex = state.reality.findIndex((e) => e.id === entry.id);
      const row = document.createElement('div');
      row.className = 'admin-list-item';

      const label = document.createElement('span');
      label.className = 'admin-row-label';
      label.textContent = t('admin.reality.row', {
        start: formatTimestamp(entry.startTimestamp, '12h'),
        end: formatTimestamp(entry.endTimestamp, '12h'),
        description: entry.description,
        category: entry.category,
      });
      row.appendChild(label);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'admin-btn danger';
      del.textContent = t('common.delete');
      del.dataset.action = 'delete-reality';
      del.dataset.index = String(globalIndex);
      del.disabled = readOnly;
      row.appendChild(del);

      list.appendChild(row);
    });

    realityBody.appendChild(list);
  }

  container.appendChild(realitySection);

  // ----- Data section -----
  const { section: dataSection, body: dataBody } = makeSection(
    'data-section',
    t('admin.data.heading')
  );

  // ----- Day starts at -----
  const dayStartSelect = document.createElement('select');
  dayStartSelect.className = 'admin-select';
  dayStartSelect.dataset.role = 'day-start-select';
  for (let h = 0; h < 24; h += 1) {
    const option = document.createElement('option');
    option.value = String(h);
    option.textContent = `${String(h).padStart(2, '0')}:00`;
    dayStartSelect.appendChild(option);
  }
  dayStartSelect.value = String(state.settings.dayStartHour);
  dataBody.appendChild(dayStartSelect);

  const exportBtn = document.createElement('button');
  exportBtn.type = 'button';
  exportBtn.className = 'admin-btn secondary';
  exportBtn.textContent = t('admin.data.export');
  exportBtn.dataset.action = 'export-data';
  dataBody.appendChild(exportBtn);

  const exportCsvLogBtn = document.createElement('button');
  exportCsvLogBtn.type = 'button';
  exportCsvLogBtn.className = 'admin-btn secondary';
  exportCsvLogBtn.textContent = t('admin.data.exportCsvLog');
  exportCsvLogBtn.dataset.action = 'export-csv-log';
  dataBody.appendChild(exportCsvLogBtn);

  const exportCsvPlanBtn = document.createElement('button');
  exportCsvPlanBtn.type = 'button';
  exportCsvPlanBtn.className = 'admin-btn secondary';
  exportCsvPlanBtn.textContent = t('admin.data.exportCsvPlan');
  exportCsvPlanBtn.dataset.action = 'export-csv-plan';
  dataBody.appendChild(exportCsvPlanBtn);

  const importBtn = document.createElement('button');
  importBtn.type = 'button';
  importBtn.className = 'admin-btn secondary';
  importBtn.textContent = t('admin.data.import');
  importBtn.dataset.action = 'import-data';
  if (readOnly) importBtn.disabled = true;
  dataBody.appendChild(importBtn);

  // ----- Storage & readout -----
  const usage = computeStorageUsage(state);

  const usageBlock = document.createElement('div');
  usageBlock.className = 'admin-usage';
  usageBlock.dataset.role = 'storage-usage';

  const usageTitle = document.createElement('h3');
  usageTitle.textContent = t('admin.storage.heading');
  usageBlock.appendChild(usageTitle);

  const stats = document.createElement('div');
  stats.className = 'admin-stats';

  const usageLineTexts: string[] = [
    t('admin.storage.planBlocks', { count: usage.planBlocks }),
    t('admin.storage.realityEntries', { count: usage.realityEntries }),
    t('admin.storage.completions', { count: usage.completions }),
    t('admin.storage.summaries', { count: usage.summaries }),
    t('admin.storage.templates', { count: usage.templates }),
    t('admin.storage.experiments', { count: usage.experiments }),
    t('admin.storage.approxSize', {
      kb: (usage.approximateBytes / 1024).toFixed(1),
    }),
  ];
  for (const lineText of usageLineTexts) {
    const stat = document.createElement('div');
    stat.className = 'admin-stat';
    stat.textContent = lineText;
    stats.appendChild(stat);
  }
  usageBlock.appendChild(stats);

  const retentionSelect = document.createElement('select');
  retentionSelect.className = 'admin-select';
  retentionSelect.dataset.role = 'retention-select';
  const retentionOptions: Array<{ value: string; label: string }> = [
    { value: '30', label: t('admin.retention.30') },
    { value: '90', label: t('admin.retention.90') },
    { value: '180', label: t('admin.retention.180') },
    { value: '365', label: t('admin.retention.365') },
    { value: 'all', label: t('admin.retention.all') },
  ];
  for (const opt of retentionOptions) {
    const option = document.createElement('option');
    option.value = opt.value;
    option.textContent = opt.label;
    retentionSelect.appendChild(option);
  }
  usageBlock.appendChild(retentionSelect);

  const trimButton = document.createElement('button');
  trimButton.type = 'button';
  trimButton.className = 'admin-btn warn';
  trimButton.dataset.role = 'trim-history';
  trimButton.textContent = t('admin.trim.button');
  usageBlock.appendChild(trimButton);

  dataBody.appendChild(usageBlock);

  // ----- Destructive zone -----
  const dangerZone = document.createElement('div');
  dangerZone.className = 'admin-danger';
  dangerZone.dataset.role = 'delete-all-zone';

  const dangerNote = document.createElement('p');
  dangerNote.className = 'admin-danger-note';
  dangerNote.textContent = t('admin.danger.note');
  dangerZone.appendChild(dangerNote);

  const deleteAllButton = document.createElement('button');
  deleteAllButton.type = 'button';
  deleteAllButton.className = 'admin-btn danger';
  deleteAllButton.dataset.role = 'delete-all';
  deleteAllButton.dataset.armed = 'false';
  deleteAllButton.textContent = t('admin.danger.button');
  dangerZone.appendChild(deleteAllButton);

  dataBody.appendChild(dangerZone);

  // ----- Help toggle -----
  const helpToggleBtn = document.createElement('button');
  helpToggleBtn.type = 'button';
  helpToggleBtn.className = 'admin-btn secondary';
  helpToggleBtn.textContent = 'Help';
  dataBody.appendChild(helpToggleBtn);

  const helpWrapper = document.createElement('div');
  helpWrapper.hidden = true;
  renderHelp(helpWrapper);
  dataBody.appendChild(helpWrapper);

  helpToggleBtn.addEventListener('click', () => {
    helpWrapper.hidden = !helpWrapper.hidden;
    helpToggleBtn.textContent = helpWrapper.hidden ? 'Help' : 'Hide Help';
  });

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.hidden = true;
  fileInput.dataset.role = 'import-file';
  dataBody.appendChild(fileInput);

  container.appendChild(dataSection);
}

export function bindAdminEvents(
  container: HTMLElement,
  dispatch: Store['dispatch'],
  getState?: () => AppState,
  navigate?: (view: string) => void
): void {
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const btn = target.closest<HTMLElement>('[data-action]');
    if (!btn) return;

    const action = btn.dataset.action;

    if (!getState) return;
    const state = getState();
    const readOnly =
      isPastKey(
        state.selectedDateKey,
        currentDayKey(state.settings.dayStartHour)
      ) && !state.editOverride;

    // Exports are allowed in read-only (backing up a past day is read-only-safe).
    if (action === 'export-data') {
      const json = exportData(state);
      downloadText(
        json,
        `timemirror-backup-${todayDateKey()}.json`,
        'application/json'
      );
      showToast(t('toast.backupExported'));
      return;
    }

    if (action === 'export-csv-log') {
      const csv = realityToCsv(state.reality);
      downloadText(csv, `timemirror-reality-${todayDateKey()}.csv`, 'text/csv');
      showToast(t('toast.csvLogExported'));
      return;
    }

    if (action === 'export-csv-plan') {
      const csv = planToCsv(state.plan);
      downloadText(csv, `timemirror-plan-${todayDateKey()}.csv`, 'text/csv');
      showToast(t('toast.csvPlanExported'));
      return;
    }

    if (readOnly) return;

    if (action === 'import-data') {
      const fileInput = container.querySelector<HTMLInputElement>(
        '[data-role="import-file"]'
      );
      fileInput?.click();
      return;
    }

    if (action === 'apply-template') {
      const templateId = btn.dataset.templateId;
      const template = DEFAULT_TEMPLATES.find((t) => t.id === templateId);
      if (!template) return;

      const ok = window.confirm(
        t('admin.templates.confirmReplace', { name: template.name })
      );
      if (!ok) return;

      const dateKey = state.selectedDateKey;
      const [y, mo, d] = dateKey.split('-').map(Number);
      const baseMs = Date.UTC(y, mo - 1, d, state.settings.dayStartHour, 0, 0);

      const newBlocks = template.blocks.map((b) => ({
        id: newId(),
        dateKey,
        startTimestamp: baseMs + b.offsetMins * 60_000,
        durationMins: b.durationMins,
        label: b.label,
        category: b.category,
        priority: b.priority,
        mustDo: b.mustDo,
      }));

      // Preserve blocks from other dates; replace only the selected date's blocks.
      const otherDates = state.plan.filter((b) => b.dateKey !== dateKey);
      const plan = [...otherDates, ...newBlocks];

      dispatch({ type: 'ReplacePlan', plan });
      showToast(t('toast.templateApplied', { name: template.name }));
      return;
    }

    const idx = Number(btn.dataset.index);
    if (!Number.isInteger(idx)) return;

    if (action === 'delete-plan') {
      dispatch({ type: 'DeletePlanItem', index: idx });
      showToast(t('toast.planItemDeleted'));
    } else if (action === 'delete-reality') {
      dispatch({ type: 'DeleteRealityEntry', index: idx });
      showToast(t('toast.realityEntryDeleted'));
    }
  });

  // ----- Go to Morning (gated on full-day completeness) -----
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const btn = target.closest<HTMLElement>('[data-role="go-morning"]');
    if (!btn) return;
    if (btn.dataset.disabled === 'true') return;
    if (navigate) navigate('morning');
  });

  // ----- Add plan form (click and Enter-key delegation) -----
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const submitBtn = target.closest<HTMLElement>('button[type="submit"]');
    if (!submitBtn) return;
    const form = submitBtn.closest<HTMLFormElement>('[data-role="add-plan-form"]');
    if (!form) return;
    event.preventDefault();
    handleAddPlanForm(form, dispatch, getState);
  });

  container.addEventListener('submit', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLFormElement)) return;
    if (target.dataset.role !== 'add-plan-form') return;
    event.preventDefault();
    handleAddPlanForm(target, dispatch, getState);
  });

  // ----- Trim older data -----
  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const trimBtn = target.closest<HTMLElement>('[data-role="trim-history"]');
    if (!trimBtn) return;
    if (!getState) return;

    const state = getState();
    const retentionSelect = container.querySelector<HTMLSelectElement>(
      '[data-role="retention-select"]'
    );
    const retention = retentionSelect?.value ?? 'all';
    if (retention === 'all') return;

    const days = Number(retention);
    if (!Number.isFinite(days) || days <= 0) return;

    const [ty, tm, td] = todayKey().split('-').map(Number);
    const cutoffKey = keyFromUtc(Date.UTC(ty, tm - 1, td) - days * 86_400_000);

    const planBefore = state.plan.length;
    const realityBefore = state.reality.length;
    const summariesBefore = state.summaries.length;

    const planAfter = state.plan.filter((b) => b.dateKey >= cutoffKey).length;
    const realityAfter = state.reality.filter(
      (e) => e.dateKey >= cutoffKey
    ).length;
    const summariesAfter = state.summaries.filter(
      (s) => s.dateKey >= cutoffKey
    ).length;

    showToast(t('toast.trimBackupFirst'));

    const ok = window.confirm(
      t('admin.trim.confirm', {
        cutoff: cutoffKey,
        plan: planBefore - planAfter,
        reality: realityBefore - realityAfter,
        summaries: summariesBefore - summariesAfter,
      })
    );
    if (!ok) return;

    dispatch({ type: 'TrimHistoryBefore', cutoffDateKey: cutoffKey });
    showToast(
      t('toast.trimRemoved', {
        cutoff: cutoffKey,
        plan: planBefore - planAfter,
        reality: realityBefore - realityAfter,
        summaries: summariesBefore - summariesAfter,
      })
    );
  });

  // ----- Delete all my data (two-step inline confirmation) -----
  let deleteArmTimeout: number | null = null;

  container.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const btn = target.closest<HTMLElement>('[data-role="delete-all"]');
    if (!btn) return;
    if (!getState) return;

    const armed = btn.dataset.armed === 'true';
    if (!armed) {
      btn.dataset.armed = 'true';
      btn.textContent = t('admin.danger.armed');
      if (deleteArmTimeout !== null) window.clearTimeout(deleteArmTimeout);
      deleteArmTimeout = window.setTimeout(() => {
        btn.dataset.armed = 'false';
        btn.textContent = t('admin.danger.button');
        deleteArmTimeout = null;
      }, 4000);
      return;
    }

    if (deleteArmTimeout !== null) {
      window.clearTimeout(deleteArmTimeout);
      deleteArmTimeout = null;
    }
    dispatch({ type: 'DeleteAllData' });
    showToast(t('toast.deleteAllDone'));
  });

  // ----- Change delegation: retention select + day-start select -----
  container.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.dataset.role === 'retention-select') {
      const select = target as HTMLSelectElement;
      const trimButton = container.querySelector<HTMLButtonElement>(
        '[data-role="trim-history"]'
      );
      if (trimButton) {
        trimButton.disabled = select.value === 'all';
      }
      return;
    }

    if (target.dataset.role === 'day-start-select') {
      const select = target as HTMLSelectElement;
      const hour = Number(select.value);
      if (!Number.isFinite(hour)) return;
      dispatch({ type: 'UpdateSettings', dayStartHour: hour });
      return;
    }
  });

  // ----- Import file -----
  const fileInput = container.querySelector<HTMLInputElement>(
    '[data-role="import-file"]'
  );

  fileInput?.addEventListener('change', () => {
    if (!getState) return;
    const state = getState();
    if (
      isPastKey(
        state.selectedDateKey,
        currentDayKey(state.settings.dayStartHour)
      ) &&
      !state.editOverride
    ) return;

    const file = fileInput.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onerror = () => {
      showToast(t('toast.fileReadFailed'));
      fileInput.value = '';
    };
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const result = importData(text, 3);
      if (!result.valid || !result.state || !result.summary) {
        showToast(result.error ?? t('toast.importFailed'));
        fileInput.value = '';
        return;
      }

      const { planCount, realityCount, dateRange } = result.summary;
      const ok = window.confirm(
        dateRange
          ? t('admin.import.confirmWithRange', {
              plan: planCount,
              reality: realityCount,
              range: dateRange,
            })
          : t('admin.import.confirm', {
              plan: planCount,
              reality: realityCount,
            })
      );
      if (!ok) {
        fileInput.value = '';
        return;
      }

      dispatch({ type: 'ReplaceAll', state: result.state! });
      showToast(t('toast.backupImported'));
      fileInput.value = '';
    };
    reader.readAsText(file);
  });
}

function handleAddPlanForm(
  form: HTMLFormElement,
  dispatch: Store['dispatch'],
  getState?: () => AppState
): void {
  if (!getState) return;

  const state = getState();
  if (
    isPastKey(
      state.selectedDateKey,
      currentDayKey(state.settings.dayStartHour)
    ) &&
    !state.editOverride
  ) return;

  const errorMsg = form.querySelector<HTMLElement>('[data-role="error"]');
  const setError = (msg: string | null): void => {
    if (!errorMsg) return;
    if (msg === null) {
      errorMsg.hidden = true;
      errorMsg.textContent = '';
    } else {
      errorMsg.textContent = msg;
      errorMsg.hidden = false;
    }
  };

  const timeInput = form.querySelector<HTMLInputElement>(
    '[data-role="plan-time"]'
  );
  const labelInput = form.querySelector<HTMLInputElement>(
    '[data-role="plan-label"]'
  );
  const durInput = form.querySelector<HTMLInputElement>(
    '[data-role="plan-duration"]'
  );
  const categorySelect = form.querySelector<HTMLSelectElement>(
    '[data-role="plan-category"]'
  );

  const timeValue = timeInput?.value ?? '';
  const labelValue = labelInput?.value.trim() ?? '';
  const durValue = Number(durInput?.value ?? '');
  const categoryValue = categorySelect?.value || 'other';

  if (labelValue === '') {
    setError(t('admin.plan.labelEmpty'));
    return;
  }
  if (!Number.isFinite(durValue) || durValue <= 0) {
    setError(t('admin.plan.durationInvalid'));
    return;
  }
  if (!timeValue) {
    setError(t('admin.plan.timeRequired'));
    return;
  }

  const dateKey = state.selectedDateKey;
  const dayStartHour = state.settings.dayStartHour;

  let startTimestamp: number;
  try {
    startTimestamp = wallTimeToTimestamp(dateKey, timeValue, dayStartHour);
  } catch {
    setError(t('admin.plan.timeFormat'));
    return;
  }

  const endTimestamp = startTimestamp + durValue * 60_000;
  const win = dayWindow(dateKey, dayStartHour);

  if (endTimestamp > win.endMs) {
    setError(t('admin.plan.outOfDayRange'));
    return;
  }

  // Overlap check against existing blocks on the same day.
  const overlaps = state.plan.some(
    (b) =>
      b.dateKey === dateKey &&
      startTimestamp < b.startTimestamp + b.durationMins * 60_000 &&
      b.startTimestamp < endTimestamp
  );
  if (overlaps) {
    setError(t('admin.plan.overlap'));
    return;
  }

  dispatch({
    type: 'AddPlanItem',
    item: {
      id: newId(),
      dateKey,
      startTimestamp,
      durationMins: durValue,
      label: labelValue,
      category: categoryValue,
      priority: 'should-do',
      mustDo: false,
    },
  });
  showToast(t('toast.planItemAdded'));
  form.reset();
  setError(null);
}