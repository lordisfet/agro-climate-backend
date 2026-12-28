import { computed, effect, inject, Service, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { I18n } from './i18n';
import { isTextKey } from './messages';

export const APP_NAME = 'Ptah-Monitoring';

/** В маршруте title хранит ключ перевода; текст без перевода показывается как есть. */
@Service()
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18n);
  private readonly route = signal<{ path: string; title: string } | null>(null);
  private readonly text = computed(() => {
    const title = this.route()?.title;
    if (title === undefined) {
      return null;
    }
    return `${isTextKey(title) ? this.i18n.t(title) : title} | ${APP_NAME}`;
  });
  private shown: string | null = null;

  constructor() {
    super();
    effect(() => {
      const text = this.text();
      // Страница могла поставить свой заголовок, например имя корпуса: его не трогаем
      if (this.title.getTitle() === this.shown) {
        this.show(text);
      }
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot);
    const path = snapshot.url.split(/[?#]/)[0];
    const previous = this.route();
    // Выбор зоны меняет только ?zone=, страница остаётся той же вместе со своим заголовком
    if (title === undefined || (previous?.path === path && previous.title === title)) {
      return;
    }
    this.route.set({ path, title });
    this.show(this.text());
  }

  private show(text: string | null): void {
    if (text !== null) {
      this.title.setTitle(text);
      this.shown = text;
    }
  }
}
