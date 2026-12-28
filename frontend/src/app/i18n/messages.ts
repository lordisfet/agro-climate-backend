import { Parameter } from '../models/climate';
import en from './en.json';
import uk from './uk.json';

/** Формы множественного числа по правилам языка: в украинском one/few/many, в английском one. */
export type PluralForms = { readonly other: string } & Readonly<
  Partial<Record<Intl.LDMLPluralRule, string>>
>;

export type MessageKey = keyof typeof uk;
export type TextKey = {
  [K in MessageKey]: (typeof uk)[K] extends string ? K : never;
}[MessageKey];
export type PluralKey = Exclude<MessageKey, TextKey>;

/** Набор ключей задаёт uk.json: если в другом словаре ключа не хватает, сборка не пройдёт. */
export type Dictionary = Readonly<Record<TextKey, string> & Record<PluralKey, PluralForms>>;

export interface LanguageInfo {
  readonly locale: string;
  readonly name: string;
  readonly shortName: string;
  /** Знак вместе с отступом от числа. */
  readonly units: Readonly<Record<Parameter, string>>;
  readonly messages: Dictionary;
}

export const LANGUAGES = {
  uk: {
    locale: 'uk-UA',
    name: 'Українська',
    shortName: 'УКР',
    units: { TEMPERATURE: '°', HUMIDITY: '\u00a0%', BATTERY_LEVEL: '\u00a0%' },
    messages: uk,
  },
  en: {
    // Британский вариант: 24-часовое время и день перед месяцем
    locale: 'en-GB',
    name: 'English',
    shortName: 'EN',
    units: { TEMPERATURE: '°', HUMIDITY: '%', BATTERY_LEVEL: '%' },
    messages: en,
  },
} satisfies Record<string, LanguageInfo>;

export type Language = keyof typeof LANGUAGES;
export const DEFAULT_LANGUAGE: Language = 'uk';

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && Object.hasOwn(LANGUAGES, value);
}

/** Для кодов, пришедших с сервера: новый код может появиться там раньше, чем перевод здесь. */
export function isTextKey(key: string): key is TextKey {
  return Object.hasOwn(uk, key) && typeof uk[key as MessageKey] === 'string';
}
