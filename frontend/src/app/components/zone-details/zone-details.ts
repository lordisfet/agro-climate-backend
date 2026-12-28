import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { LocaleFormat } from '../../i18n/locale-format';
import { BuildingsStore } from '../../services/buildings-store';
import { BuildingView, LOW_BATTERY_PERCENT, ZoneView } from '../../utils/building-state';
import { Icon, STATUS_ICONS } from '../icon/icon';
import { StatusBadge } from '../icon/status-badge';

@Component({
  selector: 'app-zone-details',
  imports: [Icon, StatusBadge],
  templateUrl: './zone-details.html',
  styleUrl: './zone-details.scss',
})
export class ZoneDetails {
  protected readonly now = inject(BuildingsStore).now;
  protected readonly i18n = inject(I18n);
  protected readonly format = inject(LocaleFormat);
  protected readonly texts = inject(ClimateTexts);

  readonly building = input.required<BuildingView>();
  readonly selected = input<ZoneView | null>(null);
  readonly zoneSelect = output<number | null>();

  /** Только на телефоне: там подробности свёрнуты, чтобы не закрывать корпус. */
  protected readonly expanded = signal(false);
  protected readonly statusIcons = STATUS_ICONS;

  private readonly picker = viewChild.required<ElementRef<HTMLElement>>('picker');

  constructor() {
    // На телефоне список зон листается вбок: выбранная на модели зона должна быть в нём видна
    afterRenderEffect(() => {
      this.selected()?.zone.id;
      const picker = this.picker().nativeElement;
      const button = picker.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (button) {
        const { left, width } = button.getBoundingClientRect();
        const center = left - picker.getBoundingClientRect().left + width / 2;
        picker.scrollBy({ left: center - picker.clientWidth / 2 });
      }
    });
  }

  protected readonly summary = computed(() => {
    const zone = this.selected();
    const source = zone ? zone.zone : this.building();
    const status = zone ? zone.status : this.building().status;
    return {
      title: zone ? this.texts.zoneName(zone.zone) : this.i18n.t('building.whole'),
      status,
      caption: this.i18n.t(
        !zone
          ? 'zone.averageCaption'
          : status === 'offline'
            ? 'zone.lastKnownCaption'
            : 'zone.currentCaption',
      ),
      temperature: this.format.temperature(source.temperature),
      humidity: this.format.percent(source.humidity),
      measured: this.format.ago(source.measuredAt, this.now()),
    };
  });

  protected readonly problems = computed(() => {
    const zoneId = this.selected()?.zone.id;
    return this.building().problems.filter(
      (problem) => zoneId === undefined || problem.zone.id === zoneId,
    );
  });

  protected readonly rules = computed(() =>
    (this.selected()?.zone.rules ?? []).map((rule) => ({
      parameter: this.texts.parameter(rule.parameter),
      level: this.texts.level(rule.level),
      range: this.format.range(rule.min, rule.max, rule.parameter),
      violated: rule.violated,
    })),
  );

  protected readonly sensors = computed(() =>
    (this.selected()?.zone.sensors ?? []).map((sensor) => ({
      devEUI: sensor.devEUI,
      battery: this.format.percent(sensor.batteryLevel),
      low: sensor.batteryLevel !== null && sensor.batteryLevel < LOW_BATTERY_PERCENT,
      contact: this.format.ago(sensor.lastUpdate, this.now()),
    })),
  );
}
