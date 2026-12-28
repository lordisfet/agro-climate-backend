import { Measurement } from '../models/climate';
import { customRange, resolutionOf, summarize, toPoints } from './history';
import { layoutZones } from './zone-layout';

const DAY = 86_400_000;
const at = (minutes: number, temperature: number | null, zoneId = 1): Measurement => ({
  devEUI: null,
  zoneId,
  temperature,
  humidity: null,
  gatewayTime: new Date(minutes * 60_000).toISOString(),
});

describe('history', () => {
  it('роздільність збігається з межами сервера', () => {
    const of = (days: number) => resolutionOf({ from: 0, to: days * DAY });
    expect([of(1), of(2.9), of(3), of(32.9), of(33)]).toEqual([
      'raw',
      'raw',
      'hour',
      'hour',
      'day',
    ]);
  });

  it('рве лінію там, де даних не було, і бере лише свою зону', () => {
    const points = toPoints(
      [at(0, 20), at(5, 99, 2), at(10, null), at(30, 21), at(120, 22)],
      1,
      'temperature',
      'raw',
    );
    expect(points.map((point) => point[1])).toEqual([20, 21, null, 22]);
    expect(summarize(points)).toEqual({ min: 20, average: 21, max: 22 });
    expect(summarize([])).toBeNull();
  });

  it('свій період включає обидва дні та не виходить у майбутнє', () => {
    const now = new Date('2026-01-10T12:00:00').getTime();
    expect(customRange('2026-01-08', '2026-01-08', now)).toEqual({
      from: new Date('2026-01-08T00:00:00').getTime(),
      to: new Date('2026-01-08T23:59:59.999').getTime(),
    });
    expect(customRange('2026-01-09', '2026-01-10', now)?.to).toBe(now);
    expect(customRange('2026-01-09', '2026-01-08', now)).toBeNull();
    expect(customRange('2026-01-11', '2026-01-12', now)).toBeNull();
  });
});

describe('layoutZones', () => {
  const centers = (...positions: ('START' | 'MIDDLE' | 'END' | null)[]) =>
    [...layoutZones(positions.map((position, id) => ({ id, position }))).values()].map((span) =>
      Number(span.center.toFixed(2)),
    );

  it('ставить зони за позицією, а без позиції — рівномірно', () => {
    expect(centers('START', 'MIDDLE', 'END')).toEqual([0.17, 0.5, 0.83]);
    expect(centers('MIDDLE')).toEqual([0.5]);
    expect(centers(null, null)).toEqual([0.25, 0.75]);
  });

  it('зони не накладаються', () => {
    const spans = [
      ...layoutZones([
        { id: 1, position: 'START' },
        { id: 2, position: 'START' },
        { id: 3, position: null },
      ]).values(),
    ].sort((a, b) => a.center - b.center);
    spans.slice(1).forEach((span, index) => {
      expect(span.center - span.width / 2).toBeGreaterThanOrEqual(
        spans[index].center + spans[index].width / 2 - 1e-9,
      );
    });
  });
});
