import { columnsFor } from './card-grid';

const rows = (count: number, maxColumns: number) => {
  const columns = columnsFor(count, maxColumns);
  return Array.from({ length: Math.ceil(count / columns) }, (_, row) =>
    Math.min(columns, count - row * columns),
  );
};

describe('columnsFor', () => {
  it('широкий екран: ряди рівні або останній коротший, але не самотній', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9].map((count) => rows(count, 4))).toEqual([
      [1],
      [2],
      [3],
      [2, 2],
      [3, 2],
      [3, 3],
      [4, 3],
      [3, 3, 2],
      [3, 3, 3],
    ]);
  });

  it('не перевищує кількість, що поміщається', () => {
    expect([3, 5, 8].map((count) => columnsFor(count, 2))).toEqual([2, 2, 2]);
    expect(columnsFor(8, 1)).toBe(1);
  });
});
