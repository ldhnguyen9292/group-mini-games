import test from 'node:test';
import assert from 'node:assert/strict';
import { createBingo, ROLL_MS } from '../server/games/bingo.js';
import { fakeCtx } from './helpers.js';

function setup(n) {
  const f = fakeCtx(n);
  const game = createBingo(f.ctx);
  f.ctx.ids().forEach((id) => game.join(id));
  const draw = () => { game.host('draw'); f.tick(ROLL_MS); };
  return { ...f, game, draw };
}

// Dựng ván với vé và các số đã xổ cho trước.
function stage(cards, called) {
  const f = setup(Object.keys(cards).length);
  f.game.restore({ round: 1, cards: Object.entries(cards), marks: [], called, winners: [], fresh: [], paused: false });
  return f;
}
const all = Array.from({ length: 75 }, (_, i) => i + 1);
// Vé hàng r, cột c: c*15 + base + r
const card = (base) => Array.from({ length: 25 }, (_, i) => (i % 5) * 15 + base + Math.floor(i / 5));

test('cards respect B-I-N-G-O columns and are all different', () => {
  const { game, ctx } = setup(100);
  const seen = new Set();
  for (const id of ctx.ids()) {
    const c = game.view(id).card;
    assert.equal(new Set(c).size, 25);
    c.forEach((n, i) => assert.ok(n > (i % 5) * 15 && n <= (i % 5) * 15 + 15));
    seen.add(c.join());
  }
  assert.equal(seen.size, 100);
});

test('a number stays hidden from everyone until the roll ends', () => {
  const { game, tick } = setup(2);
  game.host('draw');
  assert.equal(game.view('p1').rolling, true);
  assert.deepEqual(game.view(null).called, []);
  assert.deepEqual(game.snapshot().called, []);
  assert.ok(!('pending' in game.view(null)));
  tick(ROLL_MS);
  assert.equal(game.view('p1').called.length, 1);
  assert.equal(game.view('p1').rolling, false);
});

test('double tapping draw gives one number', () => {
  const { game, tick } = setup(2);
  game.host('draw'); game.host('draw');
  tick(ROLL_MS * 3);
  assert.equal(game.view(null).called.length, 1);
});

test('all 75 numbers come out once, then drawing stops', () => {
  const { game, draw } = setup(1);
  for (let i = 0; i < 80; i++) { draw(); game.host('continue'); }
  assert.deepEqual([...game.view(null).called].sort((a, b) => a - b), all);
});

test('row and column win, diagonal does not', () => {
  const c = card(1);
  const others = (keep) => all.filter((n) => !keep.includes(n) && !c.includes(n));
  for (const [idx, wins] of [[[0, 1, 2, 3, 4], true], [[0, 5, 10, 15, 20], true], [[0, 6, 12, 18, 24], false], [[4, 8, 12, 16, 20], false]]) {
    const need = idx.map((i) => c[i]);
    const last = need[4];
    const f = stage({ p1: c }, [...others(need), ...need.slice(0, 4)]);
    // Ép số kế tiếp là số còn thiếu.
    const left = all.filter((n) => !f.game.view(null).called.includes(n));
    f.ctx.rng = () => (left.indexOf(last) + 0.5) / left.length;
    f.draw();
    assert.equal(f.game.view(null).last, last);
    assert.equal(f.game.view(null).phase, wins ? 'bingo' : 'playing', idx.join());
  }
});

test('everyone completing on the same number wins together, marks not needed', () => {
  const a = card(1);
  const b = [...a]; b[24] = 75; // cùng hàng đầu, khác vé
  const called = a.slice(0, 4);
  const f = stage({ p1: a, p2: b, p3: card(6) }, called);
  const left = all.filter((n) => !called.includes(n));
  f.ctx.rng = () => (left.indexOf(a[4]) + 0.5) / left.length;
  assert.equal(f.game.view(null).near, 2);
  f.draw();
  const v = f.game.view(null);
  assert.deepEqual(v.fresh.map((w) => w.id), ['p1', 'p2']);
  assert.equal(f.game.view('p1').won, true);
  assert.equal(f.game.view('p3').won, false);
  // Phải bấm tiếp tục thì mới xổ được, và người đã thắng không được báo lại.
  f.draw();
  assert.equal(f.game.view(null).called.length, 5);
  f.game.host('continue');
  f.draw();
  assert.equal(f.game.view(null).winners.filter((w) => w.id === 'p1').length, 1);
});

test('only called numbers on the own card can be marked', () => {
  const c = card(1);
  const f = stage({ p1: c }, [c[0], 15]);
  f.game.player('p1', { a: 'mark', n: c[0] });
  f.game.player('p1', { a: 'mark', n: c[1] });
  f.game.player('p1', { a: 'mark', n: 15 });
  f.game.player('p1', { a: 'mark', n: 'x' });
  assert.deepEqual(f.game.view('p1').marks, [c[0]]);
});

test('late joiner waits for the next round', () => {
  const { game, draw, people } = setup(1);
  game.host('draw');
  people.set('late', true); game.join('late');
  assert.equal(game.view('late').card, null);
  game.host('newRound');
  assert.equal(game.view('late').card.length, 25);
  assert.deepEqual(game.view(null).called, []);
  draw();
  assert.equal(game.view(null).called.length, 1);
});

test('snapshot survives JSON and restores the same game', () => {
  const { game, draw } = setup(3);
  draw(); draw();
  const copy = setup(3).game;
  copy.restore(JSON.parse(JSON.stringify(game.snapshot())));
  assert.deepEqual(copy.view('p2'), game.view('p2'));
});

test('broken snapshot is refused', () => {
  const { game } = setup(1);
  for (const bad of [null, {}, { cards: [['p1', [1]]], called: [] }, { cards: [], called: [99] }]) {
    assert.throws(() => game.restore(bad));
  }
});
