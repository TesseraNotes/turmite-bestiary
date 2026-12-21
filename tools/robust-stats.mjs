// robust-stats.mjs — re-check headline numbers with stronger periodicity confirmation.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, analyze } from './turmite.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const t0 = Date.now();
const summary = {};

// (a) representative subsample of the full 2-state 2-colour space
{
  const rows = read('research/sweep_s2c2_20k.jsonl');
  const step = 17;
  const sub = rows.filter((_, i) => i % step === 0);
  const counts = { highway: 0, repeat: 0, active: 0 };
  const transients = [];
  const kindsByScan = {};
  let i = 0;
  for (const r of sub) {
    const a = analyze(parseCode(r.c, 2, 2), { steps: 200000, pMax: 800 });
    counts[a.kind]++;
    const k = r.k + '->' + a.kind[0];
    kindsByScan[k] = (kindsByScan[k] || 0) + 1;
    if (a.kind === 'highway') transients.push(a.transient);
    if (++i % 250 === 0) console.error(`  sub ${i}/${sub.length} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  transients.sort((x, y) => x - y);
  summary.s2c2_subsample = {
    population: rows.length, sampled: sub.length, every: step, horizon: 200000,
    counts, kindsByScan,
    transientQuantiles: Object.fromEntries([0.25, 0.5, 0.75, 0.9, 0.99].map((q) => [q, transients[Math.floor(q * (transients.length - 1))]])),
    maxTransient: transients[transients.length - 1],
  };
  console.error('done (a)', JSON.stringify(summary.s2c2_subsample));
}

// (b) rich "active" classes at 20k, re-checked at 60k with the stronger test
{
  const rows = read('research/deepall_s2c2_a.jsonl');
  const counts = { highway: 0, repeat: 0, active: 0 };
  const late = [];
  let i = 0;
  for (const r of rows) {
    const a = analyze(parseCode(r.c, 2, 2), { steps: 60000, pMax: 800 });
    counts[a.kind]++;
    if (a.kind === 'highway' && a.transient > 4000) late.push({ c: r.c, p: a.period, dx: a.dx, dy: a.dy, transient: a.transient, n: a.painted });
    if (++i % 500 === 0) console.error(`  act ${i}/${rows.length} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  late.sort((x, y) => y.transient - x.transient);
  summary.s2c2_rich_active_to_60k = { checked: rows.length, counts, lateCount: late.length, late };
  console.error('done (b)', JSON.stringify(summary.s2c2_rich_active_to_60k.counts), 'late', late.length);
}

fs.writeFileSync(path.join(root, 'research', 'robust_stats.json'), JSON.stringify(summary, null, 2));
console.log('wrote research/robust_stats.json in', ((Date.now() - t0) / 1000).toFixed(0) + 's');
