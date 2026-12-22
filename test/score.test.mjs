import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { load, validate } from '../src/lib/data.mjs';
import { coverage, lamps } from '../src/components.mjs';
import { metrics, pointsFor, rank, record, summary, runsOf, progress, totals } from '../src/lib/score.mjs';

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
  const perRun = (id) => db.runs.filter((r) => r.contestant === id && r.release === 'v2.4').map((r) => r.results.reduce((a, x) => a + pointsFor(db.by.tiers.get(db.by.tasks.get(x.task).tier), x.rounds), 0));
  assert.deepEqual(perRun('codex-deepseek-v4.1-flash-default'), [5]);
  assert.deepEqual(perRun('codex-minimax-m4-default'), [7, 4]);
  assert.deepEqual(perRun('codex-glm-5.4-default'), [3, 7]);
  near(summary(db, 'v2.4', 'codex-minimax-m4-default').points, 5.5);
});

test('v2.5 得分和成绩单一致', () => {
  const got = Object.fromEntries(db.by.releases.get('v2.5').roster.map((id) => { const s = summary(db, 'v2.5', id); return [id, [s.points, s.max, s.covered.length]]; }));
  assert.deepEqual(got['codex-deepseek-v4.1-flash-max'], [18, 30, 15]);
  assert.deepEqual(got['codex-kimi-k3.1-pro-max'], [17, 30, 15]);
  assert.deepEqual(got['codex-muse-ember-1.1-max'], [17, 30, 15]);
});

test('整套题的用时和费用：考几场取平均，只考一部分就只加考过的', () => {
  const v25 = totals(summary(db, 'v2.5', 'codex-deepseek-v4.1-flash-max')); near(v25.seconds, 9061.1); near(v25.cost, 8.1445);
  const two = totals(summary(db, 'v2.4', 'codex-minimax-m4-default')); near(two.seconds, (3531 + 5771) / 2); near(two.cost, (2.875012 + 4.649655) / 2); assert.equal(two.sittings, 2);
  const parts = totals(summary(db, 'v2.4', 'codex-gpt-6.3-astra-max')); near(parts.seconds, 1519.2 + 385);
  assert.equal(totals(summary(db, 'v2.4', 'claude-code-claude-opus-5.5-medium')).cost, null);
});

test('绿灯写得分，第几轮留在读屏文字里', () => {
  const s = String(lamps(['fail', 'pass'], [3, 2, 1]));
  assert.match(s, /lamp hit">2</); assert.match(s, /第 2 轮修好了，得 2 分/); assert.equal(s.match(/unused/g).length, 1);
});

test('还在考的选手不排名，写明还差哪几题', () => {
  const copy = structuredClone({ ...db, by: undefined }); copy.runs = copy.runs.map((r) => (r.release === 'v2.5' && r.contestant === 'codex-kimi-k3.1-pro-max' ? { ...r, results: r.results.filter((x) => x.task !== 'Q15') } : r));
  copy.releases.find((r) => r.id === 'v2.5').status = 'running';
  copy.by = Object.fromEntries(Object.entries(copy).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Map(v.map((x) => [x.id, x]))]));
  assert.deepEqual(progress(copy, 'v2.5').going.find((x) => x.id === 'codex-kimi-k3.1-pro-max'), { id: 'codex-kimi-k3.1-pro-max', covered: 14, left: ['Q15'] });
  for (const b of db.boards) assert.ok(!rank(copy, 'v2.5', b).ranked.some((x) => x.id === 'codex-kimi-k3.1-pro-max'));
  assert.equal(progress(copy, 'v2.4'), null);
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

test('单题纪录只看通关的场次', () => assert.equal(record(db, 'v2.4', 'Q10', 'seconds').contestant, 'codex-gpt-6.3-astra-max'));

test('写错的数据会被拦下', () => {
  const copy = structuredClone({ ...db, by: undefined });
  copy.by = Object.fromEntries(Object.entries(copy).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Map(v.map((x) => [x.id, x]))]));
  copy.runs[0].contestant = 'nobody';
  copy.runs[1].results[0].rounds = ['pass', 'pass'];
  assert.ok(validate(copy, root).length >= 2);
});

// 造一个 v9.0：Q07 升到第 2 版，其余不动。看 v2.5 的成绩怎么沿用。
function withNext(network, runs, extra = {}) {
  const src = structuredClone({ ...db, by: undefined }); const last = src.releases.find((r) => r.id === 'v2.5');
  const revisions = new Map(last.revisions); revisions.set('Q07', 2);
  src.releases.push({ ...last, id: 'v9.0', network, revisions, list: last.list.map((x) => ({ ...x, revision: revisions.get(x.id) })), ...extra });
  src.runs = [...src.runs.filter((r) => r.release !== 'v2.5'), ...runs];
  src.by = Object.fromEntries(Object.entries(src).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Map(v.map((x) => [x.id, x]))]));
  return src;
}
const old = (over = {}) => ({ id: 'x', release: 'v2.5', contestant: 'codex-gpt-6-luna-max', date: '2026-12-22', status: 'valid', network: 'open', seconds: 300, cost: { basis: 'metered', usd: 0.3 }, results: [{ task: 'Q01', revision: 1, rounds: ['pass'], seconds: 100, costUsd: 0.1 }, { task: 'Q07', revision: 1, rounds: ['pass'], seconds: 200, costUsd: 0.2 }], ...over });

test('没升版的题沿用老成绩，升了版的不带过来，用时和费用跟着题走', () => {
  const next = withNext('open', [old()]); const s = summary(next, 'v9.0', 'codex-gpt-6-luna-max');
  assert.deepEqual(s.covered, ['Q01']); near(s.seconds, 100); near(s.cost, 0.1);
  assert.deepEqual(summary(next, 'v2.5', 'codex-gpt-6-luna-max').covered, ['Q01', 'Q07']); near(summary(next, 'v2.5', 'codex-gpt-6-luna-max').seconds, 300);
});

test('没有单题用时，就不硬算沿用部分的用时', () => {
  const run = old(); delete run.results[0].seconds;
  assert.equal(summary(withNext('open', [run]), 'v9.0', 'codex-gpt-6-luna-max').seconds, null);
});

test('断网的版本不收联网考的成绩，除非查过没上网', () => {
  const covered = (over) => summary(withNext('cut', [old(over)]), 'v9.0', 'codex-gpt-6-luna-max').covered;
  assert.deepEqual(covered(), []); assert.deepEqual(covered({ audit: { web: 'used' } }), []);
  assert.deepEqual(covered({ audit: { web: 'none' } }), ['Q01']); assert.deepEqual(covered({ network: 'cut' }), ['Q01']);
});

test('存档的 v2.4 不往后带，也不收后来的', () => {
  const next = withNext('open', [old()]);
  assert.equal(runsOf(next, 'v2.4').length, runsOf(db, 'v2.4').length); assert.ok(runsOf(next, 'v9.0').every((r) => r.release !== 'v2.4'));
});

test('小版本写错会被拦下', () => {
  const wrong = withNext('open', [old({ release: 'v9.0' })]);
  assert.ok(validate(wrong, root).some((e) => e.includes('Q07') && e.includes('第 2 版')));
});

test('榜单写清考了几题，考过几遍才写取平均', () => {
  const say = (r, id) => coverage(summary(db, r, id));
  assert.equal(say('v2.5', 'codex-deepseek-v4.1-flash-max'), '15 题全考完');
  assert.equal(say('v2.4', 'codex-minimax-m4-default'), '5 题全考完，取 2 场平均');
  assert.equal(say('v2.5', 'codex-claude-sonnet-5.6-max'), '考了 3/15 题');
});

test('费用没核对完的不进费用榜，也不算单题最省', () => {
  const board = db.by.boards.get('cost'); const id = 'codex-deepseek-v4.1-flash-max';
  const runs = db.runs.map((r) => (r.release === 'v2.5' && r.contestant === id ? { ...r, cost: { ...r.cost, unverified: true } } : r)); const next = { ...db, runs };
  assert.ok(rank(db, 'v2.5', board).ranked.some((x) => x.id === id)); assert.ok(!rank(next, 'v2.5', board).ranked.some((x) => x.id === id));
  assert.ok(rank(next, 'v2.5', db.by.boards.get('score')).ranked.some((x) => x.id === id));
  for (const t of db.by.releases.get('v2.5').tasks) assert.notEqual(record(next, 'v2.5', t, 'costUsd')?.contestant, id);
});
