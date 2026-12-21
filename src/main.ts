import './style.css';

import { createStore } from './state/store';
import { renderMorning, bindMorningEvents } from './views/morning';
import { renderCaptureZone, bindCaptureEvents } from './views/capture';
import { renderNight, bindNightEvents } from './views/night';
import { renderAdmin, bindAdminEvents } from './views/admin';
import { TelegramBridge } from './telegram/index';
import { buildDailySummary } from './analytics/dailySummary';
import { renderDateBar, bindDateBarEvents } from './ui/dateBar';
import { renderWeek, bindWeekEvents } from './views/week';
import { t } from './i18n';

/**
 * Fill the static shell's user-facing copy from the catalog. The HTML carries
 * English fallback text for first paint; this rewrites brand, badge, privacy
 * note, and nav labels from the active catalog so the shell localizes with
 * the views once a second catalog exists.
 */
function localizeShell(): void {
  const brand = document.querySelector<HTMLElement>('header .brand');
  if (brand) brand.textContent = t('app.brand');

  const badge = document.querySelector<HTMLElement>('header .privacy-badge');
  if (badge) {
    // Keep the lock icon; replace only the trailing text node.
    const textNode = Array.from(badge.childNodes).find(
      (n): n is Text =>
        n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== ''
    );
    if (textNode) textNode.textContent = ` ${t('app.badge')} `;
  }

  const privacyNote = document.getElementById('privacy-note');
  if (privacyNote) privacyNote.textContent = t('app.privacyNote');

  const navLabels: Record<string, string> = {
    morning: t('app.nav.morning'),
    capture: t('app.nav.capture'),
    night: t('app.nav.night'),
    week: t('app.nav.week'),
    admin: t('app.nav.admin'),
  };
  document.querySelectorAll<HTMLButtonElement>('#nav button[data-view]').forEach((button) => {
    const label = navLabels[button.dataset.view ?? ''];
    if (label) button.textContent = label;
  });
}


async function registerServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('/sw.js');
  } catch (err) {
    console.warn('[app] service worker registration failed', err);
  }
}

function applyThemeParams(): void {
  const params = TelegramBridge.getThemeParams();
  for (const [key, value] of Object.entries(params)) {
    const cssVar = `--tg-${key.replace(/_/g, '-')}`;
    document.documentElement.style.setProperty(cssVar, value);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  localizeShell();

  const nav = document.getElementById('nav');
  if (!nav) {
    console.error('[app] #nav element not found');
    return;
  }

  try {
    await TelegramBridge.ready();
  } catch (err) {
    console.warn('[app] TelegramBridge.ready() failed', err);
  }
  TelegramBridge.expand();

  // Register the service worker after Telegram bridge readiness so it never
  // delays first render. Dev serves unregistered to avoid HMR cache staleness.
  void registerServiceWorker();

  // ----- Theme -----
  applyThemeParams();
  TelegramBridge.onThemeChanged(() => {
    applyThemeParams();
  });

  // ----- Viewport -----
  document.documentElement.style.setProperty(
    '--tg-viewport-height',
    TelegramBridge.getViewportHeight() + 'px'
  );
  TelegramBridge.onViewportChanged((height) => {
    document.documentElement.style.setProperty(
      '--tg-viewport-height',
      height + 'px'
    );
  });

  const store = createStore();

  const roots = {
    morning: document.getElementById('view-morning'),
    capture: document.getElementById('view-capture'),
    night: document.getElementById('view-night'),
    week: document.getElementById('view-week'),
    admin: document.getElementById('view-admin'),
  };

  // Mount the date bar above the views.
  const mainEl = document.querySelector('main');
  let dateBarContainer: HTMLElement | null = null;
  if (mainEl) {
    dateBarContainer = document.createElement('div');
    dateBarContainer.id = 'date-bar';
    mainEl.insertBefore(dateBarContainer, mainEl.firstChild);
  }

  if (roots.morning) bindMorningEvents(roots.morning, store.dispatch);
  if (roots.capture) bindCaptureEvents(roots.capture, store.dispatch, store.getState);
  if (roots.night) bindNightEvents(roots.night, store.dispatch, store.getState);
  if (roots.week) bindWeekEvents(roots.week, store.dispatch, store.getState);
  if (roots.admin) bindAdminEvents(roots.admin, store.dispatch, store.getState);
  if (dateBarContainer) bindDateBarEvents(dateBarContainer, store.dispatch);

  function renderView(view: keyof typeof roots, state: ReturnType<typeof store.getState>): void {
    const root = roots[view];
    if (!root) return;
    switch (view) {
      case 'morning': renderMorning(state, root); break;
      case 'capture': renderCaptureZone(state, root); break;
      case 'night': renderNight(state, root); break;
      case 'admin': renderAdmin(state, root); break;
      case 'week': renderWeek(state, root); break;
    }
  }

  function showView(view: string): void {
    document.querySelectorAll<HTMLElement>('.view').forEach((section) => {
      section.classList.remove('active');
    });
    const target = document.getElementById(`view-${view}`);
    if (target) {
      target.classList.add('active');
    }

    const bodyClassMap: Record<string, string> = {
      morning: 'morning',
      capture: 'day',
      night: 'night',
      week: 'week',
      admin: 'admin',
    };
    document.body.className = bodyClassMap[view] ?? '';

    nav!.querySelectorAll<HTMLElement>('button').forEach((button) => {
      button.classList.remove('active');
    });
    const activeNavButton = nav!.querySelector<HTMLElement>(
      `[data-view="${view}"]`
    );
    if (activeNavButton) {
      activeNavButton.classList.add('active');
    }
  }

  function updateNativeControls(view: string): void {
    if (view === 'morning') {
      TelegramBridge.hideBackButton();
    } else {
      TelegramBridge.showBackButton(() => {
        showView('morning');
        store.dispatch({ type: 'SetView', view: 'morning' });
      });
    }

    if (view === 'capture') {
      TelegramBridge.showMainButton('Log', () => {
        const submitBtn = document.querySelector<HTMLButtonElement>(
          '#view-capture [data-role="submit"]'
        );
        submitBtn?.click();
      });
    } else {
      TelegramBridge.hideMainButton();
    }
  }

  store.subscribe((state) => {
    const activeView = (state.currentView ?? 'morning') as keyof typeof roots;
    if (dateBarContainer) renderDateBar(state, dateBarContainer);
    renderView(activeView, state);
    updateNativeControls(activeView);
  });

  nav.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest<HTMLElement>('[data-view]');
    if (!button) return;
    const view = button.dataset.view;
    if (!view) return;

    const state = store.getState();
    if (state.currentView === 'night' && view !== 'night') {
      const dateKey = state.selectedDateKey;
      const dayPlan = state.plan.filter((b) => b.dateKey === dateKey);
      const dayReality = state.reality.filter((e) => e.dateKey === dateKey);
      const summary = buildDailySummary(
        dateKey,
        dayPlan,
        dayReality,
        state.settings
      );
      store.dispatch({ type: 'AddSummary', summary });
    }

    showView(view);
    store.dispatch({ type: 'SetView', view });
    updateNativeControls(view);
  });

  const initialView = 'morning';
  showView(initialView);
  if (dateBarContainer) renderDateBar(store.getState(), dateBarContainer);
  renderView(initialView, store.getState());
  updateNativeControls(initialView);
  store.dispatch({ type: 'SetView', view: initialView });
});