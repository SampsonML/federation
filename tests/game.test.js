import { test, assert, equal, throws } from './harness.js';
import {
  createGame, applyAction, stationSpots, trackSpots, foundingTrackSpots, citySpots, bankRate, pieceCounts,
} from '../src/engine/game.js';
import { produces } from '../src/engine/board.js';
import { chooseAction } from '../src/engine/bot.js';
import { updateTitles, seats, seatBreakdown, presence } from '../src/engine/titles.js';
import { COSTS, HAND_LIMIT, emptyHand, handSize } from '../src/engine/rules.js';

const players = n => [...Array(n).keys()].map(i => ({ name: `P${i}`, color: '#000', isBot: false }));
const newGame = (n = 3, extra = {}) =>
  createGame({ mapId: 'compact', mode: 'true', seed: 11, targetSeats: 10, players: players(n), ...extra });
const act = (s, type, extra = {}) => applyAction(s, { type, ...extra });
const copy = s => JSON.parse(JSON.stringify(s));

/** A game with the founding round already played (by the bot's choices). */
function founded(n = 3, extra = {}) {
  let s = newGame(n, extra);
  while (s.phase === 'setup') s = applyAction(s, chooseAction(s));
  return s;
}

/** Roll until the dice satisfy `want`, by trying generator states. */
function rollWhere(s, want) {
  for (let k = 1; k < 50000; k++) {
    const t = act({ ...s, rng: k }, 'roll');
    if (want(t.dice[0] + t.dice[1])) return t;
  }
  throw new Error('could not find that roll');
}
const rollTo = (s, sum) => rollWhere(s, n => n === sum);
const rollSafe = s => rollWhere(s, n => n !== 7);
const setHand = (s, pid, cards) => { s.players[pid].hand = { ...emptyHand(), ...cards }; };
const clearHands = s => s.players.forEach(p => { p.hand = emptyHand(); });

/** Shortest list of edge ids joining two corners. */
function path(board, from, to) {
  const via = { [from]: null }, queue = [from];
  while (queue.length) {
    const v = queue.shift();
    if (v === to) break;
    board.vertices[v].adj.forEach((u, i) => {
      if (u in via) return;
      via[u] = { v, e: board.vertices[v].edges[i] };
      queue.push(u);
    });
  }
  const edges = [], corners = [to];
  for (let v = to; via[v]; v = via[v].v) { edges.push(via[v].e); corners.push(via[v].v); }
  return { edges, corners };
}

test('Federation is for 3 to 6 players', () => {
  throws(() => newGame(2), /3–6 players/);
  throws(() => newGame(7), /3–6 players/);
  equal(newGame(6, { mapId: 'grand' }).players.length, 6);
});

test('the founding round snakes, and the second station pays out', () => {
  let s = newGame(3);
  const order = [], second = {};
  while (s.phase === 'setup') {
    order.push(s.current);
    const vertex = stationSpots(s, s.current, true)[5];
    if (s.setup.index >= 3) second[s.current] = vertex;
    s = act(s, 'placeStation', { vertex });
    s = act(s, 'placeTrack', { edge: foundingTrackSpots(s)[0] });
  }
  equal(order, [0, 1, 2, 2, 1, 0]);
  equal([s.phase, s.current, s.turn], ['roll', 0, 1]);
  for (const p of s.players) {
    equal(pieceCounts(s, p.id), { station: 2, city: 0, track: 2 });
    const paying = s.board.vertices[second[p.id]].hexes.filter(h => produces(s.board.hexes[h])).length;
    equal(handSize(p.hand), paying, `${p.name} collects from the second station only`);
  }
});

test('buildings stay two corners apart', () => {
  let s = newGame(3);
  const vertex = stationSpots(s, 0, true)[10];
  s = act(s, 'placeStation', { vertex });
  s = act(s, 'placeTrack', { edge: foundingTrackSpots(s)[0] });
  const open = stationSpots(s, 1, true);
  assert(!open.includes(vertex), 'occupied corner is closed');
  for (const next of s.board.vertices[vertex].adj) {
    assert(!open.includes(next), 'neighbouring corner is closed');
    throws(() => act(s, 'placeStation', { vertex: next }), /cannot go there/);
  }
});

test('a roll pays 1 per station and 2 per city, and nothing under the emu mob', () => {
  const s = founded(3);
  const corner = citySpots(s, 0).find(v => s.board.vertices[v].hexes.some(h => produces(s.board.hexes[h])));
  const hex = s.board.hexes[s.board.vertices[corner].hexes.find(h => produces(s.board.hexes[h]))];
  s.buildings[corner] = { owner: 0, kind: 'city' };
  clearHands(s);

  const expected = skip => {
    const hands = s.players.map(() => emptyHand());
    for (const h of s.board.hexes) {
      if (h.token !== hex.token || h.id === skip) continue;
      for (const v of h.corners) {
        const b = s.buildings[v];
        if (b) hands[b.owner][produces(h)] += b.kind === 'city' ? 2 : 1;
      }
    }
    return hands;
  };
  equal(rollTo(s, hex.token).players.map(p => p.hand), expected(s.emu));
  assert(handSize(expected(s.emu)[0]) >= 2, 'the city paid double');
  s.emu = hex.id;
  equal(rollTo(s, hex.token).players.map(p => p.hand), expected(hex.id));
});

test('a 7 moves the emu mob, which eats wheat and lets the roller take a card', () => {
  const s = founded(3);
  const hex = s.board.hexes.find(h => h.id !== s.emu && h.terrain !== 'uluru' &&
    h.corners.some(v => s.buildings[v] && s.buildings[v].owner === 1));
  const theirs = hex.corners.filter(v => s.buildings[v] && s.buildings[v].owner === 1).length;
  clearHands(s);
  setHand(s, 1, { wheat: 3 });

  let t = rollTo(s, 7);
  equal(t.phase, 'emu');
  throws(() => act(t, 'endTurn'), /Roll the dice first/);
  throws(() => act(t, 'moveEmu', { hex: t.emu }), /cannot go there/);
  throws(() => act(t, 'moveEmu', { hex: t.board.hexes.find(h => h.terrain === 'uluru').id }), /cannot go there/);

  t = act(t, 'moveEmu', { hex: hex.id });
  equal([t.phase, t.emu], ['main', hex.id]);
  equal(t.players[1].hand.wheat, 3 - theirs - 1, 'eaten, then one stolen');
  equal(t.players[0].hand.wheat, 1, 'the roller took the card');
});

test('with several rivals on the hex the roller chooses whom to rob', () => {
  const s = founded(3);
  const hex = s.board.hexes.find(h => h.id !== s.emu && produces(h) && h.corners.filter(v => !s.buildings[v]).length >= 4);
  const free = hex.corners.filter(v => !s.buildings[v]);
  s.buildings[free[0]] = { owner: 1, kind: 'station' };
  s.buildings[free[2]] = { owner: 2, kind: 'station' };
  clearHands(s);
  setHand(s, 1, { ore: 2 });
  setHand(s, 2, { timber: 2 });
  let t = act(rollTo(s, 7), 'moveEmu', { hex: hex.id });
  equal(t.phase, 'steal');
  equal(t.stealFrom.slice().sort(), [1, 2]);
  throws(() => act(t, 'steal', { victim: 0 }), /cannot steal/);
  t = act(t, 'steal', { victim: 2 });
  equal([t.phase, t.players[0].hand.timber, t.players[2].hand.timber, t.players[1].hand.ore], ['main', 1, 1, 2]);
});

test('building costs cards and follows the placement rules', () => {
  let s = rollSafe(founded(3));
  throws(() => act(founded(3), 'buildTrack', { edge: 0 }), /Roll the dice first/);
  setHand(s, 0, { timber: 1, ore: 1 });
  s = act(s, 'buildTrack', { edge: trackSpots(s, 0)[0] });
  equal(handSize(s.players[0].hand), 0);
  equal(pieceCounts(s, 0).track, 3);
  throws(() => act(s, 'buildTrack', { edge: trackSpots(s, 0)[0] }), /costs/);

  // Lay track until a corner opens up, then build a station there.
  for (let i = 0; i < 6 && !stationSpots(s, 0).length; i++) {
    setHand(s, 0, COSTS.track);
    s = act(s, 'buildTrack', { edge: trackSpots(s, 0).find(e => {
      const { a, b } = s.board.edges[e];
      return [a, b].some(v => !s.buildings[v] && !s.board.vertices[v].edges.some(x => s.tracks[x] === 0));
    }) });
  }
  const spot = stationSpots(s, 0)[0];
  assert(spot !== undefined, 'a station spot opened');
  setHand(s, 0, COSTS.station);
  s = act(s, 'buildStation', { vertex: spot });
  equal([s.buildings[spot], handSize(s.players[0].hand)], [{ owner: 0, kind: 'station' }, 0]);
  throws(() => act(s, 'buildStation', { vertex: spot }), /needs your track/);

  setHand(s, 0, COSTS.city);
  const rival = citySpots(s, 1)[0];
  throws(() => act(s, 'buildCity', { vertex: rival }), /your own stations/);
  s = act(s, 'buildCity', { vertex: spot });
  const tally = seatBreakdown(s, 0);
  equal([s.buildings[spot].kind, handSize(s.players[0].hand), tally.stations, tally.cities], ['city', 0, 2, 1]);
});

test('the bank takes 4, ports 3 or 2, and gold always 2', () => {
  let s = rollSafe(founded(3));
  for (const v in s.buildings) if (s.board.vertices[v].port !== null) delete s.buildings[v];
  equal(['wool', 'ore', 'gold'].map(r => bankRate(s, 0, r)), [4, 4, 2]);

  const port = name => s.board.ports.find(p => p.name === name);
  s.buildings[port('Sydney').vertices[0]] = { owner: 0, kind: 'station' };
  equal(['wool', 'ore', 'gold'].map(r => bankRate(s, 0, r)), [3, 3, 2]);
  s.buildings[port('Port Hedland').vertices[1]] = { owner: 0, kind: 'station' };
  equal(['wool', 'ore', 'gold'].map(r => bankRate(s, 0, r)), [3, 2, 2]);
  equal(bankRate(s, 1, 'ore'), 4, 'ports only help their owner');

  setHand(s, 0, { ore: 3, gold: 2 });
  s = act(s, 'bankTrade', { give: 'ore', get: 'wheat' });
  s = act(s, 'bankTrade', { give: 'gold', get: 'timber' });
  equal(s.players[0].hand, { timber: 1, wool: 0, wheat: 1, ore: 1, gold: 0 });
  throws(() => act(s, 'bankTrade', { give: 'ore', get: 'wheat' }), /You need 2 ore/);
  throws(() => act(s, 'bankTrade', { give: 'ore', get: 'ore' }), /different/);
});

test('players swap cards by agreement', () => {
  let s = rollSafe(founded(3));
  setHand(s, 0, { wool: 2 });
  setHand(s, 1, { ore: 1 });
  throws(() => act(s, 'playerTrade', { partner: 1, give: { wool: 1 }, get: { gold: 1 } }), /does not have/);
  throws(() => act(s, 'playerTrade', { partner: 1, give: { wool: 3 }, get: { ore: 1 } }), /You do not have/);
  throws(() => act(s, 'playerTrade', { partner: 0, give: { wool: 1 }, get: { ore: 1 } }), /another player/);
  throws(() => act(s, 'playerTrade', { partner: 1, give: { wool: 1 }, get: {} }), /Both sides/);
  s = act(s, 'playerTrade', { partner: 1, give: { wool: 2 }, get: { ore: 1 } });
  equal([s.players[0].hand.wool, s.players[0].hand.ore, s.players[1].hand.wool, s.players[1].hand.ore], [0, 1, 2, 0]);
});

test('you may keep 8 cards when your turn ends', () => {
  let s = rollSafe(founded(3));
  setHand(s, 0, { timber: HAND_LIMIT + 2 });
  s = act(s, 'endTurn');
  equal([s.phase, s.current], ['discard', 0]);
  throws(() => act(s, 'discard', { cards: { timber: 1 } }), /exactly 8/);
  throws(() => act(s, 'discard', { cards: { wool: 2 } }), /do not have/);
  s = act(s, 'discard', { cards: { timber: 2 } });
  equal([s.phase, s.current, s.players[0].hand.timber], ['roll', 1, HAND_LIMIT]);
});

test('drovers move the mob once a turn, without stealing', () => {
  let s = rollSafe(founded(3));
  setHand(s, 0, { wool: 4, wheat: 2 });
  s = act(s, 'hireDrovers');
  equal(s.phase, 'emu');
  const hex = s.board.hexes.find(h => h.id !== s.emu && h.corners.some(v => s.buildings[v] && s.buildings[v].owner === 1));
  setHand(s, 1, { ore: 5 });
  s = act(s, 'moveEmu', { hex: hex.id });
  equal([s.phase, s.players[1].hand.ore, s.players[0].hand.ore], ['main', 5, 0]);
  throws(() => act(s, 'hireDrovers'), /once per turn/);
});

test('a Premier needs presence 3 and keeps the title until beaten outright', () => {
  const s = founded(3);
  s.buildings = {};
  for (const code in s.premiers) s.premiers[code] = null;
  const island = s.board.hexes.find(h => h.state === 'TAS').corners;
  const place = (corner, owner, kind = 'station') => { s.buildings[island[corner]] = { owner, kind }; updateTitles(s); };

  place(0, 0); place(2, 0);
  equal([presence(s).TAS, s.premiers.TAS], [[2, 0, 0], null], 'two stations are not enough');
  place(0, 0, 'city');
  equal([presence(s).TAS, s.premiers.TAS, seats(s, 0)], [[3, 0, 0], 0, 4]);
  place(4, 1, 'city'); place(5, 1);
  equal([presence(s).TAS, s.premiers.TAS], [[3, 3, 0], 0], 'a tie leaves the holder in office');
  place(5, 1, 'city');
  equal([presence(s).TAS, s.premiers.TAS], [[3, 4, 0], 1], 'a clear lead takes the title');
});

test('a border station counts in every state it touches', () => {
  const s = founded(3);
  s.buildings = {};
  const corner = s.board.vertices.find(v => new Set(v.hexes.map(h => s.board.hexes[h].state)).size === 3);
  s.buildings[corner.id] = { owner: 2, kind: 'station' };
  const pres = presence(s);
  equal(corner.hexes.map(h => pres[s.board.hexes[h].state][2]), [1, 1, 1]);
});

test('the Rail Baron links ports with one line, and a rival building cuts it', () => {
  const s = founded(3);
  s.buildings = {};
  s.tracks = {};
  const port = name => s.board.ports.find(p => p.name === name);
  // The shortest route between two ports, so it touches each at one corner only.
  const between = (from, to) => {
    let route = null;
    for (const a of port(from).vertices) for (const b of port(to).vertices) {
      const r = path(s.board, a, b);
      if (!route || r.edges.length < route.edges.length) route = r;
    }
    return route;
  };
  const lay = edges => { edges.forEach(e => { s.tracks[e] = 0; }); updateTitles(s); };

  lay([...between('Adelaide', 'Melbourne').edges, port('Melbourne').edge]);
  equal([s.baron, s.links[0]], [null, 2], 'two ports are not enough');

  // On to Hobart, across the Bass Strait ferry.
  const toHobart = between('Melbourne', 'Hobart');
  assert(toHobart.edges.some(e => s.board.edges[e].ferry), 'the route uses the ferry lane');
  lay(toHobart.edges);
  equal([s.baron, s.links[0], seats(s, 0)], [0, 3, 2]);

  s.buildings[toHobart.corners[1]] = { owner: 1, kind: 'station' };
  updateTitles(s);
  equal([s.baron, s.links[0]], [null, 2], 'a rival station cuts the line');
});

test('reaching the target starts a final round that runs to the last seat', () => {
  let s = rollSafe(founded(3));
  s.config = { ...s.config, targetSeats: 3 };
  setHand(s, 0, COSTS.city);
  s = act(s, 'buildCity', { vertex: citySpots(s, 0)[0] });
  equal([s.phase, s.finalRound, seats(s, 0)], ['main', 0, 3], 'the leader plays on');
  s = act(s, 'endTurn');
  s = act(rollSafe(s), 'endTurn');
  equal([s.phase, s.current], ['roll', 2]);
  s = act(rollSafe(s), 'endTurn');
  equal([s.phase, s.winner], ['over', 0]);
  throws(() => act(s, 'roll'), /game is over/);
});

test('the last seat wins at once, and can overtake in the final round', () => {
  let s = rollSafe(founded(3));
  s.config = { ...s.config, targetSeats: 3 };
  setHand(s, 0, COSTS.city);
  s = act(act(s, 'buildCity', { vertex: citySpots(s, 0)[0] }), 'endTurn');
  s = act(rollSafe(s), 'endTurn');
  s = rollSafe(s);
  const [first, second] = citySpots(s, 2);
  setHand(s, 2, COSTS.city);
  s = act(s, 'buildCity', { vertex: first });
  equal(s.phase, 'main', 'drawing level does not end the round early');
  setHand(s, 2, COSTS.city);
  s = act(s, 'buildCity', { vertex: second });
  s = act(s, 'endTurn');
  equal([s.phase, s.winner], ['over', 2]);
  assert(seats(s, 2) > seats(s, 0), 'two cities beat one');

  let t = rollSafe(founded(3));
  t = { ...t, current: 2, config: { ...t.config, targetSeats: 3 } };
  setHand(t, 2, COSTS.city);
  t = act(t, 'buildCity', { vertex: citySpots(t, 2)[0] });
  equal([t.phase, t.winner], ['over', 2], 'nobody is left to play');
});

test('a tie on seats goes to the bigger hand', () => {
  let s = rollSafe(founded(3));
  s.config = { ...s.config, targetSeats: 3 };
  setHand(s, 0, COSTS.city);
  s = act(act(s, 'buildCity', { vertex: citySpots(s, 0)[0] }), 'endTurn');
  s = rollSafe(s);
  setHand(s, 1, { ...COSTS.city, gold: 4 });
  s = act(act(s, 'buildCity', { vertex: citySpots(s, 1)[0] }), 'endTurn');
  clearHands(s);
  setHand(s, 1, { gold: 3 });
  s = rollWhere(s, n => n === 2 || n === 12);
  const before = s.players.map(p => handSize(p.hand));
  s = act(s, 'endTurn');
  equal(s.phase, 'over');
  assert(before[1] > before[0], 'P1 holds more cards');
  equal([seats(s, 0), seats(s, 1), s.winner], [3, 3, 1]);
});

test('the state is plain JSON and replays identically', () => {
  const s = founded(4);
  equal(applyAction(copy(s), { type: 'roll' }), applyAction(s, { type: 'roll' }));
  const before = JSON.stringify(s);
  applyAction(s, { type: 'roll' });
  equal(JSON.stringify(s), before, 'applyAction does not change its input');
});
