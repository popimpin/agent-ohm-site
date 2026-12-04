/* Agent-Ohm "Forest Night" kit behaviour (2026-12-03). No dependencies. Everything degrades: no JS = readable page,
   reduced motion = no animation, phone = the particle statement becomes plain text. */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---- mobile menu ---- */
  var header = $('.fn-header'), menu = $('.fn-menu');
  if (header && menu) {
    menu.addEventListener('click', function () {
      var open = header.classList.toggle('open');
      menu.setAttribute('aria-expanded', open ? 'true' : 'false');
      menu.textContent = open ? 'Close' : 'Menu';
    });
  }

  /* ---- entrances: one stagger per section ---- */
  var reveals = $$('.reveal');
  $$('[data-stagger]').forEach(function (group) {
    $$('.reveal', group).forEach(function (el, i) { el.style.setProperty('--i', i); });
  });
  if (reduce || !('IntersectionObserver' in window)) {
    reveals.forEach(function (el) { el.classList.add('in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ---- receipts ticker: duplicate the track once so the loop is seamless ---- */
  $$('.ticker-track').forEach(function (t) { t.innerHTML += t.innerHTML; });

  /* ---- hero waves: a travelling pulse on each line (skipped under reduced motion) ---- */
  if (!reduce) {
    Array.prototype.forEach.call(document.querySelectorAll('.hero-art path'), function (path, i) {
      var p = path.cloneNode(false);
      p.setAttribute('class', 'pulse'); p.setAttribute('pathLength', '1000');
      p.style.animationDuration = (5.5 + (i * 1.7) % 4).toFixed(1) + 's';
      p.style.animationDelay = (-((i * 2.3) % 7)).toFixed(1) + 's';
      path.parentNode.appendChild(p);
    });
  }

  /* ---- hero prompt: types real example jobs; submitting opens the contact form with the visitor's text ---- */
  $$('.prompt').forEach(function (prompt) {
    var ta = $('textarea', prompt), go = $('.go', prompt);
    var examples = (prompt.getAttribute('data-examples') || '').split('|').filter(Boolean);
    var typing = !reduce && examples.length, ex = 0, ch = 0, del = false, timer = null, touched = false;
    function tick() {
      if (touched) return;
      var s = examples[ex];
      if (!del) { ch++; ta.setAttribute('placeholder', s.slice(0, ch)); if (ch >= s.length) { del = true; timer = setTimeout(tick, 2200); return; } }
      else { ch -= 2; ta.setAttribute('placeholder', s.slice(0, Math.max(ch, 0))); if (ch <= 0) { del = false; ex = (ex + 1) % examples.length; } }
      timer = setTimeout(tick, del ? 18 : 42);
    }
    if (typing) tick(); else if (examples.length) ta.setAttribute('placeholder', examples[0]);
    ta.addEventListener('focus', function () { touched = true; clearTimeout(timer); ta.setAttribute('placeholder', 'Describe the job your team keeps putting off'); });
    function send() {
      var text = ta.value.trim();
      if (window.ohmContact) window.ohmContact.open('The job we keep putting off', text);
      else location.href = 'mailto:info@agent-ohm.com?subject=The%20job%20we%20keep%20putting%20off&body=' + encodeURIComponent(text);
    }
    go.addEventListener('click', send);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    $$('.chip', prompt).forEach(function (c) {
      c.addEventListener('click', function () { touched = true; clearTimeout(timer); ta.value = c.getAttribute('data-fill') || c.textContent; ta.focus(); });
    });
  });

  /* ---- method stage: three live scenes, auto-advance every 7 s, click or arrow keys to choose ---- */
  $$('.methods').forEach(function (box) {
    var tabs = $$('.method-tab', box), scenes = $$('.scene', box), i = 0, t = null;
    function show(n, user) {
      i = (n + tabs.length) % tabs.length;
      tabs.forEach(function (b, k) { b.setAttribute('aria-selected', k === i ? 'true' : 'false'); b.tabIndex = k === i ? 0 : -1;
        var bar = $('.bar', b); if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; } });
      scenes.forEach(function (s, k) { s.classList.remove('on'); if (k === i) { void s.offsetWidth; s.classList.add('on'); } });
      clearTimeout(t); if (!reduce && !user) t = setTimeout(function () { show(i + 1); }, 7000);
      if (user && !reduce) t = setTimeout(function () { show(i + 1); }, 14000);
    }
    tabs.forEach(function (b, k) {
      b.addEventListener('click', function () { show(k, true); });
      b.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); show(i + 1, true); tabs[i].focus(); }
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1, true); tabs[i].focus(); } });
    });
    if ('IntersectionObserver' in window) {
      var started = false;
      new IntersectionObserver(function (e) { if (e[0].isIntersecting && !started) { started = true; show(0); } }, { threshold: 0.3 }).observe(box);
    } else show(0);
  });

  /* ---- signature: particle statement (scroll-driven, ~2,000 particles form each sentence) ---- */
  var st = $('.statement');
  if (st && !reduce) {
    var canvas = $('canvas', st), ctx = canvas && canvas.getContext('2d');
    var lines = $$('.statement-fallback [data-line]', st).map(function (el) { return el.getAttribute('data-line').split('/'); });
    var subs = $$('.statement-fallback [data-sub]', st).map(function (el) { return el.getAttribute('data-sub'); });
    var dots = $$('.statement .steps span', st), sub = $('.statement .sub', st);
    if (ctx && lines.length && window.innerWidth > 820) {
      var W = 0, H = 0, DPR = Math.min(window.devicePixelRatio || 1, 2), parts = [], targets = [], cur = -1, mouse = { x: -9999, y: -9999 };
      var COUNT = 3600;
      function sample(words) {
        var off = document.createElement('canvas'); off.width = W; off.height = H;
        var o = off.getContext('2d'); o.fillStyle = '#fff'; o.textAlign = 'center'; o.textBaseline = 'middle';
        var size = Math.min(W / 9.5, H / 4.2);
        o.font = '500 ' + size + 'px Fraunces, Georgia, serif';
        words.forEach(function (w, i) { o.fillText(w.trim(), W / 2, H / 2 + (i - (words.length - 1) / 2) * size * 1.08 - H * 0.04); });
        var data = o.getImageData(0, 0, W, H).data, pts = [], step = Math.max(2, Math.round(size / 46));
        for (var y = 0; y < H; y += step) for (var x = 0; x < W; x += step) if (data[(y * W + x) * 4 + 3] > 128) pts.push([x, y]);
        for (var i = pts.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = pts[i]; pts[i] = pts[j]; pts[j] = t; }
        return pts;
      }
      function resize() {
        var r = canvas.getBoundingClientRect(); W = Math.round(r.width); H = Math.round(r.height);
        canvas.width = W * DPR; canvas.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        var raw = lines.map(sample);
        COUNT = Math.min(7000, Math.max.apply(null, raw.map(function (a) { return a.length; })) || 2000);
        targets = raw.map(function (pts) { var out = []; for (var k = 0; k < COUNT; k++) out.push(pts.length ? pts[k % pts.length] : [W / 2, H / 2]); return out; });
        while (parts.length < COUNT) parts.push({ x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, a: Math.random() });
        parts.length = COUNT;
        if (!parts.length) for (var i = 0; i < COUNT; i++) parts.push({ x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, a: Math.random() });
      }
      function setStep(i) {
        if (i === cur) return; cur = i;
        dots.forEach(function (d, k) { d.classList.toggle('on', k === i); });
        if (sub && subs[i]) sub.textContent = subs[i];
        parts.forEach(function (p) { p.vx += (Math.random() - .5) * 6; p.vy += (Math.random() - .5) * 6; });
      }
      function onScroll() {
        var r = st.getBoundingClientRect(), total = r.height - window.innerHeight;
        var prog = Math.min(1, Math.max(0, -r.top / Math.max(1, total)));
        setStep(Math.min(lines.length - 1, Math.floor(prog * lines.length)));
      }
      var visible = false;
      new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) loop(); }).observe(canvas);
      function loop() {
        if (!visible) return;
        ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = 'lighter';
        var tg = targets[cur] || [];
        for (var i = 0; i < parts.length; i++) {
          var p = parts[i], t = tg[i] || [W / 2, H / 2];
          var dx = t[0] - p.x, dy = t[1] - p.y;
          p.vx = (p.vx + dx * 0.012) * 0.86; p.vy = (p.vy + dy * 0.012) * 0.86;
          var mx = p.x - mouse.x, my = p.y - mouse.y, d2 = mx * mx + my * my;
          if (d2 < 9000) { var f = (9000 - d2) / 9000 * 2.4; p.vx += mx / Math.sqrt(d2 + 1) * f; p.vy += my / Math.sqrt(d2 + 1) * f; }
          p.x += p.vx; p.y += p.vy;
          var glow = 0.7 + 0.3 * Math.sin((p.a += 0.02));
          ctx.fillStyle = i % 9 === 0 ? 'rgba(232,239,234,' + (0.55 * glow).toFixed(3) + ')' : 'rgba(111,207,151,' + glow.toFixed(3) + ')';
          ctx.fillRect(p.x, p.y, 2.2, 2.2);
        }
        requestAnimationFrame(loop);
      }
      canvas.addEventListener('mousemove', function (e) { var r = canvas.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
      canvas.addEventListener('mouseleave', function () { mouse.x = mouse.y = -9999; });
      (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () {
        resize(); setStep(0); onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(resize, 200); });
      });
    }
  }
})();
