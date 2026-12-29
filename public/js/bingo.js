import { $, html, paint } from './ui.js';
import { celebrate, goat } from './art.js';
import { play, say } from './sound.js';

const LETTERS = ['B', 'I', 'N', 'G', 'O'];
const letter = (n) => LETTERS[Math.floor((n - 1) / 15)];
let roll = 0;

const board = (v) => html`<div class="board" role="img" aria-label="Các số đã sổ: ${v.called.join(', ') || 'chưa có'}">
  ${LETTERS.map((l, i) => html`<b>${l}</b>${Array.from({ length: 15 }, (_, j) => {
    const n = i * 15 + j + 1;
    return html`<i class="${v.called.includes(n) ? 'on' : ''} ${v.last === n ? 'last' : ''}">${n}</i>`;
  })}`)}</div>`;

const recent = (v) => v.called.length > 1 && html`<span class="muted">Vừa rồi</span>${v.called.slice(-6, -1).reverse().map((n) => html`<span class="chip">${letter(n)} ${n}</span>`)}`;

function hostButtons(v) {
  if (v.phase === 'bingo') return html`${!v.done && html`<button class="btn" data-host="continue">Sổ tiếp</button>`}<button class="btn ghost" data-act="new-round">Ván mới</button>`;
  if (v.done) return html`<button class="btn big" data-host="newRound">Ván mới</button>`;
  const none = v.players === 0;
  return html`<button class="btn big" data-host="draw" ${v.rolling || none ? html`disabled` : ''}>${none ? 'Chờ người vào' : v.rolling ? 'Đang quay...' : 'Sổ số'}</button>
    ${v.phase === 'playing' && html`<button class="btn ghost" data-act="new-round">Ván mới</button>`}`;
}

const near = (v) => (v.near && v.phase !== 'bingo'
  ? html`<p class="near"><b>${v.near}</b> người đang chờ đúng 1 số!</p>`
  : html`<p class="muted">${v.phase === 'ready' ? `${v.players} vé đã phát. Đủ một hàng ngang hoặc một cột dọc là BINGO.` : `Đã sổ ${v.called.length}/75 số`}</p>`);

const winnerList = (v) => v.winners.length > 0 && html`<div class="winners"><span class="muted">Đã BINGO</span>${v.winners.map((w) => html`<span class="chip gold">${w.name}</span>`)}</div>`;

const miniCard = (w, called) => html`<div class="mini">${w.card.map((n, i) => html`<i class="${w.line.includes(i) ? 'hit' : called.includes(n) ? 'on' : ''}">${n}</i>`)}</div>`;

const bingoPanel = (v, host) => v.phase === 'bingo' && html`<section class="bingo-pop">
  <h2>BINGO!</h2><p class="names">${v.fresh.map((w) => w.name).join(', ')}</p>
  <div class="minis">${v.fresh.slice(0, 4).map((w) => html`<figure>${miniCard(w, v.called)}<figcaption>${w.name}</figcaption></figure>`)}</div>
  ${v.fresh.length > 4 && html`<p>và ${v.fresh.length - 4} người nữa</p>`}
  <div class="row">${host ? hostButtons(v) : html`<p>Chờ chủ phòng sổ tiếp hoặc mở ván mới.</p>`}</div></section>`;

function card(v) {
  if (!v.card) return html`<div class="wait">${goat('#fff4dc', '#2f9e68')}<h2>Ván này đã bắt đầu</h2><p>Bạn sẽ có vé ở ván sau. Ngồi cổ vũ nhé!</p></div>`;
  return html`<div class="ticket ${v.won ? 'won' : ''}"><div class="head">${LETTERS.map((l) => html`<b>${l}</b>`)}</div>
    <div class="cells">${v.card.map((n, i) => html`<button data-mark="${n}" class="${v.marks.includes(n) ? 'on' : ''} ${v.line?.includes(i) ? 'hit' : ''}" aria-pressed="${v.marks.includes(n)}">${n}</button>`)}</div></div>`;
}

function hint(v) {
  if (!v.card) return '';
  if (v.won) return html`<p class="near">Bạn đã BINGO!</p>`;
  const forgot = v.card.filter((n) => v.called.includes(n) && !v.marks.includes(n)).length;
  return forgot
    ? html`<p class="near">Còn <b>${forgot}</b> số đã sổ mà bạn chưa chạm.</p>`
    : html`<p class="muted">Số nào đã sổ mà vé bạn có thì chạm vào để đánh dấu.</p>`;
}

export function renderBingo(s, me, topbar) {
  const v = s.view;
  if (me.id === null) {
    paint('bingo-screen', html`<header data-r="top"></header><div class="stage">
      <section class="draw"><h1>Chúc Mừng Năm Mới<small>2027 · Đinh Mùi</small></h1>
        <div class="ball" aria-live="polite"><small></small><span></span></div><div class="recent" data-r="recent"></div>
        <div class="row" data-r="buttons"></div></section>
      <section class="info"><div data-r="board"></div><div data-r="near"></div><div data-r="winners"></div>
        <div class="join-strip" data-r="join"></div></section></div><div data-r="pop"></div>`, {
      top: topbar, board: board(v), near: near(v), recent: recent(v), winners: winnerList(v),
      buttons: v.phase === 'bingo' ? '' : hostButtons(v), pop: bingoPanel(v, true),
      join: html`<img src="/qr.svg?r=${me.code}" alt="Mã QR vào phòng ${me.code}"><p>Quét để vào chơi<br><b>${me.code}</b></p>${goat('#fff4dc', '#2f9e68')}`,
    });
  } else {
    paint('bingo-phone', html`<header data-r="top"></header><div class="phone">
      <div class="call"><div class="ball" aria-live="polite"><small></small><span></span></div><div><div class="recent" data-r="recent"></div><div data-r="near"></div></div></div>
      <div data-r="pop"></div><div data-r="card"></div><div data-r="hint"></div><div data-r="winners"></div>
      <details><summary>Xem bảng số đã sổ</summary><div data-r="board"></div></details>
      </div><footer class="hostbar" data-r="buttons"></footer>`, {
      top: topbar, recent: recent(v), near: near(v), pop: bingoPanel(v, me.host), card: card(v), hint: hint(v), winners: winnerList(v), board: board(v),
      buttons: me.host && v.phase !== 'bingo' ? hostButtons(v) : '',
    });
  }
  if (!v.rolling) showBall(v.last);
}

function showBall(n) {
  $('.ball span').textContent = n ?? '?';
  $('.ball small').textContent = n ? letter(n) : '';
}

export function stopRoll() { clearInterval(roll); roll = 0; }

export function bingoEffects(prev, v, me) {
  if (v.rolling && !roll) {
    $('.ball').classList.add('rolling');
    roll = setInterval(() => {
      if (!$('.ball')) return stopRoll();
      $('.ball').setAttribute('aria-live', 'off');
      showBall(1 + Math.floor(Math.random() * 75));
      if (me.host) play.tick();
    }, 90);
  }
  if (!v.rolling) {
    stopRoll();
    $('.ball').classList.remove('rolling');
    $('.ball').setAttribute('aria-live', 'polite');
  }
  if (!prev || prev.round !== v.round || v.called.length <= prev.called.length) return;
  showBall(v.last);
  $('.ball').animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
  if (me.host) { play.ding(); say(`Số ${v.last}`); }
  if (v.card?.includes(v.last)) navigator.vibrate?.(60);
  if (v.phase === 'bingo') {
    const mine = v.fresh.some((w) => w.id === me.id);
    if (me.id === null || mine) celebrate();
    if (mine) navigator.vibrate?.([200, 80, 200, 80, 400]);
    if (me.host) setTimeout(() => { play.win(); say(`Bing gô! Chúc mừng ${v.fresh.map((w) => w.name).join(', ')}`); }, 900);
  }
}

export function tapNumber(btn, v, send) {
  const n = Number(btn.dataset.mark);
  if (v.marks.includes(n)) return;
  if (v.called.includes(n)) { send({ t: 'play', a: 'mark', n }); navigator.vibrate?.(20); return; }
  btn.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 160, iterations: 2 });
}
