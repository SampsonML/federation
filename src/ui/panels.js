// The top bar and the side panel: players, the current prompt, your hand, actions,
// state premierships and the log.

import {
  RESOURCES, RESOURCE_LABEL, COSTS, HAND_LIMIT, STATES, handSize, MIN_PREMIER_PRESENCE, MIN_BARON_PORTS, BARON_SEATS,
} from '../engine/rules.js';
import { whyNot, bankRate, pieceCounts } from '../engine/game.js';
import { seatBreakdown, presence } from '../engine/titles.js';
import { resIcon, dieSvg } from './icons.js';
import { esc, plural } from './util.js';

export function renderTopbar(game, view) {
  const round = game.phase === 'setup' ? 'Founding round' : `Round ${Math.ceil(game.turn / game.players.length)}`;
  return `<div class="brand"><span class="brand-mark">Federation</span><span class="brand-sub">${round} · first to ${game.config.targetSeats} seats</span></div>
    <div class="top-actions">
      <button class="ghost" data-act="speed" title="How fast the computer players move">Bots: ${view.fast ? 'fast' : 'normal'}</button>
      <button class="ghost" data-act="openRules">Rules</button>
      <button class="ghost" data-act="openMenu">Menu</button>
    </div>`;
}

const costIcons = cost =>
  RESOURCES.map(r => resIcon(r, 16).repeat(cost[r] || 0)).join('');

function playerRows(game) {
  return game.players.map(p => {
    const b = seatBreakdown(game, p.id), counts = pieceCounts(game, p.id);
    const badges = b.premierOf.map(code => `<span class="badge" title="Premier of ${STATES[code]}: 1 seat">${code}</span>`).join('') +
      (b.baron ? `<span class="badge baron" title="Rail Baron: ${BARON_SEATS} seats">Rail</span>` : '');
    const turn = game.current === p.id && game.phase !== 'over';
    return `<li class="player${turn ? ' turn' : ''}" style="--c:${p.color}">
      <span class="swatch"></span>
      <span class="who"><b>${esc(p.name)}</b>${p.isBot ? '<i>bot</i>' : ''}${badges}</span>
      <span class="stat" title="${plural(counts.station, 'station')}, ${counts.city} ${counts.city === 1 ? 'city' : 'cities'}, ${counts.track} track, ${plural(game.links[p.id], 'port')} linked">${handSize(p.hand)} <small>${handSize(p.hand) === 1 ? 'card' : 'cards'}</small></span>
      <span class="seats" title="Seats">${b.total}</span>
    </li>`;
  }).join('');
}

function prompt(game, view) {
  const me = game.players[game.current], name = `<b style="--c:${me.color}" class="name">${esc(me.name)}</b>`;
  if (game.phase === 'over') return `${esc(game.players[game.winner].name)} forms the first federal government.`;
  if (me.isBot) return `${name} is taking a turn…`;
  if (view.cover) return `Pass the device to ${name}.`;
  switch (game.phase) {
    case 'setup':
      if (game.setup.step === 'track') return `${name}: lay a track from your new station.`;
      return game.setup.index >= game.players.length
        ? `${name}: place your second station. You collect a card from each hex it touches.`
        : `${name}: place your first station on any corner.`;
    case 'roll': return `${name}: roll the dice.`;
    case 'emu': return `${name}: move the emu mob. It eats wheat where it lands and stops that hex producing.`;
    case 'steal': return `${name}: choose who to take a card from.`;
    case 'discard': return `${name}: you hold more than ${HAND_LIMIT} cards. Choose what to discard.`;
    default:
      if (view.mode === 'track') return `${name}: choose where to lay track.`;
      if (view.mode === 'station') return `${name}: choose a corner for the station.`;
      if (view.mode === 'city') return `${name}: choose a station to upgrade.`;
      return `${name}: build, trade or end your turn.`;
  }
}

function handPanel(game, view) {
  if (view.viewer === null) {
    return `<div class="hand hidden-hand">${view.humans ? 'Hands are hidden while the device changes hands.' : 'Watching the computer players.'}</div>`;
  }
  const p = game.players[view.viewer];
  const total = handSize(p.hand);
  return `<div class="hand" style="--c:${p.color}">
    <div class="hand-head"><span>${esc(p.name)}'s cards</span><span class="${total > HAND_LIMIT ? 'over' : ''}">${total} / ${HAND_LIMIT}</span></div>
    <div class="cards">${RESOURCES.map(r => `<div class="card res-${r}${p.hand[r] ? '' : ' none'}" title="${RESOURCE_LABEL[r]}: the bank takes ${bankRate(game, p.id, r)} for 1 card">
      ${resIcon(r, 26)}<b>${p.hand[r]}</b><span>${RESOURCE_LABEL[r]}</span><small>${bankRate(game, p.id, r)}:1</small></div>`).join('')}</div>
  </div>`;
}

function actionPanel(game, view) {
  if (!view.canAct) return '';
  if (game.phase === 'roll') return `<div class="actions"><button class="primary big" data-act="roll">Roll the dice</button></div>`;
  if (game.phase !== 'main') return '';
  const build = (what, label) => {
    const why = whyNot(game, what);
    return `<button class="build${view.mode === what ? ' on' : ''}${why ? ' off' : ''}" data-act="mode" data-what="${what}" title="${esc(why || '')}">
      <span>${label}</span><span class="cost">${costIcons(COSTS[what])}</span></button>`;
  };
  const droversWhy = whyNot(game, 'drovers');
  return `<div class="actions">
    <div class="build-row">${build('track', 'Track')}${build('station', 'Station')}${build('city', 'City')}</div>
    <div class="build-row">
      <button class="build${droversWhy ? ' off' : ''}" data-act="drovers" title="${esc(droversWhy || 'Move the emu mob to a hex of your choice')}">
        <span>Hire drovers</span><span class="cost">${costIcons(COSTS.drovers)}</span></button>
      <button class="build" data-act="openTrade"><span>Trade</span><span class="cost hint">bank, ports, players</span></button>
    </div>
    <button class="primary" data-act="endTurn">End turn</button>
  </div>`;
}

function statesPanel(game) {
  const pres = presence(game);
  const rows = game.board.states.map(code => {
    const holder = game.premiers[code];
    const dots = game.players.map(p => pres[code][p.id]
      ? `<span class="pip" style="--c:${p.color}" title="${esc(p.name)}: ${pres[code][p.id]}">${pres[code][p.id]}</span>` : '').join('');
    return `<li data-state="${code}" class="${holder !== null ? 'held' : ''}" ${holder !== null ? `style="--c:${game.players[holder].color}"` : ''}>
      <span class="code">${code}</span><span class="sname">${STATES[code]}</span><span class="pips">${dots}</span>
      <span class="holder">${holder !== null ? esc(game.players[holder].name) : '—'}</span></li>`;
  }).join('');
  const baron = game.baron !== null
    ? `<b style="--c:${game.players[game.baron].color}" class="name">${esc(game.players[game.baron].name)}</b> links ${game.links[game.baron]} ports`
    : `vacant. Link ${MIN_BARON_PORTS} ports with one line of track`;
  return `<details class="panel" open><summary>Premiers and the Rail Baron</summary>
    <ul class="states">${rows}</ul>
    <p class="fine">Premier: most presence in a state, at least ${MIN_PREMIER_PRESENCE} (station 1, city 2). Worth 1 seat.</p>
    <p class="baron-line">Rail Baron (${BARON_SEATS} seats): ${baron}</p></details>`;
}

function logPanel(game) {
  const items = game.log.slice(-40).reverse().map(l => {
    const c = l.player !== null ? ` style="--c:${game.players[l.player].color}" class="by"` : '';
    return `<li${c}>${esc(l.text)}</li>`;
  }).join('');
  return `<details class="panel" open><summary>Log</summary><ul class="log">${items}</ul></details>`;
}

export function renderSide(game, view) {
  const dice = game.dice ? `<div class="dice">${dieSvg(game.dice[0])}${dieSvg(game.dice[1])}<span>${game.dice[0] + game.dice[1]}</span></div>` : '';
  const final = game.finalRound !== null && game.phase !== 'over'
    ? `<div class="final">Final round: ${esc(game.players[game.finalRound].name)} reached ${game.config.targetSeats} seats.</div>` : '';
  return `<ul class="players">${playerRows(game)}</ul>
    ${final}
    <div class="prompt">${dice}<p>${prompt(game, view)}</p></div>
    ${actionPanel(game, view)}
    ${handPanel(game, view)}
    ${statesPanel(game)}
    ${logPanel(game)}`;
}
