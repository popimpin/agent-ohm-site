/* Agent-Ohm contact: every link to info@agent-ohm.com opens a small form. The visitor writes the message here, then sends it
   from Gmail, Outlook or their own email app with everything filled in, or copies the address. No server: nothing typed
   here is stored or sent anywhere by this page. (2026-12-03) */
(function () {
  var TO = 'info@agent-ohm.com';
  var css = '' +
    '.oc-back{position:fixed;inset:0;background:rgba(8,10,9,.72);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px;z-index:2147483000}' +
    '.oc-back[hidden]{display:none}' +
    '.oc{background:var(--color-surface,#FAFAF7);color:var(--color-text,#141414);border-radius:16px;width:100%;max-width:520px;max-height:calc(100vh - 32px);overflow:auto;' +
      'box-shadow:0 18px 48px rgba(20,20,18,.24);padding:28px;font-family:var(--font-body,Inter,-apple-system,"Segoe UI",sans-serif)}' +
    '.oc h2{font-family:var(--font-heading,"Instrument Serif",serif);font-weight:400;font-size:34px;line-height:1.1;margin:0 0 6px}' +
    '.oc p.oc-sub{margin:0 0 18px;color:var(--color-text-dim,#4A4A46);font-size:15px;line-height:1.5}' +
    '.oc label{display:block;font-family:var(--font-data,ui-monospace,Consolas,monospace);font-size:11px;letter-spacing:.12em;color:var(--color-text-faint,#8A8984);margin:14px 0 6px}' +
    '.oc input,.oc textarea{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:11px 13px;border-radius:10px;border:1px solid var(--color-border,#E2E0D8);background:var(--color-surface-2,#fff);color:var(--color-text,#141414)}' +
    '.oc input::placeholder,.oc textarea::placeholder{color:var(--color-text-dim,#4A4A46);opacity:1}' +
    '.oc textarea{min-height:120px;resize:vertical}' +
    '.oc input:focus,.oc textarea:focus{outline:none;border-color:var(--color-primary,#2F6B4F);box-shadow:0 0 0 3px var(--color-primary-soft,rgba(47,107,79,.18))}' +
    '.oc-send{margin-top:20px;font-family:var(--font-data,ui-monospace,monospace);font-size:11px;letter-spacing:.12em;color:var(--color-text-faint,#8A8984)}' +
    '.oc-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}' +
    '.oc-btns button{font:inherit;font-size:15px;font-weight:600;padding:11px 16px;border-radius:999px;cursor:pointer;border:1px solid var(--color-border-strong,var(--color-text,#141414));background:var(--color-surface-2,#fff);color:var(--color-text,#141414)}' +
    '.oc-btns button.oc-main{background:var(--color-primary,#141414);border-color:var(--color-primary,#141414);color:var(--color-on-primary,#fff)}' +
    '.oc-btns button:hover{transform:translateY(-1px)}' +
    '.oc-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-top:20px;padding-top:16px;border-top:1px solid var(--color-border,#E2E0D8);font-size:14px;color:var(--color-text-dim,#4A4A46);flex-wrap:wrap}' +
    '.oc-foot button{font:inherit;font-size:14px;background:none;border:0;color:var(--color-primary,#2F6B4F);font-weight:600;cursor:pointer;padding:4px 0}' +
    '.oc-x{float:right;font-size:26px;line-height:1;background:none;border:0;cursor:pointer;color:var(--color-text-dim,#4A4A46);padding:0 0 0 12px}' +
    '.oc-note{color:var(--color-primary,#2F6B4F);font-weight:600}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var back = document.createElement('div'); back.className = 'oc-back'; back.hidden = true;
  back.innerHTML =
    '<div class="oc" role="dialog" aria-modal="true" aria-labelledby="ocTitle">' +
      '<button class="oc-x" type="button" aria-label="Close">&times;</button>' +
      '<h2 id="ocTitle">Talk to us</h2>' +
      '<p class="oc-sub">Tell us the job your team keeps putting off. Write it here, then send it from whichever email you use.</p>' +
      '<label for="ocName">YOUR NAME</label><input id="ocName" autocomplete="name">' +
      '<label for="ocCo">COMPANY (OPTIONAL)</label><input id="ocCo" autocomplete="organization">' +
      '<label for="ocMsg">THE JOB</label><textarea id="ocMsg" placeholder="What takes your team the most time, and what tools does it touch?"></textarea>' +
      '<div class="oc-send">SEND IT WITH</div>' +
      '<div class="oc-btns">' +
        '<button class="oc-main" type="button" data-via="gmail">Gmail</button>' +
        '<button type="button" data-via="outlook">Outlook</button>' +
        '<button type="button" data-via="app">My email app</button>' +
      '</div>' +
      '<div class="oc-foot"><span>Or write to <b>' + TO + '</b></span><button type="button" class="oc-copy">Copy address</button></div>' +
    '</div>';
  document.body.appendChild(back);
  var $ = function (s) { return back.querySelector(s); };
  var subject = 'The job we keep putting off', lastFocus = null;

  function open(subj) {
    subject = subj || 'Hello from agent-ohm.com';
    lastFocus = document.activeElement; back.hidden = false; document.body.style.overflow = 'hidden';
    setTimeout(function () { $('#ocName').focus(); }, 30);
  }
  function close() { back.hidden = true; document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  function body() {
    var n = $('#ocName').value.trim(), c = $('#ocCo').value.trim(), m = $('#ocMsg').value.trim();
    return (m || '') + '\n\n' + (n ? n : '') + (c ? (n ? ', ' : '') + c : '');
  }
  function send(via) {
    var s = encodeURIComponent(subject), b = encodeURIComponent(body().trim()), t = encodeURIComponent(TO), url;
    if (via === 'gmail') url = 'https://mail.google.com/mail/?view=cm&fs=1&to=' + t + '&su=' + s + '&body=' + b;
    else if (via === 'outlook') url = 'https://outlook.live.com/mail/0/deeplink/compose?to=' + t + '&subject=' + s + '&body=' + b;
    else { location.href = 'mailto:' + TO + '?subject=' + s + '&body=' + b; return; }
    window.open(url, '_blank', 'noopener');
  }
  back.addEventListener('click', function (e) {
    if (e.target === back || e.target.closest('.oc-x')) return close();
    var b = e.target.closest('[data-via]'); if (b) return send(b.getAttribute('data-via'));
    if (e.target.closest('.oc-copy')) {
      var btn = e.target.closest('.oc-copy');
      var done = function () { btn.textContent = 'Copied'; btn.classList.add('oc-note'); setTimeout(function () { btn.textContent = 'Copy address'; btn.classList.remove('oc-note'); }, 1800); };
      if (navigator.clipboard) navigator.clipboard.writeText(TO).then(done, function () { window.prompt('Copy this address:', TO); });
      else window.prompt('Copy this address:', TO);
    }
  });
  document.addEventListener('keydown', function (e) { if (!back.hidden && e.key === 'Escape') close(); });
  // Hook for other scripts (2026-12-03): the home hero's prompt box opens the form with the visitor's text already in it.
  window.ohmContact = { open: function (subj, text) { open(subj); if (text) $('#ocMsg').value = text; } };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="mailto:' + TO + '"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    var q = (a.getAttribute('href').split('?')[1] || ''), m = q.match(/(?:^|&)subject=([^&]*)/);
    open(m ? decodeURIComponent(m[1]) : '');
  });
})();
