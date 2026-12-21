// plate.mjs — draw a turmite run as an engraved "specimen plate" on paper.
import { simulate, OFF, SPAN } from './turmite.mjs';
import { Raster } from './png.mjs';

export const PAPER = [247, 241, 227];
const INK = [31, 27, 22];
const RGBA = (c) => [c[0], c[1], c[2], 255];

export const PALETTES = {
  ink: { colors: [null, INK], marker: [184, 58, 36] },
  red: { colors: [null, [186, 60, 38]], marker: INK },
  multi: { colors: [null, [190, 62, 38], [34, 118, 120], [201, 146, 45], [98, 77, 152]], marker: INK },
};

/**
 * Draw run's board into raster rect (x0,y0,w,h), fit with margin.
 * Crisp integer cell size when possible, scatter-plot when the figure is larger
 * than the tile. Returns the transform used.
 */
export function drawRun(raster, x0, y0, w, h, run, paletteName, opts = {}) {
  const pal = PALETTES[paletteName] || PALETTES.multi;
  const margin = opts.margin ?? 0.07;
  const bw = run.maxx - run.minx + 1, bh = run.maxy - run.miny + 1;
  const avail = Math.min(w, h) * (1 - 2 * margin);
  const sf = avail / Math.max(bw, bh);          // device pixels per cell
  const oxF = x0 + (w - bw * sf) / 2, oyF = y0 + (h - bh * sf) / 2;
  const keyOf = (key) => {
    const xi = Math.floor(key / SPAN) - OFF;
    const yi = key - (xi + OFF) * SPAN - OFF;
    return [xi, yi];
  };

  if (sf >= 1) {
    // Pixel-aligned rectangles from fractional scale: fills the plate, crisp edges.
    for (const [key, val] of run.cells) {
      const [X, Y] = keyOf(key);
      const x1 = Math.round(oxF + (X - run.minx) * sf), x2 = Math.round(oxF + (X - run.minx + 1) * sf);
      const y1 = Math.round(oyF + (Y - run.miny) * sf), y2 = Math.round(oyF + (Y - run.miny + 1) * sf);
      raster.rect(x1, y1, Math.max(1, x2 - x1), Math.max(1, y2 - y1), RGBA(pal.colors[val]));
    }
    if (opts.showAnt !== false) {
      const ax = Math.round(oxF + (run.x - run.minx + 0.5) * sf) - 1, ay = Math.round(oyF + (run.y - run.miny + 0.5) * sf) - 1;
      const sz = sf >= 3 ? 3 : 2;
      raster.rect(ax - 1, ay - 1, sz + 2, sz + 2, RGBA(PAPER));
      raster.rect(ax, ay, sz, sz, RGBA(pal.marker));
    }
  } else {
    for (const [key, val] of run.cells) {
      const [X, Y] = keyOf(key);
      const px = Math.floor(oxF + (X - run.minx + 0.5) * sf);
      const py = Math.floor(oyF + (Y - run.miny + 0.5) * sf);
      raster.px(px, py, RGBA(pal.colors[val]));
    }
    if (opts.showAnt !== false) {
      const ax = Math.floor(oxF + (run.x - run.minx + 0.5) * sf), ay = Math.floor(oyF + (run.y - run.miny + 0.5) * sf);
      raster.rect(ax - 1, ay - 1, 3, 3, RGBA(pal.marker));
    }
  }
  return { sf };
}

/** A full thumbnail plate: paper background, hairline frame, drawing. */
export function renderPlate(rule, steps, paletteName, W = 560, H = 420) {
  const raster = new Raster(W, H, RGBA(PAPER));
  // hairline frame
  const line = [205, 196, 178, 255];
  const inset = 11;
  raster.rect(inset, inset, W - 2 * inset, 1, line);
  raster.rect(inset, H - inset - 1, W - 2 * inset, 1, line);
  raster.rect(inset, inset, 1, H - 2 * inset, line);
  raster.rect(W - inset - 1, inset, 1, H - 2 * inset, line);
  const run = simulate(rule, steps);
  drawRun(raster, 0, 0, W, H, run, paletteName, { margin: 0.09 });
  return { raster, run };
}
