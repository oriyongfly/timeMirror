let activeToast: HTMLDivElement | null = null;
let activeTimer: ReturnType<typeof setTimeout> | null = null;

export function showToast(message: string, duration = 2500): void {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }

  // Remove any existing toast before showing the new one.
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
  toast.textContent = message;
  document.body.appendChild(toast);
  activeToast = toast;

  activeTimer = setTimeout(() => {
    toast.remove();
    if (activeToast === toast) activeToast = null;
    activeTimer = null;
  }, duration);
}