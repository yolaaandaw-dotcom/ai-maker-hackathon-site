/* Vector keyframe player.

   A scene is a sequence of groups that play one after another, each for the same duration.
   While a group plays, its local time runs linearly from a to b. A group holds:
     - capsules: round-ended bars with one fixed end and one keyframed end (two keys, linear),
       shown once local time has passed the first key and held after the last;
     - a marker: a small path drawn at the group's local time while the group is playing.
   Capsules can be nudged by the pointer and spring back. */
(function () {
  'use strict';
  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var store = {};

  function create(canvas, o) {
    var ctx = canvas.getContext('2d'), P = { finished: false, started: false };
    var sc = null, W = 0, H = 0, s = 1, dpr = 1, items = [], marker = null, t0 = 0, running = false, raf = 0;
    var pointer = { x: -9999, y: -9999, on: false };

    /* scene: see above. width: px to draw it at. */
    P.set = function (scene, width) {
      sc = scene; W = width; s = W / sc.w0; H = s === 1 ? sc.h : Math.ceil(sc.h * s);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.height = H + 'px';
      var th = sc.thick;
      items = [];
      sc.g.forEach(function (g, gi) {
        var y = sc.grid[0] + g.r * sc.grid[1];
        for (var i = 0; i < g.x1.length; i++) {
          var w = Math.max(th, Math.abs(g.x2[i] - g.x1[i]));
          items.push({ g: gi, x1: g.x1[i], x2: g.x2[i], ta: g.ta[i], tc: g.tc[i], y: y, h: th, x: g.x2[i] >= g.x1[i] ? g.x1[i] : g.x1[i] - w, w: w, color: sc.pal ? sc.pal[g.c[i]] : null, dx: 0, vx: 0 });
        }
      });
      marker = new Path2D();
      sc.marker.ops.forEach(function (op) { marker[op[0]].apply(marker, op.slice(1)); });
    };

    function capsule(x, y, w, h) {
      var r = h / 2;
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
      ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(x + r, y + h);
      ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
      ctx.closePath(); ctx.fill();
    }

    function draw(now) {
      var n = sc.g.length;
      var t = P.finished ? Infinity : (P.started ? (now - t0) / sc.d : -1);   // in group durations
      var cur = Math.floor(t), frac = t - cur, live = cur >= 0 && cur < n ? sc.g[cur] : null;
      var local = live ? live.a + frac * (live.b - live.a) : 0, dir = live && live.b < live.a ? -1 : 1;
      var base = o.color();
      ctx.setTransform(dpr * s, 0, 0, dpr * s, 0, 0);
      ctx.clearRect(0, 0, sc.w0, sc.h + 1);

      var moving = false, R = o.push ? o.push.radius : 0;
      for (var i = 0; i < items.length; i++) {
        var it = items[i], target = 0;
        if (pointer.on) {
          var cx = it.x + it.w / 2, cy = it.y + it.h / 2, ddx = cx - pointer.x, ddy = cy - pointer.y;
          var d = Math.sqrt(ddx * ddx + ddy * ddy);
          if (d < R) target = (ddx >= 0 ? 1 : -1) * Math.pow(1 - d / R, 2) * o.push.strength;
        }
        it.vx = (it.vx + (target - it.dx) * 0.16) * 0.72;
        it.dx += it.vx;
        if (Math.abs(it.vx) > 0.02 || Math.abs(target - it.dx) > 0.05) moving = true;

        if (it.g > cur) continue;
        var x = it.x, w = it.w;
        if (it.g === cur) {
          if ((local - it.ta) * dir <= 0) continue;                 // before its first key
          var f = (local - it.ta) / (it.tc - it.ta), end = f >= 1 ? it.x2 : it.x1 + f * (it.x2 - it.x1);
          w = Math.max(it.h, Math.abs(end - it.x1));
          x = it.x2 >= it.x1 ? it.x1 : it.x1 - w;
        }
        ctx.fillStyle = it.color || base;
        capsule(x + it.dx, it.y, w, it.h);
      }

      if (!P.finished && P.started && live) {
        ctx.globalAlpha = sc.marker.o; ctx.fillStyle = base;
        ctx.translate(local, sc.grid[0] + live.r * sc.grid[1] + sc.marker.y);
        ctx.fill(marker);
        ctx.globalAlpha = 1;
        if (o.onTime) o.onTime(now - t0);
      } else if (!P.finished && P.started) { P.finished = true; running = false; if (o.onTime) o.onTime(Infinity); }
      return moving;
    }

    function tick(now) { raf = 0; var moving = draw(now); if (running || moving || pointer.on) raf = requestAnimationFrame(tick); }
    function kick() { if (!raf) raf = requestAnimationFrame(tick); }

    P.start = function () {
      P.started = true;
      if (reduce) { P.finished = true; running = false; draw(0); if (o.onTime) o.onTime(Infinity); return; }
      P.finished = false; running = true; t0 = performance.now(); kick();
    };
    P.redraw = function () { if (P.finished || !P.started) draw(0); else kick(); };

    if (o.push) {
      canvas.addEventListener('pointermove', function (e) {
        var r = canvas.getBoundingClientRect();
        pointer.x = (e.clientX - r.left) / s; pointer.y = (e.clientY - r.top) / s; pointer.on = true; kick();
      });
      ['pointerleave', 'pointercancel', 'pointerup'].forEach(function (ev) {
        canvas.addEventListener(ev, function (e) { if (ev === 'pointerup' && e.pointerType === 'mouse') return; pointer.on = false; kick(); });
      });
    }
    return P;
  }

  /* Scene files. Scenes are split into small files by size and loaded on demand.
     Numbers are packed as text: whole pixels, one character under 45, two otherwise. */
  var waiting = {};
  function data(name, d) { store[name] = d; (waiting[name] || []).forEach(function (f) { f(); }); }
  function unpack(text) {
    var out = [], i = 0, c, d;
    var at = function () { var v = text.charCodeAt(i++) - 35; return v > 57 ? v - 1 : v; };
    while (i < text.length) { c = at(); if (c < 45) out.push(c); else { d = at(); out.push((c - 45) * 91 + d); } }
    return out;
  }
  /* A packed group is [a, b, row, flip, values, times, exceptions, colours]. values and times hold a
     (start, length) pair per capsule; flip says which end comes first. */
  function pairs(text, rel, flip) {
    var v = unpack(text), first = [], last = [], end = 0;
    for (var j = 0; j < v.length; j += 2) {
      var lo = rel ? v[j] + end : v[j]; end = lo + v[j + 1];
      first.push(flip ? end : lo); last.push(flip ? lo : end);
    }
    return [first, last];
  }
  function open(group, set) {
    if (!set.open) {
      set.g = set.g.map(function (q) {
        var v = pairs(q[4], group.rel, q[3]), k = pairs(q[5], group.rel, q[3]), fx = q[6] || [];
        for (var i = 0; i < fx.length; i += 3) { v[0][fx[i]] = fx[i + 1]; k[0][fx[i]] = fx[i + 2]; }
        return { a: q[0], b: q[1], r: q[2], x1: v[0], x2: v[1], ta: k[0], tc: k[1], c: q[7] ? q[7].split('').map(Number) : null };
      });
      if (group.pal) set.pal = group.pal;
      set.open = true;
    }
    return set;
  }
  function source() {
    var index = store.index, asked = {};
    function fetch(key) {
      return asked[key] || (asked[key] = new Promise(function (ok) {
        waiting[key] = [ok];
        var el = document.createElement('script');
        el.src = index.dir + key.charAt(0) + '-' + key.slice(1) + '.js'; el.async = true;
        document.head.appendChild(el);
      }));
    }
    function loaded(kind) { var all = []; for (var key in store) if (key.charAt(0) === kind && /^.\d+$/.test(key)) all = all.concat(store[key]); return all; }

    var t = index.title, g = index.stata;
    function titleFile(W) { return 't' + Math.floor((Math.min(t.hi, Math.max(t.lo, W)) - t.lo) / t.per); }
    function stataFile(pw, w) {                   // files are in order of page width, then width; the index holds the last of each
      var c = g.files, i = 0;
      while (i < c.length - 1 && (pw > c[i][0] || (pw === c[i][0] && w > c[i][1]))) i++;
      return 's' + i;
    }
    return {
      prepareTitle: function (W) { return fetch(titleFile(W)); },
      prepareStata: function (pw, w) { return fetch(stataFile(pw, w)); },
      /* Both answer at once with the closest scene already loaded; exact says whether it matches this size. */
      title: function (W) {
        var mine = store[titleFile(W)], sets = mine || loaded('t'), pick = null, best = Infinity;
        for (var i = 0; i < sets.length; i++) { var d = Math.abs(sets[i].w0 - W); if (d < best) { best = d; pick = sets[i]; } }
        return pick ? { scene: open(t, pick), exact: !!mine } : null;
      },
      stata: function (pw, w) {
        var mine = store[stataFile(pw, w)], sets = mine || loaded('s'), pick = null, best = Infinity;
        for (var i = 0; i < sets.length; i++) { var d = Math.abs(sets[i].w0 - w) + Math.abs(sets[i].pw - pw) * 1e-3; if (d < best) { best = d; pick = sets[i]; } }
        return pick ? { scene: open(g, pick), exact: !!mine } : null;
      }
    };
  }

  window.Print = { create: create, data: data, source: source, reduce: reduce };
})();
