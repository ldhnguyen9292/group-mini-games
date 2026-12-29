import { QUESTIONS, CATEGORIES } from '../questions.js';
import { verdict } from '../comments.js';

export const COUNTDOWN_MS = 3500;
export const QUESTION_MS = 30_000;
export const REVEAL_MS = 4000;
const COUNTS = [10, 15, 20];

export function createIq(ctx) {
  let queue = [];
  let used = new Set();
  let phase = 'lobby';
  let pair = [];
  let count = 15;
  let deck = [];
  let index = 0;
  let startedAt = 0;
  let endsAt = 0;
  let answers = new Map();
  let score = new Map();
  let result = null;
  let cancel = null;

  const shuffle = (list) => {
    const a = [...list];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(ctx.rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  // Lần lượt mỗi lĩnh vực một câu cho đều, rồi xáo thứ tự.
  function pickQuestions(n) {
    const picked = [];
    while (picked.length < n) {
      let progress = false;
      for (const cat of shuffle(Object.keys(CATEGORIES))) {
        if (picked.length === n) break;
        const free = QUESTIONS.filter((q) => q.cat === cat && !used.has(q.id));
        if (!free.length) continue;
        const q = free[Math.floor(ctx.rng() * free.length)];
        used.add(q.id);
        picked.push(q);
        progress = true;
      }
      if (!progress) used = new Set(picked.map((q) => q.id));
    }
    return shuffle(picked).map((q) => {
      const options = shuffle(q.options);
      return { ...q, options, correct: options.indexOf(q.options[0]) };
    });
  }

  const nextPair = () => queue.filter((id) => ctx.online(id)).slice(0, 2);
  const schedule = (fn, ms) => { cancel = ctx.later(fn, ms); };

  function begin(ids, wanted) {
    if (ids.length !== 2 || !ids.every((id) => ctx.online(id))) return;
    pair = ids;
    count = COUNTS.includes(wanted) ? wanted : 15;
    deck = pickQuestions(count);
    index = 0;
    result = null;
    answers = new Map();
    score = new Map(pair.map((id) => [id, { correct: 0, ms: 0 }]));
    phase = 'countdown';
    endsAt = ctx.now() + COUNTDOWN_MS;
    schedule(ask, COUNTDOWN_MS);
  }

  function ask() {
    phase = 'question';
    answers = new Map();
    startedAt = ctx.now();
    endsAt = startedAt + QUESTION_MS;
    schedule(reveal, QUESTION_MS);
    ctx.changed();
  }

  function reveal() {
    cancel?.();
    phase = 'reveal';
    for (const [id, a] of answers) {
      if (a.choice !== deck[index].correct) continue;
      const s = score.get(id);
      s.correct++;
      s.ms += a.ms;
    }
    endsAt = ctx.now() + REVEAL_MS;
    schedule(advance, REVEAL_MS);
    ctx.changed();
  }

  function advance() {
    if (index + 1 < deck.length) {
      index++;
      ask();
      return;
    }
    cancel = null;
    phase = 'finish';
    const [a, b] = pair.map((id) => score.get(id));
    const diff = a.correct - b.correct || b.ms - a.ms;
    const winner = diff === 0 ? null : pair[diff > 0 ? 0 : 1];
    const margin = Math.abs(a.correct - b.correct);
    result = {
      winner,
      byTime: winner !== null && margin === 0,
      verdicts: Object.fromEntries(pair.map((id) => [id, verdict({
        correct: score.get(id).correct, total: deck.length, margin, rng: ctx.rng,
        outcome: winner === null ? 'draw' : winner === id ? 'win' : 'lose',
      })])),
    };
    ctx.changed();
  }

  function toLobby() {
    cancel?.();
    cancel = null;
    phase = 'lobby';
    pair = [];
    result = null;
  }

  return {
    join(id) {
      if (!queue.includes(id)) queue.push(id);
    },
    host(action, msg = {}) {
      if (action === 'start' && phase === 'lobby') begin(nextPair(), msg.count);
      else if (action === 'rematch' && phase === 'finish') begin(pair, msg.count ?? count);
      else if (action === 'newPair' && phase === 'finish') {
        queue = [...queue.filter((id) => !pair.includes(id)), ...pair];
        toLobby();
      } else if (action === 'abort' && phase !== 'lobby') toLobby();
      else return;
      ctx.changed();
    },
    player(id, msg) {
      // Đúng câu đang hỏi, đúng người, chưa trả lời, còn giờ.
      if (msg.a !== 'answer' || phase !== 'question' || msg.index !== index) return;
      if (!pair.includes(id) || answers.has(id) || ctx.now() > endsAt) return;
      if (!Number.isInteger(msg.choice) || msg.choice < 0 || msg.choice > 3) return;
      answers.set(id, { choice: msg.choice, ms: ctx.now() - startedAt });
      if (answers.size === 2) reveal();
      else ctx.changed();
    },
    view(id) {
      const shown = phase === 'lobby' ? nextPair() : pair;
      const open = phase === 'reveal';
      const v = {
        phase, total: phase === 'lobby' ? count : deck.length, index, endsAt,
        pair: shown.map((pid) => ({
          id: pid, name: ctx.name(pid), online: ctx.online(pid),
          answered: phase === 'question' && answers.has(pid),
          score: phase === 'lobby' ? 0 : score.get(pid).correct,
          ms: phase === 'finish' ? score.get(pid).ms : undefined,
          choice: open ? answers.get(pid)?.choice ?? null : undefined,
        })),
        queue: queue.filter((q) => !shown.includes(q) && ctx.online(q)).map(ctx.name),
      };
      if (phase === 'question' || open) {
        const { id: qid, cat, q, options, svg, correct, why } = deck[index];
        v.q = { id: qid, cat, catName: CATEGORIES[cat], q, options, svg };
        if (open) v.reveal = { correct, why };
      }
      if (phase === 'finish') v.result = result;
      if (id !== null) v.mine = answers.get(id)?.choice ?? null;
      return v;
    },
    snapshot() {
      // Chủ phòng có thể cũng là người chơi, nên không để lộ câu của trận đang đấu.
      const running = phase !== 'lobby' && phase !== 'finish';
      const hidden = new Set(running ? deck.map((q) => q.id) : []);
      return { queue, used: [...used].filter((id) => !hidden.has(id)), running };
    },
    restore(d) {
      if (!d || !Array.isArray(d.queue) || !Array.isArray(d.used)) throw new Error('bad iq snapshot');
      toLobby();
      queue = [...new Set(d.queue.filter((q) => ctx.ids().includes(q)))];
      used = new Set(d.used);
    },
    stop: toLobby,
  };
}
