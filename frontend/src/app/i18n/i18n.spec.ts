import { computed } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { I18n, LANGUAGE_STORAGE_KEY } from './i18n';
import { TextKey } from './messages';

describe('I18n', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  const create = () => TestBed.inject(I18n);

  it('без збереженого вибору мова українська', () => {
    expect(create().language()).toBe('uk');
    expect(document.documentElement.lang).toBe('uk');
  });

  it('вибір зберігається і відновлюється', () => {
    create().setLanguage('en');
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');

    TestBed.resetTestingModule();
    expect(create().language()).toBe('en');
  });

  it.each(['', 'de', 'EN', 'toString', '{"a":1}'])('сміття у сховищі «%s»: українська', (saved) => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, saved);
    expect(create().language()).toBe('uk');
  });

  it('працює, коли сховище недоступне', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    const i18n = create();
    expect(i18n.language()).toBe('uk');
    i18n.setLanguage('en');
    expect(i18n.t('status.alert')).toBe('Alert');
  });

  it('computed() перераховується після зміни мови', () => {
    const i18n = create();
    const text = computed(() => i18n.t('status.alert'));
    expect(text()).toBe('Тривога');
    i18n.setLanguage('en');
    expect(text()).toBe('Alert');
  });

  it.each([
    [0, 'Тривога: 0 корпусів', 'Alert: 0 houses'],
    [1, 'Тривога: 1 корпус', 'Alert: 1 house'],
    [2, 'Тривога: 2 корпуси', 'Alert: 2 houses'],
    [5, 'Тривога: 5 корпусів', 'Alert: 5 houses'],
    [11, 'Тривога: 11 корпусів', 'Alert: 11 houses'],
    [21, 'Тривога: 21 корпус', 'Alert: 21 houses'],
    [22, 'Тривога: 22 корпуси', 'Alert: 22 houses'],
  ])('множина для %i', (count, uk, en) => {
    const i18n = create();
    expect(i18n.t('home.alertCount', { count })).toBe(uk);
    i18n.setLanguage('en');
    expect(i18n.t('home.alertCount', { count })).toBe(en);
  });

  it('підставляє значення дослівно, а пропущене лишає видимим', () => {
    const i18n = create();
    expect(i18n.t('building.unsetSome', { zones: '$& {count}' })).toBe('Без порогів: $& {count}');
    expect(i18n.t('building.unsetSome')).toBe('Без порогів: {zones}');
  });

  it('невідомий ключ повертає як є', () => {
    expect(create().t('no.such.key' as TextKey)).toBe('no.such.key');
  });
});
