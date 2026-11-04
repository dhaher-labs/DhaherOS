/* ============================================================
   Dhaher Labs — Home Labs · agent.js
   DHAHER-1 — floating chat widget (glass, kanan bawah).
   Online : POST JSON ke config.agentEndpoint (timeout 30s).
   Offline: fallback fuzzy-match ke eco_kb.json, notice "(offline KB)".
   IIFE strict — satu-satunya global: window.DHAHER (minimal).
   ============================================================ */
(function () {
  'use strict';

  var CONFIG_URL = 'config.json';
  var KB_URL = 'eco_kb.json';
  var MAX_HISTORY = 10;      /* pesan history yang dikirim per request */
  var TIMEOUT_MS = 30000;
  var REDUCED = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Persona fallback — identik dengan config.json (hanya dipakai
     bila config.json gagal dimuat tapi endpoint diketahui). */
  var FALLBACK_SYSTEM = 'Kamu DHAHER-1, asisten AI portofolio Home Labs Dhaher Labs. Jawab ringkas, ramah, teknis, tanpa hype. Fakta terverifikasi (jangan klaim di luar ini): BlackHornet v7.0.0 — platform autonomous agent colony, Rust+Python, SEMUA strategi paper-trading only (tanpa uang nyata), baseline pytest 468 passed / 22 skipped; mirror publik aktif di Codeberg (mulkymalikuldhr & org Dhaher-Labs) dan GitHub (mulkymalikuldhaher & org dhaher-labs); org: codeberg.org/Dhaher-Labs dan github.com/dhaher-labs; situs: dhaher-labs.codeberg.page; Instagram: @dhaherlabs; kuta-ecosystem = repo internal/private. Kontribusi: git clone https://codeberg.org/mulkymalikuldhr/blackhornet.git lalu buka issue atau PR. Jika ditanya di luar cakupan, katakan jujur tidak tahu. Ikuti bahasa user.';

  var GREETING = 'Halo, saya DHAHER-1 — agent yang menjaga lab ini. Tanya apa saja soal ekosistem: BlackHornet, mirror, kontribusi, atau paper-trading.';
  var FALLBACK_ANSWER = 'Saya tidak menemukan jawaban yang cocok di KB offline. Coba tanya soal BlackHornet, mirror, cara kontribusi, paper-trading, atau DHAHER-1.';

  var SUGGESTIONS = [
    'Apa itu BlackHornet?',
    'Bagaimana cara kontribusi?',
    'Mirror apa saja yang aktif?',
    'Apa itu paper-trading?'
  ];

  var SVG_CHAT = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
  var SVG_CLOSE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var SVG_SEND = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';

  var config = null;
  var kb = [];
  var busy = false;
  var opened = false;
  var greeted = false;
  var history = []; /* {role, content} — riwayat penuh, dikirim max 10 */

  var root = null, panel = null, logEl = null, form = null, input = null;
  var sendBtn = null, toggleBtn = null, closeBtn = null, chipsRow = null;
  var dotEl = null, statusEl = null, typingEl = null;

  /* ------------------------------------------------------------
     Util DOM — semua konten dinamis lewat textContent (tanpa HTML)
     ------------------------------------------------------------ */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function setStatus(ok) {
    if (!dotEl || !statusEl) return;
    dotEl.className = 'chat-dot ' + (ok ? 'is-ok' : 'is-off');
    statusEl.textContent = ok ? 'tersambung' : 'mode offline (KB lokal)';
  }

  /* Sanitasi teks LLM -> teks polos: buang artefak markdown
     (**bold**, __, `code`, bullet bintang) dan <angle-links>.
     Tanpa HTML — output tetap dirender via textContent. */
  function sanitize(text) {
    return String(text)
      .replace(/<((?:https?|git)[^>\s]+)>/g, '$1')
      .replace(/(\*\*\*|___)(.+?)\1/g, '$2')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/(\*|_)([^*_\n]+)\1/g, '$2')
      .replace(/`([^`\n]+)`/g, '$1')
      .replace(/^[ \t]*[-*][ \t]+/gm, '· ')
      .replace(/^#{1,6}[ \t]+/gm, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /* ------------------------------------------------------------
     Build widget
     ------------------------------------------------------------ */
  function build() {
    root = el('div', 'chat-root');

    toggleBtn = el('button', 'chat-toggle');
    toggleBtn.type = 'button';
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.setAttribute('aria-controls', 'dhaher-chat-panel');
    toggleBtn.setAttribute('aria-label', 'Buka chat dengan agent DHAHER-1');
    toggleBtn.innerHTML = SVG_CHAT; /* SVG statis milik sendiri — aman */

    panel = el('div', 'chat-panel glass');
    panel.id = 'dhaher-chat-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Chat DHAHER-1');
    panel.hidden = true;

    var head = el('div', 'chat-head');
    head.appendChild(el('span', 'chat-name', 'DHAHER-1'));
    dotEl = el('span', 'chat-dot is-ok');
    dotEl.setAttribute('aria-hidden', 'true');
    head.appendChild(dotEl);
    statusEl = el('span', 'chat-status', 'tersambung');
    head.appendChild(statusEl);
    closeBtn = el('button', 'chat-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Tutup chat');
    closeBtn.innerHTML = SVG_CLOSE;
    head.appendChild(closeBtn);

    logEl = el('div', 'chat-log');
    logEl.setAttribute('role', 'log');
    logEl.setAttribute('aria-live', 'polite');
    logEl.setAttribute('aria-label', 'Riwayat percakapan');

    chipsRow = el('div', 'chat-chips');
    chipsRow.setAttribute('role', 'group');
    chipsRow.setAttribute('aria-label', 'Pertanyaan pilihan');
    SUGGESTIONS.forEach(function (q) {
      var chip = el('button', 'chat-chip', q);
      chip.type = 'button';
      chip.setAttribute('data-q', q);
      chipsRow.appendChild(chip);
    });

    form = el('form', 'chat-form');
    input = el('input', 'chat-input');
    input.type = 'text';
    input.name = 'message';
    input.placeholder = 'Tanya soal ekosistem…';
    input.maxLength = 500;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Pertanyaan untuk DHAHER-1');
    sendBtn = el('button', 'chat-send');
    sendBtn.type = 'submit';
    sendBtn.setAttribute('aria-label', 'Kirim pesan');
    sendBtn.innerHTML = SVG_SEND;
    form.appendChild(input);
    form.appendChild(sendBtn);

    panel.appendChild(head);
    panel.appendChild(logEl);
    panel.appendChild(chipsRow);
    panel.appendChild(form);
    root.appendChild(panel);
    root.appendChild(toggleBtn);
    document.body.appendChild(root);
  }

  function bind() {
    toggleBtn.addEventListener('click', function () { setOpen(!opened); });
    closeBtn.addEventListener('click', function () { setOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && opened) setOpen(false);
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      ask(input.value);
    });
    Array.prototype.forEach.call(chipsRow.children, function (chip) {
      chip.addEventListener('click', function () {
        ask(chip.getAttribute('data-q'));
      });
    });
  }

  function setOpen(v) {
    opened = !!v;
    panel.hidden = !opened;
    root.classList.toggle('is-open', opened);
    toggleBtn.setAttribute('aria-expanded', String(opened));
    toggleBtn.setAttribute('aria-label', opened ? 'Tutup chat' : 'Buka chat dengan agent DHAHER-1');
    if (opened) {
      if (!greeted) {
        greeted = true;
        addMsg('agent', GREETING);
      }
      window.setTimeout(function () { input.focus(); }, REDUCED ? 0 : 160);
    } else {
      toggleBtn.focus();
    }
  }

  /* ------------------------------------------------------------
     Pesan & typing indicator
     ------------------------------------------------------------ */
  function addMsg(role, text) {
    var row = el('div', 'chat-row ' + (role === 'user' ? 'chat-row-user' : 'chat-row-agent'));
    var bubble = el('div', 'chat-bubble ' + (role === 'user' ? 'is-user' : 'is-agent'));
    bubble.textContent = text; /* textContent only — tidak pernah render HTML */
    row.appendChild(bubble);
    logEl.appendChild(row);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function showTyping() {
    typingEl = el('div', 'chat-row chat-row-agent');
    var t = el('div', 'chat-bubble is-agent chat-typing');
    t.setAttribute('aria-label', 'Agent sedang mengetik');
    for (var i = 0; i < 3; i++) t.appendChild(el('span', 'chat-dot-typing'));
    typingEl.appendChild(t);
    logEl.appendChild(typingEl);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function hideTyping() {
    if (typingEl) { typingEl.remove(); typingEl = null; }
  }

  /* ------------------------------------------------------------
     Remote call — POST {model, messages}, timeout 30s
     ------------------------------------------------------------ */
  function tryRemote(q) {
    var endpoint = config && config.agentEndpoint;
    if (!endpoint) return Promise.resolve(null);

    var msgs = [{
      role: 'system',
      content: config.agentSystem || FALLBACK_SYSTEM
    }];
    var prior = history.slice(0, history.length - 1).slice(-MAX_HISTORY);
    prior.forEach(function (m) {
      msgs.push({ role: m.role, content: m.content });
    });
    msgs.push({ role: 'user', content: q });

    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = window.setTimeout(function () {
      if (controller) controller.abort();
    }, TIMEOUT_MS);

    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      referrerPolicy: 'no-referrer', /* beberapa relay menolak Referer non-allowlist */
      body: JSON.stringify({
        model: config.agentModel || 'openai',
        messages: msgs
      }),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (!res.ok) return null;
      var ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.indexOf('json') !== -1) {
        return res.json().then(function (data) {
          if (typeof data === 'string') return data;
          if (data && data.choices && data.choices[0] &&
              data.choices[0].message &&
              typeof data.choices[0].message.content === 'string') {
            return data.choices[0].message.content;
          }
          if (data && typeof data.text === 'string') return data.text;
          if (data && typeof data.content === 'string') return data.content;
          return null;
        });
      }
      return res.text();
    }).then(function (text) {
      var out = (text || '').trim();
      return out ? out : null;
    }).catch(function () {
      return null;
    }).finally(function () {
      window.clearTimeout(timer);
    });
  }

  /* ------------------------------------------------------------
     Offline KB — fuzzy keyword overlap score
     ------------------------------------------------------------ */
  function answerOffline(q) {
    var text = String(q).toLowerCase();
    var best = null, bestScore = 0;
    kb.forEach(function (item) {
      if (!item || !item.a) return;
      var score = 0;
      var kws = Array.isArray(item.q) ? item.q : [];
      kws.forEach(function (kw) {
        var k = String(kw).toLowerCase();
        if (!k) return;
        if (text.indexOf(k) !== -1) {
          score += k.indexOf(' ') !== -1 ? 3 : 2;
        } else if (k.length > 4 && text.indexOf(k.slice(0, 4)) !== -1) {
          score += 1;
        }
      });
      if (score > bestScore) { bestScore = score; best = item; }
    });
    return (best && bestScore > 0) ? best.a : FALLBACK_ANSWER;
  }

  /* ------------------------------------------------------------
     Alur tanya-jawab
     ------------------------------------------------------------ */
  function ask(raw) {
    var q = String(raw || '').trim();
    if (!q || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.value = '';
    chipsRow.classList.add('is-hidden');

    addMsg('user', q);
    history.push({ role: 'user', content: q });
    if (history.length > 40) history = history.slice(-20);
    showTyping();

    tryRemote(q).then(function (reply) {
      var text;
      if (reply) {
        setStatus(true);
        text = sanitize(reply);
      } else {
        setStatus(false);
        text = '(offline KB) ' + answerOffline(q);
      }
      hideTyping();
      addMsg('agent', text);
      history.push({ role: 'assistant', content: text });
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    });
  }

  /* ------------------------------------------------------------
     Init — muat config.json + eco_kb.json (graceful bila gagal)
     ------------------------------------------------------------ */
  function init() {
    build();
    bind();

    window.DHAHER = { openChat: function () { setOpen(true); } };
    document.addEventListener('dhaher:open-chat', function () {
      setOpen(true);
    });

    var cfg = fetch(CONFIG_URL)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function () { return null; });
    var knowledge = fetch(KB_URL)
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .catch(function () { return []; });

    Promise.all([cfg, knowledge]).then(function (results) {
      config = results[0];
      kb = Array.isArray(results[1]) ? results[1] : [];
      setStatus(!!(config && config.agentEndpoint));
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
