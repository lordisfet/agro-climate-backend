import { TestBed } from '@angular/core/testing';
import { ClimateTexts } from './climate-texts';
import { I18n } from './i18n';
import { LocaleFormat } from './locale-format';
import { Language } from './messages';

const at = (day: number, hour: number, minute = 0, year = 2026) =>
  new Date(year, 11, day, hour, minute).getTime();
const NOW = at(27, 15);
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

function setup(language: Language) {
  localStorage.clear();
  TestBed.inject(I18n).setLanguage(language);
  return { format: TestBed.inject(LocaleFormat), texts: TestBed.inject(ClimateTexts) };
}

describe('LocaleFormat', () => {
  it('українською', () => {
    const { format } = setup('uk');
    expect(format.temperature(24.68)).toBe('24,7°');
    expect(format.temperature(null)).toBe('—');
    expect(format.percent(64.6)).toBe('65\u00a0%');
    expect(format.limit(28.5, 'TEMPERATURE')).toBe('28,5°');
    expect(format.range(18, 28.5, 'TEMPERATURE')).toBe('18\u2060–\u206028,5°');
    expect(format.range(null, 70, 'HUMIDITY')).toBe('до 70\u00a0%');
    expect(format.range(18, null, 'TEMPERATURE')).toBe('від 18°');
    expect(format.range(null, null, 'TEMPERATURE')).toBe('—');
  });

  it('англійською', () => {
    const { format } = setup('en');
    expect(format.temperature(24.68)).toBe('24.7°');
    expect(format.percent(64.6)).toBe('65%');
    expect(format.range(18, 28.5, 'TEMPERATURE')).toBe('18\u2060–\u206028.5°');
    expect(format.range(null, 70, 'HUMIDITY')).toBe('up to 70%');
    expect(format.range(18, null, 'TEMPERATURE')).toBe('from 18°');
  });

  it.each([
    [null, 'ще не було', 'none yet'],
    [-5, 'щойно', 'just now'],
    [0, 'щойно', 'just now'],
    [2, '2 хв тому', '2 min ago'],
    [59, '59 хв тому', '59 min ago'],
    [60, '1 год тому', '1 hr ago'],
    [47 * 60, '47 год тому', '47 hr ago'],
    [48 * 60, '2 дн. тому', '2 days ago'],
  ])('%s хвилин тому', (minutes, uk, en) => {
    const iso = minutes === null ? null : minutesAgo(minutes);
    const { format } = setup('uk');
    expect(format.ago(iso, NOW)).toBe(uk);
    TestBed.inject(I18n).setLanguage('en');
    expect(format.ago(iso, NOW)).toBe(en);
  });

  it('дати та проміжки', () => {
    const { format } = setup('uk');
    expect(format.moment(at(27, 9, 5), NOW)).toBe('сьогодні, 09:05');
    expect(format.moment(at(26, 0), NOW)).toBe('26 груд., 00:00');
    expect(format.day(at(26, 9, 5, 2025), NOW)).toContain('2025');
    expect(format.period(at(27, 9), at(27, 9), NOW)).toBe('сьогодні, 09:00');
    expect(format.period(at(27, 9), at(27, 10), NOW)).toBe('сьогодні, 09:00–10:00');
    expect(format.period(at(26, 9), at(27, 9), NOW)).toBe('26 груд., 09:00 – сьогодні, 09:00');

    TestBed.inject(I18n).setLanguage('en');
    expect(format.period(at(26, 9), at(27, 21), NOW)).toBe('26 Dec, 09:00 – today, 21:00');
    expect(format.day(at(26, 9, 5, 2025), NOW)).toBe('26 Dec 2025');
  });
});

describe('ClimateTexts', () => {
  it('назва зони: за положенням, а без нього власна', () => {
    const { texts } = setup('en');
    expect(texts.zoneName({ name: 'Початок', position: 'START' })).toBe('Front');
    expect(texts.zoneName({ name: 'Склад', position: null })).toBe('Склад');
    expect(texts.zoneName({ name: 'Дах', position: 'ROOF' as 'START' })).toBe('Дах');
  });

  it('невідомий код показує як є', () => {
    const { texts } = setup('uk');
    expect(texts.parameter('CO2' as 'HUMIDITY')).toBe('CO2');
  });

  it('описує порушення і втрату зв’язку', () => {
    const { texts } = setup('uk');
    const zone = { temperature: 35, humidity: null };
    const rule = { parameter: 'TEMPERATURE', min: 18, max: 28 } as const;
    expect(texts.violation(zone, rule)).toBe('температура 35,0°, вище норми (18\u2060–\u206028°)');
    expect(texts.violation(zone, { ...rule, parameter: 'HUMIDITY' })).toBe('вологість поза нормою');

    TestBed.inject(I18n).setLanguage('en');
    expect(texts.violation({ ...zone, temperature: 15 }, rule)).toBe(
      'temperature 15.0°, below the normal range (18\u2060–\u206028°)',
    );
    expect(texts.offline({ measuredAt: minutesAgo(90), sensors: [] }, true, NOW)).toBe(
      'last data 1 hr ago, readings were outside the normal range then',
    );
    expect(texts.offline({ measuredAt: null, sensors: [] }, false, NOW)).toBe(
      'no sensor installed',
    );
  });
});
