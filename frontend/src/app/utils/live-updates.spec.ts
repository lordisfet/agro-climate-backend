import { DOCUMENT, Signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { listenWhileVisible } from './live-updates';

class FakeEventSource extends EventTarget {
  static readonly CLOSED = 2;
  static opened: FakeEventSource[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(readonly url: string) {
    super();
    FakeEventSource.opened.push(this);
  }

  close(): void {
    this.readyState = 2;
  }

  fail(readyState: number): void {
    this.readyState = readyState;
    this.onerror?.();
  }
}

describe('listenWhileVisible', () => {
  const sources = () => FakeEventSource.opened;
  const onChange = vi.fn();
  let hidden = false;
  let connected: Signal<boolean>;

  const setHidden = (value: boolean) => {
    hidden = value;
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', FakeEventSource);
    FakeEventSource.opened = [];
    onChange.mockClear();
    hidden = false;
    vi.spyOn(TestBed.inject(DOCUMENT), 'hidden', 'get').mockImplementation(() => hidden);
    connected = TestBed.runInInjectionContext(() => listenWhileVisible('/events', onChange));
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('повідомляє про кожну подію і про підключення', () => {
    expect(connected()).toBe(false);
    sources()[0].onopen!();
    expect([connected(), onChange.mock.calls.length]).toEqual([true, 1]);
    sources()[0].dispatchEvent(new Event('building-updated'));
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('після обриву чекає браузер, а після відмови сервера відкриває новий потік', () => {
    sources()[0].onopen!();
    sources()[0].fail(0);
    vi.advanceTimersByTime(60_000);
    expect([connected(), sources().length]).toEqual([false, 1]);

    sources()[0].fail(2);
    vi.advanceTimersByTime(30_000);
    expect(sources().length).toBe(2);
  });

  it('прихована вкладка не тримає з’єднання', () => {
    sources()[0].onopen!();
    setHidden(true);
    vi.advanceTimersByTime(60_000);
    expect([sources()[0].readyState, sources().length, connected()]).toEqual([2, 1, false]);
    setHidden(false);
    expect(sources().length).toBe(2);
  });

  it('закривається разом зі сторінкою', () => {
    TestBed.resetTestingModule();
    vi.advanceTimersByTime(60_000);
    expect([sources()[0].readyState, sources().length]).toEqual([2, 1]);
  });
});
