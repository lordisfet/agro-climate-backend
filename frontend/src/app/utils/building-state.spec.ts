import { Building, Rule, Zone } from '../models/climate';
import { describeBuilding, describeZone, isOffline } from './building-state';

const NOW = Date.parse('2026-01-10T12:00:00Z');
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const zone = (patch: Partial<Zone> = {}): Zone => ({
  id: 1,
  name: 'Середина',
  position: 'MIDDLE',
  temperature: 24,
  humidity: 60,
  measuredAt: minutesAgo(5),
  rules: [],
  sensors: [{ devEUI: 'A1', batteryLevel: 80, lastUpdate: minutesAgo(5) }],
  ...patch,
});
const rule = (patch: Partial<Rule> = {}): Rule => ({
  parameter: 'TEMPERATURE',
  level: 'WARNING',
  min: 18,
  max: 28,
  violated: false,
  ...patch,
});
const building = (...zones: Zone[]): Building => ({
  id: 1,
  name: 'Корпус 1',
  factoryId: 1,
  factoryName: 'Ферма',
  zones,
});

describe('isOffline', () => {
  it('рівно 60 хвилин ще на зв’язку, більше — ні, без вимірювань — ні', () => {
    expect(isOffline(minutesAgo(60), NOW)).toBe(false);
    expect(isOffline(minutesAgo(61), NOW)).toBe(true);
    expect(isOffline(null, NOW)).toBe(true);
  });
});

describe('describeZone', () => {
  it('тривога визначається лише за violated, а не за значенням', () => {
    expect(describeZone(zone({ temperature: 35, rules: [rule()] }), NOW).status).toBe('normal');
    expect(describeZone(zone({ rules: [rule({ violated: true })] }), NOW).status).toBe('alert');
  });

  it('без порогів клімату не каже «норма»', () => {
    expect(describeZone(zone(), NOW).status).toBe('unset');
    expect(describeZone(zone({ rules: [rule({ parameter: 'HUMIDITY' })] }), NOW).status).toBe(
      'normal',
    );
    expect(describeZone(zone({ measuredAt: minutesAgo(90) }), NOW).status).toBe('offline');
  });

  it('старе порушення не вважається поточним', () => {
    const view = describeZone(
      zone({ measuredAt: minutesAgo(90), rules: [rule({ violated: true })] }),
      NOW,
    );
    expect(view.status).toBe('offline');
  });

  it('на один параметр показує одне, найважливіше порушення', () => {
    const view = describeZone(
      zone({
        rules: [rule({ violated: true }), rule({ violated: true, level: 'CRITICAL', max: 32 })],
      }),
      NOW,
    );
    expect(view.violations.map((item) => item.level)).toEqual(['CRITICAL']);
  });

  it('батарея розряджена за порушеним правилом або нижче 20 %, і це не тривога зони', () => {
    const battery = rule({ parameter: 'BATTERY_LEVEL', min: 40, max: null, violated: true });
    const byRule = describeZone(zone({ rules: [battery] }), NOW);
    expect([byRule.lowBattery, byRule.status]).toEqual([true, 'unset']);

    const withLevel = (batteryLevel: number | null) =>
      describeZone(zone({ sensors: [{ devEUI: 'A1', batteryLevel, lastUpdate: null }] }), NOW)
        .lowBattery;
    expect([withLevel(19.9), withLevel(20), withLevel(null)]).toEqual([true, false, false]);
  });
});

describe('describeBuilding', () => {
  it('середнє рахує лише за зонами на зв’язку', () => {
    const view = describeBuilding(
      building(
        zone({ id: 1, temperature: 20, humidity: 50 }),
        zone({ id: 2, temperature: 24, humidity: null }),
        zone({ id: 3, temperature: 90, humidity: 90, measuredAt: minutesAgo(600) }),
      ),
      NOW,
    );
    expect([view.temperature, view.humidity, view.status]).toEqual([22, 50, 'offline']);
    expect(view.measuredAt).toBe(minutesAgo(5));
  });

  it('тривога важливіша за втрату зв’язку, але видно обидві проблеми', () => {
    const view = describeBuilding(
      building(
        zone({ id: 1, measuredAt: null }),
        zone({ id: 2, rules: [rule({ violated: true })] }),
      ),
      NOW,
    );
    expect(view.status).toBe('alert');
    expect(view.problems.map((problem) => [problem.zone.id, problem.status])).toEqual([
      [2, 'alert'],
      [1, 'offline'],
    ]);
  });

  it('норма лише тоді, коли пороги є в усіх зонах', () => {
    const fine = zone({ id: 1, rules: [rule()] });
    const status = (...zones: Zone[]) => describeBuilding(building(...zones), NOW).status;
    expect(status(fine, zone({ id: 2, rules: [rule()] }))).toBe('normal');
    expect(status(fine, zone({ id: 2 }))).toBe('unset');
    expect(status(fine, zone({ id: 2 }), zone({ id: 3, measuredAt: null }))).toBe('offline');
    expect(status(zone({ id: 2 }), zone({ id: 3, rules: [rule({ violated: true })] }))).toBe(
      'alert',
    );
    expect(describeBuilding(building(fine, zone({ id: 2 })), NOW).unsetZones.length).toBe(1);
  });

  it('без зон не показує ні норму, ні тривогу', () => {
    const view = describeBuilding(building(), NOW);
    expect([view.status, view.temperature, view.measuredAt]).toEqual(['empty', null, null]);
  });
});
