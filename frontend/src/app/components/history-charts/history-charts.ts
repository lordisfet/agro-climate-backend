import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { Measurement } from '../../models/climate';
import { ClimateApi } from '../../services/climate-api';
import { ZoneView } from '../../utils/building-state';
import {
  customRange,
  HistoryField,
  PeriodId,
  PERIODS,
  RELOAD_AFTER,
  resolutionOf,
  TimeRange,
  toPoints,
} from '../../utils/history';
import { ChartLine, ClimateChart } from '../climate-chart/climate-chart';

/** Порядок проверен на различимость при дальтонизме; красный и зелёный оставлены состояниям. */
const ZONE_COLORS = ['#257de0', '#c2530f', '#00806a', '#a06a00', '#c0417a', '#6a4ce2'];

interface History {
  readonly buildingId: number;
  readonly range: TimeRange;
  readonly measurements: readonly Measurement[];
}

@Component({
  selector: 'app-history-charts',
  imports: [ClimateChart],
  templateUrl: './history-charts.html',
  styleUrl: './history-charts.scss',
})
export class HistoryCharts {
  private readonly api = inject(ClimateApi);
  protected readonly i18n = inject(I18n);
  protected readonly texts = inject(ClimateTexts);

  readonly buildingId = input.required<number>();
  readonly zones = input.required<readonly ZoneView[]>();
  readonly selected = input<ZoneView | null>(null);
  /** Меняется, когда пришли новые измерения. */
  readonly measuredAt = input<string | null>(null);

  protected readonly periods = PERIODS;
  protected readonly period = signal<PeriodId>('day');
  protected readonly dates = signal({ from: '', to: '' });
  protected readonly today = toDateInput(new Date());
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);

  private readonly custom = computed(() => {
    const { from, to } = this.dates();
    return from && to ? customRange(from, to, Date.now()) : null;
  });
  protected readonly datesWrong = computed(() => {
    const { from, to } = this.dates();
    return this.period() === 'custom' && !!from && !!to && !this.custom();
  });

  private readonly loaded = signal<History | null>(null);
  protected readonly history = computed(() => {
    const history = this.loaded();
    return history?.buildingId === this.buildingId() ? history : null;
  });
  protected readonly resolution = computed(() => {
    const history = this.history();
    return history ? resolutionOf(history.range) : 'raw';
  });
  protected readonly temperature = computed(() => this.lines('temperature'));
  protected readonly humidity = computed(() => this.lines('humidity'));
  protected readonly rules = computed(() => this.selected()?.zone.rules ?? []);

  private request = 0;
  private loadedAt = 0;

  constructor() {
    effect(() => {
      this.buildingId();
      this.period();
      this.custom();
      untracked(() => void this.load());
    });
    effect(() => {
      this.measuredAt();
      untracked(() => {
        if (!this.loading() && Date.now() - this.loadedAt > RELOAD_AFTER[this.period()]) {
          void this.load(true);
        }
      });
    });
  }

  protected choose(period: PeriodId): void {
    if (period === 'custom' && !this.dates().from) {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 6);
      this.dates.set({ from: toDateInput(weekAgo), to: this.today });
    }
    this.period.set(period);
  }

  protected setDate(edge: 'from' | 'to', event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.dates.update((dates) => ({ ...dates, [edge]: value }));
  }

  protected retry(): void {
    void this.load();
  }

  private range(): TimeRange | null {
    const preset = PERIODS.find((period) => period.id === this.period());
    const to = Date.now();
    return preset ? { from: to - preset.days * 86_400_000, to } : this.custom();
  }

  /** quiet: фоновое обновление, старый график остаётся на месте без признаков загрузки. */
  private async load(quiet = false): Promise<void> {
    const range = this.range();
    if (!range) {
      return;
    }
    const request = ++this.request;
    const buildingId = this.buildingId();
    this.loadedAt = Date.now();
    this.loading.set(!quiet);
    try {
      const measurements = await this.api.measurements(buildingId, range);
      if (request === this.request) {
        this.loaded.set({ buildingId, range, measurements });
        this.failed.set(false);
      }
    } catch {
      if (request === this.request) {
        this.failed.set(true);
      }
    } finally {
      if (request === this.request) {
        this.loading.set(false);
      }
    }
  }

  private lines(field: HistoryField): ChartLine[] {
    const measurements = this.history()?.measurements ?? [];
    const selectedId = this.selected()?.zone.id;
    return this.zones()
      .map(({ zone }, index) => ({ zone, color: ZONE_COLORS[index % ZONE_COLORS.length] }))
      .filter(({ zone }) => selectedId === undefined || zone.id === selectedId)
      .map(({ zone, color }) => ({
        zoneId: zone.id,
        name: this.texts.zoneName(zone),
        color,
        points: toPoints(measurements, zone.id, field, this.resolution()),
      }));
  }
}

function toDateInput(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
