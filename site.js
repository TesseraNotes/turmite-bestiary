/* ==========================================================================
   The Turmite Bestiary — site.js
   No dependencies. One data file (bestiary-data.js) + this script.
   ========================================================================== */
(function () {
  'use strict';

  var DATA = window.BESTIARY_DATA;
  if (!DATA) { console.error('bestiary-data.js did not load'); return; }

  /* ------------------------------------------------------------------ *
   *  Constants & small helpers
   * ------------------------------------------------------------------ */
  var TURN_DELTA = [0, 1, 3, 2];              // N, R, L, U
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0=up, 1=right, 2=down, 3=left
  var OFF = 1 << 23, SPAN = 1 << 24; // SPAN must be at least 2 * OFF; supports |coord| < 8.4M
  var TURNS = 'NRLU';
  var TURN_TITLES = ['straight', 'right', 'left', 'back'];
  var STATE_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];
  var COLOR_LABELS = ['blank', 'vermilion', 'teal', 'ochre', 'violet'];
  var SINGULAR = { road: 'Road builder', tessel: 'Tessellator', still: 'Still life', wander: 'Wanderer' };
  var GROUP_LABEL = {};
  DATA.groups.forEach(function (g) { GROUP_LABEL[g.id] = g.label; });

  var PALETTES = {
    ink: ['#f7f1e3', '#1f1b16'],
    red: ['#f7f1e3', '#ba3c26'],
    multi: ['#f7f1e3', '#be3e26', '#227678', '#c9922d', '#624d98']
  };
  var MARKERS = { ink: '#b83a24', red: '#1f1b16', multi: '#1f1b16' };
  var ICON_PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.2h3.2v11.6H3.5zM9.3 2.2h3.2v11.6H9.3z"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.4 2.2v11.6L13.4 8z"/></svg>';
  var DEFAULT_READING = 'The kit starts with Langton\u2019s ant. Change any instruction, or press \u201cTake a reading\u201d to run 40,000 steps ahead and check what the machine is up to.';

  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; });
  }
  function signed(n) { return (n > 0 ? '+' : '') + n; }
  function hexToPack(hex) {
    var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
  }
  function swatchColor(paletteName, val) {
    if (val === 0) return null;
    if (paletteName === 'ink') return PALETTES.ink[1];
    if (paletteName === 'red') return PALETTES.red[1];
    return PALETTES.multi[Math.min(val, PALETTES.multi.length - 1)];
  }
  function swatchHTML(val, color) {
    return color ? '<i class="sw" style="background:' + color + '"></i>' : '<i class="sw blank"></i>';
  }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }
  function speedFromSlider(v, min, max) { return Math.round(min * Math.pow(max / min, v / 100)); }
  function fmtSpeed(sps) {
    if (sps >= 1000) return fmt(Math.round(sps / 100) * 100) + ' steps/s';
    return sps + ' steps/s';
  }
  function turnLabel(t) { return TURN_TITLES[t]; }
  function colorName(c) { return c === 0 ? 'blank' : COLOR_LABELS[c]; }

  /* ------------------------------------------------------------------ *
   *  Rules
   * ------------------------------------------------------------------ */
  function parseRule(code, states, colors) {
    var clean = String(code).replace(/[\s.\u00b7,;:|]/g, '').toUpperCase();
    var n = states * colors;
    if (clean.length !== n * 3) throw new Error('Rule code has ' + (clean.length / 3) + ' entries, expected ' + n);
    var write = new Uint8Array(n), turn = new Uint8Array(n), next = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      var w = parseInt(clean[3 * i], 36), t = TURNS.indexOf(clean[3 * i + 1]), nx = parseInt(clean[3 * i + 2], 36);
      if (isNaN(w) || t < 0 || isNaN(nx) || w >= colors || nx >= states) throw new Error('Bad rule entry ' + clean.substr(3 * i, 3));
      write[i] = w; turn[i] = t; next[i] = nx;
    }
    return { states: states, colors: colors, write: write, turn: turn, next: next };
  }
  function ruleFromEntries(states, colors, entries) {
    var n = states * colors, write = new Uint8Array(n), turn = new Uint8Array(n), next = new Uint8Array(n);
    for (var i = 0; i < n; i++) { write[i] = entries[i].write; turn[i] = entries[i].turn; next[i] = entries[i].next; }
    return { states: states, colors: colors, write: write, turn: turn, next: next };
  }
  function codeOf(rule) {
    var parts = [];
    for (var i = 0; i < rule.states * rule.colors; i++) {
      parts.push(rule.write[i].toString(36).toUpperCase() + TURNS[rule.turn[i]] + rule.next[i].toString(36).toUpperCase());
    }
    return parts.join('.');
  }

  /* ------------------------------------------------------------------ *
   *  The machine
   * ------------------------------------------------------------------ */
  function Sim(rule) {
    this.rule = rule;
    this.reset();
  }
  Sim.prototype.reset = function () {
    this.cells = new Map();
    this.x = 0; this.y = 0; this.dir = 0; this.state = 0; this.steps = 0;
    this.minx = 0; this.maxx = 0; this.miny = 0; this.maxy = 0;
  };
  Sim.prototype.step = function (n) {
    var rule = this.rule, colors = rule.colors, write = rule.write, turn = rule.turn, next = rule.next;
    var cells = this.cells;
    var x = this.x, y = this.y, dir = this.dir, state = this.state;
    var minx = this.minx, maxx = this.maxx, miny = this.miny, maxy = this.maxy;
    for (var t = 0; t < n; t++) {
      var key = (x + OFF) * SPAN + (y + OFF);
      var c = cells.get(key) || 0;
      var i = state * colors + c;
      var w = write[i];
      if (w === 0) cells.delete(key); else cells.set(key, w);
      dir = (dir + TURN_DELTA[turn[i]]) & 3;
      state = next[i];
      x += DX[dir]; y += DY[dir];
      if (x < minx) minx = x; else if (x > maxx) maxx = x;
      if (y < miny) miny = y; else if (y > maxy) maxy = y;
    }
    this.x = x; this.y = y; this.dir = dir; this.state = state;
    this.steps += n; this.minx = minx; this.maxx = maxx; this.miny = miny; this.maxy = maxy;
  };
  Sim.prototype.clone = function () {
    var s = Object.create(Sim.prototype);
    s.rule = this.rule; s.cells = new Map(this.cells);
    s.x = this.x; s.y = this.y; s.dir = this.dir; s.state = this.state; s.steps = this.steps;
    s.minx = this.minx; s.maxx = this.maxx; s.miny = this.miny; s.maxy = this.maxy;
    return s;
  };

  /* Probe: run a private copy of the machine forward and look for a repeating
     regime in the last `win` steps before `budget`. Report only; never proof. */
  function probeRule(rule, base, budget, pMax) {
    var s = base.clone();
    var total = budget + pMax;
    var rx = new Int32Array(total + 1), ry = new Int32Array(total + 1);
    var rd = new Uint8Array(total + 1), rs = new Uint16Array(total + 1);
    var colors = rule.colors, write = rule.write, turn = rule.turn, next = rule.next;
    var cells = s.cells;
    var x = s.x, y = s.y, dir = s.dir, state = s.state;
    rx[0] = x; ry[0] = y; rd[0] = dir; rs[0] = state;
    for (var t = 1; t <= total; t++) {
      var key = (x + OFF) * SPAN + (y + OFF);
      var c = cells.get(key) || 0;
      var i = state * colors + c;
      var w = write[i];
      if (w === 0) cells.delete(key); else cells.set(key, w);
      dir = (dir + TURN_DELTA[turn[i]]) & 3;
      state = next[i];
      x += DX[dir]; y += DY[dir];
      rx[t] = x; ry[t] = y; rd[t] = dir; rs[t] = state;
    }
    var win = 8000;
    var found = null;
    for (var p = 1; p <= pMax && !found; p++) {
      var dx = rx[budget + p] - rx[budget], dy = ry[budget + p] - ry[budget];
      var ok = true;
      for (var k = budget - win; k <= budget; k++) {
        var b = k + p;
        if (rx[b] - rx[k] !== dx || ry[b] - ry[k] !== dy || rd[k] !== rd[b] || rs[k] !== rs[b]) { ok = false; break; }
      }
      if (ok) found = { p: p, dx: dx, dy: dy };
    }
    return { found: found, budget: budget, win: win };
  }

  /* ------------------------------------------------------------------ *
   *  Canvas view: pixel-buffer renderer with auto-fit camera & pan/zoom
   * ------------------------------------------------------------------ */
  function fillRect32(buf, W, H, x, y, w, h, c) {
    var x0 = x < 0 ? 0 : x, y0 = y < 0 ? 0 : y, x1 = x + w > W ? W : x + w, y1 = y + h > H ? H : y + h;
    for (var yy = y0; yy < y1; yy++) {
      var row = yy * W;
      for (var xx = x0; xx < x1; xx++) buf[row + xx] = c;
    }
  }

  function CanvasView(canvas, paletteName, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sim = opts.sim || null;
    this.interactive = opts.interactive !== false;
    this.onInteract = opts.onInteract || null;
    this.W = 0; this.H = 0; this.dpr = 1;
    this.img = null; this.buf = null;
    this.auto = true; this.snap = true;
    this.curS = 8; this.curX = 0; this.curY = 0;
    this.drag = null;
    this.setPalette(paletteName);
    var self = this;
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(function () { self.resize(); });
      this._ro.observe(canvas);
    } else {
      window.addEventListener('resize', function () { self.resize(); });
    }
    if (this.interactive) this._bind();
    this.resize();
  }
  CanvasView.prototype.setPalette = function (name) {
    this.paletteName = (name === 'ink' || name === 'red' || name === 'multi') ? name : 'multi';
    this.palCss = PALETTES[this.paletteName];
    this.pal32 = this.palCss.map(hexToPack);
    this.marker32 = hexToPack(MARKERS[this.paletteName]);
  };
  CanvasView.prototype.setSim = function (sim) {
    this.sim = sim; this.auto = true; this.snap = true;
    this.resize();
  };
  CanvasView.prototype.color32 = function (val) {
    if (this.paletteName === 'multi') return this.pal32[Math.min(val, this.pal32.length - 1)] || this.pal32[1];
    return val === 0 ? this.pal32[0] : this.pal32[1];
  };
  CanvasView.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var W = Math.max(1, Math.round(rect.width * dpr)), H = Math.max(1, Math.round(rect.height * dpr));
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H; this.dpr = dpr;
    this.canvas.width = W; this.canvas.height = H;
    this.img = this.ctx.createImageData(W, H);
    this.buf = new Uint32Array(this.img.data.buffer);
    this.img.data.fill(0);
    this.snap = true;
    if (this.sim) this.update(16);
  };
  CanvasView.prototype.fitTarget = function () {
    var s = this.sim;
    var bw = s.maxx - s.minx + 1, bh = s.maxy - s.miny + 1;
    var pad = Math.max(8 * this.dpr, Math.min(this.W, this.H) * 0.055);
    var scale = Math.min((this.W - 2 * pad) / (bw + 0.4), (this.H - 2 * pad) / (bh + 0.4));
    scale = clamp(scale, 0.012, 40 * this.dpr);
    return { s: scale, x: (s.minx + s.maxx) / 2, y: (s.miny + s.maxy) / 2 };
  };
  CanvasView.prototype.update = function (dtMs) {
    if (!this.sim || !this.W) return;
    if (this.auto) {
      var t = this.fitTarget();
      if (this.snap) {
        this.curS = t.s; this.curX = t.x; this.curY = t.y; this.snap = false;
      } else {
        var ratio = t.s / this.curS;
        if (ratio < 0.6 || ratio > 1.7) {
          /* the figure outgrew the view in a hurry: jump instead of lagging behind blank paper */
          this.curS = t.s; this.curX = t.x; this.curY = t.y;
        } else {
          var k = 1 - Math.exp(-Math.min(0.06, dtMs / 1000) * 10);
          this.curS += (t.s - this.curS) * k;
          this.curX += (t.x - this.curX) * k;
          this.curY += (t.y - this.curY) * k;
        }
      }
    }
    this.draw();
  };
  CanvasView.prototype.draw = function () {
    if (!this.W || !this.buf || !this.sim) return;
    var W = this.W, H = this.H, buf = this.buf, sim = this.sim;
    buf.fill(this.pal32[0]);
    var s = this.curS;
    var left = this.curX - W / (2 * s), top = this.curY - H / (2 * s);
    var cells = sim.cells, it, key, val, q, X, Y, c;
    if (s >= 1.25) {
      for (it = cells.entries(); ;) {
        var r = it.next(); if (r.done) break;
        key = r.value[0]; val = r.value[1];
        q = Math.floor(key / SPAN); X = q - OFF; Y = key - q * SPAN - OFF;
        var px0 = (X - 0.5 - left) * s, py0 = (Y - 0.5 - top) * s;
        var x0 = Math.round(px0), x1 = Math.round(px0 + s), y0 = Math.round(py0), y1 = Math.round(py0 + s);
        if (x1 <= 0 || y1 <= 0 || x0 >= W || y0 >= H) continue;
        c = this.color32(val);
        var xa = x0 < 0 ? 0 : x0, xb = x1 > W ? W : x1, ya = y0 < 0 ? 0 : y0, yb = y1 > H ? H : y1;
        for (var yy = ya; yy < yb; yy++) {
          var row = yy * W;
          for (var xx = xa; xx < xb; xx++) buf[row + xx] = c;
        }
      }
    } else {
      for (it = cells.entries(); ;) {
        var r2 = it.next(); if (r2.done) break;
        key = r2.value[0]; val = r2.value[1];
        q = Math.floor(key / SPAN); X = q - OFF; Y = key - q * SPAN - OFF;
        var px = Math.floor((X - left) * s + 0.5), py = Math.floor((Y - top) * s + 0.5);
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        buf[py * W + px] = this.color32(val);
      }
    }
    /* the ant */
    var ax = (sim.x - left) * s, ay = (sim.y - top) * s;
    if (ax > -20 && ay > -20 && ax < W + 20 && ay < H + 20) {
      var m = s >= 1.25 ? Math.max(2, Math.round(s * 0.6)) : 2;
      var h = m + Math.max(2, Math.round(m * 0.7));
      fillRect32(buf, W, H, Math.round(ax - h / 2), Math.round(ay - h / 2), h, h, this.pal32[0]);
      fillRect32(buf, W, H, Math.round(ax - m / 2), Math.round(ay - m / 2), m, m, this.marker32);
    }
    this.ctx.putImageData(this.img, 0, 0);
  };
  CanvasView.prototype.touched = function () {
    if (this.onInteract) this.onInteract();
  };
  CanvasView.prototype.zoomAt = function (px, py, factor) {
    if (!this.W || !this.sim) return;
    var ns = clamp(this.curS * factor, 0.01, 400);
    var wx = this.curX + (px - this.W / 2) / this.curS;
    var wy = this.curY + (py - this.H / 2) / this.curS;
    this.curX = wx - (px - this.W / 2) / ns;
    this.curY = wy - (py - this.H / 2) / ns;
    this.curS = ns;
    this.auto = false;
    this.touched();
    this.draw();
  };
  CanvasView.prototype.zoomCenter = function (factor) {
    this.zoomAt(this.W / 2, this.H / 2, factor);
  };
  CanvasView.prototype.fit = function () {
    this.auto = true; this.snap = false;
  };
  CanvasView.prototype._bind = function () {
    var self = this, cv = this.canvas;
    cv.addEventListener('wheel', function (e) {
      e.preventDefault();
      var rect = cv.getBoundingClientRect();
      if (rect.width < 2) return;
      var px = (e.clientX - rect.left) * (self.W / rect.width);
      var py = (e.clientY - rect.top) * (self.H / rect.height);
      var d = e.deltaY * (e.deltaMode === 1 ? 0.045 : 0.0014);
      self.zoomAt(px, py, clamp(Math.exp(-d), 0.5, 2));
    }, { passive: false });
    cv.addEventListener('pointerdown', function (e) {
      if (!self.sim) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      self.drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      cv.classList.add('dragging');
      self.auto = false; self.touched();
    });
    cv.addEventListener('pointermove', function (e) {
      var d = self.drag;
      if (!d || e.pointerId !== d.id) return;
      var rect = cv.getBoundingClientRect();
      if (rect.width < 2) return;
      var kx = self.W / rect.width, ky = self.H / rect.height;
      var dx = (e.clientX - d.x) * kx, dy = (e.clientY - d.y) * ky;
      d.x = e.clientX; d.y = e.clientY;
      if (dx || dy) { self.curX -= dx / self.curS; self.curY -= dy / self.curS; self.draw(); }
    });
    function endDrag(e) {
      if (!self.drag) return;
      if (e && e.pointerId !== undefined && e.pointerId !== self.drag.id) return;
      self.drag = null; cv.classList.remove('dragging');
    }
    cv.addEventListener('pointerup', endDrag);
    cv.addEventListener('pointercancel', endDrag);
    cv.addEventListener('dblclick', function () { self.fit(); });
  };

  /* ------------------------------------------------------------------ *
   *  Rule tables
   * ------------------------------------------------------------------ */
  function ruleTableHTML(rule, paletteName) {
    var S = rule.states, C = rule.colors, h = '';
    h += '<div class="rtable" style="--cols:' + C + '">';
    h += '<div class="rt-corner"></div>';
    for (var c = 0; c < C; c++) {
      h += '<div class="rt-col">' + swatchHTML(c, swatchColor(paletteName, c)) + '<span>' + (c === 0 ? 'blank' : COLOR_LABELS[c]) + '</span></div>';
    }
    for (var s = 0; s < S; s++) {
      h += '<div class="rt-row">State ' + STATE_LABELS[s] + '</div>';
      for (var cc = 0; cc < C; cc++) {
        var i = s * C + cc, w = rule.write[i], t = rule.turn[i], nx = rule.next[i];
        var title = 'In state ' + STATE_LABELS[s] + ' on a ' + colorName(cc) + ' cell: write ' + colorName(w) + ', turn ' + turnLabel(t) + ', go to state ' + STATE_LABELS[nx];
        h += '<div class="rt-cell" title="' + escapeHtml(title) + '">' +
          '<span class="rt-write">' + swatchHTML(w, swatchColor(paletteName, w)) + '</span>' +
          '<b class="rt-turn" title="turn ' + turnLabel(t) + '">' + TURNS[t] + '</b>' +
          '<span class="rt-next" title="next state">' + STATE_LABELS[nx] + '</span></div>';
      }
    }
    return h + '</div>';
  }

  /* ------------------------------------------------------------------ *
   *  Copy to clipboard (with fallback for file:// pages)
   * ------------------------------------------------------------------ */
  function copyText(text, btn) {
    var original = btn.dataset.label || btn.textContent;
    btn.dataset.label = original;
    function done() {
      btn.textContent = 'Copied';
      clearTimeout(btn._timer);
      btn._timer = setTimeout(function () { btn.textContent = original; }, 1500);
    }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        document.execCommand('copy'); ta.remove(); done();
      } catch (e) { /* give up quietly */ }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }

  /* ------------------------------------------------------------------ *
   *  Hero: Langton's ant, live
   * ------------------------------------------------------------------ */
  function initHero() {
    var canvas = $('hero-canvas'); if (!canvas) return;
    var sim = new Sim(parseRule('1R0.0L0', 1, 2));
    var PREROLL = 9350, CYCLE_END = 15600, RATE = 300;
    var stepsEl = $('hero-steps');
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sim.step(reduce ? 11500 : PREROLL);
    var view = new CanvasView(canvas, 'ink', { sim: sim, interactive: false });
    if (reduce) { stepsEl.textContent = 'step ' + fmt(sim.steps); return; }
    var visible = true;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[es.length - 1].isIntersecting; }, { threshold: 0.02 }).observe(canvas);
    }
    var last = performance.now(), acc = 0, frames = 0;
    function tick(now) {
      requestAnimationFrame(tick);
      var dt = Math.min(0.06, (now - last) / 1000); last = now;
      if (!visible) return;
      acc += dt * RATE;
      var n = Math.floor(acc); acc -= n;
      if (n > 0) {
        sim.step(n);
        if (sim.steps >= CYCLE_END) { sim.reset(); sim.step(PREROLL); view.auto = true; view.snap = true; }
      }
      view.update(dt * 1000);
      if (++frames % 6 === 0) stepsEl.textContent = 'step ' + fmt(sim.steps);
    }
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------ *
   *  Gallery
   * ------------------------------------------------------------------ */
  function verdictLine(e) {
    var s = e.stats;
    if (s.kind === 'highway') return 'Highway at step ' + fmt(s.transient) + ' · cycle ' + s.period;
    if (s.kind === 'repeat') return 'Settles at step ' + fmt(s.transient) + ' · loops every ' + s.period;
    return 'Still growing at step ' + fmt(e.horizon);
  }
  function shapeLine(e) { return plural(e.states, 'state') + ' · ' + plural(e.colors, 'colour'); }
  function factsFor(e) {
    var s = e.stats, H = fmt(e.horizon);
    if (s.kind === 'highway') return [
      ['Verdict', 'Highway'],
      ['Leaves at step', fmt(s.transient)],
      ['Cycle length', plural(s.period, 'step')],
      ['Drift per cycle', signed(s.dx) + ', ' + signed(s.dy) + ' cells'],
      ['Mean speed', s.speed.toFixed(3) + ' cells/step'],
      ['Still on it at', H + ' steps']
    ];
    if (s.kind === 'repeat') return [
      ['Verdict', 'Still life'],
      ['Settles at step', fmt(s.transient)],
      ['Cycle length', plural(s.period, 'step')],
      ['Figure', fmt(s.width) + ' × ' + fmt(s.height) + ' cells'],
      ['Cells painted', fmt(s.painted)],
      ['Still repeating at', H + ' steps']
    ];
    return [
      ['Verdict', 'Still growing'],
      ['Last checked at', H + ' steps'],
      ['Bounding box', fmt(s.width) + ' × ' + fmt(s.height) + ' cells'],
      ['Cells painted', fmt(s.painted)]
    ];
  }

  function initGallery() {
    var wrap = $('cards'), filters = $('filters'), countEl = $('card-count');
    if (!wrap || !filters) return;
    var active = 'all';

    filters.innerHTML = '<button type="button" class="chip" data-filter="all" aria-pressed="true">All specimens<sup>' + DATA.specimens.length + '</sup></button>' +
      DATA.groups.map(function (g) {
        var n = DATA.specimens.filter(function (s) { return s.group === g.id; }).length;
        return '<button type="button" class="chip" data-filter="' + g.id + '" data-group="' + g.id + '" aria-pressed="false"><i></i>' + g.label + '<sup>' + n + '</sup></button>';
      }).join('');

    wrap.innerHTML = DATA.specimens.map(function (s, idx) {
      return '<article class="card" role="button" tabindex="0" data-id="' + s.id + '" data-group="' + s.group + '">' +
        '<div class="card-plate"><img src="' + s.thumb + '" width="560" height="420" alt="" loading="lazy"></div>' +
        '<div class="card-body">' +
          '<div class="card-top"><span class="tag tag-' + s.group + '">' + SINGULAR[s.group] + '</span><span class="code">' + s.code + '</span></div>' +
          '<h3 class="card-name">' + escapeHtml(s.name) + '</h3>' +
          '<div class="card-foot"><span class="verdict">' + verdictLine(s) + '</span><span class="shape">' + shapeLine(s) + '</span></div>' +
        '</div></article>';
    }).join('');

    function applyFilter() {
      var visibleCount = 0;
      Array.prototype.forEach.call(wrap.children, function (card) {
        var show = active === 'all' || card.dataset.group === active;
        card.classList.toggle('is-hidden', !show);
        if (show) {
          visibleCount++;
          card.style.animation = 'none';
          void card.offsetWidth;
          card.style.animation = '';
        }
      });
      Array.prototype.forEach.call(filters.children, function (b) {
        b.setAttribute('aria-pressed', b.dataset.filter === active ? 'true' : 'false');
      });
      if (active === 'all') countEl.textContent = 'Showing all ' + DATA.specimens.length + ' specimens.';
      else {
        var g = DATA.groups.filter(function (x) { return x.id === active; })[0];
        countEl.textContent = 'Showing ' + visibleCount + ' of ' + DATA.specimens.length + ' — ' + g.label + ': ' + g.hint;
      }
    }
    filters.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-filter]'); if (!b) return;
      active = b.dataset.filter; applyFilter();
    });
    wrap.addEventListener('click', function (e) {
      var c = e.target.closest('.card'); if (c) openViewer(c.dataset.id);
    });
    wrap.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
      var c = e.target.closest('.card'); if (!c) return;
      e.preventDefault(); openViewer(c.dataset.id);
    });
    applyFilter();
  }

  /* ------------------------------------------------------------------ *
   *  Specimen viewer (modal sheet)
   * ------------------------------------------------------------------ */
  var viewer = { open: false, entry: null, sim: null, view: null, playing: true, speed: 900, acc: 0, last: 0, raf: 0, lastFocus: null, frame: 0, cache: {} };

  function setPlayIcon(btn, playing) {
    btn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    btn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    btn.setAttribute('title', playing ? 'Pause' : 'Play');
  }
  function applyViewerSpeed() {
    var v = parseInt($('v-speed').value, 10);
    viewer.speed = speedFromSlider(v, 30, 100000);
    $('v-speed-out').textContent = fmtSpeed(viewer.speed);
  }
  function updateViewerStats(force) {
    if (!viewer.sim) return;
    viewer.frame++;
    if (!force && viewer.frame % 3 !== 0) return;
    var s = viewer.sim, c = viewer.cache;
    var a = fmt(s.steps), b = fmt(s.cells.size), d = fmt(s.maxx - s.minx + 1) + ' × ' + fmt(s.maxy - s.miny + 1);
    if (c.a !== a) { $('v-steps').textContent = a; c.a = a; }
    if (c.b !== b) { $('v-cells').textContent = b; c.b = b; }
    if (c.d !== d) { $('v-box').textContent = d; c.d = d; }
  }
  function openViewer(id) {
    var entry = null;
    for (var i = 0; i < DATA.specimens.length; i++) if (DATA.specimens[i].id === id) entry = DATA.specimens[i];
    if (!entry) return;
    var num = DATA.specimens.indexOf(entry) + 1;
    var rule = parseRule(entry.code, entry.states, entry.colors);
    viewer.entry = entry;

    $('v-group').textContent = SINGULAR[entry.group] + ' · Nº ' + (num < 10 ? '0' + num : num) + ' of ' + DATA.specimens.length;
    $('v-name').textContent = entry.name;
    $('v-blurb').textContent = entry.blurb;
    var watchEl = $('v-watch');
    if (entry.watch) { watchEl.hidden = false; watchEl.lastElementChild.textContent = entry.watch; } else watchEl.hidden = true;
    $('v-facts').innerHTML = factsFor(entry).map(function (f) {
      return '<div><dt>' + escapeHtml(f[0]) + '</dt><dd>' + escapeHtml(f[1]) + '</dd></div>';
    }).join('');
    $('v-shape').textContent = shapeLine(entry);
    $('v-table').innerHTML = ruleTableHTML(rule, entry.palette);
    $('v-code').textContent = entry.code;
    $('v-canvas').setAttribute('aria-label', 'Live drawing of ' + entry.name + '. Scroll to zoom, drag to pan.');
    var copyBtn = $('v-copy'); copyBtn.textContent = 'Copy'; copyBtn.dataset.label = 'Copy';

    var overlay = $('viewer');
    viewer.lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('no-scroll');
    $('v-stage').classList.remove('touched');

    viewer.open = true;
    viewer.sim = new Sim(rule);
    viewer.playing = true;
    viewer.acc = 0;
    viewer.frame = 0;
    viewer.cache = {};
    setPlayIcon($('v-play'), true);
    applyViewerSpeed();

    if (!viewer.view) {
      viewer.view = new CanvasView($('v-canvas'), entry.palette, {
        sim: viewer.sim, interactive: true,
        onInteract: function () { $('v-stage').classList.add('touched'); }
      });
    } else {
      viewer.view.setPalette(entry.palette);
      viewer.view.setSim(viewer.sim);
    }
    viewer.view.resize();
    viewer.view.update(16);
    updateViewerStats(true);

    $('v-close').focus({ preventScroll: true });
    cancelAnimationFrame(viewer.raf);
    viewer.last = performance.now();
    viewer.raf = requestAnimationFrame(viewerTick);
  }
  function viewerTick(now) {
    if (!viewer.open) return;
    var dt = Math.min(0.06, (now - viewer.last) / 1000); viewer.last = now;
    if (viewer.playing) {
      viewer.acc += viewer.speed * dt;
      var n = Math.floor(viewer.acc);
      if (n > 0) {
        n = Math.min(n, 160000);
        viewer.acc -= n;
        viewer.sim.step(n);
      }
    }
    viewer.view.update(dt * 1000);
    updateViewerStats(false);
    viewer.raf = requestAnimationFrame(viewerTick);
  }
  function closeViewer() {
    if (!viewer.open) return;
    viewer.open = false;
    cancelAnimationFrame(viewer.raf);
    $('viewer').hidden = true;
    document.body.classList.remove('no-scroll');
    if (viewer.lastFocus && viewer.lastFocus.focus) {
      try { viewer.lastFocus.focus({ preventScroll: true }); } catch (e) { viewer.lastFocus.focus(); }
    }
  }
  function initViewer() {
    var overlay = $('viewer'), sheet = $('sheet');
    if (!overlay) return;
    $('v-close').addEventListener('click', closeViewer);
    overlay.addEventListener('mousedown', function (e) { if (e.target === overlay) closeViewer(); });
    document.addEventListener('keydown', function (e) {
      if (!viewer.open) return;
      if (e.key === 'Escape') { e.preventDefault(); closeViewer(); return; }
      if (e.key === 'Tab') {
        var items = Array.prototype.slice.call(overlay.querySelectorAll('button, input, [href], [tabindex]:not([tabindex="-1"])')).filter(function (el) {
          return !el.disabled && el.offsetParent !== null;
        });
        if (!items.length) return;
        var first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    $('v-play').addEventListener('click', function () {
      viewer.playing = !viewer.playing;
      viewer.acc = 0;
      setPlayIcon(this, viewer.playing);
    });
    $('v-step').addEventListener('click', function () {
      if (!viewer.open) return;
      viewer.playing = false; setPlayIcon($('v-play'), false);
      viewer.sim.step(1); viewer.view.update(16); updateViewerStats(true);
    });
    $('v-reset').addEventListener('click', function () {
      if (!viewer.open) return;
      viewer.sim.reset(); viewer.acc = 0; viewer.view.auto = true; viewer.view.snap = true;
      viewer.view.update(16); updateViewerStats(true);
    });
    $('v-speed').addEventListener('input', applyViewerSpeed);
    $('v-zoom-in').addEventListener('click', function () { viewer.view && viewer.view.zoomCenter(1.45); });
    $('v-zoom-out').addEventListener('click', function () { viewer.view && viewer.view.zoomCenter(1 / 1.45); });
    $('v-zoom-fit').addEventListener('click', function () { viewer.view && viewer.view.fit(); });
    $('v-copy').addEventListener('click', function () { if (viewer.entry) copyText(viewer.entry.code, this); });
  }

  /* ------------------------------------------------------------------ *
   *  Field kit
   * ------------------------------------------------------------------ */
  var kit = {
    states: 1, colors: 2,
    entries: [{ write: 1, turn: 1, next: 0 }, { write: 0, turn: 2, next: 0 }],
    rule: null, sim: null, view: null,
    playing: true, speed: 600, acc: 0, last: 0, visible: true, frame: 0, cache: {}
  };
  function kitPalette() { return kit.colors >= 3 ? 'multi' : 'red'; }

  function renderKitSegs() {
    var h = '';
    for (var s = 1; s <= 3; s++) h += '<button type="button" data-states="' + s + '" aria-pressed="' + (kit.states === s) + '" aria-label="' + plural(s, 'state') + '">' + s + '</button>';
    $('kit-states').innerHTML = h;
    h = '';
    for (var c = 2; c <= 4; c++) h += '<button type="button" data-colors="' + c + '" aria-pressed="' + (kit.colors === c) + '" aria-label="' + plural(c, 'colour') + '">' + c + '</button>';
    $('kit-colors').innerHTML = h;
  }
  function renderKitEditor(focusKey) {
    var S = kit.states, C = kit.colors, pal = kitPalette();
    var h = '<div class="keditor" style="--cols:' + C + '">';
    h += '<div class="rt-corner"></div>';
    for (var c = 0; c < C; c++) {
      h += '<div class="rt-col">' + swatchHTML(c, swatchColor(pal, c)) + '<span>' + (c === 0 ? 'blank' : COLOR_LABELS[c]) + '</span></div>';
    }
    for (var s = 0; s < S; s++) {
      h += '<div class="rt-row">State ' + STATE_LABELS[s] + '</div>';
      for (var cc = 0; cc < C; cc++) {
        var i = s * C + cc, e = kit.entries[i];
        var labelBase = 'State ' + STATE_LABELS[s] + ', ' + colorName(cc) + ' cell';
        h += '<div class="kentry">';
        h += '<button type="button" class="k-write" data-k="w-' + i + '" data-act="write" data-i="' + i + '" title="Write colour: ' + colorName(e.write) + ' — click to cycle" aria-label="' + labelBase + ': write ' + colorName(e.write) + '. Click to cycle."><span aria-hidden="true">\u2192</span>' + swatchHTML(e.write, swatchColor(pal, e.write)) + '</button>';
        h += '<span class="k-turns" role="group" aria-label="Turn for ' + labelBase + '">';
        for (var t = 0; t < 4; t++) {
          h += '<button type="button" data-k="t-' + i + '-' + t + '" data-act="turn" data-i="' + i + '" data-t="' + t + '" aria-pressed="' + (e.turn === t) + '" title="Turn ' + TURN_TITLES[t] + '" aria-label="Turn ' + TURN_TITLES[t] + '">' + TURNS[t] + '</button>';
        }
        h += '</span>';
        h += '<button type="button" class="k-next" data-k="n-' + i + '" data-act="next" data-i="' + i + '" title="Next state: ' + STATE_LABELS[e.next] + ' — click to cycle" aria-label="' + labelBase + ': next state ' + STATE_LABELS[e.next] + '. Click to cycle.">\u2192 state ' + STATE_LABELS[e.next] + '</button>';
        h += '</div>';
      }
    }
    h += '</div>';
    var editor = $('kit-editor');
    editor.innerHTML = h;
    if (focusKey) {
      var el = editor.querySelector('[data-k="' + focusKey + '"]');
      if (el) el.focus({ preventScroll: true });
    }
  }
  function setReading(kind, label, html) {
    var box = $('kit-reading');
    box.className = 'reading is-' + kind;
    box.querySelector('.rlabel').textContent = label;
    $('kit-reading-text').innerHTML = html;
  }
  function clearReading() { setReading('active', 'Reading', escapeHtml(DEFAULT_READING)); }

  function kitApply(focusKey) {
    kit.rule = ruleFromEntries(kit.states, kit.colors, kit.entries);
    kit.sim = new Sim(kit.rule);
    kit.acc = 0;
    $('kit-code').textContent = codeOf(kit.rule);
    renderKitSegs();
    renderKitEditor(focusKey);
    if (!kit.view) {
      kit.view = new CanvasView($('kit-canvas'), kitPalette(), {
        sim: kit.sim, interactive: true,
        onInteract: function () { $('kit-wrap').classList.add('touched'); }
      });
    } else {
      kit.view.setPalette(kitPalette());
      kit.view.setSim(kit.sim);
    }
    kit.view.resize();
    kit.view.update(16);
    updateKitStats(true);
  }

  function updateKitStats(force) {
    if (!kit.sim) return;
    kit.frame++;
    if (!force && kit.frame % 3 !== 0) return;
    var s = kit.sim, c = kit.cache;
    var a = fmt(s.steps), b = fmt(s.cells.size), d = fmt(s.maxx - s.minx + 1) + ' × ' + fmt(s.maxy - s.miny + 1);
    if (c.a !== a) { $('kit-step-n').textContent = a; c.a = a; }
    if (c.b !== b) { $('kit-cells').textContent = b; c.b = b; }
    if (c.d !== d) { $('kit-box').textContent = d; c.d = d; }
  }

  function kitSpeedFromSlider() {
    var v = parseInt($('kit-speed').value, 10);
    kit.speed = speedFromSlider(v, 15, 50000);
    $('kit-speed-out').textContent = fmtSpeed(kit.speed);
  }

  function reshape(S, C) {
    var oldS = kit.states, oldC = kit.colors, old = kit.entries, entries = [];
    for (var s = 0; s < S; s++) for (var c = 0; c < C; c++) {
      if (s < oldS && c < oldC) {
        var e = old[s * oldC + c];
        entries.push({ write: Math.min(e.write, C - 1), turn: e.turn, next: Math.min(e.next, S - 1) });
      } else {
        entries.push({ write: Math.min(1, C - 1), turn: 1, next: 0 });
      }
    }
    kit.states = S; kit.colors = C; kit.entries = entries;
    kitApply();
  }

  function randomEntries(S, C) {
    var best = null, bestScore = -Infinity;
    for (var t = 0; t < 9; t++) {
      var entries = [];
      for (var i = 0; i < S * C; i++) entries.push({ write: Math.floor(Math.random() * C), turn: Math.floor(Math.random() * 4), next: Math.floor(Math.random() * S) });
      var sim = new Sim(ruleFromEntries(S, C, entries));
      sim.step(2400);
      var bw = sim.maxx - sim.minx + 1, bh = sim.maxy - sim.miny + 1;
      var painted = sim.cells.size;
      var score = Math.min(painted, 900) + Math.min(Math.max(bw, bh), 140) * 1.6 - Math.max(0, bw + bh - 950) * 0.7;
      if (painted < 30) score -= 400;
      if (score > bestScore) { bestScore = score; best = entries; }
    }
    return best;
  }

  function takeReading() {
    var res = probeRule(kit.rule, kit.sim, 40000, 400);
    var stepAt = fmt(kit.sim.steps);
    if (res.found) {
      var f = res.found;
      if (f.dx === 0 && f.dy === 0) {
        setReading('still', 'Reading · taken at step ' + stepAt,
          '<b>Resting in place.</b> The private copy ran 40,000 steps ahead and spent its last 8,000 repeating in place with a cycle of <b>' + plural(f.p, 'step') + '</b>. (Periods up to 400 were checked.)');
      } else {
        setReading('highway', 'Reading · taken at step ' + stepAt,
          '<b>On a highway.</b> The private copy ran 40,000 steps ahead and held a repeating rhythm for its last 8,000: cycle of <b>' + plural(f.p, 'step') + '</b>, drifting <b>(' + signed(f.dx) + ', ' + signed(f.dy) + ')</b> cells each cycle.');
      }
    } else {
      setReading('active', 'Reading · taken at step ' + stepAt,
        '<b>Still exploring.</b> The private copy ran 40,000 steps ahead; in its last 8,000 there was no repeat with any period up to 400. It is either busy growing, or simply has a longer cycle than we looked for.');
    }
  }

  function initKit() {
    var canvas = $('kit-canvas'); if (!canvas) return;
    $('kit-speed').addEventListener('input', kitSpeedFromSlider);
    kitSpeedFromSlider();
    $('kit-play').addEventListener('click', function () {
      kit.playing = !kit.playing; kit.acc = 0; setPlayIcon(this, kit.playing);
    });
    $('kit-step').addEventListener('click', function () {
      kit.playing = false; setPlayIcon($('kit-play'), false);
      kit.sim.step(1); kit.view.update(16); updateKitStats(true);
    });
    $('kit-reset').addEventListener('click', function () {
      kit.sim.reset(); kit.acc = 0; kit.view.auto = true; kit.view.snap = true; kit.view.update(16);
      updateKitStats(true); clearReading();
    });
    $('kit-states').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-states]'); if (!b) return;
      var s = parseInt(b.dataset.states, 10); if (s !== kit.states) reshape(s, kit.colors);
      var nb = $('kit-states').querySelector('button[data-states="' + s + '"]'); if (nb) nb.focus({ preventScroll: true });
    });
    $('kit-colors').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-colors]'); if (!b) return;
      var c = parseInt(b.dataset.colors, 10); if (c !== kit.colors) reshape(kit.states, c);
      var nb = $('kit-colors').querySelector('button[data-colors="' + c + '"]'); if (nb) nb.focus({ preventScroll: true });
    });
    var editor = $('kit-editor');
    editor.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-act]'); if (!b) return;
      var i = parseInt(b.dataset.i, 10), act = b.dataset.act, key;
      if (act === 'write') { kit.entries[i].write = (kit.entries[i].write + 1) % kit.colors; key = 'w-' + i; }
      else if (act === 'turn') { kit.entries[i].turn = parseInt(b.dataset.t, 10); key = 't-' + i + '-' + kit.entries[i].turn; }
      else if (act === 'next') { kit.entries[i].next = (kit.entries[i].next + 1) % kit.states; key = 'n-' + i; }
      else return;
      kitApply(key);
      clearReading();
    });
    editor.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      var b = e.target.closest('.k-turns button'); if (!b) return;
      e.preventDefault();
      var i = parseInt(b.dataset.i, 10);
      var order = Array.prototype.slice.call(b.parentNode.querySelectorAll('button'));
      var idx = order.indexOf(b);
      var next = order[(idx + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length];
      kit.entries[i].turn = parseInt(next.dataset.t, 10);
      kitApply(next.dataset.k);
      clearReading();
    });
    $('kit-random').addEventListener('click', function () {
      kit.entries = randomEntries(kit.states, kit.colors);
      kitApply();
      setReading('active', 'Reading',
        'A fresh random table for ' + plural(kit.states, 'state') + ' and ' + plural(kit.colors, 'colour') + '. The kit is playing it now \u2014 take a reading once it has had a moment to draw.');
    });
    $('kit-read').addEventListener('click', takeReading);
    $('kit-copy').addEventListener('click', function () { copyText(codeOf(kit.rule), this); });
    $('kit-zoom-in').addEventListener('click', function () { kit.view.zoomCenter(1.45); });
    $('kit-zoom-out').addEventListener('click', function () { kit.view.zoomCenter(1 / 1.45); });
    $('kit-zoom-fit').addEventListener('click', function () { kit.view.fit(); });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { kit.visible = es[es.length - 1].isIntersecting; }, { threshold: 0.02 }).observe(canvas);
    }
    kitApply();
    clearReading();
    kit.last = performance.now();
    requestAnimationFrame(kitTick);
  }
  function kitTick(now) {
    requestAnimationFrame(kitTick);
    var dt = Math.min(0.06, (now - kit.last) / 1000); kit.last = now;
    if (!kit.visible || !kit.sim) return;
    if (kit.playing) {
      kit.acc += kit.speed * dt;
      var n = Math.floor(kit.acc);
      if (n > 0) {
        n = Math.min(n, 80000);
        kit.acc -= n;
        kit.sim.step(n);
      }
    }
    if (kit.view) kit.view.update(dt * 1000);
    updateKitStats(false);
  }

  /* ------------------------------------------------------------------ *
   *  Notes: the worked example table
   * ------------------------------------------------------------------ */
  function initNotes() {
    var ex = $('example-table');
    if (ex) ex.innerHTML = ruleTableHTML(parseRule('1R0.0L0', 1, 2), 'ink');
  }

  /* ------------------------------------------------------------------ *
   *  Go
   * ------------------------------------------------------------------ */
  function boot() {
    initHero();
    initNotes();
    initGallery();
    initViewer();
    initKit();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
