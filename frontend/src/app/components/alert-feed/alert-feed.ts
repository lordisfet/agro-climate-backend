import { Component, computed, inject, input, linkedSignal, output } from '@angular/core';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { LocaleFormat } from '../../i18n/locale-format';
import { Alert, Level, Parameter } from '../../models/climate';
import { BuildingsStore } from '../../services/buildings-store';
import { AlertEpisode, groupAlerts } from '../../utils/alert-episodes';
import { Icon } from '../icon/icon';

const PAGE = 4;

@Component({
  selector: 'app-alert-feed',
  imports: [Icon],
  templateUrl: './alert-feed.html',
  styleUrl: './alert-feed.scss',
})
export class AlertFeed {
  private readonly store = inject(BuildingsStore);
  private readonly format = inject(LocaleFormat);
  private readonly texts = inject(ClimateTexts);
  protected readonly i18n = inject(I18n);
  readonly buildingId = input.required<number>();
  /** null: ещё не загружены. */
  readonly alerts = input.required<readonly Alert[] | null>();
  readonly failed = input(false);
  readonly selectedId = input<number | null>(null);
  readonly zoneSelect = output<number>();

  protected readonly shown = linkedSignal({ source: this.buildingId, computation: () => PAGE });
  private readonly episodes = computed(() => groupAlerts(this.alerts() ?? []));
  protected readonly hidden = computed(() => Math.max(0, this.episodes().length - this.shown()));
  protected readonly items = computed(() =>
    this.episodes()
      .slice(0, this.shown())
      .map((episode) => ({
        id: episode.id,
        zoneId: episode.zoneId,
        zoneName: this.zoneName(episode),
        parameters: this.parameters(episode),
        level: this.texts.level(worstLevel(episode)),
        values: this.values(episode),
        period: this.format.period(episode.from, episode.to, this.store.now()),
        count: this.i18n.t('alerts.signals', { count: episode.count }),
      })),
  );

  protected showMore(): void {
    this.shown.update((count) => count + PAGE * 2);
  }

  /** В тревоге есть только имя зоны; её положение, которое переводится, знает корпус. */
  private zoneName(episode: AlertEpisode): string {
    const building = this.store.views()?.find((view) => view.building.id === this.buildingId());
    const zone = building?.zones.find((view) => view.zone.id === episode.zoneId)?.zone;
    return zone ? this.texts.zoneName(zone) : episode.zoneName;
  }

  private parameters(episode: AlertEpisode): string {
    const names = parametersOf(episode).map((parameter, index) =>
      index ? this.texts.parameterInline(parameter) : this.texts.parameter(parameter),
    );
    return names.join(', ') || this.i18n.t('alerts.violation');
  }

  private values(episode: AlertEpisode): string {
    const parameters = parametersOf(episode);
    return [
      parameters.includes('TEMPERATURE') ? this.format.temperature(episode.temperature) : '',
      parameters.includes('HUMIDITY') ? this.format.percent(episode.humidity) : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
}

function worstLevel(episode: AlertEpisode): Level {
  const levels = episode.violations.map((violation) => violation.level);
  return levels.includes('CRITICAL') ? 'CRITICAL' : levels.includes('WARNING') ? 'WARNING' : 'INFO';
}

function parametersOf(episode: AlertEpisode): Parameter[] {
  return [...new Set(episode.violations.map((violation) => violation.parameter))];
}
