// src/ui/banner.ts
import { t } from '../i18n';

const BANNER_ID = 'error-banner';
const BANNER_CLASS = 'error-banner';
const MESSAGE_CLASS = 'error-banner-message';
const DISMISS_CLASS = 'error-banner-dismiss';

function getShellRoot(): HTMLElement | null {
  // Same guard convention as the toast module: if the document isn't ready
  // or the shell is absent, callers become no-ops.
  if (typeof document === 'undefined') return null;
  if (!document.body) return null;
  return document.body.querySelector<HTMLElement>('#app') ?? document.body;
}

function ensureBanner(): { banner: HTMLElement; message: HTMLElement } | null {
  const root = getShellRoot();
  if (!root) return null;

  let banner = root.querySelector<HTMLElement>(`#${BANNER_ID}`);
  if (banner) {
    const msg = banner.querySelector<HTMLElement>(`.${MESSAGE_CLASS}`);
    if (msg) return { banner, message: msg };
    // Malformed existing banner — rebuild.
    banner.remove();
    banner = null;
  }

  banner = document.createElement('div');
  banner.id = BANNER_ID;
  banner.className = BANNER_CLASS;
  banner.setAttribute('role', 'alert');

  const message = document.createElement('span');
  message.className = MESSAGE_CLASS;
  banner.appendChild(message);

  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = DISMISS_CLASS;
  dismiss.textContent = t('banner.dismiss');
  dismiss.addEventListener('click', () => {
    dismissErrorBanner();
  });
  banner.appendChild(dismiss);

  // Above the header.
  const header = root.querySelector('header');
  if (header && header.parentElement === root) {
    root.insertBefore(banner, header);
  } else {
    root.insertBefore(banner, root.firstChild);
  }

  return { banner, message };
}

export function showErrorBanner(message: string): void {
  const parts = ensureBanner();
  if (!parts) return;
  // Replaces any prior message rather than stacking.
  parts.message.textContent = message;
}

export function dismissErrorBanner(): void {
  const root = getShellRoot();
  if (!root) return;
  const banner = root.querySelector<HTMLElement>(`#${BANNER_ID}`);
  banner?.remove();
}