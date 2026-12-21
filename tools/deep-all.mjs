// deep-all.mjs — deep-analyse (long run, periodicity proof, transient onset) a filtered set from a sweep.
// usage: node tools/deep-all.mjs --file research/sweep_s2c2_20k.jsonl --states 2 --colors 2 \
//          --kind a --min-painted 200 --steps 60000 --out research/deepall_s2c2_a.jsonl
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, analyze, growthProfile } from './turmite.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes('--' + n);

const file = arg('file');
const states = parseInt(arg('states', '2'), 10);
const colors = parseInt(arg('colors', '2'), 10);
const kind = arg('kind', 'any');
const minPainted = parseInt(arg('min-painted', '0'), 10);
const maxPainted = parseInt(arg('max-painted', '999999999'), 10);
const minGrowth = parseInt(arg('min-growth', '-999999999'), 10);
const maxGrowth = parseInt(arg('max-growth', '999999999'), 10);
const maxRatio = parseFloat(arg('max-ratio', '1e15'));
const minRatio = parseFloat(arg('min-ratio', '0'));
const minSize = parseInt(arg('min-size', '0'), 10);
const steps = parseInt(arg('steps', '60000'), 10);
const pMax = parseInt(arg('pmax', '800'), 10);
const out = arg('out', null);

const rows = fs.readFileSync(path.resolve(root, file), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const sel = rows.filter((r) =>
  (kind === 'any' || r.k === kind) &&
  r.n >= minPainted && r.n <= maxPainted &&
  r.g >= minGrowth && r.g <= maxGrowth &&
  r.r <= maxRatio && r.r >= minRatio &&
  Math.min(r.w, r.h) >= minSize);
console.error(`selected ${sel.length} of ${rows.length}`);

const t0 = Date.now();
const lines = [];
let i = 0;
for (const r of sel) {
  const rule = parseCode(r.c, states, colors);
  const a = analyze(rule, { steps, pMax });
  const prof = growthProfile(rule, steps, Math.max(1, Math.floor(steps / 16)));
  const q1 = prof[Math.floor(prof.length * 0.75)], q2 = prof[prof.length - 1];
  const lateGrowth = (q2.maxx - q2.minx + q2.maxy - q2.miny) - (q1.maxx - q1.minx + q1.maxy - q1.miny);
  const ext = (a.width + a.height);
  lines.push(JSON.stringify({
    c: r.c, m: r.m, scanK: r.k, scanP: r.p, scanN: r.n, scanG: r.g, scanR: r.r,
    kind: a.kind, period: a.period, dx: a.dx, dy: a.dy, speed: +a.speed.toFixed(4), transient: a.transient,
    width: a.width, height: a.height, painted: a.painted, lateGrowth,
    density: +(a.painted / (a.width * a.height)).toFixed(3),
  }));
  if (++i % 500 === 0) console.error(`  ${i}/${sel.length}  ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
if (out) {
  const abs = path.resolve(root, out);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, lines.join('\n') + '\n');
  console.log('wrote', out, sel.length);
}
console.log('seconds', ((Date.now() - t0) / 1000).toFixed(1));
