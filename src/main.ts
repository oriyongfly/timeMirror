import './style.css';

import { createStore } from './state/store';
import { renderMorning, bindMorningEvents } from './views/morning';
import { renderCaptureZone, bindCaptureEvents } from './views/capture';
import { renderNight } from './views/night';
import { renderAdmin, bindAdminEvents } from './views/admin';
import { TelegramBridge } from './telegram/index';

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

  const store = createStore();

  const roots = {
    morning: document.getElementById('view-morning'),
    capture: document.getElementById('view-capture'),
    night: document.getElementById('view-night'),
    admin: document.getElementById('view-admin'),
  };

  // Bind events once per container. Renders are idempotent (clear + rebuild),
  // so the delegated listeners survive re-renders.
  if (roots.morning) bindMorningEvents(roots.morning, store.dispatch);
  if (roots.capture) bindCaptureEvents(roots.capture, store.dispatch);
  if (roots.admin) bindAdminEvents(roots.admin, store.dispatch);
  // night has no events.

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
      section.hidden = section.id !== `view-${view}`;
    });
  }

  // Subscribe: re-render the active view on every state change.
  store.subscribe((state) => {
    const activeView = ((state.settings.view as string | undefined) ?? 'morning') as keyof typeof roots;
    renderView(activeView, state);
  });

  // Nav event delegation.
  nav.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const button = target.closest<HTMLElement>('[data-view]');
    if (!button) return;
    const view = button.dataset.view;
    if (!view) return;
    showView(view);
    store.dispatch({ type: 'SetView', view });
  });

  // Initial render + view.
  const initialView = 'morning';
  showView(initialView);
  renderView(initialView, store.getState());
  store.dispatch({ type: 'SetView', view: initialView });
});