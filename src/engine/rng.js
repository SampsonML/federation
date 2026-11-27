// Small seeded PRNG (mulberry32). State lives on a holder object as `rng` so that
// a game state can carry its own generator and stay plain JSON.

export function nextFloat(holder) {
  let t = (holder.rng = (holder.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const nextInt = (holder, n) => Math.floor(nextFloat(holder) * n);

export function shuffle(holder, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = nextInt(holder, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Turn any string into a 32-bit seed. */
export function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
