/* ============================================================
   Dhaher Labs — Home Labs · agent.js
   DHAHER-1 — floating chat widget (Apple-style, bottom right).
   AGENTIC: the model can request tools mid-conversation by
   replying "USE_TOOL <name> <arg>" — the client executes the
   tool (live lab state / web fetch / KB search), feeds the
   result back, and lets the model answer. Max 3 tool rounds.
   Robustness: every call has AbortController + timeout; two
   model attempts; offline KB fallback; typing never hangs.
   IIFE strict — globals: window.DHAHER only.
   ============================================================ */
(function () {
  'use strict';

  var CONFIG_URL = 'config.json';
  var KB_URL = 'eco_kb.json';
  var STATE_URLS = ['STATUS.json', 'ECO_STATE.json'];
  var MAX_HISTORY = 12;
  var MAX_TOOL_ROUNDS = 3;
  var TIMEOUT_MS = 30000;
  var TIMEOUT2_MS = 25000;
  var FETCH_TIMEOUT_MS = 12000;
  var MAX_FETCH_CHARS = 3500;
  /* pollinations free tier answers 200 with this text when the IP is
     rate-limited (1 reply / 45 s) — must NOT be shown to the user */
  var RATE_LIMIT_RE = /free limit reached|rate limit|reply every \d+ seconds|wait \d+ seconds/i;

  var LANG = 'en';
  try { LANG = localStorage.getItem('dh_lang') || 'en'; } catch (e) { LANG = 'en'; }

  var STR = {
    en: {
      greeting: "Hi, I'm DHAHER-1 — the agent that keeps this lab running. Ask me anything about the ecosystem, or hand me a https link and I'll fetch it for you.",
      suggestions: ['What is BlackHornet?', 'Which mirrors are active?', 'How do I contribute?', 'What is this lab?'],
      offline: 'The online model is busy or unreachable right now, so this is my offline knowledge base:',
      no_kb: "I couldn't find that in my offline knowledge, and the online model is unreachable. Try asking about the repos, mirrors, contribution, or paste a https:// link.",
      online_ok: 'connected',
      online_off: 'offline · local KB',
      placeholder: 'Ask about the ecosystem, or paste a link…',
      open_label: 'Open chat with DHAHER-1',
      close_label: 'Close chat',
      log_label: 'Conversation history',
      input_label: 'Question for DHAHER-1',
      send_label: 'Send message',
      chips_label: 'Suggested questions',
      tool_fail: ' (tool failed — answering from what I know)',
      tool_raw: 'The model got busy mid-answer, so here is the raw result I fetched:',
      err_prefix: 'Something went wrong reaching the model.'
    },
    id: {
      greeting: 'Halo, saya DHAHER-1 — agent yang menjaga lab ini. Tanya apa saja soal ekosistem, atau tempel tautan https dan saya akan ambilkan isinya.',
      suggestions: ['Apa itu BlackHornet?', 'Mirror mana yang aktif?', 'Bagaimana cara kontribusi?', 'Apa lab ini?'],
      offline: 'Model online sedang sibuk atau tak terjangkau, jadi ini dari basis pengetahuan offline saya:',
      no_kb: 'Saya tidak menemukannya di basis pengetahuan offline, dan model online tak terjangkau. Coba tanya soal repo, mirror, kontribusi, atau tempel tautan https://.',
      online_ok: 'tersambung',
      online_off: 'offline · KB lokal',
      placeholder: 'Tanya soal ekosistem, atau tempel tautan…',
      open_label: 'Buka chat dengan DHAHER-1',
      close_label: 'Tutup chat',
      log_label: 'Riwayat percakapan',
      input_label: 'Pertanyaan untuk DHAHER-1',
      send_label: 'Kirim pesan',
      chips_label: 'Pertanyaan pilihan',
      tool_fail: ' (tool gagal — menjawab dari yang saya tahu)',
      tool_raw: 'Model tadi sibuk di tengah jawaban, jadi ini hasil mentah yang saya ambil:',
      err_prefix: 'Terjadi kesalahan saat menghubungi model.'
    }
  };
  function S(key) { return (STR[LANG] && STR[LANG][key]) != null ? STR[LANG][key] : STR.en[key]; }

  var FALLBACK_SYSTEM_EN = 'You are DHAHER-1, the assistant of the Dhaher Labs home-labs portfolio site. Answer briefly, friendly, technically, without hype. Stick to verified facts; if outside scope, say honestly that you do not know. Reply in the user\u2019s language. Plain text only — no markdown, no backticks, no asterisk bullets.';

  var SVG_CHAT = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>';
  var SVG_CLOSE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  var SVG_SEND = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';

  var config = null;
  var kb = [];
  var busy = false, opened = false, greeted = false;
  var history = [];
  var root = null, panel = null, logEl = null, form = null, input = null;
  var sendBtn = null, toggleBtn = null, closeBtn = null, chipsRow = null;
  var dotEl = null, statusEl = null, typingEl = null;

  /* ---------------- helpers ---------------- */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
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

  function setStatus(ok) {
    if (!dotEl || !statusEl) return;
    dotEl.className = 'chat-dot ' + (ok ? 'is-ok' : 'is-off');
    statusEl.textContent = ok ? S('online_ok') : S('online_off');
  }

  /* ---------------- tools ---------------- */
  function toolState() {
    return Promise.all([
      fetchJSON(STATE_URLS[0], 6000),
      fetchJSON(STATE_URLS[1], 6000)
    ]).then(function (res) {
      var out = {};
      if (res[0]) out.status = res[0];
      if (res[1]) out.eco = res[1];
      if (!res[0] && !res[1]) return 'state files unavailable right now';
      return JSON.stringify(out).slice(0, 3000);
    });
  }

  function toolWebFetch(arg) {
    var url = String(arg || '').trim();
    if (!/^https:\/\/[^\s]+$/i.test(url)) return Promise.resolve('refused: only full https:// URLs are allowed');
    /* chained strategies — first success wins, honest failure otherwise */
    var STRATS = [
      { name: 'jina', url: function () { return 'https://r.jina.ai/' + url; }, pick: function (t) { return t; } },
      { name: 'codetabs', url: function () { return 'https://api.codetabs.com/v1/proxy/?quest=' + encodeURIComponent(url); }, pick: function (t) { return t; } },
      { name: 'allorigins', url: function () { return 'https://api.allorigins.win/get?url=' + encodeURIComponent(url); }, pick: function (t) { try { var j = JSON.parse(t); return (j && j.contents) ? String(j.contents) : t; } catch (e) { return t; } } }
    ];
    function attempt(i) {
      if (i >= STRATS.length) {
        return Promise.resolve('fetch failed: all fetch routes were blocked, timed out, or the page requires authentication. Tell the user honestly and answer from what you know.');
      }
      var st = STRATS[i];
      return new Promise(function (resolve) {
        var done = false;
        var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        var timer = window.setTimeout(function () {
          if (done) return; done = true;
          if (ctl) try { ctl.abort(); } catch (e) { /* noop */ }
          resolve(null);
        }, FETCH_TIMEOUT_MS);
        fetch(st.url(), { signal: ctl ? ctl.signal : undefined })
          .then(function (r) {
            if (!r.ok) throw new Error('http ' + r.status);
            return r.text();
          })
          .then(function (txt) {
            if (done) return; done = true; window.clearTimeout(timer);
            var body = String(st.pick(txt)).replace(/\s+\n/g, '\n').trim();
            if (body.length > MAX_FETCH_CHARS) body = body.slice(0, MAX_FETCH_CHARS) + '\n…[truncated]';
            resolve(body || null);
          })
          .catch(function () {
            if (done) return; done = true; window.clearTimeout(timer);
            resolve(null);
          });
      }).then(function (body) {
        return body ? body : attempt(i + 1);
      });
    }
    return attempt(0);
  }

  function kbSearch(q) {
    var a = answerOffline(q);
    return Promise.resolve(a);
  }

  function runTool(name, arg) {
    if (name === 'state') return toolState();
    if (name === 'web_fetch') return toolWebFetch(arg);
    if (name === 'search_kb') return kbSearch(arg);
    return Promise.resolve('unknown tool: ' + name);
  }

  /* ---------------- offline KB ---------------- */
  /* token-based matching: boundary-safe phrase hits + distinct-word coverage,
     stopwords stripped — far fewer false positives than raw substring search */
  var STOPW = { the: 1, a: 1, an: 1, is: 1, are: 1, was: 1, of: 1, to: 1, in: 1, on: 1, it: 1, its: 1, what: 1, which: 1, who: 1, how: 1, does: 1, do: 1, did: 1, i: 1, you: 1, your: 1, me: 1, my: 1, we: 1, this: 1, that: 1, these: 1, those: 1, and: 1, or: 1, for: 1, with: 1, about: 1, tell: 1, can: 1, could: 1, please: 1, apa: 1, apakah: 1, itu: 1, yang: 1, dan: 1, siapa: 1, ada: 1, di: 1, ke: 1, dari: 1, dengan: 1, untuk: 1, saya: 1, kamu: 1, bagaimana: 1, kenapa: 1, mengapa: 1, saja: 1 };
  function qTokens(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9\- ]+/g, ' ').split(/\s+/).filter(function (w) { return w && w.length > 1 && !STOPW[w]; });
  }
  function kwHit(text, k) {
    if (text.indexOf(k) === -1) return 0;
    if (k.indexOf(' ') !== -1) return /^[a-z0-9]/.test(k) ? (new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(text) ? 4 : 0) : 4;
    if (/^[a-z0-9\-]+$/.test(k)) return (new RegExp('\\b' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(text) ? 2 : 0);
    return 1; /* non-alphanumeric keyword: containment counts, low weight */
  }
  function answerOffline(q) {
    var text = String(q).toLowerCase();
    var qtoks = qTokens(q);
    var best = null, bestScore = 0;
    kb.forEach(function (item) {
      if (!item) return;
      var ans = (LANG === 'id' ? (item.id || item.en || item.a) : (item.en || item.a || item.id));
      if (!ans) return;
      var kws = Array.isArray(item.q) ? item.q : [];
      if (!kws.length) return;
      var score = 0;
      kws.forEach(function (kw) {
        var k = String(kw).toLowerCase();
        if (k) score += kwHit(text, k);
      });
      /* distinct query words covered by this entry's keywords */
      if (qtoks.length) {
        var covered = {};
        kws.forEach(function (kw) {
          qTokens(kw).forEach(function (kt) {
            for (var i = 0; i < qtoks.length; i++) {
              if (qtoks[i] === kt || (kt.length > 4 && qtoks[i].indexOf(kt) === 0)) covered[i] = 1;
            }
          });
        });
        var cover = 0; for (var c in covered) cover++;
        score += cover;
      }
      if (score > bestScore) { bestScore = score; best = item; }
    });
    if (!(best && bestScore >= 2)) return null;
    var ans2 = (LANG === 'id' ? (best.id || best.en || best.a) : (best.en || best.a || best.id));
    return ans2 || null;
  }

  /* ---------------- remote model ---------------- */
  function callModelOnce(model, messages, timeoutMs) {
    var endpoint = (config && config.agentEndpoint) || 'https://text.pollinations.ai/';
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = window.setTimeout(function () {
      if (controller) try { controller.abort(); } catch (e) { /* noop */ }
    }, timeoutMs || TIMEOUT_MS);
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      referrerPolicy: 'no-referrer',
      body: JSON.stringify({ model: model, messages: messages }),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (!res.ok) return null;
      var ct = (res.headers.get('content-type') || '').toLowerCase();
      if (ct.indexOf('json') !== -1) {
        return res.json().then(function (data) {
          if (typeof data === 'string') return data;
          if (data && data.choices && data.choices[0] && data.choices[0].message &&
              typeof data.choices[0].message.content === 'string') return data.choices[0].message.content;
          if (data && typeof data.text === 'string') return data.text;
          if (data && typeof data.content === 'string') return data.content;
          return null;
        });
      }
      return res.text();
    }).then(function (text) {
      var out = (text || '').trim();
      if (!out) return null;
      /* free-tier rate limit arrives as HTTP 200 + placeholder text */
      if (RATE_LIMIT_RE.test(out) && out.length < 400) return 'RATE_LIMITED';
      return out;
    }).catch(function () { return null; })
      .finally(function () { window.clearTimeout(timer); });
  }

  function callModel() {
    var m1 = (config && config.agentModel) || 'openai';
    return callModelOnce(m1, buildMessages(), TIMEOUT_MS).then(function (r1) {
      if (r1 === 'RATE_LIMITED') return 'RATE_LIMITED'; /* other model shares the same IP limit */
      if (r1) return r1;
      var m2 = m1 === 'openai' ? 'openai-fast' : 'openai';
      return callModelOnce(m2, buildMessages(), TIMEOUT2_MS);
    });
  }

  function buildMessages() {
    var sys = (config && config.agentSystem) || FALLBACK_SYSTEM_EN;
    var msgs = [{ role: 'system', content: sys }];
    var prior = history.slice(-MAX_HISTORY);
    for (var i = 0; i < prior.length; i++) {
      msgs.push({ role: prior[i].role === 'agent' ? 'assistant' : prior[i].role, content: prior[i].content });
    }
    return msgs;
  }

  var TOOL_RE = /^\s*(?:USE_TOOL|TOOL_CALL?)\s+([a-zA-Z_]+)(?:\s+([\s\S]+))?\s*$/;
  var lastToolResult = null;

  /* ---------------- agentic loop ---------------- */
  function agentLoop(round) {
    return callModel().then(function (reply) {
      if (round > 0 && (!reply || reply === 'RATE_LIMITED') && lastToolResult) {
        /* model unavailable mid-loop — present the tool output honestly
           instead of dropping the whole exchange to the generic KB */
        var raw = String(lastToolResult);
        return S('tool_raw') + '\n\n' + sanitize(raw.slice(0, 1200));
      }
      if (!reply || reply === 'RATE_LIMITED') return reply; /* handled by ask() */
      var m = TOOL_RE.exec(reply);
      if (m && round < MAX_TOOL_ROUNDS) {
        var name = m[1].toLowerCase();
        var arg = (m[2] || '').trim();
        return runTool(name, arg).then(function (result) {
          lastToolResult = result;
          history.push({ role: 'assistant', content: reply });
          history.push({ role: 'user', content: 'TOOL_RESULT ' + name + ': ' + result });
          return agentLoop(round + 1);
        });
      }
      return sanitize(reply);
    });
  }

  /* ---------------- widget ---------------- */
  function build() {
    root = el('div', 'chat-root');

    toggleBtn = el('button', 'chat-toggle');
    toggleBtn.type = 'button';
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.setAttribute('aria-controls', 'dhaher-chat-panel');
    toggleBtn.setAttribute('aria-label', S('open_label'));
    toggleBtn.innerHTML = SVG_CHAT;

    panel = el('div', 'chat-panel');
    panel.id = 'dhaher-chat-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'DHAHER-1');
    panel.hidden = true;

    var head = el('div', 'chat-head');
    head.appendChild(el('span', 'chat-name', 'DHAHER-1'));
    dotEl = el('span', 'chat-dot is-ok');
    dotEl.setAttribute('aria-hidden', 'true');
    head.appendChild(dotEl);
    statusEl = el('span', 'chat-status', S('online_ok'));
    head.appendChild(statusEl);
    closeBtn = el('button', 'chat-close');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', S('close_label'));
    closeBtn.innerHTML = SVG_CLOSE;
    head.appendChild(closeBtn);

    logEl = el('div', 'chat-log');
    logEl.setAttribute('role', 'log');
    logEl.setAttribute('aria-live', 'polite');
    logEl.setAttribute('aria-label', S('log_label'));

    chipsRow = el('div', 'chat-chips');
    chipsRow.setAttribute('role', 'group');
    chipsRow.setAttribute('aria-label', S('chips_label'));
    S('suggestions').forEach(function (q) {
      var chip = el('button', 'chat-chip', q);
      chip.type = 'button';
      chip.setAttribute('data-q', q);
      chipsRow.appendChild(chip);
    });

    form = el('form', 'chat-form');
    input = el('input', 'chat-input');
    input.type = 'text';
    input.name = 'message';
    input.placeholder = S('placeholder');
    input.maxLength = 600;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', S('input_label'));
    sendBtn = el('button', 'chat-send');
    sendBtn.type = 'submit';
    sendBtn.setAttribute('aria-label', S('send_label'));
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
      chip.addEventListener('click', function () { ask(chip.getAttribute('data-q')); });
    });
    document.addEventListener('dha:lang', function (ev) {
      LANG = (ev && ev.detail && ev.detail.lang) || LANG;
      input.placeholder = S('placeholder');
      toggleBtn.setAttribute('aria-label', opened ? S('close_label') : S('open_label'));
      closeBtn.setAttribute('aria-label', S('close_label'));
      setStatus(statusIsOk);
      /* refresh chips */
      while (chipsRow.firstChild) chipsRow.removeChild(chipsRow.firstChild);
      S('suggestions').forEach(function (q) {
        var chip = el('button', 'chat-chip', q);
        chip.type = 'button';
        chip.setAttribute('data-q', q);
        chipsRow.appendChild(chip);
      });
    });
  }

  function setOpen(v) {
    opened = !!v;
    panel.hidden = !opened;
    root.classList.toggle('is-open', opened);
    toggleBtn.setAttribute('aria-expanded', String(opened));
    toggleBtn.setAttribute('aria-label', opened ? S('close_label') : S('open_label'));
    if (opened) {
      if (!greeted) { greeted = true; addMsg('agent', S('greeting')); }
      window.setTimeout(function () { input.focus(); }, 160);
    }
  }

  var statusIsOk = true;
  function addMsg(role, text) {
    var row = el('div', 'chat-row ' + (role === 'user' ? 'chat-row-user' : 'chat-row-agent'));
    var bubble = el('div', 'chat-bubble ' + (role === 'user' ? 'is-user' : 'is-agent'));
    bubble.textContent = text;
    row.appendChild(bubble);
    logEl.appendChild(row);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function showTyping() {
    typingEl = el('div', 'chat-row chat-row-agent');
    var b = el('div', 'chat-bubble is-agent chat-typing');
    b.setAttribute('aria-label', 'typing');
    for (var i = 0; i < 3; i++) b.appendChild(el('span', 'chat-dot-typing'));
    typingEl.appendChild(b);
    logEl.appendChild(typingEl);
    logEl.scrollTop = logEl.scrollHeight;
  }
  function hideTyping() {
    if (typingEl) { typingEl.remove(); typingEl = null; }
  }

  /* ---------------- ask ---------------- */
  function ask(raw) {
    var q = String(raw || '').trim();
    if (!q || busy) return;
    busy = true;
    sendBtn.disabled = true;
    input.value = '';
    chipsRow.classList.add('is-hidden');

    addMsg('user', q);
    history.push({ role: 'user', content: q });
    if (history.length > 40) history = history.slice(-24);
    showTyping();

    agentLoop(0).then(function (text) {
      hideTyping();
      var out;
      if (text && text !== 'RATE_LIMITED') {
        statusIsOk = true; setStatus(true);
        out = text;
      } else {
        statusIsOk = false; setStatus(false);
        var kbA = answerOffline(q);
        out = kbA ? (S('offline') + '\n\n' + kbA) : S('no_kb');
      }
      addMsg('agent', out);
      history.push({ role: 'assistant', content: out });
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    });
  }

  /* ---------------- init ---------------- */
  function init() {
    build();
    bind();
    window.DHAHER = { openChat: function () { setOpen(true); } };
    document.addEventListener('dhaher:open-chat', function () { setOpen(true); });

    Promise.all([
      fetchJSON(CONFIG_URL, 8000),
      fetchJSON(KB_URL, 8000)
    ]).then(function (res) {
      config = res[0];
      kb = Array.isArray(res[1]) ? res[1] : [];
      statusIsOk = !!(config && config.agentEndpoint);
      setStatus(statusIsOk);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
