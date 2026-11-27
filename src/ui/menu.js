// The new-game screen.

import { MAPS, defaultMapFor, landCount } from '../engine/maps.js';
import { MIN_PLAYERS, MAX_PLAYERS } from '../engine/rules.js';
import { PLAYER_COLORS, DEFAULT_NAMES } from './theme.js';
import { esc } from './util.js';

export const defaultMenu = () => ({
  count: 4,
  players: DEFAULT_NAMES.map((name, i) => ({ name, isBot: i > 0 })),
  map: 'auto',
  mode: 'true',
  target: 'auto',
  seed: '',
  hideHands: true,
});

export const autoTarget = count => (count >= 5 ? 12 : 10);

const choice = (act, value, current, label, sub = '') =>
  `<button class="choice${value === current ? ' on' : ''}" data-act="${act}" data-value="${value}"><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

export function renderMenu(menu, hasSave) {
  const counts = [];
  for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) counts.push(choice('setCount', n, menu.count, n));
  const players = menu.players.slice(0, menu.count).map((p, i) =>
    `<li style="--c:${PLAYER_COLORS[i].hex}"><span class="swatch" title="${PLAYER_COLORS[i].name}"></span>
      <input type="text" maxlength="14" value="${esc(p.name)}" data-bind="name" data-id="${i}" aria-label="Name of player ${i + 1}">
      <button class="toggle${p.isBot ? '' : ' on'}" data-act="setBot" data-id="${i}" data-value="0">Human</button>
      <button class="toggle${p.isBot ? ' on' : ''}" data-act="setBot" data-id="${i}" data-value="1">Bot</button></li>`).join('');
  const auto = MAPS[defaultMapFor(menu.count)];
  return `<div class="menu-screen"><div class="menu-card">
    <header><h1>Federation</h1>
    <p class="tag">Stations, rail and one very hungry mob of emus. A hex game for ${MIN_PLAYERS} to ${MAX_PLAYERS} players on a map of Australia.</p></header>

    ${hasSave ? `<button class="primary big" data-act="resume">Resume saved game</button>` : ''}

    <section><h2>Players</h2><div class="choices">${counts.join('')}</div>
    <ul class="menu-players">${players}</ul>
    <p class="fine">Humans share this device and take turns. Bots play themselves.</p></section>

    <section><h2>Map</h2><div class="choices">
      ${choice('setMap', 'auto', menu.map, 'Auto', `${auto.name} for ${menu.count}`)}
      ${choice('setMap', 'compact', menu.map, MAPS.compact.name, `${landCount('compact')} hexes`)}
      ${choice('setMap', 'grand', menu.map, MAPS.grand.name, `${landCount('grand')} hexes`)}</div>
    <div class="choices">
      ${choice('setMode', 'true', menu.mode, 'True Australia', 'real geography')}
      ${choice('setMode', 'shuffled', menu.mode, 'Shuffled', 'same coast, random land')}</div></section>

    <section><h2>Seats to win</h2><div class="choices">
      ${choice('setTarget', 'auto', menu.target, 'Auto', `${autoTarget(menu.count)} seats`)}
      ${[8, 10, 12, 14].map(n => choice('setTarget', n, menu.target, n)).join('')}</div></section>

    <section class="extras">
      <label><input type="checkbox" data-bind="hideHands" ${menu.hideHands ? 'checked' : ''}> Hide cards when the device changes hands</label>
      <label>Map code <input type="text" maxlength="24" value="${esc(menu.seed)}" data-bind="seed" placeholder="blank for a random map"></label>
    </section>

    <button class="primary big" data-act="start">Start game</button>
    <button class="ghost" data-act="openRules">How to play</button>
  </div></div>`;
}
