import { Zone, ZonePosition } from '../models/climate';

const POSITION_CENTER: Record<ZonePosition, number> = { START: 1 / 6, MIDDLE: 1 / 2, END: 5 / 6 };
const MAX_WIDTH = 1 / 3;

export interface ZoneSpan {
  /** Центр и ширина зоны в долях длины корпуса: 0 у входа, 1 у дальнего торца. */
  readonly center: number;
  readonly width: number;
}

export function layoutZones(
  zones: readonly Pick<Zone, 'id' | 'position'>[],
): Map<number, ZoneSpan> {
  const centers = new Map<number, number>();

  if (zones.every((zone) => zone.position === null)) {
    zones.forEach((zone, index) => centers.set(zone.id, (index + 0.5) / zones.length));
  } else {
    for (const position of ['START', 'MIDDLE', 'END'] as const) {
      const group = zones.filter((zone) => zone.position === position);
      group.forEach((zone, index) =>
        centers.set(
          zone.id,
          POSITION_CENTER[position] + ((index + 0.5) / group.length - 0.5) * MAX_WIDTH,
        ),
      );
    }
    for (const zone of zones.filter((item) => item.position === null)) {
      centers.set(zone.id, middleOfLargestGap([...centers.values()]));
    }
  }

  const sorted = [...centers.values()].sort((a, b) => a - b);
  const nearest = sorted
    .slice(1)
    .reduce((min, value, index) => Math.min(min, value - sorted[index]), MAX_WIDTH);
  return new Map([...centers].map(([id, center]) => [id, { center, width: nearest }]));
}

function middleOfLargestGap(taken: number[]): number {
  const edges = [0, ...taken.sort((a, b) => a - b), 1];
  let best = 0;
  for (let i = 1; i < edges.length - 1; i++) {
    if (edges[i + 1] - edges[i] > edges[best + 1] - edges[best]) {
      best = i;
    }
  }
  return (edges[best] + edges[best + 1]) / 2;
}
