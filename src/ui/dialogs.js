// Everything that appears over the board: trading, discarding, stealing, passing the
// device, the rules, the menu and the final result.

import {
  RESOURCES, RESOURCE_LABEL, COSTS, HAND_LIMIT, LIMITS, handSize, bundleSize, canAfford,
  BARON_SEATS, MIN_BARON_PORTS, MIN_PREMIER_PRESENCE,
} from '../engine/rules.js';
import { bankRate, describeBundle } from '../engine/game.js';
import { seatBreakdown } from '../engine/titles.js';
import { resIcon } from './icons.js';
import { esc, plural } from './util.js';

const shell = (cls, body) => `<div class="scrim"><div class="dialog ${cls}" role="dialog" aria-modal="true">${body}</div></div>`;
const nameTag = p => `<b class="name" style="--c:${p.color}">${esc(p.name)}</b>`;
const costLine = cost => RESOURCES.filter(r => cost[r]).map(r => `${cost[r]} ${resIcon(r, 16)}`).join(' ');

function stepper(act, side, r, value, max) {
  return `<div class="stepper res-${r}">${resIcon(r, 22)}<span class="rname">${RESOURCE_LABEL[r]}</span>
    <button data-act="${act}" data-side="${side}" data-res="${r}" data-by="-1" ${value <= 0 ? 'disabled' : ''} aria-label="Fewer ${r}">−</button>
    <b>${value}</b>
    <button data-act="${act}" data-side="${side}" data-res="${r}" data-by="1" ${value >= max ? 'disabled' : ''} aria-label="More ${r}">+</button></div>`;
}

export function tradeDialog(game, d) {
  const me = game.players[game.current];
  const others = game.players.filter(p => p.id !== me.id);

  if (d.stage === 'confirm') {
    const partner = game.players[d.partner];
    const able = canAfford(partner.hand, d.get);
    return shell('trade', `<h2>${nameTag(partner)}, do you accept?</h2>
      <p class="offer">${nameTag(me)} gives you <b>${describeBundle(d.give)}</b><br>for your <b>${describeBundle(d.get)}</b>.</p>
      ${able ? '' : '<p class="warn">You do not hold those cards.</p>'}
      <div class="row"><button class="primary" data-act="acceptTrade" ${able ? '' : 'disabled'}>Accept</button>
      <button data-act="declineTrade">Decline</button></div>`);
  }

  const tabs = `<div class="tabs">
    <button class="${d.tab === 'bank' ? 'on' : ''}" data-act="tradeTab" data-tab="bank">Bank and ports</button>
    <button class="${d.tab === 'player' ? 'on' : ''}" data-act="tradeTab" data-tab="player">Other players</button></div>`;

  let body;
  if (d.tab === 'bank') {
    const give = RESOURCES.map(r => {
      const rate = bankRate(game, me.id, r), ok = me.hand[r] >= rate;
      return `<button class="chip res-${r}${d.bankGive === r ? ' on' : ''}" data-act="bankGive" data-res="${r}" ${ok ? '' : 'disabled'}>
        ${resIcon(r, 24)}<b>${rate} ${RESOURCE_LABEL[r]}</b><small>you have ${me.hand[r]}</small></button>`;
    }).join('');
    const get = RESOURCES.map(r =>
      `<button class="chip res-${r}${d.bankGet === r ? ' on' : ''}" data-act="bankGet" data-res="${r}" ${d.bankGive === r ? 'disabled' : ''}>
        ${resIcon(r, 24)}<b>1 ${RESOURCE_LABEL[r]}</b></button>`).join('');
    const ready = d.bankGive && d.bankGet && d.bankGive !== d.bankGet;
    body = `<h3>You give</h3><div class="chips">${give}</div>
      <h3>You get</h3><div class="chips">${get}</div>
      <p class="fine">The bank takes 4 of a kind for 1 card. A port you have built on takes 3, or 2 of its own resource. Gold always trades 2 for 1.</p>
      <div class="row"><button class="primary" data-act="bankTrade" ${ready ? '' : 'disabled'}>
        ${ready ? `Trade ${bankRate(game, me.id, d.bankGive)} ${d.bankGive} for 1 ${d.bankGet}` : 'Pick what to give and get'}</button>
        <button data-act="closeDialog">Done</button></div>`;
  } else {
    const partners = others.map(p =>
      `<button class="chip who${d.partner === p.id ? ' on' : ''}" data-act="partner" data-id="${p.id}" style="--c:${p.color}">
        <span class="swatch"></span><b>${esc(p.name)}</b><small>${plural(handSize(p.hand), 'card')}</small></button>`).join('');
    const give = RESOURCES.map(r => stepper('offer', 'give', r, d.give[r], me.hand[r])).join('');
    const get = RESOURCES.map(r => stepper('offer', 'get', r, d.get[r], 9)).join('');
    const ready = d.partner !== null && bundleSize(d.give) > 0 && bundleSize(d.get) > 0 && !RESOURCES.some(r => d.give[r] && d.get[r]);
    body = `<h3>Trade with</h3><div class="chips">${partners}</div>
      <div class="two"><div><h3>You give</h3>${give}</div><div><h3>You get</h3>${get}</div></div>
      ${d.message ? `<p class="warn">${esc(d.message)}</p>` : ''}
      <div class="row"><button class="primary" data-act="proposeTrade" ${ready ? '' : 'disabled'}>
        ${d.partner !== null ? `Offer to ${esc(game.players[d.partner].name)}` : 'Choose a player'}</button>
        <button data-act="closeDialog">Done</button></div>`;
  }
  return shell('trade', `<h2>Trade</h2>${tabs}${body}`);
}

export function discardDialog(game, cards) {
  const me = game.players[game.current];
  const need = handSize(me.hand) - HAND_LIMIT, chosen = bundleSize(cards);
  const rows = RESOURCES.filter(r => me.hand[r]).map(r => stepper('discardStep', 'cards', r, cards[r], Math.min(me.hand[r], cards[r] + need - chosen))).join('');
  return shell('discard', `<h2>Too many cards</h2>
    <p>${nameTag(me)}, you may keep ${HAND_LIMIT} cards at the end of your turn. Discard ${need}.</p>
    ${rows}
    <div class="row"><button class="primary" data-act="discard" ${chosen === need ? '' : 'disabled'}>
      ${chosen === need ? `Discard ${need}` : `Choose ${need - chosen} more`}</button></div>`);
}

export function stealDialog(game) {
  const options = game.stealFrom.map(id => {
    const p = game.players[id];
    return `<button class="chip who" data-act="steal" data-id="${id}" style="--c:${p.color}">
      <span class="swatch"></span><b>${esc(p.name)}</b><small>${plural(handSize(p.hand), 'card')}</small></button>`;
  }).join('');
  return shell('steal', `<h2>Take a card</h2><p>The emus scatter everyone's stores. Whose card do you take?</p><div class="chips">${options}</div>`);
}

export function coverDialog(game) {
  const p = game.players[game.current];
  return `<div class="scrim solid"><div class="dialog cover">
    <p class="eyebrow">Next turn</p><h2>Pass the device to ${nameTag(p)}</h2>
    <button class="primary big" data-act="takeDevice">I am ${esc(p.name)}: show my cards</button></div></div>`;
}

export function overDialog(game) {
  const rows = game.players
    .map(p => ({ p, b: seatBreakdown(game, p.id) }))
    .sort((a, b) => (b.p.id === game.winner) - (a.p.id === game.winner) || b.b.total - a.b.total)
    .map(({ p, b }) => `<tr class="${p.id === game.winner ? 'won' : ''}">
      <td>${nameTag(p)}</td><td>${b.stations}</td><td>${b.cities}</td>
      <td>${b.premierOf.join(' ') || '—'}</td><td>${b.baron ? 'Yes' : '—'}</td><td class="total">${b.total}</td></tr>`).join('');
  const w = game.players[game.winner];
  return shell('over', `<p class="eyebrow">Federation, after ${game.turn} turns</p>
    <h2>${nameTag(w)} forms the first government</h2>
    <table class="standings"><thead><tr><th>Player</th><th>Stations</th><th>Cities</th><th>Premier of</th><th>Rail Baron</th><th>Seats</th></tr></thead>
    <tbody>${rows}</tbody></table>
    <div class="row"><button class="primary" data-act="newGame">New game</button><button data-act="viewBoard">Look at the board</button></div>`);
}

export function menuDialog(game) {
  return shell('menu', `<h2>Menu</h2>
    <p class="fine">Map: ${esc(game.board.name)}, ${game.config.mode === 'shuffled' ? 'shuffled terrain' : 'true Australia'}. Map code <code>${game.config.seed}</code>.</p>
    <p class="fine">The game saves itself in this browser after every move.</p>
    <div class="col"><button data-act="closeDialog" class="primary">Back to the game</button>
    <button data-act="openRules">Rules</button>
    <button data-act="newGame">Abandon and start a new game</button></div>`);
}

export function rulesDialog(target) {
  return shell('rules', `<h2>How to play Federation</h2>
    <div class="rules-body">
    <p>It is the 1890s. You are opening up the continent with stations and rail, and the colonies are about to federate.
    <b>Reach ${target} seats</b> on your turn to start the final round; when the round ends, whoever holds the most seats forms the first federal government.</p>

    <h3>Seats</h3>
    <ul><li>Each <b>station</b>: 1 seat. Each <b>city</b>: 2 seats.</li>
    <li><b>Premier</b> of a state: 1 seat. You need the most presence there (station 1, city 2) and at least ${MIN_PREMIER_PRESENCE}. A building on a border counts in every state it touches. A title only moves when someone beats the holder outright.</li>
    <li><b>Rail Baron</b>: ${BARON_SEATS} seats for the single line of track that links the most ports (at least ${MIN_BARON_PORTS}). A rival's building on your line cuts it there.</li></ul>

    <h3>Founding round</h3>
    <p>In turn order, everyone places a station on any free corner and a track beside it. Then everyone does it again in reverse order,
    and collects one card from each hex around that second station. Buildings must always be at least two corners apart.</p>

    <h3>Your turn</h3>
    <ol><li><b>Roll.</b> Every hex showing that number pays out its resource: 1 card per station on its corners, 2 per city.</li>
    <li><b>Build and trade</b>, in any order, as often as you can afford.</li>
    <li><b>End your turn.</b> You may keep ${HAND_LIMIT} cards; discard any more.</li></ol>

    <h3>Costs</h3>
    <table class="costs">
      <tr><td>Track or ferry lane</td><td>${costLine(COSTS.track)}</td><td>Must join your own track or buildings. ${LIMITS.track} pieces.</td></tr>
      <tr><td>Station</td><td>${costLine(COSTS.station)}</td><td>On your track, two corners from any building. ${LIMITS.station} at once.</td></tr>
      <tr><td>City</td><td>${costLine(COSTS.city)}</td><td>Replaces one of your stations. ${LIMITS.city} pieces.</td></tr>
      <tr><td>Hire drovers</td><td>${costLine(COSTS.drovers)}</td><td>Move the emu mob. Once per turn.</td></tr>
    </table>

    <h3>The emu mob</h3>
    <p>Roll a <b>7</b> and the mob stampedes: you move it to any other hex (never Uluru). Where it lands it <b>eats wheat</b>,
    1 card from the owner of each station on that hex and 2 for each city, and you take one random card from a rival built there.
    While the mob stays, that hex produces nothing. Hiring drovers moves the mob the same way, but you take no card.</p>

    <h3>Trading</h3>
    <ul><li><b>Bank:</b> 4 of one resource for 1 of another.</li>
    <li><b>Ports:</b> with a building on a port corner you trade 3 for 1, or 2 for 1 in that port's own resource.</li>
    <li><b>Gold</b> buys anything: 2 gold for 1 card, anywhere.</li>
    <li><b>Players:</b> any swap the two of you agree on, during your turn.</li></ul>

    <h3>The land</h3>
    <p>Forest gives timber, pasture wool, wheatfields wheat, ranges ore and goldfields gold. Deserts and Uluru give nothing,
    so the coast is rich in food and timber while the ore and gold lie inland. Tasmania is reached by the Bass Strait ferry lane, which is built like track.</p>
    </div>
    <div class="row"><button class="primary" data-act="closeDialog">Got it</button></div>`);
}

export function confirmNewDialog() {
  return shell('confirm', `<h2>Start a new game?</h2><p>The game in progress will be lost.</p>
    <div class="row"><button class="primary" data-act="confirmNew">New game</button><button data-act="closeDialog">Keep playing</button></div>`);
}
