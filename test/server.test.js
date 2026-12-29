import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { startServer } from '../server/index.js';

let app;
before(async () => { app = await startServer(0); });
after(() => app.close());

const open = [];
after(() => open.forEach((c) => c.ws.terminate()));

async function client(first, server = app) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const c = { ws, log: [], state: null };
  open.push(c);
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    c.log.push(m);
    if (m.t === 'state') c.state = m;
    if (m.t === 'welcome') c.me = m;
    if (m.t === 'snapshot') c.snap = m.data;
  });
  await new Promise((r) => ws.once('open', r));
  c.send = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  c.until = async (fn, what = fn.toString()) => {
    for (let i = 0; i < 500; i++) { const v = fn(c); if (v) return v; await new Promise((r) => setTimeout(r, 10)); }
    throw new Error('timeout: ' + what);
  };
  c.error = (code) => c.until(() => c.log.some((m) => m.t === 'error' && m.code === code), code);
  c.send(first);
  return c;
}
const host = async (extra = { mode: 'screen' }, server) => {
  const h = await client({ t: 'create', ...extra }, server);
  await h.until(() => h.state);
  return h;
};
const join = async (h, name, server) => {
  const p = await client({ t: 'join', code: h.me.code, name }, server);
  await p.until(() => p.state);
  return p;
};

test('people join by code, duplicate and long names are fixed', async () => {
  const h = await host();
  assert.match(h.me.code, /^[A-Z2-9]{4}$/);
  assert.match(h.me.joinUrl, new RegExp(`/\\?r=${h.me.code}$`));
  await join(h, '  Lan  ');
  await join(h, 'Lan');
  await join(h, 'Một cái tên rất là dài luôn á');
  await h.until(() => h.state.players.length === 3);
  const names = h.state.players.map((p) => p.name);
  assert.deepEqual(names.slice(0, 2), ['Lan', 'Lan 2']);
  assert.ok([...names[2]].length <= 16);
  await (await client({ t: 'join', code: h.me.code, name: '   ' })).error('bad_name');
  await (await client({ t: 'join', code: 'ZZZZ', name: 'A' })).error('no_room');
});

test('only the host controls the room', async () => {
  const h = await host();
  const p = await join(h, 'An');
  p.send({ t: 'host', a: 'game', game: 'bingo' });
  h.send({ t: 'host', a: 'game', game: 'bingo' });
  await p.until(() => p.state.game === 'bingo');
  p.send({ t: 'host', a: 'draw' });
  p.send({ t: 'ping' });
  await p.until(() => p.log.some((m) => m.t === 'pong'));
  assert.equal(p.state.view.rolling, false);
  assert.equal(p.snap, undefined);
  assert.equal(p.state.players, undefined);
});

test('phone host plays and controls', async () => {
  const h = await host({ mode: 'phone', name: 'Chủ' });
  h.send({ t: 'host', a: 'game', game: 'bingo' });
  await h.until(() => h.state.view?.card?.length === 25);
  assert.equal(h.me.host, true);
  h.send({ t: 'host', a: 'draw' });
  await h.until(() => h.state.view.rolling);
});

test('reconnecting gives back the same card and rights', async () => {
  const h = await host();
  h.send({ t: 'host', a: 'game', game: 'bingo' });
  const p = await join(h, 'An');
  await p.until(() => p.state.view?.card);
  p.ws.terminate();
  await h.until(() => h.state.players[0].online === false);
  const again = await client({ t: 'resume', code: p.me.code, token: p.me.token });
  await again.until(() => again.state?.view?.card);
  assert.deepEqual(again.state.view.card, p.state.view.card);
  const h2 = await client({ t: 'resume', code: h.me.code, token: h.me.token });
  await h2.until(() => h2.me);
  assert.equal(h2.me.host, true);
  await (await client({ t: 'resume', code: h.me.code, token: 'nope' })).error('bad_token');
});

test('switching game keeps everyone in the room', async () => {
  const h = await host();
  h.send({ t: 'host', a: 'game', game: 'bingo' });
  const a = await join(h, 'An');
  const b = await join(h, 'Bình');
  h.send({ t: 'host', a: 'game', game: 'iq' });
  await a.until(() => a.state.game === 'iq' && a.state.view.racers.length === 2);
  h.send({ t: 'host', a: 'start', count: 10 });
  await b.until(() => b.state.view.phase === 'countdown');
});

test('bingo survives a server restart through the host snapshot', async () => {
  const one = await startServer(0);
  const h = await host({ mode: 'screen' }, one);
  h.send({ t: 'host', a: 'game', game: 'bingo' });
  const p = await join(h, 'An', one);
  h.send({ t: 'host', a: 'draw' });
  await p.until(() => p.state.view.called.length === 1);
  await h.until(() => h.snap?.bingo.called.length === 1);
  await one.close();

  const two = await startServer(0);
  try {
    await (await client({ t: 'resume', code: p.me.code, token: p.me.token }, two)).error('no_room');
    await (await client({ t: 'restore', token: 'nope', snapshot: h.snap }, two)).error('bad_snapshot');
    await (await client({ t: 'restore', token: h.me.token, snapshot: { ...h.snap, bingo: { cards: 5 } } }, two)).error('bad_snapshot');
    const h2 = await client({ t: 'restore', token: h.me.token, snapshot: h.snap }, two);
    await h2.until(() => h2.state);
    const p2 = await client({ t: 'resume', code: p.me.code, token: p.me.token }, two);
    await p2.until(() => p2.state?.view);
    assert.deepEqual(p2.state.view.card, p.state.view.card);
    assert.deepEqual(p2.state.view.called, p.state.view.called);
  } finally { await two.close(); }
});

test('garbage messages do not hurt the server', async () => {
  const c = await client('not json');
  for (const m of ['null', '[]', '5', '{"t":"host"}', '{"t":"play","a":"mark"}', '{"t":"join"}', '{"t":"join","code":{},"name":{}}', '{"t":"restore"}', '{"t":"__proto__"}', '{"t":"create","mode":"phone"}']) c.send(m);
  c.send({ t: 'ping' });
  await c.until(() => c.log.some((m) => m.t === 'pong'));
  await host();
});

test('room is full at 100 people', async () => {
  const h = await host();
  await Promise.all(Array.from({ length: 100 }, (_, i) => join(h, 'N' + i)));
  await (await client({ t: 'join', code: h.me.code, name: 'Muộn' })).error('full');
});

test('static files, QR and path traversal', async () => {
  const get = (path) => new Promise((resolve, reject) => {
    http.get({ port: app.port, host: '127.0.0.1', path }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; }).on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
  assert.equal((await get('/healthz')).status, 200);
  assert.match((await get('/qr.svg?r=ABCD')).body, /<svg/);
  assert.equal((await get('/qr.svg?r=<x>')).status, 400);
  for (const p of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/%', '/%00']) {
    const r = await get(p);
    assert.ok(r.status >= 400, p);
    assert.ok(!r.body.includes('"dependencies"'));
  }
});
