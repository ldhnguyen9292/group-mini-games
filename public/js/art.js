import { raw } from './ui.js';

const flower = (x, y, r, color, core) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288]
  .map((a) => `<ellipse cy="${-r * 0.62}" rx="${r * 0.42}" ry="${r * 0.58}" transform="rotate(${a})" fill="${color}"/>`).join('')}
  <circle r="${r * 0.26}" fill="${core}"/></g>`;

const branch = (color, core) => `<svg viewBox="0 0 300 260"><g fill="none" stroke="#4a1712" stroke-linecap="round">
  <path d="M0 40C70 50 120 80 170 140S240 210 262 240" stroke-width="9"/><path d="M80 62C130 50 170 52 215 30" stroke-width="5"/>
  <path d="M150 118C190 112 220 116 262 104" stroke-width="5"/><path d="M178 150C170 185 160 200 140 226" stroke-width="4"/></g>
  ${[[60, 48, 24], [112, 72, 20], [150, 48, 22], [206, 32, 26], [152, 120, 26], [212, 112, 20], [260, 102, 24], [196, 164, 22], [160, 196, 18], [140, 226, 22], [236, 206, 24], [262, 240, 18]]
    .map(([x, y, r]) => flower(x, y, r, color, core)).join('')}</svg>`;

const lantern = `<svg viewBox="0 0 80 190"><path d="M40 0V50" stroke="#f2c14e" stroke-width="3"/><rect x="26" y="48" width="28" height="9" rx="2" fill="#f2c14e"/>
  <ellipse cx="40" cy="88" rx="36" ry="32" fill="#e0262e"/><ellipse cx="40" cy="88" rx="20" ry="32" fill="none" stroke="#f2c14e" stroke-width="2"/><path d="M40 56v64" stroke="#f2c14e" stroke-width="2"/>
  <rect x="26" y="118" width="28" height="9" rx="2" fill="#f2c14e"/><path d="M33 127v40M40 127v50M47 127v40" stroke="#f2c14e" stroke-width="3" stroke-linecap="round"/></svg>`;

export const decor = `<div class="lantern a">${lantern}</div><div class="lantern b">${lantern}</div>
  <div class="branch left">${branch('#ffd23f', '#c8511b')}</div><div class="branch right">${branch('#f79bb3', '#b3223f')}</div>`;

// Con dê nhìn ngang, quay mặt sang phải.
export const goat = (coat, scarf) => raw(`<svg class="goat" viewBox="0 0 130 112" aria-hidden="true">
  <g class="legs back" stroke="${coat}" stroke-width="9" stroke-linecap="round"><path class="l1" d="M38 72V100"/><path class="l2" d="M80 72V100"/></g>
  <g class="body"><path d="M22 50C12 44 10 36 14 30C20 34 26 38 30 46Z" fill="${coat}"/>
    <rect x="22" y="40" width="70" height="40" rx="20" fill="${coat}"/><circle cx="34" cy="44" r="9" fill="${coat}"/><circle cx="50" cy="40" r="10" fill="${coat}"/><circle cx="67" cy="41" r="9" fill="${coat}"/>
    <path d="M78 62L84 30L104 34L98 66Z" fill="${coat}"/>
    <path d="M93 16C86 4 74 4 68 12M100 15C96 3 86 -1 80 3" fill="none" stroke="#8a5a2b" stroke-width="6" stroke-linecap="round"/>
    <path d="M84 30C82 18 92 12 102 14L120 28C124 33 121 40 114 40L98 42C90 42 85 38 84 30Z" fill="${coat}"/>
    <path d="M86 22C76 20 70 25 68 31C76 33 84 31 89 27Z" fill="${coat}" stroke="#0002" stroke-width="2"/>
    <path d="M104 40L108 54L113 40Z" fill="#8a5a2b"/><circle cx="102" cy="25" r="3.4" fill="#2a1512"/><path d="M112 35q4 1 7-2" stroke="#2a1512" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M78 48L100 54L98 63L76 58Z" fill="${scarf}"/><path d="M80 54L62 62L66 70L84 60Z" fill="${scarf}"/></g>
  <g class="legs front" stroke="${coat}" stroke-width="9" stroke-linecap="round"><path class="l2" d="M46 74V102"/><path class="l1" d="M72 74V102"/></g></svg>`);

// Pháo giấy
const canvas = document.getElementById('confetti');
let bits = [];
let running = false;
export function celebrate(count = 160) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  canvas.width = innerWidth;
  canvas.height = innerHeight;
  const colors = ['#ffd23f', '#f79bb3', '#e0262e', '#fff4dc', '#2f9e68'];
  for (let i = 0; i < count; i++) {
    const side = i % 2;
    bits.push({
      x: side ? innerWidth : 0, y: innerHeight * 0.75, vx: (side ? -1 : 1) * (3 + Math.random() * innerWidth / 90), vy: -8 - Math.random() * innerHeight / 60,
      r: 4 + Math.random() * 6, a: Math.random() * 6, c: colors[i % colors.length],
    });
  }
  if (!running) { running = true; requestAnimationFrame(step); }
}
function step() {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  bits = bits.filter((b) => b.y < canvas.height + 20);
  for (const b of bits) {
    b.x += b.vx; b.y += b.vy; b.vy += 0.32; b.vx *= 0.985; b.a += 0.12;
    g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = b.c;
    g.beginPath(); g.ellipse(0, 0, b.r, b.r * 0.55, 0, 0, 7); g.fill(); g.restore();
  }
  running = bits.length > 0;
  if (running) requestAnimationFrame(step);
}
