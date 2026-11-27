import { test, assert, equal } from './harness.js';
import { buildBoard, produces } from '../src/engine/board.js';
import { MAPS } from '../src/engine/maps.js';
import { STATES } from '../src/engine/rules.js';

const SEEDS = [1, 2, 3, 42, 1234567, 4294967295];
const count = (list, fn) => list.filter(fn).length;
const terrainCounts = board => {
  const out = {};
  for (const h of board.hexes) out[h.terrain] = (out[h.terrain] || 0) + 1;
  return out;
};

test('maps have the expected size and terrain mix', () => {
  equal(terrainCounts(buildBoard('compact', 'true', 1)),
    { pasture: 6, forest: 6, ranges: 5, desert: 4, goldfield: 4, uluru: 1, wheat: 5 });
  equal(terrainCounts(buildBoard('grand', 'true', 1)),
    { forest: 8, ranges: 8, pasture: 9, goldfield: 6, desert: 7, uluru: 1, wheat: 8 });
});

test('every state is on both maps and every hex has a name', () => {
  for (const id of Object.keys(MAPS)) {
    const board = buildBoard(id, 'true', 1);
    equal(board.states, Object.keys(STATES), id);
    assert(board.hexes.every(h => h.name), `${id}: unnamed hex`);
  }
});

test('shuffling keeps the coastline and the terrain mix, and leaves Uluru alone', () => {
  for (const id of Object.keys(MAPS)) {
    const real = buildBoard(id, 'true', 5), mixed = buildBoard(id, 'shuffled', 5);
    equal(mixed.hexes.map(h => [h.q, h.r]), real.hexes.map(h => [h.q, h.r]));
    const sorted = o => Object.keys(o).sort().map(k => [k, o[k]]);
    equal(sorted(terrainCounts(mixed)), sorted(terrainCounts(real)));
    equal(mixed.hexes.findIndex(h => h.terrain === 'uluru'), real.hexes.findIndex(h => h.terrain === 'uluru'));
    assert(mixed.hexes.some((h, i) => h.terrain !== real.hexes[i].terrain), 'nothing moved');
    equal(mixed.hexes[mixed.emuStart].terrain, 'desert', 'emus start in a desert');
  }
});

test('the corner and side graph is consistent', () => {
  for (const id of Object.keys(MAPS)) {
    const b = buildBoard(id, 'true', 1);
    for (const v of b.vertices) {
      assert(v.hexes.length >= 1 && v.hexes.length <= 3, 'corner touches 1 to 3 hexes');
      assert(v.edges.length >= 2 && v.edges.length <= 3, 'corner has 2 or 3 sides');
      v.adj.forEach((u, i) => {
        const e = b.edges[v.edges[i]];
        assert((e.a === v.id && e.b === u) || (e.b === v.id && e.a === u), 'adjacency matches edges');
        assert(b.vertices[u].adj.includes(v.id), 'adjacency is symmetric');
      });
    }
    for (const e of b.edges) assert(e.ferry ? e.hexes.length === 0 : e.hexes.length >= 1 && e.hexes.length <= 2);
  }
});

test('number tokens: producing hexes only, never 7, hot numbers apart and off gold', () => {
  for (const id of Object.keys(MAPS)) for (const mode of ['true', 'shuffled']) for (const seed of SEEDS) {
    const b = buildBoard(id, mode, seed);
    const hot = h => h.token === 6 || h.token === 8;
    for (const h of b.hexes) {
      if (!produces(h)) { equal(h.token, null); continue; }
      assert(h.token >= 2 && h.token <= 12 && h.token !== 7, `bad token ${h.token}`);
      if (hot(h)) {
        assert(h.terrain !== 'goldfield', 'goldfields never get a 6 or 8');
        assert(!h.neighbors.some(n => hot(b.hexes[n])), '6 and 8 are never adjacent');
      }
    }
    equal(count(b.hexes, h => h.token === 2) > 0, true);
  }
});

test('boards are reproducible from their seed', () => {
  const tokens = seed => buildBoard('grand', 'true', seed).hexes.map(h => h.token);
  equal(tokens(99), tokens(99));
  assert(JSON.stringify(tokens(99)) !== JSON.stringify(tokens(100)), 'different seeds give different tokens');
});

test('ports face the sea and never share a corner', () => {
  for (const id of Object.keys(MAPS)) {
    const b = buildBoard(id, 'true', 1);
    const used = [];
    for (const port of b.ports) {
      equal(b.edges[port.edge].hexes.length, 1, `${port.name} is on the coast`);
      for (const v of port.vertices) {
        assert(!used.includes(v), `${port.name} shares a corner`);
        used.push(v);
        equal(b.vertices[v].port, port.id);
      }
    }
    equal(b.ports.length, id === 'compact' ? 9 : 11);
  }
});

test('Tasmania is an island joined only by the Bass Strait ferry', () => {
  for (const id of Object.keys(MAPS)) {
    const b = buildBoard(id, 'true', 1);
    const tas = b.hexes.filter(h => h.state === 'TAS');
    equal(tas.length, 1);
    equal(tas[0].neighbors, []);
    const island = tas[0].corners;
    const links = b.edges.filter(e => island.includes(e.a) !== island.includes(e.b));
    equal(links.length, 1, 'one crossing');
    assert(links[0].ferry, 'the crossing is a ferry lane');
    equal(b.ferries.map(f => f.edge), [links[0].id]);
  }
});
