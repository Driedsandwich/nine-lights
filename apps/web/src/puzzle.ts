export const TILES = ["A1", "A2", "A3", "B1", "B2", "B3", "C1", "C2", "C3"] as const;
export type Tile = typeof TILES[number];
export const MOVE_LIMIT = 3;

export function isTile(value: string): value is Tile {
  return TILES.some((tile) => tile === value);
}

export function toggle(board: number, tile: Tile): number {
  const origin = TILES.indexOf(tile);
  return TILES.reduce((mask, _, index) => {
    const rowDistance = Math.abs(Math.floor(index / 3) - Math.floor(origin / 3));
    const columnDistance = Math.abs(index % 3 - origin % 3);
    return rowDistance + columnDistance <= 1 ? mask ^ (1 << index) : mask;
  }, board);
}

const INITIAL_BOARD = (["A1", "B3", "C1", "C3"] as const).reduce(
  (board, tile) => board | (1 << TILES.indexOf(tile)),
  0,
);

export function boardFrom(tiles: Tile[]): number {
  return tiles.reduce(toggle, INITIAL_BOARD);
}
