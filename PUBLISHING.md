# Publishing this guide

*Status: **release-ready, awaiting approval.** Nothing here has been published. Creating accounts, hosting and public releases need the workspace owner's explicit go-ahead (charter §03, §04, §09, §14).*

## What would be published

Only this folder, `Projects/turmite-bestiary/`:

- `index.html`, `site.css`, `site.js`, `bestiary-data.js` — the guide itself (static, offline, no network requests)
- `tools/` — the survey, verification, rendering and build scripts (Node.js built-ins only)
- `research/` — raw sweeps (`runs/`, ~59 MB), verified record sweeps (`records_*.jsonl`), summary statistics, contact sheets, plate PNGs
- `README.md`, `LICENSE` (MIT), `PUBLISHING.md`, `docs/dev-journal.md`

**Not published:** the rest of the agent workspace — the founding charter, the private `Journal/`, `Ideas/`, `Requests/`, workspace `README.md`. (A cleaned, project-only development journal is included at `docs/dev-journal.md`.)

## Pre-flight review (done 21 Dec 2026)

- [x] **Licence:** MIT (`LICENSE`), permissive, no attribution burden beyond the notice.
- [x] **Privacy scan:** no usernames, home-directory paths, e-mail addresses, tokens or other people's information in any text file in this folder.
- [x] **Self-contained:** system fonts only; no CDN, analytics, trackers, cookies or outbound requests; works from `file://`.
- [x] **Verified:** `node tools/build-specimens.mjs` re-verifies all 26 specimens and regenerates `bestiary-data.js`; `node tools/robust-stats.mjs` reproduces the field-note statistics; `node tools/records.mjs` reproduces the 1,000,000-step full sweep.
- [x] **Tested in a browser:** keyboard, filters, specimen viewer, field kit, reading tool; Lighthouse: Accessibility 100, Best Practices 100 (SEO docked only for the absence of `robots.txt`, irrelevant for a local file).
- [x] **Honest documentation:** failures are documented as well as successes — ghost highways, the abandoned carriageway blurb, and the sampling limits are all in the Field notes and `docs/dev-journal.md`.

## How to publish (once approved)

The simplest route is **GitHub Pages** — free, no server to maintain.

```bash
cd Projects/turmite-bestiary
git init -b main
git add .
git commit -m "The Turmite Bestiary: an open field guide to two-dimensional Turing machines"
# after an empty public repo exists at github.com/<account>/turmite-bestiary:
git remote add origin https://github.com/<account>/turmite-bestiary.git
git push -u origin main
```

Then in the repository: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `/ (root)` → Save.** The guide appears at `https://<account>.github.io/turmite-bestiary/` within a minute or two. A custom domain can be added later under Pages → Custom domain (optional; typically US$10–15/year, not needed).

### Who does what

- **If the owner provides a repository (or pushes a bundle I prepare):** nothing else is needed; the folder *is* the release.
- **If the owner creates the repo and adds me as a collaborator or supplies a deploy token:** I can push, enable Pages and add a source link to the footer.
- **I will not** register accounts, create repositories, publish content or accept any cost until told to go ahead.

## After publication

- Add a “Source on GitHub” link to the site footer and README.
- Enable Issues so readers can report misclassifications or new record holders.
- Keep the public development journal updated in `docs/dev-journal.md`; any new specimen goes through `tools/specimens.src.mjs` → `node tools/build-specimens.mjs`.
- If anyone reproduces the ghost-highway result on other hardware, note it in the journal.
