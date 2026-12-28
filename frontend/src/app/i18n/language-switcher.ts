import { Component, inject } from '@angular/core';
import { I18n } from './i18n';
import { Language, LANGUAGES } from './messages';

@Component({
  selector: 'app-language-switcher',
  host: { role: 'group', '[attr.aria-label]': "i18n.t('language.label')" },
  template: `
    @for (item of languages; track item.id) {
      <button
        type="button"
        [attr.lang]="item.id"
        [attr.aria-label]="item.name"
        [attr.aria-pressed]="i18n.language() === item.id"
        (click)="i18n.setLanguage(item.id)"
      >
        {{ item.shortName }}
      </button>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 4px;
    }
    button {
      min-width: 44px;
      min-height: 44px;
      padding: 0 8px;
      border: 2px solid transparent;
      border-radius: 10px;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    button:hover {
      background: color-mix(in srgb, currentColor 8%, transparent);
    }
    button[aria-pressed='true'] {
      border-color: currentColor;
      font-weight: 700;
    }
    button:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 2px;
    }
  `,
})
export class LanguageSwitcher {
  protected readonly i18n = inject(I18n);
  protected readonly languages = (Object.keys(LANGUAGES) as Language[]).map((id) => ({
    id,
    name: LANGUAGES[id].name,
    shortName: LANGUAGES[id].shortName,
  }));
}
