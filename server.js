// ZebLog server: serves index.html, proxies ZebPay public prices, and (optionally)
// signs private ZebPay requests so the API secret never reaches the browser.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ZEB = 'https://sapi.zebpay.com/api/v2';
const KEY = process.env.ZEBPAY_API_KEY || '';
const SECRET = process.env.ZEBPAY_API_SECRET || '';
const TOKEN = process.env.APP_TOKEN || '';
// Deliberately disabled in this demonstration until real authentication is implemented.
const DEMO_PRIVATE_ENABLED = false;

// read-only endpoints only. No order placement, no withdrawals.
const PRIVATE_OK = new Set(['/account/balance', '/ex/orders', '/ex/order', '/ex/order/fills']);

let tickCache = { t: 0, body: '' };

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://localhost');

    if (u.pathname === '/api/health') {
      return send(res, 200, JSON.stringify({ ok: true, privateEnabled: DEMO_PRIVATE_ENABLED && !!(KEY && SECRET && TOKEN) }));
    }

    if (u.pathname === '/api/zeb/allTickers') {
      if (Date.now() - tickCache.t > 4000) {
        const r = await fetch(ZEB + '/market/allTickers', { signal: AbortSignal.timeout(10000) });
        const body = await r.text();
        if (!r.ok) return send(res, 502, JSON.stringify({ error: 'zebpay ' + r.status, body: body.slice(0, 300) }));
        tickCache = { t: Date.now(), body };
      }
      return send(res, 200, tickCache.body);
    }

    if (u.pathname.startsWith('/api/zeb/private/')) {
      if (!DEMO_PRIVATE_ENABLED) return send(res, 503, JSON.stringify({ error: 'Private account integration disabled in demo' }));
      if (!(KEY && SECRET && TOKEN)) return send(res, 503, JSON.stringify({ error: 'ZEBPAY_API_KEY, ZEBPAY_API_SECRET and APP_TOKEN must be set on the server' }));
      if (!safeEq(req.headers['x-app-token'] || '', TOKEN)) return send(res, 401, JSON.stringify({ error: 'bad app token' }));
      const p = u.pathname.slice('/api/zeb/private'.length);
      if (!PRIVATE_OK.has(p)) return send(res, 403, JSON.stringify({ error: 'endpoint not allowed' }));
      const params = new URLSearchParams(u.search);
      params.set('timestamp', String(Date.now()));
      const qs = params.toString();
      const sig = crypto.createHmac('sha256', SECRET).update(qs).digest('hex');
      const r = await fetch(ZEB + p + '?' + qs, {
        headers: { 'X-AUTH-APIKEY': KEY, 'X-AUTH-SIGNATURE': sig },
        signal: AbortSignal.timeout(15000),
      });
      return send(res, r.status, await r.text());
    }

    if (req.method === 'GET') {
      return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html; charset=utf-8');
    }
    send(res, 404, '{}');
  } catch (e) {
    send(res, 500, JSON.stringify({ error: String(e.message || e) }));
  }
});

server.listen(PORT, () => console.log('ZebLog running on port ' + PORT));
