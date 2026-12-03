// سرور بازی «شهر من» — Node.js + کتابخانه ws
// اجرا:  npm i ws   سپس   node server.js
// خود بازی (public/index.html) رو هم سرو می‌کنه. پشت nginx/Caddy با TLS بذار تا wss:// بشه.
const { WebSocketServer } = require('ws');
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 8080, MAXP = 50, SERVERS = 100;
const PUB = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const httpServer = http.createServer((req, res) => {
  let f = decodeURIComponent((req.url || '/').split('?')[0]);
  if (f === '/') f = '/index.html';
  const full = path.join(PUB, path.normalize(f));
  if (!full.startsWith(PUB)) { res.writeHead(403); return res.end(); }
  fs.readFile(full, (e, data) => {
    if (e) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(full)] || 'application/octet-stream' });
    res.end(data);
  });
});
const wss = new WebSocketServer({ server: httpServer, maxPayload: 2048 });
httpServer.listen(PORT);
const clients = new Set();
let nextId = 0;
const keyOf = (c) => (c.room ? 'p' + c.room : c.srv ? 's' + c.srv : '');
const countKey = (k) => { let n = 0; for (const x of clients) if (keyOf(x) === k) n++; return n; };
wss.on('connection', (ws) => {
  const c = { id: ++nextId, ws, srv: 0, room: '', d: null, last: 0, cd: '' };
  const cdOf = (o) => String(o.cd || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  clients.add(c);
  ws.on('message', (raw) => {
    let o; try { o = JSON.parse(raw); } catch { return; }
    const now = Date.now();
    if (o.t === 'srv') {                       // سرور عمومی ۱ تا ۱۰۰
      const n = Math.floor(+o.n);
      if (n >= 1 && n <= SERVERS && (keyOf(c) === 's' + n || countKey('s' + n) < MAXP)) { c.srv = n; c.room = ''; }
      if (o.cd) c.cd = cdOf(o);
    } else if (o.t === 'room') {               // اتاق خصوصی با کد دعوت
      const code = String(o.c || '').toUpperCase();
      if (/^[A-Z0-9]{4,8}$/.test(code) && (keyOf(c) === 'p' + code || countKey('p' + code) < MAXP)) { c.room = code; c.srv = 0; }
      if (o.cd) c.cd = cdOf(o);
    } else if (o.t === 'find') {              // پیدا کردن دوست با کد دعوت: الان تو کدوم اتاق/سروره؟
      const cd = cdOf(o); let k = '';
      if (cd) for (const x of clients) if (x.cd === cd && keyOf(x)) { k = keyOf(x); break; }
      ws.send(JSON.stringify({ t: 'f', cd, k }));
    } else if (o.t === 'pos' && keyOf(c) && o.d && typeof o.d === 'object' && now - c.last > 50) {
      c.last = now;
      const d = o.d, ok = (v) => typeof v === 'number' && isFinite(v);
      if (ok(d.x) && ok(d.z)) {
        c.d = {
          x: d.x, z: d.z, a: ok(d.a) ? d.a : 0, y: ok(d.y) ? d.y : 0,
          n: String(d.n || 'بازیکن').slice(0, 16),
          ap: Array.isArray(d.ap) ? d.ap.slice(0, 8).map((v) => v | 0) : [],
          c: Number.isInteger(d.c) ? d.c : -1, mv: d.mv ? 1 : 0,
          m: d.m && d.m.id ? { id: +d.m.id || 0, t: String(d.m.t || '').slice(0, 120) } : null,
        };
      }
    }
  });
  ws.on('close', () => clients.delete(c));
  ws.on('error', () => clients.delete(c));
});
setInterval(() => {
  const counts = new Array(SERVERS).fill(0), by = {};
  for (const c of clients) { const k = keyOf(c); if (!k) continue; if (c.srv) counts[c.srv - 1]++; (by[k] = by[k] || []).push(c); }
  for (const c of clients) {
    if (c.ws.readyState !== 1) continue;
    const k = keyOf(c), p = [];
    if (k) for (const o of by[k]) if (o !== c && o.d) p.push({ peer: 'p' + o.id, isMe: false, presence: Object.assign({ srv: o.srv }, o.d) });
    c.ws.send(JSON.stringify({ t: 's', c: counts, p }));
  }
}, 100);
console.log('سرور روی پورت', PORT, 'اجرا شد');
