import { DestroyRef, DOCUMENT, inject } from '@angular/core';

export const REFRESH_INTERVAL_MS = 30_000;

/** Повторяет действие, пока вкладка видна; при возвращении на вкладку выполняет его сразу. */
export function pollWhileVisible(action: () => void, intervalMs = REFRESH_INTERVAL_MS): void {
  const document = inject(DOCUMENT);
  const run = () => {
    if (!document.hidden) {
      action();
    }
  };
  const timer = setInterval(run, intervalMs);
  document.addEventListener('visibilitychange', run);
  inject(DestroyRef).onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', run);
  });
  run();
}
