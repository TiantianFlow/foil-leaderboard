// 一键更新能力值的原始读数，不需要密钥：
//   node scripts/update-abilities.mjs              从 Arena 公开数据集取数，写进 data/ability-values.json
//   node scripts/update-abilities.mjs --dry        只看会变什么，不写文件
//   node scripts/update-abilities.mjs --find opus  查 Arena 上的准确叫法，加选手时用
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const API = 'https://datasets-server.huggingface.co/filter';
const PAGE = 100;
const quote = (s) => `'${String(s).replaceAll("'", "''")}'`;
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

async function get(url, tries = 4) {
  for (let i = 1; ; i++) {
    let why;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (res.ok) return await res.json();
      why = `HTTP ${res.status} ${(await res.text()).slice(0, 200)}`;
      if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(why), { final: true });
    } catch (e) { if (e.final) throw e; why ??= e.cause?.message ?? e.message; }
    if (i >= tries) throw new Error(`取数失败：${why}`);
    await wait(1500 * 2 ** (i - 1));
  }
}

export async function rows({ api = API, dataset, subset, where }) {
  const out = [];
  for (;;) {
    const q = Object.entries({ dataset, config: subset, split: 'latest', where, offset: out.length, length: PAGE }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    const page = await get(`${api}?${q}`);
    out.push(...page.rows.map((x) => x.row));
    if (!page.rows.length || out.length >= page.num_rows_total) return out;
  }
}

export async function collect(rules, { api, today }) {
  const names = [...new Set(Object.values(rules.match).map((x) => x.arena))].sort();
  const metrics = {};
  for (const { id, name, metric } of rules.items) {
    const where = `"category"=${quote(metric.category)} AND (${names.map((n) => `"model_name"=${quote(n)}`).join(' OR ')})`;
    const list = await rows({ api, dataset: rules.source.dataset, subset: metric.subset, where });
    if (!list.length) throw new Error(`${name}：${metric.subset} 里一位选手都没查到，数据集可能改了结构`);
    if (!(metric.column in list[0])) throw new Error(`${name}：${metric.subset} 里没有 ${metric.column} 这一列了`);
    const dates = [...new Set(list.map((r) => r.leaderboard_publish_date))];
    if (dates.length !== 1) throw new Error(`${name}：同一批数据出现了几个发布日期 ${dates.join('、')}`);
    const values = {};
    for (const n of names) {
      const hits = list.filter((r) => r.model_name === n);
      if (hits.length > 1) throw new Error(`${name}：${n} 有 ${hits.length} 行，分不清用哪行`);
      const v = hits[0]?.[metric.column];
      values[n] = Number.isFinite(v) ? Number(v.toPrecision(6)) : null;
    }
    metrics[id] = { published: dates[0], values };
  }
  return { fetched: today, metrics };
}

export function changes(before, after) {
  const out = [];
  for (const [id, m] of Object.entries(after.metrics)) {
    for (const [n, v] of Object.entries(m.values)) {
      const old = before?.metrics?.[id]?.values?.[n];
      if (old !== v) out.push(`${id}  ${n}：${old ?? '无'} → ${v ?? '无'}`);
    }
  }
  return out;
}

async function main(args) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..'); const file = join(root, 'data/ability-values.json');
  const rules = JSON.parse(readFileSync(join(root, 'data/abilities.json'), 'utf8'));
  const find = args.indexOf('--find');
  if (find >= 0) {
    const word = args[find + 1]; if (!word) throw new Error('--find 后面写要找的模型名，比如 --find opus');
    const all = await rows({ dataset: rules.source.dataset, subset: 'agent', where: `"category"='overall'` });
    const names = all.map((r) => r.model_name).filter((n) => n.toLowerCase().includes(word.toLowerCase())).sort();
    console.log(names.length ? names.join('\n') : `Arena 上没有名字里带 ${word} 的模型`);
    return;
  }
  const before = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  const after = await collect(rules, { today: new Date().toISOString().slice(0, 10) });
  const diff = changes(before, after);
  console.log(diff.length ? `${diff.length} 处变化：\n${diff.map((x) => `  ${x}`).join('\n')}` : '读数没有变化');
  const gone = Object.entries(after.metrics).flatMap(([id, m]) => Object.entries(m.values).filter(([, v]) => v == null).map(([n]) => `${id}  ${n}`));
  if (gone.length) console.warn(`这些没查到，页面会写“暂无”，也不算综合分。可能是改名了，用 --find 查一下：\n${gone.map((x) => `  ${x}`).join('\n')}`);
  if (args.includes('--dry')) return;
  writeFileSync(file, `${JSON.stringify(after, null, 2)}\n`);
  console.log('已写入 data/ability-values.json，接着跑 node build.mjs 看效果');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
