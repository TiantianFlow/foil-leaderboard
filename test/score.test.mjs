import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { load, validate } from '../src/lib/data.mjs';
import { metrics, pointsFor, rank, record, summary } from '../src/lib/score.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const db = load(root);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test('现有数据通过校验', () => assert.deepEqual(validate(db, root), []));

test('按第几轮修好给分', () => {
  const t = { points: [3, 2, 1] };
  assert.equal(pointsFor(t, ['pass']), 3);
  assert.equal(pointsFor(t, ['fail', 'regression', 'pass']), 1);
  assert.equal(pointsFor(t, ['fail', 'fail', 'fail']), 0);
});

test('v2.4 全卷得分和当时的成绩单一致', () => {
  const perRun = (id) => db.runs.filter((r) => r.contestant === id && r.bank === 'v2.4').map((r) => r.results.reduce((a, x) => a + pointsFor(db.by.tiers.get(db.by.tasks.get(x.task).tier), x.rounds), 0));
  assert.deepEqual(perRun('codex-deepseek-v4.1-flash-default'), [5]);
  assert.deepEqual(perRun('codex-minimax-m4-default'), [7, 4]);
  assert.deepEqual(perRun('codex-glm-5.4-default'), [3, 7]);
  near(summary(db, 'v2.4', 'codex-minimax-m4-default').points, 5.5);
});

test('没考满的选手不进全卷榜，同分并列', () => {
  const { ranked, rest } = rank(db, 'v2.4', db.by.boards.get('score'));
  assert.deepEqual(ranked.map((x) => x.rank), [1, 2, 2]);
  assert.ok(rest.some((x) => x.id === 'codex-gpt-6.3-astra-max'));
});

test('订阅场次不算免费', () => {
  assert.equal(metrics.costPerPoint(summary(db, 'v2.4', 'claude-code-claude-opus-5.5-medium')), null);
});

test('作废场次不计入', () => assert.equal(summary(db, 'v2.4', 'claude-code-claude-opus-5.5-max').attempts.length, 0));

test('单题纪录只看通关的场次', () => assert.equal(record(db, 'v2.4', 'D-04', 'seconds').contestant, 'codex-gpt-6.3-astra-max'));

test('写错的数据会被拦下', () => {
  const copy = structuredClone({ ...db, by: undefined });
  copy.by = Object.fromEntries(Object.entries(copy).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Map(v.map((x) => [x.id, x]))]));
  copy.runs[0].contestant = 'nobody';
  copy.runs[1].results[0].rounds = ['pass', 'pass'];
  assert.ok(validate(copy, root).length >= 2);
});
