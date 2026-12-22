import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { changes, collect } from '../scripts/update-abilities.mjs';
import { ability, scaled } from '../src/lib/ability.mjs';
import { load, validate } from '../src/lib/data.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'); const db = load(root);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} 不等于 ${b}`);

test('刻度：两头是 0 和 100，超出就封顶，越省分越高', () => {
  const lin = { type: 'linear', zero: 800, full: 1600 }; const log = { type: 'log', zero: 20, full: 0.02 };
  near(scaled(lin, 1200), 50); near(scaled(lin, 700), 0); near(scaled(lin, 9999), 100);
  near(scaled(log, 20), 0); near(scaled(log, 0.02), 100); near(scaled(log, 2) - scaled(log, 4), scaled(log, 0.2) - scaled(log, 0.4));
  assert.equal(scaled(lin, null), null);
});

test('综合分按占比加权，缺一项就不算', () => {
  const id = Object.keys(db.abilities.match)[0]; const a = ability(db, id);
  near(a.total, a.items.reduce((s, x) => s + x.value * x.weight, 0) / 100);
  const metrics = structuredClone(db.abilityValues.metrics); metrics.thrift.values[a.arena] = null;
  const b = ability({ ...db, abilityValues: { ...db.abilityValues, metrics } }, id);
  assert.equal(b.total, null); near(b.items[0].value, a.items[0].value);
});

test('对不上号的选手没有任何数字，写明原因', () => {
  for (const c of db.contestants.filter((x) => !db.abilities.match[x.id])) {
    const a = ability(db, c.id); assert.equal(a.total, null); assert.deepEqual(a.items, []); assert.ok(a.reason);
  }
});

test('占比加起来不是 100 会被拦下', () => {
  const abilities = structuredClone(db.abilities); abilities.items[0].weight += 1;
  assert.ok(validate({ ...db, abilities }, root).some((e) => e.includes('weight')));
});

// 假的数据接口：按 data/ability-values.json 回放，验证脚本取回来的和仓库里的一致。
async function serve(t, tweak = (rows) => rows) {
  const seen = []; let failed = false;
  const srv = createServer((req, res) => {
    const q = new URL(req.url, 'http://x').searchParams; seen.push(q);
    if (!failed) { failed = true; res.writeHead(503).end('busy'); return; }
    const items = db.abilities.items.filter((x) => x.metric.subset === q.get('config'));
    const names = Object.keys(db.abilityValues.metrics[items[0].id].values).filter((n) => q.get('where').includes(`'${n}'`));
    const all = tweak(names.map((n) => ({ model_name: n, leaderboard_publish_date: db.abilityValues.metrics[items[0].id].published, ...Object.fromEntries(items.map((x) => [x.metric.column, db.abilityValues.metrics[x.id].values[n]])) })), q.get('config'));
    const o = Number(q.get('offset'));
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ rows: all.slice(o, o + 4).map((row) => ({ row })), num_rows_total: all.length }));
  });
  await new Promise((ok) => { srv.listen(0, '127.0.0.1', ok); }); t.after(() => srv.close());
  return { api: `http://127.0.0.1:${srv.address().port}/filter`, seen };
}

test('更新脚本：会重试、会翻页，取回的读数和仓库里的一致', async (t) => {
  const { api, seen } = await serve(t);
  const got = await collect(db.abilities, { api, today: db.abilityValues.fetched });
  assert.deepEqual(got, db.abilityValues); assert.deepEqual(changes(db.abilityValues, got), []);
  assert.ok(seen.every((q) => q.get('split') === 'latest' && q.get('where').startsWith('"category"=')));
});

test('更新脚本：少了一位就留空，列改名或同名两行就停', async (t) => {
  const gone = await serve(t, (rows, subset) => (subset === 'agent_steerability' ? rows.slice(1) : rows));
  const got = await collect(db.abilities, { api: gone.api, today: '2026-01-01' });
  assert.equal(Object.values(got.metrics.listen.values).filter((v) => v == null).length, 1);
  const renamed = await serve(t, (rows) => rows.map(({ index_score, ...r }) => r));
  await assert.rejects(collect(db.abilities, { api: renamed.api, today: '2026-01-01' }), /没有 index_score 这一列/);
  const twice = await serve(t, (rows) => [...rows, rows[0]]);
  await assert.rejects(collect(db.abilities, { api: twice.api, today: '2026-01-01' }), /分不清/);
});
