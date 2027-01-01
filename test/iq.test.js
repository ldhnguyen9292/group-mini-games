import test from 'node:test';
import assert from 'node:assert/strict';
import { createIq, COUNTDOWN_MS, QUESTION_MS, REVEAL_MS } from '../server/games/iq.js';
import { QUESTIONS } from '../server/questions.js';
import { fakeCtx } from './helpers.js';

const right = (v) => v.q.options.indexOf(QUESTIONS.find((q) => q.id === v.q.id).options[0]);

function setup(n = 2, count = 10, size = 2) {
  const f = fakeCtx(n);
  const game = createIq(f.ctx);
  f.ctx.ids().forEach((id) => game.join(id));
  game.host('size', { size });
  const start = () => { game.host('start', { count }); f.tick(COUNTDOWN_MS); };
  const answer = (id, ok, extra = {}) => {
    const v = game.view(id);
    game.player(id, { a: 'answer', index: v.index, choice: ok ? right(v) : (right(v) + 1) % 4, ...extra });
  };
  const playAll = (fn) => {
    for (let i = 0; i < count; i++) { fn(i); f.tick(REVEAL_MS); }
  };
  return { ...f, game, start, answer, playAll };
}

test('needs two online people', () => {
  const f = setup(2);
  f.people.set('p2', false);
  f.start();
  assert.equal(f.game.view(null).phase, 'lobby');
  f.people.set('p2', true);
  f.start();
  assert.equal(f.game.view(null).phase, 'question');
});

test('answer and opponent choice stay secret until the reveal', () => {
  const f = setup(3);
  f.start();
  f.answer('p1', true);
  for (const id of [null, 'p1', 'p2', 'p3']) {
    const v = f.game.view(id);
    assert.equal(v.reveal, undefined);
    assert.ok(!JSON.stringify(v).includes('"why"'));
    assert.ok(v.racers.every((p) => p.choice === undefined && p.score === 0));
  }
  assert.equal(f.game.view('p1').mine, right(f.game.view('p1')));
  assert.equal(f.game.view('p2').mine, null);
  f.answer('p2', false);
  const v = f.game.view('p2');
  assert.equal(v.phase, 'reveal');
  assert.equal(v.reveal.correct, right(v));
  assert.deepEqual(v.racers.map((p) => p.score), [1, 0]);
});

test('time runs out after 30 s and silence counts as wrong', () => {
  const f = setup();
  f.start();
  f.answer('p1', true);
  f.tick(QUESTION_MS - 1);
  assert.equal(f.game.view(null).phase, 'question');
  f.tick(1);
  assert.equal(f.game.view(null).phase, 'reveal');
  assert.deepEqual(f.game.view(null).racers.map((p) => p.score), [1, 0]);
  f.tick(REVEAL_MS);
  assert.equal(f.game.view(null).index, 1);
});

test('choice is final, late or invalid answers do nothing, spectators cannot answer', () => {
  const f = setup(3);
  f.start();
  f.answer('p1', false);
  f.answer('p1', true);
  f.answer('p3', true);
  f.game.player('p2', { a: 'answer', index: 0, choice: 7 });
  f.game.player('p2', { a: 'answer', index: 0, choice: '1' });
  assert.equal(f.game.view(null).phase, 'question');
  f.tick(QUESTION_MS + REVEAL_MS);
  assert.deepEqual(f.game.view(null).racers.map((p) => p.score), [0, 0]);
  // Câu trả lời cho câu 0 tới khi đã sang câu 1.
  f.answer('p2', true, { index: 0 });
  assert.equal(f.game.view('p2').mine, null);
});

test('more correct answers wins', () => {
  const f = setup();
  f.start();
  f.playAll((i) => { f.answer('p1', i < 3); f.answer('p2', i < 5); });
  const v = f.game.view(null);
  assert.equal(v.phase, 'finish');
  assert.equal(v.result.winner, 'p2');
  assert.deepEqual(v.racers.map((p) => p.score), [3, 5]);
  assert.ok(v.result.verdicts.p1.title && v.result.verdicts.p2.line);
});

test('equal score is settled by time on correct answers, equal time is a draw', () => {
  const f = setup();
  f.start();
  f.playAll(() => { f.answer('p2', true); f.tick(500); f.answer('p1', true); });
  assert.equal(f.game.view(null).result.winner, 'p2');
  // Mỗi người thắng tốc độ một nửa: bằng bước, bằng câu, thì xét tổng thời gian.
  const h = setup();
  h.start();
  h.playAll((i) => { const [a, b] = i % 2 ? ['p1', 'p2'] : ['p2', 'p1']; h.answer(a, true); h.tick(i % 2 ? 300 : 500); h.answer(b, true); });
  assert.equal(h.game.view(null).result.winner, 'p2');
  assert.equal(h.game.view(null).result.tie, 'time');
  const g = setup();
  g.start();
  g.playAll(() => { g.answer('p2', true); g.answer('p1', true); });
  assert.equal(g.game.view(null).result.winner, null);
});

test('no question repeats until the bank runs out, categories are mixed', () => {
  const f = setup(2, 20);
  const seen = [];
  const matches = Math.floor(QUESTIONS.length / 20);
  for (let m = 0; m < matches; m++) {
    f.game.host(m ? 'rematch' : 'start', { count: 20 });
    f.tick(COUNTDOWN_MS);
    const cats = new Set();
    f.playAll(() => { const v = f.game.view(null); seen.push(v.q.id); cats.add(v.q.cat); f.answer('p1', true); f.answer('p2', true); });
    if (m === 0) assert.equal(cats.size, 8);
  }
  assert.equal(new Set(seen).size, matches * 20);
  f.game.host('rematch', { count: 20 });
  f.tick(COUNTDOWN_MS);
  assert.equal(f.game.view(null).phase, 'question');
});

test('new pair sends players to the back and skips offline people', () => {
  const f = setup(4);
  f.start();
  f.playAll(() => { f.answer('p1', true); f.answer('p2', true); });
  f.people.set('p3', false);
  f.game.host('newGroup');
  assert.deepEqual(f.game.view(null).racers.map((p) => p.id), ['p4', 'p1']);
});

test('only 10, 15 or 20 questions, default 15', () => {
  const f = setup();
  f.game.host('start', { count: 9999 });
  assert.equal(f.game.view(null).total, 15);
});

test('stop cancels the match and its timers', () => {
  const f = setup();
  f.start();
  f.game.stop();
  f.tick(QUESTION_MS * 3);
  assert.equal(f.game.view(null).phase, 'lobby');
});

test('up to 10 people race together by default, the rest wait', () => {
  const f = fakeCtx(12);
  const game = createIq(f.ctx);
  f.ctx.ids().forEach((id) => game.join(id));
  assert.equal(game.view(null).size, 10);
  assert.equal(game.view(null).racers.length, 10);
  assert.equal(game.view(null).queue.length, 2);
  game.host('size', { size: 500 });
  assert.equal(game.view(null).size, 10);
});

test('group race is ranked by score then time, equal results share a rank', () => {
  const f = setup(5, 10, 10);
  f.start();
  // p1: 4 câu, p2: 6 câu chậm, p3: 6 câu nhanh, p4 và p5: 0 câu
  f.playAll((i) => {
    f.answer('p3', i < 6); f.answer('p1', i < 4); f.tick(200);
    f.answer('p2', i < 6); f.answer('p4', false); f.answer('p5', false);
  });
  const { result } = f.game.view(null);
  assert.deepEqual(result.order, [
    { id: 'p3', rank: 1 }, { id: 'p2', rank: 2 }, { id: 'p1', rank: 3 }, { id: 'p4', rank: 4 }, { id: 'p5', rank: 4 },
  ]);
  assert.equal(result.winner, 'p3');
  assert.equal(result.tie, null);
  assert.ok(Object.values(result.verdicts).every((v) => v.title && v.line));
});

test('someone who lost connection does not make the group wait 30 s', () => {
  const f = setup(3, 10, 10);
  f.start();
  f.people.set('p3', false);
  f.answer('p1', true);
  assert.equal(f.game.view(null).phase, 'question');
  f.answer('p2', true);
  assert.equal(f.game.view(null).phase, 'reveal');
});

test('the last unanswered person leaving ends the question', () => {
  const f = setup(3, 10, 10);
  f.start();
  f.answer('p1', true); f.answer('p2', true);
  f.people.set('p3', false);
  f.game.left('p3');
  assert.equal(f.game.view(null).phase, 'reveal');
});

test('rematch goes on without people who left, new group lets newcomers in', () => {
  const f = setup(3, 10, 10);
  f.start();
  f.playAll(() => ['p1', 'p2', 'p3'].forEach((id) => f.answer(id, true)));
  f.people.set('p2', false);
  f.game.host('rematch');
  assert.deepEqual(f.game.view(null).racers.map((r) => r.id), ['p1', 'p3']);
  f.game.host('abort');
  f.people.set('new', true); f.game.join('new');
  assert.equal(f.game.view(null).racers.length, 3);
});

test('each correct answer is 10 steps, the fastest correct people get up to 5 more', () => {
  const f = setup(7, 10, 10);
  f.start();
  f.answer('p7', false); // nhanh nhất nhưng sai thì không được gì
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) { f.tick(100); f.answer(id, true); }
  const v = f.game.view(null);
  assert.equal(v.phase, 'reveal');
  assert.deepEqual(v.racers.map((p) => p.gain), [15, 14, 13, 12, 11, 10, 0]);
  assert.deepEqual(v.racers.map((p) => p.steps), [15, 14, 13, 12, 11, 10, 0]);
  assert.deepEqual(v.racers.map((p) => p.place), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(v.maxSteps, 150);
});

test('in a solo only the faster correct person gets the bonus, same time shares it', () => {
  const f = setup();
  f.start();
  f.answer('p2', true); f.tick(100); f.answer('p1', true);
  assert.deepEqual(f.game.view(null).racers.map((p) => p.gain), [10, 15]);
  f.tick(REVEAL_MS);
  assert.deepEqual(f.game.view(null).racers.map((p) => p.gain), [undefined, undefined]);
  f.answer('p1', true); f.answer('p2', true);
  assert.deepEqual(f.game.view(null).racers.map((p) => p.steps), [25, 30]);
});

test('a fast person can pass someone with one more correct answer', () => {
  const f = setup();
  f.start();
  // p1: 5 câu nhanh = 75 bước, p2: 6 câu (5 câu chậm) = 65 bước
  f.playAll((i) => { f.answer('p1', i < 5); f.tick(100); f.answer('p2', i < 6); });
  const v = f.game.view(null);
  assert.deepEqual(v.racers.map((p) => p.steps), [75, 65]);
  assert.equal(v.result.winner, 'p1');
  assert.equal(v.result.tie, null);
});

test('equal steps: more correct answers wins, then time', () => {
  const f = setup(7, 10, 10);
  f.start();
  // p1 đúng 2 câu nhanh nhất = 30 bước. p7 đúng 3 câu, luôn sau 5 người = 30 bước.
  f.playAll((i) => {
    f.answer('p1', i < 2); f.tick(100);
    for (const id of ['p2', 'p3', 'p4', 'p5', 'p6']) f.answer(id, i < 3);
    f.tick(100); f.answer('p7', i < 3);
  });
  const v = f.game.view(null);
  const steps = Object.fromEntries(v.racers.map((p) => [p.id, p.steps]));
  assert.equal(steps.p1, 30);
  assert.equal(steps.p7, 30);
  const rank = (id) => v.result.order.find((o) => o.id === id).rank;
  assert.ok(rank('p7') < rank('p1'));
});
