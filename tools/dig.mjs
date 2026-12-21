// dig.mjs — filter a sweep, re-analyse candidates for longer, print / render a contact sheet.
//
// usage:
//   node tools/dig.mjs --file research/runs/enum_s2c2.jsonl --kind a --min-painted 500 --limit 48 \
//        --steps 30000 --sort n --sheet research/sheets/foo.png --out research/deep_foo.jsonl
//
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, simulate, analyze, growthProfile, OFF, SPAN } from './turmite.mjs';
import { Raster, drawText } from './png.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
const has = (name) => process.argv.includes('--' + name);

const file = arg('file');
const states = parseInt(arg('states', '2'), 10);
const colors = parseInt(arg('colors', '2'), 10);
const kind = arg('kind', 'a');
const minPainted = parseInt(arg('min-painted', '0'), 10);
const maxPainted = parseInt(arg('max-painted', '99999999'), 10);
const minGrowth = parseInt(arg('min-growth', '-999999'), 10);
const minW = parseInt(arg('min-w', '0'), 10);
const maxRatio = parseFloat(arg('max-ratio', '1e12'));
const minRatio = parseFloat(arg('min-ratio', '0'));
const limit = parseInt(arg('limit', '48'), 10);
const steps = parseInt(arg('steps', '30000'), 10);
const sortKey = arg('sort', 'n');
const sheetPath = arg('sheet', null);
const outPath = arg('out', null);
const excludeTrivial = has('no-trivial');
const requireFinal = arg('final-kind', null);
const minTransient = parseInt(arg('min-transient', '-1'), 10);
const onlyCode = arg('codes', null);

let rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const total = rows.length;
if (kind !== 'any') rows = rows.filter((r) => r.k === kind);
if (onlyCode) {
  const set = new Set(onlyCode.split(','));
  rows = rows.filter((r) => set.has(r.c));
} else {
  rows = rows.filter((r) =>
    r.n >= minPainted && r.n <= maxPainted && r.g >= minGrowth && r.w >= minW &&
    r.r <= maxRatio && r.r >= minRatio && !(excludeTrivial && (r.p === 1 && Math.abs(r.dx) + Math.abs(r.dy) === 1 && r.g > 1500)));
}
const sortFns = {
  n: (a, b) => b.n - a.n || b.g - a.g,
  g: (a, b) => b.g - a.g || b.n - a.n,
  area: (a, b) => (b.w * b.h) - (a.w * a.h),
  thin: (a, b) => b.r - a.r,
  dense: (a, b) => a.r - b.r,
};
rows.sort(sortFns[sortKey] || sortFns.n);
const pool = rows.slice(0, limit);
console.log(`# ${path.basename(file)}: ${total} rules; ${rows.length} pass filters; deep-analysing ${pool.length} at ${steps} steps (sort=${sortKey})`);

const results = [];
for (const r of pool) {
  let rule;
  try { rule = parseCode(r.c, states, colors); } catch (e) { console.error('skip', r.c, e.message); continue; }
  const a = analyze(rule, { steps, pMax: 800 });
  // growth in the last quarter
  const prof = growthProfile(rule, steps, Math.floor(steps / 8));
  const p2 = prof[Math.floor(prof.length / 2)], p1 = prof[prof.length - 1];
  const lateGrowth = (p1.maxx - p1.minx + p1.maxy - p1.miny) - (p2.maxx - p2.minx + p2.maxy - p2.miny);
  const out = {
    code: r.c, states: rule.states, colors: rule.colors,
    scan: { k: r.k, p: r.p, dx: r.dx, dy: r.dy, n: r.n, g: r.g, r: r.r, w: r.w, h: r.h },
    deep: {
      kind: a.kind, period: a.period, dx: a.dx, dy: a.dy, speed: +a.speed.toFixed(4), transient: a.transient,
      width: a.width, height: a.height, painted: a.painted, lateGrowth,
    },
  };
  results.push(out);
}

const deepSort = arg('deep-sort', null);
if (deepSort === 'transient') results.sort((a, b) => (b.deep.transient ?? -1) - (a.deep.transient ?? -1));
else if (deepSort === 'late') results.sort((a, b) => b.deep.lateGrowth - a.deep.lateGrowth);
else if (deepSort === 'painted') results.sort((a, b) => b.deep.painted - a.deep.painted);

let shown = results;
if (requireFinal) shown = shown.filter((x) => x.deep.kind === requireFinal);
if (minTransient >= 0) shown = shown.filter((x) => (x.deep.transient ?? -1) >= minTransient);

for (const x of shown) {
  const d = x.deep;
  console.log(`${String(shown.indexOf(x)).padStart(3)} ${x.code.padEnd(23)} ${d.kind.padEnd(8)} p=${String(d.period ?? '-').padStart(4)} d=(${d.dx},${d.dy}) tr=${d.transient ?? '-'} ${d.width}x${d.height} n=${d.painted} late=${d.lateGrowth}`);
}

if (outPath) {
  const abs = path.isAbsolute(outPath) ? outPath : path.join(root, outPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, shown.map((x) => JSON.stringify(x)).join('\n') + '\n');
  console.log('wrote', path.relative(root, abs));
}

if (sheetPath) {
  const cols = parseInt(arg('cols', '6'), 10);
  const tile = parseInt(arg('tile', '150'), 10);
  const cap = parseInt(arg('sheet-limit', '36'), 10);
  const items = shown.slice(0, cap);
  const nrows = Math.ceil(items.length / cols);
  const W = cols * tile, H = nrows * (tile + 16);
  const raster = new Raster(W, H, [250, 246, 236, 255]);
  const PALETTES = [
    [[31, 26, 23, 255]],
    [[31, 26, 23, 255], [200, 69, 44, 255], [44, 122, 123, 255], [217, 164, 65, 255], [108, 92, 160, 255]],
  ];
  items.forEach((x, idx) => {
    const cx = (idx % cols) * tile, cy = Math.floor(idx / cols) * (tile + 16);
    const rule = parseCode(x.code, x.states, x.colors);
    const run = simulate(rule, steps);
    const pad = 6;
    const w = run.maxx - run.minx + 1, h = run.maxy - run.miny + 1;
    const avail = tile - 2 * pad;
    const scale = Math.min(avail / w, avail / h);
    const dw = w * scale, dh = h * scale;
    const ox = cx + (tile - dw) / 2, oy = cy + (tile - dh) / 2;
    const pal = PALETTES[x.colors - 1] || PALETTES[1];
    // faint bounding underline for label
    if (scale >= 1) {
      const s = Math.floor(scale);
      for (const [key, val] of run.cells) {
        // decode
        const X = Math.floor(key / SPAN) - OFF;
        const Y = key - (X + OFF) * SPAN - OFF;
        const col = pal[val % pal.length];
        raster.rect(Math.round(ox + (X - run.minx) * scale), Math.round(oy + (Y - run.miny) * scale), Math.ceil(scale), Math.ceil(scale), col);
      }
    } else {
      for (const [key, val] of run.cells) {
        const X = Math.floor(key / SPAN) - OFF;
        const Y = key - (X + OFF) * SPAN - OFF;
        const px = Math.floor(ox + (X - run.minx + 0.5) * scale);
        const py = Math.floor(oy + (Y - run.miny + 0.5) * scale);
        raster.px(px, py, pal[val % pal.length]);
      }
    }
    // label
    drawText(raster, String(idx), cx + 5, cy + tile + 2, [90, 80, 70, 255], 2);
  });
  const abs = path.isAbsolute(sheetPath) ? sheetPath : path.join(root, sheetPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, raster.png());
  console.log('sheet', path.relative(root, abs), `${W}x${H}`);
}
