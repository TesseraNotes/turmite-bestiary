// turmite.mjs — a small engine for two-dimensional Turing machines ("turmites")
//
// A turmite lives on an infinite square grid of coloured cells. At every step it
// reads the colour of the cell beneath it, looks up an instruction for
// (state, colour) — write a colour, turn, change state — obeys it and steps
// forward. That is the whole machine.
//
// Rule representation:
//   { states, colors, write: Int8Array(S*C), turn: Uint8Array(S*C), next: Int8Array(S*C) }
// entry index = state * colors + color
// turn: 0 = none, 1 = right, 2 = left, 3 = U-turn
// heading: 0 = up (-y), 1 = right (+x), 2 = down (+y), 3 = left (-x)

export const TURN_CHARS = ['N', 'R', 'L', 'U'];
export const TURN_DELTA = [0, 1, 3, 2];
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
const TURN_CODE = { N: 0, R: 1, L: 2, U: 3 };

export const OFF = 1 << 23;      // coordinate offset (supports |coord| < 8,388,608)
export const SPAN = 1 << 24;     // must be at least 2 * OFF (bits per coordinate)
export const encodeKey = (x, y) => (x + OFF) * SPAN + (y + OFF);
export const decodeKey = (key) => {
  const x = Math.floor(key / SPAN) - OFF;
  return [x, key - (x + OFF) * SPAN - OFF];
};

/** Build a rule from {states, colors, entries: [{write, turn, next}, ...]} (state-major, colour-minor). */
export function makeRule(states, colors, entries) {
  const n = states * colors;
  const write = new Int8Array(n);
  const turn = new Uint8Array(n);
  const next = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    const e = entries[i];
    write[i] = e.write;
    turn[i] = typeof e.turn === 'string' ? TURN_CODE[e.turn] : e.turn;
    next[i] = e.next;
  }
  return { states, colors, write, turn, next };
}

/** Parse a compact rule code such as "1R0.0L0" (Langton's ant).
 *  Each entry is <write colour><turn><next state>; entries are state-major,
 *  colour-minor. Digits/letters for write & next use base-36. Dots are cosmetic. */
export function parseCode(code, states, colors) {
  const clean = code.replace(/[\s.·,;:|]/g, '').toUpperCase();
  if (clean.length % 3 !== 0) throw new Error('rule code length must be a multiple of 3');
  const count = clean.length / 3;
  if (states == null || colors == null) {
    if (states && count % states === 0) colors = count / states;
    else if (colors && count % colors === 0) states = count / colors;
    else throw new Error(`cannot infer shape for ${count} entries`);
  }
  if (states * colors !== count) throw new Error(`rule code has ${count} entries, expected ${states * colors}`);
  const entries = [];
  for (let i = 0; i < count; i++) {
    const a = clean[3 * i], b = clean[3 * i + 1], c = clean[3 * i + 2];
    const write = parseInt(a, 36);
    const next = parseInt(c, 36);
    if (Number.isNaN(write) || Number.isNaN(next) || !(b in TURN_CODE)) {
      throw new Error(`bad entry "${a}${b}${c}" at position ${i}`);
    }
    if (write < 0 || write >= colors) throw new Error(`write colour ${a} out of range`);
    if (next < 0 || next >= states) throw new Error(`next state ${c} out of range`);
    entries.push({ write, turn: TURN_CODE[b], next });
  }
  return makeRule(states, colors, entries);
}

/** Format a rule as its compact code. */
export function formatCode(rule, sep = '') {
  const parts = [];
  for (let i = 0; i < rule.states * rule.colors; i++) {
    parts.push(rule.write[i].toString(36).toUpperCase() + TURN_CHARS[rule.turn[i]] + rule.next[i].toString(36).toUpperCase());
  }
  return parts.join(sep);
}

/** Fast simulator. Returns final state plus optional full head trajectory. */
export function simulate(rule, steps, opts = {}) {
  const C = rule.colors;
  const { write, turn, next } = rule;
  const cells = new Map();
  let x = 0, y = 0, dir = 0, state = 0;
  let minx = 0, maxx = 0, miny = 0, maxy = 0;
  let rec = null;
  if (opts.record) {
    rec = {
      x: new Int32Array(steps + 1), y: new Int32Array(steps + 1),
      dir: new Uint8Array(steps + 1), state: new Uint8Array(steps + 1),
    };
  }
  for (let t = 0; t < steps; t++) {
    const key = (x + OFF) * SPAN + (y + OFF);
    const c = cells.get(key) ?? 0;
    const i = state * C + c;
    const w = write[i];
    if (w === 0) cells.delete(key); else cells.set(key, w);
    dir = (dir + TURN_DELTA[turn[i]]) & 3;
    state = next[i];
    x += DX[dir]; y += DY[dir];
    if (x < minx) minx = x; else if (x > maxx) maxx = x;
    if (y < miny) miny = y; else if (y > maxy) maxy = y;
    if (rec) { rec.x[t + 1] = x; rec.y[t + 1] = y; rec.dir[t + 1] = dir; rec.state[t + 1] = state; }
  }
  return { rule, steps, cells, x, y, dir, state, minx, maxx, miny, maxy, record: rec };
}

/** Bounding-box samples over time (every `every` steps). */
export function growthProfile(rule, steps, every = 1000) {
  const C = rule.colors;
  const { write, turn, next } = rule;
  const cells = new Map();
  let x = 0, y = 0, dir = 0, state = 0;
  let minx = 0, maxx = 0, miny = 0, maxy = 0;
  const profile = [{ t: 0, minx, maxx, miny, maxy, cells: 0 }];
  for (let t = 1; t <= steps; t++) {
    const key = (x + OFF) * SPAN + (y + OFF);
    const c = cells.get(key) ?? 0;
    const i = state * C + c;
    const w = write[i];
    if (w === 0) cells.delete(key); else cells.set(key, w);
    dir = (dir + TURN_DELTA[turn[i]]) & 3;
    state = next[i];
    x += DX[dir]; y += DY[dir];
    if (x < minx) minx = x; else if (x > maxx) maxx = x;
    if (y < miny) miny = y; else if (y > maxy) maxy = y;
    if (t % every === 0) profile.push({ t, minx, maxx, miny, maxy, cells: cells.size });
  }
  return profile;
}

/** Does board B equal board A shifted by (dx,dy)? (Maps use encoded keys.) */
function boardsTranslateEqual(boardA, boardB, dx, dy) {
  if (boardA.size !== boardB.size) return false;
  const shift = dx * SPAN + dy;
  for (const [key, val] of boardA) {
    if ((boardB.get(key + shift) ?? 0) !== val) return false;
  }
  return true;
}

/**
 * Cheap screening scan for large sweeps. Runs `steps + pMax` steps, then tests
 * whether the last V steps are periodic (up to translation) with some p <= pMax.
 * Returns coarse growth and periodicity features. Not a proof — use analyze()
 * on the interesting ones.
 */
export function quickScan(rule, opts = {}) {
  const steps = opts.steps ?? 4000;
  const pMax = opts.pMax ?? 64;
  const V = opts.verify ?? 150;
  const C = rule.colors;
  const { write, turn, next } = rule;
  const total = steps + pMax;
  const cells = new Map();
  const rx = new Int32Array(total + 1), ry = new Int32Array(total + 1);
  const rd = new Uint8Array(total + 1), rs = new Uint8Array(total + 1);
  let x = 0, y = 0, dir = 0, state = 0;
  let minx = 0, maxx = 0, miny = 0, maxy = 0;
  const half = Math.floor(steps / 2);
  let wHalf = 1, hHalf = 1, pHalf = 0;
  for (let t = 1; t <= total; t++) {
    const key = (x + OFF) * SPAN + (y + OFF);
    const c = cells.get(key) ?? 0;
    const i = state * C + c;
    const w = write[i];
    if (w === 0) cells.delete(key); else cells.set(key, w);
    dir = (dir + TURN_DELTA[turn[i]]) & 3;
    state = next[i];
    x += DX[dir]; y += DY[dir];
    if (x < minx) minx = x; else if (x > maxx) maxx = x;
    if (y < miny) miny = y; else if (y > maxy) maxy = y;
    rx[t] = x; ry[t] = y; rd[t] = dir; rs[t] = state;
    if (t === half) { wHalf = maxx - minx + 1; hHalf = maxy - miny + 1; pHalf = cells.size; }
  }
  // tail periodicity
  let kind = 'active', period = 0, dx = 0, dy = 0;
  const S = steps - V;
  outer:
  for (let p = 1; p <= pMax; p++) {
    const ddx = rx[S + p] - rx[S], ddy = ry[S + p] - ry[S];
    for (let k = 0; k < V; k++) {
      const a = S + k, b = a + p;
      if (rx[b] - rx[a] !== ddx || ry[b] - ry[a] !== ddy || rd[a] !== rd[b] || rs[a] !== rs[b]) continue outer;
    }
    period = p; dx = ddx; dy = ddy;
    kind = (ddx === 0 && ddy === 0) ? 'repeat' : 'highway';
    break;
  }
  const width = maxx - minx + 1, height = maxy - miny + 1;
  return {
    kind, period, dx, dy, width, height, painted: cells.size,
    wHalf, hHalf, pHalf, growth: (width + height) - (wHalf + hHalf),
    ratio: (width * height) / Math.max(1, cells.size),
  };
}

/**
 * Deep analysis: run, then try to prove that the end of the run is "periodic
 * up to translation" (a repeat, a highway, or a glider).
 *
 * Returns:
 *   kind: 'repeat'    – board repeats in place with period p
 *         'highway'   – board repeats translated by (dx,dy) every p steps
 *         'active'    – no period found within pMax
 *   period, dx, dy, speed (cells/step), transient (approx. step where the
 *   repeating regime begins)
 */
export function analyze(rule, opts = {}) {
  const steps = opts.steps ?? 30000;
  const pMax = opts.pMax ?? 600;
  const quick = 240;                          // first-pass window
  // Confirmation must span many cycles AND a large absolute number of steps:
  // short-lived "ghost highways" exist in these machines, so a handful of
  // cycles is not enough evidence.
  const verifyMin = opts.verifyMin ?? 12000;
  const verifyMult = opts.verifyMult ?? 12;
  const total = steps + pMax + Math.max(verifyMin, verifyMult * pMax) + 2;
  const rec = simulate(rule, total, { record: true }).record;
  const S = steps;

  // true if step k+p is NOT step k shifted by (dx,dy) with same heading/state
  const relationFails = (p, dx, dy, k) => {
    const b = k + p;
    return rec.x[b] - rec.x[k] !== dx || rec.y[b] - rec.y[k] !== dy ||
           rec.dir[k] !== rec.dir[b] || rec.state[k] !== rec.state[b];
  };

  // 1. cheap candidates: same displacement, heading and state for `quick` steps.
  const candidates = [];
  for (let p = 1; p <= pMax; p++) {
    const dx = rec.x[S + p] - rec.x[S], dy = rec.y[S + p] - rec.y[S];
    let ok = true;
    for (let k = 0; k <= quick && ok; k++) if (relationFails(p, dx, dy, S + k)) ok = false;
    if (ok) candidates.push({ p, dx, dy });
  }

  // 2. confirm over a long window (many multiples of the candidate period).
  //    If the head's (position, heading, state) sequence repeats with period p
  //    and shift (dx,dy) for many cycles, the cells it reads must repeat too,
  //    so the regime continues forever by induction.
  let found = null;
  for (const cand of candidates) {
    const longWindow = Math.max(verifyMin, verifyMult * cand.p);
    let ok = true;
    for (let k = 0; k <= longWindow && ok; k++) if (relationFails(cand.p, cand.dx, cand.dy, S + k)) ok = false;
    if (ok) { found = cand; break; }
  }

  // 3. locate the onset of the final repeating regime: the step after the last
  //    failure of the period relation before S.
  let transient = null;
  if (found) {
    const { p, dx, dy } = found;
    let lastFail = -1;
    for (let k = 0; k <= S; k++) if (relationFails(p, dx, dy, k)) lastFail = k;
    transient = lastFail + 1;
  }

  const run = simulate(rule, steps);
  const width = run.maxx - run.minx + 1, height = run.maxy - run.miny + 1;
  return {
    ...(found ? {
      kind: (found.dx === 0 && found.dy === 0) ? 'repeat' : 'highway',
      period: found.p, dx: found.dx, dy: found.dy,
      speed: Math.hypot(found.dx, found.dy) / found.p, transient,
    } : { kind: 'active', period: null, dx: 0, dy: 0, speed: 0, transient: null }),
    steps: run.steps, x: run.x, y: run.y, dir: run.dir, state: run.state,
    minx: run.minx, maxx: run.maxx, miny: run.miny, maxy: run.maxy,
    width, height, painted: run.cells.size,
  };
}
