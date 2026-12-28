import { Alert, Violation } from '../models/climate';

/** Тревога пишется на каждое измерение, поэтому долгая тишина значит, что нарушение прерывалось. */
export const EPISODE_GAP_MINUTES = 60;

export interface AlertEpisode {
  /** id самой старой тревоги: он не меняется, когда эпизод продолжается. */
  readonly id: number;
  readonly zoneId: number;
  readonly zoneName: string;
  readonly violations: readonly Violation[];
  readonly from: number;
  readonly to: number;
  readonly count: number;
  readonly temperature: number | null;
  readonly humidity: number | null;
}

function parametersKey(alert: Alert): string {
  return [...new Set(alert.violations.map((violation) => violation.parameter))].sort().join();
}

/** alerts: от новых к старым. Зоны считаются отдельно, чтобы две тревоги одновременно не дробили друг друга. */
export function groupAlerts(alerts: readonly Alert[]): AlertEpisode[] {
  const episodes: AlertEpisode[] = [];
  const current = new Map<number, { index: number; key: string }>();

  for (const alert of alerts) {
    const time = Date.parse(alert.createdAt);
    const key = parametersKey(alert);
    const open = current.get(alert.zoneId);
    const episode = open?.key === key ? episodes[open.index] : undefined;

    if (open && episode && episode.from - time <= EPISODE_GAP_MINUTES * 60_000) {
      episodes[open.index] = { ...episode, id: alert.id, from: time, count: episode.count + 1 };
    } else {
      current.set(alert.zoneId, { index: episodes.length, key });
      episodes.push({
        id: alert.id,
        zoneId: alert.zoneId,
        zoneName: alert.zoneName,
        violations: alert.violations,
        from: time,
        to: time,
        count: 1,
        temperature: alert.temperature,
        humidity: alert.humidity,
      });
    }
  }
  return episodes;
}
