import { inject, Service } from '@angular/core';
import { Level, Parameter, Rule, Zone } from '../models/climate';
import { Problem } from '../utils/building-state';
import { I18n } from './i18n';
import { LocaleFormat } from './locale-format';
import { isTextKey } from './messages';

/** Слова для кодов сервера и описания проблем в зонах. */
@Service()
export class ClimateTexts {
  private readonly i18n = inject(I18n);
  private readonly format = inject(LocaleFormat);

  parameter(code: Parameter): string {
    return this.code('parameter', code);
  }

  /** Для середины фразы: «температура 31,0°, вище норми». */
  parameterInline(code: Parameter): string {
    return this.parameter(code).toLocaleLowerCase(this.i18n.info().locale);
  }

  level(code: Level): string {
    return this.code('level', code);
  }

  zoneName(zone: Pick<Zone, 'name' | 'position'>): string {
    return zone.position === null
      ? zone.name
      : this.code('zone.position', zone.position, zone.name);
  }

  problem({ zone, rule, violated }: Problem, now: number): string {
    return rule ? this.violation(zone, rule) : this.offline(zone, violated, now);
  }

  violation(
    zone: Pick<Zone, 'temperature' | 'humidity'>,
    rule: Pick<Rule, 'parameter' | 'min' | 'max'>,
  ): string {
    const { min, max } = rule;
    const parameter = this.parameterInline(rule.parameter);
    const temperature = rule.parameter === 'TEMPERATURE';
    const value = temperature ? zone.temperature : zone.humidity;
    if (value === null) {
      return this.i18n.t('problem.outsideUnknown', { parameter });
    }
    const key =
      max !== null && value > max
        ? 'problem.above'
        : min !== null && value < min
          ? 'problem.below'
          : 'problem.outside';
    return this.i18n.t(key, {
      parameter,
      value: temperature ? this.format.temperature(value) : this.format.percent(value),
      range: this.format.range(min, max, rule.parameter),
    });
  }

  /** violated: были ли нарушения в последних полученных данных. */
  offline(zone: Pick<Zone, 'measuredAt' | 'sensors'>, violated: boolean, now: number): string {
    if (zone.measuredAt === null) {
      return this.i18n.t(zone.sensors.length ? 'problem.noDataYet' : 'problem.noSensor');
    }
    return this.i18n.t(violated ? 'problem.lastDataOutside' : 'problem.lastData', {
      time: this.format.ago(zone.measuredAt, now),
    });
  }

  private code(group: string, code: string, fallback = code): string {
    const key = `${group}.${code}`;
    return isTextKey(key) ? this.i18n.t(key) : fallback;
  }
}
