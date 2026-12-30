import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { latest, load, localize, validate, versions, visible } from '../src/lib/data.mjs';
import { setLang } from '../src/lib/html.mjs';
import { coverage, lamps } from '../src/components.mjs';
import { pages, shell } from '../src/pages.mjs';
import { attempts, maxPoints, metrics, pointsFor, rank, record, summary, runsOf, progress, tierOf, totals } from '../src/lib/score.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const db = load(root);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);

test('现有数据通过校验', () => assert.deepEqual(validate(db, root), []));

test('缺英文的数据过不了校验', () => {
  const copy = structuredClone({ ...db, by: undefined });
  copy.by = Object.fromEntries(Object.entries(copy).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Map(v.map((x) => [x.id, x]))]));
  copy.site = { ...copy.site, taglineEn: '' };
  copy.works = copy.works.map((w, i) => (i ? w : { ...w, titleEn: '' }));
  const errors = validate(copy, root);
  assert.ok(errors.some((e) => e.includes('taglineEn')));
  assert.ok(errors.some((e) => e.includes('titleEn')));
});

test('数据里有脱敏占位符就过不了校验', () => {
  const copy = { ...db, models: db.models.map((m, i) => (i ? m : { ...m, name: 'Gemini 3 {{PERSON_ab12cd34}}' })) };
  assert.deepEqual(validate(copy, root), [`models/${db.models[0].id}：有没还原的脱敏占位符 {{PERSON_ab12cd34}}`]);
});

test('英文页沿用同一套分数和名次', () => {
  setLang('en');
  const en = localize(visible(db), 'en');
  const zh = visible(db);
  assert.equal(en.lang, 'en');
  assert.equal(en.by.vendors.get('月之暗面').name, 'Moonshot');
  assert.equal(en.by.vendors.get('智谱').name, 'Zhipu');
  assert.equal(zh.by.vendors.get('月之暗面').id, '月之暗面');
  for (const bank of zh.releases) {
    for (const board of zh.boards) {
      const a = rank(zh, bank.id, board); const b = rank(en, bank.id, board);
      assert.deepEqual(a.ranked.map((x) => [x.id, x.rank, x.value]), b.ranked.map((x) => [x.id, x.rank, x.value]));
    }
  }
  setLang('zh');
});

test('按第几轮修好给分', () => {
  const t = { points: [3, 2, 1] };
  assert.equal(pointsFor(t, ['pass']), 3);
  assert.equal(pointsFor(t, ['fail', 'regression', 'pass']), 1);
  assert.equal(pointsFor(t, ['fail', 'fail', 'fail']), 0);
});

test('v2.4 全卷得分和当时的成绩单一致', () => {
  const perRun = (id) => db.runs.filter((r) => r.contestant === id && r.release === 'v2.4').map((r) => r.results.reduce((a, x) => a + pointsFor(tierOf(db, r.release, x.task), x.rounds), 0));
  assert.deepEqual(perRun('codex-deepseek-v4.1-flash-default'), [5]);
  assert.deepEqual(perRun('codex-minimax-m4-default'), [7, 4]);
  assert.deepEqual(perRun('codex-glm-5.4-default'), [3, 7]);
  near(summary(db, 'v2.4', 'codex-minimax-m4-default').points, 5.5);
});

test('整套题的用时和费用：考几场取平均，只考一部分就只加考过的', () => {
  const two = totals(summary(db, 'v2.4', 'codex-minimax-m4-default')); near(two.seconds, (3531 + 5771) / 2); near(two.cost, (2.875012 + 4.649655) / 4); assert.equal(two.sittings, 2);
  const parts = totals(summary(db, 'v2.4', 'codex-gpt-6.3-astra-max')); near(parts.seconds, 1519.2 + 385);
  // 订阅场次没有单题费用时不硬算总费用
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

test('订阅场次有折算价时，整套费用按每题折算价合计', () => {
  const c = summary(db, 'v2.6', 'codex-kimi-k3.2-flash-max');
  assert.ok(Math.abs(c.cost - 2.6903) < 1e-9);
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

// 正在考的大版本成绩会一直变，测试不写死它的分数，免得改成绩时检查过不了。
// 造一个 v9.0：Q07 升到第 2 版，其余不动。看 v2.5 的成绩怎么沿用。
function withNext(network, runs, extra = {}) {
  const src = structuredClone({ ...db, by: undefined }); const last = src.releases.find((r) => r.id === 'v2.5');
  const revisions = new Map(last.revisions); revisions.set('Q07', 2);
  src.releases.push({ ...last, id: 'v9.0', network, revisions, list: last.list.map((x) => ({ ...x, revision: revisions.get(x.id) })), ...extra });
  src.runs = [...src.runs.filter((r) => r.release === 'v2.4'), ...runs];   // 真实的其它版本成绩不参与这个假版本
  src.by = Object.fromEntries(Object.entries(src).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, new Map(v.map((x) => [x.id, x]))]));
  return src;
}
const old = (over = {}) => ({ id: 'x', release: 'v2.5', contestant: 'codex-gpt-6-luna-max', date: '2026-12-22', status: 'valid', network: 'open', seconds: 300, cost: { basis: 'metered', usd: 0.3 }, results: [{ task: 'Q01', revision: 1, rounds: ['pass'], seconds: 100, costUsd: 0.1 }, { task: 'Q07', revision: 1, rounds: ['pass'], seconds: 200, costUsd: 0.2 }], ...over });

test('本版考过就用本版，没考过才沿用上一版，不平均出跨版小数分', () => {
  const runs = [
    old(),
    old({ id: 'y', release: 'v9.0', results: [{ task: 'Q01', revision: 1, rounds: ['fail'], seconds: 50, costUsd: 0.05 }, { task: 'Q07', revision: 2, rounds: ['fail', 'pass'], seconds: 60, costUsd: 0.06 }] }),
  ];
  const next = withNext('open', runs);
  const newer = summary(next, 'v9.0', 'codex-gpt-6-luna-max');
  // Q07 本版已考(record rev2)，不再沿用 v2.5 的 Q07；Q01 同样用本版 0 分，不是 1 与 0 平均。
  // v9.0 清单里 Q01 仍 rev1, Q07 rev2，所以两题都算本版成绩。
  assert.deepEqual(newer.covered, ['Q01', 'Q07']);
  assert.ok(Number.isInteger(newer.points));
  assert.equal(newer.points, pointsFor(tierOf(next, 'v9.0', 'Q07'), ['fail', 'pass']));
  // 本版没考的题才沿用：把 v9.0 的 Q07 成绩去掉，Q07 的 rev2 在 v2.5 里没有同版成绩，所以不应被沿用
  const next2 = withNext('open', [old(), old({ id: 'y', release: 'v9.0', results: [{ task: 'Q01', revision: 1, rounds: ['pass'], seconds: 50, costUsd: 0.05 }] })]);
  const s2 = summary(next2, 'v9.0', 'codex-gpt-6-luna-max');
  assert.deepEqual(s2.covered, ['Q01']); // Q07 在 v9.0 是 rev2，v2.5 里是 rev1，不沿用
  assert.ok(!runsOf(next, 'v2.5').some((r) => r.release === 'v9.0'));
});

test('一位选手重考，不挡别人沿用同一道没改过的题', () => {
  const carried = attempts(db, { release: 'v2.6', task: 'Q06' });
  assert.equal(carried.length, 20);
  assert.equal(carried.filter((x) => x.pass).length, 5);
  assert.equal(attempts(db, { release: 'v2.6', contestant: 'codex-glm-5.4-max', task: 'Q06' }).every((x) => x.run.release === 'v2.6'), true);
});

test('拿出名单、本版又没考过的选手，不靠沿用的旧成绩出现在这一版', () => {
  const sonnet = 'codex-claude-sonnet-5.6-max';
  assert.equal(attempts(db, { release: 'v2.6', contestant: sonnet }).length, 0);
  assert.equal(summary(db, 'v2.5', sonnet).covered.length, 15);
  const listed = fromFiles([], () => {}); listed.by.releases.get('v2.6').roster.push(sonnet);
  assert.equal(attempts(listed, { release: 'v2.6', contestant: sonnet }).length, 6);
});

test('同一大版本里同一道题考过几遍，仍按题取平均', () => {
  const runs = [old(), old({ id: 'z', results: [{ task: 'Q01', revision: 1, rounds: ['fail'], seconds: 10, costUsd: 0.01 }] })];
  const s = summary(withNext('open', runs), 'v2.5', 'codex-gpt-6-luna-max');
  assert.equal(s.covered.length, 2);
  near(s.points, 0.5 + pointsFor(tierOf(db, 'v2.5', 'Q07'), ['pass']));
});

test('没有单题用时，就不硬算这部分的用时', () => {
  const run = old(); delete run.results[0].seconds;
  assert.equal(summary(withNext('open', [run]), 'v9.0', 'codex-gpt-6-luna-max').seconds, null);
});

test('断网的版本只收自己版本里断网考的场次，老版本断网没查过的不沿用', () => {
  const covered = (over) => summary(withNext('cut', [old(over)]), 'v9.0', 'codex-gpt-6-luna-max').covered;
  assert.deepEqual(covered(), []);
  assert.deepEqual(covered({ audit: { web: 'used' } }), []);
  assert.deepEqual(covered({ audit: { web: 'none' } }), ['Q01']);
  assert.deepEqual(covered({ network: 'cut' }), ['Q01']);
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
  assert.equal(say('v2.4', 'codex-deepseek-v4.1-flash-default'), '5 题全考完');
  assert.equal(say('v2.4', 'codex-minimax-m4-default'), '5 题全考完，取 2 场平均');
  assert.equal(coverage(summary(withNext('open', [old()]), 'v2.5', 'codex-gpt-6-luna-max')), '考了 2/15 题');
});

// 从文件读起，造一个等级分得不一样的 v9.0：原来的普通题并进困难，全部升到第 2 版，其余不动。
function fromFiles(runs = [], edit = () => {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'site-')); cpSync(join(root, 'data'), join(tmp, 'data'), { recursive: true });
  const next = JSON.parse(readFileSync(join(tmp, 'data/releases/v2.5.json'), 'utf8')); Object.assign(next, { release: 'v9.0', status: 'running', tiers: { hard: { defects: [2, 9] } } });
  for (const [id, x] of Object.entries(next.tasks)) if (tierOf(db, 'v2.5', id)?.id === 'normal') Object.assign(x, { revision: 2, tier: 'hard' });
  edit(next); writeFileSync(join(tmp, 'data/releases/v9.0.json'), JSON.stringify(next));
  for (const r of runs) writeFileSync(join(tmp, `data/runs/${r.id}.json`), JSON.stringify(r));
  const out = load(tmp); rmSync(tmp, { recursive: true }); return out;
}
const sat = (over = {}) => old({ id: 'v9.0-x', release: 'v9.0', seconds: 200, cost: { basis: 'metered', usd: 0.2 }, results: [{ task: 'Q04', revision: 2, rounds: ['pass'], seconds: 200, costUsd: 0.2 }], ...over });

test('等级跟着大版本走，老版本的分数不变', () => {
  const next = fromFiles([sat()]); assert.deepEqual(validate(next, root), []);
  assert.deepEqual(next.by.releases.get('v9.0').levels.map((t) => t.name), ['简单', '困难', '专家', '地狱']); assert.equal(next.by.releases.get('v2.5').levels.length, 5);
  assert.equal(maxPoints(next, 'v2.5'), 30); assert.equal(maxPoints(next, 'v9.0'), 33);
  assert.deepEqual(tierOf(next, 'v9.0', 'Q07').defects, [2, 9]); assert.deepEqual(tierOf(next, 'v2.5', 'Q07').defects, tierOf(db, 'v2.5', 'Q07').defects);
  for (const c of db.contestants) assert.equal(summary(next, 'v2.5', c.id).points, summary(db, 'v2.5', c.id).points);
});

test('大版本有了自己的成绩才显示，只有别版或作废的不算', () => {
  const text = (d) => pages(visible(d)).map((p) => [p.route, p.title, p.description, String(p.render({ url: (r) => r, asset: (r) => r }))].join('\n')).join('\n');
  const plain = text(db); assert.ok(runsOf(fromFiles(), 'v9.0').length > 0);
  assert.equal(text(fromFiles()), plain); assert.equal(text(fromFiles([sat({ status: 'void' })])), plain);
  const shown = text(fromFiles([sat()])); for (const s of ['banks/v9.0.html', '代码题 v9.0 正在考', 'v9.0 分四个等级', '五个等级']) assert.ok(shown.includes(s), s);
});

test('还没显示的大版本，它的新题和新选手也不露出来', () => {
  const next = fromFiles([], (r) => { r.tasks.Q99 = { kind: 'code', revision: 1 }; r.roster.push('newcomer'); });
  next.tasks.push({ id: 'Q99', tier: 'easy' }); next.contestants.push({ ...next.contestants[0], id: 'newcomer' });
  const v = visible(next); assert.ok(!v.by.tasks.has('Q99')); assert.ok(!v.by.contestants.has('newcomer')); assert.equal(v.contestants.length, db.contestants.length);
});

test('主导航排行榜打开代码题最新版的灯板', () => {
  const v = visible(db); const now = latest(v, 'code').id;
  const header = String(shell(v, { url: (r) => r, asset: (r) => r }, { nav: 'home' }).header);
  assert.match(header, new RegExp(`href="banks/${now}\\.html"[^>]*data-nav="boards"`));
  const home = String(pages(v).find((p) => p.route === 'index.html').render({ url: (r) => r, asset: (r) => r }));
  assert.ok(home.includes(`href="banks/${now}.html">看排行榜`)); assert.match(home, /代码题 v2\.6 全部成绩/);
});

// 从文件读起，随手加几个文件再加载，模拟考场只交成绩。
function withFiles(files) {
  const tmp = mkdtempSync(join(tmpdir(), 'site-')); cpSync(join(root, 'data'), join(tmp, 'data'), { recursive: true });
  for (const [path, x] of Object.entries(files)) { const f = join(tmp, 'data', path); writeFileSync(f, JSON.stringify(typeof x === 'function' ? x(JSON.parse(readFileSync(f, 'utf8'))) : x)); }
  const out = load(tmp); rmSync(tmp, { recursive: true }); return out;
}
const render = (d) => pages(visible(d)).map((p) => [p.route, p.title, String(p.render({ url: (r) => r, asset: (r) => r }))].join('\n')).join('\n');
const riddle = { id: 'riddle', name: '猜谜题', nameEn: 'Riddles', scoring: 'count', about: '猜谜。', aboutEn: 'Riddles.', rule: '猜对一道得 1 分。', ruleEn: 'One point each.' };
const riddles = { release: 'riddle-v1', network: 'open', opened: '2027-01-01', summary: '三道。', summaryEn: 'Three.', roster: ['codex-gpt-6-luna-max'], tasks: { warm: { kind: 'riddle', revision: 1, sittings: 3, name: '热身', nameEn: 'Warm-up' } } };
const answer = (over = {}) => ({ id: 'riddle-v1-x', release: 'riddle-v1', network: 'open', contestant: 'codex-gpt-6-luna-max', date: '2027-01-01', status: 'valid', seconds: 30, cost: { basis: 'metered', usd: null }, results: [{ task: 'warm', revision: 1, passed: 2, sat: 3, seconds: 30 }], ...over });

test('加一个题型只加数据：没成绩不露面，有了成绩自己成榜', () => {
  const files = { 'types.json': (x) => [...x, riddle], 'releases/riddle-v1.json': riddles };
  const before = withFiles(files); assert.deepEqual(validate(before, root), []); assert.equal(render(before), render(db));
  const after = withFiles({ ...files, 'runs/riddle-v1-x.json': answer() }); assert.deepEqual(validate(after, root), []);
  const v = visible(after); assert.equal(v.types.at(-1).id, 'riddle'); assert.equal(latest(v, 'riddle').status, 'scored');
  const text = render(after); for (const s of ['banks/riddle-v1-score.html', '猜谜题 V1 总分榜', '3 场全考完']) assert.ok(text.includes(s), s);
  // 一个数都算不出来的榜不显示：这一场没有费用
  assert.ok(!text.includes('banks/riddle-v1-cost.html')); assert.ok(!text.includes('banks/riddle-v1-first-pass.html'));
  assert.equal(latest(v, 'code').id, latest(visible(db), 'code').id);
});

test('数场次的题型：过一场得 1 分，考满才排名，多写了会被拦下', () => {
  const v = visible(db); const s = summary(v, 'lead-v1', 'codex-minimax-m4-high'); const passed = (r) => r.results.reduce((n, x) => n + x.passed, 0);
  const run = v.runs.find((r) => r.release === 'lead-v1' && r.contestant === 'codex-minimax-m4-high'); assert.deepEqual([s.points, s.max, s.full, maxPoints(v, 'lead-v1')], [passed(run), 34, true, 34]);
  // 分数照成绩文件现算，不写死：重判、来了新选手都不用改这里
  const full = v.runs.filter((r) => r.release === 'lead-v1' && r.results.reduce((n, x) => n + x.sat, 0) === 34);
  assert.deepEqual(rank(v, 'lead-v1', v.by.boards.get('score')).ranked.map((x) => x.value), full.map(passed).sort((a, b) => b - a));
  const files = { 'types.json': (x) => [...x, riddle], 'releases/riddle-v1.json': riddles }; const load1 = (results) => withFiles({ ...files, 'runs/riddle-v1-x.json': answer({ results }) });
  const part = summary(load1([{ task: 'warm', revision: 1, passed: 1, sat: 2, seconds: 30 }]), 'riddle-v1', 'codex-gpt-6-luna-max'); assert.deepEqual([part.points, part.max, part.full, part.left], [1, 2, false, ['warm']]);
  for (const bad of [{ passed: 4, sat: 3 }, { passed: 3, sat: 4 }, { rounds: ['pass'] }]) assert.ok(validate(load1([{ task: 'warm', revision: 1, seconds: 30, ...bad }]), root).some((e) => e.includes('passed')));
});

test('新版刚开考时首页还放考满过的那版，有人考满就自己换过去', () => {
  const next = fromFiles([sat()]); const v = visible(next); assert.equal(latest(v, 'code').id, 'v2.6'); assert.ok(versions(v, 'code').some((r) => r.id === 'v9.0'));
  const all = Object.keys(next.by.releases.get('v2.5').tiers ? Object.fromEntries(next.by.releases.get('v9.0').tiers) : {}).map((task) => { const n = tierOf(next, 'v9.0', task).points.length; return { task, revision: next.by.releases.get('v9.0').revisions.get(task), rounds: Array(n).fill('fail'), seconds: 1, costUsd: 0.01 }; });
  assert.equal(latest(visible(fromFiles([sat({ seconds: all.length, cost: { basis: 'metered', usd: all.length / 100 }, results: all })])), 'code').id, 'v9.0');
});

test('视觉题自己一条线：新版只有作品时，代码题不受影响，没作品的题不露面', () => {
  const page = (r) => ({ release: 'v4', network: 'open', opened: '2027-01-01', summary: '三。', summaryEn: 'Three.', tasks: { Q01: { kind: 'code', revision: 1 }, 'V-01': { kind: 'visual', revision: 1 }, 'V-02': { kind: 'visual', revision: 3 }, 'V-03': { kind: 'visual', revision: 1 }, 'V-09': { kind: 'visual', revision: 1 } }, ...r });
  const files = { 'releases/v4.json': page(), 'challenges.json': (x) => [...x, { ...x[0], id: 'V-09', name: '还没考的题', nameEn: 'Not yet' }] };
  assert.equal(render(withFiles(files)), render(db));
  const film = db.works.find((w) => w.task === 'V-02' && w.stage === 'official');
  const next = withFiles({ ...files, 'works/new.json': { ...film, id: 'new', release: 'v4', revision: 3 } }); const v = visible(next);
  assert.equal(latest(v, 'visual').label, 'V4'); assert.equal(latest(v, 'code').id, 'v2.6'); assert.ok(!v.by.challenges.has('V-09'));
  const text = render(next); assert.ok(!text.includes('还没考的题')); assert.ok(!text.includes('banks/v4.html')); assert.ok(text.includes('视觉题 V4'));
});

test('版本从旧到新排，整数版写成大写 V', () => {
  const ids = ['v10', 'v3'].map((release) => ({ release, network: 'open', opened: '2027-01-01', summary: 'x', summaryEn: 'x', tasks: {} })); const next = withFiles(Object.fromEntries(ids.map((x) => [`releases/${x.release}.json`, x])));
  assert.deepEqual(next.releases.filter((r) => r.id.startsWith('v')).map((r) => r.label), ['v2.4', 'v2.5', 'v2.6', 'V3', 'V10']); assert.equal(next.by.releases.get('lead-v1').label, 'V1');
});

test('换了给分却没升版，会被拦下', () => {
  const same = fromFiles([], (r) => { r.tasks.Q04.revision = 1; }); assert.ok(validate(same, root).some((e) => e.includes('v9.0.json Q04') && e.includes('升一版')));
});

test('首页的视觉题每道题先放一件，按钮用这种作品自己的说法', () => {
  const v = visible(db); const text = render(db); const home = text.slice(text.indexOf('class="thumbs"'), text.indexOf('</div>', text.indexOf('class="thumbs"')));
  const shown = [...home.matchAll(/works\/([^/"]+)\.html/g)].map((x) => db.works.find((w) => w.id === x[1]).task);
  assert.equal(new Set(shown).size, Math.min(3, v.challenges.length)); assert.ok(text.includes(db.by.kinds.get('book').cta));
});

test('脑筋急转弯：没人考过就没有考考你；考了就按题说话，写明谁答错了什么', () => {
  const who = 'codex-gpt-6-luna-max'; const soup = { kind: 'quiz', revision: 1, sittings: 4, name: '海龟汤', nameEn: 'Lateral thinking' };
  const fresh = (files) => {   // 隔离副本：先去掉真实的脑筋急转弯数据，再放这条用例的文件
    const tmp = mkdtempSync(join(tmpdir(), 'site-')); cpSync(join(root, 'data'), join(tmp, 'data'), { recursive: true });
    for (const f of readdirSync(join(tmp, 'data', 'runs'))) if (f.startsWith('quiz-v1-')) rmSync(join(tmp, 'data', 'runs', f));
    rmSync(join(tmp, 'data', 'releases', 'quiz-v1.json'), { force: true });
    for (const [path, x] of Object.entries(files)) { const f = join(tmp, 'data', path); writeFileSync(f, JSON.stringify(typeof x === 'function' ? x(JSON.parse(readFileSync(f, 'utf8'))) : x)); }
    const out = load(tmp); rmSync(tmp, { recursive: true, force: true }); return out;
  };
  const rel = { 'releases/quiz-v1.json': { release: 'quiz-v1', network: 'open', opened: '2027-01-01', summary: '四道。', summaryEn: 'Four.', roster: [who], tasks: { soup } } };
  assert.ok(!render(fresh(rel)).includes('play.html'));      // 没人考过就没有「考考你」
  const run = (open) => ({ 'runs/quiz-v1-x.json': answer({ id: 'quiz-v1-x', release: 'quiz-v1', results: [{ task: 'soup', revision: 1, passed: 2, sat: 4, seconds: 30 }], open }) });
  const next = fresh({ ...rel, ...run([{ puzzle: 'O1', right: false, said: '29<b>' }]) }); assert.deepEqual(validate(next, root), []);
  const text = render(next); for (const s of ['「海龟汤」最难，答对 50%', '4 题全考完', 'GPT-6 Luna：「29&lt;b&gt;」']) assert.ok(text.includes(s), s);
  assert.ok(!text.includes('海龟汤 考了 4 场')); assert.equal(visible(next).puzzles.length, 1);      // 没人答过的公开题先不露面
  assert.ok(validate(fresh({ ...rel, ...run([{ puzzle: 'O9', right: true, said: 'x' }]) }), root).some((e) => e.includes('O9')));
});
