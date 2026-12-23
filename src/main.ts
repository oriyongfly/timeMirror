// src/main.ts
import './style.css';

import { createStore } from './state/store';
import { renderMorning, bindMorningEvents } from './views/morning';
import { renderCaptureZone, bindCaptureEvents } from './views/capture';
import { renderNight, bindNightEvents } from './views/night';
import { renderAdmin, bindAdminEvents } from './views/admin';
import { TelegramBridge } from './telegram/index';
import { renderDateBar, bindDateBarEvents } from './ui/dateBar';
import { renderAnalysis, bindAnalysisEvents } from './views/analysis';
import { t } from './i18n/index';
import { showToast } from './ui/toast';
import { currentDayKey } from './domain/dayWindow';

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

  // ----- Discard stale timer -----
  if (store.getState().activeTimer !== null) {
    showToast(t('app.timerDiscarded'));
    store.dispatch({ type: 'DiscardTimer' });
  }

  // ----- Selected date -----
  const dayStartHour = store.getState().settings.dayStartHour;
  store.dispatch({
    type: 'SetSelectedDate',
    dateKey: currentDayKey(dayStartHour),
  });

  const roots = {
    morning: document.getElementById('view-morning'),
    capture: document.getElementById('view-capture'),
    night: document.getElementById('view-night'),
    analysis: document.getElementById('view-analysis'),
    admin: document.getElementById('view-admin'),
  };

  // Date bar lives in the header, above the nav (pre-rendered in index.html).
  const dateBarContainer = document.getElementById('date-bar');

  if (roots.morning) bindMorningEvents(roots.morning, store.dispatch, (view) => {
    showView(view);
    store.dispatch({ type: 'SetView', view });
    updateNativeControls(view);
  });
  if (roots.capture) bindCaptureEvents(roots.capture, store.dispatch, store.getState);
  if (roots.night) bindNightEvents(roots.night, store.dispatch, store.getState, (view) => {
    showView(view);
    store.dispatch({ type: 'SetView', view });
    updateNativeControls(view);
  });
  if (roots.admin) bindAdminEvents(roots.admin, store.dispatch, store.getState, (view) => {
    showView(view);
    store.dispatch({ type: 'SetView', view });
    updateNativeControls(view);
  });
  if (roots.analysis) bindAnalysisEvents(roots.analysis, store.dispatch, store.getState);
  if (dateBarContainer) bindDateBarEvents(dateBarContainer, store.dispatch, store.getState().settings.dayStartHour);

  function renderView(view: keyof typeof roots, state: ReturnType<typeof store.getState>): void {
    const root = roots[view];
    if (!root) return;
    switch (view) {
      case 'morning': renderMorning(state, root); break;
      case 'capture': renderCaptureZone(state, root); break;
      case 'night': renderNight(state, root); break;
      case 'admin': renderAdmin(state, root); break;
      case 'analysis': renderAnalysis(state, root); break;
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
      analysis: 'analysis',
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

    showView(view);
    store.dispatch({ type: 'SetView', view });
    updateNativeControls(view);
  });

  // ----- Nav labels via i18n -----
  const NAV_LABELS: Record<string, Parameters<typeof t>[0]> = {
    morning: 'app.nav.morning',
    capture: 'app.nav.capture',
    night: 'app.nav.night',
    analysis: 'app.nav.analysis',
    admin: 'app.nav.admin',
  };

  nav.querySelectorAll<HTMLElement>('[data-view]').forEach((button) => {
    const view = button.dataset.view;
    if (!view) return;
    const key = NAV_LABELS[view];
    if (!key) return;
    const label = t(key);
    if (label && label !== key) {
      button.textContent = label;
    }
  });

  const initialView = 'morning';
  showView(initialView);
  if (dateBarContainer) renderDateBar(store.getState(), dateBarContainer);
  renderView(initialView, store.getState());
  updateNativeControls(initialView);
  store.dispatch({ type: 'SetView', view: initialView });
});