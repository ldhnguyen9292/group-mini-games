import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, CATEGORIES } from '../server/questions.js';
import { verdict } from '../server/comments.js';

test('question bank is large and balanced', () => {
  assert.ok(QUESTIONS.length >= 120);
  assert.equal(Object.keys(CATEGORIES).length, 8);
  for (const cat of Object.keys(CATEGORIES)) {
    assert.ok(QUESTIONS.filter((q) => q.cat === cat).length >= 15, cat);
  }
  assert.ok(QUESTIONS.filter((q) => q.svg).length >= 5);
});

test('every question is well formed', () => {
  for (const q of QUESTIONS) {
    assert.equal(q.options.length, 4, q.q);
    assert.equal(new Set(q.options.map((o) => o.toLowerCase())).size, 4, q.q);
    assert.ok(q.q && q.why && q.id, q.q);
  }
  assert.equal(new Set(QUESTIONS.map((q) => q.q)).size, QUESTIONS.length);
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
});

test('verdict covers every score and outcome', () => {
  for (const outcome of ['win', 'lose', 'draw']) {
    for (let correct = 0; correct <= 15; correct++) {
      const v = verdict({ correct, total: 15, outcome, margin: outcome === 'draw' ? 0 : 3, rng: Math.random });
      assert.ok(v.title && v.line && !/undefined/.test(v.title + v.line));
    }
  }
});
