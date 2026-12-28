import { Component, computed, inject } from '@angular/core';
import { BuildingCard } from '../../components/building-card/building-card';
import { Icon } from '../../components/icon/icon';
import { I18n } from '../../i18n/i18n';
import { BuildingsStore } from '../../services/buildings-store';
import { BuildingView } from '../../utils/building-state';
import { columnsFor } from '../../utils/card-grid';

interface FactoryGroup {
  id: number;
  name: string;
  views: BuildingView[];
}

@Component({
  selector: 'app-home',
  imports: [BuildingCard, Icon],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class HomePage {
  protected readonly i18n = inject(I18n);
  protected readonly store = inject(BuildingsStore);

  protected readonly factories = computed(() => {
    const groups = new Map<number, FactoryGroup>();
    for (const view of this.store.views() ?? []) {
      const { factoryId, factoryName } = view.building;
      const group = groups.get(factoryId) ?? { id: factoryId, name: factoryName, views: [] };
      group.views.push(view);
      groups.set(factoryId, group);
    }
    return [...groups.values()];
  });

  protected readonly columnsFor = columnsFor;

  protected readonly summary = computed(() => {
    const views = this.store.views() ?? [];
    const alerts = views.filter((view) => view.status === 'alert').length;
    const offline = views.filter((view) => view.status === 'offline').length;
    const parts = [
      alerts ? this.i18n.t('home.alertCount', { count: alerts }) : '',
      offline ? this.i18n.t('home.offlineCount', { count: offline }) : '',
    ].filter(Boolean);
    if (parts.length) {
      return parts.join('. ');
    }
    return this.i18n.t(
      views.every((view) => view.status === 'normal') ? 'home.allNormal' : 'home.noAlerts',
    );
  });
}
