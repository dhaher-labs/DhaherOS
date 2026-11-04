/* ============================================================
   Dhaher Labs — Home Labs · app.js
   Tugas: ECO_STATE fetch + count-up chips, copy buttons + toast,
   smooth scroll, inject status chip, reveal-on-scroll,
   dan engine graph ekosistem (canvas, vanilla JS).
   IIFE strict — tidak ada global.
   ============================================================ */
(function () {
  'use strict';

  document.documentElement.classList.add('js');
  document.documentElement.classList.remove('no-js');

  var REDUCED = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(sel));
  }
  function setText(el, text) { if (el) el.textContent = text; }

  /* ------------------------------------------------------------
     Toast
     ------------------------------------------------------------ */
  var toastTimer = 0;
  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    setText(el, msg);
    el.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.classList.remove('is-show');
    }, 2200);
  }

  /* ------------------------------------------------------------
     Clipboard (dengan fallback untuk konteks non-secure)
     ------------------------------------------------------------ */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve(); else reject(new Error('execCommand gagal'));
      } catch (err) {
        reject(err);
      }
    });
  }

  function initCopy() {
    $all('[data-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var text = btn.getAttribute('data-copy') || '';
        copyText(text).then(function () {
          toast('Perintah disalin');
        }).catch(function () {
          toast('Gagal menyalin perintah');
        });
      });
    });
  }

  /* ------------------------------------------------------------
     Smooth scroll (dengan perhatian pada reduced motion)
     ------------------------------------------------------------ */
  function initNav() {
    $all('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var href = a.getAttribute('href') || '';
        e.preventDefault();
        if (href.length < 2) {
          window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
          return;
        }
        var target = document.getElementById(href.slice(1));
        if (!target) return;
        target.scrollIntoView({
          behavior: REDUCED ? 'auto' : 'smooth',
          block: 'start'
        });
        if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
        target.focus({ preventScroll: true });
      });
    });
  }

  /* ------------------------------------------------------------
     Reveal on scroll (translateY 12px + fade; matikan jika
     prefers-reduced-motion)
     ------------------------------------------------------------ */
  function initReveal() {
    var els = $all('.reveal');
    if (!els.length) return;
    if (REDUCED || !('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    /* hero = selalu tampil; elemen lain reveal saat discroll; yang sudah di viewport langsung tampil */
    els.forEach(function (el) {
      var inHero = !!el.closest('.hero');
      if (inHero || el.getBoundingClientRect().top < window.innerHeight * 0.96) {
        el.classList.add('is-visible');
      } else {
        io.observe(el);
      }
    });
  }

  /* ------------------------------------------------------------
     Count-up chips
     ------------------------------------------------------------ */
  function countUp(el, target, format, duration) {
    if (!el) return;
    if (REDUCED) { setText(el, format(target)); return; }
    var dur = duration || 900;
    var start = performance.now();
    function frame(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 3);
      setText(el, format(Math.round(target * eased)));
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function countUpVisible(el, target, format) {
    if (!el) return;
    if (REDUCED || !('IntersectionObserver' in window)) {
      setText(el, format(target));
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        countUp(el, target, format);
      }
    }, { threshold: 0.4 });
    io.observe(el);
  }

  function countUpVersion(el, version) {
    if (!el) return;
    var parts = String(version).split('.');
    var major = parseInt(parts[0], 10);
    if (isNaN(major)) { setText(el, String(version)); return; }
    var rest = parts.length > 1 ? '.' + parts.slice(1).join('.') : '';
    countUpVisible(el, major, function (n) { return n + rest; });
  }

  /* ------------------------------------------------------------
     ECO_STATE.json (runtime contract; file disediakan saat deploy)
     ------------------------------------------------------------ */
  function loadState() {
    return fetch('ECO_STATE.json', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .catch(function () { return null; });
  }

  function formatIso(value) {
    if (!value) return 'n/a';
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    try {
      return d.toLocaleString('id-ID', {
        day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      });
    } catch (err) {
      return String(value);
    }
  }

  function applyState(state) {
    var chipText = $('[data-eco="chip"]');
    var dot = $('#status-chip .status-dot');
    var updatedEl = $('[data-eco="updated"]');
    var sVersion = $('[data-stat="version"]');
    var sHead = $('[data-stat="head"]');
    var sTests = $('[data-stat="tests"]');
    var sMirrors = $('[data-stat="mirrors"]');

    if (!state || typeof state !== 'object') {
      /* fetch gagal / file belum ada: chip & stats tetap "n/a" */
      if (dot) dot.className = 'status-dot is-off';
      return;
    }

    var tests = state.tests || {};
    var mirrors = state.mirrors || {};
    var passed = typeof tests.passed === 'number' ? tests.passed : null;
    var mCount = typeof mirrors.count === 'number' ? mirrors.count : null;
    var mTotal = typeof mirrors.total === 'number' ? mirrors.total : null;
    var full = state.version && passed !== null &&
      mCount !== null && mTotal !== null && mCount === mTotal;

    setText(chipText, (state.version || 'n/a') + ' · ' +
      (passed !== null ? passed + ' tests' : 'n/a'));
    if (dot) dot.className = 'status-dot ' + (full ? 'is-ok' : 'is-warn');

    setText(updatedEl, state.updated ? formatIso(state.updated) : 'n/a');

    if (state.version) countUpVersion(sVersion, state.version);
    else setText(sVersion, 'n/a');

    setText(sHead, state.head ? String(state.head) : 'n/a');

    if (passed !== null) countUpVisible(sTests, passed, function (n) { return n + ' passed'; });
    else setText(sTests, 'n/a');

    if (mCount !== null && mTotal !== null) {
      countUpVisible(sMirrors, mCount, function (n) { return n + '/' + mTotal; });
    } else {
      setText(sMirrors, 'n/a');
    }
  }

  function initState() { loadState().then(applyState); }

  /* ------------------------------------------------------------
     Tombol "Chat dengan Agent" / "Buka Chat"
     ------------------------------------------------------------ */
  function initChatButtons() {
    $all('[data-open-chat]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (window.DHAHER && typeof window.DHAHER.openChat === 'function') {
          window.DHAHER.openChat();
        } else {
          document.dispatchEvent(new CustomEvent('dhaher:open-chat'));
        }
      });
    });
  }

  /* ------------------------------------------------------------
     Graph ekosistem — force-directed, canvas murni
     node draggable · wheel zoom · drag pan · hover highlight
     · tooltip · klik node bertaut · hub pulse · DPR-aware
     ------------------------------------------------------------ */
  function initGraph() {
    var canvas = $('#eco-graph');
    var stage = canvas ? canvas.closest('.graph-stage') : null;
    var tooltip = $('#graph-tooltip');
    if (!canvas || !stage) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var COLORS = {
      hub: '#EDEDEF', repo: '#C6C6CC', org: '#9B9BA3', account: '#74747C',
      social: '#8A8A92', site: '#B2B2BA', agent: '#6E6E76', priv: '#4A4A52'
    };
    var TYPE_LABEL = {
      hub: 'hub', repo: 'repo', org: 'org', account: 'akun',
      social: 'sosial', site: 'situs', agent: 'agent', priv: 'private'
    };

    var nodes = [
      { id: 'hub', label: 'Dhaher Labs', type: 'hub', r: 13, vx: 0, vy: 0 },
      { id: 'bh', label: 'BlackHornet', type: 'repo', r: 8, vx: 0, vy: 0, url: 'https://codeberg.org/mulkymalikuldhr/blackhornet' },
      { id: 'kuta', label: 'kuta-ecosystem', type: 'priv', r: 8, vx: 0, vy: 0, dashed: true },
      { id: 'orgcb', label: 'Org Codeberg Dhaher-Labs', type: 'org', r: 8, vx: 0, vy: 0, url: 'https://codeberg.org/Dhaher-Labs' },
      { id: 'orggh', label: 'Org GitHub dhaher-labs', type: 'org', r: 8, vx: 0, vy: 0, url: 'https://github.com/dhaher-labs' },
      { id: 'ghacc', label: 'GH mulkymalikuldhaher', type: 'account', r: 8, vx: 0, vy: 0, url: 'https://github.com/mulkymalikuldhaher' },
      { id: 'cbacc', label: 'CB mulkymalikuldhr', type: 'account', r: 8, vx: 0, vy: 0, url: 'https://codeberg.org/mulkymalikuldhr' },
      { id: 'ig', label: 'Instagram @dhaherlabs', type: 'social', r: 8, vx: 0, vy: 0, url: 'https://www.instagram.com/dhaherlabs/' },
      { id: 'pages', label: 'Situs Pages', type: 'site', r: 8, vx: 0, vy: 0, url: 'https://dhaher-labs.codeberg.page/' },
      { id: 'ops', label: 'Home Ops', type: 'agent', r: 9, vx: 0, vy: 0 }
    ];
    var index = {};
    nodes.forEach(function (n) { index[n.id] = n; });
    var PAIRS = [
      ['hub', 'bh'], ['hub', 'kuta'], ['hub', 'orgcb'], ['hub', 'orggh'],
      ['hub', 'ig'], ['hub', 'pages'], ['hub', 'ops'],
      ['bh', 'orgcb'], ['bh', 'orggh'], ['bh', 'ghacc'], ['bh', 'cbacc'],
      ['pages', 'ops']
    ];
    var links = PAIRS.map(function (p) {
      return { a: index[p[0]], b: index[p[1]] };
    });

    var W = 300, H = 300, dpr = 1;
    var alpha = 1;                 /* suhu simulasi, meluruh perlahan */
    var hovered = null;
    var dragged = null;
    var panning = false;
    var visible = false;
    var rafId = 0;
    var view = { x: 0, y: 0, k: 1 }; /* pan & zoom */
    var ptr = { lastX: 0, lastY: 0, downX: 0, downY: 0, moved: false };

    function resize() {
      var rect = stage.getBoundingClientRect();
      W = Math.max(260, rect.width);
      H = Math.max(260, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      clampNodes();
      /* repaint segera: resize mengosongkan canvas — tanpa ini
         kanvas bisa tampak kosong sampai kembali terlihat */
      if (typeof nodes[0].x === 'number') draw(performance.now());
      wake();
    }

    function placeInitial() {
      var cx = W / 2, cy = H / 2;
      var R = Math.min(W, H) * 0.34;
      nodes.forEach(function (n, i) {
        if (n.id === 'hub') { n.x = cx; n.y = cy; return; }
        var ang = (i - 1) / (nodes.length - 2) * Math.PI * 2 - Math.PI / 2;
        var f = 0.82 + 0.3 * (((i * 53) % 10) / 10);
        n.x = cx + Math.cos(ang) * R * f;
        n.y = cy + Math.sin(ang) * R * f;
      });
    }

    function clampNodes() {
      if (typeof nodes[0].x !== 'number') placeInitial();
      nodes.forEach(function (n) {
        n.x = Math.max(40, Math.min(W - 40, n.x));
        n.y = Math.max(40, Math.min(H - 40, n.y));
      });
    }

    function tick() {
      var REPULSE = 3400, SPRING = 0.02, REST = 108, GRAV = 0.014, DAMP = 0.85;
      var i, j, a, b, dx, dy, d2, d, f, fx, fy;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j];
          dx = a.x - b.x; dy = a.y - b.y;
          d2 = dx * dx + dy * dy;
          if (d2 < 4) { d2 = 4; dx = 2; dy = 1; }
          d = Math.sqrt(d2);
          f = (REPULSE / d2) * alpha;
          fx = (dx / d) * f; fy = (dy / d) * f;
          a.vx += fx; a.vy += fy;
          b.vx -= fx; b.vy -= fy;
        }
      }
      for (i = 0; i < links.length; i++) {
        var l = links[i];
        dx = l.b.x - l.a.x; dy = l.b.y - l.a.y;
        d = Math.sqrt(dx * dx + dy * dy) || 1;
        f = SPRING * (d - REST) * alpha;
        fx = (dx / d) * f; fy = (dy / d) * f;
        l.a.vx += fx; l.a.vy += fy;
        l.b.vx -= fx; l.b.vy -= fy;
      }
      for (i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (n === dragged) { n.vx = 0; n.vy = 0; continue; }
        n.vx = (n.vx + (W / 2 - n.x) * GRAV * alpha) * DAMP;
        n.vy = (n.vy + (H / 2 - n.y) * GRAV * alpha) * DAMP;
        var sp = Math.sqrt(n.vx * n.vx + n.vy * n.vy);
        if (sp > 5) { n.vx = (n.vx / sp) * 5; n.vy = (n.vy / sp) * 5; }
        n.x += n.vx; n.y += n.vy;
        if (n.x < 34) { n.x = 34; n.vx *= -0.4; }
        if (n.x > W - 34) { n.x = W - 34; n.vx *= -0.4; }
        if (n.y < 34) { n.y = 34; n.vy *= -0.4; }
        if (n.y > H - 34) { n.y = H - 34; n.vy *= -0.4; }
      }
      alpha = Math.max(0.04, alpha * 0.986); /* idle physics tetap bergerak halus */
    }

    function draw(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.scale(view.k, view.k);

      var i, l, n;
      for (i = 0; i < links.length; i++) {
        l = links[i];
        var hot = hovered && (l.a === hovered || l.b === hovered);
        ctx.strokeStyle = hot ? 'rgba(237,237,239,0.55)' : 'rgba(237,237,239,0.13)';
        ctx.lineWidth = hot ? 1.6 : 1;
        ctx.beginPath();
        ctx.moveTo(l.a.x, l.a.y);
        ctx.lineTo(l.b.x, l.b.y);
        ctx.stroke();
      }

      var t = now / 1000;
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i];
        var hotN = hovered === n || dragged === n;
        if (n.type === 'hub' && !REDUCED) {
          var p = (t % 2.6) / 2.6;
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 4 + p * 16, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(237,237,239,' + (0.2 * (1 - p)).toFixed(3) + ')';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        if (hotN) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(237,237,239,0.65)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.beginPath();
        if (n.dashed) ctx.setLineDash([4, 3]);
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = COLORS[n.type] || '#EDEDEF';
        ctx.fill();
        if (n.dashed) {
          ctx.strokeStyle = 'rgba(237,237,239,0.4)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.font = (n.type === 'hub' ? '600 ' : '400 ') + '12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = hotN ? '#EDEDEF' : 'rgba(154,154,163,0.95)';
        ctx.fillText(n.label, n.x, n.y + n.r + 7);
      }
      ctx.restore();
    }

    function loop(now) {
      rafId = 0;
      if (!visible) return;
      tick();
      draw(now);
      rafId = requestAnimationFrame(loop);
    }
    function settle() {
      for (var i = 0; i < 220; i++) tick();
      draw(performance.now());
    }
    function start() {
      if (REDUCED) { if (visible) settle(); return; }
      if (!rafId && visible) rafId = requestAnimationFrame(loop);
    }
    function wake() { start(); }

    /* ---- interaksi ---- */
    function localPoint(e) {
      var rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    function toWorld(x, y) {
      return { x: (x - view.x) / view.k, y: (y - view.y) / view.k };
    }
    function pick(x, y) {
      var p = toWorld(x, y);
      var best = null, bestD = Infinity;
      nodes.forEach(function (n) {
        var d = Math.sqrt((p.x - n.x) * (p.x - n.x) + (p.y - n.y) * (p.y - n.y));
        var hit = Math.max(n.r + 8, 18 / view.k);
        if (d <= hit && d < bestD) { best = n; bestD = d; }
      });
      return best;
    }
    function setCursor(n) {
      canvas.style.cursor = n ? (n.url ? 'pointer' : 'grab') : 'default';
    }
    function showTip(n, pt) {
      if (!tooltip) return;
      tooltip.textContent = n.label + ' — ' + TYPE_LABEL[n.type];
      tooltip.hidden = false;
      tooltip.classList.toggle('is-below', pt.y < 96);
      tooltip.style.left = Math.max(70, Math.min(W - 70, pt.x)) + 'px';
      tooltip.style.top = pt.y + 'px';
    }
    function hideTip() { if (tooltip) tooltip.hidden = true; }

    canvas.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var pt = localPoint(e);
      ptr.downX = pt.x; ptr.downY = pt.y;
      ptr.lastX = pt.x; ptr.lastY = pt.y;
      ptr.moved = false;
      var n = pick(pt.x, pt.y);
      if (n) dragged = n; else panning = true;
      canvas.classList.add('is-grabbing');
      hideTip();
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* noop */ }
      if (!REDUCED) alpha = Math.max(alpha, 0.35);
      e.preventDefault();
    });

    canvas.addEventListener('pointermove', function (e) {
      var pt = localPoint(e);
      if (dragged) {
        if (Math.abs(pt.x - ptr.downX) + Math.abs(pt.y - ptr.downY) > 6) ptr.moved = true;
        var w = toWorld(pt.x, pt.y);
        dragged.x = w.x; dragged.y = w.y;
        dragged.vx = 0; dragged.vy = 0;
        if (REDUCED) { for (var i = 0; i < 6; i++) tick(); draw(performance.now()); }
      } else if (panning) {
        view.x += pt.x - ptr.lastX;
        view.y += pt.y - ptr.lastY;
        if (REDUCED) draw(performance.now());
      } else {
        var n = pick(pt.x, pt.y);
        if (n !== hovered) {
          hovered = n;
          setCursor(n);
          if (REDUCED && visible) draw(performance.now());
        }
        if (n) showTip(n, pt); else hideTip();
      }
      ptr.lastX = pt.x; ptr.lastY = pt.y;
    });

    function endPointer(e) {
      var wasDragged = dragged;
      dragged = null;
      panning = false;
      canvas.classList.remove('is-grabbing');
      setCursor(hovered);
      if (wasDragged && !ptr.moved && e.type === 'pointerup' && wasDragged.url) {
        window.open(wasDragged.url, '_blank', 'noopener');
      }
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);

    canvas.addEventListener('pointerleave', function () {
      if (!dragged && !panning) {
        hovered = null;
        hideTip();
        if (REDUCED && visible) draw(performance.now());
      }
    });

    canvas.addEventListener('wheel', function (e) {
      e.preventDefault();
      var pt = localPoint(e);
      var k0 = view.k;
      var k1 = Math.min(2.5, Math.max(0.55, k0 * Math.exp(-e.deltaY * 0.0015)));
      if (k1 === k0) return;
      view.x = pt.x - (pt.x - view.x) * (k1 / k0);
      view.y = pt.y - (pt.y - view.y) * (k1 / k0);
      view.k = k1;
      if (REDUCED && visible) draw(performance.now());
    }, { passive: false });

    /* ---- visibility & resize ---- */
    if ('IntersectionObserver' in window) {
      var gio = new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start();
      }, { threshold: 0.04 });
      gio.observe(canvas);
    } else {
      visible = true;
      start();
    }

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { resize(); }).observe(stage);
    } else {
      window.addEventListener('resize', resize);
    }
    resize();
  }

  /* ------------------------------------------------------------
     Boot
     ------------------------------------------------------------ */
  function boot() {
    initCopy();
    initNav();
    initReveal();
    initChatButtons();
    initState();
    initGraph();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
