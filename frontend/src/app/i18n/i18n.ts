import { computed, DOCUMENT, inject, Service, signal } from '@angular/core';
import {
  DEFAULT_LANGUAGE,
  isLanguage,
  Language,
  LanguageInfo,
  LANGUAGES,
  PluralKey,
  TextKey,
} from './messages';

export const LANGUAGE_STORAGE_KEY = 'ptah.language';

export type MessageParams = Readonly<Record<string, string | number>>;

@Service()
export class I18n {
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<Language>(this.restore());

  readonly language = this.current.asReadonly();
  readonly info = computed<LanguageInfo>(() => LANGUAGES[this.language()]);

  private readonly pluralRules = computed(() => new Intl.PluralRules(this.info().locale));
  private readonly numbers = computed(() => new Intl.NumberFormat(this.info().locale));

  constructor() {
    this.document.documentElement.lang = this.language();
  }

  setLanguage(language: Language): void {
    this.current.set(language);
    this.document.documentElement.lang = language;
    try {
      this.document.defaultView?.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // Хранилище запрещено или переполнено: язык действует до перезагрузки страницы
    }
  }

  /** Читает сигнал языка, поэтому в шаблоне и в computed() текст меняется сам. */
  t(key: PluralKey, params: MessageParams & { readonly count: number }): string;
  t(key: TextKey, params?: MessageParams): string;
  t(key: PluralKey | TextKey, params: MessageParams = {}): string {
    const message = this.info().messages[key];
    if (message === undefined) {
      return key;
    }
    const text =
      typeof message === 'string'
        ? message
        : (message[this.pluralRules().select(Number(params['count']))] ?? message.other);

    return text.replace(/\{(\w+)\}/g, (placeholder: string, name: string) => {
      const value = Object.hasOwn(params, name) ? params[name] : placeholder;
      return typeof value === 'number' ? this.numbers().format(value) : value;
    });
  }

  private restore(): Language {
    try {
      const saved = this.document.defaultView?.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      return isLanguage(saved) ? saved : DEFAULT_LANGUAGE;
    } catch {
      return DEFAULT_LANGUAGE;
    }
  }
}
