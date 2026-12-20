import './style.css';

import { createStore } from './state/store';
import { renderMorning, bindMorningEvents } from './views/morning';
import { renderCaptureZone, bindCaptureEvents } from './views/capture';
import { renderNight } from './views/night';
import { renderAdmin, bindAdminEvents } from './views/admin';
import { TelegramBridge } from './telegram/index';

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
    admin: document.getElementById('view-admin'),
  };

  if (roots.morning) bindMorningEvents(roots.morning, store.dispatch);
  if (roots.capture) bindCaptureEvents(roots.capture, store.dispatch, store.getState);
  if (roots.admin) bindAdminEvents(roots.admin, store.dispatch, store.getState);

  function renderView(view: keyof typeof roots, state: ReturnType<typeof store.getState>): void {
    const root = roots[view];
    if (!root) return;
    switch (view) {
      case 'morning': renderMorning(state, root); break;
      case 'capture': renderCaptureZone(state, root); break;
      case 'night': renderNight(state, root); break;
      case 'admin': renderAdmin(state, root); break;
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

    // Body theme class
    const bodyClassMap: Record<string, string> = {
      morning: 'morning',
      capture: 'day',
      night: 'night',
      admin: 'admin',
    };
    document.body.className = bodyClassMap[view] ?? '';

    // Nav active state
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
    // ----- BackButton -----
    if (view === 'morning') {
      TelegramBridge.hideBackButton();
    } else {
      TelegramBridge.showBackButton(() => {
        showView('morning');
        store.dispatch({ type: 'SetView', view: 'morning' });
      });
    }

    // ----- MainButton -----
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

  const initialView = 'morning';
  showView(initialView);
  renderView(initialView, store.getState());
  updateNativeControls(initialView);
  store.dispatch({ type: 'SetView', view: initialView });
});