// Seeded randomness for Dusk Post: every canyon, ring and gust comes from one
// small deterministic generator, so ?seed=N replays the exact same evening run.

/** mulberry32: tiny fast seeded PRNG, returns floats in [0, 1). */
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Read ?seed=N from the page URL (default 7, a canyon we know flies well). */
export function seedFromUrl() {
  const raw = new URLSearchParams(location.search).get('seed');
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) ? parsed : 7;
}

/** Smooth 1-D value noise over world-x, built from seeded lattice points. */
export function makeNoise1d(seed, wavelength) {
  const lattice = makeRng(seed);
  const points = [];
  for (let i = 0; i < 4096; i++) points.push(lattice() * 2 - 1);
  return function noiseAt(x) {
    const scaled = x / wavelength;
    const index = Math.floor(scaled);
    const frac = scaled - index;
    const smooth = frac * frac * (3 - 2 * frac); // smoothstep between lattice points
    const a = points[((index % points.length) + points.length) % points.length];
    const b = points[(((index + 1) % points.length) + points.length) % points.length];
    return a + (b - a) * smooth;
  };
}

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const lerp = (a, b, t) => a + (b - a) * t;
