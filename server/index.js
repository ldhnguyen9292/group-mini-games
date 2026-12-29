import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import { CODE_RE, IDLE_MS, Room, newCode } from './room.js';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2',
};
const MAX_ROOMS = 500;

export function lanAddress() {
  const nets = Object.entries(networkInterfaces()).sort(([a], [b]) => Number(b.startsWith('en')) - Number(a.startsWith('en')));
  for (const [, list] of nets) for (const n of list) if (n.family === 'IPv4' && !n.internal) return n.address;
  return null;
}

// Địa chỉ để điện thoại mở. Mở bằng localhost thì thay bằng IP trong mạng wifi.
function baseUrl(req) {
  const proto = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim() === 'https' ? 'https' : 'http';
  let host = String(req.headers.host ?? '');
  if (!/^[\w.:[\]-]+$/.test(host)) host = 'localhost';
  host = host.replace(/^(localhost|127\.0\.0\.1|\[::1\])(?=:|$)/, (h) => lanAddress() ?? h);
  return `${proto}://${host}`;
}

async function handle(req, res) {
  const reply = (status, type, body) => {
    res.writeHead(status, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(body);
  };
  try {
    const url = new URL(req.url, 'http://x');
    const path = decodeURIComponent(url.pathname);
    if (path === '/healthz') return reply(200, 'text/plain', 'ok');
    if (path === '/qr.svg') {
      const code = url.searchParams.get('r') ?? '';
      if (!CODE_RE.test(code)) return reply(400, 'text/plain', 'bad code');
      const svg = await QRCode.toString(`${baseUrl(req)}/?r=${code}`, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
      return reply(200, TYPES['.svg'], svg);
    }
    const file = normalize(join(PUBLIC, path === '/' ? 'index.html' : path));
    if (!file.startsWith(PUBLIC + sep) || file.includes('\0')) return reply(404, 'text/plain', 'not found');
    return reply(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch (e) {
    return reply(e instanceof URIError ? 400 : 404, 'text/plain', 'not found');
  }
}

export async function startServer(port) {
  const rooms = new Map();
  const server = http.createServer(handle);
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 256 * 1024 });

  const handlers = {
    ping: (conn) => conn.send({ t: 'pong' }),
    create(conn, m) {
      if (rooms.size >= MAX_ROOMS) return 'busy';
      let code;
      do code = newCode(); while (rooms.has(code));
      const room = new Room(code, m.mode === 'phone' ? 'phone' : 'screen');
      let person = null;
      if (room.mode === 'phone') {
        person = room.addPerson(m.name, room.hostToken);
        if (typeof person === 'string') return person;
      }
      rooms.set(code, room);
      room.attach(conn, person);
    },
    join(conn, m) {
      const room = rooms.get(String(m.code).toUpperCase());
      if (!room) return 'no_room';
      const person = room.addPerson(m.name);
      if (typeof person === 'string') return person;
      room.attach(conn, person);
    },
    resume(conn, m) {
      const room = rooms.get(m.code);
      if (!room) return 'no_room';
      const person = room.findByToken(m.token);
      if (!person && m.token !== room.hostToken) return 'bad_token';
      room.attach(conn, person ?? null);
    },
    restore(conn, m) {
      const s = m.snapshot;
      if (!s || typeof m.token !== 'string' || m.token !== s.hostToken) return 'bad_snapshot';
      if (!rooms.has(s.code)) {
        if (rooms.size >= MAX_ROOMS) return 'busy';
        try { rooms.set(s.code, Room.fromSnapshot(s)); } catch { return 'bad_snapshot'; }
      }
      return handlers.resume(conn, { code: s.code, token: m.token });
    },
    host(conn, m) { if (conn.room?.isHost(conn)) conn.room.hostAction(m); },
    play(conn, m) { if (conn.room && conn.id) conn.room.playerAction(conn.id, m); },
  };
  const entering = new Set(['create', 'join', 'resume', 'restore']);

  wss.on('connection', (ws, req) => {
    const conn = {
      room: null, id: null, token: null, base: baseUrl(req),
      send: (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); },
    };
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    ws.on('close', () => conn.room?.detach(conn));
    ws.on('message', (raw) => {
      ws.alive = true;
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object' || !Object.hasOwn(handlers, m.t)) return;
      if (entering.has(m.t) && conn.room) return;
      try {
        const code = handlers[m.t](conn, m);
        if (code) conn.send({ t: 'error', code });
        if (m.t !== 'ping') conn.room?.touch();
      } catch (e) {
        console.error('message failed', m.t, e);
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) { ws.terminate(); continue; }
      ws.alive = false;
      ws.ping();
    }
    for (const [code, room] of rooms) {
      if (Date.now() - room.lastActive > IDLE_MS) { room.expire(); rooms.delete(code); }
    }
  }, 30_000);

  await new Promise((resolve, reject) => server.once('error', reject).listen(port, resolve));
  return {
    port: server.address().port,
    close() {
      clearInterval(heartbeat);
      for (const room of rooms.values()) room.close();
      for (const ws of wss.clients) ws.terminate();
      wss.close();
      return new Promise((r) => { server.close(r); server.closeAllConnections(); });
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const app = await startServer(Number(process.env.PORT) || 3000);
  console.log(`Mở trên máy này:   http://localhost:${app.port}`);
  const lan = lanAddress();
  if (lan) console.log(`Điện thoại cùng wifi: http://${lan}:${app.port}`);
  process.on('SIGTERM', () => app.close().then(() => process.exit(0)));
}
