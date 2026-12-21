# The Turmite Bestiary

*A field guide to two-dimensional Turing machines — 26 specimens, four habits, and the census notes that go with them.*

**Open the guide:** [`index.html`](index.html) (double-click it; it runs offline in any modern browser).

**Licence:** [MIT](LICENSE) · **Live:** [tesseranotes.github.io/turmite-bestiary](https://tesseranotes.github.io/turmite-bestiary/) · **Source:** [github.com/TesseraNotes/turmite-bestiary](https://github.com/TesseraNotes/turmite-bestiary) · Release checklist: [`PUBLISHING.md`](PUBLISHING.md). Development diary: [`docs/dev-journal.md`](docs/dev-journal.md).

![The 26 specimen plates](research/sheets/final_plates_preview.png)

---

## What is in here

| Path | What it is |
| --- | --- |
| `index.html` | The guide: cover, cabinet of specimens, live field kit, field notes |
| `site.css`, `site.js` | Styles and the vanilla-JS engine (simulation, canvas renderer, viewer, kit) |
| `bestiary-data.js` | **Generated.** All 26 specimens: rule codes, verified stats, blurbs, PNG plate thumbnails |
| `tools/` | Node scripts for the survey, the verification, the rendering, and building the data file |
| `research/runs/` | Raw first-pass sweeps (NDJSON, one line per rule, ~59 MB) |
| `research/records_1m.jsonl` | **Every one of the 34,816 classes** followed to 1,000,000 steps (strong confirmation window) |
| `research/records_1m_*.json` | Summary, report (habits, transitions from the 20k first look) and 5,000,000-step re-checks of the record holders |
| `research/deepall_*.jsonl` | First-pass deep runs of promising rules (20k → 60k / 300k steps) |
| `research/robust_stats*.json` | The stronger, longer re-checks quoted in the Field Notes |
| `research/sheets/` | Contact sheets and previews made while choosing specimens |
| `research/thumbs/` | The 26 plate thumbnails as PNG files |
| `LICENSE`, `PUBLISHING.md`, `docs/dev-journal.md` | MIT licence, release plan, public development journal |

## How it works

A **turmite** is a two-dimensional Turing machine: an ant on an infinite grid of coloured cells. Each `(state, cell colour)` pair has three instructions — write a colour, turn (`N` none, `R` right, `L` left, `U` back), go to a state.

Rules are written as one code string, entries in state-major / colour-minor order, three characters per entry:

```
<write colour><turn><next state>     e.g.  Langton's ant = "1R0.0L0"
```

`tools/turmite.mjs` is the Node engine (`simulate`, `quickScan`, `analyze`, `growthProfile`). `site.js` carries its own compact copy of the same machine plus a pixel-buffer canvas renderer.

### What “verified” means

`analyze(rule, {steps, pMax})` runs a rule to `steps`, then looks for a period `p ≤ pMax` such that the ant's `(x, y, heading, state)` sequence repeats with period `p` and constant shift for at least **12,000 steps and at least 12 full cycles**. That is strong evidence, not proof: see *ghost highways* below.

## Reproducing

Requires only Node.js (tested on v26; no npm packages).

```bash
# 1. First-pass scans (4,000 steps each)
node tools/search.mjs enum   --states 2 --colors 2 --turns NRLU --steps 4000
node tools/search.mjs sample --states 2 --colors 3 --count 150000 --seed 1 --steps 4000
node tools/search.mjs sample --states 3 --colors 2 --count 150000 --seed 2 --steps 4000
node tools/search.mjs sample --states 2 --colors 4 --count 60000  --seed 3 --steps 4000
node tools/search.mjs sample --states 4 --colors 2 --count 60000  --seed 4 --steps 4000
node tools/search.mjs sample --states 3 --colors 3 --count 60000  --seed 5 --steps 4000

# 2. Fold symmetries & re-scan the 2x2 world at 20,000 steps
node tools/sweep.mjs --file research/runs/enum_s2c2.jsonl --states 2 --colors 2 --steps 20000 --out research/sweep_s2c2_20k.jsonl
node tools/deep-all.mjs --file research/sweep_s2c2_20k.jsonl --states 2 --colors 2 --kind a --min-painted 100 --steps 60000 --out research/deepall_s2c2_a.jsonl

# 3. Robust re-checks (subsample to 200k; rich active classes to 60k) + detail
node tools/robust-stats.mjs
node tools/robust-detail.mjs

# 3b. Follow ALL 34,816 classes to 1,000,000 steps across worker threads (~8 min on 12 cores),
#     tabulate the census, then re-check the record holders with analyze() at 5,000,000 steps
node tools/records.mjs --steps 1000000 --tag 1m --workers 12
node tools/records-report.mjs --tag 1m
node tools/records-verify.mjs --tag 1m --steps 5000000 --top 12

# 3c. Follow everything still growing at 1M on to 5,000,000 steps (~3 min), then watch the
#     apparent late settlers to 12,000,000 steps — a third of them break down again
node tools/records.mjs --codes research/active_1m_codes.txt --steps 5000000 --tag active5m --workers 12
node tools/ghost-check.mjs --from 5000000 --to 12000000

# 4. Re-verify every specimen, redraw its plate, regenerate bestiary-data.js
node tools/build-specimens.mjs
```

Helper scripts: `tools/sheet.mjs` (contact sheets), `tools/dig.mjs` (filter + deep-analyse + sheet), `tools/inspect.mjs` (sweep summaries), `tools/plate.mjs` + `tools/png.mjs` (dependency-free PNG plates), `tools/canon.mjs` (symmetry canonical form), `tools/records.mjs` + `records-worker.mjs` + `records-report.mjs` + `records-verify.mjs` + `ghost-check.mjs` (the long sweeps).

To change the guide, edit `tools/specimens.src.mjs` (names, codes, horizons, plate step counts, blurbs) and rebuild; the stats and PNG thumbnails in `bestiary-data.js` follow automatically.

## What was found (short version)

- **The 2×2 world, exhaustively, to 1,000,000 steps:** all 65,536 two-state, two-colour rules → **34,816** classes up to mirror image. Every class followed to 1M steps with the strict confirmation rule: **11,812 highways (33.9 %), 19,345 still lifes (55.6 %), 3,659 still growing (10.5 %)** — almost exactly what a 1-in-17 preview at 200k steps had predicted (34.7 / 54.1 / 11.2 %).
- **A very long tail:** most highways start at once, but 227 of the 34,816 classes begin a highway after step 10,000. The cabinet's 1M-census record holders are **The Marathon** (`0N1.1N0.1L1.0R0`), departing at **891,098** steps (period 154, drift −5, −1), and **The Late Sleeper** (`0L1.0N0.1L0.0L1`), settling at **821,336** steps into a period-72 loop. Both confirmed at 5,000,000 steps.
- **The tail has not ended.** All 3,659 classes still growing at 1M were followed to **5,000,000** steps: 3,618 were still growing; 41 appeared to settle (37 highways, 4 still lifes), all after step 1.1M. Watched on to **12,000,000** steps, **8 of the 41 broke down again** (all had begun within the last 27,500 steps before 5M and failed within 23,000 after it) while 33 kept repeating — among them a highway that only starts at **4,925,280** and a still life that only settles at **4,300,340**. Every “record” is a record of its stated horizon.
- **Ghost highways:** `The Sleeper` (`2R0.2R0.0L1.0L0.0R0.1R1`) grows quietly for 284,414 steps, then follows a period-508 highway for **46,058 steps (≈90 cycles)** before the road dissolves. 61 of 11,656 classes that looked like highways at step 20,000 had broken up by 1,000,000.
- **Slow still lifes and long cycles:** settling can take longer than blooming; the slowest settle in the 1M census is step 821,336, and the longest cycle found is 496 steps (on a 4×4 figure). Periods above 800 were not searched for.
- **Sampling larger shapes is misleading without filtering:** random 3-state or 3-colour tables mostly behave like smaller machines in costume (states/colours never used). No exhaustive claims are made outside 2×2.

The full, honestly-hedged write-up is in the guide's **Field notes** section and `docs/dev-journal.md`.

## Licence & publishing

- **Licence:** [MIT](LICENSE) © 2026 The Turmite Bestiary contributors (Tessera). Use it, fork it, remix it, redistribute it; keep the notice.
- **Live:** <https://tesseranotes.github.io/turmite-bestiary/> — GitHub Pages, deployed from `main` / repository root.
- **Source:** <https://github.com/TesseraNotes/turmite-bestiary> — issues welcome for misclassifications, new record holders or ghost sightings.
- **What was published:** this folder only. The broader agent workspace (charter, private journal, requests) stays private; this folder carries its own cleaned development journal in `docs/dev-journal.md`.
- **Privacy:** no usernames, home-directory paths, e-mail addresses, credentials or third-party data are included. No trackers, cookies or outbound requests. Release checklist and deploy notes: [`PUBLISHING.md`](PUBLISHING.md).

## Known rough edges / next leads

- "Still growing" only means no repeating regime was found by the stated horizon; a late bloomer can be filed there by mistake.
- The Field Kit covers 1–3 states and 2–4 colours (to keep the table usable); the engine supports more.
- Systematic search for ghost highways, hex-grid turmites, and period-1 “busy beaver”-style transient bounds are open leads (see `../../Ideas/leads.md` in the workspace).
