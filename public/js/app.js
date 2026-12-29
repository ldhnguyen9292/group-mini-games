import { ask, closeDialog, html, openDialog, paint } from './ui.js';
import { connect, session } from './net.js';
import { decor, goat } from './art.js';
import { muted, toggleMute } from './sound.js';
import { bingoEffects, renderBingo, stopRoll, tapNumber } from './bingo.js';
import { getCount, iqEffects, iqTick, renderIq, setCount } from './iq.js';

const ERRORS = {
  no_room: 'Không tìm thấy phòng này. Kiểm tra lại mã 4 ký tự nhé.',
  bad_name: 'Bạn chưa nhập tên.',
  full: 'Phòng đã đủ 100 người.',
  busy: 'Máy chủ đang quá tải, thử lại sau ít phút nhé.',
};
let me = null;
let state = null;
let offset = 0;
let joinCode = (new URLSearchParams(location.search).get('r') ?? '').toUpperCase().slice(0, 4);
let error = '';

document.getElementById('decor').innerHTML = decor;
const offline = document.getElementById('offline');

const net = connect({
  onStatus(s) {
    offline.hidden = s === 'ok';
    offline.innerHTML = s === 'waiting'
      ? html`Phòng đang tạm nghỉ, chờ chủ phòng mở lại trang. Vé của bạn vẫn còn. <button class="link" data-act="leave">Về trang chủ</button>`
      : 'Mất kết nối, đang nối lại...';
  },
  onMessage(m) {
    if (m.t === 'welcome') {
      me = m;
      history.replaceState(null, '', '/?r=' + m.code);
      keepAwake();
    } else if (m.t === 'state') {
      const prev = state;
      state = m;
      offset = m.now - Date.now();
      render();
      effects(prev);
    } else if (m.t === 'error') {
      error = ERRORS[m.code] ?? 'Có lỗi, thử lại nhé.';
      if (m.code === 'no_room') joinCode = '';
      render();
    } else if (m.t === 'gone') {
      me = state = null;
      joinCode = '';
      error = 'Phòng cũ đã đóng. Bạn mở phòng mới hoặc vào phòng khác nhé.';
      history.replaceState(null, '', '/');
      render();
    }
  },
});

function home() {
  const last = session.last();
  paint('home', html`<div class="home"><div class="hero">${goat('#fff4dc', '#2f9e68')}<h1>Hội Mini Game<small>Chúc Mừng Năm Mới 2027</small></h1></div>
    <div data-r="error"></div><div data-r="last"></div>
    <div class="ways">
      <form class="panel" data-form="code"><h2>Vào phòng</h2><p>Quét QR của chủ phòng, hoặc nhập mã 4 ký tự.</p>
        <input name="code" aria-label="Mã phòng" placeholder="VD: K7MD" maxlength="4" autocomplete="off" autocapitalize="characters" required><button class="btn">Vào phòng</button></form>
      <section class="panel"><h2>Mở phòng: có màn hình lớn</h2><p>Mở trang này trên laptop hoặc TV. Mọi người quét QR và chơi bằng điện thoại.</p>
        <button class="btn" data-act="create-screen">Mở phòng</button></section>
      <form class="panel" data-form="phone"><h2>Mở phòng: chỉ có điện thoại</h2><p>Điện thoại này vừa điều khiển vừa chơi.</p>
        <input name="name" aria-label="Tên của bạn" placeholder="Tên của bạn" maxlength="16" value="${session.name()}" required><button class="btn">Mở phòng</button></form>
    </div></div>`, {
    error: error && html`<p class="error" role="alert">${error}</p>`,
    last: last && html`<button class="btn ghost" data-act="back" data-code="${last}">Quay lại phòng ${last}</button>`,
  });
}

function joinForm() {
  paint('join-' + joinCode, html`<div class="home"><div class="hero">${goat('#fff4dc', '#2f9e68')}<h1>Vào phòng ${joinCode}</h1></div><div data-r="error"></div>
    <form class="panel" data-form="join"><label for="name">Tên của bạn</label><input id="name" name="name" placeholder="VD: Bé Na" maxlength="16" value="${session.name()}" required>
    <button class="btn big">Vào chơi</button></form><button class="link" data-act="home">Về trang chủ</button></div>`, {
    error: error && html`<p class="error" role="alert">${error}</p>`,
  });
}

function topbar() {
  const inGame = state.game !== 'lobby';
  return html`<span class="room"><i>Phòng </i><b>${me.code}</b></span>${state.name && html`<span class="myname">${state.name}</span>`}<span class="muted people-count">${state.count} người</span><span class="grow"></span>
    <button class="link" data-act="invite">Mời thêm</button>
    ${me.host && html`<button class="link" data-act="mute">${muted ? 'Bật tiếng' : 'Tắt tiếng'}</button>`}
    ${me.host && inGame && html`<button class="link" data-act="switch">Đổi game</button>`}`;
}

function lobby() {
  const names = html`${(state.players ?? []).map((p) => html`<span class="chip ${p.online ? '' : 'off'}">${p.name}</span>`)}`;
  const invite = html`<img src="/qr.svg?r=${me.code}" alt="Mã QR vào phòng ${me.code}"><p>Quét QR để vào phòng</p><strong class="code">${me.code}</strong><p class="muted url">${me.joinUrl.replace(/^https?:\/\//, '')}</p>`;
  if (!me.host) {
    paint('lobby-guest', html`<header data-r="top"></header><div class="wait">${goat('#fff4dc', '#2f9e68')}<h1>Vào phòng rồi!</h1><p>Chờ chủ phòng chọn game. Cứ để trang này mở nhé.</p></div>`, { top: topbar() });
    return;
  }
  paint('lobby-host', html`<header data-r="top"></header><div class="lobby"><section class="invite" data-r="invite"></section><section>
      <h1>Chơi gì trước?</h1><div class="games">
        <button class="game g-bingo" data-game="bingo"><b>Bingo Tết</b><span>Cả nhóm cùng chơi. Đủ một hàng ngang hoặc cột dọc là thắng.</span></button>
        <button class="game g-iq" data-game="iq"><b>Đua trí</b><span>2 đến 10 người cùng trả lời, đàn dê chạy đua về đích.</span></button></div>
      <h2 data-r="count"></h2><div class="people" data-r="people"></div></section></div>`, {
    top: topbar(), invite, people: names, count: state.count ? `${state.count} người trong phòng` : 'Chưa có ai vào phòng',
  });
}

function render() {
  document.body.className = state?.game === 'iq' && me ? 'iq' : 'tet';
  if (state?.game !== 'bingo') stopRoll();
  if (!me || !state) return joinCode ? joinForm() : home();
  if (state.game === 'bingo') return renderBingo(state, me, topbar());
  if (state.game === 'iq') return renderIq(state, me, topbar());
  lobby();
}

function effects(prev) {
  const before = prev?.game === state.game ? prev.view : null;
  if (state.game === 'bingo') bingoEffects(before, state.view, me);
  if (state.game === 'iq') iqEffects(before, state.view, me);
}

setInterval(() => { if (state?.game === 'iq') iqTick(state.view, Date.now() + offset, me); }, 100);

const host = (a, extra) => net.send({ t: 'host', a, ...extra });
const actions = {
  'create-screen': () => net.enter({ t: 'create', mode: 'screen' }),
  back: (b) => net.resumeAs(b.dataset.code, session.get(b.dataset.code)),
  home: () => { joinCode = ''; error = ''; history.replaceState(null, '', '/'); render(); },
  leave() { net.leave(); me = state = null; actions.home(); },
  mute: () => { toggleMute(); render(); },
  invite: () => openDialog(html`<div class="invite"><img src="/qr.svg?r=${me.code}" alt="Mã QR vào phòng ${me.code}"><p>Quét QR để vào phòng</p><strong class="code">${me.code}</strong>
    <button class="btn" data-act="close">Đóng</button></div>`),
  close: closeDialog,
  async switch() {
    const v = state.view;
    const busy = state.game === 'iq' && !['lobby', 'finish'].includes(v.phase);
    if (!busy || await ask('Đổi game?', 'Trận đang đấu sẽ bị huỷ.', 'Đổi game')) host('game', { game: 'lobby' });
  },
  async 'new-round'() {
    const early = state.view.phase === 'playing';
    if (!early || await ask('Mở ván mới?', 'Ván này sẽ kết thúc, mọi người nhận vé mới.', 'Mở ván mới')) host('newRound');
  },
  async abort() { if (await ask('Dừng trận này?', 'Điểm của trận sẽ không được tính.', 'Dừng trận')) host('abort'); },
  'iq-start': () => host('start', { count: getCount() }),
};

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.act) actions[d.act](b);
  else if (d.host) host(d.host);
  else if (d.game) host('game', { game: d.game });
  else if (d.mark) tapNumber(b, state.view, net.send);
  else if (d.size) host('size', { size: Number(d.size) });
  else if (d.countPick) { setCount(Number(d.countPick)); render(); }
  else if (d.choice) net.send({ t: 'play', a: 'answer', index: state.view.index, choice: Number(d.choice) });
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  error = '';
  const kind = e.target.dataset.form;
  if (kind === 'code') { joinCode = String(f.get('code')).trim().toUpperCase(); return enterRoom(); }
  const name = String(f.get('name')).trim();
  session.setName(name);
  net.enter(kind === 'phone' ? { t: 'create', mode: 'phone', name } : { t: 'join', code: joinCode, name });
});

function enterRoom() {
  const s = session.get(joinCode);
  if (s) net.resumeAs(joinCode, s);
  render();
}

// Giữ điện thoại sáng khi đang chơi (chỉ chạy trên https).
let lock = null;
async function keepAwake() {
  try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* không hỗ trợ */ }
}
document.addEventListener('visibilitychange', () => { if (me && document.visibilityState === 'visible') keepAwake(); });

enterRoom();
net.open();
