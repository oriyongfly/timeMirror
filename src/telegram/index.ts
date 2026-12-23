// src/telegram/index.ts
interface TelegramMainButton {
  text: string;
  show(): void;
  hide(): void;
  onClick(handler: () => void): void;
  offClick(handler?: () => void): void;
}

interface TelegramBackButton {
  show(): void;
  hide(): void;
  onClick(handler: () => void): void;
  offClick(handler?: () => void): void;
}

interface TelegramHapticFeedback {
  impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
}

interface TelegramWebApp {
  ready(): void;
  expand(): void;
  viewportHeight: number;
  themeParams: Record<string, string>;
  onEvent(event: string, cb: () => void): void;
  MainButton: TelegramMainButton;
  BackButton: TelegramBackButton;
  HapticFeedback: TelegramHapticFeedback;
}

interface TelegramGlobal {
  WebApp?: TelegramWebApp;
}

declare global {
  interface Window {
    Telegram?: TelegramGlobal;
  }
}

function getTwa(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

let _mainHandler: (() => void) | null = null;
let _backHandler: (() => void) | null = null;

export interface TelegramBridge {
  ready(): Promise<void>;
  expand(): void;
  showMainButton(label: string, handler: () => void): void;
  hideMainButton(): void;
  showBackButton(handler: () => void): void;
  hideBackButton(): void;
  hapticLight(): void;
  getViewportHeight(): number;
  onViewportChanged(cb: (height: number) => void): void;
  getThemeParams(): Record<string, string>;
  onThemeChanged(cb: () => void): void;
}

export const TelegramBridge: TelegramBridge = {
  async ready(): Promise<void> {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.ready();
    } catch (err) {
      console.warn('[telegram] ready() failed', err);
    }
  },

  expand(): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.expand();
    } catch (err) {
      console.warn('[telegram] expand() failed', err);
    }
  },

  showMainButton(label: string, handler: () => void): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.MainButton.hide();
      twa.MainButton.text = label;
      twa.MainButton.offClick(_mainHandler ?? undefined);
      _mainHandler = handler;
      twa.MainButton.onClick(_mainHandler);
      twa.MainButton.show();
    } catch (err) {
      console.warn('[telegram] showMainButton() failed', err);
    }
  },

  hideMainButton(): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.MainButton.hide();
      twa.MainButton.offClick(_mainHandler ?? undefined);
      _mainHandler = null;
    } catch (err) {
      console.warn('[telegram] hideMainButton() failed', err);
    }
  },

  showBackButton(handler: () => void): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.BackButton.offClick(_backHandler ?? undefined);
      _backHandler = handler;
      twa.BackButton.onClick(_backHandler);
      twa.BackButton.show();
    } catch (err) {
      console.warn('[telegram] showBackButton() failed', err);
    }
  },

  hideBackButton(): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.BackButton.hide();
      twa.BackButton.offClick(_backHandler ?? undefined);
      _backHandler = null;
    } catch (err) {
      console.warn('[telegram] hideBackButton() failed', err);
    }
  },

  hapticLight(): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.HapticFeedback.impactOccurred('light');
    } catch (err) {
      console.warn('[telegram] hapticLight() failed', err);
    }
  },

  getViewportHeight(): number {
    const twa = getTwa();
    if (!twa) {
      return typeof window !== 'undefined' ? window.innerHeight : 0;
    }
    return twa.viewportHeight || window.innerHeight;
  },

  onViewportChanged(cb: (height: number) => void): void {
    const twa = getTwa();
    if (!twa) {
      if (typeof window !== 'undefined') {
        window.addEventListener('resize', () => cb(window.innerHeight));
      }
      return;
    }
    try {
      twa.onEvent('viewportChanged', () => {
        const h = twa.viewportHeight || window.innerHeight;
        cb(h);
      });
    } catch (err) {
      console.warn('[telegram] onViewportChanged() failed', err);
    }
  },

  getThemeParams(): Record<string, string> {
    const twa = getTwa();
    if (!twa) return {};
    return twa.themeParams ?? {};
  },

  onThemeChanged(cb: () => void): void {
    const twa = getTwa();
    if (!twa) return;
    try {
      twa.onEvent('themeChanged', cb);
    } catch (err) {
      console.warn('[telegram] onThemeChanged() failed', err);
    }
  },
};