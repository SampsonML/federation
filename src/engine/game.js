// Federation's rules as a pure state machine: applyAction(state, action) -> new state.
// The state is plain JSON (save it, send it, replay it); dice come from a seeded generator.

import { buildBoard, produces } from './board.js';
import { nextInt } from './rng.js';
import {
  RESOURCES, COSTS, LIMITS, HAND_LIMIT, BANK_RATE, PORT_RATE, SPECIAL_PORT_RATE, GOLD_RATE,
  MIN_PLAYERS, MAX_PLAYERS, DEFAULT_TARGET, emptyHand, handSize, canAfford, bundleSize,
} from './rules.js';
import { updateTitles, seats } from './titles.js';

export class GameError extends Error {}

const need = (ok, message) => { if (!ok) throw new GameError(message); };

const MAX_LOG = 250;
const say = (state, text, player = null) => { state.log.push({ turn: state.turn, player, text }); };

export const describeBundle = bundle =>
  RESOURCES.filter(r => bundle[r] > 0).map(r => `${bundle[r]} ${r}`).join(', ') || 'nothing';

// ---------------------------------------------------------------- setup

export function createGame(config) {
  const n = config.players.length;
  need(n >= MIN_PLAYERS && n <= MAX_PLAYERS, `Federation is for ${MIN_PLAYERS}–${MAX_PLAYERS} players.`);
  const seed = config.seed >>> 0;
  const board = buildBoard(config.mapId, config.mode, seed);
  const seating = [...Array(n).keys()];
  const state = {
    v: 1,
    config: {
      mapId: config.mapId, mode: config.mode, seed,
      targetSeats: config.targetSeats || DEFAULT_TARGET,
    },
    board,
    players: config.players.map((p, id) => ({
      id, name: p.name, color: p.color, isBot: !!p.isBot, hand: emptyHand(),
    })),
    buildings: {},   // vertex id -> { owner, kind: 'station' | 'city' }
    tracks: {},      // edge id -> owner
    emu: board.emuStart,
    phase: 'setup',  // setup | roll | emu | steal | main | discard | over
    setup: { order: seating.concat(seating.slice().reverse()), index: 0, step: 'station', vertex: null },
    current: 0,
    turn: 0,
    dice: null,
    droversUsed: false,
    emuReason: null,
    stealFrom: [],
    premiers: Object.fromEntries(board.states.map(code => [code, null])),
    baron: null,
    links: Array(n).fill(0),
    finalRound: null, // id of the player who first reached the target, once someone has
    winner: null,
    rng: (seed ^ 0x9e3779b9) >>> 0,
    rolls: Array(13).fill(0),
    log: [],
  };
  say(state, 'Founding round: everyone places a station and a track, then again in reverse order.');
  return state;
}

function clone(s) {
  return {
    ...s,
    players: s.players.map(p => ({ ...p, hand: { ...p.hand } })),
    buildings: { ...s.buildings },
    tracks: { ...s.tracks },
    setup: s.setup && { ...s.setup },
    stealFrom: s.stealFrom.slice(),
    premiers: { ...s.premiers },
    links: s.links.slice(),
    rolls: s.rolls.slice(),
    log: s.log.slice(-MAX_LOG),
  };
}

// ---------------------------------------------------------------- queries

export function pieceCounts(state, pid) {
  let station = 0, city = 0, track = 0;
  for (const v in state.buildings) {
    const b = state.buildings[v];
    if (b.owner === pid) b.kind === 'city' ? city++ : station++;
  }
  for (const e in state.tracks) if (state.tracks[e] === pid) track++;
  return { station, city, track };
}

/** A corner is free to build on when it and every neighbouring corner are empty. */
export function isOpenSpot(state, v) {
  if (state.buildings[v]) return false;
  return !state.board.vertices[v].adj.some(u => state.buildings[u]);
}

/** Can this player's network extend from corner v? */
export function reaches(state, pid, v) {
  const b = state.buildings[v];
  if (b) return b.owner === pid;
  return state.board.vertices[v].edges.some(e => state.tracks[e] === pid);
}

export function stationSpots(state, pid, founding = false) {
  const out = [];
  for (const v of state.board.vertices) {
    if (!isOpenSpot(state, v.id)) continue;
    if (founding || v.edges.some(e => state.tracks[e] === pid)) out.push(v.id);
  }
  return out;
}

export function trackSpots(state, pid) {
  const out = [];
  for (const e of state.board.edges) {
    if (state.tracks[e.id] !== undefined) continue;
    if (reaches(state, pid, e.a) || reaches(state, pid, e.b)) out.push(e.id);
  }
  return out;
}

export function foundingTrackSpots(state) {
  if (!state.setup || state.setup.vertex === null) return [];
  return state.board.vertices[state.setup.vertex].edges.filter(e => state.tracks[e] === undefined);
}

export function citySpots(state, pid) {
  const out = [];
  for (const v in state.buildings) {
    const b = state.buildings[v];
    if (b.owner === pid && b.kind === 'station') out.push(Number(v));
  }
  return out;
}

/** The emu mob may go to any other hex except Uluru. */
export function emuSpots(state) {
  return state.board.hexes.filter(h => h.id !== state.emu && h.terrain !== 'uluru').map(h => h.id);
}

/** How many of `resource` this player pays the bank for one card of their choice. */
export function bankRate(state, pid, resource) {
  let rate = resource === 'gold' ? GOLD_RATE : BANK_RATE;
  for (const port of state.board.ports) {
    if (!port.vertices.some(v => state.buildings[v] && state.buildings[v].owner === pid)) continue;
    if (port.kind === 'any') rate = Math.min(rate, PORT_RATE);
    else if (port.kind === resource) rate = Math.min(rate, SPECIAL_PORT_RATE);
  }
  return rate;
}

/** Why the current player cannot do something right now, or null if they can. */
export function whyNot(state, what) {
  if (state.phase !== 'main') return 'Not at this point in the turn';
  const pid = state.current, hand = state.players[pid].hand, counts = pieceCounts(state, pid);
  switch (what) {
    case 'track':
      if (counts.track >= LIMITS.track) return `All ${LIMITS.track} of your track pieces are laid`;
      if (!canAfford(hand, COSTS.track)) return `Costs ${describeBundle(COSTS.track)}`;
      if (!trackSpots(state, pid).length) return 'Nowhere to lay track';
      return null;
    case 'station':
      if (counts.station >= LIMITS.station) return `You have ${LIMITS.station} stations: upgrade one to a city first`;
      if (!canAfford(hand, COSTS.station)) return `Costs ${describeBundle(COSTS.station)}`;
      if (!stationSpots(state, pid).length) return 'No free corner on your track, two steps from any building';
      return null;
    case 'city':
      if (counts.city >= LIMITS.city) return `All ${LIMITS.city} of your cities are built`;
      if (!canAfford(hand, COSTS.city)) return `Costs ${describeBundle(COSTS.city)}`;
      if (!citySpots(state, pid).length) return 'No station to upgrade';
      return null;
    case 'drovers':
      if (state.droversUsed) return 'Drovers already hired this turn';
      if (!canAfford(hand, COSTS.drovers)) return `Costs ${describeBundle(COSTS.drovers)}`;
      return null;
    default:
      return null;
  }
}

// ---------------------------------------------------------------- actions

/**
 * Actions:
 *   placeStation {vertex}   placeTrack {edge}                 (founding round)
 *   roll   moveEmu {hex}   steal {victim}
 *   buildTrack {edge}   buildStation {vertex}   buildCity {vertex}   hireDrovers
 *   bankTrade {give, get}   playerTrade {partner, give, get}
 *   endTurn   discard {cards}
 * Every action is taken by the current player. Illegal actions throw GameError.
 */
export function applyAction(state, action) {
  need(state.phase !== 'over', 'The game is over.');
  const s = clone(state);
  const pid = s.current, me = s.players[pid];
  const note = (text, player = pid) => say(s, text, player);
  const pay = cost => { for (const r of RESOURCES) me.hand[r] -= cost[r] || 0; };
  const inMain = () => need(s.phase === 'main', 'Roll the dice first.');

  switch (action.type) {
    case 'placeStation': {
      need(s.phase === 'setup' && s.setup.step === 'station', 'Not placing a station now.');
      need(stationSpots(s, pid, true).includes(action.vertex), 'A station cannot go there.');
      s.buildings[action.vertex] = { owner: pid, kind: 'station' };
      s.setup.vertex = action.vertex;
      s.setup.step = 'track';
      if (s.setup.index >= s.players.length) {
        const gained = emptyHand();
        for (const h of s.board.vertices[action.vertex].hexes) {
          const res = produces(s.board.hexes[h]);
          if (res) { me.hand[res]++; gained[res]++; }
        }
        note(`${me.name} founds a second station and collects ${describeBundle(gained)}.`);
      } else {
        note(`${me.name} founds a station.`);
      }
      updateTitles(s, note);
      break;
    }

    case 'placeTrack': {
      need(s.phase === 'setup' && s.setup.step === 'track', 'Not placing track now.');
      need(foundingTrackSpots(s).includes(action.edge), 'Track must start at the station you just placed.');
      s.tracks[action.edge] = pid;
      s.setup.index++;
      if (s.setup.index >= s.setup.order.length) {
        s.setup = null;
        s.phase = 'roll';
        s.current = 0;
        s.turn = 1;
        say(s, 'The colonies are founded. The race to Federation begins.');
      } else {
        s.setup.step = 'station';
        s.setup.vertex = null;
        s.current = s.setup.order[s.setup.index];
      }
      updateTitles(s, note);
      break;
    }

    case 'roll': {
      need(s.phase === 'roll', 'You have already rolled.');
      const d1 = 1 + nextInt(s, 6), d2 = 1 + nextInt(s, 6), sum = d1 + d2;
      s.dice = [d1, d2];
      s.rolls[sum]++;
      if (sum === 7) {
        note(`${me.name} rolls 7. The emu mob is on the move!`);
        s.phase = 'emu';
        s.emuReason = 'seven';
      } else {
        note(`${me.name} rolls ${sum}.`);
        produce(s, sum);
        s.phase = 'main';
      }
      break;
    }

    case 'moveEmu': {
      need(s.phase === 'emu', 'The emu mob is not moving now.');
      need(emuSpots(s).includes(action.hex), 'The emu mob cannot go there.');
      const hex = s.board.hexes[action.hex];
      s.emu = hex.id;
      note(`${me.name} drives the emu mob to ${hex.name || 'a new hex'}.`);

      // The mob eats wheat: one card per station on the hex, two per city.
      const eaten = s.players.map(() => 0), onHex = [];
      for (const v of hex.corners) {
        const b = s.buildings[v];
        if (!b) continue;
        if (!onHex.includes(b.owner)) onHex.push(b.owner);
        const owner = s.players[b.owner];
        const bite = Math.min(owner.hand.wheat, b.kind === 'city' ? 2 : 1);
        owner.hand.wheat -= bite;
        eaten[b.owner] += bite;
      }
      eaten.forEach((n, p) => { if (n) say(s, `The emus eat ${n} of ${s.players[p].name}'s wheat.`, p); });

      const reason = s.emuReason;
      s.emuReason = null;
      s.phase = 'main';
      if (reason === 'seven') {
        const victims = onHex.filter(p => p !== pid && handSize(s.players[p].hand) > 0);
        if (victims.length === 1) stealCard(s, victims[0]);
        else if (victims.length > 1) { s.stealFrom = victims; s.phase = 'steal'; }
      }
      break;
    }

    case 'steal': {
      need(s.phase === 'steal', 'Nothing to steal now.');
      need(s.stealFrom.includes(action.victim), 'You cannot steal from that player.');
      stealCard(s, action.victim);
      s.stealFrom = [];
      s.phase = 'main';
      break;
    }

    case 'buildTrack': {
      inMain();
      const edge = s.board.edges[action.edge];
      need(edge && trackSpots(s, pid).includes(edge.id), 'Track must join your own track or buildings.');
      need(pieceCounts(s, pid).track < LIMITS.track, 'You have no track pieces left.');
      need(canAfford(me.hand, COSTS.track), `Track costs ${describeBundle(COSTS.track)}.`);
      pay(COSTS.track);
      s.tracks[edge.id] = pid;
      note(`${me.name} ${edge.ferry ? 'opens a ferry lane' : 'lays track'}.`);
      updateTitles(s, note);
      break;
    }

    case 'buildStation': {
      inMain();
      need(stationSpots(s, pid).includes(action.vertex), 'A station needs your track and two steps of space.');
      need(pieceCounts(s, pid).station < LIMITS.station, 'Upgrade a station to a city before building more.');
      need(canAfford(me.hand, COSTS.station), `A station costs ${describeBundle(COSTS.station)}.`);
      pay(COSTS.station);
      s.buildings[action.vertex] = { owner: pid, kind: 'station' };
      note(`${me.name} builds a station.`);
      updateTitles(s, note);
      break;
    }

    case 'buildCity': {
      inMain();
      need(citySpots(s, pid).includes(action.vertex), 'Only your own stations can become cities.');
      need(pieceCounts(s, pid).city < LIMITS.city, 'You have no cities left to build.');
      need(canAfford(me.hand, COSTS.city), `A city costs ${describeBundle(COSTS.city)}.`);
      pay(COSTS.city);
      s.buildings[action.vertex] = { owner: pid, kind: 'city' };
      note(`${me.name} raises a city.`);
      updateTitles(s, note);
      break;
    }

    case 'hireDrovers': {
      inMain();
      need(!s.droversUsed, 'You can hire drovers once per turn.');
      need(canAfford(me.hand, COSTS.drovers), `Drovers cost ${describeBundle(COSTS.drovers)}.`);
      pay(COSTS.drovers);
      s.droversUsed = true;
      s.phase = 'emu';
      s.emuReason = 'drovers';
      note(`${me.name} hires drovers to shift the emu mob.`);
      break;
    }

    case 'bankTrade': {
      inMain();
      const { give, get } = action;
      need(RESOURCES.includes(give) && RESOURCES.includes(get) && give !== get, 'Pick two different resources.');
      const rate = bankRate(s, pid, give);
      need(me.hand[give] >= rate, `You need ${rate} ${give} for that trade.`);
      me.hand[give] -= rate;
      me.hand[get]++;
      note(`${me.name} trades ${rate} ${give} for 1 ${get} at ${rate < BANK_RATE && give !== 'gold' ? 'a port' : 'the bank'}.`);
      break;
    }

    case 'playerTrade': {
      inMain();
      const partner = s.players[action.partner];
      need(partner && partner.id !== pid, 'Pick another player to trade with.');
      const give = cleanBundle(action.give), get = cleanBundle(action.get);
      need(bundleSize(give) > 0 && bundleSize(get) > 0, 'Both sides must offer something.');
      need(!RESOURCES.some(r => give[r] && get[r]), 'A resource cannot be on both sides of a trade.');
      need(canAfford(me.hand, give), 'You do not have those cards.');
      need(canAfford(partner.hand, get), `${partner.name} does not have those cards.`);
      for (const r of RESOURCES) {
        me.hand[r] += get[r] - give[r];
        partner.hand[r] += give[r] - get[r];
      }
      note(`${me.name} trades ${describeBundle(give)} to ${partner.name} for ${describeBundle(get)}.`);
      break;
    }

    case 'endTurn': {
      inMain();
      if (handSize(me.hand) > HAND_LIMIT) {
        s.phase = 'discard';
        break;
      }
      nextTurn(s);
      break;
    }

    case 'discard': {
      need(s.phase === 'discard', 'No need to discard now.');
      const cards = cleanBundle(action.cards);
      need(canAfford(me.hand, cards), 'You do not have those cards.');
      need(handSize(me.hand) - bundleSize(cards) === HAND_LIMIT, `Discard down to exactly ${HAND_LIMIT} cards.`);
      pay(cards);
      note(`${me.name} discards ${bundleSize(cards)} cards over the limit of ${HAND_LIMIT}.`);
      nextTurn(s);
      break;
    }

    default:
      throw new GameError(`Unknown action "${action.type}".`);
  }

  // Reaching the target on your own turn starts the final round: play continues until the
  // last player in turn order has finished, so everyone gets the same number of turns.
  if (s.phase !== 'setup' && s.phase !== 'over' && s.finalRound === null &&
      seats(s, s.current) >= s.config.targetSeats) {
    s.finalRound = s.current;
    if (s.current === s.players.length - 1) {
      finish(s);
    } else {
      say(s, `${s.players[s.current].name} reaches ${s.config.targetSeats} seats! Final round: every player after them gets one last turn.`, s.current);
    }
  }
  return s;
}

/** End the game. Most seats wins; ties go to the bigger hand, then to the later seat. */
function finish(s) {
  const rank = p => seats(s, p.id) * 1000 + handSize(p.hand) * 10 + p.id;
  const winner = s.players.reduce((a, b) => (rank(b) > rank(a) ? b : a)).id;
  s.phase = 'over';
  s.winner = winner;
  say(s, `${s.players[winner].name} wins with ${seats(s, winner)} seats and forms the first federal government!`, winner);
}

function cleanBundle(bundle = {}) {
  const out = emptyHand();
  for (const r of RESOURCES) {
    const n = bundle[r] || 0;
    need(Number.isInteger(n) && n >= 0, 'Card counts must be whole numbers.');
    out[r] = n;
  }
  return out;
}

function produce(s, roll) {
  const gains = s.players.map(() => emptyHand());
  let any = false;
  for (const hex of s.board.hexes) {
    if (hex.token !== roll) continue;
    const res = produces(hex);
    if (hex.id === s.emu) {
      say(s, `The emu mob tramples ${hex.name || 'a hex'}: nothing is produced there.`);
      continue;
    }
    for (const v of hex.corners) {
      const b = s.buildings[v];
      if (!b) continue;
      gains[b.owner][res] += b.kind === 'city' ? 2 : 1;
      any = true;
    }
  }
  gains.forEach((g, p) => {
    if (!bundleSize(g)) return;
    for (const r of RESOURCES) s.players[p].hand[r] += g[r];
    say(s, `${s.players[p].name} collects ${describeBundle(g)}.`, p);
  });
  if (!any) say(s, 'Nobody collects anything.');
}

function stealCard(s, victimId) {
  const thief = s.players[s.current], victim = s.players[victimId];
  let n = nextInt(s, handSize(victim.hand));
  for (const r of RESOURCES) {
    if (n < victim.hand[r]) {
      victim.hand[r]--;
      thief.hand[r]++;
      break;
    }
    n -= victim.hand[r];
  }
  say(s, `In the chaos, ${thief.name} takes a card from ${victim.name}.`, s.current);
}

function nextTurn(s) {
  if (s.finalRound !== null && s.current === s.players.length - 1) {
    finish(s);
    return;
  }
  s.current = (s.current + 1) % s.players.length;
  s.turn++;
  s.phase = 'roll';
  s.dice = null;
  s.droversUsed = false;
}
