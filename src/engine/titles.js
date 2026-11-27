// Seats (victory points) and the two kinds of title that award them:
// State Premiers (most presence in a state) and the Rail Baron (most ports on one network).

import { MIN_PREMIER_PRESENCE, MIN_BARON_PORTS, BARON_SEATS, STATES } from './rules.js';

/** Presence per state per player: a station counts 1, a city 2, in every state it touches. */
export function presence(state) {
  const { board } = state;
  const out = {};
  for (const code of board.states) out[code] = state.players.map(() => 0);
  for (const v in state.buildings) {
    const b = state.buildings[v];
    const weight = b.kind === 'city' ? 2 : 1;
    const seen = [];
    for (const h of board.vertices[v].hexes) {
      const code = board.hexes[h].state;
      if (!seen.includes(code)) { seen.push(code); out[code][b.owner] += weight; }
    }
  }
  return out;
}

/**
 * Most ports touched by one connected run of a player's track.
 * A rival's building cuts the line: track cannot be traced through it.
 */
export function portLinks(state, pid) {
  const { vertices, edges } = state.board;
  const parent = {};
  const find = v => {
    while (parent[v] !== v) { parent[v] = parent[parent[v]]; v = parent[v]; }
    return v;
  };
  const blocked = v => state.buildings[v] !== undefined && state.buildings[v].owner !== pid;

  for (const e in state.tracks) {
    if (state.tracks[e] !== pid) continue;
    const { a, b } = edges[e];
    for (const v of [a, b]) if (!blocked(v) && !(v in parent)) parent[v] = v;
    if (!blocked(a) && !blocked(b)) parent[find(a)] = find(b);
  }

  const portsByRoot = {};
  let best = 0;
  for (const key in parent) {
    const v = Number(key), port = vertices[v].port;
    if (port === null) continue;
    const root = find(v);
    const list = portsByRoot[root] || (portsByRoot[root] = []);
    if (!list.includes(port)) list.push(port);
    best = Math.max(best, list.length);
  }
  return best;
}

/**
 * Re-elect Premiers and the Rail Baron after the board changes. A title only changes
 * hands when someone strictly beats the holder. Mutates `state`; reports via `say`.
 */
export function updateTitles(state, say = () => {}) {
  const pres = presence(state);
  for (const code of state.board.states) {
    const row = pres[code], top = Math.max(...row);
    const holder = state.premiers[code];
    if (top < MIN_PREMIER_PRESENCE) continue;
    if (holder !== null && row[holder] === top) continue;
    const leaders = row.map((n, pid) => (n === top ? pid : -1)).filter(pid => pid >= 0);
    const next = leaders.length === 1 ? leaders[0] : null;
    if (next === holder) continue;
    state.premiers[code] = next;
    if (next !== null) say(`${state.players[next].name} becomes Premier of ${STATES[code]}.`, next);
    else say(`${STATES[code]} has no Premier: the leaders are tied.`);
  }

  state.links = state.players.map(p => portLinks(state, p.id));
  const top = Math.max(...state.links);
  const holder = state.baron;
  if (holder !== null && state.links[holder] >= MIN_BARON_PORTS && state.links[holder] === top) return;
  const leaders = state.links.map((n, pid) => (n === top ? pid : -1)).filter(pid => pid >= 0);
  const next = top >= MIN_BARON_PORTS && leaders.length === 1 ? leaders[0] : null;
  if (next === holder) return;
  state.baron = next;
  if (next !== null) say(`${state.players[next].name} is the Rail Baron, linking ${top} ports.`, next);
  else say('The Rail Baron title is vacant.');
}

export function seatBreakdown(state, pid) {
  let stations = 0, cities = 0;
  for (const v in state.buildings) {
    const b = state.buildings[v];
    if (b.owner === pid) b.kind === 'city' ? cities++ : stations++;
  }
  const premierOf = state.board.states.filter(code => state.premiers[code] === pid);
  const baron = state.baron === pid;
  return {
    stations, cities, premierOf, baron,
    total: stations + 2 * cities + premierOf.length + (baron ? BARON_SEATS : 0),
  };
}

export const seats = (state, pid) => seatBreakdown(state, pid).total;
