import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { NodeDto, MeasurementDto } from '../models/climate.models';

@Injectable({
  providedIn: 'root',
})
export class ClimateApiService {
  private readonly http = inject(HttpClient);
  
  // Base URLs (supports both reverse proxy /api and direct http://localhost:8080/api)
  private readonly baseUrl = '/api/v1';
  private readonly directBackendUrl = 'http://localhost:8080/api/v1';

  readonly nodes = signal<NodeDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  /**
   * Fetches all nodes directly from GET /api/v1/nodes in the backend database
   */
  getNodes(): Observable<NodeDto[]> {
    return this.http.get<any[]>(`${this.baseUrl}/nodes`).pipe(
      catchError(() => this.http.get<any[]>(`${this.directBackendUrl}/nodes`)),
      map((items) =>
        (items || []).map((node) => ({
          devEUI: node.devEUI,
          status: node.status,
          locationName: node.locationName || node.devEUI,
          lastUpdate: node.lastUpdate,
        }))
      ),
      catchError((err) => {
        console.error('Error fetching nodes from backend:', err);
        this.errorMessage.set('Не вдалося з’єднатися з сервером бази даних.');
        return of([]);
      })
    );
  }

  /**
   * Fetches measurements for a node directly from GET /api/v1/measurements/node/{devEUI}
   */
  getMeasurementsByDevEUI(
    devEUI: string,
    startDate?: string,
    endDate?: string
  ): Observable<MeasurementDto[]> {
    let url = `${this.baseUrl}/measurements/node/${devEUI}`;
    const params: string[] = [];
    if (startDate) params.push(`startDate=${encodeURIComponent(startDate)}`);
    if (endDate) params.push(`endDate=${encodeURIComponent(endDate)}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    return this.http.get<any[]>(url).pipe(
      catchError(() => {
        let directUrl = `${this.directBackendUrl}/measurements/node/${devEUI}`;
        if (params.length > 0) directUrl += `?${params.join('&')}`;
        return this.http.get<any[]>(directUrl);
      }),
      map((items) =>
        (items || []).map((m) => ({
          devEUI: m.devEUI || devEUI,
          temperature: m.temperature != null ? Number(m.temperature.toFixed(1)) : null,
          humidity: m.humidity != null ? Number(m.humidity.toFixed(1)) : null,
          co2: m.co2 != null ? m.co2 : (m.co2Level ?? null),
          battery: m.battery != null ? m.battery : (m.batteryLevel ?? null),
          gatewayTime: m.gatewayTime || m.timestamp,
        }))
      ),
      catchError((err) => {
        console.error(`Error fetching measurements for ${devEUI}:`, err);
        return of([]);
      })
    );
  }

  /**
   * Loads all nodes from DB and automatically enriches each with its latest DB measurement
   */
  loadNodesWithMeasurements(): Observable<NodeDto[]> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    return this.getNodes().pipe(
      switchMap((nodesList) => {
        if (!nodesList || nodesList.length === 0) {
          this.nodes.set([]);
          this.isLoading.set(false);
          return of([]);
        }

        const requests = nodesList.map((node) =>
          this.getMeasurementsByDevEUI(node.devEUI).pipe(
            map((measurements) => {
              if (!measurements || measurements.length === 0) {
                return {
                  ...node,
                  temperature: null,
                  humidity: null,
                  co2: null,
                  battery: null,
                  gatewayTime: null,
                  formattedTime: '--:--',
                  statusCategory: 'normal' as const,
                };
              }

              const latest = measurements[measurements.length - 1];
              let formattedTime = '--:--';
              if (latest.gatewayTime) {
                const date = new Date(latest.gatewayTime);
                if (!isNaN(date.getTime())) {
                  formattedTime = date.toLocaleTimeString('uk-UA', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                }
              }

              // Determine status strictly from real DB measurement thresholds
              const temp = latest.temperature;
              const hum = latest.humidity;
              let statusCat: 'critical' | 'warning' | 'normal' = 'normal';

              if (temp != null && (temp < 15 || temp > 28)) {
                statusCat = 'critical';
              } else if (hum != null && (hum < 40 || hum > 75)) {
                statusCat = 'critical';
              } else if (temp != null && (temp < 18 || temp > 24)) {
                statusCat = 'warning';
              } else if (hum != null && (hum < 50 || hum > 65)) {
                statusCat = 'warning';
              }

              return {
                ...node,
                temperature: latest.temperature,
                humidity: latest.humidity,
                co2: latest.co2,
                battery: latest.battery,
                gatewayTime: latest.gatewayTime,
                formattedTime,
                statusCategory: statusCat,
              };
            })
          )
        );

        return forkJoin(requests);
      }),
      tap((enrichedNodes) => {
        this.nodes.set(enrichedNodes);
        this.isLoading.set(false);
      }),
      catchError((err) => {
        console.error('Failed to load nodes with measurements:', err);
        this.isLoading.set(false);
        this.errorMessage.set('Помилка при завантаженні даних з бази.');
        return of([]);
      })
    );
  }
}
