import { computed, inject, Service } from '@angular/core';
import { Parameter } from '../models/climate';
import { I18n } from './i18n';

const NO_VALUE = '—';
const MINUTE = 60_000;

/** Числа, единицы и время по правилам выбранного языка. */
@Service()
export class LocaleFormat {
  private readonly i18n = inject(I18n);

  private readonly intl = computed(() => {
    const { locale } = this.i18n.info();
    const number = (options: Intl.NumberFormatOptions) => new Intl.NumberFormat(locale, options);
    const date = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options);
    return {
      decimal: number({ minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      compact: number({ maximumFractionDigits: 1 }),
      whole: number({ maximumFractionDigits: 0 }),
      time: date({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
      day: date({ day: 'numeric', month: 'short' }),
      dayYear: date({ day: 'numeric', month: 'short', year: 'numeric' }),
      relative: new Intl.RelativeTimeFormat(locale, { style: 'short', numeric: 'always' }),
    };
  });

  temperature(value: number | null): string {
    return value === null ? NO_VALUE : this.intl().decimal.format(value) + this.unit('TEMPERATURE');
  }

  percent(value: number | null): string {
    return value === null ? NO_VALUE : this.intl().whole.format(value) + this.unit('HUMIDITY');
  }

  /** Порог показываем без округления: 28,5 не должно превратиться в 29. */
  limit(value: number, parameter: Parameter): string {
    return this.intl().compact.format(value) + this.unit(parameter);
  }

  range(min: number | null, max: number | null, parameter: Parameter): string {
    if (min !== null && max !== null) {
      // Неразрывный диапазон: тире с соединителями слов
      return `${this.intl().compact.format(min)}\u2060–\u2060${this.limit(max, parameter)}`;
    }
    if (max !== null) {
      return this.i18n.t('range.upTo', { value: this.limit(max, parameter) });
    }
    return min !== null
      ? this.i18n.t('range.from', { value: this.limit(min, parameter) })
      : NO_VALUE;
  }

  ago(iso: string | null, now: number): string {
    if (iso === null) {
      return this.i18n.t('time.never');
    }
    const minutes = Math.floor((now - Date.parse(iso)) / MINUTE);
    if (minutes < 1) {
      return this.i18n.t('time.justNow');
    }
    const { relative } = this.intl();
    if (minutes < 60) {
      return relative.format(-minutes, 'minute');
    }
    if (minutes < 48 * 60) {
      return relative.format(-Math.floor(minutes / 60), 'hour');
    }
    return relative.format(-Math.floor(minutes / (24 * 60)), 'day');
  }

  time(time: number): string {
    return this.intl().time.format(time);
  }

  day(time: number, now: number): string {
    if (sameDay(time, now)) {
      return this.i18n.t('time.today');
    }
    const sameYear = new Date(time).getFullYear() === new Date(now).getFullYear();
    return (sameYear ? this.intl().day : this.intl().dayYear).format(time);
  }

  moment(time: number, now: number): string {
    return `${this.day(time, now)}, ${this.time(time)}`;
  }

  period(from: number, to: number, now: number): string {
    const start = this.moment(from, now);
    if (!sameDay(from, to)) {
      return `${start} – ${this.moment(to, now)}`;
    }
    return this.time(from) === this.time(to) ? start : `${start}–${this.time(to)}`;
  }

  private unit(parameter: Parameter): string {
    return this.i18n.info().units[parameter];
  }
}

function sameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}
