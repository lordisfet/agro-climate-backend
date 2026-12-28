import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { firstValueFrom, Observable, timeout } from 'rxjs';
import { Alert, Building, CurrentUser, Measurement } from '../models/climate';
import { TimeRange } from '../utils/history';

export const API = '/api/v1';
const REQUEST_TIMEOUT_MS = 20_000;

@Service()
export class ClimateApi {
  private readonly http = inject(HttpClient);

  login(username: string, password: string): Promise<CurrentUser> {
    return this.once(this.http.post<CurrentUser>(`${API}/auth/login`, { username, password }));
  }

  logout(): Promise<void> {
    return this.once(this.http.post<void>(`${API}/auth/logout`, null));
  }

  me(): Promise<CurrentUser> {
    return this.once(this.http.get<CurrentUser>(`${API}/auth/me`));
  }

  buildings(): Promise<Building[]> {
    return this.once(this.http.get<Building[]>(`${API}/buildings`));
  }

  alerts(buildingId: number, limit: number): Promise<Alert[]> {
    return this.once(
      this.http.get<Alert[]>(`${API}/buildings/${buildingId}/alerts`, { params: { limit } }),
    );
  }

  measurements(buildingId: number, range: TimeRange): Promise<Measurement[]> {
    return this.once(
      this.http.get<Measurement[]>(`${API}/measurements/building/${buildingId}`, {
        params: {
          startDate: new Date(range.from).toISOString(),
          endDate: new Date(range.to).toISOString(),
        },
      }),
    );
  }

  private once<T>(request: Observable<T>): Promise<T> {
    return firstValueFrom(request.pipe(timeout(REQUEST_TIMEOUT_MS)));
  }
}
