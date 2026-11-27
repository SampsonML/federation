import { test, assert, equal } from './harness.js';
import { createGame, applyAction, pieceCounts } from '../src/engine/game.js';
import { chooseAction } from '../src/engine/bot.js';
import { seats, presence } from '../src/engine/titles.js';
import { RESOURCES, LIMITS, MIN_PREMIER_PRESENCE } from '../src/engine/rules.js';

/** Things that must hold at every point of every game. */
function check(s) {
  for (const p of s.players) {
    for (const r of RESOURCES) assert(Number.isInteger(p.hand[r]) && p.hand[r] >= 0, `bad ${r} count`);
    const n = pieceCounts(s, p.id);
    assert(n.track <= LIMITS.track && n.station <= LIMITS.station && n.city <= LIMITS.city, 'piece limit broken');
  }
  for (const v in s.buildings) {
    assert(!s.board.vertices[v].adj.some(u => s.buildings[u]), 'two buildings on neighbouring corners');
  }
  const pres = presence(s);
  for (const code of s.board.states) {
    const holder = s.premiers[code];
    if (holder === null) continue;
    assert(pres[code][holder] >= MIN_PREMIER_PRESENCE, 'Premier without enough presence');
    assert(pres[code][holder] === Math.max(...pres[code]), 'Premier is not in the lead');
  }
  assert(s.board.hexes[s.emu].terrain !== 'uluru', 'emus on Uluru');
}

const SETUPS = [
  [3, 'compact', 'true'], [4, 'compact', 'shuffled'], [5, 'grand', 'true'],
  [6, 'grand', 'shuffled'], [6, 'compact', 'true'], [3, 'grand', 'true'],
];

for (const [n, mapId, mode] of SETUPS) {
  test(`bots finish ${n}-player games on the ${mapId} map (${mode}) within the rules`, () => {
    let turns = 0;
    for (let game = 0; game < 25; game++) {
      let s = createGame({
        mapId, mode, seed: 77 + game * 1013 + n, targetSeats: n >= 5 ? 12 : 10,
        players: [...Array(n).keys()].map(i => ({ name: `Bot ${i}`, color: '#000', isBot: true })),
      });
      for (let step = 0; s.phase !== 'over'; step++) {
        s = applyAction(s, chooseAction(s));
        if (step % 20 === 0) check(s);
        assert(s.turn < 400, 'a game ran past 400 turns');
      }
      check(s);
      const best = Math.max(...s.players.map(p => seats(s, p.id)));
      equal(seats(s, s.winner), best, 'the winner has the most seats');
      // The leader can lose a title during the final round, so the winning score may
      // dip below the target; what must be true is that someone reached it.
      assert(s.finalRound !== null, 'somebody reached the target');
      turns += s.turn;
    }
    assert(turns / 25 > 25 && turns / 25 < 120, `unusual game length: ${turns / 25} turns`);
  });
}
