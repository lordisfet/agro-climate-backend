import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { Chart, Options, YAxisPlotLinesOptions } from 'highcharts';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { LocaleFormat } from '../../i18n/locale-format';
import { Parameter, Rule } from '../../models/climate';
import { HistoryPoint, Resolution, summarize, TimeRange } from '../../utils/history';

export interface ChartLine {
  readonly zoneId: number;
  readonly name: string;
  readonly color: string;
  readonly points: readonly HistoryPoint[];
}

const DATE_FORMAT: Record<Resolution, string> = {
  raw: '%e %b, %H:%M',
  hour: '%e %b, %H:00',
  day: '%e %b %Y',
};

const INK = '#14252b';
const INK_SOFT = '#4b5f66';
const SURFACE = '#ffffff';

@Component({
  selector: 'app-climate-chart',
  template: `
    <h3>{{ title() }}</h3>
    <div class="frame">
      <div role="img" [attr.aria-label]="description()">
        <div class="plot" #plot aria-hidden="true"></div>
      </div>
      @if (!rows().length) {
        <p>{{ i18n.t('chart.noData') }}</p>
      }
    </div>
    @if (rows().length) {
      <table>
        <thead>
          <tr>
            <th scope="col">{{ i18n.t('zone.column') }}</th>
            <th scope="col">{{ i18n.t('chart.min') }}</th>
            <th scope="col">{{ i18n.t('chart.average') }}</th>
            <th scope="col">{{ i18n.t('chart.max') }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows(); track row.id) {
            <tr>
              <th scope="row">
                <span class="key" [style.background]="row.color"></span>{{ row.name }}
              </th>
              <td>{{ row.min }}</td>
              <td>{{ row.average }}</td>
              <td>{{ row.max }}</td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styleUrl: './climate-chart.scss',
})
export class ClimateChart {
  private readonly locale = inject(LocaleFormat);
  private readonly texts = inject(ClimateTexts);
  protected readonly i18n = inject(I18n);

  readonly title = input.required<string>();
  readonly parameter = input.required<Extract<Parameter, 'TEMPERATURE' | 'HUMIDITY'>>();
  readonly lines = input.required<readonly ChartLine[]>();
  /** Пороги выбранной зоны; для всего корпуса их не показываем: у зон они разные. */
  readonly rules = input<readonly Rule[]>([]);
  readonly range = input.required<TimeRange>();
  readonly resolution = input.required<Resolution>();

  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');
  private readonly highcharts = signal<typeof import('highcharts') | null>(null);
  private chart: Chart | null = null;

  private readonly format = computed(() => {
    const temperature = this.parameter() === 'TEMPERATURE';
    return (value: number | null) =>
      temperature ? this.locale.temperature(value) : this.locale.percent(value);
  });
  protected readonly rows = computed(() =>
    this.lines().flatMap((line) => {
      const summary = summarize(line.points);
      const format = this.format();
      return summary
        ? [
            {
              id: line.zoneId,
              name: line.name,
              color: line.color,
              min: format(summary.min),
              average: format(summary.average),
              max: format(summary.max),
            },
          ]
        : [];
    }),
  );
  protected readonly description = computed(() =>
    this.i18n.t(this.rows().length ? 'chart.description' : 'chart.descriptionEmpty', {
      title: this.title(),
    }),
  );

  constructor() {
    let destroyed = false;
    void import('highcharts/esm/highcharts.js').then((module) => {
      if (!destroyed) {
        this.highcharts.set(module.default);
      }
    });
    afterRenderEffect(() => {
      const highcharts = this.highcharts();
      const options = this.options();
      if (!highcharts) {
        return;
      }
      if (this.chart) {
        this.chart.update(options, true, true, false);
      } else {
        this.chart = highcharts.chart(this.plot().nativeElement, options);
      }
    });
    inject(DestroyRef).onDestroy(() => {
      destroyed = true;
      this.chart?.destroy();
    });
  }

  private readonly options = computed<Options>(() => {
    const format = this.format();
    const { locale } = this.i18n.info();
    const dateFormat = DATE_FORMAT[this.resolution()];
    const averaged = {
      raw: '',
      hour: `, ${this.i18n.t('chart.hourAverage')}`,
      day: `, ${this.i18n.t('chart.dayAverage')}`,
    }[this.resolution()];
    const limit = (value: number) => this.locale.limit(value, this.parameter());
    const single = this.lines().length === 1;
    const rules = this.rules().filter((rule) => rule.parameter === this.parameter());
    const limits = rules.flatMap((rule) => [rule.min, rule.max]).filter((value) => value !== null);
    const lowest = rules.map((rule) => rule.min).filter((value) => value !== null);
    // Место под подпись нижней границы
    const pad = limits.length ? Math.max((Math.max(...limits) - Math.min(...limits)) * 0.2, 1) : 0;
    const highest = rules.map((rule) => rule.max).filter((value) => value !== null);

    return {
      chart: {
        type: 'line',
        height: 260,
        backgroundColor: 'transparent',
        animation: false,
        marginLeft: 48,
        spacing: [12, 4, 8, 0],
        style: { fontFamily: 'inherit' },
        zooming: { type: undefined },
      },
      accessibility: { enabled: false },
      credits: { enabled: false },
      title: { text: undefined },
      legend: { enabled: false },
      // locale нужен в обоих местах: lang действует при создании графика, time при обновлении
      lang: { locale },
      // timezone undefined: местное время браузера, а не UTC
      time: { timezone: undefined, locale },
      xAxis: {
        type: 'datetime',
        min: this.range().from,
        max: this.range().to,
        lineColor: '#b3c0c4',
        tickColor: '#b3c0c4',
        crosshair: { color: '#82959b', width: 1 },
        labels: { style: { color: INK_SOFT, fontSize: '13px' } },
        dateTimeLabelFormats: { hour: '%H:%M', day: '%e %b', week: '%e %b', month: '%b' },
      },
      yAxis: {
        title: { text: undefined },
        gridLineColor: '#e4eaeb',
        softMin: limits.length ? Math.min(...limits) - pad : undefined,
        softMax: limits.length ? Math.max(...limits) + pad : undefined,
        minRange: this.parameter() === 'TEMPERATURE' ? 4 : 10,
        ceiling: this.parameter() === 'HUMIDITY' ? 100 : undefined,
        endOnTick: false,
        startOnTick: false,
        labels: {
          style: { color: INK_SOFT, fontSize: '13px', textOverflow: 'none', whiteSpace: 'nowrap' },
          formatter() {
            return limit(Number(this.value));
          },
        },
        plotBands:
          single && limits.length
            ? [
                {
                  id: 'norm',
                  from: lowest.length ? Math.max(...lowest) : -1000,
                  to: highest.length ? Math.min(...highest) : 1000,
                  color: 'rgb(20 112 63 / 0.07)',
                },
              ]
            : [],
        plotLines: single
          ? rules.flatMap((rule) => [
              ...this.limitLine(rule, 'min'),
              ...this.limitLine(rule, 'max'),
            ])
          : [],
      },
      tooltip: {
        shared: true,
        outside: false,
        backgroundColor: '#ffffff',
        borderColor: '#b3c0c4',
        borderRadius: 10,
        style: { color: INK, fontSize: '14px' },
        formatter() {
          const header = this.series.chart.time.dateFormat(dateFormat, Number(this.x)) + averaged;
          const rows = (this.points ?? [this]).map(
            (point) =>
              `<span style="color:${String(point.color)}">━</span> <b>${format(point.y ?? null)}</b> ` +
              `<span style="color:${INK_SOFT}">${escapeHtml(point.series.name)}</span>`,
          );
          return [`<span style="color:${INK_SOFT}">${header}</span>`, ...rows].join('<br/>');
        },
      },
      plotOptions: {
        series: {
          animation: false,
          lineWidth: 2,
          marker: { enabled: false, radius: 4, symbol: 'circle', lineWidth: 2, lineColor: SURFACE },
          states: { hover: { lineWidth: 2, halo: { size: 0 } }, inactive: { opacity: 1 } },
          turboThreshold: 0,
        },
      },
      series: this.lines().map((line) => ({
        type: 'line' as const,
        id: String(line.zoneId),
        name: line.name,
        color: line.color,
        data: line.points.map(([x, y], index) => ({
          x,
          y,
          // Одиночное измерение между разрывами линией не нарисовать
          marker: { enabled: isAlone(line.points, index) },
        })),
      })),
    };
  });

  private limitLine(rule: Rule, edge: 'min' | 'max'): YAxisPlotLinesOptions[] {
    const value = rule[edge];
    if (value === null) {
      return [];
    }
    return [
      {
        value,
        color: INK_SOFT,
        width: 1.5,
        dashStyle: 'Dash',
        zIndex: 3,
        label: {
          text: this.i18n.t(edge === 'min' ? 'chart.limitMin' : 'chart.limitMax', {
            level: this.texts.level(rule.level),
            value: this.locale.limit(value, rule.parameter),
          }),
          align: 'left',
          x: 4,
          y: edge === 'min' ? 15 : -6,
          style: { color: INK, fontSize: '12px', textOutline: `3px ${SURFACE}` },
        },
      },
    ];
  }
}

function isAlone(points: readonly HistoryPoint[], index: number): boolean {
  return (points[index - 1]?.[1] ?? null) === null && (points[index + 1]?.[1] ?? null) === null;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (char) => `&#${char.charCodeAt(0)};`);
}
