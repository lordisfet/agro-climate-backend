import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { I18n } from '../../i18n/i18n';
import { LanguageSwitcher } from '../../i18n/language-switcher';
import { TextKey } from '../../i18n/messages';
import { Auth } from '../../services/auth';
import { Icon } from '../../components/icon/icon';

@Component({
  selector: 'app-login',
  imports: [FormField, FormRoot, Icon, LanguageSwitcher],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class LoginPage {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly i18n = inject(I18n);

  /** Из адреса: куда вернуться после входа. */
  readonly returnUrl = input<string>();

  protected readonly error = signal<TextKey | null>(null);
  protected readonly loginForm = form(
    signal({ username: '', password: '' }),
    (path) => {
      required(path.username, { message: () => this.i18n.t('login.usernameRequired') });
      required(path.password, { message: () => this.i18n.t('login.passwordRequired') });
    },
    { submission: { action: async (field) => this.signIn(field().value()) } },
  );

  private async signIn({
    username,
    password,
  }: {
    username: string;
    password: string;
  }): Promise<void> {
    this.error.set(null);
    try {
      await this.auth.login(username, password);
    } catch (error) {
      const rejected = error instanceof HttpErrorResponse && [400, 401].includes(error.status);
      this.error.set(rejected ? 'login.rejected' : 'login.serverUnavailable');
      return;
    }
    const target = this.returnUrl();
    await this.router.navigateByUrl(target?.startsWith('/') ? target : '/');
  }
}
