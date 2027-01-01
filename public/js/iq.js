import { $, $$, html, paint, raw } from './ui.js';
import { celebrate, goat } from './art.js';
import { play } from './sound.js';

const COATS = ['#fffaf0', '#7a4526', '#d9c3a0', '#3f3a42', '#f3b9a0'];
const COLORS = ['#1f4fa3', '#b53d0c', '#1f7a4d', '#7a2a8c', '#a3182a', '#0b6e7d', '#7d5200', '#b0266b', '#3d4a5c', '#5a3fb5'];
const runner = (i) => goat(COATS[i % COATS.length], COLORS[i]);
const color = (i) => html`style="--c:${COLORS[i]}"`;
let count = 15;
export const setCount = (n) => { count = n; };
export const getCount = () => count;

// Từ 3 người trở lên thì dùng làn thấp, tên đứng thành cột bên trái.
const many = (v) => v.racers.length > 2;

const track = (v) => html`<div class="track">${v.racers.map((p, i) => html`<div class="lane" data-lane="${i}" ${color(i)}>
  <span class="who"><b>${p.name}</b> <em></em></span><div class="run"><div class="runner">${runner(i)}<span class="gain"></span></div></div></div>`)}<div class="flag" aria-hidden="true"></div></div>`;

// Số bước của người đúng nhanh nhất câu vừa rồi.
const best = (v) => Math.max(...v.racers.map((p) => p.gain ?? 0));

// Người đua thấy mình được bao nhiêu bước, màn hình lớn thấy ai nhanh nhất.
function gained(v, me) {
  const mine = v.racers.find((p) => p.id === me.id);
  const top = v.racers.filter((p) => p.gain && p.gain === best(v));
  if (mine) return `${mine.gain ? `+${mine.gain}${top.includes(mine) ? ', nhanh nhất!' : ''}` : 'Đứng yên'} · Hạng ${mine.place}/${v.racers.length}`;
  if (!top.length) return 'Không ai đúng, cả đàn đứng yên!';
  return top.length > 2 ? `${top.length} người cùng nhanh nhất, +${best(v)} bước` : `Nhanh nhất: ${top.map((p) => p.name).join(' và ')}, +${best(v)} bước`;
}

function moveRunners(v) {
  const moving = v.phase === 'finish' || v.phase === 'reveal';
  $$('[data-lane]').forEach((lane, i) => {
    const p = v.racers[i];
    // Chừa đoạn cuối cho màn nước rút cán đích.
    let at = (p.steps / v.maxSteps) * 80;
    // Ai cũng về đích, người thua về sau.
    if (v.phase === 'finish') at = 100;
    const place = v.phase === 'finish' ? v.result.order.find((o) => o.id === p.id).rank - 1 : 0;
    lane.style.setProperty('--late', many(v) ? place * 0.28 : place * 1.8);
    lane.querySelector('.runner').style.setProperty('--at', at / 100);
    lane.classList.toggle('running', moving);
    lane.querySelector('em').textContent = `${p.steps}${many(v) ? '' : ' bước'}${p.online ? '' : ' · mất mạng'}`;
    const gain = lane.querySelector('.gain');
    gain.textContent = p.gain ? `+${p.gain}` : '';
    gain.classList.toggle('top', p.gain > 0 && p.gain === best(v));
    lane.querySelector('.who').classList.toggle('answered', p.answered);
  });
}

const picture = (q) => q.svg && html`<div class="picture">${raw(q.svg)}</div>`;

// Đông người thì chỉ đếm, khỏi tràn tên.
function picks(v, i, me) {
  const chose = v.racers.map((p, k) => ({ ...p, k })).filter((p) => p.choice === i);
  if (!many(v)) return chose.map((p) => html`<span class="pick" ${color(p.k)}>${p.name}</span>`);
  const mine = chose.find((p) => p.id === me.id);
  return html`${mine && html`<span class="pick" ${color(mine.k)}>Bạn</span>`}${chose.length > 0 && html`<span class="pick">${chose.length} người</span>`}`;
}

function question(v, me) {
  if (v.phase === 'countdown') return html`<div class="count"><p>Vào vị trí...</p><strong data-count></strong></div>`;
  if (!v.q) return '';
  const playing = v.racers.some((p) => p.id === me.id);
  const locked = !playing || v.mine !== null || v.reveal;
  return html`<div class="q-head ${v.reveal ? 'open' : ''}"><span class="chip">${v.q.catName}</span><span>Câu ${v.index + 1}/${v.total}</span><span class="clock" data-clock></span>${v.reveal && html`<span class="gained">${gained(v, me)}</span>`}</div>
    <div class="bar"><i data-bar></i></div>
    <div class="q-body ${v.q.svg ? 'with-pic' : ''}"><h2>${v.q.q}</h2>${picture(v.q)}</div>
    <div class="options">${v.q.options.map((o, i) => {
      const who = v.reveal ? picks(v, i, me) : '';
      const cls = v.reveal ? (i === v.reveal.correct ? 'right' : v.racers.some((p) => p.choice === i) ? 'wrong' : 'dim') : v.mine === i ? 'mine' : '';
      const body = html`<b>${'ABCD'[i]}</b><span>${o}</span>${who}`;
      return playing ? html`<button class="opt ${cls}" data-choice="${i}" ${locked ? html`disabled` : ''}>${body}</button>` : html`<div class="opt ${cls}">${body}</div>`;
    })}</div>
    <p class="why">${v.reveal ? v.reveal.why : playing && v.mine !== null ? many(v) ? `Đã chốt! ${v.racers.filter((p) => p.answered).length}/${v.racers.length} người đã trả lời.` : 'Đã chốt! Chờ đối thủ...' : ''}</p>`;
}

const scoreLine = (p, v) => html`<p class="score"><b>${p.steps} bước</b>, đúng ${p.score}/${v.total} câu${p.score > 0 ? `, trung bình ${(p.ms / p.score / 1000).toFixed(1).replace('.', ',')} giây/câu` : ''}</p>`;

const duel = (v) => html`<div class="cards">${v.racers.map((p, i) => html`<article class="${v.result.winner === p.id ? 'win' : ''}" ${color(i)}>${runner(i)}
  <h3>${p.name}</h3><p class="title">${v.result.verdicts[p.id].title}</p><p>${v.result.verdicts[p.id].line}</p>${scoreLine(p, v)}</article>`)}</div>`;

const ranking = (v, me) => html`<ol class="ranks">${v.result.order.map(({ id, rank }) => {
  const i = v.racers.findIndex((p) => p.id === id);
  const p = v.racers[i];
  return html`<li class="${rank === 1 ? 'win' : ''} ${id === me.id ? 'me' : ''}" ${color(i)}><strong>${rank}</strong>${runner(i)}
    <div><h3>${p.name}</h3><p class="title">${v.result.verdicts[id].title}</p><p>${v.result.verdicts[id].line}</p>${scoreLine(p, v)}</div></li>`;
})}</ol>`;

function result(v, me) {
  if (v.phase !== 'finish') return '';
  const w = v.racers.find((p) => p.id === v.result.winner);
  const first = v.result.order.filter((o) => o.rank === 1).length;
  const ready = v.racers.filter((p) => p.online).length >= 2;
  return html`<section class="result"><h2>${w ? `${w.name} ${many(v) ? 'về nhất!' : 'thắng!'}` : many(v) && first < v.racers.length ? `${first} người đồng hạng nhất!` : 'Hoà nhau!'}</h2>
    ${v.result.tie && html`<p>Bằng số bước, ${many(v) ? 'về nhất' : 'thắng'} nhờ ${v.result.tie === 'time' ? 'trả lời nhanh hơn' : 'đúng nhiều câu hơn'}.</p>`}
    ${many(v) ? ranking(v, me) : duel(v)}
    <p class="muted">Chỉ là trò vui, không phải chỉ số IQ thật đâu nha.</p>
    <div class="row">${me.host ? html`<button class="btn" data-host="rematch" ${ready ? '' : html`disabled`}>Đấu lại</button><button class="btn ghost" data-host="newGroup">${v.size === 2 ? 'Cặp mới' : 'Lượt mới'}</button>` : html`<p>Chờ chủ phòng mở trận tiếp theo.</p>`}</div></section>`;
}

function lobby(s, v, me) {
  const n = v.racers.length;
  const slot = (p, i) => html`<div class="slot" ${color(i)}>${p ? runner(i) : goat('#0002', '#0002')}<b>${p ? p.name : 'Chờ người vào...'}</b>${p && p.id === me.id && html`<small>Là bạn đó!</small>`}</div>`;
  return html`${s.notice && html`<p class="notice">${s.notice}</p>`}<h1>Đua trí</h1><p>Mỗi câu 30 giây. Đúng được 10 bước, ${v.size === 2 ? 'ai đúng nhanh hơn được thêm 5' : 'ai đúng càng nhanh càng được thêm, tới 5 bước'}. Sai thì đứng yên.</p>
    ${n > 2 ? html`<div class="grid">${v.racers.map(slot)}</div>` : html`<div class="versus">${slot(v.racers[0], 0)}<span>VS</span>${slot(v.racers[1], 1)}</div>`}
    ${v.queue.length > 0 && html`<p class="muted">Đang xếp hàng: ${v.queue.join(', ')}</p>`}
    ${me.host ? html`<div class="settings"><div class="counts" role="group" aria-label="Số người đua">${[[10, 'Cả nhóm (tới 10)'], [2, 'Solo 2 người']].map(([k, label]) => html`<button data-size="${k}" aria-pressed="${k === v.size}">${label}</button>`)}</div>
      <div class="counts" role="group" aria-label="Số câu hỏi">${[10, 15, 20].map((k) => html`<button data-count-pick="${k}" aria-pressed="${k === count}">${k} câu</button>`)}</div></div>
      <button class="btn big" data-act="iq-start" ${n >= 2 ? '' : html`disabled`}>${n < 2 ? 'Cần ít nhất 2 người' : n > 2 ? `Bắt đầu đua ${n} người` : 'Bắt đầu đua'}</button>` : html`<p class="muted">Chờ chủ phòng bấm bắt đầu.</p>`}
    ${me.id === null && html`<div class="join-strip"><img src="/qr.svg?r=${me.code}" alt="Mã QR vào phòng ${me.code}"><p>Quét để tham gia<br><b>${me.code}</b></p></div>`}`;
}

export function renderIq(s, me, topbar) {
  const v = s.view;
  const size = me.id === null ? 'screen' : 'phone';
  if (v.phase === 'lobby') {
    paint('iq-lobby-' + size, html`<header data-r="top"></header><div class="iq-lobby" data-r="lobby"></div>`, { top: topbar, lobby: lobby(s, v, me) });
    return;
  }
  // Mỗi trận một khung mới để đàn dê quay về vạch xuất phát.
  paint('iq-race-' + size, html`<header data-r="top"></header><div class="race"><div data-r="track"></div><section class="ask" data-r="q"></section><div data-r="result"></div></div>
    <footer class="hostbar slim" data-r="abort"></footer>`, {
    top: topbar, track: track(v), q: v.phase === 'finish' ? '' : question(v, me), result: result(v, me),
    abort: me.host && v.phase !== 'finish' ? html`<button class="link" data-act="abort">Dừng trận</button>` : '',
  });
  const race = $('.race');
  race.classList.toggle('many', many(v));
  race.classList.toggle('done', v.phase === 'finish');
  moveRunners(v);
}

export function iqEffects(prev, v, me) {
  if (!prev || prev.phase === v.phase) return;
  if (v.phase === 'reveal') {
    const mine = v.racers.find((p) => p.id === me.id);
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
  if (asking && sec <= 5 && sec > 0 && sec !== lastSecond && (me.host || v.racers.some((p) => p.id === me.id))) play.hurry();
  lastSecond = sec;
}
