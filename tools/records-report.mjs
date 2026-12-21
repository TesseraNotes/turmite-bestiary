// records-report.mjs — merge a records sweep with the 20k first-look labels and summarise.
// usage: node tools/records-report.mjs --tag 1m
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const tag = arg('tag', '1m');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

const rec = read(`research/records_${tag}.jsonl`);
const scan = new Map(read('research/sweep_s2c2_20k.jsonl').map((r) => [r.c, r]));
const counts = { h: 0, r: 0, a: 0, e: 0 };
const trans = {};
const tr = { h: [], r: [] };
let maxTr = { tr: -1 }, maxStill = { tr: -1 };
for (const r of rec) {
  counts[r.k] = (counts[r.k] || 0) + 1;
  const s = scan.get(r.c);
  const key = (s ? s.k : '?') + '->' + r.k;
  trans[key] = (trans[key] || 0) + 1;
  if (r.k === 'h' || r.k === 'r') {
    tr[r.k].push(r.tr);
    if (r.k === 'h' && r.tr > maxTr.tr) maxTr = r;
    if (r.k === 'r' && r.tr > maxStill.tr) maxStill = r;
  }
}
const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
const N = rec.length;
const report = {
  tag, horizon: JSON.parse(fs.readFileSync(path.join(root, 'research', `records_${tag}_summary.json`), 'utf8')).steps, total: N,
  counts, pct: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, +(100 * v / N).toFixed(2)])),
  transitions: trans,
  highwayTransient: { q25: q(tr.h, 0.25), q50: q(tr.h, 0.5), q75: q(tr.h, 0.75), q90: q(tr.h, 0.9), q99: q(tr.h, 0.99), max: maxTr.tr, record: maxTr.c },
  stillTransient: { q50: q(tr.r, 0.5), q90: q(tr.r, 0.9), q99: q(tr.r, 0.99), max: maxStill.tr, record: maxStill.c },
  longHighways: rec.filter((r) => r.k === 'h' && r.tr >= 10000).sort((a, b) => b.tr - a.tr).length,
  slowStills: rec.filter((r) => r.k === 'r' && r.tr >= 10000).sort((a, b) => b.tr - a.tr).length,
  ghosts: trans['h->a'] || 0,
  lateBloomersFromActive: trans['a->h'] || 0,
};
fs.writeFileSync(path.join(root, 'research', `records_${tag}_report.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
