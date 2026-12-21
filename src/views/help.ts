// src/views/help.ts
import { t } from '../i18n';

/**
 * Renders the catalog-backed Help section. Mounted inside the Admin view.
 * All text via textContent. Keys are literal strings so the completeness
 * scan can verify every help.* catalog entry is referenced here.
 */
export function renderHelp(container: HTMLElement): void {
  const section = document.createElement('section');
  section.className = 'admin-help';
  section.dataset.role = 'help-section';

  const heading = document.createElement('h3');
  heading.textContent = t('help.heading');
  section.appendChild(heading);

  function addEntry(headingText: string, bodyText: string): void {
    const h = document.createElement('h4');
    h.textContent = headingText;
    section.appendChild(h);
    const p = document.createElement('p');
    p.textContent = bodyText;
    section.appendChild(p);
  }

  addEntry(t('help.dailyLoop.heading'), t('help.dailyLoop.body'));
  addEntry(t('help.timer.heading'), t('help.timer.body'));
  addEntry(t('help.backfill.heading'), t('help.backfill.body'));
  addEntry(t('help.privacy.heading'), t('help.privacy.body'));
  addEntry(t('help.data.heading'), t('help.data.body'));

  container.appendChild(section);
}
