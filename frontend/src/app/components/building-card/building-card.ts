import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { LocaleFormat } from '../../i18n/locale-format';
import { BuildingsStore } from '../../services/buildings-store';
import { BuildingView } from '../../utils/building-state';
import { HouseStrip } from '../house-strip/house-strip';
import { Icon } from '../icon/icon';
import { StatusBadge } from '../icon/status-badge';

@Component({
  selector: 'app-building-card',
  imports: [HouseStrip, Icon, RouterLink, StatusBadge],
  templateUrl: './building-card.html',
  styleUrl: './building-card.scss',
})
export class BuildingCard {
  private readonly format = inject(LocaleFormat);
  protected readonly now = inject(BuildingsStore).now;
  protected readonly i18n = inject(I18n);
  protected readonly texts = inject(ClimateTexts);
  readonly view = input.required<BuildingView>();

  protected readonly temperature = computed(() => this.format.temperature(this.view().temperature));
  protected readonly humidity = computed(() => this.format.percent(this.view().humidity));
  protected readonly measured = computed(() => this.format.ago(this.view().measuredAt, this.now()));
  protected readonly partlyUnset = computed(
    () => this.view().unsetZones.length < this.view().zones.length,
  );
  protected readonly unsetText = computed(() => {
    const names = this.view().unsetZones.map((item) => this.texts.zoneName(item.zone));
    if (!names.length) {
      return null;
    }
    return this.partlyUnset()
      ? this.i18n.t('building.unsetSome', { zones: names.join(', ') })
      : this.i18n.t('building.unsetAll');
  });
  protected readonly batteryText = computed(() =>
    this.view()
      .lowBatteryZones.map(({ zone, batteryLevel }) => {
        const name = this.texts.zoneName(zone);
        return batteryLevel === null ? name : `${name} ${this.format.percent(batteryLevel)}`;
      })
      .join(', '),
  );
}
