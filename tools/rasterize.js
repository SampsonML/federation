// Dev tool: rasterise a simplified Australian coastline onto a pointy-top hex grid.
// Used once to draft the hex masks in src/engine/maps.js, which were then tuned by hand.
// Run with:  jsc tools/rasterize.js        (macOS built-in)   or   node tools/rasterize.js
const out = typeof print === 'function' ? print : console.log;

// Coastline as [lon, lat], clockwise from Cape York. Deliberately coarse.
const MAINLAND = [
  [142.5,-10.7],[143.5,-12.5],[143.8,-14.5],[145.3,-15.0],[145.8,-16.9],[146.2,-18.5],[146.8,-19.3],
  [148.2,-20.0],[149.2,-21.1],[150.8,-22.5],[150.8,-23.4],[151.3,-23.9],[152.4,-24.8],[153.2,-25.0],
  [153.1,-27.5],[153.6,-28.6],[153.1,-30.3],[152.9,-31.4],[151.8,-32.9],[151.3,-33.9],[150.8,-35.1],
  [149.9,-37.1],[149.97,-37.5],[148.0,-37.9],[146.4,-39.1],[145.0,-38.4],[143.5,-38.85],[141.6,-38.4],
  [140.6,-38.0],[139.8,-36.8],[138.9,-35.6],[138.1,-35.6],[138.5,-34.9],[138.0,-34.2],[137.0,-35.2],
  [137.5,-34.0],[137.8,-32.5],[137.6,-33.0],[136.0,-34.5],[135.9,-34.9],[135.2,-34.5],[134.2,-32.8],
  [133.7,-32.1],[131.2,-31.5],[128.9,-31.7],[126.0,-32.3],[124.0,-33.0],[121.9,-33.9],[119.5,-34.4],
  [117.9,-35.0],[115.1,-34.4],[115.0,-33.5],[115.6,-33.3],[115.7,-32.0],[115.0,-30.0],[114.6,-28.8],
  [114.1,-27.7],[113.2,-26.1],[113.7,-24.9],[114.0,-21.8],[115.1,-21.6],[116.8,-20.7],[118.6,-20.3],
  [120.5,-19.7],[121.5,-18.8],[122.2,-18.0],[122.9,-16.4],[123.6,-17.3],[124.0,-16.3],[124.5,-15.3],
  [125.2,-14.5],[126.9,-13.75],[128.1,-15.0],[129.0,-14.9],[129.6,-14.9],[129.5,-14.2],[130.0,-13.3],
  [130.8,-12.4],[131.5,-12.2],[132.3,-11.2],[133.0,-11.7],[134.5,-12.0],[135.9,-12.0],[136.9,-12.2],
  [137.0,-12.4],[136.0,-13.5],[135.9,-14.6],[135.4,-15.0],[136.3,-15.6],[137.0,-15.9],[138.0,-16.6],
  [139.5,-17.6],[140.8,-17.5],[141.3,-16.3],[141.6,-15.0],[141.7,-13.5],[141.8,-12.6],[142.1,-11.0],
];
const TASMANIA = [
  [144.7,-40.7],[146.3,-41.1],[148.0,-40.8],[148.3,-41.9],[148.0,-43.1],[146.8,-43.6],[146.0,-43.5],
  [145.2,-42.2],[144.7,-41.1],
];

const KX = Math.cos(27 * Math.PI / 180);
const proj = ([lon, lat]) => [(lon - 113) * KX, -lat - 10];
const unproj = ([x, y]) => [x / KX + 113, -(y + 10)];
const polys = [MAINLAND.map(proj), TASMANIA.map(proj)];

function inside(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const isLand = p => polys.some(poly => inside(p, poly));

/** Fraction of a hex (centre c, size s) that is land, by sampling. */
function coverage(c, s) {
  let n = 0, hit = 0;
  const w = Math.sqrt(3) * s / 2;
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    const dx = i / 6 * w, dy = j / 6 * s;
    if (Math.abs(dy) > s - Math.abs(dx) / w * s / 2) continue; // outside the hexagon
    n++; if (isLand([c[0] + dx, c[1] + dy])) hit++;
  }
  return hit / n;
}

function grid(s, x0, y0) {
  const w = Math.sqrt(3) * s, rows = [];
  let land = 0, crisp = 0;
  for (let row = 0; y0 + 1.5 * s * row < 36 + s; row++) {
    const cells = [];
    for (let col = 0; x0 + w * (col + 0.5 * (row & 1)) < 37 + w; col++) {
      const c = [x0 + w * (col + 0.5 * (row & 1)), y0 + 1.5 * s * row];
      const cov = coverage(c, s);
      if (cov >= 0.5) land++;
      crisp += Math.abs(cov - 0.5);
      cells.push({ cov, c });
    }
    rows.push(cells);
  }
  return { rows, land, crisp };
}

function show(s, x0, y0) {
  const g = grid(s, x0, y0);
  out(`\nsize=${s.toFixed(2)} x0=${x0.toFixed(2)} y0=${y0.toFixed(2)} land=${g.land}`);
  g.rows.forEach((cells, row) => {
    const pad = row & 1 ? '  ' : '';
    out(String(row).padStart(2) + ' ' + pad + cells.map(({ cov }) => cov >= 0.5 ? '##' : cov >= 0.25 ? '::' : ' .').join('  '));
  });
  g.rows.forEach((cells, row) => {
    out(String(row).padStart(2) + ' ' + cells.map(({ cov, c }) => {
      const [lon, lat] = unproj(c);
      return `${Math.round(cov * 9)}@${lon.toFixed(0)},${(-lat).toFixed(0)}`;
    }).join(' '));
  });
}

/** Try a few grid offsets and keep the one whose cells are most decisively land or sea. */
function best(s, target) {
  let top = null;
  const w = Math.sqrt(3) * s;
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const x0 = -w / 2 + w * i / 8, y0 = -s + 1.5 * s * j / 8;
    const g = grid(s, x0, y0);
    const score = g.crisp - Math.abs(g.land - target) * 0.6;
    if (!top || score > top.score) top = { score, x0, y0 };
  }
  show(s, top.x0, top.y0);
}

best(2.85, 30);  // "Compact" draft
best(2.30, 46);  // "Grand" draft
