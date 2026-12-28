import {
  afterNextRender,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from '@angular/core';
import { ClimateTexts } from '../../i18n/climate-texts';
import { I18n } from '../../i18n/i18n';
import { LocaleFormat } from '../../i18n/locale-format';
import type { FreeArea, HouseScene, SceneZone, ZoneAnchor } from '../../scene/house-scene';
import { ZoneView } from '../../utils/building-state';
import { layoutZones } from '../../utils/zone-layout';
import { Icon, STATUS_ICONS } from '../icon/icon';

const LABEL_GAP = 6;
const LEADER = 16;

@Component({
  selector: 'app-house-view',
  imports: [Icon],
  templateUrl: './house-view.html',
  styleUrl: './house-view.scss',
})
export class HouseView {
  private readonly format = inject(LocaleFormat);
  private readonly texts = inject(ClimateTexts);
  protected readonly i18n = inject(I18n);

  readonly zones = input.required<readonly ZoneView[]>();
  readonly selectedId = input<number | null>(null);
  /** Место между панелями, в пикселях окна: в него вписывается корпус и подписи. */
  readonly area = input<FreeArea | null>(null);
  readonly zoneSelect = output<number | null>();

  protected readonly state = signal<'loading' | 'ready' | 'unavailable'>('loading');
  protected readonly labels = computed(() =>
    this.zones().map(({ zone, status, lowBattery }) => ({
      id: zone.id,
      name: this.texts.zoneName(zone),
      status,
      lowBattery,
      icon: status === 'alert' || status === 'offline' ? STATUS_ICONS[status] : null,
      temperature:
        status === 'offline'
          ? this.i18n.t('status.offline')
          : this.format.temperature(zone.temperature),
    })),
  );

  /** Открыт лист с графиками: подписи с названиями закрыли бы маленький корпус. */
  protected readonly compact = computed(() => (this.area()?.height ?? Infinity) < 340);

  protected readonly messagePlace = computed(() => {
    const area = this.area();
    return area
      ? `left:${area.x}px;top:${area.y}px;width:${area.width}px;height:${area.height}px`
      : 'inset:0';
  });

  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly labelElements = viewChildren<ElementRef<HTMLElement>>('label');
  private readonly leaderElements = viewChildren<ElementRef<HTMLElement>>('leader');
  private readonly scene = signal<HouseScene | null>(null);
  private readonly sceneZones = computed<SceneZone[]>(() => {
    const layout = layoutZones(this.zones().map((view) => view.zone));
    return this.zones().map(({ zone, status }) => ({
      id: zone.id,
      status,
      sensors: zone.sensors.length,
      span: layout.get(zone.id)!,
    }));
  });
  private destroyed = false;

  constructor() {
    afterNextRender(() => void this.start());
    effect(() => this.scene()?.setZones(this.sceneZones()));
    effect(() => this.scene()?.setSelected(this.selectedId()));
    effect(() => {
      const area = this.area();
      if (area) {
        this.scene()?.setFreeArea(area);
      }
    });
    // Ширина подписи зависит от текста, поэтому после его смены нужна новая расстановка
    afterRenderEffect(() => {
      this.labels();
      this.compact();
      this.scene()?.invalidate();
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.scene()?.destroy();
    });
  }

  zoom(factor: number): void {
    this.scene()?.zoom(factor);
  }

  resetView(): void {
    this.scene()?.resetView();
  }

  private async start(): Promise<void> {
    try {
      const { HouseScene } = await import('../../scene/house-scene');
      if (this.destroyed) {
        return;
      }
      this.scene.set(
        new HouseScene(this.stage().nativeElement, {
          reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
          coarsePointer: matchMedia('(pointer: coarse)').matches,
          onSelect: (zoneId) => this.zoneSelect.emit(zoneId),
          onFrame: (anchors) => this.placeLabels(anchors),
        }),
      );
      this.state.set('ready');
    } catch (error) {
      console.warn('3D-модель недоступна', error);
      this.state.set('unavailable');
    }
  }

  /** Подписи двигаются вместе с камерой каждый кадр, поэтому мимо привязок шаблона. */
  private placeLabels(anchors: readonly ZoneAnchor[]): void {
    const labels = this.labelElements().map((ref) => ref.nativeElement);
    const leaders = this.leaderElements().map((ref) => ref.nativeElement);
    const { clientWidth, clientHeight } = this.stage().nativeElement;
    const area = this.area() ?? { x: 0, y: 0, width: clientWidth, height: clientHeight };
    const right = area.x + area.width;
    const bottom = area.y + area.height;
    const placed: { left: number; right: number; top: number; bottom: number }[] = [];

    const items = anchors
      .map((anchor, index) => ({ anchor, label: labels[index], leader: leaders[index] }))
      .filter((item) => item.label && item.leader)
      .map((item) => ({ ...item, width: item.label.offsetWidth, height: item.label.offsetHeight }))
      .sort((a, b) => a.anchor.x - b.anchor.x);

    for (const { anchor, label, leader, width, height } of items) {
      const left = clamp(anchor.x - width / 2, area.x, right - width);
      let top = clamp(anchor.roofY - LEADER - height, area.y, bottom - height);
      for (const other of [...placed].sort((a, b) => b.top - a.top)) {
        const overlaps =
          left < other.right + LABEL_GAP &&
          left + width > other.left - LABEL_GAP &&
          top < other.bottom + LABEL_GAP &&
          top + height > other.top - LABEL_GAP;
        if (overlaps) {
          const above = other.top - LABEL_GAP - height;
          top = above >= area.y ? above : other.bottom + LABEL_GAP;
        }
      }
      placed.push({ left, right: left + width, top, bottom: top + height });
      label.style.transform = `translate(${left}px, ${top}px)`;
      leader.style.transform = `translate(${anchor.x}px, ${top + height}px)`;
      leader.style.height = `${Math.max(0, anchor.sensorY - top - height)}px`;
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}
