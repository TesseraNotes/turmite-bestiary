// inspect.mjs — quick summaries of a runs/*.jsonl sweep file.
// usage: node tools/inspect.mjs <file> [--top n]
import fs from 'node:fs';
import path from 'node:path';

const file = process.argv[2];
const topN = parseInt(process.argv[process.argv.indexOf('--top') + 1] || '15', 10);
const rows = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const N = rows.length;
const pct = (x) => (100 * x / N).toFixed(1) + '%';

const kinds = { h: 0, r: 0, a: 0 };
for (const r of rows) kinds[r.k]++;

const quant = (arr, q) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(q * (s.length - 1))]; };
console.log(`\n== ${path.basename(file)}  (${N} rules)`);
console.log(`highway ${kinds.h} (${pct(kinds.h)})  repeat ${kinds.r} (${pct(kinds.r)})  active ${kinds.a} (${pct(kinds.a)})`);

const nz = rows.filter((r) => r.n > 0);
console.log(`never-painted: ${N - nz.length} (${pct(N - nz.length)})`);
for (const key of ['n', 'w', 'h', 'g', 'r']) {
  const vals = nz.map((r) => r[key]);
  console.log(`  ${key}: p10=${quant(vals, 0.1)} p50=${quant(vals, 0.5)} p90=${quant(vals, 0.9)} p99=${quant(vals, 0.99)} max=${Math.max(...vals)}`);
}

// highways: displacement statistics
const hw = rows.filter((r) => r.k === 'h');
const steep = hw.filter((r) => Math.abs(r.dx) + Math.abs(r.dy) > 0);
const speeds = steep.map((r) => Math.hypot(r.dx, r.dy) / r.p).sort((a, b) => b - a);
console.log(`highways with nonzero displacement: ${steep.length}; max speed ${speeds[0]?.toFixed(3)}; median ${speeds[Math.floor(speeds.length / 2)]?.toFixed(3)}`);
const pCount = {};
for (const r of hw) pCount[r.p] = (pCount[r.p] || 0) + 1;
console.log('  period histogram (top):', Object.entries(pCount).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => `${k}:${v}`).join(' '));

function show(title, arr) {
  console.log(`\n-- ${title}`);
  for (const r of arr) console.log(`  ${r.c.padEnd(20)} ${r.k} p=${String(r.p).padStart(3)} d=(${r.dx},${r.dy})  ${r.w}x${r.h}  painted=${r.n}  growth=${r.g} ratio=${r.r}`);
}
const byN = [...nz].sort((a, b) => b.n - a.n);
show('most painted (4000 steps)', byN.slice(0, topN));

const active = rows.filter((r) => r.k === 'a').sort((a, b) => b.n - a.n);
show('active, most painted', active.slice(0, topN));

const grow = rows.filter((r) => r.k === 'a' && r.n > 500).sort((a, b) => b.g - a.g);
show('active, fastest-growing', grow.slice(0, topN));

// sparse & large highways (draw long lines)
const lines = hw.filter((r) => r.n > 100 && r.g > 100).sort((a, b) => b.g - a.g);
show('highways, largest late growth', lines.slice(0, topN));
