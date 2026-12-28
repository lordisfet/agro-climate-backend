import { computed, inject, Service, signal } from '@angular/core';
import { Building } from '../models/climate';
import { describeBuilding } from '../utils/building-state';
import { ClimateApi } from './climate-api';

/** Пока сервер сам сообщает об изменениях, перечитываем данные редко, для подстраховки. */
const LIVE_REFRESH_MS = 120_000;

/** Состояние всех корпусов: одно на главную и на страницу корпуса, чтобы переход был мгновенным. */
@Service()
export class BuildingsStore {
  private readonly api = inject(ClimateApi);
  private readonly buildings = signal<readonly Building[] | null>(null);
  private readonly lastRefresh = signal<number | null>(null);
  private readonly lastFailed = signal(false);
  private readonly clock = signal(Date.now());
  private generation = 0;
  private loading = false;
  private changedWhileLoading = false;

  readonly now = this.clock.asReadonly();
  readonly refreshedAt = this.lastRefresh.asReadonly();
  readonly failed = this.lastFailed.asReadonly();
  readonly views = computed(
    () => this.buildings()?.map((building) => describeBuilding(building, this.now())) ?? null,
  );

  /** Вызывается по таймеру: двигает часы («2 хв тому»), а данные читает только при надобности. */
  tick(live: boolean): void {
    this.clock.set(Date.now());
    const fresh = Date.now() - (this.lastRefresh() ?? 0) < LIVE_REFRESH_MS;
    if (!live || this.lastFailed() || !fresh) {
      void this.refresh();
    }
  }

  async refresh(): Promise<void> {
    this.clock.set(Date.now());
    if (this.loading) {
      // Ответ в пути мог быть собран до изменения
      this.changedWhileLoading = true;
      return;
    }
    this.loading = true;
    const generation = this.generation;
    try {
      const buildings = await this.api.buildings();
      if (generation === this.generation) {
        this.buildings.set(buildings);
        this.lastRefresh.set(Date.now());
        this.lastFailed.set(false);
      }
    } catch {
      if (generation === this.generation) {
        this.lastFailed.set(true);
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
        if (this.changedWhileLoading) {
          this.changedWhileLoading = false;
          void this.refresh();
        }
      }
    }
  }

  /** Данные одного пользователя не должны остаться следующему; ответы в пути тоже отбрасываются. */
  clear(): void {
    this.generation++;
    this.loading = false;
    this.changedWhileLoading = false;
    this.buildings.set(null);
    this.lastRefresh.set(null);
    this.lastFailed.set(false);
  }
}
