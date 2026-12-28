import { HttpErrorResponse } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { CurrentUser } from '../models/climate';
import { ClimateApi } from './climate-api';

export type SessionCheck = 'active' | 'none' | 'unknown';

@Service()
export class Auth {
  private readonly api = inject(ClimateApi);
  private readonly currentUser = signal<CurrentUser | null>(null);
  readonly user = this.currentUser.asReadonly();

  /** 'unknown': сервер не ответил, и это не повод считать, что пользователь вышел. */
  async check(): Promise<SessionCheck> {
    if (this.currentUser()) {
      return 'active';
    }
    try {
      this.currentUser.set(await this.api.me());
      return 'active';
    } catch (error) {
      return error instanceof HttpErrorResponse && error.status === 401 ? 'none' : 'unknown';
    }
  }

  async login(username: string, password: string): Promise<void> {
    this.currentUser.set(await this.api.login(username, password));
  }

  async logout(): Promise<void> {
    await this.api.logout();
    this.currentUser.set(null);
  }

  forget(): void {
    this.currentUser.set(null);
  }
}
