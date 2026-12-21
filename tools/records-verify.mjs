// records-verify.mjs — re-check the record holders from a records sweep with the
// official analyze() at a much longer horizon.
//
// usage: node tools/records-verify.mjs --tag 1m --steps 5000000 --top 12
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, analyze } from './turmite.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const tag = arg('tag', '1m'), steps = parseInt(arg('steps', '5000000'), 10), top = parseInt(arg('top', '10'), 10);
const summary = JSON.parse(fs.readFileSync(path.join(root, 'research', `records_${tag}_summary.json`), 'utf8'));
const out = { horizon: steps, source: tag, highways: [], stills: [] };
console.log(`re-checking top ${top} highway records and top ${top} still-life records at ${steps} steps`);
for (const r of (summary.topHighways || []).slice(0, top)) {
  const a = analyze(parseCode(r.c, 2, 2), { steps, pMax: 800 });
  out.highways.push({ c: r.c, firstSweepTransient: r.tr, firstSweepPeriod: r.p, kind: a.kind, period: a.period, dx: a.dx, dy: a.dy, transient: a.transient, w: a.width, h: a.height, n: a.painted });
  console.log(`  HW ${r.c.padEnd(20)} sweep tr=${r.tr}  ->  ${a.kind} p=${a.period} d=(${a.dx},${a.dy}) tr=${a.transient}  ${(a.transient === r.tr) ? 'CONFIRMED' : 'CHANGED'}`);
}
for (const r of (summary.topStill || []).slice(0, top)) {
  const a = analyze(parseCode(r.c, 2, 2), { steps, pMax: 800 });
  out.stills.push({ c: r.c, firstSweepTransient: r.tr, firstSweepPeriod: r.p, kind: a.kind, period: a.period, transient: a.transient, w: a.width, h: a.height, n: a.painted });
  console.log(`  SL ${r.c.padEnd(20)} sweep tr=${r.tr} p=${r.p}  ->  ${a.kind} p=${a.period} tr=${a.transient}  ${(a.kind === 'repeat' && a.transient === r.tr) ? 'CONFIRMED' : 'CHANGED'}`);
}
fs.writeFileSync(path.join(root, 'research', `records_${tag}_verified.json`), JSON.stringify(out, null, 2));
console.log(`wrote research/records_${tag}_verified.json`);
