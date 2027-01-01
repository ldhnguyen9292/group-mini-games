import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { Room, cleanName } from '../server/room.js';

const rooms = [];
const make = (mode) => { const r = new Room('ABCD', mode); rooms.push(r); return r; };
afterEach(() => rooms.splice(0).forEach((r) => r.close()));
const copy = (room) => JSON.parse(JSON.stringify(room.snapshot()));

test('names that needed fixing still restore', () => {
  const room = make('screen');
  room.addPerson('Nguyễn Thị An B');
  const second = room.addPerson('Nguyễn Thị An B');
  room.addPerson('e\u200d\u0301');
  assert.equal(second.name, 'Nguyễn Thị An 2');
  assert.equal(cleanName(cleanName('e\u200d\u0301')), cleanName('e\u200d\u0301'));
  assert.equal(Room.fromSnapshot(copy(room)).people.size, 3);
});

test('forged winners are refused instead of crashing later', () => {
  const room = make('screen');
  room.addPerson('An');
  for (const winners of [[null], [{}], [{ id: 1, name: 'x', call: 1 }], [{ id: 'p1', name: {}, call: 1 }]]) {
    const s = copy(room);
    s.bingo.winners = winners;
    assert.throws(() => Room.fromSnapshot(s));
  }
  const s = copy(room);
  s.bingo.fresh = [{ id: 'p1', name: 'An', call: 1, card: s.bingo.cards[0][1], line: ['<b>'] }];
  assert.throws(() => Room.fromSnapshot(s));
});

test('an error while drawing one room does not stop the process', async () => {
  const room = make('screen');
  room.game = 'bingo';
  room.games.bingo.view = () => { throw new Error('test: view hỏng'); };
  const log = console.error;
  let logged = 0;
  console.error = () => { logged++; };
  room.attach({ base: '', send() {} }, null);
  // Chờ theo sự việc, không chờ cứng, để máy bận cũng không rớt.
  for (let i = 0; i < 200 && !logged; i++) await new Promise((r) => setTimeout(r, 10));
  console.error = log;
  assert.equal(logged, 1);
});

test('the host copy does not reveal questions of the running match', () => {
  const room = make('phone');
  for (const n of ['An', 'Bình']) room.addPerson(n).conns.add({ send() {} });
  room.hostAction({ a: 'game', game: 'iq' });
  room.hostAction({ a: 'start', count: 10 });
  assert.equal(room.games.iq.view(null).phase, 'countdown');
  assert.deepEqual(room.snapshot().iq.used, []);
});
