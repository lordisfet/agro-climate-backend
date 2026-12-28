import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { I18n } from './i18n';
import { LanguageSwitcher } from './language-switcher';
import { TextKey } from './messages';
import { TranslatedTitleStrategy } from './title-strategy';

@Component({
  imports: [LanguageSwitcher],
  template: `<app-language-switcher />
    <p>{{ i18n.t('status.offline') }}</p>`,
})
class Page {
  protected readonly i18n = inject(I18n);
}

describe('перемикання мови на сторінці', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'home', title: 'title.home' satisfies TextKey, component: Page },
          { path: 'building', title: 'title.building' satisfies TextKey, component: Page },
          { path: 'raw', title: 'Звіт', component: Page },
        ]),
        { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
      ],
    });
  });

  it('кнопки змінюють текст, підпис групи і заголовок без перезавантаження', async () => {
    const harness = await RouterTestingHarness.create('/home');
    const page = harness.routeNativeElement!;
    const [uk, en] = [...page.querySelectorAll('button')];
    const pressed = () => [uk, en].map((button) => button.getAttribute('aria-pressed'));
    const title = TestBed.inject(Title);

    expect(page.querySelector('p')!.textContent).toBe("Немає зв'язку");
    expect(title.getTitle()).toBe('Корпуси | Ptah-Monitoring');
    expect(pressed()).toEqual(['true', 'false']);

    en.click();
    await harness.fixture.whenStable();

    expect(page.querySelector('p')!.textContent).toBe('Offline');
    expect(page.querySelector('[role=group]')!.getAttribute('aria-label')).toBe(
      'Interface language',
    );
    expect(title.getTitle()).toBe('Houses | Ptah-Monitoring');
    expect(pressed()).toEqual(['false', 'true']);
  });

  it('заголовок, який поставила сторінка, лишається після зміни мови та ?zone=', async () => {
    const harness = await RouterTestingHarness.create('/building');
    const title = TestBed.inject(Title);
    title.setTitle('Корпус 1 | Ptah-Monitoring');

    TestBed.inject(I18n).setLanguage('en');
    await harness.fixture.whenStable();
    await harness.navigateByUrl('/building?zone=2');
    expect(title.getTitle()).toBe('Корпус 1 | Ptah-Monitoring');

    await harness.navigateByUrl('/home');
    expect(title.getTitle()).toBe('Houses | Ptah-Monitoring');
    await harness.navigateByUrl('/raw');
    expect(title.getTitle()).toBe('Звіт | Ptah-Monitoring');
  });
});
