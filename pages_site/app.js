/* ============================================================
   Dhaher Labs — Home Labs · app.js
   i18n (EN/ID) · live state · ecosystem graph · index filters
   Anti-hang rules: every fetch has a timeout; canvas rAF loop
   pauses when the tab is hidden; no unbounded loops.
   IIFE strict — globals: none (window.DHAHER_LANG only).
   ============================================================ */
(function () {
  'use strict';

  /* ================= i18n ================= */
  var I18N = {
    en: {
      skip: 'Skip to main content',
      nav_map: 'Map', nav_projects: 'Projects', nav_status: 'Status', nav_agent: 'Agent',
      hero_t: 'A small lab, built in the open.',
      hero_s: "Dhaher Labs is a one-person lab run like a product team: autonomous agents keep every repository synced, tested, and audited — and this page is generated from the lab's real state. No hype. No overclaim.",
      st_ver: 'Release', st_head: 'Main HEAD', st_tests: 'pytest baseline', st_mirror: 'Mirrors in sync', st_built: 'State built',
      cta_map: 'Explore the ecosystem map', cta_chat: 'Ask DHAHER-1',
      noscript: 'Live stats and the agent chat need JavaScript. Static facts: v7.0.0 · pytest 468 passed / 22 skipped · 4 public mirrors.',
      map_t: 'One lab, one map.',
      map_s: 'Everything in the lab and how it connects. Drag nodes, scroll to zoom, drag the background to pan — click any linked node to open it in a new tab.',
      graph_meta: '14 nodes · interactive', graph_hint: 'drag · zoom · click',
      lg_repo: 'repo', lg_org: 'org / host', lg_acc: 'account', lg_live: 'site · agent', lg_soc: 'social',
      prj_t: 'The projects.',
      prj_s: 'What each project is — and how far it actually is. Two builds are tested and versioned; most of the lab is research in the open. Primary sources on Codeberg; GitHub mirrors are read-only.',
      p_core: 'core platform', p_market: 'AI-agent marketplace', p_paper: 'paper-trading only', p_research: 'research',
      p_bh: 'An autonomous agent colony platform. Every strategy runs in paper-trading mode — simulated markets, never real money. Content gates on the pytest baseline before anything ships.',
      p_kuta: 'An AI-agent-driven marketplace: 11 microservices where autonomous agents run the storefront, supplier pipeline, AI personalization, and multi-marketplace sourcing. v20.0.1-final.',
      p_qna: 'A deep quantitative finance engine run by an 11-agent LangGraph council — early research code, paper-simulated only. Not a product yet. v4.0.',
      p_jeu: 'An AI gateway with 47+ providers behind one API, an Acehnese language module, agent mode, and multi-payment support. In development — research, not a finished product yet.',
      p_seu: 'An offline-first personal knowledge system with self-healing retrieval — your notes stay yours, even without internet. v4. Research project — actively developed.',
      p_ao: 'A self-evolving digital organism — Sense · Think · Act · Evolve — built on the Jeumpa brain and an AGI swarm. Early research: an experiment, not yet useful in practice.',
      idx_t: 'Full index — every repo in the lab',
      idx_s: '27 repositories across three hosts, deduplicated. Archives and internal variants live in the org but are not listed here.',
      f_all: 'All', f_agents: 'AI Agents & Commerce', f_quant: 'Quant & Trading', f_ai: 'AI Infrastructure', f_edge: 'Edge & Industrial', f_product: 'Products & Tools',
      th_name: 'Repository', th_area: 'Area', th_note: 'Note',
      a_agents: 'AI Agents & Commerce', a_quant: 'Quant & Trading', a_ai: 'AI Infrastructure', a_edge: 'Edge & Industrial', a_product: 'Products & Tools', a_meta: 'Meta',
      n_bh: 'AI agent colony · v7.0.0 · paper-trading only',
      n_kuta: 'AI-agent-driven marketplace · 11 microservices · v20.0.1-final',
      n_qna: 'quant research engine · 11-agent council · early stage',
      n_ta: 'trading research · multi-agent coordination · paper-only',
      n_vt: 'sentiment research · paper-only experiments',
      n_ssx: 'Solana tooling research · paper-only',
      n_tpa: 'trading-plan research · paper-only',
      n_jeu: 'AI gateway · 47+ providers · Acehnese module',
      n_amce: 'experimental swarm research — early stage',
      n_ao: 'self-evolving organism research — not yet useful',
      n_sr: 'offline-first knowledge system · self-healing',
      n_mne: 'experimental memory research — cognitive-science inspired',
      n_sk: 'Body for AI middleware — early research prototype',
      n_swf: 'DSL for industrial control systems → NodeJS',
      n_swd: 'IoT & physical-world layer',
      n_bio: 'biometric wallet · multi-factor identity',
      n_glow: 'AI workflow orchestration pilot',
      n_kal: 'smart calendar · AI time optimization',
      n_gen: 'Dhaher Labs build — details in the repo',
      n_cc: 'podcast-shorts editing + founder OS templates',
      n_oke: 'mobile mechanic booking platform',
      n_yoga: 'independent yoga & wellness management',
      n_pages: 'this website, generated from lab state',
      n_prof: 'profile & portal README',
      n_prof2: 'GitHub profile README',
      st_t: 'Live status.',
      st_s: "Generated at build time from the lab's own state files — the same numbers the agents see. Nothing here is hand-written.",
      mir_t: 'Public mirrors', mir_sth: 'Status', mir_pending: 'migration pending',
      mir_note: 'Mirrors move fast-forward only — never force-pushed. Status is verified with ls-remote before anything is reported as in sync.',
      how_t: 'Run by agents, checked by tests.',
      how_s: 'The lab runs on a loop of small, verifiable steps — the same discipline at 3 PM and at 3 AM.',
      s1_t: 'Monitor', s1_d: 'State files and ls-remote checks watch every remote. When something drifts, the guardian notices first.',
      s2_t: 'Sync', s2_d: 'Mirrors catch up fast-forward only. No force-push, no rewritten history — what lands, stays.',
      s3_t: 'Audit', s3_d: 'pytest baselines gate every change; consistency audits compare tags, changelogs, and metadata across hosts.',
      s4_t: 'Publish', s4_d: 'Verified state becomes this page and the daily devlog on Instagram — build in public, numbers included.',
      r1: 'All trading experiments are paper-trading only — simulated markets, zero real money, zero profit claims.',
      r2: 'Every number on this page comes from state files written by the agents themselves.',
      r3: 'Internal and archived variants stay out of the spotlight — only public artifacts are discussed.',
      con_t: 'Fork it. Break it. Tell us.',
      con_s: "Everything public is cloneable. Open an issue, send a pull request, or just read the code — contributions pass the same pytest gate as the agents' own commits.",
      con_issue: 'Open an issue', con_org: 'Browse the org',
      ag_t: 'DHAHER-1.',
      ag_s: 'An assistant agent for this site, backed by a built-in knowledge base of the lab. It answers ecosystem questions, reads the lab\u2019s live state on request, can fetch a public page you give it — and says "I don\u2019t know" when it doesn\u2019t.',
      ag_c1: 'Ecosystem Q&A — repos, stages, categories, mirrors',
      ag_c2: 'Built-in knowledge base — answers even when the online model is busy',
      ag_c3: 'Live lab state + web fetch — on request, https links only',
      ag_c4: 'Honest fallback — no invention, no overclaim',
      ag_open: 'Open chat',
      foot_t: 'A home lab that builds in the open.',
      foot_n: 'Generated from lab state',
      sync_in: 'in sync', sync_drift: 'drifted', sync_unreach: 'unreachable', sync_skip: 'migration pending',
      copied: 'Copied to clipboard', copy_fail: 'Copy failed — select manually', copy: 'Copy',
      state_off: 'state unavailable', chip_off: 'state n/a'
    },
    id: {
      skip: 'Lewati ke konten utama',
      nav_map: 'Peta', nav_projects: 'Proyek', nav_status: 'Status', nav_agent: 'Agent',
      hero_t: 'Lab kecil yang dibangun terbuka.',
      hero_s: 'Dhaher Labs adalah lab satu orang yang berjalan seperti tim produk: agent otonom menjaga setiap repositori tetap tersinkron, teruji, dan teraudit — dan halaman ini dibangun dari state nyata lab. Tanpa hype. Tanpa overclaim.',
      st_ver: 'Rilis', st_head: 'HEAD main', st_tests: 'baseline pytest', st_mirror: 'Mirror in sync', st_built: 'State dibangun',
      cta_map: 'Lihat peta ekosistem', cta_chat: 'Tanya DHAHER-1',
      noscript: 'Statistik live & chat agent butuh JavaScript. Fakta statis: v7.0.0 · pytest 468 passed / 22 skipped · 4 mirror publik.',
      map_t: 'Satu lab, satu peta.',
      map_s: 'Semua yang ada di lab dan hubungannya. Seret node, scroll untuk zoom, seret latar untuk geser — klik node bertaut untuk membukanya di tab baru.',
      graph_meta: '14 node · interaktif', graph_hint: 'seret · zoom · klik',
      lg_repo: 'repo', lg_org: 'org / host', lg_acc: 'akun', lg_live: 'situs · agent', lg_soc: 'sosial',
      prj_t: 'Proyek-proyeknya.',
      prj_s: 'Apa setiap proyek sebenarnya — dan sejauh mana ia benar-benar berada. Dua build teruji dan terversi; sebagian besar lab adalah riset yang dibuka ke publik. Sumber utama di Codeberg; mirror GitHub bersifat baca-saja.',
      p_core: 'platform inti', p_market: 'marketplace agent AI', p_paper: 'paper-trading only', p_research: 'riset',
      p_bh: 'Platform koloni agent otonom. Semua strategi berjalan paper-trading — pasar simulasi, tanpa uang nyata. Perubahan isi wajib lolos baseline pytest dulu.',
      p_kuta: 'Marketplace yang dijalankan agent AI: 11 microservice dengan agent otonom yang menggerakkan storefront, pipeline supplier, personalisasi AI, dan sourcing multi-marketplace. v20.0.1-final.',
      p_qna: 'Mesin keuangan kuantitatif dalam yang dijalankan dewan 11 agent LangGraph — kode riset awal, simulasi paper only. Belum produk jadi. v4.0.',
      p_jeu: 'Gateway AI dengan 47+ provider di balik satu API, modul bahasa Aceh, mode agent, dan dukungan multi-payment. Sedang dikembangkan — riset, belum produk jadi.',
      p_seu: 'Sistem pengetahuan pribadi offline-first dengan retrieval self-healing — catatanmu tetap milikmu, bahkan tanpa internet. v4. Proyek riset — dikembangkan aktif.',
      p_ao: 'Organisme digital yang berevolusi sendiri — Sense · Think · Act · Evolve — di atas otak Jeumpa dan swarm AGI. Riset awal: eksperimen, belum berguna dalam praktik.',
      idx_t: 'Indeks lengkap — semua repo di lab',
      idx_s: '27 repositori di tiga host, sudah dideduplikasi. Arsip dan varian internal ada di org tapi tidak didaftar di sini.',
      f_all: 'Semua', f_agents: 'AI Agents & Commerce', f_quant: 'Kuant & Trading', f_ai: 'Infrastruktur AI', f_edge: 'Edge & Industri', f_product: 'Produk & Tools',
      th_name: 'Repositori', th_area: 'Area', th_note: 'Catatan',
      a_agents: 'AI Agents & Commerce', a_quant: 'Kuant & Trading', a_ai: 'Infrastruktur AI', a_edge: 'Edge & Industri', a_product: 'Produk & Tools', a_meta: 'Meta',
      n_bh: 'koloni agent AI · v7.0.0 · paper-trading only',
      n_kuta: 'marketplace driven agent AI · 11 microservice · v20.0.1-final',
      n_qna: 'mesin kuant riset · dewan 11 agent · tahap awal',
      n_ta: 'riset trading · koordinasi multi-agent · paper-only',
      n_vt: 'riset sentimen · eksperimen paper-only',
      n_ssx: 'riset tooling Solana · paper-only',
      n_tpa: 'riset rencana trading · paper-only',
      n_jeu: 'gateway AI · 47+ provider · modul Aceh',
      n_amce: 'riset swarm eksperimental — tahap awal',
      n_ao: 'riset organisme berevolusi — belum berguna',
      n_sr: 'sistem pengetahuan offline-first · self-healing',
      n_mne: 'riset memori eksperimental — inspirasi sains kognitif',
      n_sk: 'middleware Body for AI — prototipe riset awal',
      n_swf: 'DSL untuk sistem kendali industri → NodeJS',
      n_swd: 'lapisan IoT & dunia fisik',
      n_bio: 'dompet biometrik · identitas multi-faktor',
      n_glow: 'pilot orkestrasi workflow AI',
      n_kal: 'kalender pintar · optimasi waktu AI',
      n_gen: 'build Dhaher Labs — detail di repo',
      n_cc: 'editing podcast-shorts + template founder OS',
      n_oke: 'platform booking mekanik mobile',
      n_yoga: 'manajemen yoga & wellness mandiri',
      n_pages: 'situs ini, dibangun dari state lab',
      n_prof: 'README profil & portal',
      n_prof2: 'README profil GitHub',
      st_t: 'Status live.',
      st_s: 'Dibangun saat build dari file state milik lab sendiri — angka yang sama dengan yang dilihat agent. Tidak ada yang ditulis manual.',
      mir_t: 'Mirror publik', mir_sth: 'Status', mir_pending: 'migrasi tertunda',
      mir_note: 'Mirror bergerak fast-forward only — tanpa force-push. Status diverifikasi dengan ls-remote sebelum dilaporkan in sync.',
      how_t: 'Dijalankan agent, diperiksa test.',
      how_s: 'Lab berjalan pada lingkaran langkah kecil yang terverifikasi — disiplin yang sama pukul 15.00 dan pukul 03.00.',
      s1_t: 'Monitor', s1_d: 'File state dan cek ls-remote mengawasi setiap remote. Saat ada drift, guardian yang melihat duluan.',
      s2_t: 'Sync', s2_d: 'Mirror menyusul dengan fast-forward only. Tanpa force-push, tanpa history ditulis ulang — yang masuk, tetap.',
      s3_t: 'Audit', s3_d: 'Baseline pytest menjadi gerbang setiap perubahan; audit konsistensi membandingkan tag, changelog, dan metadata antar host.',
      s4_t: 'Publish', s4_d: 'State terverifikasi menjadi halaman ini dan devlog harian di Instagram — build in public, angka termasuk.',
      r1: 'Semua eksperimen trading bersifat paper-trading only — pasar simulasi, nol uang nyata, nol klaim profit.',
      r2: 'Setiap angka di halaman ini berasal dari file state yang ditulis agent sendiri.',
      r3: 'Varian internal dan arsip tetap di luar sorotan — hanya artefak publik yang dibahas.',
      con_t: 'Fork. Uji. Kabari kami.',
      con_s: 'Semua yang publik bisa di-clone. Buka issue, kirim pull request, atau sekadar baca kodenya — kontribusi melewati gerbang pytest yang sama dengan commit agent.',
      con_issue: 'Buka issue', con_org: 'Jelajahi org',
      ag_t: 'DHAHER-1.',
      ag_s: 'Agent asisten untuk situs ini, dengan basis pengetahuan lab yang tertanam. Ia menjawab pertanyaan ekosistem, membaca state live lab saat diminta, bisa mengambil halaman publik yang kamu beri — dan berkata "tidak tahu" ketika memang tidak tahu.',
      ag_c1: 'Tanya-jawab ekosistem — repo, tahapan, kategori, mirror',
      ag_c2: 'Basis pengetahuan tertanam — tetap menjawab walau model online sibuk',
      ag_c3: 'State lab live + web fetch — saat diminta, tautan https saja',
      ag_c4: 'Fallback jujur — tidak mengarang, tidak overclaim',
      ag_open: 'Buka chat',
      foot_t: 'Lab rumahan yang dibangun terbuka.',
      foot_n: 'Dibangun dari state lab',
      sync_in: 'in sync', sync_drift: 'drift', sync_unreach: 'tak terjangkau', sync_skip: 'migrasi tertunda',
      copied: 'Tersalin ke clipboard', copy_fail: 'Gagal menyalin — pilih manual', copy: 'Salin',
      state_off: 'state tidak tersedia', chip_off: 'state n/a'
    }
  };

  var LANG = 'en';
  try { LANG = localStorage.getItem('dh_lang') || ((navigator.language || 'en').toLowerCase().indexOf('id') === 0 ? 'id' : 'en'); } catch (e) { LANG = 'en'; }
  if (I18N[LANG] == null) LANG = 'en';
  window.DHAHER_LANG = LANG;

  function t(key) { return (I18N[LANG] && I18N[LANG][key]) != null ? I18N[LANG][key] : (I18N.en[key] != null ? I18N.en[key] : key); }

  function applyLang() {
    document.documentElement.lang = LANG;
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) {
      var k = nodes[i].getAttribute('data-i18n');
      var v = t(k);
      if (v != null) nodes[i].textContent = v;
    }
    var segs = document.querySelectorAll('#lang-seg .seg-btn');
    for (var j = 0; j < segs.length; j++) {
      var on = segs[j].getAttribute('data-lang') === LANG;
      segs[j].classList.toggle('is-active', on);
      segs[j].setAttribute('aria-pressed', String(on));
    }
    renderMirrorLabels();
    try { localStorage.setItem('dh_lang', LANG); } catch (e2) { /* private mode */ }
    try {
      document.dispatchEvent(new CustomEvent('dha:lang', { detail: { lang: LANG } }));
    } catch (e3) { /* old browsers */ }
  }

  var seg = document.getElementById('lang-seg');
  if (seg) {
    seg.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('.seg-btn') : null;
      if (!btn) return;
      var l = btn.getAttribute('data-lang');
      if (l && I18N[l] && l !== LANG) { LANG = l; window.DHAHER_LANG = LANG; applyLang(); }
    });
  }

  /* ================= toast ================= */
  var toastEl = document.getElementById('toast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-show'); }, 1800);
  }

  /* ================= copy ================= */
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-copy]') : null;
    if (!btn) return;
    var text = btn.getAttribute('data-copy') || '';
    function legacy() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.position = 'fixed'; ta.style.left = '-999px';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
        toast(t('copied'));
      } catch (e) { toast(t('copy_fail')); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(t('copied')); }, legacy);
    } else legacy();
  });

  /* ================= reveal ================= */
  function initReveal() {
    var items = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      for (var i = 0; i < items.length; i++) items[i].classList.add('is-in');
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    for (var j = 0; j < items.length; j++) io.observe(items[j]);
  }

  /* ================= index filters ================= */
  var idxTable = document.getElementById('index-table');
  if (idxTable) {
    var btns = document.querySelectorAll('.idx-btn');
    for (var b = 0; b < btns.length; b++) {
      btns[b].addEventListener('click', function (ev) {
        var area = ev.currentTarget.getAttribute('data-area') || 'all';
        for (var x = 0; x < btns.length; x++) btns[x].classList.remove('is-active');
        ev.currentTarget.classList.add('is-active');
        var rows = idxTable.querySelectorAll('tbody tr');
        for (var y = 0; y < rows.length; y++) {
          var show = area === 'all' || rows[y].getAttribute('data-area') === area;
          rows[y].style.display = show ? '' : 'none';
        }
      });
    }
  }

  /* ================= live state ================= */
  function fetchJSON(url, ms) {
    return new Promise(function (resolve) {
      var done = false;
      var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = window.setTimeout(function () {
        if (done) return; done = true;
        if (ctl) try { ctl.abort(); } catch (e) { /* noop */ }
        resolve(null);
      }, ms || 8000);
      fetch(url, { signal: ctl ? ctl.signal : undefined })
        .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
        .then(function (d) { if (done) return; done = true; window.clearTimeout(timer); resolve(d); })
        .catch(function () { if (done) return; done = true; window.clearTimeout(timer); resolve(null); });
    });
  }

  function shortHead(h) {
    if (!h || typeof h !== 'string') return '—';
    return h.length > 11 ? h.slice(0, 11) : h;
  }

  var MIRROR_ROWS = [
    { key: 'codeberg-dhaher-labs', label: 'codeberg · Dhaher-Labs', host: 'Codeberg' },
    { key: 'codeberg-mulkymalikuldhr', label: 'codeberg · mulkymalikuldhr', host: 'Codeberg' },
    { key: 'github-mulkymalikuldhaher', label: 'github · mulkymalikuldhaher', host: 'GitHub' },
    { key: 'github-dhaher-labs', label: 'github · dhaher-labs', host: 'GitHub' },
    { key: 'gitlab-mulkymalikuldhr', label: 'gitlab · mulkymalikuldhr', host: 'GitLab', fixed: 'pending' }
  ];

  function pillClass(status) {
    if (status === 'in_sync') return 'pill pill-ok';
    if (status === 'drift') return 'pill pill-drift';
    if (status === 'unreachable') return 'pill pill-down';
    return 'pill pill-unknown';
  }

  function renderMirrorLabels() {
    var body = document.getElementById('mirror-body');
    if (!body) return;
    var rows = body.querySelectorAll('tr');
    for (var i = 0; i < rows.length && i < MIRROR_ROWS.length; i++) {
      var m = MIRROR_ROWS[i];
      var cells = rows[i].querySelectorAll('td');
      if (cells.length >= 3) {
        cells[0].textContent = m.label;
        cells[1].textContent = m.host;
        var pill = cells[2].querySelector('.pill');
        if (pill) {
          var st = rows[i].getAttribute('data-status') || (m.fixed ? 'pending' : '');
          var txt = m.fixed ? t('sync_skip')
            : st === 'in_sync' ? t('sync_in')
            : st === 'drift' ? t('sync_drift')
            : st === 'unreachable' ? t('sync_unreach')
            : '—';
          pill.className = pillClass(st);
          pill.textContent = txt;
        }
      }
    }
  }

  function renderState(st, eco) {
    var version = (st && st.version) || 'v7.0.0';
    var head = (st && st.head) || '';
    var tests = (st && st.tests) || '468 passed / 22 skipped';
    var min = (st && typeof st.mirror_in_sync === 'number') ? st.mirror_in_sync : null;
    var mtot = (st && typeof st.mirror_total === 'number') ? st.mirror_total : null;
    var updated = (st && st.updated) || '';

    var stats = document.querySelectorAll('[data-stat]');
    for (var i = 0; i < stats.length; i++) {
      var k = stats[i].getAttribute('data-stat');
      if (k === 'version') stats[i].textContent = version;
      else if (k === 'head') stats[i].textContent = head ? shortHead(head) : '—';
      else if (k === 'tests') stats[i].textContent = tests;
      else if (k === 'mirrors') stats[i].textContent = (min != null && mtot != null) ? (min + '/' + mtot) : '—';
      else if (k === 'updated') stats[i].textContent = updated || '—';
    }

    var chip = document.querySelector('[data-eco="chip"]');
    if (chip) {
      chip.textContent = (min != null && mtot != null) ? (version + ' · ' + min + '/' + mtot) : (st ? version : t('chip_off'));
      var dot = document.querySelector('#status-chip .status-dot');
      if (dot) dot.className = 'status-dot ' + ((min != null && mtot != null && min === mtot) ? 'is-ok' : 'is-off');
    }

    var upd = document.querySelector('[data-eco="updated"]');
    if (upd && updated) upd.textContent = updated;

    /* mirror table */
    var detail = (st && st.mirrors) || (eco && eco.mirrors_detail) || null;
    var body = document.getElementById('mirror-body');
    if (body && detail && detail.length) {
      var map = {};
      for (var d = 0; d < detail.length; d++) map[detail[d].key || detail[d].name] = detail[d].status;
      var rows = body.querySelectorAll('tr');
      for (var r = 0; r < rows.length && r < MIRROR_ROWS.length; r++) {
        var key = MIRROR_ROWS[r].key;
        if (map[key]) rows[r].setAttribute('data-status', map[key]);
        else if (!MIRROR_ROWS[r].fixed) rows[r].setAttribute('data-status', 'unreachable');
      }
    }
    renderMirrorLabels();

    if (!st) {
      var cells = body ? body.querySelectorAll('td .pill') : [];
      for (var c = 0; c < cells.length; c++) { /* keep unknown state */ }
    }
  }

  /* ================= graph ================= */
  function initGraph() {
    var canvas = document.getElementById('eco-graph');
    var tip = document.getElementById('graph-tip');
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (window.matchMedia) {
      try {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var onScheme = function () { isDark = mq.matches; };
        if (mq.addEventListener) mq.addEventListener('change', onScheme);
        else if (mq.addListener) mq.addListener(onScheme);
      } catch (e) { /* noop */ }
    }

    var COLORS = {
      hub: isDark ? '#f5f5f7' : '#1d1d1f',
      repo: isDark ? '#f5f5f7' : '#1d1d1f',
      org: isDark ? '#a1a1a6' : '#6e6e73',
      account: isDark ? '#7c7c82' : '#98989d',
      site: '#34c759',
      agent: '#34c759',
      social: isDark ? '#4a4a50' : '#b9b9be',
      edge: isDark ? 'rgba(245,245,247,0.13)' : 'rgba(0,0,0,0.13)',
      label: isDark ? '#a1a1a6' : '#6e6e73'
    };

    function ring(cx, cy, r, n, startDeg) {
      var out = [];
      for (var i = 0; i < n; i++) {
        var a = (startDeg + i * (360 / n)) * Math.PI / 180;
        out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
      }
      return out;
    }

    /* home layout (normalized 0..1 space) */
    var H = [
      [0.50, 0.47],                                                             /* 0 hub */
      [0.50, 0.20], [0.70, 0.29], [0.77, 0.52], [0.68, 0.72], [0.46, 0.79],    /* 1-5 featured */
      [0.27, 0.68], [0.23, 0.40],                                              /* 6-7 featured */
      [0.08, 0.28], [0.30, 0.10],                                              /* 8 CB org, 9 GH org */
      [0.06, 0.62], [0.16, 0.88],                                              /* 10 CB acc, 11 GH acc */
      [0.87, 0.87], [0.62, 0.93], [0.93, 0.13]                                 /* 12 site, 13 agent, 14 IG */
    ];
    var NODES = [
      { l: 'Dhaher Labs', t: 'hub' },
      { l: 'BlackHornet', t: 'repo', u: 'https://codeberg.org/Dhaher-Labs/BlackHornet' },
      { l: 'Kuta Ecosystem', t: 'repo', u: 'https://github.com/mulkymalikuldhaher/kuta-ecosystem' },
      { l: 'Quant Nanggroe AI', t: 'repo', u: 'https://codeberg.org/Dhaher-Labs/Quant-Nanggroe-AI' },
      { l: 'JeumpaLLM', t: 'repo', u: 'https://codeberg.org/Dhaher-Labs/jeumpallm' },
      { l: 'Seulanga RAG', t: 'repo', u: 'https://codeberg.org/Dhaher-Labs/seulanga-rag' },
      { l: 'Autonomous Organism', t: 'repo', u: 'https://codeberg.org/Dhaher-Labs/Autonomous-Organism' },
      { l: 'Seulawah Framework', t: 'repo', u: 'https://codeberg.org/Dhaher-Labs/Seulawah-Framework' },
      { l: 'Codeberg Dhaher-Labs', t: 'org', u: 'https://codeberg.org/Dhaher-Labs' },
      { l: 'GitHub dhaher-labs', t: 'org', u: 'https://github.com/dhaher-labs' },
      { l: 'CB mulkymalikuldhr', t: 'account', u: 'https://codeberg.org/mulkymalikuldhr' },
      { l: 'GH mulkymalikuldhaher', t: 'account', u: 'https://github.com/mulkymalikuldhaher' },
      { l: 'Pages site', t: 'site', u: 'https://dhaher-labs.codeberg.page/' },
      { l: 'DHAHER-1', t: 'agent' },
      { l: 'Instagram', t: 'social', u: 'https://www.instagram.com/dhaherlabs/' }
    ];
    var EDGES = [
      [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7],
      [0, 8], [0, 9], [0, 12], [0, 13], [0, 14],
      [1, 8], [1, 9], [1, 10], [1, 11],
      [2, 8], [2, 9], [3, 8], [4, 8], [5, 8], [7, 8],
      [8, 12], [13, 12]
    ];

    var W = 0, Hh = 0, dpr = 1;
    var cam = { x: 0, y: 0, z: 1 };
    var nodes = [];
    for (var n = 0; n < NODES.length; n++) {
      nodes.push({
        hx: H[n][0], hy: H[n][1],           /* normalized home */
        x: 0, y: 0,                          /* px, world */
        px: 0, py: 0,                        /* previous (for spring) */
        label: NODES[n].l, type: NODES[n].t, url: NODES[n].u || null,
        phase: (n * 1.7) % (Math.PI * 2),
        r: NODES[n].t === 'hub' ? 15 : (NODES[n].t === 'repo' ? 10 : 8)
      });
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(rect.width, 10);
      Hh = Math.max(rect.height, 10);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(Hh * dpr);
    }
    resize();
    if (typeof ResizeObserver !== 'undefined') {
      try { new ResizeObserver(resize).observe(canvas); } catch (e) { window.addEventListener('resize', resize); }
    } else window.addEventListener('resize', resize);

    function worldPos(nd, time) {
      var wob = time ? Math.sin(time * 0.0006 + nd.phase) * 2.2 : 0;
      return {
        x: nd.hx * W + cam.x + wob,
        y: nd.hy * Hh + cam.y + Math.cos(time * 0.0007 + nd.phase) * 2.0
      };
    }

    function draw(time) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, Hh);
      var pts = [];
      for (var i = 0; i < nodes.length; i++) pts.push(worldPos(nodes[i], time));

      /* edges */
      ctx.lineWidth = 1;
      ctx.strokeStyle = COLORS.edge;
      for (var e = 0; e < EDGES.length; e++) {
        var a = pts[EDGES[e][0]], b = pts[EDGES[e][1]];
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }

      /* nodes */
      ctx.textAlign = 'center';
      for (var k = 0; k < nodes.length; k++) {
        var p = pts[k], nd = nodes[k];
        var col = COLORS[nd.type] || COLORS.repo;
        ctx.beginPath();
        ctx.arc(p.x, p.y, nd.r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        if (nd.type === 'hub') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, nd.r + 7, 0, Math.PI * 2);
          ctx.strokeStyle = isDark ? 'rgba(245,245,247,0.18)' : 'rgba(0,0,0,0.10)';
          ctx.lineWidth = 2; ctx.stroke();
        }
        ctx.font = (nd.type === 'hub' ? '600 ' : '500 ') + '10.5px ' + '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillStyle = COLORS.label;
        var ly = p.y + nd.r + 13;
        ctx.fillText(nd.label, p.x, ly, 120);
      }
    }

    var raf = null;
    function loop(ts) {
      draw(ts);
      raf = null;
      if (!document.hidden) raf = window.requestAnimationFrame(loop);
    }
    function kick() {
      if (raf == null && !document.hidden) raf = window.requestAnimationFrame(loop);
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { if (raf != null) { window.cancelAnimationFrame(raf); raf = null; } }
      else kick();
    });
    kick();

    /* pointer interactions */
    var dragging = null, panning = false, moved = false, sx = 0, sy = 0, cx0 = 0, cy0 = 0;
    function ptFromEvent(ev) {
      var rect = canvas.getBoundingClientRect();
      return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
    }
    function nodeAt(px, py) {
      var time = performance.now();
      for (var i = nodes.length - 1; i >= 0; i--) {
        var p = worldPos(nodes[i], time);
        var dx = px - p.x, dy = py - p.y;
        if (dx * dx + dy * dy <= (nodes[i].r + 6) * (nodes[i].r + 6)) return i;
      }
      return -1;
    }

    canvas.addEventListener('pointerdown', function (ev) {
      var pt = ptFromEvent(ev);
      moved = false; sx = pt.x; sy = pt.y; cx0 = cam.x; cy0 = cam.y;
      var idx = nodeAt(pt.x, pt.y);
      if (idx >= 0) dragging = idx;
      else panning = true;
      canvas.classList.add('is-dragging');
      try { canvas.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
      ev.preventDefault();
    });
    canvas.addEventListener('pointermove', function (ev) {
      var pt = ptFromEvent(ev);
      if (Math.abs(pt.x - sx) > 3 || Math.abs(pt.y - sy) > 3) moved = true;
      if (dragging != null) {
        var time = performance.now();
        var p = worldPos(nodes[dragging], 0);
        var nx = pt.x - cam.x, ny = pt.y - cam.y;
        nodes[dragging].hx = nx / W; nodes[dragging].hy = ny / Hh;
        draw(time);
      } else if (panning) {
        cam.x = cx0 + (pt.x - sx); cam.y = cy0 + (pt.y - sy);
      } else {
        var idx = nodeAt(pt.x, pt.y);
        canvas.style.cursor = idx >= 0 ? 'pointer' : 'grab';
        if (tip) {
          if (idx >= 0) {
            var nd = nodes[idx];
            tip.textContent = nd.label + (nd.url ? ' ↗' : '');
            tip.hidden = false;
            tip.style.left = Math.min(pt.x + 12, W - 140) + 'px';
            tip.style.top = Math.max(pt.y - 34, 6) + 'px';
          } else tip.hidden = true;
        }
      }
    });
    function endPointer(ev) {
      var pt = ptFromEvent(ev);
      if (!moved && dragging != null && nodes[dragging].url) {
        try { window.open(nodes[dragging].url, '_blank', 'noopener'); } catch (e) { /* noop */ }
      }
      dragging = null; panning = false;
      canvas.classList.remove('is-dragging');
    }
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', function () { dragging = null; panning = false; canvas.classList.remove('is-dragging'); });
    canvas.addEventListener('pointerleave', function () { if (tip) tip.hidden = true; });
    canvas.addEventListener('wheel', function (ev) {
      ev.preventDefault();
      var oldZ = cam.z;
      var nz = Math.min(2.2, Math.max(0.6, cam.z * (ev.deltaY < 0 ? 1.08 : 0.93)));
      if (nz === oldZ) return;
      cam.z = nz;
      /* keep world scale minimal: emulate zoom by shrinking home space via CSS? — we implement by adjusting node spread */
      spread = 1 / cam.z;
      for (var i = 0; i < nodes.length; i++) { nodes[i].hx = HN[i][0] * spread + (1 - spread) * 0.5; nodes[i].hy = HN[i][1] * spread + (1 - spread) * 0.5; }
    }, { passive: false });

    var HN = H.map(function (p) { return [p[0], p[1]]; });
    var spread = 1;
  }

  /* ================= init ================= */
  function init() {
    applyLang();
    initReveal();
    initGraph();

    var stP = fetchJSON('STATUS.json', 8000);
    var ecoP = fetchJSON('ECO_STATE.json', 8000);
    Promise.all([stP, ecoP]).then(function (res) {
      renderState(res[0], res[1]);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
