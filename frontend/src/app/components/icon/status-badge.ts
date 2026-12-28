import { Component, computed, inject, input } from '@angular/core';
import { I18n } from '../../i18n/i18n';
import { BuildingStatus } from '../../utils/building-state';
import { Icon, STATUS_ICONS } from './icon';

@Component({
  selector: 'app-status-badge',
  imports: [Icon],
  host: { '[attr.data-status]': 'status()' },
  template: `<app-icon [name]="icon()" /> {{ name() }}`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 12px;
      border: 1px solid var(--edge-strong);
      border-radius: 99px;
      background: #fff;
      color: var(--ink-soft);
      font-size: 0.875rem;
      font-weight: 600;
      line-height: 1.3;
      white-space: nowrap;
    }
    :host([data-status='normal']) {
      color: var(--ok);
      background: var(--ok-wash);
      border-color: var(--ok-edge);
    }
    :host([data-status='alert']) {
      color: #fff;
      background: var(--alert);
      border-color: var(--alert);
    }
    :host([data-status='offline']) {
      color: #fff;
      background: var(--offline);
      border-color: var(--offline);
    }
    :host([data-status='empty']) {
      border-style: dashed;
    }
  `,
})
export class StatusBadge {
  private readonly i18n = inject(I18n);
  readonly status = input.required<BuildingStatus>();
  /** Часть зон без порогов: «Пороги не задано» было бы неправдой о всём корпусе. */
  readonly partly = input(false);
  protected readonly icon = computed(() => STATUS_ICONS[this.status()]);
  protected readonly name = computed(() =>
    this.i18n.t(
      this.partly() && this.status() === 'unset' ? 'status.partlyUnset' : `status.${this.status()}`,
    ),
  );
}
