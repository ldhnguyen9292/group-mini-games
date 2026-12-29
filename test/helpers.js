// Ngữ cảnh giả cho game: đồng hồ và hẹn giờ điều khiển bằng tay.
export function fakeCtx(count = 0) {
  let time = 1_000_000;
  let timers = [];
  const people = new Map();
  for (let i = 1; i <= count; i++) people.set('p' + i, true);
  const ctx = {
    now: () => time,
    later(fn, ms) {
      const t = { fn, at: time + ms };
      timers.push(t);
      return () => { timers = timers.filter((x) => x !== t); };
    },
    changed() {}, changedFor() {},
    rng: Math.random,
    name: (id) => 'Tên ' + id,
    online: (id) => !!people.get(id),
    ids: () => [...people.keys()],
  };
  const tick = (ms) => {
    const end = time + ms;
    for (;;) {
      const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers = timers.filter((t) => t !== next);
      time = next.at;
      next.fn();
    }
    time = end;
  };
  return { ctx, tick, people };
}
