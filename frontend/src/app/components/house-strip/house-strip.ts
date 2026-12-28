import { Component, computed, inject, input } from '@angular/core';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { LocaleFormat } from '../../i18n/locale-format';
import { ZoneView } from '../../utils/building-state';
import { layoutZones } from '../../utils/zone-layout';
import { Icon, STATUS_ICONS } from '../icon/icon';

/** Корпус сбоку: зоны стоят там же, где в здании, слева вход. */
@Component({
  selector: 'app-house-strip',
  imports: [Icon],
  template: `
    <div class="vents" aria-hidden="true"></div>
    <div class="roof" aria-hidden="true"></div>
    <ul>
      @for (cell of cells(); track cell.id) {
        <li
          [attr.data-status]="cell.status"
          [style.left.%]="cell.left"
          [style.width.%]="cell.width"
        >
          <span class="name">{{ cell.name }}</span>
          <span class="value">
            @if (cell.icon; as icon) {
              <app-icon [name]="icon" />
            }
            {{ cell.temperature }}
          </span>
          <span class="humidity">{{ cell.humidity }}</span>
        </li>
      }
    </ul>
    <div class="base" aria-hidden="true"></div>
  `,
  styleUrl: './house-strip.scss',
})
export class HouseStrip {
  private readonly i18n = inject(I18n);
  private readonly format = inject(LocaleFormat);
  private readonly texts = inject(ClimateTexts);
  readonly zones = input.required<readonly ZoneView[]>();

  protected readonly cells = computed(() => {
    const layout = layoutZones(this.zones().map((view) => view.zone));
    return this.zones().map((view) => {
      const { center, width } = layout.get(view.zone.id)!;
      const offline = view.status === 'offline';
      return {
        id: view.zone.id,
        status: view.status,
        name: this.texts.zoneName(view.zone),
        icon: offline || view.status === 'alert' ? STATUS_ICONS[view.status] : null,
        temperature: offline ? '' : this.format.temperature(view.zone.temperature),
        humidity: offline
          ? this.i18n.t('status.offline')
          : this.i18n.t('building.zoneHumidity', {
              value: this.format.percent(view.zone.humidity),
            }),
        left: (center - width / 2) * 100,
        width: width * 100,
      };
    });
  });
}
