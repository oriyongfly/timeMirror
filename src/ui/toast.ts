export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  duration?: number;
  action?: ToastAction;
}

let activeToast: HTMLDivElement | null = null;
let activeTimer: ReturnType<typeof setTimeout> | null = null;

export function showToast(message: string, options: ToastOptions = {}): void {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }

  const duration = options.duration ?? 2500;

  if (activeToast) {
    activeToast.remove();
    activeToast = null;
  }
  if (activeTimer !== null) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }

  const toast = document.createElement('div');
  toast.className = 'toast';

  const text = document.createElement('span');
  text.className = 'toast-text';
  text.textContent = message;
  toast.appendChild(text);

  if (options.action) {
    const action = options.action;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = action.label;
    btn.addEventListener('click', () => {
      try {
        action.onClick();
      } catch (err) {
        console.error('[toast] action threw', err);
      }
      toast.remove();
      if (activeToast === toast) activeToast = null;
      if (activeTimer !== null) {
        clearTimeout(activeTimer);
        activeTimer = null;
      }
    });
    toast.appendChild(btn);
  }

  document.body.appendChild(toast);
  activeToast = toast;

  activeTimer = setTimeout(() => {
    toast.remove();
    if (activeToast === toast) activeToast = null;
    activeTimer = null;
  }, duration);
}