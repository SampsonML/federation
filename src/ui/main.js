// The app shell: holds the UI state, turns clicks into game actions, runs the bots
// and keeps the game saved in this browser.

import {
  createGame, applyAction, GameError, stationSpots, trackSpots, foundingTrackSpots, citySpots, emuSpots, whyNot,
} from '../engine/game.js';
import { chooseAction, botAcceptsTrade } from '../engine/bot.js';
import { defaultMapFor } from '../engine/maps.js';
import { hashSeed } from '../engine/rng.js';
import { HAND_LIMIT, emptyHand, handSize, bundleSize } from '../engine/rules.js';
import { renderBoard } from './board-view.js';
import { renderTopbar, renderSide } from './panels.js';
import * as dialogs from './dialogs.js';
import { renderMenu, defaultMenu, autoTarget } from './menu.js';
import { PLAYER_COLORS, DEFAULT_NAMES } from './theme.js';
import { esc } from './util.js';

const SAVE_KEY = 'federation.save.v1';
const root = document.getElementById('app');

const ui = {
  screen: 'menu',
  menu: defaultMenu(),
  game: null,
  mode: null,        // what the player is placing: 'track' | 'station' | 'city'
  dialog: null,      // { type: 'trade' | 'rules' | 'menu' | 'confirm', ... }
  discard: emptyHand(),
  seenBy: null,      // the human who last took the device; only their cards are shown
  hideHands: true,
  fast: false,
  overSeen: false,
  toast: null,
  highlight: null,   // state code hovered in the side panel
};

// ---------------------------------------------------------------- saving

function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    return data && data.game && data.game.v === 1 ? data : null;
  } catch {
    return null;
  }
}

function save() {
  try {
    if (ui.game) localStorage.setItem(SAVE_KEY, JSON.stringify({ game: ui.game, seenBy: ui.seenBy, hideHands: ui.hideHands }));
    else localStorage.removeItem(SAVE_KEY);
  } catch {
    // Private browsing or a full disk: the game still works, it just is not saved.
  }
}

// ---------------------------------------------------------------- what the screen shows

function viewOf() {
  const g = ui.game, actor = g.current, me = g.players[actor];
  const humans = g.players.filter(p => !p.isBot);
  const over = g.phase === 'over';
  const shared = humans.length > 1 && ui.hideHands && g.phase !== 'setup';

  // On a shared device a human only sees cards after taking the device.
  if (!me.isBot && !shared) ui.seenBy = actor;
  const cover = !over && !me.isBot && shared && ui.seenBy !== actor;
  const confirming = ui.dialog && ui.dialog.type === 'trade' && ui.dialog.stage === 'confirm';

  let viewer = null;
  if (humans.length === 1) viewer = humans[0].id;
  else if (humans.length > 1) viewer = me.isBot ? ui.seenBy : cover ? null : actor;
  if (confirming && ui.hideHands) viewer = null;

  const canAct = !over && !me.isBot && !cover;
  const targets = { vertices: [], edges: [], hexes: [] };
  if (canAct && !ui.dialog) {
    if (g.phase === 'setup') {
      if (g.setup.step === 'station') targets.vertices = stationSpots(g, actor, true);
      else targets.edges = foundingTrackSpots(g);
    } else if (g.phase === 'emu') {
      targets.hexes = emuSpots(g);
    } else if (g.phase === 'main') {
      if (ui.mode === 'track') targets.edges = trackSpots(g, actor);
      if (ui.mode === 'station') targets.vertices = stationSpots(g, actor);
      if (ui.mode === 'city') targets.vertices = citySpots(g, actor);
    }
  }
  return { actor, cover, viewer, canAct, targets, mode: ui.mode, humans: humans.length, fast: ui.fast, actorColor: me.color };
}

function overlay(g, view) {
  const d = ui.dialog;
  if (d && d.type === 'rules') return dialogs.rulesDialog(g.config.targetSeats);
  if (d && d.type === 'menu') return dialogs.menuDialog(g);
  if (d && d.type === 'confirm') return dialogs.confirmNewDialog();
  if (g.phase === 'over') return ui.overSeen ? '' : dialogs.overDialog(g);
  if (view.cover) return dialogs.coverDialog(g);
  if (d && d.type === 'trade') return dialogs.tradeDialog(g, d);
  if (view.canAct && g.phase === 'steal') return dialogs.stealDialog(g);
  if (view.canAct && g.phase === 'discard') return dialogs.discardDialog(g, ui.discard);
  return '';
}

const toastHtml = () => (ui.toast ? `<div class="toast" role="status">${esc(ui.toast)}</div>` : '');

let shown = null;
const painted = {};
function put(id, html) {
  if (painted[id] === html) return;
  painted[id] = html;
  document.getElementById(id).innerHTML = html;
}

function render() {
  if (shown !== ui.screen) {
    shown = ui.screen;
    for (const id in painted) delete painted[id];
    root.innerHTML = ui.screen === 'menu'
      ? '<div id="menu"></div><div id="overlay"></div>'
      : '<div class="game"><header id="top" class="topbar"></header><div class="table">' +
        '<section id="board" class="board-wrap"></section><aside id="side" class="side"></aside></div></div><div id="overlay"></div>';
  }
  if (ui.screen === 'menu') {
    put('menu', renderMenu(ui.menu, !!readSave()));
    const target = ui.menu.target === 'auto' ? autoTarget(ui.menu.count) : ui.menu.target;
    put('overlay', (ui.dialog && ui.dialog.type === 'rules' ? dialogs.rulesDialog(target) : '') + toastHtml());
    return;
  }
  const g = ui.game, view = viewOf();
  put('top', renderTopbar(g, view));
  put('board', renderBoard(g, view));
  put('side', renderSide(g, view));
  put('overlay', overlay(g, view) + toastHtml());
  applyHighlight();
  scheduleBot();
}

function applyHighlight() {
  const svg = document.querySelector('svg.board');
  if (!svg) return;
  if (ui.highlight) svg.setAttribute('data-hl', ui.highlight);
  else svg.removeAttribute('data-hl');
}

let toastTimer = null;
function toast(text) {
  ui.toast = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast = null; render(); }, 3200);
}

// ---------------------------------------------------------------- playing

/** Apply a game action; an illegal one becomes a toast instead of an error. */
function dispatch(action) {
  try {
    ui.game = applyAction(ui.game, action);
  } catch (err) {
    if (!(err instanceof GameError)) throw err;
    toast(err.message);
    return false;
  }
  if (ui.game.phase !== 'main') ui.mode = null;
  save();
  return true;
}

let botTimer = null;
function scheduleBot() {
  clearTimeout(botTimer);
  const g = ui.game;
  if (ui.screen !== 'game' || !g || g.phase === 'over' || !g.players[g.current].isBot) return;
  if (ui.dialog) return; // reading the rules or the menu pauses the bots
  botTimer = setTimeout(botStep, ui.fast ? 70 : 560);
}

function botStep() {
  const g = ui.game;
  if (ui.screen !== 'game' || !g || g.phase === 'over' || !g.players[g.current].isBot) return;
  try {
    ui.game = applyAction(g, chooseAction(g));
  } catch (err) {
    if (!(err instanceof GameError) || g.phase !== 'main') throw err;
    ui.game = applyAction(g, { type: 'endTurn' }); // never leave a bot stuck mid-turn
  }
  save();
  render();
}

function startGame() {
  const m = ui.menu, n = m.count;
  const players = m.players.slice(0, n).map((p, i) => ({
    name: p.name.trim() || DEFAULT_NAMES[i], color: PLAYER_COLORS[i].hex, isBot: p.isBot,
  }));
  const code = m.seed.trim();
  const seed = !code ? randomSeed() : /^\d{1,10}$/.test(code) ? Number(code) >>> 0 : hashSeed(code);
  ui.game = createGame({
    mapId: m.map === 'auto' ? defaultMapFor(n) : m.map,
    mode: m.mode,
    seed,
    targetSeats: m.target === 'auto' ? autoTarget(n) : m.target,
    players,
  });
  Object.assign(ui, { screen: 'game', mode: null, dialog: null, seenBy: null, hideHands: m.hideHands, overSeen: false });
  save();
}

function randomSeed() {
  if (globalThis.crypto && crypto.getRandomValues) return crypto.getRandomValues(new Uint32Array(1))[0];
  return Math.floor(Math.random() * 4294967296);
}

function toMenu() {
  clearTimeout(botTimer);
  Object.assign(ui, { screen: 'menu', game: null, mode: null, dialog: null });
  save();
}

const newTrade = () => ({
  type: 'trade', tab: 'bank', stage: 'edit', bankGive: null, bankGet: null,
  partner: null, give: emptyHand(), get: emptyHand(), message: '',
});

/** Is it a human's move, with the board theirs to click? */
const humanToMove = () => ui.screen === 'game' && viewOf().canAct;

// Click handlers, named by the data-act attribute of the element clicked.
const actions = {
  // New-game screen
  setCount: d => { ui.menu.count = Number(d.value); },
  setBot: d => { ui.menu.players[Number(d.id)].isBot = d.value === '1'; },
  setMap: d => { ui.menu.map = d.value; },
  setMode: d => { ui.menu.mode = d.value; },
  setTarget: d => { ui.menu.target = d.value === 'auto' ? 'auto' : Number(d.value); },
  start: startGame,
  resume: () => {
    const data = readSave();
    if (!data) return;
    Object.assign(ui, { screen: 'game', game: data.game, seenBy: data.seenBy, hideHands: data.hideHands !== false, mode: null, dialog: null, overSeen: false });
  },

  // Top bar and menus
  speed: () => { ui.fast = !ui.fast; },
  openRules: () => { ui.dialog = { type: 'rules' }; },
  openMenu: () => { ui.dialog = { type: 'menu' }; },
  closeDialog: () => { ui.dialog = null; },
  newGame: () => {
    if (ui.game && ui.game.phase !== 'over') ui.dialog = { type: 'confirm' };
    else toMenu();
  },
  confirmNew: toMenu,
  viewBoard: () => { ui.overSeen = true; },
  takeDevice: () => { ui.seenBy = ui.game.current; },

  // Turn actions
  roll: () => { if (humanToMove()) dispatch({ type: 'roll' }); },
  endTurn: () => {
    if (!humanToMove()) return;
    ui.discard = emptyHand();
    ui.mode = null;
    dispatch({ type: 'endTurn' });
  },
  mode: d => {
    if (!humanToMove()) return;
    const why = whyNot(ui.game, d.what);
    if (why) toast(why);
    else ui.mode = ui.mode === d.what ? null : d.what;
  },
  drovers: () => {
    if (!humanToMove()) return;
    const why = whyNot(ui.game, 'drovers');
    if (why) toast(why);
    else dispatch({ type: 'hireDrovers' });
  },
  steal: d => { if (humanToMove()) dispatch({ type: 'steal', victim: Number(d.id) }); },

  // Board targets
  vertex: d => {
    if (!humanToMove()) return;
    const vertex = Number(d.id), g = ui.game;
    if (g.phase === 'setup') dispatch({ type: 'placeStation', vertex });
    else if (ui.mode === 'station' && dispatch({ type: 'buildStation', vertex })) ui.mode = null;
    else if (ui.mode === 'city' && dispatch({ type: 'buildCity', vertex })) ui.mode = null;
  },
  edge: d => {
    if (!humanToMove()) return;
    const edge = Number(d.id);
    if (ui.game.phase === 'setup') dispatch({ type: 'placeTrack', edge });
    else if (ui.mode === 'track' && dispatch({ type: 'buildTrack', edge }) && whyNot(ui.game, 'track')) ui.mode = null;
  },
  hex: d => { if (humanToMove()) dispatch({ type: 'moveEmu', hex: Number(d.id) }); },

  // Trading
  openTrade: () => { if (humanToMove() && ui.game.phase === 'main') { ui.mode = null; ui.dialog = newTrade(); } },
  tradeTab: d => { ui.dialog.tab = d.tab; ui.dialog.message = ''; },
  bankGive: d => {
    ui.dialog.bankGive = d.res;
    if (ui.dialog.bankGet === d.res) ui.dialog.bankGet = null;
  },
  bankGet: d => { ui.dialog.bankGet = d.res; },
  bankTrade: () => {
    const t = ui.dialog;
    if (dispatch({ type: 'bankTrade', give: t.bankGive, get: t.bankGet })) t.bankGet = null;
  },
  partner: d => { ui.dialog.partner = Number(d.id); ui.dialog.message = ''; },
  offer: d => {
    const t = ui.dialog, side = t[d.side], other = t[d.side === 'give' ? 'get' : 'give'];
    const max = d.side === 'give' ? ui.game.players[ui.game.current].hand[d.res] : 9;
    side[d.res] = Math.max(0, Math.min(max, side[d.res] + Number(d.by)));
    if (side[d.res]) other[d.res] = 0; // a resource cannot be on both sides
    t.message = '';
  },
  proposeTrade: () => {
    const t = ui.dialog, g = ui.game, partner = g.players[t.partner];
    if (!partner) return;
    if (!partner.isBot) { t.stage = 'confirm'; return; }
    if (botAcceptsTrade(g, partner.id, t.give, t.get) &&
        dispatch({ type: 'playerTrade', partner: partner.id, give: t.give, get: t.get })) {
      Object.assign(t, { give: emptyHand(), get: emptyHand(), message: `${partner.name} accepts.` });
    } else {
      t.message = `${partner.name} declines.`;
    }
  },
  acceptTrade: () => {
    const t = ui.dialog, name = ui.game.players[t.partner].name;
    const done = dispatch({ type: 'playerTrade', partner: t.partner, give: t.give, get: t.get });
    Object.assign(t, { stage: 'edit', message: done ? `${name} accepted.` : `${name} could not make that trade.` });
    if (done) Object.assign(t, { give: emptyHand(), get: emptyHand() });
  },
  declineTrade: () => {
    Object.assign(ui.dialog, { stage: 'edit', message: `${ui.game.players[ui.dialog.partner].name} declined.` });
  },

  // Discarding
  discardStep: d => {
    const hand = ui.game.players[ui.game.current].hand;
    const need = handSize(hand) - HAND_LIMIT, r = d.res;
    const next = ui.discard[r] + Number(d.by);
    if (next < 0 || next > hand[r] || bundleSize(ui.discard) + Number(d.by) > need) return;
    ui.discard[r] = next;
  },
  discard: () => { if (dispatch({ type: 'discard', cards: ui.discard })) ui.discard = emptyHand(); },
};

root.addEventListener('click', event => {
  const el = event.target.closest('[data-act]');
  if (!el || !root.contains(el) || el.disabled) return;
  const handler = actions[el.dataset.act];
  if (!handler) return;
  handler(el.dataset);
  render();
});

// Text and checkbox inputs update state without re-rendering, so typing keeps its focus.
root.addEventListener('input', event => {
  const el = event.target.closest('[data-bind]');
  if (!el) return;
  if (el.dataset.bind === 'name') ui.menu.players[Number(el.dataset.id)].name = el.value;
  if (el.dataset.bind === 'seed') ui.menu.seed = el.value;
  if (el.dataset.bind === 'hideHands') ui.menu.hideHands = el.checked;
});

// Hovering a state in the side panel picks out its hexes on the map.
root.addEventListener('mouseover', event => {
  const row = event.target.closest('[data-state]');
  const code = row ? row.dataset.state : null;
  if (code === ui.highlight) return;
  ui.highlight = code;
  applyHighlight();
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || ui.screen !== 'game') return;
  if (ui.dialog && !(ui.dialog.type === 'trade' && ui.dialog.stage === 'confirm')) ui.dialog = null;
  else ui.mode = null;
  render();
});

// A handle for tinkering from the browser console.
window.federation = { ui, dispatch: action => { const ok = dispatch(action); render(); return ok; }, render };

render();
