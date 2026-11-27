// A straightforward computer player. It never looks ahead: each call picks one sensible
// action for whoever's turn it is, from simple scores. Pure functions of the game state.

import { produces } from './board.js';
import {
  RESOURCES, COSTS, LIMITS, HAND_LIMIT, pips, handSize, canAfford, bundleSize, emptyHand,
} from './rules.js';
import {
  pieceCounts, stationSpots, trackSpots, foundingTrackSpots, citySpots, emuSpots,
  bankRate, isOpenSpot, reaches,
} from './game.js';
import { seats } from './titles.js';

const WORTH = { timber: 1.1, ore: 1.05, wheat: 1.1, wool: 0.9, gold: 1.15 };

/** Stable pseudo-random tie-breaker that does not touch the game's dice generator. */
const jitter = (state, id) => (((Math.imul(id + 1, 2654435761) ^ state.rng) >>> 0) / 4294967296) * 0.01;

function best(state, ids, score) {
  let top = null, topScore = -Infinity;
  for (const id of ids) {
    const s = score(id) + jitter(state, id);
    if (s > topScore) { topScore = s; top = id; }
  }
  return top;
}

/** Resources a player's buildings already sit next to. */
function ownResources(state, pid) {
  const have = [];
  for (const v in state.buildings) {
    if (state.buildings[v].owner !== pid) continue;
    for (const h of state.board.vertices[v].hexes) {
      const res = produces(state.board.hexes[h]);
      if (res && !have.includes(res)) have.push(res);
    }
  }
  return have;
}

/** How good a corner is to build on: odds of its hexes, variety, new resources, a port. */
function cornerValue(state, v, have = null) {
  const vertex = state.board.vertices[v];
  let value = 0;
  const kinds = [];
  for (const h of vertex.hexes) {
    const hex = state.board.hexes[h], res = produces(hex);
    if (!res) continue;
    value += pips(hex.token) * WORTH[res];
    if (!kinds.includes(res)) kinds.push(res);
  }
  value += kinds.length * 0.6;
  if (have) value += kinds.filter(r => !have.includes(r)).length * 1.2;
  if (vertex.port !== null) value += 1;
  return value;
}

function missing(hand, cost) {
  let total = 0;
  const each = {};
  for (const r of RESOURCES) {
    const short = (cost[r] || 0) - hand[r];
    if (short > 0) { each[r] = short; total += short; }
  }
  return { each, total };
}

/** The best edge to lay next: the one whose far end is nearest a promising open corner. */
function bestTrack(state, pid) {
  const { vertices, edges } = state.board;
  const have = ownResources(state, pid);
  let top = null, topScore = 0;
  for (const eid of trackSpots(state, pid)) {
    const e = edges[eid];
    const far = [e.a, e.b].filter(v => !reaches(state, pid, v));
    if (far.length !== 1) continue; // closes a loop or leads nowhere new
    const start = far[0];
    if (state.buildings[start]) continue;

    const dist = { [start]: 0 }, queue = [start];
    let score = 0;
    while (queue.length) {
      const v = queue.shift(), d = dist[v];
      if (isOpenSpot(state, v)) score = Math.max(score, cornerValue(state, v, have) - 1.5 * d);
      if (d >= 5 || state.buildings[v]) continue;
      vertices[v].edges.forEach((next, i) => {
        const u = vertices[v].adj[i];
        if (next === eid || state.tracks[next] !== undefined || u in dist) return;
        dist[u] = d + 1;
        queue.push(u);
      });
    }
    score += jitter(state, eid);
    if (score > topScore) { topScore = score; top = eid; }
  }
  return top;
}

function emuHexScore(state, pid, hexId) {
  const hex = state.board.hexes[hexId], odds = pips(hex.token);
  let score = 0;
  for (const v of hex.corners) {
    const b = state.buildings[v];
    if (!b) continue;
    const weight = b.kind === 'city' ? 2 : 1;
    if (b.owner === pid) score -= 3 * weight * (odds + 1);
    else score += weight * (odds + 0.5) * (1 + seats(state, b.owner) / state.config.targetSeats);
  }
  return score;
}

/** What this player would most like to build next, as a cost, nearest-to-affordable first. */
function goalCosts(state, pid) {
  const counts = pieceCounts(state, pid), hand = state.players[pid].hand;
  const spots = stationSpots(state, pid).length > 0;
  const goals = [];
  if (counts.city < LIMITS.city && citySpots(state, pid).length) goals.push(COSTS.city);
  if (counts.station < LIMITS.station && spots) goals.push(COSTS.station);
  if (counts.track < LIMITS.track && counts.station < LIMITS.station && !spots && bestTrack(state, pid) !== null) {
    goals.push(COSTS.track);
  }
  return goals.sort((a, b) => missing(hand, a).total - missing(hand, b).total);
}

/** One bank trade towards `cost`, but only if spare cards can cover everything missing. */
function tradeToward(state, pid, cost) {
  const hand = state.players[pid].hand;
  const { each, total } = missing(hand, cost);
  if (!total) return null;
  const spare = RESOURCES
    .map(r => ({ r, rate: bankRate(state, pid, r), extra: hand[r] - (cost[r] || 0) }))
    .filter(x => x.extra >= x.rate);
  const capacity = spare.reduce((n, x) => n + Math.floor(x.extra / x.rate), 0);
  if (capacity < total) return null;
  spare.sort((a, b) => a.rate - b.rate || b.extra - a.extra);
  return { type: 'bankTrade', give: spare[0].r, get: RESOURCES.find(r => each[r]) };
}

function chooseMain(state) {
  const pid = state.current, hand = state.players[pid].hand;
  const counts = pieceCounts(state, pid);
  const cities = citySpots(state, pid), spots = stationSpots(state, pid);

  if (counts.city < LIMITS.city && cities.length && canAfford(hand, COSTS.city)) {
    return { type: 'buildCity', vertex: best(state, cities, v => cornerValue(state, v)) };
  }
  if (counts.station < LIMITS.station && spots.length && canAfford(hand, COSTS.station)) {
    const have = ownResources(state, pid);
    return { type: 'buildStation', vertex: best(state, spots, v => cornerValue(state, v, have)) };
  }
  const wantsTrack = counts.track < LIMITS.track && counts.station < LIMITS.station &&
    (!spots.length || handSize(hand) > HAND_LIMIT);
  if (wantsTrack && canAfford(hand, COSTS.track)) {
    const edge = bestTrack(state, pid);
    if (edge !== null) return { type: 'buildTrack', edge };
  }
  if (!state.droversUsed && canAfford(hand, COSTS.drovers) && emuHexScore(state, pid, state.emu) <= -9) {
    return { type: 'hireDrovers' };
  }
  for (const cost of goalCosts(state, pid)) {
    const trade = tradeToward(state, pid, cost);
    if (trade) return trade;
  }
  return { type: 'endTurn' };
}

function chooseDiscard(state) {
  const hand = { ...state.players[state.current].hand }, cards = emptyHand();
  for (let over = handSize(hand) - HAND_LIMIT; over > 0; over--) {
    // Shed whatever there is most of; wool first on ties.
    const r = ['wool', 'timber', 'ore', 'wheat', 'gold'].reduce((a, b) => (hand[b] > hand[a] ? b : a));
    hand[r]--;
    cards[r]++;
  }
  return { type: 'discard', cards };
}

/** Pick the next action for the current player, whatever the phase. */
export function chooseAction(state) {
  const pid = state.current;
  switch (state.phase) {
    case 'setup': {
      if (state.setup.step === 'station') {
        const have = ownResources(state, pid);
        return { type: 'placeStation', vertex: best(state, stationSpots(state, pid, true), v => cornerValue(state, v, have)) };
      }
      const from = state.setup.vertex, { vertices, edges } = state.board;
      const have = ownResources(state, pid);
      const edge = best(state, foundingTrackSpots(state), eid => {
        const far = edges[eid].a === from ? edges[eid].b : edges[eid].a;
        // Aim the first track at the best corner two steps away.
        return Math.max(0, ...vertices[far].adj
          .filter(w => w !== from && isOpenSpot(state, w))
          .map(w => cornerValue(state, w, have)));
      });
      return { type: 'placeTrack', edge };
    }
    case 'roll':
      return { type: 'roll' };
    case 'emu':
      return { type: 'moveEmu', hex: best(state, emuSpots(state), h => emuHexScore(state, pid, h)) };
    case 'steal':
      return {
        type: 'steal',
        victim: best(state, state.stealFrom, p => seats(state, p) * 10 + handSize(state.players[p].hand)),
      };
    case 'main':
      return chooseMain(state);
    case 'discard':
      return chooseDiscard(state);
    default:
      return null;
  }
}

/**
 * Would this bot accept a trade from the current player?
 * `give` is what the proposer hands over, `get` what they want back.
 */
export function botAcceptsTrade(state, botId, give, get) {
  const hand = state.players[botId].hand;
  if (!canAfford(hand, get)) return false;
  if (seats(state, state.current) >= state.config.targetSeats - 2) return false; // don't arm the leader
  const after = { ...hand };
  for (const r of RESOURCES) after[r] += (give[r] || 0) - (get[r] || 0);
  const goal = goalCosts(state, botId)[0];
  if (goal) {
    const before = missing(hand, goal).total, now = missing(after, goal).total;
    if (now < before) return bundleSize(get) <= bundleSize(give) + 1;
    if (now > before) return false;
  }
  return bundleSize(give) > bundleSize(get);
}
