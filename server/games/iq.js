import { QUESTIONS, CATEGORIES } from '../questions.js';
import { verdict } from '../comments.js';

export const COUNTDOWN_MS = 3500;
export const QUESTION_MS = 30_000;
export const REVEAL_MS = 4000;
const COUNTS = [10, 15, 20];
export const SIZES = [10, 2]; // đua cả nhóm hoặc solo
const STEP = 10; // bước cho mỗi câu đúng
const GROUP_BONUS = [5, 4, 3, 2, 1]; // thưởng thêm cho 5 người đúng nhanh nhất
const SOLO_BONUS = [5];

export function createIq(ctx) {
  let queue = [];
  let used = new Set();
  let phase = 'lobby';
  let racers = [];
  let count = 15;
  let size = SIZES[0];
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

  const nextRacers = () => queue.filter((id) => ctx.online(id)).slice(0, size);
  const schedule = (fn, ms) => { cancel = ctx.later(fn, ms); };

  function begin(ids, wanted) {
    if (ids.length < 2) return;
    racers = ids;
    count = COUNTS.includes(wanted) ? wanted : 15;
    deck = pickQuestions(count);
    index = 0;
    result = null;
    answers = new Map();
    score = new Map(racers.map((id) => [id, { correct: 0, ms: 0, steps: 0, gain: 0 }]));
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
    const bonus = racers.length > 2 ? GROUP_BONUS : SOLO_BONUS;
    const right = [...answers].filter(([, a]) => a.choice === deck[index].correct);
    for (const s of score.values()) s.gain = 0;
    for (const [id, { ms }] of right) {
      const s = score.get(id);
      const ahead = right.filter(([, a]) => a.ms < ms).length;
      s.gain = STEP + (bonus[ahead] ?? 0);
      s.steps += s.gain;
      s.correct++;
      s.ms += ms;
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
    result = rank();
    ctx.changed();
  }

  const placeOf = (id) => 1 + racers.filter((r) => score.get(r).steps > score.get(id).steps).length;

  // Đi được nhiều bước hơn xếp trên; bằng bước thì xét số câu đúng, rồi tổng thời gian; bằng hết thì đồng hạng.
  function rank() {
    const s = (id) => score.get(id);
    const ids = [...racers].sort((a, b) => s(b).steps - s(a).steps || s(b).correct - s(a).correct || s(a).ms - s(b).ms);
    const same = (a, b) => s(a).steps === s(b).steps && s(a).correct === s(b).correct && s(a).ms === s(b).ms;
    const order = [];
    ids.forEach((id, i) => order.push({ id, rank: i && same(id, ids[i - 1]) ? order[i - 1].rank : i + 1 }));
    const winner = order[1].rank === 1 ? null : ids[0];
    const last = order.at(-1).rank;
    const outcome = (r) => {
      if (r === 1) return winner ? 'win' : 'draw';
      if (racers.length > 2) return r === last ? 'last' : 'middle';
      return 'lose';
    };
    return {
      winner, order,
      // Nhất và nhì bằng bước thì hơn nhau nhờ gì.
      tie: winner === null || s(ids[0]).steps !== s(ids[1]).steps ? null : s(ids[0]).correct === s(ids[1]).correct ? 'time' : 'correct',
      verdicts: Object.fromEntries(order.map(({ id, rank: r }) => [id, verdict({
        correct: s(id).correct, total: deck.length, outcome: outcome(r), rng: ctx.rng,
        margin: (s(ids[0]).steps - s(r === 1 ? ids[1] : id).steps) / STEP,
      })])),
    };
  }

  // Người mất mạng không làm cả nhóm phải chờ hết giờ.
  const everyoneAnswered = () => answers.size > 0 && racers.every((id) => answers.has(id) || !ctx.online(id));

  function toLobby() {
    cancel?.();
    cancel = null;
    phase = 'lobby';
    racers = [];
    result = null;
  }

  return {
    join(id) {
      if (!queue.includes(id)) queue.push(id);
    },
    host(action, msg = {}) {
      if (action === 'start' && phase === 'lobby') begin(nextRacers(), msg.count);
      else if (action === 'rematch' && phase === 'finish') begin(racers.filter((id) => ctx.online(id)), msg.count ?? count);
      else if (action === 'size' && phase === 'lobby') size = SIZES.includes(msg.size) ? msg.size : size;
      else if (action === 'newGroup' && phase === 'finish') {
        queue = [...queue.filter((id) => !racers.includes(id)), ...racers];
        toLobby();
      } else if (action === 'abort' && phase !== 'lobby') toLobby();
      else return;
      ctx.changed();
    },
    player(id, msg) {
      // Đúng câu đang hỏi, đúng người, chưa trả lời, còn giờ.
      if (msg.a !== 'answer' || phase !== 'question' || msg.index !== index) return;
      if (!racers.includes(id) || answers.has(id) || ctx.now() > endsAt) return;
      if (!Number.isInteger(msg.choice) || msg.choice < 0 || msg.choice > 3) return;
      answers.set(id, { choice: msg.choice, ms: ctx.now() - startedAt });
      if (everyoneAnswered()) reveal();
      else ctx.changed();
    },
    left(id) {
      if (phase === 'question' && racers.includes(id) && everyoneAnswered()) reveal();
    },
    view(id) {
      const shown = phase === 'lobby' ? nextRacers() : racers;
      const open = phase === 'reveal';
      const v = {
        phase, size, total: phase === 'lobby' ? count : deck.length, index, endsAt,
        racers: shown.map((pid) => ({
          id: pid, name: ctx.name(pid), online: ctx.online(pid),
          answered: phase === 'question' && answers.has(pid),
          score: phase === 'lobby' ? 0 : score.get(pid).correct,
          steps: phase === 'lobby' ? 0 : score.get(pid).steps,
          gain: open ? score.get(pid).gain : undefined,
          place: open ? placeOf(pid) : undefined,
          ms: phase === 'finish' ? score.get(pid).ms : undefined,
          choice: open ? answers.get(pid)?.choice ?? null : undefined,
        })),
        maxSteps: (phase === 'lobby' ? count : deck.length) * (STEP + GROUP_BONUS[0]),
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
      return { queue, used: [...used].filter((id) => !hidden.has(id)), size, running };
    },
    restore(d) {
      if (!d || !Array.isArray(d.queue) || !Array.isArray(d.used)) throw new Error('bad iq snapshot');
      toLobby();
      queue = [...new Set(d.queue.filter((q) => ctx.ids().includes(q)))];
      used = new Set(d.used);
      if (SIZES.includes(d.size)) size = d.size;
    },
    stop: toLobby,
  };
}
