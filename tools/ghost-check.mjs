// ghost-check.mjs — take the classes that *appeared* to settle between 1M and 5M
// (from records_active5m) and watch them longer: does the settled regime hold?
// usage: node tools/ghost-check.mjs [--from 5000000] [--to 12000000]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, simulate } from './turmite.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };
const from = parseInt(arg('from', '5000000'), 10);
const to = parseInt(arg('to', '12000000'), 10);
const rec = fs.readFileSync(path.join(root, 'research', 'records_active5m.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const settled = rec.filter((r) => r.k === 'h' || r.k === 'r');

const results = [];
for (const r of settled) {
  const rule = parseCode(r.c, 2, 2);
  const run = simulate(rule, to, { record: true });
  const rx = run.record.x, ry = run.record.y, rd = run.record.dir, rs = run.record.state;
  const p = r.p, dx = r.dx, dy = r.dy;
  const fails = (k) => { const b = k + p; return rx[b] - rx[k] !== dx || ry[b] - ry[k] !== dy || rd[k] !== rd[b] || rs[k] !== rs[b]; };
  let firstFail = -1;
  for (let k = from; k + p <= to; k++) if (fails(k)) { firstFail = k; break; }
  // how long after `from` did the relation hold (in steps)?
  const heldUntil = firstFail < 0 ? to : firstFail + p;
  results.push({ c: r.c, kindAt5m: r.k, p, dx, dy, tr: r.tr, heldUntil, extra: firstFail < 0 ? null : heldUntil - from, brokeBy: firstFail < 0 ? null : to });
  console.log(`${r.k === 'h' ? 'HW' : 'SL'} ${r.c.padEnd(20)} tr5M=${String(r.tr).padStart(7)} p=${String(p).padStart(3)} d=(${dx},${dy})  ${firstFail < 0 ? 'STILL HOLDS at ' + to : 'BROKE at step ' + heldUntil + ' (+' + (heldUntil - from) + ')'}`);
}
fs.writeFileSync(path.join(root, 'research', 'records_active5m_ghostcheck.json'), JSON.stringify({ from, to, results }, null, 2));
const broken = results.filter((x) => x.heldUntil < to).length;
console.log(`\n${settled.length} apparent settlers at 5M; ${broken} broke before ${to}; ${settled.length - broken} still holding.`);
