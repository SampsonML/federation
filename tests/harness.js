// A tiny test runner with no dependencies. Works in Node, in the browser (tests/index.html)
// and in JavaScriptCore's `jsc` shell, which ships with macOS.

const cases = [];
export const test = (name, fn) => cases.push({ name, fn });

export function assert(ok, message = 'assertion failed') {
  if (!ok) throw new Error(message);
}

export function equal(actual, expected, message = '') {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${message ? message + ': ' : ''}expected ${e}, got ${a}`);
}

export function throws(fn, pattern, message = 'expected an error') {
  try {
    fn();
  } catch (err) {
    if (pattern && !pattern.test(err.message)) throw new Error(`${message}: wrong error "${err.message}"`);
    return;
  }
  throw new Error(message);
}

export function run(out) {
  let failed = 0;
  for (const { name, fn } of cases) {
    try {
      fn();
      out(`ok    ${name}`);
    } catch (err) {
      failed++;
      out(`FAIL  ${name}\n      ${err.message}`);
    }
  }
  out(`\n${cases.length - failed} passed, ${failed} failed`);
  return failed;
}
