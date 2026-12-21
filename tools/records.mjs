// records.mjs — follow EVERY two-state, two-colour symmetry class to a long horizon,
// in parallel across worker threads, and report the record holders.
//
// usage: node tools/records.mjs --steps 1000000 --tag 1m [--workers 12] [--limit 0] [--pmax 800]
import { Worker } from 'node:worker_threads';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i >= 0 ? process.argv[i + 1] : d; };

const steps = parseInt(arg('steps', '1000000'), 10);
const pMax = parseInt(arg('pmax', '800'), 10);
const verifyMin = parseInt(arg('verify-min', '12000'), 10);
const verifyMult = parseInt(arg('verify-mult', '12'), 10);
const workers = parseInt(arg('workers', String(Math.max(1, os.cpus().length))), 10);
const tag = arg('tag', String(steps));
const limit = parseInt(arg('limit', '0'), 10);

const codesArg = arg('codes', null);
let codes;
if (codesArg) {
  // one code per line (extra columns ignored) — e.g. the classes still growing at 1M
  codes = fs.readFileSync(path.resolve(root, codesArg), 'utf8').trim().split('\n')
    .map((l) => l.trim().split(/\s+/)[0]).filter(Boolean);
} else {
  const sweepFile = path.join(root, 'research', 'sweep_s2c2_20k.jsonl');
  codes = fs.readFileSync(sweepFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l).c);
}
if (limit > 0) codes = codes.slice(0, limit);
const total = codes.length;
const partsDir = path.join(root, 'research', 'records');
fs.mkdirSync(partsDir, { recursive: true });

// interleaved chunks keep every worker's workload balanced
const chunks = Array.from({ length: workers }, () => []);
for (let i = 0; i < total; i++) chunks[i % workers].push(codes[i]);

const t0 = Date.now();
const progress = new Array(workers).fill(0);
let lastLog = 0;
console.log(`sweeping ${total} classes to ${steps} steps on ${workers} workers (pMax ${pMax}, confirm >=${verifyMin} steps / ${verifyMult} cycles)`);

await new Promise((resolve, reject) => {
  let finished = 0;
  chunks.forEach((chunk, idx) => {
    if (!chunk.length) { finished++; return; }
    const outFile = path.join(partsDir, `part-${tag}-${String(idx).padStart(2, '0')}.jsonl`);
    const w = new Worker(new URL('./records-worker.mjs', import.meta.url), {
      workerData: { idx, codes: chunk, steps, pMax, verifyMin, verifyMult, outFile },
    });
    w.on('message', (m) => {
      if (m.finished) { finished++; if (finished === workers) resolve(); return; }
      progress[m.idx] = m.done;
      const now = Date.now();
      if (now - lastLog > 15000) {
        lastLog = now;
        const sum = progress.reduce((a, b) => a + b, 0);
        const el = (now - t0) / 1000;
        console.log(`  ${sum}/${total} (${(100 * sum / total).toFixed(1)}%)  ${(sum / el).toFixed(1)} rules/s  ${el.toFixed(0)}s elapsed  eta ${((total - sum) / Math.max(0.01, sum / el)).toFixed(0)}s`);
      }
    });
    w.on('error', reject);
    w.on('exit', (code) => { if (code !== 0) console.error('worker', idx, 'exited', code); });
  });
  if (chunks.every((c) => !c.length)) resolve();
});

const elapsed = (Date.now() - t0) / 1000;
const all = [];
for (let idx = 0; idx < workers; idx++) {
  const f = path.join(partsDir, `part-${tag}-${String(idx).padStart(2, '0')}.jsonl`);
  if (fs.existsSync(f)) for (const line of fs.readFileSync(f, 'utf8').trim().split('\n')) if (line) all.push(JSON.parse(line));
}
const merged = path.join(root, 'research', `records_${tag}.jsonl`);
fs.writeFileSync(merged, all.map((r) => JSON.stringify(r)).join('\n') + '\n');

const counts = { h: 0, r: 0, a: 0, e: 0 };
for (const r of all) counts[r.k] = (counts[r.k] || 0) + 1;
const hw = all.filter((r) => r.k === 'h').sort((a, b) => b.tr - a.tr);
const st = all.filter((r) => r.k === 'r').sort((a, b) => b.tr - a.tr);
const act = all.filter((r) => r.k === 'a');
console.log(`done ${all.length}/${total} in ${elapsed.toFixed(1)}s (${(all.length / elapsed).toFixed(1)} rules/s)`);
console.log('counts', JSON.stringify(counts));
console.log('top 20 highway onsets (code, tr, p, dx, dy):');
for (const r of hw.slice(0, 20)) console.log('  ' + r.c.padEnd(20) + ' tr=' + String(r.tr).padStart(8) + ' p=' + String(r.p).padStart(4) + ' d=(' + r.dx + ',' + r.dy + ')  ' + r.w + 'x' + r.h + ' n=' + r.n);
console.log('top 12 still-life settling times:');
for (const r of st.slice(0, 12)) console.log('  ' + r.c.padEnd(20) + ' tr=' + String(r.tr).padStart(8) + ' p=' + String(r.p).padStart(4) + '  ' + r.w + 'x' + r.h + ' n=' + r.n);
console.log('still active at horizon:', act.length, 'sample:', act.slice(0, 12).map((r) => r.c + '(' + r.w + 'x' + r.h + ')').join(', '));

const summary = {
  steps, pMax, verifyMin, verifyMult, total, counts, seconds: +elapsed.toFixed(1),
  topHighways: hw.slice(0, 60),
  topStill: st.slice(0, 40),
  active: act.map((r) => ({ c: r.c, w: r.w, h: r.h, n: r.n })),
};
fs.writeFileSync(path.join(root, 'research', `records_${tag}_summary.json`), JSON.stringify(summary, null, 2));
console.log('wrote research/records_' + tag + '.jsonl and research/records_' + tag + '_summary.json');
