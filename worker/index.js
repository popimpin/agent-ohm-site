// Agent Ohm site worker: serves the static site (ASSETS) and the live-edit rooms (/api/room/<code>).
//
// A room is one Durable Object holding the open WebSockets of the screens in it - nothing is stored. A screen sends
// {t:'edit', id, text, colour}; the room relays it to the other screens, each paints it and answers {t:'ack', id}, and
// the room routes the ack back to the sender, who shows the measured round trip. Public endpoint, so every message is
// validated here, not trusted from the page: text is capped and only ever rendered as text, colour must be #rrggbb.
import { DurableObject } from 'cloudflare:workers';

const MAX_SCREENS = 8;
const MAX_TEXT = 40;
const MAX_MSGS_PER_SEC = 30;
const ROOM = /^\/api\/room\/([a-z0-9]{6})$/;
const HEX = /^#[0-9a-f]{6}$/i;
const REVIEW_TEXT = { headline: 60, sub: 120, cta: 24, note: 120 };
const REVIEW_HEX = ['accent'];
const REVIEW_ENUM = { font: ['serif', 'grotesk', 'mono', 'classic'], align: ['center', 'left'], theme: ['night', 'paper', 'forest'] };

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new Map();                       // ws -> {sec, n}; in memory only, a hibernated room starts fresh
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected a websocket', { status: 426 });
    }
    if (this.ctx.getWebSockets().length >= MAX_SCREENS) {
      return new Response('room is full', { status: 429 });
    }
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ id: crypto.randomUUID().slice(0, 8) });
    server.send(JSON.stringify({ t: 'hello', you: server.deserializeAttachment().id }));
    this.presence();
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) {
    const now = Math.floor(Date.now() / 1000);
    const r = this.rate.get(ws) || { sec: now, n: 0 };
    if (r.sec !== now) { r.sec = now; r.n = 0; }
    r.n += 1; this.rate.set(ws, r);
    if (r.n > MAX_MSGS_PER_SEC || typeof raw !== 'string' || raw.length > 700) return;

    let m;
    try { m = JSON.parse(raw); } catch { return; }
    const me = ws.deserializeAttachment().id;
    const id = typeof m.id === 'string' ? m.id.slice(0, 16) : '';
    if (m.t === 'edit') {
      const out = { t: 'edit', id, from: me };
      if (typeof m.text === 'string') out.text = m.text.slice(0, MAX_TEXT);
      if (typeof m.colour === 'string' && HEX.test(m.colour)) out.colour = m.colour;
      // Client review room (2026-12-03): a fixed allow-list. Free text is capped and only ever rendered as text,
      // colours must be #rrggbb, choices must be one of a known set, numbers are clamped. Anything else is dropped.
      for (const [k, cap] of Object.entries(REVIEW_TEXT)) if (typeof m[k] === 'string') out[k] = m[k].slice(0, cap);
      for (const k of REVIEW_HEX) if (typeof m[k] === 'string' && HEX.test(m[k])) out[k] = m[k];
      for (const [k, set] of Object.entries(REVIEW_ENUM)) if (typeof m[k] === 'string' && set.includes(m[k])) out[k] = m[k];
      if (Number.isFinite(m.radius)) out.radius = Math.max(0, Math.min(28, Math.round(m.radius)));
      if (Number.isFinite(m.v)) out.v = Math.max(0, Math.min(9999, Math.round(m.v)));
      if (Object.keys(out).length <= 3) return;
      this.send(JSON.stringify(out), (w) => w !== ws);
    } else if (m.t === 'approve' && Number.isFinite(m.v)) {
      const v = Math.max(0, Math.min(9999, Math.round(m.v)));
      this.send(JSON.stringify({ t: 'approve', id, from: me, v }), (w) => w !== ws);
    } else if (m.t === 'ack' && typeof m.to === 'string') {
      this.send(JSON.stringify({ t: 'ack', id, from: me }), (w) => w.deserializeAttachment().id === m.to);
    }
  }

  webSocketClose(ws) { this.rate.delete(ws); this.presence(ws); }
  webSocketError(ws) { this.rate.delete(ws); this.presence(ws); }

  presence(leaving) {
    const open = this.ctx.getWebSockets().filter((w) => w !== leaving);
    this.send(JSON.stringify({ t: 'presence', screens: open.length }), (w) => w !== leaving);
  }

  send(text, keep) {
    for (const w of this.ctx.getWebSockets()) {
      if (!keep(w)) continue;
      try { w.send(text); } catch { /* a closing socket; presence will catch up */ }
    }
  }
}

// Video seeking (2026-12-03): the static-asset binding answered every Range request with 200 + the whole file, so a
// browser could not jump to a part it had not downloaded (the "jump to the failure" button and scrubbing ahead in any
// video failed, live site included). For video only, answer Range with 206 + the requested slice.
const VIDEO = /\.(mp4|webm|mov)$/i;
const RANGE = /^bytes=(\d*)-(\d*)$/;

async function withRanges(request, res) {
  const path = new URL(request.url).pathname;
  if (!VIDEO.test(path) || res.status !== 200) return res;
  const range = request.headers.get('Range');
  if (!range) {
    const h = new Headers(res.headers); h.set('Accept-Ranges', 'bytes');
    return new Response(res.body, { status: 200, headers: h });
  }
  const m = range.trim().match(RANGE);
  const buf = await res.arrayBuffer();
  const size = buf.byteLength;
  let start, end;
  if (!m || (m[1] === '' && m[2] === '')) { start = NaN; }
  else if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }      // bytes=-N (last N)
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (!Number.isFinite(start) || start >= size || end < start) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}`, 'Accept-Ranges': 'bytes' } });
  }
  const h = new Headers(res.headers);
  h.set('Accept-Ranges', 'bytes');
  h.set('Content-Range', `bytes ${start}-${end}/${size}`);
  h.set('Content-Length', String(end - start + 1));
  h.delete('Content-Encoding');
  return new Response(buf.slice(start, end + 1), { status: 206, headers: h });
}

// Agents first (2026-12-09): an agent that lands on the home page gets the manual (/llms.txt) instead of ~100 KB of
// HTML. Only the home page runs this (run_worker_first lists "/"); every other page still points to the manual with
// the Link header and head tag. Browsers, search crawlers and link-preview bots (Slack, X, LinkedIn cards) get the
// HTML: they are NOT in AGENT_UA, and anything asking for text/html first is treated as a browser.
const AGENT_UA = /(GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai|Claude-Web|PerplexityBot|Perplexity-User|MistralAI-User|cohere-ai|DuckAssistBot|YouBot|meta-externalagent|Amazonbot|Bytespider|CCBot|python-requests|python-httpx|Python-urllib|aiohttp|axios|node-fetch|undici|Go-http-client|curl\/|Wget|libwww-perl)/i;

const GSC_FILE = '/googlef3a375cb500800a3.html';

function wantsManual(request) {
  const accept = (request.headers.get('Accept') || '').toLowerCase();
  if (/text\/markdown|text\/x-markdown/.test(accept)) return true;          // asked for markdown by name
  if (accept.includes('text/html') && !AGENT_UA.test(request.headers.get('User-Agent') || '')) return false;
  return AGENT_UA.test(request.headers.get('User-Agent') || '');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(ROOM);
    if (m) return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
    // Google Search Console ownership file (2026-12-09). Served here because the asset layer 307s "/x.html" to "/x".
    // Exactly this one filename: answering any google*.html would let anyone verify our site with their own account.
    if (url.pathname === GSC_FILE) return new Response(`google-site-verification: ${GSC_FILE.slice(1)}`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if ((url.pathname === '/' || url.pathname === '/index.html') && (request.method === 'GET' || request.method === 'HEAD')) {
      if (wantsManual(request)) {
        const md = await env.ASSETS.fetch(new Request(new URL('/llms.txt', url), { method: request.method }));
        if (md.ok) {
          const h = new Headers(md.headers);
          h.set('Content-Type', 'text/markdown; charset=utf-8');
          h.set('Vary', 'Accept, User-Agent');
          h.set('Content-Location', '/llms.txt');
          h.set('Link', '</>; rel="alternate"; type="text/html", </.well-known/agent-actions.json>; rel="describedby"; type="application/json"');
          return new Response(md.body, { status: 200, headers: h });
        }
      }
      const page = await env.ASSETS.fetch(request);
      const h = new Headers(page.headers); h.set('Vary', 'Accept, User-Agent');
      return new Response(page.body, { status: page.status, headers: h });
    }
    const res = await env.ASSETS.fetch(request);
    return withRanges(request, res);
  },
};
