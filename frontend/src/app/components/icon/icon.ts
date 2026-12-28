import { Component, computed, input } from '@angular/core';

const PATHS = {
  alert: 'M12 3.5 22 20.5H2L12 3.5ZM12 10v5M12 17.6v.4',
  check: 'M4.5 12.5 10 18 19.5 7',
  offline:
    'M3 3l18 18M5 12.5a10 10 0 0 1 5-2.8M19 12.5a10 10 0 0 0-3.2-2.2M8.5 16a5 5 0 0 1 5.6-.9M2 8.8a15 15 0 0 1 4.3-2.7M22 8.8A15 15 0 0 0 11 5M12 19.8v.2',
  battery: 'M3 8h15v9H3zM21 11v3M6.5 11v3',
  temperature: 'M14 14.2V5a2.5 2.5 0 0 0-5 0v9.2a4.5 4.5 0 1 0 5 0ZM11.5 9v8.5',
  humidity: 'M12 3.5s6.5 7 6.5 11.3a6.5 6.5 0 0 1-13 0C5.5 10.5 12 3.5 12 3.5Z',
  back: 'M19 12H5M11 5.5 4.5 12l6.5 6.5',
  exit: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  reset: 'M4 12a8 8 0 1 0 2.6-5.9M4 4v5h5',
  unset: 'M4 8h9M18 8h2M15.5 5.5v5M4 16h2M11 16h9M8.5 13.5v5',
  chart: 'M4 4v16h16M7.5 14.5l3.5-4 3 2.5 5-6',
  close: 'M6 6l12 12M18 6 6 18',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  empty: 'M4 11 12 4.5 20 11M6 10v9.5h12V10M9.5 15h5',
} as const;

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'app-icon',
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
      width: 1.2em;
      height: 1.2em;
    }
    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();
  protected readonly path = computed(() => PATHS[this.name()]);
}

export const STATUS_ICONS = {
  normal: 'check',
  alert: 'alert',
  offline: 'offline',
  empty: 'empty',
  unset: 'unset',
} as const satisfies Record<string, IconName>;
