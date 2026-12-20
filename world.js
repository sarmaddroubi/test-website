/* sarmad.visuals: one camera, one continuous room of screens.
   Scroll drives the camera's depth. Nav jumps land instantly in the exact
   state hand-scrolling would reach. Focus works by section: the section you
   are in is sharp, the ones ahead are blurred until you leave for them. */
(function () {
  'use strict';
  var root = document.documentElement;

  /* ---------- Video lightbox (both modes) ---------- */
  var modal = document.getElementById('videoModal');
  var inner = modal.querySelector('.video-modal-inner');
  var frameWrap = modal.querySelector('.video-modal-frame-wrap');
  var closeBtn = modal.querySelector('.video-modal-close');
  var lastFocus = null;
  function openVideo(id, isShort) {
    lastFocus = document.activeElement;
    frameWrap.classList.toggle('ratio-16-9', !isShort);
    frameWrap.classList.toggle('ratio-9-16', isShort);
    inner.classList.toggle('short', isShort);
    frameWrap.innerHTML = '<iframe src="https://www.youtube.com/embed/' + id + '?autoplay=1&rel=0&modestbranding=1" title="Video player" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
    modal.classList.add('open');
    root.style.overflow = 'hidden';   // the page behind holds still while a video plays
    closeBtn.focus();
  }
  function closeVideo() {
    modal.classList.remove('open');
    root.style.overflow = '';
    frameWrap.innerHTML = '';
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  document.querySelectorAll('[data-yt-id]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      openVideo(a.dataset.ytId, a.dataset.aspect === 'short');
    });
  });
  closeBtn.addEventListener('click', closeVideo);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeVideo(); });
  // wheel / swipe over the dark backdrop must not reach the page
  modal.addEventListener('wheel', function (e) { e.preventDefault(); }, { passive: false });
  modal.addEventListener('touchmove', function (e) { if (e.target === modal) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && modal.classList.contains('open')) closeVideo(); });

  if (!root.classList.contains('is-3d')) return;

  /* =========================================================
     3D mode
     ========================================================= */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  var stage = document.getElementById('stage');
  var camera = document.getElementById('camera');
  var spacer = document.getElementById('spacer');
  var hero = document.getElementById('top');
  var heroArt = hero.querySelector('.hero-art');
  var heroCopy = hero.querySelector('.hero-copy');
  var heroFar = hero.querySelector('.hp-far');
  var heroBeam = hero.querySelector('.hp-beam');
  var heroNear = hero.querySelector('.hp-near');
  var backdrop = stage.querySelector('.backdrop');
  var vf = document.querySelector('.viewfinder');
  var vfTime = document.getElementById('vfTime');
  var vfScene = document.getElementById('vfScene');
  var vfFocus = document.getElementById('vfFocus');
  var navLinks = document.querySelectorAll('.bar-links a');
  var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  var SCREEN_ROLES = { ring: 1, feature: 1, pair: 1, wall: 1 };
  var SECTIONS = ['numbers', 'results', 'shortform', 'longform', 'saas', 'about', 'contact'];
  var TEXT_ROLES = { copy: 1, about: 1, facts: 1, finale: 1, stat: 1 };
  var objs = Array.prototype.map.call(document.querySelectorAll('.obj'), function (el) {
    return { el: el, role: el.dataset.role, sec: el.closest('.scene').id, x: 0, y: 0, d: 0, ry: 0,
             op: -1, ahead: false, off: null, tf: '' };
  });
  objs.forEach(function (o) { o.el.style.transformOrigin = '0 0'; });

  var W, H, P, mobile, heroLen, segs, totalS, ring, artOrigin, sceneStart;

  /* ---------- the camera path: a list of holds and travels ---------- */
  var K = 0.36;          // scroll px per depth px while travelling
  function hold(c, len, extra) { segs.push({ t: 'hold', c: c, len: len, extra: extra || null }); }
  function travel(a, b) {
    var L = Math.abs(b - a), r = Math.min(320, L / 2);
    segs.push({ t: 'travel', a: a, b: b, L: L, r: r, len: (L + 2 * r) * K });
  }
  // position along a travel with constant speed and soft ramps at both ends
  function travelPos(sg, u) {           // u: scroll px into the segment
    var L = sg.L, r = sg.r, v = 1 / K;  // v: depth px per scroll px at cruise
    var rampS = 2 * r * K, cruiseS = (L - 2 * r) * K, x;
    if (u < rampS) { x = 0.5 * (v / rampS) * u * u; }
    else if (u < rampS + cruiseS) { x = r + (u - rampS) * v; }
    else { var w = sg.len - u; x = L - 0.5 * (v / rampS) * w * w; }
    return sg.a + (sg.b > sg.a ? 1 : -1) * Math.max(0, Math.min(L, x));
  }

  function layout() {
    W = window.innerWidth; H = window.innerHeight;
    mobile = W < 760;
    P = parseFloat(getComputedStyle(stage).perspective) || 1100;
    var sx = mobile ? W * 0.5 : Math.min(W, 1700) * 0.5;
    var by = function (sec, role) { return objs.filter(function (o) { return o.sec === sec && (!role || o.role === role); }); };
    segs = []; sceneStart = {};
    var D = 0, c = 0, i;

    heroLen = H * 1.2;

    /* NUMBERS */
    sceneStart.numbers = 0;
    var stats = by('numbers');
    var sy = [-90, 70, -70, 90];
    stats.forEach(function (o, k) {
      o.x = mobile ? (k % 2 ? 1 : -1) * W * 0.14 : (k % 2 ? 1 : -1) * sx * 0.56;
      o.y = mobile ? [-0.13, 0.11, -0.11, 0.13][k] * H : sy[k];
      o.d = D + k * (mobile ? 560 : 640); o.ry = (k % 2 ? -12 : 12);
    });
    hold(0, H * 0.18);
    for (i = 1; i < stats.length; i++) { travel(stats[i - 1].d, stats[i].d); hold(stats[i].d, H * 0.12); }
    c = stats[stats.length - 1].d; D = c + 900;

    /* RESULTS: a corridor of proof cards */
    var rcopy = by('results', 'copy')[0];
    rcopy.x = mobile ? 0 : -sx * 0.36; rcopy.y = mobile ? -H * 0.25 : -H * 0.2; rcopy.d = D; rcopy.ry = 0;
    travel(c, D); sceneStart.results = segs.length; hold(D, H * 0.22); c = D; D += 760;
    var proofs = by('results', 'proof');
    proofs.forEach(function (o, k) {
      var left = k % 2 === 0;
      o.x = mobile ? (left ? -1 : 1) * W * 0.1 : (left ? -1 : 1) * Math.max(sx * 0.5, o.el.offsetWidth / 2 + 60);
      o.y = mobile ? (left ? -0.13 : 0.12) * H : (left ? -36 : 30);
      o.ry = (left ? 16 : -16);
      o.d = D + k * (mobile ? 400 : 380);
    });
    // camera travels the corridor without stopping; every card crosses the focal plane
    travel(c, proofs[0].d); hold(proofs[0].d, H * 0.08);
    travel(proofs[0].d, proofs[proofs.length - 1].d);
    hold(proofs[proofs.length - 1].d, H * 0.1);
    c = proofs[proofs.length - 1].d; D = c + 1000;

    /* SHORT-FORM: a ring of vertical screens; scroll turns it */
    var scopy = by('shortform', 'copy')[0];
    scopy.x = mobile ? 0 : -sx * 0.32; scopy.y = mobile ? -H * 0.25 : -H * 0.17; scopy.d = D; scopy.ry = 0;
    travel(c, D); sceneStart.shortform = segs.length; hold(D, H * 0.2); c = D;
    var R = mobile ? Math.max(620, W * 1.6) : 1350;
    ring = { items: by('shortform', 'ring'), R: R, step: mobile ? 21 : 19, d: D + 900, spin: 0,
             range: mobile ? 66 : 58 };
    ring.spin = ring.range;
    placeRing(ring.range);
    travel(c, ring.d);
    hold(ring.d, H * (mobile ? 1.1 : 1.25), 'ring');
    c = ring.d; D = ring.d + R * 0.6 + 900;

    /* LONG-FORM: one featured screen, then pairs */
    var lcopy = by('longform', 'copy')[0];
    lcopy.x = mobile ? 0 : -sx * 0.32; lcopy.y = mobile ? -H * 0.25 : -H * 0.17; lcopy.d = D; lcopy.ry = 0;
    travel(c, D); sceneStart.longform = segs.length; hold(D, H * 0.16); c = D; D += 900;
    var feat = by('longform', 'feature')[0];
    feat.x = 0; feat.y = 0; feat.d = D; feat.ry = 0;
    travel(c, D); hold(D, H * 0.25); c = D; D += 650;
    var pairs = by('longform', 'pair');
    pairs.forEach(function (o, k) {
      var left = k % 2 === 0;
      o.x = mobile ? (left ? -1 : 1) * W * 0.09 : (left ? -1 : 1) * Math.max(sx * 0.46, o.el.offsetWidth / 2 + 70);
      o.y = mobile ? (left ? -0.13 : 0.13) * H : (left ? -28 : 28);
      o.ry = (left ? 14 : -14);
      o.d = mobile ? D + Math.floor(k / 2) * 520 + (left ? 0 : 120) : D + Math.floor(k / 2) * 560 + (left ? 0 : 140);
    });
    var lastPair = pairs[pairs.length - 1].d;
    travel(c, pairs[0].d); travel(pairs[0].d, lastPair); hold(lastPair, H * 0.1);
    c = lastPair; D = c + 1000;

    /* SAAS: a 2 x 2 wall */
    var acopy = by('saas', 'copy')[0];
    acopy.x = mobile ? 0 : -sx * 0.32; acopy.y = mobile ? -H * 0.25 : -H * 0.17; acopy.d = D; acopy.ry = 0;
    travel(c, D); sceneStart.saas = segs.length; hold(D, H * 0.16); c = D; D += 900;
    var wall = by('saas', 'wall');
    wall.forEach(function (o, k) {
      { var ww = o.el.offsetWidth; o.x = (k % 2 ? 1 : -1) * (ww / 2 + 18); o.y = (k < 2 ? -1 : 1) * (ww * 9 / 32 + 16); o.ry = (k % 2 ? -5 : 5); o.d = D + (k < 2 ? 0 : 60); }
    });
    travel(c, D + 30); hold(D + 30, H * 0.4); c = D + 30;
    D = c + 1000;

    /* ABOUT: the quiet room before the close */
    var am = by('about', 'about')[0], af = by('about', 'facts')[0];
    if (mobile) {
      // stacked: bio on top, facts just behind and below; y is solved in screen space
      var ah = am.el.offsetHeight, fh = af.el.offsetHeight, gap = 18, fd = 110, fs = P / (P + fd);
      var top = -(ah + gap + fh * fs) / 2 + 24;
      am.x = 0; am.y = top + ah / 2; am.d = D; am.ry = 3;
      af.x = 0; af.y = (top + ah + gap + fh * fs / 2) / fs; af.d = D + fd; af.ry = -3;
      travel(c, D); sceneStart.about = segs.length; hold(D, H * 0.55); c = D;
    } else {
      am.x = -(am.el.offsetWidth / 2 + 30); am.y = -10; am.d = D; am.ry = 5;
      af.x = af.el.offsetWidth / 2 + 30; af.y = 10; af.d = D + 160; af.ry = -5;
      travel(c, D + 60); sceneStart.about = segs.length; hold(D + 60, H * 0.55); c = D + 60;
    }
    D = c + 1200;

    /* CONTACT: arrive and hold */
    var fin = by('contact', 'finale')[0];
    fin.x = 0; fin.y = mobile ? 10 : 0; fin.d = D; fin.ry = 0;
    travel(c, D); sceneStart.contact = segs.length; hold(D, H * 0.5);

    // cumulative scroll offsets
    totalS = 0;
    segs.forEach(function (sg) { sg.s0 = totalS; totalS += sg.len; });
    spacer.style.height = Math.round(heroLen + totalS + H) + 'px';

    // where the laptop screen sits on screen, for the push-in
    heroArt.style.transform = 'none';
    var r = heroArt.getBoundingClientRect();
    artOrigin = { x: r.left + r.width * 0.27, y: r.top + r.height * 0.42 };
    heroArt.style.transformOrigin = '27% 42%';
  }

  function placeRing(spin) {
    var n = ring.items.length, mid = (n - 1) / 2;
    ring.items.forEach(function (o, k) {
      var th = ((k - mid) * ring.step + spin) * Math.PI / 180;
      o.x = ring.R * Math.sin(th);
      o.y = 0;
      o.d = ring.d + ring.R * (1 - Math.cos(th));
      o.ry = th * 180 / Math.PI;
    });
  }

  // camera state for a given world-scroll value (scroll minus the hero)
  function camAt(s) {
    var out = { c: 0, spin: ring.range, seg: 0 };
    if (s <= 0) { out.c = 0; return out; }
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (s < sg.s0 + sg.len || i === segs.length - 1) {
        var u = Math.min(sg.len, s - sg.s0);
        out.seg = i;
        if (sg.t === 'hold') {
          out.c = sg.c;
          if (sg.extra === 'ring') out.spin = ring.range - 2 * ring.range * (u / sg.len);
        } else out.c = travelPos(sg, u);
        // ring keeps its last angle once passed
        if (i > ringSegIndex()) out.spin = -ring.range;
        return out;
      }
    }
    return out;
  }
  var _ringSeg = -1;
  function ringSegIndex() {
    if (_ringSeg < 0) for (var i = 0; i < segs.length; i++) if (segs[i].extra === 'ring') { _ringSeg = i; break; }
    return _ringSeg;
  }

  /* ---------- scroll targets for nav jumps ---------- */
  function scrollForScene(id) {
    if (id === 'top') return 0;
    if (id === 'numbers') return heroLen;
    var idx = sceneStart[id];
    if (idx == null) return 0;
    if (id === 'contact') return heroLen + totalS;
    return heroLen + segs[idx].s0 + segs[idx].len * 0.35;
  }
  function scrollForDepth(d) {          // first scroll position where the camera reaches depth d
    for (var i = 0; i < segs.length; i++) {
      var sg = segs[i];
      if (sg.t === 'hold' && Math.abs(sg.c - d) < 2) return heroLen + sg.s0 + sg.len * 0.5;
      if (sg.t === 'travel' && (d - sg.a) * (d - sg.b) <= 0) {
        var lo = 0, hi = sg.len;
        for (var k = 0; k < 30; k++) { var m = (lo + hi) / 2; if ((travelPos(sg, m) - d) * (sg.b > sg.a ? 1 : -1) < 0) lo = m; else hi = m; }
        return heroLen + sg.s0 + lo;
      }
    }
    return heroLen;
  }

  /* ---------- state ---------- */
  var sCur = 0, sTarget = 0, lastT = performance.now();
  var mx = 0, my = 0, mxC = 0, myC = 0;
  var dirty = true;

  function jumpTo(y) {
    y = Math.max(0, Math.min(y, heroLen + totalS));
    window.scrollTo({ top: y, left: 0, behavior: 'instant' });
    sCur = sTarget = y;
    dirty = true;
    render();
  }

  document.querySelectorAll('[data-jump]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var id = a.dataset.jump;
      jumpTo(scrollForScene(id));
      if (history.replaceState) history.replaceState(null, '', id === 'top' ? location.pathname : '#' + id);
    });
  });
  document.querySelector('.skip').addEventListener('click', function (e) {
    e.preventDefault(); jumpTo(scrollForScene('contact'));
    var w = document.querySelector('.btn-wa'); if (w) w.focus({ preventScroll: true });
  });

  // keyboard: focusing something in the world flies the camera straight to it
  document.getElementById('world').addEventListener('focusin', function (e) {
    // only for keyboard focus; a mouse click on a passing screen must not move the camera
    if (!e.target.matches(':focus-visible')) return;
    var el = e.target.closest('.obj'); if (!el) return;
    var o = objs.find(function (q) { return q.el === el; }); if (!o) return;
    var y = o.role === 'ring' ? ringScrollFor(o) : scrollForDepth(o.d);
    jumpTo(y);
  });
  function ringScrollFor(o) {
    var sg = segs[ringSegIndex()], n = ring.items.length, k = ring.items.indexOf(o);
    var mid = (n - 1) / 2, spinNeeded = -(k - mid) * ring.step;     // the spin that brings item k to the front
    var u = (ring.range - spinNeeded) / (2 * ring.range);
    return heroLen + sg.s0 + Math.max(0, Math.min(1, u)) * sg.len;
  }

  if (fine) {
    window.addEventListener('pointermove', function (e) {
      if (lite) return;
      mx = e.clientX / W - 0.5; my = e.clientY / H - 0.5; dirty = true;
    }, { passive: true });
  }

  window.addEventListener('scroll', function () { sTarget = window.scrollY; dirty = true; }, { passive: true });
  var rT;
  window.addEventListener('resize', function () {
    clearTimeout(rT);
    rT = setTimeout(function () {
      var frac = (heroLen + totalS) ? sTarget / (heroLen + totalS) : 0;
      _ringSeg = -1; layout();
      jumpTo(frac * (heroLen + totalS));
    }, 120);
  });

  // a press on a video counts even if it glides out from under the pointer before release
  var pressed = null;
  stage.addEventListener('pointerdown', function (e) {
    var a = e.target.closest('[data-yt-id]');
    pressed = a ? { a: a, x: e.clientX, y: e.clientY } : null;
  });
  stage.addEventListener('click', function (e) {
    var p = pressed; pressed = null;
    if (!p || e.target.closest('a') || Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y) > 12) return;
    openVideo(p.a.dataset.ytId, p.a.dataset.aspect === 'short');
  });

  /* ---------- helpers ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function sstep(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function tc(sec) {
    var f = Math.floor((sec % 1) * 25), s = Math.floor(sec) % 60, m = Math.floor(sec / 60) % 60;
    return '00:' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + ':' + (f < 10 ? '0' : '') + f;
  }

  var counters = [];
  document.querySelectorAll('#numbers .count').forEach(function (el) { el.textContent = '0'; });
  function countUp(el) {
    var target = parseFloat(el.dataset.target), small = target < 10;
    counters.push({ el: el, target: target, small: small, t0: performance.now(), dur: 1700, last: '' });
  }
  // advanced inside the main loop: one frame clock, one DOM write per changed value
  function stepCounts(now) {
    for (var i = counters.length - 1; i >= 0; i--) {
      var k = counters[i], p = Math.min((now - k.t0) / k.dur, 1);
      var e = 1 - Math.pow(1 - p, 4), v = e * k.target;
      var txt = p >= 1 ? String(k.target) : (k.small ? v.toFixed(1) : String(Math.floor(v)));
      if (txt !== k.last) { k.last = txt; k.el.textContent = txt; }
      if (p >= 1) counters.splice(i, 1);
    }
  }
  document.querySelectorAll('#numbers .count').forEach(function (el) { el.textContent = '0'; });

  /* ---------- render ---------- */
  var currentScene = '';
  function render() {
    var s = sCur;

    /* hero push-in */
    var h = clamp(s / heroLen, 0, 1);
    if (h < 1) {
      var k = h * h, e = sstep(0, 1, h);
      var sc = 1 + k * 2.1;
      var tx = (W / 2 - artOrigin.x) * e, ty = (H / 2 - artOrigin.y) * e;
      heroArt.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + sc.toFixed(3) + ')';
      heroCopy.style.transform = 'translate3d(0,' + (-h * 160).toFixed(1) + 'px,0)';
      heroCopy.style.opacity = clamp(1 - h * 2.4, 0, 1).toFixed(3);
      heroFar.style.transform = 'scale(' + (1 + h * 0.3).toFixed(3) + ')';
      heroBeam.style.transform = 'translate3d(' + (-h * 8).toFixed(2) + '%,0,0) scale(' + (1 + h * 0.5).toFixed(3) + ')';
      heroNear.style.transform = 'scale(' + (1 + h * 2.4).toFixed(3) + ')';
      heroNear.style.opacity = (0.55 * (1 - h)).toFixed(3);
    }
    var heroOp = 1 - sstep(0.42, 0.86, h);
    hero.style.opacity = heroOp.toFixed(3);
    hero.classList.toggle('gone', heroOp <= 0.01);
    vf.classList.toggle('on', h > 0.6);

    /* camera */
    var ws = s - heroLen;
    var cam = camAt(ws);
    var c = ws < 0 ? -2400 * (1 - sstep(0.35, 1, h)) : cam.c;
    if (ring) placeRing(cam.spin);
    var worldIn = sstep(0.32, 0.86, h);

    mxC += (mx - mxC) * 0.08; myC += (my - myC) * 0.08;
    camera.style.transform = 'translate3d(' + (-mxC * 26).toFixed(2) + 'px,' + (-myC * 16).toFixed(2) + 'px,0) rotateY(' + (mxC * 2.2).toFixed(3) + 'deg) rotateX(' + (-myC * 1.4).toFixed(3) + 'deg)';
    backdrop.style.transform = 'translate3d(' + (-mxC * 10).toFixed(2) + 'px,' + (-myC * 6).toFixed(2) + 'px,0) scale(' + (1 + clamp(c / 60000, 0, 0.35)).toFixed(4) + ')';
    backdrop.style.opacity = worldIn.toFixed(3);

    /* focus by section: the next one turns sharp as soon as the camera sets off
       for it (the travel segment right before its heading) */
    var sharp = 0, near = Infinity;
    for (var q = 1; q < SECTIONS.length; q++) if (cam.seg >= sceneStart[SECTIONS[q]] - 1) sharp = q;

    for (var i = 0; i < objs.length; i++) {
      var o = objs[i], rel = o.d - c;
      var vis = rel > -P * 0.8 && rel < 4200 && worldIn > 0.01;
      if (vis !== !o.off) { o.off = !vis; o.el.classList.toggle('off', !vis); }
      if (!vis) continue;
      var op = (1 - sstep(-P * 0.12, -P * 0.55, rel)) * (1 - sstep(mobile ? 1100 : 1300, mobile ? 3200 : 4000, rel)) * worldIn;
      // text planes of the next room stay out of view until the camera is close
      if (TEXT_ROLES[o.role]) op *= 1 - sstep(650, 1250, rel);
      // on a narrow screen, passing text clears before it grows past the edges
      if (mobile && TEXT_ROLES[o.role] && o.role !== 'finale') op *= 1 - sstep(-P * 0.02, -P * 0.18, rel);
      // in the ring, the screens turned away dim a little
      if (o.role === 'ring') op *= 0.45 + 0.55 * Math.cos(o.ry * Math.PI / 180);
      if (o.role === 'ring' && Math.abs(o.ry) > 70) op *= 0.5;
      op = Math.round(op * 50) / 50;
      if (op !== o.op) { o.op = op; o.el.style.opacity = op; }
      if (o.role === 'stat' && !o.counted && op > 0.08) { o.counted = true; countUp(o.el.querySelector('.count')); }
      var ahead = SECTIONS.indexOf(o.sec) > sharp;
      if (ahead !== o.ahead) { o.ahead = ahead; o.el.classList.toggle('ahead', ahead); }
      if (!ahead && rel > -40 && rel < near) near = rel;
      // a video is clickable whenever it is clearly visible, also while it passes the
      // camera; faded or still-blurred ones and plain text never catch the click
      var pe = !ahead && op > 0.55 && (!!SCREEN_ROLES[o.role] || o.role === 'finale');
      if (pe !== o.pe) { o.pe = pe; o.el.style.pointerEvents = pe ? '' : 'none'; }
      var tf = 'translate3d(' + o.x.toFixed(1) + 'px,' + o.y.toFixed(1) + 'px,' + (-rel).toFixed(1) + 'px) rotateY(' + o.ry.toFixed(2) + 'deg) translate(-50%,-50%)';
      if (tf !== o.tf) { o.tf = tf; o.el.style.transform = tf; }
    }
    if (near < Infinity) vfFocus.textContent = ((near + P) / 420).toFixed(1) + ' m';

    /* viewfinder readouts + current scene */
    var prog = (heroLen + totalS) ? s / (heroLen + totalS) : 0;
    vfTime.textContent = tc(prog * 92);
    var cur = 'Opening';
    if (h >= 1) {
      cur = 'numbers';
      ['results', 'shortform', 'longform', 'saas', 'about', 'contact'].forEach(function (id) {
        if (cam.seg >= sceneStart[id]) cur = id;
      });
    }
    if (cur !== currentScene) {
      currentScene = cur;
      var label = cur === 'Opening' ? 'Opening' : document.getElementById(cur).dataset.scene;
      vfScene.textContent = label;
      navLinks.forEach(function (a) {
        var j = a.dataset.jump;
        var on = j === cur;
        if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
    }
  }

  /* light mode: if this machine cannot hold ~45 fps while the camera moves,
     drop the lens blur and the mouse sway (the two costliest effects). */
  var lite = false, ft = [];
  function perf(dt) {
    // ignore the first seconds (images decoding) and one-off stalls (tab switches)
    if (performance.now() < 3000 || dt > 0.2) return;
    ft.push(dt);
    if (ft.length < 90) return;
    var s = ft.slice().sort(function (a, b) { return a - b; });
    var p80 = s[Math.floor(s.length * 0.8)];
    ft = [];
    if (p80 > 0.022) goLite();
  }
  function goLite() {
    lite = true; root.classList.add('lite');
    mx = my = 0; dirty = true;
  }
  if (/[?&]lite\b/.test(location.search)) goLite();

  function loop(now) {
    var dt = Math.min(0.25, (now - lastT) / 1000); lastT = now;
    var diff = sTarget - sCur;
    if (Math.abs(diff) > 0.3) { sCur += diff * (1 - Math.exp(-dt * (fine ? 11 : 14)));
      if (!lite) perf(dt); dirty = true; }
    else if (sCur !== sTarget) { sCur = sTarget; dirty = true; }
    if (Math.abs(mx - mxC) > 0.001 || Math.abs(my - myC) > 0.001) dirty = true;
    if (counters.length) stepCounts(now);
    if (dirty && !document.hidden) { dirty = false; render(); }
    requestAnimationFrame(loop);
  }

  // warm-up: decode every picture in the room while the visitor reads the hero,
  // so the first push-in and each new section do not hitch on image decoding
  function warm() {
    var imgs = [].slice.call(document.querySelectorAll('#world img, .backdrop img'));
    (function next() {
      var img = imgs.shift(); if (!img) return;
      img.loading = 'eager';
      var go = function () { setTimeout(next, 30); };
      if (img.decode) img.decode().then(go, go); else go();
    })();
  }
  if (document.readyState === 'complete') setTimeout(warm, 400);
  else window.addEventListener('load', function () { setTimeout(warm, 400); });

  layout();
  // a deep link lands in place, no fly-through
  var hash = location.hash.replace('#', '');
  if (hash && document.getElementById(hash) && hash !== 'top') jumpTo(scrollForScene(hash));
  else { sTarget = sCur = window.scrollY; render(); }
  requestAnimationFrame(loop);
})();
