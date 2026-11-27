// Turns a map definition into a playable board: hexes, corners (vertices), sides (edges),
// ports, ferry lanes and number tokens. The result is plain JSON.

import { MAPS, TERRAIN_CODES, STATE_CODES } from './maps.js';
import { offsetToAxial, hexCenter, hexCorners, SIDES, DIRS } from './hex.js';
import { nextInt, shuffle } from './rng.js';
import { TERRAIN, STATES } from './rules.js';

const pointKey = p => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`;

/** Number tokens are dealt from this repeating cycle, so any hex count stays balanced. */
const TOKEN_CYCLE = [6, 8, 5, 9, 4, 10, 3, 11, 6, 8, 5, 9, 4, 10, 3, 11, 2, 12];
const isHot = n => n === 6 || n === 8;

export const produces = hex => TERRAIN[hex.terrain].produces;

export function buildBoard(mapId, mode, seed) {
  const def = MAPS[mapId];
  if (!def) throw new Error(`Unknown map "${mapId}"`);
  const rng = { rng: seed >>> 0 };

  const hexes = [], vertices = [], edges = [];
  const hexAt = {}, vertexAt = {}, edgeAt = {};

  const vertexId = p => {
    const k = pointKey(p);
    if (!(k in vertexAt)) {
      vertexAt[k] = vertices.length;
      vertices.push({ id: vertices.length, x: p.x, y: p.y, hexes: [], edges: [], adj: [], port: null });
    }
    return vertexAt[k];
  };
  const edgeId = (a, b, ferry = false) => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (!(k in edgeAt)) {
      const id = (edgeAt[k] = edges.length);
      edges.push({ id, a, b, hexes: [], ferry });
      vertices[a].edges.push(id); vertices[a].adj.push(b);
      vertices[b].edges.push(id); vertices[b].adj.push(a);
    }
    return edgeAt[k];
  };

  // Land hexes.
  def.rows.forEach((line, row) => {
    line.trim().split(/\s+/).forEach((cell, col) => {
      if (cell === '..') return;
      const terrain = TERRAIN_CODES[cell[0]], state = STATE_CODES[cell[1]];
      if (!terrain || !state) throw new Error(`Bad map cell "${cell}" at ${col},${row}`);
      const { q, r } = offsetToAxial(col, row);
      const c = hexCenter(q, r);
      const hex = {
        id: hexes.length, q, r, col, row, x: c.x, y: c.y,
        terrain, state, token: null, name: def.names[`${col},${row}`] || '',
        corners: [], edges: [], neighbors: [],
      };
      hexAt[`${q},${r}`] = hex.id;
      hexes.push(hex);
    });
  });

  for (const hex of hexes) {
    hex.corners = hexCorners(hex.q, hex.r).map(vertexId);
    hex.corners.forEach(v => vertices[v].hexes.push(hex.id));
    hex.edges = SIDES.map((_, i) => {
      const e = edgeId(hex.corners[i], hex.corners[(i + 1) % 6]);
      edges[e].hexes.push(hex.id);
      return e;
    });
    hex.neighbors = SIDES
      .map(side => hexAt[`${hex.q + DIRS[side][0]},${hex.r + DIRS[side][1]}`])
      .filter(id => id !== undefined);
  }

  // Ferry lanes: the side shared by two neighbouring sea hexes, joining two coasts.
  const ferries = def.ferries.map(f => {
    const [a, b] = f.between.map(([col, row]) => {
      const { q, r } = offsetToAxial(col, row);
      return hexCorners(q, r).map(pointKey);
    });
    const shared = a.filter(k => b.includes(k));
    if (shared.length !== 2 || !shared.every(k => k in vertexAt)) {
      throw new Error(`Ferry "${f.name}" does not join two coastal corners`);
    }
    const id = edgeId(vertexAt[shared[0]], vertexAt[shared[1]], true);
    return { name: f.name, edge: id };
  });

  // Terrain: the real layout, or shuffled within the same coastline.
  if (mode === 'shuffled') {
    const movable = hexes.filter(h => h.terrain !== 'uluru');
    const terrains = shuffle(rng, movable.map(h => h.terrain));
    movable.forEach((h, i) => { h.terrain = terrains[i]; });
  }

  assignTokens(hexes, rng);

  // Ports sit on a coastal side of a hex; either corner of that side can use them.
  const ports = def.ports.map((p, id) => {
    const { q, r } = offsetToAxial(p.at[0], p.at[1]);
    const hex = hexes[hexAt[`${q},${r}`]];
    const side = SIDES.indexOf(p.side);
    if (!hex || side < 0) throw new Error(`Port "${p.name}" is not on a land hex side`);
    const edge = edges[hex.edges[side]];
    if (edge.hexes.length !== 1) throw new Error(`Port "${p.name}" does not face the sea`);
    const a = vertices[edge.a], b = vertices[edge.b];
    for (const v of [a, b]) {
      if (v.port !== null) throw new Error(`Port "${p.name}" shares a corner with another port`);
      v.port = id;
    }
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const len = Math.hypot(mx - hex.x, my - hex.y);
    const nx = (mx - hex.x) / len, ny = (my - hex.y) / len;
    return {
      id, name: p.name, kind: p.kind, edge: edge.id, vertices: [a.id, b.id], hex: hex.id,
      x: mx + nx * 0.62, y: my + ny * 0.62, nx, ny,
    };
  });

  // Where the emu mob starts: the listed hex, or the desert nearest the middle when shuffled.
  let emuStart;
  if (mode === 'shuffled') {
    const cx = hexes.reduce((s, h) => s + h.x, 0) / hexes.length;
    const cy = hexes.reduce((s, h) => s + h.y, 0) / hexes.length;
    const deserts = hexes.filter(h => h.terrain === 'desert');
    deserts.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    emuStart = deserts[0].id;
  } else {
    const { q, r } = offsetToAxial(def.emuStart[0], def.emuStart[1]);
    emuStart = hexAt[`${q},${r}`];
  }

  const labels = def.labels.map(l => ({ text: l.text, x: Math.sqrt(3) * l.at[0], y: 1.5 * l.at[1], size: l.size || 1 }));

  const xs = vertices.map(v => v.x).concat(ports.map(p => p.x));
  const ys = vertices.map(v => v.y).concat(ports.map(p => p.y));
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };

  const states = Object.keys(STATES).filter(code => hexes.some(h => h.state === code));

  return { mapId, mode, name: def.name, hexes, vertices, edges, ports, ferries, labels, bounds, emuStart, states };
}

/**
 * Deal number tokens to every producing hex. The two likeliest numbers (6 and 8) never
 * sit next to each other, and never land on goldfields.
 */
function assignTokens(hexes, rng) {
  const producing = hexes.filter(h => produces(h));
  const tokens = producing.map((_, i) => TOKEN_CYCLE[i % TOKEN_CYCLE.length]);
  const hot = tokens.filter(isHot), rest = tokens.filter(n => !isHot(n));

  for (let attempt = 0; attempt < 500; attempt++) {
    producing.forEach(h => { h.token = null; });
    let ok = true;
    for (const n of shuffle(rng, hot)) {
      const open = producing.filter(h =>
        h.token === null && h.terrain !== 'goldfield' &&
        !h.neighbors.some(id => isHot(hexes[id].token)));
      if (!open.length) { ok = false; break; }
      open[nextInt(rng, open.length)].token = n;
    }
    if (!ok) continue;
    const others = shuffle(rng, rest);
    producing.filter(h => h.token === null).forEach((h, i) => { h.token = others[i]; });
    return;
  }
  throw new Error('Could not place number tokens');
}

/** Sides of a land hex that face open sea, by name. Used when authoring ports. */
export function seaSides(board, hexId) {
  const hex = board.hexes[hexId];
  return SIDES.filter((_, i) => board.edges[hex.edges[i]].hexes.length === 1);
}
