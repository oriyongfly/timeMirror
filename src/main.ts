import './style.css';

import { createStore } from './state/store';
import { renderMorning, bindMorningEvents } from './views/morning';
import { renderCaptureZone, bindCaptureEvents } from './views/capture';
import { renderNight, bindNightEvents } from './views/night';
import { renderAdmin, bindAdminEvents } from './views/admin';
import { TelegramBridge } from './telegram/index';
import { buildDailySummary } from './analytics/dailySummary';
import { renderDateBar, bindDateBarEvents } from './ui/dateBar';
import { computePerformance } from './analytics/performance';
import { renderAnalysis, bindAnalysisEvents } from './views/analysis';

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
  if (dateBarContainer) bindDateBarEvents(dateBarContainer, store.dispatch);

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

      // Compute and persist performance for the day being left.
      const perf = computePerformance(
        state.plan,
        state.reality,
        dateKey,
        state.summaries
      );
      const coveredHours = (() => {
        const [y, mo, d] = dateKey.split('-').map(Number);
        const dayStart = Date.UTC(y, mo - 1, d, 0, 0, 0);
        let covered = 0;
        for (let h = 0; h < 24; h += 1) {
          const hs = dayStart + h * 3_600_000;
          const he = hs + 3_600_000;
          const spans: Array<[number, number]> = [];
          for (const e of dayReality) {
            const s = Math.max(e.startTimestamp, hs);
            const ee = Math.min(e.endTimestamp, he);
            if (ee > s) spans.push([s, ee]);
          }
          if (spans.length === 0) continue;
          spans.sort((a, b) => a[0] - b[0]);
          const merged: Array<[number, number]> = [];
          for (const [s, ee] of spans) {
            const last = merged[merged.length - 1];
            if (last && s <= last[1]) {
              if (ee > last[1]) last[1] = ee;
            } else {
              merged.push([s, ee]);
            }
          }
          const totalMins =
            merged.reduce((sum, [s, ee]) => sum + (ee - s), 0) / 60_000;
          if (totalMins >= 60) covered += 1;
        }
        return covered;
      })();
      store.dispatch({
        type: 'SetPerformance',
        dateKey,
        score: perf.score,
        captureCompleteness: coveredHours / 24,
      });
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