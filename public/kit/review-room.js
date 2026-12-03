/* Client review room (2026-12-03). A developer and a client change the same page together, live, from any device.
   Every edit is one token, painted within a frame and measured; edits sync through /api/room/<code> (worker/index.js
   allow-lists every field). Nothing is stored anywhere: close the tab and the room is gone. */
(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var root = $('#reviewRoom'); if (!root) return;
  var site = $('#rrSite'), receipt = $('#rrReceipt'), tl = $('#rrTimeline'), roundsEl = $('#rrRounds');
  var FONTS = { serif: "'Fraunces', Georgia, serif", grotesk: "'Space Grotesk', system-ui, sans-serif", mono: "'JetBrains Mono', monospace", classic: "'Instrument Serif', Georgia, serif" };
  var THEMES = { night: ['#0F1412', '#E8EFEA', '#1A2320'], paper: ['#F6F3EC', '#1C1B18', '#FFFFFF'], forest: ['#123A2B', '#EAF5EE', '#1A4A38'] };
  var state = { headline: 'Coffee roasted the morning it ships.', sub: 'Small-batch beans from Bramble & Co., delivered within two days of roasting.', cta: 'Start a subscription',
    accent: '#C9853E', font: 'serif', align: 'left', theme: 'night', radius: 14, v: 1 };
  var LABEL = { headline: 'headline', sub: 'subline', cta: 'button label', accent: 'accent colour', font: 'font', align: 'alignment', theme: 'theme', radius: 'corner radius' };
  var ws = null, screens = 1, sent = {}, seq = 0, rounds = 0, lastEditAt = 0, room = null, isClient = false;

  function frame(cb) { requestAnimationFrame(function () { requestAnimationFrame(cb); }); }

  /* ---- paint: the whole page is driven by a handful of tokens ---- */
  function paint(keys) {
    var t = THEMES[state.theme] || THEMES.night;
    site.style.setProperty('--s-bg', t[0]); site.style.setProperty('--s-ink', t[1]); site.style.setProperty('--s-card', t[2]);
    site.style.setProperty('--s-accent', state.accent); site.style.setProperty('--s-font', FONTS[state.font] || FONTS.serif);
    site.style.setProperty('--s-radius', state.radius + 'px'); site.setAttribute('data-align', state.align);
    $('[data-bind=headline]', site).textContent = state.headline || ' ';
    $('[data-bind=sub]', site).textContent = state.sub || ' ';
    $$('[data-bind=cta]', site).forEach(function (e) { e.textContent = state.cta || ' '; });
    syncControls(keys);
  }
  function syncControls(keys) {
    (keys || Object.keys(state)).forEach(function (k) {
      var el = $('[data-field=' + k + ']', root);
      if (el && document.activeElement !== el) { if (el.type === 'range') el.value = state[k]; else if ('value' in el) el.value = state[k]; }
      $$('[data-set=' + k + ']', root).forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-val') === String(state[k])); });
    });
    $('#rrVersion').textContent = 'v' + state.v;
  }

  /* ---- the record: every change, who made it, which version ---- */
  function log(keys, who, ms) {
    var li = document.createElement('li');
    var what = keys.map(function (k) { return LABEL[k] || k; }).join(', ');
    li.innerHTML = '<span class="v"></span><span class="w"></span><span class="t"></span>';
    li.querySelector('.v').textContent = 'v' + state.v;
    li.querySelector('.w').textContent = (who === 'you' ? (isClient ? 'Client' : 'You') : (isClient ? 'Developer' : 'Client')) + ' changed the ' + what;
    li.querySelector('.t').textContent = ms != null ? ms.toFixed(1) + ' ms' : 'live';
    tl.insertBefore(li, tl.firstChild); while (tl.children.length > 7) tl.removeChild(tl.lastChild);
    var now = Date.now(); if (now - lastEditAt > 4000) { rounds++; roundsEl.textContent = rounds; } lastEditAt = now;
  }

  /* ---- local edit -> paint -> measure -> send ---- */
  var pending = {}, sendTimer = null, lastLog = { k: null, t: 0 };
  function edit(k, val) {
    if (state[k] === val) return;
    var t0 = performance.now(); state[k] = val; state.v++; paint([k]);
    frame(function () {
      var ms = performance.now() - t0;
      receipt.textContent = 'EDIT v' + state.v + ' · ' + (LABEL[k] || k).toUpperCase() + ' · ON SCREEN IN ' + ms.toFixed(1) + ' MS · NO RELOAD';
      var top = tl.firstChild, now = performance.now();
      if (lastLog.k === k && now - lastLog.t < 1500 && top) {   // still typing in the same field: update that row
        top.querySelector('.v').textContent = 'v' + state.v; top.querySelector('.t').textContent = ms.toFixed(1) + ' ms';
      } else log([k], 'you', ms);
      lastLog = { k: k, t: now };
    });
    pending[k] = val; clearTimeout(sendTimer); sendTimer = setTimeout(flush, 70);
  }
  function flush() {
    if (!ws || ws.readyState !== 1 || screens < 2) { pending = {}; return; }
    var msg = { t: 'edit', id: 'e' + (++seq), v: state.v };
    Object.keys(pending).forEach(function (k) { msg[k] = pending[k]; });
    pending = {}; sent[msg.id] = { t0: performance.now() };
    ws.send(JSON.stringify(msg));
  }

  /* ---- controls ---- */
  $$('[data-field]', root).forEach(function (el) {
    var k = el.getAttribute('data-field');
    el.addEventListener('input', function () { edit(k, el.type === 'range' ? Number(el.value) : el.value); });
  });
  $$('[data-set]', root).forEach(function (b) {
    b.addEventListener('click', function () { edit(b.getAttribute('data-set'), b.getAttribute('data-val')); });
  });
  $$('.rr-tab', root).forEach(function (t) {
    t.addEventListener('click', function () {
      $$('.rr-tab', root).forEach(function (x) { x.setAttribute('aria-selected', x === t ? 'true' : 'false'); });
      $$('.rr-panel', root).forEach(function (p) { p.hidden = p.id !== t.getAttribute('aria-controls'); });
    });
  });

  /* ---- approve a version ---- */
  function stamp(v, who) {
    var s = $('#rrStamp'); s.hidden = false;
    s.textContent = 'APPROVED v' + v + ' · ' + who + ' · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop');
  }
  $('#rrApprove').addEventListener('click', function () {
    stamp(state.v, isClient ? 'by the client' : 'by you');
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'approve', id: 'a' + (++seq), v: state.v }));
  });

  /* ---- the room ---- */
  function code() { var a = new Uint8Array(6), s = '', abc = 'abcdefghijkmnpqrstuvwxyz23456789'; crypto.getRandomValues(a); for (var i = 0; i < 6; i++) s += abc[a[i] % abc.length]; return s; }
  function presence(t) { $('#rrPresence').textContent = t; }
  function openRoom(r, asClient) {
    room = r; isClient = !!asClient;
    var link = location.origin + location.pathname + '?room=' + r + '#review';
    $('#rrShare').hidden = false; $('#rrLink').textContent = link; $('#rrLink').href = link;
    if (window.qrcode) { var q = qrcode(0, 'M'); q.addData(link); q.make(); $('#rrQr').innerHTML = q.createSvgTag(4, 0); }
    root.classList.toggle('as-client', isClient);
    $('#rrRole').textContent = isClient ? 'You are the client' : 'You are the developer';
    if (!/^https?:$/.test(location.protocol)) { presence('LIVE ROOMS RUN ON THE PUBLISHED SITE'); return; }
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/room/' + r); }
    catch (e) { presence('ROOM UNAVAILABLE HERE'); return; }
    presence('CONNECTING…');
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'presence') {
        var grew = m.screens > screens; screens = m.screens;
        presence(screens > 1 ? 'LIVE · ' + screens + ' SCREENS IN ROOM ' + r.toUpperCase() : 'WAITING FOR THE OTHER SCREEN · ROOM ' + r.toUpperCase());
        if (grew && !isClient) {   // the developer's screen hands the current page to whoever just joined
          var full = { t: 'edit', id: 'sync', v: state.v }; Object.keys(LABEL).forEach(function (k) { full[k] = state[k]; });
          ws.send(JSON.stringify(full));
        }
      } else if (m.t === 'edit') {
        var keys = Object.keys(LABEL).filter(function (k) { return k in m; });
        keys.forEach(function (k) { state[k] = m[k]; }); if (m.v) state.v = Math.max(state.v, m.v);
        paint(keys);
        frame(function () {
          ws.send(JSON.stringify({ t: 'ack', id: m.id, to: m.from }));
          if (m.id !== 'sync') { receipt.textContent = 'EDIT v' + state.v + ' FROM THE OTHER SCREEN · LIVE'; log(keys, 'them', null); }
          else receipt.textContent = 'PAGE RECEIVED FROM THE DEVELOPER · v' + state.v;
        });
      } else if (m.t === 'approve') {
        stamp(m.v, isClient ? 'by the developer' : 'by the client');
      } else if (m.t === 'ack' && sent[m.id]) {
        var ms = performance.now() - sent[m.id].t0; delete sent[m.id];
        receipt.textContent = 'EDIT v' + state.v + ' · ON THE OTHER SCREEN IN ' + ms.toFixed(0) + ' MS ROUND TRIP';
      }
    };
    ws.onclose = function () { presence('ROOM CLOSED · RELOAD TO REJOIN'); };
  }
  $('#rrInvite').addEventListener('click', function () {
    if (ws) return; var r = code(); history.replaceState(null, '', '?room=' + r + '#review'); openRoom(r, false);
  });

  paint();
  var q = new URLSearchParams(location.search).get('room');
  if (q && /^[a-z0-9]{6}$/.test(q)) { openRoom(q, true); setTimeout(function () { root.scrollIntoView({ behavior: 'smooth' }); }, 500); }
})();
