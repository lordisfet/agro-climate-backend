import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { FactoryDto, BuildingDto, ZoneDto, MeasurementDto, ZoneData } from '../models/climate.models';

@Injectable({
  providedIn: 'root',
})
export class ClimateApiService {
  private readonly http = inject(HttpClient);
  
  private readonly baseUrl = '/api/v1';
  private readonly directBackendUrl = 'http://localhost:8080/api/v1';

  readonly buildings = signal<BuildingDto[]>([]);
  readonly isLoading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  getFactories(): Observable<FactoryDto[]> {
    return this.http.get<FactoryDto[]>(`${this.baseUrl}/locations/factories`).pipe(
      catchError(() => this.http.get<FactoryDto[]>(`${this.directBackendUrl}/locations/factories`)),
      catchError((err) => {
        console.error('Error fetching factories:', err);
        return of([]);
      })
    );
  }

  getBuildings(factoryId: number): Observable<BuildingDto[]> {
    return this.http.get<BuildingDto[]>(`${this.baseUrl}/locations/factories/${factoryId}/buildings`).pipe(
      catchError(() => this.http.get<BuildingDto[]>(`${this.directBackendUrl}/locations/factories/${factoryId}/buildings`)),
      catchError((err) => {
        console.error('Error fetching buildings:', err);
        return of([]);
      })
    );
  }

  getZones(buildingId: number): Observable<ZoneDto[]> {
    return this.http.get<ZoneDto[]>(`${this.baseUrl}/locations/buildings/${buildingId}/zones`).pipe(
      catchError(() => this.http.get<ZoneDto[]>(`${this.directBackendUrl}/locations/buildings/${buildingId}/zones`)),
      catchError((err) => {
        console.error('Error fetching zones:', err);
        return of([]);
      })
    );
  }

  getMeasurementsByBuildingId(
    buildingId: number,
    startDate?: string,
    endDate?: string
  ): Observable<MeasurementDto[]> {
    let url = `${this.baseUrl}/measurements/building/${buildingId}`;
    const params: string[] = [];
    if (startDate) params.push(`startDate=${encodeURIComponent(startDate)}`);
    if (endDate) params.push(`endDate=${encodeURIComponent(endDate)}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    return this.http.get<any[]>(url).pipe(
      catchError(() => {
        let directUrl = `${this.directBackendUrl}/measurements/building/${buildingId}`;
        if (params.length > 0) directUrl += `?${params.join('&')}`;
        return this.http.get<any[]>(directUrl);
      }),
      map((items) =>
        (items || []).map((m) => ({
          devEUI: m.devEUI || '',
          zoneId: m.zoneId,
          temperature: m.temperature != null ? Number(m.temperature.toFixed(1)) : null,
          humidity: m.humidity != null ? Number(m.humidity.toFixed(1)) : null,
          co2: m.co2 != null ? m.co2 : (m.co2Level ?? null),
          battery: m.battery != null ? m.battery : (m.batteryLevel ?? null),
          gatewayTime: m.gatewayTime || m.timestamp,
        }))
      ),
      catchError((err) => {
        console.error(`Error fetching measurements for building ${buildingId}:`, err);
        return of([]);
      })
    );
  }

  loadBuildingsForFactory(factoryId: number): Observable<BuildingDto[]> {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    return this.getBuildings(factoryId).pipe(
      switchMap((buildings) => {
        if (buildings.length === 0) {
          this.buildings.set([]);
          this.isLoading.set(false);
          return of([]);
        }

        const endDate = new Date().toISOString();
        const startDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(); // last 24h

        const requests = buildings.map((building) => {
          return forkJoin({
            zones: this.getZones(building.id),
            measurements: this.getMeasurementsByBuildingId(building.id, startDate, endDate)
          }).pipe(
            map(({ zones, measurements }) => {
              const zoneDataList: ZoneData[] = zones.map(zone => {
                const zoneMeasurements = measurements.filter(m => m.zoneId === zone.id);
                const latest = zoneMeasurements.length > 0 ? zoneMeasurements[zoneMeasurements.length - 1] : null;

                let formattedTime = '--:--';
                let statusCat: 'critical' | 'warning' | 'normal' = 'normal';

                if (latest) {
                  if (latest.gatewayTime) {
                    const date = new Date(latest.gatewayTime);
                    if (!isNaN(date.getTime())) {
                      formattedTime = date.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
                    }
                  }
                  
                  const temp = latest.temperature;
                  const hum = latest.humidity;
                  if (temp != null && (temp < 15 || temp > 28)) statusCat = 'critical';
                  else if (hum != null && (hum < 40 || hum > 75)) statusCat = 'critical';
                  else if (temp != null && (temp < 18 || temp > 24)) statusCat = 'warning';
                  else if (hum != null && (hum < 50 || hum > 65)) statusCat = 'warning';
                }

                return {
                  id: zone.id,
                  name: zone.name,
                  temperature: latest?.temperature ?? null,
                  humidity: latest?.humidity ?? null,
                  formattedTime,
                  statusCategory: statusCat
                };
              });

              let overallStatus: 'critical' | 'warning' | 'normal' = 'normal';
              if (zoneDataList.some(z => z.statusCategory === 'critical')) overallStatus = 'critical';
              else if (zoneDataList.some(z => z.statusCategory === 'warning')) overallStatus = 'warning';

              return {
                ...building,
                zones: zoneDataList,
                measurements,
                overallStatus
              };
            })
          );
        });

        return forkJoin(requests);
      }),
      tap((buildingDtos) => {
        this.buildings.set(buildingDtos);
        this.isLoading.set(false);
      }),
      catchError((err) => {
        console.error('Failed to load buildings with measurements:', err);
        this.isLoading.set(false);
        this.errorMessage.set('Неможливо завантажити дані.');
        return of([]);
      })
    );
  }
}
