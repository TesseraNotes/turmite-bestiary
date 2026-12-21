// sheet.mjs — contact sheet of chosen rules at given step counts.
// usage: node tools/sheet.mjs --codes "1L1.1R1.1N0.1N1,..." --states 2 --colors 2 --steps 60000 --out research/sheets/x.png [--cols 5 --tile 180]
//    or: node tools/sheet.mjs --from research/deepall_x.jsonl --steps 60000 --out ...
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, simulate, OFF, SPAN } from './turmite.mjs';
import { Raster, drawText } from './png.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const has = (n) => process.argv.includes('--' + n);

const states = parseInt(arg('states', '2'), 10);
const colors = parseInt(arg('colors', '2'), 10);
let items = [];
if (arg('codes', null)) items = arg('codes').split(',').map((c) => ({ c: c.trim() }));
else if (arg('from', null)) {
  items = fs.readFileSync(path.resolve(root, arg('from')), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  // optional filters
  const kind = arg('kind', null);
  if (kind) items = items.filter((x) => (x.kind || x.k) === kind);
  const minTr = parseInt(arg('min-transient', '-1'), 10);
  if (minTr >= 0) items = items.filter((x) => (x.transient ?? -1) >= minTr);
  const maxTr = parseInt(arg('max-transient', '99999999'), 10);
  items = items.filter((x) => (x.transient ?? 0) <= maxTr);
  const minN = parseInt(arg('min-painted', '0'), 10);
  items = items.filter((x) => (x.painted ?? x.n ?? 0) >= minN);
  if (arg('distinct', null)) {
    // collapse rules with near-identical behaviour signatures (embedded-state duplicates etc.)
    const seen = new Set();
    items = items.filter((x) => {
      const kind = x.kind || x.k || '?';
      const per = x.period ?? x.p ?? 0;
      const w = x.width ?? x.w ?? 0, h = x.height ?? x.h ?? 0;
      const n = x.painted ?? x.n ?? 0;
      const key = [kind, per, Math.round(w / 12), Math.round(h / 12), Math.round(n / 60)].join('|');
      if (seen.has(key)) return false;
      seen.add(key); return true;
    });
  }
  if (arg('sort', null)) {
    const k = arg('sort');
    items.sort((a, b) => (b[k] ?? 0) - (a[k] ?? 0));
  }
  const pick = arg('pick', null);
  if (pick) items = pick.split(',').map((i) => items[parseInt(i, 10)]).filter(Boolean);
  const lim = parseInt(arg('limit', '9999'), 10);
  items = items.slice(0, lim);
}
const out = arg('out', 'research/sheets/sheet.png');
const cols = parseInt(arg('cols', '5'), 10);
const tile = parseInt(arg('tile', '180'), 10);
const stepsArg = arg('steps', '30000');
const labels = arg('labels', 'index'); // index | code | none

const PALETTES = [
  [[31, 26, 23, 255]],
  [[31, 26, 23, 255], [200, 69, 44, 255], [44, 122, 123, 255], [217, 164, 65, 255], [108, 92, 160, 255]],
];
const BG = [250, 246, 236, 255];

const nrows = Math.ceil(items.length / cols);
const cap = labels === 'none' ? 0 : 18;
const W = cols * tile, H = nrows * (tile + cap);
const raster = new Raster(W, H, BG);

items.forEach((x, idx) => {
  const cx = (idx % cols) * tile, cy = Math.floor(idx / cols) * (tile + cap);
  let rule;
  const S = x.states ?? states, C = x.colors ?? colors;
  try { rule = parseCode(x.c, S, C); } catch (e) { console.error('bad code', x.c, e.message); return; }
  const steps = typeof x.steps === 'number' ? x.steps : parseInt(stepsArg, 10);
  const run = simulate(rule, steps);
  const pad = 5;
  const w = run.maxx - run.minx + 1, h = run.maxy - run.miny + 1;
  const scale = Math.min((tile - 2 * pad) / w, (tile - 2 * pad) / h);
  const dw = w * scale, dh = h * scale;
  const ox = cx + (tile - dw) / 2, oy = cy + (tile - dh) / 2;
  const pal = PALETTES[C - 1] || PALETTES[1];
  for (const [key, val] of run.cells) {
    const X = Math.floor(key / SPAN) - OFF;
    const Y = key - (X + OFF) * SPAN - OFF;
    const col = pal[val % pal.length];
    if (scale >= 1) raster.rect(Math.round(ox + (X - run.minx) * scale), Math.round(oy + (Y - run.miny) * scale), Math.ceil(scale), Math.ceil(scale), col);
    else raster.px(Math.floor(ox + (X - run.minx + 0.5) * scale), Math.floor(oy + (Y - run.miny + 0.5) * scale), col);
  }
  // ant position dot
  if (scale >= 1) {
    raster.rect(Math.round(ox + (run.x - run.minx) * scale), Math.round(oy + (run.y - run.miny) * scale), Math.ceil(scale), Math.ceil(scale), [30, 100, 220, 255]);
  }
  if (labels === 'index') drawText(raster, String(parseInt(arg('start-index', '0'), 10) + idx), cx + 5, cy + tile + 3, [90, 80, 70, 255], 2);
});

const abs = path.resolve(root, out);
fs.mkdirSync(path.dirname(abs), { recursive: true });
fs.writeFileSync(abs, raster.png());
console.log('sheet', path.relative(root, abs), `${W}x${H}`, items.length, 'items');
