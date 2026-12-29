import { randomBytes, randomInt } from 'node:crypto';
import { createBingo } from './games/bingo.js';
import { createIq } from './games/iq.js';

const GAMES = { bingo: createBingo, iq: createIq };
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const MAX_PEOPLE = 100;
export const IDLE_MS = 2 * 60 * 60 * 1000;
export const CODE_RE = /^[A-Z2-9]{4}$/;

export const newCode = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const newToken = () => randomBytes(16).toString('hex');
const isText = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;

export function cleanName(raw) {
  if (typeof raw !== 'string') return '';
  const text = raw.replace(/[\p{Cc}\p{Cf}]/gu, '').normalize('NFC').replace(/\s+/g, ' ').trim();
  return [...text].slice(0, 16).join('').trim();
}

// Lỗi của một phòng không được làm sập máy chủ của mọi phòng khác.
const guard = (fn) => () => {
  try { fn(); } catch (e) { console.error('room failed', e); }
};

export class Room {
  constructor(code, mode) {
    this.code = code;
    this.mode = mode;
    this.hostToken = newToken();
    this.people = new Map(); // id -> { id, token, name, conns }
    this.screens = new Set();
    this.game = 'lobby';
    this.notice = null;
    this.nextId = 1;
    this.dirty = false;
    this.touch();
    const ctx = {
      now: Date.now,
      later: (fn, ms) => { const t = setTimeout(guard(fn), ms); return () => clearTimeout(t); },
      changed: () => this.changed(),
      changedFor: (id) => { this.sendTo(id); this.saveSoon(); },
      rng: () => randomInt(2 ** 32) / 2 ** 32,
      name: (id) => this.people.get(id)?.name ?? '?',
      online: (id) => !!this.people.get(id)?.conns.size,
      ids: () => [...this.people.keys()],
    };
    this.games = Object.fromEntries(Object.entries(GAMES).map(([k, make]) => [k, make(ctx)]));
  }

  touch() { this.lastActive = Date.now(); }

  addPerson(rawName, token = newToken()) {
    const base = cleanName(rawName);
    if (!base) return 'bad_name';
    if (this.people.size >= MAX_PEOPLE) return 'full';
    const taken = new Set([...this.people.values()].map((p) => p.name.toLowerCase()));
    let name = base;
    for (let i = 2; taken.has(name.toLowerCase()); i++) {
      name = [...base].slice(0, 16 - String(i).length - 1).join('').trimEnd() + ' ' + i;
    }
    const person = { id: 'p' + this.nextId++, token, name, conns: new Set() };
    this.people.set(person.id, person);
    for (const g of Object.values(this.games)) g.join(person.id);
    return person;
  }

  findByToken(token) {
    return [...this.people.values()].find((p) => p.token === token);
  }

  isHost(conn) { return conn.token === this.hostToken; }

  attach(conn, person) {
    conn.room = this;
    conn.id = person ? person.id : null;
    conn.token = person ? person.token : this.hostToken;
    (person ? person.conns : this.screens).add(conn);
    conn.send({
      t: 'welcome', code: this.code, token: conn.token, id: conn.id,
      host: this.isHost(conn), mode: this.mode, joinUrl: conn.base + '/?r=' + this.code,
    });
    this.changed();
  }

  detach(conn) {
    this.screens.delete(conn);
    this.people.get(conn.id)?.conns.delete(conn);
    if (conn.id && !this.people.get(conn.id)?.conns.size) this.games[this.game]?.left?.(conn.id);
    this.changed();
  }

  hostAction(msg) {
    this.notice = null;
    if (msg.a === 'game') {
      if (msg.game !== 'lobby' && !Object.hasOwn(GAMES, msg.game)) return;
      if (msg.game === this.game) return;
      this.games[this.game]?.stop();
      this.game = msg.game;
      this.changed();
    } else this.games[this.game]?.host(msg.a, msg);
  }

  playerAction(id, msg) {
    if (this.people.has(id)) this.games[this.game]?.player(id, msg);
  }

  // Gom nhiều thay đổi trong cùng một nhịp thành một lần gửi.
  changed() {
    if (this.dirty) return;
    this.dirty = true;
    setImmediate(guard(() => {
      this.dirty = false;
      for (const c of this.screens) this.sendState(c);
      for (const p of this.people.values()) for (const c of p.conns) this.sendState(c);
      this.saveSoon();
    }));
  }

  sendTo(id) {
    for (const c of this.people.get(id)?.conns ?? []) this.sendState(c);
  }

  sendState(conn) {
    const people = [...this.people.values()];
    const host = this.isHost(conn);
    conn.send({
      t: 'state', now: Date.now(), game: this.game, notice: this.notice,
      name: this.people.get(conn.id)?.name ?? null,
      count: people.filter((p) => p.conns.size).length,
      players: host ? people.map((p) => ({ name: p.name, online: p.conns.size > 0 })) : undefined,
      view: this.games[this.game]?.view(conn.id) ?? null,
    });
  }

  hostConns() {
    return [...this.screens, ...[...this.people.values()].flatMap((p) => [...p.conns])].filter((c) => this.isHost(c));
  }

  // Bản sao cho chủ phòng giữ, phòng khi máy chủ khởi động lại. Tối đa mỗi giây một lần.
  saveSoon() {
    if (this.saving) return;
    this.saving = setTimeout(guard(() => {
      this.saving = null;
      const conns = this.hostConns();
      if (!conns.length) return;
      const data = this.snapshot();
      for (const c of conns) c.send({ t: 'snapshot', data });
    }), 1000);
    this.saving.unref();
  }

  snapshot() {
    return {
      code: this.code, mode: this.mode, hostToken: this.hostToken, game: this.game, nextId: this.nextId,
      people: [...this.people.values()].map(({ id, token, name }) => ({ id, token, name })),
      bingo: this.games.bingo.snapshot(), iq: this.games.iq.snapshot(),
    };
  }

  static fromSnapshot(s) {
    const ok = s && CODE_RE.test(s.code) && ['screen', 'phone'].includes(s.mode) && isText(s.hostToken, 64)
      && Array.isArray(s.people) && s.people.length <= MAX_PEOPLE
      && s.people.every((p) => p && /^p\d{1,6}$/.test(p.id) && isText(p.token, 64) && cleanName(p.name) === p.name && p.name)
      && Number.isInteger(s.nextId) && (s.game === 'lobby' || Object.hasOwn(GAMES, s.game));
    if (!ok) throw new Error('bad snapshot');
    const room = new Room(s.code, s.mode);
    try {
      room.hostToken = s.hostToken;
      room.nextId = s.nextId;
      for (const { id, token, name } of s.people) room.people.set(id, { id, token, name, conns: new Set() });
      room.games.bingo.restore(s.bingo);
      room.games.iq.restore(s.iq);
      room.game = s.game;
      if (s.game === 'iq' && s.iq.running) room.notice = 'Máy chủ vừa khởi động lại nên trận đấu bị ngắt. Bấm bắt đầu trận mới nhé!';
      return room;
    } catch (e) {
      room.close();
      throw e;
    }
  }

  expire() {
    for (const c of [...this.screens, ...[...this.people.values()].flatMap((p) => [...p.conns])]) {
      c.room = null;
      c.send({ t: 'error', code: 'expired' });
    }
    this.close();
  }

  close() {
    for (const g of Object.values(this.games)) g.stop();
    clearTimeout(this.saving);
  }
}
