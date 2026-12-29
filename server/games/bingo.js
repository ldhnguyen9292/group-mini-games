export const ROLL_MS = 3000;
const MAX = 75;

const LINES = [
  ...[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => r * 5 + c)),
  ...[0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3, 4].map((r) => r * 5 + c)),
];

function makeCard(rng) {
  const card = Array(25);
  for (let c = 0; c < 5; c++) {
    const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
    for (let r = 0; r < 5; r++) card[r * 5 + c] = pool.splice(Math.floor(rng() * pool.length), 1)[0];
  }
  return card;
}

const isNumber = (n) => Number.isInteger(n) && n >= 1 && n <= MAX;
const isCard = (c) => Array.isArray(c) && c.length === 25 && c.every(isNumber) && new Set(c).size === 25;

const isWinner = (w) => w && typeof w.id === 'string' && typeof w.name === 'string' && Number.isInteger(w.call);

export function createBingo(ctx) {
  let round, cards, marks, called, winners, fresh, paused;
  let pending = null;
  let cancel = null;

  function deal(id) {
    const used = new Set([...cards.values()].map((c) => c.join()));
    let card;
    do card = makeCard(ctx.rng); while (used.has(card.join()));
    cards.set(id, card);
  }

  function reset(nextRound) {
    cancel?.();
    pending = cancel = null;
    round = nextRound;
    cards = new Map(); marks = new Map();
    called = []; winners = []; fresh = [];
    paused = false;
    ctx.ids().forEach(deal);
  }

  const missing = (card, line) => line.filter((i) => !called.includes(card[i]));
  const hasWon = (id) => winners.some((w) => w.id === id);

  function reveal() {
    called.push(pending);
    pending = cancel = null;
    fresh = [];
    for (const [id, card] of cards) {
      if (hasWon(id)) continue;
      const line = LINES.find((l) => missing(card, l).length === 0);
      if (line) fresh.push({ id, name: ctx.name(id), call: called.length, card, line });
    }
    winners.push(...fresh.map(({ id, name, call }) => ({ id, name, call })));
    paused = fresh.length > 0;
    ctx.changed();
  }

  function near() {
    let count = 0;
    for (const [id, card] of cards) {
      if (!hasWon(id) && LINES.some((l) => missing(card, l).length === 1)) count++;
    }
    return count;
  }

  reset(1);

  return {
    join(id) {
      if (!cards.has(id) && !called.length && pending === null) deal(id);
    },
    host(action) {
      if (action === 'draw') {
        if (pending !== null || paused || called.length >= MAX || !cards.size) return;
        const left = [];
        for (let n = 1; n <= MAX; n++) if (!called.includes(n)) left.push(n);
        pending = left[Math.floor(ctx.rng() * left.length)];
        cancel = ctx.later(reveal, ROLL_MS);
      } else if (action === 'continue') {
        paused = false;
        fresh = [];
      } else if (action === 'newRound') {
        reset(round + 1);
      } else return;
      ctx.changed();
    },
    player(id, msg) {
      if (msg.a !== 'mark' || !cards.get(id)?.includes(msg.n) || !called.includes(msg.n)) return;
      if (!marks.has(id)) marks.set(id, new Set());
      marks.get(id).add(msg.n);
      ctx.changedFor(id);
    },
    view(id) {
      const v = {
        phase: paused ? 'bingo' : called.length || pending !== null ? 'playing' : 'ready',
        round, called, last: called.at(-1) ?? null, rolling: pending !== null,
        near: near(), players: cards.size, winners, fresh, done: called.length >= MAX,
      };
      if (id !== null) {
        const card = cards.get(id) ?? null;
        v.card = card;
        v.marks = [...(marks.get(id) ?? [])];
        v.won = hasWon(id);
        v.line = (v.won && LINES.find((l) => missing(card, l).length === 0)) || null;
      }
      return v;
    },
    snapshot() {
      return { round, cards: [...cards], marks: [...marks].map(([id, s]) => [id, [...s]]), called: [...called], winners, fresh, paused };
    },
    restore(d) {
      const ok = d && Array.isArray(d.cards) && d.cards.length <= 100 && d.cards.every((e) => Array.isArray(e) && typeof e[0] === 'string' && isCard(e[1]))
        && Array.isArray(d.called) && d.called.every(isNumber) && new Set(d.called).size === d.called.length
        && Array.isArray(d.marks) && d.marks.every((e) => Array.isArray(e) && Array.isArray(e[1]))
        && Array.isArray(d.winners) && d.winners.every(isWinner) && Array.isArray(d.fresh)
        && d.fresh.every((w) => isWinner(w) && isCard(w.card) && Array.isArray(w.line) && w.line.every((i) => Number.isInteger(i) && i >= 0 && i < 25));
      if (!ok) throw new Error('bad bingo snapshot');
      cancel?.();
      pending = cancel = null;
      round = Number(d.round) || 1;
      cards = new Map(d.cards);
      marks = new Map(d.marks.map(([id, s]) => [id, new Set(s)]));
      ({ called, winners, fresh } = structuredClone({ called: d.called, winners: d.winners, fresh: d.fresh }));
      paused = !!d.paused;
    },
    // Đổi game giữa lúc đang quay: hiện luôn số để ván không bị treo.
    stop() {
      if (pending !== null) { cancel?.(); reveal(); }
    },
  };
}
