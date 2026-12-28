import { Measurement } from '../models/climate';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type PeriodId = 'day' | 'week' | 'month' | 'year' | 'custom';
export type Resolution = 'raw' | 'hour' | 'day';
export type HistoryField = 'temperature' | 'humidity';
export type HistoryPoint = [time: number, value: number | null];

export interface TimeRange {
  readonly from: number;
  readonly to: number;
}

export interface HistorySummary {
  readonly min: number;
  readonly average: number;
  readonly max: number;
}

export const PERIODS: readonly { id: Exclude<PeriodId, 'custom'>; days: number }[] = [
  { id: 'day', days: 1 },
  { id: 'week', days: 7 },
  { id: 'month', days: 30 },
  { id: 'year', days: 365 },
];

/** Как часто имеет смысл перечитывать график: средние за день не меняются каждые полминуты. */
export const RELOAD_AFTER: Record<PeriodId, number> = {
  day: 0,
  week: 5 * 60_000,
  month: HOUR,
  year: HOUR,
  custom: Infinity,
};

/** Те же границы, по которым усредняет сервер (MeasurementService). */
export function resolutionOf(range: TimeRange): Resolution {
  const days = Math.floor((range.to - range.from) / DAY);
  return days > 32 ? 'day' : days > 2 ? 'hour' : 'raw';
}

const GAP: Record<Resolution, number> = { raw: HOUR, hour: 2 * HOUR, day: 2 * DAY };

/** Точки зоны; там, где данных не было, линия рвётся, а не соединяет края прямой. */
export function toPoints(
  measurements: readonly Measurement[],
  zoneId: number,
  field: HistoryField,
  resolution: Resolution,
): HistoryPoint[] {
  const points: HistoryPoint[] = [];
  let previous: number | null = null;
  for (const measurement of measurements) {
    const value = measurement[field];
    if (measurement.zoneId !== zoneId || value === null) {
      continue;
    }
    const time = Date.parse(measurement.gatewayTime);
    if (previous !== null && time - previous > GAP[resolution]) {
      points.push([previous + 1, null]);
    }
    points.push([time, value]);
    previous = time;
  }
  return points;
}

export function summarize(points: readonly HistoryPoint[]): HistorySummary | null {
  const values = points.map((point) => point[1]).filter((value) => value !== null);
  if (!values.length) {
    return null;
  }
  return {
    min: values.reduce((a, b) => Math.min(a, b)),
    average: values.reduce((a, b) => a + b, 0) / values.length,
    max: values.reduce((a, b) => Math.max(a, b)),
  };
}

/** Даты из <input type="date">, по местному времени, оба дня включительно. */
export function customRange(from: string, to: string, now: number): TimeRange | null {
  const start = Date.parse(`${from}T00:00:00`);
  const end = Date.parse(`${to}T23:59:59.999`);
  return start <= end && start <= now ? { from: start, to: Math.min(end, now) } : null;
}
