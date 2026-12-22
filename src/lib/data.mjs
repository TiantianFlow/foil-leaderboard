// 读取 data/ 并校验。任何引用对不上、分数算不通的地方都会让构建失败。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const OUTCOMES = ['pass', 'regression', 'fail'];
const read = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { throw new Error(`${p} 不是合法 JSON：${e.message}`); } };
const dir = (p) => readdirSync(p).filter((f) => f.endsWith('.json')).sort().map((f) => ({ ...read(join(p, f)), _file: f }));

export function load(root) {
  const d = join(root, 'data');
  const db = { site: read(join(d, 'site.json')) };
  for (const k of ['tiers', 'efforts', 'harnesses', 'vendors', 'models', 'contestants', 'tasks', 'boards', 'kinds', 'challenges']) db[k] = read(join(d, `${k}.json`));
  db.releases = dir(join(d, 'releases')).map((r) => ({ id: r.release, ...r }));
  db.runs = dir(join(d, 'runs'));
  db.works = dir(join(d, 'works'));
  db.abilities = read(join(d, 'abilities.json'));
  db.abilityValues = read(join(d, 'ability-values.json'));
  db.by = {};
  for (const k of Object.keys(db)) if (Array.isArray(db[k])) db.by[k] = new Map(db[k].map((x) => [x.id, x]));
  // 大版本的清单拆开用：tasks 是计分的代码题，visuals 是不计分的视觉题，revisions 记着每道题用第几版。
  for (const r of db.releases) {
    r.list = Object.entries(r.tasks).map(([id, x]) => ({ id, ...x })); r.revisions = new Map(r.list.map((x) => [x.id, x.revision ?? null]));
    r.visuals = r.list.filter((x) => x.kind === 'visual'); r.tasks = r.list.filter((x) => x.kind !== 'visual').map((x) => x.id);
  }
  return db;
}

export function validate(db, root) {
  const errors = [];
  const bad = (where, msg) => errors.push(`${where}：${msg}`);
  const ref = (where, table, id) => { if (!db.by[table].has(id)) bad(where, `${table}.json 里没有 "${id}"`); };
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v ?? '') && !Number.isNaN(Date.parse(v));

  for (const [k, map] of Object.entries(db.by)) {
    if (map.size !== db[k].length) bad(k, '有重复的 id');
    for (const x of db[k]) {
      if (typeof x.id !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N}._-]*$/u.test(x.id)) bad(k, `id "${x.id}" 只能用字母、数字、点、横线`);
      if (x._file && x._file !== `${x.id}.json`) bad(`${k}/${x._file}`, `文件名要和 id "${x.id}" 一致`);
    }
  }
  for (const t of db.tiers) if (!Array.isArray(t.points) || !t.points.length || !t.points.every(isNum)) bad(`tiers ${t.id}`, 'points 要写每一轮通过给几分');
  for (const m of db.models) ref(`models ${m.id}`, 'vendors', m.vendor);
  const seen = new Set();
  for (const c of db.contestants) {
    const w = `contestants ${c.id}`;
    ref(w, 'harnesses', c.harness); ref(w, 'models', c.model); ref(w, 'efforts', c.effort);
    const key = [c.harness, c.model, c.effort].join('|');
    if (seen.has(key)) bad(w, '同样的 harness、模型、思考强度已经有一位选手了');
    seen.add(key);
  }
  for (const t of db.tasks) ref(`tasks ${t.id}`, 'tiers', t.tier);
  const isRev = (v) => Number.isInteger(v) && v >= 1; const isNet = (v) => ['open', 'cut', 'unknown'].includes(v);
  for (const b of db.releases) {
    const w = `releases/${b._file}`;
    if (!['scored', 'running', 'planned'].includes(b.status)) bad(w, 'status 只能是 scored、running、planned');
    if (!isDate(b.opened)) bad(w, 'opened 要写成 YYYY-MM-DD');
    if (/-dev$/.test(b.id)) bad(w, '还在开发的大版本不放进网站');
    if (!['open', 'cut'].includes(b.network)) bad(w, 'network 只能是 open 或 cut');
    b.tasks.forEach((t) => ref(w, 'tasks', t)); b.visuals.forEach((x) => ref(w, 'challenges', x.id));
    for (const x of b.list) { const extra = Object.keys(x).filter((k) => !['id', 'kind', 'revision'].includes(k)); if (extra.length) bad(`${w} ${x.id}`, `网站是公开的，清单里只留 kind 和 revision，去掉 ${extra.join('、')}`); if (!['code', 'visual'].includes(x.kind)) bad(`${w} ${x.id}`, 'kind 只能是 code 或 visual'); }
    for (const x of b.list) if (b.archive ? x.revision != null : !isRev(x.revision)) bad(`${w} ${x.id}`, b.archive ? '存档的老版本不写 revision' : 'revision 要写第几版，从 1 开始');
    (b.roster ?? []).forEach((c) => ref(w, 'contestants', c));
  }
  for (const b of db.boards) {
    const w = `boards ${b.id}`;
    if (!['asc', 'desc'].includes(b.order)) bad(w, 'order 只能是 asc 或 desc');
    if (!['full', 'any'].includes(b.coverage)) bad(w, 'coverage 只能是 full 或 any');
  }
  for (const r of db.runs) {
    const w = `runs/${r._file}`;
    ref(w, 'releases', r.release); ref(w, 'contestants', r.contestant);
    if (!isDate(r.date)) bad(w, 'date 要写成 YYYY-MM-DD');
    if (!['valid', 'void'].includes(r.status)) bad(w, 'status 只能是 valid 或 void');
    if (!(r.seconds == null || isNum(r.seconds))) bad(w, 'seconds 要是数字或 null');
    const basis = r.cost?.basis;
    if (!['metered', 'subscription'].includes(basis)) bad(w, 'cost.basis 只能是 metered 或 subscription');
    if (basis === 'metered' && !(r.cost.usd == null || isNum(r.cost.usd))) bad(w, 'cost.usd 要是数字或 null');
    if (basis === 'metered' && r.cost.usd === 0) bad(w, 'cost.usd 是 0：订阅场次请写 subscription，不要写成免费');
    const bank = db.by.releases.get(r.release);
    if (!isNet(r.network)) bad(w, 'network 只能是 open、cut 或 unknown');
    if (r.audit != null && !['none', 'used'].includes(r.audit.web)) bad(w, 'audit.web 只能是 none 或 used');
    if (bank?.network === 'cut' && r.network !== 'cut') bad(w, `${r.release} 是断网考的，这场却写着 ${r.network}。沿用的老成绩留在原来的版本里，不用搬`);
    if (r.status === 'valid' && !r.results.length) bad(w, '有效场次至少要有一道题的结果');
    const tasks = new Set();
    for (const x of r.results) {
      const wt = `${w} ${x.task}`;
      if (bank && !bank.tasks.includes(x.task)) { bad(wt, `不在 ${r.release} 的题目里`); continue; }
      if (bank && (x.revision ?? null) !== bank.revisions.get(x.task)) bad(wt, bank.archive ? '存档的老版本不写 revision' : `revision 和 ${r.release} 清单里的第 ${bank.revisions.get(x.task)} 版对不上`);
      if (tasks.has(x.task)) bad(wt, '同一场里出现了两次，请拆成两个 run'); tasks.add(x.task);
      const max = db.by.tiers.get(db.by.tasks.get(x.task)?.tier)?.points.length;
      const pass = x.rounds.indexOf('pass');
      if (!x.rounds.length || !x.rounds.every((o) => OUTCOMES.includes(o))) bad(wt, `rounds 每项只能是 ${OUTCOMES.join('、')}`);
      if (x.rounds.length > max) bad(wt, `这个等级只有 ${max} 次机会，写了 ${x.rounds.length} 轮`);
      if (pass >= 0 && pass !== x.rounds.length - 1) bad(wt, '通过之后不该再有下一轮');
      if (pass < 0 && x.rounds.length < max) bad(wt, `没通过就应该用完 ${max} 次机会`);
      for (const k of ['seconds', 'costUsd']) if (x[k] != null && !isNum(x[k])) bad(wt, `${k} 要是数字`);
    }
    if (r.cost?.unverified != null && r.cost.unverified !== true) bad(w, 'cost.unverified 只能写 true，核对完就删掉这一行');
    const sum = (k) => (r.results.length && r.results.every((x) => x[k] != null) ? r.results.reduce((a, x) => a + x[k], 0) : null);
    const s = sum('seconds'); const c = sum('costUsd');
    if (s != null && r.seconds != null && Math.abs(s - r.seconds) > Math.max(3, r.seconds * 0.005)) bad(w, `各题用时加起来是 ${s.toFixed(1)}，和 seconds ${r.seconds} 对不上`);
    if (c != null && r.cost?.usd != null && Math.abs(c - r.cost.usd) > 0.001) bad(w, `各题费用加起来是 ${c.toFixed(4)}，和 cost.usd ${r.cost.usd} 对不上`);
  }
  for (const c of db.challenges) ref(`challenges ${c.id}`, 'kinds', c.kind);
  for (const x of db.works) {
    const w = `works/${x._file}`;
    ref(w, 'challenges', x.task); ref(w, 'releases', x.release); ref(w, 'contestants', x.contestant);
    if (!isRev(x.revision)) bad(w, 'revision 要写第几版，从 1 开始'); if (!isNet(x.network)) bad(w, 'network 只能是 open、cut 或 unknown');
    const home = db.by.releases.get(x.release); if (home && home.revisions.get(x.task) !== x.revision) bad(w, `revision 和 ${x.release} 清单里的对不上`);
    if (!isDate(x.date)) bad(w, 'date 要写成 YYYY-MM-DD');
    if (!['official', 'rehearsal'].includes(x.stage)) bad(w, 'stage 只能是 official 或 rehearsal');
    const ch = db.by.challenges.get(x.task);
    for (const s of x.shots ?? []) {
      if (ch && !ch.shots.some((y) => y.id === s)) bad(w, `${ch.id} 没有叫 "${s}" 的画面`);
      if (!existsSync(join(root, 'public/works', x.id, `${s}.webp`))) bad(w, `缺图 public/works/${x.id}/${s}.webp`);
    }
    if (!x.shots?.length) bad(w, '至少要有一张画面');
    if (ch?.kind === 'game' && !x.game) bad(w, '游戏作品要写 game');
    if (ch?.kind === 'film' && !x.film) bad(w, '短片作品要写 film');
    for (const f of [x.game, x.film]) if (f && !existsSync(join(root, 'public/works', x.id, f))) bad(w, `缺文件 public/works/${x.id}/${f}`);
  }
  const { items, match, missing } = db.abilities; const vals = db.abilityValues;
  if (items.reduce((a, x) => a + x.weight, 0) !== 100) bad('abilities.json', '各项 weight 加起来要等于 100');
  for (const c of [...Object.keys(match), ...Object.keys(missing)]) ref('abilities.json', 'contestants', c);
  for (const c of Object.keys(match)) if (missing[c]) bad('abilities.json', `${c} 同时写在 match 和 missing 里`);
  if (!isDate(vals.fetched)) bad('ability-values.json', 'fetched 要写成 YYYY-MM-DD');
  for (const x of items) {
    const w = `abilities.json ${x.id}`; const m = vals.metrics[x.id]; const { type, zero, full } = x.scale;
    if (!['linear', 'log'].includes(type) || ![zero, full].every(Number.isFinite) || zero === full || (type === 'log' && Math.min(zero, full) <= 0)) bad(w, 'scale 的 type 只能是 linear 或 log，zero 和 full 要是两个不同的数，log 还要大于 0');
    if (!m) { bad(w, 'ability-values.json 里没有这一项，跑一次 node scripts/update-abilities.mjs'); continue; }
    if (!isDate(m.published)) bad(w, 'published 要写成 YYYY-MM-DD');
    for (const { arena } of Object.values(match)) if (!(arena in m.values)) bad(w, `ability-values.json 里没有 ${arena}，跑一次 node scripts/update-abilities.mjs`);
    for (const [n, v] of Object.entries(m.values)) if (!(v === null || (Number.isFinite(v) && (type !== 'log' || v > 0)))) bad(w, `${n} 的读数不对：${v}`);
  }
  ref('site.json defaultRelease', 'releases', db.site.defaultRelease);
  ref('site.json defaultBoard', 'boards', db.site.defaultBoard);
  (db.site.featuredDuel ?? []).forEach((c) => ref('site.json featuredDuel', 'contestants', c));
  return errors;
}
