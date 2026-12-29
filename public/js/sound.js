// Âm thanh tạo trực tiếp, không cần file.
let ctx = null;
export let muted = false;
try { muted = localStorage.getItem('mg:muted') === '1'; } catch { /* trình duyệt chặn lưu trữ */ }
export function toggleMute() {
  muted = !muted;
  try { localStorage.setItem('mg:muted', muted ? '1' : '0'); } catch { /* như trên */ }
  if (muted) window.speechSynthesis?.cancel();
  return muted;
}
addEventListener('pointerdown', () => {
  ctx ??= new (window.AudioContext ?? window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
});

function note(freq, at = 0, len = 0.15, type = 'triangle', gain = 0.2) {
  if (muted || ctx?.state !== 'running') return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + len);
}
export const play = {
  tick: () => note(420 + Math.random() * 260, 0, 0.05, 'square', 0.05),
  ding: () => { note(784); note(1175, 0.1, 0.4); },
  good: () => { note(660); note(880, 0.1, 0.25); },
  bad: () => { note(220, 0, 0.2, 'sawtooth', 0.08); note(165, 0.15, 0.3, 'sawtooth', 0.08); },
  hurry: () => note(980, 0, 0.06, 'square', 0.05),
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.13, 0.35)),
};
export function say(text) {
  const synth = window.speechSynthesis;
  if (muted || !synth) return;
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().startsWith('vi'));
  if (!voice) return;
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  synth.cancel();
  synth.speak(u);
}
window.speechSynthesis?.getVoices();
