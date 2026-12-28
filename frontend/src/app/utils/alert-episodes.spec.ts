import { Alert, Parameter } from '../models/climate';
import { groupAlerts } from './alert-episodes';

const START = Date.parse('2026-01-10T12:00:00Z');
let nextId = 1000;

const alert = (
  minutesAgo: number,
  zoneId = 1,
  parameters: Parameter[] = ['TEMPERATURE'],
): Alert => ({
  id: nextId--,
  createdAt: new Date(START - minutesAgo * 60_000).toISOString(),
  devEUI: 'A1',
  zoneId,
  zoneName: `Зона ${zoneId}`,
  temperature: 30 - minutesAgo / 10,
  humidity: 60,
  violations: parameters.map((parameter) => ({ parameter, level: 'WARNING' })),
});

describe('groupAlerts', () => {
  it('зливає послідовні однакові тривоги, значення бере з останньої', () => {
    const alerts = [alert(0), alert(10), alert(20)];
    const [episode, ...rest] = groupAlerts(alerts);
    expect(rest).toEqual([]);
    expect(episode).toMatchObject({
      count: 3,
      from: START - 20 * 60_000,
      to: START,
      temperature: 30,
    });
    expect(episode.id).toBe(alerts[2].id);
  });

  it('розділяє за набором параметрів, порядок у наборі неважливий', () => {
    const episodes = groupAlerts([
      alert(0, 1, ['HUMIDITY', 'TEMPERATURE']),
      alert(5, 1, ['TEMPERATURE', 'HUMIDITY']),
      alert(10),
      alert(15, 1, ['HUMIDITY', 'TEMPERATURE']),
    ]);
    expect(episodes.map((episode) => episode.count)).toEqual([2, 1, 1]);
  });

  it('одночасні тривоги двох зон не дроблять одна одну', () => {
    const episodes = groupAlerts([alert(0, 1), alert(1, 2), alert(10, 1), alert(11, 2)]);
    expect(episodes.map((episode) => [episode.zoneId, episode.count])).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it('довга перерва починає новий епізод', () => {
    expect(groupAlerts([alert(0), alert(61), alert(121)]).map((episode) => episode.count)).toEqual([
      1, 2,
    ]);
  });
});
