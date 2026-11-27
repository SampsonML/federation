# Federation

A browser board game for 3 to 6 players on a hex map of Australia. Build stations and
rail, win state premierships, link the ports, and keep the emu mob off your wheat.

It is an original game in the hex-and-dice settlement genre: its own map, rules, art and
name. Humans share one device and take turns; any seat can be played by a bot.

## Play it

There is no build step and nothing to install. The game is plain HTML, CSS and
JavaScript modules, so it only needs to be served over HTTP:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

(Opening `index.html` straight from disk does not work: browsers block JavaScript
modules on `file://` pages.)

## Put it on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, and pick
   your main branch and the `/ (root)` folder.
3. A minute later it is live at `https://<you>.github.io/<repository>/`.

All paths are relative, so it works under any repository name.

## The rules in brief

The full rules are in the game under **Rules**.

- **Goal.** Seats. A station is 1, a city 2. Reaching the target on your turn starts the
  final round; play runs to the last player in turn order, then most seats wins.
- **Premiers.** Hold the most presence in a state (station 1, city 2, at least 3) for 1
  seat. A building on a border counts in every state it touches.
- **Rail Baron.** 2 seats for the one line of track linking the most ports, at least 3.
  A rival's building on the line cuts it.
- **The emu mob.** A roll of 7 lets you move it. It eats wheat from everyone built on the
  hex it lands on, you take a card from a rival there, and the hex produces nothing
  while the mob stays. Paying drovers moves it too.
- **The land.** Timber, wool and wheat come from the coast; ore and gold lie inland,
  around a dead red centre. Gold trades 2 for 1 for anything. Tasmania is reached by a
  ferry lane across Bass Strait.
- **Maps.** Compact (31 hexes) for 3–4 players and Grand (47 hexes) for 5–6, each with
  real geography or shuffled terrain. Number tokens are dealt fresh every game; the map
  code in the menu reproduces a layout.

## How it is built

```
index.html, styles.css     the page
src/engine/                the rules, with no browser code in them
  maps.js                  the two hex maps, as text grids
  board.js                 map -> hexes, corners, sides, ports, tokens
  game.js                  createGame() and applyAction(state, action) -> state
  titles.js                premiers, the Rail Baron, seat counts
  bot.js                   the computer player
  rules.js, hex.js, rng.js costs and limits, hex geometry, seeded dice
src/ui/                    drawing and input
  main.js                  app state, click handling, bot turns, saving
  board-view.js            the board as one SVG
  panels.js, dialogs.js, menu.js, icons.js, theme.js
tests/                     engine tests
tools/rasterize.js         drafts a hex mask from a coastline polygon
```

The engine is a pure function over a plain-JSON state with a seeded dice generator, so a
game can be saved, replayed or sent over a network as it stands. The UI redraws from
that state after every action.

## Tests

```sh
sh tests/run.sh
```

This uses Node if it is installed and otherwise the JavaScript shell built into macOS.
The suite covers the maps, every rule, and 150 complete bot-against-bot games checked
for rule violations. You can also open `tests/index.html` through the local server.

## Changing the game

- Costs, limits and thresholds are all in `src/engine/rules.js`.
- Maps are text grids in `src/engine/maps.js`; the comment at the top explains the cells.
- After changing rules or maps, run the tests: the simulated games fail if a game stalls
  or its length drifts far from about 50 turns.

## Ideas for later

- Online play. The pages are static, so this needs peer-to-peer WebRTC or a small hosted
  backend. The engine already takes actions and returns state, which is the hard part.
- A stronger bot, trained by self-play against the engine.
- Event cards (gold rush, shearers' strike, drought) and an invasive-species track.
