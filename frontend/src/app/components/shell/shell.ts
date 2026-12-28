import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { I18n } from '../../i18n/i18n';
import { LanguageSwitcher } from '../../i18n/language-switcher';
import { LocaleFormat } from '../../i18n/locale-format';
import { Auth } from '../../services/auth';
import { BuildingsStore } from '../../services/buildings-store';
import { API } from '../../services/climate-api';
import { listenWhileVisible } from '../../utils/live-updates';
import { pollWhileVisible } from '../../utils/polling';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-shell',
  imports: [Icon, LanguageSwitcher, RouterLink, RouterOutlet],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly format = inject(LocaleFormat);
  protected readonly i18n = inject(I18n);
  protected readonly store = inject(BuildingsStore);
  protected readonly user = this.auth.user;
  protected readonly logoutFailed = signal(false);

  constructor() {
    const live = listenWhileVisible(`${API}/events`, () => void this.store.refresh());
    pollWhileVisible(() => this.store.tick(live()));
  }

  protected refreshedAgo(refreshedAt: number): string {
    return this.format.ago(new Date(refreshedAt).toISOString(), this.store.now());
  }

  protected async logout(): Promise<void> {
    this.logoutFailed.set(false);
    try {
      await this.auth.logout();
    } catch {
      this.logoutFailed.set(true);
      return;
    }
    this.store.clear();
    await this.router.navigate(['/login']);
  }
}
