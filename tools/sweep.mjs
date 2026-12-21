// sweep.mjs — canonical-dedupe a run file and re-scan each distinct rule for longer.
// usage: node tools/sweep.mjs --file research/runs/enum_s2c2.jsonl --states 2 --colors 2 \
//          --steps 20000 --out research/sweep_s2c2.jsonl
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, quickScan } from './turmite.mjs';
import { canonicalCode } from './canon.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };

const file = arg('file');
const states = parseInt(arg('states', '2'), 10);
const colors = parseInt(arg('colors', '2'), 10);
const steps = parseInt(arg('steps', '20000'), 10);
const pMax = parseInt(arg('pmax', '400'), 10);
const verify = parseInt(arg('verify', '300'), 10);
const out = arg('out', null);

const rows = fs.readFileSync(path.resolve(root, file), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const classes = new Map();
for (const r of rows) {
  const rule = parseCode(r.c, states, colors);
  const canon = canonicalCode(rule);
  const e = classes.get(canon);
  if (e) e.mult++;
  else classes.set(canon, { canon, mult: 1, rule, first: r });
}
console.log(`${path.basename(file)}: ${rows.length} rules -> ${classes.size} symmetry classes`);

const t0 = Date.now();
let i = 0;
const lines = [];
const stats = { h: 0, r: 0, a: 0 };
for (const e of classes.values()) {
  const s = quickScan(e.rule, { steps, pMax, verify });
  stats[s.kind[0]]++;
  const ext = s.width + s.height, extHalf = s.wHalf + s.hHalf;
  lines.push(JSON.stringify({
    c: e.canon, m: e.mult, k: s.kind[0], p: s.period, dx: s.dx, dy: s.dy,
    w: s.width, h: s.height, wh: s.wHalf, hh: s.hHalf,
    n: s.painted, g: ext - extHalf, r: Math.round(s.ratio * 100) / 100,
  }));
  if (++i % 5000 === 0) process.stderr.write(`  ${i}/${classes.size}  ${((Date.now() - t0) / 1000).toFixed(1)}s\n`);
}
if (out) {
  const abs = path.resolve(root, out);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, lines.join('\n') + '\n');
  console.log('wrote', out);
}
console.log(JSON.stringify({ classes: classes.size, seconds: +((Date.now() - t0) / 1000).toFixed(1), stats }));
