import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  numberAttribute,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { AlertFeed } from '../../components/alert-feed/alert-feed';
import { HistoryCharts } from '../../components/history-charts/history-charts';
import { HouseView } from '../../components/house-view/house-view';
import { Icon } from '../../components/icon/icon';
import { StatusBadge } from '../../components/icon/status-badge';
import { ZoneDetails } from '../../components/zone-details/zone-details';
import { I18n } from '../../i18n/i18n';
import { APP_NAME } from '../../i18n/title-strategy';
import type { FreeArea } from '../../scene/house-scene';
import { Alert } from '../../models/climate';
import { BuildingsStore } from '../../services/buildings-store';
import { ClimateApi } from '../../services/climate-api';

const ALERTS_LIMIT = 200;

type Drawer = 'history' | 'alerts';

@Component({
  selector: 'app-building',
  imports: [AlertFeed, HistoryCharts, HouseView, Icon, RouterLink, StatusBadge, ZoneDetails],
  templateUrl: './building.html',
  host: { '(document:keydown.escape)': 'closeDrawer()' },
  styleUrl: './building.scss',
})
export class BuildingPage {
  private readonly api = inject(ClimateApi);
  private readonly router = inject(Router);
  private readonly title = inject(Title);
  protected readonly i18n = inject(I18n);
  protected readonly store = inject(BuildingsStore);

  readonly id = input.required({ transform: numberAttribute });
  /** Выбранная зона живёт в адресе: переживает обновление страницы и повторный вход. */
  readonly zone = input(null, {
    transform: (value: unknown) => (value ? numberAttribute(value) : null),
  });

  /** Открытый лист тоже в адресе, по той же причине. */
  readonly panel = input<string>();

  protected readonly view = computed(() =>
    this.store.views()?.find((view) => view.building.id === this.id()),
  );
  protected readonly selected = computed(
    () => this.view()?.zones.find((view) => view.zone.id === this.zone()) ?? null,
  );
  protected readonly selectedId = computed(() => this.selected()?.zone.id ?? null);

  protected readonly drawer = computed<Drawer | null>(() => {
    const panel = this.panel();
    return panel === 'history' || panel === 'alerts' ? panel : null;
  });
  protected readonly activeAlerts = computed(
    () => this.view()?.zones.filter((view) => view.status === 'alert').length ?? 0,
  );

  protected readonly house = viewChild(HouseView);
  protected readonly freeArea = signal<FreeArea | null>(null);
  private readonly free = viewChild<ElementRef<HTMLElement>>('free');
  private readonly drawerTitle = viewChild<ElementRef<HTMLElement>>('drawerTitle');
  private drawerOpener: HTMLElement | null = null;

  private readonly loadedAlerts = signal<{ buildingId: number; alerts: readonly Alert[] } | null>(
    null,
  );
  protected readonly alertsFailed = signal(false);
  protected readonly alerts = computed(() => {
    const loaded = this.loadedAlerts();
    return loaded?.buildingId === this.id() ? loaded.alerts : null;
  });

  constructor() {
    effect(() => {
      const name = this.view()?.building.name;
      if (name) {
        this.title.setTitle(`${name} | ${APP_NAME}`);
      }
    });
    effect(() => {
      this.id();
      // Тревоги обновляются вместе с остальными данными: по событию сервера или по таймеру
      this.store.refreshedAt();
      untracked(() => void this.loadAlerts());
    });
    this.watchFreeArea();
  }

  protected select(zoneId: number | null): void {
    void this.updateUrl({ zone: zoneId });
  }

  protected async openDrawer(drawer: Drawer, event?: Event): Promise<void> {
    if (event) {
      this.drawerOpener = event.currentTarget as HTMLElement;
    }
    await this.updateUrl({ panel: drawer });
    // После навигации шаблон ещё не перерисован, заголовок появится к следующему кадру
    requestAnimationFrame(() => this.drawerTitle()?.nativeElement.focus());
  }

  protected async closeDrawer(): Promise<void> {
    if (this.drawer()) {
      await this.updateUrl({ panel: null });
      requestAnimationFrame(() => this.drawerOpener?.focus());
    }
  }

  private updateUrl(queryParams: Record<string, number | string | null>): Promise<boolean> {
    return this.router.navigate([], {
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** Пустая ячейка сетки между панелями: её размер и есть место для корпуса. */
  private watchFreeArea(): void {
    const observer = new ResizeObserver(([entry]) => {
      const { x, y, width, height } = entry.target.getBoundingClientRect();
      if (width && height) {
        this.freeArea.set({ x, y, width, height });
      }
    });
    effect((onCleanup) => {
      const element = this.free()?.nativeElement;
      if (element) {
        observer.observe(element);
        onCleanup(() => observer.unobserve(element));
      }
    });
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  private async loadAlerts(): Promise<void> {
    const buildingId = this.id();
    try {
      const alerts = await this.api.alerts(buildingId, ALERTS_LIMIT);
      if (buildingId === this.id()) {
        this.loadedAlerts.set({ buildingId, alerts });
        this.alertsFailed.set(false);
      }
    } catch {
      if (buildingId === this.id()) {
        this.alertsFailed.set(true);
      }
    }
  }
}
