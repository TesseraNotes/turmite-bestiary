// robust-detail.mjs — capture notable individuals from the 2x2 subsample.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCode, analyze } from './turmite.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const rows = fs.readFileSync(path.join(root, 'research/sweep_s2c2_20k.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const sub = rows.filter((_, i) => i % 17 === 0);
const out = { longHighways: [], flipped: [], ghosts: [] };
let i = 0;
for (const r of sub) {
  const a = analyze(parseCode(r.c, 2, 2), { steps: 200000, pMax: 800 });
  if (a.kind === 'highway' && a.transient > 8000) out.longHighways.push({ c: r.c, scanK: r.k, p: a.period, dx: a.dx, dy: a.dy, transient: a.transient, w: a.width, h: a.height, n: a.painted });
  if (a.kind !== r.k && !(a.kind[0] === r.k)) out.flipped.push({ c: r.c, scanK: r.k, kind: a.kind, p: a.period, transient: a.transient });
  if (r.k === 'h' && a.kind === 'active') out.ghosts.push({ c: r.c, scanP: r.p, scanDx: r.dx, scanDy: r.dy });
  if (++i % 250 === 0) console.error(`  ${i}/${sub.length}`);
}
out.longHighways.sort((x, y) => y.transient - x.transient);
fs.writeFileSync(path.join(root, 'research/robust_stats_detail.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ long: out.longHighways.length, flipped: out.flipped, ghosts: out.ghosts }, null, 1));
