// records-worker.mjs — worker for the full two-by-two long-horizon sweep.
import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';
import { parseCode } from './turmite.mjs';

const { idx, codes, steps, pMax, verifyMin, verifyMult, outFile } = workerData;

const OFF = 1 << 20, SPAN = 1 << 21;
const TURN_DELTA = [0, 1, 3, 2];
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];

function sweepOne(rule) {
  const C = rule.colors, write = rule.write, turn = rule.turn, next = rule.next;
  const W = Math.max(verifyMin, verifyMult * pMax);
  const total = steps + pMax + W + 2;
  const rx = new Int32Array(total + 1), ry = new Int32Array(total + 1);
  const rd = new Uint8Array(total + 1), rs = new Uint8Array(total + 1);
  const cells = new Map();
  let x = 0, y = 0, dir = 0, state = 0;
  let minx = 0, maxx = 0, miny = 0, maxy = 0;
  for (let t = 0; t <= total; t++) {
    rx[t] = x; ry[t] = y; rd[t] = dir; rs[t] = state;
    if (t === total) break;
    const key = (x + OFF) * SPAN + (y + OFF);
    const c = cells.get(key) || 0;
    const i = state * C + c;
    const w = write[i];
    if (w === 0) cells.delete(key); else cells.set(key, w);
    dir = (dir + TURN_DELTA[turn[i]]) & 3;
    state = next[i];
    x += DX[dir]; y += DY[dir];
    if (x < minx) minx = x; else if (x > maxx) maxx = x;
    if (y < miny) miny = y; else if (y > maxy) maxy = y;
  }
  const S = steps;
  const fails = (p, dx, dy, k) => {
    const b = k + p;
    return rx[b] - rx[k] !== dx || ry[b] - ry[k] !== dy || rd[k] !== rd[b] || rs[k] !== rs[b];
  };
  let found = null;
  for (let p = 1; p <= pMax && !found; p++) {
    const dx = rx[S + p] - rx[S], dy = ry[S + p] - ry[S];
    let ok = true;
    for (let k = 0; k <= 240; k++) if (fails(p, dx, dy, S + k)) { ok = false; break; }
    if (!ok) continue;
    const W2 = Math.max(verifyMin, verifyMult * p);
    for (let k = 0; k <= W2; k++) if (fails(p, dx, dy, S + k)) { ok = false; break; }
    if (ok) found = { p, dx, dy };
  }
  let transient = null;
  if (found) {
    const { p, dx, dy } = found;
    let last = -1;
    for (let k = S; k >= 0; k--) if (fails(p, dx, dy, k)) { last = k; break; }
    transient = last + 1;
  }
  return {
    kind: found ? ((found.dx === 0 && found.dy === 0) ? 'r' : 'h') : 'a',
    p: found ? found.p : 0, dx: found ? found.dx : 0, dy: found ? found.dy : 0,
    tr: transient, w: maxx - minx + 1, h: maxy - miny + 1, n: cells.size,
  };
}

const fd = fs.openSync(outFile, 'w');
let buf = [];
for (let i = 0; i < codes.length; i++) {
  const code = codes[i];
  let r;
  try {
    r = sweepOne(parseCode(code, 2, 2));
  } catch (e) {
    r = { kind: 'e', err: String(e && e.message || e) };
  }
  buf.push(JSON.stringify({ c: code, k: r.kind, p: r.p, dx: r.dx, dy: r.dy, tr: r.tr, w: r.w, h: r.h, n: r.n }));
  if (buf.length >= 150) { fs.writeSync(fd, buf.join('\n') + '\n'); buf = []; }
  if (i % 25 === 0 || i === codes.length - 1) parentPort.postMessage({ idx, done: i + 1, total: codes.length });
}
if (buf.length) fs.writeSync(fd, buf.join('\n') + '\n');
fs.closeSync(fd);
parentPort.postMessage({ idx, finished: true });
