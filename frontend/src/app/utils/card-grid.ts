/**
 * Сколько карточек ставить в ряд, чтобы ряды были ровными: 4 → 2×2, 5 → 3+2, 7 → 4+3.
 * maxColumns: сколько карточек помещается по ширине.
 */
export function columnsFor(count: number, maxColumns: number): number {
  if (count <= 1 || maxColumns <= 1) {
    return 1;
  }
  if (count <= 3) {
    return Math.min(count, maxColumns);
  }
  const ideal = Math.ceil(Math.sqrt(count));
  const fits = (columns: number) => columns <= maxColumns && count % columns !== 1;
  // Одинокая карточка в последнем ряду хуже, чем ряд на одну карточку длиннее или короче
  return [ideal, ideal + 1, ideal - 1].find(fits) ?? Math.min(ideal, maxColumns);
}
