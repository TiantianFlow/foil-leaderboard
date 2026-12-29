// 读取 data/ 并校验。任何引用对不上、分数算不通的地方都会让构建失败。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { missingStrings, needEn, needEnList } from './i18n.mjs';
import { attempts, summary } from './score.mjs';

const OUTCOMES = ['pass', 'regression', 'fail'];
const read = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { throw new Error(`${p} 不是合法 JSON：${e.message}`); } };
const dir = (p) => readdirSync(p).filter((f) => f.endsWith('.json')).sort().map((f) => ({ ...read(join(p, f)), _file: f }));

export function load(root) {
  const d = join(root, 'data');
  const db = { site: read(join(d, 'site.json')) };
  for (const k of ['types', 'tiers', 'efforts', 'harnesses', 'vendors', 'models', 'contestants', 'tasks', 'boards', 'kinds', 'challenges', 'puzzles']) db[k] = read(join(d, `${k}.json`));
  db.releases = dir(join(d, 'releases')).map((r) => ({ id: r.release, ...r }));
  db.runs = dir(join(d, 'runs'));
  db.works = dir(join(d, 'works'));
  db.abilities = read(join(d, 'abilities.json'));
  db.abilityValues = read(join(d, 'ability-values.json'));
  db.by = {};
  for (const k of Object.keys(db)) if (Array.isArray(db[k])) db.by[k] = new Map(db[k].map((x) => [x.id, x]));
  // 版本从旧到新排：v2.6 在 v3 前面，v10 在 v9 后面。
  db.releases.sort((a, b) => versionOf(a.id) - versionOf(b.id) || a.id.localeCompare(b.id));
  // 清单拆开用：tasks 是计分的题，visuals 是不计分的视觉题，revisions 记着每道题用第几版。type 是计分题的题型，一个版本只有一种。
  for (const r of db.releases) {
    r.list = Object.entries(r.tasks).map(([id, x]) => ({ id, ...x })); r.revisions = new Map(r.list.map((x) => [x.id, x.revision ?? null]));
    const scored = r.list.filter((x) => x.kind !== 'visual');
    r.visuals = r.list.filter((x) => x.kind === 'visual'); r.tasks = scored.map((x) => x.id);
    r.type = scored[0]?.kind ?? 'visual'; r.label = labelOf(r.id);
    // 等级跟着大版本走。清单里没写的，用 tasks.json 和 tiers.json 的。levels 是这个大版本用到的等级，从易到难。
    r.own = r.tiers ?? {}; const all = db.tiers.map((t) => ({ ...t, ...r.own[t.id] })); r.moved = new Map(r.list.filter((x) => 'tier' in x).map((x) => [x.id, x.tier]));
    r.tiers = new Map(r.tasks.map((id) => [id, all.find((t) => t.id === (r.moved.get(id) ?? db.by.tasks.get(id)?.tier))])); r.levels = all.filter((t) => [...r.tiers.values()].includes(t));
    // 每道题的满分：代码题看等级，数场次的题型看清单里定了考几场。
    r.worth = new Map(scored.map((x) => [x.id, x.sittings ?? Math.max(...(r.tiers.get(x.id)?.points ?? [0]))]));
  }
  // status 可以不写：存档的和名单都考满的算已出成绩，别的算还在考。写着 running 的，考满了也自己变。
  for (const r of db.releases) if (r.status !== 'scored') { const done = r.archive || (r.roster?.length && r.roster.every((id) => db.by.contestants.has(id) && summary(db, r.id, id).full)); r.status = done ? 'scored' : r.status ?? 'running'; }
  return db;
}

// lead-v1 的版本号是 1，页面上写 V1；2.x 是老写法，照原样写 v2.6。
const versionOf = (id) => Number(id.match(/v(\d+(?:\.\d+)?)$/)?.[1] ?? 0);
const labelOf = (id) => { const v = id.match(/v\d+(?:\.\d+)?$/)?.[0] ?? id; return v.includes('.') ? v : v.toUpperCase(); };

// 能放到页面上的数据。没有成绩的题型、版本和题目都不显示，页面上一处都不提；有了成绩自己就出来。
// 一个版本里的计分题和视觉题分开看：计分题要有本版自己考的有效成绩，沿用的老成绩不算；视觉题要有本版自己的作品。
export function visible(db) {
  const ran = new Set(db.runs.filter((r) => r.status === 'valid' && r.results.length).map((r) => r.release)); const made = new Set(db.works.map((w) => w.release)); const exhibited = new Set(db.works.map((w) => `${w.task}@${w.revision}`));
  const releases = []; const hidden = [];
  for (const r of db.releases) {
    const visuals = made.has(r.id) ? r.visuals.filter((x) => exhibited.has(`${x.id}@${x.revision}`)) : []; const tasks = ran.has(r.id) ? r.tasks : [];
    if (!tasks.length && !visuals.length) { hidden.push(r); continue; }
    const keep = new Set([...tasks, ...visuals.map((x) => x.id)]);
    releases.push({ ...r, tasks, visuals, list: r.list.filter((x) => keep.has(x.id)), revisions: new Map([...r.revisions].filter(([id]) => keep.has(id))), type: tasks.length ? r.type : 'visual', roster: tasks.length ? r.roster : undefined });
  }
  const listed = new Set(releases.flatMap((r) => r.list.map((x) => x.id))); const known = new Set(releases.flatMap((r) => r.roster ?? [])); const waiting = new Set(db.releases.flatMap((r) => r.roster ?? [])); const busy = new Set([...db.runs, ...db.works].map((x) => x.contestant));
  const out = { ...db, releases, hidden, challenges: db.challenges.filter((c) => listed.has(c.id)), contestants: db.contestants.filter((c) => busy.has(c.id) || known.has(c.id) || !waiting.has(c.id)) };
  out.by = { ...db.by }; const index = (k) => { out.by[k] = new Map(out[k].map((x) => [x.id, x])); };
  index('releases'); index('challenges'); index('contestants');
  // 还没人考过的题先不露面。满分照整套算，不受影响。
  for (const r of releases) { const sat = new Set(attempts(out, { release: r.id }).map((x) => x.task)); r.sat = r.tasks.filter((x) => sat.has(x)); }
  const sat = new Set(releases.flatMap((r) => r.sat)); out.tasks = db.tasks.filter((x) => sat.has(x.id)); index('tasks');
  // 公开题要有人答过才露面。
  const tried = new Set(db.runs.filter((r) => r.status === 'valid').flatMap((r) => (r.open ?? []).map((x) => x.puzzle))); out.puzzles = db.puzzles.filter((x) => tried.has(x.id)); index('puzzles');
  out.types = db.types.filter((x) => versions(out, x.id).length); out.now = new Map(out.types.map((x) => [x.id, newest(out, x.id).id]));
  return out;
}

// 一个题型的全部版本，从旧到新。最新版是最后一个；计分的题型要等到有人考满，才拿新版当默认，不然总榜会空着。
export const versions = (db, type) => db.releases.filter((r) => (type === 'visual' ? r.visuals.length : r.tasks.length && r.type === type));
const newest = (db, type) => { const all = versions(db, type); return (type === 'visual' ? null : all.findLast((r) => db.contestants.some((c) => summary(db, r.id, c.id).full))) ?? all.at(-1); };
export const latest = (db, type) => db.by.releases.get(db.now.get(type));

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
  // 网关脱敏会把词换成 {{PERSON_xxxx}} 这样的占位符，混进数据就拦下。
  for (const [k, list] of Object.entries(db)) if (k !== 'by') for (const x of [list].flat()) {
    for (const m of new Set(JSON.stringify(x).match(/\{\{\s*[A-Z]+_\w+\s*\}\}/g))) bad([k, x.id].filter(Boolean).join('/'), `有没还原的脱敏占位符 ${m}`);
  }
  const okPoints = (v) => Array.isArray(v) && v.length > 0 && v.every(isNum);
  for (const t of db.tiers) if (!okPoints(t.points)) bad(`tiers ${t.id}`, 'points 要写每一轮通过给几分');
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
    if (b.type === 'code') b.tasks.forEach((t) => ref(w, 'tasks', t)); b.visuals.forEach((x) => ref(w, 'challenges', x.id));
    const scored = b.list.filter((x) => x.kind !== 'visual'); if (new Set(scored.map((x) => x.kind)).size > 1) bad(w, '一个版本只放一种计分的题型，另一种单独写一份清单');
    for (const x of b.list) {
      const wx = `${w} ${x.id}`; if (!db.by.types.has(x.kind)) { bad(wx, `types.json 里没有题型 "${x.kind}"`); continue; }
      const counted = db.by.types.get(x.kind).scoring === 'count'; const allowed = ['id', 'kind', 'revision', ...(counted ? ['sittings', 'name', 'nameEn', 'about', 'aboutEn'] : ['tier'])];
      const extra = Object.keys(x).filter((k) => !allowed.includes(k)); if (extra.length) bad(wx, `网站是公开的，${db.by.types.get(x.kind).name}的清单里只留 ${allowed.slice(1).join('、')}，去掉 ${extra.join('、')}`);
      if (counted && !(Number.isInteger(x.sittings) && x.sittings > 0)) bad(wx, 'sittings 要写这一项一共考几场');
      if (counted && !x.name) bad(wx, '缺 name'); if (counted) errors.push(...needEn(wx, x, ['name', 'about']));
    }
    for (const x of b.list) if (b.archive ? x.revision != null : !isRev(x.revision)) bad(`${w} ${x.id}`, b.archive ? '存档的老版本不写 revision' : 'revision 要写第几版，从 1 开始');
    for (const [id, tier] of b.moved) { if (b.type === 'code' && b.tasks.includes(id)) ref(`${w} ${id}`, 'tiers', tier); else bad(`${w} ${id}`, '只有代码题写 tier'); }
    for (const [id, own] of Object.entries(b.own)) { ref(`${w} tiers`, 'tiers', id); const extra = Object.keys(own).filter((k) => !['points', 'defects', 'blurb'].includes(k)); if (extra.length) bad(`${w} tiers ${id}`, `只能改 points、defects 和 blurb，去掉 ${extra.join('、')}`); if ('points' in own && !okPoints(own.points)) bad(`${w} tiers ${id}`, 'points 要写每一轮通过给几分'); }
    // 沿用的老成绩要按同样的机会和分值算，所以换了给分就得升一版。
    if (!b.archive) for (const o of db.releases.slice(0, db.releases.indexOf(b))) if (!o.archive) for (const t of b.tasks) if (o.revisions.has(t) && o.revisions.get(t) === b.revisions.get(t) && String(o.tiers.get(t)?.points ?? o.worth.get(t)) !== String(b.tiers.get(t)?.points ?? b.worth.get(t))) bad(`${w} ${t}`, `给分和 ${o.id} 不一样，版本却没变，老成绩会算错。要么升一版，要么改回原来的等级`);
    (b.roster ?? []).forEach((c) => ref(w, 'contestants', c));
  }
  for (const b of db.boards) {
    const w = `boards ${b.id}`;
    if (!['asc', 'desc'].includes(b.order)) bad(w, 'order 只能是 asc 或 desc');
    if (!['full', 'any'].includes(b.coverage)) bad(w, 'coverage 只能是 full 或 any');
    for (const t of [...(b.types ?? []), ...(b.records?.types ?? [])]) ref(w, 'types', t);
  }
  for (const x of db.types) if (!['rounds', 'count', 'works'].includes(x.scoring)) bad(`types ${x.id}`, 'scoring 只能是 rounds、count 或 works');
  for (const x of db.types) if (x.unit != null && x.unit !== 'question') bad(`types ${x.id}`, 'unit 不写就是数场次，按题数写 question');
  for (const x of db.puzzles) { const w = `puzzles ${x.id}`; errors.push(...needEn(w, x, ['title', 'ask', 'why']), ...needEnList(w, x.options, x.optionsEn, 'options')); if (!(x.options?.length > 1) || !(x.answer in x.options)) bad(w, 'options 至少两个，answer 写第几个，从 0 数'); }
  for (const x of db.kinds) if (!['page', 'film'].includes(x.view)) bad(`kinds ${x.id}`, 'view 只能是 page 或 film');
  const counts = new Set();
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
    for (const x of r.open ?? []) { ref(w, 'puzzles', x.puzzle); if (typeof x.right !== 'boolean' || typeof x.said !== 'string') bad(w, `公开题 ${x.puzzle} 要写 right 和 said`); }
    if (r.status === 'valid' && !r.results.length) bad(w, '有效场次至少要有一道题的结果');
    const tasks = new Set();
    for (const x of r.results) {
      const wt = `${w} ${x.task}`;
      if (bank && !bank.tasks.includes(x.task)) { bad(wt, `不在 ${r.release} 的题目里`); continue; }
      if (bank && (x.revision ?? null) !== bank.revisions.get(x.task)) bad(wt, bank.archive ? '存档的老版本不写 revision' : `revision 和 ${r.release} 清单里的第 ${bank.revisions.get(x.task)} 版对不上`);
      if (tasks.has(x.task)) bad(wt, '同一场里出现了两次，请拆成两个 run'); tasks.add(x.task);
      for (const k of ['seconds', 'costUsd']) if (x[k] != null && !isNum(x[k])) bad(wt, `${k} 要是数字`);
      if (bank && db.by.types.get(bank.type)?.scoring === 'count') {
        const most = bank.worth.get(x.task); if (x.rounds || ![x.passed, x.sat].every(Number.isInteger) || x.passed < 0 || x.passed > x.sat || x.sat < 1 || x.sat > most) bad(wt, `要写 passed 和 sat：考了几场、过了几场，这一项最多 ${most} 场`);
        const key = [r.release, r.contestant, x.task].join('|'); if (r.status === 'valid' && counts.has(key)) bad(wt, '这一项在另一个文件里已经有了，合到一个文件里写'); if (r.status === 'valid') counts.add(key);
        continue;
      }
      if (!Array.isArray(x.rounds)) { bad(wt, '要写 rounds，每轮一项'); continue; }
      const max = bank?.tiers.get(x.task)?.points?.length;
      const pass = x.rounds.indexOf('pass');
      if (!x.rounds.length || !x.rounds.every((o) => OUTCOMES.includes(o))) bad(wt, `rounds 每项只能是 ${OUTCOMES.join('、')}`);
      if (x.rounds.length > max) bad(wt, `这个等级只有 ${max} 次机会，写了 ${x.rounds.length} 轮`);
      if (pass >= 0 && pass !== x.rounds.length - 1) bad(wt, '通过之后不该再有下一轮');
      if (pass < 0 && x.rounds.length < max) bad(wt, `没通过就应该用完 ${max} 次机会`);
    }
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
    const view = db.by.kinds.get(ch?.kind)?.view; if (view && !x[view]) bad(w, view === 'page' ? '能打开的作品要写 page，指向网页文件' : '短片作品要写 film');
    for (const f of [x.page, x.film]) if (f && !existsSync(join(root, 'public/works', x.id, f))) bad(w, `缺文件 public/works/${x.id}/${f}`);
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
  ref('site.json defaultBoard', 'boards', db.site.defaultBoard);
  (db.site.featuredDuel ?? []).forEach((c) => ref('site.json featuredDuel', 'contestants', c));
  errors.push(...missingStrings());
  errors.push(...needEn('site.json', db.site, ['tagline', 'description']));
  for (const b of db.boards) {
    errors.push(...needEn(`boards ${b.id}`, b, ['name', 'title', 'explain', 'unit']));
    if (b.records) errors.push(...needEn(`boards ${b.id} records`, b.records, ['title']));
  }
  for (const t of db.tiers) errors.push(...needEn(`tiers ${t.id}`, t, ['name', 'blurb']));
  for (const e of db.efforts) errors.push(...needEn(`efforts ${e.id}`, e, ['name', 'note']));
  for (const h of db.harnesses) errors.push(...needEn(`harnesses ${h.id}`, h, ['name', 'note']));
  for (const v of db.vendors) if (!v.nameEn) bad(`vendors ${v.id}`, '缺 nameEn');
  for (const m of db.models) errors.push(...needEn(`models ${m.id}`, m, ['note']));
  for (const k of db.kinds) errors.push(...needEn(`kinds ${k.id}`, k, ['name', 'hint', 'cta']));
  for (const x of db.types) errors.push(...needEn(`types ${x.id}`, x, ['name', 'about', 'rule']));
  for (const c of db.challenges) {
    errors.push(...needEn(`challenges ${c.id}`, c, ['name', 'brief']));
    for (const s of c.shots ?? []) errors.push(...needEn(`challenges ${c.id} ${s.id}`, s, ['name']));
  }
  for (const b of db.releases) {
    const w = `releases/${b._file}`;
    errors.push(...needEn(w, b, ['summary']));
    errors.push(...needEnList(w, b.notes, b.notesEn, 'notes'));
    for (const [id, own] of Object.entries(b.own ?? {})) if (own.blurb) errors.push(...needEn(`${w} tiers ${id}`, own, ['blurb']));
  }
  for (const x of db.works) errors.push(...needEn(`works/${x._file}`, x, ['title', 'quote', 'spoiler']));
  for (const r of db.runs) errors.push(...needEn(`runs/${r._file}`, r, ['note']));
  errors.push(...needEn('abilities.json', db.abilities, ['name']));
  for (const x of db.abilities.items) {
    errors.push(...needEn(`abilities.json ${x.id}`, x, ['name', 'about', 'exam', 'why']));
    errors.push(...needEn(`abilities.json ${x.id} metric`, x.metric, ['label']));
  }
  for (const [id, x] of Object.entries(db.abilities.match)) errors.push(...needEn(`abilities.json match ${id}`, x, ['note']));
  for (const [id, reason] of Object.entries(db.abilities.missing)) if (!db.abilities.missingEn?.[id]) bad('abilities.json', `${id} 缺 missingEn`);
  return errors;
}

const take = (obj, fields, lang) => {
  if (!obj || lang !== 'en') return obj;
  const out = { ...obj };
  for (const f of fields) if (obj[`${f}En`] != null && obj[`${f}En`] !== '') out[f] = obj[`${f}En`];
  return out;
};

// 英文页用同一套字段名读已经备好的英文。中文页原样返回。
export function localize(db, lang) {
  if (lang !== 'en') return { ...db, lang: 'zh' };
  const tiers = db.tiers.map((t) => take(t, ['name', 'blurb'], lang));
  const efforts = db.efforts.map((t) => take(t, ['name', 'note'], lang));
  const harnesses = db.harnesses.map((t) => take(t, ['name', 'note'], lang));
  const vendors = db.vendors.map((t) => ({ ...t, name: t.nameEn }));
  const models = db.models.map((t) => take(t, ['note'], lang));
  const types = db.types.map((t) => take(t, ['name', 'about', 'rule'], lang));
  const puzzles = db.puzzles.map((x) => ({ ...take(x, ['title', 'ask', 'why'], lang), options: x.optionsEn }));
  const kinds = db.kinds.map((t) => take(t, ['name', 'hint', 'cta'], lang));
  const challenges = db.challenges.map((c) => ({ ...take(c, ['name', 'brief'], lang), shots: c.shots.map((s) => take(s, ['name'], lang)) }));
  const boards = db.boards.map((b) => ({ ...take(b, ['name', 'title', 'explain', 'unit'], lang), records: b.records ? take(b.records, ['title'], lang) : b.records }));
  const releases = db.releases.map((r) => {
    const next = take(r, ['summary'], lang);
    next.list = r.list.map((x) => take(x, ['name', 'about'], lang));
    next.notes = r.notesEn ?? r.notes;
    next.levels = r.levels.map((t) => take(t, ['name', 'blurb'], lang));
    next.tiers = new Map([...r.tiers].map(([id, t]) => [id, take(t, ['name', 'blurb'], lang)]));
    return next;
  });
  const works = db.works.map((w) => take(w, ['title', 'quote', 'spoiler'], lang));
  const runs = db.runs.map((r) => take(r, ['note'], lang));
  const abilities = take(db.abilities, ['name'], lang);
  abilities.items = db.abilities.items.map((x) => ({ ...take(x, ['name', 'about', 'exam', 'why'], lang), metric: take(x.metric, ['label'], lang) }));
  abilities.match = Object.fromEntries(Object.entries(db.abilities.match).map(([id, x]) => [id, take(x, ['note'], lang)]));
  abilities.missing = { ...db.abilities.missing, ...db.abilities.missingEn };
  const site = take(db.site, ['tagline', 'description'], lang);
  const out = { ...db, lang: 'en', site, types, tiers, efforts, harnesses, vendors, models, kinds, challenges, puzzles, boards, releases, works, runs, abilities, contestants: db.contestants, tasks: db.tasks };
  out.by = {};
  for (const k of Object.keys(out)) if (Array.isArray(out[k])) out.by[k] = new Map(out[k].map((x) => [x.id, x]));
  return out;
}
