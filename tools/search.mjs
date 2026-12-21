// search.mjs — sweep turmite rule-space and record coarse behaviour of every rule.
//
// Usage:
//   node tools/search.mjs enum   --states 2 --colors 2 [--turns NRLU] [--steps 4000] [--out file]
//   node tools/search.mjs sample --states 2 --colors 3 --count 30000 --seed 1 [--steps 4000] [--out file]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRule, formatCode, quickScan, TURN_CHARS } from './turmite.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..', '..', '..'); // workspace root

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}

const mode = process.argv[2];
const S = parseInt(arg('states', '2'), 10);
const C = parseInt(arg('colors', '2'), 10);
const steps = parseInt(arg('steps', '4000'), 10);
const pMax = parseInt(arg('pmax', '64'), 10);
const verify = parseInt(arg('verify', '150'), 10);
const turns = [...arg('turns', 'NRLU')].map((ch) => TURN_CHARS.indexOf(ch));
const out = arg('out', path.join(root, 'Projects', 'turmite-bestiary', 'research', 'runs', `${mode}_s${S}c${C}.jsonl`));
const count = parseInt(arg('count', '10000'), 10);
let seed = parseInt(arg('seed', '1'), 10) >>> 0;

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(seed);

fs.mkdirSync(path.dirname(out), { recursive: true });
const fd = fs.openSync(out, 'w');

const t0 = Date.now();
let done = 0, lines = [];
const stats = { highway: 0, repeat: 0, active: 0 };

function record(entries) {
  const rule = makeRule(S, C, entries);
  const code = formatCode(rule, '.');
  const r = quickScan(rule, { steps, pMax, verify });
  stats[r.kind]++;
  const ext = r.width + r.height, extHalf = r.wHalf + r.hHalf;
  lines.push(JSON.stringify({
    c: code, k: r.kind[0], p: r.period, dx: r.dx, dy: r.dy,
    w: r.width, h: r.height, wh: r.wHalf, hh: r.hHalf,
    n: r.painted, g: ext - extHalf, r: Math.round(r.ratio * 100) / 100,
  }));
  done++;
  if (lines.length >= 4000) { fs.writeSync(fd, lines.join('\n') + '\n'); lines = []; }
  if (done % 5000 === 0) {
    const el = (Date.now() - t0) / 1000;
    process.stderr.write(`  ${done} rules  ${(done / el).toFixed(0)}/s  ${JSON.stringify(stats)}\n`);
  }
}

if (mode === 'enum') {
  const n = S * C;
  const choices = [];
  for (const w of Array.from({ length: C }, (_, i) => i))
    for (const t of turns)
      for (const nx of Array.from({ length: S }, (_, i) => i))
        choices.push({ write: w, turn: t, next: nx });
  const base = choices.length;
  const total = Math.pow(base, n);
  process.stderr.write(`enumerating ${total} rules (S=${S}, C=${C}, turns=${arg('turns', 'NRLU')}, steps=${steps})\n`);
  const entries = new Array(n);
  for (let idx = 0; idx < total; idx++) {
    let v = idx;
    for (let k = 0; k < n; k++) { entries[k] = choices[v % base]; v = Math.floor(v / base); }
    record(entries);
  }
} else if (mode === 'sample') {
  process.stderr.write(`sampling ${count} rules (S=${S}, C=${C}, steps=${steps}, seed=${seed})\n`);
  const n = S * C;
  const entries = new Array(n);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < n; k++) {
      entries[k] = {
        write: Math.floor(rand() * C),
        turn: turns[Math.floor(rand() * turns.length)],
        next: Math.floor(rand() * S),
      };
    }
    record(entries);
  }
} else {
  console.error('unknown mode', mode);
  process.exit(1);
}

if (lines.length) fs.writeSync(fd, lines.join('\n') + '\n');
fs.closeSync(fd);
const el = (Date.now() - t0) / 1000;
console.log(JSON.stringify({ out: path.relative(root, out), rules: done, seconds: +el.toFixed(1), rate: +(done / el).toFixed(0), stats }));
