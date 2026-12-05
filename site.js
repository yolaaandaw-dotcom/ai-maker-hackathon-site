/* Page wiring: the two animations, the navigation and the clips. */
(function () {
  'use strict';
  var Print = window.Print, reduce = Print.reduce;
  var Source = window.PrintSource || Print.source();

  /* ---------- Hero: the title ---------- */
  var holder = document.getElementById('print');
  var plus = document.getElementById('plus'), plusAt = Infinity;
  var hero = Print.create(document.getElementById('plate'), {
    push: { radius: 110, strength: 22 }, color: function () { return getComputedStyle(holder).color; },
    onTime: function (ms) { plus.classList.toggle('on', ms >= plusAt); }
  });
  /* Lays the title out with the closest scene loaded; true when it matches this width. */
  function layoutTitle() {
    var W = holder.clientWidth, r = Source.title(W);
    if (!r) return false;
    var d = r.scene.dot, k = W / r.scene.w0;
    hero.set(r.scene, W);
    plusAt = d[3];
    plus.style.fontSize = (d[2] * k) + 'px';
    plus.style.left = (d[0] * k) + 'px';
    plus.style.top = (d[1] * k) + 'px';
    return r.exact;
  }
  function title(then) {
    var W = holder.clientWidth;
    if (layoutTitle()) return then();
    Source.prepareTitle(W).then(function () { if (holder.clientWidth !== W) return title(then); layoutTitle(); then(); });
  }

  /* ---------- Location: the Stata Center ---------- */
  var nums = document.getElementById('nums');
  var stataBox = document.getElementById('stata');
  var stata = Print.create(document.getElementById('stataPlate'), { color: function () { return '#1a1a19'; } });
  function layoutStata() {
    var w = stataBox.clientWidth, r = Source.stata(holder.clientWidth, w);
    if (!r) return false;
    stata.set(r.scene, w);
    return r.exact;
  }
  function building(then) {
    var h = holder.clientWidth, w = stataBox.clientWidth;
    if (layoutStata()) return then();
    Source.prepareStata(h, w).then(function () { if (holder.clientWidth !== h || stataBox.clientWidth !== w) return building(then); layoutStata(); then(); });
  }

  /* ---------- Build ---------- */
  var ready = false, stataLaid = false, stataDue = false;
  title(function () { ready = true; plus.classList.remove('on'); hero.start(); });
  building(function () { stataLaid = true; if (stataDue) stata.start(); else stata.redraw(); });
  function startStata() { if (stataLaid) stata.start(); else stataDue = true; }
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    if (window.innerWidth === lastW || !ready) return;
    lastW = window.innerWidth;
    if (!layoutTitle()) title(hero.redraw);
    hero.redraw();
    if (stataLaid) { if (!layoutStata()) building(stata.redraw); stata.redraw(); }
  });

  if ('IntersectionObserver' in window && !reduce) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        if (e.target === nums) nums.classList.add('in'); else if (stataLaid) stata.start(); else setTimeout(startStata, 2600);
        io.unobserve(e.target);
      });
    }, { threshold: 0.3 });
    io.observe(nums); io.observe(stataBox);
  } else { nums.classList.add('in'); setTimeout(startStata, 0); }

  /* ---------- Nav ---------- */
  var nav = document.getElementById('nav'), top = document.getElementById('top');
  var onScroll = function () { nav.classList.toggle('solid', window.scrollY > top.offsetHeight - 60); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* The lab's work plays, muted, only while a tile is on screen. */
  var mosaic = document.getElementById('mosaic');
  if (mosaic && !reduce && 'IntersectionObserver' in window) {
    var mio = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { var p = e.target.play(); if (p && p.catch) p.catch(function () {}); } else e.target.pause(); });
    }, { rootMargin: '100px 0px' });
    [].forEach.call(mosaic.querySelectorAll('video'), function (v) { mio.observe(v); });
  }
})();
