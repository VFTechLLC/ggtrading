/*!
 * gg-hero.js — animated candlestick hero background
 * Phase 1: live market (candles form tick by tick, chart scrolls,
 *          price axis rescales, general uptrend with pullbacks).
 * Phase 2: session boxes (Asia, London, NY AM, NY PM). Each box opens at its
 *          start time, stretches to the session's high and low while it runs,
 *          then sends its high and low lines across the chart until the same
 *          session opens again the next day, when the old lines pop off.
 * Phase 3: fib ladder pinned to the right edge, drawn between the trading day's
 *          high (1) and low (0). It only moves when the day makes a new high or
 *          low, and springs to the new level.
 * Later:   key-open lines (NY Open, Midday).
 *
 * Usage:
 *   <canvas id="hero"></canvas>
 *   <script src="gg-hero.js"></script>
 *   <script>const hero = GGHero.mount('#hero', { speed: 1 });</script>
 *
 * Or zero-JS: <canvas data-gg-hero></canvas> auto-mounts on load.
 * The canvas fills whatever box its CSS gives it.
 */
(function (global) {
  'use strict';

  var DEFAULTS = {
    seed: 20261228,        // same seed = same market every load; set null for random
    startPrice: 47600,
    startMinute: 18 * 60,  // clock time of the first candle (minutes after midnight)
    candleMinutes: 5,
    candleMs: 300,         // real milliseconds each candle takes to form at speed 1
    speed: 1,
    volatility: 26,        // typical points of movement per candle
    trend: 0.06,           // steady upward push per candle, in units of volatility (negative = downtrend)
    padTop: 110,           // empty band at the top for headline text (design units)
    showAxes: true,
    showPriceTag: true,
    glow: true,            // soft green wash under the price path
    background: '#000',    // or 'transparent' to let the page show through
    // Session windows, in chart clock time (minutes after midnight). [] turns them off.
    sessions: [
      { key: 'asia', name: 'ASIA', start: 20 * 60,      end: 24 * 60,      color: '#3b82f6' },
      { key: 'lndn', name: 'LNDN', start: 2 * 60,       end: 5 * 60,       color: '#ec4899' },
      { key: 'nyam', name: 'NYAM', start: 9 * 60 + 30,  end: 11 * 60,      color: '#14b8a6' },
      { key: 'nypm', name: 'NYPM', start: 13 * 60 + 30, end: 16 * 60,      color: '#a855f7' }
    ],
    sessionFill: 0.26,     // box opacity
    sessionStrip: true,    // thin coloured bar on the time axis under each session
    // Fib ladder between the day's high (1) and low (0). levels: [] turns it off.
    fib: {
      levels: [1, 0.79, 0.705, 0.618, 0.5, 0],
      width: 0.2,          // share of the chart width it covers, measured from the right edge
      dayStart: 18 * 60,   // when the trading day (and its high/low) resets, minutes after midnight
      color: '#f59e0b',    // 1, 0.705, 0.5
      altColor: '#ea580c', // 0.79, 0.618 (levels alternate between the two)
      zeroColor: '#8a8a8a',
      bands: [[1, 0, 0.045], [0.705, 0.5, 0.06]]   // [from, to, opacity] shaded zones; [] for none
    },
    colors: {
      up: '#22c55e',
      down: '#6b6880',
      text: '#9aa0b4',
      grid: '#ffffff',
      tagText: '#04140a'
    },
    font: 'Inter, Arial, sans-serif'
  };

  var STEP = 9.87;   // design units between candles (matches the static hero)
  var BODY = 6.2;
  var TICKS = 10;    // price moves inside each candle
  var KEEP = 700;    // candles held in memory

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function niceStep(raw) {
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var n = raw / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  function merge(a, b) {
    var out = {}, k;
    for (k in a) out[k] = a[k];
    for (k in (b || {})) {
      out[k] = (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k]) ? merge(a[k], b[k]) : b[k];
    }
    return out;
  }

  /* ---------- market model: uptrend made of impulses, pullbacks and chop ---------- */
  var REGIMES = {
    impulse:  { drift:  0.55, vol: 1.15, min: 6, max: 18, next: [['pullback', 0.55], ['chop', 0.45]] },
    pullback: { drift: -0.45, vol: 1.00, min: 4, max: 10, next: [['impulse', 0.60], ['chop', 0.40]] },
    chop:     { drift:  0.00, vol: 0.70, min: 8, max: 22, next: [['impulse', 0.65], ['pullback', 0.35]] }
  };

  function Market(o) {
    var rnd = mulberry32(o.seed == null ? (Math.random() * 1e9) | 0 : o.seed);
    var price = o.startPrice, index = 0;
    var regime = 'chop', left = 6, volWave = 0;

    function gauss() {
      var u = 0, v = 0;
      while (u === 0) u = rnd();
      v = rnd();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    this.next = function () {
      if (left <= 0) {
        var opts = REGIMES[regime].next, r = rnd();
        regime = r < opts[0][1] ? opts[0][0] : opts[1][0];
        var g = REGIMES[regime];
        left = g.min + Math.floor(rnd() * (g.max - g.min + 1));
      }
      left--;
      var R = REGIMES[regime];
      volWave += 0.07;
      var sigma = o.volatility * R.vol * (0.85 + 0.3 * Math.sin(volWave) * Math.sin(volWave * 0.37));
      var drift = (R.drift + o.trend) * sigma;
      var path = new Array(TICKS), p = price;
      for (var k = 0; k < TICKS; k++) {
        p += drift / TICKS + gauss() * sigma / Math.sqrt(TICKS);
        path[k] = p;
      }
      var c = { i: index++, o: price, path: path, c: price, h: price, l: price, done: false };
      price = p;
      return c;
    };
  }
  function setProgress(c, t) {            // t in 0..1: how far the candle has formed
    var f = clamp(t, 0, 1) * TICKS, k = Math.floor(f), frac = f - k;
    var h = c.o, l = c.o, cur = c.o;
    for (var j = 0; j < k && j < TICKS; j++) {
      cur = c.path[j];
      if (cur > h) h = cur;
      if (cur < l) l = cur;
    }
    if (k < TICKS) {
      cur = cur + (c.path[k] - cur) * frac;
      if (cur > h) h = cur;
      if (cur < l) l = cur;
    }
    c.c = cur; c.h = h; c.l = l;
  }

  /* ---------- mount ---------- */
  function mount(target, options) {
    var canvas = typeof target === 'string' ? document.querySelector(target) : target;
    if (!canvas || !canvas.getContext) throw new Error('GGHero: canvas not found');
    var o = merge(DEFAULTS, options);
    var ctx = canvas.getContext('2d');
    var market = new Market(o);
    var candles = [];
    var prog = 0;                 // progress of the live candle, 0..1
    var yMin = 0, yMax = 1, gridStep = 100, snapped = false;
    var running = false, visible = true, raf = 0, last = 0, clock = 0;
    var V = { w: 2400, h: 1350, s: 1, fb: 1, L: 40, R: 2250, T: 110, B: 1260 };

    var sessions = [];            // live + finished session boxes still on the chart

    function minuteOf(i) { return ((o.startMinute + i * o.candleMinutes) % 1440 + 1440) % 1440; }

    var day = null;               // today's range, for the fib
    var fib = { hi: 0, lo: 0, vHi: 0, vLo: 0, set: false };

    function trackFib(c, dt) {
      if (!day) return;
      if (c.i >= day.startI) {
        if (c.h > day.hi) day.hi = c.h;
        if (c.l < day.lo) day.lo = c.l;
      }
      if (dt == null || !fib.set) { fib.hi = day.hi; fib.lo = day.lo; fib.vHi = fib.vLo = 0; fib.set = true; return; }
      var K = 90, D = 10;                           // slightly under-damped spring = small bounce
      fib.vHi += ((day.hi - fib.hi) * K - fib.vHi * D) * dt; fib.hi += fib.vHi * dt;
      fib.vLo += ((day.lo - fib.lo) * K - fib.vLo * D) * dt; fib.lo += fib.vLo * dt;
    }

    function addCandle(instant) {
      var c = market.next(), m = minuteOf(c.i), t = instant ? -10 : clock, k, s;
      candles.push(c);
      if (!day || m === o.fib.dayStart % 1440) day = { startI: c.i, hi: c.o, lo: c.o };
      for (k = 0; k < sessions.length; k++) {       // a session that just closed starts drawing its lines
        s = sessions[k];
        if (s.endAt == null && c.i >= s.endI) s.endAt = t;
      }
      for (k = 0; k < o.sessions.length; k++) {
        var def = o.sessions[k];
        if (m !== def.start % 1440) continue;
        for (var j = 0; j < sessions.length; j++)   // yesterday's lines for this session pop off
          if (sessions[j].key === def.key && sessions[j].popAt == null) sessions[j].popAt = t;
        var len = Math.round((((def.end - def.start) % 1440 + 1440) % 1440 || 1440) / o.candleMinutes);
        sessions.push({ key: def.key, name: def.name, color: def.color, startI: c.i, endI: c.i + len,
                        hi: c.o, lo: c.o, dHi: c.o, dLo: c.o, born: t, endAt: null, popAt: null });
      }
      return c;
    }
    function trackSessions(c, dt) {                // stretch open boxes to the candle's range
      for (var k = sessions.length - 1; k >= 0; k--) {
        var s = sessions[k];
        if (s.popAt != null && clock - s.popAt > 0.45) { sessions.splice(k, 1); continue; }
        if (c.i >= s.startI && c.i < s.endI) {
          if (c.h > s.hi) s.hi = c.h;
          if (c.l < s.lo) s.lo = c.l;
        }
        if (dt == null) { s.dHi = s.hi; s.dLo = s.lo; }
        else { var a = 1 - Math.exp(-dt / 0.1); s.dHi += (s.hi - s.dHi) * a; s.dLo += (s.lo - s.dLo) * a; }
      }
      trackFib(c, dt);
    }

    // start with a full screen of history
    for (var n = 0; n < KEEP - 100; n++) {
      var c0 = candles.length ? candles[candles.length - 1] : null;
      if (c0) { setProgress(c0, 1); c0.done = true; trackSessions(c0, null); }
      addCandle(true);
    }

    function layout() {
      var cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
      var dpr = Math.min(global.devicePixelRatio || 1, 2);
      var pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
      if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
      // Design space is 1350 units tall (like the static SVG); width follows the box,
      // kept between 900 and 3200 units so candles never get microscopic or giant.
      var s = clamp(ch / 1350, cw / 3200, cw / 900);
      V.s = s; V.dpr = dpr;
      V.w = cw / s; V.h = ch / s;
      V.fb = clamp(0.62 / s, 1, 1.7);          // enlarge type on small screens
      var axis = o.showAxes ? 150 * Math.max(1, V.fb * 0.85) : 24;
      V.L = 40; V.R = V.w - axis;
      V.T = Math.min(o.padTop, V.h * 0.2);
      V.B = V.h - (o.showAxes ? 90 * Math.max(1, V.fb * 0.8) : 40);
      V.G = o.sessions.length ? 104 * V.fb : 0;     // gutter right of the live candle for line labels
    }

    function xOf(i) {              // live candle slides one slot left while it forms
      var live = candles[candles.length - 1];
      return (V.R - 4.5 - V.G) - (live.i + prog - i) * STEP;
    }
    function yOf(p) {
      var top = V.T + 34, bot = V.B - 34;
      return bot - (p - yMin) / (yMax - yMin) * (bot - top);
    }
    function edgeFade(v, a, b, m) { return clamp(Math.min(v - a, b - v) / m, 0, 1); }

    function rescale(dt) {
      var lo = Infinity, hi = -Infinity, firstX = V.L - STEP;
      for (var k = candles.length - 1; k >= 0; k--) {
        var c = candles[k];
        if (xOf(c.i) < firstX) break;
        if (c.l < lo) lo = c.l;
        if (c.h > hi) hi = c.h;
      }
      var live = candles[candles.length - 1], span = (V.R - V.G - V.L) / STEP * 1.4;
      for (k = 0; k < sessions.length; k++) {       // keep recent session lines in view
        var s = sessions[k];
        if (s.popAt != null || live.i - s.startI > span) continue;
        if (s.lo < lo) lo = s.lo;
        if (s.hi > hi) hi = s.hi;
      }
      if (day && o.fib.levels.length && live.i - day.startI <= span) {   // keep the whole ladder in view
        if (day.lo < lo) lo = day.lo;
        if (day.hi > hi) hi = day.hi;
      }
      var pad = Math.max((hi - lo) * 0.08, o.volatility * 2);
      lo -= pad; hi += pad;
      if (!snapped) { yMin = lo; yMax = hi; snapped = true; }
      else {
        var a = 1 - Math.exp(-dt / 0.45);
        yMin += (lo - yMin) * a; yMax += (hi - yMax) * a;
      }
      var lines = (yMax - yMin) / gridStep;
      if (lines < 6 || lines > 15) gridStep = niceStep((yMax - yMin) / 10);
    }

    function timeLabel(i) {
      var m = minuteOf(i);
      var h = Math.floor(m / 60), mm = m % 60;
      return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm;
    }

    function draw() {
      var C = o.colors, live = candles[candles.length - 1];
      var k, c, x, y;
      ctx.setTransform(V.dpr * V.s, 0, 0, V.dpr * V.s, 0, 0);
      ctx.clearRect(0, 0, V.w, V.h);
      ctx.lineCap = 'butt';

      /* grid + axes */
      ctx.lineWidth = 1;
      ctx.textBaseline = 'middle';
      ctx.font = '400 ' + (19 * V.fb) + 'px ' + o.font;
      var p0 = Math.ceil(yMin / gridStep) * gridStep;
      for (var p = p0; p < yMax; p += gridStep) {
        y = yOf(p);
        var fy = edgeFade(y, V.T, V.B, 50);
        if (fy <= 0) continue;
        ctx.globalAlpha = 0.045 * fy;
        ctx.strokeStyle = C.grid;
        ctx.beginPath(); ctx.moveTo(V.L, Math.round(y) + 0.5); ctx.lineTo(V.R, Math.round(y) + 0.5); ctx.stroke();
        if (o.showAxes) {
          ctx.globalAlpha = 0.55 * fy;
          ctx.fillStyle = C.text; ctx.textAlign = 'left';
          ctx.fillText(Math.round(p).toLocaleString('en-US'), V.R + 22, y);
        }
      }
      var perHour = Math.round(60 / o.candleMinutes);
      var labelEvery = V.fb > 1.25 ? 2 : 1;
      for (k = candles.length - 1; k >= 0; k--) {
        c = candles[k];
        x = xOf(c.i);
        if (x < V.L - STEP) break;
        if ((o.startMinute + c.i * o.candleMinutes) % 60 !== 0) continue;
        var fx = edgeFade(x, V.L, V.R, 70);
        ctx.globalAlpha = 0.035 * fx;
        ctx.strokeStyle = C.grid;
        ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, V.T); ctx.lineTo(Math.round(x) + 0.5, V.B); ctx.stroke();
        if (o.showAxes && (Math.round(c.i / perHour) % labelEvery === 0)) {
          ctx.globalAlpha = 0.5 * fx;
          ctx.fillStyle = C.text; ctx.textAlign = 'center';
          ctx.fillText(timeLabel(c.i), x, V.B + 30 * V.fb);
        }
      }
      ctx.globalAlpha = 1;

      /* everything below is clipped to the plot */
      ctx.save();
      ctx.beginPath(); ctx.rect(V.L, 0, V.R - V.L + 2, V.h); ctx.clip();

      var first = candles.length - 1;
      while (first > 0 && xOf(candles[first].i) > V.L - STEP * 2) first--;

      if (o.glow) {
        var g = ctx.createLinearGradient(0, V.T, 0, V.B);
        g.addColorStop(0, C.up); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.beginPath();
        ctx.moveTo(xOf(candles[first].i), V.B);
        for (k = first; k < candles.length; k++) ctx.lineTo(xOf(candles[k].i), yOf(candles[k].c));
        ctx.lineTo(xOf(live.i), V.B); ctx.closePath();
        ctx.globalAlpha = 0.085; ctx.fillStyle = g; ctx.fill();
        ctx.globalAlpha = 1;
      }

      /* session boxes */
      var lineEnd = xOf(live.i) + 10, labels = [], sIdx, s, x0, x1, yH, yL;
      for (sIdx = 0; sIdx < sessions.length; sIdx++) {
        s = sessions[sIdx];
        x0 = xOf(s.startI) - STEP / 2;
        x1 = xOf(Math.min(live.i, s.endI - 1)) + STEP / 2;
        yH = yOf(s.dHi); yL = yOf(s.dLo);
        var age = clock - s.born, flash = age < 0.7 ? 1 - age / 0.7 : 0;
        if (x1 > V.L - 4) {
          ctx.globalAlpha = o.sessionFill + 0.25 * flash;
          ctx.fillStyle = s.color; ctx.fillRect(x0, yH, x1 - x0, Math.max(yL - yH, 1));
          ctx.globalAlpha = 0.85; ctx.strokeStyle = s.color; ctx.lineWidth = 1.5;
          if (flash > 0) { ctx.save(); ctx.shadowColor = s.color; ctx.shadowBlur = 30 * flash; }
          ctx.strokeRect(x0, yH, x1 - x0, Math.max(yL - yH, 1));
          if (flash > 0) ctx.restore();
          var pop = clamp(age / 0.35, 0, 1), back = 1 + 2.2 * Math.pow(pop - 1, 3) + 1.2 * Math.pow(pop - 1, 2);
          ctx.globalAlpha = 0.95 * pop; ctx.fillStyle = s.color;
          ctx.font = '700 ' + (15 * V.fb * back) + 'px ' + o.font;
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
          ctx.fillText(s.name, Math.max(x0, V.L + 4) + 2, yH - 8);
          ctx.textBaseline = 'middle';
        }
        if (o.sessionStrip && x1 > V.L) {
          ctx.globalAlpha = 0.9; ctx.fillStyle = s.color;
          ctx.fillRect(x0, V.B + 5, x1 - x0, 4);
        }
      }
      ctx.globalAlpha = 1;

      /* candles, batched by colour */
      for (var pass = 0; pass < 2; pass++) {
        var col = pass ? C.up : C.down;
        ctx.beginPath();
        for (k = first; k < candles.length; k++) {
          c = candles[k];
          if ((c.c >= c.o ? 1 : 0) !== pass) continue;
          x = xOf(c.i);
          var yh = yOf(c.h), yl = yOf(c.l), yo = yOf(c.o), yc = yOf(c.c);
          var top = Math.min(yo, yc), hgt = Math.max(Math.abs(yo - yc), 1.5);
          ctx.rect(x - 0.75, yh, 1.5, yl - yh);
          ctx.rect(x - BODY / 2, top, BODY, hgt);
        }
        ctx.fillStyle = col; ctx.fill();
      }

      /* live candle gets a glow */
      var liveUp = live.c >= live.o, liveCol = liveUp ? C.up : C.down;
      var lx = xOf(live.i), ly = yOf(live.c), lo2 = yOf(live.o);
      ctx.save();
      ctx.shadowColor = liveCol; ctx.shadowBlur = 22;
      ctx.fillStyle = liveCol;
      ctx.fillRect(lx - BODY / 2, Math.min(lo2, ly), BODY, Math.max(Math.abs(lo2 - ly), 1.5));
      ctx.restore();

      /* session high / low lines: shoot out when the session closes, ride the live edge,
         pop off when the same session opens again */
      for (sIdx = 0; sIdx < sessions.length; sIdx++) {
        s = sessions[sIdx];
        if (s.endAt == null) continue;
        x1 = xOf(s.endI - 1) + STEP / 2;
        var grow = clamp((clock - s.endAt) / 0.7, 0, 1); grow = 1 - Math.pow(1 - grow, 3);
        var gone = s.popAt == null ? 0 : clamp((clock - s.popAt) / 0.4, 0, 1);
        var xa = x1 + (lineEnd - x1) * gone, xb = x1 + (lineEnd - x1) * grow;
        if (xb <= xa) continue;
        ctx.globalAlpha = 0.8 * (1 - gone); ctx.strokeStyle = s.color; ctx.lineWidth = 1.5;
        yH = Math.round(yOf(s.dHi)) + 0.5; yL = Math.round(yOf(s.dLo)) + 0.5;
        var inH = yH > V.T && yH < V.B - 6, inL = yL > V.T && yL < V.B - 6;
        ctx.beginPath();
        if (inH) { ctx.moveTo(xa, yH); ctx.lineTo(xb, yH); }
        if (inL) { ctx.moveTo(xa, yL); ctx.lineTo(xb, yL); }
        ctx.stroke();
        if (grow > 0.9) {
          if (inH) labels.push({ y: yH, text: s.name + ' High', color: s.color, a: (1 - gone) });
          if (inL) labels.push({ y: yL, text: s.name + ' Low', color: s.color, a: (1 - gone) });
        }
      }
      ctx.globalAlpha = 1;

      /* fib ladder, pinned to the right edge */
      var F = o.fib;
      if (day && F.levels.length) {
        var fx0 = V.R - (V.R - V.L) * F.width, fr = fib.hi - fib.lo, fl, fyv;
        for (fl = 0; fl < (F.bands || []).length; fl++) {
          var by0 = clamp(yOf(fib.lo + fr * F.bands[fl][0]), V.T, V.B), by1 = clamp(yOf(fib.lo + fr * F.bands[fl][1]), V.T, V.B);
          ctx.globalAlpha = F.bands[fl][2]; ctx.fillStyle = F.color;
          ctx.fillRect(fx0, Math.min(by0, by1), V.R - fx0, Math.abs(by1 - by0));
        }
        ctx.lineWidth = 3; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.font = '500 ' + (20 * V.fb) + 'px ' + o.font;
        for (fl = 0; fl < F.levels.length; fl++) {
          fyv = Math.round(yOf(fib.lo + fr * F.levels[fl])) + 0.5;
          if (fyv < V.T || fyv > V.B - 6) continue;
          var fc = F.levels[fl] === 0 ? F.zeroColor : (fl % 2 ? F.altColor : F.color);
          ctx.globalAlpha = 0.95; ctx.strokeStyle = fc;
          ctx.beginPath(); ctx.moveTo(fx0, fyv); ctx.lineTo(V.R, fyv); ctx.stroke();
          ctx.fillStyle = fc; ctx.fillText(String(F.levels[fl]), fx0 - 10, fyv);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      /* soft fade where candles leave on the left */
      var fadeW = Math.min(220, (V.R - V.L) * 0.18);
      var lg = ctx.createLinearGradient(V.L, 0, V.L + fadeW, 0);
      lg.addColorStop(0, 'rgba(0,0,0,1)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = lg; ctx.fillRect(0, 0, V.L + fadeW, V.h);
      ctx.globalCompositeOperation = 'source-over';

      /* line labels sit in the gutter right of the live candle, nudged apart if they collide */
      if (labels.length) {
        var gap = 16 * V.fb, li;
        labels.sort(function (a, b) { return a.y - b.y; });
        for (li = 1; li < labels.length; li++) if (labels[li].y - labels[li - 1].y < gap) labels[li].y = labels[li - 1].y + gap;
        ctx.font = '600 ' + (14 * V.fb) + 'px ' + o.font; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        for (li = 0; li < labels.length; li++) {
          if (labels[li].y > V.B - 2) continue;
          ctx.globalAlpha = labels[li].a; ctx.fillStyle = labels[li].color;
          ctx.fillText(labels[li].text, lineEnd + 7, labels[li].y);
        }
        ctx.globalAlpha = 1;
      }

      /* last-price line, pulse and tag */
      var tagCol = liveUp ? C.up : '#8d89a6';
      ctx.globalAlpha = 0.5; ctx.strokeStyle = tagCol; ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath(); ctx.moveTo(V.L, Math.round(ly) + 0.5); ctx.lineTo(V.R, Math.round(ly) + 0.5); ctx.stroke();
      ctx.setLineDash([]);
      var pulse = (clock * 0.9) % 1;
      ctx.globalAlpha = 0.55 * (1 - pulse); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(lx, ly, 5 + pulse * 22, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1; ctx.fillStyle = tagCol;
      ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, Math.PI * 2); ctx.fill();

      if (o.showAxes && o.showPriceTag) {
        var th = 34 * V.fb, tw = (V.w - V.R) - 32, tx = V.R + 8;
        ctx.fillStyle = tagCol;
        if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(tx, ly - th / 2, tw, th, 3); ctx.fill(); }
        else ctx.fillRect(tx, ly - th / 2, tw, th);
        ctx.fillStyle = C.tagText; ctx.textAlign = 'left';
        ctx.font = '700 ' + (19 * V.fb) + 'px ' + o.font;
        ctx.fillText(Math.round(live.c).toLocaleString('en-US'), tx + 14, ly + 1);
      }

      if (o.background && o.background !== 'transparent') {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = o.background; ctx.fillRect(0, 0, V.w, V.h);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    function advance(dt) {
      clock += dt;
      prog += dt * 1000 / o.candleMs * o.speed;
      while (prog >= 1) {
        var done = candles[candles.length - 1];
        setProgress(done, 1); done.done = true;
        trackSessions(done, dt);
        addCandle(false);
        if (candles.length > KEEP) candles.splice(0, candles.length - KEEP);
        prog -= 1;
      }
      setProgress(candles[candles.length - 1], prog);
      trackSessions(candles[candles.length - 1], dt);
    }

    function frame(now) {
      raf = 0;
      if (!running || !visible) return;
      var dt = Math.min(0.1, (now - last) / 1000 || 0);
      last = now;
      advance(dt); rescale(dt); draw();
      raf = global.requestAnimationFrame(frame);
    }
    function kick() { if (!raf && running && visible) { last = performance.now(); raf = global.requestAnimationFrame(frame); } }
    function still() { layout(); snapped = false; rescale(0); draw(); }

    var api = {
      options: o,
      play: function () { running = true; kick(); return api; },
      pause: function () { running = false; return api; },
      toggle: function () { return running ? api.pause() : api.play(); },
      isPlaying: function () { return running; },
      setSpeed: function (s) { o.speed = Math.max(0, +s || 0); return api; },
      /** advance by a number of seconds without waiting (handy for tests / screenshots) */
      step: function (seconds) {
        var t = seconds;
        while (t > 0) { var d = Math.min(0.05, t); advance(d); rescale(d); t -= d; }
        draw(); return api;
      },
      destroy: function () {
        running = false; dead = true;
        if (raf) global.cancelAnimationFrame(raf);
        if (ro) ro.disconnect(); else global.removeEventListener('resize', onResize);
        if (io) io.disconnect();
      }
    };

    var ro = null, io = null, dead = false;
    var onResize = function () { still(); };
    if (global.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(); if (!running) still(); else { rescale(0); draw(); } });
      ro.observe(canvas);
    } else global.addEventListener('resize', onResize);
    if (global.IntersectionObserver) {      // don't burn CPU when scrolled out of view
      io = new IntersectionObserver(function (e) { visible = e[0].isIntersecting; kick(); });
      io.observe(canvas);
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (!dead && !running) draw(); });

    still();
    var reduce = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduce || o.forceMotion) api.play();   // reduced-motion visitors get the still frame
    return api;
  }

  var GGHero = { mount: mount, defaults: DEFAULTS, instances: [] };
  global.GGHero = GGHero;

  if (typeof document !== 'undefined') {
    var auto = function () {
      var els = document.querySelectorAll('canvas[data-gg-hero]');
      for (var i = 0; i < els.length; i++) GGHero.instances.push(mount(els[i]));
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto);
    else auto();
  }
})(typeof window !== 'undefined' ? window : this);
