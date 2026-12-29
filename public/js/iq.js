import { $, $$, html, paint, raw } from './ui.js';
import { celebrate, goat } from './art.js';
import { play } from './sound.js';

const COATS = ['#fffaf0', '#7a4526'];
const SCARVES = ['#1f4fa3', '#e2571e'];
let count = 15;
export const setCount = (n) => { count = n; };
export const getCount = () => count;

const track = (v) => html`<div class="track">${v.pair.map((p, i) => html`<div class="lane" data-lane="${i}">
  <span class="who"><b>${p.name}</b> <em></em></span><div class="run"><div class="runner">${goat(COATS[i], SCARVES[i])}</div></div></div>`)}<div class="flag" aria-hidden="true"></div></div>`;

function moveRunners(v) {
  const moving = v.phase === 'finish' || v.phase === 'reveal';
  $$('[data-lane]').forEach((lane, i) => {
    const p = v.pair[i];
    // Chừa đoạn cuối cho màn nước rút cán đích.
    let at = (p.score / v.total) * 80;
    // Ai cũng về đích, người thua về sau.
    if (v.phase === 'finish') at = 100;
    lane.classList.toggle('late', v.phase === 'finish' && !!v.result.winner && v.result.winner !== p.id);
    lane.querySelector('.runner').style.setProperty('--at', at / 100);
    lane.classList.toggle('running', moving);
    lane.querySelector('em').textContent = `${p.score} câu đúng${p.online ? '' : ' · mất mạng'}`;
    lane.querySelector('.who').classList.toggle('answered', p.answered);
  });
}

const picture = (q) => q.svg && html`<div class="picture">${raw(q.svg)}</div>`;

function question(v, me) {
  if (v.phase === 'countdown') return html`<div class="count"><p>Vào vị trí...</p><strong data-count></strong></div>`;
  if (!v.q) return '';
  const playing = v.pair.some((p) => p.id === me.id);
  const locked = !playing || v.mine !== null || v.reveal;
  return html`<div class="q-head"><span class="chip">${v.q.catName}</span><span>Câu ${v.index + 1}/${v.total}</span><span class="clock" data-clock></span></div>
    <div class="bar"><i data-bar></i></div>
    <div class="q-body ${v.q.svg ? 'with-pic' : ''}"><h2>${v.q.q}</h2>${picture(v.q)}</div>
    <div class="options">${v.q.options.map((o, i) => {
      const who = v.reveal ? v.pair.map((p, k) => p.choice === i && html`<span class="pick p${k}">${p.name}</span>`) : '';
      const cls = v.reveal ? (i === v.reveal.correct ? 'right' : v.pair.some((p) => p.choice === i) ? 'wrong' : 'dim') : v.mine === i ? 'mine' : '';
      const body = html`<b>${'ABCD'[i]}</b><span>${o}</span>${who}`;
      return playing ? html`<button class="opt ${cls}" data-choice="${i}" ${locked ? html`disabled` : ''}>${body}</button>` : html`<div class="opt ${cls}">${body}</div>`;
    })}</div>
    <p class="why">${v.reveal ? v.reveal.why : playing && v.mine !== null ? 'Đã chốt! Chờ đối thủ...' : ''}</p>`;
}

function result(v, me) {
  if (v.phase !== 'finish') return '';
  const w = v.pair.find((p) => p.id === v.result.winner);
  return html`<section class="result"><h2>${w ? `${w.name} thắng!` : 'Hoà nhau!'}</h2>
    ${v.result.byTime && html`<p>Bằng điểm, thắng nhờ trả lời nhanh hơn.</p>`}
    <div class="cards">${v.pair.map((p, i) => html`<article class="p${i} ${w === p ? 'win' : ''}">${goat(COATS[i], SCARVES[i])}
      <h3>${p.name}</h3><p class="title">${v.result.verdicts[p.id].title}</p><p>${v.result.verdicts[p.id].line}</p>
      <p class="score"><b>${p.score}/${v.total}</b> câu đúng${p.score > 0 ? `, trung bình ${(p.ms / p.score / 1000).toFixed(1).replace('.', ',')} giây/câu` : ''}</p></article>`)}</div>
    <p class="muted">Chỉ là trò vui, không phải chỉ số IQ thật đâu nha.</p>
    <div class="row">${me.host ? html`<button class="btn" data-host="rematch" ${v.pair.every((p) => p.online) ? '' : html`disabled`}>Đấu lại</button><button class="btn ghost" data-host="newPair">Cặp mới</button>` : html`<p>Chờ chủ phòng mở trận tiếp theo.</p>`}</div></section>`;
}

function lobby(s, v, me) {
  const [a, b] = v.pair;
  const slot = (p, i) => html`<div class="slot p${i}">${goat(p ? COATS[i] : '#0002', p ? SCARVES[i] : '#0002')}<b>${p ? p.name : 'Chờ người vào...'}</b>${p?.id === me.id && html`<small>Là bạn đó!</small>`}</div>`;
  return html`${s.notice && html`<p class="notice">${s.notice}</p>`}<h1>Đấu trí 1 vs 1</h1><p>Mỗi câu 30 giây. Đúng nhiều hơn thì chạy trước, hết câu là về đích.</p>
    <div class="versus">${slot(a, 0)}<span>VS</span>${slot(b, 1)}</div>
    ${v.queue.length > 0 && html`<p class="muted">Đang xếp hàng: ${v.queue.join(', ')}</p>`}
    ${me.host ? html`<div class="counts" role="group" aria-label="Số câu hỏi">${[10, 15, 20].map((n) => html`<button data-count-pick="${n}" aria-pressed="${n === count}">${n} câu</button>`)}</div>
      <button class="btn big" data-act="iq-start" ${b ? '' : html`disabled`}>${b ? 'Bắt đầu đua' : 'Cần đủ 2 người'}</button>` : html`<p class="muted">Chờ chủ phòng bấm bắt đầu.</p>`}
    ${me.id === null && html`<div class="join-strip"><img src="/qr.svg?r=${me.code}" alt="Mã QR vào phòng ${me.code}"><p>Quét để tham gia<br><b>${me.code}</b></p></div>`}`;
}

export function renderIq(s, me, topbar) {
  const v = s.view;
  const size = me.id === null ? 'screen' : 'phone';
  if (v.phase === 'lobby') {
    paint('iq-lobby-' + size, html`<header data-r="top"></header><div class="iq-lobby" data-r="lobby"></div>`, { top: topbar, lobby: lobby(s, v, me) });
    return;
  }
  // Mỗi trận một khung mới để hai con dê quay về vạch xuất phát.
  paint('iq-race-' + size, html`<header data-r="top"></header><div class="race"><div data-r="track"></div><section class="ask" data-r="q"></section><div data-r="result"></div></div>
    <footer class="hostbar slim" data-r="abort"></footer>`, {
    top: topbar, track: track(v), q: v.phase === 'finish' ? '' : question(v, me), result: result(v, me),
    abort: me.host && v.phase !== 'finish' ? html`<button class="link" data-act="abort">Dừng trận</button>` : '',
  });
  moveRunners(v);
}

export function iqEffects(prev, v, me) {
  if (!prev || prev.phase === v.phase) return;
  if (v.phase === 'reveal') {
    const mine = v.pair.find((p) => p.id === me.id);
    if (mine) (mine.choice === v.reveal.correct ? play.good : play.bad)();
    else if (me.host) play.ding();
  }
  if (v.phase === 'finish') setTimeout(() => {
    if (me.host) play.win();
    if (me.id === null || !v.result.winner || v.result.winner === me.id) celebrate();
  }, 1500);
}

let lastSecond = null;
export function iqTick(v, now, me) {
  const left = Math.max(0, v.endsAt - now);
  const sec = Math.ceil(left / 1000);
  if (v.phase === 'countdown') {
    const el = $('[data-count]');
    if (el) el.textContent = sec > 3 ? '3' : sec || 'Chạy!';
  }
  const clock = $('[data-clock]');
  if (!clock) return;
  const asking = v.phase === 'question';
  clock.textContent = asking ? `${Math.min(sec, 30)} giây` : '';
  $('[data-bar]').style.transform = `scaleX(${asking ? Math.min(1, left / 30000) : 0})`;
  $('.bar').classList.toggle('hurry', asking && sec <= 5);
  if (asking && sec <= 5 && sec > 0 && sec !== lastSecond && (me.host || v.pair.some((p) => p.id === me.id))) play.hurry();
  lastSecond = sec;
}
