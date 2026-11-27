// Pointy-top hex geometry in unit size (centre to corner = 1).
// Map rows are written in "odd-r" offset coordinates: odd rows sit half a hex to the right.

export const SQRT3 = Math.sqrt(3);

export const offsetToAxial = (col, row) => ({ q: col - (row - (row & 1)) / 2, r: row });

export const hexCenter = (q, r) => ({ x: SQRT3 * (q + r / 2), y: 1.5 * r });

/** Corners clockwise on screen, starting from the upper-right one. */
export function hexCorners(q, r) {
  const c = hexCenter(q, r);
  const out = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 30);
    out.push({ x: c.x + Math.cos(a), y: c.y + Math.sin(a) });
  }
  return out;
}

/** Side names in the same order as the edges between consecutive corners. */
export const SIDES = ['E', 'SE', 'SW', 'W', 'NW', 'NE'];

/** Axial step to the neighbour across each side. */
export const DIRS = { E: [1, 0], SE: [0, 1], SW: [-1, 1], W: [-1, 0], NW: [0, -1], NE: [1, -1] };
