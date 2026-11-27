// Draws the board as one SVG string. Nothing here changes the game; clicks are picked up
// by main.js through the data-act attributes on the highlighted targets.

import { TERRAIN, STATES, pips } from '../engine/rules.js';
import { produces } from '../engine/board.js';
import { ICON, stationGlyph, cityGlyph, emuGlyph } from './icons.js';
import { TERRAIN_FILL, isDark } from './theme.js';
import { esc } from './util.js';

const S = 100; // pixels from a hex centre to its corners
const MARGIN = 1.05;

const DEFS = `<defs>
  <pattern id="waves" width="90" height="46" patternUnits="userSpaceOnUse">
    <path d="M0 14q11-9 22 0t22 0M46 37q11-9 22 0t22 0" fill="none" stroke="#fff" stroke-opacity=".13" stroke-width="2.5" stroke-linecap="round"/>
  </pattern>
</defs>`;

export function renderBoard(game, view) {
  const { board } = game;
  const V = board.vertices;
  const px = n => Math.round(n * S);
  const pt = v => `${px(v.x)},${px(v.y)}`;
  const poly = hex => hex.corners.map(c => pt(V[c])).join(' ');
  const bd = board.bounds;
  const box = [px(bd.minX - MARGIN), px(bd.minY - MARGIN), px(bd.maxX - bd.minX + 2 * MARGIN), px(bd.maxY - bd.minY + 2 * MARGIN)];
  const color = pid => game.players[pid].color;
  const o = [];

  o.push(`<svg class="board" viewBox="${box.join(' ')}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Hex map of Australia">`);
  o.push(DEFS);
  // The sea is drawn well past the map's own box so it fills a panel of any shape.
  const sea = `x="${box[0] - 4000}" y="${box[1] - 4000}" width="${box[2] + 8000}" height="${box[3] + 8000}"`;
  o.push(`<rect ${sea} fill="#34929f"/><rect ${sea} fill="url(#waves)"/>`);

  // Sea names and a compass.
  for (const l of board.labels) {
    const lines = l.text.split('\n'), size = Math.round(21 * l.size);
    o.push(`<text class="sea-name" x="${px(l.x)}" y="${px(l.y)}" font-size="${size}">` +
      lines.map((t, i) => `<tspan x="${px(l.x)}" dy="${i ? size * 1.15 : 0}">${esc(t)}</tspan>`).join('') + '</text>');
  }
  o.push(compass(box[0] + 105, box[1] + box[3] - 115));

  // Shallows and beach behind the land, then the land itself.
  const allHexes = board.hexes.map(h => `<polygon points="${poly(h)}"/>`).join('');
  o.push(`<g class="shallows">${allHexes}</g><g class="beach">${allHexes}</g>`);
  for (const hex of board.hexes) {
    const res = produces(hex);
    const about = `${hex.name}, ${STATES[hex.state]}: ${TERRAIN[hex.terrain].label}` +
      (res ? `, ${res} on a roll of ${hex.token}` : ', produces nothing');
    o.push(`<polygon class="hex" data-st="${hex.state}" points="${poly(hex)}" fill="${TERRAIN_FILL[hex.terrain]}"><title>${esc(about)}</title></polygon>`);
  }

  // State borders and coastline.
  for (const e of board.edges) {
    if (e.ferry) continue;
    const a = V[e.a], b = V[e.b];
    const line = `x1="${px(a.x)}" y1="${px(a.y)}" x2="${px(b.x)}" y2="${px(b.y)}"`;
    if (e.hexes.length === 1) o.push(`<line class="coast" ${line}/>`);
    else if (board.hexes[e.hexes[0]].state !== board.hexes[e.hexes[1]].state) o.push(`<line class="border" ${line}/>`);
  }

  for (const hex of board.hexes) o.push(hexContents(game, hex));

  // Ferry lanes.
  for (const f of board.ferries) {
    const e = board.edges[f.edge], a = V[e.a], b = V[e.b];
    o.push(`<line class="ferry-lane" x1="${px(a.x)}" y1="${px(a.y)}" x2="${px(b.x)}" y2="${px(b.y)}"/>`);
    if (game.tracks[e.id] === undefined) {
      const [north, south] = a.y < b.y ? [a, b] : [b, a];
      o.push(`<text class="ferry-name" x="${px(north.x + (south.x - north.x) * 0.7) + 13}" y="${px(north.y + (south.y - north.y) * 0.7) + 5}">ferry</text>`);
    }
  }

  // Ports.
  for (const port of board.ports) {
    const x = px(port.x), y = px(port.y);
    const piers = port.vertices.map(id => `<line class="pier" x1="${px(V[id].x)}" y1="${px(V[id].y)}" x2="${x}" y2="${y}"/>`).join('');
    const rate = port.kind === 'any' ? '3:1' : '2:1';
    const inner = port.kind === 'any'
      ? `<text class="port-rate" x="${x}" y="${y + 7}">3:1</text>`
      : `<g transform="translate(${x - 13},${y - 24}) scale(1.1)">${ICON[port.kind]}</g><text class="port-rate small" x="${x}" y="${y + 19}">2:1</text>`;
    // Name beside the disc for ports facing due east or west, otherwise above or below it.
    const sideways = Math.abs(port.nx) > 0.6;
    const side = !sideways ? 'middle' : port.nx > 0 ? 'start' : 'end';
    const lx = !sideways ? x : x + (port.nx > 0 ? 38 : -38);
    const ly = sideways ? y + 6 : y + (port.ny > 0 ? 51 : -38);
    const what = port.kind === 'any' ? 'any resource' : port.kind;
    o.push(`<g class="port"><title>${esc(port.name)}: trade ${rate} for ${what}</title>${piers}
      <circle class="port-disc" cx="${x}" cy="${y}" r="29"/>${inner}
      <text class="port-name" x="${lx}" y="${ly}" text-anchor="${side}">${esc(port.name)}</text></g>`);
  }

  // Track.
  for (const id in game.tracks) {
    const e = board.edges[id], a = V[e.a], b = V[e.b], k = 0.15;
    const x1 = px(a.x + (b.x - a.x) * k), y1 = px(a.y + (b.y - a.y) * k);
    const x2 = px(b.x + (a.x - b.x) * k), y2 = px(b.y + (a.y - b.y) * k);
    const line = `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`;
    o.push(`<g class="track${e.ferry ? ' ferry' : ''}" style="--c:${color(game.tracks[id])}">
      <line class="casing" ${line}/><line class="rail" ${line}/><line class="sleepers" ${line}/></g>`);
  }

  // Stations and cities.
  for (const id in game.buildings) {
    const b = game.buildings[id], v = V[id], c = color(b.owner);
    o.push(`<g class="piece${isDark(c) ? ' dark' : ''}" transform="translate(${px(v.x)},${px(v.y)}) scale(1.2)" style="--c:${c}">
      <title>${esc(game.players[b.owner].name)}'s ${b.kind}</title>${b.kind === 'city' ? cityGlyph() : stationGlyph()}</g>`);
  }

  // The emu mob.
  const mob = board.hexes[game.emu];
  o.push(`<g class="mob" transform="translate(${px(mob.x)},${px(mob.y)}) scale(1.25)"><title>The emu mob: this hex produces nothing</title>
    <g transform="translate(-36,22) scale(.82)">${emuGlyph()}</g>
    <g transform="translate(34,26) scale(.78)">${emuGlyph()}</g>
    <g transform="translate(-2,34) scale(1.05)">${emuGlyph()}</g></g>`);

  // Clickable targets for whatever the player is doing.
  const mine = view.actorColor || '#fff';
  for (const id of view.targets.hexes) {
    o.push(`<polygon class="target-hex" data-act="hex" data-id="${id}" points="${poly(board.hexes[id])}"/>`);
  }
  for (const id of view.targets.edges) {
    const e = board.edges[id], a = V[e.a], b = V[e.b];
    const line = `x1="${px(a.x)}" y1="${px(a.y)}" x2="${px(b.x)}" y2="${px(b.y)}"`;
    o.push(`<g class="target-edge" data-act="edge" data-id="${id}" style="--c:${mine}"><line class="hit" ${line}/><line class="show" ${line}/></g>`);
  }
  for (const id of view.targets.vertices) {
    const v = V[id];
    o.push(`<g class="target-spot" data-act="vertex" data-id="${id}" style="--c:${mine}" transform="translate(${px(v.x)},${px(v.y)})">
      <circle class="hit" r="30"/><circle class="show" r="15"/></g>`);
  }

  o.push('</svg>');
  return o.join('');
}

function hexContents(game, hex) {
  const x = Math.round(hex.x * S), y = Math.round(hex.y * S);
  const res = produces(hex);
  const state = `<text class="hex-state" x="${x}" y="${y + 76}">${hex.state}</text>`;

  if (hex.terrain === 'uluru') {
    return `<g class="hex-info">
      <g transform="translate(${x - 66},${y - 78}) scale(5.5)">${ICON.uluru}</g>
      <text class="hex-name landmark" x="${x}" y="${y + 52}">Uluru</text>${state}</g>`;
  }
  if (!res) {
    return `<g class="hex-info">
      <g transform="translate(${x - 36},${y - 52}) scale(3)">${ICON.desert}</g>
      <text class="hex-name" x="${x}" y="${y + 52}">${esc(hex.name)}</text>${state}</g>`;
  }

  const hot = hex.token === 6 || hex.token === 8;
  const trampled = game.emu === hex.id;
  const rolled = game.dice && game.phase !== 'roll' && game.dice[0] + game.dice[1] === hex.token && !trampled;
  const odds = pips(hex.token);
  let ticks = '';
  for (let i = 0; i < 5; i++) ticks += `<rect class="${i < odds ? 'on' : 'off'}" x="${-19 + i * 8}" y="11" width="6" height="4" rx="1"/>`;
  const cls = `token${hot ? ' hot' : ''}${rolled ? ' rolled' : ''}${trampled ? ' trampled' : ''}`;
  return `<g class="hex-info">
    <g transform="translate(${x - 24},${y - 80}) scale(2)">${ICON[res]}</g>
    <g class="${cls}" transform="translate(${x},${y - 2})">
      <rect class="plate" x="-28" y="-24" width="56" height="46" rx="11"/>
      <text y="5">${hex.token}</text>${ticks}</g>
    <text class="hex-name" x="${x}" y="${y + 52}">${esc(hex.name)}</text>${state}</g>`;
}

function compass(x, y) {
  return `<g class="compass" transform="translate(${x},${y})">
    <circle r="46"/><path d="M0-58L11 0 0 58-11 0Z"/><path class="ew" d="M-58 0L0-11 58 0 0 11Z"/>
    <path class="north" d="M0-58L11 0H-11Z"/><text y="-66">N</text></g>`;
}
