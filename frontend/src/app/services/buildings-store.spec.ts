import { TestBed } from '@angular/core/testing';
import { BuildingsStore } from './buildings-store';
import { ClimateApi } from './climate-api';

describe('BuildingsStore', () => {
  const answers: { resolve: (value: []) => void; reject: () => void }[] = [];
  const buildings = vi.fn(
    () => new Promise<[]>((resolve, reject) => answers.push({ resolve, reject })),
  );
  let store: BuildingsStore;

  beforeEach(() => {
    vi.useFakeTimers();
    answers.length = 0;
    buildings.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: ClimateApi, useValue: { buildings } }],
    });
    store = TestBed.inject(BuildingsStore);
  });
  afterEach(() => vi.useRealTimers());

  const answer = async (index: number) => {
    answers[index].resolve([]);
    await vi.advanceTimersByTimeAsync(0);
  };

  it('зміни під час запиту не губляться і зливаються в один повтор', async () => {
    void store.refresh();
    void store.refresh();
    void store.refresh();
    expect(buildings).toHaveBeenCalledTimes(1);
    await answer(0);
    expect(buildings).toHaveBeenCalledTimes(2);
    await answer(1);
    expect(buildings).toHaveBeenCalledTimes(2);
  });

  it('зі зв’язком опитує рідко, без нього або після помилки щоразу', async () => {
    void store.refresh();
    await answer(0);
    vi.advanceTimersByTime(30_000);
    store.tick(true);
    expect([buildings.mock.calls.length, store.now()]).toEqual([1, Date.now()]);

    store.tick(false);
    expect(buildings).toHaveBeenCalledTimes(2);
    answers[1].reject();
    await vi.advanceTimersByTimeAsync(0);
    store.tick(true);
    expect(buildings).toHaveBeenCalledTimes(3);
    await answer(2);
    vi.advanceTimersByTime(120_000);
    store.tick(true);
    expect(buildings).toHaveBeenCalledTimes(4);
  });
});
