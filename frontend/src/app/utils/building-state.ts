import { Building, Level, Parameter, Rule, Zone } from '../models/climate';

export const OFFLINE_AFTER_MINUTES = 60;
export const LOW_BATTERY_PERCENT = 20;

/** unset: данные есть, но порогов нет, поэтому сказать «норма» нельзя. */
export type ZoneStatus = 'normal' | 'alert' | 'offline' | 'unset';
export type BuildingStatus = ZoneStatus | 'empty';

export interface ZoneView {
  readonly zone: Zone;
  readonly status: ZoneStatus;
  /** Нарушенные сейчас правила климата, не больше одного (самого важного) на параметр. */
  readonly violations: readonly Rule[];
  readonly lowBattery: boolean;
  readonly batteryLevel: number | null;
}

export interface Problem {
  readonly zone: Zone;
  readonly status: 'alert' | 'offline';
  /** Нарушенный порог; null: зона не на связи. */
  readonly rule: Rule | null;
  /** Были ли нарушения в последних полученных данных. */
  readonly violated: boolean;
}

export interface BuildingView {
  readonly building: Building;
  readonly status: BuildingStatus;
  readonly zones: readonly ZoneView[];
  readonly temperature: number | null;
  readonly humidity: number | null;
  readonly measuredAt: string | null;
  readonly problems: readonly Problem[];
  readonly lowBatteryZones: readonly ZoneView[];
  /** Зоны на связи, для которых не задано ни одного порога климата. */
  readonly unsetZones: readonly ZoneView[];
}

const LEVEL_ORDER: Record<Level, number> = { INFO: 0, WARNING: 1, CRITICAL: 2 };

export function isOffline(measuredAt: string | null, now: number): boolean {
  return measuredAt === null || now - Date.parse(measuredAt) > OFFLINE_AFTER_MINUTES * 60_000;
}

export function average(values: readonly (number | null)[]): number | null {
  const present = values.filter((value) => value !== null);
  return present.length ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
}

function worstPerParameter(rules: readonly Rule[]): Rule[] {
  const worst = new Map<Parameter, Rule>();
  for (const rule of rules) {
    const known = worst.get(rule.parameter);
    if (!known || LEVEL_ORDER[rule.level] > LEVEL_ORDER[known.level]) {
      worst.set(rule.parameter, rule);
    }
  }
  return [...worst.values()];
}

function zoneStatus(zone: Zone, violated: boolean, now: number): ZoneStatus {
  // Старое нарушение не выдаём за текущее: без связи неизвестно, что в зоне сейчас
  if (isOffline(zone.measuredAt, now)) {
    return 'offline';
  }
  if (violated) {
    return 'alert';
  }
  return zone.rules.some((rule) => rule.parameter !== 'BATTERY_LEVEL') ? 'normal' : 'unset';
}

export function describeZone(zone: Zone, now: number): ZoneView {
  const violated = zone.rules.filter((rule) => rule.violated);
  const violations = worstPerParameter(
    violated.filter((rule) => rule.parameter !== 'BATTERY_LEVEL'),
  );
  const levels = zone.sensors
    .map((sensor) => sensor.batteryLevel)
    .filter((level) => level !== null);
  const batteryLevel = levels.length ? Math.min(...levels) : null;

  return {
    zone,
    status: zoneStatus(zone, violations.length > 0, now),
    violations,
    batteryLevel,
    lowBattery:
      violated.some((rule) => rule.parameter === 'BATTERY_LEVEL') ||
      (batteryLevel !== null && batteryLevel < LOW_BATTERY_PERCENT),
  };
}

function latest(times: readonly (string | null)[]): string | null {
  return times.reduce<string | null>(
    (max, time) =>
      time !== null && (max === null || Date.parse(time) > Date.parse(max)) ? time : max,
    null,
  );
}

function buildingStatus(zones: readonly ZoneView[]): BuildingStatus {
  if (!zones.length) {
    return 'empty';
  }
  const worst = (['alert', 'offline', 'unset'] as const).find((status) =>
    zones.some((view) => view.status === status),
  );
  return worst ?? 'normal';
}

export function describeBuilding(building: Building, now: number): BuildingView {
  const zones = building.zones.map((zone) => describeZone(zone, now));
  const online = zones.filter((view) => view.status !== 'offline');
  const alerts = zones.filter((view) => view.status === 'alert');
  const offline = zones.filter((view) => view.status === 'offline');

  const problems: Problem[] = [
    ...alerts.flatMap((view) =>
      view.violations.map((rule) => ({
        zone: view.zone,
        status: 'alert' as const,
        rule,
        violated: true,
      })),
    ),
    ...offline.map((view) => ({
      zone: view.zone,
      status: 'offline' as const,
      rule: null,
      violated: view.violations.length > 0,
    })),
  ];

  return {
    building,
    zones,
    status: buildingStatus(zones),
    // Устаревшие показания в среднее не входят, иначе они исказят картину
    temperature: average(online.map((view) => view.zone.temperature)),
    humidity: average(online.map((view) => view.zone.humidity)),
    measuredAt: latest(zones.map((view) => view.zone.measuredAt)),
    problems,
    lowBatteryZones: zones.filter((view) => view.lowBattery),
    unsetZones: zones.filter((view) => view.status === 'unset'),
  };
}
