import { DestroyRef, DOCUMENT, inject, Signal, signal } from '@angular/core';

const RECONNECT_MS = 30_000;

/**
 * Держит открытым поток событий сервера, пока вкладка видна. onChange вызывается, когда пришли
 * новые данные и после каждого подключения: пока связи не было, события могли пройти мимо.
 * Возвращает, есть ли связь: без неё данные надо опрашивать по таймеру.
 */
export function listenWhileVisible(url: string, onChange: () => void): Signal<boolean> {
  const document = inject(DOCUMENT);
  const connected = signal(false);
  let source: EventSource | null = null;

  const close = () => {
    source?.close();
    source = null;
    connected.set(false);
  };
  const open = () => {
    if (source || document.hidden) {
      return;
    }
    const opened = new EventSource(url);
    source = opened;
    opened.onopen = () => {
      connected.set(true);
      onChange();
    };
    opened.onerror = () => {
      connected.set(false);
      // При обрыве браузер переподключится сам, а после ответа с ошибкой (401, 502) уже нет
      if (opened.readyState === EventSource.CLOSED) {
        close();
      }
    };
    opened.addEventListener('building-updated', onChange);
  };
  // Скрытая вкладка не должна занимать соединение: по HTTP/1.1 их всего шесть на сайт
  const follow = () => (document.hidden ? close() : open());

  const timer = setInterval(open, RECONNECT_MS);
  document.addEventListener('visibilitychange', follow);
  inject(DestroyRef).onDestroy(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', follow);
    close();
  });
  open();
  return connected.asReadonly();
}
