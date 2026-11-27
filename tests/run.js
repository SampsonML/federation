// Runs every test. From the project folder:
//   node tests/run.js                      (any recent Node)
//   sh tests/run.sh                        (uses Node, or macOS's built-in jsc)
// or open tests/index.html through a local web server.

import { run } from './harness.js';
import './board.test.js';
import './game.test.js';
import './sim.test.js';

const inBrowser = typeof document !== 'undefined';
const lines = [];
const out = inBrowser
  ? text => lines.push(text)
  : typeof console !== 'undefined' ? text => console.log(text) : text => print(text);

const failed = run(out);
if (inBrowser) {
  document.getElementById('out').textContent = lines.join('\n');
  document.title = failed ? `${failed} failed` : 'All tests pass';
} else if (failed) {
  throw new Error(`${failed} test(s) failed`);
}
