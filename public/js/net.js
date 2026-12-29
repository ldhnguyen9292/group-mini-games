// Kết nối tới máy chủ, tự nối lại, và khôi phục phòng khi máy chủ khởi động lại.
const DAY = 86_400_000;
const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } };
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* như trên */ } };

export const session = {
  get: (code) => load('mg:s:' + code),
  set: (code, s) => { save('mg:s:' + code, { ...s, at: Date.now() }); save('mg:last', { code, at: Date.now() }); },
  clear: (code) => { drop('mg:s:' + code); drop('mg:snap:' + code); if (load('mg:last')?.code === code) drop('mg:last'); },
  last: () => { const l = load('mg:last'); return l && Date.now() - l.at < 2 * 3_600_000 && session.get(l.code) ? l.code : null; },
  name: () => load('mg:name') ?? '',
  setName: (n) => save('mg:name', n),
};
try {
  for (const k of Object.keys(localStorage)) {
    if (k.startsWith('mg:s:') && Date.now() - (load(k)?.at ?? 0) > DAY) session.clear(k.slice(5));
  }
} catch { /* chế độ riêng tư */ }

export function connect({ onMessage, onStatus }) {
  let ws = null;
  let active = null; // { code, token, host }
  let queued = null;
  let tries = 0;
  let heard = 0;
  let lostSince = 0;
  let timer = 0;

  const raw = (m) => ws?.readyState === 1 && ws.send(JSON.stringify(m));
  const resume = () => raw({ t: 'resume', code: active.code, token: active.token });

  function open() {
    clearTimeout(timer);
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    const mine = ws;
    heard = Date.now();
    ws.onopen = () => {
      tries = 0;
      if (active) resume();
      else { onStatus('ok'); if (queued) { raw(queued); queued = null; } }
    };
    ws.onmessage = (e) => { if (mine === ws) { heard = Date.now(); receive(JSON.parse(e.data)); } };
    ws.onclose = () => {
      if (mine !== ws) return;
      onStatus('offline');
      timer = setTimeout(open, Math.min(8000, 500 * 2 ** tries++));
    };
  }

  function receive(m) {
    if (m.t === 'pong') return;
    if (m.t === 'welcome') {
      active = { code: m.code, token: m.token, host: m.host };
      lostSince = 0;
      session.set(m.code, { token: m.token, host: m.host });
      onStatus('ok');
    }
    if (m.t === 'snapshot') return save('mg:snap:' + active.code, m.data);
    if (m.t === 'error' && active && m.code === 'no_room') {
      const snapshot = active.host && load('mg:snap:' + active.code);
      if (snapshot) return raw({ t: 'restore', token: active.token, snapshot });
      // Người chơi chờ chủ phòng khôi phục phòng.
      lostSince ||= Date.now();
      if (Date.now() - lostSince < 90_000) {
        onStatus('waiting');
        setTimeout(() => active && resume(), 3000);
        return;
      }
    }
    if (m.t === 'error' && active) { session.clear(active.code); active = null; onStatus('ok'); return onMessage({ t: 'gone' }); }
    onMessage(m);
  }

  setInterval(() => {
    if (ws?.readyState !== 1) return;
    if (Date.now() - heard > 45_000) ws.close();
    else raw({ t: 'ping' });
  }, 20_000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (ws?.readyState === 3) open();
    else raw({ t: 'ping' });
  });

  return {
    open,
    enter(m) { if (ws?.readyState === 1) raw(m); else queued = m; },
    resumeAs(code, s) { active = { code, ...s }; if (ws?.readyState === 1) resume(); },
    send: raw,
  };
}
